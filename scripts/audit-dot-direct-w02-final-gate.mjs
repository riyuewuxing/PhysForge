import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02-only closeout delta: real local source-scalar edits in one safe valid
// classroom stock. Reuse prior geometry, refraction, and camera receipts.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE_R217='6b368970481cd5f17dd8e11e7994a8a00c827727';
const MODEL='wave-2d-ripple-fdtd', PRESET='fdtd-double-slit-fast';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-final-gate');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SCOPE=process.env.PHYSFORGE_W02_SOURCE_SCOPE||'all';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const near=(a,e,t,label)=>assert.ok(Number.isFinite(a)&&Number.isFinite(e)&&Math.abs(a-e)<=t,
  label+': got '+a+', expected '+e+' ± '+t);
const SOURCES=['simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
  'simulations/wave-2d-ripple-fdtd/engine.ts','simulations/wave-2d-ripple-fdtd/plugin.ts',
  'simulations/wave-2d-ripple-fdtd/presets.ts',
  'simulations/wave-2d-ripple-fdtd/directManipulation.test.ts',
  'apps/web/src/components/DirectScalarControls.tsx',
  'scripts/audit-dot-direct-w02-final-gate.mjs'];
const report={schema:'physforge.dot-direct.w02-final-source-scalars.v1',
  scope:'Only fdtd-double-slit-fast, real Web and disconnected file://; wavelengthCells, waveSpeed, amplitude.',
  lineageBaseR217:BASE_R217,sourceCommit:SOURCE,productSource:PRODUCT,proofScope:SCOPE,
  model:MODEL,preset:PRESET,hostClaims:{web:false,file:false},build:null,browser:null,
  sourceFiles:[],exports:[],hosts:[],errors:[],
  reusedEvidence:['R147/R152 geometry and refractive-index direct edits at t=0',
    'R182 trusted invalid-overlap recovery and real recovered-geometry drag',
    'R193/R198 finite-window n=1.8 propagation and Web camera',
    'R196/R199 disconnected camera pan/wheel/pinch/reset'],
  limitations:['Scoped source-scalar delta, not full W02 or formal V4/A–G acceptance.',
    'Idealized scalar acoustic-wave FDTD classroom analogy; no real-water or operational claim.',
    'One exact stock only; no transfer to other W02 modes/presets.',
    'No far-field peak-spacing, convergence, energy-flux, or steady-state claim.',
    'No physical touchscreen, fullscreen/4K, or Chat-owned UI signoff.'],
  openGates:['Parent must inspect screenshots and resolve applicable stage/label presentation gates.',
    'Other W02 modes/presets and all-role matrix remain open.',
    'Physical touchscreen/device testing is NOT_RUN.']};
fs.mkdirSync(OUT,{recursive:true});
for(const rel of SOURCES){const file=path.join(ROOT,rel);if(!fs.existsSync(file)){report.errors.push('missing source '+rel);continue;}
  const b=fs.readFileSync(file);report.sourceFiles.push({path:rel,bytes:b.length,sha256:SHA(b)});}
if(!/^[0-9a-f]{40}$/i.test(SOURCE)||!/^[0-9a-f]{40}$/i.test(PRODUCT))report.errors.push('source/product must be full Git SHAs');
if(!['all','web','file'].includes(SCOPE))report.errors.push('invalid source-scope option '+SCOPE);
const by=(p,id)=>p.getByTestId(id), canvasId=file=>file?'sf-canvas':'simulation-canvas';
const rangeId=(file,key)=>(file?'sf-param-':'param-slider-')+key;
const sync=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const read=async(p,file)=>by(p,canvasId(file)).evaluate(el=>({r:JSON.parse(el.dataset.rippleRendered||'null'),
  view:JSON.parse(el.dataset.rippleView||'null'),rect:el.getBoundingClientRect().toJSON(),buffer:[el.width,el.height]}));
const params=r=>Object.fromEntries(['mode','wavelengthCells','waveSpeed','amplitude','slitSepCells','slitWidthCells','refractiveIndexN']
  .filter(k=>r[k]!==undefined).map(k=>[k,r[k]]));
