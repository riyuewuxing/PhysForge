import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-detuned-driven';
const baseline='8db53ff40ffd87d1fe312c8cb7d8cf50276f0836';
const out=path.resolve(process.env.PHYSFORGE_E09_OUT??'artifacts/e09-detuned');
const fileJob=process.env.PHYSFORGE_E09_SCOPE==='file',visualOnly=process.env.PHYSFORGE_E09_SCOPE==='visual-only';
const sha=s=>createHash('sha256').update(s).digest('hex'),by=(p,id)=>p.getByTestId(id),id=f=>f?'sf-canvas':'simulation-canvas';
const w0=Math.sqrt(40),alpha=1.6,wd=Math.sqrt(40-alpha*alpha);
const close=(a,b,e,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,k+': '+a+' vs '+b);
const sg=s=>Number.parseFloat(String(s??'').replace('−','-'));
const report={model,preset,baseline,scope:process.env.PHYSFORGE_E09_SCOPE,run:process.env.GITHUB_RUN_ID,source:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  product:process.env.PHYSFORGE_E09_PRODUCT,seals:{},phases:{},red:[],holds:[],errors:[],network:[],photos:{},frames:{}};
fs.mkdirSync(out,{recursive:true});let origin,browser,server,failed;
const read=async(p,f=false)=>JSON.parse(await by(p,id(f)).getAttribute('data-lc-rendered'));
const ann=(p,selector)=>p.locator(selector).evaluateAll(rows=>rows.flatMap(n=>[...n.querySelectorAll('annotation')].map(x=>x.textContent)));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const wait=(p,t,f=false)=>p.waitForFunction(({t,c})=>JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null')?.t>=t,{t,c:id(f)});
function oracle(t,w){
 const dx=.25*w-10/w,z=Math.hypot(.8,dx),im=10/z,phase=Math.atan2(dx,.8),iPart=im*Math.cos(w*t-phase),qPart=im/w*Math.sin(w*t-phase);
 const A=im/w*Math.sin(phase),B=(-im*Math.cos(phase)+alpha*A)/wd,e=Math.exp(-alpha*t),c=Math.cos(wd*t),s=Math.sin(wd*t);
 const qFree=e*(A*c+B*s),iFree=e*((B*wd-alpha*A)*c+(-A*wd-alpha*B)*s);
 return {dx,z,im,phase,qPart,iPart,qFree,iFree,q:qPart+qFree,i:iPart+iFree,u:10*Math.cos(w*t)};
}
function physical(s,w=4){
 // initialChargeC is a hidden free-mode input, not the effective driven q(0).
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.initialEnergyJ,s.driveVoltAmpUm,s.responseKind],['rlc-ac-resonance',.25,.1,.8,0,10,1]);
 if(s.t===0)assert.deepEqual([s.chargeQ,s.currentI,s.energyElectricJ,s.energyMagneticJ,s.jouleHeatJ,s.sourceWorkJ],[0,0,0,0,0,0]);
 close(s.driveOmega,w,1e-12,'true frequency');
 const ref=oracle(s.t,w),{i,q,u}=ref,ec=5*q*q,el=.125*i*i;
 for(const [k,x] of Object.entries({reactanceL:.25*w,reactanceC:10/w,impedanceR:.8,impedanceMag:ref.z,referenceCurrentPeak:ref.im,referencePhaseRad:ref.phase}))
  close(s[k],x,1e-11,'actual reference '+k);
 for(const [k,x] of Object.entries({chargeQ:q,currentI:i,uDriveV:u,uCapV:q/.1,uResV:.8*i,uIndV:u-.8*i-q/.1,energyElectricJ:ec,energyMagneticJ:el,totalEmEnergyJ:ec+el,lossPowerW:.8*i*i,drivePowerW:u*i}))
  close(s[k],x,5e-7,'actual evolving '+k);
 close(s.totalEmEnergyJ+s.jouleHeatJ,s.sourceWorkJ,1e-7,'signed source work and actual heat integration');
 return {state:s,ref};
}
async function photo(p,key,loc){
 const n=key+'.png',op={path:path.join(out,n),timeout:15000};
 const b=loc?await loc.screenshot(op):await p.screenshot(op);
 report.photos[n]={bytes:b.length,sha:sha(b),dimensions:p.viewportSize(),native:loc?'native locator':'native viewport'};return n;
}
async function phase(name,p,work){
 try{await work();report.phases[name]='ACTUAL_SCOPE_ASSERTED';}
 catch(e){failed??=e;report.phases[name]='RED_PRESERVE_ACTUAL';report.red.push({name,error:String(e.stack??e)});
  if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});
 }
}
function hold(kind,frame,info){report.holds.push({kind,frame,...info});}
function formulas(a,o,frame){
 const {ref:r,state:s}=o;
 assert.ok(a.includes('|Z|=\\sqrt{R^2+(X_L-X_C)^2}')&&a.includes('u_L+Ri+q/C=u_s')&&a.includes('E_C+E_L+Q_{\\rm heat}=E_0+W_s'),'actual teacher formulas exist');
 assert.ok(a.some(k=>k.includes('|Z|='+r.z.toFixed(3)+'\\,\\Omega')&&k.includes('I_m='+r.im.toFixed(3)+'\\,\\mathrm A')),'correct reference magnitude and peak');
 assert.ok(a.some(k=>k.startsWith('i='+s.currentI.toFixed(3)+'\\,\\mathrm A')),'separate signed actual current from reference amplitude');
 if(!a.some(k=>k.includes('X_L-X_C='+r.dx.toFixed(3)+'\\,\\Omega')))hold('model-detuned-signed-reactance-missing',frame,{expected:r.dx});
 if(!a.some(k=>/\\varphi|\\phi/.test(k)&&k.includes(r.phase.toFixed(3))))hold('model-detuned-reference-phase-missing',frame,{expected:r.phase});
}
function painter(){
 const p=CanvasRenderingContext2D.prototype,draws=new WeakMap(),gradients=new WeakMap(),tag='__e09PathLines';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid);
 const plot=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const rec=c=>{let d=draws.get(c.canvas);if(!d){d={path:[],labels:[],rects:[],fills:[],traces:[],ticks:[],arcs:[]};draws.set(c.canvas,d);}return d;};
 const css=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 const f=p.fillRect,clear=p.clearRect,g=p.createLinearGradient,stop=CanvasGradient.prototype.addColorStop;
 const reset=(c,x,y,w,h)=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1){
  const d=rec(c);d.path=[];d.labels=[];d.rects=[];d.fills=[];d.traces=[];d.ticks=[];d.arcs=[];
 }};
 p.clearRect=function(x,y,w,h){if(main(this)||plot(this))reset(this,x,y,w,h);return clear.apply(this,arguments);};
 p.fillRect=function(x,y,w,h){if(main(this)||plot(this))reset(this,x,y,w,h);
  if(main(this)&&typeof this.fillStyle==='object'&&gradients.has(this.fillStyle)&&w>2&&h>.15)
   rec(this).fills.push({a:css(this,x,y),b:css(this,x+w,y+h),color:gradients.get(this.fillStyle)});
  return f.apply(this,arguments);};
 p.createLinearGradient=function(){const q=g.apply(this,arguments);gradients.set(q,'');return q;};
 CanvasGradient.prototype.addColorStop=function(o,c){if(o===0&&gradients.has(this))gradients.set(this,c);return stop.apply(this,arguments);};
 const rect=p.strokeRect;p.strokeRect=function(x,y,w,h){if(main(this))rec(this).rects.push({a:css(this,x,y),b:css(this,x+w,y+h),color:this.strokeStyle});return rect.apply(this,arguments);};
 const ft=p.fillText;p.fillText=function(s,x,y,maxWidth){
  if(main(this)||plot(this)){
   const m=this.measureText(String(s)),factor=maxWidth>0?Math.min(1,maxWidth/Math.max(1,m.width)):1,a=css(this,x-m.actualBoundingBoxLeft*factor,y-m.actualBoundingBoxAscent),b=css(this,x+m.actualBoundingBoxRight*factor,y+m.actualBoundingBoxDescent);
   const v={s:String(s),x,y,at:css(this,x,y),left:a.x,right:b.x,top:a.y,bottom:b.y,font:this.font,color:this.fillStyle,factor,maxWidth:maxWidth??null};
   (main(this)?rec(this).labels:rec(this).ticks).push(v);
  }return ft.apply(this,arguments);
 };
 const begin=p.beginPath;p.beginPath=function(){if(main(this))rec(this).path=[];return begin.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){
  const base=p[k];p[k]=function(x,y){if(main(this))rec(this).path.push(css(this,x,y));return base.apply(this,arguments);};
 }
 const arc0=p.arc;p.arc=function(x,y,r,sa,ea){
  if(main(this)&&Math.abs(ea-sa)>6){const a=css(this,x,y),b=css(this,x+r,y);rec(this).arcs.push({center:a,r:Math.abs(b.x-a.x),stroke:this.strokeStyle});}
  return arc0.apply(this,arguments);
 };
 const Path=window.Path2D;
 class RecordedPath extends Path{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 }
 window.Path2D=RecordedPath;
 const stroke=p.stroke;p.stroke=function(q){
  if(main(this)){
   const d=rec(this);if(d.path.length===2||d.path.length===41||d.path.length===81||(d.path.length>=171&&d.path.length<=174))d.traces.push({color:this.strokeStyle,kind:d.path.length,points:d.path.slice()});
  }
  if(plot(this)&&q?.[tag]?.length>=8)rec(this).traces.push({color:this.strokeStyle,points:q[tag].map(([x,y])=>css(this,x,y))});
  return stroke.apply(this,arguments);
 };
 window.__lcFreeProof={read(id){
  const c=document.querySelector('[data-testid="'+id+'"]'),b=c.getBoundingClientRect(),d=draws.get(c)??{};
  const overlays=['right-control-panel','floating-scope-dock','fullscreen-formula','fullscreen-title','fullscreen-controls','story-hud'].flatMap(id=>{
   const r=document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();return r&&r.width&&r.height?[{id,left:r.left-b.left,right:r.right-b.left,top:r.top-b.top,bottom:r.bottom-b.top}]:[];
  });
  const z=document.querySelector('[data-testid="'+(id==='sf-canvas'?'sf-uplot':'uplot-container')+'"] canvas'),sc=z&&draws.get(z);
  return {state:JSON.parse(c.dataset.lcRendered),view:JSON.parse(c.dataset.lcView??'null'),canvas:{x:b.x,y:b.y,width:b.width,height:b.height,back:[c.width,c.height]},
   labels:d.labels?.slice(-40)??[],rects:d.rects?.slice(-28)??[],fills:d.fills?.slice(-18)??[],traces:d.traces?.slice(-90)??[],arcs:d.arcs?.slice(-24)??[],overlays,
   plot:sc?{ticks:sc.ticks.slice(-50),traces:sc.traces.slice(-18)}:null};
 }};
}

