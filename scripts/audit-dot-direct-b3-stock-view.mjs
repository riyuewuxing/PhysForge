// Scoped presentation/state/visibility follow-up for the three B3 stocks whose
// evidence ledger has only R4 geometry coverage: parallel glass slab, optical fiber,
// and thin-lens image. R2/R29 and R70 physics/scalar proofs are intentionally reused.
// This audit does not qualify all B3 modes, full-screen behavior, POE, or hardware touch.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const PINNED_PRODUCT='1657373a3279d982e8b3ca3fd9919b90602e41fd';
const SCRIPT_PATH='scripts/audit-dot-direct-b3-stock-view.mjs';
const MODEL='builder-optics-ray';
const VIEWPORT={width:1024,height:768};
const DPR=2;
const OFFLINE_HTML=path.resolve('artifacts/direct-offline-html/optics.html');
const OUT=path.resolve('artifacts/dot-direct-b3-stock-view');
const STOCKS=[
  {preset:'parallel-glass-slab',mode:'parallel-slab',group:'slab',handle:'slab-thickness',input:'slabThickness',
    anchor:async(page,host)=>({x:1.65,y:-Number(await panelValue(page,host,'slabThickness'))/2}),
    attemptedEdit:async(page,host,start)=>({x:start.x,y:start.y+.05})},
  {preset:'optical-fiber',mode:'optical-fiber',group:'fiber',handle:'fiber-width',input:'fiberHalfWidth',
    anchor:async(page,host)=>({x:1.65,y:Number(await panelValue(page,host,'fiberHalfWidth'))}),
    attemptedEdit:async(page,host,start)=>({x:start.x,y:start.y+.05})},
  {preset:'thin-lens-real-image',mode:'thin-lens-imaging',group:null,handle:'object-distance',input:'objectDistanceM',
    anchor:async(page,host)=>({x:-Number(await panelValue(page,host,'objectDistanceM')),y:.55}),
    attemptedEdit:async(page,host,start)=>({x:start.x+.05,y:start.y})}
];
const report={
  scope:'B3 remaining slab, fiber and thin-lens stock presets only; compact 1024x768 CSS stage at DPR2; layer/state guard and native screenshots on web/file',
  productBase:PINNED_PRODUCT,
  source:null,
  build:null,
  viewport:{...VIEWPORT,deviceScaleFactor:DPR},
  reusedEvidence:[
    'R2/R29 existing B3 geometry/material and named TIR web/file proof',
    'R70 exact compact DPR2 prism/double-slit proof and scalar tests',
    'R4 geometry evidence for slab, fiber and lens; this audit adds presentation/state/visibility only'
  ],
  holds:[
    'No 4K, full-screen, projector-display or physical touchscreen test; the 1024x768 compact stage is the selected presentation dimension.',
    'No full B3 A–G or model-wide strict qualification; only these three named stock presets are in scope.',
    'B3 declares no POE-specific API on the pinned source; POE is not applicable here.',
    'Offline B3 layer controls are tested only if the pinned standalone host exposes a real native toggle; absence is recorded as NOT_EXPOSED rather than simulated.',
    'Uses prebuilt public web dist and offline optics.html; this script neither builds nor invokes Actions.'
  ],
  cases:[],
  screenshots:[],
  errors:[]
};
const canvasId=host=>host==='offline'?'sf-canvas':'simulation-canvas';
const paramId=(host,key)=>(host==='offline'?'sf-param-':'param-slider-')+key;
const close=(a,b,tol=1e-6)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;
let browser,site;

