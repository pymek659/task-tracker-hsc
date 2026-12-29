/* ═══════════════════════════════════════════════
   ORBIT — Finances tab
   Everything is worked out from one starting point:
   an amount you earn over an interval you choose.
   ═══════════════════════════════════════════════ */
"use strict";

const INT={
  day:{n:365,per:"per day",every:"every day",short:"Day"},
  week:{n:52,per:"per week",every:"every week",short:"Week"},
  fortnight:{n:26,per:"per fortnight",every:"every fortnight",short:"Fortnight"},
  month:{n:12,per:"per month",every:"every month",short:"Month"},
  quarter:{n:4,per:"per quarter",every:"every quarter",short:"Quarter"},
  year:{n:1,per:"per year",every:"every year",short:"Year"}
};
const VIEW_KEYS=["day","week","fortnight","month","year"];
const PAY_KEYS=["week","fortnight","month"];
const BILL_KEYS=["week","fortnight","month","quarter","year"];

window.financeDefaults=function(f,reset){
  const base={
    currency:"$",
    income:{amount:0,interval:"fortnight",basis:"net",hours:20,payEvery:"fortnight",nextPay:addDays(ymd(),7)},
    others:[],view:"month",bills:[],
    envelopes:[],
    spending:[],goals:[],
    starterCleared:true,
    help:{balance:0,include:true,extra:0,extraInt:"fortnight",rate:2.8,growth:3,addbacks:0}
  };
  if(!f||reset)return base;
  const out=Object.assign({},base,f);out.income=Object.assign({},base.income,f.income||{});
  out.help=Object.assign({},base.help,f.help||{});
  /* One-time cleanup: drop the starter budgets older versions added automatically,
     unless they were edited or have spending logged against them */
  if(!f.starterCleared){
    const starter={e_food:80,e_move:40,e_fun:50};
    out.envelopes=(out.envelopes||[]).filter(e=>!(e.id in starter&&!(out.spending||[]).some(x=>x.env===e.id)));
    out.starterCleared=true;window._finCleaned=true;
  }
  ["others","bills","envelopes","spending","goals"].forEach(k=>{if(!Array.isArray(out[k]))out[k]=base[k];});
  return out;
};

/* ───────── maths ───────── */
const F$=()=>D.finance;
const annual=(amt,int)=>(+amt||0)*(int==="hour"?(+F$().income.hours||0)*52:INT[int].n);
const per=(yearly,int=F$().view)=>yearly/INT[int].n;
function money(v,{sign=false,dp}={}){
  const cur=F$().currency||"$",a=Math.abs(v);
  const d=dp!==undefined?dp:(a<1000&&Math.round(a*100)%100!==0?2:0);
  return(v<0?"−":sign&&v>0?"+":"")+cur+a.toLocaleString("en-AU",{minimumFractionDigits:d,maximumFractionDigits:d});
}
function advance(s,int){return int==="day"?addDays(s,1):int==="week"?addDays(s,7):int==="fortnight"?addDays(s,14):int==="month"?addMonths(s,1):int==="quarter"?addMonths(s,3):addMonths(s,12);}
function retreat(s,int){return int==="week"?addDays(s,-7):int==="fortnight"?addDays(s,-14):int==="month"?addMonths(s,-1):addMonths(s,-12);}

/* 2026–27 Australian resident rates + LITO + Medicare levy (estimate) */
function incomeTax(x){if(x<=18200)return 0;if(x<=45000)return(x-18200)*.15;if(x<=135000)return 4020+(x-45000)*.30;if(x<=190000)return 31020+(x-135000)*.37;return 51370+(x-190000)*.45;}
function lito(x){if(x<=37500)return 700;if(x<=45000)return 700-(x-37500)*.05;if(x<=66667)return Math.max(0,325-(x-45000)*.015);return 0;}
function medicare(x){const T=28011;if(x<=T)return 0;return Math.min((x-T)*.10,x*.02);}
function taxOf(gross){const it=incomeTax(gross),lo=Math.min(lito(gross),it),ml=medicare(gross);return{gross,it,lo,ml,tax:it-lo+ml,net:gross-(it-lo+ml)};}

/* HECS-HELP compulsory repayment, 2026–27 marginal system (ATO).
   k scales the thresholds for future years. */
const HELP_T=[69528,129717,186051];
function helpRepay(ri,k=1){
  const[t1,t2,t3]=HELP_T.map(t=>t*k);
  if(ri<=t1)return 0;
  if(ri<t2)return(ri-t1)*.15;
  if(ri<t3)return(t2-t1)*.15+(ri-t2)*.17;
  return ri*.10;
}
function helpBand(ri){return ri<=HELP_T[0]?"Below the threshold":ri<HELP_T[1]?"15c per $1 over $69,528":ri<HELP_T[2]?"$9,028.35 + 17c per $1 over $129,717":"10% of all repayment income";}
/* Before-tax income: entered directly, or worked back from after-tax pay */
function grossOf(){
  const inc=F$().income,a=annual(inc.amount,inc.interval);
  if(inc.basis==="gross")return a;
  let lo=a,hi=a*2+50000;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(taxOf(m).net<a)lo=m;else hi=m;}return(lo+hi)/2;
}
function helpCalc(){
  const h=F$().help,bal=+h.balance||0,gross=grossOf(),ri=gross+(+h.addbacks||0);
  const comp=bal>0?Math.min(bal,helpRepay(ri)):0,extra=bal>0?annual(h.extra,h.extraInt):0;
  return{bal,gross,ri,comp,extra,band:helpBand(ri),gap:Math.max(0,HELP_T[0]-ri),inBudget:h.include&&F$().income.basis==="gross"&&comp>0};
}
function helpProject(){
  const h=F$().help,r=(+h.rate||0)/100,g=(+h.growth||0)/100;
  let b=+h.balance||0,ri=grossOf()+(+h.addbacks||0),k=1,yrs=[],total=0;const extra=annual(h.extra,h.extraInt);
  const fy0=new Date().getMonth()>=6?new Date().getFullYear():new Date().getFullYear()-1;
  for(let y=0;y<60&&b>0.5;y++){
    yrs.push({fy:fy0+y,start:b});
    const pay=Math.min(b,helpRepay(ri,k)+extra);b-=pay;total+=pay;
    if(b>0.5)b*=1+r;
    ri*=1+g;k*=1+r;
  }
  return{yrs,total,done:b<=0.5,fy0};
}

