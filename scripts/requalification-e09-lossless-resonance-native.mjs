import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='lc-lossless-resonance',w0=1/Math.sqrt(.25*.1);
const mode=process.env.PHYSFORGE_LOSSLESS_SCOPE??'web',file=mode==='file';
const out=path.resolve(process.env.PHYSFORGE_LOSSLESS_OUT??'artifacts/e09-lossless-resonance');
const sha=b=>createHash('sha256').update(b).digest('hex'),by=(p,id)=>p.getByTestId(id),id=f=>f?'sf-canvas':'simulation-canvas';
const report={model,preset,mode,fixture:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product:process.env.PHYSFORGE_LOSSLESS_PRODUCT,run:process.env.GITHUB_RUN_ID,net:[],errors:[],red:[],holds:[],photos:{},views:{},phases:{}};
fs.mkdirSync(out,{recursive:true});let browser,server,origin,failed;
const read=async(p,f=false)=>JSON.parse(await by(p,id(f)).getAttribute('data-lc-rendered'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const num=a=>Number.parseFloat(String(a??'').replaceAll('−','-'));
const close=(a,b,e,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,label+': '+a+' vs '+b);
function theory(t,amp,w=w0){
 const ampQ=amp*t/(2*.25*w),q=ampQ*Math.sin(w*t),i=(amp/(2*.25*w))*Math.sin(w*t)+(amp*t/(2*.25))*Math.cos(w*t);
 return {ampQ,q,i,u:amp*Math.cos(w*t),eC:5*q*q,eL:.125*i*i};
}
function finite(s,amp=10){
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.driveVoltAmpUm,s.responseKind,s.initialEnergyJ,s.impedanceMag],['rlc-ac-resonance',.25,.1,0,amp,3,0,0]);
 close(s.driveOmega,w0,1e-12,'actual exact classroom drive setting');
 for(const k of ['referenceCurrentPeak','referencePhaseRad'])assert.ok(!Object.hasOwn(s,k),'unavailable reference '+k);
 if(s.t<.45)assert.ok(!Object.hasOwn(s,'measuredPeriod'),'no observed crossing interval before event');
 const o=theory(s.t,amp,s.driveOmega),{q,i,u,eC,eL}=o;
 for(const [k,v] of Object.entries({chargeQ:q,currentI:i,uDriveV:u,uResV:0,uCapV:q/.1,uIndV:u-q/.1,energyElectricJ:eC,energyMagneticJ:eL,totalEmEnergyJ:eC+eL,
  lossPowerW:0,drivePowerW:u*i,jouleHeatJ:0}))close(s[k],v,3e-7,'finite independent '+k);
 close(s.sourceWorkJ,s.totalEmEnergyJ,1e-7,'actual integrated signed source work equals true stored energy without R dissipation');
 return {state:s,analytic:o};
}
async function photo(p,key,el){
 const name=key+'.png',o={path:path.join(out,name),timeout:15000};const b=el?await el.screenshot(o):await p.screenshot(o);
 report.photos[name]={sha:sha(b),bytes:b.length,viewport:p.viewportSize(),source:el?'actual native locator':'actual native viewport'};return name;
}
async function phase(name,p,task){
 try{await task();report.phases[name]='ACTUAL_SCOPE_ASSERTED';}
 catch(e){failed??=e;report.red.push({name,error:String(e.stack??e)});report.phases[name]='ACTUAL_RED_PRESERVED';if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}
const hold=(kind,frame,o)=>report.holds.push({kind,frame,...o});
const pure=async p=>sha(Buffer.from((await by(p,id(false)).evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64'));
async function formula(p,sel,state,frame){
 const a=await p.locator(sel).evaluateAll(r=>r.flatMap(e=>[...e.querySelectorAll('annotation')].map(x=>x.textContent)));
 assert.ok(a.length>=3,'genuine visible-app KaTeX formula elements');
 assert.ok(a.some(x=>x.includes('i='+state.currentI.toFixed(3))&&x.includes('q='+state.chargeQ.toFixed(3))),'actual finite signed field values');
 assert.ok(!a.some(x=>/I_m\s*=|\\infty|Infinity|NaN/.test(x)),'no invented reference amplitude or displayed actual infinity');
 return a;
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



function appearance(d,frame,amp=d.state.driveVoltAmpUm){
 const o=finite(d.state,amp),{k,map}=dims(d);
 const y=map(0,1.18).y, span=[map(-2.46,0).x,map(-2.02,0).x];
 const arrow=d.traces.filter(l=>l.kind===2&&l.color==='#fbbf24'&&l.points.every(p=>Math.abs(p.y-y)<1.1&&span.some(x=>Math.abs(x-p.x)<1.1)));
 const status=d.labels.find(q=>q.s.includes('无有限周期稳态')),q=d.labels.find(q=>q.s.startsWith('q=')),i=d.labels.find(q=>q.s.startsWith('i='));
 assert.ok(status&&q&&i&&d.traces.some(a=>a.kind===81)&&d.arcs.some(a=>Math.abs(a.r-.23*k)<.8));
 assert.equal(q.s,'q='+o.state.chargeQ.toFixed(3)+' C');assert.equal(i.s,'i='+o.state.currentI.toFixed(3)+' A');
 assert.ok(!d.labels.some(x=>/∞|Infinity|NaN|Iₘ=/.test(x.s))&&!d.traces.some(x=>x.kind>=171),'no fake steady amplitude curve, number or instantaneous infinity');
 if(Math.abs(o.state.currentI)>1e-8){assert.ok(arrow.some(x=>Math.sign(x.points[1].x-x.points[0].x)===-Math.sign(o.state.currentI)),'actual directional circuit arrow');}
 else assert.equal(arrow.length,0);
 const groups={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),right:box(map(.33,1.33),map(2.94,-1.02)),
  ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),rail:box(map(-2.6,-1.9),map(2.6,-2.23))};
 const label=d.labels.filter(l=>/^(i=|q=|uC=|uL=|u源=|储能|ω=|X_C=|X_L=|\|Z\|=|理想精确|串联|解析响应参考|电流随|电荷包络|T₀)/.test(l.s));
 const shared=Object.entries(groups).flatMap(([k,v])=>d.overlays.filter(h=>ix(v,h)).map(h=>[k,h.id]));
 const ink=label.flatMap(k=>d.overlays.filter(v=>ix(v,k)).map(h=>({s:k.s,box:[k.left,k.top,k.right,k.bottom],host:h.id})));
 const right=label.filter(k=>/理想精确|解析响应参考|电流随|电荷包络/.test(k.s));
 const internal=right.flatMap(k=>d.labels.filter(x=>x!==k&&ix(x,k)).map(x=>[k.s,x.s]));
 if(shared.length||ink.length)hold('shared-lossless-native-occlusion',frame,{view:d.view,canvas:d.canvas,overlays:d.overlays,groups,shared,ink});
 if(internal.length)hold('model-lossless-reference-type-overlap',frame,{internal,right});
 if(d.canvas.width>=3600&&d.canvas.height>=1900&&parseFloat(q.font)<20)hold('model-lossless-tiny-UHD-main-quantity',frame,{q});
 return {frame,actual:o,view:d.view,canvas:d.canvas,overlays:d.overlays,groups,shared,ink,q,right,internal,arrow,labels:d.labels};
}
async function ctx(viewport,{record=false,offline=false}={}){
 const o={viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline,serviceWorkers:'block'};
 if(record)o.recordVideo={dir:path.join(out,'native-recording-tmp'),size:viewport};
 const c=await browser.newContext(o);await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(10800);
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))report.net.push(r.url());});
 return {c,p};
}
async function open(p,f=false){
 if(f){await p.goto(pathToFileURL(path.join(out,model+'.html')).href);assert.match(p.url(),/^file:/);}
 else{
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
  const q=by(p,'preset-select');if(await q.inputValue()!==preset)await q.selectOption(preset);
 }
 await p.waitForFunction(c=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');return s?.driveVoltAmpUm===10&&s.resistanceR===0&&s.responseKind===3&&s.t===0;},id(f));
 await settle(p);const start=finite(await read(p,f));assert.equal(start.state.currentI,0);assert.equal(start.state.chargeQ,0);assert.equal(start.state.uDriveV,10);
 return start;
}
async function values(p){const v=by(p,'btn-toggle-formula-values');if(await v.getAttribute('aria-pressed')!=='true')await v.click();await settle(p);}
async function clocks(p,f=false,stable=false){
 const pre=f?'sf-':'',canvasID=id(f),scope=f?'sf-uplot':'uplot-container';
 if(stable)await p.waitForFunction(({canvasID,pre,scope})=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),s=JSON.parse(q(canvasID)?.dataset.lcRendered??'null');
  return s&&[q(pre+'lc-readouts')?.dataset.sampleTime,q(scope)?.dataset.lastSampleT].every(x=>typeof x==='string'&&Math.abs(s.t-Number(x))<1e-9);
 },{canvasID,pre,scope},{timeout:7000});
 return p.evaluate(({canvasID,pre,scope})=>{
  const q=k=>document.querySelector('[data-testid="'+k+'"]'),s=JSON.parse(q(canvasID)?.dataset.lcRendered??'null');
  return {canvas:s?.t??null,readout:q(pre+'lc-readouts')?.dataset.sampleTime??null,plot:q(scope)?.dataset.lastSampleT??null,n:q(scope)?.dataset.sampleCount??null,
   status:q(pre+'lc-status')?.textContent?.trim()??null,values:Object.fromEntries(['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV','naturalPeriod','measuredPeriod','referenceCurrentPeak'].map(k=>[k,q(pre+'lc-'+k)?.textContent?.trim()??null]))};
 },{canvasID,pre,scope});
}
function exactRead(d,s){
 assert.match(d.status,/理想精确谐振.*无有限周期稳态/);
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV','naturalPeriod'])close(num(d.values[k]),s[k],.00051,'genuine native DOM '+k);
 assert.equal(d.values.measuredPeriod,'—');assert.equal(d.values.referenceCurrentPeak,null);
}

