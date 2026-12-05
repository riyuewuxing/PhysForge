import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-overdamped-decay',dist='apps/web/dist',out='artifacts/e09-rlc-overdamped';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope=process.env.PHYSFORGE_E09_SCOPE??'web';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');
const files=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?files(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),sha(fs.readFileSync(p))]];});
const E0=.5,T0=Math.PI/2;
const rateLatex='\\lambda_{\\pm}=-\\frac{R}{2L}\\pm\\sqrt{\\left(\\frac{R}{2L}\\right)^2-\\frac{1}{LC}}';
const unperiodic='过阻尼衰减 · 无振荡周期';
const need=(a,b,t,why)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,why+': got '+a+', want '+b);
const boxOfStr=n=>Number.parseFloat((n??'').replace('−','-'));
const report={product,source,scope,model,preset,build:null,phases:{},red:[],holds:[],errors:[],network:[],images:{}};
fs.mkdirSync(out,{recursive:true});
let browser,server,origin,failed;
const by=(p,id)=>p.getByTestId(id),canvas=(p,f=false)=>by(p,f?'sf-canvas':'simulation-canvas');
const play=p=>p.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
const settle=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async(p,f=false)=>JSON.parse(await canvas(p,f).getAttribute('data-lc-rendered'));
const wait=(p,t,f=false)=>p.waitForFunction(({t,id})=>JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered??'null')?.t>=t,{t,id:f?'sf-canvas':'simulation-canvas'},{timeout:15000});

