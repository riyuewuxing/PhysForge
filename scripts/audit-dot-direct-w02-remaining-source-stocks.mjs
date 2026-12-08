import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Parameterized W02 source-scalar delta across the remaining valid classroom
// single-slit, obstacle, and ordinary double-slit stocks. No refraction, fast
// double-slit, or intentionally invalid overlap row is replayed.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd';
const PRODUCT_PIN='4a8a32aa3e51071b1f98a42fc3b497c24d5c52a1'; // exact R303 product
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const R303_WEB_PRODUCT_BLOBS=[["simulations/wave-2d-ripple-fdtd/diagram.ts","011d912b31c36c3e291675483c094631fe87aa08"],["simulations/wave-2d-ripple-fdtd/engine.ts","249281de6a20c9126877c1688bfbcd80c23ab7bb"],["simulations/wave-2d-ripple-fdtd/plugin.ts","e66ddf0ea920f5cea4fb97fd1938325ee2ac5218"],["simulations/wave-2d-ripple-fdtd/presets.ts","87b6a694cb87f231f85840c55d1087746b991bca"],["apps/web/src/components/SimulationStage.tsx","f1f7df16aabd1a8d5e8d9f0312f275704ad9a815"],["apps/web/src/App.tsx","474fb402dd40d8d87cb23c1f59dbfb0173e62480"],["apps/web/src/index.css","a50d601152c5f906aef2a2725f907eb4f9eb9ac1"],["packages/sim-sdk/src/controlHandles.ts","27fb029fe8df212b028ec4f9c239353bfa63d46b"]];
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SCOPE=process.env.PHYSFORGE_W02_REMAINING_SOURCE_SCOPE||'all';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-remaining-source-stocks');
const DIST=path.resolve(ROOT,'apps/web/dist');
const DX=.05,OUTER_TICK=1/240,SCREEN_I=178,SOURCE_I=22,GRID_NY=150,SPONGE_CELLS=16;
const TARGET={amplitude:1.2,wavelengthCells:14,waveSpeed:1.8};
const SPECS={
 wavelengthCells:{min:6,max:20,step:1},
 waveSpeed:{min:.5,max:2,step:.1},
 amplitude:{min:0,max:1.5,step:.1}
};
const CASES=[
 {id:'single-slit',preset:'fdtd-single-slit-diffraction',mode:'single-slit',
  params:{wavelengthCells:12,waveSpeed:1,amplitude:1,slitSepCells:28,slitWidthCells:8},
  geometry:{widthCells:8,apertures:1,blockedRuns:2},firstNonzeroSolverTicks:2,
  receiverReason:'Applicable: valid single aperture shares the actual finite-window screen mean-square samples; do not interpret as a far-field dark-fringe or energy-flux measurement.'},
 {id:'obstacle',preset:'fdtd-obstacle-shadow-bend',mode:'obstacle-diffraction',
  params:{wavelengthCells:12,waveSpeed:1,amplitude:1,slitSepCells:28,slitWidthCells:5},
  geometry:{widthCells:11,apertures:0,blockedRuns:1},firstNonzeroSolverTicks:1,
  receiverReason:'Applicable: valid odd-width obstacle has actual finite-window screen mean-square samples; this is not a far-field or energy-flux measurement.'},
 {id:'ordinary-double-slit',preset:'fdtd-double-slit-interference',mode:'double-slit',
  params:{wavelengthCells:10,waveSpeed:1,amplitude:1,slitSepCells:30,slitWidthCells:5},
  geometry:{widthCells:5,apertures:2,blockedRuns:3},firstNonzeroSolverTicks:1,
  receiverReason:'Applicable: valid independent double apertures share the actual finite-window screen mean-square samples; no far-field peak or steady-state inference.'}
];
const SHA=b=>createHash('sha256').update(b).digest('hex');
const near=(a,e,t,label)=>assert.ok(Number.isFinite(Number(a))&&Number.isFinite(Number(e))&&Math.abs(Number(a)-Number(e))<=t,
  label+': got '+a+', expected '+e+' ± '+t);