async function motion(p){
 const exp=by(p,'btn-expand-oscilloscope');if(await exp.isVisible())await exp.click();await by(p,'floating-scope-dock').waitFor({state:'visible'});
 assert.ok(await by(p,'lc-scope-empty').isVisible()||await by(p,'uplot-container').isVisible());await values(p);
 const play=p.locator('[data-testid=topbar]').getByTestId('btn-play-pause'),start=finite(await read(p)),before=await pure(p);
 assert.match(await play.getAttribute('aria-label'),/运行/);
 report.motion={start,before,png:await photo(p,'01-actual-lossless-paused-start')};
 await p.evaluate(()=>{const q=k=>document.querySelector('[data-testid="'+k+'"]');
  window.__losslessClick=[];document.addEventListener('click',e=>{if(e.target.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))window.__losslessClick.push({trust:e.isTrusted,ms:performance.now()});},true);
  window.__losslessRunning=new Promise((resolve,reject)=>{const rows=[],found=new Set();let last=-1;const deadline=performance.now()+6700;
   function loop(ms){
    const s=JSON.parse(q('simulation-canvas')?.dataset.lcRendered??'null'),d=q('lc-readouts')?.dataset.sampleTime,u=q('uplot-container')?.dataset;
    if(s&&s.t>last){
     last=s.t;const sign=Math.sign(s.currentI);let arrow=null;
     if(Math.abs(s.currentI)>.70&&!found.has(sign)){
      const d=window.__lcFreeProof.read('simulation-canvas'),v=d.view,k=.24*Math.min(v.width,v.height)*v.scale,x0=.45*v.width+v.offsetX,y=.5*v.height+v.offsetY-1.18*k;
      const xs=[-2.46,-2.02].map(X=>x0+X*k);
      const a=d.traces.find(x=>x.kind===2&&x.color==='#fbbf24'&&x.points.every(p=>Math.abs(p.y-y)<1&&xs.some(t=>Math.abs(t-p.x)<1)));
      if(a){found.add(sign);arrow={sign,dx:Math.sign(a.points[1].x-a.points[0].x),points:a.points};}
     }
     rows.push({s,dom:d??null,plot:u?.lastSampleT??null,n:u?.sampleCount??null,ms,arrow});
    }
    if(last>=.46)resolve(rows);else if(ms>deadline)reject(Error('actual lossless physics clock did not advance'));else requestAnimationFrame(loop);
   }requestAnimationFrame(loop);
  });
 });
 await play.click();const rows=await p.evaluate(()=>window.__losslessRunning);await play.click();await settle(p);
 fs.writeFileSync(path.join(out,'raw-actual-lossless-RAF-states.json'),JSON.stringify(rows,null,2)+'\n');
 const end=finite(await read(p)),after=await pure(p),png=await photo(p,'02-actual-lossless-held-after-reversal');
 const gestures=await p.evaluate(()=>window.__losslessClick),axisAtHold=await clocks(p),n=rows.length;
 const stats=k=>({equal:rows.filter(x=>x[k]!==null&&Math.abs(x.s.t-Number(x[k]))<1e-9).length,
  maxLag:Math.max(...rows.flatMap(x=>x[k]===null?[]:[Math.abs(x.s.t-Number(x[k]))]),0),missing:rows.filter(x=>x[k]===null).length});
 const pairs=k=>rows.slice(1).flatMap((x,i)=>rows[i].s[k]>0&&x.s[k]<0?[[rows[i].s.t,x.s.t,rows[i].s[k],x.s[k]]]:[]);
 const arrows=rows.flatMap(x=>x.arrow?[{...x.arrow,t:x.s.t,i:x.s.currentI}]:[]);
 const zs=rows.map(({s})=>{const a=finite(s).analytic;return [Math.abs(s.chargeQ-a.q),Math.abs(s.currentI-a.i),Math.abs(s.totalEmEnergyJ-s.sourceWorkJ)];});
 const proof=report.motion.held={end,after,png,gestures,axisAtHold,n,first:rows[0].s.t,last:rows.at(-1).s.t,
  maxGap:Math.max(...rows.slice(1).map((x,i)=>x.s.t-rows[i].s.t)),arrows,sourcePairs:pairs('uDriveV'),currentPairs:pairs('currentI'),
  residual:zs[0].map((_,i)=>Math.max(...zs.map(x=>x[i]))),readout:stats('dom'),chart:stats('plot')};
 assert.ok(n>=18&&proof.maxGap<.099&&proof.first===0&&gestures.length===2&&gestures.every(x=>x.trust));
 assert.ok(end.state.currentI<0&&end.state.totalEmEnergyJ>0&&end.state.t<.67&&after!==before);
 assert.ok(arrows.some(a=>a.sign===1&&a.dx===-1)&&arrows.some(a=>a.sign===-1&&a.dx===1));
 assert.ok(proof.currentPairs.length===1&&proof.sourcePairs.length===1&&proof.sourcePairs[0][1]<proof.currentPairs[0][0]);
 assert.ok(proof.currentPairs.every(([a,b])=>theory(a,10).i>0&&theory(b,10).i<0));
 await p.waitForTimeout(130);assert.deepEqual(await read(p),end.state);
 proof.stable=await clocks(p,false,true);exactRead(proof.stable,end.state);
 if(proof.readout.equal!==n||proof.chart.equal!==n)hold('shared-lossless-active-clock-lag',png,{n,dom:proof.readout,chart:proof.chart});
 proof.native=appearance(await painted(p),png);proof.formulas=await formula(p,'[data-testid=formula-card]',end.state,png);
}
async function charts(p){
 await by(p,'uplot-container').waitFor({state:'visible'});
 const zero=await read(p),A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b');
 const choose=async(btn,k)=>{for(let i=0;i<11&&(await btn.getAttribute('data-channel-key'))!==k;i++)await btn.click();assert.equal(await btn.getAttribute('data-channel-key'),k);};
 report.axes={};
 for(const [name,a,b,tones,units] of [['separate','currentI','uDriveV',['#f472b6','#38bdf8'],['A','V']],['shared','totalEmEnergyJ','sourceWorkJ',['#38bdf8','#f472b6'],['J','J']]]){
  await choose(A,a);await choose(B,b);
  await p.waitForFunction(({a,b,name})=>{const d=document.querySelector('[data-testid=uplot-container]')?.dataset;return d?.plotChannelA===a&&d?.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===name;},{a,b,name});await settle(p);
  const eq=await clocks(p,false,true),d=await painted(p),titles=[await A.getAttribute('title'),await B.getAttribute('title')],lines=tones.map(c=>d.plot?.traces.findLast(x=>x.color===c));
  const all=lines.flatMap(l=>l?.points??[]),min=Math.min(...all.map(x=>x.x)),max=Math.max(...all.map(x=>x.x));
  const y=d.plot?.ticks.filter(k=>tones.includes(k.color)&&k.at.y<95)??[];
  const rails={left:y.filter(v=>v.at.x<=min+1.5),right:y.filter(v=>v.at.x>=max-1.5)};
  const png=await photo(p,'03-lossless-actual-'+name+'-axes');
  report.axes[name]={eq,n:Number(eq.n),titles,rails,png,lines};
  assert.deepEqual(await read(p),zero);assert.ok(Number(eq.n)>=18&&titles.every((x,i)=>x?.includes('('+units[i]+')')));
  assert.ok(lines.every(x=>x?.points.length>=14&&Math.max(...x.points.map(q=>q.y))-Math.min(...x.points.map(q=>q.y))>3),'true native finite nonzero traces');
  if(name==='separate'&&Object.values(rails).some(x=>!x.some(k=>Number.isFinite(num(k.s))&&Math.abs(num(k.s))>0)))
   hold('shared-lossless-A-V-rails-only-zero-at-nonzero-data',png,{rails,titles});
 }
 assert.equal(report.axes.separate.n,report.axes.shared.n);
}
async function layers(p){
 const panel=by(p,'right-control-panel'),sum=panel.locator('summary').filter({hasText:'更多参数与图层'});
 if(!(await sum.evaluate(e=>e.parentElement.open)))await sum.click();
 const now=finite(await read(p)).state,before=await pure(p);report.layers={t:now.t,before,items:{}}; 
 for(const [k,label,key] of [['circuit','真实 LC/RLC 回路','有向瞬时量'],['phasor','受迫解析阻抗与响应参考','解析响应参考']]){
  const c=panel.getByRole('checkbox',{name:label,exact:true});assert.ok(await c.isChecked());await c.uncheck();await settle(p);
  const d=await painted(p),off=await pure(p);assert.notEqual(off,before);assert.ok(!d.labels.some(t=>t.s.includes(key)));assert.deepEqual(await read(p),now);
  await c.check();await settle(p);const restored=await pure(p);report.layers.items[k]={off,restored};assert.equal(restored,before);assert.deepEqual(await read(p),now);
 }
 if(await sum.evaluate(e=>e.parentElement.open))await sum.click();
}
async function worksheet(p,stepPhase=false){
 const now=finite(await read(p)).state;await by(p,'btn-export-studio').click();
 const host=by(p,'svg-preview-box');await host.locator('svg').waitFor({state:'visible'});
 const r=p.waitForEvent('download');await by(p,'btn-download-svg').click();const d=await r;assert.equal(await d.failure(),null);
 const file='actual-finite-time-lossless-worksheet.svg';await d.saveAs(path.join(out,file));const b=fs.readFileSync(path.join(out,file));
 const shape=await host.evaluate((el,xml)=>{
  const u=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,x=el.querySelector('svg');
  const list=key=>[...u.children].filter(o=>o.localName===key);
  const labels=list('text').map(k=>k.textContent),ink=[...x.children].filter(o=>o.localName==='text').map(y=>{const m=y.getBBox();return {s:y.textContent,left:m.x,right:m.x+m.width,top:m.y,bottom:m.y+m.height};});
  return {valid:u.localName==='svg'&&!u.querySelector('parsererror,image,script,foreignObject'),title:u.querySelector('title')?.textContent??null,labels,ink,
   paths:list('polyline').map(t=>t.getAttribute('points').split(/\s+/).length),arrows:list('line').filter(z=>z.hasAttribute('marker-end')).length};
 },b.toString('utf8'));
 report.svg={file,png:await photo(p,'04-real-finite-sample-lossless-preview',host),sha:sha(b),bytes:b.length,actual:shape,state:now};
 assert.ok(shape.valid&&shape.paths.includes(81)&&shape.paths.includes(41)&&!shape.paths.some(n=>n>=171));
 assert.deepEqual(shape.labels,shape.ink.map(i=>i.s));assert.ok(shape.labels.includes('i='+now.currentI.toFixed(3)+' A')&&shape.labels.includes('q='+now.chargeQ.toFixed(3)+' C'));
 assert.ok(shape.labels.some(s=>s.includes('无有限周期稳态'))&&!shape.labels.some(s=>/∞|Iₘ=|NaN|Infinity/.test(s)));assert.equal(shape.arrows,3);
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),now);
}
async function controls(p){
 const bar=p.locator('[data-testid=topbar]'),step=bar.getByTestId('btn-step'),reset=bar.getByTestId('btn-reset'),sa=by(p,'param-slider-driveVoltAmpUm');
 await reset.click();await settle(p);const initial=finite(await read(p)).state,canvas=await pure(p);assert.equal(initial.t,0);
 await step.click();await step.click();await settle(p);const orig=finite(await read(p));close(orig.state.t,1/30,1e-8,'true original source finite step');
 await reset.click();await settle(p);assert.deepEqual(await read(p),initial);await sa.scrollIntoViewIfNeeded();
 await p.evaluate(()=>{window.__driveProof=[];document.addEventListener('input',e=>{if(e.target.dataset.testid==='param-slider-driveVoltAmpUm')window.__driveProof.push({trust:e.isTrusted,value:e.target.value});},true);});
 assert.equal(await sa.inputValue(),'10');await sa.focus();await sa.press('ArrowLeft');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveVoltAmpUm===8);
 await settle(p);assert.equal(finite(await read(p),8).state.t,0);
 await step.click();await step.click();await settle(p);const low=finite(await read(p),8);close(low.state.t,1/30,1e-8,'two real lower drive steps');
 close(low.state.currentI/orig.state.currentI,.8,1e-9,'actual finite amplitude responds to the changed source without changing resonance');
 const frame=await photo(p,'05-real-lossless-8V-finite-control');
 await sa.focus();await sa.press('ArrowRight');await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveVoltAmpUm===10);
 await settle(p);assert.deepEqual(await read(p),initial);assert.equal(await pure(p),canvas);
 const e=await p.evaluate(()=>window.__driveProof);assert.deepEqual(e,[{trust:true,value:'8'},{trust:true,value:'10'}]);
 report.controls={initial,orig,low,frame,e,exactStateAndCanvasRestored:true,canvas};
}
async function view(w,h){
 const {p,c}=await ctx({width:w,height:h});
 const results=report.views[w]={};
 try{
  await phase('actual-ordinary-and-direct-'+w,p,async()=>{
   const st=await open(p);await values(p);const f=await photo(p,w+'-actual-lossless-ordinary');
   results.ordinary=appearance(await painted(p),f);results.ordinary.formula=await formula(p,'[data-testid=formula-card]',st.state,f);
   const b=by(p,'btn-fullscreen-speech');if(!(await b.isVisible()))await by(p,'btn-tools-menu').click();
   await b.click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   const direct=await photo(p,w+'-actual-lossless-direct');
   results.direct=appearance(await painted(p),direct);results.direct.formula=await formula(p,'[data-testid=fullscreen-formula]',st.state,direct);
   assert.deepEqual(await read(p),st.state);assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
  });
  if(await by(p,'btn-exit-fullscreen-speech').isVisible()){
   await phase('actual-generated-seventh-'+w,p,async()=>{
    await by(p,'btn-toggle-story').click();await by(p,'story-hud').waitFor();
    await by(p,'story-hud').getByRole('button',{name:/第\s*7\s*镜/}).click();
    await by(p,'story-progress').filter({hasText:'7/9'}).waitFor();await settle(p);
    const f=await photo(p,w+'-actual-lossless-generated-seventh'),o=finite(await read(p));
    results.story={caption:await by(p,'story-caption').innerText(),progress:await by(p,'story-progress').innerText(),frame:f,actual:appearance(await painted(p),f),formula:await formula(p,'[data-testid=fullscreen-formula]',o.state,f)};
    assert.match(results.story.caption,/零电阻.*谐振.*无有限周期稳态/);assert.equal(o.state.t,0);
    await by(p,'btn-exit-fullscreen-speech').click();await settle(p);assert.deepEqual(await read(p),o.state);results.story.exitSame=true;
   });
  }
 }finally{await c.close();}
}
async function sf(p){
 const z=await open(p,true),html=fs.readFileSync(path.join(out,model+'.html')),start=await photo(p,'file-lossless-actual-unreleased');
 report.sf={bytes:html.length,sha:sha(html),start,z,formula:await formula(p,'[data-formula-id]',z.state,start)};
 const step=p.getByRole('button',{name:'单步',exact:true});for(let i=0;i<4;i++)await step.click();await settle(p);
 const o=finite(await read(p,true)),eq=await clocks(p,true,true),png=await photo(p,'file-lossless-after-four-real-native-steps');
 report.sf.held={...o,eq,png,diagram:appearance(await painted(p,true),png),formula:await formula(p,'[data-formula-id]',o.state,png)};
 close(o.state.t,1/15,1e-8,'four genuine disconnected steps');exactRead(eq,o.state);
 assert.ok(o.state.currentI>2&&o.state.sourceWorkJ>0);await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);
 assert.deepEqual(await read(p,true),z.state);report.sf.exactReset=true;
}
try{
 if(!file){report.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));({origin,server}=await startDistServer());}
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(file){
  const {p,c}=await ctx({width:1280,height:760},{offline:true});
  try{await phase('actual-disconnected-lossless-finite-sample',p,()=>sf(p));}finally{await c.close();}
 }else{
  const {p,c}=await ctx({width:1280,height:720},{record:true}),v=p.video();
  try{
   await phase('actual-lossless-start-current-turn-and-hold',p,async()=>{await open(p);await motion(p);});
   if((await read(p).catch(()=>null))?.t>.43){
    await phase('actual-lossless-held-real-axes',p,()=>charts(p));
    await phase('actual-lossless-held-layer-restoration',p,()=>layers(p));
    await phase('actual-worksheet-finite-no-steady-peak',p,()=>worksheet(p));
    await phase('actual-reversible-lossless-drive-control',p,()=>controls(p));
   }
  }finally{await c.close();}
  await phase('decode-true-browser-media',null,async()=>{
   const n='actual-lossless-short-release-and-reversal.webm',dest=path.join(out,n);await v.saveAs(dest);
   fs.rmSync(path.join(out,'native-recording-tmp'),{recursive:true,force:true});
   const s=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
   const bytes=fs.readFileSync(dest);report.video={name:n,bytes:bytes.length,sha:sha(bytes),track:s.streams[0],duration:Number(s.format.duration),witnessedNativeStates:report.motion?.held?.n??0};
   assert.ok(s.streams[0].width===1280&&s.streams[0].height===720&&Number(s.streams[0].nb_read_frames)>=28);
  });
  await view(1024,576);await view(3840,2160);
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.net,[]);
}catch(e){failed??=e;report.red.push({outer:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'ACTUAL_RED_PRESERVE_ORIGINALS':report.holds.length?'ACTUAL_PRODUCT_HOLDS':'ACTUAL_SCOPED_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed||report.holds.length){console.error(failed??report.holds.map(x=>x.kind));process.exitCode=1;}
}
