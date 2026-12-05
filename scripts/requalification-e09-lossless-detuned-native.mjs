import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='lc-lossless-detuned',w0=1/Math.sqrt(.25*.1);
const mode=process.env.PHYSFORGE_LD_SCOPE??'web',file=mode==='file';
const out=path.resolve(process.env.PHYSFORGE_LD_OUT??'artifacts/e09-lossless-detuned');
const sha=b=>createHash('sha256').update(b).digest('hex'),by=(p,id)=>p.getByTestId(id),id=f=>f?'sf-canvas':'simulation-canvas';
const report={model,preset,mode,fixture:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product:process.env.PHYSFORGE_LD_PRODUCT,run:process.env.GITHUB_RUN_ID,net:[],errors:[],red:[],photos:{},views:{},phases:{},holds:[]};
fs.mkdirSync(out,{recursive:true});let browser,server,origin,failed;
const read=async(p,f=false)=>JSON.parse(await by(p,id(f)).getAttribute('data-lc-rendered'));
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const num=a=>Number.parseFloat(String(a??'').replaceAll('−','-'));
const close=(a,b,e,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,label+': '+a+' vs '+b);

const wStock=4,amp=10,Tbeat=2*Math.PI/(w0-wStock);
function reference(w){
 const dx=.25*w-1/(.1*w),z=Math.abs(dx),Ip=amp/z,phi=Math.sign(dx)*Math.PI/2,A=(amp/.25)/(w0*w0-w*w);
 return {dx,z,Ip,phi,A};
}
function oracle(t,w=wStock){
 const r=reference(w),q=r.A*(Math.cos(w*t)-Math.cos(w0*t)),i=r.A*(w0*Math.sin(w0*t)-w*Math.sin(w*t)),
   qPart=r.A*Math.cos(w*t),iPart=-r.A*w*Math.sin(w*t),
   u=amp*Math.cos(w*t),eC=q*q/.2,eL=.25*i*i/2;
 return {q,i,qPart,iPart,u,eC,eL,chargeEnvelope:2*Math.abs(r.A*Math.sin((w0-w)*t/2)),...r};
}
function finite(s,w=wStock){
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.driveVoltAmpUm,s.responseKind,s.initialEnergyJ],['rlc-ac-resonance',.25,.1,0,10,2,0]);
 close(s.driveOmega,w,1e-10,'actual exact drive parameter');
 const o=oracle(s.t,w);
 for(const [name,expect] of Object.entries({chargeQ:o.q,currentI:o.i,uCapV:o.q/.1,uDriveV:o.u,uResV:0,uIndV:o.u-o.q/.1,
    energyElectricJ:o.eC,energyMagneticJ:o.eL,totalEmEnergyJ:o.eC+o.eL,sourceWorkJ:o.eC+o.eL,jouleHeatJ:0,
    lossPowerW:0,drivePowerW:o.u*o.i,referenceCurrentPeak:o.Ip,referencePhaseRad:o.phi,impedanceMag:o.z})){
  close(s[name],expect,3e-6,'independent actual '+name);
 }
 assert.ok(!Object.hasOwn(s,'steadyCurrentPeak'));
 if(s.t<.3)assert.ok(!Object.hasOwn(s,'measuredPeriod'));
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