function t0(sample,label,overrides={}){
 const r=sample.r;assert.ok(r,label+' has rendered W02 state');assert.equal(r.mode,'double-slit',label+' mode');
 for(const [k,v] of Object.entries({wavelengthCells:10,waveSpeed:2,amplitude:1,slitSepCells:30,slitWidthCells:5,...overrides}))
  near(r[k],v,k==='wavelengthCells'||k==='slitSepCells'||k==='slitWidthCells'?0:1e-12,label+' authored '+k);
 assert.equal(r.geometry?.valid,true,label+' valid actual aperture geometry');
 assert.equal(r.fieldTime,0,label+' exact t=0');assert.equal(r.stepsRun,0,label+' no hidden solver steps');
 assert.equal(r.screenAverageSamples,0,label+' no pre-window receiver sample');
 assert.equal(r.centerScreenIntensity,undefined,label+' no invented screen readout');
 assert.ok(Number.isFinite(sample.view?.scale)&&sample.view.scale>0&&sample.rect.width>0&&sample.rect.height>0,label+' actual canvas viewport');
 return r;
}
async function waitT0(p,file,expected,label){
 await p.waitForFunction(({id,expected})=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
  return s?.mode==='double-slit'&&Object.entries(expected).every(([k,v])=>Number(s[k])===v)&&
    s.fieldTime===0&&s.stepsRun===0&&s.screenAverageSamples===0;},
 {id:canvasId(file),expected},{timeout:16000}).catch(e=>{throw Error(label+' exact t=0 render failed: '+e);});
 return read(p,file);
}
async function waitRange(p,file,key,value,label){
 await p.waitForFunction(({id,value})=>{const el=document.querySelector('[data-testid="'+id+'"]');return el&&Number(el.value)===value;},
  {id:rangeId(file,key),value},{timeout:12000}).catch(e=>{throw Error(label+' inspector readback failed: '+e);});
}
function traceInput(p){return p.evaluate(()=>{window.__w02ScalarTrace={input:[],apply:[]};
 document.addEventListener('input',e=>{const el=e.target instanceof Element?e.target:null,id=el?.getAttribute('data-testid')||'';
  if(id.startsWith('direct-scalar-value-'))window.__w02ScalarTrace.input.push({trusted:e.isTrusted,id,value:('value' in el)?String(el.value):null});},true);
 document.addEventListener('click',e=>{const el=e.target instanceof Element?e.target:null,b=el?.closest('button[type="submit"]');
  if(b)window.__w02ScalarTrace.apply.push({trusted:e.isTrusted,text:(b.innerText||'').trim()});},true);});}
