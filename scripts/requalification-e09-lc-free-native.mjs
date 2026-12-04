import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='lc-free-energy-exchange',dist='apps/web/dist',out='artifacts/e09-lc-free';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope=process.env.PHYSFORGE_E09_SCOPE??'web';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');
const files=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?files(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),sha(fs.readFileSync(p))]];});
const T=2*Math.PI*Math.sqrt(.25*.1),w=2*Math.PI/T,E0=1.25;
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
function physical(s,{stock=true}={}){
 assert.equal(s.mode,'lc-undamped');assert.equal(s.resistanceR,0);assert.equal(s.driveVoltAmpUm,0);
 if(stock)assert.deepEqual([s.inductanceH,s.capacitanceF,s.initialChargeC],[.25,.1,.5]);
 const omega=1/Math.sqrt(s.inductanceH*s.capacitanceF),initial=s.initialChargeC;
 const charge=initial*Math.cos(omega*s.t),i=-initial*omega*Math.sin(omega*s.t);
 need(s.chargeQ,charge,5e-7,'model q actual');need(s.currentI,i,5e-6,'model current actual');
 need(s.energyElectricJ,s.chargeQ*s.chargeQ/(2*s.capacitanceF),1e-8,'actual capacitor energy');
 need(s.energyMagneticJ,s.inductanceH*s.currentI*s.currentI/2,1e-8,'actual inductor energy');
 need(s.energyElectricJ+s.energyMagneticJ,initial**2/(2*s.capacitanceF),1e-8,'conserved LC total');
 need(s.naturalPeriod,2*Math.PI/omega,1e-12,'actual theoretical period');
 need(s.uCapV+s.uIndV,0,1e-8,'stock ideal loop voltage');
 need(s.jouleHeatJ,0,1e-12,'actual zero heat');need(s.sourceWorkJ,0,1e-12,'actual zero source work');
 return s;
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
 const ft=p.fillText;p.fillText=function(s,x,y){
  if(main(this)||plot(this)){
   const m=this.measureText(String(s)),a=css(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b=css(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
   const v={s:String(s),x,y,at:css(this,x,y),left:a.x,right:b.x,top:a.y,bottom:b.y,font:this.font,color:this.fillStyle};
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
 if(f){await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);assert.match(p.url(),/^file:/);}
 else{await p.goto(origin+'/PhysForge/?model='+model);await p.waitForFunction(x=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===x,model);
  await by(p,'preset-select').selectOption(preset);}
 await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered??'null');
  return s?.mode==='lc-undamped'&&s.t===0&&s.initialChargeC===.5;},f?'sf-canvas':'simulation-canvas');
 if(!f){const expand=by(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();}
 await settle(p);return physical(await read(p,f));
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
 const textSamples=d.labels.filter(l=>/^(?:i=|q=|uC=|uL=|标尺|实测|初始|储能)/.test(l.s));
 assert.ok(textSamples.length>=8,'native semantic labels are being painted, not only their slots');
 const minIn=Math.min(...textSamples.map(l=>Number(l.font.match(/([\d.]+)px/)?.[1])));
 assert.ok(Number.isFinite(minIn),'native resolved font must have a recorded pixel size');
 return {ppm:scale,coilPoints:coil.points.length,stockGroups,hit,fontMinPx:minIn,textSamples,outlineStrokeCount:outlineStrokes.length,physicalSlotCount:bars.length,stage:[d.canvas.width,d.canvas.height],
  circuitWidthCSS:2.795*scale,energyWidthCSS:2.795*scale};
}
async function synchronized(p,f=false){
 const id=f?'sf-canvas':'simulation-canvas',pre=f?'sf-':'',u=f?'sf-uplot':'uplot-container';
 await p.waitForFunction(({id,pre,u})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered??'null');
  const t=Number(document.querySelector('[data-testid="'+pre+'lc-readouts"]')?.dataset.sampleTime),p=Number(document.querySelector('[data-testid="'+u+'"]')?.dataset.lastSampleT);
  return s&&Number.isFinite(t)&&Number.isFinite(p)&&Math.abs(t-s.t)<1e-9&&Math.abs(p-s.t)<1e-9;},{id,pre,u},{timeout:16000});
 const s=physical(await read(p,f)),find=async k=>(await by(p,pre+'lc-'+k).textContent()??'').trim(),labels={};
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','totalEmEnergyJ','naturalPeriod','measuredPeriod']){
  const val=await find(k);labels[k]=val;const want=k==='totalEmEnergyJ'?s.energyElectricJ+s.energyMagneticJ:s[k];
  if(want===undefined||want===null)assert.equal(val,'—');
  else need(boxOfStr(val),want,.00051,'at same chart/renderer clock '+k);
 }
 const clocks=await p.evaluate(({id,pre,u})=>{
  const c=JSON.parse(document.querySelector('[data-testid="'+id+'"]').dataset.lcRendered);
  return {canvas:c.t,readouts:Number(document.querySelector('[data-testid="'+pre+'lc-readouts"]').dataset.sampleTime),
     chart:Number(document.querySelector('[data-testid="'+u+'"]').dataset.lastSampleT)};
 },{id,pre,u});
 return {state:s,labels,clocks};
}
const notes=(p,selector)=>p.locator(selector).evaluateAll(nodes=>nodes.flatMap(c=>[...c.querySelectorAll('annotation')].map(n=>n.textContent)));
function assertIdealEnergyFormula(ann,s){
 const actual='E_C='+s.energyElectricJ.toFixed(3)+'\\,\\mathrm J,\\;E_L='+s.energyMagneticJ.toFixed(3)+'\\,\\mathrm J';
 assert.ok(ann.includes('E_C+E_L=E_0')&&ann.includes(actual),'actual ideal formula pair '+actual+', got '+JSON.stringify(ann));
}
async function throughCycle(p){
 report.live={cuts:[]};const s0=await open(p);
 const early=await painted(p);report.live.cuts.push({name:await photo(p,'01-stock-native-initial'),time:s0.t,coverage:coverage(early,'initial')});
 const toggle=by(p,'btn-toggle-formula-values');if(await toggle.getAttribute('aria-pressed')!=='true')await toggle.click();
 report.live.initialFormula=await notes(p,'[data-testid=formula-card]');
 await p.evaluate(()=>{const c=document.querySelector('[data-testid=simulation-canvas]');const d={trace:[],clicks:[],t:0};window.__lcRecording=d;
  d.o=new MutationObserver(()=>{const s=JSON.parse(c.dataset.lcRendered??'null');if(s?.t>d.t){d.t=s.t;d.trace.push({t:s.t,q:s.chargeQ,i:s.currentI,e:s.energyElectricJ,m:s.energyMagneticJ,wallMs:performance.now()});}});
  d.o.observe(c,{attributes:true,attributeFilter:['data-lc-rendered']});
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))d.clicks.push({trusted:e.isTrusted,wallMs:performance.now()});},true);
 });
 assert.equal(await p.getByLabel('播放倍速').inputValue(),'1');await play(p).click();
 for(const [threshold,name] of [[.21,'02-magnetic-transfer-running'],[.49,'03-reversed-capacitor-running'],[.92,'04-one-run-phase']]){
  await wait(p,threshold);
  const f=await painted(p);physical(f.state);
  const cut={time:f.state.t,name:await photo(p,name),state:f.state,bars:f.fills,labels:f.labels};
  report.live.cuts.push(cut);
  await phase('physical-draw-'+name,null,async()=>{cut.coverage=coverage(f,name);});
 }
 await wait(p,1.88);await play(p).click();await settle(p);
 const held=await synchronized(p), frames=await p.evaluate(()=>{const d=window.__lcRecording;d.o.disconnect();return {trace:d.trace,clicks:d.clicks};});
 assert.equal(frames.clicks.length,2);assert.ok(frames.clicks.every(x=>x.trusted));
 report.live.held=held;report.live.cutPause=await photo(p,'05-true-paused-cycle-and-formula');
 report.live.trace={n:frames.trace.length,from:frames.trace[0]?.t,to:frames.trace.at(-1)?.t,
  maxPhysicsGapS:Math.max(...frames.trace.slice(1).map((x,i)=>x.t-frames.trace[i].t)),
  playWallS:(frames.clicks[1].wallMs-frames.clicks[0].wallMs)/1000};
 fs.writeFileSync(path.join(out,'native-render-trajectory.json'),JSON.stringify(frames.trace));
 assert.ok(frames.trace.length>=55&&frames.trace.at(-1).t>=1.88&&report.live.trace.maxPhysicsGapS<.18);
 report.live.formula=await notes(p,'[data-testid=formula-card]');
 assert.ok(report.live.formula.some(x=>x.includes(held.state.naturalPeriod.toFixed(3))));
 assert.ok(report.live.formula.some(x=>x.includes('i='+held.state.currentI.toFixed(3))&&x.includes('q='+held.state.chargeQ.toFixed(3))));
 report.live.actualEnergyFormula=report.live.formula.filter(x=>/\bE_C\b|\bE_L\b|Q_\{/.test(x));
 await phase('actual-live-field-energy-formula',p,async()=>{
  assertIdealEnergyFormula(report.live.initialFormula,s0);
  assertIdealEnergyFormula(report.live.formula,held.state);
 });
 await p.waitForTimeout(220);assert.deepEqual(await read(p),held.state);
}
async function channels(p){
 const before=(await synchronized(p)).state;
 const A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b'),dock=by(p,'floating-scope-dock'),u=by(p,'uplot-container');
 const setCh=async(obj,want)=>{for(let i=0;i<8&&(await obj.getAttribute('data-channel-key'))!==want;i++)await obj.click();assert.equal(await obj.getAttribute('data-channel-key'),want);};
 async function check(a,b,mode){
  await setCh(A,a);await setCh(B,b);
  await p.waitForFunction(({a,b,mode})=>{const p=document.querySelector('[data-testid=uplot-container]');return p?.dataset.plotChannelA===a&&p?.dataset.plotChannelB===b&&document.querySelector('[data-testid=floating-scope-dock]')?.dataset.scopeUnits===mode;},{a,b,mode});
  const instant=await synchronized(p),s=instant.state;assert.deepEqual(s,before);
  await settle(p);
  const frame=await painted(p);
  const actual={a,b,mode,lastNativeTime:Number(await u.getAttribute('data-last-sample-t')),n:Number(await u.getAttribute('data-sample-count')),
   clocks:instant.clocks,titles:[await A.getAttribute('title'),await B.getAttribute('title')],plot:frame.plot};
  need(actual.lastNativeTime,s.t,1e-9,'same scope time');
  assert.ok(actual.n>26,'actual series has samples');
  return actual;
 }
 report.plot={actualPairedState:before};
 const def=await check('energyElectricJ','energyMagneticJ','shared');
 report.plot.default=def;
 report.plot.defaultFile=await photo(p,'06a-real-shared-joule-axis');
 const mixed=await check('chargeQ','currentI','separate');
 report.plot.mixed=mixed;
 report.plot.plotFile=await photo(p,'06b-real-split-charge-and-current');
 assert.match(def.titles[0],/\(J\)/);assert.match(def.titles[1],/\(J\)/);assert.match(mixed.titles[0],/\(C\)/);assert.match(mixed.titles[1],/\(A\)/);
 await check('energyElectricJ','energyMagneticJ','shared');
}
async function energyLayer(p){
 const before=(await synchronized(p)).state;
 const panel=by(p,'right-control-panel'),detail=panel.locator('details').first();if(await detail.getAttribute('open')===null)await detail.locator('summary').click();
 const changes={};report.layers=changes;
 for(const [label,key,n] of [['真实 LC/RLC 回路','circuit',81],['电磁能与功—热账本','energy',3]]){
  const toggle=panel.getByLabel(label,{exact:true});await toggle.scrollIntoViewIfNeeded();
  const actual=async()=>{const a=await painted(p);return key==='circuit'?a.traces.filter(x=>x.kind===n):a.rects.filter(z=>Math.abs((z.b.x-z.a.x)/(.24*Math.min(a.view.width,a.view.height)*a.view.scale)-.52)<.025);};
  const a=await actual();assert.ok(a.length>=1);await toggle.uncheck();await settle(p);const b=await actual();
  changes[key]={before:a.length,off:b.length,file:await photo(p,'07-'+key+'-off')};
  assert.equal(b.length,0);await toggle.check();await settle(p);const c=await actual();assert.deepEqual(c,a);
  assert.deepEqual(await read(p),before);changes[key].exactGeometryRestore=true;
 }
 report.layers=changes;
 if(await detail.getAttribute('open')!==null)await detail.locator('summary').click();
}
async function worksheet(p){
 const before=physical(await read(p));await by(p,'btn-export-studio').click();
 const prev=by(p,'svg-preview-box');await prev.locator('svg').waitFor({state:'visible'});
 const downloading=p.waitForEvent('download');await by(p,'btn-download-svg').click();const download=await downloading;
 assert.equal(await download.failure(),null);
 const file='ideal-lc-actual-circuit-energy-worksheet.svg';await download.saveAs(path.join(out,file));
 const raw=fs.readFileSync(path.join(out,file)),d=await prev.evaluate((p,svg)=>{
  const d=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement,previous=p.querySelector('svg');
  return {valid:d.localName==='svg'&&!d.querySelector('parsererror,script,image,foreignObject'),view:d.getAttribute('viewBox'),
   poly:Array.from(d.querySelectorAll('polyline')).map(o=>o.getAttribute('points')?.trim().split(/\s+/).length),
   circles:d.querySelectorAll('circle').length,rects:d.querySelectorAll('rect').length,lines:d.querySelectorAll('line').length,
   labels:Array.from(d.querySelectorAll('text')).map(x=>x.textContent),
   previewCount:previous?.querySelectorAll('rect').length};
 },raw.toString('utf8'));
 report.worksheet={file,sha256:sha(raw),bytes:raw.length,pose:before,geometry:d,originalPreview:await photo(p,'08-real-LC-worksheet-preview',prev)};
 assert.ok(d.valid&&d.poly.includes(81)&&d.rects>=7&&d.circles===0&&d.previewCount===d.rects);
 assert.ok(d.labels.some(l=>l?.includes('电场能'))&&d.labels.some(l=>l?.includes('磁场能')));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),before);
}
async function parameterAndStory(p){
 const panel=by(p,'right-control-panel');
 const q=panel.getByTestId('param-slider-initialChargeC');const start=Number(await q.inputValue());
 assert.equal(start,.5);assert.equal(await panel.getByTestId('param-slider-driveOmega').count(),0);
 await q.press('ArrowLeft');
 const next=Number(await q.inputValue());assert.ok(next<start);
 await p.waitForFunction(q=>{const s=JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null');return s?.t===0&&s.initialChargeC===q;},next);
 const changed=physical(await read(p),{stock:false});
 await by(p,'preset-select').selectOption(preset);
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null');return s?.t===0&&s.initialChargeC===.5;});
 const zero=physical(await read(p));await p.locator('[data-testid=topbar] [data-testid=btn-step]').click();await wait(p,.015);await settle(p);
 const stepped=(await synchronized(p)).state;need(stepped.t,1/60,1e-9,'trusted paused single step');
 await p.locator('[data-testid=topbar] [data-testid=btn-reset]').click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null')?.t===0);assert.deepEqual(await read(p),zero);
 report.transport={changed,stepped,resetExact:true};
 await by(p,'btn-fullscreen-speech').click();await settle(p);
 const regular=await painted(p),regularMetrics=coverage(regular,'actual ordinary fullscreen');
 const r=await photo(p,'09-ordinary-fullscreen-held-stock');
 await by(p,'btn-toggle-story').click();await by(p,'story-caption').waitFor({state:'visible'});
 await settle(p);
 const story=await painted(p),storyMetrics=coverage(story,'actual generated first stock');
 const caption=await by(p,'story-caption').innerText();
 const hud=await by(p,'story-hud').evaluateAll(nodes=>nodes.map(n=>({text:n.innerText,attributes:[...n.attributes].filter(a=>a.name.startsWith('data-')).map(a=>[a.name,a.value])})));
 const formulaVisible=await by(p,'fullscreen-formula').isVisible();
 const formula=formulaVisible?await notes(p,'[data-testid=fullscreen-formula]'):[];
 report.presentation={ordinary:{file:r,metrics:regularMetrics,overlays:regular.overlays,canvas:regular.canvas,view:regular.view},
  generated:{owner:'generated stock, not authored',caption,hud,formulaVisible,formula,state:story.state,file:await photo(p,'10-generated-first-stock-LC'),metrics:storyMetrics,overlay:story.overlays,canvas:story.canvas,view:story.view}};
 assert.match(caption,/理想 LC/);
 if(storyMetrics.hit.length)report.holds.push({k:'generated Story actual product layout',geometry:storyMetrics.hit});
 await by(p,'btn-exit-fullscreen-speech').click();await by(p,'topbar').waitFor({state:'visible'});await settle(p);
 assert.deepEqual(await read(p),zero);
 report.presentation.samePhysicalReturn=true;report.presentation.selectorAfter=await by(p,'preset-select').inputValue();
}
async function classroomBounds(p,projector){
 await open(p);
 if(projector){
  const menu=by(p,'btn-tools-menu');await menu.click();await by(p,'btn-theme').click();
  await p.waitForFunction(()=>document.documentElement.dataset.theme==='projector');
  if(await by(p,'tools-menu').isVisible())await menu.click();await settle(p);
 }
 const S=await painted(p),workbench={metrics:coverage(S,'scoped workbench'),paint:S,file:await photo(p,projector?'13-4K-projector-workbench':'11-compact-workbench')};
 await by(p,'btn-fullscreen-speech').click();await settle(p);
 const F=await painted(p),fullscreen={metrics:coverage(F,'scoped direct fullscreen'),paint:F,formula:await notes(p,'[data-testid=fullscreen-formula]'),file:await photo(p,projector?'14-4K-projector-fullscreen':'12-compact-fullscreen')};
 report[projector?'projector':'compact']={workbench,fullscreen};
 for(const x of [workbench,fullscreen]){
  if(x.metrics.hit.length)report.holds.push({k:'actual semantic geometry clipped or covered',file:x.file,metrics:x.metrics});
  assert.equal(x.metrics.fontMinPx,projector?20:11,'candidate actual CSS font after classroom scale');
 }
 assertIdealEnergyFormula(fullscreen.formula,F.state);
}
async function fileCase(p){
 const initial=await open(p,true),input=fs.readFileSync(path.join(out,model+'.html'));
 const tiles='[data-formula-id]',energy=p.locator('[data-formula-id="lc-energy"]');
 await energy.scrollIntoViewIfNeeded();await settle(p);
 report.file={fileScheme:p.url().startsWith('file:'),bytes:input.length,sha256:sha(input),initial,initialFormula:await notes(p,tiles),initialImage:await photo(p,'15-file-candidate-real-formula-initial')};
 assertIdealEnergyFormula(report.file.initialFormula,initial);
 await p.getByRole('button',{name:'单步',exact:true}).click();await wait(p,.015,true);await energy.scrollIntoViewIfNeeded();await settle(p);
 const s=await synchronized(p,true);need(s.state.t,1/60,1e-9,'true disconnected Step for changed formula');
 report.file.singleStep={...s,image:await photo(p,'16-file-candidate-real-formula-one-step')};
 report.file.singleStep.formulas=await notes(p,tiles);
 assertIdealEnergyFormula(report.file.singleStep.formulas,s.state);
 assert.ok(report.file.singleStep.formulas.some(x=>x.includes(s.state.naturalPeriod.toFixed(3))));
 assert.ok(report.file.singleStep.formulas.some(x=>x.includes('i='+s.state.currentI.toFixed(3))&&x.includes('q='+s.state.chargeQ.toFixed(3))));
 // The unmodified native Reset control was already separately accepted against the R1 file.
}

// This focused tail uses the exact candidate dist; no continuous playback, full-screen,
// file export, plotting matrix or circuit-layer retest is run in this scope.
async function energyOnly(p){
 await open(p);
 const step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
 for(let i=1;i<=7;i++){
  await step.click();
  await wait(p,i/60-1e-9);
 }
 const held=await synchronized(p);need(held.state.t,7/60,1e-9,'frozen setup by real Step control');
 const panel=by(p,'right-control-panel'),detail=panel.locator('details').first();
 if(await detail.getAttribute('open')===null)await detail.locator('summary').click();
 const toggle=panel.getByLabel('电磁能与功—热账本',{exact:true});
 await toggle.scrollIntoViewIfNeeded();assert.equal(await toggle.isChecked(),true);
 const inspect=async state=>{
  await settle(p);const d=await painted(p);
  const scale=.24*Math.min(d.view.width,d.view.height)*d.view.scale;
  const same=(n,w)=>Math.abs(n/scale-w)<.025;
  const energyOutlines=d.rects.filter(l=>same(l.b.x-l.a.x,.52)&&same(l.b.y-l.a.y,1.43)&&['#94a3b8','#475569'].includes(l.color));
  const plates=d.rects.filter(l=>same(l.b.x-l.a.x,.52)&&same(l.b.y-l.a.y,.05));
  const coil=d.traces.filter(x=>x.kind===81);
  const bc=await p.evaluate(async action=>{
   const el=document.querySelector('[data-testid=simulation-canvas]'),w=el.width,h=el.height,
    rgba=el.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
   const sig=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rgba))).map(b=>b.toString(16).padStart(2,'0')).join('');
   if(action==='before')window.__e09HeldLayerBuffer=rgba;
   const ref=window.__e09HeldLayerBuffer;
   let n=0,loX=w,loY=h,hiX=-1,hiY=-1;
   for(let i=0;i<rgba.length;i+=4){
    if(rgba[i]===ref[i]&&rgba[i+1]===ref[i+1]&&rgba[i+2]===ref[i+2]&&rgba[i+3]===ref[i+3])continue;
    const j=i/4,x=j%w,y=Math.floor(j/w);n++;
    loX=Math.min(loX,x);loY=Math.min(loY,y);hiX=Math.max(hiX,x);hiY=Math.max(hiY,y);
   }
   return {directRgbaSHA256:sig,pixelsChanged:n,diffBbox:n?[loX,loY,hiX+1,hiY+1]:null,width:w,height:h};
  },state);
  const labels=d.labels.filter(x=>/^(?:电磁储能|电场能|磁场能|焦耳热|标尺|储能|初始)/.test(x.s));
  const file=await photo(p,'isolated-energy-layer-'+state);
  return {checked:await toggle.isChecked(),raw:bc,file,state:d.state,view:d.view,stage:d.canvas,energyOutlines,capacitorPlateStrokes:plates,coil,labels};
 };
 report.independentEnergyLayer={fixture:held};
 const L=report.independentEnergyLayer;
 L.before=await inspect('before');
 await toggle.uncheck();
 try{L.off=await inspect('off');}
 finally{await toggle.check();}
 L.restored=await inspect('restored');
 assert.deepEqual([L.before.checked,L.off.checked,L.restored.checked],[true,false,true]);
 const basic=x=>[x.stage,x.state,x.view,x.capacitorPlateStrokes,x.coil];
 assert.deepEqual(basic(L.off),basic(L.before),'energy toggle does not act on capacitor plates, coil, camera or physics');
 assert.deepEqual(basic(L.restored),basic(L.before));
 assert.equal(L.before.capacitorPlateStrokes.length,2);
 assert.equal(L.before.coil.length,1);
 assert.deepEqual([L.before.energyOutlines.length,L.off.energyOutlines.length,L.restored.energyOutlines.length],[3,0,3]);
 assert.deepEqual(L.restored.energyOutlines,L.before.energyOutlines);
 assert.ok(L.before.labels.length>=5);
 assert.deepEqual(L.off.labels,[]);
 assert.deepEqual(L.restored.labels,L.before.labels);
 assert.ok(L.off.raw.pixelsChanged>1500);
 assert.equal(L.restored.raw.pixelsChanged,0);
 assert.equal(L.restored.raw.directRgbaSHA256,L.before.raw.directRgbaSHA256);
 assert.equal((await synchronized(p)).state.t,held.state.t);
}

