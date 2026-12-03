/* ═══════════════════════════════════════════════
   ORBIT — Life extras
   Natural-language quick add, snooze, drag to reorder,
   habit streaks, calendar, timetable, courses + WAM/GPA
   ═══════════════════════════════════════════════ */
"use strict";

const L=()=>D.life;
const DAY_NAMES=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const DAY_FULL=["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const monIdx=d=>(d.getDay()+6)%7;                 // Monday = 0
const weekStart=s=>addDays(s,-monIdx(parseYmd(s)));
const toMin=t=>{const[h,m]=(t||"0:0").split(":").map(Number);return h*60+m;};
const IC2={
  flame:'<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8.6 1.2c.3 2.2-.8 3.4-1.9 4.6C5.6 7 4.5 8.2 4.5 10.1A3.6 3.6 0 0 0 8 14a3.7 3.7 0 0 0 3.7-3.8c0-1.3-.6-2.3-1.2-3 .1.9-.3 1.7-1 2 .5-2.5-.2-5.9-.9-8z"/></svg>',
  plus:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
  left:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 3L5 8l5 5"/></svg>',
  right:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 3l5 5-5 5"/></svg>',
  pin:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 14.5s4.5-4.2 4.5-7.7a4.5 4.5 0 0 0-9 0c0 3.5 4.5 7.7 4.5 7.7z"/><circle cx="8" cy="6.8" r="1.6"/></svg>'
};

/* ═════════ Natural-language quick add ═════════
   "ECON essay plan fri 5pm #uni !"  →  due Friday, 5:00pm, area Uni, priority
   Dates: today, tonight, tomorrow/tmr, mon…sun, next fri, in 3 days, next week, 12/3, 3 dec
   Times: 5pm, 5:30pm, 17:00, at 9
   Area:  #name (matches the start of an area name)
   Priority: ! or !!
   Repeat: daily, weekly, fortnightly, monthly, every day/week/fortnight/month, every mon */
const MONTHS=["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];
const WD=["mon","tue","wed","thu","fri","sat","sun"];
function nextWeekday(i,forceNext){const t=ymd(),d=monIdx(parseYmd(t));let diff=(i-d+7)%7;if(diff===0&&forceNext)diff=7;return addDays(t,diff);}
function parseQuick(raw){
  let s=" "+raw+" ";const out={};
  const take=(re,fn)=>{const m=s.match(re);if(!m)return false;const r=fn(m);if(r===false)return false;s=s.replace(m[0]," ");return true;};
  // repeat
  take(/\s(every\s+(day|weekday|week|fortnight|month)|daily|weekly|fortnightly|monthly)\s/i,m=>{
    const w=(m[2]||m[1]).toLowerCase();out.repeat={day:"daily",weekday:"daily",daily:"daily",week:"weekly",weekly:"weekly",fortnight:"fortnightly",fortnightly:"fortnightly",month:"monthly",monthly:"monthly"}[w];});
  take(/\severy\s+(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)[a-z]*\s/i,m=>{out.repeat="weekly";out.due=nextWeekday(WD.indexOf(m[1].slice(0,3).toLowerCase()));});
  // area
  take(/\s#([\w-]+)\s/,m=>{const q=m[1].toLowerCase();const a=L().areas.find(x=>x.name.toLowerCase()===q)||L().areas.find(x=>x.name.toLowerCase().replace(/\s+/g,"").startsWith(q));if(!a)return false;out.area=a.id;});
  // priority
  take(/\s(!!?|!high|!important)\s/i,()=>{out.prio=true;});
  // time
  take(/\s(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\s/i,m=>{let h=+m[1]%12;if(m[3].toLowerCase()==="pm")h+=12;if(h>23||+(m[2]||0)>59)return false;out.time=`${pad(h)}:${m[2]||"00"}`;});
  if(!out.time)take(/\s(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\s/,m=>{out.time=`${pad(+m[1])}:${m[2]}`;});
  if(!out.time)take(/\sat\s+(\d{1,2})\s/i,m=>{let h=+m[1];if(h<1||h>12)return false;if(h<8)h+=12;out.time=`${pad(h)}:00`;});
  // date
  if(!out.due){
    take(/\s(today|tonight)\s/i,m=>{out.due=ymd();if(m[1].toLowerCase()==="tonight"&&!out.time)out.time="20:00";})||
    take(/\s(tomorrow|tmrw|tmr|tmw)\s/i,()=>{out.due=addDays(ymd(),1);})||
    take(/\sin\s+(\d{1,3})\s+(day|days|week|weeks)\s/i,m=>{out.due=addDays(ymd(),+m[1]*(m[2].startsWith("week")?7:1));})||
    take(/\snext\s+week\s/i,()=>{out.due=addDays(ymd(),7);})||
    take(/\s(next\s+)?(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day|sday|nesday|rsday|urday)?\s/i,m=>{const i=WD.indexOf(m[2].slice(0,3).toLowerCase());let d=nextWeekday(i,!!m[1]);out.due=d;})||
    take(/\s(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s/i,m=>{out.due=dateFromDM(+m[1],MONTHS.indexOf(m[2].slice(0,3).toLowerCase()));return!!out.due;})||
    take(/\s(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+(\d{1,2})\s/i,m=>{out.due=dateFromDM(+m[2],MONTHS.indexOf(m[1].slice(0,3).toLowerCase()));return!!out.due;})||
    take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s/,m=>{let y=m[3]?+m[3]:null;if(y&&y<100)y+=2000;out.due=dateFromDM(+m[1],+m[2]-1,y);return!!out.due;});
  }
  if(out.time&&!out.due)out.due=ymd();
  out.name=s.replace(/\s+/g," ").trim();
  return out;
}
function dateFromDM(d,m,y){
  if(m<0||m>11||d<1||d>31)return null;
  const now=new Date();let yr=y||now.getFullYear();
  let dt=new Date(yr,m,d);if(dt.getMonth()!==m)return null;
  if(!y&&ymd(dt)<ymd())dt=new Date(yr+1,m,d);
  return ymd(dt);
}
function renderQuickPreview(){
  const box=$("nl-preview");if(!box)return;
  const raw=$("q-name").value.trim();
  if(!raw){box.innerHTML="";return;}
  const p=parseQuick(raw),chips=[];
  if(p.due){const diff=daysBetween(ymd(),p.due);chips.push(IC.cal+(diff===0?"Today":diff===1?"Tomorrow":diff>1&&diff<7?DAY_FULL[monIdx(parseYmd(p.due))]:fmtDate(p.due,{weekday:"short",day:"numeric",month:"short"})));}
  if(p.time)chips.push(IC.timer+fmtTime(p.time));
  if(p.area){const a=areaOf(p.area);chips.push(`<span class="dot" style="background:${a.color}"></span>${esc(a.name)}`);}
  if(p.prio)chips.push(IC.flag+"Priority");
  if(p.repeat)chips.push(IC.repeat+{daily:"Daily",weekly:"Weekly",fortnightly:"Fortnightly",monthly:"Monthly"}[p.repeat]);
  box.innerHTML=chips.length?`<span class="small">Will add “${esc(p.name||raw)}”</span>`+chips.map(c=>`<span class="badge nl">${c}</span>`).join(""):"";
}

/* ═════════ Snooze ═════════ */
function snooze(id,days){
  const t=L().tasks.find(x=>x.id===id);if(!t)return;
  const base=t.due&&t.due>ymd()?t.due:ymd();
  t.due=addDays(base,days);t.order=undefined;
  if(openTask===id)openTask=null;
  save();renderLife(true);
  toast(`Snoozed to ${days===1&&base===ymd()?"tomorrow":fmtDate(t.due,{weekday:"short",day:"numeric",month:"short"})}`);
}

/* ═════════ Drag to reorder (within a group) ═════════ */
let _drag=null;
document.addEventListener("pointerdown",e=>{
  const h=e.target.closest(".drag");if(!h)return;
  const el=h.closest(".task"),grp=el&&el.parentElement;if(!grp||!grp.classList.contains("tgroup"))return;
  e.preventDefault();
  _drag={el,grp,id:el.dataset.id,startY:e.clientY,moved:false};
  el.classList.add("dragging");h.setPointerCapture(e.pointerId);
});
document.addEventListener("pointermove",e=>{
  if(!_drag)return;
  _drag.moved=true;
  const sibs=[..._drag.grp.querySelectorAll(".task:not(.dragging)")];
  const after=sibs.find(s=>{const r=s.getBoundingClientRect();return e.clientY<r.top+r.height/2;});
  if(after)_drag.grp.insertBefore(_drag.el,after);else _drag.grp.appendChild(_drag.el);
});
function endDrag(){
  if(!_drag)return;const{grp,el,moved}=_drag;_drag=null;el.classList.remove("dragging");
  if(!moved)return;
  [...grp.querySelectorAll(".task")].forEach((n,i)=>{const t=L().tasks.find(x=>x.id===n.dataset.id);if(t)t.order=i;});
  save();renderLife();
}
document.addEventListener("pointerup",endDrag);
document.addEventListener("pointercancel",endDrag);
document.addEventListener("keydown",e=>{
  const h=e.target.closest&&e.target.closest(".drag");if(!h||(e.key!=="ArrowUp"&&e.key!=="ArrowDown"))return;
  e.preventDefault();
  const el=h.closest(".task"),grp=el.parentElement,list=[...grp.querySelectorAll(".task")],i=list.indexOf(el),j=i+(e.key==="ArrowUp"?-1:1);
  if(j<0||j>=list.length)return;
  const ids=list.map(n=>n.dataset.id);[ids[i],ids[j]]=[ids[j],ids[i]];
  ids.forEach((id,k)=>{const t=L().tasks.find(x=>x.id===id);if(t)t.order=k;});
  save();renderLife();
  document.querySelector(`.task[data-id="${el.dataset.id}"] .drag`)?.focus();
});

/* ═════════ Habit streaks ═════════ */
const seriesKey=t=>t.repeat?(t.series||("n:"+t.repeat+":"+t.name.trim().toLowerCase())):null;
function periodKey(s,rep){
  const d=parseYmd(s);
  if(rep==="daily")return s;
  if(rep==="weekly")return weekStart(s);
  if(rep==="fortnightly")return String(Math.floor(daysBetween("2024-01-01",weekStart(s))/14));
  return s.slice(0,7);
}
function prevPeriod(k,rep){
  if(rep==="daily")return addDays(k,-1);
  if(rep==="weekly")return addDays(k,-7);
  if(rep==="fortnightly")return String(+k-1);
  const[y,m]=k.split("-").map(Number);const d=new Date(y,m-2,1);return`${d.getFullYear()}-${pad(d.getMonth()+1)}`;
}
function habitInfo(key){
  const all=L().tasks.filter(t=>seriesKey(t)===key);if(!all.length)return null;
  const rep=all[all.length-1].repeat;
  const doneKeys=new Set(all.filter(t=>t.done&&t.due).map(t=>periodKey(t.due,rep)));
  let k=periodKey(ymd(),rep);if(!doneKeys.has(k))k=prevPeriod(k,rep);
  let streak=0;while(doneKeys.has(k)){streak++;k=prevPeriod(k,rep);}
  // best streak
  const sorted=[...doneKeys].sort();let best=0,run=0,prev=null;
  sorted.forEach(x=>{run=prev&&prevPeriod(x,rep)===prev?run+1:1;best=Math.max(best,run);prev=x;});
  const days=new Set(all.filter(t=>t.done).map(t=>doneDate(t)));
  const open=all.find(t=>!t.done);
  return{key,rep,streak,best,days,open,name:(open||all[all.length-1]).name,area:(open||all[all.length-1]).area,total:all.filter(t=>t.done).length};
}
const unitOf=(rep,n)=>({daily:"day",weekly:"week",fortnightly:"fortnight",monthly:"month"}[rep])+(n===1?"":"s");
function streakBadge(t){
  if(!t.repeat||t.done)return"";
  const h=habitInfo(seriesKey(t));if(!h||!h.streak)return"";
  return`<span class="badge streak" title="${h.streak} ${unitOf(h.rep,h.streak)} in a row">${IC2.flame}${h.streak}</span>`;
}
function renderHabits(){
  const box=$("habits");if(!box)return;
  const keys=[...new Set(L().tasks.filter(t=>t.repeat&&!t.done).map(seriesKey))];
  const list=keys.map(habitInfo).filter(Boolean);
  $("habit-count").textContent=list.length?`${list.length} active`:"";
  if(!list.length){box.innerHTML=`<div class="dl-empty">Repeating tasks show up here with a streak. Try “gym every mon” or “read daily”.</div>`;return;}
  const today=ymd(),start=addDays(weekStart(today),-11*7);
  box.innerHTML=list.map(h=>{
    const a=areaOf(h.area),col=a?a.color:"var(--day)";
    let cells="";for(let i=0;i<84;i++){const d=addDays(start,i);const on=h.days.has(d),fut=d>today;cells+=`<i class="${on?"on":""}${fut?" fut":""}${d===today?" now":""}" title="${fmtDate(d,{weekday:"short",day:"numeric",month:"short"})}${on?": done":""}"></i>`;}
    return`<div class="habit" style="--hc:${col}"><div class="habit-top"><span class="nm">${esc(h.name)}</span><span class="habit-streak${h.streak?"":" zero"}">${IC2.flame}${h.streak} ${unitOf(h.rep,h.streak)}</span></div>
      <div class="habit-grid" aria-label="Last 12 weeks">${cells}</div>
      <div class="small">Best ${h.best} ${unitOf(h.rep,h.best)} · done ${h.total} time${h.total===1?"":"s"}</div></div>`;
  }).join("");
}

/* ═════════ Life views ═════════ */
let lifeView="tasks";
try{lifeView=sessionStorage.getItem("orbit_lv")||"tasks";}catch(e){}
function setLifeView(v){
  lifeView=v;try{sessionStorage.setItem("orbit_lv",v)}catch(e){}
  document.querySelectorAll("#life-views button").forEach(b=>{b.classList.toggle("on",b.dataset.lv===v);b.setAttribute("aria-selected",b.dataset.lv===v);});
  renderLife();
}
document.addEventListener("click",e=>{const b=e.target.closest("#life-views button");if(b)setLifeView(b.dataset.lv);});
function renderLifePlus(){
  renderHabits();
  ["tasks","calendar","timetable","courses"].forEach(k=>{const el=$("lv-"+k);if(el)el.hidden=k!==lifeView;});
  document.querySelectorAll("#life-views button").forEach(b=>b.classList.toggle("on",b.dataset.lv===lifeView));
  if(lifeView==="calendar")renderCalendar();
  if(lifeView==="timetable")renderTimetable();
  if(lifeView==="courses")renderCourses();
}
/* Jump from calendar/timetable to adding a task on a given day */
function addTaskOn(date,time){
  setLifeView("tasks");$("q-date").value=date;if(time)$("q-time").value=time;
  $("q-name").focus();$("quick").scrollIntoView({behavior:"smooth",block:"center"});
}

/* ═════════ Calendar ═════════ */
let calMonth=ymd().slice(0,7),calSel=ymd();
function dayStats(d){
  const set=L().tasks.filter(t=>taskDate(t)===d||doneDate(t)===d);
  return{set,total:set.length,done:set.filter(t=>t.done).length};
}
function calShift(n){const[y,m]=calMonth.split("-").map(Number);const d=new Date(y,m-1+n,1);calMonth=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;renderCalendar();}
function calToday(){calMonth=ymd().slice(0,7);calSel=ymd();renderCalendar();}
function calPick(d){calSel=d;renderCalendar();}
function renderCalendar(){
  const box=$("lv-calendar");if(!box)return;
  const[y,m]=calMonth.split("-").map(Number),first=`${calMonth}-01`,today=ymd();
  const start=weekStart(first),last=ymd(new Date(y,m,0)),end=addDays(weekStart(last),6);
  const R=2*Math.PI*9;
  let cells="";
  for(let d=start;d<=end;d=addDays(d,1)){
    const st=dayStats(d),inMonth=d.slice(0,7)===calMonth,p=st.total?st.done/st.total:0;
    const dots=st.set.slice(0,3).map(t=>{const a=areaOf(t.area);return`<span class="cal-item${t.done?" done":""}"><span class="dot" style="background:${a?a.color:"var(--faint)"}"></span>${esc(t.name)}</span>`;}).join("");
    cells+=`<button class="cal-day${inMonth?"":" out"}${d===today?" today":""}${d===calSel?" sel":""}${d<today?" past":""}" onclick="calPick('${d}')" aria-label="${fmtDate(d,{weekday:"long",day:"numeric",month:"long"})}, ${st.total} task${st.total===1?"":"s"}">
      <span class="cal-top"><span class="cal-num">${parseYmd(d).getDate()}</span>${st.total?`<svg class="cal-ring" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="var(--line)" stroke-width="3"/><circle cx="12" cy="12" r="9" fill="none" stroke="var(--day)" stroke-width="3" stroke-linecap="round" stroke-dasharray="${R}" stroke-dashoffset="${R*(1-p)}" transform="rotate(-90 12 12)"/></svg>`:""}</span>
      <span class="cal-items">${dots}${st.total>3?`<span class="small">+${st.total-3} more</span>`:""}</span></button>`;
  }
  const sel=dayStats(calSel),sp=sel.total?sel.done/sel.total:0,BR=2*Math.PI*40;
  const prevOpen=openTask;
  box.innerHTML=`<div class="cal-wrap">
    <div class="panel cal-panel">
      <div class="panel-hd"><h2 class="h2">${parseYmd(first).toLocaleDateString("en-AU",{month:"long",year:"numeric"})}</h2>
        <div class="cal-nav"><button class="icon-btn" onclick="calShift(-1)" aria-label="Previous month">${IC2.left}</button><button class="btn sm" onclick="calToday()">Today</button><button class="icon-btn" onclick="calShift(1)" aria-label="Next month">${IC2.right}</button></div></div>
      <div class="cal-grid">${DAY_NAMES.map(n=>`<div class="cal-dow">${n}</div>`).join("")}${cells}</div>
    </div>
    <div class="panel cal-side">
      <div class="cal-side-hd">
        <svg viewBox="0 0 100 100" class="cal-big-ring"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="50" cy="50" r="40" fill="none" stroke="var(--day)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${BR}" stroke-dashoffset="${BR*(1-sp)}" transform="rotate(-90 50 50)"/><text x="50" y="57" text-anchor="middle" class="num" style="font-size:${sp>=1?16:19}px;fill:var(--text)">${Math.round(sp*100)}%</text></svg>
        <div><h2 class="h2">${fmtDate(calSel,{weekday:"long",day:"numeric",month:"long"})}</h2><div class="small">${sel.total?`${sel.done} of ${sel.total} done`:"Nothing on this day"}</div></div>
      </div>
      <div class="tasks cal-tasks">${sel.set.map(taskHTML).join("")||""}</div>
      <button class="btn sm" onclick="addTaskOn('${calSel}')">${IC2.plus}Add a task on this day</button>
    </div></div>`;
  openTask=prevOpen;
}

/* ═════════ Courses, grades, WAM/GPA ═════════ */
const BANDS=[["HD",85,7,4],["D",75,6,3],["CR",65,5,2],["P",50,4,1],["F",0,0,0]];
const bandOf=m=>BANDS.find(b=>m>=b[1]);
const COURSE_COLOURS=["#6EE7F9","#B79BFF","#FFB86B","#5EF2B0","#FF6B8B","#7AA2FF","#F78FE0","#FFD166"];
const CLASS_TYPES=["Lecture","Tutorial","Lab","Workshop","Seminar","Other"];
const courseOf=id=>L().courses.find(c=>c.id===id);
function courseStats(c){
  const as=c.assess||[],marked=as.filter(a=>a.mark!==""&&a.mark!=null&&!isNaN(+a.mark));
  const wMarked=marked.reduce((s,a)=>s+(+a.weight||0),0),wAll=as.reduce((s,a)=>s+(+a.weight||0),0);
  const earned=marked.reduce((s,a)=>s+(+a.mark)*(+a.weight||0)/100,0);
  const avg=wMarked?earned/wMarked*100:null;
  const remaining=Math.max(0,100-wMarked);
  const target=+c.target||0;
  const need=remaining>0?(target-earned)/remaining*100:null;
  let final=c.final!==""&&c.final!=null&&!isNaN(+c.final)?+c.final:(wMarked>=99.9?earned:null);
  const estimate=final!=null?final:avg;
  return{as,marked,wMarked,wAll,earned,avg,remaining,need,final,estimate};
}
function wamGpa(includeEst){
  let w=0,u=0,g=0;
  L().courses.forEach(c=>{const s=courseStats(c),m=c.status==="done"?s.final:includeEst?s.estimate:null;if(m==null)return;const uoc=+c.uoc||0;w+=m*uoc;u+=uoc;g+=bandOf(m)[L().uni.scale==="4"?3:2]*uoc;});
  return u?{wam:w/u,gpa:g/u,uoc:u}:null;
}
let _openCourse=null;
function renderCourses(){
  const box=$("lv-courses");if(!box)return;
  const cs=L().courses,uni=L().uni;
  const res=wamGpa(uni.estimates),done=wamGpa(false);
  const scaleMax=uni.scale==="4"?4:7;
  box.innerHTML=`
  <div class="panel uni-summary">
    <div class="uni-stat"><span class="lbl">WAM</span><span class="uni-big">${res?res.wam.toFixed(1):"—"}</span><span class="small">${res?`${bandOf(res.wam)[0]} average across ${res.uoc} credit points`:"Add a course with marks to see your WAM"}</span></div>
    <div class="uni-stat"><span class="lbl">GPA</span><span class="uni-big">${res?res.gpa.toFixed(2):"—"}<small> / ${scaleMax}</small></span><span class="small">${done&&uni.estimates&&res&&done.uoc!==res.uoc?`Completed courses only: ${done.gpa.toFixed(2)}`:"Weighted by credit points"}</span></div>
    <div class="uni-opts">
      <div class="seg"><button class="${uni.scale==="7"?"on":""}" onclick="uniSet('scale','7')">7-point</button><button class="${uni.scale==="4"?"on":""}" onclick="uniSet('scale','4')">4-point</button></div>
      <label class="mini-tog"><div class="toggle${uni.estimates?" on":""}" role="switch" tabindex="0" aria-checked="${!!uni.estimates}" onclick="uniSet('estimates',!L().uni.estimates)"></div>Include this term's marks so far</label>
      <span class="small">Bands: HD 85+, D 75+, CR 65+, P 50+. Check your uni's rules, as some calculate these differently.</span>
    </div>
  </div>

  <form class="panel add-course" onsubmit="addCourse();return false;" autocomplete="off">
    <h2 class="h2">Add a course</h2>
    <div class="course-form">
      <input class="inp" id="co-code" maxlength="12" placeholder="Code, e.g. COMP1511" aria-label="Course code">
      <input class="inp" id="co-name" maxlength="60" placeholder="Name, e.g. Programming Fundamentals" aria-label="Course name">
      <input class="inp" id="co-uoc" type="number" min="0" max="48" value="6" aria-label="Credit points" title="Credit points (units of credit)">
      <input class="inp" id="co-term" maxlength="20" placeholder="Term, e.g. T1 2027" aria-label="Term">
      <input class="inp" id="co-target" type="number" min="0" max="100" value="75" aria-label="Target mark" title="Target mark">
      <input class="inp" id="co-final" type="number" min="0" max="100" placeholder="Final mark if finished" aria-label="Final mark, if already finished">
      <button class="btn primary sm" type="submit" style="height:40px">Add course</button>
    </div>
    <p class="small">Credit points (units of credit) weight your WAM. Enter a final mark to add a course you've already finished.</p>
  </form>

  <div class="courses">${cs.length?cs.map(courseCard).join(""):`<div class="empty"><div class="h2">No courses yet</div><p>Add your courses to track marks, see what you need on the final, and build your timetable.</p></div>`}</div>`;
}
function courseCard(c){
  const s=courseStats(c),col=c.color,open=_openCourse===c.id;
  const tgtBand=bandOf(+c.target||0)[0];
  let needTxt="";
  if(c.status==="done")needTxt=s.final!=null?`Final mark <b>${s.final.toFixed(1)}</b> (${bandOf(s.final)[0]})`:"Enter your final mark below";
  else if(!s.as.length)needTxt="Add your assessments and their weightings";
  else if(s.wMarked===0)needTxt=`Aiming for <b>${c.target}</b> (${tgtBand}). No marks back yet`;
  else if(s.remaining<=0.1)needTxt=`Course total <b>${s.earned.toFixed(1)}</b> (${bandOf(s.earned)[0]})`;
  else if(s.need<=0)needTxt=`You've already locked in your ${tgtBand} target of ${c.target}`;
  else if(s.need>100)needTxt=`<span class="bad">${c.target} is out of reach</span>. Max possible is ${(s.earned+s.remaining).toFixed(1)}`;
  else needTxt=`Need an average of <b>${s.need.toFixed(1)}%</b> on the remaining ${s.remaining.toFixed(0)}% to get ${c.target} (${tgtBand})`;
  const lost=s.wMarked-s.earned;
  return`<div class="panel course${c.status==="done"?" finished":""}" style="--cc:${col}">
    <div class="course-hd">
      <span class="course-dot"></span>
      <div class="grow"><div class="h2">${esc(c.code||"Course")}</div><div class="small">${esc(c.name||"")}${c.term?` · ${esc(c.term)}`:""} · ${+c.uoc||0} credit points</div></div>
      <div class="course-mark"><span class="num">${s.estimate!=null?s.estimate.toFixed(1):"—"}</span><span class="small">${c.status==="done"?"final":s.estimate!=null?"so far":""}${s.estimate!=null?` · ${bandOf(s.estimate)[0]}`:""}</span></div>
    </div>
    <div class="course-bar" title="Marks earned, lost, and still to come">${s.earned?`<i class="earned" style="width:${s.earned}%"></i>`:""}${lost>0?`<i class="lost" style="width:${lost}%"></i>`:""}</div>
    <div class="course-need small">${needTxt}</div>
    <button class="btn sm ghost course-toggle" onclick="toggleCourse('${c.id}')" aria-expanded="${open}">${open?"Hide details":`Assessments (${s.as.length}) and classes (${(c.classes||[]).length})`}</button>
    ${open?courseDetail(c,s):""}
  </div>`;
}
function courseDetail(c,s){
  return`<div class="course-detail">
    <table class="bill-table assess-table"><thead><tr><th>Assessment</th><th class="r">Weight</th><th>Due</th><th class="r">Mark %</th><th></th></tr></thead><tbody>
    ${s.as.map(a=>`<tr><td class="nm">${esc(a.name)}</td><td class="r">${+a.weight||0}%</td><td>${a.due?fmtDate(a.due,{day:"numeric",month:"short"}):"—"}</td>
      <td class="r"><input class="inp mark-inp" type="number" min="0" max="100" step="0.1" value="${a.mark??""}" placeholder="—" aria-label="Mark for ${esc(a.name)}" onchange="setMark('${c.id}','${a.id}',this.value)"></td>
      <td><button class="icon-btn" onclick="delAssess('${c.id}','${a.id}')" aria-label="Delete assessment">${IC.del}</button></td></tr>`).join("")||`<tr><td colspan="5" class="small">No assessments yet.</td></tr>`}
    </tbody></table>
    <div class="small" style="margin:6px 0 0">${s.wAll!==100&&s.as.length?`Weightings add up to ${s.wAll}%. They usually total 100%.`:""}</div>
    <form class="add-inline assess-form" onsubmit="addAssess('${c.id}',this);return false;" autocomplete="off">
      <input class="inp" name="n" maxlength="60" placeholder="Assessment, e.g. Assignment 1" aria-label="Assessment name">
      <input class="inp" name="w" type="number" min="0" max="100" step="0.5" placeholder="Weight %" aria-label="Weight">
      <input class="inp" name="d" type="date" aria-label="Due date">
      <label class="mini-tog"><input type="checkbox" name="t" checked> Add to tasks</label>
      <button class="btn sm" type="submit" style="height:40px">Add</button>
    </form>

    <div class="h3" style="margin:18px 0 8px">Classes</div>
    <div class="class-chips">${(c.classes||[]).map(k=>`<span class="chip class-chip">${esc(k.type)} · ${DAY_NAMES[k.day]} ${fmtTime(k.start)}–${fmtTime(k.end)}${k.loc?` · ${esc(k.loc)}`:""}<button class="icon-btn" onclick="delClass('${c.id}','${k.id}')" aria-label="Remove class">${IC.x}</button></span>`).join("")||`<span class="small">No classes yet. They appear on your timetable.</span>`}</div>
    ${classForm(c.id)}

    <div class="course-foot">
      <div class="field"><label>Target mark</label><input class="inp" type="number" min="0" max="100" value="${c.target}" onchange="courseSet('${c.id}','target',this.value)"></div>
      <div class="field"><label>Credit points</label><input class="inp" type="number" min="0" max="48" value="${c.uoc}" onchange="courseSet('${c.id}','uoc',this.value)"></div>
      <div class="field"><label>Final mark</label><input class="inp" type="number" min="0" max="100" step="0.1" value="${c.final??""}" placeholder="${s.final!=null&&(c.final===""||c.final==null)?s.final.toFixed(1):"Auto"}" onchange="courseSet('${c.id}','final',this.value)"></div>
      <label class="mini-tog"><div class="toggle${c.status==="done"?" on":""}" role="switch" tabindex="0" aria-checked="${c.status==="done"}" onclick="courseSet('${c.id}','status',L().courses.find(x=>x.id==='${c.id}').status==='done'?'current':'done')"></div>Finished</label>
      <button class="btn sm danger" onclick="delCourse('${c.id}')">Delete course</button>
    </div>
  </div>`;
}
function classForm(courseId){
  const courseSel=courseId?"":`<select class="inp" name="c" aria-label="Course">${L().courses.map(c=>`<option value="${c.id}">${esc(c.code||c.name)}</option>`).join("")}</select>`;
  return`<form class="add-inline class-form${courseId?"":" with-course"}" onsubmit="addClass(${courseId?`'${courseId}'`:"null"},this);return false;" autocomplete="off">
    ${courseSel}
    <select class="inp" name="type" aria-label="Class type">${CLASS_TYPES.map(t=>`<option>${t}</option>`).join("")}</select>
    <select class="inp" name="day" aria-label="Day">${DAY_FULL.map((d,i)=>`<option value="${i}">${d}</option>`).join("")}</select>
    <input class="inp" name="s" type="time" value="09:00" aria-label="Start time">
    <input class="inp" name="e" type="time" value="11:00" aria-label="End time">
    <input class="inp" name="loc" maxlength="40" placeholder="Room" aria-label="Location">
    <button class="btn sm" type="submit" style="height:40px">Add class</button>
  </form>`;
}
function uniSet(k,v){L().uni[k]=v;save();renderCourses();}
function toggleCourse(id){_openCourse=_openCourse===id?null:id;renderCourses();}
function addCourse(){
  const code=$("co-code").value.trim().toUpperCase(),name=$("co-name").value.trim();
  if(!code&&!name){$("co-code").focus();return;}
  const fin=$("co-final").value;
  const c={id:"c_"+uid(),code,name,uoc:+$("co-uoc").value||6,term:$("co-term").value.trim(),target:+$("co-target").value||75,
    color:COURSE_COLOURS[L().courses.length%COURSE_COLOURS.length],status:fin!==""?"done":"current",final:fin!==""?+fin:null,assess:[],classes:[]};
  L().courses.push(c);_openCourse=fin!==""?null:c.id;save();renderCourses();toast(`${code||name} added`);
}
function courseSet(id,k,v){const c=courseOf(id);if(!c)return;c[k]=k==="status"?v:(v===""?(k==="final"?null:0):+v);save();renderCourses();if(lifeView==="timetable")renderTimetable();}
function delCourse(id){
  const c=courseOf(id);
  confirmDlg(`Delete ${c.code||c.name}?`,"Its marks and classes are removed. Tasks it created stay in your list.","Delete course").then(ok=>{if(!ok)return;L().courses=L().courses.filter(x=>x.id!==id);save();renderCourses();});
}
function uniAreaId(){const a=L().areas.find(x=>x.name.toLowerCase()==="uni");return a?a.id:null;}
function addAssess(cid,f){
  const c=courseOf(cid),n=f.n.value.trim(),w=parseFloat(f.w.value);
  if(!n){f.n.focus();return;}if(!(w>=0)){f.w.focus();return;}
  const a={id:"as_"+uid(),name:n,weight:w,due:f.d.value||null,mark:null,taskId:null};
  if(f.t.checked&&a.due){
    const t={id:uid(),name:`${c.code?c.code+" ":""}${n}`,area:uniAreaId(),due:a.due,time:null,prio:w>=30,deadline:true,repeat:"",desc:`${w}% of ${c.code||c.name}`,subtasks:[],done:false,doneAt:null,created:ymd(),assess:a.id};
    L().tasks.push(t);a.taskId=t.id;
  }
  c.assess.push(a);save();renderCourses();renderRings(true);renderDeadlines();
  toast(a.taskId?"Assessment added, with a deadline task":"Assessment added");
}
function setMark(cid,aid,v){const a=courseOf(cid).assess.find(x=>x.id===aid);a.mark=v===""?null:Math.max(0,Math.min(100,+v));save();renderCourses();}
function delAssess(cid,aid){
  const c=courseOf(cid),a=c.assess.find(x=>x.id===aid);
  c.assess=c.assess.filter(x=>x.id!==aid);
  if(a&&a.taskId){const t=L().tasks.find(x=>x.id===a.taskId);if(t&&!t.done)L().tasks=L().tasks.filter(x=>x.id!==t.id);}
  save();renderLife();
}
function addClass(cid,f){
  const id=cid||(f.c&&f.c.value);const c=courseOf(id);
  if(!c){toast("Add a course first");return;}
  const s=f.s.value,e=f.e.value;if(!s||!e||toMin(e)<=toMin(s)){toast("The class needs to end after it starts");f.e.focus();return;}
  c.classes=c.classes||[];c.classes.push({id:"k_"+uid(),type:f.type.value,day:+f.day.value,start:s,end:e,loc:f.loc.value.trim()});
  save();renderLifePlus();toast("Class added to your timetable");
}
function delClass(cid,kid){const c=courseOf(cid);c.classes=c.classes.filter(k=>k.id!==kid);save();renderLifePlus();}

/* ═════════ Timetable ═════════ */
let ttWeek=weekStart(ymd());
function ttShift(n){ttWeek=addDays(ttWeek,n*7);renderTimetable();}
function ttToday(){ttWeek=weekStart(ymd());renderTimetable();}
function renderTimetable(){
  const box=$("lv-timetable");if(!box)return;
  const classes=[];L().courses.filter(c=>c.status!=="done").forEach(c=>(c.classes||[]).forEach(k=>classes.push({...k,c})));
  const days=[...Array(7)].map((_,i)=>addDays(ttWeek,i));
  const timed=L().tasks.filter(t=>t.due&&t.due>=days[0]&&t.due<=days[6]);
  let h0=8,h1=18;
  classes.forEach(k=>{h0=Math.min(h0,Math.floor(toMin(k.start)/60));h1=Math.max(h1,Math.ceil(toMin(k.end)/60));});
  /* tasks between 6am and 10pm can stretch the grid; anything outside sits in the top strip */
  timed.forEach(t=>{if(t.time){const m=toMin(t.time);if(m>=360&&m<1320){h0=Math.min(h0,Math.floor(m/60));h1=Math.max(h1,Math.floor(m/60)+1);}}});
  const PX=54,H=(h1-h0)*PX,today=ymd();
  const showWeekend=classes.some(k=>k.day>4)||timed.some(t=>monIdx(parseYmd(t.due))>4);
  const cols=showWeekend?7:5;
  const nowMin=new Date().getHours()*60+new Date().getMinutes();
  const hours=[...Array(h1-h0)].map((_,i)=>`<div class="tt-hour" style="top:${i*PX}px">${fmtTime(pad(h0+i)+":00").replace(":00","")}</div>`).join("");
  /* every column's top strip is the same height so the hour lines stay aligned */
  const inGridT=t=>t.time&&toMin(t.time)>=h0*60&&toMin(t.time)<h1*60;
  const maxStrip=Math.max(0,...days.slice(0,cols).map(d=>timed.filter(t=>t.due===d&&!inGridT(t)).length));
  const stripH=8+maxStrip*23;
  const colHTML=days.slice(0,cols).map((d,i)=>{
    const ks=classes.filter(k=>k.day===i);
    const ts=timed.filter(t=>t.due===d);
    const inGrid=t=>t.time&&toMin(t.time)>=h0*60&&toMin(t.time)<h1*60;
    const untimed=ts.filter(t=>!inGrid(t));
    const blocks=ks.map(k=>{const top=(toMin(k.start)-h0*60)/60*PX,ht=Math.max(22,(toMin(k.end)-toMin(k.start))/60*PX-3);
      return`<div class="tt-class" style="top:${top}px;height:${ht}px;--cc:${k.c.color}" title="${esc(k.c.code)} ${esc(k.type)}, ${fmtTime(k.start)}–${fmtTime(k.end)}${k.loc?", "+esc(k.loc):""}"><b>${esc(k.c.code||k.c.name)}</b><span>${esc(k.type)}</span>${ht>58?`<span>${fmtTime(k.start)}–${fmtTime(k.end)}</span>`:""}${k.loc&&ht>76?`<span>${IC2.pin}${esc(k.loc)}</span>`:""}</div>`;}).join("");
    const pins=ts.filter(inGrid).map(t=>{const a=areaOf(t.area),top=(toMin(t.time)-h0*60)/60*PX;
      return`<div class="tt-task${t.done?" done":""}" style="top:${top}px;--tc:${a?a.color:"var(--day)"}" title="${esc(t.name)} at ${fmtTime(t.time)}"><span class="dot"></span>${esc(t.name)}</div>`;}).join("");
    const now=d===today&&nowMin>=h0*60&&nowMin<=h1*60?`<div class="tt-now" style="top:${(nowMin-h0*60)/60*PX}px"></div>`:"";
    return`<div class="tt-col${d===today?" today":""}">
      <div class="tt-day"><span>${DAY_NAMES[i]}</span><b>${parseYmd(d).getDate()}</b></div>
      <div class="tt-allday" style="height:${stripH}px">${untimed.map(t=>{const a=areaOf(t.area);return`<span class="tt-pill${t.done?" done":""}" style="--tc:${a?a.color:"var(--day)"}" title="${esc(t.name)}${t.time?" at "+fmtTime(t.time):""}">${t.time?fmtTime(t.time)+" ":""}${esc(t.name)}</span>`;}).join("")}</div>
      <div class="tt-body" style="height:${H}px" ondblclick="ttAddAt(event,'${d}',${h0},${PX})">${blocks}${pins}${now}</div>
    </div>`;
  }).join("");
  box.innerHTML=`<div class="panel tt-panel">
    <div class="panel-hd"><div><h2 class="h2">Week of ${fmtDate(ttWeek,{day:"numeric",month:"long"})}</h2><div class="small">Classes from your courses, plus tasks due this week. Double-click a time to add a task then.</div></div>
      <div class="cal-nav"><button class="icon-btn" onclick="ttShift(-1)" aria-label="Previous week">${IC2.left}</button><button class="btn sm" onclick="ttToday()">This week</button><button class="icon-btn" onclick="ttShift(1)" aria-label="Next week">${IC2.right}</button></div></div>
    <div class="tt-scroll"><div class="tt" style="--cols:${cols}">
      <div class="tt-gutter"><div class="tt-day"></div><div class="tt-allday" style="height:${stripH}px"></div><div class="tt-body" style="height:${H}px">${hours}</div></div>
      ${colHTML}
    </div></div>
    ${L().courses.length?`<div class="h3" style="margin:18px 0 8px">Add a class</div>${classForm(null)}`:`<div class="empty" style="margin-top:16px;padding:28px"><div class="h2">Add your courses first</div><p>Open Courses, add each course, then add its lectures, tutes and labs here.</p></div>`}
  </div>`;
}
function ttAddAt(e,d,h0,PX){
  const r=e.currentTarget.getBoundingClientRect(),min=Math.round(((e.clientY-r.top)/PX*60+h0*60)/15)*15;
  addTaskOn(d,`${pad(Math.floor(min/60))}:${pad(min%60)}`);
}

/* ═════════ hooks ═════════ */
/* Only one copy of a task is on screen at a time: the list when on Tasks,
   the selected day when on Calendar. That keeps editing unambiguous. */
const _renderTasksBase=renderTasks;
renderTasks=function(){
  if(lifeView==="tasks")return _renderTasksBase();
  $("tasks").innerHTML="";
  if(lifeView==="calendar")renderCalendar();
};
window.parseQuick=parseQuick;
window.renderQuickPreview=renderQuickPreview;
window.streakBadge=streakBadge;
window.renderLifePlus=renderLifePlus;
