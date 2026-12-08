import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02 stock-delta audit only. This script validates four remaining, benign
// classroom cases at the initial physical state; it intentionally does not
// infer or assert any propagated wave outcome.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='c8027e9d1f81423feb9cde749d111e3e44d4a313';
const MODEL='wave-2d-ripple-fdtd';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-stock-delta');
const DIST=path.resolve(ROOT,'apps/web/dist');
const PROOF_SCOPE=process.env.PHYSFORGE_W02_PROOF_SCOPE||'all';
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SHA=bytes=>createHash('sha256').update(bytes).digest('hex');
const close=(actual,expected,tolerance,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,
  label+': got '+actual+', expected '+expected+' ± '+tolerance);
const PARAMS=['mode','wavelengthCells','waveSpeed','amplitude','slitSepCells','slitWidthCells','refractiveIndexN'];
const CASES=[
  {id:'single-slit-width-8-to-10',preset:'fdtd-single-slit-diffraction',mode:'single-slit',direct:'slit-width',
   before:{mode:'single-slit',wavelengthCells:12,waveSpeed:1,amplitude:1,slitWidthCells:8},
   key:'slitWidthCells',target:10},
  {id:'obstacle-half-width-5-to-8',preset:'fdtd-obstacle-shadow-bend',mode:'obstacle-diffraction',direct:'obstacle-half-width',
   before:{mode:'obstacle-diffraction',wavelengthCells:12,waveSpeed:1,amplitude:1,slitWidthCells:5},
   key:'slitWidthCells',target:8},
  {id:'refraction-index-1_75-to-1_8',preset:'fdtd-refraction-snell',mode:'refraction-prism',direct:'scalar',
   group:'refraction-medium',before:{mode:'refraction-prism',wavelengthCells:11,waveSpeed:1,amplitude:1,refractiveIndexN:1.75},
   key:'refractiveIndexN',target:1.8},
  {id:'fast-double-slit-separation-30-to-34',preset:'fdtd-double-slit-fast',mode:'double-slit',direct:'slit-sep',
   before:{mode:'double-slit',wavelengthCells:10,waveSpeed:2,amplitude:1,slitWidthCells:5,slitSepCells:30},
   key:'slitSepCells',target:34}
];
const sourcePaths=[
 'simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
 'simulations/wave-2d-ripple-fdtd/engine.ts',
 'simulations/wave-2d-ripple-fdtd/plugin.ts',
 'simulations/wave-2d-ripple-fdtd/presets.ts',
 'simulations/wave-2d-ripple-fdtd/directManipulation.test.ts'
];
const report={
 schema:'physforge.dot-direct.w02-stock-delta.v1',scope:'W02 four uncovered safe classroom stock rows only',
 fixedBaseline:BASE,sourceCommit:SOURCE_COMMIT,productSource:PRODUCT_SOURCE,proofScope:PROOF_SCOPE,
 hostClaims:{web:false,file:false},browser:null,build:null,sourceFiles:[],exports:[],rows:[],errors:[],
 limitations:['Only t=0 geometry and direct-input readbacks are asserted.',
  'No wave propagation, screen intensity, diffraction result, refracted phase, or steady-state outcome is claimed.',
  'The separately supplied Web static evidence 4c37e0edd0470ed69944dfd48c9f164c313a804c is reused and not replayed.'],
 waveOutcomes:{status:'NOT_CLAIMED',reason:'This packet is a direct-input/initial-geometry delta audit; no propagation was run.'}
};
fs.mkdirSync(OUT,{recursive:true});
for(const rel of sourcePaths){
 const abs=path.join(ROOT,rel);
 if(!fs.existsSync(abs)){report.errors.push('missing source file: '+rel);continue;}
 const bytes=fs.readFileSync(abs);
 report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes)});
}
if(!/^[0-9a-f]{40}$/i.test(PRODUCT_SOURCE))report.errors.push('PHYSFORGE_PRODUCT_SHA is not a full commit SHA');
const cId=file=>file?'sf-canvas':'simulation-canvas';
const paramId=(file,key)=>(file?'sf-param-':'param-slider-')+key;
const by=(page,id)=>page.getByTestId(id);
const syncUI=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async(page,file=false)=>by(page,cId(file)).evaluate(el=>({
 rendered:JSON.parse(el.dataset.rippleRendered||'null'),
 view:JSON.parse(el.dataset.rippleView||'null'),
 rect:el.getBoundingClientRect().toJSON(),
 canvas:[el.width,el.height]
}));
function stateParams(s){
 const out={};
 for(const k of PARAMS)if(s[k]!==undefined)out[k]=s[k];
 return out;
}
function assertInitial(s,expected,label){
 assert.ok(s.rendered,'missing actual rendered W02 sample: '+label);
 const r=s.rendered;
 assert.equal(r.mode,expected.mode,label+' selected actual mode');
 for(const [k,v] of Object.entries(expected))if(k!=='mode')close(r[k],v,1e-9,label+' preset '+k);
 close(r.fieldTime,0,1e-12,label+' begins at actual physical field time zero');
 close(r.stepsRun,0,0,label+' begins before any FDTD tick');
 close(r.screenAverageSamples,0,0,label+' has no invented screen average at t=0');
 assert.equal(r.centerScreenIntensity,undefined,label+' has no pre-window intensity');
 assert.ok(s.view&&Number.isFinite(s.view.scale)&&s.view.scale>0,label+' exposes actual renderer viewport');
 assert.ok(s.rect.width>0&&s.rect.height>0,label+' has actual painted canvas bounds');
 return r;
}
async function waitState(page,file,predicate,label){
 await page.waitForFunction(({id,predicateText})=>{
  const c=document.querySelector('[data-testid="'+id+'"]');
  const s=JSON.parse(c?.dataset.rippleRendered||'null');
  if(!s)return false;
  try{return Function('s','return ('+predicateText+')')(s);}catch{return false;}
 },{id:cId(file),predicateText:predicate},{timeout:18000}).catch(async error=>{
  throw new Error(label+' rendered-state timeout: '+String(error));
 });
}
function worldToPage(s,world){
 const v=s.view,r=s.rect;
 assert.ok(v&&Number.isFinite(v.width)&&Number.isFinite(v.height)&&Number.isFinite(v.scale)&&v.scale>0,'no actual renderer viewport');
 const ppm=.24*Math.min(v.width,v.height)*v.scale;
 const point={x:r.x+(.45*v.width+(v.offsetX||0)+world.x*ppm)*r.width/v.width,
   y:r.y+(.5*v.height+(v.offsetY||0)-world.y*ppm)*r.height/v.height};
 assert.ok(point.x>=r.left&&point.x<=r.right&&point.y>=r.top&&point.y<=r.bottom,
   'native physical point lies outside its actual canvas: '+JSON.stringify(point));
 return point;
}
async function installPointerTrace(page,file){
 const id=cId(file);
 await page.evaluate(id=>{
  const canvas=document.querySelector('[data-testid="'+id+'"]'),trace=[];
  window.__w02DirectPointerTrace=trace;
  for(const type of ['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel']){
   document.addEventListener(type,event=>{
    if(event.target===canvas||canvas?.hasPointerCapture?.(event.pointerId)){
     trace.push({type,trusted:event.isTrusted,targetCanvas:event.target===canvas,
      pointerId:event.pointerId,hasCapture:canvas?.hasPointerCapture?.(event.pointerId)??false,
      clientX:event.clientX,clientY:event.clientY});
    }
   },true);
  }
 },id);
}
async function actualDrag(page,file,snapshot,fromWorld,toWorld,label){
 const id=cId(file),from=worldToPage(snapshot,fromWorld),to=worldToPage(snapshot,toWorld);
 const hit=await page.evaluate(({id,x,y})=>{
  const canvas=document.querySelector('[data-testid="'+id+'"]'),target=document.elementFromPoint(x,y);
  return {targetCanvas:target===canvas,cursor:canvas?getComputedStyle(canvas).cursor:null};
 },{id,x:from.x,y:from.y});
 assert.equal(hit.targetCanvas,true,label+' physical pointer begins on unobscured painted canvas');
 await page.mouse.move(from.x,from.y);
 await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
  id,{timeout:7000});
 await page.mouse.down();
 try{await page.mouse.move(to.x,to.y,{steps:12});}
 finally{await page.mouse.up();}
 const trace=await page.evaluate(()=>window.__w02DirectPointerTrace||[]);
 assert.ok(trace.some(e=>e.type==='pointerdown'&&e.trusted),label+' uses trusted native pointerdown');
 assert.ok(trace.some(e=>e.type==='pointerup'&&e.trusted),label+' uses trusted native pointerup');
 assert.ok(trace.some(e=>e.type==='gotpointercapture'&&e.trusted),label+' obtains actual pointer capture');
 assert.ok(trace.some(e=>e.type==='pointermove'&&e.trusted&&e.targetCanvas&&e.hasCapture),
  label+' actual pointer movement remains captured by the model canvas');
 return {from,to,hit,pointerTrace:trace};
}
async function clickApplyScalar(page,groupId,key,value){
 const trigger=by(page,'direct-scalar-'+groupId);
 await trigger.waitFor({state:'visible',timeout:10000});
 const anchor=await trigger.boundingBox();
 assert.ok(anchor&&anchor.width>0&&anchor.height>0,'native model-local scalar button has actual visible bounds');
 await trigger.click();
 const input=by(page,'direct-scalar-value-'+key);
 await input.waitFor({state:'visible',timeout:6000});
 await input.fill(String(value));
 await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
 return {buttonBounds:anchor};
}
async function waitParam(page,file,key,value){
 await page.waitForFunction(({id,want})=>{
  const e=document.querySelector('[data-testid="'+id+'"]');
  return e&&Number.isFinite(Number(e.value))&&Math.abs(Number(e.value)-want)<1e-6;
 },{id:paramId(file,key),want:value},{timeout:12000});
}
async function screenshot(page,file,name){
 const bytes=await by(page,cId(file)).screenshot({animations:'disabled'});
 const filename=name+'.png';
 fs.writeFileSync(path.join(OUT,filename),bytes);
 return {file:filename,bytes:bytes.length,sha256:SHA(bytes),capture:'actual canvas locator',viewport:page.viewportSize()};
}
async function fullScreenshot(page,name){
 const bytes=await page.screenshot({animations:'disabled'});
 const filename=name+'.page.png';
 fs.writeFileSync(path.join(OUT,filename),bytes);
 return {file:filename,bytes:bytes.length,sha256:SHA(bytes),capture:'actual full page'};
}
function geometryFor(r){
 return r.geometry||null;
}
function assertT0Unchanged(before,after,targetKey,label){
 close(after.fieldTime,0,1e-12,label+' remains at t=0 after direct change');
 close(after.stepsRun,0,0,label+' does not advance the solver during direct change');
 close(after.screenAverageSamples,0,0,label+' does not fabricate screen samples');
 for(const k of PARAMS)if(k!==targetKey&&before[k]!==undefined)
  close(after[k],before[k],1e-9,label+' leaves unrelated parameter '+k+' unchanged');
}
function exactGeometryOracle(row,r,label){
 const g=geometryFor(r);
 assert.ok(g&&g.valid===true,label+' actual renderer readback contains valid discrete geometry');
 if(row.id==='single-slit-width-8-to-10'){
  assert.equal(r.slitWidthCells,10);assert.equal(g.widthCells,10);assert.equal(g.apertures.length,1);
  const a=g.apertures[0];assert.deepEqual([a.firstJ,a.lastJ,a.centerJ,a.widthCells],[71,80,75.5,10]);
  const blocked=g.blockedRuns.reduce((n,x)=>n+x.lastJ-x.firstJ+1,0);
  assert.equal(blocked,140,'10 open rows among 150 exact rows');
  close(r.incidentWavelength,.60,1e-12,'12-grid-cell wavelength in SI units');
  close(r.frequency,1/.60,1e-12,'independent f=c/lambda');
  return {apertureRows:[a.firstJ,a.lastJ],centerJ:a.centerJ,openGridRows:10,blockedGridRows:blocked,
   wavelengthM:.60,frequencyHz:1/.60,actualWidthM:.5};
 }
 if(row.id==='obstacle-half-width-5-to-8'){
  assert.equal(r.slitWidthCells,8,'editable half-width is 8 cells');
  assert.equal(g.widthCells,17,'rendered blocked width is 2w+1, not 2w');
  assert.equal(g.blockedRuns.length,1);
  const b=g.blockedRuns[0];
  assert.deepEqual([b.firstJ,b.lastJ,b.lastJ-b.firstJ+1],[67,83,17]);
  close(r.widthMeters,.85,1e-12,'17 actual obstacle rows times 0.05 m');
  close(r.incidentWavelength,.60,1e-12,'obstacle preset SI wavelength');
  return {halfWidthCells:8,blockedRows:[b.firstJ,b.lastJ],actualBlockedGridRows:17,
   totalWidthM:.85,wavelengthM:.60};
 }
 if(row.id==='refraction-index-1_75-to-1_8'){
  assert.equal(r.refractiveIndexN,1.8);
  close(r.transmittedSpeed,1/1.8,1e-12,'independent c2=c1/n');
  close(r.transmittedWavelength,.55/1.8,1e-12,'independent lambda2=lambda1/n at fixed frequency');
  close(r.frequency,1/.55,1e-12,'frequency remains c1/lambda1');
  const boundary=g.boundaryI;
  assert.ok(Array.isArray(boundary)&&boundary.length===150,'actual 150-row interface geometry readback');
  const expected=Array.from({length:150},(_,j)=>68+Math.round((j-75)*.35));
  assert.deepEqual(boundary,expected,'independent discrete interface x(j)=68+round(0.35(j-75))');
  close(r.waveSpeed,1,1e-12,'incident medium speed remains c0');
  close(r.wavelengthCells,11,0,'source wavelength setting remains 11 grid cells');
  return {n:1.8,frequencyHz:1/.55,incidentLambdaM:.55,transmittedSpeedMPerS:1/1.8,
   transmittedLambdaM:.55/1.8,interfaceRows:150,interfaceFormula:'68 + round(0.35*(j - 75))',
   propagationObserved:false};
 }
 if(row.id==='fast-double-slit-separation-30-to-34'){
  assert.equal(r.slitSepCells,34);assert.equal(g.separationCells,34);assert.equal(g.apertures.length,2);
  const [a,b]=g.apertures;
  assert.deepEqual([a.firstJ,a.lastJ,a.centerJ],[56,60,58]);
  assert.deepEqual([b.firstJ,b.lastJ,b.centerJ],[90,94,92]);
  assert.equal(b.centerJ-a.centerJ,34);
  close(r.separationMeters,1.7,1e-12,'actual 34-grid-cell SI aperture separation');
  close(r.incidentWavelength,.5,1e-12,'fast preset incident wavelength');
  close(r.frequency,4,1e-12,'independent f=c/lambda for c=2 m/s');
  return {apertureCentersJ:[a.centerJ,b.centerJ],centerSeparationCells:34,
   separationM:1.7,wavelengthM:.5,frequencyHz:4};
 }
 throw new Error('unexpected W02 scoped row '+row.id);
}
async function selectWebPreset(page,row){
 await by(page,'preset-select').selectOption(row.preset);
 await page.waitForFunction(({id,mode})=>{
  const c=document.querySelector('[data-testid="simulation-canvas"]');
  const s=JSON.parse(c?.dataset.rippleRendered||'null');
  return s?.mode===mode&&s?.fieldTime===0;
 },{id:row.preset,mode:row.mode},{timeout:18000});
}
function watch(page,host,webOrigin,row){
 page.on('pageerror',e=>row.browserErrors.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')row.browserErrors.push('console: '+m.text());});
 page.on('request',request=>{
  if(/^https?:/.test(request.url())&&(host==='file'||new URL(request.url()).origin!==webOrigin))
   row.network.push(request.url());
 });
 page.on('response',response=>{if(response.status()>=400)row.browserErrors.push(response.status()+' '+response.url());});
}
async function runRow(browser,host,row,origin,exported){
 const file=host==='file',session={context:null,page:null};
 const result={id:row.id,preset:row.preset,host:host==='file'?'file:// offline':'web',
  status:'HOLD',browserErrors:[],network:[],events:[]};
 try{
  session.context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',
   serviceWorkers:'block',offline:file});
  session.page=await session.context.newPage();session.page.setDefaultTimeout(15000);
  watch(session.page,host,origin,result);
  if(file){
   assert.ok(exported?.url,'standalone exact-preset HTML exists');
   await session.page.goto(exported.url,{waitUntil:'domcontentloaded'});
   await by(session.page,'singlefile-shell').waitFor({state:'visible'});
   await by(session.page,'sf-canvas').waitFor({state:'visible'});
   assert.match(session.page.url(),/^file:/,'real local file origin');
  }else{
   await session.page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
   await session.page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,
    MODEL,{timeout:20000});
   await selectWebPreset(session.page,row);
  }
  const p=session.page,id=cId(file);
  await p.waitForFunction(({id,mode})=>{
   const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
   return s?.mode===mode&&s?.fieldTime===0;
  },{id,mode:row.mode},{timeout:18000});
  await syncUI(p);
  for(const [key,value] of Object.entries(row.before)){
   if(key!=='mode')await waitParam(p,file,key,value);
  }
  const beforeSnapshot=await read(p,file),before=assertInitial(beforeSnapshot,row.before,row.id+' '+host+' pre-edit');
  result.canvasBefore=await screenshot(p,file,row.id+'-'+host+'-before');
  result.pageBefore=await fullScreenshot(p,row.id+'-'+host+'-before');
  result.before={params:stateParams(before),geometry:before.geometry,
   fieldTime:before.fieldTime,stepsRun:before.stepsRun,screenAverageSamples:before.screenAverageSamples,
   actualViewport:beforeSnapshot.view,canvasRect:beforeSnapshot.rect,buffer:beforeSnapshot.canvas};
  let inputEvidence;
  if(row.direct==='scalar'){
   inputEvidence=await clickApplyScalar(p,row.group,row.key,row.target);
  }else{
   await installPointerTrace(p,file);
   const g=geometryFor(before);assert.ok(g&&g.valid===true,'native handles are based on selected actual geometry');
   let from,to;
   if(row.direct==='slit-width'){
    const a=g.apertures[0];assert.ok(a,'single-slit native handle has actual aperture');
    const wallX=0;const centerY=(75-a.centerJ)*.05;
    from={x:0,y:(75-a.firstJ)*.05+.025};
    to={x:0,y:centerY+row.target*.05/2};
   }else if(row.direct==='obstacle-half-width'){
    const b=g.blockedRuns[0];assert.ok(b,'obstacle native handle has actual blocked segment');
    const centerY=((75-b.firstJ)*.05+(75-b.lastJ)*.05)/2;
    from={x:0,y:(75-b.firstJ)*.05+.025};
    to={x:0,y:centerY+(row.target+.5)*.05};
   }else if(row.direct==='slit-sep'){
    const [a,b]=g.apertures;assert.ok(a&&b,'double-slit native handle has two actual apertures');
    const midpoint=((75-a.centerJ)*.05+(75-b.centerJ)*.05)/2;
    from={x:-.5,y:(75-a.centerJ)*.05};
    to={x:-.5,y:midpoint+row.target*.05/2};
   }else throw new Error('unsupported direct geometry '+row.direct);
   result.directPointer=await actualDrag(p,file,beforeSnapshot,from,to,row.id+' '+host);
   inputEvidence={fromWorld:from,toWorld:to};
  }
  await waitParam(p,file,row.key,row.target);
  await p.waitForFunction(({id,key,want})=>{
   const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
   return s&&Math.abs(Number(s[key])-want)<1e-9;
  },{id,key:row.key,want:row.target},{timeout:15000});
  await syncUI(p);
  const afterSnapshot=await read(p,file),after=afterSnapshot.rendered;
  assert.ok(after,'edited actual renderer state is present');
  assertT0Unchanged(before,after,row.key,row.id+' '+host);
  result.input=inputEvidence;
  for(const key of ['scale','offsetX','offsetY'])close(afterSnapshot.view[key],beforeSnapshot.view[key],1e-10,
   row.id+' camera remains fixed during the native parameter edit ('+key+')');
  result.after={params:stateParams(after),geometry:after.geometry,
   fieldTime:after.fieldTime,stepsRun:after.stepsRun,screenAverageSamples:after.screenAverageSamples,
   actualViewport:afterSnapshot.view,canvasRect:afterSnapshot.rect,buffer:afterSnapshot.canvas};
  result.independentOracle=exactGeometryOracle(row,after,row.id+' '+host);
  result.canvasAfter=await screenshot(p,file,row.id+'-'+host+'-after');
  result.pageAfter=await fullScreenshot(p,row.id+'-'+host+'-after');
  result.canvasChanged=result.canvasBefore.sha256!==result.canvasAfter.sha256;
  if(row.direct!=='scalar')assert.ok(result.canvasChanged,'actual painted geometry must change after native geometry edit');
  if(row.direct==='scalar'){
   assert.equal(after.refractiveIndexN,row.target);
   assert.equal(await by(p,'direct-scalar-'+row.group).count(),1,'actual local scalar group remains authored');
  }
  result.notRun={wavePropagation:true,steadyState:true,screenMeasurement:true};
  assert.deepEqual(result.browserErrors,[],'no browser console/page errors');
  assert.deepEqual(result.network,[],'unexpected network activity in selected host');
  result.status='PASS_T0_DIRECT_INPUT_AND_GEOMETRY_ONLY';
 }catch(error){
  result.status='RED';
  result.error=String(error?.stack||error);
  if(session.page&&!session.page.isClosed()){
   try{result.pointerFailureTrace=await session.page.evaluate(()=>window.__w02DirectPointerTrace||[]);}catch{}
   try{result.failureState=await read(session.page,host==='file');}catch{}
   try{result.failureImage=await screenshot(session.page,host,row.id+'-'+host+'-failure');}catch{}
   try{result.failurePage=await fullScreenshot(session.page,row.id+'-'+host+'-failure');}catch{}
  }
 }finally{
  if(session.context)await session.context.close().catch(()=>{});
 }
 return result;
}
async function exportStandalone(row){
 const output=path.join(OUT,'standalone-'+row.id+'.html');
 try{
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
   '--model='+MODEL,'--preset='+row.preset,'--out='+output],
   {cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(output))throw new Error('exporter exited without the exact W02 HTML');
  const bytes=fs.readFileSync(output);
  const entry={case:row.id,model:MODEL,preset:row.preset,path:path.relative(ROOT,output),
   bytes:bytes.length,sha256:SHA(bytes),stdout:stdout.trim().slice(-1600),status:'BUILT'};
  report.exports.push(entry);
  return {url:pathToFileURL(output).href,entry};
 }catch(error){
  const entry={case:row.id,model:MODEL,preset:row.preset,path:path.relative(ROOT,output),status:'BUILD_HOLD',
   error:String(error?.stderr||error?.stack||error).slice(0,5000)};
  report.exports.push(entry);
  return null;
 }
}
function verifyBuildProvenance(){
 const file=path.join(DIST,'t02-build-provenance.json');
 if(!fs.existsSync(file))return {status:'HOLD',reason:'Missing apps/web/dist/t02-build-provenance.json'};
 const provenance=JSON.parse(fs.readFileSync(file,'utf8'));
 const index=path.join(DIST,'index.html');
 if(!fs.existsSync(index))return {status:'HOLD',reason:'Missing served web index'};
 const indexSha=SHA(fs.readFileSync(index));
 const files=[];
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0)
  .flatMap(ent=>{const abs=path.join(dir,ent.name);return ent.isDirectory()?walk(abs):
   path.relative(DIST,abs)==='t02-build-provenance.json'?[]:[[path.relative(DIST,abs),SHA(fs.readFileSync(abs))]];});
 for(const item of walk(DIST))files.push(item);
 const treeSha=SHA(Buffer.from(JSON.stringify(files)));
 return {status:provenance.source===PRODUCT_SOURCE&&provenance.indexSha256===indexSha&&provenance.distSha256===treeSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:treeSha,sourceMatchesProduct:provenance.source===PRODUCT_SOURCE};
}
let browser,server,origin,failed=false;
try{
 if(report.errors.length)throw new Error(report.errors.join('\n'));
 if(!/^[0-9a-f]{40}$/i.test(SOURCE_COMMIT))throw new Error('source audit commit is not a full SHA');
 if(PROOF_SCOPE!=='file'){
  report.build=verifyBuildProvenance();
  if(report.build.status!=='VERIFIED')throw new Error('exact public web build provenance is not verified: '+JSON.stringify(report.build));
  const started=await startDistServer();server=started.server;origin=started.origin;
  report.hostClaims.web=true;
 }
 browser=await launchBrowser();report.browser=browser.version();
 const includeWeb=PROOF_SCOPE!=='file',includeFile=PROOF_SCOPE!=='web';
 if(!includeWeb&&!includeFile)throw new Error('unsupported PHYSFORGE_W02_PROOF_SCOPE: '+PROOF_SCOPE);
 for(const row of CASES){
  if(includeWeb)report.rows.push(await runRow(browser,'web',row,origin,null));
  if(includeFile){
   const exported=await exportStandalone(row);
   if(!exported){
    report.rows.push({id:row.id,preset:row.preset,host:'file:// offline',status:'HOLD_EXPORT',
     error:'standalone exact-preset export failed; see export record'});
   }else{
    report.hostClaims.file=true;
    report.rows.push(await runRow(browser,'file',row,null,exported));
   }
  }
 }
 const expected=CASES.length*((includeWeb?1:0)+(includeFile?1:0));
 const actualPassed=report.rows.filter(x=>x.status==='PASS_T0_DIRECT_INPUT_AND_GEOMETRY_ONLY').length;
 report.overall=report.rows.length===expected&&actualPassed===expected?'PASS_SCOPED_T0_DIRECT_INPUT_ONLY':'HOLD';
}catch(error){
 failed=true;report.errors.push(String(error?.stack||error));report.overall='HOLD';
}finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(resolve=>server.close(resolve));
 report.completedAt=new Date().toISOString();
 const reportPath=path.join(OUT,'report.json');
 fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');
 const sidecar=path.join(OUT,'report.sha256');
 fs.writeFileSync(sidecar,SHA(fs.readFileSync(reportPath))+'  report.json\n');
 console.log(JSON.stringify({overall:report.overall,source:SOURCE_COMMIT,product:PRODUCT_SOURCE,
  rows:report.rows.map(x=>({id:x.id,host:x.host,status:x.status,error:x.error})),
  exports:report.exports.map(x=>({case:x.case,status:x.status,sha256:x.sha256})),
  errors:report.errors},null,2));
}
if(failed||report.overall!=='PASS_SCOPED_T0_DIRECT_INPUT_ONLY')process.exitCode=1;
