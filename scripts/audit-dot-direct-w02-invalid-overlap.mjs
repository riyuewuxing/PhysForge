import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02 invalid-overlap recovery witness only. Validate the actual invalid stock
// guard, recover with authored controls at t=0, and never claim wave outcomes.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='5e741e5e7f454ff44bcd47db797777f473c3ea85';
const MODEL='wave-2d-ripple-fdtd',PRESET='fdtd-overlap-invalid';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-invalid-overlap');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SCOPE=process.env.PHYSFORGE_W02_OVERLAP_SCOPE||'all';
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||BASE).trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,t,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=t,label+': got '+a+', want '+b+' ± '+t);
const SOURCES=['simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md','simulations/wave-2d-ripple-fdtd/engine.ts',
 'simulations/wave-2d-ripple-fdtd/plugin.ts','simulations/wave-2d-ripple-fdtd/presets.ts',
 'simulations/wave-2d-ripple-fdtd/diagram.ts','simulations/wave-2d-ripple-fdtd/directManipulation.test.ts'];
const report={schema:'physforge.dot-direct.w02-invalid-overlap.v1',
 scope:'Only fdtd-overlap-invalid; refusal and valid t=0 recovery',
 fixedBaseline:BASE,sourceCommit:SOURCE_COMMIT,productSource:PRODUCT_SOURCE,proofScope:SCOPE,
 hostClaims:{web:false,file:false},build:null,browser:null,sourceFiles:[],exports:[],rows:[],errors:[],
 limitations:['No FDTD step or wave propagation is run.','No invalid-geometry fringe, screen intensity, diffraction result, or steady-state outcome is claimed.',
  'Recovery validates only discrete aperture geometry and physical clock at t=0.'],
 waveOutcomes:{status:'NOT_CLAIMED',reason:'No propagation is run; valid recovery is only a geometric initial state.'}};
fs.mkdirSync(OUT,{recursive:true});
let pluginText='';
for(const rel of SOURCES){
 const file=path.join(ROOT,rel);
 if(!fs.existsSync(file)){report.errors.push('missing source: '+rel);continue;}
 const bytes=fs.readFileSync(file);report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes)});
 if(rel.endsWith('/plugin.ts'))pluginText=bytes.toString('utf8');
}
report.authoredSourceContract={
 noCanvasHandleForInvalid:/if\s*\(\s*s\.t!==0\s*\|\|\s*!s\.geometry\.valid\s*\)\s*return\s*\[\]\s*;/.test(pluginText),
 authoredSeparationInput:/key:\s*'slitSepCells'/.test(pluginText),
 recoveryInput:{key:'slitSepCells',min:14,max:52,step:2},targetSeparationCells:22
};
const cid=file=>file?'sf-canvas':'simulation-canvas';
const pid=(file,key)=>(file?'sf-param-':'param-slider-')+key;
const by=(page,id)=>page.getByTestId(id);
const play=(page,file)=>file?by(page,'sf-play-pause'):page.locator('[data-testid="topbar"] [data-testid="btn-play-pause"]');
const sync=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async(page,file)=>by(page,cid(file)).evaluate(el=>({rendered:JSON.parse(el.dataset.rippleRendered||'null'),
 view:JSON.parse(el.dataset.rippleView||'null'),rect:el.getBoundingClientRect().toJSON(),buffer:[el.width,el.height]}));