const SOURCE_FILES=[
 'simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
 'simulations/wave-2d-ripple-fdtd/engine.ts',
 'simulations/wave-2d-ripple-fdtd/plugin.ts',
 'simulations/wave-2d-ripple-fdtd/presets.ts',
 'simulations/wave-2d-ripple-fdtd/directManipulation.test.ts',
 'apps/web/src/components/DirectScalarControls.tsx',
 'apps/singlefile-exporter/src/SingleFileApp.tsx',
 'scripts/audit-dot-direct-w02-final-gate.mjs',
 'docs/final-parallel/direct-manipulation-dot/RECEIPT_R250_E02_FILE_PINCH_W02_SOURCE_RECEIVER.md',
 'docs/final-parallel/direct-manipulation-dot/RECEIPT_R303_X02_N10_AND_W02_TRACE.md'
];
const report={
 schema:'physforge.dot-direct.w02-remaining-valid-source-stocks.v1',
 scope:'Only three valid remaining W02 source-scalar stocks: fdtd-single-slit-diffraction, fdtd-obstacle-shadow-bend, fdtd-double-slit-interference. Real object-local A, wavelength, speed edits at t=0 in Web and disconnected file://, paired early solver samples and independent finite receiver tick-lattice checks.',
 productSource:PRODUCT,sourceCommit:SOURCE,sourceFiles:[],proofScope:SCOPE,model:MODEL,
 reusedEvidence:[
  'R147/R152 retain prior valid initial geometry/input deltas; not rerun.',
  'R182 retains actual invalid-overlap refusal/recovery; the intentionally invalid overlap stock is excluded and never executed.',
  'R249 run 48081853465/artifact 16177980471 is reused as the verified source-scalar/receiver harness pattern on fdtd-double-slit-fast only; that stock is not rerun.',
  'R193/R198 refraction and R274/R285 presentation evidence are reused only; neither refraction nor fast double slit is replayed here.'
 ],
 roleApplicability:CASES.map(c=>({preset:c.preset,mode:c.mode,
  sourceScalar:{applicable:true,group:'wave-source',keys:['amplitude','wavelengthCells','waveSpeed'],requiredLayer:'waveField'},
  receiver:{applicable:true,reason:c.receiverReason},
  geometry:{validExpected:true,widthCells:c.geometry.widthCells,apertures:c.geometry.apertures,blockedRuns:c.geometry.blockedRuns}})),
 excludedPresets:[
  {preset:'fdtd-overlap-invalid',status:'NOT_RUN_INTENTIONAL_INVALID_OVERLAP',reason:'R182 already proves refusal/recovery; geometry is invalid and has no applicable solver/direct aperture acceptance.'},
  {preset:'fdtd-double-slit-fast',status:'REUSED_R249_NOT_RUN'},
  {preset:'fdtd-refraction-snell',status:'REUSED_R193_R198_NOT_RUN'}
 ],
 limitations:[
  'This is a scoped direct source-scalar and early/finite screen-output package, not full W02 or formal V4/A–G acceptance.',
  'W02 is an idealized 2D scalar acoustic-wave classroom analogy, not a real-water or operational propagation claim.',
  'Single-slit uses two actual solver ticks for the first nonzero sample because the additive source increment at t=0 is exactly zero; the other two cases use one tick. Baseline and edited A cases are matched per stock/host.',
  'Finite receiver thresholds/counts/durations are computed independently per changed case and host; no equal window/count or steady-state claim is made.',
  'No far-field first-minimum, diffraction efficiency, energy-flux, cross-mode amplitude profile, or physical touchscreen claim.',
  'No product/shared UI/workflow/ledger changes; no Actions run by this audit script.'
 ],
 hosts:[],exports:[],build:null,browser:null,errors:[],completedAt:null
};
fs.mkdirSync(OUT,{recursive:true});
for(const rel of SOURCE_FILES){
 const f=path.join(ROOT,rel);
 if(!fs.existsSync(f)){report.errors.push('missing source file: '+rel);continue;}
 const b=fs.readFileSync(f);report.sourceFiles.push({path:rel,bytes:b.length,sha256:SHA(b)});
}
if(!/^[0-9a-f]{40}$/i.test(PRODUCT)||!/^[0-9a-f]{40}$/i.test(SOURCE))report.errors.push('product/source must be full Git SHAs');
if(PRODUCT!==SOURCE)report.errors.push('build and actual checked-out source differ: '+PRODUCT);
if(!['all','web','file'].includes(SCOPE))report.errors.push('invalid scope: '+SCOPE);
const by=(page,id)=>page.getByTestId(id);
const canvasId=file=>file?'sf-canvas':'simulation-canvas';
const rangeId=(file,key)=>(file?'sf-param-':'param-slider-')+key;
const sync=page=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async(page,file)=>by(page,canvasId(file)).evaluate(el=>({
 r:JSON.parse(el.dataset.rippleRendered||'null'),view:JSON.parse(el.dataset.rippleView||'null'),
 rect:el.getBoundingClientRect().toJSON(),buffer:[el.width,el.height]
}));
const params=r=>Object.fromEntries(['mode','wavelengthCells','waveSpeed','amplitude','slitSepCells','slitWidthCells']
 .filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
function assertState(sample,c,label,overrides={}){
 const r=sample.r;assert.ok(r,label+' rendered state exists');
 assert.equal(r.mode,c.mode,label+' exact authored mode');
 for(const [k,v] of Object.entries({...c.params,...overrides}))near(r[k],v,0,label+' actual '+k);
 assert.equal(r.geometry?.valid,true,label+' exact valid physical geometry');
 near(r.geometry.widthCells,c.geometry.widthCells,0,label+' realized physical width');
 assert.equal(r.geometry.apertures?.length,c.geometry.apertures,label+' independent aperture count');
 if(c.mode==='obstacle-diffraction')
  assert.equal(r.geometry.blockedRuns?.length,c.geometry.blockedRuns,label+' single obstacle run');
 if(c.mode==='double-slit'){
  near(r.geometry.separationCells,c.params.slitSepCells,0,label+' actual aperture center separation');
  assert.ok(r.geometry.apertures?.every(a=>a.widthCells===c.params.slitWidthCells),label+' both actual slit widths');
 }
 assert.equal(r.fieldTime,0,label+' exact t=0');
 assert.equal(r.stepsRun,0,label+' no pre-edit solver ticks');
 assert.equal(r.screenAverageSamples,0,label+' no pre-window receiver samples');
 assert.equal(r.centerScreenIntensity,undefined,label+' no fabricated t=0 screen intensity');
 assert.ok(Number.isFinite(sample.view?.scale)&&sample.view.scale>0&&sample.rect.width>0&&sample.rect.height>0,label+' actual canvas viewport');
 return r;
}
async function waitState(page,file,c,expected,label){
 await page.waitForFunction(({id,mode,expected})=>{
  let r=null;try{r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
  return r?.mode===mode&&Object.entries(expected).every(([k,v])=>Number(r[k])===Number(v))&&
    r.fieldTime===0&&r.stepsRun===0&&r.screenAverageSamples===0;
 },{id:canvasId(file),mode:c.mode,expected},{timeout:18000}).catch(e=>{throw Error(label+' exact t=0 render failed: '+e);});
 return read(page,file);
}
async function waitRange(page,file,key,value,label){
 await page.waitForFunction(({id,value})=>{const el=document.querySelector('[data-testid="'+id+'"]');return el&&Number(el.value)===value;},
  {id:rangeId(file,key),value},{timeout:12000}).catch(e=>{throw Error(label+' inspector readback failed: '+e);});
}
function traceInput(page){
 return page.evaluate(()=>{window.__w02RemainingScalarTrace={input:[],apply:[]};
  document.addEventListener('input',e=>{const el=e.target instanceof Element?e.target:null,id=el?.getAttribute('data-testid')||'';
   if(id.startsWith('direct-scalar-value-'))window.__w02RemainingScalarTrace.input.push({trusted:e.isTrusted,id,value:('value'in el)?String(el.value):null});},true);
  document.addEventListener('click',e=>{const el=e.target instanceof Element?e.target:null,b=el?.closest('button[type="submit"]');
   if(b)window.__w02RemainingScalarTrace.apply.push({trusted:e.isTrusted,text:(b.innerText||'').trim()});},true);
 });
}
async function shot(page,file,name,row){
 const bytes=await page.screenshot({animations:'disabled'}),filename=(file?'file':'web')+'-'+row.caseId+'-'+name+'.png';
 const dest=path.join(OUT,filename);fs.writeFileSync(dest,bytes);
 const s={file:filename,bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()};
 row.shots.push(s);return s;
}
async function inspectSourceControl(page,file,row){
 const trigger=by(page,'direct-scalar-wave-source');await trigger.waitFor({state:'visible',timeout:12000});
 const bounds=await trigger.boundingBox(),canvas=await by(page,canvasId(file)).boundingBox();
 assert.ok(bounds&&canvas,row.host+' source-control and drawing-canvas DOM boxes');
 const measured=await trigger.evaluate(el=>{
  const r=el.getBoundingClientRect(),style=getComputedStyle(el),cx=r.left+r.width/2,cy=r.top+r.height/2;
  const hits=[[cx,cy],[cx,r.top+2],[cx,r.bottom-2],[r.left+2,cy],[r.right-2,cy]].map(([x,y])=>{
   const hit=document.elementFromPoint(x,y);return{x,y,tag:hit?.tagName||null,testId:hit instanceof HTMLElement?hit.dataset.testid||null:null,
    isExactButton:hit===el};});
  return{tag:el.tagName,type:el instanceof HTMLButtonElement?el.type:null,text:(el.innerText||el.textContent||'').trim(),
   hidden:el.hidden,display:style.display,visibility:style.visibility,opacity:Number(style.opacity),minHeightPx:Number.parseFloat(style.minHeight),
   width:r.width,height:r.height,center:{x:cx,y:cy},rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom},
   inViewport:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,hitSamples:hits};
 });
 row.sourceControl=measured;
 assert.equal(measured.tag,'BUTTON',row.host+' source scalar is a native button');
 assert.equal(measured.type,'button',row.host+' native non-submit source button');
 assert.equal(measured.text,'波源参数',row.host+' actual visible source-group label');
 assert.equal(measured.hidden,false,row.host+' source button is not hidden');
 assert.notEqual(measured.display,'none',row.host+' source button is laid out');
 assert.equal(measured.visibility,'visible',row.host+' source button is visible');
 assert.ok(measured.opacity>0&&measured.width>0&&measured.height>0,row.host+' painted source button has visible area');
 near(measured.minHeightPx,30,.5,row.host+' actual local-control minimum-height contract');
 assert.ok(measured.height>=measured.minHeightPx-.5&&measured.inViewport,row.host+' source button respects size/viewport bounds');
 const tol=1;
 assert.ok(bounds.x>=canvas.x-tol&&bounds.y>=canvas.y-tol&&bounds.x+bounds.width<=canvas.x+canvas.width+tol&&
  bounds.y+bounds.height<=canvas.y+canvas.height+tol,row.host+' source button is inside its actual visible drawing canvas');
 assert.ok(measured.hitSamples.every(x=>x.isExactButton),row.host+' button center and edge hit-tests are unobstructed');
}
async function apply(page,file,c,key,value,row,expectedBefore){
 assertState(await read(page,file),c,row.host+' before '+key,expectedBefore);
 await inspectSourceControl(page,file,row);
 const trigger=by(page,'direct-scalar-wave-source');await trigger.click();
 const input=by(page,'direct-scalar-value-'+key);await input.waitFor({state:'visible',timeout:7000});
 for(const name of ['min','max','step'])near(Number(await input.getAttribute(name)),SPECS[key][name],1e-12,key+' exact authored '+name);
 const before=await page.evaluate(()=>({input:window.__w02RemainingScalarTrace.input.length,apply:window.__w02RemainingScalarTrace.apply.length}));
 await input.fill(String(value));assert.equal(Number(await input.inputValue()),value,key+' exact visible proposed value');
 const form=input.locator('xpath=ancestor::form'),button=form.locator('button[type="submit"]');
 assert.equal((await button.innerText()).trim(),'应用',key+' is committed by actual Apply button');
 await button.click();
 const nextExpected={...expectedBefore,[key]:value};
 await waitRange(page,file,key,value,row.host+' '+key);
 const sample=await waitState(page,file,c,nextExpected,row.host+' applied '+key);
 assertState(sample,c,row.host+' applied '+key,nextExpected);
 const events=await page.evaluate(({before,key})=>({
  input:window.__w02RemainingScalarTrace.input.slice(before.input).filter(e=>e.id==='direct-scalar-value-'+key),
  apply:window.__w02RemainingScalarTrace.apply.slice(before.apply)}),{before,key});
 assert.ok(events.input.some(e=>e.trusted&&Number(e.value)===value),row.host+' real trusted numeric input');
 assert.ok(events.apply.some(e=>e.trusted&&e.text==='应用'),row.host+' real trusted Apply click');
 const entry={key,value,params:params(sample.r),frequency:sample.r.frequency,incidentWavelength:sample.r.incidentWavelength,
  solverDt:sample.r.solverDt,courantNumber:sample.r.courantNumber,fieldTime:sample.r.fieldTime,stepsRun:sample.r.stepsRun,events};
 row.edits.push(entry);return sample;
}
async function selectPreset(page,file,c){
 if(file){
  const list=by(page,'sf-preset-list');await list.waitFor({state:'visible',timeout:12000});
  const button=list.locator('button[data-preset-id="'+c.preset+'"]');
  assert.equal(await button.count(),1,'Standalone actual preset button is unique: '+c.preset);
  await button.click();
 }else{
  const select=by(page,'preset-select');await select.selectOption(c.preset);
 }
}
function watch(page,file,origin,row){
 page.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
 page.on('request',q=>{
  if(!/^https?:\/\//.test(q.url()))return;
  let same=false;try{same=!file&&new URL(q.url()).origin===new URL(origin).origin;}catch{}
  if(!same)row.network.push(q.url());
 });
 page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
}
async function open(browser,file,origin,exported,c,row){
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',
  serviceWorkers:'block',offline:file});
 const page=await context.newPage();page.setDefaultTimeout(18000);watch(page,file,origin,row);
 await context.route('**/*',route=>{
  let u;try{u=new URL(route.request().url());}catch{return route.continue();}
  if(u.protocol==='http:'||u.protocol==='https:'){
   const same=!file&&u.origin===new URL(origin).origin;
   if(!same){row.network.push(u.href);return route.abort();}
  }
  return route.continue();
 });
 if(file){
  assert.ok(exported?.url,'one exact standalone W02 fixture exported');
  await page.goto(exported.url,{waitUntil:'domcontentloaded'});
  await by(page,'singlefile-shell').waitFor({state:'visible'});
  await by(page,'sf-canvas').waitFor({state:'visible'});
  assert.match(page.url(),/^file:/,'genuine disconnected file-origin host');
 }else{
  await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:25000});
  await by(page,'simulation-canvas').waitFor({state:'visible'});
 }
 await selectPreset(page,file,c);
 const sample=await waitState(page,file,c,c.params,row.host+' exact stock '+c.preset);
 assertState(sample,c,row.host+' authored '+c.preset);
 await sync(page);return {context,page,sample};
}
async function solverSample(page,file,c,row,count,label){
 const button=file?page.getByRole('button',{name:'单步',exact:true}).first():by(page,'btn-step');
 await button.waitFor({state:'visible',timeout:10000});
 for(let i=0;i<count;i++){
  assert.equal(await button.isDisabled(),false,label+' solver single-step is enabled');
  const before=(await read(page,file)).r;
  await button.click();
  await page.waitForFunction(({id,before})=>{let s=null;try{s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
   return s&&Number(s.stepsRun)>Number(before.stepsRun)&&Number(s.fieldTime)>Number(before.fieldTime);},
   {id:canvasId(file),before},{timeout:15000});
 }
 const r=(await read(page,file)).r;
 assert.ok(Number.isSafeInteger(r.stepsRun)&&r.stepsRun>0&&Number.isFinite(r.solverDt)&&r.solverDt>0,
  label+' exact internal solver ticks and positive dt');
 near(r.fieldTime,r.stepsRun*r.solverDt,1e-10,label+' field clock equals solver tick lattice');
 assert.equal(r.geometry?.valid,true,label+' geometry remains valid under source changes');
 assert.equal(r.screenAverageSamples,0,label+' no receiver-window sample at early solver state');
 assert.equal(r.centerScreenIntensity,undefined,label+' no early unqualified receiver readout');
 assert.ok(Number.isFinite(r.maxAmplitude)&&r.maxAmplitude>0,label+' finite nonzero measured source field');
 assert.ok(Array.isArray(r.screenField)&&r.screenField.length===GRID_NY&&r.screenField.every(Number.isFinite),label+' early measured screen field is finite');
 assert.ok(Array.isArray(r.screenIntensity)&&r.screenIntensity.length===GRID_NY&&r.screenIntensity.every(x=>Number.isFinite(x)&&x>=0),label+' early screen mean-square buffer is finite/nonnegative');
 assert.ok(Number.isFinite(r.courantNumber)&&r.courantNumber>0&&r.courantNumber<=.45+1e-12,label+' CFL stays inside engine contract');
 for(const [k,v] of Object.entries({...c.params,...row.currentOverrides}))near(r[k],v,0,label+' preserves exact edited '+k);
 return {maxAmplitude:r.maxAmplitude,stepsRun:r.stepsRun,fieldTime:r.fieldTime,solverDt:r.solverDt,
  courantNumber:r.courantNumber,params:params(r),geometry:r.geometry,screenFieldFinite:true,screenIntensityFinite:true};
}
async function finiteReceiver(page,file,c,row){
 const button=file?by(page,'sf-play-pause'):by(page,'btn-play-pause');
 assert.equal(await button.isDisabled(),false,row.host+' actual FDTD play control enabled');
 await button.click();
 await page.waitForFunction(({id,mode})=>{let s=null;try{s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
  return s&&s.geometry?.valid===true&&s.mode===mode&&s.screenAverageSamples>0&&
   Number.isFinite(s.averageStartTime)&&s.fieldTime>=s.averageStartTime&&Number.isFinite(s.centerScreenIntensity);},
  {id:canvasId(file),mode:c.mode},{timeout:120000,polling:100});
 await button.click();await page.waitForTimeout(120);await sync(page);
 const sample=await read(page,file),r=sample.r;
 assertStateAtFinite(r,c,row.host+' finite receiver state',row.currentOverrides);
 near(r.incidentWavelength,TARGET.wavelengthCells*DX,1e-12,row.host+' exact edited source wavelength in SI');
 near(r.frequency,TARGET.waveSpeed/(TARGET.wavelengthCells*DX),1e-12,row.host+' independent f=c/lambda');
 const nominal=Math.hypot((SCREEN_I-SOURCE_I)*DX,(GRID_NY/2-SPONGE_CELLS)*DX)/TARGET.waveSpeed+
  2*(TARGET.wavelengthCells*DX/TARGET.waveSpeed);
 near(r.averageStartTime,nominal,1e-8,row.host+' independent conservative finite-receiver threshold for exact edited source state');
 assert.ok(Number.isSafeInteger(r.stepsRun)&&r.stepsRun>0&&Number.isFinite(r.solverDt)&&r.solverDt>0&&
  Number.isFinite(r.fieldTime)&&r.fieldTime>=r.averageStartTime,row.host+' finite actual receiver clock');
 near(r.fieldTime,r.stepsRun*r.solverDt,1e-10,row.host+' actual field time equals internal tick count');
 let firstTick=Math.ceil(r.averageStartTime/r.solverDt);
 while(firstTick>0&&(firstTick-1)*r.solverDt>=r.averageStartTime)firstTick--;
 while(firstTick*r.solverDt<r.averageStartTime)firstTick++;
 assert.ok(Number.isSafeInteger(firstTick)&&firstTick>0&&(firstTick-1)*r.solverDt<r.averageStartTime&&
  firstTick*r.solverDt>=r.averageStartTime,row.host+' independently derived first eligible receiver tick');
 const expectedSamples=Math.max(0,r.stepsRun-firstTick+1);
 assert.ok(Number.isSafeInteger(r.screenAverageSamples)&&r.screenAverageSamples>0,row.host+' real positive finite-window sample count');
 assert.equal(r.screenAverageSamples,expectedSamples,row.host+' observed sample count matches inclusive actual solver-tick lattice');
 const duration=expectedSamples*r.solverDt;
 if(r.screenAverageDuration!==undefined)near(r.screenAverageDuration,duration,1e-10,row.host+' reported duration equals samples×dt');
 assert.ok(Number.isFinite(r.courantNumber)&&r.courantNumber>0&&r.courantNumber<=.45+1e-12,row.host+' CFL after changed c');
 assert.ok(Number.isFinite(r.centerScreenIntensity)&&r.centerScreenIntensity>=0&&
  Number.isFinite(r.peakScreenIntensity)&&r.peakScreenIntensity>0,row.host+' finite actual screen observations');
 assert.ok(Array.isArray(r.screenField)&&r.screenField.length===GRID_NY&&r.screenField.every(Number.isFinite),
  row.host+' all finite measured screen-field values');
 assert.ok(Array.isArray(r.screenIntensity)&&r.screenIntensity.length===GRID_NY&&
  r.screenIntensity.every(x=>Number.isFinite(x)&&x>=0),row.host+' finite nonnegative mean-square screen data');
 return {params:params(r),mode:r.mode,fieldTime:r.fieldTime,outerTime:r.t,stepsRun:r.stepsRun,solverDt:r.solverDt,
  courantNumber:r.courantNumber,averageStartTime:r.averageStartTime,firstEligibleTick:firstTick,
  firstSampleTime:firstTick*r.solverDt,lastSampleTick:r.stepsRun,lastSampleTime:r.fieldTime,
  expectedSampleCount:expectedSamples,observedSampleCount:r.screenAverageSamples,screenAverageDuration:duration,
  centerScreenIntensity:r.centerScreenIntensity,peakScreenIntensity:r.peakScreenIntensity,
  screenFieldFinite:true,screenIntensityFinite:true,comparisonPolicy:'record this host/mode window only; no cross-host count or steady-state equivalence claim'};
}
function assertStateAtFinite(r,c,label,overrides){
 assert.ok(r,label+' actual finite-state receipt');
 assert.equal(r.mode,c.mode,label+' remains exact classroom model mode');
 assert.equal(r.geometry?.valid,true,label+' valid geometry remains unchanged');
 for(const [k,v] of Object.entries({...c.params,...overrides}))near(r[k],v,0,label+' retains '+k);
 assert.ok(Number(r.fieldTime)>0&&Number(r.stepsRun)>0,label+' has actually advanced');
}
async function exportOne(browser){
 const target=CASES[0].preset,out=path.join(OUT,'standalone-w02-remaining-source-stocks.html');
 try{
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
   '--model='+MODEL,'--preset='+target,'--out='+out],
   {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(out))throw Error('single-file exporter produced no HTML');
  const b=fs.readFileSync(out),item={model:MODEL,basePreset:target,bytes:b.length,sha256:SHA(b),status:'BUILT_ONCE_FOR_ALL_THREE_PRESETS',stdout:stdout.trim().slice(-1200)};
  report.exports.push(item);return {url:pathToFileURL(out).href,item};
 }catch(e){report.exports.push({status:'HOLD_EXPORT',error:String(e?.stderr||e?.stack||e).slice(0,3500)});return null;}
}
function verifyBuild(){
 const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
 if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact public Web build provenance'};
 const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(i));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name),r=path.relative(DIST,f);
  return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHA(fs.readFileSync(f))]];
 });
 const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
 return {status:provenance.source===PRODUCT&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
async function runHost(browser,host,origin,exported,c){
 const file=host==='file',row={caseId:c.id,preset:c.preset,mode:c.mode,host:file?'disconnected file://':'public Web',
  status:'HOLD',errors:[],network:[],edits:[],shots:[],currentOverrides:{}},contexts=[];
 try{
  let o=await open(browser,file,origin,exported,c,row);contexts.push(o.context);
  row.stock={params:params(o.sample.r),geometry:o.sample.r.geometry,frequency:o.sample.r.frequency,
   incidentWavelength:o.sample.r.incidentWavelength,solverDt:o.sample.r.solverDt,courantNumber:o.sample.r.courantNumber};
  const baseline=await solverSample(o.page,file,c,row,c.firstNonzeroSolverTicks,row.host+' authored stock baseline');
  row.baseline={stepTicks:c.firstNonzeroSolverTicks,...baseline};
  await o.context.close();contexts.pop();

  o=await open(browser,file,origin,exported,c,row);contexts.push(o.context);await traceInput(o.page);
  const a=await apply(o.page,file,c,'amplitude',TARGET.amplitude,row,c.params);
  row.currentOverrides={amplitude:TARGET.amplitude};
  const changed=await solverSample(o.page,file,c,row,c.firstNonzeroSolverTicks,row.host+' local A=1.2 matched sample');
  const ratio=changed.maxAmplitude/row.baseline.maxAmplitude;
  near(ratio,TARGET.amplitude/c.params.amplitude,2e-6,row.host+' independent linear-wave amplitude scaling');
  assert.equal(changed.stepsRun,row.baseline.stepsRun,row.host+' baseline and changed A have matched internal tick count');
  near(changed.fieldTime,row.baseline.fieldTime,1e-12,row.host+' baseline and changed A have matched physical time');
  row.amplitudeOneStep={...changed,baselineMaxAmplitude:row.baseline.maxAmplitude,measuredRatio:ratio,
   expectedRatio:TARGET.amplitude/c.params.amplitude,
   oracle:'same stock, same time/tick, linear scalar wave equation and source prescription make field proportional to source A',
   edit:a.edits.at(-1)};
  row.shots.push(await shot(o.page,file,'amplitude-1_2-matched-step',row));
  await o.context.close();contexts.pop();

  o=await open(browser,file,origin,exported,c,row);contexts.push(o.context);await traceInput(o.page);
  let expected={...c.params};
  let sample=await apply(o.page,file,c,'amplitude',TARGET.amplitude,row,expected);expected={...expected,amplitude:TARGET.amplitude};
  sample=await apply(o.page,file,c,'wavelengthCells',TARGET.wavelengthCells,row,expected);expected={...expected,wavelengthCells:TARGET.wavelengthCells};
  near(sample.r.incidentWavelength,TARGET.wavelengthCells*DX,1e-12,row.host+' t=0 edited wavelength-metre readback');
  near(sample.r.frequency,c.params.waveSpeed/(TARGET.wavelengthCells*DX),1e-12,row.host+' t=0 independent frequency after lambda edit');
  sample=await apply(o.page,file,c,'waveSpeed',TARGET.waveSpeed,row,expected);expected={...expected,waveSpeed:TARGET.waveSpeed};
  near(sample.r.incidentWavelength,TARGET.wavelengthCells*DX,1e-12,row.host+' speed edit independently preserves edited wavelength');
  near(sample.r.frequency,TARGET.waveSpeed/(TARGET.wavelengthCells*DX),1e-12,row.host+' t=0 frequency after independent c edit');
  assert.ok(Number.isFinite(sample.r.solverDt)&&sample.r.solverDt>0&&Number.isFinite(sample.r.courantNumber)&&
   sample.r.courantNumber>0&&sample.r.courantNumber<=.45+1e-12,row.host+' actual solver CFL after source edits');
  row.currentOverrides=expected;
  const editedStep=await solverSample(o.page,file,c,row,c.firstNonzeroSolverTicks,row.host+' edited A/lambda/c early sample');
  row.editedEarlySample={stepTicks:c.firstNonzeroSolverTicks,...editedStep,
   oracle:'actual field after exact direct A/λ/c edits at t=0; finite CFL-bounded internal step(s), no early receiver result'};
  row.shots.push(await shot(o.page,file,'edited-A-lambda-c-early-step',row));
  row.receiver=await finiteReceiver(o.page,file,c,row);
  row.shots.push(await shot(o.page,file,'edited-A-lambda-c-finite-receiver',row));
  assert.deepEqual(row.errors,[],row.host+' browser/page/console/network errors empty');
  assert.deepEqual(row.network,[],row.host+' no external network requests');
  row.status='PASS_SCOPED_REMAINING_STOCK_SOURCE_SCALARS_AND_FINITE_RECEIVER';
 }catch(e){
  row.status='HOLD';row.failure=String(e?.stack||e);
  if(contexts.length){const p=contexts[contexts.length-1].pages()[0];if(p&&!p.isClosed())try{
   row.failureSample=await read(p,file);row.shots.push(await shot(p,file,'failure',row));}catch{}}
 }finally{for(const context of contexts)await context.close().catch(()=>{});}
 return row;
}
async function main(){
 assert.equal(PRODUCT,SOURCE,'Exact checkout is required');
 report.r303ProductContentBase=PRODUCT_PIN;
 report.productPins=R303_WEB_PRODUCT_BLOBS.map(([path,expected])=>({path,expected,actual:execFileSync('git',['rev-parse','HEAD:'+path],{cwd:ROOT,encoding:'utf8'}).trim()}));
 for(const p of report.productPins)assert.equal(p.actual,p.expected,'Pinned W02 product dependency differs: '+p.path);
 if(report.errors.length)throw Error(report.errors.join('\n'));
 const plugin=fs.readFileSync(path.join(ROOT,'simulations/wave-2d-ripple-fdtd/plugin.ts'),'utf8');
 assert.ok(plugin.includes("id:'wave-source',label:'波源参数',keys:['wavelengthCells','waveSpeed','amplitude']"),
  'exact shared W02 wave-source declaration remains pinned by source files');
 const engine=fs.readFileSync(path.join(ROOT,'simulations/wave-2d-ripple-fdtd/engine.ts'),'utf8');
 assert.ok(engine.includes("const softSource=p.mode==='single-slit'"),'single-slit additive source rule present in exact engine');
 report.contract={status:'PASS_SOURCE_CONTRACT_ONLY',sourceGroup:'wave-source',
  keys:['amplitude','wavelengthCells','waveSpeed'],requiredLayer:'waveField',
  singleSlit:'Use 2 true solver ticks because first additive increment is exactly zero at t=0.',
  overlap:'Excluded; invalid state is not started or sampled.'};
 let browser=null,server=null,origin=null;
 try{
  report.build=verifyBuild();assert.equal(report.build.status,'VERIFIED','Exact R303 public Web build provenance');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  let exported=null;
  if(SCOPE!=='web')exported=await exportOne(browser);
  for(const c of CASES){
   for(const host of (SCOPE==='web'?['web']:SCOPE==='file'?['file']:['web','file'])){
    if(host==='file'&&!exported){
     report.hosts.push({caseId:c.id,preset:c.preset,mode:c.mode,host:'disconnected file://',status:'HOLD_EXPORT',
      failure:'one shared standalone export for all three cases was not available',errors:[],network:[],edits:[],shots:[]});
     continue;
    }
    report.hosts.push(await runHost(browser,host,origin,exported,c));
   }
  }
  const expectedRows=CASES.length*(SCOPE==='all'?2:1);
  report.overall=report.hosts.length===expectedRows&&report.hosts.every(r=>r.status==='PASS_SCOPED_REMAINING_STOCK_SOURCE_SCALARS_AND_FINITE_RECEIVER')?
   SCOPE==='all'?'PASS_SCOPED_REMAINING_SOURCE_STOCKS_WEB_FILE':SCOPE==='web'?'PASS_SCOPED_REMAINING_SOURCE_STOCKS_WEB_ONLY':'PASS_SCOPED_REMAINING_SOURCE_STOCKS_FILE_ONLY':'HOLD';
 }catch(e){report.overall='HOLD';report.errors.push(String(e?.stack||e));}
 finally{
  if(browser)await browser.close().catch(()=>{});if(server)await new Promise(resolve=>server.close(resolve));
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
   hosts:report.hosts.map(r=>({case:r.caseId,host:r.host,status:r.status,error:r.failure,
    amplitudeRatio:r.amplitudeOneStep?.measuredRatio,steps:r.receiver?.stepsRun,samples:r.receiver?.observedSampleCount,
    sampleWindow:r.receiver?.screenAverageDuration})),
   exports:report.exports.map(e=>({status:e.status,sha256:e.sha256,bytes:e.bytes})),errors:report.errors,report:file},null,2)+'\n');
 }
 if(report.overall==='HOLD'||report.hosts.some(r=>r.status==='HOLD'||r.status==='HOLD_EXPORT'))process.exitCode=1;
}
await main();
