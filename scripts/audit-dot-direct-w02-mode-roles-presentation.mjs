import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02 discrete-mode/live-role audit. One safe classroom stock is moved only
// through the actual Web mode select; disconnected standalone uses its authored
// mode-bearing preset buttons because it has no independent mode inspector.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd',BASE_PRESET='fdtd-double-slit-fast';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-mode-roles-presentation');
const DIST=path.resolve(ROOT,'apps/web/dist');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const RETRY_ONLY=process.env.PF_W02_RETRY_ONLY==='1';
const SHA=b=>createHash('sha256').update(b).digest('hex');
const MODES=[
  {mode:'double-slit',preset:'fdtd-double-slit-fast',g:['slit-sep','slit-width'],s:['wave-source']},
  {mode:'single-slit',preset:'fdtd-single-slit-diffraction',g:['slit-width'],s:['wave-source']},
  {mode:'obstacle-diffraction',preset:'fdtd-obstacle-shadow-bend',g:['obstacle-half-width'],s:['wave-source']},
  {mode:'refraction-prism',preset:'fdtd-refraction-snell',g:[],s:['wave-source','refraction-medium']}
];
const REUSED_DOUBLE_GEOMETRY={runId:'48084738994',artifactId:'16178751157',
  result:'Root verified Web+disconnected file PASS_SCOPED_NATIVE_GEOMETRY_GATES for trusted slit-sep d=30→34, hidden waveField no-op, and post-t>0 no-op. Not replayed here.'};
