/* ═══════════════════════════════════════════════
   ORBIT — core, Life tab, Settings
   ═══════════════════════════════════════════════ */
"use strict";

/* ───────── utilities ───────── */
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const pad=n=>String(n).padStart(2,"0");
const ymd=(d=new Date())=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseYmd=s=>{const[y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d);};
const addDays=(s,n)=>{const d=parseYmd(s);d.setDate(d.getDate()+n);return ymd(d);};
const addMonths=(s,n)=>{const d=parseYmd(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(day,last));return ymd(d);};
const daysBetween=(a,b)=>Math.round((parseYmd(b)-parseYmd(a))/86400000);
const fmtTime=t=>{if(!t)return"";const[h,m]=t.split(":").map(Number);return`${h%12||12}:${pad(m)}${h>=12?"pm":"am"}`;};
const fmtDate=(s,opts={day:"numeric",month:"short"})=>parseYmd(s).toLocaleDateString("en-AU",opts);

const IC={
  check:'<svg viewBox="0 0 14 14" fill="none" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.3l2.6 2.6L11 4.4"/></svg>',
  cal:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="3" width="12" height="11" rx="2"/><path d="M5 1.5v3M11 1.5v3M2 7h12"/></svg>',
  timer:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="8" cy="9" r="5.5"/><path d="M8 6v3l2 1.5M6 1.5h4"/></svg>',
  flag:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M3.5 14V2.5h8l-1.6 3 1.6 3h-8"/></svg>',
  repeat:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2.5 7a4.5 4.5 0 0 1 8-2.8L12 6M13.5 9a4.5 4.5 0 0 1-8 2.8L4 10"/><path d="M12 2.5V6H8.5M4 13.5V10h3.5"/></svg>',
  list:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 4h8M6 8h8M6 12h8M2.5 4h.01M2.5 8h.01M2.5 12h.01"/></svg>',
  del:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2.5 4h11M6 4V2.5h4V4M4 4l.7 9.5h6.6L12 4"/></svg>',
  edit:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M10.5 2.5l3 3-8 8h-3v-3z"/></svg>',
  x:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>',
};
const AREA_COLOURS=["#6EE7F9","#B79BFF","#FFB86B","#5EF2B0","#FF6B8B","#FFD166","#7AA2FF","#F78FE0","#9BE15D","#FF8F5A"];
const AVATARS=["🙂","😎","🤓","🧑‍💻","🧑‍🎓","🦊","🐼","🐨","🦁","🐙","🌟"];

/* ───────── state ───────── */
function freshData(){
  return{
    v:4,
    life:{
      areas:[{id:"a_uni",name:"Uni",color:"#6EE7F9"},{id:"a_work",name:"Work",color:"#FFB86B"},{id:"a_home",name:"Home",color:"#5EF2B0"},{id:"a_health",name:"Health",color:"#FF6B8B"},{id:"a_me",name:"Personal",color:"#B79BFF"}],
      tasks:[],courses:[],uni:{scale:"7",estimates:true}
    },
    finance:null, // filled by finance.js defaults
    cfg:{clock:true,showDeadlines:true,showFocus:true,burst:true,credits:true,focus:25,short:5,long:15,until:4,auto:false,sound:true,sessions:0,sessDate:""},
    profile:{photo:null}
  };
}
function normalise(d){
  const f=freshData();
  d=d||{};
  const out={v:4,life:{areas:d.life?.areas||f.life.areas,tasks:d.life?.tasks||[],courses:d.life?.courses||[],uni:Object.assign({scale:"7",estimates:true},d.life?.uni||{})},finance:d.finance||null,cfg:Object.assign({},f.cfg,d.cfg||{}),profile:Object.assign({},f.profile,d.profile||{})};
  out.life.tasks.forEach(t=>{t.subtasks=t.subtasks||[];});
  if(window.financeDefaults)out.finance=window.financeDefaults(out.finance);
  return out;
}
let D=normalise(freshData());
let USER=null;
try{USER=JSON.parse(localStorage.getItem("orbit_user")||"null");}catch(e){}
const localKey=()=>"orbit_v4_"+(USER?.uid||"guest");
let cloudLoaded=false,_saveT=null;

function loadLocal(){
  try{
    const raw=localStorage.getItem(localKey());
    if(raw)return normalise(JSON.parse(raw));
  }catch(e){}
  return null;
}
function save(){
  try{localStorage.setItem(localKey(),JSON.stringify(D));localStorage.removeItem("hsc_v3");}catch(e){}
  if(!cloudLoaded||!window._fbSave)return;
  clearTimeout(_saveT);setSync("busy");
  _saveT=setTimeout(async()=>{const ok=await window._fbSave(D);setSync(ok?"ok":"err");},1200);
}
function setSync(s){
  const dot=$("sync-dot"),l=$("sync-lbl");if(!dot)return;
  dot.className="sync-dot "+(s==="ok"?"ok":s==="busy"?"busy":s==="err"?"err":"");
  l.textContent=s==="ok"?"Synced":s==="busy"?"Saving…":s==="err"?"Not synced":"Connecting…";
}

window._cloudReady=async function(id){
  if(USER?.uid!==id){USER=Object.assign({},USER,{uid:id});}
  const cloud=await window._fbLoad();
  let dirty=false;
  if(cloud&&cloud.v===4&&cloud.life){D=normalise(cloud);}
  else{
    D=loadLocal()||normalise(freshData());
    if(cloud?.profile?.photo)D.profile.photo=cloud.profile.photo;
    dirty=true;
  }
  if(D.profile.photo){try{localStorage.setItem("orbit_photo_"+id,D.profile.photo)}catch(e){}}
  cloudLoaded=true;
  renderAll();showUser(USER);
  if(dirty)save();else setSync("ok");
};
function showUser(u){
  if(!u)return;
  USER=Object.assign({},USER,u);
  renderAvatar($("top-avatar"));
  renderGreeting();
}
window._showUser=showUser;
function renderAvatar(el,photo=D.profile.photo,emoji=USER?.avatar){
  if(!el)return;
  if(photo){el.innerHTML="";const i=new Image();i.src=photo;i.alt="";el.appendChild(i);}
  else el.textContent=emoji||"🙂";
}

