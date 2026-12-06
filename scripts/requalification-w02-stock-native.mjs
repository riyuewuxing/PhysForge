import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { startDistServer } from './visual-audit.mjs';

const model='wave-2d-ripple-fdtd', preset='fdtd-single-slit-diffraction',out='artifacts/w02-single-slit', dist='apps/web/dist';
const product=process.env.PHYSFORGE_PRODUCT_SHA,phaseOnly=process.env.PHYSFORGE_W02_PROOF_SCOPE??'all';
const source=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const near=(x,y,tol,msg)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<=tol,msg+': got '+x+', want '+y);
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
 .flatMap(d=>{const n=path.join(p,d.name);return d.isDirectory()?walk(n):d.name==='t02-build-provenance.json'?[]:[[path.relative(dist,n),sha(fs.readFileSync(n))]];});
const entry={product,source,model,preset,phaseOnly,build:null,browser:null,errors:[],network:[],images:{},activities:{},failures:[],holds:[]};
fs.mkdirSync(out,{recursive:true});
const by=(p,id)=>p.getByTestId(id),cId=isFile=>isFile?'sf-canvas':'simulation-canvas';
const canvas=(p,isFile=false)=>by(p,cId(isFile));
const syncUI=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const play=(p,isFile=false)=>isFile?by(p,'sf-play-pause'):p.locator('[data-testid=topbar] [data-testid=btn-play-pause]');
const read=async(p,isFile=false)=>JSON.parse(await canvas(p,isFile).getAttribute('data-ripple-rendered'));
const waitField=(p,t,isFile=false)=>p.waitForFunction(({t,id})=>{
 const c=document.querySelector('[data-testid="'+id+'"]');
 return JSON.parse(c?.dataset.rippleRendered??'null')?.fieldTime>=t;
},{t,id:cId(isFile)},{timeout:60000});
let server,origin,browser,blocked;
function valid(s,{stock=true}={}){
 assert.equal(s.mode,'single-slit');assert.deepEqual([s.nx,s.ny,s.wallI,s.screenI],[200,150,68,178]);
 assert.equal(s.geometryValid,1);assert.equal(s.geometry.valid,true);assert.equal(s.geometry.apertures.length,1);
 const a=s.geometry.apertures[0];assert.equal(a.lastJ-a.firstJ+1,s.slitWidthCells);near(a.centerJ,(a.firstJ+a.lastJ)/2,1e-12,'actual slit center');
 near(s.incidentWavelength,s.wavelengthCells*.05,1e-12,'actual SI wavelength');
 near(s.widthMeters,s.slitWidthCells*.05,1e-12,'actual SI aperture');
 near(s.screenDistance,5.5,1e-12,'actual SI screen range');
 near(s.fieldTime,s.stepsRun*s.solverDt,1e-12,'actual FDTD clock');
 assert.ok(s.outerTime-s.fieldTime>=-1e-10&&s.outerTime-s.fieldTime<s.solverDt+1e-10);
 near(s.courantNumber,s.waveSpeed*s.solverDt/.05,1e-12,'hard CFL coefficient');assert.ok(s.courantNumber<.45);
 assert.equal(s.screenAverageSamples,Math.max(0,s.stepsRun-Math.ceil(s.averageStartTime/s.solverDt)+1));
 assert.ok(s.screenField.length===150&&s.screenField.every(Number.isFinite));
 assert.ok(s.screenIntensity.length===150&&s.screenIntensity.every(v=>Number.isFinite(v)&&v>=0));
 if(s.screenAverageSamples>0){
  near(s.screenAverageDuration,s.screenAverageSamples*s.solverDt,1e-10,'actual mean window duration');
  near(s.centerScreenIntensity,s.screenIntensity[75],1e-10,'screen center actual mean');
  near(s.peakScreenIntensity,Math.max(...s.screenIntensity.slice(16,134)),1e-10,'actual display peak units');
 }else{
  assert.equal(s.centerScreenIntensity,undefined);assert.ok(s.screenIntensity.every(x=>x===0));
 }
 if(stock){
  assert.deepEqual([s.wavelengthCells,s.slitWidthCells,s.waveSpeed,s.amplitude],[12,8,1,1]);
  assert.deepEqual(a,{firstJ:72,lastJ:79,centerJ:75.5,widthCells:8});
 }
 return s;
}
async function snap(p,name,target){
 const file=name+'.png',opts={path:path.join(out,file),timeout:13000};
 const b=target?await target.screenshot(opts):await p.screenshot(opts);
 entry.images[file]={bytes:b.length,sha256:sha(b),capture:target?'native locator':'original viewport',viewport:p.viewportSize()};return file;
}
async function run(name,p,fu){
 try{await fu();entry.activities[name]='ASSERTED_PENDING_ORIGINAL_REVIEW';}
 catch(e){blocked??=e;entry.activities[name]='RED';entry.failures.push({name,error:String(e.stack??e)});if(p&&!p.isClosed())await snap(p,'stopped-'+name).catch(()=>{});}
}
function hook(){
 const target=ctx=>['simulation-canvas','sf-canvas'].includes(ctx.canvas?.dataset?.testid);
 const d=CanvasRenderingContext2D.prototype,stash=new WeakMap();let hooked=null;
 const grab=ctx=>{
  let t=stash.get(ctx.canvas);
  if(!t){t={paths:[],labels:[],raster:null,shape:[],path:[]};stash.set(ctx.canvas,t);}
  return t;
 };
 const pxy=(ctx,x,y)=>{const m=ctx.getTransform(),r=ctx.canvas.getBoundingClientRect();return {x:(m.a*x+m.c*y+m.e)*r.width/ctx.canvas.width,y:(m.b*x+m.d*y+m.f)*r.height/ctx.canvas.height};};
 const r0=d.clearRect,r1=d.fillRect;
 const clear=(ctx,x,y,w,h)=>{if(target(ctx)&&x===0&&y===0&&w>=ctx.canvas.width-1&&h>=ctx.canvas.height-1){const t=grab(ctx);t.paths=[];t.labels=[];t.raster=null;t.shape=[];}};
 d.clearRect=function(x,y,w,h){clear(this,x,y,w,h);return r0.apply(this,arguments);};
 d.fillRect=function(x,y,w,h){clear(this,x,y,w,h);return r1.apply(this,arguments);};
 const im=d.drawImage;d.drawImage=function(src,x,y,w,h){
  if(target(this)&&arguments.length===5&&src.width===200&&src.height===150){
    grab(this).raster={src,a:pxy(this,x,y),b:pxy(this,x+w,y+h)};
  }return im.apply(this,arguments);
 };
 const begin=d.beginPath;d.beginPath=function(){if(target(this))grab(this).path=[];return begin.apply(this,arguments);};
 for(const k of ['moveTo','lineTo']){
  const f=d[k];d[k]=function(x,y){if(target(this))grab(this).path.push(pxy(this,x,y));return f.apply(this,arguments);};
 }
 const stroke=d.stroke;d.stroke=function(){
  if(target(this)){const t=grab(this),c=this.strokeStyle;
   if(t.path.length===118||t.path.length===2)t.paths.push({color:c,points:t.path.slice(),dash:this.getLineDash()});}
  return stroke.apply(this,arguments);
 };
 const strect=d.strokeRect;d.strokeRect=function(x,y,w,h){
  if(target(this))grab(this).shape.push({color:this.strokeStyle,a:pxy(this,x,y),b:pxy(this,x+w,y+h)});
  return strect.apply(this,arguments);
 };
 const ft=d.fillText;d.fillText=function(s,x,y){
  if(target(this)){
   const m=this.measureText(String(s)),a=pxy(this,x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent),b=pxy(this,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent);
   grab(this).labels.push({s:String(s),color:typeof this.fillStyle==='string'?this.fillStyle:'nonstring',font:this.font,left:a.x,right:b.x,top:a.y,bottom:b.y});
  }return ft.apply(this,arguments);
 };
 window.__w02live={
  frame:(id,readBitmap=false)=>{
   const c=document.querySelector('[data-testid="'+id+'"]'),t=stash.get(c),z=c.getBoundingClientRect(),v=JSON.parse(c.dataset.rippleView??'null');
   const r=t?.raster,ink=r&&readBitmap?r.src.getContext('2d').getImageData(0,0,200,150).data:null;
   let bitmap=null;if(ink){let h=2166136261,changes=[0,0,0,0];for(let i=0;i<ink.length;i++)h=Math.imul(h^ink[i],16777619);
    for(let j=24;j<126;j++)for(let i=40;i<181;i++){const b=(j*200+i)*4;if(Math.abs(ink[b+0]-10)+Math.abs(ink[b+1]-27)+Math.abs(ink[b+2]-43)>16)changes[Math.min(3,Math.max(0,Math.floor((i-40)/36)))]++;}
    bitmap={hash:h>>>0,regionalNonBase:changes,grid:[200,150]};
   }
   return {sample:JSON.parse(c.dataset.rippleRendered),paint:{raster:r?{a:r.a,b:r.b}:null,paths:t?.paths?.slice(-32)??[],labels:t?.labels?.slice(-55)??[],shape:t?.shape?.slice(-22)??[],bitmap},view:v,
     canvas:{x:z.x,y:z.y,w:z.width,h:z.height},buffer:[c.width,c.height]};
  },
  track:id=>{
   if(hooked)hooked.disconnect();
   const c=document.querySelector('[data-testid="'+id+'"]'), trace=[];window.__w02trace=trace;
   let last=0;hooked=new MutationObserver(()=>{
    const s=JSON.parse(c.dataset.rippleRendered??'null');if(!s||s.fieldTime<=last)return;
    last=s.fieldTime;trace.push({wallMs:performance.now(),outerTime:s.outerTime,fieldTime:s.fieldTime,stepsRun:s.stepsRun,
      count:s.screenAverageSamples,center:s.centerScreenDisplacement,peak:s.peakScreenIntensity??null});
   });
   hooked.observe(c,{attributes:true,attributeFilter:['data-ripple-rendered']});
  },
  stop:()=>{hooked?.disconnect();return window.__w02trace;}
 };
}
const paint=(p,isFile=false,bitmap=true)=>p.evaluate(({id,bitmap})=>window.__w02live.frame(id,bitmap),{id:cId(isFile),bitmap});
async function setup(viewport,{record=false,isFile=false}={}){
 const opts={viewport,locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block',offline:isFile,acceptDownloads:true};
 if(record)opts.recordVideo={dir:path.join(out,'recording-tmp'),size:viewport};
 const c=await browser.newContext(opts);await c.addInitScript(hook);
 const p=await c.newPage();p.setDefaultTimeout(12500);
 p.on('pageerror',e=>entry.errors.push({isFile,message:e.message}));
 p.on('console',m=>{if(m.type()==='error')entry.errors.push({isFile,message:m.text()});});
 p.on('request',r=>{if(/^https?:/.test(r.url())&&(isFile||!r.url().startsWith(origin+'/')))entry.network.push({isFile,url:r.url()});});
 p.on('response',r=>{if(r.status()>=400)entry.errors.push({isFile,message:r.status()+' '+r.url()});});
 return {c,p,viewport};
}
async function init(p,isFile=false){
 if(!isFile){
  await p.goto(origin+'/PhysForge/?model='+model);
  await p.waitForFunction(m=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId===m,model);
  await by(p,'preset-select').selectOption(preset);
 }else{
  await p.goto(pathToFileURL(path.resolve(out,model+'.html')).href);
  assert.match(p.url(),/^file:/);
 }
 await p.waitForFunction(id=>{
  const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered??'null');
  return s?.mode==='single-slit'&&s?.slitWidthCells===8&&s?.wavelengthCells===12&&s?.fieldTime===0;
 },cId(isFile));
 if(!isFile) {
  const scope=by(p,'btn-expand-oscilloscope');if(await scope.isVisible())await scope.click();
 }
 await syncUI(p);return valid(await read(p,isFile));
}
async function pairedReadout(p,isFile=false){
 const pre=isFile?'sf-':'',wc=isFile?'sf-uplot':'uplot-container',id=cId(isFile);
 await p.waitForFunction(({id,pre,wc})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered??'null');
  const t=Number(document.querySelector('[data-testid="'+pre+'ripple-readouts"]')?.dataset.sampleTime),pt=Number(document.querySelector('[data-testid="'+wc+'"]')?.dataset.lastSampleT);
  return s&&Number.isFinite(t)&&Number.isFinite(pt)&&Math.abs(s.outerTime-t)<1e-9&&Math.abs(s.outerTime-pt)<1e-9;
 },{id,pre,wc},{timeout:17000});
 const s=valid(await read(p,isFile));
 const formatter=(await by(p,pre+'ripple-centerScreenIntensity').innerText()).trim();
 if(s.screenAverageSamples)near(Number.parseFloat(formatter),s.centerScreenIntensity,.000006,'actual visible screen mean');
 else assert.equal(formatter,'—');
 return {s,formatter};
}
function renderedShape(d,name){
 const r=d.paint.raster,p=d.paint.paths,bl=d.paint.shape,v=d.view;
 if(!r){entry.holds.push({name,kind:'actual field bitmap not observed'});return;}
 const pixelsPerM=(r.b.x-r.a.x)/10;
 near((r.b.y-r.a.y)/7.5,pixelsPerM,.05,'actual paint planar scale');
 const cX=r.a.x+(d.sample.wallI+.5)*pixelsPerM*.05, sX=r.a.x+(d.sample.screenI+.5)*pixelsPerM*.05;
 const screen=p.find(o=>o.points.length===2&&o.dash.length&&Math.abs(o.points[0].x-sX)<.6&&Math.abs(o.points[1].x-sX)<.6&&Math.abs(o.points[1].y-o.points[0].y)>(r.b.y-r.a.y)*.95);
 const walls=bl.filter(o=>Math.abs((o.a.x+o.b.x)/2-cX)<.6&&Math.abs((o.b.x-o.a.x)/pixelsPerM-.15)<.04);
 if(!screen||walls.length!==2)entry.holds.push({name,kind:'actual measured wall and receiving line unresolved',cX,sX,walls,screen});
 const current=p.find(o=>o.points.length===118);
 if(d.sample.screenAverageSamples&&name!=='file-initial')assert.ok(current,'actual plotted screen profile expected after count >0');
 if(!d.sample.screenAverageSamples)assert.equal(current,undefined,'no invented mean before real window');
 if(current){
  const peak=Math.max(...d.sample.screenIntensity.slice(16,134));
  for(let j=16;j<134;j++){
   const pt=current.points[j-16];
   near(pt.y,r.a.y+(j+.5)*pixelsPerM*.05,.31,'actual same y on screen and plot');
   near(pt.x,r.b.x+.38*pixelsPerM+2.07*pixelsPerM*d.sample.screenIntensity[j]/peak,.34,'actual 118-point measured profile mapped from real samples');
  }
 }
 return {pixelsPerM,wallX:cX,screenX:sX,latestProfilePoints:current?.points.length??0,screen,walls,
    measuredM:(sX-cX)/pixelsPerM,rulerY:r.b.y+.15*pixelsPerM,geometryFromActualBitmap:r};
}

