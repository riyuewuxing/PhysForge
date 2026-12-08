#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const target=process.argv[2];
assert.ok(target==='web'||target==='offline','usage: node scripts/audit-dot-direct-m06-light-rod-contact.mjs <web|offline>');
const offline=target==='offline';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='50aadf4805543cfa36e87633c26cbf3360feca10';
const SOURCE=(process.env.PF_M06_SOURCE_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PF_M06_PRODUCT_SHA||SOURCE).trim();
const MODEL='mech-vertical-circular';
const PRESET='light-rod-full-loop';
const CANVAS_ID=offline?'sf-canvas':'simulation-canvas';
const DATA_KEY='vertical';
const VIEWPORT={width:1440,height:900};
const G=9.8,MASS=1,V0=7.6,START_RADIUS=1.4,TARGET_RADIUS=1.2;
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m06-light-rod-contact',target);
const SHA256=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/mech-vertical-circular/plugin.ts','942b97bf27a4b5640210c0b446fc88b91b8a37bf'],
  ['simulations/mech-vertical-circular/engine.ts','7867cd943d918e2ac73e66d44a8ab4ebdda74446'],
  ['simulations/mech-vertical-circular/diagram.ts','cf5bbc79350a216ca35e1958f6d9158137efafdc'],
  ['simulations/mech-vertical-circular/presets.ts','cdf318b92fea51a01bf1d5ff166b14f9c1fe1399'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730'],
  ['apps/web/src/components/SimulationStage.tsx','0cfa832339b32077386b0557726d98ce0d031bff'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','2469c2b1247224906b1b499d477a8b72b74f94ea'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report={
  schema:'physforge.dot-direct.m06-light-rod-full-loop.v1',
  sourceBase:BASE,source:SOURCE,productUnderTest:PRODUCT,target,model:MODEL,preset:PRESET,viewport:VIEWPORT,
  scope:'One missing benign classroom M06 stock only: light-rod-full-loop. Use the real visible track-layer radius handle to change R=1.4 m to 1.2 m before motion, then use actual single-step controls only until the rendered circular state enters the upper arc. Compare the signed inward radial constraint force and energy against an independent ideal-rod oracle. The bilateral rod must remain constrained while the required radial force becomes negative (compression); no single-sided release or free-flight mode is used. This is not a trajectory optimization or a whole-model acceptance test.',
  sourcePins:[],
  reusedEvidence:{
    run48169898206:{artifact:16222211665,receipt:'docs/final-parallel/direct-manipulation-dot/RECEIPT_R404_M06_AND_O01_FILE_CAMERA.md',
      reused:'Paired outer-launch-release geometry/reaction evidence. The outer-dome radius/release interaction is not replayed.'},
    run48018541624:{reused:'Existing smooth-dome-derail mass/normal-reaction evidence; no dome mode or handle was replayed.'}
  },
  setupEvents:[],pointerEvents:[],stepRows:[],screenshots:[],pageErrors:[],externalRequests:[],requestFailures:[],
  status:'HOLD',
  notRun:['physical touchscreen hardware','inner-loop-subcritical','inner-loop-critical','inner-loop-side-turn','remaining M06 parameter/mode gates','formal whole-model acceptance']
};
assert.match(SOURCE,/^[0-9a-f]{40}$/,'source must be the exact 40-character Git commit SHA');
assert.match(PRODUCT,/^[0-9a-f]{40}$/,'product must be the exact 40-character Git commit SHA');
fs.mkdirSync(OUT,{recursive:true});
function git(args){return execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).trim();}
for(const [file,expected] of PINS){
  const baseBlob=git(['rev-parse',BASE+':'+file]);
  const workingBlob=git(['hash-object',file]);
  assert.equal(baseBlob,expected,'R470 baseline changed or wrong: '+file);
  // Reviewed R471 export change only affects the mech-free-sandbox/B4 font path.
  // The R481 standalone patch is gated to passive E04 and elastic B4 and does not enroll M06.
  const scopedHostPin={'apps/singlefile-exporter/export.mjs':'0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
    'apps/singlefile-exporter/src/SingleFileApp.tsx':'8c732e1e4a3e3b9545fde8d1b85a3a4ca5a06e00'};
  const workingExpected=scopedHostPin[file]??expected;
  assert.equal(workingBlob,workingExpected,'M06 candidate dependencies changed since reviewed exact pin: '+file);
  report.sourcePins.push({file,baselineBlob:baseBlob,blob:workingBlob});
}
assert.ok(fs.existsSync(path.join(ROOT,'apps/web/dist/index.html')),'exact public Web dist build required');
report.provenance={branch:git(['branch','--show-current']),head:git(['rev-parse','HEAD']),source:SOURCE,sourceBase:BASE,productUnderTest:PRODUCT};

