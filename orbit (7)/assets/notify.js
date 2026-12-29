/* ═══════════════════════════════════════════════
   ORBIT — Notifications
   • While Orbit is open, reminders are shown straight from this page.
   • While it's closed, the reminder sender (a Cloudflare Worker, see reminders-worker/)
     reads the upcoming list saved to users/{uid}/data/push and sends a web push.
   Both use the same tag for a reminder, so a repeat just replaces the first one.
   ═══════════════════════════════════════════════ */
"use strict";

/* Public half of the push key pair. The private half lives only in the repo's
   Cloudflare Worker's secrets (see SETUP-NOTIFICATIONS.md). */
const VAPID_PUBLIC="BH4zFeF8aldHT7wbpETV96B4ebpLhnMoX9rcoQmihWG0xVzYUB1mv21LYpyC8AOPkZo7F55eY7i1vCH5Z5aaFwc";

const N_DEFAULT={tasks:true,before:15,dateAt:"09:00",deadlines:true,summary:true,summaryAt:"08:00",bills:true,habits:true,habitAt:"19:00",focus:true,badge:true,quiet:false,quietFrom:"22:00",quietTo:"07:00",enabledOnce:false};
const nCfg=()=>(D.cfg.notify=Object.assign({},N_DEFAULT,D.cfg.notify||{}));
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsSet=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}};
const DEVICE=(()=>{let id=lsGet("orbit_device");if(!id){id="d"+Date.now().toString(36)+Math.random().toString(36).slice(2,8);lsSet("orbit_device",id);}return id;})();
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const isStandalone=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const canNotify=()=>"Notification" in window&&"serviceWorker" in navigator;
const canPush=()=>canNotify()&&"PushManager" in window;
const deviceOn=()=>lsGet("orbit_notify_on")==="1"&&canNotify()&&Notification.permission==="granted";
function deviceName(){
  const u=navigator.userAgent;
  const os=/iPhone/.test(u)?"iPhone":/iPad/.test(u)||isIOS?"iPad":/Android/.test(u)?"Android phone":/Mac/.test(u)?"Mac":/Windows/.test(u)?"Windows PC":/Linux/.test(u)?"Linux PC":"Device";
  const br=/Edg\//.test(u)?"Edge":/Chrome\//.test(u)&&!/Chromium/.test(u)?"Chrome":/Firefox\//.test(u)?"Firefox":/Safari\//.test(u)?"Safari":"browser";
  return isStandalone()?`${os} (home screen app)`:`${os}, ${br}`;
}
function b64ToBytes(s){const p="=".repeat((4-s.length%4)%4),b=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from(b,c=>c.charCodeAt(0));}