async function formula(p,sel,s){
 const rows=await p.locator(sel).evaluateAll(items=>items.flatMap(x=>[...x.querySelectorAll('annotation')].map(n=>n.textContent)));
 assert.ok(rows.length>=3&&rows.some(q=>q.includes('i='+s.currentI.toFixed(3))&&q.includes('q='+s.chargeQ.toFixed(3))));
 assert.ok(!rows.some(q=>/\\infty|Infinity|NaN/.test(q)));
 return rows;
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

function picture(d,frame){
 const p=finite(d.state,d.state.driveOmega),{k,map}=dims(d),
  g={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),
     right:box(map(.33,1.49),map(2.94,-1.02)),ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),
     rail:box(map(-2.6,-1.9),map(2.6,-2.23))};
 const q=d.labels.find(z=>z.s.startsWith('q=')),c=d.labels.find(z=>z.s.startsWith('i='));
 assert.equal(q?.s,'q='+d.state.chargeQ.toFixed(3)+' C');assert.equal(c?.s,'i='+d.state.currentI.toFixed(3)+' A');
 assert.ok(d.traces.some(z=>z.kind===81)&&d.arcs.some(a=>Math.abs(a.r-.23*k)<.8));
 const reference=d.labels.filter(l=>/解析响应|特解|非瞬时|实际响应/.test(l.s));
 assert.ok(reference.length>=2&&d.labels.some(l=>/非稳态吸引|不吸引|非吸引/.test(l.s)));
 assert.ok(!d.traces.some(x=>x.kind>=171),'pure lossless detuning must not draw an attracting response sweep');
 const type=d.labels.filter(y=>/^(i=|q=|uC=|uL=|u源=|储能|ω=|X_C=|X_L=|\|Z\|=|串联|解析|失谐|无阻尼|参考|特解)/.test(y.s));
 const host=Object.entries(g).flatMap(([k,b])=>d.overlays.filter(c=>ix(b,c)).map(c=>[k,c.id]));
 const ink=type.flatMap(l=>d.overlays.filter(o=>ix(o,l)).map(o=>[l.s,o.id,[l.left,l.top,l.right,l.bottom]]));
 const inner=reference.flatMap(l=>d.labels.filter(o=>o!==l&&ix(o,l)).map(o=>[l.s,o.s]));
 const row={frame,state:p.state,view:d.view,canvas:d.canvas,overlays:d.overlays,groups:g,host,ink,inner,type,reference,q};
 if(ink.length||host.length)hold('host-actual-lossless-detuned-occlusion',frame,row);
 if(inner.length)hold('local-lossless-detuned-text-intersection',frame,{inner,reference});
 if(d.canvas.width>=3600&&d.canvas.height>=1900&&parseFloat(q.font)<20)hold('local-lossless-detuned-UHD-charge-text-under-20',frame,{q,reference});
 return row;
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
 await p.waitForFunction(c=>{const s=JSON.parse(document.querySelector('[data-testid="'+c+'"]')?.dataset.lcRendered??'null');return s?.driveVoltAmpUm===10&&s.resistanceR===0&&s.responseKind===2&&s.driveOmega===4&&s.t===0;},id(f));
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
 assert.match(d.status,/无阻尼特解参考/);
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV','naturalPeriod','referenceCurrentPeak'])close(num(d.values[k]),s[k],.00051,'actual held UI '+k);
 if(s.t<.3)assert.equal(d.values.measuredPeriod,'—');
}
async function motion(p){
 const exp=by(p,'btn-expand-oscilloscope');if(await exp.isVisible())await exp.click();await by(p,'floating-scope-dock').waitFor({state:'visible'});
 await values(p);
 const play=p.locator('[data-testid=topbar]').getByTestId('btn-play-pause'),start=finite(await read(p)),before=await pure(p);
 assert.match(await play.getAttribute('aria-label'),/运行/);
 report.motion={start,before,png:await photo(p,'01-actual-lossless-detuned-paused-zero')};
 await p.evaluate(()=>{
  const by=k=>document.querySelector('[data-testid="'+k+'"]');
  window.__e09Clicks=[];
  document.addEventListener('click',e=>{if(e.target.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))window.__e09Clicks.push({trust:e.isTrusted,wallMs:performance.now()});},true);
  window.__e09Motion=new Promise((resolve,reject)=>{const rows=[],first=new Set();let prev=-1;const deadline=performance.now()+10200;
   function sample(wallMs){
    const s=JSON.parse(by('simulation-canvas')?.dataset.lcRendered??'null'),dom=by('lc-readouts')?.dataset.sampleTime,plot=by('uplot-container')?.dataset;
    if(s&&s.t>prev){
     prev=s.t;let arrow=null;const sig=Math.sign(s.currentI);
     if(Math.abs(s.currentI)>.75&&!first.has(sig)){
      const d=window.__lcFreeProof.read('simulation-canvas'),v=d.view,k=.24*Math.min(v.width,v.height)*v.scale,px=.45*v.width+v.offsetX,py=.5*v.height+v.offsetY-1.18*k,
       xs=[-2.46,-2.02].map(z=>px+z*k),a=d.traces.find(l=>l.kind===2&&l.color==='#fbbf24'&&l.points.every(p=>Math.abs(p.y-py)<1&&xs.some(x=>Math.abs(x-p.x)<1)));
      if(a){first.add(sig);arrow={sig,dx:Math.sign(a.points[1].x-a.points[0].x),points:a.points};}
     }
     rows.push({state:s,dom:dom??null,plot:plot?.lastSampleT??null,n:plot?.sampleCount??null,wallMs,arrow});
    }
    if(prev>=2.80)resolve(rows);else if(wallMs>deadline)reject(Error('genuine physics clock did not reach first beat node and recover'));else requestAnimationFrame(sample);
   }requestAnimationFrame(sample);
  });
 });
 await play.click();const rows=await p.evaluate(()=>window.__e09Motion);await play.click();await settle(p);
 fs.writeFileSync(path.join(out,'raw-lossless-detuned-actual-RAF.json'),JSON.stringify(rows,null,2)+'\n');
 const s=await read(p),after=await pure(p),png=await photo(p,'02-actual-just-after-first-charge-node-held');
 const stats=k=>({equal:rows.filter(x=>x[k]!==null&&Math.abs(x.state.t-Number(x[k]))<1e-9).length,
  maxLag:Math.max(0,...rows.flatMap(x=>x[k]===null?[]:[Math.abs(x.state.t-Number(x[k]))])),missing:rows.filter(x=>x[k]===null).length});
 const nearest=t=>rows.reduce((a,b)=>Math.abs(a.state.t-t)<Math.abs(b.state.t-t)?a:b);
 const node=nearest(Tbeat),beforeNode=nearest(Tbeat-.07),afterNode=nearest(Tbeat+.07),peak=rows.reduce((a,b)=>Math.abs(a.state.currentI)>Math.abs(b.state.currentI)?a:b);
 const pairs=rows.slice(1).flatMap((x,i)=>rows[i].state.currentI*x.state.currentI<0?[[rows[i].state.t,x.state.t,rows[i].state.currentI,x.state.currentI]]:[]);
 const gestures=await p.evaluate(()=>window.__e09Clicks),b={png,start:rows[0].state.t,end:rows.at(-1).state.t,
  n:rows.length,wallPlaybackS:gestures.length===2?(gestures[1].wallMs-gestures[0].wallMs)/1000:null,gestures,after,held:s,beatPeriodOfChargeEnvelope:Tbeat,
  beat:{nearest:node.state,before:beforeNode.state,after:afterNode.state,peak:peak.state},pairs,readout:stats('dom'),chart:stats('plot'),
  maxGap:Math.max(...rows.slice(1).map((x,i)=>x.state.t-rows[i].state.t)),arrows:rows.filter(x=>x.arrow).map(x=>({t:x.state.t,...x.arrow}))};
 report.motion.witness=b;
 assert.ok(b.start===0&&b.n>=90&&b.end>=2.80&&b.maxGap<.095&&gestures.length===2&&gestures.every(x=>x.trust));
 assert.ok(Math.abs(node.state.t-Tbeat)<.045&&Math.abs(node.state.chargeQ)<.17&&Math.abs(node.state.currentI)>2.5);
 for(const i of [start,{state:beforeNode.state},{state:node.state},{state:afterNode.state},{state:peak.state},{state:s}])finite(i.state);
 assert.ok(beforeNode.state.chargeQ>.11&&afterNode.state.chargeQ<-.13&&Math.abs(peak.state.currentI)>9&&Math.abs(peak.state.currentI)>1.5*peak.state.referenceCurrentPeak);
 assert.ok(b.arrows.some(x=>x.sig===1&&x.dx===-1)&&b.arrows.some(x=>x.sig===-1&&x.dx===1));
 assert.ok(pairs.length>=5&&after!==before);
 await p.waitForTimeout(150);assert.deepEqual(await read(p),s);b.paused=await clocks(p,false,true);exactRead(b.paused,s);
 if(b.readout.equal!==b.n||b.chart.equal!==b.n)hold('host-lossless-detuned-active-clock-lag',png,{n:b.n,dom:b.readout,plot:b.chart});
 b.native=picture(await painted(p),png);b.formulas=await formula(p,'[data-testid=formula-card]',s);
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
  const png=await photo(p,'03-finite-detuned-actual-'+name+'-axes');
  report.axes[name]={eq,n:Number(eq.n),titles,rails,png,lines};
  assert.deepEqual(await read(p),zero);assert.ok(Number(eq.n)>=18&&titles.every((x,i)=>x?.includes('('+units[i]+')')));
  assert.ok(lines.every(x=>x?.points.length>=14&&Math.max(...x.points.map(q=>q.y))-Math.min(...x.points.map(q=>q.y))>3),'true native finite nonzero traces');
  if(name==='separate'&&Object.values(rails).some(x=>!x.some(k=>Number.isFinite(num(k.s))&&Math.abs(num(k.s))>0)))
   hold('host-lossless-detuned-A-V-rails-only-zero-at-nonzero-data',png,{rails,titles});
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
 const file='actual-bounded-lossless-detuned-worksheet.svg';await d.saveAs(path.join(out,file));const b=fs.readFileSync(path.join(out,file));
 const shape=await host.evaluate((el,xml)=>{
  const u=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement,x=el.querySelector('svg');
  const list=key=>[...u.children].filter(o=>o.localName===key);
  const labels=list('text').map(k=>k.textContent),ink=[...x.children].filter(o=>o.localName==='text').map(y=>{const m=y.getBBox();return {s:y.textContent,left:m.x,right:m.x+m.width,top:m.y,bottom:m.y+m.height};});
  return {valid:u.localName==='svg'&&!u.querySelector('parsererror,image,script,foreignObject'),title:u.querySelector('title')?.textContent??null,labels,ink,
   paths:list('polyline').map(t=>t.getAttribute('points').split(/\s+/).length),arrows:list('line').filter(z=>z.hasAttribute('marker-end')).length};
 },b.toString('utf8'));
 report.svg={file,png:await photo(p,'04-actual-bounded-lossless-detuned-preview',host),sha:sha(b),bytes:b.length,actual:shape,state:now};
 assert.ok(shape.valid&&shape.paths.includes(81)&&shape.paths.includes(41)&&!shape.paths.some(n=>n>=171));
 assert.deepEqual(shape.labels,shape.ink.map(i=>i.s));assert.ok(shape.labels.includes('i='+now.currentI.toFixed(3)+' A')&&shape.labels.includes('q='+now.chargeQ.toFixed(3)+' C'));
 assert.ok(shape.labels.some(s=>s.includes('特解'))&&!shape.labels.some(s=>/∞|NaN|Infinity/.test(s)));assert.ok(shape.arrows>=3);
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),now);
}

