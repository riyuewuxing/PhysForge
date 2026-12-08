#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const target=process.argv[2];
assert.ok(target==='web'||target==='offline','usage: node scripts/audit-dot-direct-m07-a-dominant-radius-b.mjs <web|offline>');
const offline=target==='offline';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SOURCE_BASE='5bdc2bc6d883497dc5cec4963dd568a05591b233';
const SOURCE=(process.env.PF_M07_SOURCE_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PF_M07_PRODUCT_SHA||SOURCE).trim();
const MODEL='mech-conical-turntable';
const PRESET='turntable-a-dominant';
const CANVAS_ID=offline?'sf-canvas':'simulation-canvas';
const DATA_KEY='turntable';
const VIEWPORT={width:1440,height:900};
const G=9.8,OMEGA=1.72,MASS_A=5,MASS_B=.5,RADIUS_A=1.2,RADIUS_B_START=1.5,RADIUS_B_TARGET=2.2,MU=.3;
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m07-a-dominant-radius-b',target);
const SHA256=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/mech-conical-turntable/plugin.ts','d7fcabfc4be4132660e06b0ee970d175da068ea2'],
  ['simulations/mech-conical-turntable/engine.ts','ad3ee9ea7f677aa238abfbea9b375034755ae83f'],
  ['simulations/mech-conical-turntable/diagram.ts','16f4f85fc5f2b0512869bec4e14b3bdec81d7db7'],
  ['simulations/mech-conical-turntable/presets.ts','b36fb867aca047ac2641040b9cf430d0a16a912d'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1','9b0a6ba349bfae3189a00fd85a12ae50b31bb763'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f','a57f7e5b3e1762ed8d66df25ca39276a01783fa3'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report={
  schema:'physforge.dot-direct.m07-a-dominant-radius-b.v1',
  sourceBase:SOURCE_BASE,source:SOURCE,productUnderTest:PRODUCT,target,model:MODEL,preset:PRESET,viewport:VIEWPORT,
  scope:'One missing benign M07 stock only: turntable-a-dominant. At the true initial state, drag the actual construction-layer radius-B handle 1.5→2.2 m using trusted browser mouse input on Web and a disconnected file:// export. Independently check signed inward static friction and rope tension against the two-body radial force balance and Coulomb limits before/after; take one real single step to verify the co-rotating geometry and initial-only handle lock; reset and verify the edited radius. This is a scoped candidate only, not full M07 qualification.',
  sourcePins:[],
  reusedEvidence:{
    receiptR39R40:{blob:'0474e6e32fde6346e39d57e1d33f5d930d9f06a2',run:48022858306,artifact:16150940948,source:'69ebe1fd6cbd9fd84a6a52328e6692cbf6ba8f51',archiveSha256:'e92c5c1f4e8563dd40b82a75d6887da7ea302341a58d1793414f8359a93c4528',
      reused:'Only prior conical-pendulum-steady 1.5→1.8 m length-handle proof and its tension/angle/period checks. That stock remains SCOPED_PASS Web+file; not repeated.'},
    notRepeated:['conical-pendulum-steady length 1.5→1.8 m (run 48022858306)','M08 spring evidence/ownership']
  },
  setupEvents:[],pointerEvents:[],controlEvents:[],screenshots:[],pageErrors:[],externalRequests:[],requestFailures:[],
  status:'HOLD',
  notRun:['physical touch hardware','five other M07 stocks/mode-complete review','whole-model formal acceptance','full L3/A–G qualification']
};
assert.match(SOURCE,/^[0-9a-f]{40}$/,'source must be the exact 40-character Git commit SHA');
assert.match(PRODUCT,/^[0-9a-f]{40}$/,'product must be the exact 40-character Git commit SHA');
fs.mkdirSync(OUT,{recursive:true});
function git(args){return execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).trim();}
for(const [file,expected,expectedWorking=expected] of PINS){
  const baseline=git(['rev-parse',SOURCE_BASE+':'+file]);
  const working=git(['hash-object',file]);
  assert.equal(baseline,expected,'R398 source pin mismatch: '+file);
  assert.equal(working,expectedWorking,'M07 native-control dependency changed since R398: '+file);
  report.sourcePins.push({file,baseline,blob:working});
}
report.provenance={branch:git(['branch','--show-current']),head:git(['rev-parse','HEAD']),source:SOURCE,sourceBase:SOURCE_BASE,productUnderTest:PRODUCT};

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
    try{const d=JSON.parse(c.dataset[key+'Rendered']);return d.mode==='turntable-dual'&&d.t===0;}
    catch{return false;}
  },{canvasId:CANVAS_ID,key:DATA_KEY},{timeout:12000});
  return read();
}
async function waitAdvanced(){
  await page.waitForFunction(({canvasId,key})=>{
    const c=document.querySelector('[data-testid="'+canvasId+'"]');
    if(!c?.dataset[key+'Rendered'])return false;
    try{const d=JSON.parse(c.dataset[key+'Rendered']);return Number.isFinite(d.t)&&d.t>0;}
    catch{return false;}
  },{canvasId:CANVAS_ID,key:DATA_KEY},{timeout:12000});
  return page.getByTestId(CANVAS_ID).evaluate((c,key)=>JSON.parse(c.dataset[key+'Rendered']||'null'),DATA_KEY);
}
function viewportPoint(snapshot,world){
  const v=snapshot.viewport,r=snapshot.rect;
  assert.ok(v&&Number.isFinite(v.scale)&&v.scale>0,'missing painted M07 viewport');
  assert.ok(r&&r.width>0&&r.height>0,'canvas has no measured browser rect');
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  const point={x:r.x+(.45*v.width+v.offsetX+world[0]*ppm)*r.width/v.width,
    y:r.y+(.5*v.height+v.offsetY-world[1]*ppm)*r.height/v.height};
  assert.ok(point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom,
    'radius-B point maps outside the actual canvas: '+JSON.stringify(point));
  return point;
}
function staticOracle(radiusB){
  const qA=MASS_A*OMEGA*OMEGA*RADIUS_A;
  const qB=MASS_B*OMEGA*OMEGA*radiusB;
  const maxA=MU*MASS_A*G,maxB=MU*MASS_B*G;
  const tMin=Math.max(0,qA-maxA,qB-maxB);
  const tMax=Math.min(qA+maxA,qB+maxB);
  const feasible=tMin-tMax<=32*Number.EPSILON*Math.max(1,tMin,tMax);
  const tension=feasible?Math.min(tMin,tMax):NaN;
  const fA=qA-tension,fB=qB-tension;
  const xCenter=(MASS_B*radiusB-MASS_A*RADIUS_A)/(MASS_A+MASS_B);
  const ropeLength=RADIUS_A+radiusB;
  return {radiusB,qA,qB,maxA,maxB,tMin,tMax,feasible,tension,fAInward:fA,fBInward:fB,
    xA:-RADIUS_A,xB:radiusB,yA:0,yB:0,xCenter,ropeLength,
    thresholdRadiusB:tension/(MASS_B*OMEGA*OMEGA),
    energy:.5*MASS_A*(OMEGA*RADIUS_A)**2+.5*MASS_B*(OMEGA*radiusB)**2};
}
async function capture(name){
  const file=name+'-'+target+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,file),animations:'disabled'});
  const record={file,bytes:bytes.length,sha256:SHA256(bytes)};
  report.screenshots.push(record);return record;
}
async function openControls(){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    assert.equal(await toggle.count(),1,'standalone parameter/layer toggle missing');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
  }else{
    const summary=page.locator('summary').filter({hasText:'更多参数与图层'});
    assert.equal(await summary.count(),1,'Web extra-parameters/layers disclosure absent or ambiguous');
    const details=page.locator('details').filter({has:summary});
    assert.equal(await details.count(),1,'Web extra-parameters/layers disclosure parent missing');
    if(!await details.evaluate(e=>e.open))await summary.click();
  }
}
async function requireLayer(id,label){
  const box=offline?page.getByTestId('sf-layer-'+id):
    page.locator('label').filter({hasText:label}).locator('input[type="checkbox"]');
  assert.equal(await box.count(),1,'required visible layer checkbox missing or ambiguous: '+id);
  assert.equal(await box.isChecked(),true,'required geometry layer is hidden: '+id);
  return {id,checked:true,label};
}
async function setup(){
  let htmlRecord=null;
  if(offline){
    const file=(process.env.PF_M07_FILE_HTML||'').trim();
    assert.ok(file,'set PF_M07_FILE_HTML to the exact standalone M07 turntable-a-dominant HTML export');
    const absolute=path.resolve(file);
    assert.ok(fs.existsSync(absolute),'standalone M07 fixture missing: '+absolute);
    const bytes=fs.readFileSync(absolute);
    htmlRecord={path:absolute,bytes:bytes.length,sha256:SHA256(bytes)};
    await page.goto(pathToFileURL(absolute).href,{waitUntil:'domcontentloaded'});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'file-origin fixture is not exact M07');
    await openControls();
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    assert.equal(await preset.count(),1,'exact turntable-a-dominant stock missing from standalone file');
    if(await preset.getAttribute('aria-pressed')!=='true')await preset.click();
  }else{
    await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle'});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,
      MODEL,{timeout:12000});
    await page.getByTestId('preset-select').selectOption(PRESET);
    htmlRecord=null;
  }
  const canvas=page.getByTestId(CANVAS_ID);
  await canvas.waitFor({state:'visible'});
  await openControls();
  await requireLayer('turntable','实际圆盘 / 摆线与俯视');
  await requireLayer('construction','几何与相对速度构造');
  report.setupEvents.push({kind:'exact-authored-stock',preset:PRESET,host:target,offlineHtml:htmlRecord});
  const state=await waitInitial();
  assert.equal(state.rendered.mode,'turntable-dual','wrong M07 physical mode');
  for(const [key,want] of [['omega',OMEGA],['massA',MASS_A],['massB',MASS_B],['radiusA',RADIUS_A],['radiusB',RADIUS_B_START],['mu',MU]])
    close('authored parameter '+key,Number(await slider(key).inputValue()),want);
  return state;
}
async function verifyStatic(radiusB,phase){
  const state=await waitInitial(),d=state.rendered,e=staticOracle(radiusB);
  assert.equal(d.mode,'turntable-dual',phase+' wrong M07 mode');
  close(phase+' time',d.t,0);
  close(phase+' mode omega',Number(await slider('omega').inputValue()),OMEGA);
  close(phase+' mass A (kg)',Number(await slider('massA').inputValue()),MASS_A);
  close(phase+' mass B (kg)',Number(await slider('massB').inputValue()),MASS_B);
  close(phase+' radius A (m)',Number(await slider('radiusA').inputValue()),RADIUS_A);
  close(phase+' radius B (m)',Number(await slider('radiusB').inputValue()),radiusB);
  close(phase+' friction coefficient',Number(await slider('mu').inputValue()),MU);
  assert.ok(e.feasible,phase+' independent static friction feasibility interval is empty');
  close(phase+' radius A readback',d.rA,RADIUS_A);
  close(phase+' radius B readback',d.rB,radiusB);
  close(phase+' A x-position (m)',d.xA,e.xA);
  close(phase+' A y-position (m)',d.yA,e.yA);
  close(phase+' B x-position (m)',d.xB,e.xB);
  close(phase+' B y-position (m)',d.yB,e.yB);
  close(phase+' taut-rope length (m)',d.ropeLength,e.ropeLength);
  close(phase+' actual separation (m)',d.actualSeparation,e.ropeLength);
  close(phase+' static lower tension bound (N)',d.staticTMin,e.tMin);
  close(phase+' static upper tension bound (N)',d.staticTMax,e.tMax);
  close(phase+' selected tension (N)',d.tensionN,e.tension);
  close(phase+' A signed inward friction (N)',d.frictionAN,e.fAInward);
  close(phase+' B signed inward friction (N)',d.frictionBN,e.fBInward);
  close(phase+' A friction magnitude (N)',d.frictionAMagnitude,Math.abs(e.fAInward));
  close(phase+' B friction magnitude (N)',d.frictionBMagnitude,Math.abs(e.fBInward));
  close(phase+' A inward radial balance (N)',d.tensionN+d.frictionAN,e.qA);
  close(phase+' B inward radial balance (N)',d.tensionN+d.frictionBN,e.qB);
  assert.ok(Math.abs(d.frictionAN)<=e.maxA+1e-7,phase+' A friction exceeds mu*mA*g');
  assert.ok(Math.abs(d.frictionBN)<=e.maxB+1e-7,phase+' B friction exceeds mu*mB*g');
  assert.ok(d.frictionAN>0,phase+' A friction is not inward in the A-dominant stock');
  assert.equal(d.slippingOut,0,phase+' stock unexpectedly enters kinetic slip');
  close(phase+' terminal flag',d.terminal,0);
  close(phase+' relative speed (m/s)',d.relativeSpeed,0);
  close(phase+' rigid-body kinetic energy (J)',d.kineticEnergy,e.energy);
  close(phase+' energy ledger residual (J)',d.energyResidual,0,1e-7);
  return {rendered:{t:d.t,mode:d.mode,rA:d.rA,rB:d.rB,xA:d.xA,yA:d.yA,xB:d.xB,yB:d.yB,
    tensionN:d.tensionN,frictionAN:d.frictionAN,frictionBN:d.frictionBN,frictionAMagnitude:d.frictionAMagnitude,
    frictionBMagnitude:d.frictionBMagnitude,staticTMin:d.staticTMin,staticTMax:d.staticTMax,actualSeparation:d.actualSeparation,
    relativeSpeed:d.relativeSpeed,slippingOut:d.slippingOut,terminal:d.terminal,kineticEnergy:d.kineticEnergy,energyResidual:d.energyResidual},
    oracle:e,laws:'qA=mA*omega^2*rA; qB=mB*omega^2*rB; each inward balance T+f_in=q; |f_in|<=mu*m*g; source interval T_min=max(0,qA-fAmax,qB-fBmax), T_max=min(qA+fAmax,qB+fBmax).'};
}
async function dragRadiusB(before){
  const start=viewportPoint(before,[RADIUS_B_START,0]),end=viewportPoint(before,[RADIUS_B_TARGET,0]);
  const hit=await page.evaluate(({x,y,id})=>{
    const target=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    return {isCanvas:target===canvas,tag:target?.tagName||null,testid:target?.getAttribute('data-testid')||null};
  },{x:start.x,y:start.y,id:CANVAS_ID});
  assert.equal(hit.isCanvas,true,'radius-B handle point is obstructed: '+JSON.stringify(hit));
  const traceStart=await page.evaluate(()=>window.__m07PointerEvents.length);
  await page.mouse.move(start.x,start.y);
  const canvas=page.getByTestId(CANVAS_ID);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
    CANVAS_ID,{timeout:8000});
  await page.mouse.down();
  try{await page.mouse.move(end.x,end.y,{steps:14});}
  finally{await page.mouse.up();}
  await page.waitForFunction(({id,want})=>Math.abs(Number(document.querySelector('[data-testid="'+id+'"]')?.value)-want)<1e-8,
    {id:sliderId('radiusB'),want:RADIUS_B_TARGET},{timeout:10000});
  const events=await page.evaluate(i=>window.__m07PointerEvents.slice(i),traceStart);
  for(const type of ['pointerdown','pointermove','pointerup'])
    assert.ok(events.some(e=>e.type===type&&e.isTrusted),'native radius-B drag lacks trusted '+type);
  assert.ok(events.every(e=>e.isTrusted&&e.pointerType==='mouse'),'radius-B drag was not one trusted mouse-input trace');
  assert.equal(new Set(events.map(e=>e.pointerId)).size,1,'radius-B gesture changed pointer identity mid-drag');
  return {startCss:start,endCss:end,hit,cursor:'pointer',events};
}
async function oneStaticStep(){
  const canvas=page.getByTestId(CANVAS_ID);
  const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  assert.equal(await step.count(),1,'authentic single-step control absent or ambiguous');
  const before=await waitInitial(),controlStart=await page.evaluate(()=>window.__m07ControlEvents.length);
  await step.click();
  const click=await page.evaluate(i=>window.__m07ControlEvents.slice(i),controlStart);
  assert.ok(click.some(e=>e.isTrusted&&(offline?e.label.includes('单步'):e.label.includes('前移'))),'single step was not an actual trusted UI click');
  const d=await waitAdvanced(),dt=Number(d.t),angle=OMEGA*dt;
  assert.ok(dt>0&&dt<=.1,'unexpected single-step interval: '+dt);
  const expected={
    xA:-RADIUS_A*Math.cos(angle),yA:-RADIUS_A*Math.sin(angle),
    xB:RADIUS_B_TARGET*Math.cos(angle),yB:RADIUS_B_TARGET*Math.sin(angle),
    vxA:RADIUS_A*OMEGA*Math.sin(angle),vyA:-RADIUS_A*OMEGA*Math.cos(angle),
    vxB:-RADIUS_B_TARGET*OMEGA*Math.sin(angle),vyB:RADIUS_B_TARGET*OMEGA*Math.cos(angle)
  };
  for(const [key,value] of Object.entries(expected))close('one-step rigid co-rotation '+key,d[key],value,2e-7);
  close('one-step A radius',d.rA,RADIUS_A);
  close('one-step B radius',d.rB,RADIUS_B_TARGET);
  close('one-step rope geometry',d.actualSeparation,RADIUS_A+RADIUS_B_TARGET);
  close('one-step static tension',d.tensionN,staticOracle(RADIUS_B_TARGET).tension);
  close('one-step static A friction',d.frictionAN,staticOracle(RADIUS_B_TARGET).fAInward);
  close('one-step static B friction',d.frictionBN,staticOracle(RADIUS_B_TARGET).fBInward);
  close('one-step remains static',d.slippingOut,0);
  close('one-step terminal flag',d.terminal,0);
  const atB=viewportPoint({viewport:(await read()).viewport,rect:(await read()).rect},[d.xB,d.yB]);
  const hit=await page.evaluate(({x,y,id})=>{
    const el=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    return {isCanvas:el===canvas,tag:el?.tagName||null};
  },{x:atB.x,y:atB.y,id:CANVAS_ID});
  assert.equal(hit.isCanvas,true,'post-step B point is outside/obscured canvas');
  await page.mouse.move(atB.x,atB.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor!=='pointer',
    CANVAS_ID,{timeout:8000});
  const lockedCursor=await canvas.evaluate(c=>getComputedStyle(c).cursor);
  assert.notEqual(lockedCursor,'pointer','initial-only radius handle remained available after real time advanced');
  const image=await capture('after-one-real-step');
  return {deltaTimeSeconds:dt,actual:{t:d.t,...expectedObserved(d)},expected,singleStepClick:click,
    postStepHandleLock:{point:atB,cursor:lockedCursor,hit},screenshot:image};
}
function expectedObserved(d){return {xA:d.xA,yA:d.yA,xB:d.xB,yB:d.yB,vxA:d.vxA,vyA:d.vyA,vxB:d.vxB,vyB:d.vyB};}
async function resetAndVerify(){
  const reset=offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
  assert.equal(await reset.count(),1,'authentic reset control absent or ambiguous');
  const controlStart=await page.evaluate(()=>window.__m07ControlEvents.length);
  await reset.click();
  const events=await page.evaluate(i=>window.__m07ControlEvents.slice(i),controlStart);
  assert.ok(events.some(e=>e.isTrusted&&(offline?e.label.includes('复位'):e.label.includes('重置'))),'reset was not an actual trusted UI click');
  const state=await verifyStatic(RADIUS_B_TARGET,'after-reset-edited-stock');
  const p=viewportPoint(await read(),[RADIUS_B_TARGET,0]);
  await page.mouse.move(p.x,p.y);
  await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
    CANVAS_ID,{timeout:8000});
  const handleCursor=await page.getByTestId(CANVAS_ID).evaluate(c=>getComputedStyle(c).cursor);
  const image=await capture('after-reset');
  return {events,state,restoredHandleCursor:handleCursor,screenshot:image};
}
try{
  browser=await launchBrowser();
  if(!offline)site=await startDistServer();
  context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  page=await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__m07PointerEvents',{value:[],writable:false,configurable:false});
    Object.defineProperty(window,'__m07ControlEvents',{value:[],writable:false,configurable:false});
    document.addEventListener('pointerdown',e=>recordPointer(e),true);
    document.addEventListener('pointermove',e=>recordPointer(e),true);
    document.addEventListener('pointerup',e=>recordPointer(e),true);
    document.addEventListener('pointercancel',e=>recordPointer(e),true);
    function recordPointer(e){
      const element=e.target;
      if(!(element instanceof Element)||!element.closest('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]'))return;
      window.__m07PointerEvents.push({type:e.type,isTrusted:e.isTrusted,pointerId:e.pointerId,
        pointerType:e.pointerType,x:e.clientX,y:e.clientY,time:e.timeStamp});
    }
    document.addEventListener('click',e=>{
      const b=e.target instanceof Element?e.target.closest('button'):null;
      if(!b)return;
      const label=(b.innerText||b.textContent||'').trim();
      if(label.includes('单步')||label.includes('前移')||label.includes('复位')||label.includes('重置'))
        window.__m07ControlEvents.push({type:'click',label,isTrusted:e.isTrusted,time:e.timeStamp});
    },true);
  });
  page.on('pageerror',e=>report.pageErrors.push(String(e.message||e)));
  page.on('request',r=>{
    if(!/^https?:/.test(r.url()))return;
    const origin=new URL(r.url()).origin;
    if(offline||!site||origin!==site.origin)report.externalRequests.push(r.url());
  });
  page.on('requestfailed',r=>report.requestFailures.push({url:r.url(),error:r.failure()?.errorText||null}));
  let offlineFile=null;
  if(offline){
    const source=(process.env.PF_M07_FILE_HTML||'').trim();
    assert.ok(source,'PF_M07_FILE_HTML must point to the exact standalone M07 export');
    offlineFile=path.resolve(source);
    assert.ok(fs.existsSync(offlineFile),'exact standalone M07 file is missing');
  }
  const initial=await setup();
  report.offlineHtml=offline?{path:offlineFile,bytes:fs.statSync(offlineFile).size,sha256:SHA256(fs.readFileSync(offlineFile))}:null;
  const before=await verifyStatic(RADIUS_B_START,'stock-before-edit');
  const beforeShot=await capture('before-radius-b-drag');
  const native=await dragRadiusB(initial);
  report.pointerEvents=native.events;
  const after=await verifyStatic(RADIUS_B_TARGET,'after-native-radius-b-edit');
  assert.ok(before.oracle.fBInward<0&&after.oracle.fBInward>0,'B signed friction did not change outward-to-inward across the target edit');
  const afterShot=await capture('after-native-radius-b-edit');
  report.radiusBEdit={fromM:RADIUS_B_START,toM:RADIUS_B_TARGET,handle:'radius-b',requiredLayer:'construction',
    input:'trusted actual browser mouse drag on the visible B-radius vector',startCss:native.startCss,endCss:native.endCss,
    hitTest:native.hit,cursor:native.cursor,events:native.events,before,after,screenshots:{before:beforeShot,after:afterShot}};
  report.oneStep=await oneStaticStep();
  report.reset=await resetAndVerify();
  report.controlEvents=await page.evaluate(()=>window.__m07ControlEvents||[]);
  assert.deepEqual(report.pageErrors,[],'browser page errors');
  assert.deepEqual(report.externalRequests,[],'external HTTP(S) requests');
  assert.deepEqual(report.requestFailures,[],'failed browser requests');
  report.status='PASS_SCOPED_ONLY_FOR_A_DOMINANT_RADIUS_B_STATIC_FORCE_AND_ONE_STEP';
}catch(error){
  report.status='HOLD';
  report.error=String(error.stack||error);
  process.exitCode=1;
}finally{
  if(page){
    try{
      const events=await page.evaluate(()=>window.__m07PointerEvents||[]);
      const controls=await page.evaluate(()=>window.__m07ControlEvents||[]);
      if(events.length)report.pointerEvents=events;
      if(controls.length)report.controlEvents=controls;
    }catch{}
  }
  if(context)await context.close();
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
}