let site=null,browser=null,context=null,page=null;
const sliderId=key=>(offline?'sf-param-':'param-slider-')+key;
const slider=key=>page.getByTestId(sliderId(key));
const close=(name,actual,expected,tol=1e-7)=>{
  assert.ok(Number.isFinite(Number(actual)),name+' is not finite: '+actual);
  assert.ok(Math.abs(Number(actual)-Number(expected))<=tol,name+' mismatch: actual '+actual+', expected '+expected+', tolerance '+tol);
};
async function read(){
  return page.getByTestId(CANVAS_ID).evaluate((c,key)=>({
    rendered:JSON.parse(c.dataset[key+'Rendered']||'null'),
    viewport:JSON.parse(c.dataset[key+'Viewport']||'null'),
    rect:c.getBoundingClientRect().toJSON()
  }),DATA_KEY);
}
async function waitInitial(){
  await page.waitForFunction(({canvasId,key})=>{
    const c=document.querySelector('[data-testid="'+canvasId+'"]');
    if(!c?.dataset[key+'Rendered']||!c.dataset[key+'Viewport'])return false;
    try{const d=JSON.parse(c.dataset[key+'Rendered']);return d.t===0;}
    catch{return false;}
  },{canvasId:CANVAS_ID,key:DATA_KEY},{timeout:12000});
  return read();
}
async function capture(name){
  const file=name+'-'+target+'.png',bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  const record={file,bytes:bytes.length,sha256:SHA256(bytes)};
  report.screenshots.push(record);return record;
}
function signature(d){
  const keys=['t','mode','x','y','speed','normalForceN','energy','thetaDeg','vx','vy','derailed','derailTime','derailAngleDeg','kineticEnergy','potentialEnergy'];
  return Object.fromEntries(keys.map(k=>[k,d[k]??null]));
}
function viewportPoint(state,world){
  const v=state.viewport,r=state.rect;
  assert.ok(v&&Number.isFinite(v.scale)&&v.scale>0,'missing current painted M06 viewport');
  assert.ok(r&&r.width>0&&r.height>0,'canvas has no measured browser rect');
  const ppu=.24*Math.min(v.width,v.height)*v.scale;
  const point={x:r.x+(.45*v.width+v.offsetX+world[0]*ppu)*r.width/v.width,
    y:r.y+(.5*v.height+v.offsetY-world[1]*ppu)*r.height/v.height};
  assert.ok(point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom,
    'direct radius handle maps outside visible canvas: '+JSON.stringify(point));
  return point;
}
function expectedEnergyAtY(y,radius){
  return {speed2:V0*V0-2*G*(y+radius),energy:.5*MASS*V0*V0-MASS*G*radius};
}
function radialOracle(d,radius){
  const speed2=d.vx*d.vx+d.vy*d.vy;
  return MASS*(speed2/radius-G*d.y/radius);
}
async function setup(){
  let file=null;
  if(offline){
    const input=(process.env.PF_M06_FILE_HTML||'').trim();
    assert.ok(input,'set PF_M06_FILE_HTML to the exact exported standalone M06 light-rod-full-loop HTML');
    file=path.resolve(input);
    assert.ok(fs.existsSync(file),'standalone M06 fixture missing: '+file);
    const bytes=fs.readFileSync(file);
    report.offlineHtml={file,bytes:bytes.length,sha256:SHA256(bytes)};
    await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'file-origin fixture is not exact M06');
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    assert.equal(await preset.count(),1,'exact light-rod-full-loop preset missing from file fixture');
    if(await preset.getAttribute('aria-pressed')!=='true')await preset.click();
    report.setupEvents.push({kind:'exact-disconnected-authored-stock',preset:PRESET,fileSha256:report.offlineHtml.sha256});
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:12000});
    await page.getByTestId('preset-select').selectOption(PRESET);
    report.setupEvents.push({kind:'authored-Web-stock',preset:PRESET});
  }
  const canvas=page.getByTestId(CANVAS_ID);
  await canvas.waitFor({state:'visible'});
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  }else{
    const summary=page.locator('summary').filter({hasText:'更多参数与图层'});
    assert.equal(await summary.count(),1,'Web extra parameter disclosure absent or ambiguous');
    const details=page.locator('details').filter({has:summary});
    assert.equal(await details.count(),1,'Web extra parameter disclosure parent missing');
    if(!await details.evaluate(e=>e.open))await summary.click();
  }
  const state=await waitInitial(),d=state.rendered;
  assert.equal(d.mode,'light-rod','wrong discrete track constraint');
  for(const [key,value] of [['mass',MASS],['radius',START_RADIUS],['vLaunch',V0]])
    close('authored preset '+key,Number(await slider(key).inputValue()),value);
  close('authored bottom x',d.x,0);
  close('authored bottom y',d.y,-START_RADIUS);
  close('authored initial speed',d.speed,V0);
  assert.equal(Number(d.derailed),0,'bilateral rod stock must start constrained');
  return {state,file};
}
async function dragRadius(before){
  const start=viewportPoint(before,[START_RADIUS,0]),end=viewportPoint(before,[TARGET_RADIUS,0]);
  const hit=await page.evaluate(({x,y,id})=>{
    const target=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    return {pointIsActualCanvas:target===canvas,tag:target?.tagName||null,testid:target?.getAttribute('data-testid')||null};
  },{x:start.x,y:start.y,id:CANVAS_ID});
  assert.equal(hit.pointIsActualCanvas,true,'native track-radius point is blocked: '+JSON.stringify(hit));
  const traceStart=await page.evaluate(()=>window.__m06PointerEvents.length);
  await page.mouse.move(start.x,start.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
    CANVAS_ID,{timeout:8000});
  await page.mouse.down();
  try{await page.mouse.move(end.x,end.y,{steps:12});}
  finally{await page.mouse.up();}
  await page.waitForFunction(({id,want})=>Math.abs(Number(document.querySelector('[data-testid="'+id+'"]')?.value)-want)<1e-8,
    {id:sliderId('radius'),want:TARGET_RADIUS},{timeout:10000});
  const events=await page.evaluate(i=>window.__m06PointerEvents.slice(i),traceStart);
  for(const type of ['pointerdown','pointermove','pointerup'])
    assert.ok(events.some(e=>e.type===type&&e.isTrusted),'radius handle lacks actual trusted '+type);
  assert.ok(events.every(e=>e.isTrusted),'untrusted pointer event appeared in radius-handle trace');
  assert.ok(events.every(e=>e.pointerType==='mouse'),'radius drag did not use actual browser mouse input');
  assert.equal(new Set(events.map(e=>e.pointerId)).size,1,'radius drag changed pointer identity');
  const d=(await waitInitial()).rendered;
  assert.equal(d.mode,'light-rod');
  close('direct radius readback',Number(await slider('radius').inputValue()),TARGET_RADIUS);
  for(const [key,value] of [['mass',MASS],['vLaunch',V0]])
    close('preserved input '+key,Number(await slider(key).inputValue()),value);
  close('direct edited initial x',d.x,0);
  close('direct edited initial y',d.y,-TARGET_RADIUS);
  close('direct edited initial vx',d.vx,V0);
  close('direct edited initial vy',d.vy,0);
  const expectedN=MASS*(V0*V0/TARGET_RADIUS+G);
  close('independent bottom inward rod force',d.normalForceN,expectedN,2e-5);
  close('direct edited initial energy',d.energy,.5*MASS*V0*V0-MASS*G*TARGET_RADIUS,2e-5);
  assert.equal(Number(d.derailed),0,'light-rod contact may not release');
  const image=await capture('after-native-radius-edit');
  return {start,end,hit,events,cursor:'pointer',actual:signature(d),
    oracle:{radiusM:TARGET_RADIUS,massKg:MASS,v0Mps:V0,bottomInwardRodForceN:expectedN,
      initialEnergyJ:.5*MASS*V0*V0-MASS*G*TARGET_RADIUS,
      law:'F_r=m(v^2/R-g cos(theta)); at the bottom cos(theta)=-1, so F_r=m(v0^2/R+g).'},
    screenshot:image};
}
async function oneNativeStep(previousT){
  const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  assert.equal(await step.count(),1,'authentic one-step control absent or ambiguous');
  const index=await page.evaluate(()=>window.__m06ControlEvents.length);
  await step.click();
  const events=await page.evaluate(i=>window.__m06ControlEvents.slice(i),index);
  assert.ok(events.some(e=>e.isTrusted&&(e.id==='btn-step'||e.label.includes('单步'))),
    'step was not an actual trusted UI click');
  await page.waitForFunction(({id,key,previous})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    try{return Number(JSON.parse(c?.dataset[key+'Rendered']||'{}').t)>previous;}
    catch{return false;}
  },{id:CANVAS_ID,key:DATA_KEY,previous:previousT},{timeout:8000});
  const state=await read(),d=state.rendered,dt=Number(d.t)-previousT;
  assert.ok(dt>0&&dt<=.1,'one actual step is outside the short fixed-step range: '+dt);
  assert.equal(d.mode,'light-rod','track topology changed during one-step sequence');
  assert.equal(Number(d.derailed),0,'bilateral light rod unexpectedly entered released mode');
  const radius=Number(await slider('radius').inputValue());
  close('radius input remains fixed while advancing',radius,TARGET_RADIUS);
  const physicalRadius=Math.hypot(d.x,d.y);
  close('rendered circular constraint radius',physicalRadius,TARGET_RADIUS,2e-5);
  const expected=expectedEnergyAtY(d.y,TARGET_RADIUS);
  close('independent energy-derived speed squared',d.vx*d.vx+d.vy*d.vy,expected.speed2,3e-4);
  close('independent conserved mechanical energy',d.energy,expected.energy,3e-4);
  const force=radialOracle(d,TARGET_RADIUS);
  close('signed radial rod force oracle',d.normalForceN,force,3e-4);
  assert.ok(Number.isFinite(force),'radial rod force is non-finite');
  const row={t:d.t,dt,angleDeg:d.thetaDeg,x:d.x,y:d.y,vx:d.vx,vy:d.vy,speed:d.speed,
    renderedRodForceN:d.normalForceN,independentRodForceN:force,energyJ:d.energy,
    derailed:d.derailed,buttonEvents:events};
  report.stepRows.push(row);
  return state;
}
async function reachUpperRodCompression(){
  let state=await read(),d=state.rendered;
  const samples=[];
  for(let i=0;i<120;i++){
    if(Number(d.thetaDeg)<12&&Number(d.normalForceN)<-.3){
      const image=await capture('upper-arc-compressive-contact');
      const expected=expectedEnergyAtY(d.y,TARGET_RADIUS);
      const force=MASS*(expected.speed2/TARGET_RADIUS-G*d.y/TARGET_RADIUS);
      assert.ok(expected.speed2>0,'upper-arc ideal rod must retain positive speed');
      assert.ok(force<-.3,'independent top-arc force is not safely compressive: '+force);
      close('measured upper-arc force vs independent energy oracle',d.normalForceN,force,5e-4);
      close('upper-arc energy',d.energy,expected.energy,5e-4);
      return {stepCount:samples.length,actual:signature(d),oracle:{angleDeg:d.thetaDeg,speedSquared:expected.speed2,
        signedInwardForceN:force,energyJ:expected.energy,law:'v^2=v0^2-2g(y+R); F_r=m(v^2/R-g y/R).',
        fullLoopCondition:{v0Squared:V0*V0,threshold4gR:4*G*TARGET_RADIUS,strictlyAbove:V0*V0>4*G*TARGET_RADIUS,
          idealTopSpeedSquared:V0*V0-4*G*TARGET_RADIUS,idealTopForceN:MASS*((V0*V0-4*G*TARGET_RADIUS)/TARGET_RADIUS-G)}},
        screenshots:[image]};
    }
    const previous=Number(d.t);
    state=await oneNativeStep(previous);d=state.rendered;samples.push(Number(d.t));
    assert.ok(Number(d.t)<3,'upper-arc contact not reached within a bounded classroom step sequence');
  }
  throw new Error('did not observe the authored light-rod stock in its upper compressive-contact arc');
}
async function resetAndRestore(){
  const reset=offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
  assert.equal(await reset.count(),1,'authentic reset control absent or ambiguous');
  const index=await page.evaluate(()=>window.__m06ControlEvents.length);
  await reset.click();
  const events=await page.evaluate(i=>window.__m06ControlEvents.slice(i),index);
  assert.ok(events.some(e=>e.isTrusted&&(e.id==='btn-reset'||e.label.includes('复位'))),
    'reset was not an actual trusted UI click');
  const resetState=await waitInitial(),d=resetState.rendered;
  assert.equal(d.mode,'light-rod');
  close('reset keeps directly edited radius',Number(await slider('radius').inputValue()),TARGET_RADIUS);
  close('reset bottom reaction',d.normalForceN,MASS*(V0*V0/TARGET_RADIUS+G),2e-5);
  assert.equal(Number(d.derailed),0);
  const image=await capture('after-reset-edited-stock');
  if(offline){
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    assert.equal(await preset.count(),1,'authored preset cannot be reselected after reset');
    await preset.click();
  }else{
    await page.getByTestId('preset-select').selectOption(PRESET);
  }
  const authored=await waitInitial(),a=authored.rendered;
  close('authored radius restored by preset selection',Number(await slider('radius').inputValue()),START_RADIUS);
  close('authored speed restored by preset selection',Number(await slider('vLaunch').inputValue()),V0);
  close('restored authored bottom position',a.y,-START_RADIUS);
  assert.equal(a.mode,'light-rod');
  return {events,editedReset:signature(d),presetReselection:signature(a),screenshot:image};
}
async function run(){
  let file=null;
  if(offline){
    file=(process.env.PF_M06_FILE_HTML||'').trim();
    assert.ok(file,'PF_M06_FILE_HTML must point to the exact exported standalone M06 stock');
    file=path.resolve(file);
    assert.ok(fs.existsSync(file),'exact disconnected M06 fixture missing: '+file);
  }
  browser=await launchBrowser();
  if(!offline)site=await startDistServer();
  context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  page=await context.newPage();page.setDefaultTimeout(12000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__m06PointerEvents',{value:[],writable:false,configurable:false});
    Object.defineProperty(window,'__m06ControlEvents',{value:[],writable:false,configurable:false});
    document.addEventListener('pointerdown',recordPointer,true);
    document.addEventListener('pointermove',recordPointer,true);
    document.addEventListener('pointerup',recordPointer,true);
    document.addEventListener('pointercancel',recordPointer,true);
    function recordPointer(e){
      const el=e.target;
      if(!(el instanceof Element)||!el.closest('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]'))return;
      window.__m06PointerEvents.push({type:e.type,isTrusted:e.isTrusted,pointerId:e.pointerId,
        pointerType:e.pointerType,x:e.clientX,y:e.clientY,time:e.timeStamp});
    }
    document.addEventListener('click',e=>{
      const b=e.target instanceof Element?e.target.closest('button'):null;
      if(!b)return;
      const id=b.getAttribute('data-testid')||'',label=(b.innerText||b.textContent||'').trim();
      if(id==='btn-step'||id==='btn-reset'||label.includes('单步')||label.includes('复位'))
        window.__m06ControlEvents.push({type:'click',id,label,isTrusted:e.isTrusted,time:e.timeStamp});
    },true);
  });
  page.on('pageerror',e=>report.pageErrors.push(String(e.message||e)));
  page.on('request',r=>{
    if(!/^https?:/.test(r.url()))return;
    const origin=new URL(r.url()).origin;
    if(offline||!site||origin!==site.origin)report.externalRequests.push(r.url());
  });
  page.on('requestfailed',r=>report.requestFailures.push({url:r.url(),error:r.failure()?.errorText||null}));
  const session=await setup();
  if(offline)report.offlineHtml={...report.offlineHtml,path:file};
  await capture('authored-stock-before-edit');
  const direct=await dragRadius(session.state);
  const upper=await reachUpperRodCompression();
  const restored=await resetAndRestore();
  assert.deepEqual(report.externalRequests,[],'unexpected external requests');
  assert.deepEqual(report.pageErrors,[],'page errors during scoped run');
  assert.deepEqual(report.requestFailures,[],'request failures during scoped run');
  report.rows=[{host:target,status:'PASS_SCOPED',preset:PRESET,direct,upper,restored}];
  report.status='PASS_SCOPED';
}
try{
  await run();
}catch(error){
  report.status='HOLD';report.error=String(error.stack||error);
  report.rows=[{host:target,status:'HOLD',error:String(error.message||error)}];
  console.error(error);
  process.exitCode=1;
}finally{
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
}
console.log(JSON.stringify({status:report.status,target,source:SOURCE,productUnderTest:PRODUCT,
  steps:report.stepRows.length,upperArc:report.rows?.[0]?.upper?.actual||null,
  screenshots:report.screenshots.map(x=>({file:x.file,sha256:x.sha256})),error:report.error||null}));