function calc(){
  const f=F$(),inc=f.income;
  const primaryAnnual=annual(inc.amount,inc.interval);
  const tax=inc.basis==="gross"?taxOf(primaryAnnual):null;
  const primaryNet=tax?tax.net:primaryAnnual;
  const otherNet=f.others.reduce((s,o)=>s+annual(o.amount,o.interval),0);
  const hc=helpCalc();
  const helpComp=hc.inBudget?hc.comp:0,helpExtra=hc.extra;
  const net=primaryNet-helpComp+otherNet;
  const activeBills=f.bills.filter(b=>b.active!==false);
  const billsNeeds=activeBills.filter(b=>b.kind!=="wants").reduce((s,b)=>s+annual(b.amount,b.interval),0);
  const billsWants=activeBills.filter(b=>b.kind==="wants").reduce((s,b)=>s+annual(b.amount,b.interval),0);
  const envNeeds=f.envelopes.filter(e=>e.kind!=="wants").reduce((s,e)=>s+annual(e.amount,e.interval),0);
  const envWants=f.envelopes.filter(e=>e.kind==="wants").reduce((s,e)=>s+annual(e.amount,e.interval),0);
  const goals=f.goals.filter(g=>(+g.saved||0)<(+g.target||0)).reduce((s,g)=>s+annual(g.amount,g.interval),0);
  const committed=billsNeeds+billsWants+envNeeds+envWants+helpExtra;
  const left=net-committed-goals;
  return{primaryAnnual,primaryNet,tax,otherNet,net,helpComp,helpExtra,billsNeeds,billsWants,envNeeds,envWants,goals,committed,left,hourlyNet:(+inc.hours>0)?net/((+inc.hours)*52):0};
}
function payPeriod(){
  const inc=F$().income;let every=inc.payEvery||"fortnight",next=inc.nextPay||addDays(ymd(),7),today=ymd(),guard=0;
  while(next<=today&&guard++<500)next=advance(next,every);
  if(next!==inc.nextPay){inc.nextPay=next;}
  const start=retreat(next,every);
  return{every,start,next,daysLeft:Math.max(1,daysBetween(today,next)),length:daysBetween(start,next),n:INT[every].n};
}
/* Auto-advance bills marked as autopay once their date passes */
function rollBills(){
  const today=ymd();let changed=false;
  F$().bills.forEach(b=>{if(b.active!==false&&b.autopay&&b.nextDue){let g=0;while(b.nextDue<today&&g++<500){b.lastPaid=b.nextDue;b.nextDue=advance(b.nextDue,b.interval);changed=true;}}});
  return changed;
}

/* ───────── rendering ───────── */
let toolTab="convert";
const optList=(keys,sel,label="per")=>keys.map(k=>`<option value="${k}"${k===sel?" selected":""}>${INT[k][label]}</option>`).join("");

window.renderFinance=function(){
  if(D.finance&&(!D.finance.help||!D.finance.starterCleared))D.finance=window.financeDefaults(D.finance);
  if(window._finCleaned&&cloudLoaded){window._finCleaned=false;save();}
  if(!D.finance)D.finance=window.financeDefaults(null);
  const before=F$().income.nextPay;
  const rolled=rollBills();payPeriod();
  if(rolled||before!==F$().income.nextPay)save();
  renderEngine();renderHelp();renderOutputs();renderTools();
};
function renderOutputs(){renderStats();renderAlloc();renderPayday();renderEnvelopes();renderBills();renderGoals();renderIncome();renderHelpOut();renderToolOut();}

function renderEngine(){
  const inc=F$().income,cur=esc(F$().currency||"$");
  const amtInts=["hour","week","fortnight","month","year"];
  $("engine").innerHTML=`I earn <span class="slot"><span class="cur">${cur}</span><input type="number" min="0" step="0.01" id="eg-amt" value="${inc.amount||""}" placeholder="0" aria-label="Amount you earn" oninput="fitNum(this);engineSet('amount',this.value)"></span>
    <span class="slot"><select id="eg-int" aria-label="Interval" onchange="engineSet('interval',this.value)">${amtInts.map(k=>`<option value="${k}"${k===inc.interval?" selected":""}>${k==="hour"?"per hour":INT[k].per}</option>`).join("")}</select></span>
    <span class="slot"><select aria-label="Before or after tax" onchange="engineSet('basis',this.value)"><option value="net"${inc.basis==="net"?" selected":""}>after tax</option><option value="gross"${inc.basis==="gross"?" selected":""}>before tax</option></select></span>${inc.interval==="hour"?` for <span class="slot"><input type="number" min="0" max="80" value="${inc.hours||""}" placeholder="0" aria-label="Hours per week" oninput="fitNum(this);engineSet('hours',this.value)"></span> hours a week`:""}<br>
    I'm paid <span class="slot"><select aria-label="Pay frequency" onchange="engineSet('payEvery',this.value)">${optList(PAY_KEYS,inc.payEvery,"every")}</select></span> and next on <span class="slot"><input type="date" value="${inc.nextPay}" aria-label="Next payday" onchange="engineSet('nextPay',this.value)"></span>`;
  document.querySelectorAll("#engine input[type=number]").forEach(fitNum);
  $("fin-view").innerHTML=VIEW_KEYS.map(k=>`<button class="${F$().view===k?"on":""}" onclick="setFinView('${k}')">${INT[k].short}</button>`).join("");
}
/* Size number slots to their content so the sentence reads naturally */
function fitNum(el){const n=String(el.value||el.placeholder||"0").length;el.style.width=`calc(${Math.max(1,n)}ch + 22px)`;}
function engineSet(k,v){
  const inc=F$().income;
  if(k==="amount"||k==="hours")inc[k]=Math.max(0,parseFloat(v)||0);
  else inc[k]=v;
  if(k==="interval"){if(v==="week"||v==="fortnight"||v==="month")inc.payEvery=v;renderEngine();}
  if(k==="nextPay"&&!v)inc.nextPay=addDays(ymd(),7);
  if(k==="payEvery"||k==="nextPay"){payPeriod();}
  save();renderOutputs();
}
function setFinView(k){F$().view=k;save();renderEngine();renderOutputs();}