/* ───────── what to remind about ───────── */
const atTime=(date,time)=>{const d=parseYmd(date);const[h,m]=(time||"09:00").split(":").map(Number);d.setHours(h,m,0,0);return d.getTime();};
const minsOfDay=ms=>{const d=new Date(ms);return d.getHours()*60+d.getMinutes();};
function inQuiet(ms,c){
  if(!c.quiet)return false;
  const m=minsOfDay(ms),f=toMinN(c.quietFrom),t=toMinN(c.quietTo);
  return f<=t?(m>=f&&m<t):(m>=f||m<t);
}
const toMinN=t=>{const[h,m]=(t||"0:0").split(":").map(Number);return h*60+m;};
function beforeLabel(min){return min===0?"Due now":min<60?`Due in ${min} minutes`:min===60?"Due in 1 hour":`Due in ${min/60} hours`;}
function buildQueue(){
  const c=nCfg(),now=Date.now(),horizon=now+7*864e5,out=[],today=ymd();
  const add=(id,at,title,body,kind)=>{
    if(at<=now+20e3||at>horizon)return;
    if(kind!=="deadline"&&kind!=="focus"&&inQuiet(at,c))return;
    out.push({id,at,title,body,url:"./app.html",kind});
  };
  const open=D.life.tasks.filter(t=>!t.done);
  open.forEach(t=>{
    if(!t.due)return;
    const habit=t.repeat&&c.habits;
    if(c.tasks&&!habit){
      if(t.time){const due=atTime(t.due,t.time);add(`t:${t.id}:${due}`,due-c.before*60e3,t.name,beforeLabel(+c.before)+(t.desc?` · ${t.desc.slice(0,80)}`:""),"task");}
      else add(`t:${t.id}:${t.due}`,atTime(t.due,c.dateAt),t.name,"Due today"+(t.desc?` · ${t.desc.slice(0,80)}`:""),"task");
    }
    if(c.deadlines&&t.deadline){
      const due=atTime(t.due,t.time||"23:59");
      add(`d1:${t.id}:${due}`,due-864e5,`Due tomorrow: ${t.name}`,t.time?`At ${fmtTime(t.time)}`:"Tomorrow","deadline");
      if(!(c.tasks&&t.time&&+c.before===60))add(`dh:${t.id}:${due}`,due-36e5,`Due in 1 hour: ${t.name}`,"Last stretch","deadline");
    }
    if(habit){
      const info=window.streakBadge&&typeof habitInfo==="function"?habitInfo(seriesKey(t)):null;
      add(`h:${t.id}:${t.due}`,atTime(t.due,c.habitAt),t.name,info&&info.streak?`Keep your ${info.streak}-${({daily:"day",weekly:"week",fortnightly:"fortnight",monthly:"month"})[t.repeat]} streak going`:"Still to do today","habit");
    }
  });
  if(c.summary){
    for(let i=0;i<7;i++){
      const d=addDays(today,i);
      const list=open.filter(t=>t.due===d||(i===0&&t.due&&t.due<today));
      if(!list.length)continue;
      add(`s:${d}`,atTime(d,c.summaryAt),i===0?"Today in Orbit":`${DAY_FULL[monIdx(parseYmd(d))]} in Orbit`,
        `${list.length} task${list.length===1?"":"s"}: ${list.slice(0,3).map(t=>t.name).join(", ")}${list.length>3?` and ${list.length-3} more`:""}`,"summary");
    }
  }
  if(c.bills&&D.finance&&Array.isArray(D.finance.bills)){
    D.finance.bills.filter(b=>b.active!==false&&b.nextDue).forEach(b=>{
      add(`b:${b.id}:${b.nextDue}`,atTime(addDays(b.nextDue,-1),c.summaryAt),`${b.name} is due tomorrow`,
        `${typeof money==="function"?money(+b.amount):"$"+b.amount}${b.autopay?" (autopay)":""}`,"bill");
    });
  }
  if(c.focus&&typeof F!=="undefined"&&F.running){
    add(`f:${F.endAt}`,F.endAt,F.mode==="focus"?"Focus session done":"Break's over",F.mode==="focus"?"Time for a break.":"Ready for another focus session?","focus");
  }
  if(c.badge)out.forEach(q=>{q.badge=badgeCount(ymd(new Date(q.at)));});
  return out.sort((a,b)=>a.at-b.at).slice(0,150);
}

/* ───────── app icon badge ─────────
   Number of open tasks due today or overdue. Shown on the Home Screen icon. */
const badgeCount=(day=ymd())=>D.life.tasks.filter(t=>!t.done&&t.due&&t.due<=day).length;
async function updateBadge(){
  if(!("setAppBadge" in navigator))return;
  try{const n=nCfg().badge?badgeCount():0;if(n)await navigator.setAppBadge(n);else await navigator.clearAppBadge();}catch(e){}
}

/* ───────── syncing the list for the reminder sender ───────── */
let _qHash="",_qT=null;
function scheduleSync(){clearTimeout(_qT);_qT=setTimeout(()=>syncQueue(),2500);scheduleLocal();updateBadge();}
async function syncQueue(force){
  if(typeof cloudLoaded==="undefined"||!cloudLoaded||!window._fbPushSave)return;
  const c=nCfg();if(!c.enabledOnce)return;
  const q=buildQueue(),h=JSON.stringify(q);
  if(!force&&h===_qHash)return;
  _qHash=h;
  await window._fbPushSave({queue:q,updated:Date.now()});
}

/* ───────── reminders while Orbit is open ───────── */
let _timers=[];
function scheduleLocal(){
  _timers.forEach(clearTimeout);_timers=[];
  if(!deviceOn())return;
  const now=Date.now();
  buildQueue().filter(q=>q.at-now<6*36e5).forEach(q=>_timers.push(setTimeout(()=>showLocal(q),Math.max(0,q.at-now))));
}
async function showLocal(q){
  if(!deviceOn())return false;
  updateBadge();
  const opts={body:q.body,tag:q.id,icon:"assets/icons/icon-192.png",badge:"assets/icons/badge-96.png",data:{url:q.url||"./app.html"}};
  try{const reg=await navigator.serviceWorker.getRegistration();if(reg){await reg.showNotification(q.title,opts);return true;}}catch(e){}
  try{new Notification(q.title,opts);return true;}catch(e){return false;}
}

