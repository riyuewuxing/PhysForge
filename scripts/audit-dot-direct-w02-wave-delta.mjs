import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// A bounded W02 delta: propagate one genuinely changed classroom refraction
// input (n=1.75 -> 1.80) through the real scalar FDTD engine and its finite
// receiver in both approved browser hosts. Web camera gestures are checked
// natively at t=0. File-origin camera gestures are deliberately NOT claimed.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='b329bfa801c8e8ccd63508860799193b1ef566d7';
const MODEL='wave-2d-ripple-fdtd';
const PRESET='fdtd-refraction-snell';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-wave-delta');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SCOPE=process.env.PHYSFORGE_W02_WAVE_SCOPE||'all';
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const close=(a,e,t,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-e)<=t,label+': got '+a+', expected '+e+' ± '+t);
const PARAMS=['mode','wavelengthCells','waveSpeed','amplitude','slitWidthCells','slitSepCells','refractiveIndexN'];
const SOURCES=[
 'simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
 'simulations/wave-2d-ripple-fdtd/engine.ts',
 'simulations/wave-2d-ripple-fdtd/plugin.ts',
 'simulations/wave-2d-ripple-fdtd/presets.ts',
 'apps/web/src/components/SimulationStage.tsx',
 'apps/singlefile-exporter/src/SingleFileApp.tsx',
 'docs/v4-w02-dot-refraction-strict-closure.json',
 'docs/final-parallel/direct-manipulation-dot/RECEIPT_R182_W02_E02_M11_EXACT.md'
];
const report={
 schema:'physforge.dot-direct.w02-wave-delta.v1',
 scope:'Only fdtd-refraction-snell after the already-scoped native n=1.75 to n=1.80 edit; true finite-window scalar FDTD receiver in web and disconnected file.',
 fixedBaseline:BASE,sourceCommit:SOURCE_COMMIT,productSource:PRODUCT_SOURCE,proofScope:SCOPE,
 hostClaims:{web:false,file:false},build:null,browser:null,sourceFiles:[],exports:[],hosts:[],
 camera:{web:{status:'NOT_RUN'},file:{status:'NOT_RUN'}},errors:[],
 limitations:[
  'This is the model’s idealized scalar acoustic-wave FDTD analogy, not a hydrodynamic water-wave or real-world propagation claim.',
  'Only one changed classroom refraction value is propagated; no whole-field convergence, energy-flux, or steady-state claim is made.',
  'Historical n=1.75 refraction, double-slit, obstacle, and invalid-overlap evidence is reused and not replayed.',
  'Standalone source at this baseline does not opt W02 into native camera gestures; no file-origin camera result is claimed.',
  'This script is a scoped delta receipt only, not formal V4 admission, the full W02 model matrix, physical touch hardware, or global L3.'
 ],
 openGates:['Full W02 parameter/mode/preset and visual-role review remains open.',
  'Standalone W02 file-origin native background pan/wheel camera is not enabled at this source baseline.']
};
fs.mkdirSync(OUT,{recursive:true});
const sourceText={};
for(const rel of SOURCES){
 const abs=path.join(ROOT,rel);
 if(!fs.existsSync(abs)){report.errors.push('missing source file: '+rel);continue;}
 const bytes=fs.readFileSync(abs),text=bytes.toString('utf8');
 report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes)});
 if(rel.endsWith('SingleFileApp.tsx'))sourceText.singlefile=text;
}
const cameraPolicy=(sourceText.singlefile||'').match(/const nativeCameraGestures=([^;]+);/);
const fileCameraEnabled=!!cameraPolicy&&/\brippleSlice\b/.test(cameraPolicy[1]);
report.camera.file={
 status:fileCameraEnabled?'CAPABILITY_PRESENT_NOT_RUN':'NOT_RUN_NO_NATIVE_GESTURE_OPT_IN',
 sourceExpression:cameraPolicy?cameraPolicy[1].trim():'NOT_FOUND',
 reason:fileCameraEnabled?'A camera-capable offline W02 fixture would still need a native runtime gesture run.':
  'The exact standalone host gate excludes rippleSlice; neither pan pointer state nor a wheel handler is installed for W02.'
};
if(!/^[0-9a-f]{40}$/i.test(PRODUCT_SOURCE))report.errors.push('PHYSFORGE_PRODUCT_SHA is not a full commit SHA');
if(!/^[0-9a-f]{40}$/i.test(SOURCE_COMMIT))report.errors.push('source audit commit is not a full SHA');
if(SCOPE!=='all'&&SCOPE!=='web'&&SCOPE!=='file')report.errors.push('unsupported PHYSFORGE_W02_WAVE_SCOPE: '+SCOPE);
const cid=file=>file?'sf-canvas':'simulation-canvas';
const pid=(file,key)=>(file?'sf-param-':'param-slider-')+key;
const by=(page,id)=>page.getByTestId(id);
const sync=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async(page,file)=>by(page,cid(file)).evaluate(el=>({
 rendered:JSON.parse(el.dataset.rippleRendered||'null'),
 view:JSON.parse(el.dataset.rippleView||'null'),
 rect:el.getBoundingClientRect().toJSON(),
 buffer:[el.width,el.height]
}));
const paramsOf=r=>Object.fromEntries(PARAMS.filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
function assertT0(r,label,n=1.75){
 assert.ok(r,label+' actual rendered sample exists');
 assert.equal(r.mode,'refraction-prism',label+' actual selected physical mode');
 close(r.refractiveIndexN,n,1e-9,label+' starts at the exact expected index');
 close(r.waveSpeed,1,1e-9,label+' stock reference speed');
 close(r.wavelengthCells,11,0,label+' stock source wavelength cells');
 close(r.amplitude,1,1e-9,label+' stock source amplitude');
 close(r.fieldTime,0,1e-12,label+' starts at actual field time zero');
 close(r.stepsRun,0,0,label+' starts before the first internal FDTD step');
 close(r.screenAverageSamples,0,0,label+' has no pre-propagation receiver sample');
 assert.equal(r.centerScreenIntensity,undefined,label+' has no fabricated t=0 finite-screen mean');
 assert.ok(r.geometry?.valid===true,label+' has the actual valid slanted-interface geometry');
 assert.equal(r.geometry.boundaryI.length,150,label+' renders all 150 actual interface-grid columns');
}
function assertPhysicalReadback(r,n,label){
 assert.ok(r,label+' actual rendered state exists');
 assert.equal(r.mode,'refraction-prism',label+' remains in refraction mode');
 close(r.refractiveIndexN,n,1e-9,label+' actual local refractive index');
 close(r.waveSpeed,1,1e-9,label+' actual incident-medium speed c0');
 close(r.frequency,1/.55,1e-9,label+' independently invariant f=c0/lambda0');
 close(r.transmittedSpeed,1/n,1e-9,label+' independent region speed c2=c0/n');
 close(r.transmittedWavelength,.55/n,1e-9,label+' independent region wavelength lambda2=lambda0/n at fixed f');
 close(r.incidentWavelength,.55,1e-9,label+' actual incident wavelength');
 assert.ok(r.geometry?.valid===true&&r.geometry.boundaryI.length===150,label+' actual valid interface remains rendered');
 const expectedBoundary=Array.from({length:150},(_,j)=>68+Math.round((j-75)*.35));
 assert.deepEqual(r.geometry.boundaryI,expectedBoundary,label+' exact independent 150-row piecewise-medium boundary');
}
function assertReceiver(r,label){
 const dx=.05,c0=1,n=1.8,lambda=.55;
 const straight= Math.hypot((178-22)*dx,(150/2-16)*dx)/c0*n;
 const expectedAverageStart=straight+2*lambda/c0;
 close(r.averageStartTime,expectedAverageStart,1e-8,label+' engine’s conservative nominal receiver-window gate (not an exact arrival claim)');
 close(r.solverDt,1/240,1e-12,label+' observed actual stable internal step for this 1 m/s preset');
 assert.ok(r.fieldTime>=r.averageStartTime,label+' has crossed the model’s declared averaging gate');
 assert.ok(r.stepsRun>=Math.ceil(r.averageStartTime/r.solverDt),label+' has executed real internal FDTD ticks through the sample window');
 const first=Math.ceil(r.averageStartTime/r.solverDt);
 assert.equal(r.screenAverageSamples,r.stepsRun-first+1,label+' sample count matches every actual internal time step after the gate');
 assert.ok(Number.isFinite(r.maxAmplitude)&&r.maxAmplitude>0,label+' actual solved field is finite and nonzero');
 assert.ok(Number.isFinite(r.peakScreenIntensity)&&r.peakScreenIntensity>0,label+' actual finite receiver has a nonzero measured mean-square profile');
 assert.ok(Number.isFinite(r.centerScreenIntensity)&&r.centerScreenIntensity>=0,label+' center receiver is an actual finite mean-square readout');
 assert.ok(Array.isArray(r.screenField)&&r.screenField.length===150&&r.screenField.every(Number.isFinite),label+' exports 150 actual instantaneous screen-field samples');
 assert.ok(Array.isArray(r.screenIntensity)&&r.screenIntensity.length===150&&r.screenIntensity.every(x=>Number.isFinite(x)&&x>=0),label+' exports 150 actual accumulated finite-window mean-square samples');
 return {actualFieldTime:r.fieldTime,stepsRun:r.stepsRun,solverDt:r.solverDt,averageStartTime:r.averageStartTime,
  screenAverageSamples:r.screenAverageSamples,screenDistanceM:5.5,maxAmplitude:r.maxAmplitude,
  centerScreenIntensity:r.centerScreenIntensity,peakScreenIntensity:r.peakScreenIntensity,
  screenFieldLInfinity:Math.max(...r.screenField.map(Math.abs)),
  screenMeanSquareLInfinity:Math.max(...r.screenIntensity),
  physicalOracle:{frequencyHz:1/.55,transmittedSpeedMPerS:1/1.8,transmittedWavelengthM:.55/1.8}};
}
async function waitParam(page,file,key,value){
 await page.waitForFunction(({id,want})=>{const e=document.querySelector('[data-testid="'+id+'"]');
  return e&&Number.isFinite(Number(e.value))&&Math.abs(Number(e.value)-want)<1e-7;},
  {id:pid(file,key),want:value},{timeout:12000});
}
async function applyScalar(page,key,value){
 const trigger=by(page,'direct-scalar-refraction-medium');
 await trigger.waitFor({state:'visible',timeout:12000});
 const buttonBounds=await trigger.boundingBox();
 assert.ok(buttonBounds&&buttonBounds.width>0&&buttonBounds.height>0,'object-local refraction scalar control has visible painted bounds');
 await trigger.click();
 const input=by(page,'direct-scalar-value-'+key);
 await input.waitFor({state:'visible',timeout:6000});
 await input.fill(String(value));
 await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
 return {buttonBounds};
}
async function capture(page,file,name){
 const canvas=await by(page,cid(file)).screenshot({animations:'disabled'});
 const full=await page.screenshot({animations:'disabled'});
 const canvasPath=name+'.canvas.png',pagePath=name+'.page.png';
 fs.writeFileSync(path.join(OUT,canvasPath),canvas);fs.writeFileSync(path.join(OUT,pagePath),full);
 return {canvas:{file:canvasPath,bytes:canvas.length,sha256:SHA(canvas)},
  page:{file:pagePath,bytes:full.length,sha256:SHA(full)},viewport:page.viewportSize()};
}
function watch(page,host,origin,row){
 page.on('pageerror',e=>row.browserErrors.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')row.browserErrors.push('console: '+m.text());});
 page.on('request',request=>{
  if(/^https?:/.test(request.url())&&(host==='file'||new URL(request.url()).origin!==origin))row.network.push(request.url());
 });
 page.on('response',response=>{if(response.status()>=400)row.browserErrors.push(response.status()+' '+response.url());});
}
async function installCameraTrace(page){
 await page.evaluate(()=>{
  const canvas=document.querySelector('[data-testid="simulation-canvas"]');
  window.__w02WaveCameraTrace={pointer:[],wheel:[]};
  for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','lostpointercapture','pointercancel'])
   document.addEventListener(type,e=>{
    if(e.target===canvas||canvas?.hasPointerCapture?.(e.pointerId))
     window.__w02WaveCameraTrace.pointer.push({type,trusted:e.isTrusted,targetCanvas:e.target===canvas,
      pointerId:e.pointerId,captured:canvas?.hasPointerCapture?.(e.pointerId)??false,x:e.clientX,y:e.clientY});
   },true);
  document.addEventListener('wheel',e=>{
   if(e.target===canvas||canvas?.contains(e.target))
    window.__w02WaveCameraTrace.wheel.push({trusted:e.isTrusted,targetCanvas:e.target===canvas,deltaY:e.deltaY,x:e.clientX,y:e.clientY});
  },true);
 });
}
async function runWebCamera(page){
 const canvas=by(page,'simulation-canvas'),box=await canvas.boundingBox();
 assert.ok(box&&box.width>200&&box.height>200,'actual painted W02 canvas has usable camera gesture area');
 const candidates=[[.07,.08],[.93,.08],[.07,.92],[.93,.92],[.1,.5],[.9,.5]];
 let point=null;
 for(const [fx,fy] of candidates){
  const p={x:box.x+box.width*fx,y:box.y+box.height*fy};
  const hit=await page.evaluate(({x,y})=>{const e=document.elementFromPoint(x,y);return {canvas:e?.getAttribute('data-testid')==='simulation-canvas',cursor:e?getComputedStyle(e).cursor:null};},p);
  if(hit.canvas&&hit.cursor!=='pointer'){point=p;break;}
 }
 assert.ok(point,'found an unobscured actual canvas point outside direct handles');
 const before=await read(page,false),r0=before.rendered,v0=before.view;
 assertT0(r0,'Web camera after actual local edit',1.8);
 await installCameraTrace(page);
 await page.mouse.move(point.x,point.y);
 await page.waitForTimeout(60);
 const cursor=await canvas.evaluate(e=>getComputedStyle(e).cursor);
 assert.notEqual(cursor,'pointer','camera start point is not a direct-manipulation handle');
 const from={x:point.x,y:point.y},to={x:point.x+44,y:point.y+27};
 await page.mouse.down();
 try{await page.mouse.move(to.x,to.y,{steps:10});}finally{await page.mouse.up();}
 await page.waitForFunction(({x,y})=>{const e=document.querySelector('[data-testid="simulation-canvas"]');
  const v=JSON.parse(e?.dataset.rippleView||'null');return v&&((Math.abs(v.offsetX-x)>2)||(Math.abs(v.offsetY-y)>2));},
  {x:v0.offsetX,y:v0.offsetY},{timeout:6000});
 const pan=await read(page,false),p0=pan.view;
 assert.ok(Math.abs(p0.offsetX-v0.offsetX)>2||Math.abs(p0.offsetY-v0.offsetY)>2,'trusted background drag actually pans the renderer camera');
 const pointer=await page.evaluate(()=>window.__w02WaveCameraTrace?.pointer||[]);
 assert.ok(pointer.some(e=>e.type==='pointerdown'&&e.trusted&&e.targetCanvas),'pan begins with a trusted pointer on the actual canvas');
 assert.ok(pointer.some(e=>e.type==='gotpointercapture'&&e.trusted),'native pan obtains canvas pointer capture');
 assert.ok(pointer.some(e=>e.type==='pointermove'&&e.trusted&&e.targetCanvas&&e.captured),'native pan movement is captured by the canvas');
 assert.ok(pointer.some(e=>e.type==='pointerup'&&e.trusted),'native pan ends with trusted pointer-up');
 close(pan.rendered.fieldTime,0,1e-12,'pan does not advance physical time');
 close(pan.rendered.stepsRun,0,0,'pan does not run the solver');
 close(pan.rendered.refractiveIndexN,1.8,1e-9,'pan preserves edited model parameter');
 const panCapture=await capture(page,false,'w02-refraction-n18-web-camera-pan');
 const wheelAt={x:box.x+box.width*.5,y:box.y+box.height*.5};
 await page.mouse.move(wheelAt.x,wheelAt.y);
 await page.mouse.wheel(0,-100);
 await page.waitForFunction(({scale})=>{const e=document.querySelector('[data-testid="simulation-canvas"]');
  const v=JSON.parse(e?.dataset.rippleView||'null');return v&&v.scale>scale*1.01;},
  {scale:p0.scale},{timeout:6000});
 const zoomed=await read(page,false);
 assert.ok(zoomed.view.scale>p0.scale*1.01,'trusted cursor-wheel zoom changes the actual camera scale');
 const wheel=await page.evaluate(()=>window.__w02WaveCameraTrace?.wheel||[]);
 assert.ok(wheel.some(e=>e.trusted&&e.deltaY<0),'wheel zoom comes from a trusted negative-delta browser event');
 close(zoomed.rendered.fieldTime,0,1e-12,'camera zoom does not advance physical time');
 close(zoomed.rendered.stepsRun,0,0,'camera zoom does not run the solver');
 close(zoomed.rendered.refractiveIndexN,1.8,1e-9,'camera zoom preserves the edited physical parameter');
 const zoomCapture=await capture(page,false,'w02-refraction-n18-web-camera-zoom');
 return {status:'PASS_WEB_NATIVE_BACKGROUND_PAN_AND_WHEEL_ZOOM',start:from,end:to,
  cameraBefore:v0,cameraAfterPan:p0,cameraAfterWheel:zoomed.view,pointerTrace:pointer,wheelTrace:wheel,
  panScreenshot:panCapture,zoomScreenshot:zoomCapture,physicalStatePreserved:true};
}
async function selectWebPreset(page){
 await by(page,'preset-select').selectOption(PRESET);
 await page.waitForFunction(()=>{const c=document.querySelector('[data-testid="simulation-canvas"]');
  const s=JSON.parse(c?.dataset.rippleRendered||'null');return s?.mode==='refraction-prism'&&s?.fieldTime===0;},null,{timeout:18000});
}
async function playButton(page,file){
 return file?by(page,'sf-play-pause'):page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
}
async function runHost(browser,host,origin,exported){
 const file=host==='file',row={host:file?'file:// disconnected standalone':'public web',preset:PRESET,status:'HOLD',browserErrors:[],network:[]};
 let context,page;
 try{
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',
   serviceWorkers:'block',offline:file});
  page=await context.newPage();page.setDefaultTimeout(18000);watch(page,host,origin,row);
  if(file){
   assert.ok(exported?.url,'exact W02 standalone export exists');
   await page.goto(exported.url,{waitUntil:'domcontentloaded'});
   await by(page,'singlefile-shell').waitFor({state:'visible',timeout:15000});
   await by(page,'sf-canvas').waitFor({state:'visible',timeout:15000});
   assert.match(page.url(),/^file:/,'real standalone file origin');
  }else{
   await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,
    MODEL,{timeout:20000});
   await selectWebPreset(page);
  }
  await sync(page);
  const pre=await read(page,file);assertT0(pre.rendered,row.host+' stock before edit');
  await waitParam(page,file,'refractiveIndexN',1.75);
  row.before={params:paramsOf(pre.rendered),fieldTime:pre.rendered.fieldTime,stepsRun:pre.rendered.stepsRun,
   averageStartTime:pre.rendered.averageStartTime,view:pre.view,canvasRect:pre.rect,buffer:pre.buffer};
  row.beforeScreenshot=await capture(page,file,'w02-refraction-n18-'+(file?'file':'web')+'-before');
  row.scalarInput=await applyScalar(page,'refractiveIndexN',1.8);
  await waitParam(page,file,'refractiveIndexN',1.8);
  await page.waitForFunction(({id})=>{const e=document.querySelector('[data-testid="'+id+'"]');
   const s=JSON.parse(e?.dataset.rippleRendered||'null');return s?.refractiveIndexN===1.8&&s?.fieldTime===0&&s?.stepsRun===0;},
   {id:cid(file)},{timeout:12000});
  await sync(page);
  const edited=await read(page,file);
  assertPhysicalReadback(edited.rendered,1.8,row.host+' direct n=1.8 edit');
  close(edited.rendered.fieldTime,0,1e-12,row.host+' direct input preserves initial time');
  close(edited.rendered.stepsRun,0,0,row.host+' direct input does not secretly step solver');
  close(edited.rendered.screenAverageSamples,0,0,row.host+' direct input does not fabricate a receiver mean');
  row.afterDirectInput={params:paramsOf(edited.rendered),fieldTime:edited.rendered.fieldTime,stepsRun:edited.rendered.stepsRun,
   transmittedSpeed:edited.rendered.transmittedSpeed,transmittedWavelength:edited.rendered.transmittedWavelength,
   frequency:edited.rendered.frequency,geometry:edited.rendered.geometry};
  row.inputScreenshot=await capture(page,file,'w02-refraction-n18-'+(file?'file':'web')+'-after-input');
  if(!file){
   try{row.camera=await runWebCamera(page);}
   catch(error){row.camera={status:'HOLD_WEB_CAMERA',error:String(error?.stack||error),
    trace:await page.evaluate(()=>window.__w02WaveCameraTrace||null)};}
   report.camera.web=row.camera;
  }
  const play=await playButton(page,file);
  assert.equal(await play.isDisabled(),false,row.host+' actual FDTD Play control is enabled');
  await play.click();
  await page.waitForFunction(({id})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
   return s?.mode==='refraction-prism'&&s?.refractiveIndexN===1.8&&Number(s.screenAverageSamples)>0&&
    Number(s.fieldTime)>=Number(s.averageStartTime)&&Array.isArray(s.screenIntensity);},
   {id:cid(file)},{timeout:90000,polling:100});
  await play.click();
  await page.waitForTimeout(180);
  await sync(page);
  const propagated=await read(page,file),r=propagated.rendered;
  assertPhysicalReadback(r,1.8,row.host+' propagated readback');
  row.receiver=assertReceiver(r,row.host+' actual FDTD result');
  row.propagated={params:paramsOf(r),outerTime:r.outerTime,fieldTime:r.fieldTime,stepsRun:r.stepsRun,
   screenAverageSamples:r.screenAverageSamples,averageFirstTime:r.averageFirstTime,averageStartTime:r.averageStartTime,
   centerScreenDisplacement:r.centerScreenDisplacement,centerScreenIntensity:r.centerScreenIntensity,
   peakScreenIntensity:r.peakScreenIntensity,screenField:r.screenField,screenIntensity:r.screenIntensity,
   geometry:r.geometry,view:propagated.view,canvasRect:propagated.rect,buffer:propagated.buffer};
  row.finalScreenshot=await capture(page,file,'w02-refraction-n18-'+(file?'file':'web')+'-propagated');
  assert.deepEqual(row.browserErrors,[],'no browser console/page errors');
  assert.deepEqual(row.network,[],'no external network requests or file-host HTTP activity');
  row.status='PASS_SCOPED_N18_TRUE_FDTD_FINITE_RECEIVER';
 }catch(error){
  row.status='RED';row.error=String(error?.stack||error);
  if(page&&!page.isClosed()){
   try{row.failure=await read(page,file);}catch{}
   try{row.failureScreenshot=await capture(page,file,'w02-refraction-n18-'+(file?'file':'web')+'-failure');}catch{}
   try{row.cameraTrace=await page.evaluate(()=>window.__w02WaveCameraTrace||null);}catch{}
  }
 }finally{if(context)await context.close().catch(()=>{});}
 return row;
}
async function exportStandalone(){
 const output=path.join(OUT,'standalone-fdtd-refraction-n18.html');
 try{
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
   '--model='+MODEL,'--preset='+PRESET,'--out='+output],
   {cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(output))throw new Error('exporter exited without exact-preset W02 HTML');
  const bytes=fs.readFileSync(output);
  const entry={model:MODEL,preset:PRESET,path:path.relative(ROOT,output),bytes:bytes.length,sha256:SHA(bytes),
   stdout:stdout.trim().slice(-1500),status:'BUILT'};
  report.exports.push(entry);return {url:pathToFileURL(output).href,entry};
 }catch(error){
  report.exports.push({model:MODEL,preset:PRESET,status:'BUILD_HOLD',error:String(error?.stderr||error?.stack||error).slice(0,4000)});
  return null;
 }
}
function verifyBuildProvenance(){
 const file=path.join(DIST,'t02-build-provenance.json');
 if(!fs.existsSync(file))return {status:'HOLD',reason:'Missing exact web build provenance file'};
 const provenance=JSON.parse(fs.readFileSync(file,'utf8')),index=path.join(DIST,'index.html');
 if(!fs.existsSync(index))return {status:'HOLD',reason:'Missing web index'};
 const indexSha=SHA(fs.readFileSync(index)),files=[];
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(ent=>{
  const abs=path.join(dir,ent.name),rel=path.relative(DIST,abs);
  return ent.isDirectory()?walk(abs):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(abs))]];
 });
 for(const item of walk(DIST))files.push(item);
 const distSha=SHA(Buffer.from(JSON.stringify(files)));
 return {status:provenance.source===PRODUCT_SOURCE&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:distSha,sourceMatchesProduct:provenance.source===PRODUCT_SOURCE};
}
let browser,server,origin;
try{
 if(report.errors.length)throw new Error(report.errors.join('\n'));
 if(fileCameraEnabled)report.openGates=report.openGates.filter(x=>!x.includes('file-origin'));
 if(SCOPE!=='file'){
  report.build=verifyBuildProvenance();
  if(report.build.status!=='VERIFIED')throw new Error('exact public web build provenance is not verified: '+JSON.stringify(report.build));
  const started=await startDistServer();server=started.server;origin=started.origin;report.hostClaims.web=true;
 }
 browser=await launchBrowser();report.browser=browser.version();
 const includeWeb=SCOPE!=='file',includeFile=SCOPE!=='web';
 if(includeWeb)report.hosts.push(await runHost(browser,'web',origin,null));
 if(includeFile){
  const exported=await exportStandalone();
  if(exported){report.hostClaims.file=true;report.hosts.push(await runHost(browser,'file',null,exported));}
  else report.hosts.push({host:'file:// disconnected standalone',preset:PRESET,status:'HOLD_EXPORT'});
 }
 const expected=(includeWeb?1:0)+(includeFile?1:0);
 const passed=report.hosts.filter(x=>x.status==='PASS_SCOPED_N18_TRUE_FDTD_FINITE_RECEIVER').length;
 const cameraPassed=!includeWeb||report.camera.web.status==='PASS_WEB_NATIVE_BACKGROUND_PAN_AND_WHEEL_ZOOM';
 report.overall=report.hosts.length===expected&&passed===expected&&cameraPassed?(SCOPE==='web'?'PASS_SCOPED_N18_TRUE_FDTD_WEB_ONLY':SCOPE==='file'?'PASS_SCOPED_N18_TRUE_FDTD_FILE_ONLY':'PASS_SCOPED_N18_TRUE_FDTD_WEB_FILE'):'HOLD';
 if(SCOPE==='all'&&report.overall.startsWith('PASS')&&report.camera.web.status==='PASS_WEB_NATIVE_BACKGROUND_PAN_AND_WHEEL_ZOOM'&&!fileCameraEnabled)
  report.overall='PASS_SCOPED_N18_TRUE_FDTD_WEB_FILE_WITH_FILE_CAMERA_OPEN_GATE';
}catch(error){report.overall='HOLD';report.errors.push(String(error?.stack||error));}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(resolve=>server.close(resolve));
 report.completedAt=new Date().toISOString();
 const reportPath=path.join(OUT,'report.json');
 fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(reportPath))+'  report.json\n');
 console.log(JSON.stringify({overall:report.overall,source:SOURCE_COMMIT,product:PRODUCT_SOURCE,
  build:report.build,camera:report.camera,hosts:report.hosts.map(x=>({host:x.host,status:x.status,error:x.error})),
  exports:report.exports.map(x=>({status:x.status,sha256:x.sha256})),errors:report.errors},null,2));
}
if(report.overall==='HOLD'||report.hosts.some(x=>x.status==='RED'||x.status==='HOLD_EXPORT'))process.exitCode=1;