const painted=(p,f=false)=>p.evaluate(k=>window.__lcFreeProof.read(k),id(f));
const box=(a,b)=>({left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)});
const ix=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.6&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.6;
function dims(d){
 const v=d.view,k=.24*Math.min(v.width,v.height)*v.scale,px=.45*v.width+v.offsetX,py=.5*v.height+v.offsetY;
 return {k,map:(x,y)=>({x:px+x*k,y:py-y*k})};
}

function visual(d,frame,w=d.state.driveOmega){
 const {ref:r}=physical(d.state,w),{map,k}=dims(d),lab=d.labels.filter(x=>/^(i=|q=|uC=|uL=|u源=|Iₘ\(ω\)|参考 Iₘ|X_L=|X_C=|\|Z\|=|R=|ω=|ω₀=|串联 RLC|解析响应参考)/.test(x.s));
 const q=lab.find(l=>l.s.startsWith('q=')),note=lab.find(l=>l.s.startsWith('参考 Iₘ')),cap=lab.find(l=>l.s.startsWith('X_C=')),desc=lab.find(l=>l.s.startsWith('Iₘ(ω)')),ome=lab.find(l=>l.s.startsWith('ω₀='));
 assert.ok(q&&note&&cap&&desc&&ome);
 const m=Math.min(1.45/.8,.43/Math.max(.25*w,10/w)),base=map(1.05,-.24),re=map(1.05+.8*m,-.24),z=map(1.05+.8*m,-.24+r.dx*m);
 const line=(a,b,c)=>d.traces.some(x=>x.color===c&&x.points.length===2&&x.points.every((v,i)=>Math.hypot(v.x-[a,b][i].x,v.y-[a,b][i].y)<1.1));
 const paths={r:line(base,re,'#38bdf8'),net:line(re,z,'#fbbf24'),z:line(base,z,'#fbbf24')};
 assert.ok(paths.r&&paths.z&&paths.net);
 const mag=Math.max(.001,10/.8),peak=map(.36+2.52*(w0-1)/34,.52),sel=map(.36+2.52*(w-1)/34,.52+.64*r.im/mag);
 const circle=(a,rad)=>d.arcs.some(v=>Math.hypot(v.center.x-a.x,v.center.y-a.y)<1&&Math.abs(v.r-rad*k)<.8);
 const curve=d.traces.find(v=>v.kind>=171),ray=d.traces.find(x=>x.color==='#fbbf24'&&x.points.length===2&&x.points.every(t=>Math.abs(t.x-peak.x)<.85)&&x.points.some(t=>Math.abs(t.y-peak.y)<.85));
 assert.ok(curve&&ray&&circle(sel,.045)&&circle(map(-1.55,-.72),.23)&&d.traces.some(v=>v.kind===81),'actual selected point, peak, source and coil paint');
 const yy=[];for(let i=1;i<curve.points.length;i++){const a=curve.points[i-1],b=curve.points[i],u=Math.max(a.x,desc.left),v=Math.min(b.x,desc.right);
  if(v>=u&&b.x>a.x)for(const x of [u,v])yy.push(a.y+(x-a.x)*(b.y-a.y)/(b.x-a.x));}
 const curveGap=yy.length?Math.min(...yy)-desc.bottom:null;
 const groups={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),response:box(map(.33,1.33),map(2.94,-1.02)),
  ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),rail:box(map(-2.6,-1.9),map(2.6,-2.23))};
 const inkHits=lab.flatMap(t=>d.overlays.filter(z=>ix(t,z)).map(z=>({label:t.s,ink:[t.left,t.top,t.right,t.bottom],overlay:z.id})));
 const hostHits=Object.entries(groups).flatMap(([g,z])=>d.overlays.filter(h=>ix(z,h)).map(h=>[g,h.id]));
 const inner=lab.filter(l=>l!==note&&ix(l,note)).map(l=>l.s);
 const facts={frame,view:d.view,canvas:d.canvas,overlays:d.overlays,groups,inkHits,hostHits,paths,vector:{base,re,z},selectedPoint:sel,analyticPeak:peak,
  curveN:curve.kind,curveGap,captionText:desc.s,peakLabelInk:ome,peakAnchoringError:ome.at.x-peak.x,
  referenceInk:note,xCInk:cap,internalReferenceIntersections:inner,referenceLedgerHit:ix(note,groups.ledger),qInk:q,allLabels:lab,arrows:d.traces.filter(x=>x.kind===2).slice(0,16)};
 if(inkHits.length||hostHits.length)hold('shared-native-visible-host-overlap',frame,{view:d.view,overlays:d.overlays,inkHits,hostHits});
 if((curveGap??-Infinity)<1.5)hold('model-detuned-caption-curve-clearance',frame,{curveGap,ink:desc});
 if(Math.abs(facts.peakAnchoringError)>.8)hold('model-detuned-omega-zero-label-detached-from-analytic-peak',frame,{dx:facts.peakAnchoringError,omegaLabel:ome,peak});
 if(inner.length||facts.referenceLedgerHit)hold('model-detuned-reference-caption-collision',frame,{reference:note,xC:cap,ledger:groups.ledger,inner});
 if(d.canvas.width>=3600&&d.canvas.height>=1900&&parseFloat(q.font)<20)hold('model-detuned-UHD-classroom-text',frame,{qInk:q});
 return facts;
}
async function ctx(viewport,{record=false,offline=false}={}){
 const settings={viewport,acceptDownloads:true,locale:'zh-CN',offline,deviceScaleFactor:1,serviceWorkers:'block'};
 if(record)settings.recordVideo={dir:path.join(out,'recording-tmp'),size:viewport};
 const c=await browser.newContext(settings);await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(10500);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))report.network.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f){await p.goto(pathToFileURL(path.join(out,model+'.html')).href);assert.match(p.url(),/^file:/);}
 else{
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,model);
  const field=by(p,'preset-select');if(await field.inputValue()!==preset)await field.selectOption(preset);
 }
 await p.waitForFunction(({c})=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');return s?.t===0&&s.driveOmega===4&&s.resistanceR===.8&&s.responseKind===1;},{c:id(f)});
 await settle(p);const o=physical(await read(p,f));
 assert.equal(o.state.currentI,0);assert.equal(o.state.chargeQ,0);assert.ok(o.ref.iPart>2.7&&o.ref.qPart>1.2);
 return o;
}
async function ensureValues(p){const v=by(p,'btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();await settle(p);}
async function expandScope(p){
 const b=by(p,'btn-expand-oscilloscope');if(await b.isVisible())await b.click();
 await by(p,'floating-scope-dock').waitFor({state:'visible'});
 // At one stock sample the actual app intentionally shows the instruction,
 // not a uPlot paint. No seeded step, fake plot, or time before trusted Play.
 const empty=await by(p,'lc-scope-empty').isVisible(),plot=await by(p,'uplot-container').isVisible();
 assert.ok(empty||plot,'native scope body must expose the empty state or actual data');
 report.scopeBeforePlay={empty,plot};await settle(p);
}
const keys=['chargeQ','currentI','uDriveV','energyElectricJ','energyMagneticJ','jouleHeatJ','referenceCurrentPeak'];
async function clocks(p,f=false,waitHeld=false){
 const pref=f?'sf-':'',plot=f?'sf-uplot':'uplot-container';
 if(waitHeld)await p.waitForFunction(({c,r,u})=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');return s&&[r,u].every((k,i)=>Math.abs(s.t-Number(document.querySelector('[data-testid="'+k+'"]')?.dataset[i?'lastSampleT':'sampleTime']))<1e-9);},{c:id(f),r:pref+'lc-readouts',u:plot},{timeout:6000});
 return p.evaluate(({c,r,u,pref,keys})=>{const q=k=>document.querySelector('[data-testid="'+k+'"]'); const s=JSON.parse(q(c)?.dataset.lcRendered??'null');
  const d=q(r)?.dataset,p=q(u)?.dataset;return {t:s?.t??null,readout:d?.sampleTime??null,plot:p?.lastSampleT??null,n:p?.sampleCount??null,
   values:Object.fromEntries(keys.map(k=>[k,q(pref+'lc-'+k)?.textContent?.trim()??null]))};},{c:id(f),r:pref+'lc-readouts',u:plot,pref,keys});
}
function values(o,b){for(const k of keys)close(sg(b.values[k]),o.state[k],.00051,'actual visible held numeric '+k);}
async function motion(p){
 await expandScope(p);await ensureValues(p);
 const bar=p.locator('[data-testid=topbar]'),play=bar.getByTestId('btn-play-pause'),z=physical(await read(p));
 report.motion={start:z,initialPhoto:await photo(p,'01-detuned-trusted-paused-start')};
 assert.match(await play.getAttribute('aria-label'),/运行/);
 await p.evaluate(()=>{window.__motionTrusted=[];document.addEventListener('click',e=>{if(e.target.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))window.__motionTrusted.push({isTrusted:e.isTrusted,wallMs:performance.now()});},true);
  window.__motionP=new Promise((done,fail)=>{const rows=[];const d=performance.now()+7000;let last=-1;function tick(ms){
   const q=k=>document.querySelector('[data-testid="'+k+'"]'),c=q('simulation-canvas'),s=JSON.parse(c?.dataset.lcRendered??'null'),read=q('lc-readouts')?.dataset.sampleTime,plot=q('uplot-container')?.dataset;
   if(s&&s.t!==last){
    last=s.t;const sign=Math.sign(s.currentI);let paintArrow=null;
    if(Math.abs(s.currentI)>.7&&!rows.some(r=>r.paintArrow?.sign===sign)){
     const d=window.__lcFreeProof.read('simulation-canvas'),v=d.view,m=.24*Math.min(v.width,v.height)*v.scale;
     const x0=.45*v.width+v.offsetX,y0=.5*v.height+v.offsetY,target=[-2.02,-2.46].map(x=>x0+x*m),y=y0-1.18*m;
     const a=d.traces.find(e=>e.color==='#fbbf24'&&e.kind===2&&e.points.every(x=>Math.abs(x.y-y)<1.1)&&
      e.points.every(x=>target.some(t=>Math.abs(t-x.x)<1.1)));
     if(a)paintArrow={sign,points:a.points,direction:Math.sign(a.points[1].x-a.points[0].x),view:v};
    }
    rows.push({s,readout:read??null,plot:plot?.lastSampleT??null,n:plot?.sampleCount??null,wallMs:ms,paintArrow,
     iDOM:q('lc-currentI')?.textContent?.trim()??null,uDOM:q('lc-uDriveV')?.textContent?.trim()??null});
   }
   if(last>=.87)done(rows);else if(ms>d)fail(Error('no real advancing renderer window'));else requestAnimationFrame(tick);
  }requestAnimationFrame(tick);});});
 await play.click();const rows=await p.evaluate(()=>window.__motionP);await play.click();await settle(p);
 fs.writeFileSync(path.join(out,'actual-playback-rendered-states.json'),JSON.stringify(rows,null,2)+'\n');
 const actual=physical(await read(p)),events=await p.evaluate(()=>window.__motionTrusted);
 const photoPath=await photo(p,'02-actual-detuned-paused-after-reversal');
 const clocksAtPause=await clocks(p);
 const summarize=k=>({equal:rows.filter(x=>x[k]!==null&&Math.abs(x.s.t-Number(x[k]))<1e-9).length,missing:rows.filter(x=>x[k]===null).length,
  maxLag:Math.max(...rows.flatMap(x=>x[k]===null?[]:[Math.abs(x.s.t-Number(x[k]))]),0)});
 const signPairs=rows.slice(1).flatMap((r,i)=>rows[i].s.currentI>0&&r.s.currentI<0?[[rows[i].s.t,r.s.t,rows[i].s.currentI,r.s.currentI]]:[]);
 const sourcePairs=rows.slice(1).flatMap((r,i)=>rows[i].s.uDriveV>0&&r.s.uDriveV<0?[[rows[i].s.t,r.s.t,rows[i].s.uDriveV,r.s.uDriveV]]:[]);
 const tmax=Math.max(...rows.slice(1).map((v,i)=>v.s.t-rows[i].s.t));
 const errs=rows.map(({s})=>{const {ref:r}=physical(s);return [Math.abs(s.chargeQ-r.q),Math.abs(s.currentI-r.i),Math.abs(s.totalEmEnergyJ+s.jouleHeatJ-s.sourceWorkJ)];});
 const heldTruth=report.motion.held={actual,clocksAtPause,events,photoPath,samples:rows.length,maxSimGap:tmax,
  first:rows[0].s.t,last:rows.at(-1).s.t,sourcePairs,signPairs,arrows:rows.flatMap(x=>x.paintArrow?[{...x.paintArrow,t:x.s.t,i:x.s.currentI}]:[]),maxIndependentError:errs[0].map((_,i)=>Math.max(...errs.map(x=>x[i]))),
  readout:summarize('readout'),plot:summarize('plot')};
 assert.ok(events.length===2&&events.every(e=>e.isTrusted)&&rows.length>=28&&tmax<=.12);
 assert.equal(rows[0].s.t,0);assert.ok(sourcePairs.length===1&&signPairs.length>=1&&actual.state.currentI<0);
 assert.ok(heldTruth.arrows.some(a=>a.sign===1&&a.direction===-1)&&heldTruth.arrows.some(a=>a.sign===-1&&a.direction===1),'real native positive and negative arrow direction');
 assert.ok(signPairs.every(([a,b])=>oracle(a,4).i>0&&oracle(b,4).i<0));
 assert.ok(sourcePairs[0][0]<Math.PI/8&&sourcePairs[0][1]>Math.PI/8);
 assert.ok(rows.every((x,i)=>!i||x.s.jouleHeatJ>=rows[i-1].s.jouleHeatJ-1e-9));
 if(heldTruth.readout.equal!==rows.length||heldTruth.plot.equal!==rows.length)hold('shared-active-three-clocks-not-instantaneous',photoPath,{samples:rows.length,readout:heldTruth.readout,plot:heldTruth.plot});
 await p.waitForTimeout(150);assert.deepEqual(await read(p),actual.state);
 const stable=await clocks(p,false,true);values(actual,stable);heldTruth.stable=stable;
 const a=await ann(p,'[data-testid=formula-card]');formulas(a,actual,photoPath);heldTruth.formula=a;
 report.frames.motionHeld=visual(await painted(p),photoPath);
}
async function axes(p){
 await by(p,'uplot-container').waitFor({state:'visible'});
 const first=await read(p);const A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b');
 const choose=async(btn,k)=>{for(let i=0;i<11&&(await btn.getAttribute('data-channel-key'))!==k;i++)await btn.click();assert.equal(await btn.getAttribute('data-channel-key'),k);};
 report.axes={};
 for(const [kind,a,b,units,colors] of [
 ['separate','currentI','uDriveV',['A','V'],['#f472b6','#38bdf8']],['shared','totalEmEnergyJ','jouleHeatJ',['J','J'],['#38bdf8','#fb7185']]]){
  await choose(A,a);await choose(B,b);await p.waitForFunction(({a,b,kind})=>{const u=document.querySelector('[data-testid=uplot-container]');
   return u?.dataset.plotChannelA===a&&u?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===kind;},{a,b,kind});await settle(p);
  const eq=await clocks(p,false,true),d=await painted(p),titles=[await A.getAttribute('title'),await B.getAttribute('title')];
  const lines=colors.map(c=>d.plot?.traces.findLast(v=>v.color===c));const xx=lines.flatMap(o=>o?.points.map(q=>q.x)??[]),ll=Math.min(...xx),rr=Math.max(...xx);
  const t=d.plot?.ticks.filter(x=>/^[-−]?\d+(\.\d+)?$/.test(x.s))??[];
  const rails={left:t.filter(x=>x.at.x<=ll+1.5),right:t.filter(x=>x.at.x>=rr-1.5)};
  const n=Number(eq.n), png=await photo(p,'03-detuned-native-'+kind+'-axes');
  report.axes[kind]={a,b,units,titles,n,lines,rails,eq,png};
  assert.deepEqual(await read(p),first);assert.ok(n>30&&lines.every(l=>l?.points.length>16)&&titles.every((x,i)=>x?.includes('('+units[i]+')')));
  if(kind==='separate'&&Object.values(rails).some(side=>!side.some(x=>Math.abs(sg(x.s))>0)))hold('shared-native-two-scale-rail-missing-nonzero',png,{rails,titles});
 }
 assert.equal(report.axes.separate.n,report.axes.shared.n);
}

async function layers(p){
 const panel=by(p,'right-control-panel'),sum=panel.locator('summary').filter({hasText:'更多参数与图层'});
 if(!(await sum.evaluate(e=>e.parentElement.open)))await sum.click();
 const raw=async()=>sha(Buffer.from((await by(p,id(false)).evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64'));
 const same=await read(p), before=await raw();report.layers={stateT:same.t,before,states:{}};
 for(const [k,label] of [['phasor','受迫解析阻抗与响应参考'],['circuit','真实 LC/RLC 回路']]){
  const ctl=panel.getByRole('checkbox',{name:label,exact:true});assert.ok(await ctl.isChecked());await ctl.uncheck();await settle(p);
  const live=await painted(p), seen={phasor:live.traces.some(t=>t.kind>=171),coil:live.traces.some(t=>t.kind===81)};
  const row=report.layers.states[k]={seen,off:await raw()};
  assert.deepEqual(seen,k==='phasor'?{phasor:false,coil:true}:{phasor:true,coil:false});assert.notEqual(before,row.off);assert.deepEqual(await read(p),same);
  await ctl.check();await settle(p);row.restored=await raw();assert.deepEqual(row.restored,before);assert.deepEqual(await read(p),same);
 }
 if(await sum.evaluate(e=>e.parentElement.open))await sum.click();
}
async function print(p){
 const o=physical(await read(p));await by(p,'btn-export-studio').click();const box=by(p,'svg-preview-box');
 await box.locator('svg').waitFor({state:'visible'});const next=p.waitForEvent('download');await by(p,'btn-download-svg').click();
 const sw=await next;assert.equal(await sw.failure(),null);const n='detuned-actual-held-worksheet.svg';
 await sw.saveAs(path.join(out,n));const b=fs.readFileSync(path.join(out,n));
 const svg=await box.evaluate((el,s)=>{
  const d=new DOMParser().parseFromString(s,'image/svg+xml').documentElement,live=el.querySelector('svg');
  const tags=k=>[...d.children].filter(i=>i.localName===k);
  const t=[...live.children].filter(e=>e.localName==='text').map(e=>{const b=e.getBBox();return {s:e.textContent,box:[b.x,b.y,b.x+b.width,b.y+b.height],attrs:e.getAttribute('font-size')};});
  return {valid:d.localName==='svg'&&!d.querySelector('parsererror,script,foreignObject,image'),title:d.querySelector('title')?.textContent??null,
   labels:tags('text').map(x=>x.textContent),textBoxes:t,loops:tags('polyline').map(x=>x.getAttribute('points').split(/\s+/).length),arrows:tags('line').filter(x=>x.hasAttribute('marker-end')).length};
 },b.toString('utf8'));
 report.print={...o,n,bytes:b.length,sha:sha(b),svg,png:await photo(p,'04-detuned-true-worksheet',box)};
 assert.ok(svg.valid&&svg.loops.includes(81)&&svg.loops.includes(41)&&svg.loops.some(x=>x>=171)&&svg.arrows>=5);
 assert.deepEqual(svg.labels,svg.textBoxes.map(x=>x.s));
 assert.ok(svg.labels.includes('X_L=1.00')&&svg.labels.includes('X_C=2.50')&&svg.labels.includes('|Z|=1.700 Ω')&&svg.labels.includes('参考 Iₘ=5.882 A · 非瞬时电流')&&
  svg.labels.includes('i='+o.state.currentI.toFixed(3)+' A')&&svg.labels.some(x=>x.includes('非时域实测')));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),o.state);
}
async function drag(p){
 const o=physical(await read(p)),v=await painted(p),{map}=dims(v),n=8;
 const xy=w=>{const t=map(-2.6+5.2*(w-1)/34,-2.18);return [v.canvas.x+t.x,v.canvas.y+t.y];};
 report.drag={start:o,coords:[xy(4),xy(n)]};
 await p.evaluate(()=>{window.__detunedPointer=[];for(const k of ['pointerdown','pointermove','pointerup'])document.addEventListener(k,e=>{if(window.__detunedPointer.length<64)window.__detunedPointer.push({k,x:e.clientX,y:e.clientY,trust:e.isTrusted,buttons:e.buttons,target:e.target?.dataset?.testid??null});},true);});
 await p.mouse.move(...xy(4));await settle(p);await p.mouse.down();await p.mouse.move(...xy(n),{steps:9});await p.mouse.up();
 await p.waitForFunction(n=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveOmega-n)<.11,n);
 await settle(p);const s=await read(p), w=s.driveOmega,b=physical(s,w),events=await p.evaluate(()=>window.__detunedPointer);
 const png=await photo(p,'05-detuned-true-frequency-handle-to-inductive');
 report.drag.after={...b,events,png,visual:visual(await painted(p),png),formula:await ann(p,'[data-testid=formula-card]')};
 assert.ok(events.some(e=>e.k==='pointerdown'&&e.trust)&&events.some(e=>e.k==='pointermove'&&e.trust&&e.buttons===1)&&events.some(e=>e.k==='pointerup'&&e.trust));
 assert.ok(o.ref.dx<0&&b.ref.dx>0&&b.ref.phase>0&&b.state.t===0&&b.state.currentI===0);
 if(process.env.PHYSFORGE_E09_SCOPE==='visual-only')formulas(report.drag.after.formula,b,png);
 const bar=p.locator('[data-testid=topbar]');await bar.getByTestId('btn-step').click();await settle(p);
 const stepped=physical(await read(p),w);close(stepped.state.t,1/60,1e-9,'actual single step');assert.ok(stepped.state.currentI>0);report.drag.step=stepped;
 await bar.getByTestId('btn-reset').click();await settle(p);assert.deepEqual(await read(p),b.state);report.drag.resetExact=true;
 const sel=by(p,'preset-select');if(await sel.inputValue()===preset)await sel.selectOption('lc-free-energy-exchange');await sel.selectOption(preset);await settle(p);
 const back=physical(await read(p));assert.equal(back.state.t,0);assert.equal(back.state.currentI,0);close(back.ref.dx,-1.5,1e-12,'stock recovery');report.drag.stock=back;
}
async function views(width,height){
 const {c,p}=await ctx({width,height});const k=String(width);
 try{
  await phase('native-ordinary-and-direct-'+k,p,async()=>{
   const start=await open(p);await ensureValues(p);
   const frame=await photo(p,k+'-detuned-ordinary');
   const z=report.frames[k]={ordinary:{appearance:visual(await painted(p),frame),frame}};
   const fsButton=by(p,'btn-fullscreen-speech');
   if(!(await fsButton.isVisible()))await by(p,'btn-tools-menu').click();
   await fsButton.click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   const direct=await photo(p,k+'-detuned-direct-fullscreen');
   z.direct={appearance:visual(await painted(p),direct),frame:direct};
   assert.deepEqual(await read(p),start.state);
   assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
  });
  if(width===1024&&await by(p,'btn-exit-fullscreen-speech').isVisible()){
   await phase('actual-generated-story-beat-six',p,async()=>{
    await by(p,'btn-toggle-story').click();await by(p,'story-hud').waitFor();
    await by(p,'story-hud').getByRole('button',{name:/第\s*6\s*镜/}).click();
    await by(p,'story-progress').filter({hasText:'6/9'}).waitFor();await settle(p);
    const o=physical(await read(p)),a=await ann(p,'[data-testid=fullscreen-formula]');
    const s=await photo(p,'1024-detuned-actual-generated-beat-six');
    report.story={beat:preset,progress:await by(p,'story-progress').innerText(),caption:await by(p,'story-caption').innerText(),t:o.state.t,
      frame:s,view:visual(await painted(p),s),formula:a};
    assert.equal(o.state.t,0);assert.match(report.story.caption,/失谐|有阻受迫/);formulas(a,o,s);
    await by(p,'btn-exit-fullscreen-speech').click();await settle(p);assert.deepEqual(await read(p),o.state);report.story.returned=true;
   });
  }
 }finally{await c.close();}
}
async function file(p){
 const z=await open(p,true),buffer=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=lc-reference]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const init=await photo(p,'file-actual-disconnected-detuned-zero'),aa=await ann(p,'[data-formula-id]');
 report.file={url:p.url().split('/').at(-1),scheme:'file:',bytes:buffer.length,sha:sha(buffer),state:z,init,formula:aa};
 formulas(aa,z,init);
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=0;i<6;i++)await step.click();
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const o=physical(await read(p,true)),eq=await clocks(p,true,true),a=await ann(p,'[data-formula-id]');
 const png=await photo(p,'file-actual-disconnected-six-trusted-steps'),d=await painted(p,true);
 report.file.held={...o,eq,formula:a,png,appearance:visual(d,png)};
 close(o.state.t,.1,1e-8,'six actual steps offline');values(o,eq);formulas(a,o,png);
 assert.ok(o.state.currentI>0&&o.state.sourceWorkJ>.1&&Math.abs(o.state.currentI-o.ref.iPart)>.25);
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);assert.deepEqual(await read(p,true),z.state);report.file.resetExact=true;
}
try{
 if(!fileJob){
  report.seals.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(fileJob){
  const {p,c}=await ctx({width:1280,height:760},{offline:true});
  try{await phase('actual-disconnected-native-file',p,()=>file(p));}finally{await c.close();}
 }else if(visualOnly){
  const {p,c}=await ctx({width:1280,height:720});
  try{
   await open(p);await ensureValues(p);
   for(let i=0;i<12;i++)await p.locator('[data-testid=topbar]').getByTestId('btn-step').click();
   await settle(p);close((await read(p)).t,.2,1e-8,'actual selected demonstration state utilizing native Step');
   const pth=await photo(p,'compact-true-current-reference');const o=physical(await read(p));
   report.frames.modelRetest={appearance:visual(await painted(p),pth),formula:await ann(p,'[data-testid=formula-card]')};
   formulas(report.frames.modelRetest.formula,o,pth);
   await phase('updated-real-print',p,()=>print(p));
   await phase('updated-real-frequency-readout',p,()=>drag(p));
  }finally{await c.close();}
  await views(1024,576);await views(3840,2160);
 }else{
  const {p,c}=await ctx({width:1280,height:720},{record:true});const v=p.video();
  try{
   await phase('true-native-short-release-and-current-reversal',p,async()=>{await open(p);await motion(p);});
   if((await read(p).catch(()=>null))?.t>.75){
    await phase('held-distinct-units-and-true-history',p,()=>axes(p));
    await phase('actual-layer-separation-held-restoration',p,()=>layers(p));
    await phase('actual-worksheet-and-preview',p,()=>print(p));
    await phase('actual-frequency-rail-real-step-and-reset',p,()=>drag(p));
   }
  }finally{await c.close();}
  await phase('decode-actual-browser-video',null,async()=>{
   const n='detuned-real-native-start-and-reversal.webm',dest=path.join(out,n);
   await v.saveAs(dest);const b=fs.readFileSync(dest);
   fs.rmSync(path.join(out,'recording-tmp'),{recursive:true,force:true});
   const m=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
   report.video={n,bytes:b.length,sha:sha(b),stream:m.streams[0],duration:Number(m.format.duration)};
   assert.ok(m.streams[0].width===1280&&m.streams[0].height===720&&Number(m.streams[0].nb_read_frames)>=35);
  });
  await views(1024,576);await views(3840,2160);
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);
}catch(e){failed??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'RED_PRESERVE_ACTUAL_PARTIAL':report.holds.length?'ACTUAL_HOLDS_PRESERVED':'ACTUAL_SCOPED_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed||report.holds.length){process.exitCode=1;if(failed)console.error(failed);else console.error(report.holds.map(x=>x.kind));}
}