function oracle(t,R){
 const a=R/.5,d=Math.sqrt(a*a-16),slow=-a+d,fast=-a-d,x=Math.exp(slow*t),y=Math.exp(fast*t);
 const q=.5*(-fast*x+slow*y)/(slow-fast),i=.5*slow*fast*(y-x)/(slow-fast);
 const ec=2*q*q,el=.125*i*i;
 return {q,i,ec,el,stored:ec+el,heat:E0-ec-el,slow,fast,cap:4*q,res:R*i,ind:-4*q-R*i};
}
function physical(s,R=3){
 assert.ok(s);assert.equal(s.mode,'rlc-damped');
 assert.deepEqual([s.inductanceH,s.capacitanceF,s.resistanceR,s.initialChargeC,s.dampingRegime,s.responseKind],[.25,.25,R,.5,3,0]);
 assert.equal(s.dampedPeriod,undefined);assert.equal(s.measuredPeriod,undefined);
 assert.ok(s.chargeQ>0&&s.currentI<=0,'actual positive q and fixed-sign i over the observed interval');
 const o=oracle(s.t,R);
 for(const [key,value] of Object.entries({chargeQ:o.q,currentI:o.i,energyElectricJ:o.ec,
  energyMagneticJ:o.el,totalEmEnergyJ:o.stored,jouleHeatJ:o.heat,sourceWorkJ:0,uCapV:o.cap,uIndV:o.ind,uResV:o.res,uDriveV:0,drivePowerW:0,lossPowerW:R*o.i**2,naturalPeriod:T0})){
  need(s[key],value,5e-7,'native overdamped '+key);
 }
 need(s.totalEmEnergyJ+s.jouleHeatJ,E0,1e-8,'independently integrated heat plus stored energy');
 return s;
}
function verifyFormula(ann,s){
 const o=oracle(s.t,s.resistanceR);
 assert.ok(ann.includes(rateLatex),'native formula: correct two real roots '+JSON.stringify(ann));
 assert.ok(ann.includes('\\lambda_+='+o.slow.toFixed(3)+'\\,\\mathrm{s}^{-1},\\;\\lambda_-='+o.fast.toFixed(3)+'\\,\\mathrm{s}^{-1}'),'native roots and inverse seconds');
 assert.ok(ann.every(t=>!/\bT_(?:0|d|\{\\rm meas\})/.test(t)),'no oscillator period in this stock formula card');
 assert.ok(ann.includes('E_C+E_L+Q_{\\rm heat}=E_0+W_s'),'unchanged signed heat/work bookkeeping');
}
function nativeSigns(d){
 const k=.24*Math.min(d.view.width,d.view.height)*d.view.scale,y=.5*d.view.height+d.view.offsetY;
 // A true filled energy column can have the same dimensions. Require the
 // spatial circuit column and the two distinct plate centers.
 const xc=.45*d.view.width+d.view.offsetX-2.73*k;
 const possible=d.fills.filter(q=>Math.abs((q.b.x-q.a.x)/k-.52)<.022&&Math.abs((q.b.y-q.a.y)/k-.05)<.01);
 const plates=possible.filter(q=>Math.abs((q.a.x+q.b.x)/2-xc)<=.8).sort((a,b)=>a.a.y-b.a.y);
 assert.equal(plates.length,2,'real rendered upper/lower capacitor plates in their circuit column: '+JSON.stringify({t:d.state.t,xc,possible}));
 for(const [j,h] of [.15,-.03].entries())need((plates[j].a.y+plates[j].b.y)/2,y-h*k,.8,'actual distinct capacitor plate y');
 const col=[...plates].map(p=>p.color),positive=['#fb7185','#b91c1c'],negative=['#38bdf8','#075985'];
 if(Math.abs(d.state.chargeQ)>1e-8){
  const [a,b]=d.state.chargeQ>0?[positive,negative]:[negative,positive];
  assert.ok(a.includes(col[0])&&b.includes(col[1]),'observed signed upper/lower plate colors');
 }
 const shaft=d.traces.find(v=>v.kind===2&&['#fbbf24','#92400e'].includes(v.color)&&Math.abs(v.points[0].y-(y-1.18*k))<1);
 if(Math.abs(d.state.currentI)>1e-7){
  assert.ok(shaft&&Math.sign(shaft.points[1].x-shaft.points[0].x)===-Math.sign(d.state.currentI),'native top current arrow reverses with actual signed current');
 }else assert.ok(!shaft);
 return {plateColors:col,plateRects:plates,otherWidthHeightMatches:possible.filter(q=>!plates.includes(q)),shaft:shaft?.points??null,actualQ:d.state.chargeQ,actualI:d.state.currentI};
}
async function phase(name,p,f){
 try{await f();report.phases[name]='SCOPED_ASSERTED_PENDING_VISUAL';}
 catch(e){failed??=e;report.phases[name]='RED';report.red.push({name,error:String(e.stack??e)});if(p&&!p.isClosed())await photo(p,'stopped-'+name).catch(()=>{});}
}
async function photo(p,key,locator){
 const n=key+'.png',opts={path:path.join(out,n),timeout:13000};
 const file=locator?await locator.screenshot(opts):await p.screenshot(opts);
 report.images[n]={sha256:sha(file),bytes:file.length,viewport:p.viewportSize(),origin:locator?'native locator grab':'native original viewport'};return n;
}
function painter(){
 const p=CanvasRenderingContext2D.prototype,draws=new WeakMap(),gradients=new WeakMap(),tag='__e09PathLines';
 const main=c=>['simulation-canvas','sf-canvas'].includes(c.canvas?.dataset?.testid);
 const plot=c=>Boolean(c.canvas?.closest('[data-testid=uplot-container],[data-testid=sf-uplot]'));
 const rec=c=>{let d=draws.get(c.canvas);if(!d){d={path:[],labels:[],rects:[],fills:[],traces:[],ticks:[]};draws.set(c.canvas,d);}return d;};
 const css=(c,x,y)=>{const m=c.getTransform(),b=c.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*b.width/c.canvas.width,y:(m.b*x+m.d*y+m.f)*b.height/c.canvas.height};};
 const f=p.fillRect,clear=p.clearRect,g=p.createLinearGradient,stop=CanvasGradient.prototype.addColorStop;
 const reset=(c,x,y,w,h)=>{if(x===0&&y===0&&w>=c.canvas.width-1&&h>=c.canvas.height-1){
  const d=rec(c);d.path=[];d.labels=[];d.rects=[];d.fills=[];d.traces=[];d.ticks=[];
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
 const Path=window.Path2D;
 class RecordedPath extends Path{
  constructor(...args){super(...args);this[tag]=args[0]?.[tag]?.slice()??[];}
  moveTo(x,y){this[tag]?.push([x,y]);return super.moveTo(x,y);}
  lineTo(x,y){this[tag]?.push([x,y]);return super.lineTo(x,y);}
 }
 window.Path2D=RecordedPath;
 const stroke=p.stroke;p.stroke=function(q){
  if(main(this)){
   const d=rec(this);if(d.path.length===2||d.path.length===81)d.traces.push({color:this.strokeStyle,kind:d.path.length,points:d.path.slice()});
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
   labels:d.labels?.slice(-40)??[],rects:d.rects?.slice(-28)??[],fills:d.fills?.slice(-18)??[],traces:d.traces?.slice(-60)??[],overlays,
   plot:sc?{ticks:sc.ticks.slice(-50),traces:sc.traces.slice(-18)}:null};
 }};
}
const painted=(p,f=false)=>p.evaluate(id=>window.__lcFreeProof.read(id),f?'sf-canvas':'simulation-canvas');
const box=(a,b)=>({left:Math.min(a.x,b.x),top:Math.min(a.y,b.y),right:Math.max(a.x,b.x),bottom:Math.max(a.y,b.y)});
const intersects=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5;
function coverage(d,key){
 const v=d.view,scale=.24*Math.min(v.width,v.height)*v.scale,sx=.45*v.width+v.offsetX,sy=.5*v.height+v.offsetY;
 const p=(x,y)=>({x:sx+x*scale,y:sy-y*scale});
 const coil=d.traces.find(l=>l.kind===81);
 const outlineStrokes=d.rects.filter(l=>Math.abs((l.b.x-l.a.x)/scale-.52)<.025&&Math.abs((l.b.y-l.a.y)/scale-1.43)<.025);
 // The actual neutral rectangle owns the slot. Filled outlines can be full, or
 // within a tiny fraction of a CSS pixel, without creating a second physical slot.
 // Keep every observed stroke; the positive check only counts the three neutral slots.
 const stockOutline=new Set(['#94a3b8','#475569']);
 const bars=outlineStrokes.filter(l=>stockOutline.has(l.color)).sort((a,b)=>a.a.x-b.a.x);
 const stockGroups={actualCircuit:box(p(-2.995,1.12),p(-.20,-.725)),actualEnergy:box(p(.145,1.01),p(2.94,-.42)),actualLedger:box(p(-2.8,-1.38),p(2.8,-1.50))};
 const fact={key,scale,view:v,coilPoints:coil?.points.length??0,outlineStrokeCount:outlineStrokes.length,physicalSlotCount:bars.length,outlineStrokes};
 ((report.geometryProbe??={})[key]??=[]).push(fact);
 assert.ok(coil&&bars.length===3,'actual coil and exactly three physical energy columns: '+JSON.stringify(fact));
 for(let k=0;k<3;k++){
  need((bars[k].a.x+bars[k].b.x)/2,p([.58,1.48,2.38][k],0).x,.6,'outline from physical world slot '+k);
  need(bars[k].a.y,p(0,1.01).y,.6,'shared energy top '+k);
  need(bars[k].b.y,p(0,-.42).y,.6,'shared energy baseline '+k);
 }
 const hit=Object.entries(stockGroups).flatMap(([id,b])=>d.overlays.filter(o=>intersects(o,b)).map(o=>[id,o.id]));
 const textSamples=d.labels.filter(l=>/^(?:i=|q=|uC=|uL=|标尺|过阻尼衰减|初始|储能)/.test(l.s));
 assert.ok(textSamples.length>=8&&d.labels.some(l=>l.s===unperiodic)&&!d.labels.some(l=>l.s.includes('等待两次向上过零')),
  'actual non-oscillatory caption, not a stock promise to wait for crossings');
 const headings=d.labels.filter(l=>/^(自由 LC\/RLC|电磁储能与耗散)/.test(l.s));
 const minIn=Math.min(...textSamples.map(l=>Number(l.font.match(/([\d.]+)px/)?.[1])));
 assert.ok(Number.isFinite(minIn),'native resolved font must have a recorded pixel size');
 return {ppm:scale,coilPoints:coil.points.length,stockGroups,hit,fontMinPx:minIn,textSamples,outlineStrokeCount:outlineStrokes.length,physicalSlotCount:bars.length,stage:[d.canvas.width,d.canvas.height],
  actualTextHostContacts:[...textSamples,...headings].flatMap(v=>d.overlays.filter(o=>intersects(o,v)).map(o=>({text:v.s,via:o.id,ink:[v.left,v.top,v.right,v.bottom]}))),
  circuitWidthCSS:2.795*scale,energyWidthCSS:2.795*scale};
}

