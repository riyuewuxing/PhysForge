#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const ROOT=process.cwd(),BASE='a98484001eb988c4442e4bc24ff03aa6e9bdf93a';
const MODEL='mech-spring-separation',PRESET='horizontal-natural-length-sep';
const OUT=path.join(ROOT,'artifacts/dot-direct-m08-horizontal-release');
const HTML=path.join(OUT,PRESET+'.html'),HTML_REL=path.relative(ROOT,HTML).replace(/\\/g,'/');
const HOSTS=[
  {id:'web',canvas:'[data-testid="simulation-canvas"]',prefix:'param-slider-',preset:'web'},
  {id:'file',canvas:'[data-testid="sf-canvas"]',prefix:'sf-param-',preset:'file'}
];
const PINS=[
  ['simulations/mech-spring-separation/plugin.ts','dce6a200693178573f154d325f4333cd995d2066'],
  ['simulations/mech-spring-separation/engine.ts','fde1fa39b9b0813e693f34c1a458f575975b87ae'],
  ['simulations/mech-spring-separation/diagram.ts','ce32a3fcd70cf1c3603e84e13fe31d4156969889'],
  ['simulations/mech-spring-separation/presets.ts','f2f14ccf9fcbf4974bf932be92dbef5db16cfdfd'],
  ['apps/web/src/components/SimulationStage.tsx','68bea6da8b3f2d057669c403e667625234c9aeff'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','a57f7e5b3e1762ed8d66df25ca39276a01783fa3'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832']
];
const sha=b=>createHash('sha256').update(b).digest('hex');
const report={status:'HOLD',source:(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim(),
  base:BASE,model:MODEL,preset:PRESET,scope:'one authored benign horizontal spring-release stock; Web + disconnected single-file; candidate only',
  pins:[],offlineFixture:null,externalRequestsBlocked:[],cases:[],errors:[]};
fs.mkdirSync(OUT,{recursive:true});
const close=(actual,expected,tol,label)=>{
  assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol,
    label+': expected '+expected+', got '+actual+', tolerance '+tol);
};
const finite=(n,label)=>assert.ok(Number.isFinite(n),label+' is not finite: '+n);
function verifyPins(){
  execFileSync('git',['merge-base','--is-ancestor',BASE,report.source],{cwd:ROOT,stdio:'ignore'});
  report.pins=PINS.map(([file,expected])=>{
    const actual=execFileSync('git',['rev-parse',report.source+':'+file],{cwd:ROOT,encoding:'utf8'}).trim();
    assert.equal(actual,expected,'pinned source changed: '+file);
    return {path:file,blob:actual};
  });
}
const settle=page=>page.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<5;i++)await new Promise(requestAnimationFrame);});
const canvasState=async(page,host)=>page.evaluate(({canvasSel,prefix,host,preset})=>{
  const c=document.querySelector(canvasSel);if(!(c instanceof HTMLCanvasElement))return null;
  const box=c.getBoundingClientRect(),s=JSON.parse(c.dataset.springRendered||'null'),v=JSON.parse(c.dataset.springViewport||'null');
  const value=k=>{const e=document.querySelector('[data-testid="'+prefix+k+'"]');return e instanceof HTMLInputElement?Number(e.value):null;};
  const selected=host==='web'?document.querySelector('[data-testid="preset-select"]')?.value??null:
    document.querySelector('[data-testid="sf-preset-list"] [data-preset-id="'+preset+'"]')?.getAttribute('aria-pressed')??null;
  return {s,v,box:{left:box.left,top:box.top,right:box.right,bottom:box.bottom,width:box.width,height:box.height},
    cursor:getComputedStyle(c).cursor,inputs:Object.fromEntries(['mass1','mass2','springK','inclineDeg','initialComp','externalForce'].map(k=>[k,value(k)])),
    selectedPreset:selected};
},{canvasSel:host.canvas,prefix:host.prefix,host:host.id,preset:PRESET});
const toClient=async(page,host,wx,wy)=>page.evaluate(({canvasSel,wx,wy})=>{
  const c=document.querySelector(canvasSel);if(!(c instanceof HTMLCanvasElement))throw new Error('canvas missing');
  const r=c.getBoundingClientRect(),v=JSON.parse(c.dataset.springViewport||'null');
  if(!v||!Number.isFinite(v.scale))throw new Error('springViewport missing');
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  const sx=.45*v.width+v.offsetX+wx*ppm,sy=.5*v.height+v.offsetY-wy*ppm;
  return {x:r.left+sx*r.width/v.width,y:r.top+sy*r.height/v.height,localX:sx,localY:sy,viewport:v,
    rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom}};
},{canvasSel:host.canvas,wx,wy});
const pointerHit=async(page,host,pt)=>page.evaluate(({canvasSel,x,y})=>{
  const c=document.querySelector(canvasSel),hit=document.elementFromPoint(x,y);
  return {isCanvas:hit===c,hitTag:hit?.tagName??null,cursor:getComputedStyle(c).cursor,
    inside:x>=c.getBoundingClientRect().left&&x<=c.getBoundingClientRect().right&&y>=c.getBoundingClientRect().top&&y<=c.getBoundingClientRect().bottom};
},{canvasSel:host.canvas,x:pt.x,y:pt.y});
const assertPresetAndStock=(q,where)=>{
  assert.ok(q,where+': no live canvas readback');
  assert.ok(q.s&&q.v,where+': missing model readback');
  if(where==='web')assert.equal(q.selectedPreset,PRESET,where+': wrong authored preset');
  else assert.equal(q.selectedPreset,'true',where+': exported authored preset not selected');
  for(const [k,v] of Object.entries({mass1:1,mass2:2,springK:30,inclineDeg:0,initialComp:1,externalForce:0}))close(q.inputs[k],v,1e-9,where+' authored '+k);
  close(q.s.t,0,1e-10,where+' stock time');
  close(q.s.inclineDeg,0,1e-12,where+' rendered incline');
  close(q.s.initialComp,1,1e-12,where+' rendered compression');
  close(q.s.externalForce,0,1e-12,where+' rendered external force');
  close(q.s.s1,-1,1e-10,where+' block-1 initial coordinate');
  close(q.s.s2,-1,1e-10,where+' block-2 initial coordinate');
  close(q.s.normalForceN,20,1e-8,where+' authored initial contact force');
  close(q.s.energy,15,1e-8,where+' authored initial energy');
  close(q.s.energyResidual,0,1e-8,where+' authored initial energy residual');
  assert.equal(q.s.separated,0,where+': stock must start in actual contact');
};
const assertRestState=(q,x,where)=>{
  close(q.s.t,0,1e-10,where+' edit state time');
  close(q.s.initialComp,x,1e-9,where+' rendered initialComp');
  close(q.inputs.initialComp,x,1e-9,where+' native parameter readback');
  close(q.s.inclineDeg,0,1e-12,where+' incline preserved');
  close(q.s.externalForce,0,1e-12,where+' external force preserved');
  close(q.s.s1,-x,1e-8,where+' block-1 geometry');
  close(q.s.s2,-x,1e-8,where+' block-2 geometry');
  close(q.s.v1,0,1e-8,where+' block-1 velocity');
  close(q.s.v2,0,1e-8,where+' block-2 velocity');
  close(q.s.normalForceN,20*x,1e-7,where+' one-sided contact force');
  close(q.s.a1,10*x,1e-7,where+' shared acceleration a1');
  close(q.s.a2,10*x,1e-7,where+' shared acceleration a2');
  close(q.s.kineticEnergy,0,1e-8,where+' initial kinetic energy');
  close(q.s.springEnergy,15*x*x,1e-7,where+' spring energy');
  close(q.s.energy,15*x*x,1e-7,where+' total mechanical energy');
  close(q.s.energyResidual,0,1e-7,where+' energy residual');
  assert.equal(q.s.separated,0,where+': must remain in contact before release');
};
let screenshotSequence=0;
const screenshot=async(page,name)=>{
  const b=await page.screenshot({animations:'disabled'});
  const file=String(++screenshotSequence).padStart(3,'0')+'-'+name+'.png';fs.writeFileSync(path.join(OUT,file),b);
  return {file,sha256:sha(b)};
};
async function attachPointerTrace(page,host){
  await page.evaluate(sel=>{
    window.__m08PointerEvents=[];
    const c=document.querySelector(sel);if(!c)throw new Error('canvas missing for pointer trace');
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture']){
      c.addEventListener(type,e=>window.__m08PointerEvents.push({type:e.type,isTrusted:e.isTrusted,targetIsCanvas:e.target===c,
        pointerId:e.pointerId,pointerType:e.pointerType,button:e.button,buttons:e.buttons,clientX:e.clientX,clientY:e.clientY,
        captured:c.hasPointerCapture(e.pointerId)}),true);
    }
  },host.canvas);
}
async function nativeCompressionDrag(page,host,hostReport,target){
  const before=await canvasState(page,host);
  assertRestState(before,Number(before.s.initialComp),'before '+host.id+' direct drag');
  const startWorld={x:before.s.s1-.17,y:.12},targetWorld={x:-target-.17,y:.12};
  const start=await toClient(page,host,startWorld.x,startWorld.y);
  const startHit=await pointerHit(page,host,start);
  assert.ok(startHit.inside&&startHit.isCanvas,host.id+': handle coordinate did not land on the actual canvas: '+JSON.stringify(startHit));
  await page.mouse.move(start.x,start.y,{steps:2});
  await page.waitForFunction(sel=>{const c=document.querySelector(sel);return !!c&&getComputedStyle(c).cursor==='pointer';},host.canvas,{timeout:10000});
  const hover=await pointerHit(page,host,start);
  assert.ok(hover.inside&&hover.isCanvas&&hover.cursor==='pointer',host.id+': actual hover did not identify the native compression handle: '+JSON.stringify(hover));
  const eventStart=(await page.evaluate(()=>window.__m08PointerEvents.length));
  const hoverPng=await screenshot(page,host.id+'-compression-handle-'+String(target).replace('.','-')+'-hover');
  await page.mouse.down();
  for(let i=1;i<=12;i++){
    const f=i/12,wx=startWorld.x+(targetWorld.x-startWorld.x)*f,wy=startWorld.y+(targetWorld.y-startWorld.y)*f;
    const pt=await toClient(page,host,wx,wy);
    const b=pt.rect;
    assert.ok(pt.x>b.left+2&&pt.x<b.right-2&&pt.y>b.top+2&&pt.y<b.bottom-2,host.id+': drag left actual canvas before reaching handle target');
    await page.mouse.move(pt.x,pt.y,{steps:1});
    if(i===1)await page.waitForFunction(()=>window.__m08PointerEvents.some(e=>e.type==='gotpointercapture'&&e.isTrusted),null,{timeout:10000});
    await page.waitForTimeout(16);
  }
  const finalTarget=await toClient(page,host,targetWorld.x,targetWorld.y);
  await page.mouse.move(finalTarget.x,finalTarget.y,{steps:1});
  await page.waitForFunction(({sel,target})=>{
    const c=document.querySelector(sel);if(!c?.dataset.springRendered)return false;
    const s=JSON.parse(c.dataset.springRendered),input=document.querySelector('[data-testid="'+(sel.includes('sf-canvas')?'sf-param-':'param-slider-')+'initialComp"]');
    return Math.abs(s.initialComp-target)<1e-8&&input&&Math.abs(Number(input.value)-target)<1e-8;
  },{sel:host.canvas,target},{timeout:10000});
  await page.mouse.up();
  await settle(page);
  const after=await canvasState(page,host);
  assertRestState(after,target,'after '+host.id+' direct drag to '+target);
  for(const key of ['mass1','mass2','springK','inclineDeg','externalForce'])close(after.inputs[key],before.inputs[key],1e-9,host.id+' unrelated input '+key);
  const allEvents=await page.evaluate(()=>window.__m08PointerEvents.slice());
  const events=allEvents.slice(eventStart),down=events.find(e=>e.type==='pointerdown');
  assert.ok(down&&down.isTrusted&&down.targetIsCanvas&&down.button===0,host.id+': missing real trusted pointerdown on canvas');
  const got=events.find(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerId===down.pointerId);
  const up=events.find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerId===down.pointerId);
  assert.ok(got&&got.targetIsCanvas&&got.captured,host.id+': native pointer capture not proven');
  assert.ok(up&&up.targetIsCanvas,host.id+': real pointerup on captured canvas missing');
  assert.ok(events.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerId===down.pointerId).length>=5,host.id+': insufficient real captured movement events');
  const shot=await screenshot(page,host.id+'-compression-direct-'+String(target).replace('.','-'));
  hostReport.gestures.push({from:before.s.initialComp,to:target,handleWorld:startWorld,targetWorld,
    hit:startHit,hover,events:{trustedDown:down,trustedGotCapture:got,trustedUp:up,
      trustedCapturedMoves:events.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerId===down.pointerId).length},
    before:{params:before.inputs,rendered:before.s,viewport:before.v},
    after:{params:after.inputs,rendered:after.s,viewport:after.v},
    hoverScreenshot:hoverPng,afterScreenshot:shot});
  return after;
}
async function installTrajectoryRecorder(page,host){
  await page.evaluate(sel=>{
    window.__m08Trajectory=[];
    const c=document.querySelector(sel);if(!c)throw new Error('canvas missing for trajectory record');
    const take=()=>{try{const s=JSON.parse(c.dataset.springRendered||'null');if(!s)return;
      window.__m08Trajectory.push({t:s.t,s1:s.s1,s2:s.s2,v1:s.v1,v2:s.v2,a1:s.a1,a2:s.a2,
        normalForceN:s.normalForceN,gap:s.gap,energy:s.energy,kineticEnergy:s.kineticEnergy,
        springEnergy:s.springEnergy,energyResidual:s.energyResidual,externalWork:s.externalWork,
        separated:s.separated,separationTime:s.separationTime,separationS:s.separationS,separationV:s.separationV});
      if(window.__m08Trajectory.length>1500)window.__m08Trajectory.shift();
    }catch{}};
    take();new MutationObserver(take).observe(c,{attributes:true,attributeFilter:['data-spring-rendered']});
  },host.canvas);
}
function checkIndependentPhysics(pathSamples,end,hostReport){
  const X=1.2,m1=1,m2=2,k=30,M=m1+m2,w=Math.sqrt(k/M),ts=Math.PI/(2*w),v=w*X;
  hostReport.oracle={mass1Kg:m1,mass2Kg:m2,springKNPerM:k,initialCompressionM:X,thetaDeg:0,externalForceN:0,
    omegaRadS:w,analyticReleaseTimeS:ts,analyticReleaseCoordinateM:0,analyticReleaseVelocityMS:v,
    expectedInitialSpringEnergyJ:.5*k*X*X,expectedInitialNormalForceN:m2*k*X/M};
  assert.ok(pathSamples.length>=4,hostReport.host+': no continuous rendered trajectory evidence');
  const connected=pathSamples.find(s=>s.separated===0&&s.t<ts-1e-7);
  const free=pathSamples.find(s=>s.separated===1&&s.t>=ts+.05);
  assert.ok(connected,hostReport.host+': no sampled connected phase before analytical release');
  assert.ok(free,hostReport.host+': no sampled free phase after analytical release');
  for(const s of pathSamples){
    for(const key of ['t','s1','s2','v1','v2','normalForceN','gap','energy','energyResidual','separated'])finite(s[key],hostReport.host+' trajectory '+key);
    if(s.separated===0){
      const expectedS=-X*Math.cos(w*s.t),expectedV=X*w*Math.sin(w*s.t),expectedN=m2*k*X/M*Math.cos(w*s.t);
      close(s.s1,expectedS,2e-5,hostReport.host+' connected x1(t)');
      close(s.s2,expectedS,2e-5,hostReport.host+' connected x2(t)');
      close(s.v1,expectedV,2e-5,hostReport.host+' connected v1(t)');
      close(s.v2,expectedV,2e-5,hostReport.host+' connected v2(t)');
      close(s.normalForceN,Math.max(0,expectedN),2e-5,hostReport.host+' connected contact force');
      assert.ok(s.t<=ts+2e-6,hostReport.host+': contact phase continued past release root');
    }else{
      const tau=Math.max(0,s.t-ts),w1=Math.sqrt(k/m1);
      const eS1=X/Math.sqrt(3)*Math.sin(w1*tau),eS2=v*tau,eV1=v*Math.cos(w1*tau);
      close(s.s1,eS1,3e-5,hostReport.host+' free x1(t)');
      close(s.s2,eS2,3e-5,hostReport.host+' free x2(t)');
      close(s.v1,eV1,3e-5,hostReport.host+' free v1(t)');
      close(s.v2,v,3e-5,hostReport.host+' free v2(t)');
      close(s.normalForceN,0,1e-8,hostReport.host+' free contact force');
      assert.ok(s.gap>=-1e-7,hostReport.host+': free bodies interpenetrate');
    }
    close(s.energyResidual,0,2e-6,hostReport.host+' physical energy residual');
    close(s.energy,.5*k*X*X,2e-5,hostReport.host+' total energy');
  }
  const actual=end.s;
  assert.equal(actual.separated,1,hostReport.host+': did not observe genuine release');
  close(actual.t,hostReport.pauseTimeS,1e-8,hostReport.host+' paused actual clock');
  assert.ok(actual.t>=ts+.05,hostReport.host+': did not observe free phase after release');
  close(actual.separationTime,ts,2e-8,hostReport.host+' exact separation event time');
  close(actual.separationS,0,2e-8,hostReport.host+' exact natural-length release position');
  close(actual.separationV,v,2e-7,hostReport.host+' exact release speed');
  close(actual.normalForceN,0,1e-8,hostReport.host+' post-release contact force');
  assert.ok(actual.gap>0,hostReport.host+': free gap did not open after release');
  close(actual.externalWork,0,1e-9,hostReport.host+' zero external work');
  close(actual.energy,.5*k*X*X,2e-5,hostReport.host+' post-release mechanical energy');
  close(actual.energyResidual,0,2e-6,hostReport.host+' post-release energy residual');
  close(actual.s1,X/Math.sqrt(3)*Math.sin(Math.sqrt(k/m1)*(actual.t-ts)),3e-5,hostReport.host+' independently predicted free x1');
  close(actual.s2,v*(actual.t-ts),3e-5,hostReport.host+' independently predicted free x2');
  close(actual.v1,v*Math.cos(Math.sqrt(k/m1)*(actual.t-ts)),3e-5,hostReport.host+' independently predicted free v1');
  close(actual.v2,v,3e-5,hostReport.host+' independently predicted free v2');
  hostReport.trajectory={sampleCount:pathSamples.length,first:pathSamples[0],last:pathSamples[pathSamples.length-1],
    connectedSample:connected,freeSample:free,postReleaseReadback:actual,energyResidualMaxJ:Math.max(...pathSamples.map(s=>Math.abs(s.energyResidual)))};
}
async function runHost(browser,host,origin,htmlUrl){
  const cr={host:host.id,status:'HOLD',errors:[],blockedExternalRequests:[],screenshots:[],gestures:[]};
  const context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',deviceScaleFactor:1,serviceWorkers:'block'});
  await context.route('https://**/*',async route=>{cr.blockedExternalRequests.push(route.request().url());return route.abort();});
  await context.route('http://**/*',async route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.abort();}
    if(origin&&u.origin===origin)return route.continue();
    cr.blockedExternalRequests.push(route.request().url());return route.abort();
  });
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>cr.errors.push(e.message));
  page.on('request',r=>{try{const u=new URL(r.url());if((u.protocol==='http:'||u.protocol==='https:')&&(!origin||u.origin!==origin)&&!cr.blockedExternalRequests.includes(r.url()))cr.blockedExternalRequests.push(r.url());}catch{}});
  try{
    const target=host.id==='web'?origin+'/PhysForge/?model='+MODEL:htmlUrl;
    await page.goto(target,{waitUntil:'load'});
    await page.waitForFunction(({sel})=>{const c=document.querySelector(sel);return !!c?.dataset.springRendered&&!!c?.dataset.springViewport;},{sel:host.canvas},{timeout:20000});
    if(host.id==='web')await page.getByTestId('preset-select').selectOption(PRESET);
    await settle(page);
    const base=await canvasState(page,host);assertPresetAndStock(base,host.id);
    cr.initialScreenshot=await screenshot(page,host.id+'-authored-stock-t0');
    await attachPointerTrace(page,host);
    const first=await nativeCompressionDrag(page,host,cr,1.2);
    const returned=await nativeCompressionDrag(page,host,cr,1.0);
    const finalEdit=await nativeCompressionDrag(page,host,cr,1.2);
    assertRestState(first,1.2,host.id+' first edit');
    assertRestState(returned,1.0,host.id+' reversible return');
    assertRestState(finalEdit,1.2,host.id+' final physics edit');
    cr.reversible={authoredM:1,editM:1.2,returnM:returned.s.initialComp,finalM:finalEdit.s.initialComp,
      untouchedInputs:['mass1','mass2','springK','inclineDeg','externalForce']};
    await installTrajectoryRecorder(page,host);
    const play=page.getByTestId(host.id==='web'?'btn-play-pause':'sf-play-pause');
    const threshold=Math.PI/(2*Math.sqrt(10))+.08;
    await play.click();
    await page.waitForFunction(({sel,threshold})=>{const c=document.querySelector(sel);if(!c?.dataset.springRendered)return false;
      const s=JSON.parse(c.dataset.springRendered);return s.separated===1&&s.t>=threshold;
    },{sel:host.canvas,threshold},{timeout:20000});
    await page.waitForTimeout(40);await play.click();await settle(page);
    const end=await canvasState(page,host);cr.pauseTimeS=end.s.t;
    const pathSamples=await page.evaluate(()=>window.__m08Trajectory.slice());
    checkIndependentPhysics(pathSamples,end,cr);
    cr.physicsScreenshot=await screenshot(page,host.id+'-natural-length-release-'+cr.pauseTimeS.toFixed(3));
    cr.errors=cr.errors.map(String);
    assert.deepEqual(cr.errors,[],host.id+': page errors during scoped direct test');
    assert.deepEqual(cr.blockedExternalRequests,[],host.id+': network request was attempted in disconnected/local scope');
    cr.status='PASS_SCOPED';
  }catch(e){
    cr.error=String(e?.stack??e);cr.status='HOLD';
    try{cr.failureScreenshot=await screenshot(page,host.id+'-stopped-hold')}catch{}
  }finally{await context.close();}
  return cr;
}
let browser,server;
try{
  verifyPins();
  let fileHtmlUrl=null;
  try{
    execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),'--model',MODEL,'--preset',PRESET,'--out',HTML],{cwd:ROOT,stdio:'inherit'});
    const bytes=fs.readFileSync(HTML);report.offlineFixture={path:HTML_REL,sha256:sha(bytes),bytes:bytes.length,model:MODEL,preset:PRESET,source:report.source};
    fileHtmlUrl=pathToFileURL(HTML).href;
  }catch(e){report.offlineExportError=String(e?.stack??e);}
  const site=await startDistServer();server=site.server;
  browser=await launchBrowser();
  report.webOrigin=site.origin;
  for(const host of HOSTS){
    const c=await runHost(browser,host,site.origin,fileHtmlUrl);
    report.cases.push(c);
  }
  const allPass=report.cases.length===HOSTS.length&&report.cases.every(c=>c.status==='PASS_SCOPED');
  if(allPass&&report.offlineFixture){report.status='PASS_SCOPED_CANDIDATE';}
  else{process.exitCode=1;}
}catch(e){report.error=String(e?.stack??e);process.exitCode=1;}
finally{
  await browser?.close();if(server)await new Promise(r=>server.close(r));
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,source:report.source,offlineFixture:report.offlineFixture,
    cases:report.cases.map(c=>({host:c.host,status:c.status,error:c.error,events:c.gestures?.length,blockedExternalRequests:c.blockedExternalRequests?.length})),
    error:report.error}));
}
