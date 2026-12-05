import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='lc-zero-excitation',omega0=1/Math.sqrt(.25*.1);
const out=path.resolve(process.env.PHYSFORGE_ZERO_OUT??'artifacts/e09-zero-native');
const scope=process.env.PHYSFORGE_ZERO_SCOPE??'web',file=scope==='model-file';
const sha=b=>createHash('sha256').update(b).digest('hex'), by=(p,k)=>p.getByTestId(k), id=f=>f?'sf-canvas':'simulation-canvas';
const report={model,preset,scope,fixture:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
 product:process.env.PHYSFORGE_ZERO_PRODUCT,run:process.env.GITHUB_RUN_ID,net:[],errors:[],red:[],holds:[],photos:{},phases:{},views:{}};
fs.mkdirSync(out,{recursive:true});let browser,server,origin,failed;
const zeroKeys=['chargeQ','currentI','energyElectricJ','energyMagneticJ','initialEnergyJ','totalEmEnergyJ','jouleHeatJ','sourceWorkJ','energyResidualJ','uCapV','uResV','uIndV','uDriveV','lossPowerW','drivePowerW'];
const read=async(p,f=false)=>JSON.parse(await by(p,id(f)).getAttribute('data-lc-rendered'));
const ann=(p,s)=>p.locator(s).evaluateAll(rows=>rows.flatMap(n=>[...n.querySelectorAll('annotation')].map(o=>o.textContent)));
const css=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const num=s=>parseFloat(String(s??'').replaceAll('−','-'));
const math=(a,b,e,k)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=e,k+': '+a+' vs '+b);
function zero(s){
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.driveVoltAmpUm,s.responseKind,s.impedanceMag],['rlc-ac-resonance',.25,.1,0,0,4,0]);
 math(s.driveOmega,omega0,1e-12,'stock drive-frequency setting equals natural value');
 math(s.naturalPeriod,2*Math.PI/omega0,1e-12,'theoretical natural period remains meaningful');
 assert.ok(zeroKeys.every(k=>Object.hasOwn(s,k)&&s[k]===0),'physical q,i, voltages, heat, work, energy and powers exactly zero '+JSON.stringify(s));
 for(const k of ['measuredPeriod','referenceCurrentPeak','referencePhaseRad'])assert.ok(!(k in s),'never fabricate '+k);
 return s;
}
function control(s){
 assert.deepEqual([s.mode,s.inductanceH,s.capacitanceF,s.resistanceR,s.driveVoltAmpUm,s.responseKind,s.initialEnergyJ],['rlc-ac-resonance',.25,.1,0,2,3,0]);
 math(s.driveOmega,omega0,1e-12,'same physical omega, positive drive only');
 const z=s.t,w=s.driveOmega,A=2/(2*.25*w),q=A*z*Math.sin(w*z),i=A*(Math.sin(w*z)+w*z*Math.cos(w*z));
 math(s.chargeQ,q,1e-8,'actual enabled drive q');math(s.currentI,i,1e-8,'actual enabled drive i');
 math(s.uDriveV,2*Math.cos(w*z),1e-8,'actual enabled drive voltage');math(s.sourceWorkJ,s.totalEmEnergyJ,1e-8,'enabled-drive source work');
 assert.equal(s.jouleHeatJ,0);assert.ok(!('referenceCurrentPeak'in s)&&!('measuredPeriod'in s));
 return {s,analytic:{q,i}};
}
async function photo(p,name,el){
 const f=name+'.png',o={path:path.join(out,f),timeout:15000},bytes=el?await el.screenshot(o):await p.screenshot(o);
 report.photos[f]={sha256:sha(bytes),bytes:bytes.length,size:p.viewportSize(),observed:el?'native locator':'native viewport'};
 return f;
}
async function phase(name,p,fn){
 try{await fn();report.phases[name]='NATIVE_SCOPE_ASSERTED';}
 catch(e){failed??=e;report.phases[name]='ACTUAL_RED_PRESERVE';report.red.push({name,error:String(e.stack??e)});if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}
function hold(kind,frame,facts){report.holds.push({kind,frame,...facts});}
const pure=async(p,f=false)=>sha(Buffer.from((await by(p,id(f)).evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64'));
const formulas=async(p,sel,frame)=>{
 const a=await ann(p,sel);
 assert.ok(a.length>=3);
 assert.ok(a.some(x=>x.includes('i=0.000')&&x.includes('q=0.000')));
 assert.ok(!a.some(x=>/I_m\s*=|T_\{\\rm meas\}\s*=|\\varphi\s*=/.test(x)),'no invented measured period, amplitude or phase');
 return a;
};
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


function diagram(d,frame){
 const s=zero(d.state),v=d.view,{map,k}=dims(d);
 const y=map(0,1.18).y, xs=[map(-2.46,0).x,map(-2.02,0).x];
 const flow=d.traces.filter(l=>l.kind===2&&l.color==='#fbbf24'&&l.points.every(p=>Math.abs(p.y-y)<1.1&&xs.some(x=>Math.abs(x-p.x)<1.1)));
 const q=d.labels.find(l=>l.s.startsWith('q=')), current=d.labels.find(l=>l.s.startsWith('i=')),status=d.labels.find(l=>l.s.includes('退化无激发')),
  theory=d.labels.find(l=>l.s.includes('解析响应参考'));
 const ordinaryLabels=d.labels.filter(l=>/^(i=|q=|uC=|uL=|u源=|储能|ω=|X_C=|X_L=|串联|解析响应参考|零初态|零驱动|\|Z\|=)/.test(l.s));
 const groups={circuit:box(map(-2.995,1.18),map(-.19,-1.15)),right:box(map(.33,1.33),map(2.94,-1.02)),ledger:box(map(-2.8,-1.26),map(2.8,-1.38)),rail:box(map(-2.6,-1.9),map(2.6,-2.23))};
 const model=d.fills.filter(f=>Math.abs(f.a.y-groups.ledger.top)<1&&Math.abs(f.b.y-groups.ledger.bottom)<1.1);
 assert.ok(q&&q.s==='q=0.000 C'&&current?.s==='i=0.000 A'&&status&&theory);
 assert.ok(d.traces.some(o=>o.kind===81)&&d.arcs.some(o=>Math.abs(o.r-.23*k)<.8),'genuine coil and source symbol');
 assert.equal(flow.length,0,'no current arrow in the real circuit at any zero state');
 assert.equal(model.length,0,'no energy fill or imaginary heat');
 assert.ok(!d.traces.some(l=>l.kind>=171),'no finite forced amplitude curve at no excitation');
 const visibleInk=ordinaryLabels.flatMap(x=>d.overlays.filter(y=>ix(x,y)).map(y=>({s:x.s,ink:[x.left,x.top,x.right,x.bottom],overlay:y.id})));
 const shared=Object.entries(groups).flatMap(([k,g])=>d.overlays.filter(r=>ix(g,r)).map(o=>[k,o.id]));
 const notes=d.labels.filter(l=>l.s.includes('退化无激发')||l.s.includes('零初态')||l.s.includes('无可测周期')||l.s.includes('解析响应参考'));
 const interior=notes.flatMap(a=>d.labels.filter(x=>x!==a&&ix(x,a)).map(b=>[a.s,b.s]));
 const stats={frame,state:s,view:v,canvas:d.canvas,overlays:d.overlays,groups,shared,visibleInk,flow,zeroEnergyPaint:model,
  qInk:q,labels:d.labels,zeroTheory:notes,interior};
 assert.equal(d.labels.filter(v=>v.s==='零驱动 · 退化无激发').length,1);
 assert.equal(d.labels.filter(v=>v.s==='无可测周期 · 零信号未发生过零').length,1);
 if(shared.length||visibleInk.length)hold('shared-zero-actual-host-collision',frame,{view:v,canvas:d.canvas,groups,overlays:d.overlays,shared,visibleInk});
 if(interior.length)hold('model-zero-caption-overlap',frame,{interior,zeroTheory:notes});
 if(d.canvas.width>=3600&&d.canvas.height>=1900&&parseFloat(q.font)<20)hold('model-zero-UHD-classroom-text',frame,{font:q.font,ink:q});
 return stats;
}
async function ctx(viewport,{record=false,offline=false}={}){
 const a={viewport,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block',offline};
 if(record)a.recordVideo={dir:path.join(out,'native-temp'),size:viewport};
 const c=await browser.newContext(a);await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(10800);
 p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&(offline||!r.url().startsWith(origin+'/')))report.net.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f)await p.goto(pathToFileURL(path.join(out,model+'.html')).href);
 else{
  await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset,{waitUntil:'domcontentloaded'});
  await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
  const s=by(p,'preset-select');if(await s.inputValue()!==preset)await s.selectOption(preset);
 }
 await p.waitForFunction(k=>{const z=JSON.parse(document.querySelector('[data-testid="'+k+'"]')?.dataset.lcRendered??'null');return z?.t===0&&z.driveVoltAmpUm===0&&z.responseKind===4;},id(f));
 await css(p);zero(await read(p,f));
}
async function values(p){const b=by(p,'btn-toggle-formula-values');if(await b.getAttribute('aria-pressed')!=='true')await b.click();await css(p);}
async function readouts(p,f=false,held=false){
 const a=f?'sf-':'',u=f?'sf-uplot':'uplot-container',c=id(f);
 if(held)await p.waitForFunction(({c,a,u})=>{const q=k=>document.querySelector('[data-testid="'+k+'"]'),s=JSON.parse(q(c)?.dataset.lcRendered??'null');
  return s&&[q(a+'lc-readouts')?.dataset.sampleTime,q(u)?.dataset.lastSampleT].every(x=>x!==undefined&&Math.abs(s.t-Number(x))<1e-9);
 },{c,a,u},{timeout:7500});
 return p.evaluate(({c,a,u})=>{const q=k=>document.querySelector('[data-testid="'+k+'"]'),d=q(u)?.dataset;
  return {t:JSON.parse(q(c)?.dataset.lcRendered??'null')?.t,readout:q(a+'lc-readouts')?.dataset.sampleTime??null,plot:d?.lastSampleT??null,n:d?.sampleCount??null,
   title:q(a+'lc-status')?.textContent??null,measurement:Object.fromEntries(['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ',
     'uDriveV','measuredPeriod','naturalPeriod','referenceCurrentPeak'].map(k=>[k,q(a+'lc-'+k)?.textContent?.trim()??null]))};
 },{c,a,u});
}
function inspectZeros(r){
 assert.match(r.title,/零驱动.*无激发/);
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','sourceWorkJ','jouleHeatJ','uDriveV'])assert.ok(num(r.measurement[k])===0,k+' real DOM zero');
 assert.equal(r.measurement.measuredPeriod,'—');assert.equal(r.measurement.referenceCurrentPeak,null);
 math(num(r.measurement.naturalPeriod),2*Math.PI/omega0,.00051,'natural period only, not observed');
}

async function motion(p){
 const exp=by(p,'btn-expand-oscilloscope');if(await exp.isVisible())await exp.click();await by(p,'floating-scope-dock').waitFor({state:'visible'});
 assert.ok(await by(p,'lc-scope-empty').isVisible()||await by(p,'uplot-container').isVisible());
 await values(p);
 const bar=p.locator('[data-testid=topbar]'),play=bar.getByTestId('btn-play-pause'),start=zero(await read(p));
 assert.equal(start.t,0);assert.match(await play.getAttribute('aria-label'),/运行/);
 const before=await pure(p),init=await photo(p,'01-zero-real-paused-start');report.motion={before,init,start};
 await p.evaluate(()=>{window.__zeroClicks=[];document.addEventListener('click',e=>{if(e.target.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))window.__zeroClicks.push({trust:e.isTrusted,wall:performance.now()});},true);
  window.__zeroNative=new Promise((ok,no)=>{const arr=[];let last=-1;const deadline=performance.now()+6300;
   const q=k=>document.querySelector('[data-testid="'+k+'"]');
   function step(ms){
    const s=JSON.parse(q('simulation-canvas')?.dataset.lcRendered??'null'),u=q('uplot-container')?.dataset,r=q('lc-readouts')?.dataset;
    if(s&&s.t>last){
     last=s.t;arr.push({s,dom:r?.sampleTime??null,plot:u?.lastSampleT??null,n:u?.sampleCount??null,wall:ms});
    }
    if(last>=.43)ok(arr);else if(ms>deadline)no(Error('actual native time did not advance independently of zero observables'));else requestAnimationFrame(step);
   }requestAnimationFrame(step);
  });
 });
 await play.click();const rows=await p.evaluate(()=>window.__zeroNative);await play.click();await css(p);
 const end=zero(await read(p)),after=await pure(p),png=await photo(p,'02-zero-native-after-actual-advance');
 fs.writeFileSync(path.join(out,'zero-actual-browser-states.json'),JSON.stringify(rows,null,2)+'\n');
 const time=await readouts(p),clicks=await p.evaluate(()=>window.__zeroClicks),n=rows.length,t0=rows[0].s.t,t1=rows.at(-1).s.t;
 const summarize=k=>({exact:rows.filter(x=>x[k]!==null&&Math.abs(Number(x[k])-x.s.t)<1e-9).length,
  maxLag:Math.max(...rows.flatMap(x=>x[k]===null?[]:[Math.abs(Number(x[k])-x.s.t)]),0),missing:rows.filter(x=>x[k]===null).length});
 report.motion.held={after,png,s:end,time,n,t0,t1,clicks,maxGap:Math.max(...rows.slice(1).map((x,i)=>x.s.t-rows[i].s.t)),readout:summarize('dom'),plot:summarize('plot')};
 assert.equal(t0,0);assert.ok(n>=15&&end.t>=.43&&clicks.length===2&&clicks.every(x=>x.trust));
 rows.forEach(x=>zero(x.s));assert.equal(after,before,'same exact direct Canvas: time advanced without fake physical motion');
 await p.waitForTimeout(150);assert.deepEqual(await read(p),end);
 const held=await readouts(p,false,true);inspectZeros(held);report.motion.held.stable=held;
 if(report.motion.held.readout.exact!==n||report.motion.held.plot.exact!==n)
  hold('shared-zero-active-clock-lag',png,{n,readout:report.motion.held.readout,plot:report.motion.held.plot});
 const d=await painted(p);report.views.zeroMotionHeld=diagram(d,png);
 report.motion.formula=await formulas(p,'[data-testid=formula-card]',png);
}
function auditPlot(d,tones,frame){
 const trials=tones.map(c=>d.plot?.traces.findLast(p=>p.color===c));
 if(!trials.every(j=>j?.points.length>8)){hold('shared-zero-missing-native-flat-traces',frame,{tones,available:d.plot?.traces.map(r=>[r.color,r.points.length])});return {trials,failed:true};}
 const z=trials.map(o=>{
  const p=o.points,left=Math.min(...p.map(x=>x.x)),right=Math.max(...p.map(x=>x.x)),minY=Math.min(...p.map(x=>x.y)),maxY=Math.max(...p.map(x=>x.y));
  assert.ok(right-left>80&&maxY-minY<.65,'native actual trace is horizontal across measured time');return {color:o.color,points:p.length,left,right,minY,maxY};
 });
 const yTicks=(d.plot?.ticks??[]).filter(v=>tones.includes(v.color)&&v.at.y<95);
 const xMin=Math.min(...z.map(q=>q.left)),xMax=Math.max(...z.map(q=>q.right));
 const rails={left:yTicks.filter(v=>v.at.x<=xMin+.9),right:yTicks.filter(v=>v.at.x>=xMax-.9)};
 const bogus=Object.values(rails).flat().filter(x=>/\d\s*(m|μ|u|n)$/i.test(x.s.trim()));
 if(bogus.length)hold('shared-zero-scope-fabricated-magnitude-notation',frame,{bogus,rails});
 return {native:z,rails,allTicks:d.plot?.ticks,sharedAxisLeftOnly:rails.right.length===0};
}
async function charts(p){
 await by(p,'uplot-container').waitFor({state:'visible'});
 const first=zero(await read(p)),A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b'),res={};
 const select=async(btn,k)=>{for(let i=0;i<11&&(await btn.getAttribute('data-channel-key'))!==k;i++)await btn.click();assert.equal(await btn.getAttribute('data-channel-key'),k);};
 report.axes=res;
 for(const [kind,a,b,tones] of [['separate','currentI','uDriveV',['#f472b6','#38bdf8']],['shared','totalEmEnergyJ','jouleHeatJ',['#38bdf8','#fb7185']]]){
  await select(A,a);await select(B,b);
  await p.waitForFunction(({a,b,kind})=>{const j=document.querySelector('[data-testid=uplot-container]');return j?.dataset.plotChannelA===a&&j?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===kind;},{a,b,kind});await css(p);
  const t=await readouts(p,false,true),png=await photo(p,'03-zero-'+kind+'-actual-axes'),d=await painted(p);
  res[kind]={png,n:t.n,time:t,titles:[await A.getAttribute('title'),await B.getAttribute('title')],...auditPlot(d,tones,png)};
  assert.deepEqual(await read(p),first);inspectZeros(t);
 }
 assert.equal(res.separate.n,res.shared.n);
}
async function layers(p){
 const panel=by(p,'right-control-panel'),sum=panel.locator('summary').filter({hasText:'更多参数与图层'});
 if(!(await sum.evaluate(e=>e.parentElement.open)))await sum.click();
 const now=zero(await read(p)),initial=await pure(p);report.layers={t:now.t,initial,layer:{}};
 for(const [name,label,needle] of [
 ['phasor','受迫解析阻抗与响应参考','解析响应参考'],
 ['circuit','真实 LC/RLC 回路','有向瞬时量']]){
  const box=panel.getByRole('checkbox',{name:label,exact:true});assert.ok(await box.isChecked());await box.uncheck();await css(p);
  const y=await painted(p),off=await pure(p);report.layers.layer[name]={off,display:y.labels.map(s=>s.s)};
  assert.ok(!y.labels.some(s=>s.s.includes(needle)));assert.notEqual(off,initial);assert.deepEqual(await read(p),now);
  await box.check();await css(p);const on=await pure(p);report.layers.layer[name].on=on;assert.equal(on,initial);assert.deepEqual(await read(p),now);
 }
 if(await sum.evaluate(e=>e.parentElement.open))await sum.click();
}
async function worksheet(p){
 const t=zero(await read(p));await by(p,'btn-export-studio').click();
 const box=by(p,'svg-preview-box');await box.locator('svg').waitFor({state:'visible'});
 const w=p.waitForEvent('download');await by(p,'btn-download-svg').click();const e=await w;assert.equal(await e.failure(),null);
 const name='actual-zero-excitation-held-worksheet.svg';await e.saveAs(path.join(out,name));
 const b=fs.readFileSync(path.join(out,name)),q=await box.evaluate((node,text)=>{
  const d=new DOMParser().parseFromString(text,'image/svg+xml').documentElement,k=node.querySelector('svg'),ar=[...d.children];
  const tx=ar.filter(o=>o.localName==='text').map(o=>o.textContent), seen=[...k.children].filter(o=>o.localName==='text').map(o=>o.textContent);
  return {title:d.querySelector('title')?.textContent??null,valid:d.localName==='svg'&&!d.querySelector('parsererror,script,foreignObject,image'),
   tx,seen,arrow:ar.filter(o=>o.localName==='line'&&o.hasAttribute('marker-end')).map(e=>[...e.attributes].map(a=>[a.name,a.value])),
   curves:ar.filter(o=>o.localName==='polyline').map(e=>e.getAttribute('points').split(/\s+/).length)};
 },b.toString('utf8'));
 const png=await photo(p,'04-original-zero-workbook-preview',box);
 report.svg={file:name,png,bytes:b.length,sha:sha(b),actual:q,t:t.t};
 assert.ok(q.valid&&q.curves.includes(81)&&q.curves.includes(41)&&!q.curves.some(n=>n>=171));
 assert.deepEqual(q.tx,q.seen);assert.ok(q.tx.includes('q=0.000 C')&&q.tx.includes('i=0.000 A')&&q.tx.some(a=>a.includes('退化无激发')));
 assert.equal(q.title,'理想 LC · 零初态与零驱动，无激发');
 assert.ok(q.tx.includes('无可测周期 · 零信号未发生过零'));
 const original=fs.readFileSync(process.env.PHYSFORGE_ZERO_ORIGINAL_SVG),old=original.toString('utf8'),marker='零驱动 · 退化无激发';
 assert.equal(sha(original),'e064782460a7c4ce99dc184ac55e642e71518c77daf062af0f67cd6716372e01');
 assert.equal(old.split(marker).length,3);
 const at=old.lastIndexOf(marker);
 const expected=(old.slice(0,at)+'无可测周期 · 零信号未发生过零'+old.slice(at+marker.length))
  .replace('串联 RLC 受迫振荡与参考响应','理想 LC · 零初态与零驱动，无激发');
 assert.equal(b.toString('utf8'),expected,'exact XML differs only in title and last explanatory caption; no visual vector/geometry or data drift');
 report.svg.exactOriginalTwoTextChanges=true;
 await by(p,'btn-close-export-studio').click();await css(p);assert.deepEqual(await read(p),t);
}
async function changeAndRestore(p){
 const bar=p.locator('[data-testid=topbar]'),step=bar.getByTestId('btn-step'),reset=bar.getByTestId('btn-reset');
 const held=zero(await read(p));await reset.click();await css(p);const initial=zero(await read(p));assert.equal(initial.t,0);
 const base=await pure(p);await step.click();await css(p);const tick=zero(await read(p));math(tick.t,1/60,1e-9,'one real zero step');assert.equal(await pure(p),base);
 await reset.click();await css(p);assert.deepEqual(await read(p),initial);
 const sa=by(p,'param-slider-driveVoltAmpUm');await sa.scrollIntoViewIfNeeded();assert.equal(await sa.inputValue(),'0');
 await p.evaluate(()=>{window.__zeroSlider=[];document.addEventListener('input',e=>{if(e.target.dataset.testid==='param-slider-driveVoltAmpUm')window.__zeroSlider.push({trust:e.isTrusted,value:e.target.value});},true);});
 await sa.focus();await sa.press('ArrowRight');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveVoltAmpUm===2);
 await css(p);const drive0=control(await read(p));assert.equal(drive0.s.t,0);assert.equal(drive0.s.currentI,0);assert.equal(drive0.s.uDriveV,2);
 await step.click();await step.click();await css(p);const pos=control(await read(p));
 math(pos.s.t,1/30,1e-8,'two trusted native steps of the positive control');
 assert.ok(pos.s.currentI>.20&&pos.s.energyMagneticJ>0&&pos.s.sourceWorkJ>0);
 const d=await painted(p),{map}=dims(d),xx=[map(-2.02,0).x,map(-2.46,0).x],y=map(0,1.18).y;
 const arrows=d.traces.filter(l=>l.kind===2&&l.color==='#fbbf24'&&l.points.every((p,i)=>Math.abs(p.x-xx[i])<1.1&&Math.abs(p.y-y)<1.1));
 assert.ok(arrows.length>0,'real positive control adds expected direction arrow');
 const nonzero=await pure(p);assert.notEqual(nonzero,base);
 const png=await photo(p,'05-actual-positive-source-two-steps');
 await sa.focus();await sa.press('Home');
 await p.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid=simulation-canvas]')?.dataset.lcRendered??'null')?.driveVoltAmpUm===0);
 await css(p);const back=zero(await read(p));assert.deepEqual(back,initial);
 const events=await p.evaluate(()=>window.__zeroSlider);assert.deepEqual(events,[{trust:true,value:'2'},{trust:true,value:'0'}]);
 report.controls={heldT:held.t,initial,tick,drive0,pos,arrows,events,png,raw:{base,nonzero,restored:await pure(p)},exactStateBack:true};
 assert.equal(report.controls.raw.restored,base);
}
async function view(width,height){
 const {p,c}=await ctx({width,height});
 try{
  const o=report.views[width]={};
  await phase('actual-ready-ordinary-and-direct-'+width,p,async()=>{
   await open(p);await values(p);
   const work=await photo(p,width+'-actual-zero-ordinary');
   o.ordinary=diagram(await painted(p),work);o.ordinary.formula=await formulas(p,'[data-testid=formula-card]',work);
   const b=by(p,'btn-fullscreen-speech');if(!(await b.isVisible()))await by(p,'btn-tools-menu').click();
   await b.click();await by(p,'btn-exit-fullscreen-speech').waitFor();await css(p);
   const direct=await photo(p,width+'-actual-zero-direct');
   o.direct=diagram(await painted(p),direct);o.direct.formula=await formulas(p,'[data-testid=fullscreen-formula]',direct);
   assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0);
  });
  if(scope!=='model-web'&&await by(p,'btn-exit-fullscreen-speech').isVisible()){
   await phase('actual-generated-zero-ninth-'+width,p,async()=>{
    await by(p,'btn-toggle-story').click();await by(p,'story-hud').waitFor();
    const beat=by(p,'story-hud').getByRole('button',{name:/第\s*9\s*镜/});await beat.click();
    await by(p,'story-progress').filter({hasText:'9/9'}).waitFor();await css(p);
    const png=await photo(p,width+'-actual-zero-generated-ninth'),caption=await by(p,'story-caption').innerText();
    o.story={caption,png,progress:await by(p,'story-progress').innerText(),actual:diagram(await painted(p),png),formula:await formulas(p,'[data-testid=fullscreen-formula]',png)};
    assert.match(caption,/零初态.*零驱动.*无激发/);assert.equal(o.story.actual.state.t,0);
    await by(p,'btn-exit-fullscreen-speech').click();await css(p);assert.deepEqual(await read(p),o.story.actual.state);o.story.exitSame=true;
   });
  }
 }finally{await c.close();}
}
async function sf(p){
 await open(p,true);assert.match(p.url(),/^file:/);
 const b=fs.readFileSync(path.join(out,model+'.html')),start=zero(await read(p,true)),before=await pure(p,true);
 const a=await photo(p,'file-zero-native-initial');
 const f=report.offline={bytes:b.length,sha:sha(b),start,before,photo:a,formula:await formulas(p,'[data-formula-id]',a)};
 const step=p.getByRole('button',{name:'单步',exact:true});for(let j=0;j<4;j++)await step.click();
 await css(p);const end=zero(await read(p,true)),same=await pure(p,true),time=await readouts(p,true,true),png=await photo(p,'file-zero-real-four-native-steps'),d=await painted(p,true);
 f.held={state:end,same,time,png,visual:diagram(d,png),formula:await formulas(p,'[data-formula-id]',png),plot:d.plot};
 math(end.t,1/15,1e-8,'actual offline four Steps');inspectZeros(time);assert.equal(before,same);
 if(d.plot?.ticks.some(v=>/\d\s*(m|μ|u|n)$/i.test(v.s.trim())&&v.at.y<70))hold('shared-file-zero-axis-prefix',png,{ticks:d.plot.ticks});
 await p.getByRole('button',{name:'复位',exact:true}).click();await css(p);assert.deepEqual(await read(p,true),start);f.reset=true;
}
try{
 if(!file){report.distIndex=sha(fs.readFileSync('apps/web/dist/index.html'));({origin,server}=await startDistServer());}
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(file){
  const {p,c}=await ctx({width:1280,height:760},{offline:true});
  try{
   await phase('actual-disconnected-model-text-only',p,async()=>{
    await open(p,true);assert.match(p.url(),/^file:/);
    const bytes=fs.readFileSync(path.join(out,model+'.html')),d=await painted(p,true),time=await readouts(p,true);
    const f=await photo(p,'file-zero-actual-revised-caption');
    report.offline={bytes:bytes.length,sha:sha(bytes),diagram:diagram(d,f),time,formula:await formulas(p,'[data-formula-id]',f),file:f};
    inspectZeros(time);assert.equal(d.state.t,0);
   });
  }finally{await c.close();}
 }else if(scope==='model-web'){
  await view(1024,576);await view(3840,2160);
  const {p,c}=await ctx({width:1280,height:720});
  try{await phase('actual-revised-native-worksheet-name-and-exact-shapes',p,async()=>{await open(p);await values(p);await worksheet(p);});}finally{await c.close();}
 }else throw Error('Only the scoped actual model visual or file closure is authorized');
 assert.deepEqual(report.net,[]);assert.deepEqual(report.errors,[]);
}catch(e){failed??=e;report.red.push({outer:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'ACTUAL_RED_WITH_PRESERVED_ORIGINALS':report.holds.length?'ACTUAL_PRODUCT_HOLDS':'ACTUAL_SCOPED_PASS';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed||report.holds.length){process.exitCode=1;if(failed)console.error(failed);else console.error(report.holds.map(x=>x.kind));}
}