/* Saving card: regular contributions if set, otherwise what's already saved */
function savingCard(c,p){
  const g=F$().goals,n=g.length,saved=g.reduce((a,x)=>a+(+x.saved||0),0),lbl=`${n} goal${n===1?"":"s"}`;
  if(c.goals)return[money(per(c.goals)),`put away ${p} toward ${lbl}`];
  if(n)return[money(saved),`saved so far across ${lbl}. Add a regular amount to plan ahead`];
  return["None yet","Add a savings goal below"];
}
function renderStats(){
  const c=calc(),v=F$().view,p=INT[v].per;
  if(!c.net){
    $("fin-stats").innerHTML=[
      ["Income","Not set","Enter your pay in the sentence above","var(--good)"],
      ["Bills and budgets",c.committed?money(per(c.committed)):"None yet",c.committed?p:"Add payments or budgets below","var(--day)"],
      ["Saving",...savingCard(c,p),"var(--year)"],
      ["Left over","Not set","Worked out once your pay is entered","var(--month)"]
    ].map(([l,val,s2,col])=>`<div class="stat panel"><div class="lbl"><span class="dot" style="background:${col};box-shadow:0 0 8px ${col}"></span>${l}</div><div class="v${val==="Not set"||val==="None yet"?" unset":""}">${val}</div><div class="small">${s2}</div></div>`).join("");
    return;
  }
  $("fin-stats").innerHTML=[
    ["Income",per(c.net),`after tax, ${p}`,"var(--good)"],
    ["Bills and budgets",c.committed?per(c.committed):null,c.committed?`${Math.round(c.committed/c.net*100)}% of income`:"Add payments or budgets below","var(--day)"],
    ["Saving",...savingCard(c,p),"var(--year)"],
    ["Left over",per(c.left),c.left<0?"You're spending more than you earn":`free to spend or save, ${p}`,c.left<0?"var(--bad)":"var(--month)"]
  ].map(([l,val,s2,col],i)=>`<div class="stat panel${i===3&&c.left<0?" neg":""}"><div class="lbl"><span class="dot" style="background:${col};box-shadow:0 0 8px ${col}"></span>${l}</div><div class="v${val===null||val==="None yet"?" unset":""}">${val===null?"None yet":typeof val==="string"?val:money(val)}</div><div class="small">${s2}</div></div>`).join("");
}
function renderAlloc(){
  const c=calc();
  if(!c.net){$("alloc").innerHTML=`<div class="alloc-hd"><h2 class="h2">Where your money goes</h2></div><p class="small">Enter what you earn above. Bills, budgets and goals will be worked out from that amount.</p>`;return;}
  const parts=[["Bills you need",c.billsNeeds,"var(--day)"],["Spending you need",c.envNeeds,"#7AA2FF"],["Extra HELP repayments",c.helpExtra,"#9BE15D"],["Bills you want",c.billsWants,"var(--month)"],["Spending you want",c.envWants,"#F78FE0"],["Savings goals",c.goals,"var(--year)"],[c.left<0?"Over budget":"Left over",Math.abs(c.left),c.left<0?"var(--bad)":"var(--good)"]];
  const total=c.left<0?c.net+Math.abs(c.left):c.net;
  const needs=c.billsNeeds+c.envNeeds+c.helpExtra,wants=c.billsWants+c.envWants,sav=c.goals+Math.max(0,c.left);
  const pc=x=>Math.round(x/c.net*100);
  const rule=(n,act,tgt,desc,dir)=>{const ok=dir==="max"?act<=tgt+2:act>=tgt-2;return`<div><div class="h3">${n}</div><div class="num ${ok?"ok":"off"}">${act}% <span class="small">of ${tgt}%</span></div><div class="small">${desc}</div></div>`;};
  $("alloc").innerHTML=`<div class="alloc-hd"><h2 class="h2">Where your money goes</h2><span class="small">${money(per(c.net))} ${INT[F$().view].per}</span></div>
    <div class="alloc-bar">${parts.filter(p=>p[1]>0).map(([n,v,col])=>`<i style="width:${v/total*100}%;background:${col}" title="${n}: ${money(per(v))}"></i>`).join("")}</div>
    <div class="alloc-legend">${parts.filter(p=>p[1]>0).map(([n,v,col])=>`<span><span class="dot" style="background:${col}"></span>${n} <b>${money(per(v))}</b></span>`).join("")}</div>
    <div class="rule">${rule("Needs",pc(needs),50,"Rent, bills, groceries, transport","max")}${rule("Wants",pc(wants),30,"Subscriptions, eating out, fun","max")}${rule("Savings",pc(sav),20,"Goals plus anything left over","min")}</div>`;
}