/* ───────── turning notifications on and off for this device ───────── */
let _nBusy=false;
async function enableNotify(){
  if(_nBusy)return;
  if(isIOS&&!isStandalone()){nMsg("On iPhone, add Orbit to your Home Screen first, then open it from there and turn notifications on.",true);return;}
  if(!canNotify()){nMsg("This browser can't show notifications.",true);return;}
  _nBusy=true;renderNotifySettings();
  try{
    const perm=await Notification.requestPermission();
    if(perm!=="granted"){nMsg(isIOS?"Notifications are blocked. Turn them on in your iPhone's Settings > Notifications > Orbit, then try again.":"Notifications are blocked for this site. Allow them in your browser's site settings, then try again.",true);return;}
    lsSet("orbit_notify_on","1");
    const c=nCfg();c.enabledOnce=true;
    let pushed=false;
    if(canPush()){
      try{
        const reg=await navigator.serviceWorker.register("sw.js");await navigator.serviceWorker.ready;
        let sub=await reg.pushManager.getSubscription();
        if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(VAPID_PUBLIC)});
        pushed=!!(window._fbPushSave&&await window._fbPushSave({subs:{[DEVICE]:Object.assign(sub.toJSON(),{device:deviceName(),added:Date.now()})}}));
      }catch(e){console.warn("Push subscription failed:",e);}
    }
    lsSet("orbit_push_ok",pushed?"1":"0");
    save();await syncQueue(true);
    showLocal({id:"orbit-welcome",title:"Notifications are on",body:"Orbit will remind you about tasks, deadlines and bills."});
    nMsg(pushed?"Notifications are on for this device.":"Notifications are on while Orbit is open. Reminders while it's closed couldn't be set up on this device.");
  }finally{_nBusy=false;renderNotifySettings();}
}
async function disableNotify(silent){
  lsSet("orbit_notify_on",null);lsSet("orbit_push_ok",null);
  try{const reg=await navigator.serviceWorker.getRegistration();const sub=reg&&await reg.pushManager.getSubscription();if(sub)await sub.unsubscribe();}catch(e){}
  if(window._fbPushRemoveDevice)await window._fbPushRemoveDevice(DEVICE);
  scheduleLocal();
  if(!silent){nMsg("Notifications are off for this device.");renderNotifySettings();}
}
window._beforeSignOut=()=>disableNotify(true);
async function testNotify(){
  const ok=await showLocal({id:"orbit-test",title:"Test from Orbit",body:"Notifications are working on this device."});
  nMsg(ok?"Test sent. If it didn't appear, check Focus or Do Not Disturb.":"Couldn't show a notification. Turn notifications on first.",!ok);
}
async function removeDevice(id){await window._fbPushRemoveDevice?.(id);if(id===DEVICE){lsSet("orbit_notify_on",null);lsSet("orbit_push_ok",null);}renderNotifySettings();}
let _nMsg=null;
function nMsg(t,err){_nMsg={t,err};const el=$("nt-msg");if(!el)return;el.textContent=t;el.style.color=err?"var(--bad)":"var(--good)";}
function nSet(k,v){const c=nCfg();c[k]=v;save();renderNotifySettings(true);}