/* ───────── dialogs & toast ───────── */
function dlg({title,msg,actions}){
  return new Promise(res=>{
    $("dlg-title").textContent=title;$("dlg-msg").textContent=msg;
    const a=$("dlg-actions");a.innerHTML="";
    actions.forEach(([label,val,cls])=>{const b=document.createElement("button");b.className="btn "+(cls||"");b.textContent=label;b.onclick=()=>{$("dlg").classList.remove("open");res(val);};a.appendChild(b);});
    $("dlg").classList.add("open");a.lastChild.focus();
  });
}
const confirmDlg=(title,msg,yes="Confirm",danger=true)=>dlg({title,msg,actions:[["Cancel",false,"ghost"],[yes,true,danger?"danger":"primary"]]});
const alertDlg=(title,msg)=>dlg({title,msg,actions:[["OK",true,"primary"]]});
let _toastT;
function toast(t){const el=$("toast");el.textContent=t;el.classList.add("show");clearTimeout(_toastT);_toastT=setTimeout(()=>el.classList.remove("show"),2600);}
document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.querySelectorAll(".dlg-back.open").forEach(d=>d.classList.remove("open"));}});

/* ───────── shell ───────── */
function goPage(p){
  document.querySelectorAll(".page").forEach(x=>x.classList.toggle("on",x.id==="page-"+p));
  document.querySelectorAll(".rail-btn[id^=nav-]").forEach(x=>x.classList.toggle("on",x.id==="nav-"+p));
  if(p==="finances"&&window.renderFinance)window.renderFinance();
  if(p==="settings")renderSettings();
  try{sessionStorage.setItem("orbit_page",p)}catch(e){}
  window.scrollTo({top:0});
}
function isLight(){return document.documentElement.getAttribute("data-theme")==="light";}
function toggleTheme(){
  const l=isLight();document.documentElement.setAttribute("data-theme",l?"":"light");
  try{localStorage.setItem("orbit_theme",l?"dark":"light")}catch(e){}
  applyCfg();
}
function renderGreeting(){
  const h=new Date().getHours();
  const part=h<5?"Late night":h<12?"Good morning":h<17?"Good afternoon":"Good evening";
  const name=(USER?.name||"").split(" ")[0];
  $("greet").textContent=name?`${part}, ${name}`:part;
  $("today-line").textContent=new Date().toLocaleDateString("en-AU",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
}
function applyCfg(){
  $("clock").style.display=D.cfg.clock?"":"none";
  $("deadlines-card").style.display=D.cfg.showDeadlines?"":"none";
  $("focus-card").style.display=D.cfg.showFocus?"":"none";
  document.body.classList.toggle("no-credits",!D.cfg.credits);
  $("theme-lbl").textContent=isLight()?"Dark":"Light";
  ["clock","showDeadlines","showFocus","burst","credits","auto","sound"].forEach(k=>{const t=$("st-"+k);if(t)t.classList.toggle("on",!!D.cfg[k]);});
  const sd=$("st-dark");if(sd)sd.classList.toggle("on",!isLight());
}
/* pointer-reactive light */
document.addEventListener("pointermove",e=>{
  const s=document.querySelector(".space");s.style.setProperty("--mx",(e.clientX/innerWidth*100)+"%");s.style.setProperty("--my",(e.clientY/innerHeight*100)+"%");
  const p=e.target.closest&&e.target.closest(".panel.lit");if(p){const r=p.getBoundingClientRect();p.style.setProperty("--px",(e.clientX-r.left)+"px");p.style.setProperty("--py",(e.clientY-r.top)+"px");}
},{passive:true});

/* ═══════════════════ LIFE ═══════════════════ */
let view="active",areaFilter=null,openTask=null;
const areaOf=id=>D.life.areas.find(a=>a.id===id);
const taskDate=t=>t.due||t.created||ymd();
const doneDate=t=>t.doneAt?ymd(new Date(t.doneAt)):null;
function deadlineMs(t){if(!t.due)return null;const d=parseYmd(t.due);if(t.time){const[h,m]=t.time.split(":").map(Number);d.setHours(h,m,0,0);}else d.setHours(23,59,59,0);return d-Date.now();}
function periodRange(p){
  const now=new Date(),t=ymd(now);
  if(p==="day")return[t,t];
  if(p==="month")return[ymd(new Date(now.getFullYear(),now.getMonth(),1)),ymd(new Date(now.getFullYear(),now.getMonth()+1,0))];
  return[`${now.getFullYear()}-01-01`,`${now.getFullYear()}-12-31`];
}
/* A task counts toward a period if it's dated in it, finished in it, or is overdue and still open */
function inPeriod(t,p){
  const[s,e]=periodRange(p),dk=taskDate(t);
  if(t.done){const dd=doneDate(t);return(dd>=s&&dd<=e)||(dk>=s&&dk<=e);}
  if(dk>=s&&dk<=e)return true;
  return !!t.due&&t.due<s;
}
function ringStats(p){const set=D.life.tasks.filter(t=>inPeriod(t,p));return{total:set.length,done:set.filter(t=>t.done).length};}

const RINGS=[
  {p:"day",v:"today",name:"Today",c:"var(--day)",empty:"Nothing due today"},
  {p:"month",v:"month",name:new Date().toLocaleDateString("en-AU",{month:"long"}),c:"var(--month)",empty:"Nothing planned this month"},
  {p:"year",v:"year",name:String(new Date().getFullYear()),c:"var(--year)",empty:"Add tasks to start your year"}
];
const RC=2*Math.PI*52;
function buildRings(){
  const ticks=Array.from({length:60},(_,i)=>{const a=i*6*Math.PI/180,r1=i%5?64:62,r2=67;return`<line class="tick" x1="${70+r1*Math.sin(a)}" y1="${70-r1*Math.cos(a)}" x2="${70+r2*Math.sin(a)}" y2="${70-r2*Math.cos(a)}" stroke-width="${i%5?1:1.6}"/>`;}).join("");
  $("rings").innerHTML=RINGS.map(r=>`
    <button class="ring" id="ring-${r.p}" style="--rc:${r.c}" onclick="setView(view==='${r.v}'?'active':'${r.v}')" aria-label="${r.name} progress">
      <svg viewBox="0 0 140 140" aria-hidden="true">${ticks}
        <circle cx="70" cy="70" r="52" fill="none" stroke="var(--line)" stroke-width="11"/>
        <circle class="arc" id="arc-${r.p}" cx="70" cy="70" r="52" fill="none" stroke="${r.c}" stroke-width="11" stroke-linecap="round" stroke-dasharray="${RC}" stroke-dashoffset="${RC}" transform="rotate(-90 70 70)"/>
        <g class="sat" id="sat-${r.p}" style="transform-origin:70px 70px"><circle cx="70" cy="18" r="7.5" fill="${r.c}" stroke="var(--void)" stroke-width="3.5"/></g>
        <text class="pct" id="pct-${r.p}" x="70" y="76" text-anchor="middle">0%</text>
      </svg>
      <div class="ring-txt"><div class="h2">${esc(r.name)}</div><div class="count" id="cnt-${r.p}"></div><div class="note" id="note-${r.p}"></div></div>
    </button>`).join("");
}
function renderRings(pulse=false){
  RINGS.forEach(r=>{
    const{total,done}=ringStats(r.p),pr=total?done/total:0;
    $("arc-"+r.p).style.strokeDashoffset=RC*(1-pr);
    $("sat-"+r.p).style.transform=`rotate(${pr*360}deg)`;
    $("pct-"+r.p).textContent=Math.round(pr*100)+"%";
    $("cnt-"+r.p).innerHTML=total?`<b>${done}</b> of ${total} done`:r.empty;
    $("note-"+r.p).textContent=total&&done===total?"All clear":total?`${total-done} to go`:"";
    const el=$("ring-"+r.p);el.classList.toggle("full",total>0&&done===total);el.classList.toggle("sel",view===r.v);
    if(pulse){el.classList.remove("pulse");void el.offsetWidth;el.classList.add("pulse");}
  });
}

function setView(v){view=v;document.querySelectorAll("#view-seg button").forEach(b=>b.classList.toggle("on",b.dataset.v===v));renderTasks();renderRings();}
document.addEventListener("click",e=>{const b=e.target.closest("#view-seg button");if(b)setView(b.dataset.v);});

function renderAreaSelects(){
  const opts=`<option value="">No area</option>`+D.life.areas.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join("");
  const q=$("q-area"),cur=q.value;q.innerHTML=opts;q.value=cur&&areaOf(cur)?cur:(areaFilter||"");
  $("area-chips").innerHTML=`<button class="chip area-chip${!areaFilter?" on":""}" onclick="setArea(null)">All areas</button>`+
    D.life.areas.map(a=>`<button class="chip area-chip${areaFilter===a.id?" on":""}" onclick="setArea('${a.id}')"><span class="dot" style="background:${a.color}"></span>${esc(a.name)}</button>`).join("");
  $("areas-list").innerHTML=D.life.areas.length?D.life.areas.map(a=>{const open=D.life.tasks.filter(t=>t.area===a.id&&!t.done).length;
    return`<div class="area-row" tabindex="0" onclick="openAreaModal('${a.id}')" onkeydown="if(event.key==='Enter')openAreaModal('${a.id}')"><span class="dot" style="background:${a.color};box-shadow:0 0 8px ${a.color}"></span><span class="nm">${esc(a.name)}</span><span class="ct">${open} open</span></div>`;}).join(""):`<div class="dl-empty">No areas yet.</div>`;
}
function setArea(id){areaFilter=id;renderAreaSelects();renderTasks();}

function addTask(){
  const raw=$("q-name").value.trim();
  if(!raw){$("q-name").focus();return;}
  const p=window.parseQuick?parseQuick(raw):{name:raw};
  const name=p.name||raw;
  const t={id:uid(),name,area:$("q-area").value||p.area||null,due:$("q-date").value||p.due||null,time:$("q-time").value||p.time||null,
    prio:$("q-prio").classList.contains("on")||!!p.prio,deadline:$("q-dl").classList.contains("on"),repeat:$("q-repeat").value||p.repeat||"",
    desc:$("q-desc").value.trim(),subtasks:[],done:false,doneAt:null,created:ymd()};
  if(t.repeat&&!t.due)t.due=ymd();
  D.life.tasks.push(t);save();
  $("q-name").value="";if(window.renderQuickPreview)renderQuickPreview();$("q-desc").value="";limitWords($("q-desc"));$("q-desc-wrap").hidden=true;$("q-desc-btn").classList.remove("on");$("q-time").value="";$("q-repeat").value="";["q-prio","q-dl"].forEach(i=>$(i).classList.remove("on"));
  renderLife(true);
  toast("Task added");
}
/* Descriptions are capped at 500 words */
const DESC_WORDS=500;
const wordCount=s=>(String(s||"").trim().match(/\S+/g)||[]).length;
function limitWords(el){
  let n=wordCount(el.value);
  if(n>DESC_WORDS){
    const m=[...el.value.matchAll(/\S+/g)][DESC_WORDS-1];
    el.value=el.value.slice(0,m.index+m[0].length);n=DESC_WORDS;
  }
  const c=el.nextElementSibling;
  if(c&&c.classList.contains("word-count")){c.textContent=`${n} / ${DESC_WORDS} words`;c.classList.toggle("full",n>=DESC_WORDS);}
}
function toggleQuickDesc(){
  const w=$("q-desc-wrap"),b=$("q-desc-btn");w.hidden=!w.hidden;b.classList.toggle("on",!w.hidden);b.setAttribute("aria-pressed",!w.hidden);
  if(!w.hidden)$("q-desc").focus();
}
function nextDue(t){
  const base=t.due||ymd();
  return t.repeat==="daily"?addDays(base,1):t.repeat==="weekly"?addDays(base,7):t.repeat==="fortnightly"?addDays(base,14):addMonths(base,1);
}
function toggleDone(id,ev){
  const t=D.life.tasks.find(x=>x.id===id);if(!t)return;
  t.done=!t.done;t.doneAt=t.done?new Date().toISOString():null;
  if(t.done&&t.repeat){
    let due=nextDue(t);while(due<ymd())due=nextDueFrom(t,due);
    t.series=t.series||t.id;
    const n={...t,id:uid(),due,done:false,doneAt:null,created:ymd(),order:undefined,subtasks:t.subtasks.map(s=>({...s,id:uid(),done:false}))};
    D.life.tasks.push(n);t.spawned=n.id;
  }else if(!t.done&&t.spawned){
    const n=D.life.tasks.find(x=>x.id===t.spawned);
    if(n&&!n.done)D.life.tasks=D.life.tasks.filter(x=>x.id!==n.id);
    delete t.spawned;
  }
  if(t.done&&t.subtasks.length)t.subtasks.forEach(s=>s.done=true);
  save();
  if(t.done&&D.cfg.burst&&ev){const r=ev.currentTarget?.getBoundingClientRect?.();if(r)burst(r.left+r.width/2,r.top+r.height/2);}
  const el=document.querySelector(`.task[data-id="${id}"]`);
  if(t.done&&el&&view==="active"){el.classList.add("done","leaving");setTimeout(()=>renderLife(true),420);}
  else renderLife(true);
}
function nextDueFrom(t,from){return nextDue({...t,due:from});}
function delTask(id){D.life.tasks=D.life.tasks.filter(x=>x.id!==id);if(openTask===id)openTask=null;save();renderLife(true);}
function toggleOpen(id,e){if(e&&e.target.closest(".chk"))return;openTask=openTask===id?null:id;renderTasks();if(openTask){const i=document.querySelector(`.task[data-id="${id}"] .t-edit input`);i&&i.focus({preventScroll:true});}}
function saveTask(id){
  const t=D.life.tasks.find(x=>x.id===id);if(!t)return;
  const g=k=>document.querySelector(`.task[data-id="${id}"] [data-k="${k}"]`);
  const name=g("name").value.trim();if(!name){g("name").focus();return;}
  t.name=name;t.desc=g("desc").value.trim();t.due=g("due").value||null;t.time=g("time").value||null;t.area=g("area").value||null;t.repeat=g("repeat").value;
  t.prio=g("prio").classList.contains("on");t.deadline=g("deadline").classList.contains("on");
  if(t.repeat&&!t.due)t.due=ymd();
  openTask=null;save();renderLife(true);
}
function addSub(id){
  const t=D.life.tasks.find(x=>x.id===id);const inp=document.querySelector(`.task[data-id="${id}"] [data-k="sub"]`);
  const n=inp.value.trim();if(!n)return;t.subtasks.push({id:uid(),name:n,done:false});save();renderTasks();
  document.querySelector(`.task[data-id="${id}"] [data-k="sub"]`)?.focus();
}
function toggleSub(id,sid){
  const t=D.life.tasks.find(x=>x.id===id);const s=t.subtasks.find(x=>x.id===sid);s.done=!s.done;save();
  if(t.subtasks.length&&t.subtasks.every(x=>x.done)&&!t.done){toast("Checklist complete. Tick the task when you're ready.");}
  renderTasks();
}
function delSub(id,sid){const t=D.life.tasks.find(x=>x.id===id);t.subtasks=t.subtasks.filter(x=>x.id!==sid);save();renderTasks();}

function cdText(ms){const a=Math.abs(ms),d=Math.floor(a/864e5),h=Math.floor(a/36e5)%24,m=Math.floor(a/6e4)%60,s=Math.floor(a/1e3)%60;
  if(d>=1)return`${d}d ${h}h`;if(h>=1)return`${h}:${pad(m)}:${pad(s)}`;return`${pad(m)}:${pad(s)}`;}
function dueBadge(t){
  if(!t.due)return"";
  if(t.done)return`<span class="badge">${IC.cal}${fmtDate(t.due)}</span>`;
  const ms=deadlineMs(t),today=ymd(),diff=daysBetween(today,t.due);
  const cls=ms<0?"late":ms<2*864e5?"soon":"";
  if(ms<0&&diff<0)return`<span class="badge late">${IC.cal}${-diff}d overdue</span>`;
  if(ms<2*864e5)return`<span class="badge live ${cls}" data-due="${Date.now()+ms}">${IC.timer}<span class="cd">${ms<0?"Overdue ":""}${cdText(ms)}</span></span>`;
  const lbl=diff===0?"Today":diff===1?"Tomorrow":diff<7?parseYmd(t.due).toLocaleDateString("en-AU",{weekday:"long"}):fmtDate(t.due);
  return`<span class="badge">${IC.cal}${lbl}${t.time?", "+fmtTime(t.time):""}</span>`;
}
function taskHTML(t){
  const a=areaOf(t.area),sd=t.subtasks.filter(s=>s.done).length,open=openTask===t.id;
  const areaOpts=`<option value="">No area</option>`+D.life.areas.map(x=>`<option value="${x.id}"${x.id===t.area?" selected":""}>${esc(x.name)}</option>`).join("");
  const rep=[["","Doesn't repeat"],["daily","Every day"],["weekly","Every week"],["fortnightly","Every fortnight"],["monthly","Every month"]].map(([v,l])=>`<option value="${v}"${(t.repeat||"")===v?" selected":""}>${l}</option>`).join("");
  return`<div class="task${t.done?" done":""}${open?" open":""}" data-id="${t.id}" style="--ac:${a?a.color:"var(--line)"}">
    <div class="task-row" onclick="toggleOpen('${t.id}',event)">
      ${!t.done&&view!=="done"?`<span class="drag" data-drag="${t.id}" tabindex="0" role="button" aria-label="Drag to reorder. Use arrow keys to move" title="Drag to reorder"><svg viewBox="0 0 10 16" fill="currentColor"><circle cx="3" cy="3" r="1.3"/><circle cx="7" cy="3" r="1.3"/><circle cx="3" cy="8" r="1.3"/><circle cx="7" cy="8" r="1.3"/><circle cx="3" cy="13" r="1.3"/><circle cx="7" cy="13" r="1.3"/></svg></span>`:""}
      <button class="chk" onclick="event.stopPropagation();toggleDone('${t.id}',event)" aria-label="${t.done?"Mark as not done":"Mark as done"}">${IC.check}</button>
      <div class="t-body"><div class="t-name">${esc(t.name)}</div>${t.desc&&!open?`<div class="t-desc">${esc(t.desc)}</div>`:""}
        <div class="t-meta">${a?`<span class="badge"><span class="dot" style="background:${a.color}"></span>${esc(a.name)}</span>`:""}${dueBadge(t)}${t.prio?`<span class="badge prio">${IC.flag}Priority</span>`:""}${t.repeat?`<span class="badge">${IC.repeat}${{daily:"Daily",weekly:"Weekly",fortnightly:"Fortnightly",monthly:"Monthly"}[t.repeat]}</span>`:""}${t.subtasks.length?`<span class="badge">${IC.list}${sd}/${t.subtasks.length}<span class="t-prog"><i style="width:${sd/t.subtasks.length*100}%"></i></span></span>`:""}${window.streakBadge?streakBadge(t):""}</div>
      </div>
      ${!t.done?`<button class="icon-btn snz" onclick="event.stopPropagation();snooze('${t.id}',1)" title="Snooze to tomorrow" aria-label="Snooze to tomorrow"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M13.5 9.5A5.5 5.5 0 1 1 6.5 2.6 4.3 4.3 0 0 0 13.5 9.5z"/></svg></button>`:""}
    </div>
    ${open?`<div class="t-edit">
      <div class="edit-grid"><input class="inp" data-k="name" value="${esc(t.name)}" maxlength="140" onkeydown="if(event.key==='Enter')saveTask('${t.id}')" aria-label="Task name"><input class="inp" type="date" data-k="due" value="${t.due||""}" aria-label="Due date"><input class="inp" type="time" data-k="time" value="${t.time||""}" aria-label="Due time"></div>
      <textarea class="inp desc-inp" data-k="desc" rows="3" placeholder="Add a description" aria-label="Description" oninput="limitWords(this)">${esc(t.desc||"")}</textarea><div class="word-count">${wordCount(t.desc)} / ${DESC_WORDS} words</div>
      <div class="edit-row"><select class="inp" data-k="area" aria-label="Area">${areaOpts}</select><select class="inp" data-k="repeat" aria-label="Repeat">${rep}</select>
        <button type="button" class="opt-tog${t.prio?" on":""}" data-k="prio" onclick="this.classList.toggle('on')">${IC.flag}Priority</button>
        <button type="button" class="opt-tog opt-dl${t.deadline?" on":""}" data-k="deadline" onclick="this.classList.toggle('on')">${IC.timer}Deadline</button></div>
      <div class="h3" style="margin:6px 0">Checklist</div>
      <div class="subs">${t.subtasks.map(s=>`<label class="sub-item${s.done?" done":""}"><input type="checkbox"${s.done?" checked":""} onchange="toggleSub('${t.id}','${s.id}')"><span>${esc(s.name)}</span><button class="icon-btn" onclick="event.preventDefault();delSub('${t.id}','${s.id}')" aria-label="Remove step">${IC.x}</button></label>`).join("")}</div>
      <div class="sub-add"><input class="inp" data-k="sub" placeholder="Add a step" maxlength="100" onkeydown="if(event.key==='Enter')addSub('${t.id}')"><button class="btn sm" onclick="addSub('${t.id}')">Add step</button></div>
      <div class="edit-actions"><span style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm danger" onclick="delTask('${t.id}')">${IC.del}Delete</button>${!t.done?`<button class="btn sm" onclick="snooze('${t.id}',1)">Snooze to tomorrow</button><button class="btn sm ghost" onclick="snooze('${t.id}',7)">Next week</button>`:""}</span><span style="display:flex;gap:8px"><button class="btn sm ghost" onclick="toggleOpen('${t.id}')">Cancel</button><button class="btn sm primary" onclick="saveTask('${t.id}')">Save changes</button></span></div>
    </div>`:""}
  </div>`;
}
function renderTasks(){
  let list=D.life.tasks.filter(t=>!areaFilter||t.area===areaFilter);
  const box=$("tasks");
  if(view==="done"){
    list=list.filter(t=>t.done).sort((a,b)=>(b.doneAt||"").localeCompare(a.doneAt||""));
    box.innerHTML=list.length?`<div class="group-hd"><span class="h3">Finished</span><span class="small">${list.length}</span></div>`+list.map(taskHTML).join(""):emptyHTML("Nothing finished yet","Tick off a task and it'll show up here.");
    return;
  }
  const per={today:"day",month:"month",year:"year"}[view];
  if(per)list=list.filter(t=>inPeriod(t,per));
  const open=list.filter(t=>!t.done),done=per?list.filter(t=>t.done):[];
  if(!open.length&&!done.length){
    box.innerHTML=view==="active"?emptyHTML("You're all caught up","Add a task above. It'll count toward today's ring if it's due today."):emptyHTML("Nothing here","Tasks dated in this period will show here.");return;
  }
  const today=ymd(),tmr=addDays(today,1),wk=addDays(today,7);
  const groups=[["Overdue",t=>t.due&&deadlineMs(t)<0,"overdue"],["Today",t=>t.due===today],["Tomorrow",t=>t.due===tmr],["Next 7 days",t=>t.due&&t.due>tmr&&t.due<=wk],["Later",t=>t.due&&t.due>wk],["No date",t=>!t.due]];
  const used=new Set();let html="";
  const sortFn=(a,b)=>(a.order!=null&&b.order!=null?a.order-b.order:a.order!=null?-1:b.order!=null?1:0)||(b.prio-a.prio)||((a.due||"9")+(a.time||"99")).localeCompare((b.due||"9")+(b.time||"99"));
  groups.forEach(([n,f,cls])=>{const g=open.filter(t=>!used.has(t.id)&&f(t)).sort(sortFn);g.forEach(t=>used.add(t.id));
    if(g.length)html+=`<div class="group-hd ${cls||""}"><span class="h3">${n}</span><span class="small">${g.length}</span></div><div class="tgroup" data-g="${n}">`+g.map(taskHTML).join("")+`</div>`;});
  if(done.length)html+=`<div class="group-hd"><span class="h3">Done</span><span class="small">${done.length}</span></div>`+done.map(taskHTML).join("");
  box.innerHTML=html;
}
const emptyHTML=(h,p)=>`<div class="empty"><div class="h2">${h}</div><p>${p}</p></div>`;

function renderDeadlines(){
  const list=D.life.tasks.filter(t=>!t.done&&t.deadline&&t.due).sort((a,b)=>deadlineMs(a)-deadlineMs(b)).slice(0,6);
  $("dl-count").textContent=list.length?`${list.length} coming up`:"";
  const C=2*Math.PI*19;
  $("deadlines").innerHTML=list.length?list.map(t=>{
    const ms=deadlineMs(t),days=ms/864e5,p=ms<0?1:Math.max(0,1-days/14),late=ms<0,a=areaOf(t.area);
    const col=late?"var(--bad)":days<3?"var(--warn)":a?a.color:"var(--day)";
    const big=late?"!":days>=1?Math.ceil(days)+"d":Math.ceil(ms/36e5)+"h";
    return`<div class="dl"><svg viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" fill="none" stroke="var(--line)" stroke-width="4"/><circle cx="23" cy="23" r="19" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-p)}" transform="rotate(-90 23 23)"/><text class="num" x="23" y="27.5" text-anchor="middle">${big}</text></svg>
      <div><div class="dl-name">${esc(t.name)}</div><div class="dl-when${late?" late":""}" data-dl="${Date.now()+ms}">${late?"Overdue by "+cdText(ms):"In "+cdText(ms)}</div></div></div>`;
  }).join(""):`<div class="dl-empty">Turn on <b>Deadline</b> when adding a task to count it down here.</div>`;
}
/* live countdowns */
setInterval(()=>{
  document.querySelectorAll(".badge.live").forEach(b=>{const ms=+b.dataset.due-Date.now();b.querySelector(".cd").textContent=(ms<0?"Overdue ":"")+cdText(ms);b.classList.toggle("late",ms<0);});
  document.querySelectorAll("[data-dl]").forEach(b=>{const ms=+b.dataset.dl-Date.now();b.textContent=ms<0?"Overdue by "+cdText(ms):"In "+cdText(ms);});
  if(D.cfg.clock)$("clock").textContent=new Date().toLocaleTimeString("en-AU",{hour:"numeric",minute:"2-digit",second:"2-digit"});
},1000);
/* roll over at midnight */
let _dayKey=ymd();
setInterval(()=>{if(ymd()!==_dayKey){_dayKey=ymd();renderAll();}},30000);

function renderLife(pulse=false){renderAreaSelects();renderRings(pulse);renderTasks();renderDeadlines();renderFocusTasks();if(window.renderLifePlus)renderLifePlus();}

/* ── areas ── */
let _editArea=null,_areaColour=AREA_COLOURS[0];
function openAreaModal(id){
  _editArea=id||null;const a=id?areaOf(id):null;
  $("am-title").textContent=a?"Edit area":"New area";$("am-name").value=a?a.name:"";
  _areaColour=a?a.color:AREA_COLOURS[D.life.areas.length%AREA_COLOURS.length];
  $("am-del").style.display=a?"":"none";
  $("am-swatches").innerHTML=AREA_COLOURS.map(c=>`<button class="sw${c===_areaColour?" on":""}" data-c="${c}" style="background:${c}" onclick="pickAreaColour('${c}')" aria-label="Colour ${c}"></button>`).join("");
  $("area-modal").classList.add("open");setTimeout(()=>$("am-name").focus(),50);
}
function pickAreaColour(c){_areaColour=c;document.querySelectorAll("#am-swatches .sw").forEach(s=>s.classList.toggle("on",s.dataset.c===c));}
function closeAreaModal(){$("area-modal").classList.remove("open");}
function saveArea(){
  const n=$("am-name").value.trim();if(!n){$("am-name").focus();return;}
  if(_editArea){const a=areaOf(_editArea);a.name=n;a.color=_areaColour;}else D.life.areas.push({id:"a_"+uid(),name:n,color:_areaColour});
  save();closeAreaModal();renderLife();
}
function deleteArea(){
  const a=areaOf(_editArea);if(!a)return;
  closeAreaModal();
  confirmDlg(`Delete ${a.name}?`,"Its tasks stay in your list without an area.","Delete area").then(ok=>{
    if(!ok)return;D.life.areas=D.life.areas.filter(x=>x.id!==a.id);D.life.tasks.forEach(t=>{if(t.area===a.id)t.area=null;});
    if(areaFilter===a.id)areaFilter=null;save();renderLife();});
}

/* ── focus timer ── */
const F={mode:"focus",left:0,running:false,endAt:0,count:0,iv:null};
const focusLen=m=>(m==="focus"?D.cfg.focus:m==="short"?D.cfg.short:D.cfg.long)*60;
const FC=2*Math.PI*86;
function buildFocusTicks(){$("focus-ticks").innerHTML=Array.from({length:60},(_,i)=>{const a=i*6*Math.PI/180,r1=i%5?74:71;return`<line x1="${100+r1*Math.sin(a)}" y1="${100-r1*Math.cos(a)}" x2="${100+77*Math.sin(a)}" y2="${100-77*Math.cos(a)}" stroke="var(--line-hi)" stroke-width="${i%5?1:2}"/>`;}).join("");$("focus-arc").setAttribute("stroke-dasharray",FC);}
function focusSessionsToday(){if(D.cfg.sessDate!==ymd()){D.cfg.sessDate=ymd();D.cfg.sessions=0;}return D.cfg.sessions;}
function drawFocus(){
  const tot=focusLen(F.mode),left=F.running?Math.max(0,Math.round((F.endAt-Date.now())/1000)):F.left;
  $("focus-time").textContent=`${pad(Math.floor(left/60))}:${pad(left%60)}`;
  $("focus-arc").style.strokeDashoffset=FC*(1-left/tot);
  $("focus-arc").setAttribute("stroke",F.mode==="focus"?"var(--year)":"var(--good)");
  $("focus-phase").textContent=F.running?(F.mode==="focus"?"Focusing":"On a break"):left<tot?"Paused":F.mode==="focus"?"Ready to focus":"Ready for a break";
  $("focus-go").textContent=F.running?"Pause":left<tot?"Resume":"Start";
  $("sess-count").textContent=focusSessionsToday();
  document.querySelectorAll("#focus-seg button").forEach(b=>b.classList.toggle("on",b.dataset.m===F.mode));
  if(F.running)document.title=`${$("focus-time").textContent} · Orbit`;else document.title="Orbit";
}
function focusSet(m){clearInterval(F.iv);F.mode=m;F.running=false;F.left=focusLen(m);drawFocus();}
function focusToggle(){
  if(F.running){F.left=Math.max(0,Math.round((F.endAt-Date.now())/1000));F.running=false;clearInterval(F.iv);}
  else{if(F.left<=0)F.left=focusLen(F.mode);F.endAt=Date.now()+F.left*1000;F.running=true;F.iv=setInterval(focusTick,250);}
  drawFocus();
}
function focusTick(){if(F.endAt-Date.now()<=0){clearInterval(F.iv);F.running=false;F.left=0;focusDone();}drawFocus();}
function focusReset(){focusSet(F.mode);}
function focusSkip(){focusDone(true);}
function focusDone(skipped){
  if(F.mode==="focus"&&!skipped){focusSessionsToday();D.cfg.sessions++;F.count++;save();
    const tn=$("focus-task").selectedOptions[0];toast(tn&&tn.value?`Session done: ${tn.textContent}`:"Focus session done. Take a break.");}
  if(D.cfg.sound&&!skipped)beep();
  const next=F.mode==="focus"?(F.count>0&&F.count%D.cfg.until===0?"long":"short"):"focus";
  focusSet(next);if(D.cfg.auto&&!skipped)focusToggle();
}
document.addEventListener("click",e=>{const b=e.target.closest("#focus-seg button");if(b)focusSet(b.dataset.m);});
function renderFocusTasks(){
  const s=$("focus-task"),cur=s.value;
  s.innerHTML=`<option value="">What are you working on?</option>`+D.life.tasks.filter(t=>!t.done).slice(0,60).map(t=>`<option value="${t.id}">${esc(t.name)}</option>`).join("");
  s.value=cur;
}
function beep(){try{const c=new(window.AudioContext||window.webkitAudioContext)();[0,.22,.44].forEach((t,i)=>{const o=c.createOscillator(),g=c.createGain();o.frequency.value=[660,880,990][i];o.connect(g);g.connect(c.destination);g.gain.setValueAtTime(.0001,c.currentTime+t);g.gain.exponentialRampToValueAtTime(.2,c.currentTime+t+.02);g.gain.exponentialRampToValueAtTime(.0001,c.currentTime+t+.2);o.start(c.currentTime+t);o.stop(c.currentTime+t+.22);});}catch(e){}}

/* ── burst ── */
function burst(x,y){
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const cv=$("burst"),ctx=cv.getContext("2d"),dpr=devicePixelRatio||1;cv.width=innerWidth*dpr;cv.height=innerHeight*dpr;ctx.scale(dpr,dpr);
  const cs=getComputedStyle(document.documentElement),cols=["--day","--month","--year"].map(v=>cs.getPropertyValue(v).trim());
  const ps=Array.from({length:28},(_,i)=>{const a=Math.random()*Math.PI*2,s=2+Math.random()*4.5;return{x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-1,r:2+Math.random()*2.5,c:cols[i%3],l:1};});
  (function f(){ctx.clearRect(0,0,innerWidth,innerHeight);let alive=false;ps.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.vy+=.12;p.vx*=.97;p.l-=.022;if(p.l>0){alive=true;ctx.globalAlpha=p.l;ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();}});if(alive)requestAnimationFrame(f);else ctx.clearRect(0,0,innerWidth,innerHeight);})();
}

/* ═══════════════════ SETTINGS ═══════════════════ */
function switchSettingsTab(t){
  ["general","profile","notify","data"].forEach(k=>{$("stab-"+k).classList.toggle("on",k===t);$("spanel-"+k).classList.toggle("on",k===t);});
  if(t==="profile")loadProfile();
  if(t==="notify"&&window.renderNotifySettings)renderNotifySettings();
}
function renderSettings(){
  applyCfg();
  ["focus","short","long","until"].forEach(k=>$("st-"+k).value=D.cfg[k]);
  $("st-cur").value=D.finance?.currency||"$";
}
function toggleCfg(k){D.cfg[k]=!D.cfg[k];save();applyCfg();}
function setCfgNum(k,v){const n=Math.max(1,Math.min(180,parseInt(v)||1));D.cfg[k]=n;$("st-"+k).value=n;save();if(!F.running)focusSet(F.mode);}
function setCurrency(v){D.finance.currency=(v||"$").trim()||"$";save();toast("Currency updated");}

/* profile */
let _pPhoto,_pEmoji;
function loadProfile(){
  _pPhoto=D.profile.photo;_pEmoji=USER?.avatar&&AVATARS.includes(USER.avatar)?USER.avatar:(USER?.avatar||"🙂");
  $("prof-name").textContent=USER?.name||"—";$("prof-email").textContent=USER?.email||"—";$("prof-name-inp").value=USER?.name||"";
  drawProfileAvatar();
}
function drawProfileAvatar(){
  renderAvatar($("prof-avatar"),_pPhoto,_pEmoji);
  $("prof-photo-rm").style.display=_pPhoto?"":"none";
  $("prof-avatar-grid").innerHTML=AVATARS.map(a=>`<button class="av-opt${!_pPhoto&&a===_pEmoji?" sel":""}" onclick="pickEmoji('${a}')">${a}</button>`).join("");
}
function pickEmoji(a){_pEmoji=a;_pPhoto=null;drawProfileAvatar();}
function removePhoto(){_pPhoto=null;drawProfileAvatar();}
function resizePhoto(file,size=256){
  return new Promise((res,rej)=>{
    if(!file||!file.type.startsWith("image/"))return rej(new Error("Choose an image file, like a JPG or PNG."));
    const url=URL.createObjectURL(file),img=new Image();
    img.onload=()=>{const s=Math.min(img.width,img.height),c=document.createElement("canvas");c.width=c.height=size;
      c.getContext("2d").drawImage(img,(img.width-s)/2,(img.height-s)/2,s,s,0,0,size,size);URL.revokeObjectURL(url);res(c.toDataURL("image/jpeg",.85));};
    img.onerror=()=>rej(new Error("That image couldn't be read. Try a JPG or PNG."));img.src=url;
  });
}
function pickProfilePhoto(inp){resizePhoto(inp.files[0]).then(d=>{_pPhoto=d;drawProfileAvatar();msg("prof-save-msg","Photo ready. Save your profile to keep it.");}).catch(e=>msg("prof-save-msg",e.message,true));inp.value="";}
function msg(id,t,err){const el=$(id);el.textContent=t;el.style.color=err?"var(--bad)":"var(--good)";el.style.opacity=1;clearTimeout(el._t);el._t=setTimeout(()=>el.style.opacity=0,3500);}
async function saveProfile(){
  const name=$("prof-name-inp").value.trim();if(!name)return msg("prof-save-msg","Enter a display name.",true);
  try{
    if(window._fbUpdateProfile)await window._fbUpdateProfile(name,_pEmoji);
    D.profile.photo=_pPhoto||null;save();
    try{if(_pPhoto)localStorage.setItem("orbit_photo_"+USER.uid,_pPhoto);else localStorage.removeItem("orbit_photo_"+USER.uid);}catch(e){}
    USER.name=name;USER.avatar=_pEmoji;localStorage.setItem("orbit_user",JSON.stringify(USER));
    showUser(USER);$("prof-name").textContent=name;msg("prof-save-msg","Profile saved");
  }catch(e){msg("prof-save-msg","Couldn't save: "+e.message,true);}
}
function authErr(c){return({"auth/wrong-password":"Your current password is incorrect.","auth/invalid-credential":"Your current password is incorrect.","auth/email-already-in-use":"That email is already in use.","auth/invalid-email":"Enter a valid email address.","auth/requires-recent-login":"Sign out and back in, then try again.","auth/weak-password":"Use at least 6 characters."})[c]||"Something went wrong. Try again.";}
function changeEmail(){
  const e=$("prof-email-inp").value.trim(),p=$("prof-email-pass").value;
  if(!e||!p)return msg("prof-email-msg","Enter a new email and your current password.",true);
  if(!window._fbChangeEmail)return msg("prof-email-msg","Not connected yet.",true);
  window._fbChangeEmail(e,p).then(()=>{USER.email=e;localStorage.setItem("orbit_user",JSON.stringify(USER));$("prof-email").textContent=e;$("prof-email-inp").value="";$("prof-email-pass").value="";msg("prof-email-msg","Email updated");}).catch(x=>msg("prof-email-msg",authErr(x.code),true));
}
function changePassword(){
  const c=$("prof-pass-cur").value,n=$("prof-pass-new").value,k=$("prof-pass-con").value;
  if(!c||!n||!k)return msg("prof-pass-msg","Fill in all three fields.",true);
  if(n!==k)return msg("prof-pass-msg","The new passwords don't match.",true);
  if(n.length<6)return msg("prof-pass-msg","Use at least 6 characters.",true);
  if(!window._fbChangePassword)return msg("prof-pass-msg","Not connected yet.",true);
  window._fbChangePassword(c,n).then(()=>{["prof-pass-cur","prof-pass-new","prof-pass-con"].forEach(i=>$(i).value="");msg("prof-pass-msg","Password updated");}).catch(x=>msg("prof-pass-msg",authErr(x.code),true));
}
async function deleteAccount(){
  if(!await confirmDlg("Delete your account?","This permanently deletes your account, tasks and finances.","Continue"))return;
  if(!await confirmDlg("Are you sure?","There's no way to undo this.","Delete forever"))return;
  try{await window._fbDeleteAccount();localStorage.clear();location.href="auth.html";}
  catch(e){alertDlg(e.code==="auth/requires-recent-login"?"Sign in again first":"Couldn't delete account",e.code==="auth/requires-recent-login"?"For security, sign out and back in, then try again.":e.message);}
}
/* data */
function exportData(){const b=new Blob([JSON.stringify(D,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(b);a.download=`orbit-backup-${ymd()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function clearDone(){confirmDlg("Clear finished tasks?","Finished tasks are removed and your rings reset to what's left.","Clear").then(ok=>{if(!ok)return;D.life.tasks=D.life.tasks.filter(t=>!t.done);save();renderLife();toast("Finished tasks cleared");});}
function resetLife(){confirmDlg("Reset Life?","All tasks, areas and courses will be deleted.","Reset").then(ok=>{if(!ok)return;const f=freshData();D.life=f.life;save();renderLife();toast("Life reset");});}
function resetFinance(){confirmDlg("Reset Finances?","Income, payments, budgets, spending and goals will be deleted.","Reset").then(ok=>{if(!ok)return;D.finance=window.financeDefaults(null,true);save();window.renderFinance&&window.renderFinance();toast("Finances reset");});}

/* ═══════════════════ boot ═══════════════════ */
function renderAll(){applyCfg();renderGreeting();renderLife();if(!F.running)focusSet(F.mode);if(window.renderFinance)window.renderFinance();if($("page-settings").classList.contains("on"))renderSettings();}
window.addEventListener("DOMContentLoaded",()=>{
  D=loadLocal()||normalise(freshData());
  buildRings();buildFocusTicks();
  $("q-date").value="";
  if(USER)showUser(USER);
  renderAll();
  try{const p=sessionStorage.getItem("orbit_page");if(p&&p!=="life")goPage(p);}catch(e){}
});
