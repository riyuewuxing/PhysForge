#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Narrow W02 refraction-source audit. It fills the only W02 mode-family gap in
// R249/R313: A, incident wavelength and reference speed through the real local
// source group while refraction is active. It also verifies one trusted Web
// keyboard mode transition. The disconnected product exposes no mode-only
// selector, so its authored refraction preset button is used without claiming
// an independent offline mode control. No receiver window is entered.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd';
const REFRACTION_PRESET='fdtd-refraction-snell';
const WEB_KEYBOARD_START_PRESET='fdtd-obstacle-shadow-bend';
const PRODUCT_PIN='59db305dd0682101abc32d6d222561ba9d2c5737'; // exact R342 product-equivalent baseline
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||PRODUCT_PIN).trim();
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const VIEWPORT={width:1440,height:900},DX=.05;
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-refraction-source-keyboard');
const DIST=path.resolve(ROOT,'apps/web/dist');
const OFFLINE_HTML=path.join(OUT,'refraction-exact-source.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const TARGET={amplitude:1.2,wavelengthCells:14,waveSpeed:1.8};
const LATTICE={
  amplitude:{min:0,max:1.5,step:.1},
  wavelengthCells:{min:6,max:20,step:1},
  waveSpeed:{min:.5,max:2,step:.1}
};
const SOURCE_PINS=[
  ['simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md','95188cfcbcc4f2648a57946b8d1f684cb22bf3dd'],
  ['simulations/wave-2d-ripple-fdtd/engine.ts','249281de6a20c9126877c1688bfbcd80c23ab7bb'],
  ['simulations/wave-2d-ripple-fdtd/plugin.ts','e66ddf0ea920f5cea4fb97fd1938325ee2ac5218'],
  ['simulations/wave-2d-ripple-fdtd/presets.ts','87b6a694cb87f231f85840c55d1087746b991bca'],
  ['simulations/wave-2d-ripple-fdtd/directManipulation.test.ts','41f49a96ccab92c580db75d9f9b2b13e3b5cabc1'],
  ['apps/web/src/components/RightControlPanel.tsx','efac3d0d7d139e90e03513148dd24e8ec9439a62'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/SimulationStage.tsx','f1f7df16aabd1a8d5e8d9f0312f275704ad9a815'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','e03448356f9a6a127944a9e6d389a4d688c53c2e'],
  ['packages/sim-sdk/src/controlHandles.ts','27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  ['simulations/catalog.ts','58e6085946fc267ab07559ff6f7de0a23daf90e4'],
  ['simulations/registry.ts','00f64f7a0fd62fdb4bcd63bc49049765ae568b23'],
  ['apps/web/src/index.css','a50d601152c5f906aef2a2725f907eb4f9eb9ac1'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const report={
  schema:'physforge.dot-direct.w02-refraction-source-keyboard.v1',
  scope:'One valid classroom refraction stock only. Web: trusted native ArrowDown from obstacle to refraction mode. Web and disconnected file://: actual local wave-source A/λ/c edits at t=0, independent source/transmitted readbacks and CFL, plus paired single-step field-amplitude control. No receiver window, camera, geometry, invalid overlap or presentation replay.',
  productSource:PRODUCT,sourceCommit:SOURCE,requestedProduct:PRODUCT_PIN,
  model:MODEL,preset:REFRACTION_PRESET,webKeyboardStartPreset:WEB_KEYBOARD_START_PRESET,
  viewport:VIEWPORT,sourceScalars:TARGET,
  reusedEvidence:[
    'R249: fast-double source-scalar and receiver harness only; fast-double is not repeated.',
    'R313/R315: A/λ/c source-group testing in single-slit, obstacle and ordinary double-slit only; none of those stocks are repeated.',
    'R193/R198: authored refraction medium-index change and finite receiver propagation reused; refractiveIndexN is not edited and no receiver window is rerun.',
    'R325/R327: file and Web active-cancel scopes reused; no pointer cancellation is replayed.',
    'Existing W02 mode-role audit: Web has the real #param-mode selector; offline has only whole authored preset buttons and no independent #sf-param-mode.'
  ],
  exclusions:[
    'The three newly gated source parameters are checked in refraction only; this is not all-six-preset or whole-W02 acceptance.',
    'The refraction medium index is preserved unchanged; this audit does not repeat R193/R198 medium-scalar or receiver evidence.',
    'One real internal solver tick is used only for a paired source-amplitude ratio. It is not receiver propagation or a finite-window output.',
    'Scalar acoustic FDTD classroom analogy only; no measured water-wave, energy-flux, far-field or steady-state claim.',
    'No physical touchscreen/device, hardware DPR, 4K, fullscreen, screenshot-quality, or formal V4 admission claim.'
  ],
  productBlobPins:[],webBuild:null,fileFixture:null,browser:null,webMode:null,
  hosts:[],errors:[],completedAt:null,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,origin=null;

const by=(page,id)=>page.getByTestId(id);
const canvasId=file=>file?'sf-canvas':'simulation-canvas';
const rangeId=(file,key)=>(file?'sf-param-':'param-slider-')+key;
const clone=x=>JSON.parse(JSON.stringify(x));
const close=(actual,expected,tol,label)=>assert.ok(
  Number.isFinite(Number(actual))&&Number.isFinite(Number(expected))&&Math.abs(Number(actual)-Number(expected))<=tol,
  label+': '+JSON.stringify({actual,expected,tol})
);
async function sync(page){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
}
async function read(page,file){
  return by(page,canvasId(file)).evaluate(el=>({
    r:JSON.parse(el.dataset.rippleRendered||'null'),
    view:JSON.parse(el.dataset.rippleView||'null'),
    rect:el.getBoundingClientRect().toJSON(),
    viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine}
  }));
}
async function waitRenderedMode(page,file,mode,label){
  const id=canvasId(file);
  await page.waitForFunction(({id,mode})=>{
    let r=null;try{r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
    return r?.mode===mode&&r.t===0&&r.fieldTime===0&&r.stepsRun===0&&r.screenAverageSamples===0;
  },{id,mode},{timeout:16000}).catch(e=>{throw new Error(label+' exact t=0 mode state failed: '+e.message);});
  await sync(page);
  return read(page,file);
}
async function waitRefraction(page,file,label,expected={}){
  const sample=await waitRenderedMode(page,file,'refraction-prism',label);
  for(const [key,value] of Object.entries(expected))close(sample.r[key],value,0,label+' exact refraction '+key);
  return sample;
}
function assertRefraction(sample,label,expected={}){
  const r=sample.r;assert.ok(r,label+' actual rendered W02 frame exists');
  assert.equal(r.mode,'refraction-prism',label+' exact refraction mode');
  assert.equal(r.t,0,label+' outer physics clock remains t=0');
  assert.equal(r.fieldTime,0,label+' internal field clock remains t=0');
  assert.equal(r.stepsRun,0,label+' no solver tick before requested single-step pair');
  assert.equal(r.screenAverageSamples,0,label+' no receiver sample');
  assert.equal(r.centerScreenIntensity,undefined,label+' no fabricated receiver reading');
  for(const [k,v] of Object.entries(expected))close(r[k],v,0,label+' exact authored '+k);
  assert.equal(r.geometry?.valid,true,label+' geometry remains a valid refraction model state');
  const n=Number(r.refractiveIndexN),c=Number(r.waveSpeed),lambdaCells=Number(r.wavelengthCells);
  assert.ok(Number.isFinite(n)&&n>=1,label+' finite positive unchanged authored refractive index');
  close(r.incidentWavelength,lambdaCells*DX,1e-12,label+' independent λcells·Δx source wavelength');
  close(r.frequency,c/(lambdaCells*DX),1e-12,label+' independent f=c/λ');
  close(r.transmittedSpeed,c/n,1e-12,label+' independent c/n transmitted speed');
  close(r.transmittedWavelength,lambdaCells*DX/n,1e-12,label+' independent λ/n transmitted wavelength');
  assert.ok(Number.isFinite(r.solverDt)&&r.solverDt>0,label+' actual finite positive internal solver dt');
  assert.ok(Number.isFinite(r.courantNumber)&&r.courantNumber>0&&r.courantNumber<=.45+1e-12,label+' actual CFL is inside engine contract');
  close(r.courantNumber,c*r.solverDt/DX,1e-12,label+' independently recomputed Courant number');
  return {mode:r.mode,t:r.t,fieldTime:r.fieldTime,stepsRun:r.stepsRun,screenAverageSamples:r.screenAverageSamples,
    amplitude:r.amplitude,wavelengthCells:r.wavelengthCells,waveSpeed:r.waveSpeed,refractiveIndexN:n,
    incidentWavelength:r.incidentWavelength,frequency:r.frequency,transmittedSpeed:r.transmittedSpeed,
    transmittedWavelength:r.transmittedWavelength,solverDt:r.solverDt,courantNumber:r.courantNumber,
    geometry:clone(r.geometry)};
}
async function waitReadback(page,file,key,value,label){
  await page.waitForFunction(({id,value})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');return !!el&&Number(el.value)===Number(value);
  },{id:rangeId(file,key),value},{timeout:14000}).catch(e=>{throw new Error(label+' exact inspector readback missing: '+e.message);});
}
async function installScalarTrace(page){
  await page.evaluate(()=>{
    window.__w02RefractionTrace={input:[],apply:[],mode:[]};
    document.addEventListener('input',e=>{
      const el=e.target instanceof Element?e.target:null,id=el?.getAttribute('data-testid')||'';
      if(id.startsWith('direct-scalar-value-'))window.__w02RefractionTrace.input.push({
        trusted:e.isTrusted,id,value:('value'in el)?String(el.value):null
      });
    },true);
    document.addEventListener('click',e=>{
      const el=e.target instanceof Element?e.target:null,b=el?.closest('button[type="submit"]');
      if(b)window.__w02RefractionTrace.apply.push({trusted:e.isTrusted,text:(b.innerText||'').trim()});
    },true);
  });
}
async function measureSourceTrigger(page,file,row){
  const trigger=by(page,'direct-scalar-wave-source');
  await trigger.waitFor({state:'visible',timeout:12000});
  const bounds=await trigger.boundingBox(),canvas=await by(page,canvasId(file)).boundingBox();
  assert.ok(bounds&&canvas,row.host+' source trigger and exact drawing canvas DOM boxes');
  const measured=await trigger.evaluate(el=>{
    const r=el.getBoundingClientRect(),style=getComputedStyle(el),cx=r.left+r.width/2,cy=r.top+r.height/2,hit=document.elementFromPoint(cx,cy);
    return {tag:el.tagName,type:el instanceof HTMLButtonElement?el.type:null,text:(el.innerText||el.textContent||'').trim(),
      hidden:el.hidden,display:style.display,visibility:style.visibility,opacity:Number(style.opacity),
      width:r.width,height:r.height,minHeightPx:Number.parseFloat(style.minHeight),
      center:{x:cx,y:cy},centerHit:{tag:hit?.tagName||null,exactButton:hit===el,
        insideButton:!!hit&&el.contains(hit),testId:hit instanceof HTMLElement?hit.dataset.testid||null:null},
      inViewport:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight};
  });
  row.sourceTrigger=measured;
  assert.equal(measured.tag,'BUTTON',row.host+' actual native source-group button');
  assert.equal(measured.type,'button',row.host+' source-group button is non-submit');
  assert.equal(measured.text,'波源参数',row.host+' actual local-group label');
  assert.equal(measured.hidden,false,row.host+' source-group button is not hidden');
  assert.notEqual(measured.display,'none',row.host+' source-group control is laid out');
  assert.equal(measured.visibility,'visible',row.host+' source-group button is visible');
  close(measured.minHeightPx,30,.5,row.host+' actual source-control minimum-height contract');
  assert.ok(measured.opacity>0&&measured.width>0&&measured.height>=measured.minHeightPx-.5&&measured.inViewport,
    row.host+' actual source-group trigger has a visible hit area in viewport');
  assert.ok(measured.centerHit.exactButton||measured.centerHit.insideButton,
    row.host+' source button center resolves to its own unobstructed native button');
  assert.ok(bounds.x>=canvas.x-1&&bounds.y>=canvas.y-1&&bounds.x+bounds.width<=canvas.x+canvas.width+1&&
    bounds.y+bounds.height<=canvas.y+canvas.height+1,row.host+' source control remains inside its actual canvas');
  return trigger;
}
async function editSourceScalar(page,file,row,key,value,expectedBefore){
  const before=await read(page,file);
  assertRefraction(before,row.host+' before '+key,expectedBefore);
  const trigger=await measureSourceTrigger(page,file,row);
  await trigger.click();
  const input=by(page,'direct-scalar-value-'+key);
  await input.waitFor({state:'visible',timeout:10000});
  const lattice=LATTICE[key];
  for(const name of ['min','max','step'])close(await input.getAttribute(name),lattice[name],1e-12,
    row.host+' exact authored '+key+' '+name);
  const beforeTrace=await page.evaluate(()=>({
    input:window.__w02RefractionTrace.input.length,apply:window.__w02RefractionTrace.apply.length
  }));
  await input.fill(String(value));
  assert.equal(Number(await input.inputValue()),value,row.host+' exact actual local '+key+' value before Apply');
  assert.equal(await input.evaluate(el=>el.validity.valid),true,row.host+' native number input accepts on-lattice '+key);
  const form=input.locator('xpath=ancestor::form');
  const apply=form.locator('button[type="submit"]');
  assert.equal((await apply.innerText()).trim(),'应用',row.host+' actual Apply button for '+key);
  await apply.click();
  const next={...expectedBefore,[key]:value};
  await waitReadback(page,file,key,value,row.host+' applied '+key);
  const sample=await waitRefraction(page,file,row.host+' applied '+key,next);
  const state=assertRefraction(sample,row.host+' applied '+key,next);
  const events=await page.evaluate(({beforeTrace,key})=>({
    input:window.__w02RefractionTrace.input.slice(beforeTrace.input)
      .filter(e=>e.id==='direct-scalar-value-'+key),
    apply:window.__w02RefractionTrace.apply.slice(beforeTrace.apply)
  }),{beforeTrace,key});
  assert.ok(events.input.some(e=>e.trusted&&Number(e.value)===value),row.host+' actual trusted native input event for '+key);
  assert.ok(events.apply.some(e=>e.trusted&&e.text==='应用'),row.host+' actual trusted Apply click for '+key);
  row.edits.push({key,value,state,events,inspectorValue:await by(page,rangeId(file,key)).inputValue()});
  return sample;
}
async function openPanelDetails(page){
  const details=page.locator('summary').filter({hasText:'更多参数与图层'}).first();
  if(await details.count()){
    await details.waitFor({state:'visible',timeout:10000});
    const open=await details.evaluate(el=>el.parentElement instanceof HTMLDetailsElement?el.parentElement.open:false);
    if(!open)await details.click();
  }
}
async function enterWebRefraction(page,row){
  await by(page,'preset-select').waitFor({state:'visible',timeout:12000});
  await by(page,'preset-select').selectOption(WEB_KEYBOARD_START_PRESET);
  await waitRenderedMode(page,false,'obstacle-diffraction',row.host+' actual obstacle stock before keyboard mode change');
  await openPanelDetails(page);
  const selector=page.locator('#param-mode');
  await selector.waitFor({state:'visible',timeout:12000});
  const values=await selector.locator('option').evaluateAll(options=>options.map(o=>o.value));
  assert.deepEqual(values,['double-slit','single-slit','obstacle-diffraction','refraction-prism'],
    'actual Web mode selector exposes four authored W02 values');
  assert.equal(await selector.inputValue(),'obstacle-diffraction','actual obstacle stock selected before native D edit');
  await selector.evaluate(el=>{
    window.__w02RefractionTrace.mode=[];
    for(const type of ['keydown','input','change'])el.addEventListener(type,e=>window.__w02RefractionTrace.mode.push({
      type,isTrusted:e.isTrusted,key:e.key||null,value:el.value,time:performance.now()
    }),true);
  });
  await selector.focus();
  assert.equal(await selector.evaluate(el=>document.activeElement===el),true,'Web native mode selector receives real keyboard focus');
  await selector.press('ArrowDown');
  await page.waitForFunction(()=>document.querySelector('#param-mode')?.value==='refraction-prism'&&
    JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.rippleRendered||'null')?.mode==='refraction-prism',
    undefined,{timeout:14000}).catch(e=>{throw new Error('native Web ArrowDown did not select refraction: '+e.message);});
  const events=await page.evaluate(()=>window.__w02RefractionTrace.mode||[]);
  assert.ok(events.some(e=>e.type==='keydown'&&e.key==='ArrowDown'&&e.isTrusted),
    'Web selector delivered a true trusted ArrowDown event');
  assert.ok(events.some(e=>e.type==='change'&&e.value==='refraction-prism'&&e.isTrusted),
    'Web selector delivered a true trusted discrete mode change');
  const sample=await waitRefraction(page,false,row.host+' native keyboard mode');
  row.modeSwitch={path:'actual Web #param-mode native select',from:'obstacle-diffraction',to:'refraction-prism',
    trustedEvents:events,rendered:assertRefraction(sample,row.host+' after native mode',{})};
  return sample;
}
async function selectFilePreset(page,row){
  const noMode=await page.locator('#sf-param-mode').count();
  assert.equal(noMode,0,'disconnected standalone has no independent mode-only selector; do not invent one');
  await by(page,'sf-preset-list').waitFor({state:'visible',timeout:10000});
  const button=page.locator('[data-preset-id="'+REFRACTION_PRESET+'"]');
  assert.equal(await button.count(),1,'exact authored refraction preset button exists in standalone');
  await button.click();
  assert.equal(await button.getAttribute('aria-pressed'),'true','actual full refraction preset is selected');
  row.modeSwitch={path:'authored standalone preset button (full preset, not mode-only)',
    modeInspector:'NOT_EXPOSED',preset:REFRACTION_PRESET};
  return waitRefraction(page,true,row.host+' standalone authored refraction stock');
}
async function openHost(file,row,preset){
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',
    serviceWorkers:'block',offline:file});
  const page=await context.newPage();page.setDefaultTimeout(18000);
  page.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
  page.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  page.on('request',q=>{
    if(!/^https?:\/\//.test(q.url()))return;
    let same=false;try{same=!file&&new URL(q.url()).origin===new URL(origin).origin;}catch{}
    if(!same)row.network.push(q.url());
  });
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){
      const same=!file&&u.origin===new URL(origin).origin;
      if(!same)return route.abort();
    }
    return route.continue();
  });
  if(file){
    await page.goto(pathToFileURL(OFFLINE_HTML).href,{waitUntil:'domcontentloaded',timeout:30000});
    await by(page,'singlefile-shell').waitFor({state:'visible',timeout:12000});
    assert.equal(await by(page,'singlefile-shell').getAttribute('data-model-id'),MODEL,'exact offline W02 app shell');
    await by(page,'sf-canvas').waitFor({state:'visible',timeout:12000});
  }else{
    await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,
      MODEL,{timeout:22000});
    await by(page,'simulation-canvas').waitFor({state:'visible',timeout:12000});
  }
  const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine}));
  assert.equal(viewport.width,VIEWPORT.width,row.host+' exact CSS viewport width');
  assert.equal(viewport.height,VIEWPORT.height,row.host+' exact CSS viewport height');
  assert.equal(viewport.dpr,1,row.host+' emulated DPR 1');
  if(file)assert.equal(viewport.onLine,false,row.host+' actual file host is disconnected');
  else assert.equal(viewport.onLine,true,row.host+' Web host is online on same-origin runner');
  row.viewport=viewport;
  await installScalarTrace(page);
  if(file)await selectFilePreset(page,row);
  else{
    await by(page,'right-control-panel').waitFor({state:'visible',timeout:12000});
    await openPanelDetails(page);
    await enterWebRefraction(page,row);
  }
  await sync(page);
  return {context,page,sample:await read(page,file),file};
}
async function waitOneInternalTick(page,file,label){
  const button=file?page.getByRole('button',{name:'单步',exact:true}).first():by(page,'btn-step');
  await button.waitFor({state:'visible',timeout:12000});
  assert.equal(await button.isDisabled(),false,label+' actual single-step control enabled');
  const before=(await read(page,file)).r;
  assert.equal(before.stepsRun,0,label+' starts before first FDTD step');
  await button.click();
  await page.waitForFunction(({id})=>{
    let r=null;try{r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
    return r?.stepsRun>0&&r?.fieldTime>0;
  },{id:canvasId(file)},{timeout:14000}).catch(e=>{throw new Error(label+' real one-step control did not advance: '+e.message);});
  const after=(await read(page,file)).r;
  assert.equal(after.mode,'refraction-prism',label+' mode remains refraction');
  const stageStep=1/60;
  close(after.t,stageStep,1e-12,label+' one actual host outer clock step');
  const expectedSteps=Math.floor(stageStep/after.solverDt+1e-10);
  assert.ok(expectedSteps>=1,label+' at least one actual field step expected');
  assert.equal(after.stepsRun,expectedSteps,label+' internal lattice advances exactly the field substeps implied by one host step');
  assert.equal(after.screenAverageSamples,0,label+' no finite receiver sample at first step');
  assert.equal(after.centerScreenIntensity,undefined,label+' no receiver intensity readout');

  assert.ok(Number.isFinite(after.maxAmplitude)&&after.maxAmplitude>0,label+' finite nonzero source field after one real step');
  close(after.fieldTime,after.stepsRun*after.solverDt,1e-10,label+' real field time equals actual solver tick lattice');
  assert.ok(after.courantNumber>0&&after.courantNumber<=.45+1e-12,label+' exact W02 CFL remains safe');
  return {mode:after.mode,t:after.t,fieldTime:after.fieldTime,stepsRun:after.stepsRun,solverDt:after.solverDt,
    maxAmplitude:after.maxAmplitude,courantNumber:after.courantNumber,screenAverageSamples:after.screenAverageSamples,
    params:{amplitude:Number(after.amplitude),wavelengthCells:Number(after.wavelengthCells),waveSpeed:Number(after.waveSpeed)}};
}
async function auditHost(file){
  const row={host:file?'disconnected file://':'public Web',status:'HOLD',modeSwitch:null,edits:[],amplitudePair:null,
    screenshots:[],errors:[],network:[]};
  let ctx=null;
  try{
    const opened=await openHost(file,row,REFRACTION_PRESET);ctx=opened.context;
    const page=opened.page;
    let expected={wavelengthCells:Number(opened.sample.r.wavelengthCells),waveSpeed:Number(opened.sample.r.waveSpeed),
      amplitude:Number(opened.sample.r.amplitude)};
    const n=Number(opened.sample.r.refractiveIndexN);
    assertRefraction(opened.sample,row.host+' exact entered stock',expected);
    row.stock={params:expected,refractiveIndexN:n,geometry:opened.sample.r.geometry,
      solverDt:opened.sample.r.solverDt,courantNumber:opened.sample.r.courantNumber};
    for(const key of ['wavelengthCells','waveSpeed','amplitude']){
      expected={...expected,[key]:TARGET[key]};
      const current=await read(page,file);
      const beforeState={wavelengthCells:Number(current.r.wavelengthCells),waveSpeed:Number(current.r.waveSpeed),amplitude:Number(current.r.amplitude)};
      await editSourceScalar(page,file,row,key,TARGET[key],beforeState);
      const after=await read(page,file);
      assertRefraction(after,row.host+' final direct source state',expected);
      assert.equal(Number(after.r.refractiveIndexN),n,row.host+' refraction-medium input remained unchanged');
      assert.equal(after.r.stepsRun,0,row.host+' source edits never advance solver');
      row.readbacks={
        sourceWavelengthM:after.r.incidentWavelength,
        sourceFrequencyHz:after.r.frequency,
        transmittedSpeed:after.r.transmittedSpeed,
        transmittedWavelengthM:after.r.transmittedWavelength,
        independent:{lambdaCellsTimesDX:TARGET.wavelengthCells*DX,
          fEqualsCOverLambda:TARGET.waveSpeed/(TARGET.wavelengthCells*DX),
          transmittedSpeedCOverN:TARGET.waveSpeed/n,
          transmittedLambdaOverN:TARGET.wavelengthCells*DX/n}
      };
    }
    row.beforeStep=await (async()=>{
      const before=await read(page,file);assertRefraction(before,row.host+' before one exact solver tick',TARGET);
      const screenshot=await capture(page,file,row,'refraction-direct-scalars-t0');
      return {state:assertRefraction(before,row.host+' captured final t=0',TARGET),screenshot};
    })();
    const editedStep=await waitOneInternalTick(page,file,row.host+' edited A=1.2 λ=0.70 m c=1.8 m/s');
    row.editedAmplitudeTick=editedStep;
    await capture(page,file,row,'refraction-edited-one-step');
    row.status='PASS_SCOPED_REFRACTION_SOURCE_SCALARS_T0_AND_SINGLE_TICK';
    return row;
  }catch(e){
    row.status='HOLD';row.failure=String(e?.stack||e);
    return row;
  }finally{
    if(ctx)await ctx.close().catch(()=>{});
  }
}
async function auditAmplitudeControl(file){
  const row={host:file?'disconnected file:// amplitude control':'public Web amplitude control',status:'HOLD',errors:[],network:[],edits:[],screenshots:[]};
  let ctx=null;
  try{
    const opened=await openHost(file,row,REFRACTION_PRESET);ctx=opened.context;
    const page=opened.page;
    const stock={wavelengthCells:Number(opened.sample.r.wavelengthCells),waveSpeed:Number(opened.sample.r.waveSpeed),
      amplitude:Number(opened.sample.r.amplitude)};
    const expected={...stock,wavelengthCells:TARGET.wavelengthCells,waveSpeed:TARGET.waveSpeed};
    assertRefraction(opened.sample,row.host+' authored control stock',stock);
    for(const key of ['wavelengthCells','waveSpeed']){
      const current=await read(page,file);
      const before={wavelengthCells:Number(current.r.wavelengthCells),waveSpeed:Number(current.r.waveSpeed),amplitude:Number(current.r.amplitude)};
      await editSourceScalar(page,file,row,key,TARGET[key],before);
    }
    const sample=await read(page,file);assertRefraction(sample,row.host+' baseline amplitude matched λ/c',expected);
    assert.equal(sample.r.amplitude,stock.amplitude,row.host+' control amplitude remains authored baseline');
    row.t0={state:assertRefraction(sample,row.host+' amplitude control ready',expected),amplitude:stock.amplitude};
    row.screenshot=await capture(page,file,row,'refraction-baseline-amplitude-t0');
    row.oneTick=await waitOneInternalTick(page,file,row.host+' baseline A one exact solver tick');
    await capture(page,file,row,'refraction-baseline-amplitude-one-step');
    row.status='PASS_SCOPED_REFRACTION_BASELINE_AMPLITUDE_CONTROL';
    return row;
  }catch(e){
    row.status='HOLD';row.failure=String(e?.stack||e);
    return row;
  }finally{if(ctx)await ctx.close().catch(()=>{});}
}
async function capture(page,file,row,name){
  const filename=(file?'file':'web')+'-'+name+'.png';
  const bytes=await page.screenshot({animations:'disabled'});
  fs.writeFileSync(path.join(OUT,filename),bytes);
  const item={file:filename,bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()};
  row.screenshots.push(item);return item;
}
async function verifySource(){
  assert.equal(PRODUCT,PRODUCT_PIN,'Only the exact R342 product-equivalent baseline is allowed');
  assert.ok(/^[0-9a-f]{40}$/i.test(SOURCE),'Audit source must be exact full SHA');
  const head=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
  assert.equal(SOURCE,head,'reported source must be the checked-out exact audit commit');
  report.productBlobPins=SOURCE_PINS.map(([file,expected])=>({
    path:file,expected,actual:execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim()
  }));
  for(const pin of report.productBlobPins)assert.equal(pin.actual,pin.expected,'R329 model/host/package source pin differs: '+pin.path);
}
function verifyWebBuild(){
  const provenancePath=path.join(DIST,'t02-build-provenance.json'),indexPath=path.join(DIST,'index.html');
  if(!fs.existsSync(provenancePath)||!fs.existsSync(indexPath))return {status:'HOLD',reason:'missing exact public Web dist provenance'};
  const provenance=JSON.parse(fs.readFileSync(provenancePath,'utf8'));
  const indexSha256=SHA(fs.readFileSync(indexPath));
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const full=path.join(dir,entry.name),rel=path.relative(DIST,full);
    return entry.isDirectory()?walk(full):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(full))]];
  });
  const distSha256=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  const exactSource=provenance.source===PRODUCT||provenance.source===SOURCE;
  return {status:exactSource&&provenance.indexSha256===indexSha256&&provenance.distSha256===distSha256?'VERIFIED':'MISMATCH',
    provenance,indexSha256,distSha256,acceptedSourceSHAs:[PRODUCT,SOURCE]};
}
async function exportStandalone(){
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
    '--model='+MODEL,'--preset='+REFRACTION_PRESET,'--out='+OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  assert.ok(fs.existsSync(OFFLINE_HTML),'exact-source standalone refraction export exists');
  const bytes=fs.readFileSync(OFFLINE_HTML);
  report.fileFixture={path:path.relative(ROOT,OFFLINE_HTML),bytes:bytes.length,sha256:SHA(bytes),
    source:SOURCE,productEquivalent:PRODUCT,status:'BUILT_ONCE_FROM_EXACT_SOURCE',stdout:stdout.trim().slice(-1200)};
}
async function main(){
  await verifySource();
  await exportStandalone();
  report.webBuild=verifyWebBuild();
  assert.equal(report.webBuild.status,'VERIFIED','public Web build is exact R329/product-equivalent or exact audit-source');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();report.webOrigin=origin;
  const outputs=await Promise.all([
    auditHost(false),auditAmplitudeControl(false),auditHost(true),auditAmplitudeControl(true)
  ]);
  report.hosts=outputs;
  const normal=outputs.filter(x=>x.host==='public Web'||x.host==='disconnected file://');
  const controls=outputs.filter(x=>x.host.indexOf('amplitude control')>=0);
  for(const row of [...normal,...controls]){
    const errors=Object.values(row.errors||{}).flat();
    assert.deepEqual(errors,[],row.host+' no page/console/HTTP errors');
    assert.deepEqual(row.network||[],[],row.host+' no external network requests');
  }
  const web=normal.find(x=>x.host==='public Web'),file=normal.find(x=>x.host==='disconnected file://');
  const webControl=controls.find(x=>x.host==='public Web amplitude control');
  const fileControl=controls.find(x=>x.host==='disconnected file:// amplitude control');
  if(web?.status==='PASS_SCOPED_REFRACTION_SOURCE_SCALARS_T0_AND_SINGLE_TICK'&&
    file?.status==='PASS_SCOPED_REFRACTION_SOURCE_SCALARS_T0_AND_SINGLE_TICK'&&
    webControl?.status==='PASS_SCOPED_REFRACTION_BASELINE_AMPLITUDE_CONTROL'&&
    fileControl?.status==='PASS_SCOPED_REFRACTION_BASELINE_AMPLITUDE_CONTROL'){
    const a=web.editedAmplitudeTick.maxAmplitude/webControl.oneTick.maxAmplitude;
    const b=file.editedAmplitudeTick.maxAmplitude/fileControl.oneTick.maxAmplitude;
    close(a,TARGET.amplitude/webControl.oneTick.params.amplitude,2e-6,'Web same-source single-tick amplitude ratio');
    close(b,TARGET.amplitude/fileControl.oneTick.params.amplitude,2e-6,'file same-source single-tick amplitude ratio');
    const webControlRow=controls.find(x=>x.host==='public Web amplitude control');
    const fileControlRow=controls.find(x=>x.host==='disconnected file:// amplitude control');
    web.amplitudePair={baseline:webControl.oneTick,edited:web.editedAmplitudeTick,measuredRatio:a,expectedRatio:TARGET.amplitude/webControl.oneTick.params.amplitude};
    file.amplitudePair={baseline:fileControl.oneTick,edited:file.editedAmplitudeTick,measuredRatio:b,expectedRatio:TARGET.amplitude/fileControl.oneTick.params.amplitude};
    report.overall='PASS_SCOPED_REFRACTION_SOURCE_SCALARS_AND_TRUSTED_WEB_MODE_KEYBOARD';
  }else report.overall='HOLD';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.webBuild,
    fileFixture:report.fileFixture,hosts:report.hosts.map(row=>({host:row.host,status:row.status,failure:row.failure,
      edits:row.edits?.map(x=>({key:x.key,value:x.value})),modeSwitch:row.modeSwitch,
      amplitudePair:row.amplitudePair,oneTick:row.oneTick,errors:row.errors,network:row.network,screenshots:row.screenshots})),
    fatal:report.fatal,report:out},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  if(report.overall!=='PASS_SCOPED_REFRACTION_SOURCE_SCALARS_AND_TRUSTED_WEB_MODE_KEYBOARD')process.exitCode=1;
}