function git(args){return execFileSync('git',args,{encoding:'utf8'}).trim();}
function snapshotSource(){
  const head=git(['rev-parse','HEAD']);
  const merge=git(['merge-base',PINNED_PRODUCT,head]);
  assert.equal(merge,PINNED_PRODUCT,'runner must descend from the exact product pin');
  const changed=git(['diff','--name-only',PINNED_PRODUCT,head]).split('\n').filter(Boolean);
  assert.ok(changed.every(file=>file===SCRIPT_PATH),'only this isolated browser harness may differ from the pinned product');
  const buildPath=path.resolve('apps/web/dist/t02-build-provenance.json');
  const build=JSON.parse(fs.readFileSync(buildPath,'utf8'));
  assert.ok(build.source,'web dist provenance must name its source commit');
  const buildMerge=git(['merge-base',PINNED_PRODUCT,build.source]);
  assert.equal(buildMerge,PINNED_PRODUCT,'built product must descend from the exact product pin');
  const buildDiff=git(['diff','--name-only',PINNED_PRODUCT,build.source]).split('\n').filter(Boolean);
  assert.ok(buildDiff.every(file=>file===SCRIPT_PATH),'built product must differ from pinned source only by this audit script');
  return {head,build};
}
async function readFrame(page,host){
  return page.getByTestId(canvasId(host)).evaluate(e=>JSON.parse(e.dataset.b3Rendered||'null'));
}
async function readView(page,host){
  return page.getByTestId(canvasId(host)).evaluate(e=>({
    frame:JSON.parse(e.dataset.b3Rendered||'null'),
    view:JSON.parse(e.dataset.b3View||'null'),
    rect:(()=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})()
  }));
}
function worldToClient(s,world){
  const ppm=.24*Math.min(s.view.width,s.view.height)*s.view.scale;
  return {x:s.rect.x+.45*s.view.width+s.view.offsetX+world.x*ppm,
    y:s.rect.y+.5*s.view.height+s.view.offsetY-world.y*ppm};
}
async function panelValue(page,host,key){
  return page.getByTestId(paramId(host,key)).evaluate(e=>Number(e.value));
}
async function waitFrame(page,host,mode,condition='initial'){
  await page.waitForFunction(({id,mode,condition})=>{
    const f=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b3Rendered||'null');
    if(f?.mode!==mode)return false;
    if(condition==='initial')return f.t===0;
    if(condition==='advanced')return f.t>.12;
    return Number.isFinite(f.t);
  },{id:canvasId(host),mode,condition});
}
async function setPreset(page,host,preset){
  if(host==='offline')await page.locator('[data-preset-id="'+preset+'"]').click();
  else await page.getByTestId('preset-select').selectOption(preset);
}
async function capture(page,host,preset,stage){
  const filename=host+'-'+preset+'-'+stage+'-1024x768-dpr2.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename)});
  report.screenshots.push({host,preset,stage,file:filename,sha256:createHash('sha256').update(bytes).digest('hex')});
}
async function openPage(host,preset){
  const offline=host==='offline';
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:DPR,locale:'zh-CN',hasTouch:false,offline,serviceWorkers:'block'});
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',e=>report.errors.push(host+' '+preset+' pageerror: '+e.message));
    page.on('request',r=>{
      if(/^https?:/.test(r.url())&&(!site||!r.url().startsWith(site.origin+'/')))
        report.errors.push(host+' '+preset+' external network: '+r.url());
    });
    const url=offline?pathToFileURL(OFFLINE_HTML).href:site.origin+'/PhysForge/?model='+MODEL;
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(!offline)await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
    const viewport=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine}));
    assert.deepEqual({width:viewport.width,height:viewport.height,dpr:viewport.dpr},{...VIEWPORT,dpr:DPR},
      'real compact CSS viewport and emulated DPR');
    if(offline)assert.equal(viewport.onLine,false,'standalone file host has network disabled');
    await setPreset(page,host,preset);
    return {context,page,viewport};
  }catch(error){await context.close();throw error;}
}
async function waitVisible(locator,label){
  await locator.waitFor({state:'visible',timeout:8000});
  assert.ok(await locator.isVisible(),label+' should be visible');
}
async function waitHidden(locator,label){
  await locator.waitFor({state:'hidden',timeout:8000});
  assert.equal(await locator.isVisible(),false,label+' should be hidden');
}
async function readHandleCursor(page,host,world,label){
  const s=await readView(page,host);
  assert.ok(s.view&&Number.isFinite(s.view.scale),'painted B3 viewport is available for '+label);
  const p=worldToClient(s,world),id=canvasId(host);
  const hit=await page.evaluate(({x,y,id})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    const e=document.elementFromPoint(x,y);
    return Boolean(c&&e&&(e===c||c.contains(e)));
  },{x:p.x,y:p.y,id});
  assert.ok(hit,label+' is an unoccluded actual point on the painted canvas');
  // Clear any stale hover state before the measured native pointer motion.
  await page.mouse.move(s.rect.x+4,s.rect.y+4);
  await page.mouse.move(p.x,p.y);
  await page.waitForTimeout(80);
  const cursor=await page.getByTestId(id).evaluate(e=>getComputedStyle(e).cursor);
  return {cursor,active:cursor==='pointer',point:p,world,frame:s.frame};
}
async function actualPointerClick(page,locator,label){
  const b=await locator.boundingBox();
  assert.ok(b&&b.width>=22&&b.height>=28,'visible native pointer target: '+label);
  const id=await locator.getAttribute('data-testid');
  assert.ok(id,'stable test id on '+label);
  const hit=await page.evaluate(({x,y,id})=>Boolean(document.elementFromPoint(x,y)?.closest('[data-testid="'+id+'"]')),
    {x:b.x+b.width/2,y:b.y+b.height/2,id});
  assert.ok(hit,label+' is not occluded');
  await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
}
async function findLayerCheckbox(page,host){
  if(host==='web'){
    const disclosure=page.locator('details').filter({hasText:'更多参数与图层'}).first();
    if(await disclosure.count()&&!(await disclosure.evaluate(e=>e.open)))await disclosure.locator('summary').click();
  }
  let control=host==='offline'?page.getByTestId('sf-layer-medium'):page.getByRole('checkbox',{name:'光学介质与几何轮廓',exact:true});
  if(!(await control.count())&&host==='offline')control=page.getByRole('checkbox',{name:'光学介质与几何轮廓',exact:true});
  if(!(await control.count()))return null;
  await control.waitFor({state:'visible',timeout:5000});
  return control;
}
async function layerVisibilityCase(page,host,stock,record){
  const control=await findLayerCheckbox(page,host);
  if(!control){
    record.layerVisibility={status:'NOT_EXPOSED',host,layer:'medium'};
    if(host==='offline'){
      report.holds.push('Pinned offline B3 UI did not expose a native medium-layer checkbox; no file-host layer toggle is claimed.');
      return;
    }
    throw new Error('web B3 medium-layer checkbox is expected in the native “更多参数与图层” disclosure but was not exposed');
  }
  assert.equal(await control.isChecked(),true,'medium layer starts visible');
  const before=await readFrame(page,host);
  await control.uncheck();
  await page.waitForTimeout(120);
  if(stock.group)await waitHidden(page.getByTestId('direct-scalar-'+stock.group),stock.group+' local scalar control after medium layer hide');
  const anchor=await stock.anchor(page,host);
  const hidden=await readHandleCursor(page,host,anchor,stock.preset+' hidden medium layer');
  assert.equal(hidden.active,false,'the actual G handle must not remain hittable when its required medium layer is hidden');
  const afterHide=await readFrame(page,host);
  assert.deepEqual(afterHide,before,'presentation-layer toggle must not mutate the physical state');
  await capture(page,host,stock.preset,'medium-layer-hidden');
  await control.check();
  await page.waitForTimeout(120);
  if(stock.group)await waitVisible(page.getByTestId('direct-scalar-'+stock.group),stock.group+' local scalar control after layer restore');
  const restored=await readHandleCursor(page,host,await stock.anchor(page,host),stock.preset+' restored medium layer');
  assert.equal(restored.active,true,'restoring the required medium layer restores the true model handle');
  assert.deepEqual(await readFrame(page,host),before,'restoring visibility does not change physical state');
  record.layerVisibility={status:'PASS',host,layer:'medium',stateUnchanged:true,handleHiddenAndRestored:true};
}
async function attemptDrag(page,host,stock,worldStart,worldTarget){
  const startSnapshot=await readView(page,host);
  const from=worldToClient(startSnapshot,worldStart),to=worldToClient(startSnapshot,worldTarget),id=canvasId(host);
  const hit=await page.evaluate(({x,y,id})=>Boolean(document.elementFromPoint(x,y)?.closest('[data-testid="'+id+'"]')),
    {x:from.x,y:from.y,id});
  assert.ok(hit,'locked-state drag starts on actual canvas point');
  const inputBefore=await panelValue(page,host,stock.input);
  await page.mouse.move(from.x,from.y);
  await page.mouse.down();
  try{await page.mouse.move(to.x,to.y,{steps:8});}
  finally{await page.mouse.up();}
  await page.waitForTimeout(100);
  const inputAfter=await panelValue(page,host,stock.input);
  const frameAfter=await readFrame(page,host);
  return {inputBefore,inputAfter,unchanged:close(inputBefore,inputAfter),tBefore:startSnapshot.frame.t,tAfter:frameAfter.t,frameMode:frameAfter.mode};
}
async function lifecycleCase(page,host,stock,record){
  const trigger=stock.group?page.getByTestId('direct-scalar-'+stock.group):null;
  if(trigger)await waitVisible(trigger,stock.group+' object-local scalar control at t=0');
  else assert.equal(await page.getByTestId('direct-scalar-').count(),0,'thin lens exposes no fictitious scalar group; its editable inputs are geometric');
  const handle=await readHandleCursor(page,host,await stock.anchor(page,host),stock.preset+' initial G handle');
  assert.equal(handle.active,true,'true model-local G handle is reachable at initial state');
  await capture(page,host,stock.preset,'initial-compact-stage');

  // The actual stock state stays paused while hiding/restoring the visual layer.
  if(host==='web'||host==='offline')await layerVisibilityCase(page,host,stock,record);
  const initialFrame=await readFrame(page,host);
  assert.equal(initialFrame.t,0,'layer check leaves stock at initial time');

  const play=page.getByTestId(host==='offline'?'sf-play-pause':'btn-play-pause').first();
  await actualPointerClick(page,play,stock.preset+' play control');
  await waitFrame(page,host,stock.mode,'advanced');
  const runningFrame=await readFrame(page,host);
  if(trigger)await waitHidden(trigger,stock.group+' initial-only scalar control while running');
  const runningHandle=await readHandleCursor(page,host,await stock.anchor(page,host),stock.preset+' running G handle');
  assert.equal(runningHandle.active,false,'initial-state G handle must not be enabled while simulation is running');

  const beforeGuard=await panelValue(page,host,stock.input);
  const target=await stock.attemptedEdit(page,host,await stock.anchor(page,host));
  const drag=await attemptDrag(page,host,stock,await stock.anchor(page,host),target);
  assert.ok(drag.unchanged,'an actual pointer drag cannot edit an initial-state input while running');
  assert.ok(drag.tAfter>=0,'record the rendered time after rejected running-state drag');
  record.runningGuard={status:'PASS',t:runningFrame.t,handleCursor:runningHandle.cursor,drag,input:stock.input,beforeGuard};
  await page.waitForTimeout(120);
  const afterDragFrame=await readFrame(page,host);
  if(afterDragFrame.t>0){
    await actualPointerClick(page,play,stock.preset+' pause control');
  }
  await page.waitForTimeout(160);
  const pausedOne=await readFrame(page,host);
  await page.waitForTimeout(100);
  const pausedTwo=await readFrame(page,host);
  assert.ok(pausedOne.t>0&&pausedTwo.t>0,'late paused state is retained');
  assert.ok(Math.abs(pausedTwo.t-pausedOne.t)<.005,'paused simulation clock remains stable');
  if(trigger)await waitHidden(trigger,stock.group+' initial-only scalar control while paused late');
  const pausedHandle=await readHandleCursor(page,host,await stock.anchor(page,host),stock.preset+' paused late G handle');
  assert.equal(pausedHandle.active,false,'initial-state G handle stays locked after pause at late time');
  const pausedDragTarget=await stock.attemptedEdit(page,host,await stock.anchor(page,host));
  const pausedDrag=await attemptDrag(page,host,stock,await stock.anchor(page,host),pausedDragTarget);
  assert.ok(pausedDrag.unchanged,'an actual pointer drag cannot edit an initial-state input while paused late');
  record.pausedGuard={status:'PASS',t:pausedTwo.t,handleCursor:pausedHandle.cursor,drag:pausedDrag};
  await capture(page,host,stock.preset,'paused-late-state');

  const reset=host==='offline'?page.getByRole('button',{name:'复位',exact:true}).first():page.getByTestId('btn-reset').first();
  await actualPointerClick(page,reset,stock.preset+' reset control');
  await waitFrame(page,host,stock.mode,'initial');
  if(trigger)await waitVisible(trigger,stock.group+' scalar control after reset');
  const restoredHandle=await readHandleCursor(page,host,await stock.anchor(page,host),stock.preset+' reset G handle');
  assert.equal(restoredHandle.active,true,'reset restores actual direct manipulation');
  record.reset={status:'PASS',t:0,handleCursor:restoredHandle.cursor};
  await capture(page,host,stock.preset,'reset-restores-editing');
}
async function runCase(host,stock){
  const record={host,preset:stock.preset,mode:stock.mode,viewport:{...VIEWPORT,dpr:DPR},status:'RUNNING'};
  let context,page;
  try{
    ({context,page,viewport:record.viewport}=await openPage(host,stock.preset));
    report.hosts??={};
    report.hosts[host]??={viewport:record.viewport,layerSupport:'unknown',POE:'not declared'};
    await waitFrame(page,host,stock.mode,'initial');
    const value=await panelValue(page,host,stock.input);
    record.stockInput={key:stock.input,value};
    const count=stock.group?await page.getByTestId('direct-scalar-'+stock.group).count():0;
    record.scalarGroup=stock.group?{id:stock.group,count}:null;
    if(stock.group)assert.ok(count>0,'expected named object-local group exists');
    else assert.equal(count,0,'lens intentionally has no scalar group because f/u are geometric handles');
    await lifecycleCase(page,host,stock,record);
    record.status='PASS_SCOPED';
  }catch(error){
    record.status='FAIL';
    record.error=String(error?.stack??error);
    try{if(page)await capture(page,host,stock.preset,'FAIL-HOLD');}catch{}
    try{
      // Re-selecting the stock restores isolated state after a deliberately rejected guard probe.
      if(page)await setPreset(page,host,stock.preset);
    }catch{}
  }finally{
    if(context)await context.close();
    report.cases.push(record);
  }
}
try{
  fs.mkdirSync(OUT,{recursive:true});
  assert.ok(fs.existsSync(OFFLINE_HTML),'prebuilt public offline optics.html is required; do not build from a personal device');
  const provenance=snapshotSource();
  report.source=provenance.head;
  report.build=provenance.build;
  browser=await launchBrowser();
  site=await startDistServer();
  for(const host of ['web','offline']){
    for(const stock of STOCKS)await runCase(host,stock);
  }
  if(report.errors.length){
    for(const e of report.errors)report.cases.push({status:'FAIL',error:e});
  }
  const failed=report.cases.filter(x=>x.status==='FAIL');
  report.status=failed.length?'OPEN_WITH_FAILURES':'PASS_SCOPED';
  if(failed.length)throw new Error('B3 presentation/state/visibility harness recorded '+failed.length+' failure(s); inspect JSON and screenshot evidence.');
}catch(error){
  report.status=report.status==='PASS_SCOPED'?'PASS_SCOPED':'FAIL';
  report.error=String(error?.stack??error);
  throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}