function renderPayday(){
  const c=calc(),pp=payPeriod(),f=F$();
  const spent=f.spending.filter(s=>s.date>=pp.start&&s.date<pp.next).reduce((a,s)=>a+(+s.amount||0),0);
  const pool=(c.envNeeds+c.envWants+c.left)/pp.n;
  const safe=pool-spent,perDay=safe/pp.daysLeft;
  const dueSoon=f.bills.filter(b=>b.active!==false&&b.nextDue&&b.nextDue<pp.next);
  const dueTot=dueSoon.reduce((a,b)=>a+(+b.amount||0),0);
  const C=2*Math.PI*50,prog=1-pp.daysLeft/Math.max(1,pp.length);
  const envOpts=`<option value="">Other</option>`+f.envelopes.map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join("");
  const recent=f.spending.filter(s=>s.date>=pp.start&&s.date<pp.next).sort((a,b)=>b.date.localeCompare(a.date)||(b.ts||0)-(a.ts||0));
  $("payday-card").innerHTML=`<div class="panel-hd"><h2 class="h2">Until payday</h2><span class="small">${fmtDate(pp.start)} to ${fmtDate(addDays(pp.next,-1))}</span></div>
    <div class="payday">
      <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50" fill="none" stroke="var(--line)" stroke-width="9"/><circle cx="60" cy="60" r="50" fill="none" stroke="var(--good)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-prog)}" transform="rotate(-90 60 60)"/><text x="60" y="60" text-anchor="middle" class="num" style="font-size:28px;fill:var(--text)">${pp.daysLeft}</text><text x="60" y="80" text-anchor="middle" style="font-size:11px;font-weight:700;fill:var(--dim)">day${pp.daysLeft===1?"":"s"} left</text></svg>
      <div>${!c.net?`<div class="small">Safe to spend before ${fmtDate(pp.next,{weekday:"short",day:"numeric",month:"short"})}</div><div class="big unset">Not set</div><div class="small">Enter your pay above to see how much you can spend each day until payday.</div>`:`<div class="small">Safe to spend before ${fmtDate(pp.next,{weekday:"short",day:"numeric",month:"short"})}</div><div class="big" style="color:${safe<0?"var(--bad)":"var(--text)"}">${money(safe)}</div>
        <div class="small">About <b style="color:var(--text)">${money(Math.max(0,perDay))}</b> a day. ${money(spent)} spent so far.</div>
        ${dueSoon.length?`<div class="small" style="margin-top:6px">${dueSoon.length} bill${dueSoon.length===1?"":"s"} due before payday: <b style="color:var(--text)">${money(dueTot)}</b> (already set aside)</div>`:""}`}</div>
    </div>
    <form class="log-form" onsubmit="logSpend();return false;" autocomplete="off">
      <input class="inp" id="sp-amt" type="number" step="0.01" min="0" placeholder="Amount" aria-label="Amount spent">
      <select class="inp" id="sp-env" aria-label="Budget">${envOpts}</select>
      <input class="inp" id="sp-note" maxlength="60" placeholder="What was it?" aria-label="Note">
      <button class="btn primary sm" type="submit" style="height:40px">Log spending</button>
    </form>
    <div class="row-list">${recent.slice(0,6).map(s=>{const e=f.envelopes.find(x=>x.id===s.env);return`<div class="lrow"><span class="dot" style="background:${e?e.color:"var(--faint)"}"></span><div class="grow"><div class="nm">${esc(s.note||(e?e.name:"Spending"))}</div><div class="small">${fmtDate(s.date,{weekday:"short",day:"numeric",month:"short"})}${e?" · "+esc(e.name):""}</div></div><span class="amt">${money(-(+s.amount))}</span><button class="icon-btn x" onclick="delSpend('${s.id}')" aria-label="Delete entry">${IC.x}</button></div>`;}).join("")||`<div class="small">Nothing logged this pay period yet.</div>`}
    ${recent.length>6?`<div class="small" style="padding-top:8px">and ${recent.length-6} more this period</div>`:""}</div>`;
}
function logSpend(){
  const a=parseFloat($("sp-amt").value);if(!(a>0)){$("sp-amt").focus();return;}
  F$().spending.push({id:uid(),amount:Math.round(a*100)/100,env:$("sp-env").value||null,note:$("sp-note").value.trim(),date:ymd(),ts:Date.now()});
  const keep=$("sp-env").value;
  /* keep the log lean: drop entries older than ~13 months */
  const cutoff=addMonths(ymd(),-13);F$().spending=F$().spending.filter(s=>s.date>=cutoff);
  save();renderOutputs();$("sp-env").value=keep;$("sp-amt").focus();toast("Spending logged");
}
function delSpend(id){F$().spending=F$().spending.filter(s=>s.id!==id);save();renderOutputs();}

function renderEnvelopes(){
  const f=F$(),pp=payPeriod();
  $("env-card").innerHTML=`<div class="panel-hd"><h2 class="h2">Spending budgets</h2><span class="small">This pay period</span></div>
    <p class="small">Set a limit for everyday spending. Logged spending fills each bar.</p>
    ${f.envelopes.length?"":`<div class="small" style="padding:6px 0 2px">No budgets yet. Add one for things like groceries, transport or going out.</div>`}${f.envelopes.map(e=>{const budget=annual(e.amount,e.interval)/pp.n,spent=f.spending.filter(s=>s.env===e.id&&s.date>=pp.start&&s.date<pp.next).reduce((a,s)=>a+(+s.amount||0),0),p=budget?Math.min(1,spent/budget):0,over=spent>budget&&budget>0;
      return`<div class="env${over?" over":""}"><div class="env-top"><span class="dot" style="background:${e.color}"></span><span class="nm">${esc(e.name)}</span><span class="chip">${e.kind==="wants"?"Want":"Need"}</span><span class="amt">${money(spent)} <span class="small">of ${money(budget)}</span></span><button class="icon-btn" onclick="delEnv('${e.id}')" aria-label="Delete budget">${IC.del}</button></div>
        <div class="env-bar"><i style="width:${p*100}%;background:${e.color}"></i></div><div class="small" style="margin-top:4px">${money(+e.amount)} ${INT[e.interval].per}${over?` · ${money(spent-budget)} over`:` · ${money(Math.max(0,budget-spent))} left`}</div></div>`;}).join("")}
    <form class="add-inline env" onsubmit="addEnv();return false;" autocomplete="off">
      <input class="inp" id="en-name" maxlength="40" placeholder="Budget name, e.g. Coffee" aria-label="Budget name">
      <input class="inp" id="en-amt" type="number" min="0" step="0.01" placeholder="Amount" aria-label="Amount">
      <select class="inp" id="en-int" aria-label="Interval">${optList(BILL_KEYS,"week")}</select>
      <select class="inp" id="en-kind" aria-label="Need or want"><option value="needs">Need</option><option value="wants">Want</option></select>
      <button class="btn sm" type="submit" style="height:40px">Add budget</button>
    </form>`;
}
function addEnv(){
  const n=$("en-name").value.trim(),a=parseFloat($("en-amt").value);if(!n){$("en-name").focus();return;}if(!(a>=0)){$("en-amt").focus();return;}
  F$().envelopes.push({id:"e_"+uid(),name:n,amount:a,interval:$("en-int").value,kind:$("en-kind").value,color:AREA_COLOURS[F$().envelopes.length%AREA_COLOURS.length]});save();renderOutputs();
}
function delEnv(id){const e=F$().envelopes.find(x=>x.id===id);confirmDlg(`Delete ${e.name}?`,"Spending already logged to it is kept as Other.","Delete").then(ok=>{if(!ok)return;F$().envelopes=F$().envelopes.filter(x=>x.id!==id);F$().spending.forEach(s=>{if(s.env===id)s.env=null;});save();renderOutputs();});}

