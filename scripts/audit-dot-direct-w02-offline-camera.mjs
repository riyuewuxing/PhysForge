import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

// W02 standalone camera-only audit. It uses a real disconnected file:// page,
// one genuine single-step solely to establish a finite nonzero wave state, then
// verifies native mouse pan, cursor-anchored wheel, two-contact browser pinch,
// and a separate camera-only double-click reset. No propagation/receiver result
// is qualified here; the exact physical state must remain unchanged.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='fa37e16f893df058b0e6578e1ffc69a83fa3d1d6';
const MODEL='wave-2d-ripple-fdtd';
const PRESET='fdtd-refraction-snell';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-offline-camera');
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const close=(a,e,t,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-e)<=t,
  label+': got '+a+', expected '+e+' ± '+t);
const SOURCES=[
 'simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
 'simulations/wave-2d-ripple-fdtd/engine.ts',
 'simulations/wave-2d-ripple-fdtd/plugin.ts',
 'apps/singlefile-exporter/src/SingleFileApp.tsx',
 'scripts/audit-dot-direct-w02-offline-camera.mjs'
];
const report={
 schema:'physforge.dot-direct.w02-offline-camera.v1',
 scope:'One exact disconnected W02 refraction fixture; native mouse pan, anchored wheel zoom, two browser touch contacts/pinch, and distinct camera reset only.',
 fixedBaseline:BASE,sourceCommit:SOURCE_COMMIT,productSource:PRODUCT_SOURCE,
 host:'real disconnected file:// standalone HTML',preset:PRESET,model:MODEL,
 browser:null,sourceFiles:[],export:null,prerequisite:null,events:null,
 snapshots:{},gestures:{},errors:[],
 limitations:[
  'One native Single Step is preparation only: it establishes t>0, steps>0, finite nonzero solved wave state so camera changes can be checked for accidental reset.',
  'No Web host is opened, no stock/direct-input/old propagation evidence is replayed, and no screen receiver, diffraction, refraction-angle, steady-state, or physical hardware result is claimed.',
  'Two contacts are injected through Chromium CDP Input as browser-native trusted touch events; this is not physical touch-hardware evidence.',
  'This is a camera sub-gate, not W02 full-model qualification, all-preset acceptance, or global V4 sign-off.'
 ],
 openGates:['Full W02 model/mode/preset, direct-input, visual and offline qualification remains separate.']
};
fs.mkdirSync(OUT,{recursive:true});
let singleFileSource='';
for(const rel of SOURCES){
 const abs=path.join(ROOT,rel);
 if(!fs.existsSync(abs)){report.errors.push('missing source file: '+rel);continue;}
 const bytes=fs.readFileSync(abs);
 report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes)});
 if(rel.endsWith('SingleFileApp.tsx'))singleFileSource=bytes.toString('utf8');
}
const nativeMatch=singleFileSource.match(/const nativeCameraGestures=([^;]+);/);
const directMatch=singleFileSource.match(/const directCanvasSlice=([^;]+);/);
report.prerequisite={
 nativeCameraExpression:nativeMatch?.[1]?.trim()||'NOT_FOUND',
 directCanvasExpression:directMatch?.[1]?.trim()||'NOT_FOUND',
 nativeCameraIncludesW02:!!nativeMatch&&/\brippleSlice\b/.test(nativeMatch[1]),
 directCanvasIncludesW02:!!directMatch&&/\brippleSlice\b/.test(directMatch[1]),
 resetPath:singleFileSource.includes('rollingManualView.current=false')&&singleFileSource.includes('resolveSliceCamera(latestRef.current.params,v.width,v.height)'),
 wheelRoute:singleFileSource.includes('if(!nativeCameraGestures||!canvas)return;'),
 manualFitGuard:singleFileSource.includes('!rollingManualView.current')
};
if(!/^[0-9a-f]{40}$/i.test(PRODUCT_SOURCE))report.errors.push('PHYSFORGE_PRODUCT_SHA is not a full commit SHA');
if(!/^[0-9a-f]{40}$/i.test(SOURCE_COMMIT))report.errors.push('source audit commit is not a full SHA');
for(const [key,value] of Object.entries({
 nativeCameraIncludesW02:report.prerequisite.nativeCameraIncludesW02,
 directCanvasIncludesW02:report.prerequisite.directCanvasIncludesW02,
 resetPath:report.prerequisite.resetPath,
 wheelRoute:report.prerequisite.wheelRoute,
 manualFitGuard:report.prerequisite.manualFitGuard
}))if(!value)report.errors.push('R191 camera prerequisite missing: '+key);