/* ───────── Settings → Notifications ───────── */
const BEFORE_OPTS=[[0,"At the due time"],[5,"5 minutes before"],[10,"10 minutes before"],[15,"15 minutes before"],[30,"30 minutes before"],[60,"1 hour before"],[120,"2 hours before"]];
let _pushDoc=null,_pushLoaded=false;
async function loadPushDoc(){_pushDoc=window._fbPushLoad?await window._fbPushLoad():null;_pushLoaded=true;renderNotifySettings(true);}
function ago(ms){const m=Math.round((Date.now()-ms)/6e4);return m<1?"just now":m<60?`${m} min ago`:m<1440?`${Math.round(m/60)} h ago`:`${Math.round(m/1440)} days ago`;}
function renderNotifySettings(keepDoc){
  const box=$("spanel-notify");if(!box)return;
  if(!keepDoc&&!_nBusy)loadPushDoc();
  const c=nCfg(),perm=canNotify()?Notification.permission:"unsupported",on=deviceOn(),pushOk=lsGet("orbit_push_ok")==="1";
  const tog=(k,label,sub,extra="")=>`<div class="set-row"><div><div class="h3">${label}</div><div class="small">${sub}</div>${extra}</div><div class="toggle${c[k]?" on":""}" role="switch" tabindex="0" aria-checked="${!!c[k]}" onclick="nSet('${k}',!nCfg().${k})" onkeydown="if(event.key===' '||event.key==='Enter'){event.preventDefault();this.click()}"></div></div>`;
  const time=(k)=>`<input class="inp n-inline" type="time" value="${c[k]}" onchange="nSet('${k}',this.value||'${N_DEFAULT[k]}')" aria-label="Time">`;
  const status=perm==="unsupported"?(isIOS&&!isStandalone()?"Add Orbit to your Home Screen to use notifications":"Not supported in this browser"):perm==="denied"?"Blocked in your settings":on?(pushOk?"On, including when Orbit is closed":"On while Orbit is open"):"Off";
  const iosGuide=isIOS&&!isStandalone()?`<div class="n-guide"><div class="h3">Install Orbit on your iPhone first</div>
      <ol><li>In Safari, tap the <b>Share</b> button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Orbit from your Home Screen and sign in.</li><li>Come back to Settings → Notifications and tap <b>Turn on</b>.</li></ol>
      <div class="small">Apple only allows notifications for web apps added to the Home Screen, on iOS 16.4 or later.</div></div>`:"";
  const subs=_pushDoc&&_pushDoc.subs?Object.entries(_pushDoc.subs):[];
  const upcoming=buildQueue().slice(0,5);
  box.innerHTML=`
  <div class="panel set-sec">
    <h2 class="h2">This device</h2>
    <div class="set-row"><div><div class="h3">Notifications</div><div class="small">${status}</div></div>
      ${on?`<button class="btn" onclick="disableNotify()">Turn off</button>`:`<button class="btn primary" onclick="enableNotify()" ${_nBusy||perm==="denied"||(perm==="unsupported"&&!(isIOS&&!isStandalone()))?"disabled":""}>${_nBusy?"Turning on…":"Turn on"}</button>`}</div>
    ${iosGuide}
    <div class="set-row"><div><div class="h3">Test notification</div><div class="small">Sends one to this device now</div></div><button class="btn" onclick="testNotify()" ${on?"":"disabled"}>Send test</button></div>
    <div class="small fmsg" id="nt-msg" style="opacity:1;min-height:18px;color:${_nMsg&&_nMsg.err?"var(--bad)":"var(--good)"}">${_nMsg?esc(_nMsg.t):""}</div>
  </div>

  <div class="panel set-sec">
    <h2 class="h2">Remind me about</h2>
    ${tog("tasks","Tasks with a due date","Repeating tasks are covered by Habits below",
      c.tasks?`<div class="n-opts"><select class="inp n-inline" onchange="nSet('before',+this.value)" aria-label="When to remind">${BEFORE_OPTS.map(([v,l])=>`<option value="${v}"${+c.before===v?" selected":""}>${l}</option>`).join("")}</select><span class="small">Tasks without a time: at</span>${time("dateAt")}</div>`:"")}
    ${tog("deadlines","Deadlines","A day before and an hour before anything marked Deadline, including assessments")}
    ${tog("summary","Morning summary","What's due that day",c.summary?`<div class="n-opts"><span class="small">Send at</span>${time("summaryAt")}</div>`:"")}
    ${tog("bills","Bills","The day before a recurring payment is due, at your summary time")}
    ${tog("habits","Habits","A nudge if a repeating task isn't done yet",c.habits?`<div class="n-opts"><span class="small">Send at</span>${time("habitAt")}</div>`:"")}
    ${tog("focus","Focus timer","When a focus session or break ends")}
  </div>

  <div class="panel set-sec">
    <h2 class="h2">App icon badge</h2>
    ${tog("badge","Show a number on the Orbit icon",`Tasks due today or overdue${"setAppBadge" in navigator?`. Right now: ${badgeCount()}`:""}`)}
    <div class="small">${"setAppBadge" in navigator?(isIOS?"On iPhone the badge needs notifications turned on, and Orbit added to your Home Screen. It updates when you open Orbit and when a reminder arrives.":"Updates when you open Orbit and when a reminder arrives."):isIOS&&!isStandalone()?"Add Orbit to your Home Screen to use the badge.":"This browser doesn't support app badges."}</div>
  </div>

  <div class="panel set-sec">
    <h2 class="h2">Quiet hours</h2>
    ${tog("quiet","Hold reminders overnight","Deadlines and the focus timer still come through",c.quiet?`<div class="n-opts"><span class="small">From</span>${time("quietFrom")}<span class="small">to</span>${time("quietTo")}</div>`:"")}
  </div>

  <div class="panel set-sec">
    <h2 class="h2">Reminders while Orbit is closed</h2>
    <p class="small" style="margin-bottom:10px">These are sent by your reminder service, which checks every minute, so they arrive within about a minute of their time. Setup is a one-off: follow <b>SETUP-NOTIFICATIONS.md</b> in the repo.</p>
    <div class="set-row"><div><div class="h3">Reminder service</div><div class="small">${!_pushLoaded?"Checking…":_pushDoc&&_pushDoc.lastRun?`Working. Last checked ${ago(_pushDoc.lastRun)}${_pushDoc.lastSent?`, last sent a reminder ${ago(_pushDoc.lastSent)}`:""}`:"Not set up yet, or hasn't run since you turned notifications on"}</div></div>
      ${_pushDoc&&_pushDoc.lastRun&&Date.now()-_pushDoc.lastRun<15*6e4?`<span class="chip" style="color:var(--good)">Running</span>`:`<span class="chip">Not running</span>`}</div>
    <div class="h3" style="margin:14px 0 4px">Devices getting reminders</div>
    ${subs.length?subs.map(([id,s])=>`<div class="lrow"><div class="grow"><div class="nm">${esc(s.device||"Device")}${id===DEVICE?" (this one)":""}</div><div class="small">Added ${s.added?fmtDate(ymd(new Date(s.added)),{day:"numeric",month:"short",year:"numeric"}):""}</div></div><button class="btn sm ghost" onclick="removeDevice('${esc(id)}')">Remove</button></div>`).join(""):`<div class="small">${_pushLoaded?"None yet. Turn on notifications on each phone or computer you use.":"Checking…"}</div>`}
    <div class="h3" style="margin:16px 0 4px">Coming up</div>
    ${upcoming.length?upcoming.map(q=>`<div class="lrow"><div class="grow"><div class="nm">${esc(q.title)}</div><div class="small">${esc(q.body)}</div></div><span class="small" style="white-space:nowrap">${new Date(q.at).toLocaleString("en-AU",{weekday:"short",hour:"numeric",minute:"2-digit"})}</span></div>`).join(""):`<div class="small">Nothing in the next 7 days.</div>`}
  </div>`;
}