try{
 assert.match(product??'',/^[a-f0-9]{40}$/);
 if(scope==='web'||scope==='layer'){
  const d=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=d;
  assert.equal(d.source,product);
  if(scope==='layer'){
   assert.equal(d.run,'47424414754');assert.equal(d.harness,'54e38a19f0d9285b63e927625622b35a71b963bc');
   assert.equal(d.distSha256,process.env.PHYSFORGE_E09_EXACT_INVENTORY);
  }else{assert.equal(d.run,process.env.GITHUB_RUN_ID);assert.equal(d.harness,source);}assert.equal(sha(fs.readFileSync(path.join(dist,'index.html'))),d.indexSha256);assert.equal(sha(JSON.stringify(files(dist))),d.distSha256);
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='layer'){
  const {p,c}=await context({width:1280,height:720});
  try{await phase('isolated-actual-energy-layer-only',p,()=>energyOnly(p));}finally{await c.close();}
 }else if(scope==='file'){
  const {p,c}=await context({width:1280,height:720},true);try{await phase('disconnected-file-changed-ideal-energy-formula-only',p,()=>fileCase(p));}finally{await c.close();}
 }else{
  const {p,c}=await context({width:1280,height:720},false,true);const video=p.video();
  try{
   await phase('continuous-native-LC',p,()=>throughCycle(p));
   if(report.live?.held){
    await phase('actual-scope-native-y-units',p,()=>channels(p));
    await phase('actual-independent-layers',p,()=>energyLayer(p));
   }
   const label=await play(p).getAttribute('aria-label');
   if(label?.includes('暂停')){await play(p).click();await settle(p);}
   await phase('actual-svg-worksheet',p,()=>worksheet(p));
   await phase('actual-parameter-step-and-story',p,()=>parameterAndStory(p));
  }finally{
   await c.close();
   await phase('independent-media-decode',null,async()=>{
    assert.ok(video);const file='stock-ideal-LC-real-browser.webm',dest=path.join(out,file);await video.saveAs(dest);
    fs.rmSync(path.join(out,'recording-tmp'),{recursive:true,force:true});
    const summary=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'}));
    const data=fs.readFileSync(dest);
    report.media={file,sha256:sha(data),bytes:data.length,duration:Number(summary.format.duration),...summary.streams[0]};
    assert.equal(report.media.width,1280);assert.equal(report.media.height,720);assert.ok(Number(report.media.nb_read_frames)>40);
   });
  }
  for(const [dim,paper] of [[{width:1024,height:576},false],[{width:3840,height:2160},true]]){
   const {p,c}=await context(dim);
   try{await phase(paper?'native-4k-projector-paused':'native-compact-paused',p,()=>classroomBounds(p,paper));}finally{await c.close();}
  }
 }
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);
}catch(e){failed??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(r=>server.close(r));
 report.status=failed?'RED_INSPECT_EXACT_RAW':report.holds.length?'HOLD_NATIVE_CHECKS_ARTIFACT':'SCOPED_ASSERTED_NATIVE_REVIEW_PENDING';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,phases:report.phases,red:report.red,holds:report.holds}));
}
if(failed||report.holds.length)process.exitCode=1;