const by=(page,id)=>page.getByTestId(id);
const sync=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async page=>by(page,'sf-canvas').evaluate(el=>({
 rendered:JSON.parse(el.dataset.rippleRendered||'null'),
 view:JSON.parse(el.dataset.rippleView||'null'),
 rect:el.getBoundingClientRect().toJSON(),
 buffer:[el.width,el.height]
}));
const physicalKeys=[
 'outerTime','mode','waveSpeed','amplitude','wavelengthCells','slitWidthCells','slitSepCells','refractiveIndexN',
 'geometry','nx','ny','wallI','screenI','screenIntensity','screenField','t','fieldTime','fieldLag','stepsRun',
 'solverDt','courantNumber','geometryValid','screenAverageSamples','averageStartTime','screenDistance',
 'maxAmplitude','incidentWavelength','frequency','transmittedWavelength','transmittedSpeed',
 'centerScreenDisplacement','centerScreenIntensity','peakScreenIntensity','screenAverageDuration'
];
function physicalSnapshot(r){
 const s={};for(const k of physicalKeys)if(Object.hasOwn(r,k))s[k]=r[k];return s;
}
function assertFinitePreparedState(r,label){
 assert.ok(r,label+' actual W02 render state exists');
 assert.equal(r.mode,'refraction-prism',label+' exact selected classroom refraction mode');
 assert.equal(r.refractiveIndexN,1.75,label+' keeps the exact authored stock input; this audit does not retune it');
 assert.ok(r.geometry?.valid===true&&Array.isArray(r.geometry.boundaryI)&&r.geometry.boundaryI.length===150,
  label+' preserves the real valid discrete interface');
 assert.ok(Number.isFinite(r.fieldTime)&&r.fieldTime>0,label+' has a real positive FDTD field time from the one native Step');
 assert.ok(Number.isSafeInteger(r.stepsRun)&&r.stepsRun>0,label+' has actual internal solver ticks');
 assert.ok(Number.isFinite(r.maxAmplitude)&&r.maxAmplitude>0,label+' has a finite, nonzero solved wave field');
 assert.equal(r.screenAverageSamples,0,label+' remains before the long receiver-average window');
 assert.equal(r.centerScreenIntensity,undefined,label+' does not claim a receiver measurement before its real sample gate');
 assert.ok(Array.isArray(r.screenField)&&r.screenField.length===150&&r.screenField.every(Number.isFinite),label+' retains 150 finite screen-field readouts');
 assert.ok(Array.isArray(r.screenIntensity)&&r.screenIntensity.length===150&&r.screenIntensity.every(x=>Number.isFinite(x)&&x>=0),label+' retains 150 finite accumulated screen values');
}
function assertPhysicsSame(r,baseline,label){
 const current=physicalSnapshot(r);
 assert.deepEqual(current,baseline,label+' camera-only action changed no input, time, solver, geometry, wave, or receiver state');
}
function screenToWorld(local,view){
 const ppm=.24*Math.min(view.width,view.height)*view.scale;
 assert.ok(Number.isFinite(ppm)&&ppm>0,'actual viewport has positive pixel scale');
 return {x:(local.x-(.45*view.width+(view.offsetX||0)))/ppm,
  y:(.5*view.height+(view.offsetY||0)-local.y)/ppm};
}
function worldToScreen(world,view){
 const ppm=.24*Math.min(view.width,view.height)*view.scale;
 return {x:.45*view.width+(view.offsetX||0)+world.x*ppm,
  y:.5*view.height+(view.offsetY||0)-world.y*ppm};
}
async function capture(page,name){
 const bytes=await by(page,'sf-canvas').screenshot({animations:'disabled'});
 const full=await page.screenshot({animations:'disabled'});
 const canvasPath=name+'.canvas.png',pagePath=name+'.page.png';
 fs.writeFileSync(path.join(OUT,canvasPath),bytes);fs.writeFileSync(path.join(OUT,pagePath),full);
 return {canvas:{file:canvasPath,bytes:bytes.length,sha256:SHA(bytes)},
  page:{file:pagePath,bytes:full.length,sha256:SHA(full)},viewport:page.viewportSize()};
}
async function installTrace(page){
 await page.evaluate(()=>{
  const canvas=document.querySelector('[data-testid="sf-canvas"]');
  window.__w02OfflineCameraTrace={pointer:[],wheel:[],dblclick:[]};
  for(const type of ['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel'])
   document.addEventListener(type,e=>{
    if(e.target===canvas||canvas?.hasPointerCapture?.(e.pointerId))
     window.__w02OfflineCameraTrace.pointer.push({type,trusted:e.isTrusted,pointerType:e.pointerType,
      pointerId:e.pointerId,targetCanvas:e.target===canvas,captured:canvas?.hasPointerCapture?.(e.pointerId)??false,
      x:e.clientX,y:e.clientY});
   },true);
  document.addEventListener('wheel',e=>{
   if(e.target===canvas||canvas?.contains(e.target))
    window.__w02OfflineCameraTrace.wheel.push({trusted:e.isTrusted,targetCanvas:e.target===canvas,
      deltaY:e.deltaY,deltaMode:e.deltaMode,x:e.clientX,y:e.clientY});
  },true);
  document.addEventListener('dblclick',e=>{
   if(e.target===canvas)window.__w02OfflineCameraTrace.dblclick.push({trusted:e.isTrusted,x:e.clientX,y:e.clientY});
  },true);
 });
}
async function pointOnCanvas(page,box,choices,label){
 for(const [fx,fy] of choices){
  const p={x:Math.round(box.x+box.width*fx),y:Math.round(box.y+box.height*fy)};
  const hit=await page.evaluate(({x,y})=>{
   const canvas=document.querySelector('[data-testid="sf-canvas"]'),target=document.elementFromPoint(x,y);
   return {targetCanvas:target===canvas,targetTag:target?.tagName||null,targetTestId:target?.getAttribute('data-testid')||null};
  },p);
  if(hit.targetCanvas)return {...p,hit};
 }
 throw new Error(label+' found no unobscured canvas point in tested safe regions');
}
async function assertCameraStable(page,expected,label){
 await page.waitForFunction(({scale,offsetX,offsetY})=>{
  const c=document.querySelector('[data-testid="sf-canvas"]'),v=JSON.parse(c?.dataset.rippleView||'null');
  return v&&Math.abs(v.scale-scale)<1e-5&&Math.abs(v.offsetX-offsetX)<1e-4&&Math.abs(v.offsetY-offsetY)<1e-4;
 },expected,{timeout:7000});
 const after=await read(page);
 close(after.view.scale,expected.scale,1e-5,label+' scale');
 close(after.view.offsetX,expected.offsetX,1e-4,label+' horizontal offset');
 close(after.view.offsetY,expected.offsetY,1e-4,label+' vertical offset');
 return after.view;
}
async function dispatchTouches(cdp,type,points){
 await cdp.send('Input.dispatchTouchEvent',{
  type,
  touchPoints:points.map(p=>({id:p.id,x:p.x,y:p.y,radiusX:3,radiusY:3,force:1,rotationAngle:0}))
 });
}
async function exportStandalone(){
 const output=path.join(OUT,'standalone-fdtd-refraction-camera.html');
 try{
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
   '--model='+MODEL,'--preset='+PRESET,'--out='+output],
   {cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(output))throw new Error('exporter exited without the exact W02 standalone HTML');
  const bytes=fs.readFileSync(output);
  report.export={model:MODEL,preset:PRESET,path:path.relative(ROOT,output),bytes:bytes.length,sha256:SHA(bytes),
   stdout:stdout.trim().slice(-1500),status:'BUILT'};
  return {url:pathToFileURL(output).href};
 }catch(error){
  report.export={model:MODEL,preset:PRESET,status:'BUILD_HOLD',error:String(error?.stderr||error?.stack||error).slice(0,4000)};
  return null;
 }
}
async function runFile(browser,exported){
 const row={host:'file:// disconnected standalone',model:MODEL,preset:PRESET,status:'HOLD',network:[],browserErrors:[],events:null,gestures:{}};
 let context,page,cdp;
 try{
  assert.ok(exported?.url,'exact standalone W02 HTML was built');
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,
   isMobile:false,locale:'zh-CN',serviceWorkers:'block',offline:true});
  page=await context.newPage();page.setDefaultTimeout(18000);
  page.on('pageerror',e=>row.browserErrors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')row.browserErrors.push('console: '+m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url()))row.network.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)row.browserErrors.push(r.status()+' '+r.url());});
  await page.goto(exported.url,{waitUntil:'domcontentloaded'});
  await by(page,'singlefile-shell').waitFor({state:'visible',timeout:15000});
  const canvas=by(page,'sf-canvas');
  await canvas.waitFor({state:'visible',timeout:15000});
  assert.match(page.url(),/^file:/,'actual standalone origin is file://');
  await sync(page);
  const initial=await read(page),r0=initial.rendered;
  assert.ok(r0&&r0.mode==='refraction-prism','exact authored stock preset was exported into the actual offline page');
  assert.equal(r0.refractiveIndexN,1.75,'camera audit leaves original n unchanged');
  close(r0.fieldTime,0,1e-12,'file fixture begins at t=0');
  close(r0.stepsRun,0,0,'file fixture begins before any internal step');
  close(r0.screenAverageSamples,0,0,'file fixture begins without receiver samples');
  assert.ok(initial.rect.width>200&&initial.rect.height>200,'actual visible standalone canvas has sufficient size');
  row.initial={params:{mode:r0.mode,refractiveIndexN:r0.refractiveIndexN,wavelengthCells:r0.wavelengthCells,
    waveSpeed:r0.waveSpeed,amplitude:r0.amplitude},fieldTime:r0.fieldTime,stepsRun:r0.stepsRun,
    screenAverageSamples:r0.screenAverageSamples,view:initial.view,canvasRect:initial.rect,buffer:initial.buffer};
  row.initialScreenshot=await capture(page,'w02-offline-camera-before-step');

  const step=page.getByRole('button',{name:'单步',exact:true});
  assert.equal(await step.isDisabled(),false,'actual one-step button is enabled');
  await step.click();
  await page.waitForFunction(()=>{
   const r=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.rippleRendered||'null');
   return r&&r.mode==='refraction-prism'&&r.fieldTime>0&&r.stepsRun>0&&Number.isFinite(r.maxAmplitude)&&r.maxAmplitude>0;
  },null,{timeout:10000});
  await sync(page);
  const prepared=await read(page);
  assertFinitePreparedState(prepared.rendered,'after one native single step');
  const baseline=physicalSnapshot(prepared.rendered),baseView=prepared.view;
  row.prepared={params:{mode:prepared.rendered.mode,refractiveIndexN:prepared.rendered.refractiveIndexN,
    wavelengthCells:prepared.rendered.wavelengthCells,waveSpeed:prepared.rendered.waveSpeed,
    amplitude:prepared.rendered.amplitude},fieldTime:prepared.rendered.fieldTime,stepsRun:prepared.rendered.stepsRun,
    solverDt:prepared.rendered.solverDt,maxAmplitude:prepared.rendered.maxAmplitude,
    screenAverageSamples:prepared.rendered.screenAverageSamples,view:baseView,
    fixtureOnly:{nativeStepButtonClicks:1,receiverSamplingClaim:false,propagationAcceptanceClaim:false}};
  row.preparedScreenshot=await capture(page,'w02-offline-camera-finite-wave-state');
  await installTrace(page);
  const rect={x:prepared.rect.x,y:prepared.rect.y,width:prepared.rect.width,height:prepared.rect.height};
  const box={x:rect.x,y:rect.y,width:rect.width,height:rect.height};

  // 1. A trusted mouse drag over blank canvas should pan only the camera.
  const panStart=await pointOnCanvas(page,box,[[.08,.10],[.92,.10],[.08,.90],[.92,.90],[.10,.50],[.90,.50]],'native mouse pan');
  const panEnd={x:Math.min(Math.round(rect.x+rect.width-8),panStart.x+46),
    y:Math.min(Math.round(rect.y+rect.height-8),panStart.y+31)};
  assert.ok(Math.hypot(panEnd.x-panStart.x,panEnd.y-panStart.y)>15,'native mouse pan has a real in-canvas displacement');
  await page.mouse.move(panStart.x,panStart.y);
  await page.waitForTimeout(60);
  const cursor=await canvas.evaluate(el=>getComputedStyle(el).cursor);
  assert.notEqual(cursor,'pointer','pan start is not a direct manipulation target (model has advanced beyond initial edit state)');
  await page.mouse.down();
  try{await page.mouse.move(panEnd.x,panEnd.y,{steps:10});}finally{await page.mouse.up();}
  await page.waitForFunction(({x,y})=>{
   const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.rippleView||'null');
   return v&&((Math.abs(v.offsetX-x)>2)||(Math.abs(v.offsetY-y)>2));
  },{x:baseView.offsetX,y:baseView.offsetY},{timeout:7000});
  const afterPan=await read(page);
  assertPhysicsSame(afterPan.rendered,baseline,'native mouse pan');
  assert.ok(Math.abs(afterPan.view.offsetX-baseView.offsetX)>2||Math.abs(afterPan.view.offsetY-baseView.offsetY)>2,
    'trusted background drag changed actual camera translation');
  close(afterPan.view.scale,baseView.scale,1e-6,'mouse pan keeps zoom scale');
  const pointerTrace=await page.evaluate(()=>window.__w02OfflineCameraTrace.pointer);
  assert.ok(pointerTrace.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'&&e.targetCanvas),
    'camera pan begins with trusted mouse pointerdown on the canvas');
  assert.ok(pointerTrace.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='mouse'),
    'camera pan captures the actual browser pointer');
  assert.ok(pointerTrace.some(e=>e.type==='pointermove'&&e.trusted&&e.pointerType==='mouse'&&e.captured),
    'camera pan movement remains captured by the canvas');
  assert.ok(pointerTrace.some(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='mouse'),
    'camera pan ends with trusted pointerup');
  const panCapture=await capture(page,'w02-offline-camera-after-pan');
  const stablePan=await assertCameraStable(page,afterPan.view,'manual pan is not overwritten by an automatic refit');
  row.gestures.pan={status:'PASS_TRUSTED_NATIVE_MOUSE_PAN',start:panStart,end:panEnd,
    pointerTrace,cameraBefore:baseView,cameraAfter:stablePan,screenshot:panCapture,
    physicalStateUnchanged:true};

  // 2. A real wheel event zooms around its actual cursor anchor.
  const wheelPoint={x:Math.round(rect.x+rect.width*.68),y:Math.round(rect.y+rect.height*.43)};
  const wheelLocal={x:wheelPoint.x-rect.x,y:wheelPoint.y-rect.y};
  const beforeWheel=await read(page),wheelView=beforeWheel.view;
  const worldAnchor=screenToWorld(wheelLocal,wheelView);
  const wheelHit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='sf-canvas',wheelPoint);
  assert.equal(wheelHit,true,'wheel cursor is over the actual painted canvas');
  await page.mouse.move(wheelPoint.x,wheelPoint.y);
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(({s})=>{const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.rippleView||'null');
   return v&&v.scale>s*1.05;},{s:wheelView.scale},{timeout:7000});
  const afterWheel=await read(page);
  assertPhysicsSame(afterWheel.rendered,baseline,'cursor-anchored wheel zoom');
  assert.ok(afterWheel.view.scale>wheelView.scale*1.05,'trusted wheel action changes actual camera magnification');
  const anchored=worldToScreen(worldAnchor,afterWheel.view);
  close(anchored.x,wheelLocal.x,.75,'wheel zoom preserves horizontal world anchor under cursor');
  close(anchored.y,wheelLocal.y,.75,'wheel zoom preserves vertical world anchor under cursor');
  const wheelTrace=await page.evaluate(()=>window.__w02OfflineCameraTrace.wheel);
  assert.ok(wheelTrace.some(e=>e.trusted&&e.targetCanvas&&e.deltaY<0),
    'wheel zoom is a trusted actual browser wheel event targeted at the canvas');
  const wheelCapture=await capture(page,'w02-offline-camera-after-wheel');
  const stableWheel=await assertCameraStable(page,afterWheel.view,'manual wheel zoom remains stable');
  row.gestures.wheel={status:'PASS_TRUSTED_CURSOR_ANCHORED_WHEEL_ZOOM',cursor:wheelPoint,localAnchor:wheelLocal,
    worldAnchor,cameraBefore:wheelView,cameraAfter:stableWheel,worldAnchorAfter:anchored,
    wheelTrace,screenshot:wheelCapture,physicalStateUnchanged:true};

  // 3. Two distinct CDP touch contacts exercise the actual Pointer Events pinch path.
  cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const touchRect=await canvas.boundingBox();
  assert.ok(touchRect,'actual offline canvas rectangle available for the two contacts');
  const center={x:Math.round(touchRect.x+touchRect.width*.62),y:Math.round(touchRect.y+touchRect.height*.58)};
  const start=[{id:71,x:center.x-45,y:center.y},{id:72,x:center.x+45,y:center.y}];
  const end=[{id:71,x:center.x-74,y:center.y},{id:72,x:center.x+74,y:center.y}];
  for(const p of start)assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')==='sf-canvas',p),
    true,'each native contact begins on the actual W02 canvas');
  const beforePinch=await read(page),pinchView=beforePinch.view,pinchLocal={x:center.x-touchRect.x,y:center.y-touchRect.y};
  const pinchAnchor=screenToWorld(pinchLocal,pinchView);
  const inputTraceStart=pointerTrace.length;
  await dispatchTouches(cdp,'touchStart',start);
  await page.waitForTimeout(40);
  await dispatchTouches(cdp,'touchMove',end);
  await page.waitForFunction(({s})=>{const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.rippleView||'null');
   return v&&v.scale>s*1.25;},{s:pinchView.scale},{timeout:7000});
  const pinchDuring=await read(page);
  assertPhysicsSame(pinchDuring.rendered,baseline,'two-contact pinch while contacts remain active');
  await dispatchTouches(cdp,'touchEnd',[]);
  await page.waitForTimeout(80);
  await sync(page);
  const afterPinch=await read(page);
  assertPhysicsSame(afterPinch.rendered,baseline,'two-contact pinch after release');
  const touchTrace=await page.evaluate(()=>window.__w02OfflineCameraTrace.pointer);
  const scopedTouch=touchTrace.slice(inputTraceStart).filter(e=>e.pointerType==='touch');
  const downs=scopedTouch.filter(e=>e.type==='pointerdown'&&e.trusted);
  assert.ok(new Set(downs.map(e=>e.pointerId)).size>=2,'two distinct trusted browser touch pointer IDs start the pinch');
  assert.ok(downs.length>=2&&downs.every(e=>e.targetCanvas),'both touch contacts start on the actual canvas');
  const captures=scopedTouch.filter(e=>e.type==='gotpointercapture'&&e.trusted);
  assert.ok(new Set(captures.map(e=>e.pointerId)).size>=2,'the model canvas captures both distinct touch pointers');
  assert.ok(scopedTouch.some(e=>e.type==='pointermove'&&e.trusted&&e.captured),'pinch uses captured native touch movement');
  assert.ok(scopedTouch.filter(e=>e.type==='pointerup'&&e.trusted).length>=2,'both touch pointers are released');
  assert.ok(afterPinch.view.scale>pinchView.scale*1.25,'two-finger distance change zooms the actual camera');
  const afterPinchAnchor=worldToScreen(pinchAnchor,afterPinch.view);
  close(afterPinchAnchor.x,pinchLocal.x,1.0,'pinch preserves midpoint horizontal world anchor');
  close(afterPinchAnchor.y,pinchLocal.y,1.0,'pinch preserves midpoint vertical world anchor');
  const pinchCapture=await capture(page,'w02-offline-camera-after-two-contact-pinch');
  const stablePinch=await assertCameraStable(page,afterPinch.view,'manual pinch zoom remains stable');
  row.gestures.pinch={status:'PASS_TWO_TRUSTED_TOUCH_CONTACTS_AND_ANCHORED_PINCH',center,contacts:{start,end},
    cameraBefore:pinchView,cameraDuring:pinchDuring.view,cameraAfter:stablePinch,
    anchorWorld:pinchAnchor,anchorScreenAfter:afterPinchAnchor,pointerTrace:scopedTouch,
    screenshot:pinchCapture,physicalStateUnchanged:true,hardwareTouch:'NOT_RUN_CDP_BROWSER_TOUCH_ONLY'};

  // 4. A separate trusted double-click is camera reset, not the model reset.
  const resetPoint=await pointOnCanvas(page,touchRect,[[.12,.12],[.88,.12],[.12,.88],[.88,.88],[.50,.15],[.50,.85]],'separate camera reset');
  const beforeReset=await read(page);
  assertPhysicsSame(beforeReset.rendered,baseline,'camera reset precondition');
  const resetTraceStart=(await page.evaluate(()=>window.__w02OfflineCameraTrace.dblclick)).length;
  await page.mouse.move(resetPoint.x,resetPoint.y);
  await page.mouse.dblclick(resetPoint.x,resetPoint.y,{delay:90});
  await page.waitForFunction(({scale,offsetX,offsetY})=>{const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.rippleView||'null');
   return v&&Math.abs(v.scale-scale)<1e-5&&Math.abs(v.offsetX-offsetX)<1e-4&&Math.abs(v.offsetY-offsetY)<1e-4;},
   {scale:baseView.scale,offsetX:baseView.offsetX,offsetY:baseView.offsetY},{timeout:10000});
  await page.waitForTimeout(120);
  await sync(page);
  const reset=await read(page);
  assertPhysicsSame(reset.rendered,baseline,'camera-only double-click reset');
  close(reset.view.scale,baseView.scale,1e-5,'separate camera reset restores original scale');
  close(reset.view.offsetX,baseView.offsetX,1e-4,'separate camera reset restores original horizontal camera origin');
  close(reset.view.offsetY,baseView.offsetY,1e-4,'separate camera reset restores original vertical camera origin');
  const dbl=await page.evaluate(()=>window.__w02OfflineCameraTrace.dblclick);
  assert.ok(dbl.length>resetTraceStart&&dbl.slice(resetTraceStart).some(e=>e.trusted),
    'camera reset is a trusted distinct native double-click event');
  row.gestures.reset={status:'PASS_SEPARATE_CAMERA_RESET_WITH_PHYSICAL_STATE_PRESERVED',point:resetPoint,
    cameraBefore:beforeReset.view,cameraAfter:reset.view,events:dbl.slice(resetTraceStart),
    screenshot:await capture(page,'w02-offline-camera-after-reset'),physicalStateUnchanged:true,
    modelResetButtonUsed:false};
  row.events=await page.evaluate(()=>window.__w02OfflineCameraTrace);
  assert.deepEqual(row.browserErrors,[],'no page or browser console errors');
  assert.deepEqual(row.network,[],'disconnected file origin made no HTTP(S) requests');
  row.status='PASS_DISCONNECTED_NATIVE_CAMERA_GESTURES_WITH_WAVE_STATE_PRESERVED';
 }catch(error){
  row.status='RED';row.error=String(error?.stack||error);
  if(page&&!page.isClosed()){
   try{row.failureState=await read(page);}catch{}
   try{row.failureTrace=await page.evaluate(()=>window.__w02OfflineCameraTrace||null);}catch{}
   try{row.failureScreenshot=await capture(page,'w02-offline-camera-failure');}catch{}
  }
 }finally{
  if(cdp)await cdp.detach().catch(()=>{});
  if(context)await context.close().catch(()=>{});
 }
 return row;
}
async function main(){
 if(report.errors.length)throw new Error(report.errors.join('\n'));
 const exported=await exportStandalone();
 if(!exported)throw new Error('W02 standalone export failed');
 const browser=await launchBrowser();
 try{report.browser=browser.version();report.result=await runFile(browser,exported);}
 finally{await browser.close().catch(()=>{});}
 report.overall=report.result?.status==='PASS_DISCONNECTED_NATIVE_CAMERA_GESTURES_WITH_WAVE_STATE_PRESERVED'?
  'PASS_SCOPED_FILE_CAMERA_GESTURES_ONLY':'HOLD';
}
try{await main();}
catch(error){report.overall='HOLD';report.errors.push(String(error?.stack||error));}
finally{
 report.completedAt=new Date().toISOString();
 const reportPath=path.join(OUT,'report.json');
 fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(reportPath))+'  report.json\n');
 console.log(JSON.stringify({overall:report.overall,source:SOURCE_COMMIT,product:PRODUCT_SOURCE,
  prerequisite:report.prerequisite,export:report.export,result:report.result?.status,error:report.result?.error,
  errors:report.errors},null,2));
}
if(report.overall!=='PASS_SCOPED_FILE_CAMERA_GESTURES_ONLY')process.exitCode=1;
