/* ═══════════════════════════════════════════════
   ORBIT — liquid glass motion
   • a glass pill that slides and stretches between the selected tab or option
   • light that follows your finger or pointer across glass panels
   • a ripple of light where you press
   • the phone tab bar shrinks while you scroll down, and comes back when you scroll up
   ═══════════════════════════════════════════════ */
(function(){
"use strict";
const reduce=matchMedia("(prefers-reduced-motion: reduce)");

/* Chromium on desktop can bend the background through glass (an SVG lens). Safari can't, so it gets the frosted look only. */
const ua=navigator.userAgent;
if(/Chrome\//.test(ua)&&!/Mobile|Android|iPhone|iPad/.test(ua))document.documentElement.classList.add("refract");
document.body.insertAdjacentHTML("afterbegin",`<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><filter id="glass-lens" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="7" result="n"/><feGaussianBlur in="n" stdDeviation="2" result="s"/><feDisplacementMap in="SourceGraphic" in2="s" scale="22" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`);

/* ───────── sliding glass pill ───────── */
const GROUPS=".seg, .rail-nav";
const ITEMS=":scope > button.on, :scope > .rail-btn.on";
const last=new Map();
function keyOf(g){
  if(g.id)return g.id;
  const host=g.parentElement&&g.parentElement.closest("[id]");
  const all=host?[...host.querySelectorAll(GROUPS)]:[];
  return (host?host.id:"root")+":"+all.indexOf(g);
}
function place(th,pos,animate){
  const[x,y,w,h]=pos.split(",").map(Number);
  th.style.transition=animate&&!reduce.matches?"":"none";
  th.style.transform=`translate(${x}px,${y}px)`;
  th.style.width=w+"px";th.style.height=h+"px";th.style.opacity="1";
  th.dataset.pos=pos;
  if(animate&&!reduce.matches){th.classList.remove("stretch");void th.offsetWidth;th.classList.add("stretch");}
}
function syncPills(resize){
  document.querySelectorAll(GROUPS).forEach(g=>{
    if(!g.offsetParent&&getComputedStyle(g).position!=="fixed"&&!g.closest(".rail"))return;   // hidden
    let th=g.querySelector(":scope > .glass-pill");
    if(!th){th=document.createElement("span");th.className="glass-pill";th.setAttribute("aria-hidden","true");g.prepend(th);g.classList.add("has-pill");}
    const on=g.querySelector(ITEMS);
    if(!on){th.style.opacity="0";return;}
    const pos=`${on.offsetLeft},${on.offsetTop},${on.offsetWidth},${on.offsetHeight}`;
    const k=keyOf(g),before=th.dataset.pos||last.get(k);
    if(th.dataset.pos===pos)return;
    if(!th.dataset.pos&&before&&before!==pos&&!resize){place(th,before,false);void th.offsetWidth;}
    place(th,pos,!resize&&!!before&&before!==pos);
    last.set(k,pos);
  });
}
let _raf=0;
const schedule=()=>{if(_raf)return;_raf=requestAnimationFrame(()=>{_raf=0;syncPills(false);});};
new MutationObserver(muts=>{
  for(const m of muts){
    if(m.type==="attributes"){const t=m.target;if(t.matches&&(t.matches(".seg button,.rail-btn,.seg,.rail-nav")))return schedule();}
    else if(m.addedNodes.length)return schedule();
  }
}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden"]});
addEventListener("resize",()=>requestAnimationFrame(()=>syncPills(true)));
document.fonts&&document.fonts.ready.then(()=>syncPills(true));
addEventListener("load",()=>syncPills(true));
syncPills(true);

/* ───────── light that follows the pointer ───────── */
let _lp=null;
function light(x,y,target){
  const p=target&&target.closest&&target.closest(".panel");
  if(p){const r=p.getBoundingClientRect();p.style.setProperty("--px",(x-r.left)+"px");p.style.setProperty("--py",(y-r.top)+"px");
    // edge highlight turns to face the light
    const a=Math.atan2(y-(r.top+r.height/2),x-(r.left+r.width/2))*180/Math.PI+90;p.style.setProperty("--ga",a.toFixed(0)+"deg");}
  if(_lp&&_lp!==p)_lp.classList.remove("glow");
  if(p)p.classList.add("glow");_lp=p;
}
addEventListener("pointermove",e=>light(e.clientX,e.clientY,e.target),{passive:true});
addEventListener("pointerdown",e=>light(e.clientX,e.clientY,e.target),{passive:true});
document.addEventListener("pointerleave",()=>{if(_lp)_lp.classList.remove("glow");_lp=null;});

/* ───────── ripple of light where you press ───────── */
const RIPPLE=".btn,.rail-btn,.seg button,.icon-btn,.opt-tog,.area-chip,.ring,.cal-day,.av-opt";
addEventListener("pointerdown",e=>{
  if(reduce.matches||e.button>0)return;
  const el=e.target.closest&&e.target.closest(RIPPLE);if(!el||el.disabled)return;
  const r=el.getBoundingClientRect(),s=Math.max(r.width,r.height)*2.2,sp=document.createElement("span");
  sp.className="glass-ripple";sp.style.cssText=`left:${e.clientX-r.left-s/2}px;top:${e.clientY-r.top-s/2}px;width:${s}px;height:${s}px`;
  el.classList.add("rippling");el.appendChild(sp);
  setTimeout(()=>{sp.remove();if(!el.querySelector(".glass-ripple"))el.classList.remove("rippling");},650);
},{passive:true});

/* ───────── phone tab bar shrinks while scrolling down ───────── */
const rail=document.querySelector(".rail");
if(rail){
  let y0=scrollY,acc=0;
  addEventListener("scroll",()=>{
    const y=scrollY,d=y-y0;y0=y;
    acc=Math.sign(d)===Math.sign(acc)?acc+d:d;
    const was=rail.classList.contains("compact");
    if(y<60)rail.classList.remove("compact");
    else if(acc>24)rail.classList.add("compact");
    else if(acc<-16)rail.classList.remove("compact");
    if(was!==rail.classList.contains("compact"))followRail();
  },{passive:true});
  /* keep the pill on the selected tab while the bar changes size */
  let _f=0;
  function followRail(){cancelAnimationFrame(_f);const t0=performance.now();
    (function step(){syncPills(true);if(performance.now()-t0<520)_f=requestAnimationFrame(step);})();}
}
})();