async function context(v,isFile=false,record=false){
 const conf={viewport:v,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,offline:isFile,serviceWorkers:'block'};
 if(record)conf.recordVideo={dir:path.join(out,'recording-tmp'),size:v};
 const c=await browser.newContext(conf);await c.addInitScript(painter);
 const p=await c.newPage();p.setDefaultTimeout(12500);
 p.on('pageerror',e=>report.errors.push({isFile,message:e.message}));
 p.on('console',m=>{if(m.type()==='error')report.errors.push({isFile,message:m.text()});});
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(isFile||!r.url().startsWith(origin+'/')))report.network.push(r.url());});
 return {p,c};
}
async function open(p,f=false){
 if(f){await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);assert.match(p.url(),/^file:/);
  const q=p.locator('[data-preset-id="'+preset+'"]');await q.scrollIntoViewIfNeeded();await q.click();}
 else{await p.goto(origin+'/PhysForge/?model='+model+'&preset='+preset);await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
  await by(p,'preset-select').selectOption(preset);}
 await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered??'null');
  return s?.mode==='rlc-damped'&&s.t===0&&s.initialChargeC===.5&&s.resistanceR===3&&s.dampingRegime===3;},f?'sf-canvas':'simulation-canvas');
 if(!f){const expand=by(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();}
 await settle(p);return physical(await read(p,f));
}
async function synchronized(p,f=false){
 const id=f?'sf-canvas':'simulation-canvas',pre=f?'sf-':'',u=f?'sf-uplot':'uplot-container';
 await p.waitForFunction(({id,pre,u})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered??'null');
  const t=Number(document.querySelector('[data-testid="'+pre+'lc-readouts"]')?.dataset.sampleTime),p=Number(document.querySelector('[data-testid="'+u+'"]')?.dataset.lastSampleT);
  return s&&Number.isFinite(t)&&Number.isFinite(p)&&Math.abs(t-s.t)<1e-9&&Math.abs(p-s.t)<1e-9;},{id,pre,u},{timeout:16000});
 const s=physical(await read(p,f)),labels={},optionalRendered={};
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','totalEmEnergyJ','jouleHeatJ','naturalPeriod','dampedPeriod','measuredPeriod']){
  const loc=by(p,pre+'lc-'+k),want=k==='totalEmEnergyJ'?s.energyElectricJ+s.energyMagneticJ:s[k],count=await loc.count();
  if(want===undefined||want===null){
   assert.ok(count<=1,'undefined period cannot have duplicate readouts');
   const val=count?(await loc.textContent()??'').trim():null;
   assert.ok(val===null||val==='—','no actual oscillation period: absent or dashes, never zero/finite '+k+' '+val);
   labels[k]=val;optionalRendered[k]={count,val,actualAvailable:false};
  }else{
   assert.equal(count,1,'applicable numeric readout '+k);
   const val=(await loc.textContent()??'').trim();labels[k]=val;need(boxOfStr(val),want,.00051,'at same chart/renderer clock '+k);
  }
 }
 const clocks=await p.evaluate(({id,pre,u})=>{
  const c=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.lcRendered);
  return {canvas:c.t,readouts:Number(document.querySelector('[data-testid="'+pre+'lc-readouts"]').dataset.sampleTime),
     chart:Number(document.querySelector('[data-testid="'+u+'"]').dataset.lastSampleT)};
 },{id,pre,u});
 return {state:s,labels,optionalRendered,clocks};
}
const notes=(p,selector)=>p.locator(selector).evaluateAll(nodes=>nodes.flatMap(c=>[...c.querySelectorAll('annotation')].map(n=>n.textContent)));