/* ───────── hooks into the rest of the app ───────── */
const _saveBaseN=save;save=function(){_saveBaseN();scheduleSync();};
const _focusToggleN=focusToggle;focusToggle=function(){_focusToggleN();scheduleSync();};
const _focusSetN=focusSet;focusSet=function(m){_focusSetN(m);scheduleSync();};
const _cloudReadyN=window._cloudReady;
window._cloudReady=async function(id){await _cloudReadyN(id);syncQueue(true);scheduleLocal();updateBadge();};
/* When the app opens: re-check permission, refresh this device's subscription and re-sync */
window.addEventListener("load",()=>{
  setTimeout(async()=>{
    if(lsGet("orbit_notify_on")==="1"&&canNotify()&&Notification.permission!=="granted")lsSet("orbit_notify_on",null);
    if(deviceOn()&&canPush()&&window._fbPushSave){
      try{const reg=await navigator.serviceWorker.ready;const sub=await reg.pushManager.getSubscription();
        if(sub){await window._fbPushSave({subs:{[DEVICE]:Object.assign(sub.toJSON(),{device:deviceName(),added:Date.now()})}});lsSet("orbit_push_ok","1");}}catch(e){}
    }
    syncQueue(true);scheduleLocal();updateBadge();
  },4000);
});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){scheduleLocal();updateBadge();}});
window.renderNotifySettings=renderNotifySettings;
