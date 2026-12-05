import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {launchBrowser,selectPreset,startDistServer} from './visual-audit.mjs';

const model='thermo-piston-gas-laws',out='artifacts/requalification-f01-type',dist='apps/web/dist';
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=args=>execFileSync('git',args,{encoding:'utf8'}).trim();
const source=git(['rev-parse','HEAD']);
const baselineExists=fs.existsSync(dist+'/t02-build-provenance.json');
const walk=p=>fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(p,e.name);return e.isDirectory()?walk(f):e.name==='t02-build-provenance.json'?[]:[[path.relative(dist,f),digest(fs.readFileSync(f))]];
});
const indexSha256=digest(fs.readFileSync(dist+'/index.html')),distSha256=digest(JSON.stringify(walk(dist)));
const build=baselineExists?JSON.parse(fs.readFileSync(dist+'/t02-build-provenance.json','utf8')):{source,indexSha256,distSha256,localTrackedDiffSha256:digest(git(['diff','HEAD','--','simulations/thermo-piston-gas-laws/plugin.ts']))};
assert.equal(build.indexSha256,indexSha256);assert.equal(build.distSha256,distSha256);
if(process.env.GITHUB_AGENT_REQUIRE_EXACT_F01_BUILD==='1')assert.equal(build.source,source);
if(baselineExists)assert.equal(git(['merge-base',build.source,source]),build.source);
fs.mkdirSync(out,{recursive:true});
const {server,origin}=await startDistServer();
const close=(actual,want,tol)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-want)<=tol,JSON.stringify({actual,want,tol}));
const rows={},videos={},photos={},external=[],pageErrors=[];
let browser;
try {
 browser=await launchBrowser();
 const page=await browser.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',serviceWorkers:'block'});
 const sizes=[[1024,576],[1920,1080],[3840,2160]];
 page.on('pageerror',e=>pageErrors.push(e.message));
 page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(origin+'/'))external.push(r.url());});
 await page.addInitScript(()=>{
  const proto=CanvasRenderingContext2D.prototype,fill=proto.fillText,rect=proto.fillRect;
  function match(c){return c.canvas?.dataset.testid==='simulation-canvas'&&document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='thermo-piston-gas-laws';}
  window.f01TextAudit=[];
  // The simulation paints a full-stage background rather than clearing the canvas.
  proto.fillRect=function(x,y,w,h,...rest){
   if(x===0&&y===0&&match(this)){
    const m=this.getTransform();
    if(Math.abs(w*m.a-this.canvas.width)<=2&&Math.abs(h*m.d-this.canvas.height)<=2)window.f01TextAudit=[];
   }
   return Reflect.apply(rect,this,[x,y,w,h,...rest]);
  };
  proto.fillText=function(text,x,y,...args){
   if(match(this)){
    const m=this.measureText(text),M=this.getTransform(),canvas=this.canvas;
    const sx=canvas.clientWidth/canvas.width,sy=canvas.clientHeight/canvas.height;
    const bounds=[(M.a*(x-m.actualBoundingBoxLeft)+M.e)*sx,(M.d*(y-m.actualBoundingBoxAscent)+M.f)*sy,(M.a*(x+m.actualBoundingBoxRight)+M.e)*sx,(M.d*(y+m.actualBoundingBoxDescent)+M.f)*sy];
    const cssPx=Number(this.font.match(/([\d.]+)px/)?.[1])*M.d*sy;
    window.f01TextAudit.push({text,cssPx,bounds,font:this.font,color:String(this.fillStyle)});
   }
   return Reflect.apply(fill,this,[text,x,y,...args]);
  };
 });
 await page.goto(origin+'/PhysForge/?model='+model);
 await page.waitForFunction(()=>document.querySelector('[data-testid=app-shell]')?.dataset.modelId==='thermo-piston-gas-laws'&&document.querySelector('[data-testid=preset-select] option[value=pump-zero-stroke]'));
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
 const enter=async()=>{await page.getByTestId('btn-fullscreen-speech').click();await settle();};
 const exit=async()=>{await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();};
 const capture=async key=>{
  const q=await page.evaluate(()=>{
   const c=document.querySelector('[data-testid=simulation-canvas]');
   const labels=Array.from(new Map(window.f01TextAudit.map(x=>[x.text+'|'+x.bounds.join(),x])).values());
   return {w:c.clientWidth,h:c.clientHeight,labels,state:JSON.parse(c.dataset.thermoRendered)};
  });
  assert.ok(q.labels.some(x=>x.text==='P / kPa'));
  for(const v of q.labels)assert.ok(v.cssPx>=10&&v.bounds.every(Number.isFinite));
  const names=q.labels.filter(x=>/P \/ kPa|V \/ L|等容 · 卡口支持|等压 · 活塞浮起|溢出后的独立平衡|操作方向示意|操作级次 k/.test(x.text));
  const bad=names.filter(s=>s.bounds[0]<0||s.bounds[1]<0||s.bounds[2]>q.w||s.bounds[3]>q.h);
  const collisions=[];
  for(const s of names)for(const t of q.labels){
   if(t===s)continue;const a=s.bounds,b=t.bounds;
   if(a[0]+1<b[2]&&a[2]-1>b[0]&&a[1]+1<b[3]&&a[3]-1>b[1])collisions.push([s.text,t.text]);
  }
  if(process.env.F01_EXPECT_LARGER==='1'){
   const min=key.startsWith('1024')?13:key.startsWith('1920')?16:26;
   assert.ok(names.every(x=>x.cssPx>=min),JSON.stringify({key,names}));
   assert.deepEqual(bad,[],key);assert.deepEqual(collisions,[],key);
  }
  const f=key+'.png';photos[f]=digest(await page.screenshot({path:out+'/'+f}));rows[key]={...q,collisions,bad};
 };
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});
  for(const preset of ['cylinder-pin-detach','mercury-spill-conserved','pump-injection-stages']){
   await selectPreset(page,preset,true);await settle();const key=width+'-'+preset;
   await capture(key+'-bench');await enter();await capture(key+'-full');await exit();
  }
 }
 if(process.env.F01_CAPTURE_MOTION==='1'){
  await page.setViewportSize({width:1920,height:1080});
  for(const preset of ['cylinder-pin-detach','cylinder-cooling-hit-pin']){
   await selectPreset(page,preset,true);await settle();await enter();
   const a=await page.evaluate(async()=>{
    const c=document.querySelector('[data-testid=simulation-canvas]');
    const stream=c.captureStream(30),rec=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8'}),chunks=[],series=[];
    rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    const toBytes=new Promise(resolve=>{rec.onstop=async()=>resolve(Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())));});
    rec.start(125);const init=JSON.parse(c.dataset.thermoRendered);
    const end=Math.abs(init.targetTempK-init.initialTempK)/init.heatingRateKPerS+.23;
    const p=Array.from(document.querySelectorAll('[data-testid=btn-play-pause]')).find(b=>b.getBoundingClientRect().width>0);
    const start=performance.now();p.click();let previous=-1;
    for(;;){
     const d=JSON.parse(c.dataset.thermoRendered);
     if(d.t>previous){series.push({t:d.t,wallMs:performance.now()-start,phase:d.floating,T:d.temperatureK,pressure:d.pressureKPa,volume:d.volumeL});previous=d.t;}
     if(d.t>=end){p.click();break;}
     if(performance.now()-start>12000)throw Error('continuous movie timed out');
     await new Promise(requestAnimationFrame);
    }
    rec.stop();const data=await toBytes;stream.getTracks().forEach(t=>t.stop());return {data,series};
   });
   assert.ok(a.series.length>70&&new Set(a.series.map(s=>s.phase)).size===2&&a.data.length>10000);
   const bytes=Buffer.from(a.data),name=preset+'-continuous.webm';
   fs.writeFileSync(out+'/'+name,bytes);videos[preset]={name,sha256:digest(bytes),series:a.series};await exit();
  }
 }
 assert.deepEqual(pageErrors,[]);assert.deepEqual(external,[]);
}finally{
 fs.writeFileSync(out+'/report.json',JSON.stringify({source,build,browser:browser?.version(),rows,photos,videos,pageErrors,external},null,2));
 await browser?.close();await new Promise(resolve=>server.close(resolve));
}