function renderBills(){
  const f=F$(),c=calc(),v=f.view,today=ymd();
  const bills=[...f.bills].sort((a,b)=>((a.active===false)-(b.active===false))||(a.nextDue||"9").localeCompare(b.nextDue||"9"));
  const total=per(c.billsNeeds+c.billsWants);
  $("bills-card").innerHTML=`<div class="panel-hd"><h2 class="h2">Recurring payments</h2><span class="small">${money(total)} ${INT[v].per} across ${f.bills.filter(b=>b.active!==false).length} active</span></div>
    <p class="small">Rent, phone, subscriptions, insurance. Pause one to take it out of your budget without deleting it. Autopay moves the next date forward on its own.</p>
    ${bills.length?`<div class="table-wrap"><table class="bill-table"><thead><tr><th>Payment</th><th class="r">Amount</th><th class="r">${INT[v].short} equivalent</th><th>Next due</th><th>Autopay</th><th>Active</th><th></th></tr></thead><tbody>
    ${bills.map(b=>{const d=b.nextDue?daysBetween(today,b.nextDue):null,cls=d===null?"ok":d<0?"late":d<=3?"soon":"ok";
      const dl=d===null?"No date":d<0?`${-d}d overdue`:d===0?"Today":d===1?"Tomorrow":`${fmtDate(b.nextDue)} · ${d}d`;
      return`<tr class="${b.active===false?"paused":""}"><td><div class="nm">${esc(b.name)}</div><span class="small">${b.kind==="wants"?"Want":"Need"}</span></td>
        <td class="r">${money(+b.amount)} <span class="small">${INT[b.interval].per}</span></td><td class="r"><b>${money(per(annual(b.amount,b.interval)))}</b></td>
        <td><span class="due ${b.active===false?"ok":cls}">${b.active===false?"Paused":dl}</span></td>
        <td><div class="toggle${b.autopay?" on":""}" role="switch" aria-checked="${!!b.autopay}" tabindex="0" onclick="billSet('${b.id}','autopay')" style="transform:scale(.8)"></div></td>
        <td class="keep"><div class="toggle${b.active!==false?" on":""}" role="switch" aria-checked="${b.active!==false}" tabindex="0" onclick="billSet('${b.id}','active')" style="transform:scale(.8)"></div></td>
        <td class="keep"><div class="acts">${b.active!==false&&b.nextDue?`<button class="btn sm" onclick="billPaid('${b.id}')">Mark paid</button>`:""}<button class="icon-btn" onclick="delBill('${b.id}')" aria-label="Delete payment">${IC.del}</button></div></td></tr>`;}).join("")}
    </tbody></table></div>`:`<div class="empty" style="padding:28px"><div class="h2">No recurring payments yet</div><p>Add rent, your phone plan or a subscription below.</p></div>`}
    <form class="add-inline bills" onsubmit="addBill();return false;" autocomplete="off">
      <input class="inp" id="bl-name" maxlength="40" placeholder="Name, e.g. Phone plan" aria-label="Payment name">
      <input class="inp" id="bl-amt" type="number" min="0" step="0.01" placeholder="Amount" aria-label="Amount">
      <select class="inp" id="bl-int" aria-label="How often">${optList(BILL_KEYS,"month","every")}</select>
      <input class="inp" id="bl-due" type="date" value="${addDays(today,7)}" aria-label="Next due date">
      <select class="inp" id="bl-kind" aria-label="Need or want"><option value="needs">Need</option><option value="wants">Want</option></select>
      <button class="btn sm" type="submit" style="height:40px">Add payment</button>
    </form>`;
}
function addBill(){
  const n=$("bl-name").value.trim(),a=parseFloat($("bl-amt").value);if(!n){$("bl-name").focus();return;}if(!(a>=0)){$("bl-amt").focus();return;}
  F$().bills.push({id:"b_"+uid(),name:n,amount:a,interval:$("bl-int").value,nextDue:$("bl-due").value||null,kind:$("bl-kind").value,active:true,autopay:false});save();renderOutputs();toast("Payment added");
}
function billSet(id,k){const b=F$().bills.find(x=>x.id===id);b[k]=k==="active"?b.active===false:!b[k];if(k==="autopay")rollBills();save();renderOutputs();}
function billPaid(id){const b=F$().bills.find(x=>x.id===id);b.lastPaid=ymd();b.nextDue=advance(b.nextDue||ymd(),b.interval);save();renderOutputs();toast(`${b.name} paid. Next due ${fmtDate(b.nextDue)}`);}
function delBill(id){const b=F$().bills.find(x=>x.id===id);confirmDlg(`Delete ${b.name}?`,"Pause it instead if you might need it again.","Delete").then(ok=>{if(!ok)return;F$().bills=F$().bills.filter(x=>x.id!==id);save();renderOutputs();});}

function renderGoals(){
  const f=F$(),C=2*Math.PI*24;
  $("goals-card").innerHTML=`<div class="panel-hd"><h2 class="h2">Savings goals</h2></div><p class="small">Set what you'll put away and Orbit works out when you'll get there.</p>
    <div class="goals">${f.goals.map(g=>{const t=+g.target||0,s=+g.saved||0,p=t?Math.min(1,s/t):0,yr=annual(g.amount,g.interval);
      let eta;if(s>=t)eta="Goal reached";else if(yr>0){const days=Math.ceil((t-s)/yr*365);eta=`About ${fmtDate(addDays(ymd(),days),{month:"short",year:"numeric"})} at ${money(+g.amount)} ${INT[g.interval].per}`;}else eta="Set a regular amount to see when you'll get there";
      return`<div class="goal"><svg viewBox="0 0 58 58"><circle cx="29" cy="29" r="24" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="29" cy="29" r="24" fill="none" stroke="${g.color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C*(1-p)}" transform="rotate(-90 29 29)"/><text x="29" y="33" text-anchor="middle" style="font:700 12px var(--body);fill:var(--text)">${Math.round(p*100)}%</text></svg>
        <div class="grow"><div class="env-top"><span class="nm">${esc(g.name)}</span><button class="icon-btn" onclick="delGoal('${g.id}')" aria-label="Delete goal">${IC.del}</button></div>
        <div class="small"><b style="color:var(--text)">${money(s)}</b> of ${money(t)} · ${eta}</div>
        <form class="add-amt" onsubmit="goalAdd('${g.id}',this);return false;"><input class="inp" type="number" step="0.01" placeholder="Amount" aria-label="Amount to add"><button class="btn sm" type="submit" style="height:32px">Add money</button></form></div></div>`;}).join("")||`<div class="small">No goals yet. A laptop, a trip, an emergency fund?</div>`}</div>
    <form class="add-inline goals" onsubmit="addGoal();return false;" autocomplete="off">
      <input class="inp" id="gl-name" maxlength="40" placeholder="Goal, e.g. New laptop" aria-label="Goal name">
      <input class="inp" id="gl-target" type="number" min="0" step="1" placeholder="Target" aria-label="Target amount">
      <input class="inp" id="gl-saved" type="number" min="0" step="1" placeholder="Saved so far" aria-label="Saved so far">
      <input class="inp" id="gl-amt" type="number" min="0" step="1" placeholder="Put away" aria-label="Regular amount">
      <select class="inp" id="gl-int" aria-label="How often">${optList(BILL_KEYS,F$().income.payEvery||"fortnight")}</select>
      <button class="btn sm" type="submit" style="height:40px">Add goal</button>
    </form>`;
}
function addGoal(){
  const n=$("gl-name").value.trim(),t=parseFloat($("gl-target").value);if(!n){$("gl-name").focus();return;}if(!(t>0)){$("gl-target").focus();return;}
  F$().goals.push({id:"g_"+uid(),name:n,target:t,saved:parseFloat($("gl-saved").value)||0,amount:parseFloat($("gl-amt").value)||0,interval:$("gl-int").value,color:["#FFB86B","#B79BFF","#6EE7F9","#5EF2B0","#F78FE0"][F$().goals.length%5]});save();renderOutputs();toast("Goal added");
}
function goalAdd(id,form){const v=parseFloat(form.querySelector("input").value);if(!v)return;const g=F$().goals.find(x=>x.id===id);g.saved=Math.max(0,Math.round(((+g.saved||0)+v)*100)/100);save();renderOutputs();if(g.saved>=g.target){toast(`${g.name}: goal reached`);if(D.cfg.burst)burst(innerWidth/2,innerHeight/2);}}
function delGoal(id){const g=F$().goals.find(x=>x.id===id);confirmDlg(`Delete ${g.name}?`,"The goal and its progress will be removed.","Delete").then(ok=>{if(!ok)return;F$().goals=F$().goals.filter(x=>x.id!==id);save();renderOutputs();});}

