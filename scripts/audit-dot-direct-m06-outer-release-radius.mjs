#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const target=process.argv[2];
assert.ok(target==='web'||target==='offline','usage: node scripts/audit-dot-direct-m06-outer-release-radius.mjs <web|offline>');
const offline=target==='offline';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SOURCE_BASE='a98484001eb988c4442e4bc24ff03aa6e9bdf93a';
const SOURCE=(process.env.PF_M06_SOURCE_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PF_M06_PRODUCT_SHA||SOURCE).trim();
const MODEL='mech-vertical-circular';
const PRESET='outer-launch-release';
const CANVAS_ID=offline?'sf-canvas':'simulation-canvas';
const DATA_KEY='vertical';
const VIEWPORT={width:1440,height:900};
const G=9.8,MASS=1,V0=5,THETA_DEG=30,START_RADIUS=1.6,TARGET_RADIUS=1.8;
const OUT=path.resolve(ROOT,'artifacts/dot-direct-m06-outer-release-radius',target);
const SHA256=b=>createHash('sha256').update(b).digest('hex');
const PINS=[
  ['simulations/mech-vertical-circular/plugin.ts','942b97bf27a4b5640210c0b446fc88b91b8a37bf'],
  ['simulations/mech-vertical-circular/engine.ts','7867cd943d918e2ac73e66d44a8ab4ebdda74446'],
  ['simulations/mech-vertical-circular/diagram.ts','cf5bbc79350a216ca35e1958f6d9158137efafdc'],
  ['simulations/mech-vertical-circular/presets.ts','cdf318b92fea51a01bf1d5ff166b14f9c1fe1399'],
  ['packages/physics-core/src/units/index.ts','09ec52faa39161c005d74ece6d6f991b726c88fe'],
  ['apps/web/src/store/useClassroomStore.ts','4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/components/SimulationStage.tsx','ba809390414e80796bebd14a65d1dc8b1c7fc5e1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','7c2d8e9e69e54054f3a95994920d801c05187f3f'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report={
  schema:'physforge.dot-direct.m06-outer-release-radius.v1',
  sourceBase:SOURCE_BASE,source:SOURCE,productUnderTest:PRODUCT,target,model:MODEL,preset:PRESET,viewport:VIEWPORT,
  scope:'One missing safe classroom M06 stock only: outer-launch-release. Move the actual track-layer radius geometry handle 1.6→1.8 m with trusted browser pointer input, independently verify the one-sided support condition causes immediate t=0 release, then take exactly one native UI step and compare the projectile against exact constant-gravity equations before reset. Web and disconnected file are run separately. No other M06 preset, loop, track-mode switch, long trajectory, hardware or formal whole-model acceptance.',
  sourcePins:[],
  reusedEvidence:{
    run48018541624:{webArtifact:16149456017,webArchiveSha256:'1149c3d5f7944cd4abdcb3beda3f91b6d1aa460981d6a9ce22f4706a4f82caa3',
      fileArtifact:16149167138,fileArchiveSha256:'af19c8c4a8a2a6a01edf5b9d644963eb819c22e8fc7cb5375087f759b5570728',
      reused:'Only the existing smooth-dome-derail initial-angle native handle interaction and its normal-force oracle (Web and disconnected file). Extracted M06 rows are PASS_SCOPED; overall jobs failed elsewhere on unrelated E04 timeout. Not repeated.'},
    notRepeated:['smooth-dome-derail angle handle 0.5°→10°','previous M08 spring case']
  },
  setupEvents:[],pointerEvents:[],controlEvents:[],screenshots:[],pageErrors:[],externalRequests:[],requestFailures:[],
  status:'HOLD',
  notRun:['physical touchscreen hardware','other five M06 presets','inner-loop/light-rod thresholds and long-time loop behavior','formal whole-model acceptance']
};
assert.match(SOURCE,/^[0-9a-f]{40}$/,'source must be the exact 40-character Git commit SHA');
assert.match(PRODUCT,/^[0-9a-f]{40}$/,'product must be the exact 40-character Git commit SHA');
fs.mkdirSync(OUT,{recursive:true});
function git(args){return execFileSync('git',args,{cwd:ROOT,encoding:'utf8'}).trim();}
for(const [file,expected] of PINS){
  const baseBlob=git(['rev-parse',SOURCE_BASE+':'+file]);
  const workingBlob=git(['hash-object',file]);
  assert.equal(baseBlob,expected,'R395 source baseline changed or wrong: '+file);
  assert.equal(workingBlob,expected,'M06 candidate dependencies changed since pinned R395: '+file);
  report.sourcePins.push({file,blob:workingBlob});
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
    try{const d=JSON.parse(c.dataset[key+'Rendered']);return d.t===0;}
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
function expectedAtRadius(radius){
  const theta=THETA_DEG*Math.PI/180;
  const x=radius*Math.sin(theta),y=radius*Math.cos(theta);
  const vx=V0*Math.cos(theta),vy=-V0*Math.sin(theta);
  const requiredOutward=MASS*(G*Math.cos(theta)-V0*V0/radius);
  const kinetic=.5*MASS*V0*V0,potential=MASS*G*y;
  return {radius,thetaDeg:THETA_DEG,x,y,vx,vy,speed:V0,requiredOutward,kinetic,potential,energy:kinetic+potential};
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
async function verifyInitialRelease(radius,phase){
  const state=await waitInitial(),d=state.rendered,e=expectedAtRadius(radius);
  assert.equal(d.mode,'outer-dome',phase+' wrong vertical track mode');
  close(phase+' time',d.t,0);
  close(phase+' radius input',Number(await slider('radius').inputValue()),radius);
  for(const [key,want] of [['mass',MASS],['vLaunch',V0],['startAngleDeg',THETA_DEG]])
    close(phase+' authored parameter '+key,Number(await slider(key).inputValue()),want);
  close(phase+' actual x (m)',d.x,e.x);
  close(phase+' actual y (m)',d.y,e.y);
  close(phase+' actual vx (m/s)',d.vx,e.vx);
  close(phase+' actual vy (m/s)',d.vy,e.vy);
  close(phase+' actual speed (m/s)',d.speed,e.speed);
  close(phase+' independent required outward reaction (N)',e.requiredOutward,e.requiredOutward);
  assert.ok(e.requiredOutward<0,phase+' required reaction is not negative; t=0 release is not physically justified');
  close(phase+' actual supported normal force after release (N)',d.normalForceN,0);
  close(phase+' kinetic energy (J)',d.kineticEnergy,e.kinetic);
  close(phase+' potential energy (J)',d.potentialEnergy,e.potential);
  close(phase+' mechanical energy (J)',d.energy,e.energy);
  close(phase+' release flag',d.derailed,1);
  close(phase+' release time (s)',d.derailTime,0);
  close(phase+' release angle (deg)',d.derailAngleDeg,THETA_DEG);
  return {rendered:signature(d),oracle:{radiusM:radius,massKg:MASS,v0Mps:V0,thetaDeg:THETA_DEG,
    requiredOutwardN:e.requiredOutward,normalAfterReleaseN:0,xM:e.x,yM:e.y,vxMps:e.vx,vyMps:e.vy,
    energyJ:e.energy,law:'N_required,out=m(g cos(theta)-v0^2/R); N_required,out<0 means the one-sided outer surface cannot maintain contact'},
    rect:state.rect,viewport:state.viewport};
}
async function setup(){
  if(offline){
    const file=(process.env.PF_M06_FILE_HTML||'').trim();
    assert.ok(file,'set PF_M06_FILE_HTML to the exact exported standalone M06 outer-launch-release HTML');
    const absolute=path.resolve(file);
    assert.ok(fs.existsSync(absolute),'standalone M06 fixture missing: '+absolute);
    const bytes=fs.readFileSync(absolute);
    report.offlineHtml={file:absolute,bytes:bytes.length,sha256:SHA256(bytes)};
    await page.goto(pathToFileURL(absolute).href,{waitUntil:'domcontentloaded'});
    const shell=page.getByTestId('singlefile-shell');
    await shell.waitFor({state:'visible'});
    assert.equal(await shell.getAttribute('data-model-id'),MODEL,'file-origin fixture is not exact M06');
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    assert.equal(await preset.count(),1,'exact outer-launch-release preset is missing from file fixture');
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
    assert.equal(await summary.count(),1,'Web extra parameter disclosure is absent or ambiguous');
    const details=page.locator('details').filter({has:summary});
    assert.equal(await details.count(),1,'Web extra parameter disclosure parent missing');
    if(!await details.evaluate(e=>e.open))await summary.click();
  }
  const initial=await waitInitial();
  assert.equal(initial.rendered.mode,'outer-dome','wrong vertical track type');
  for(const [key,value] of [['mass',1],['radius',START_RADIUS],['vLaunch',V0],['startAngleDeg',THETA_DEG]])
    close('authored preset parameter '+key,Number(await slider(key).inputValue()),value);
  return initial;
}
async function dragRadius(before){
  const start=viewportPoint(before,[START_RADIUS,0]),end=viewportPoint(before,[TARGET_RADIUS,0]);
  const hit=await page.evaluate(({x,y,id})=>{
    const target=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    return {pointIsActualCanvas:target===canvas,tag:target?.tagName||null,testid:target?.getAttribute('data-testid')||null};
  },{x:start.x,y:start.y,id:CANVAS_ID});
  assert.equal(hit.pointIsActualCanvas,true,'native radius handle point is blocked: '+JSON.stringify(hit));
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
    assert.ok(events.some(e=>e.type===type&&e.isTrusted), 'radius handle lacks actual trusted '+type);
  assert.ok(events.every(e=>e.isTrusted),'untrusted pointer event appeared in radius-handle trace');
  assert.ok(events.every(e=>e.pointerType==='mouse'),'radius drag did not use one actual mouse pointer');
  assert.equal(new Set(events.map(e=>e.pointerId)).size,1,'radius drag changed pointer identity mid-gesture');
  return {start,end,hit,events,cursor:'pointer'};
}
async function verifyProjectileStep(){
  const initial=await waitInitial();
  const before=expectedAtRadius(TARGET_RADIUS);
  const step=offline?page.getByRole('button',{name:'单步',exact:true}):page.getByTestId('btn-step');
  assert.equal(await step.count(),1,'authentic single-step control is absent or ambiguous');
  const controlStart=await page.evaluate(()=>window.__m06ControlEvents.length);
  await step.click();
  const stepEvents=await page.evaluate(i=>window.__m06ControlEvents.slice(i),controlStart);
  assert.ok(stepEvents.some(e=>e.isTrusted&&(e.id==='btn-step'||e.label.includes('单步'))),
    'single step was not recorded as a real trusted UI click');
  const d=await waitAdvanced(),dt=Number(d.t);
  assert.ok(dt>0&&dt<=0.1,'expected exactly one short UI interval; observed '+dt);
  const expected={x:before.x+before.vx*dt,y:before.y+before.vy*dt-.5*G*dt*dt,
    vx:before.vx,vy:before.vy-G*dt,t:dt};
  for(const [key,value] of Object.entries(expected))close('projectile exact one-step '+key,d[key],value,1e-7);
  const energy=.5*MASS*(d.vx*d.vx+d.vy*d.vy)+MASS*G*d.y;
  close('ballistic mechanical-energy conservation',d.energy,energy,1e-7);
  close('energy continuity across free-flight release',d.energy,before.energy,1e-6);
  close('unsupported reaction during projectile flight',d.normalForceN,0);
  close('remains free after release',d.derailed,1);
  close('recorded release time remains zero',d.derailTime,0);
  close('recorded release angle remains authored angle',d.derailAngleDeg,THETA_DEG);
  const image=await capture('after-projectile-single-step');
  return {deltaTimeSeconds:dt,actual:signature(d),oracle:{...expected,mechanicalEnergyJ:before.energy,
    law:'x=x0+v0x t; y=y0+v0y t-1/2 g t^2; vx=v0x; vy=v0y-g t; E=1/2 m v^2+m g y'},trustedStepClick:stepEvents,screenshot:image};
}
async function resetAndVerify(){
  const reset=offline?page.getByRole('button',{name:'复位',exact:true}):page.getByTestId('btn-reset');
  assert.equal(await reset.count(),1,'authentic reset control is absent or ambiguous');
  const controlStart=await page.evaluate(()=>window.__m06ControlEvents.length);
  await reset.click();
  const events=await page.evaluate(i=>window.__m06ControlEvents.slice(i),controlStart);
  assert.ok(events.some(e=>e.isTrusted&&(e.id==='btn-reset'||e.label.includes('复位'))),
    'reset was not recorded as a real trusted UI click');
  const restored=await verifyInitialRelease(TARGET_RADIUS,'reset');
  const image=await capture('after-reset');
  return {events,state:restored,screenshot:image};
}
try{
  browser=await launchBrowser();
  if(!offline)site=await startDistServer();
  context=await browser.newContext({viewport:VIEWPORT,locale:'zh-CN',offline,serviceWorkers:'block'});
  page=await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__m06PointerEvents',{value:[],writable:false,configurable:false});
    Object.defineProperty(window,'__m06ControlEvents',{value:[],writable:false,configurable:false});
    document.addEventListener('pointerdown',e=>recordPointer(e),true);
    document.addEventListener('pointermove',e=>recordPointer(e),true);
    document.addEventListener('pointerup',e=>recordPointer(e),true);
    document.addEventListener('pointercancel',e=>recordPointer(e),true);
    function recordPointer(e){
      const element=e.target;
      if(!(element instanceof Element)||!element.closest('[data-testid="simulation-canvas"],[data-testid="sf-canvas"]'))return;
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
  let file=null;
  if(offline){
    const source=(process.env.PF_M06_FILE_HTML||'').trim();
    assert.ok(source,'PF_M06_FILE_HTML must point to the exact standalone export for this R395 stock');
    file=path.resolve(source);
    assert.ok(fs.existsSync(file),'exact offline M06 fixture does not exist: '+file);
  }
  const initial=await setup();
  report.offlineHtml=offline?{path:file,bytes:fs.statSync(file).size,sha256:SHA256(fs.readFileSync(file))}:null;
  const before=await verifyInitialRelease(START_RADIUS,'stock-before-edit');
  const beforeShot=await capture('before-radius-drag');
  const native=await dragRadius(initial);
  report.pointerEvents=native.events;
  const after=await verifyInitialRelease(TARGET_RADIUS,'after-native-radius-edit');
  const afterShot=await capture('after-native-radius-edit');
  report.radiusEdit={fromM:START_RADIUS,toM:TARGET_RADIUS,input:'trusted canvas pointer drag on radius-handle; requiredLayer=track',
    startCss:native.start,endCss:native.end,hitTest:native.hit,cursor:native.cursor,events:native.events,
    before,after,screenshots:{before:beforeShot,after:afterShot}};
  report.projectileStep=await verifyProjectileStep();
  report.reset=await resetAndVerify();
  report.controlEvents=await page.evaluate(()=>window.__m06ControlEvents||[]);
  assert.deepEqual(report.pageErrors,[],'browser page errors');
  assert.deepEqual(report.externalRequests,[],'external HTTP(S) requests');
  assert.deepEqual(report.requestFailures,[],'failed browser requests');
  report.status='PASS_SCOPED_ONLY_FOR_OUTER_RELEASE_RADIUS_AND_PROJECTILE_STEP';
}catch(error){
  report.status='HOLD';
  report.error=String(error.stack||error);
  process.exitCode=1;
}finally{
  if(page){
    try{report.pointerEvents=await page.evaluate(()=>window.__m06PointerEvents||report.pointerEvents);report.controlEvents=await page.evaluate(()=>window.__m06ControlEvents||report.controlEvents);}catch{}
  }
  if(context)await context.close();
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
}