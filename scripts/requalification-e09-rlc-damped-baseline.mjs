import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {startDistServer} from './visual-audit.mjs';

const model='em-lc-rlc-oscillation',preset='rlc-damped-decay',dist='apps/web/dist',out='artifacts/e09-rlc-damped-original';
const product='c5ea233d3d02af6cf07fd1fbc4ed242a041164e1',scope='prior sealed exact model-local baseline';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),sha=b=>createHash('sha256').update(b).digest('hex');
const files=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?files(p):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,p),sha(fs.readFileSync(p))]];});
const Td=2*Math.PI/Math.sqrt(40-2.56),E0=1.25;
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
  circuitWidthCSS:2.795*scale,energyWidthCSS:2.795*scale};
}

const notes=(p,sel)=>p.locator(sel).evaluateAll(nodes=>nodes.flatMap(n=>[...n.querySelectorAll('annotation')].map(q=>q.textContent)));
function physical(s){
 assert.equal(s.mode,'rlc-damped');assert.deepEqual([s.inductanceH,s.capacitanceF,s.resistanceR,s.initialChargeC,s.driveVoltAmpUm],[.25,.1,.8,.5,0]);
 assert.equal(s.dampingRegime,1);need(s.dampedPeriod,Td,1e-12,'native actual theoretical damped period');
 need(s.totalEmEnergyJ+s.jouleHeatJ,E0,1e-8,'physical stock energy with thermal ledger');
 return s;
}
async function open(v){
 const c=await browser.newContext({viewport:v,deviceScaleFactor:1,locale:'zh-CN',acceptDownloads:true,serviceWorkers:'block'});
 await c.addInitScript(painter);const p=await c.newPage();p.setDefaultTimeout(10000);
 p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))report.network.push(r.url());});
 const url=new URL(origin+'/PhysForge/');url.searchParams.set('model',model);url.searchParams.set('preset',preset);
 await p.goto(url.href,{waitUntil:'domcontentloaded'});await p.waitForFunction(k=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===k,model);
 const ctl=by(p,'preset-select');if(await ctl.inputValue()!==preset)await ctl.selectOption(preset);
 await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-lc-rendered]')?.dataset.lcRendered??'null')?.mode==='rlc-damped');
 await settle(p);return {p,c};
}
async function print(p){
 const step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
 for(let i=0;i<6;i++)await step.click();await settle(p);
 const s=physical(await read(p));need(s.t,.1,1e-9,'six actual native Steps');
 assert.ok(s.currentI<0&&s.chargeQ>0&&s.jouleHeatJ>0);
 await by(p,'btn-export-studio').click();const prev=by(p,'svg-preview-box');await prev.locator('svg').waitFor({state:'visible'});
 const evt=p.waitForEvent('download');await by(p,'btn-download-svg').click();const download=await evt;assert.equal(await download.failure(),null);
 const name='actual-rlc-damped-circuit-energy-worksheet.svg';await download.saveAs(path.join(out,name));
 const b=fs.readFileSync(path.join(out,name));
 const w=await prev.evaluate((host,svg)=>{
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml').documentElement,live=host.querySelector('svg');
  const arr=(tag)=>[...doc.children].filter(n=>n.localName===tag);
  const labels=arr('text').map(q=>q.textContent);
  const printed=[...live.children].filter(n=>n.localName==='text').map(q=>{const b=q.getBBox();return {t:q.textContent,b:[b.x,b.y,b.x+b.width,b.y+b.height]};});
  const attrs=q=>Object.fromEntries([...q.attributes].map(n=>[n.name,n.value]));
  return {valid:doc.localName==='svg'&&!doc.querySelector('parsererror,script,image,foreignObject'),size:doc.getAttribute('viewBox'),
   poly:arr('polyline').map(n=>n.getAttribute('points').split(/\s+/).length),line:arr('line').map(attrs),rect:arr('rect').map(attrs),
   labels,printed,arrows:arr('line').filter(n=>n.hasAttribute('marker-end')).map(attrs),circles:arr('circle').length};
 },b.toString('utf8'));
 report.print={name,bytes:b.length,sha:sha(b),pose:s,info:w,png:await photo(p,'03-exact-original-damped-native-SVG',prev)};
 assert.ok(w.valid&&w.poly.includes(81)&&w.circles===0&&w.arrows.length===1);
 assert.ok(w.labels.includes('R=0.80 Ω')&&w.labels.includes('焦耳热')&&w.labels.includes('i='+s.currentI.toFixed(3)+' A'));
 assert.deepEqual(w.labels,w.printed.map(x=>x.t));
 const arrow=w.arrows[0];assert.ok(Number(arrow.x2)>Number(arrow.x1),'negative current points right on top segment');
 assert.ok(w.labels.includes('+')&&w.labels.includes('−'));
 await by(p,'btn-close-export-studio').click();await settle(p);assert.deepEqual(await read(p),s);
}
try{
 const q=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));report.build=q;
 assert.equal(q.source,product);
 assert.equal(sha(fs.readFileSync(path.join(dist,'index.html'))),'42c2a68428ab851ffd1a5cb59a4207dac7587b211862a4a92d329e22df45b919');
 assert.equal(sha(JSON.stringify(files(dist))),'d486c9701d7b4794e55c215336616ef3f5ba8612dd148bcb167ea849ef5cadf2');
 ({origin,server}=await startDistServer());browser=await chromium.launch({headless:true});report.browser=browser.version();
 const a=await open({width:1024,height:576});
 try{
  await phase('actual-1024-original-stock',a.p,async()=>{
   const d=await painted(a.p);physical(d.state);
   report.compact={state:d.state,metrics:coverage(d,'legacy-compact'),photo:await photo(a.p,'01-actual-1024-compact-damped-workbench')};
  });
  await phase('actual-standing-worksheet',a.p,()=>print(a.p));
 }finally{await a.c.close();}
 const b=await open({width:3840,height:2160});
 try{await phase('actual-original-UHD-direct-formula-and-ink',b.p,async()=>{
  await by(b.p,'btn-fullscreen-speech').click();await by(b.p,'btn-exit-fullscreen-speech').waitFor();
  await settle(b.p);const d=await painted(b.p);physical(d.state);
  const n=await notes(b.p,'[data-testid=fullscreen-formula]');
  report.uhd={state:d.state,view:d.view,overlays:d.overlays,metrics:coverage(d,'legacy-UHD-direct'),
   formula:n,photo:await photo(b.p,'02-actual-UHD-damped-fixed-font-and-formula')};
  assert.equal(report.uhd.metrics.fontMinPx,11,'actual default RLC glyph rating at UHD');
  assert.ok(n.some(x=>x.startsWith('T_0='))&&!n.some(x=>/T_[{]?(?:d|\\mathrm\{d\})/.test(x)));
  report.holds.push({name:'UHD main semantic labels fixed at 11 CSS px and formula card only displays T0, not the model’s actual Td',
   dampingPeriod:d.state.dampedPeriod,natural:d.state.naturalPeriod,photo:report.uhd.photo});
 });}finally{await b.c.close();}
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);
}catch(e){failed??=e;report.red.push({name:'outer',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(r=>server.close(r));
 report.status=failed?'RED_PRESERVE':report.holds.length?'NATIVE_PROVEN_LOCAL_BASELINE_HOLD':'SCOPED_NATIVE_BASELINE_ONLY';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 if(failed){console.error(failed);process.exitCode=1;}
}