function renderIncome(){
  const f=F$(),c=calc(),inc=f.income;
  const t=c.tax,v=f.view;
  $("income-card").innerHTML=`<div class="panel-hd"><h2 class="h2">Income breakdown</h2></div>
    ${t?`<p class="small">Estimated from your before-tax amount using 2026–27 resident rates, the low income tax offset and the Medicare levy. HECS-HELP is taken out if you turn it on in the HECS-HELP section. Super isn't included.</p>
      <div class="row-list">${[["Before tax",t.gross],["Income tax",-(t.it-t.lo)],["Medicare levy",-t.ml]].concat(c.helpComp?[["HECS-HELP repayment",-c.helpComp]]:[]).concat([["Your pay after tax",t.net-c.helpComp]]).map(([n,x],i)=>`<div class="lrow"><div class="grow nm"${i===3?' style="color:var(--good)"':""}>${n}</div><span class="amt">${money(per(x,v))} <span class="small">${INT[v].per}</span></span></div>`).join("")}</div>
      <div class="small" style="margin:6px 0 4px">That's about ${Math.round(t.gross?t.tax/t.gross*100:0)}% of your pay going to tax.</div>`
      :`<p class="small">You entered your pay after tax. Switch to "before tax" above to see an estimate of tax and the Medicare levy.</p>`}
    <div class="h3" style="margin-top:16px">Other income</div>
    <p class="small" style="margin-bottom:6px">Youth Allowance, a second job, money from family. Enter amounts after tax.</p>
    <div class="row-list">${f.others.map(o=>`<div class="lrow"><div class="grow"><div class="nm">${esc(o.name)}</div><div class="small">${money(+o.amount)} ${INT[o.interval].per}</div></div><span class="amt" style="color:var(--good)">${money(per(annual(o.amount,o.interval)),{sign:true})}</span><button class="icon-btn" onclick="delOther('${o.id}')" aria-label="Delete income">${IC.del}</button></div>`).join("")}</div>
    <form class="add-inline income" onsubmit="addOther();return false;" autocomplete="off">
      <input class="inp" id="oi-name" maxlength="40" placeholder="Source" aria-label="Income source">
      <input class="inp" id="oi-amt" type="number" min="0" step="0.01" placeholder="Amount" aria-label="Amount">
      <select class="inp" id="oi-int" aria-label="Interval">${optList(BILL_KEYS,"fortnight")}</select>
      <button class="btn sm" type="submit" style="height:40px">Add income</button>
    </form>
    ${inc.interval!=="hour"?`<div class="field" style="margin-top:16px"><label for="oi-hours">Hours you work a week</label><input class="inp" id="oi-hours" type="number" min="0" max="80" value="${inc.hours||""}" oninput="F$().income.hours=Math.max(0,+this.value||0);save();renderToolOut()" style="max-width:140px"><span class="small">Used to show what things cost in hours of work${c.hourlyNet?`: about ${money(c.hourlyNet,{dp:2})} an hour after tax`:""}.</span></div>`:""}`;
}
function addOther(){const n=$("oi-name").value.trim(),a=parseFloat($("oi-amt").value);if(!n){$("oi-name").focus();return;}if(!(a>0)){$("oi-amt").focus();return;}F$().others.push({id:"o_"+uid(),name:n,amount:a,interval:$("oi-int").value});save();renderOutputs();}
function delOther(id){F$().others=F$().others.filter(x=>x.id!==id);save();renderOutputs();}

/* ───────── tools ───────── */
const TS={conv:{amt:"",int:"month"},save:{target:"",have:"",by:addMonths(ymd(),6)},split:{amt:"",int:"month",people:3,share:""},afford:{amt:""}};
const TOOLS=[["convert","Convert a cost"],["save","Save for something"],["split","Split with housemates"],["afford","Can I afford it?"]];
function renderTools(){
  const p=TS;
  const body={
    convert:`<div class="tool-in"><div class="field"><label for="t-c-amt">Cost</label><input class="inp" id="t-c-amt" type="number" min="0" step="0.01" value="${p.conv.amt}" placeholder="e.g. 18.99" oninput="TS.conv.amt=this.value;renderToolOut()"></div>
      <div class="field"><label for="t-c-int">How often you pay it</label><select class="inp" id="t-c-int" onchange="TS.conv.int=this.value;renderToolOut()">${optList(["day","week","fortnight","month","quarter","year"],p.conv.int,"every")}</select></div></div>`,
    save:`<div class="tool-in"><div class="field"><label for="t-s-t">What it costs</label><input class="inp" id="t-s-t" type="number" min="0" value="${p.save.target}" placeholder="e.g. 1800" oninput="TS.save.target=this.value;renderToolOut()"></div>
      <div class="two"><div class="field"><label for="t-s-h">Saved already</label><input class="inp" id="t-s-h" type="number" min="0" value="${p.save.have}" placeholder="0" oninput="TS.save.have=this.value;renderToolOut()"></div>
      <div class="field"><label for="t-s-b">Need it by</label><input class="inp" id="t-s-b" type="date" value="${p.save.by}" onchange="TS.save.by=this.value;renderToolOut()"></div></div></div>`,
    split:`<div class="tool-in"><div class="two"><div class="field"><label for="t-p-amt">Total cost</label><input class="inp" id="t-p-amt" type="number" min="0" step="0.01" value="${p.split.amt}" placeholder="e.g. 2400" oninput="TS.split.amt=this.value;renderToolOut()"></div>
      <div class="field"><label for="t-p-int">Paid</label><select class="inp" id="t-p-int" onchange="TS.split.int=this.value;renderToolOut()">${optList(BILL_KEYS,p.split.int,"every")}</select></div></div>
      <div class="two"><div class="field"><label for="t-p-n">People sharing</label><input class="inp" id="t-p-n" type="number" min="1" max="20" value="${p.split.people}" oninput="TS.split.people=this.value;renderToolOut()"></div>
      <div class="field"><label for="t-p-s">Your share (%)</label><input class="inp" id="t-p-s" type="number" min="0" max="100" value="${p.split.share}" placeholder="Even split" oninput="TS.split.share=this.value;renderToolOut()"></div></div></div>`,
    afford:`<div class="tool-in"><div class="field"><label for="t-a-amt">Price</label><input class="inp" id="t-a-amt" type="number" min="0" step="0.01" value="${p.afford.amt}" placeholder="e.g. 249" oninput="TS.afford.amt=this.value;renderToolOut()"></div><p class="small">Compared with what you have left this pay period and what you have left over each period.</p></div>`
  }[toolTab];
  $("tools-card").innerHTML=`<div class="panel-hd"><h2 class="h2">Money tools</h2></div>
    <div class="seg tools-tabs">${TOOLS.map(([k,n])=>`<button class="${k===toolTab?"on":""}" onclick="toolTab='${k}';renderTools()">${n}</button>`).join("")}</div>
    <div class="tool-body">${body}<div class="tool-out" id="tool-out"></div></div>`;
  renderToolOut();
}
function cells(rows,hl){return rows.map(([l,v],i)=>`<div class="cell${i===hl?" hl":""}"><small>${l}</small><b>${v}</b></div>`).join("");}
function renderToolOut(){
  const out=$("tool-out");if(!out)return;
  const c=calc(),pp=payPeriod(),f=F$();
  const hours=x=>c.hourlyNet>0?`${(x/c.hourlyNet).toFixed(1)} hours of work`:null;
  if(toolTab==="convert"){
    const a=+TS.conv.amt||0,yr=a*INT[TS.conv.int].n;
    const keys=["day","week","fortnight","month","quarter","year"];
    out.innerHTML=cells(keys.map(k=>[INT[k].short==="Day"?"Per day":"Per "+INT[k].short.toLowerCase(),money(yr/INT[k].n,{dp:2})]),keys.indexOf(f.view))+
      (a&&c.net?`<div class="tool-note">That's <b>${(yr/c.net*100).toFixed(1)}%</b> of your income${hours(yr/pp.n)?`, or <b>${hours(yr/pp.n)}</b> every ${INT[pp.every].short.toLowerCase()}`:""}.</div>`:"");
  }else if(toolTab==="save"){
    const t=+TS.save.target||0,h=+TS.save.have||0,need=Math.max(0,t-h),days=Math.max(1,daysBetween(ymd(),TS.save.by||ymd()));
    const yrs=days/365;
    const rows=[["Per week",need/(yrs*52)],["Per fortnight",need/(yrs*26)],["Per month",need/(yrs*12)]];
    const perPay=need/(days/pp.length||1);
    out.innerHTML=cells(rows.map(([l,v])=>[l,money(v,{dp:2})]),{week:0,fortnight:1,month:2}[pp.every])+
      (t?`<div class="tool-note">${need?`Put away <b>${money(perPay,{dp:2})}</b> each payday for ${Math.max(1,Math.round(days/pp.length))} paydays.${c.left>0?` That's <b>${Math.round(perPay/(c.left/pp.n)*100)}%</b> of what you have left over each pay.`:""}`:"You already have enough."} <button class="btn sm" style="margin-left:6px" onclick="toolToGoal()">Make this a goal</button></div>`:"");
  }else if(toolTab==="split"){
    const a=+TS.split.amt||0,n=Math.max(1,+TS.split.people||1),share=TS.split.share!==""?Math.min(100,Math.max(0,+TS.split.share))/100:1/n;
    const mine=a*share,yr=mine*INT[TS.split.int].n,others=n>1?(a-mine)/(n-1):0;
    out.innerHTML=cells([["Your share",money(mine,{dp:2})],["Each other person",money(others,{dp:2})],["Per week",money(yr/52,{dp:2})],["Per fortnight",money(yr/26,{dp:2})],["Per month",money(yr/12,{dp:2})],["Per year",money(yr,{dp:0})]],0)+
      (a?`<div class="tool-note">You pay ${Math.round(share*100)}% ${INT[TS.split.int].every}. <button class="btn sm" style="margin-left:6px" onclick="toolToBill()">Add my share to recurring payments</button></div>`:"");
  }else{
    const a=+TS.afford.amt||0;
    const spent=f.spending.filter(s=>s.date>=pp.start&&s.date<pp.next).reduce((x,s)=>x+(+s.amount||0),0);
    const safe=(c.envNeeds+c.envWants+c.left)/pp.n-spent,leftPer=c.left/pp.n;
    const verdict=!a?"":a<=safe*.5?"Yes, comfortably this pay period.":a<=safe?"Yes, but it uses most of what's left before payday.":leftPer>0?`Not this pay period. Saving your left over money, it takes about ${Math.ceil((a-Math.max(0,safe))/leftPer)} more pay period${Math.ceil((a-Math.max(0,safe))/leftPer)===1?"":"s"}.`:"Not right now. Your budget has nothing left over to save toward it.";
    out.innerHTML=cells([["Safe to spend now",money(safe)],["Left over each pay",money(leftPer)],["Cost in work",hours(a)||"Add your hours"]],0)+(a?`<div class="tool-note"><b>${verdict}</b></div>`:"");
  }
}
function toolToGoal(){
  const t=+TS.save.target||0;if(!t)return;
  const pp=payPeriod(),days=Math.max(1,daysBetween(ymd(),TS.save.by)),need=Math.max(0,t-(+TS.save.have||0));
  F$().goals.push({id:"g_"+uid(),name:"Goal for "+fmtDate(TS.save.by,{month:"short",year:"numeric"}),target:t,saved:+TS.save.have||0,
    amount:Math.ceil(need/(days/pp.length||1)*100)/100,interval:pp.every,color:"#FFB86B"});
  save();renderOutputs();toast("Goal added to Savings goals");
}
function toolToBill(){const a=+TS.split.amt||0,n=Math.max(1,+TS.split.people||1),share=TS.split.share!==""?(+TS.split.share)/100:1/n;if(!a)return;
  F$().bills.push({id:"b_"+uid(),name:"Shared cost (my share)",amount:Math.round(a*share*100)/100,interval:TS.split.int,nextDue:addDays(ymd(),7),kind:"needs",active:true,autopay:false});save();renderOutputs();toast("Added to recurring payments");}