async function apply(p,file,key,value,row,expectedBefore){
 t0(await read(p,file),row.host+' before direct '+key,expectedBefore);
 const trigger=by(p,'direct-scalar-wave-source');await trigger.waitFor({state:'visible',timeout:12000});
 const bounds=await trigger.boundingBox(),canvas=await by(p,canvasId(file)).boundingBox();
 assert.ok(bounds&&canvas,row.host+' source-control and drawing-canvas DOM boxes');
 const measured=await trigger.evaluate(el=>{
  const r=el.getBoundingClientRect(),style=getComputedStyle(el),cx=r.left+r.width/2,cy=r.top+r.height/2;
  const points=[[cx,cy],[cx,r.top+2],[cx,r.bottom-2],[r.left+2,cy],[r.right-2,cy]];
  const hits=points.map(([x,y])=>{const hit=document.elementFromPoint(x,y);return {x,y,tagName:hit?.tagName??null,
    testId:hit instanceof HTMLElement?hit.dataset.testid??null:null,isExactButton:hit===el};});
  return {tagName:el.tagName,type:el instanceof HTMLButtonElement?el.type:null,text:(el.innerText||el.textContent||'').trim(),
    hidden:el.hidden,display:style.display,visibility:style.visibility,opacity:Number(style.opacity),
    width:r.width,height:r.height,minHeightPx:Number.parseFloat(style.minHeight),
    center:{x:cx,y:cy},rect:{left:r.left,top:r.top,right:r.right,bottom:r.bottom},
    inViewport:r.left>=0&&r.top>=0&&r.right<=window.innerWidth&&r.bottom<=window.innerHeight,
    hitSamples:hits};
 });
 row.sourceControl={host:row.host,tagName:measured.tagName,type:measured.type,text:measured.text,width:measured.width,
  height:measured.height,computedMinHeightPx:measured.minHeightPx,center:measured.center,rect:measured.rect,
  canvasRect:{left:canvas.x,top:canvas.y,right:canvas.x+canvas.width,bottom:canvas.y+canvas.height},
  inViewport:measured.inViewport,hitSamples:measured.hitSamples};
 assert.equal(measured.tagName,'BUTTON',row.host+' native local source control element');
 assert.equal(measured.type,'button',row.host+' native non-submit local source control');
 assert.equal(measured.text,'波源参数',row.host+' visible exact wave-source label');
 assert.equal(measured.hidden,false,row.host+' wave-source control is not hidden');
 assert.notEqual(measured.display,'none',row.host+' wave-source control is laid out');
 assert.equal(measured.visibility,'visible',row.host+' wave-source control is visible');
 assert.ok(measured.opacity>0,row.host+' wave-source control has visible opacity');
 assert.ok(measured.width>0&&measured.height>0,row.host+' measured nonzero painted control dimensions');
 near(measured.minHeightPx,30,.5,row.host+' actual 30px min-height control contract');
 assert.ok(measured.height>=measured.minHeightPx-.5,row.host+' painted height honors its computed CSS min-height');
 assert.ok(measured.inViewport,row.host+' whole source control remains in the visible browser viewport');
 const edgeTolerance=1;
 assert.ok(bounds.x>=canvas.x-edgeTolerance&&bounds.y>=canvas.y-edgeTolerance&&
  bounds.x+bounds.width<=canvas.x+canvas.width+edgeTolerance&&bounds.y+bounds.height<=canvas.y+canvas.height+edgeTolerance,
  row.host+' whole local control stays inside the actual visible drawing canvas');
 assert.ok(measured.hitSamples.every(h=>h.isExactButton),row.host+' unobstructed elementFromPoint resolves the exact native BUTTON across center and edge-center samples');
 assert.ok(canvas&&measured.center.x>=canvas.x&&measured.center.x<=canvas.x+canvas.width&&
  measured.center.y>=canvas.y&&measured.center.y<=canvas.y+canvas.height,
  row.host+' measured control center lies within the actual wave drawing area');
 row.shots.push(await shot(p,file,'wave-source-control-visible'));
 await trigger.click();const input=by(p,'direct-scalar-value-'+key);await input.waitFor({state:'visible',timeout:7000});
 const specs={wavelengthCells:{min:6,max:20,step:1},waveSpeed:{min:.5,max:2,step:.1},amplitude:{min:0,max:1.5,step:.1}}[key];
 assert.ok(specs,'requested key is in W02 wave-source group');
 for(const name of ['min','max','step'])near(Number(await input.getAttribute(name)),specs[name],1e-12,key+' keeps authored '+name);
 const before=await p.evaluate(()=>({input:window.__w02ScalarTrace.input.length,apply:window.__w02ScalarTrace.apply.length}));
 await input.fill(String(value));assert.equal(Number(await input.inputValue()),value,key+' visible numeric value before Apply');
 row.shots.push(await shot(p,file,key+'-editor-open'));
 const form=input.locator('xpath=ancestor::form'),button=form.locator('button[type="submit"]');
 assert.equal((await button.innerText()).trim(),'应用',key+' is committed through actual Apply control');await button.click();
 await waitRange(p,file,key,value,row.host+' '+key);const sample=await waitT0(p,file,{[key]:value},row.host+' '+key);
 t0(sample,row.host+' direct '+key,{...expectedBefore,[key]:value});const events=await p.evaluate(({before,key})=>({
   input:window.__w02ScalarTrace.input.slice(before.input).filter(e=>e.id==='direct-scalar-value-'+key),
   apply:window.__w02ScalarTrace.apply.slice(before.apply)}),{before,key});
 assert.ok(events.input.some(e=>e.trusted),row.host+' real trusted numeric input event');
 assert.ok(events.apply.some(e=>e.trusted&&e.text==='应用'),row.host+' real trusted Apply click');
 row.edits.push({key,value,params:params(sample.r),incidentWavelength:sample.r.incidentWavelength,
   frequency:sample.r.frequency,fieldTime:sample.r.fieldTime,stepsRun:sample.r.stepsRun,schema:specs,events});
 return sample;
}
async function step(p,file,label){
 const button=file?p.getByRole('button',{name:'单步',exact:true}).first():by(p,'btn-step');
 await button.waitFor({state:'visible',timeout:10000});assert.equal(await button.isDisabled(),false,label+' single-step enabled');
 await button.click();await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
  return s&&Number(s.stepsRun)>0&&Number(s.fieldTime)>0&&Number(s.maxAmplitude)>0;},canvasId(file),{timeout:12000});
 return (await read(p,file)).r;
}
function stepEvidence(r,label){
 assert.ok(Number.isSafeInteger(r.stepsRun)&&r.stepsRun>0&&Number.isFinite(r.fieldTime)&&r.fieldTime>0,label+' true solver step');
 assert.ok(Number.isFinite(r.maxAmplitude)&&r.maxAmplitude>0,label+' finite nonzero wave');
 assert.ok(Number.isFinite(r.courantNumber)&&r.courantNumber>0&&r.courantNumber<=.45+1e-12,label+' CFL bound');
 assert.equal(r.screenAverageSamples,0,label+' no premature receiver sample');
 assert.equal(r.centerScreenIntensity,undefined,label+' no false early intensity');
 return {maxAmplitude:r.maxAmplitude,stepsRun:r.stepsRun,fieldTime:r.fieldTime,courantNumber:r.courantNumber};
}
async function shot(p,file,name){
 const h=file?'file':'web',a=await by(p,canvasId(file)).screenshot({animations:'disabled'}),b=await p.screenshot({animations:'disabled'});
 const x=h+'-'+name+'-canvas.png',y=h+'-'+name+'-page.png';fs.writeFileSync(path.join(OUT,x),a);fs.writeFileSync(path.join(OUT,y),b);
 return {canvas:{file:x,bytes:a.length,sha256:SHA(a)},page:{file:y,bytes:b.length,sha256:SHA(b)},viewport:p.viewportSize()};
}
function watch(p,row,file,origin){
 p.on('pageerror',e=>row.errors.push('pageerror: '+e.message));p.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
 p.on('request',q=>{if(/^https?:\/\//.test(q.url())&&(file||new URL(q.url()).origin!==origin))row.network.push(q.url());});
 p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
}
async function open(browser,file,origin,exported,row){
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:file});
 const p=await context.newPage();p.setDefaultTimeout(18000);watch(p,row,file,origin);
 if(file){assert.ok(exported?.url,'exact standalone fixture exported');
  await p.goto(exported.url,{waitUntil:'domcontentloaded'});await by(p,'singlefile-shell').waitFor({state:'visible'});
  await by(p,'sf-canvas').waitFor({state:'visible'});assert.match(p.url(),/^file:/,'actual disconnected file origin');
 }else{await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL,{timeout:20000});
  await by(p,'preset-select').selectOption(PRESET);}
 await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
  return s?.mode==='double-slit'&&s.wavelengthCells===10&&s.waveSpeed===2&&s.amplitude===1&&
   s.slitSepCells===30&&s.slitWidthCells===5&&s.fieldTime===0&&s.stepsRun===0;},canvasId(file),{timeout:18000});
 await sync(p);const stock=t0(await read(p,file),row.host+' authored stock');
 row.stock={params:params(stock),geometry:stock.geometry,frequency:stock.frequency,incidentWavelength:stock.incidentWavelength};
 return {context,page:p};
}
async function receiver(p,file,row){
 const button=file?by(p,'sf-play-pause'):by(p,'btn-play-pause');assert.equal(await button.isDisabled(),false,row.host+' FDTD run is enabled');
 await button.click();await p.waitForFunction(id=>{const s=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
  return s?.mode==='double-slit'&&s.wavelengthCells===12&&s.waveSpeed===1.8&&s.stepsRun>0&&
   s.fieldTime>=s.averageStartTime&&s.screenAverageSamples>0;},canvasId(file),{timeout:90000,polling:100});
 await button.click();await p.waitForTimeout(120);await sync(p);const result=await read(p,file),r=result.r;
 near(r.wavelengthCells,12,0,row.host+' actual propagated wavelength input');near(r.waveSpeed,1.8,1e-12,row.host+' actual propagated speed');
 near(r.amplitude,1,1e-12,row.host+' amplitude remains independent');near(r.incidentWavelength,.6,1e-12,row.host+' λ=12·0.05m');
 near(r.frequency,3,1e-12,row.host+' f=c/λ');near(r.averageStartTime,Math.hypot(156*.05,59*.05)/1.8+2*.6/1.8,1e-8,row.host+' independent nominal receiver-window oracle');
 assert.ok(Number.isSafeInteger(r.stepsRun)&&r.stepsRun>0&&Number.isFinite(r.solverDt)&&r.solverDt>0&&
   Number.isFinite(r.averageStartTime)&&Number.isFinite(r.fieldTime)&&r.fieldTime>=r.averageStartTime,
   row.host+' actual finite receiver clock and solver lattice');
 near(r.fieldTime,r.stepsRun*r.solverDt,1e-10,row.host+' field time equals actual internal solver ticks');
 // The double-slit rendered state publishes the independent nominal threshold,
 // dt and current tick, but not averageFirstTime. Reconstruct the first sampled
 // tick from the engine's actual contract: k*dt >= averageStartTime.
 let firstEligibleTick=Math.ceil(r.averageStartTime/r.solverDt);
 while(firstEligibleTick>0&&(firstEligibleTick-1)*r.solverDt>=r.averageStartTime)firstEligibleTick--;
 while(firstEligibleTick*r.solverDt<r.averageStartTime)firstEligibleTick++;
 assert.ok(Number.isSafeInteger(firstEligibleTick)&&firstEligibleTick>0&&
   (firstEligibleTick-1)*r.solverDt<r.averageStartTime&&firstEligibleTick*r.solverDt>=r.averageStartTime,
   row.host+' independently derived first eligible receiver tick');
 const expectedSamples=Math.max(0,r.stepsRun-firstEligibleTick+1);
 assert.ok(Number.isSafeInteger(r.screenAverageSamples)&&r.screenAverageSamples>0,row.host+' real positive receiver sample count');
 assert.equal(r.screenAverageSamples,expectedSamples,row.host+' actual sample count matches inclusive solver-tick lattice');
 const expectedSampleWindowDuration=expectedSamples*r.solverDt;
 const sampleWindowDuration=r.screenAverageSamples*r.solverDt;
 near(sampleWindowDuration,expectedSampleWindowDuration,1e-12,
   row.host+' measured receiver duration from observed samples matches independent solver-tick lattice');
 if(r.screenAverageDuration!==undefined)near(r.screenAverageDuration,sampleWindowDuration,1e-10,
   row.host+' published receiver duration matches sampled tick lattice');
 assert.ok(Number.isFinite(r.courantNumber)&&r.courantNumber>0&&r.courantNumber<=.45+1e-12,row.host+' CFL bound under edited speed');
 assert.ok(Number.isFinite(r.centerScreenIntensity)&&r.centerScreenIntensity>=0&&Number.isFinite(r.peakScreenIntensity)&&r.peakScreenIntensity>0,row.host+' real finite-window receiver values');
 assert.ok(Array.isArray(r.screenField)&&r.screenField.length===150&&r.screenField.every(Number.isFinite),row.host+' finite receiver field');
 assert.ok(Array.isArray(r.screenIntensity)&&r.screenIntensity.length===150&&r.screenIntensity.every(x=>Number.isFinite(x)&&x>=0),row.host+' finite mean-square data');
 return {params:params(r),fieldTime:r.fieldTime,outerTime:r.t,stepsRun:r.stepsRun,solverDt:r.solverDt,courantNumber:r.courantNumber,
  averageStartTime:r.averageStartTime,receiverSamplingLattice:{firstEligibleTick,firstSampleTime:firstEligibleTick*r.solverDt,
   lastSampleTick:r.stepsRun,lastSampleTime:r.fieldTime,expectedSampleCount:expectedSamples,observedSampleCount:r.screenAverageSamples,
   sampleWindowDuration,contract:'inclusive actual solver ticks k with k*dt >= averageStartTime; duration N*dt'},
  screenAverageSamples:r.screenAverageSamples,screenAverageDuration:sampleWindowDuration,
  centerScreenIntensity:r.centerScreenIntensity,peakScreenIntensity:r.peakScreenIntensity,view:result.view,
  physicalOracle:'finite-window mean-square displacement only'};
}
async function runHost(browser,host,origin,exported){
 const file=host==='file',row={host:file?'file:// standalone, disconnected':'Web',preset:PRESET,status:'HOLD',errors:[],network:[],edits:[],shots:[]},contexts=[];
 const directStock={wavelengthCells:10,waveSpeed:2,amplitude:1,slitSepCells:30,slitWidthCells:5};
 try{
  let o=await open(browser,file,origin,exported,row);contexts.push(o.context);
  const base=stepEvidence(await step(o.page,file,row.host+' authored A=1'),row.host+' baseline');row.baseline=base;
  row.shots.push(await shot(o.page,file,'baseline-step'));await o.context.close();contexts.pop();
  o=await open(browser,file,origin,exported,row);contexts.push(o.context);await traceInput(o.page);
  const a=await apply(o.page,file,'amplitude',1.2,row,directStock);const at0=a.r;
  near(at0.waveSpeed,2,1e-12,row.host+' amplitude-only physical match speed');near(at0.wavelengthCells,10,0,row.host+' amplitude-only match wavelength');
  row.shots.push(await shot(o.page,file,'amplitude-1_2-t0'));
  const amp=stepEvidence(await step(o.page,file,row.host+' edited A=1.2'),row.host+' changed amplitude');
  const ratio=amp.maxAmplitude/base.maxAmplitude;near(ratio,1.2,2e-6,row.host+' linear scalar-wave amplitude ratio');
  assert.equal(amp.stepsRun,base.stepsRun,row.host+' matched step count');near(amp.fieldTime,base.fieldTime,1e-12,row.host+' matched physical time');
  row.amplitude={...amp,baselineMaxAmplitude:base.maxAmplitude,ratio,expectedRatio:1.2,oracle:'same input state and time step; linear scalar wave equation gives field proportional to A'};
  await o.context.close();contexts.pop();
  o=await open(browser,file,origin,exported,row);contexts.push(o.context);await traceInput(o.page);
  let s=await apply(o.page,file,'wavelengthCells',12,row,directStock);near(s.r.incidentWavelength,.6,1e-12,row.host+' edited wavelength in metres');
  near(s.r.frequency,2/.6,1e-12,row.host+' frequency after wavelength change');
  const wavelength12={...directStock,wavelengthCells:12};
   s=await apply(o.page,file,'waveSpeed',1.8,row,wavelength12);near(s.r.incidentWavelength,.6,1e-12,row.host+' speed edit preserves wavelength');
  near(s.r.frequency,3,1e-12,row.host+' frequency after independent c edit');
  assert.ok(s.r.solverDt>0&&s.r.courantNumber>0&&s.r.courantNumber<=.45+1e-12,row.host+' solver step and CFL before run');
  row.shots.push(await shot(o.page,file,'lambda-12-c-1_8-t0'));
  row.receiver=await receiver(o.page,file,row);row.shots.push(await shot(o.page,file,'lambda-12-c-1_8-receiver'));
  assert.deepEqual(row.errors,[],row.host+' browser errors empty');assert.deepEqual(row.network,[],row.host+' no external network');
  row.status='PASS_SCOPED_SOURCE_SCALARS_AND_FINITE_WAVE';
 }catch(e){row.status='RED';row.failure=String(e?.stack||e);
  if(contexts.length){const p=contexts[contexts.length-1].pages()[0];if(p&&!p.isClosed())try{row.failureSample=await read(p,file);row.shots.push(await shot(p,file,'failure'));}catch{}}
 }finally{for(const c of contexts)await c.close().catch(()=>{});}
 return row;
}
async function exportFile(){
 const out=path.join(OUT,'standalone-fdtd-double-slit-fast.html');
 try{const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
   '--model='+MODEL,'--preset='+PRESET,'--out='+out],{cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(out))throw Error('exporter produced no HTML');
  const b=fs.readFileSync(out),entry={model:MODEL,preset:PRESET,bytes:b.length,sha256:SHA(b),status:'BUILT',stdout:stdout.trim().slice(-1000)};
  report.exports.push(entry);return {url:pathToFileURL(out).href,entry};
 }catch(e){report.exports.push({status:'HOLD_EXPORT',error:String(e?.stderr||e?.stack||e).slice(0,3000)});return null;}
}
function verifyBuild(){
 const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
 if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact Web build provenance'};
 const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(i));
 const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
  const f=path.join(d,e.name),r=path.relative(DIST,f);return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHA(fs.readFileSync(f))]];
 });
 const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
 return {status:provenance.source===PRODUCT&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
let browser,server,origin;
try{
 if(report.errors.length)throw Error(report.errors.join('\n'));
 const plugin=fs.readFileSync(path.join(ROOT,'simulations/wave-2d-ripple-fdtd/plugin.ts'),'utf8');
 assert.ok(plugin.includes("id:'wave-source',label:'波源参数',keys:['wavelengthCells','waveSpeed','amplitude']"),
  'exact W02 wave-source direct-scalar declaration');
 report.sourceContract='PASS: exact model scalar group captured with source hashes';
 if(SCOPE!=='file'){report.build=verifyBuild();if(report.build.status!=='VERIFIED')throw Error('Web source provenance mismatch');
  const started=await startDistServer();server=started.server;origin=started.origin;report.hostClaims.web=true;}
 browser=await launchBrowser();report.browser=browser.version();
 if(SCOPE!=='file')report.hosts.push(await runHost(browser,'web',origin,null));
 if(SCOPE!=='web'){const exported=await exportFile();if(exported){report.hostClaims.file=true;report.hosts.push(await runHost(browser,'file',null,exported));}
  else report.hosts.push({host:'file:// standalone',status:'HOLD_EXPORT'});}
 const expected=SCOPE==='all'?2:1;
 const passLabel=SCOPE==='all'?'PASS_SCOPED_SOURCE_SCALARS_WEB_FILE':SCOPE==='web'?'PASS_SCOPED_SOURCE_SCALARS_WEB_ONLY':'PASS_SCOPED_SOURCE_SCALARS_FILE_ONLY';
 report.overall=report.hosts.length===expected&&report.hosts.every(row=>row.status==='PASS_SCOPED_SOURCE_SCALARS_AND_FINITE_WAVE')?passLabel:'HOLD';
}catch(e){report.overall='HOLD';report.errors.push(String(e?.stack||e));}
finally{
 if(browser)await browser.close().catch(()=>{});if(server)await new Promise(resolve=>server.close(resolve));
 report.completedAt=new Date().toISOString();const file=path.join(OUT,'report.json');
 fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
 console.log(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
  hosts:report.hosts.map(x=>({host:x.host,status:x.status,error:x.failure,edits:x.edits.length,samples:x.receiver?.screenAverageSamples})),
  exports:report.exports.map(x=>({status:x.status,sha256:x.sha256,bytes:x.bytes})),errors:report.errors},null,2));
}
if(report.overall==='HOLD'||report.hosts.some(x=>x.status==='RED'||x.status==='HOLD_EXPORT'))process.exitCode=1;
