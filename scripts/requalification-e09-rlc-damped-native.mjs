import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-damped-decay',dist='apps/web/dist',out='artifacts/e09-rlc-damped';
const product=process.env.PHYSFORGE_PRODUCT_SHA,scope=process.env.PHYSFORGE_E09_SCOPE??'web';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');
const files=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?files(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),sha(fs.readFileSync(p))]];});
const E0=1.25,T0=2*Math.PI/Math.sqrt(40);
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
 const a=R/.5,w=Math.sqrt(40-a*a),scale=.5*Math.exp(-a*t),q=scale*(Math.cos(w*t)+a/w*Math.sin(w*t)),i=-40/w*scale*Math.sin(w*t);
 const ec=q*q/.2,el=.125*i*i;
 return {q,i,ec,el,stored:ec+el,heat:E0-ec-el,period:2*Math.PI/w,cap:q/.1,res:R*i,ind:-q/.1-R*i};
}
function physical(s,R=.8){
 assert.ok(s);assert.equal(s.mode,'rlc-damped');
 assert.deepEqual([s.inductanceH,s.capacitanceF,s.resistanceR,s.initialChargeC,s.driveVoltAmpUm,s.dampingRegime],[.25,.1,R,.5,0,1]);
 const o=oracle(s.t,R);
 for(const [key,value] of Object.entries({chargeQ:o.q,currentI:o.i,energyElectricJ:o.ec,
  energyMagneticJ:o.el,totalEmEnergyJ:o.stored,jouleHeatJ:o.heat,sourceWorkJ:0,uCapV:o.cap,uIndV:o.ind,uResV:o.res,uDriveV:0,lossPowerW:R*o.i**2,naturalPeriod:T0,dampedPeriod:o.period})){
  need(s[key],value,5e-7,'native underdamped '+key);
 }
 need(s.totalEmEnergyJ+s.jouleHeatJ,E0,1e-8,'independently integrated heat plus stored energy');
 if(s.measuredPeriod!==undefined&&s.measuredPeriod!==null)need(s.measuredPeriod,o.period,2e-7,'physical two-upward-zero interval');
 return s;
}
function verifyFormula(ann,s,expectMeasured=false){
 assert.ok(ann.includes('T_d=\\frac{2\\pi}{\\sqrt{(LC)^{-1}-(R/(2L))^2}}'),'native card must contain actual damped formula '+JSON.stringify(ann));
 const prefix='T_d='+s.dampedPeriod.toFixed(3)+'\\,\\mathrm s,\\;T_0='+s.naturalPeriod.toFixed(3)+'\\,\\mathrm s';
 assert.ok(ann.some(x=>x.startsWith(prefix)),'both actual distinct times in the real card');
 if(expectMeasured)assert.ok(ann.some(x=>x.includes('T_{\\rm meas}='+s.measuredPeriod.toFixed(3))));
 assert.ok(ann.includes('E_C+E_L+Q_{\\rm heat}=E_0+W_s'),'unchanged signed heat/work bookkeeping');
}
function nativeSigns(d){
 const k=.24*Math.min(d.view.width,d.view.height)*d.view.scale,y=.5*d.view.height+d.view.offsetY;
 // At the genuine R2 reversed moment near .45 s, the magnetic-energy fill
 // was also .52 wide and .05184 high. Locate the capacitor's actual column first.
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
 const textSamples=d.labels.filter(l=>/^(?:i=|q=|uC=|uL=|标尺|实测|初始|储能)/.test(l.s));
 assert.ok(textSamples.length>=8,'native semantic labels are being painted, not only their slots');
 const minIn=Math.min(...textSamples.map(l=>Number(l.font.match(/([\d.]+)px/)?.[1])));
 assert.ok(Number.isFinite(minIn),'native resolved font must have a recorded pixel size');
 return {ppm:scale,coilPoints:coil.points.length,stockGroups,hit,fontMinPx:minIn,textSamples,outlineStrokeCount:outlineStrokes.length,physicalSlotCount:bars.length,stage:[d.canvas.width,d.canvas.height],
  actualTextHostContacts:textSamples.flatMap(v=>d.overlays.filter(o=>intersects(o,v)).map(o=>({text:v.s,via:o.id,ink:[v.left,v.top,v.right,v.bottom]}))),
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
  return s?.mode==='rlc-damped'&&s.t===0&&s.initialChargeC===.5&&s.resistanceR===.8;},f?'sf-canvas':'simulation-canvas');
 if(!f){const expand=by(p,'btn-expand-oscilloscope');if(await expand.isVisible())await expand.click();}
 await settle(p);return physical(await read(p,f));
}
async function synchronized(p,f=false){
 const id=f?'sf-canvas':'simulation-canvas',pre=f?'sf-':'',u=f?'sf-uplot':'uplot-container';
 await p.waitForFunction(({id,pre,u})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.lcRendered??'null');
  const t=Number(document.querySelector('[data-testid="'+pre+'lc-readouts"]')?.dataset.sampleTime),p=Number(document.querySelector('[data-testid="'+u+'"]')?.dataset.lastSampleT);
  return s&&Number.isFinite(t)&&Number.isFinite(p)&&Math.abs(t-s.t)<1e-9&&Math.abs(p-s.t)<1e-9;},{id,pre,u},{timeout:16000});
 const s=physical(await read(p,f)),find=async k=>(await by(p,pre+'lc-'+k).textContent()??'').trim(),labels={};
 for(const k of ['chargeQ','currentI','energyElectricJ','energyMagneticJ','totalEmEnergyJ','jouleHeatJ','naturalPeriod','dampedPeriod','measuredPeriod']){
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

const step=(p)=>p.locator('[data-testid=topbar] [data-testid=btn-step]');
async function traceMotion(p){
 const start=await open(p),init=await painted(p);
 report.motion={initial:{s:start,signs:nativeSigns(init),facts:coverage(init,'start'),png:await photo(p,'01-real-damped-start')}};
 const values=by(p,'btn-toggle-formula-values');
 if(await values.getAttribute('aria-pressed')!=='true')await values.click();
 verifyFormula(await notes(p,'[data-testid=formula-card]'),start);
 await p.evaluate(()=>{
  const c=document.querySelector('[data-testid=simulation-canvas]'),r={frames:[],clicks:[],t:0};window.__rlcJustLive=r;
  r.mo=new MutationObserver(()=>{
   const s=JSON.parse(c.dataset.lcRendered??'null');
   if(s&&s.t>r.t){r.t=s.t;r.frames.push({s,wallMs:performance.now()});}
  });
  r.mo.observe(c,{attributes:true,attributeFilter:['data-lc-rendered']});
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))
   r.clicks.push({trusted:e.isTrusted,wallMs:performance.now()});},true);
 });
 assert.equal(await p.getByLabel('播放倍速').inputValue(),'1');
 let firstMidError,trace;
 try{
  await play(p).click();await wait(p,.435);
  const d=await painted(p);
  report.motion.midOriginal={t:d.state.t,observed:d.state,view:d.view,fills:d.fills};
  // Preserve the native mid-clip exception. It must not stop the product or be
  // replaced by a follow-on short-duration error before saving the trajectory.
  try{
   const reversed=report.motion.reversed={s:d.state,png:await photo(p,'02-live-damped-reversed-capacitor')};
   physical(d.state);assert.ok(d.state.chargeQ<0);
   reversed.signs=nativeSigns(d);reversed.facts=coverage(d,'actual running reversed plate');
  }catch(e){firstMidError=e;report.motion.midError=String(e.stack??e);}
  await wait(p,1.925);
 }finally{
  if((await play(p).getAttribute('aria-label'))==='暂停')await play(p).click();
  await settle(p);
  trace=await p.evaluate(()=>{const o=window.__rlcJustLive;o.mo.disconnect();return {frames:o.frames,clicks:o.clicks};});
  fs.writeFileSync(path.join(out,'native-damped-real-frame-trajectory.json'),JSON.stringify(trace));
  report.motion.trace={n:trace.frames.length,first:trace.frames[0]?.s.t,last:trace.frames.at(-1)?.s.t,
   maxGap:Math.max(...[0,...trace.frames.slice(1).map((x,i)=>x.s.t-trace.frames[i].s.t)]),clicks:trace.clicks,
   playbackWallS:(trace.clicks[1]?.wallMs-trace.clicks[0]?.wallMs)/1000};
 }
 assert.equal(trace.clicks.length,2);assert.ok(trace.clicks.every(x=>x.trusted));
 assert.ok(trace.frames.length>=58&&trace.frames.at(-1)?.s.t>=1.925&&report.motion.trace.maxGap<=.10,
  'actual uninterrupted frame density and physical duration: '+JSON.stringify(report.motion.trace));
 let prev;
 for(const f of trace.frames){
  const s=physical(f.s);
  if(prev){assert.ok(s.jouleHeatJ>=prev.jouleHeatJ-2e-9);assert.ok(s.totalEmEnergyJ<=prev.totalEmEnergyJ+2e-9);}
  prev=s;
 }
 const held=await synchronized(p),d=await painted(p),a=await notes(p,'[data-testid=formula-card]');
 assert.ok(Number.isFinite(held.state.measuredPeriod)&&held.state.currentI>0&&held.state.jouleHeatJ>1.20);
 verifyFormula(a,held.state,true);
 report.motion.held={...held,formula:a,signs:nativeSigns(d),facts:coverage(d,'actual natural period measured'),png:await photo(p,'03-actual-measured-period-and-heat')};
 await p.waitForTimeout(180);assert.deepEqual(await read(p),held.state);
 report.motion.pauseStable=true;
 if(firstMidError)throw firstMidError;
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
  const here=report.axes[kind]={a,b,units,clocks:sync.clocks,n,titles,paths,rails,photo:await photo(p,'04-actual-'+kind+'-axes')};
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
 assert.equal(await r.inputValue(),'0.8');
 const previous=await read(p);assert.ok(previous.t>1.9&&previous.jouleHeatJ>0);
 await p.evaluate(()=>{window.__lcKeys=[];for(const type of ['keydown','input','change'])
  document.addEventListener(type,e=>{if(e.target?.id==='param-resistanceR')window.__lcKeys.push({type,trust:e.isTrusted,value:e.target.value,key:e.key??null});},true);});
 await r.press('ArrowRight');await settle(p);
 const next=physical(await read(p),1);
 const events=await p.evaluate(()=>window.__lcKeys);
 report.resistance={previous,next,events,value:await r.inputValue(),display:await by(p,'param-value-resistanceR').innerText(),formula:await notes(p,'[data-testid=formula-card]'),photo:await photo(p,'06-actual-keyboard-R1-new-damped-period')};
 assert.ok(events.some(q=>q.type==='input'&&q.trust&&Number(q.value)===1));
 assert.equal(Number(report.resistance.value),1);assert.equal(next.t,0);assert.equal(next.jouleHeatJ,0);
 need(next.dampedPeriod,Math.PI/3,1e-12,'damped period responds to actual R');
 verifyFormula(report.resistance.formula,next);
 await step(p).click();await settle(p);
 report.resistance.step=physical(await read(p),1);
 need(report.resistance.step.t,1/60,1e-8,'actual tuned Step');
 const reset=p.locator('[data-testid=topbar] [data-testid=btn-reset]');await reset.click();await settle(p);
 assert.deepEqual(await read(p),next);report.resistance.resetExact=true;
}
async function views(v,doStory){
 const {p,c}=await context(v);
 try{
  await phase('native-'+v.width+'-ordinary-direct-labels',p,async()=>{
   const start=await open(p),key=String(v.width),row=(report.views??={})[key]={};
   const num=by(p,'btn-toggle-formula-values');if(await num.getAttribute('aria-pressed')!=='true')await num.click();await settle(p);
   let d=await painted(p);row.workbench={facts:coverage(d,key+' workbench'),formula:await notes(p,'[data-testid=formula-card]'),paint:d,photo:await photo(p,key+'-ordinary-workbench-damped')};
   verifyFormula(row.workbench.formula,start);
   await by(p,'btn-fullscreen-speech').click();await by(p,'btn-exit-fullscreen-speech').waitFor();await settle(p);
   d=await painted(p);row.direct={facts:coverage(d,key+' direct'),formula:await notes(p,'[data-testid=fullscreen-formula]'),paint:d,photo:await photo(p,key+'-direct-fullscreen-damped')};
   verifyFormula(row.direct.formula,start);
   for(const x of [row.workbench,row.direct]){
    assert.equal(x.facts.fontMinPx,v.width===3840?20:11);
    if(x.facts.hit.length||x.facts.actualTextHostContacts.length)report.holds.push({kind:'actual ordinary/direct shared overlay contact',image:x.photo,hit:x.facts.hit,text:x.facts.actualTextHostContacts,canvas:x.paint.canvas,overlays:x.paint.overlays});
   }
   assert.equal(await by(p,'btn-view-3d-fullscreen').count(),0,'true 2D circuit, no 3D control for this stock');
  });
  if(doStory&&await by(p,'btn-toggle-story').isVisible())await phase('actual-generated-damped-beat-only',p,async()=>{
   await by(p,'btn-toggle-story').click();const hud=by(p,'story-hud');
   await hud.waitFor();const beat=hud.getByRole('button',{name:/第 3 镜/});
   report.story={authored:false,initialCaption:await by(p,'story-caption').innerText(),thirdIsAvailable:await beat.isVisible()};
   assert.ok(await beat.isVisible(),'generated stock list does not expose expected third beat, do not substitute a different stock');
   await beat.click();
   await p.waitForFunction(()=>{const x=JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null');return x?.mode==='rlc-damped'&&x.resistanceR===.8&&x.initialChargeC===.5;});
   await settle(p);const d=await painted(p);physical(d.state);
   report.story={...report.story,caption:await by(p,'story-caption').innerText(),progress:await by(p,'story-progress').innerText(),
    view:d.view,canvas:d.canvas,overlays:d.overlays,metrics:coverage(d,'generated actual damped stock only'),state:d.state,
    formula:await notes(p,'[data-testid=fullscreen-formula]'),png:await photo(p,'1024-actual-generated-damped-third')};
   if(report.story.metrics.hit.length||report.story.metrics.actualTextHostContacts.length)report.holds.push({kind:'actual generated damped Story shared overlay geometry',canvas:d.canvas,overlays:d.overlays,hit:report.story.metrics.hit,text:report.story.metrics.actualTextHostContacts,photo:report.story.png});
   await by(p,'btn-exit-fullscreen-speech').click();await settle(p);
   report.story.after=await read(p);
  });
 }finally{await c.close();}
}
async function file(p){
 const start=await open(p,true),b=fs.readFileSync(path.join(out,model+'.html')),tile=p.locator('[data-formula-id=lc-period]');
 await tile.scrollIntoViewIfNeeded();await settle(p);
 const a=await notes(p,'[data-formula-id]');verifyFormula(a,start);
 report.file={scheme:'file:',bytes:b.length,sha256:sha(b),start,a,initial:await photo(p,'file-true-rlc-damped-stock')};
 const single=p.getByRole('button',{name:'单步',exact:true});
 for(let i=0;i<6;i++)await single.click();await tile.scrollIntoViewIfNeeded();await settle(p);
 const shown=await synchronized(p,true),d=await painted(p,true),x=await notes(p,'[data-formula-id]');
 report.file.after={...shown,formula:x,signs:nativeSigns(d),photo:await photo(p,'file-six-genuine-steps-thermal-rlc')};
 need(shown.state.t,.1,1e-8,'true standalone six physics Steps');
 assert.ok(shown.state.jouleHeatJ>.07&&shown.state.currentI< -1.5);verifyFormula(x,shown.state);
 await p.getByRole('button',{name:'复位',exact:true}).click();await settle(p);
 assert.deepEqual(await read(p,true),start);report.file.resetExact=true;
}
try{
 assert.match(product??'',/^[0-9a-f]{40}$/);
 if(scope==='web'||scope==='held-motion-sealed'){
  const b=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=b;
  assert.equal(b.source,product);
  if(scope==='held-motion-sealed'){
   assert.equal(b.harness,'00542b06a5ab5749393cf91ea04bc3e58d7ee2d1');assert.equal(b.run,'47457595283');
   assert.equal(b.indexSha256,'6953a3e6251914d5f2fb2830f266edea5d5668fed167521c16d95c1bcb538d38');
   assert.equal(b.distSha256,'9df466f7596d8352b9ead034920f86c07ae28fe0fc7f70ea7e641578ba332228');
   assert.equal(b.files,646);assert.equal(files(dist).length,646);
   report.sealedPrevious={artifact:15905471034,sha256:'ee7f43a156e9a8b44cb8d66fe6fbbc3df2ed4aa9fb814af89ef76aba3089a567'};
  }else{assert.equal(b.harness,source);assert.equal(b.run,process.env.GITHUB_RUN_ID);}
  assert.equal(b.indexSha256,sha(fs.readFileSync(path.join(dist,'index.html'))));
  assert.equal(b.distSha256,sha(JSON.stringify(files(dist))));
  ({origin,server}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});report.browser=browser.version();
 if(scope==='file'){
  const v=await context({width:1280,height:760},true);
  try{await phase('true-damped-file-only',v.p,()=>file(v.p));}finally{await v.c.close();}
 }else{
  const q=await context({width:1280,height:720},false,true),v=q.p.video();
  try{
   await phase('one-genuinely-advancing-damped-native-clip',q.p,()=>traceMotion(q.p));
   if((await read(q.p))?.t>1.80){
    await phase('same-clock-real-JJ-and-CA-axes',q.p,()=>axes(q.p));
    await phase('same-time-direct-energy-and-circuit-restores',q.p,()=>layers(q.p));
    await phase('real-resistance-control-new-physical-period',q.p,()=>resistance(q.p));
   }
  }finally{await q.c.close();}
  await phase('independently-decode-original-native-clip',null,async()=>{
   const name='actual-rlc-damped-native.webm',dest=path.join(out,name);await v.saveAs(dest);
   const bytes=fs.readFileSync(dest);fs.rmSync(path.join(out,'recording-tmp'),{recursive:true,force:true});
   const j=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries',
    'stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',dest],{encoding:'utf8'})),
     s=j.streams[0];
   report.video={name,bytes:bytes.length,sha:sha(bytes),stream:s,duration:Number(j.format.duration),
    note:'original Playwright camera recording; contains actual live physics plus pauses and controls, not a wall-to-physical cycle equivalence'};
   assert.ok(s.width===1280&&s.height===720&&Number(s.nb_read_frames)>55);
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