const SOURCES=[
  'simulations/wave-2d-ripple-fdtd/PHYSICS_SPEC.md',
  'simulations/wave-2d-ripple-fdtd/engine.ts',
  'simulations/wave-2d-ripple-fdtd/plugin.ts',
  'simulations/wave-2d-ripple-fdtd/presets.ts',
  'apps/web/src/components/RightControlPanel.tsx',
  'apps/web/src/components/DirectScalarControls.tsx',
  'apps/web/src/App.tsx',
  'apps/web/src/components/SimulationStage.tsx',
  'apps/singlefile-exporter/src/SingleFileApp.tsx',
  'packages/sim-sdk/src/visualKit.ts',
  'scripts/audit-dot-direct-w02-mode-roles-presentation.mjs'
];
const report={
  schema:'physforge.dot-direct.w02-mode-roles-presentation.v1',
  scope:'Only W02 four-mode discrete role transition checks on one family. No solver propagation replay. Web uses actual mode select; offline file uses authentic mode-bearing preset buttons and records that an independent mode inspector is unsupported. Adds one Web compact and one large + app fullscreen-presentation canvas visibility spot.',
  sourceCommit:SOURCE,productSource:PRODUCT,model:MODEL,webBasePreset:BASE_PRESET,
  reusedEvidence:REUSED_DOUBLE_GEOMETRY,
  roleContract:Object.fromEntries(MODES.map(x=>[x.mode,{G:x.g,S:x.s}])),
  sourceFiles:[],sourceContract:null,build:null,browser:null,exports:[],
  standaloneModeInspector:'NOT_EXPOSED: SingleFileApp renders generic numeric and boolean fields but does not render a standalone select parameter control for mode. Its actual authored preset buttons load full preset parameter sets; they do not provide a mode-only control with all other parameters held fixed.',
  webModes:[],standalonePresets:[],presentationSpot:null,errors:[],
  limitations:[
    'Only one W02 model family; no claim of all six presets or full W02 A–G closure.',
    'No wave propagation is run; all geometry and mode transitions remain at t=0.',
    'The mode-equivalent standalone route uses authored preset buttons and therefore changes the whole preset parameter set; it is not evidence for an independent offline mode selector.',
    'Viewport spot is limited to Web 1280x720 compact and 1920x1080 big-screen/app-fullscreen-presentation; physical touchscreen, hardware fullscreen, 4K, and device acceptance remain NOT_RUN.',
    'Classroom scalar-acoustic FDTD analogy only; no far-field peak-spacing, convergence, energy-flux, or steady-state claim.'
  ],
  openGates:['Parent owns exact product build/artifact run and visual review.','Remaining W02 modes/presets/parameter boundaries and full presentation matrix remain open.']
};
fs.mkdirSync(OUT,{recursive:true});
for(const rel of SOURCES){
  const f=path.join(ROOT,rel);
  if(!fs.existsSync(f)){report.errors.push('missing source '+rel);continue;}
  const b=fs.readFileSync(f);
  report.sourceFiles.push({path:rel,bytes:b.length,sha256:SHA(b)});
}
if(!/^[0-9a-f]{40}$/i.test(SOURCE)||!/^[0-9a-f]{40}$/i.test(PRODUCT))report.errors.push('source/product must be full Git SHAs');
const by=(p,id)=>p.getByTestId(id);
const canvasId=file=>file?'sf-canvas':'simulation-canvas';
const read=async(p,file)=>by(p,canvasId(file)).evaluate(el=>({
  r:JSON.parse(el.dataset.rippleRendered||'null'),
  view:JSON.parse(el.dataset.rippleView||'null'),
  rect:el.getBoundingClientRect().toJSON(),
  browserViewport:{width:window.innerWidth,height:window.innerHeight},
  buffer:[el.width,el.height]
}));
const sync=p=>p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
const near=(a,e,t,label)=>assert.ok(Number.isFinite(a)&&Math.abs(a-e)<=t,label+': got '+a+', expected '+e+' ± '+t);
function expectedApertures(width,sep,mode){
  const first=mode==='single-slit'?Math.round(75-(width-1)/2):Math.round(75-(width-1)/2-sep/2);
  return mode==='double-slit'?[first,first+sep].map(j=>({firstJ:j,lastJ:j+width-1,centerJ:j+(width-1)/2,widthCells:width}))
    :mode==='single-slit'?[{firstJ:first,lastJ:first+width-1,centerJ:first+(width-1)/2,widthCells:width}]:[];
}
function verifyMode(sample,mode,label){
  const r=sample.r;assert.ok(r,label+' actual rendered W02 state');assert.equal(r.mode,mode,label+' rendered mode');
  assert.equal(r.fieldTime,0,label+' exact t=0');assert.equal(r.stepsRun,0,label+' no solver steps');
  assert.equal(r.geometry?.valid,true,label+' valid authored geometry');
  assert.ok(sample.view&&sample.view.scale>0&&sample.rect.width>0&&sample.rect.height>0,label+' actual drawing viewport');
  if(mode==='double-slit'||mode==='single-slit'){
    const expected=expectedApertures(r.slitWidthCells,r.slitSepCells,mode),actual=r.geometry.apertures;
    assert.equal(actual.length,expected.length,label+' physical aperture count');
    for(let i=0;i<expected.length;i++)for(const k of ['firstJ','lastJ','centerJ','widthCells'])
      near(actual[i][k],expected[i][k],0,label+' independently recomputed aperture '+i+' '+k);
  }
  if(mode==='obstacle-diffraction'){
    const half=r.slitWidthCells,expected={firstJ:75-half,lastJ:75+half};
    assert.equal(r.geometry.blockedRuns.length,1,label+' centered obstacle run');
    assert.equal(r.geometry.blockedRuns[0].firstJ,expected.firstJ,label+' obstacle first grid index');
    assert.equal(r.geometry.blockedRuns[0].lastJ,expected.lastJ,label+' obstacle last grid index');
  }
  return r;
}
function worldToPage(sample,world){
  const v=sample.view,r=sample.rect;
  const ppm=Math.max(1e-6,Math.min(Math.max(1,v.width),Math.max(1,v.height))*.24*Math.max(1e-6,v.scale));
  const ox=v.width*.45+(Number(v.offsetX)||0),oy=v.height*.5+(Number(v.offsetY)||0);
  const local={x:ox+world.x*ppm,y:oy-world.y*ppm};
  const page={x:r.left+local.x,y:r.top+local.y};
  assert.ok(local.x>=0&&local.y>=0&&local.x<r.width&&local.y<r.height,'role handle point lies inside actual canvas rect');
  assert.ok(page.x>=0&&page.y>=0&&page.x<sample.browserViewport.width&&page.y<sample.browserViewport.height,'role handle point lies inside actual browser viewport');
  return {world,local,page,ppm,viewport:{width:v.width,height:v.height,scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY},canvasRect:r};
}
async function canvasHit(p,file,point,label){
  const hit=await p.evaluate(({x,y,id})=>{
    const e=document.elementFromPoint(x,y),canvas=document.querySelector('[data-testid="'+id+'"]');
    return {canvas:e===canvas,tag:e?.tagName??null,testId:e instanceof HTMLElement?e.dataset.testid??null:null};
  },{x:point.page.x,y:point.page.y,id:canvasId(file)});
  assert.equal(hit.canvas,true,label+' actual control point resolves to drawing canvas, not a DOM overlay');
  return hit;
}
async function installPointerTrace(p,file){
  await by(p,canvasId(file)).evaluate(el=>{
    window.__w02RoleTrace=[];
    if(el.__w02RoleTraceInstalled)return;
    el.__w02RoleTraceInstalled=true;
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel'])el.addEventListener(type,e=>{
      window.__w02RoleTrace.push({type,isTrusted:e.isTrusted,pointerType:e.pointerType,
        clientX:e.clientX,clientY:e.clientY,targetCanvas:e.target===el});
    },true);
  });
}
async function mouseDrag(p,start,end,label){
  await p.evaluate(()=>{window.__w02RoleTrace=[];});
  await p.mouse.move(start.page.x,start.page.y);
  await p.mouse.down();
  await p.mouse.move(end.page.x,end.page.y,{steps:8});
  await p.mouse.up();
  await p.waitForTimeout(220);
  const trace=await p.evaluate(()=>window.__w02RoleTrace||[]);
  for(const type of ['pointerdown','pointermove','pointerup'])
    assert.ok(trace.some(x=>x.type===type&&x.isTrusted&&x.pointerType==='mouse'&&x.targetCanvas),label+' actual trusted mouse '+type+' delivered to canvas');
  return trace;
}
function geometryGesture(sample,kind,target,label){
  const r=sample.r,dx=.05,wallX=0;
  let startY,centerY,targetY;
  if(kind==='slit-width'){
    const a=r.geometry.apertures[0];
    startY=(75-a.firstJ)*dx+dx/2;centerY=(75-a.centerJ)*dx;
    targetY=centerY+target*dx/2;
  }else if(kind==='obstacle-half-width'){
    const a=r.geometry.blockedRuns[0];
    startY=(75-a.firstJ)*dx+dx/2;centerY=((75-a.firstJ)*dx+(75-a.lastJ)*dx)/2;
    targetY=centerY+(target+.5)*dx;
  }else throw Error('unsupported local geometry role '+kind);
  const result={kind,target,start:worldToPage(sample,{x:wallX,y:startY}),end:worldToPage(sample,{x:wallX,y:targetY}),targetY};
  assert.notEqual(result.start.page.y,result.end.page.y,label+' real drag changes requested geometry');
  return result;
}
async function applyGeometryRole(p,file,kind,target,expectedMode,label){
  const before=await read(p,file);verifyMode(before,expectedMode,label+' before '+kind);
  const gesture=geometryGesture(before,kind,target,label+' '+kind);
  const hit=await canvasHit(p,file,gesture.start,label+' '+kind+' anchor');
  const trace=await mouseDrag(p,gesture.start,gesture.end,label+' '+kind);
  await p.waitForFunction(({id,key,value})=>{
    const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
    return r&&Number(r[key])===value&&r.fieldTime===0&&r.stepsRun===0;
  },{id:canvasId(file),key:'slitWidthCells',value:target},{timeout:14000}).catch(e=>{throw Error(label+' actual '+kind+' geometry role readback failed: '+e);});
  const after=await read(p,file),state=verifyMode(after,expectedMode,label+' after '+kind);
  assert.equal(state.slitWidthCells,target,label+' exact parameter changed by local '+kind+' handle');
  return {before:{params:{slitWidthCells:before.r.slitWidthCells,slitSepCells:before.r.slitSepCells},geometry:before.r.geometry},
    after:{params:{slitWidthCells:state.slitWidthCells,slitSepCells:state.slitSepCells},geometry:state.geometry},
    gesture,initialElementFromPoint:hit,trustedPointerTrace:trace};
}
async function assertScalarGroups(p,mode,label){
  const expected=MODES.find(x=>x.mode===mode).s;
  const out={};
  for(const id of ['wave-source','refraction-medium']){
    const locator=by(p,'direct-scalar-'+id),count=await locator.count();
    const wanted=expected.includes(id);
    assert.equal(count,wanted?1:0,label+' scalar group DOM identity '+id);
    if(wanted){await locator.waitFor({state:'visible',timeout:10000});out[id]={present:true,visible:true,label:(await locator.innerText()).trim()};}
    else out[id]={present:false,visible:false};
  }
  return out;
}
async function openWeb(browser,origin,row){
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
  const p=await context.newPage();p.setDefaultTimeout(18000);
  p.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
  p.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
  p.on('request',q=>{if(/^https?:\/\//.test(q.url())&&new URL(q.url()).origin!==origin)row.network.push(q.url());});
  p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await p.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  await p.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,MODEL,{timeout:20000});
  await by(p,'preset-select').selectOption(BASE_PRESET);
  if(await by(p,'right-control-panel').count()===0){
    await by(p,'btn-tools-menu').click();
    await by(p,'btn-tools-parameter-panel').click();
    await by(p,'right-control-panel').waitFor({state:'visible',timeout:10000});
  }
  await waitRendered(p,false,'double-slit');
  await sync(p);
  return {context,page:p};
}
async function waitRendered(p,file,mode){
  await p.waitForFunction(({id,mode})=>{
    const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
    return r?.mode===mode&&r.fieldTime===0&&r.stepsRun===0;
  },{id:canvasId(file),mode},{timeout:16000}).catch(e=>{throw Error('W02 rendered mode/t=0 gate failed for '+mode+': '+e);});
  return read(p,file);
}
async function openModeDetails(p){
  const summary=p.locator('summary').filter({hasText:'更多参数与图层'}).first();
  if(await summary.count()) {
    await summary.waitFor({state:'visible',timeout:10000});
    const isOpen=await summary.evaluate(el=>el.parentElement instanceof HTMLDetailsElement?el.parentElement.open:false);
    if(!isOpen)await summary.click();
  }
}
async function setWebMode(p,mode,row){
  const select=p.locator('#param-mode');
  await select.waitFor({state:'visible',timeout:12000});
  const options=await select.locator('option').evaluateAll(xs=>xs.map(x=>({value:x.value,label:x.textContent?.trim()||''})));
  assert.deepEqual(options.map(x=>x.value),['double-slit','single-slit','obstacle-diffraction','refraction-prism'],'real Web mode select exposes exact four authored values');
  await select.selectOption(mode);
  await p.waitForFunction(({mode})=>{
    const r=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.rippleRendered||'null');
    return r?.mode===mode&&r.fieldTime===0&&r.stepsRun===0;
  },{mode},{timeout:16000});
  const selected=await select.inputValue(),sample=await read(p,false);
  assert.equal(selected,mode,'actual Web mode-select value reflects user selection');
  verifyMode(sample,mode,'Web mode select '+mode);
  const events=await p.evaluate(()=>window.__w02ModeSelectEvents||[]);
  assert.ok(events.some(e=>e.value===mode&&e.type==='change'),'actual visible mode select emitted matching change event');
  row.modeSelectTrace.push({selected,options,events:events.filter(e=>e.value===mode)});
  return sample;
}
async function editRefractionScalar(p,file,label,targetN){
  const group=by(p,'direct-scalar-refraction-medium');
  await group.waitFor({state:'visible',timeout:12000});
  const before=await read(p,file);verifyMode(before,'refraction-prism',label+' medium scalar before');
  const text=(await group.innerText()).trim();await group.click();
  const input=by(p,'direct-scalar-value-refractiveIndexN');
  await input.waitFor({state:'visible',timeout:10000});
  await input.fill(String(targetN));
  assert.equal(Number(await input.inputValue()),targetN,label+' actual local numeric input');
  const form=input.locator('xpath=ancestor::form');
  await form.getByRole('button',{name:'应用',exact:true}).click();
  await p.waitForFunction(({id,n})=>{
    const r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');
    return r?.mode==='refraction-prism'&&Number(r.refractiveIndexN)===n&&r.fieldTime===0&&r.stepsRun===0;
  },{id:canvasId(file),n:targetN},{timeout:14000}).catch(e=>{throw Error(label+' actual refraction-medium S readback failed: '+e);});
  const after=await read(p,file),state=verifyMode(after,'refraction-prism',label+' medium scalar after');
  assert.equal(state.refractiveIndexN,targetN,label+' exact n changed');
  return {group:text,beforeN:before.r.refractiveIndexN,afterN:state.refractiveIndexN};
}
async function noGeometryRoleInRefraction(p,file,label){
  const before=await read(p,file);verifyMode(before,'refraction-prism',label+' no-G before');
  const start=worldToPage(before,{x:-.5,y:.75}),end=worldToPage(before,{x:-.5,y:.85});
  const hit=await canvasHit(p,file,start,label+' legacy double-slit G coordinate');
  await installPointerTrace(p,file);
  const trace=await mouseDrag(p,start,end,label+' absence of slit-separation G in refraction mode');
  await p.waitForTimeout(200);
  const after=await read(p,file);verifyMode(after,'refraction-prism',label+' no-G after');
  assert.equal(after.r.slitSepCells,before.r.slitSepCells,label+' no double-slit G mutation in refraction mode');
  assert.equal(after.r.slitWidthCells,before.r.slitWidthCells,label+' no stale slit G mutation in refraction mode');
  assert.equal(after.r.refractiveIndexN,before.r.refractiveIndexN,label+' no unintended S mutation from canvas drag');
  return {result:'PASS_NO_ACTIVE_SLIT_G_HANDLE',before:{params:{mode:before.r.mode,slitSepCells:before.r.slitSepCells,
    slitWidthCells:before.r.slitWidthCells,refractiveIndexN:before.r.refractiveIndexN}},
    after:{params:{mode:after.r.mode,slitSepCells:after.r.slitSepCells,slitWidthCells:after.r.slitWidthCells,
      refractiveIndexN:after.r.refractiveIndexN}},legacyDoubleSlitAnchor:{start,end},hit,trustedPointerTrace:trace};
}
async function runWeb(browser,origin){
  const row={host:'Web',status:'HOLD',errors:[],network:[],modeSelectTrace:[],modes:[],layout:[]};let opened;
  try{
    opened=await openWeb(browser,origin,row);const p=opened.page;
    await openModeDetails(p);
    const select=p.locator('#param-mode');await select.waitFor({state:'visible',timeout:12000});
    await select.evaluate(el=>{window.__w02ModeSelectEvents=[];el.addEventListener('change',e=>window.__w02ModeSelectEvents.push({type:e.type,isTrusted:e.isTrusted,value:el.value}),true);});
    const initial=await read(p,false);verifyMode(initial,'double-slit','Web original authored fast stock');
    row.initial={preset:BASE_PRESET,params:{mode:initial.r.mode,wavelengthCells:initial.r.wavelengthCells,
      waveSpeed:initial.r.waveSpeed,amplitude:initial.r.amplitude,slitSepCells:initial.r.slitSepCells,
      slitWidthCells:initial.r.slitWidthCells},geometry:initial.r.geometry};
    await installPointerTrace(p,false);

    let sample=await setWebMode(p,'single-slit',row);
    let scalars=await assertScalarGroups(p,'single-slit','Web single-slit');
    const single=await applyGeometryRole(p,false,'slit-width',7,'single-slit','Web selected single-slit');
    row.modes.push({mode:'single-slit',selection:'actual #param-mode select',roleContract:MODES[1],scalarGroups:scalars,geometryRole:single});

    sample=await setWebMode(p,'obstacle-diffraction',row);
    scalars=await assertScalarGroups(p,'obstacle-diffraction','Web obstacle');
    const obstacle=await applyGeometryRole(p,false,'obstacle-half-width',6,'obstacle-diffraction','Web selected obstacle');
    row.modes.push({mode:'obstacle-diffraction',selection:'actual #param-mode select',roleContract:MODES[2],scalarGroups:scalars,geometryRole:obstacle});

    sample=await setWebMode(p,'refraction-prism',row);
    scalars=await assertScalarGroups(p,'refraction-prism','Web refraction');
    const nEdit=await editRefractionScalar(p,false,'Web refraction',1.75);
    const noG=await noGeometryRoleInRefraction(p,false,'Web refraction');
    row.modes.push({mode:'refraction-prism',selection:'actual #param-mode select',roleContract:MODES[3],scalarGroups:scalars,
      actualScalarEdit:nEdit,canvasGAbsence:noG});

    sample=await setWebMode(p,'double-slit',row);
    scalars=await assertScalarGroups(p,'double-slit','Web double-slit');
    const doubleWidth=await applyGeometryRole(p,false,'slit-width',8,'double-slit','Web selected double-slit width');
    row.modes.push({mode:'double-slit',selection:'actual #param-mode select',roleContract:MODES[0],scalarGroups:scalars,
      reusedNativeSlitSeparationEvidence:REUSED_DOUBLE_GEOMETRY,geometryWidthRole:doubleWidth});
    row.status='PASS_SCOPED_WEB_MODE_ROLE_SET';
  }catch(e){row.status='RED';row.errors.push(String(e?.stack||e));}
  finally{if(opened)await opened.context.close().catch(()=>{});}
  return row;
}
async function openFile(browser,exported,row){
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block',offline:true});
  const p=await context.newPage();p.setDefaultTimeout(18000);
  p.on('pageerror',e=>row.errors.push('pageerror: '+e.message));
  p.on('console',m=>{if(m.type()==='error')row.errors.push('console: '+m.text());});
  p.on('request',q=>{if(/^https?:\/\//.test(q.url()))row.network.push(q.url());});
  p.on('response',r=>{if(r.status()>=400)row.errors.push(r.status()+' '+r.url());});
  await p.goto(exported.url,{waitUntil:'domcontentloaded'});
  await by(p,'singlefile-shell').waitFor({state:'visible'});
  await by(p,'sf-canvas').waitFor({state:'visible'});
  assert.match(p.url(),/^file:/,'real disconnected standalone file origin');
  const base=await read(p,true);verifyMode(base,'double-slit','Standalone exported fast stock');
  return {context,page:p};
}
async function selectStandalonePreset(p,preset,mode,row){
  const button=p.locator('[data-preset-id="'+preset+'"]');
  await button.waitFor({state:'visible',timeout:10000});await button.click();
  await p.waitForFunction(({mode,id})=>{
    const c=document.querySelector('[data-testid="sf-canvas"]'),r=JSON.parse(c?.dataset.rippleRendered||'null');
    const active=document.querySelector('[data-preset-id="'+id+'"]')?.getAttribute('aria-pressed');
    return r?.mode===mode&&r.fieldTime===0&&r.stepsRun===0&&active==='true';
  },{mode,id:preset},{timeout:16000}).catch(e=>{throw Error('actual standalone authored preset path failed for '+preset+': '+e);});
  const sample=await read(p,true);verifyMode(sample,mode,'Standalone actual preset '+preset);
  row.presetModeTrace.push({preset,mode,ariaPressed:await button.getAttribute('aria-pressed'),
    params:{wavelengthCells:sample.r.wavelengthCells,waveSpeed:sample.r.waveSpeed,amplitude:sample.r.amplitude,
      slitSepCells:sample.r.slitSepCells,slitWidthCells:sample.r.slitWidthCells,refractiveIndexN:sample.r.refractiveIndexN}});
  return sample;
}
async function runStandalone(browser,exported){
  const row={host:'file:// disconnected standalone',status:'HOLD',errors:[],network:[],presetModeTrace:[],modes:[]};let opened;
  try{
    opened=await openFile(browser,exported,row);const p=opened.page;
    const independentModeSelectCount=await p.locator('#sf-param-mode').count();
    assert.equal(independentModeSelectCount,0,'standalone does not invent an independent param-mode inspector');
    await by(p,'sf-preset-list').waitFor({state:'visible',timeout:10000});
    const noSelect={result:'NOT_EXPOSED',selectorCount:independentModeSelectCount,
      authenticatedAlternative:'actual data-preset-id buttons select authored mode-bearing presets; parameter bundle is not mode-only'};
    await installPointerTrace(p,true);

    let sample=await selectStandalonePreset(p,'fdtd-single-slit-diffraction','single-slit',row);
    let scalars=await assertScalarGroups(p,'single-slit','Standalone single-slit');
    const single=await applyGeometryRole(p,true,'slit-width',10,'single-slit','Standalone selected single-slit');
    row.modes.push({mode:'single-slit',path:'authored preset button',roleContract:MODES[1],scalarGroups:scalars,geometryRole:single});

    sample=await selectStandalonePreset(p,'fdtd-obstacle-shadow-bend','obstacle-diffraction',row);
    scalars=await assertScalarGroups(p,'obstacle-diffraction','Standalone obstacle');
    const obstacle=await applyGeometryRole(p,true,'obstacle-half-width',6,'obstacle-diffraction','Standalone selected obstacle');
    row.modes.push({mode:'obstacle-diffraction',path:'authored preset button',roleContract:MODES[2],scalarGroups:scalars,geometryRole:obstacle});

    sample=await selectStandalonePreset(p,'fdtd-refraction-snell','refraction-prism',row);
    scalars=await assertScalarGroups(p,'refraction-prism','Standalone refraction');
    const nEdit=await editRefractionScalar(p,true,'Standalone refraction',1.8);
    const noG=await noGeometryRoleInRefraction(p,true,'Standalone refraction');
    row.modes.push({mode:'refraction-prism',path:'authored preset button',roleContract:MODES[3],scalarGroups:scalars,
      actualScalarEdit:nEdit,canvasGAbsence:noG});

    sample=await selectStandalonePreset(p,'fdtd-double-slit-fast','double-slit',row);
    scalars=await assertScalarGroups(p,'double-slit','Standalone double-slit');
    const doubleWidth=await applyGeometryRole(p,true,'slit-width',7,'double-slit','Standalone selected double-slit width');
    row.modes.push({mode:'double-slit',path:'authored preset button',roleContract:MODES[0],scalarGroups:scalars,
      reusedNativeSlitSeparationEvidence:REUSED_DOUBLE_GEOMETRY,geometryWidthRole:doubleWidth});
    row.standaloneModeInspector=noSelect;
    row.status='PASS_SCOPED_STANDALONE_PRESET_MODE_ROLE_SET';
  }catch(e){row.status='RED';row.errors.push(String(e?.stack||e));}
  finally{if(opened)await opened.context.close().catch(()=>{});}
  return row;
}
async function layoutEvidence(p,label,viewport){
  await p.setViewportSize(viewport);await p.waitForTimeout(150);await sync(p);
  const sample=await read(p,false);verifyMode(sample,'double-slit',label);
  const g=geometryGesture(sample,'slit-width',Number(sample.r.slitWidthCells)+2,label+' actual double-slit width anchor');
  const hit=await canvasHit(p,false,g.start,label+' double-slit anchor visible');
  const shot=await p.screenshot({animations:'disabled'}),file=label+'.png';fs.writeFileSync(path.join(OUT,file),shot);
  return {viewport:await p.viewportSize(),canvasRect:sample.rect,view:sample.view,
    canvasFullyInViewport:sample.rect.left>=0&&sample.rect.top>=0&&sample.rect.right<=viewport.width&&sample.rect.bottom<=viewport.height,
    actualGAnchor:g.start,hit,screenshot:{file,bytes:shot.length,sha256:SHA(shot)}};
}
async function runPresentationSpot(browser,origin){
  const row={status:'HOLD',errors:[],network:[],compact:null,large:null,fullscreenPresentation:null};let opened;
  try{
    opened=await openWeb(browser,origin,row);const p=opened.page;
    // Keep the same exact double-slit fixture; no solver steps or new presets.
    row.compact=await layoutEvidence(p,'w02-compact-1280x720',{width:1280,height:720});
    await p.setViewportSize({width:1920,height:1080});await sync(p);
    const largeBtn=by(p,'btn-big-screen');await largeBtn.waitFor({state:'visible',timeout:10000});
    await largeBtn.click();
    await p.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.classList.contains('big-screen-mode'),undefined,{timeout:10000});
    const large=await layoutEvidence(p,'w02-large-big-screen-1920x1080',{width:1920,height:1080});
    row.large={...large,bigScreenMode:true};
    const fsBtn=by(p,'btn-fullscreen-speech');await fsBtn.waitFor({state:'visible',timeout:10000});await fsBtn.click();
    await by(p,'fullscreen-title').waitFor({state:'visible',timeout:10000});
    const fsView=await layoutEvidence(p,'w02-app-fullscreen-presentation-1920x1080',{width:1920,height:1080});
    assert.equal(await by(p,'topbar').isVisible(),false,'presentation hides the ordinary topbar');
    assert.ok(await by(p,'fullscreen-title').isVisible(),'actual app fullscreen-presentation title visible');
    row.fullscreenPresentation={...fsView,appFullscreenPresentation:true,topbarHidden:true,titleVisible:true};
    row.status='PASS_SCOPED_WEB_COMPACT_BIGSCREEN_PRESENTATION_VISIBILITY';
  }catch(e){row.status='RED';row.errors.push(String(e?.stack||e));}
  finally{if(opened)await opened.context.close().catch(()=>{});}
  return row;
}
async function exportFile(){
  const out=path.join(OUT,'standalone-fdtd-double-slit-fast.html');
  try{
    const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
      '--model='+MODEL,'--preset='+BASE_PRESET,'--out='+out],{cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
    if(!fs.existsSync(out))throw Error('standalone exporter produced no HTML');
    const b=fs.readFileSync(out),entry={file:out,model:MODEL,preset:BASE_PRESET,bytes:b.length,sha256:SHA(b),status:'BUILT',stdout:stdout.trim().slice(-1200)};
    report.exports.push(entry);return {url:pathToFileURL(out).href,entry};
  }catch(e){report.exports.push({status:'HOLD_EXPORT',error:String(e?.stderr||e?.stack||e).slice(0,3000)});return null;}
}
function verifyBuild(){
  const p=path.join(DIST,'t02-build-provenance.json'),i=path.join(DIST,'index.html');
  if(!fs.existsSync(p)||!fs.existsSync(i))return {status:'HOLD',reason:'missing exact Web build provenance'};
  const provenance=JSON.parse(fs.readFileSync(p,'utf8')),indexSha=SHA(fs.readFileSync(i));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name),r=path.relative(DIST,f);
    return e.isDirectory()?walk(f):r==='t02-build-provenance.json'?[]:[[r,SHA(fs.readFileSync(f))]];
  });
  const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:provenance.source===PRODUCT&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
    provenance,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
let browser,server,origin;
try{
  if(report.errors.length)throw Error(report.errors.join('\n'));
  const plugin=fs.readFileSync(path.join(ROOT,'simulations/wave-2d-ripple-fdtd/plugin.ts'),'utf8');
  const standalone=fs.readFileSync(path.join(ROOT,'apps/singlefile-exporter/src/SingleFileApp.tsx'),'utf8');
  assert.ok(plugin.includes("id:'wave-source'")&&plugin.includes("id:'refraction-medium'"),'source and refraction S contracts exist');
  assert.ok(plugin.includes("id:'slit-sep'")&&plugin.includes("id:'slit-width'")&&plugin.includes("id:'obstacle-half-width'"),'three mode-specific G roles exist');
  assert.ok(plugin.includes("p.mode==='refraction-prism'?[{id:'refraction-medium'"),'refraction S group is mode-gated');
  assert.ok(standalone.includes("if (field.kind === 'number')")&&standalone.includes("if (field.kind === 'boolean')"),
    'standalone generic inspector is numeric/boolean only; independent select unsupported');
  report.sourceContract='PASS: model-local G/S declarations and distinct Web-vs-standalone mode paths captured';
  report.build=verifyBuild();if(report.build.status!=='VERIFIED')throw Error('exact Web build provenance mismatch');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();
  if(RETRY_ONLY)report.webModeReuse={runId:'48088467278',artifactId:'16180478360',status:'PASS_SCOPED_WEB_MODE_ROLE_SET in verified prior report; not replayed'};
  else report.webModes.push(await runWeb(browser,origin));
  report.standalonePresets.push(await runStandalone(browser,await exportFile()));
  report.presentationSpot=await runPresentationSpot(browser,origin);
  const rows=[...report.webModes,...report.standalonePresets,report.presentationSpot];
  const network=rows.flatMap(x=>x.network||[]);
  const errors=rows.flatMap(x=>x.errors||[]);
  if(network.length)throw Error('unexpected external network request(s): '+network.join(', '));
  if(errors.length)throw Error(errors.join('\n'));
  report.overall=rows.every(x=>x.status.startsWith('PASS_SCOPED_'))?'PASS_SCOPED_WEB_MODE_ROLE_AND_STANDALONE_PRESET_ROLE_PRESENTATION':'HOLD';
}catch(e){report.overall='HOLD';report.errors.push(String(e?.stack||e));}
finally{
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
  console.log(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
    web:report.webModes.map(x=>({status:x.status,modes:x.modes.map(m=>m.mode),errors:x.errors})),
    standalone:report.standalonePresets.map(x=>({status:x.status,modes:x.modes.map(m=>m.mode),inspector:x.standaloneModeInspector,errors:x.errors})),
    presentation:report.presentationSpot&&{status:report.presentationSpot.status,errors:report.presentationSpot.errors},
    exports:report.exports.map(x=>({status:x.status,sha256:x.sha256,bytes:x.bytes})),errors:report.errors},null,2));
}
if(report.overall==='HOLD')process.exitCode=1;