const relevant={mode:'double-slit',wavelengthCells:10,waveSpeed:1,amplitude:1,slitWidthCells:20,slitSepCells:14};
function parameters(r){return Object.fromEntries(['mode','wavelengthCells','waveSpeed','amplitude','slitWidthCells','slitSepCells','refractiveIndexN'].filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));}
async function waitSample(page,file,sep,width,label){
 await page.waitForFunction(({id,sep,width})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
  return s?.mode==='double-slit'&&s?.slitSepCells===sep&&s?.slitWidthCells===width&&s?.fieldTime===0;},
  {id:cid(file),sep,width},{timeout:20000}).catch(e=>{throw new Error(label+' did not render expected t=0 state: '+String(e));});
}
async function openDetails(page){
 const d=page.locator('details').filter({hasText:'更多参数与图层'}).first();
 if(await d.count()&&!(await d.evaluate(e=>e.open)))await d.locator('summary').click();
}
async function installTrace(page,file){
 const id=cid(file),slider=pid(file,'slitSepCells');
 await page.evaluate(({id,slider})=>{
  const c=document.querySelector('[data-testid="'+id+'"]'),input=document.querySelector('[data-testid="'+slider+'"]');
  if(!input)throw new Error('authored separation slider missing before native keyboard recovery: '+slider);
  window.__w02InputBinding={selector:'[data-testid="'+slider+'"]',testId:input.getAttribute('data-testid'),
   tagName:input.tagName,inputType:input.getAttribute('type'),initialValue:String(input.value)};
  window.__w02PlayClicks=[];window.__w02InputTrace={keydown:[],input:[],change:[]};
  window.__w02RawInputTrace={keydown:[],input:[],change:[]};window.__w02PointerTrace=[];
  document.addEventListener('click',e=>{if(e.target?.closest('[data-testid="btn-play-pause"],[data-testid="sf-play-pause"]'))
   window.__w02PlayClicks.push({trusted:e.isTrusted,time:performance.now()});},true);
  // Capture by stable data-testid, not a stale input-node identity: React may
  // replace the controlled range node after each value commit.
  const record=(type,e)=>{
   const target=e.target instanceof Element?e.target:null,active=document.activeElement instanceof Element?document.activeElement:null;
   const value=target&&('value' in target)?String(target.value):null;
   const event={type,trusted:e.isTrusted,key:e.key||null,code:e.code||null,targetTag:target?.tagName||null,
    targetTestId:target?.getAttribute('data-testid')||null,activeTag:active?.tagName||null,
    activeTestId:active?.getAttribute('data-testid')||null,value,time:performance.now()};
   window.__w02RawInputTrace[type].push(event);
   if(event.targetTestId===slider)window.__w02InputTrace[type].push(event);
  };
  for(const type of ['keydown','input','change'])document.addEventListener(type,e=>record(type,e),true);
  for(const type of ['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel'])
   document.addEventListener(type,e=>{if(e.target===c||c?.hasPointerCapture?.(e.pointerId))
    window.__w02PointerTrace.push({type,trusted:e.isTrusted,targetCanvas:e.target===c,pointerId:e.pointerId,
     hasCapture:c?.hasPointerCapture?.(e.pointerId)??false,clientX:e.clientX,clientY:e.clientY});},true);
 },{id,slider});
}
// The product labels the transport by its available action, not its current state:
 // the web aria-label and standalone visible label are "运行" while paused, and
 // change to "暂停" only while running. W02 remains runnable (not disabled); the
 // actual paused proof is the idle action label, zero clicks, and frozen t=0 state.
 async function assertPaused(page,file,row,label){
 const button=play(page,file),aria=await button.getAttribute('aria-label'),text=(await button.innerText()).trim();
 const state={aria,text,actionLabel:aria||text,disabled:await button.isDisabled()};
 row.pauseControls??=[];row.pauseControls.push({phase:label,...state,interpretedState:state.actionLabel==='运行'?'paused':'not-paused'});
 assert.equal(state.actionLabel,'运行',label+' actual transport action label is 运行 while paused');
 assert.equal(state.disabled,false,label+' W02 play control is available; pause is not inferred from a disabled button');
 const clicks=await page.evaluate(()=>window.__w02PlayClicks||[]);
 assert.equal(clicks.length,0,label+' play was never clicked');
 const before=await read(page,file);
 assert.equal(before.rendered.fieldTime,0,label+' physical field clock is at t=0');
 assert.equal(before.rendered.stepsRun,0,label+' no FDTD step has run');
 await page.waitForTimeout(250);
 const after=await read(page,file);
 assert.deepEqual(after.rendered,before.rendered,label+' actual rendered physical state remains frozen');
}
function noFalseWaves(r,label,invalid){
 near(r.fieldTime,0,1e-12,label+' exact field clock');
 assert.equal(r.stepsRun,0,label+' no FDTD step');
 assert.equal(r.screenAverageSamples,0,label+' no averaged screen data');
 assert.equal(r.centerScreenIntensity,undefined,label+' no center-screen intensity');
 assert.equal(r.peakScreenIntensity,undefined,label+' no screen peak');
 if(invalid){
  assert.equal(r.maxAmplitude,undefined,label+' invalid state exposes no solved field maximum');
  assert.equal(r.centerScreenDisplacement,undefined,label+' invalid state exposes no solved screen point');
 }else{
  near(r.maxAmplitude,0,0,label+' valid t=0 field has zero solved amplitude');
  near(r.centerScreenDisplacement,0,0,label+' valid t=0 screen is still the zero initial field');
 }
}
function invalidWitness(s,label){
 const r=s.rendered,g=r?.geometry;assert.ok(r&&g,label+' actual rendered model state exists');
 assert.equal(r.mode,'double-slit');assert.deepEqual([r.slitWidthCells,r.slitSepCells],[20,14]);
 assert.equal(r.geometryValid,0);assert.equal(g.valid,false);assert.deepEqual(g.apertures,[]);
 assert.deepEqual(g.blockedRuns,[]);assert.equal(g.widthCells,0);assert.equal(g.separationCells,0);
 assert.deepEqual([g.requestedWidth,g.requestedSeparation],[20,14]);
 const first=Math.round(75-9.5-14/2),second=first+14;
 const candidateA=[first,first+19],candidateB=[second,second+19];
 const overlap=[Math.max(candidateA[0],candidateB[0]),Math.min(candidateA[1],candidateB[1])];
 const candidateWitness={status:'independent requested-grid witness only; not valid/rendered apertures',
  candidateA,candidateB,overlapRows:overlap,overlapCount:overlap[1]-overlap[0]+1};
 assert.deepEqual([candidateA,candidateB,overlap,candidateWitness.overlapCount],[[59,78],[73,92],[73,78],6],
  label+' requested geometry has six overlapping rows');
 noFalseWaves(r,label,true);
 return {params:parameters(r),validity:0,geometry:g,candidateGridWitness:candidateWitness,
  sourceExpectedRefusalText:'缝宽 20 格 > 中心距 14 格 · 未启动求解',
  fieldTime:r.fieldTime,stepsRun:r.stepsRun,screenAverageSamples:r.screenAverageSamples,apertures:[]};
}
function unchangedInputs(before,after,label){
 for(const key of ['mode','wavelengthCells','waveSpeed','amplitude','slitWidthCells','refractiveIndexN'])
  assert.equal(after[key],before[key],label+' leaves unrelated input '+key+' unchanged');
}
function validWitness(s,sep,label){
 const r=s.rendered,g=r?.geometry;assert.ok(r&&g,label+' actual rendered model state exists');
 assert.equal(r.mode,'double-slit');assert.equal(r.geometryValid,1);assert.equal(g.valid,true);
 assert.deepEqual([r.slitWidthCells,r.slitSepCells,g.requestedWidth,g.requestedSeparation,g.widthCells,g.separationCells],
  [20,sep,20,sep,20,sep]);
 assert.equal(g.apertures.length,2);
 const a=g.apertures[0],b=g.apertures[1],first=Math.round(75-9.5-sep/2);
 assert.deepEqual([a.firstJ,a.lastJ,a.centerJ,a.widthCells],[first,first+19,first+9.5,20]);
 assert.deepEqual([b.firstJ,b.lastJ,b.centerJ,b.widthCells],[first+sep,first+sep+19,first+sep+9.5,20]);
 near(b.centerJ-a.centerJ,sep,0,label+' actual center distance');
 assert.ok(a.lastJ<b.firstJ,label+' no clipped or overlapping grid apertures');
 const open=new Set([...Array.from({length:20},(_,i)=>a.firstJ+i),...Array.from({length:20},(_,i)=>b.firstJ+i)]);
 assert.equal(open.size,40,label+' 40 separate opening cells');
 assert.equal(g.blockedRuns.reduce((n,x)=>n+x.lastJ-x.firstJ+1,0),110,label+' 110 complement rows');
 noFalseWaves(r,label,false);
 return {params:parameters(r),validity:1,geometry:g,fieldTime:r.fieldTime,stepsRun:r.stepsRun,
  screenAverageSamples:r.screenAverageSamples,apertureRows:[[a.firstJ,a.lastJ],[b.firstJ,b.lastJ]],
  apertureCenters:[a.centerJ,b.centerJ],separationCells:sep,distinctOpenRows:open.size,blockedRows:110};
}
async function image(page,file,name,full=false){
 const target=full?page:by(page,cid(file)),bytes=await target.screenshot({animations:'disabled'});
 const filename=name+(full?'.page.png':'.png');fs.writeFileSync(path.join(OUT,filename),bytes);
 return {file:filename,bytes:bytes.length,sha256:SHA(bytes),capture:full?'actual full page':'actual canvas locator',
  host:file?'file:// offline':'web',viewport:page.viewportSize()};
}
function watch(page,host,origin,row){
 page.on('pageerror',e=>row.browserErrors.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')row.browserErrors.push('console: '+m.text());});
 page.on('request',q=>{if(/^https?:/.test(q.url())&&(host==='file'||new URL(q.url()).origin!==origin))row.network.push(q.url());});
 page.on('response',q=>{if(q.status()>=400)row.browserErrors.push(q.status()+' '+q.url());});
}
function pagePoint(s,w){
 const v=s.view,r=s.rect;assert.ok(v&&Number.isFinite(v.scale)&&v.scale>0,'actual viewport required');
 const ppm=.24*Math.min(v.width,v.height)*v.scale;
 const p={x:r.x+(.45*v.width+(v.offsetX||0)+w.x*ppm)*r.width/v.width,
  y:r.y+(.5*v.height+(v.offsetY||0)-w.y*ppm)*r.height/v.height};
 assert.ok(p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom,'native target inside actual canvas: '+JSON.stringify(p));
 return p;
}
async function dragValidHandle(page,file,snapshot,row){
 const [a,b]=snapshot.rendered.geometry.apertures,id=cid(file),targetSep=24,handleX=-.5;
 const fromWorld={x:handleX,y:(75-a.centerJ)*.05};
 const mid=((75-a.centerJ)*.05+(75-b.centerJ)*.05)/2;
 const toWorld={x:handleX,y:mid+targetSep*.05/2},from=pagePoint(snapshot,fromWorld),to=pagePoint(snapshot,toWorld);
 const hit=await page.evaluate(({id,x,y})=>{const c=document.querySelector('[data-testid="'+id+'"]'),t=document.elementFromPoint(x,y);
  return {canvas:t===c,cursor:c?getComputedStyle(c).cursor:null};},{id,x:from.x,y:from.y});
 assert.equal(hit.canvas,true,'valid separation handle is not obscured');
 await page.mouse.move(from.x,from.y);
 await page.waitForFunction(id=>getComputedStyle(document.querySelector('[data-testid="'+id+'"]')).cursor==='pointer',
  id,{timeout:8000});
 await page.mouse.down();try{await page.mouse.move(to.x,to.y,{steps:10});}finally{await page.mouse.up();}
 const traces=await page.evaluate(()=>window.__w02PointerTrace||[]);
 assert.ok(traces.some(e=>e.type==='pointerdown'&&e.trusted),'trusted pointerdown on valid native handle');
 assert.ok(traces.some(e=>e.type==='gotpointercapture'&&e.trusted),'actual canvas pointer capture');
 assert.ok(traces.some(e=>e.type==='pointermove'&&e.targetCanvas&&e.hasCapture&&e.trusted),'captured native move');
 assert.ok(traces.some(e=>e.type==='pointerup'&&e.trusted),'trusted pointerup');
 await page.waitForFunction(({webId,fileId})=>Number(document.querySelector('[data-testid="'+webId+'"]')?.value)===24||
  Number(document.querySelector('[data-testid="'+fileId+'"]')?.value)===24,
  {webId:pid(false,'slitSepCells'),fileId:pid(true,'slitSepCells')},{timeout:12000});
 await waitSample(page,file,24,20,'valid separation handle');
 row.nativeHandle={id:'slit-sep',fromWorld,toWorld,from,to,hit,targetSeparationCells:24,pointerTrace:traces};
 return read(page,file);
}
async function runHost(browser,host,origin,exported){
 const file=host==='file',row={host:file?'file:// offline':'web',preset:PRESET,status:'HOLD',
  browserErrors:[],network:[],images:{},pauseControls:[]};
 let context,page;
 try{
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',
   serviceWorkers:'block',offline:file});
  page=await context.newPage();page.setDefaultTimeout(16000);watch(page,host,origin,row);
  if(file){
   assert.ok(exported?.url,'standalone invalid stock export is present');
   await page.goto(exported.url,{waitUntil:'domcontentloaded'});assert.match(page.url(),/^file:/,'actual file origin');
   await by(page,'singlefile-shell').waitFor({state:'visible'});await by(page,'sf-canvas').waitFor({state:'visible'});
  }else{
   await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(m=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===m,
    MODEL,{timeout:20000});await by(page,'preset-select').selectOption(PRESET);
  }
  await waitSample(page,file,14,20,'invalid stock selection');await sync(page);await openDetails(page);
  const values={};
  for(const key of ['wavelengthCells','waveSpeed','amplitude','slitWidthCells','slitSepCells'])
   values[key]=Number(await by(page,pid(file,key)).inputValue());
  assert.deepEqual(values,{wavelengthCells:10,waveSpeed:1,amplitude:1,slitWidthCells:20,slitSepCells:14});
  const sepControl=by(page,pid(file,'slitSepCells'));
  row.separationInputBefore=await sepControl.evaluate(e=>({type:e.type,value:Number(e.value),
   min:Number(e.min),max:Number(e.max),step:Number(e.step),disabled:e.disabled}));
  assert.deepEqual(row.separationInputBefore,{type:'range',value:14,min:14,max:52,step:2,disabled:false},
   'actual authored separation input must remain usable while the stock geometry is invalid');
  await installTrace(page,file);
  const initial=await read(page,file);row.invalid=invalidWitness(initial,'invalid stock '+row.host);
  row.invalid.image=await image(page,file,'w02-invalid-'+(file?'file':'web')+'-before');
  row.invalid.pageImage=await image(page,file,'w02-invalid-'+(file?'file':'web')+'-before',true);
  await assertPaused(page,file,row,'invalid stock');
  await page.waitForTimeout(250);
  assert.deepEqual((await read(page,file)).rendered,initial.rendered,'invalid state stays exactly frozen');
  await sepControl.focus();
  for(let i=0;i<4;i++)await sepControl.press('ArrowRight');
  await page.waitForFunction(id=>Number(document.querySelector('[data-testid="'+id+'"]')?.value)===22,
   pid(file,'slitSepCells'),{timeout:10000});
  await waitSample(page,file,22,20,'native parameter recovery');
  const eventTrace=await page.evaluate(()=>({binding:window.__w02InputBinding||null,
   targeted:window.__w02InputTrace||{},raw:window.__w02RawInputTrace||{}}));
  const keydownTrace=eventTrace.targeted.keydown||[],inputTrace=eventTrace.targeted.input||[];
  const trustedArrowRights=keydownTrace.filter(e=>e.key==='ArrowRight'&&e.trusted);
  assert.equal(trustedArrowRights.length,4,'four trusted native ArrowRight keydowns reach the authored slider');
  assert.ok(trustedArrowRights.every(e=>e.targetTestId===pid(file,'slitSepCells')),'trusted keydowns target the actual authored slider');
  const trustedInputEvents=inputTrace.filter(e=>e.trusted);
  assert.deepEqual(trustedInputEvents.map(e=>Number(e.value)),[16,18,20,22],
   'four trusted native range input events record each real 2-cell movement');
  const observedSliderValue=Number(await sepControl.inputValue());
  assert.equal(observedSliderValue,22,'native range value actually reaches 22');
  row.recoveryInput={key:'slitSepCells',from:14,to:observedSliderValue,steps:4,step:2,
   inputBinding:eventTrace.binding, trustedKeydownTrace:trustedArrowRights,
   trustedInputTrace:trustedInputEvents,rawKeydownTrace:eventTrace.raw.keydown||[],rawInputTrace:eventTrace.raw.input||[]};
  const valid22=await read(page,file);row.valid22=validWitness(valid22,22,'minimum valid recovery '+row.host);
  unchangedInputs(initial.rendered,valid22.rendered,'slider recovery '+row.host);
  row.valid22.image=await image(page,file,'w02-valid22-'+(file?'file':'web'));
  row.valid22.pageImage=await image(page,file,'w02-valid22-'+(file?'file':'web'),true);
  assert.notEqual(row.invalid.image.sha256,row.valid22.image.sha256,'invalid diagnostic visually changes to two apertures');
  await assertPaused(page,file,row,'slider recovery');
  const valid24=await dragValidHandle(page,file,valid22,row);
  row.valid24=validWitness(valid24,24,'post-recovery native handle '+row.host);
  unchangedInputs(initial.rendered,valid24.rendered,'native-handle recovery '+row.host);
  row.valid24.image=await image(page,file,'w02-valid24-'+(file?'file':'web'));
  row.valid24.pageImage=await image(page,file,'w02-valid24-'+(file?'file':'web'),true);
  assert.notEqual(row.valid22.image.sha256,row.valid24.image.sha256,'direct handle changes the painted separation');
  await assertPaused(page,file,row,'native-handle recovery');
  await page.waitForTimeout(250);
  assert.deepEqual((await read(page,file)).rendered,valid24.rendered,'recovered state remains paused at t=0');
  assert.deepEqual(await page.evaluate(()=>window.__w02PlayClicks||[]),[],'no play action occurs');
  assert.deepEqual(row.browserErrors,[],'browser has no console/page errors');
  assert.deepEqual(row.network,[],'no external network; file origin runs disconnected');
  row.status='PASS_INVALID_REFUSAL_AND_T0_RECOVERY_ONLY';
 }catch(error){
  row.status='RED';row.error=String(error?.stack||error);
  if(page&&!page.isClosed()){
   try{row.inputFailureTrace=await page.evaluate(()=>({binding:window.__w02InputBinding||null,
    targeted:window.__w02InputTrace||null,raw:window.__w02RawInputTrace||null}));}catch{}
   try{row.pointerFailureTrace=await page.evaluate(()=>window.__w02PointerTrace||[]);}catch{}
   try{row.failureState=await read(page,host==='file');}catch{}
   try{row.images.failure=await image(page,host==='file','w02-invalid-'+(file?'file':'web')+'-failure');}catch{}
   try{row.images.failurePage=await image(page,host==='file','w02-invalid-'+(file?'file':'web')+'-failure',true);}catch{}
  }
 }finally{if(context)await context.close().catch(()=>{});}
 return row;
}
async function exportFile(){
 const output=path.join(OUT,'standalone-'+PRESET+'.html');
 try{
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
   '--model='+MODEL,'--preset='+PRESET,'--out='+output],{cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(output))throw new Error('exporter did not produce exact invalid-stock HTML');
  const bytes=fs.readFileSync(output),entry={model:MODEL,preset:PRESET,path:path.relative(ROOT,output),
   bytes:bytes.length,sha256:SHA(bytes),stdout:stdout.trim().slice(-1400),status:'BUILT'};
  report.exports.push(entry);return {url:pathToFileURL(output).href,entry};
 }catch(error){
  report.exports.push({model:MODEL,preset:PRESET,path:path.relative(ROOT,output),status:'BUILD_HOLD',
   error:String(error?.stderr||error?.stack||error).slice(0,5000)});return null;
 }
}
function checkWebProvenance(){
 const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
 if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact public build provenance or index'};
 const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(i));
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(d=>{
  const f=path.join(dir,d.name);
  return d.isDirectory()?walk(f):path.relative(DIST,f)==='t02-build-provenance.json'?[]:[[path.relative(DIST,f),SHA(fs.readFileSync(f))]];
 });
 const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
 return {status:provenance.source===PRODUCT_SOURCE&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:distSha,sourceMatchesProduct:provenance.source===PRODUCT_SOURCE};
}
let browser,server,origin,fatal=false;
try{
 if(report.errors.length)throw new Error(report.errors.join('\n'));
 if(!/^[0-9a-f]{40}$/i.test(SOURCE_COMMIT)||!/^[0-9a-f]{40}$/i.test(PRODUCT_SOURCE))
  throw new Error('source or product SHA is missing/malformed');
 if(!report.authoredSourceContract.noCanvasHandleForInvalid||!report.authoredSourceContract.authoredSeparationInput)
  throw new Error('source contract changed: verify actual recovery path before claiming success');
 if(SCOPE!=='file'){
  report.build=checkWebProvenance();if(report.build.status!=='VERIFIED')throw new Error('web build source/hash provenance mismatch: '+JSON.stringify(report.build));
  const started=await startDistServer();server=started.server;origin=started.origin;report.hostClaims.web=true;
 }
 browser=await launchBrowser();report.browser=browser.version();
 const web=SCOPE!=='file',file=SCOPE!=='web';
 if(!web&&!file)throw new Error('unsupported PHYSFORGE_W02_OVERLAP_SCOPE '+SCOPE);
 const exported=file?await exportFile():null;
 for(const host of ['web','file']){
  if(host==='web'&&!web||host==='file'&&!file)continue;
  if(host==='file'&&!exported){report.rows.push({host:'file:// offline',preset:PRESET,status:'HOLD_EXPORT'});continue;}
  if(host==='file')report.hostClaims.file=true;
  report.rows.push(await runHost(browser,host,origin,exported));
 }
 const expected=(web?1:0)+(file?1:0),passed=report.rows.filter(r=>r.status==='PASS_INVALID_REFUSAL_AND_T0_RECOVERY_ONLY').length;
 report.overall=report.rows.length===expected&&passed===expected?'PASS_SCOPED_INVALID_REFUSAL_AND_RECOVERY':'HOLD';
}catch(error){fatal=true;report.errors.push(String(error?.stack||error));report.overall='HOLD';}
finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(resolve=>server.close(resolve));
 report.completedAt=new Date().toISOString();
 const p=path.join(OUT,'report.json');fs.writeFileSync(p,JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(p))+'  report.json\n');
 console.log(JSON.stringify({overall:report.overall,source:SOURCE_COMMIT,product:PRODUCT_SOURCE,
  authoredSourceContract:report.authoredSourceContract,
  rows:report.rows.map(r=>({host:r.host,status:r.status,error:r.error})),
  exports:report.exports.map(x=>({status:x.status,sha256:x.sha256})),errors:report.errors},null,2));
}
if(fatal||report.overall!=='PASS_SCOPED_INVALID_REFUSAL_AND_RECOVERY')process.exitCode=1;