const step=(p)=>p.locator('[data-testid=topbar] [data-testid=btn-step]');
async function traceMotion(p){
 const start=await open(p),init=await painted(p);
 report.motion={initial:{s:start,signs:nativeSigns(init),facts:coverage(init,'start'),png:await photo(p,'01-actual-passive-overdamped-start')}};
 const values=by(p,'btn-toggle-formula-values');
 if(await values.getAttribute('aria-pressed')!=='true')await values.click();
 verifyFormula(await notes(p,'[data-testid=formula-card]'),start);
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),r={frames:[],clicks:[],t:0};window.__rlcJustLive=r;
  const sample=(sel,key)=>{
   const raw=document.querySelector(sel)?.dataset[key];
   return typeof raw==='string'&&raw!==''&&Number.isFinite(Number(raw))?Number(raw):null;
  };
  r.mo=new MutationObserver(()=>{
   const s=JSON.parse(c.dataset.lcRendered??'null');
   if(s&&s.t>r.t){r.t=s.t;r.frames.push({s,wallMs:performance.now(),clockObserved:{
    readouts:sample('[data-testid=lc-readouts]','sampleTime'),chart:sample('[data-testid=uplot-container]','lastSampleT')}});}
  });
  r.mo.observe(c,{attributes:true,attributeFilter:['data-lc-rendered']});
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))
   r.clicks.push({trusted:e.isTrusted,wallMs:performance.now()});},true);
 });
 assert.equal(await p.getByLabel('播放倍速').inputValue(),'1');
 let midError,trace;
 try{
  await play(p).click();await wait(p,.215);
  const d=await painted(p);
  try{
   const row=report.motion.middle={s:d.state,png:await photo(p,'02-real-overdamped-current-and-heat')};
   physical(d.state);assert.ok(d.state.currentI<0);row.signs=nativeSigns(d);row.facts=coverage(d,'actual live passive discharge');
  }catch(e){midError=e;report.motion.midError=String(e.stack??e);}
  await wait(p,1.125);
 }finally{
  if((await play(p).getAttribute('aria-label'))==='暂停')await play(p).click();
  await settle(p);
  trace=await p.evaluate(()=>{const o=window.__rlcJustLive;o.mo.disconnect();return {frames:o.frames,clicks:o.clicks};});
  fs.writeFileSync(path.join(out,'native-overdamped-real-frame-trajectory.json'),JSON.stringify(trace));
  report.motion.trace={n:trace.frames.length,first:trace.frames[0]?.s.t,last:trace.frames.at(-1)?.s.t,
   maxGap:Math.max(...[0,...trace.frames.slice(1).map((x,i)=>x.s.t-trace.frames[i].s.t)]),clicks:trace.clicks,
   playbackWallS:(trace.clicks[1]?.wallMs-trace.clicks[0]?.wallMs)/1000};
 }
 assert.equal(trace.clicks.length,2);assert.ok(trace.clicks.every(x=>x.trusted));
 assert.ok(trace.frames.length>=40&&trace.frames.at(-1)?.s.t>=1.125&&report.motion.trace.maxGap<=.10,
  'actual uninterrupted frame density and physical duration: '+JSON.stringify(report.motion.trace));
 let prev=start;
 for(const f of trace.frames){
  const s=physical(f.s);
  assert.ok(s.chargeQ<prev.chargeQ&&s.jouleHeatJ>=prev.jouleHeatJ-2e-9&&s.totalEmEnergyJ<=prev.totalEmEnergyJ+2e-9);
  prev=s;
 }
 const clock={};
 for(const k of ['readouts','chart']){
  const measured=trace.frames.filter(row=>row.clockObserved[k]!==null);
  const lag=measured.map(row=>row.s.t-row.clockObserved[k]);
  clock[k]={of:trace.frames.length,present:lag.length,matched:lag.filter(v=>Math.abs(v)<=1e-9).length,
   minLagS:lag.length?Math.min(...lag):null,maxLagS:lag.length?Math.max(...lag):null};
 }
 report.motion.activeClockObservation=clock;
 const held=await synchronized(p),d=await painted(p),a=await notes(p,'[data-testid=formula-card]');
 assert.ok(held.state.currentI<0&&held.state.chargeQ>0&&held.state.jouleHeatJ>.45);
 verifyFormula(a,held.state);
 report.motion.held={...held,formula:a,signs:nativeSigns(d),facts:coverage(d,'actual non-oscillating held tail'),png:await photo(p,'03-actual-overdamped-held-thermal-ledger')};
 await p.waitForTimeout(180);assert.deepEqual(await read(p),held.state);
 report.motion.pauseStable=true;
 if(midError)throw midError;
}
async function axes(p){
 const A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b'),dock=by(p,'floating-scope-dock'),u=by(p,'uplot-container'),first=await synchronized(p);
 const choose=async (i,x)=>{for(let j=0;j<8&&(await i.getAttribute('data-channel-key'))!==x;j++)await i.click();assert.equal(await i.getAttribute('data-channel-key'),x);};
 report.axes={};
 for(const [a,b,kind,units,colors] of [
  ['totalEmEnergyJ','jouleHeatJ','shared',['J','J'],['#38bdf8','#fb7185']],
  ['chargeQ','currentI','separate',['C','A'],['#38bdf8','#f472b6']]]){
  await choose(A,a);await choose(B,b);
  await p.waitForFunction(({a,b,kind})=>{const u=document.querySelector('[data-testid=uplot-container]');
   return u?.dataset.plotChannelA===a&&u?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===kind;},{a,b,kind});
  await settle(p);
  const d=await painted(p),sync=await synchronized(p),n=Number(await u.getAttribute('data-sample-count')),
   titles=[await A.getAttribute('title'),await B.getAttribute('title')];
  const paths=colors.map(color=>d.plot?.traces.findLast(x=>x.color===color));
  const all=paths.flatMap(q=>q?.points??[]);
  const left=Math.min(...all.map(p=>p.x)),right=Math.max(...all.map(p=>p.x));
  const ticks=d.plot?.ticks.filter(x=>/^[-−]?\d+(\.\d+)?$/.test(x.s))??[];
  const rails={left:ticks.filter(x=>x.at.x<=left+1.5),right:ticks.filter(x=>x.at.x>=right-1.5)};
  const here=report.axes[kind]={a,b,units,clocks:sync.clocks,n,titles,paths,rails,optionalRendered:sync.optionalRendered,photo:await photo(p,'04-actual-'+kind+'-axes')};
  assert.deepEqual(sync.state,first.state);assert.ok(n>40&&titles.every((v,i)=>v.includes('('+units[i]+')')));
  assert.ok(paths.every(p=>p?.points.length>20),'both native plotted path geometries present');
  if(kind==='shared'){
   const [m,h]=paths;
   assert.ok(m.points[0].y<m.points.at(-1).y&&h.points[0].y>h.points.at(-1).y,'native EM declines and heat rises in shared Joule plot');
  }else if(Object.values(rails).some(side=>!side.some(q=>Math.abs(Number(q.s.replace('−','-')))>0))){
   report.holds.push({kind:'possible separately visible non-zero axis tick missing; inspect true C/A original independently',photo:here.photo,rails});
  }
 }
 assert.equal(report.axes.shared.n,report.axes.separate.n,'visited actual scopes do not reinitialise held history');
}
async function layers(p){
 const panel=by(p,'right-control-panel'),summary=panel.locator('summary').filter({hasText:'更多参数与图层'});
 if(!(await summary.evaluate(e=>e.parentElement.open)))await summary.click();
 const h=async()=>sha(Buffer.from((await canvas(p).evaluate(c=>c.toDataURL('image/png'))).split(',')[1],'base64'));
 const first=await read(p),base=await h();report.layers={base,first};
 for(const [k,name] of [['circuit','真实 LC/RLC 回路'],['energy','电磁能与功—热账本']]){
  const ctl=panel.getByRole('checkbox',{name,exact:true});
  assert.ok(await ctl.isChecked());await ctl.uncheck();await settle(p);
  const d=await painted(p),actual={coil:d.traces.some(x=>x.kind===81),energy:d.labels.some(x=>x.s==='焦耳热')};
  const row=report.layers[k]={actual,off:await h(),original:await photo(p,'05-actual-'+k+'-off')};
  assert.deepEqual(actual,k==='energy'?{coil:true,energy:false}:{coil:false,energy:true});
  assert.notEqual(row.off,base);assert.deepEqual(first,await read(p));await ctl.check();await settle(p);
  row.restored=await h();assert.equal(row.restored,base);assert.deepEqual(first,await read(p));
 }
 if(await summary.evaluate(e=>e.parentElement.open))await summary.click();
}
async function resistance(p){
 const r=by(p,'param-slider-resistanceR');
 const detail=r.locator('xpath=ancestor::details[1]');
 if(await detail.count()&&!(await detail.evaluate(e=>e.open)))await detail.locator('summary').click();
 await r.scrollIntoViewIfNeeded();await r.focus();
 assert.ok(await r.isVisible()&&await r.evaluate(e=>document.activeElement===e));
 assert.equal(Number(await r.inputValue()),3);
 const previous=await read(p);assert.ok(previous.t>1&&previous.jouleHeatJ>0);
 await p.evaluate(()=>{window.__lcKeys=[];for(const type of ['keydown','input','change'])
  document.addEventListener(type,e=>{if(e.target?.id==='param-resistanceR')window.__lcKeys.push({type,trust:e.isTrusted,value:e.target.value,key:e.key??null});},true);});
 await r.press('ArrowRight');await settle(p);
 const next=physical(await read(p),3.2);
 const events=await p.evaluate(()=>window.__lcKeys);
 report.resistance={previous,next,events,value:await r.inputValue(),display:await by(p,'param-value-resistanceR').innerText(),formula:await notes(p,'[data-testid=formula-card]'),photo:await photo(p,'06-actual-keyboard-R3p2-distinct-real-rates')};
 assert.ok(events.some(q=>q.type==='input'&&q.trust&&Number(q.value)===3.2));
 assert.equal(Number(report.resistance.value),3.2);assert.equal(next.t,0);assert.equal(next.jouleHeatJ,0);
 verifyFormula(report.resistance.formula,next);
 const a=oracle(0,3),b=oracle(0,3.2);assert.ok(b.slow>a.slow&&b.fast<a.fast&&b.fast<0);
 await step(p).click();await settle(p);
 report.resistance.step=physical(await read(p),3.2);
 need(report.resistance.step.t,1/60,1e-8,'actual tuned Step');
 const reset=p.locator('[data-testid=topbar] [data-testid=btn-reset]');await reset.click();await settle(p);
 assert.deepEqual(await read(p),next);report.resistance.resetExact=true;
}
async function print(p){
 const s=physical(await read(p));assert.ok(s.t>1,'take the exact already held stock, not another dynamics replay');
 assert.ok(s.currentI<0&&s.chargeQ>0&&s.jouleHeatJ>0);
 await by(p,'btn-export-studio').click();const prev=by(p,'svg-preview-box');await prev.locator('svg').waitFor({state:'visible'});
 const evt=p.waitForEvent('download');await by(p,'btn-download-svg').click();const download=await evt;assert.equal(await download.failure(),null);
 const name='actual-rlc-overdamped-circuit-energy-worksheet.svg';await download.saveAs(path.join(out,name));
 const b=fs.readFileSync(path.join(out,name));
 const w=await prev.evaluate((host,svg)=>{
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement,live=host.querySelector('svg');
  const arr=(tag)=>[...doc.children].filter(n=>n.localName===tag);
  const labels=arr('text').map(q=>q.textContent);
  const printed=[...live.children].filter(n=>n.localName==='text').map(q=>{const b=q.getBBox();return {t:q.textContent,b:[b.x,b.y,b.x+b.width,b.y+b.height]};});
  const attrs=q=>Object.fromEntries([...q.attributes].map(n=>[n.name,n.value]));
  return {title:doc.querySelector('title')?.textContent??null,visiblePreview:live.getAttribute('aria-label'),valid:doc.localName==='svg'&&!doc.querySelector('parsererror,script,image,foreignObject'),size:doc.getAttribute('viewBox'),
   poly:arr('polyline').map(n=>n.getAttribute('points').split(/\s+/).length),line:arr('line').map(attrs),rect:arr('rect').map(attrs),
   labels,printed,arrows:arr('line').filter(n=>n.hasAttribute('marker-end')).map(attrs),circles:arr('circle').length};
 },b.toString('utf8'));
 report.print={name,bytes:b.length,sha:sha(b),pose:s,info:w,png:await photo(p,'06-actual-overdamped-native-SVG',prev)};
 assert.ok(w.valid&&w.poly.includes(81)&&w.circles===0&&w.arrows.length===1);
 assert.ok(w.labels.includes('R=3.00 Ω')&&w.labels.includes('焦耳热')&&w.labels.includes('i='+s.currentI.toFixed(3)+' A'));
 assert.ok(w.labels.includes(unperiodic)&&!w.labels.some(x=>x.includes('等待两次向上过零')));
 if(w.title?.includes('自由振荡')||w.visiblePreview?.includes('自由振荡')){
  report.holds.push({kind:'export metadata still calls the passive non-oscillator a free oscillator',title:w.title,preview:w.visiblePreview,photo:report.print.png,actualFile:name});
 }
 assert.deepEqual(w.labels,w.printed.map(x=>x.t));
 const arrow=w.arrows[0];assert.ok(Number(arrow.x2)>Number(arrow.x1),'negative current points right on top segment');
 assert.ok(w.labels.includes('+')&&w.labels.includes('−'));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),s);
}
async function views(v,doStory){
 const {p,c}=await context(v);
 try{
  await phase('native-'+v.width+'-ordinary-direct-labels',p,async()=>{
   const start=await open(p),key=String(v.width),row=(report.views??={})[key]={};
   const num=by(p,'btn-toggle-formula-values');if(await num.getAttribute('aria-pressed')!=='true')await num.click();await settle(p);
   let d=await painted(p);row.workbench={facts:coverage(d,key+' workbench'),formula:await notes(p,'[data-testid=formula-card]'),paint:d,photo:await photo(p,key+'-ordinary-workbench-overdamped')};
   verifyFormula(row.workbench.formula,start);
   await by(p,'btn-fullscreen-speech').click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   d=await painted(p);row.direct={facts:coverage(d,key+' direct'),formula:await notes(p,'[data-testid=fullscreen-formula]'),paint:d,photo:await photo(p,key+'-direct-fullscreen-overdamped')};
   verifyFormula(row.direct.formula,start);
   for(const x of [row.workbench,row.direct]){
    assert.equal(x.facts.fontMinPx,v.width===3840?20:11);
    if(x.facts.hit.length||x.facts.actualTextHostContacts.length)report.holds.push({kind:'actual ordinary/direct shared overlay contact',image:x.photo,hit:x.facts.hit,text:x.facts.actualTextHostContacts,canvas:x.paint.canvas,overlays:x.paint.overlays});
   }
   assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0,'true 2D circuit, no 3D control for this stock');
  });
  if(doStory&&await by(p,'btn-toggle-story').isVisible())await phase('actual-generated-overdamped-beat-only',p,async()=>{
   await by(p,'btn-toggle-story').click();const hud=by(p,'story-hud');
   await hud.waitFor();const beat=hud.getByRole('button',{name:/第 5 镜/});
   report.story={authored:false,initialCaption:await by(p,'story-caption').innerText(),fifthIsAvailable:await beat.isVisible()};
   assert.ok(await beat.isVisible(),'generated stock list does not expose expected fifth beat, do not substitute a different stock');
   await beat.click();
   await p.waitForFunction(()=>{const x=JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null');return x?.mode==='rlc-damped'&&x.resistanceR===3&&x.initialChargeC===.5&&x.dampingRegime===3;});
   await settle(p);const d=await painted(p);physical(d.state);
   report.story={...report.story,caption:await by(p,'story-caption').innerText(),progress:await by(p,'story-progress').innerText(),
    view:d.view,canvas:d.canvas,overlays:d.overlays,metrics:coverage(d,'generated actual overdamped stock only'),state:d.state,
    formula:await notes(p,'[data-testid=fullscreen-formula]'),png:await photo(p,'1024-actual-generated-overdamped-fifth')};
   if(report.story.metrics.hit.length||report.story.metrics.actualTextHostContacts.length)report.holds.push({kind:'actual generated overdamped Story shared overlay geometry',canvas:d.canvas,overlays:d.overlays,hit:report.story.metrics.hit,text:report.story.metrics.actualTextHostContacts,photo:report.story.png});
   await by(p,'btn-exit-fullscreen-speech').click();await settle(p);
   report.story.after=await read(p);
  });
 }finally{await c.close();}
}
async function file(p){
 const start=await open(p,true),b=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=lc-overdamped-roots]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const a=await notes(p,'[data-formula-id]');verifyFormula(a,start);
 if(process.env.PHYSFORGE_FILE_SEAL){
  assert.equal(sha(b),process.env.PHYSFORGE_FILE_SEAL);
  report.sealedInput={artifact:15905208698,sha256:'a57be4e22e06b640afd32b206fd12471b7d834ccd31738bfd148569e3e794cb8'};
 }
 report.file={scheme:'file:',bytes:b.length,sha256:sha(b),start,a,initial:await photo(p,'file-true-rlc-overdamped-stock')};
 const single=p.getByRole('button',{name:'单步',exact:true});
 for(let i=0;i<6;i++)await single.click();await tile.scrollIntoViewIfNeeded();await settle(p);
 const shown=await synchronized(p,true),d=await painted(p,true),x=await notes(p,'[data-formula-id]');
 report.file.after={...shown,formula:x,signs:nativeSigns(d),photo:await photo(p,'file-six-genuine-steps-overdamped-ledger')};
 need(shown.state.t,.1,1e-8,'true standalone six physics Steps');
 assert.ok(shown.state.jouleHeatJ>0&&shown.state.currentI<0&&shown.state.chargeQ>0);verifyFormula(x,shown.state);
 assert.ok(d.labels.some(x=>x.s===unperiodic)&&!d.labels.some(x=>x.s.includes('等待两次向上过零')));
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);
 assert.deepEqual(await read(p,true),start);report.file.resetExact=true;
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 if(scope==='web'||scope==='held-readback-only'){
  const b=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=b;
  assert.equal(b.source,product);
  if(scope==='held-readback-only'){
   assert.equal(b.harness,'0a4452d015c426ed15d8e8cdf744510f6216c549');assert.equal(b.run,'47459560201');
   assert.equal(b.indexSha256,'b35801c7566802527a91b56c76ffa1d164a894064d79d2a1947b29b2cf2e1f4b');
   assert.equal(b.distSha256,'8a5d6ce6fbb2c81405c869897cfbb20d7b00eec4d13f8b0e9ec6bde8db5ed8e8');
   assert.equal(b.files,646);assert.equal(files(dist).length,646);
   report.sealedInput={artifact:15905792555,sha256:'cf30e42db805acce08a8598967d6d64028c49caa1a4bf690fe5f68d91fdf790e'};
  }else{assert.equal(b.harness,source);assert.equal(b.run,process.env.GITHUB_RUN_ID);}
  assert.equal(b.indexSha256,sha(fs.readFileSync(path.join(dist,'index.html'))));
  assert.equal(b.distSha256,sha(JSON.stringify(files(dist))));
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='file'){
  const v=await context({width:1280,height:760},true);
  try{await phase('true-overdamped-file-only',v.p,()=>file(v.p));}finally{await v.c.close();}
 }else if(scope==='held-readback-only'){
  const {p,c}=await context({width:1280,height:720});
  try{
   await phase('only-exact-native-held-readouts-and-axes',p,async()=>{
    const s=await open(p),num=by(p,'btn-toggle-formula-values');
    if(await num.getAttribute('aria-pressed')!=='true')await num.click();
    await p.evaluate(()=>{
     window.__actualOverSteps=[];
     document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-step]'))
      window.__actualOverSteps.push(e.isTrusted);},true);
    });
    for(let j=0;j<66;j++)await step(p).click();
    const events=await p.evaluate(()=>window.__actualOverSteps.slice()),pose=await synchronized(p),d=await painted(p);
    const a=await notes(p,'[data-testid=formula-card]');
    report.heldMissing={initial:s,events,...pose,actual:coverage(d,'new Step-held readout only'),formula:a,photo:await photo(p,'01-real-overdamped-step-held-absence')};
    assert.equal(events.length,66);assert.ok(events.every(Boolean));need(pose.state.t,1.1,2e-8,'real held Steps, not a new continuous run');
    assert.ok(pose.state.chargeQ>0&&pose.state.currentI<0&&pose.state.jouleHeatJ>0);verifyFormula(a,pose.state);
    await axes(p);
   });
  }finally{await c.close();}
 }else{
  const q=await context({width:1280,height:720},false,true),v=q.p.video();
  try{
   await phase('one-genuinely-advancing-overdamped-native-clip',q.p,()=>traceMotion(q.p));
   if((await read(q.p))?.t>1.0){
    await phase('same-clock-real-JJ-and-CA-axes',q.p,()=>axes(q.p));
    await phase('same-time-direct-energy-and-circuit-restores',q.p,()=>layers(q.p));
    await phase('true-held-overdamped-worksheet',q.p,()=>print(q.p));
    await phase('real-resistance-control-two-rates',q.p,()=>resistance(q.p));
   }
  }finally{await q.c.close();}
  await phase('independently-decode-original-native-clip',null,async()=>{
   const name='actual-rlc-overdamped-native.webm',dest=path.join(out,name);await v.saveAs(dest);
   const bytes=fs.readFileSync(dest);fs.rmSync(path.join(out,'recording-tmp'),{recursive:true,force:true});
   const j=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
    'stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'})),
     s=j.streams[0];
   report.video={name,bytes:bytes.length,sha:sha(bytes),stream:s,duration:Number(j.format.duration),
    note:'original Playwright camera recording; contains actual live physics plus pauses and controls, not a wall-to-physical cycle equivalence'};
   assert.ok(s.width===1280&&s.height===720&&Number(s.nb_read_frames)>40);
  });
  if(scope==='web'){
   await views({width:1024,height:576},true);
   await views({width:3840,height:2160},false);
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);
}catch(e){failed??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'RED_PRESERVE_ACTUAL_PARTIAL':report.holds.length?'NATIVE_SCOPE_PLUS_UNCHANGED_HOLD':'SCOPED_NATIVE_NOT_STRICT';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed){console.error(failed);process.exitCode=1;}
}