async function live(p,vid){
 entry.live={originalFrames:[],samePhysicsNoLongSteadyClaim:true};
 const result=entry.live, initial=await init(p);
 const initialPaint=await paint(p);result.initial=initial;result.initialGeometry=renderedShape(initialPaint,'live-initial');
 result.originalFrames.push({file:await snap(p,'01-live-initial'),actualTime:initial.fieldTime,paint:initialPaint});
 await p.evaluate(()=>{
  window.__w02live.track('simulation-canvas');window.__w02Clicks=[];
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid=topbar] [data-testid=btn-play-pause]'))
      window.__w02Clicks.push({wallMs:performance.now(),trusted:e.isTrusted});},true);
 });
 assert.equal(await p.getByLabel('播放倍速').inputValue(),'1');
 await play(p).click();
 for(const [time,name] of [[1.45,'02-live-before-aperture'],[4.15,'03-live-after-aperture'],[9.2,'04-live-pre-mean']]){
  await waitField(p,time);
  const frame=await paint(p);valid(frame.sample);renderedShape(frame,name);
  result.originalFrames.push({file:await snap(p,name),actualTime:frame.sample.fieldTime,paint:frame});
 }
 await waitField(p,11.45);
 assert.equal(await play(p).getAttribute('aria-label'),'暂停');
 await play(p).click();await syncUI(p);
 const final=await pairedReadout(p);const paintFrame=await paint(p);
 result.final=final;result.measured=renderedShape(paintFrame,'live-measured');
 result.originalFrames.push({file:await snap(p,'05-live-measured-screen'),actualTime:final.s.fieldTime,paint:paintFrame});
 assert.ok(final.s.screenAverageSamples>200&&final.s.screenAverageDuration>.9&&final.s.centerScreenIntensity>1e-5);
 const audit=await p.evaluate(()=>({rows:window.__w02live.stop(),clicks:window.__w02Clicks}));
 assert.equal(audit.clicks.length,2);assert.ok(audit.clicks.every(x=>x.trusted));
 const trace=audit.rows;result.trace={n:trace.length,first:trace[0],last:trace.at(-1),
  maxWallGapS:Math.max(...trace.slice(1).map((s,i)=>(s.wallMs-trace[i].wallMs)/1000)),
  maxPhysicsGapS:Math.max(...trace.slice(1).map((s,i)=>s.fieldTime-trace[i].fieldTime)),
  firstShownSample:trace.find(x=>x.count>0),firstScreenMagnitudeAbove1eMinus3:trace.find(x=>Math.abs(x.center)>1e-3)};
 result.wallPlayS=(audit.clicks[1].wallMs-audit.clicks[0].wallMs)/1000;
 fs.writeFileSync(path.join(out,'native-live-state-trace.json'),JSON.stringify(trace));
 assert.ok(trace.length>=110&&trace.at(-1).fieldTime>=11.45&&result.trace.maxPhysicsGapS<.20);
 for(const t of trace){
  near(t.fieldTime,t.stepsRun*final.s.solverDt,1e-12,'trace real clock');
  assert.equal(t.count,Math.max(0,t.stepsRun-Math.ceil(final.s.averageStartTime/final.s.solverDt)+1));
 }
 const frames=result.originalFrames.map(x=>x.paint.paint.bitmap?.hash);
 assert.ok(new Set(frames).size>=4&&frames.every(Number.isFinite),'real visible painted field changes over recorded phases');
 await p.waitForTimeout(240);assert.deepEqual(await read(p),final.s);
}
async function layerAndRuler(p){
 const s=valid(await read(p));assert.ok(s.screenAverageSamples>0);
 const base=await paint(p), geom=renderedShape(base,'controls-paused');
 const panel=by(p,'right-control-panel'),summary=panel.locator('details').first();
 if(await summary.getAttribute('open')===null)await summary.locator('summary').click();
 const parts=entry.exactOutputLayers={};
 for(const [key,label] of [['field','2D 波面振幅伪彩场 u(x,y)'],['profile','右侧接收屏强度 ⟨u²(y)⟩ 曲线']]){
  const w=panel.getByLabel(label,{exact:true});await w.scrollIntoViewIfNeeded();
  const A=await paint(p);assert.equal(await w.isChecked(),true);
  await w.uncheck();await syncUI(p);const B=await paint(p);
  const negative=await snap(p,'06-layer-'+key+'-off');
  await w.check();await syncUI(p);const C=await paint(p);
  assert.deepEqual(A.sample,B.sample);assert.deepEqual(A.sample,C.sample);
  assert.deepEqual(A.view,C.view,'same camera after restoring '+key);
  if(key==='field'){assert.ok(A.paint.bitmap?.hash&&B.paint.raster===null);assert.deepEqual(A.paint.bitmap,C.paint.bitmap,'source raster exactly restored');}
  else{ const profile=d=>d.paint.paths.find(t=>t.points.length===118);
    assert.ok(profile(A));assert.equal(profile(B),undefined);assert.deepEqual(profile(A),profile(C),'actual plotted profile vertices exactly restored');}
  parts[key]={negative,before:A.paint.bitmap?.hash,off:B.paint.bitmap?.hash??null,restored:C.paint.bitmap?.hash,
    beforeVertices:A.paint.paths.find(t=>t.points.length===118)?.points.length??0,
    offVertices:B.paint.paths.find(t=>t.points.length===118)?.points.length??0};
 }
 const tool=by(p,'btn-tool-ruler'),menu=by(p,'btn-tools-menu');
 if(await tool.isVisible())await tool.click();
 else{await menu.click();await by(p,'btn-menu-tool-ruler').click();if(await by(p,'tools-menu').isVisible())await menu.click();}
 const svg=by(p,'ruler-toolbox-overlay');await svg.waitFor({state:'visible'});
 if(await by(p,'btn-recover-ruler').isVisible())await by(p,'btn-recover-ruler').click();
 assert.ok(geom?.screen&&geom.walls?.length===2,'measure actual native painted wall and receiving rail');
 const d=await paint(p),g=renderedShape(d,'ruler-anchored-frame');
 const positions=[[d.canvas.x+g.wallX,d.canvas.y+g.rulerY],[d.canvas.x+g.screenX,d.canvas.y+g.rulerY]];
 for(const [i,[x,y]] of positions.entries()){
  const box=await by(p,'ruler-handle-'+i).boundingBox();assert.ok(box);
  assert.ok(x>0&&y>0&&x<p.viewportSize().width&&y<p.viewportSize().height);
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();
  await p.mouse.move(x,y,{steps:7});await p.mouse.up();
 }
 const label=(await by(p,'ruler-measurement').textContent()??'').trim();
 const measured=Number(label.match(/(?:L|长度)\s*=\s*([\d.]+)/)?.[1]??label.match(/([\d.]+)\s*m/)?.[1]);
 entry.ruler={label,measured,screenPts:positions,ppm:g.pixelsPerM,modelReadout:g.measuredM,
   file:await snap(p,'07-real-ruler-wall-to-screen')};
 near(measured,5.5,.052,'native ruler actual marked distance');assert.match(label,/\bm\b/);
 assert.deepEqual(await read(p),s);
 if(await tool.isVisible())await tool.click();else{await menu.click();await by(p,'btn-menu-tool-ruler').click();if(await by(p,'tools-menu').isVisible())await menu.click();}
 await svg.waitFor({state:'detached'});
}
async function reviewPresentation(p){
 const b=valid(await read(p));await by(p,'btn-fullscreen-speech').click();await by(p,'fullscreen-controls').waitFor({state:'visible'});await syncUI(p);
 const f=await paint(p);const geo=renderedShape(f,'actual direct fullscreen stock');assert.deepEqual(f.sample,b);
 const file=await snap(p,'08-direct-fullscreen-live-pause');
 await by(p,'btn-exit-fullscreen-speech').click();await by(p,'topbar').waitFor({state:'visible'});await syncUI(p);
 assert.deepEqual(await read(p),b);
 entry.presentation={file,pose:f,geometry:geo,samePhysicalState:true};
}
async function actualWorksheet(p){
 const before=valid(await read(p));assert.ok(before.screenAverageSamples>0);
 await by(p,'btn-export-studio').click();const box=by(p,'svg-preview-box');await box.locator('svg').waitFor({state:'visible'});
 const task=p.waitForEvent('download');await by(p,'btn-download-svg').click();const d=await task;
 assert.equal(await d.failure(),null);
 const file='stock-single-slit-measured-worksheet.svg';await d.saveAs(path.join(out,file));
 const raw=fs.readFileSync(path.join(out,file)),xml=raw.toString('utf8');
 const geometry=await box.evaluate((box,xml)=>{
  const svg=new DOMParser().parseFromString(xml,'image/svg+xml').documentElement;
  const profiles=Array.from(svg.querySelectorAll('polyline')).map(o=>o.getAttribute('points')?.trim().split(/\s+/).length??0);
  return {valid:svg.localName==='svg'&&!svg.querySelector('parsererror,img,image,script,foreignObject'),lines:svg.querySelectorAll('line').length,
   rects:svg.querySelectorAll('rect').length,profiles,previewHasSameSVG:box.querySelector('svg')?.querySelectorAll('line').length===svg.querySelectorAll('line').length};
 },xml);
 entry.worksheet={file,geometry,bytes:raw.length,sha256:sha(raw),actualFieldTime:before.fieldTime,
   preview:await snap(p,'09-true-worksheet-preview',box)};
 assert.ok(geometry.valid&&geometry.previewHasSameSVG&&geometry.lines>100&&geometry.profiles.includes(118),'real exported isocontours and 118-point native profile, not pseudo-field raster');
 await by(p,'btn-close-export-studio').click();await syncUI(p);assert.deepEqual(await read(p),before);
}
async function parametersAndTransport(p){
 const before=valid(await read(p));
 const A=by(p,'scope-channel-a'),B=by(p,'scope-channel-b');
 if(!await A.isVisible())await by(p,'btn-expand-oscilloscope').click();
 const initial={a:await A.getAttribute('data-channel-key'),b:await B.getAttribute('data-channel-key'),axis:await by(p,'floating-scope-dock').getAttribute('data-scope-units')};
 for(let i=0;i<5&&(await A.getAttribute('data-channel-key'))!=='centerScreenIntensity';i++)await A.click();
 assert.equal(await A.getAttribute('data-channel-key'),'centerScreenIntensity');
 assert.equal(await B.getAttribute('data-channel-key'),initial.b);
 const mixed=await by(p,'floating-scope-dock').getAttribute('data-scope-units');assert.equal(mixed,'separate');
 const scope=await pairedReadout(p);assert.deepEqual(scope.s,before);
 const chart=await snap(p,'10-real-split-scope-u-and-usquared');
 const panel=by(p,'right-control-panel'),details=panel.locator('details').first();
 if(await details.getAttribute('open')===null)await details.locator('summary').click();
 const slider=by(p,'param-slider-slitWidthCells');await slider.scrollIntoViewIfNeeded();assert.equal(await slider.inputValue(),'8');
 assert.equal(await by(p,'param-slider-slitSepCells').count(),0);assert.equal(await by(p,'param-slider-refractiveIndexN').count(),0);
 await slider.press('ArrowRight');
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-ripple-rendered]')?.dataset.rippleRendered??'null');
  return s?.slitWidthCells===9&&s?.fieldTime===0;});
 const edit=valid(await read(p),{stock:false});near(edit.widthMeters,.45,1e-12,'actual 9-cell slit width');
 assert.equal(edit.screenAverageSamples,0);assert.equal(edit.centerScreenIntensity,undefined);
 const l=by(p,'param-slider-wavelengthCells');assert.equal(await l.inputValue(),'12');await l.press('ArrowRight');
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-ripple-rendered]')?.dataset.rippleRendered??'null');
  return s?.wavelengthCells===13&&s?.fieldTime===0;});
 const wavelength=valid(await read(p),{stock:false});near(wavelength.incidentWavelength,.65,1e-12,'13-cell wavelength conversion');
 assert.equal(wavelength.slitWidthCells,9);
 await by(p,'preset-select').selectOption(preset);
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-ripple-rendered]')?.dataset.rippleRendered??'null');
  return s?.slitWidthCells===8&&s?.fieldTime===0;});
 const zero=valid(await read(p));
 const step=p.locator('[data-testid=topbar] [data-testid=btn-step]');
 await step.click();await waitField(p,.015);
 const stepped=(await pairedReadout(p)).s;
 near(stepped.fieldTime,1/60,1e-10,'one trusted paused stock outer Step');assert.equal(stepped.stepsRun,4);
 await p.locator('[data-testid=topbar] [data-testid=btn-reset]').click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-ripple-rendered]')?.dataset.rippleRendered??'null')?.fieldTime===0);
 assert.deepEqual(await read(p),zero);
 entry.controls={initial,mixed,chart,edit,wavelength,stepped,exactReset:true};
}
async function stockGeneratedStory(p){
 const res=entry.generated={};
 await by(p,'preset-select').selectOption(preset);
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-ripple-rendered]')?.dataset.rippleRendered??'null');return s?.mode==='single-slit'&&s.fieldTime===0;});
 await by(p,'btn-fullscreen-speech').click();await by(p,'btn-toggle-story').click();
 await by(p,'story-caption').waitFor({state:'visible'});
 await p.getByRole('button',{name:/第 2 镜/}).click();
 await p.waitForFunction(()=>{const s=JSON.parse(document.querySelector('canvas[data-ripple-rendered]')?.dataset.rippleRendered??'null');return s?.mode==='single-slit'&&s.fieldTime===0;});
 await syncUI(p);const before=valid(await read(p));
 res.caption=await by(p,'story-caption').innerText();assert.match(res.caption,/单缝/);
 res.mode='auto-generated stock preset beat, reset-pause; no authored deck or fake playback';
 res.frame=await snap(p,'14-actual-generated-single-slit-beat');
 await by(p,'btn-exit-fullscreen-speech').click();await by(p,'topbar').waitFor({state:'visible'});await syncUI(p);
 assert.deepEqual(await read(p),before);
 res.samePhysicalState=true;res.returnPresetSelector=await by(p,'preset-select').inputValue();
}
async function offline(p){
 const before=await init(p,true);
 const f=path.join(out,model+'.html'),bytes=fs.readFileSync(f);
 entry.file={bytes:bytes.length,sha256:sha(bytes),file:!/^https?:/.test(p.url()),before,initialImage:await snap(p,'11-file-origin-stock-initial')};
 const step=p.getByRole('button',{name:'单步',exact:true});await step.click();await waitField(p,.015,true);
 const stepped=(await pairedReadout(p,true)).s;near(stepped.fieldTime,1/60,1e-10,'file actual one step');assert.equal(stepped.stepsRun,4);
 await p.getByLabel('播放倍速').selectOption('2');
 await play(p,true).click();await waitField(p,10.35,true);await play(p,true).click();await syncUI(p);
 const final=await pairedReadout(p,true),painted=await paint(p,true);
 const measured=renderedShape(painted,'file genuinely measured screen');
 assert.ok(final.s.screenAverageSamples>80&&final.s.centerScreenIntensity>1e-5);
 entry.file.live={stepped,final,measured,image:await snap(p,'12-file-origin-measured-screen')};
 const reset=p.getByRole('button',{name:'复位',exact:true});await reset.click();
 await p.waitForFunction(()=>JSON.parse(document.querySelector('canvas[data-testid=sf-canvas]')?.dataset.rippleRendered??'null')?.fieldTime===0);
 assert.deepEqual(await read(p,true),before);
 entry.file.exactReset=true;entry.file.resetImage=await snap(p,'13-file-real-reset');
}
try{
 assert.match(product??'',/^[a-f0-9]{40}$/);
 if(phaseOnly!=='file'){
  const found=JSON.parse(fs.readFileSync(path.join(dist,'t02-build-provenance.json'),'utf8'));entry.build=found;
  assert.equal(found.source,product);assert.equal(sha(fs.readFileSync(path.join(dist,'index.html'))),found.indexSha256);assert.equal(sha(JSON.stringify(walk(dist))),found.distSha256);
  ({server,origin}=await startDistServer());
 }
 browser=await chromium.launch({headless:true});entry.browser=browser.version();
 if(phaseOnly!=='file'){
  const {c,p}=await setup({width:1280,height:720},{record:true});
  const vid=p.video();assert.ok(vid);
  try{
   await run('continuous',p,()=>live(p,vid));
   if(entry.live?.final?.s.screenAverageSamples){
    await run('layers-and-ruler',p,()=>layerAndRuler(p));
    if(await by(p,'ruler-toolbox-overlay').isVisible()){
     const tool=by(p,'btn-tool-ruler'),menu=by(p,'btn-tools-menu');
     if(await tool.isVisible())await tool.click();
     else{if(!await by(p,'tools-menu').isVisible())await menu.click();await by(p,'btn-menu-tool-ruler').click();if(await by(p,'tools-menu').isVisible())await menu.click();}
     await by(p,'ruler-toolbox-overlay').waitFor({state:'detached'});
    }
    await run('actual-presentation',p,()=>reviewPresentation(p));
    await run('actual-worksheet',p,()=>actualWorksheet(p));
    await run('parameters-and-transport',p,()=>parametersAndTransport(p));
    await run('actual-generated-stock-beat',p,()=>stockGeneratedStory(p));
   }
  } finally{
   await c.close();
   await run('native-video-decode',null,async()=>{
    const file='stock-single-slit-genuine-browser.webm',f=path.join(out,file);await vid.saveAs(f);
    fs.rmSync(path.join(out,'recording-tmp'),{recursive:true,force:true});
    const raw=fs.readFileSync(f);
    const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,width,height,nb_read_frames:format=duration','-of','json',f],{encoding:'utf8'}));
    entry.media={file,bytes:raw.length,sha256:sha(raw),duration:Number(probe.format.duration),...probe.streams[0]};
    assert.equal(entry.media.width,1280);assert.equal(entry.media.height,720);assert.ok(Number(entry.media.nb_read_frames)>180);
    execFileSync('ffmpeg',['-v','error','-xerror','-i',f,'-f','null','-'],{stdio:'pipe'});
   });
  }
 }
 if(phaseOnly!=='online'){
  const html=path.join(out,model+'.html');
  if(fs.existsSync(html)){
   const {c,p}=await setup({width:1280,height:720},{isFile:true});
   try{await run('real-network-blocked-file',p,()=>offline(p));}finally{await c.close();}
  }else{entry.holds.push({reason:'expected stock singlefile exact input missing'});}
 }
 assert.deepEqual(entry.errors,[]);assert.deepEqual(entry.network,[]);
}catch(e){blocked??=e;entry.failures.push({name:'runner',error:String(e.stack??e)});}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(resolve=>server.close(resolve));
 entry.status=blocked?'RED_INSPECT_RAW':entry.holds.length?'HOLD_READ_ACTUAL_VISUAL':'ASSERTED_NATIVE_RAW_REVIEW_PENDING';
 fs.writeFileSync(path.join(out,'report.json'),JSON.stringify(entry,null,2)+'\n');
 console.log(JSON.stringify({source,product,status:entry.status,activities:entry.activities,holds:entry.holds,failures:entry.failures,media:entry.media}));
}
if(blocked||entry.holds.length)process.exitCode=1;