/* ───────── HECS-HELP ───────── */
function renderHelp(){
  const h=F$().help;
  $("help-card").innerHTML=`<div class="panel-hd"><h2 class="h2">HECS-HELP</h2><span class="small">2026–27 repayment thresholds</span></div>
    <p class="small">Compulsory repayments only start once your repayment income passes $69,528, and only the part above it is charged. Your income comes from the sentence at the top of this page.</p>
    <div class="tool-body">
      <div class="tool-in">
        <div class="field"><label for="hp-bal">Your HELP balance</label><input class="inp" id="hp-bal" type="number" min="0" step="1" value="${h.balance||""}" placeholder="Check myGov for this" oninput="helpSet('balance',this.value)"></div>
        <div class="two"><div class="field"><label for="hp-extra">Extra repayments</label><input class="inp" id="hp-extra" type="number" min="0" step="1" value="${h.extra||""}" placeholder="0" oninput="helpSet('extra',this.value)"></div>
          <div class="field"><label for="hp-xint">How often</label><select class="inp" id="hp-xint" onchange="helpSet('extraInt',this.value)">${optList(BILL_KEYS,h.extraInt,"every")}</select></div></div>
        <div class="two"><div class="field"><label for="hp-rate">Indexation each year (%)</label><input class="inp" id="hp-rate" type="number" min="0" max="15" step="0.1" value="${h.rate}" oninput="helpSet('rate',this.value)"></div>
          <div class="field"><label for="hp-grow">Pay rise each year (%)</label><input class="inp" id="hp-grow" type="number" min="0" max="30" step="0.5" value="${h.growth}" oninput="helpSet('growth',this.value)"></div></div>
        <div class="field"><label for="hp-add">Add-backs, e.g. reportable super</label><input class="inp" id="hp-add" type="number" min="0" step="1" value="${h.addbacks||""}" placeholder="0" oninput="helpSet('addbacks',this.value)"></div>
        <div class="set-row" style="border-top:0;padding:4px 0"><div><div class="h3">Take repayments out of my pay</div><div class="small">Only applies when your pay is entered before tax</div></div><div class="toggle${h.include?" on":""}" role="switch" tabindex="0" aria-checked="${!!h.include}" onclick="helpSet('include',!F$().help.include);this.classList.toggle('on')"></div></div>
      </div>
      <div><div class="tool-out" id="help-out"></div><div id="help-proj"></div></div>
    </div>`;
}
function helpSet(k,v){const h=F$().help;h[k]=k==="include"?!!v:k==="extraInt"?v:Math.max(0,parseFloat(v)||0);save();renderOutputs();}
function renderHelpOut(){
  const out=$("help-out");if(!out)return;
  const hc=helpCalc(),f=F$(),pp=payPeriod(),v=f.view;
  if(!hc.bal){out.innerHTML=`<div class="tool-note" style="grid-column:1/-1">Enter your HELP balance to see your repayments and when you'll pay it off. On ${money(hc.ri,{dp:0})} a year, your compulsory repayment would be <b>${money(helpRepay(hc.ri),{dp:0})}</b>.</div>`;$("help-proj").innerHTML="";return;}
  const p=helpProject();
  const nextJune=(()=>{const d=new Date();const y=d.getMonth()>5||(d.getMonth()===5&&d.getDate()>1)?d.getFullYear()+1:d.getFullYear();return y;})();
  out.innerHTML=cells([
    ["Repayment income",money(hc.ri,{dp:0})],
    ["Compulsory this year",money(hc.comp,{dp:0})],
    ["Per "+INT[pp.every].short.toLowerCase()+" pay",money(hc.comp/pp.n,{dp:2})],
    ["Extra repayments a year",money(hc.extra,{dp:0})],
    ["Indexation on 1 June "+nextJune,"≈ "+money(Math.max(0,hc.bal-hc.extra*daysBetween(ymd(),nextJune+"-06-01")/365)*(f.help.rate/100),{dp:0})],
    ["Paid off",p.done?`${p.yrs.length} yr${p.yrs.length===1?"":"s"} (FY${String(p.fy0+p.yrs.length).slice(2)})`:"Over 60 yrs"]
  ],1)+`<div class="tool-note">${hc.gap?`You're <b>${money(hc.gap,{dp:0})}</b> below the repayment threshold, so nothing is compulsory this year. Indexation still grows the balance unless you make extra repayments.`:`Your band: <b>${hc.band}</b>.`}
    ${f.income.basis==="gross"?(f.help.include&&hc.comp?` ${money(per(hc.comp),{dp:2})} ${INT[v].per} is taken out of your income above.`:""):` Your pay is entered after tax, so any HELP your employer already withholds is assumed to be in it. Before-tax income is estimated at ${money(hc.gross,{dp:0})}.`}
    ${p.done?` You'll repay about <b>${money(p.total,{dp:0})}</b> in total, ${money(Math.max(0,p.total-hc.bal),{dp:0})} more than your balance today because of indexation.`:""}</div>`;
  const ys=p.yrs.slice(0,12),mx=Math.max(...ys.map(y=>y.start),1);
  $("help-proj").innerHTML=ys.length>1?`<div class="h3" style="margin:16px 0 8px">Balance at the start of each financial year</div><div class="help-bars">${ys.map(y=>`<div class="hb"><span class="small">FY${String(y.fy+1).slice(2)}</span><div class="hb-track"><i style="width:${y.start/mx*100}%"></i></div><span class="amt">${money(y.start,{dp:0})}</span></div>`).join("")}${p.done&&p.yrs.length>12?`<div class="small">and ${p.yrs.length-12} more years</div>`:""}${!p.done?`<div class="small">At this income the balance keeps growing. Extra repayments above the yearly indexation would bring it down.</div>`:""}</div>`:"";
}