async function retune(p){
 const bar=p.locator('[data-testid=topbar]'),step=bar.getByTestId('btn-step'),reset=bar.getByTestId('btn-reset');
 await reset.click();await settle(p);const start=finite(await read(p)),old=await pure(p),d=await painted(p),{map}=dims(d);
 const point=w=>{const c=map(-2.6+5.2*(w-1)/34,-2.18);return [d.canvas.x+c.x,d.canvas.y+c.y];};
 await p.evaluate(()=>{window.__e09Handles=[];for(const k of ['pointerdown','pointermove','pointerup'])document.addEventListener(k,e=>{if(window.__e09Handles.length<90)window.__e09Handles.push({k,trust:e.isTrusted,buttons:e.buttons,target:e.target?.dataset?.testid??null,x:e.clientX,y:e.clientY});},true);});
 const drag=async(a,b)=>{await p.mouse.move(...point(a));await settle(p);await p.mouse.down();await p.mouse.move(...point(b),{steps:9});await p.mouse.up();
  await p.waitForFunction(x=>Math.abs(JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveOmega-x)<.00001,b,{timeout:6500});await settle(p);};
 await drag(4,8);const edit=finite(await read(p),8);assert.equal(edit.state.t,0);assert.ok(start.analytic.phi<0&&edit.analytic.phi>0);
 const png=await photo(p,'05-actual-lossless-frequency-rail-positive-reactance');
 await step.click();await settle(p);const stepped=finite(await read(p),8);close(stepped.state.t,1/60,1e-9,'genuine paused step after trusted frequency change');
 await reset.click();await settle(p);assert.deepEqual(await read(p),edit.state);
 await drag(8,4);await p.mouse.move(d.canvas.x+12,d.canvas.y+20);await settle(p);
 const back=finite(await read(p)),events=await p.evaluate(()=>window.__e09Handles);
 assert.deepEqual(back.state,start.state);assert.equal(await pure(p),old);
 assert.ok(events.filter(e=>e.k==='pointerdown'&&e.trust).length===2&&events.some(e=>e.k==='pointermove'&&e.trust&&e.buttons===1));
 report.controls={start,edit,stepped,back,png,events,exactRestore:true};
}
async function view(w,h){
 const {c,p}=await ctx({width:w,height:h}),out=report.views[w]={};
 try{
  await phase('ordinary-lossless-detuned-'+w,p,async()=>{
   const start=await open(p);await values(p);
   const f=await photo(p,w+'-actual-ordinary-lossless-detuned');
   out.ordinary=picture(await painted(p),f);out.ordinary.formula=await formula(p,'[data-testid=formula-card]',start.state);
  });
  if(!await by(p,'simulation-canvas').count())return;
  await phase('real-generated-lossless-detuned-eighth-'+w,p,async()=>{
   const base=await read(p),bs=by(p,'btn-fullscreen-speech');
   if(!(await bs.isVisible()))await by(p,'btn-tools-menu').click();
   await bs.click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   if(w===1024){const f=await photo(p,w+'-actual-direct-lossless-detuned');out.direct=picture(await painted(p),f);}
   await by(p,'btn-toggle-story').click();await by(p,'story-hud').waitFor();
   await by(p,'story-hud').getByRole('button',{name:/第\s*8\s*镜/}).click();
   await by(p,'story-progress').filter({hasText:'8/9'}).waitFor();await settle(p);
   const f=await photo(p,w+'-actual-generated-lossless-detuned-eighth'),o=finite(await read(p));
   out.story={caption:await by(p,'story-caption').innerText(),progress:await by(p,'story-progress').innerText(),frame:f,
     actual:picture(await painted(p),f),formula:await formula(p,'[data-testid=fullscreen-formula]',o.state)};
   assert.match(out.story.caption,/零电阻失谐.*非吸引特解/);assert.deepEqual(o.state,base);assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
   await by(p,'btn-exit-fullscreen-speech').click();await settle(p);assert.deepEqual(await read(p),base);out.story.exitSame=true;
  });
 }finally{await c.close();}
}
async function offline(p){
 const a=await open(p,true),raw=fs.readFileSync(path.join(out,model+'.html')),
   before=await photo(p,'01-actual-file-detuned-zero');
 report.sf={origin:new URL(p.url()).protocol,sha:sha(raw),bytes:raw.length,a,before,originFormula:await formula(p,'[data-formula-id]',a.state)};
 const step=p.getByRole('button',{name:'单步',exact:true});
 for(let i=0;i<3;i++)await step.click();await settle(p);
 const s=finite(await read(p,true)),png=await photo(p,'02-actual-file-detuned-finite');close(s.state.t,.05,1e-9,'three native offline steps');
 const clocksAt=await clocks(p,true,true);exactRead(clocksAt,s.state);
 report.sf.held={...s,clocks:clocksAt,png,formula:await formula(p,'[data-formula-id]',s.state),visual:picture(await painted(p,true),png)};
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);assert.deepEqual(await read(p,true),a.state);report.sf.exactReset=true;
}
try{
 if(!file){report.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));assert.equal(report.distIndex,process.env.PHYSFORGE_LD_DIST_INDEX);({origin,server}=await startDistServer());}
 browser=await chromium.launch({headless:true});report.chromium=browser.version();
 if(file){const {p,c}=await ctx({width:1280,height:760},{offline:true});try{await phase('genuine-disconnected-lossless-detuned',p,()=>offline(p));}finally{await c.close();}}
 else{
  const {p,c}=await ctx({width:1280,height:720},{record:true}),video=p.video();
  try{
   await phase('genuine-browser-start-and-first-charge-beat-node',p,async()=>{await open(p);await motion(p);});
   if((await read(p).catch(()=>null))?.t>2.70){
    await phase('actual-held-layer-resume-equivalence',p,()=>layers(p));
    await phase('actual-held-export-svg-no-steady-plot',p,()=>worksheet(p));
    await phase('actual-axes-units-at-held-state',p,()=>charts(p));
   }
  }finally{await c.close();}
  await phase('decode-genuine-browser-frames',null,async()=>{
   const name='actual-lossless-detuned-first-beat.webm',full=path.join(out,name);await video.saveAs(full);
   fs.rmSync(path.join(out,'native-recording-tmp'),{recursive:true,force:true});
   const m=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',full],{encoding:'utf8'})),data=fs.readFileSync(full);
   report.video={name,track:m.streams[0],durationS:Number(m.format.duration),sha:sha(data),bytes:data.length};
   assert.ok(m.streams[0].width===1280&&m.streams[0].height===720&&Number(m.streams[0].nb_read_frames)>=60&&report.video.durationS>=2.6);
  });
  // Independently test the real frequency control from a fresh paused stock state; no second film or beat playback.
  const replay=await ctx({width:1280,height:720});try{
   await phase('actual-stock-frequency-rail-step-reset',replay.p,async()=>{await open(replay.p);await retune(replay.p);});
  }finally{await replay.c.close();}
  await view(1024,576);await view(3840,2160);
 }
 assert.deepEqual(report.net,[]);assert.deepEqual(report.errors,[]);
}catch(e){failed??=e;report.red.push({outer:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'ACTUAL_ERROR_PRESERVE_ORIGINALS':report.holds.length?'ACTUAL_PRODUCT_HOLDS':'ACTUAL_SCOPED_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed||report.holds.length){console.error(failed??report.holds.map(x=>x.kind));process.exitCode=1;}
}
