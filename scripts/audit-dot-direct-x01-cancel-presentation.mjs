#!/usr/bin/env node
/**
 * X01-only candidate runtime gate for ruler-layer hit protection, captured
 * pointer cancellation, and real in-app Web presentation entry/exit.
 * Reuses R173 physical/ruler, R342 scalar layer, R364/R375 native camera and
 * R342 Web/file layer restore evidence; it does not replay those suites.
 * Audit-only: no product/UI/ledger/workflow changes, file-origin/build, or S03.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {launchBrowser,startDistServer,selectPreset} from './visual-audit.mjs';

const PRESENTATION_ONLY=process.argv.includes('--presentation-only');
const MODEL='exp-mechanics-error-lab';
const PRESET='af-under-compensated-f-intercept';
const CANVAS='simulation-canvas';
const LAYER='tape';
const OUT=path.resolve('artifacts/dot-direct-x01-cancel-presentation');
const SOURCE=process.env.GITHUB_SHA||process.env.PHYSFORGE_SOURCE_SHA||null;
assert.match(SOURCE||'',/^[0-9a-f]{40}$/,'set GITHUB_SHA or PHYSFORGE_SOURCE_SHA to exact product/build source');
const report={
  schema:'physforge.dot-direct.x01-ruler-cancel-presentation.v1',
  source:{auditCommit:SOURCE,requestedProductBase:'af6c505091726069322ec61c88be7e262688faa8'},
  scope:{model:MODEL,preset:PRESET,scenario:'under-compensated',host:'web',viewport:{width:1440,height:900,dpr:1},
    exclusions:['repeat R173 authored stock/ruler physical oracle or ruler displacement','repeat R342 synthetic-scalar/layer hidden-location tests','repeat R364/R375 file/Web camera gestures','B3/W01 and formula layout','file-origin or real touchscreen hardware','formal full-model qualification','S03']},
  rows:[],screenshots:[],errors:{page:[],console:[],external:[]},status:'HOLD'
};
await fs.mkdir(OUT,{recursive:true});
const SHA=b=>createHash('sha256').update(b).digest('hex');
const near=(a,b,t,label)=>assert.ok(Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=t,label+' actual='+a+' expected='+b+' tol='+t);
let browser,site,context,page,cdp;

async function screenshot(label){
  const file=path.join(OUT,label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:false,animations:'disabled'});
  const item={label,file,bytes:bytes.length,sha256:SHA(bytes)};
  report.screenshots.push(item);return item;
}
async function read(){
  const canvas=page.getByTestId(CANVAS);
  return await canvas.evaluate(el=>{
    const state=JSON.parse(el.dataset.mechanicsErrorRendered||'null');
    const view=JSON.parse(el.dataset.x01DirectViewport||'null');
    const r=el.getBoundingClientRect();
    return {state,view,box:{x:r.x,y:r.y,width:r.width,height:r.height},cursor:getComputedStyle(el).cursor};
  });
}
async function waitScenario(){
  await page.waitForFunction(({id,preset})=>{
    const app=document.querySelector('[data-testid="app-shell"]');
    const el=document.querySelector('[data-testid="'+id+'"]');
    if(app?.dataset.modelId!=='exp-mechanics-error-lab'||!el?.dataset.mechanicsErrorRendered)return false;
    try{const d=JSON.parse(el.dataset.mechanicsErrorRendered);return d.scenario==='under-compensated'&&d.t===0&&d.offset===0&&Array.isArray(d.layers)&&d.layers.includes('tape');}
    catch{return false;}
  },{id:CANVAS,preset:PRESET},{timeout:15000});
}
function physicalSignature(d){
  const keys=['scenario','t','M','m','theta','f','noise','aTrue','aDiff','fitA','fitF','rSquared',
    'analyticA','analyticF','rawDots','curve','measured','graphZero','graphBounds','graphRange'];
  return Object.fromEntries(keys.map(k=>[k,d[k]]));
}
function assertPhysicalInvariant(before,after,label){
  assert.deepEqual(physicalSignature(after),physicalSignature(before),label+' physical model/readings invariant');
}
function zeroHandlePoint(info){
  const {state:d,view:v,box:r}=info;
  assert.ok(d&&v&&Number.isFinite(d.zeroX),'X01 real rendered zero position is missing');
  assert.ok(Number.isFinite(v.width)&&Number.isFinite(v.height)&&v.width>0&&v.height>0,'X01 measured camera unavailable');
  assert.ok(Array.isArray(d.screenBounds)&&d.screenBounds.length===2,'actual rendered ruler/graph anchor telemetry is missing');
  const bounds=d.screenBounds;
  const ppm=(bounds[1].x-bounds[0].x)/3.5;
  assert.ok(Number.isFinite(ppm)&&ppm>0,'actual screen-bounds scale is invalid');
  const sx=bounds[0].x+(d.zeroX+1.75)*ppm;
  const sy=bounds[0].y+(1.34-1.20)*ppm;
  return {x:r.x+sx*r.width/v.width,y:r.y+sy*r.height/v.height,world:{x:d.zeroX,y:1.20},ppm,
    sourceBounds:bounds,sourceOffset:d.offset};
}
async function stageHit(point){
  return await page.evaluate(({x,y})=>{
    const canvas=document.querySelector('[data-testid="simulation-canvas"]');
    const target=document.elementFromPoint(x,y);
    return {canvasTarget:target===canvas,tag:target?.tagName||null,testId:target?.getAttribute?.('data-testid')||target?.closest?.('[data-testid]')?.getAttribute('data-testid')||null};
  },point);
}
async function openTapeLayerControl(){
  const panel=page.getByTestId('right-control-panel');
  if(!await panel.isVisible().catch(()=>false)){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false))await page.getByTestId('btn-tools-menu').click();
    await menu.waitFor({state:'visible'});
    await menu.getByTestId('btn-tools-parameter-panel').click();
    await panel.waitFor({state:'visible'});
  }
  const layer=page.getByTestId('x01-layer-tape');
  if(!await layer.isVisible().catch(()=>false)){
    const detail=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
    await detail.waitFor({state:'attached'});
    if(!await detail.evaluate(el=>el.open))await detail.locator('summary').click();
  }
  await layer.waitFor({state:'visible'});
  return layer;
}
async function setTapeLayer(visible){
  const layer=await openTapeLayerControl();
  const before=await layer.isChecked();
  if(before!==visible){if(visible)await layer.check();else await layer.uncheck();}
  assert.equal(await layer.isChecked(),visible,'actual X01 tape layer checkbox did not reach requested state');
  await page.waitForFunction(({id,visible})=>{
    const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
    return !!d&&d.layers.includes('tape')===visible;
  },{id:CANVAS,visible},{timeout:8000});
  return {visible,control:'RightControlPanel > 更多参数与图层 > x01-layer-tape'};
}
async function installPointerTrace(){
  await page.evaluate(id=>{
    window.__x01CancelTrace=[];
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    for(const type of ['pointerdown','pointermove','gotpointercapture','pointercancel','lostpointercapture','pointerup']){
      document.addEventListener(type,e=>{
        if(e.target===canvas||canvas.hasPointerCapture?.(e.pointerId)){
          window.__x01CancelTrace.push({type,pointerId:e.pointerId,pointerType:e.pointerType,
            x:e.clientX,y:e.clientY,trusted:e.isTrusted,captured:canvas.hasPointerCapture?.(e.pointerId)===true,
            targetCanvas:e.target===canvas,time:performance.now()});
        }
      },true);
    }
  },CANVAS);
}
async function trace(){return page.evaluate(()=>window.__x01CancelTrace||[]);}
async function dispatchTouch(type,id,point){
  const points=point?[{id,x:point.x,y:point.y,radiusX:2,radiusY:2,rotationAngle:0,force:.7}]:[];
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points,modifiers:0});
}
async function beginNativeTouch(point,contactId){
  await page.evaluate(()=>{window.__x01CancelTrace=[];});
  await dispatchTouch('touchStart',contactId,point);
  await page.waitForFunction(()=>window.__x01CancelTrace?.some(e=>e.type==='pointerdown'&&e.pointerType==='touch'&&e.trusted),null,{timeout:5000});
  const down=(await trace()).find(e=>e.type==='pointerdown'&&e.pointerType==='touch'&&e.trusted);
  assert.ok(down,'trusted DOM touch pointerdown missing');
  assert.ok(down.targetCanvas,'real touch did not begin on the intended X01 canvas');
  near(down.x,point.x,1,'trusted pointerdown client x');
  near(down.y,point.y,1,'trusted pointerdown client y');
  // A browser reports pending pointer capture at the next actual pointer
  // event, not during an idle wait immediately after pointerdown.
  return {cdpContactId:contactId,domPointerId:down.pointerId,down};
}
async function endTouch(point,id,expected){
  await dispatchTouch('touchEnd',id,null);
  await page.waitForFunction(({domId})=>window.__x01CancelTrace?.some(e=>e.type==='pointerup'&&e.pointerId===domId&&e.trusted),
    {domId:expected.domPointerId},{timeout:5000});
  const q=await read();
  assertPhysicalInvariant(expected.beforeState,q.state,'hidden-layer touch-up');
  near(q.state.offset,expected.offset,1e-10,'hidden tape layer cannot move ruler zero');
  return {trace:await trace(),after:q.state};
}
async function run(){
  browser=await launchBrowser();
  report.browser=browser.version();
  site=await startDistServer();
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,isMobile:false,
    locale:'zh-CN',serviceWorkers:'block'});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&u.origin!==site.origin){report.errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>report.errors.page.push(String(e?.message??e)));
  page.on('console',m=>{if(m.type()==='error')report.errors.console.push(m.text());});
  page.on('request',req=>{if(/^https?:/.test(req.url())&&!req.url().startsWith(site.origin+'/'))report.errors.external.push(req.url());});
  await page.goto(site.origin+'/PhysForge/?model='+MODEL,{waitUntil:'networkidle'});
  await page.getByTestId('app-shell').waitFor({state:'visible'});
  await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL);
  await selectPreset(page,PRESET,true);
  await page.getByTestId(CANVAS).waitFor({state:'visible'});
  await waitScenario();
  await installPointerTrace();
  cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const initial=await read();
  assert.equal(initial.state.scenario,'under-compensated');
  assert.equal(initial.state.t,0);
  assert.equal(initial.state.offset,0);
  const playControl=page.getByTestId('btn-play-pause');
  assert.equal(await playControl.getAttribute('aria-label'),'运行','X01 must remain paused during this scoped interaction');
  assert.ok(initial.state.layers.includes('tape'),'authored classroom ruler layer must be visible');
  assert.ok(Array.isArray(initial.state.rawDots)&&initial.state.rawDots.length===7,'authored stock ruler/source marks absent');
  report.rows.push({phase:'authored-stock-reuse',status:'PASS_SCOPED_REUSED',preset:PRESET,
    verifiedHere:['scenario','t=0','ruler layer visible','seven source marks present'],previousPhysicalReceipt:'R173 / run 48061736628'});
  await screenshot('01-authored-visible-ruler');

  if(!PRESENTATION_ONLY){
  const firstPoint=zeroHandlePoint(initial);
  const hit=await stageHit(firstPoint);
  assert.ok(hit.canvasTarget,'derived physical ruler-zero point must hit actual canvas');
  await page.mouse.move(firstPoint.x,firstPoint.y);
  await page.waitForTimeout(80);
  const visibleCursor=await page.getByTestId(CANVAS).evaluate(el=>getComputedStyle(el).cursor);
  assert.equal(visibleCursor,'pointer','visible tape-layer ruler zero must be a real hit target');
  report.rows.push({phase:'visible-ruler-origin-hit',status:'PASS_SCOPED',point:firstPoint,hit,cursor:visibleCursor});
  const hiddenLayer=await setTapeLayer(false);
  const hidden=await read();
  const hiddenPoint=zeroHandlePoint(hidden);
  assert.deepEqual(hiddenPoint.world,firstPoint.world,'hide must not silently remap the physical ruler origin');
  await page.mouse.move(hiddenPoint.x,hiddenPoint.y);
  await page.waitForTimeout(80);
  const hiddenCursor=await page.getByTestId(CANVAS).evaluate(el=>getComputedStyle(el).cursor);
  assert.equal(hiddenCursor,'grab','tape-layer-off must remove the ruler-origin pointer hit');
  const hiddenBeforeTouch=await read();
  const hiddenTouch=await beginNativeTouch(hiddenPoint,91);
  const hiddenTouchData={...hiddenTouch,beforeState:hiddenBeforeTouch.state,offset:hiddenBeforeTouch.state.offset};
  const hiddenUp=await endTouch(hiddenPoint,91,hiddenTouchData);
  const hiddenAfter=await read();
  assertPhysicalInvariant(hiddenBeforeTouch.state,hiddenAfter.state,'hidden stale ruler-origin contact');
  near(hiddenAfter.state.offset,hiddenBeforeTouch.state.offset,1e-10,'hidden stale ruler-origin contact is no-op');
  report.rows.push({phase:'hidden-ruler-origin-hit',status:'PASS_SCOPED',layer:hiddenLayer,formerPoint:hiddenPoint,
    cursor:hiddenCursor,contact:{domPointerId:hiddenTouch.domPointerId,trustedDown:hiddenTouch.down.trusted,
      captureObserved:!!hiddenUp.trace.find(e=>e.type==='gotpointercapture'&&e.pointerId===hiddenTouch.domPointerId),up:!!hiddenUp.trace.find(e=>e.type==='pointerup'&&e.pointerId===hiddenTouch.domPointerId)},
    offsetBefore:hiddenBeforeTouch.state.offset,offsetAfter:hiddenAfter.state.offset});
  await screenshot('02-hidden-ruler-origin-noop');
  await setTapeLayer(true);
  const restored=await read();
  assert.ok(restored.state.layers.includes('tape'),'real layer restoration failed');
  const activePoint=zeroHandlePoint(restored);
  await page.mouse.move(activePoint.x,activePoint.y);
  await page.waitForTimeout(80);
  assert.equal(await page.getByTestId(CANVAS).evaluate(el=>getComputedStyle(el).cursor),'pointer',
    'restored ruler layer must restore actual hit');
  const activeTouch=await beginNativeTouch(activePoint,92);
  const beforeGesture=await read();
  assert.equal(beforeGesture.state.offset,restored.state.offset);
  const movedPoint={x:activePoint.x+12,y:activePoint.y};
  assert.ok((await stageHit(movedPoint)).canvasTarget,'ruler-zero cancellation move must remain on canvas');
  await dispatchTouch('touchMove',92,movedPoint);
  await page.waitForFunction(({id,offset})=>{
    const d=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.mechanicsErrorRendered||'null');
    return !!d&&Math.abs(d.offset-offset)>1e-8;
  },{id:CANVAS,offset:restored.state.offset},{timeout:6000});
  const beforeCancel=await read();
  assert.notEqual(beforeCancel.state.offset,restored.state.offset,'captured ruler drag must produce an actual pre-cancel measurement-frame update');
  assertPhysicalInvariant(restored.state,beforeCancel.state,'ruler offset is coordinate-only');
  const activeEvents=await trace();
  const activeCapture=activeEvents.find(e=>e.type==='gotpointercapture'&&e.pointerId===activeTouch.domPointerId);
  assert.ok(activeCapture?.trusted&&activeCapture.targetCanvas,'active ruler DOM pointer is genuinely captured on its first move');
  assert.ok(activeEvents.some(e=>e.type==='pointermove'&&e.pointerId===activeTouch.domPointerId&&e.trusted&&e.captured),
    'a real captured DOM pointermove must precede cancellation');
  const offsetAtCancel=beforeCancel.state.offset;
  await screenshot('03-captured-ruler-drag-before-cancel');
  await dispatchTouch('touchCancel',92,null);
  await page.waitForFunction(id=>window.__x01CancelTrace?.some(e=>e.type==='pointercancel'&&e.pointerType==='touch'&&e.trusted&&e.pointerId===id),
    activeTouch.domPointerId,{timeout:5000});
  await page.waitForFunction(id=>window.__x01CancelTrace?.some(e=>e.type==='lostpointercapture'&&e.pointerType==='touch'&&e.trusted&&e.pointerId===id),
    activeTouch.domPointerId,{timeout:5000});
  const cancelEvents=await trace();
  const cancel=cancelEvents.find(e=>e.type==='pointercancel'&&e.pointerId===activeTouch.domPointerId);
  const lost=cancelEvents.find(e=>e.type==='lostpointercapture'&&e.pointerId===activeTouch.domPointerId);
  assert.ok(cancel?.trusted&&cancel.targetCanvas,'actual trusted pointercancel targets X01 canvas');
  assert.ok(lost?.trusted&&lost.targetCanvas&&!lost.captured,'same pointer capture is truly released');
  const afterCancel=await read();
  await page.waitForTimeout(160);
  const settled=await read();
  assert.deepEqual(settled.state,afterCancel.state,'post-cancel X01 scene/readouts must not continue changing');
  assert.equal(await page.getByTestId(CANVAS).evaluate((el,id)=>el.hasPointerCapture(id),activeTouch.domPointerId),false,
    'X01 canvas must release the actual canceled DOM pointer');
  assertPhysicalInvariant(restored.state,settled.state,'ruler-cancel physical invariant');
  near(settled.state.offset,offsetAtCancel,1e-10,'accepted measurement-frame offset remains fixed after cancellation');
  assert.equal(settled.state.t,0,'paused authored physical experiment remains at t=0');
  assert.equal(await playControl.getAttribute('aria-label'),'运行','pointercancel must leave the physical experiment paused');
  report.rows.push({phase:'captured-ruler-pointercancel',status:'PASS_SCOPED',domPointerId:activeTouch.domPointerId,
    cdpContactId:92,events:{down:activeTouch.down,gotpointercapture:activeCapture,
      lastCapturedMove:activeEvents.filter(e=>e.type==='pointermove'&&e.pointerId===activeTouch.domPointerId).at(-1),
      cancel,lostpointercapture:lost},offsetBefore:restored.state.offset,offsetAtCancel,offsetAfter:settled.state.offset,
    physicalInvariant:true,noPostCancelMutation:true});
  await screenshot('04-canceled-ruler-capture-released');

  }
  // Test only actual in-app Web presentation controls, not the browser Fullscreen API.
  const beforePresentation=await read();
  const app=page.getByTestId('app-shell');
  const appModeBefore=await app.getAttribute('data-app-mode');
  const enter=page.getByTestId('btn-fullscreen-speech');
  await enter.waitFor({state:'visible'});
  await enter.click();
  const exit=page.getByTestId('btn-exit-fullscreen-speech');
  await exit.waitFor({state:'visible'});
  const duringPresentation=await read();
  assertPhysicalInvariant(beforePresentation.state,duringPresentation.state,'actual Web presentation entry');
  assert.equal(appModeBefore,'studio','authored entry originates in studio');
  assert.equal(await app.getAttribute('data-app-mode'),'stage','real presentation enters stage mode');
  report.rows.push({phase:'web-presentation-entry',status:'PASS_SCOPED',entryControl:'btn-fullscreen-speech',
    visibleExitControl:await exit.isVisible(),mode:'stage',nativeBrowserFullscreen:await page.evaluate(()=>!!document.fullscreenElement),
    physicalInvariant:true});
  await screenshot('05-web-presentation-entered');
  await exit.click();
  await enter.waitFor({state:'visible'});
  const afterPresentation=await read();
  assertPhysicalInvariant(beforePresentation.state,afterPresentation.state,'actual Web presentation exit');
  assert.equal(await app.getAttribute('data-app-mode'),appModeBefore,'presentation exit must restore the same app mode');
  report.rows.push({phase:'web-presentation-exit',status:'PASS_SCOPED',exitControl:'btn-exit-fullscreen-speech',
    entryControlRestored:await enter.isVisible(),mode:appModeBefore,physicalInvariant:true});
  await screenshot('06-web-presentation-exited');

  assert.deepEqual(report.errors.page,[],'Web runtime page errors');
  assert.deepEqual(report.errors.console,[],'Web console errors');
  assert.deepEqual(report.errors.external,[],'external requests');
  report.status=report.rows.length===(PRESENTATION_ONLY?3:6)&&report.rows.every(r=>r.status==='PASS_SCOPED'||r.status==='PASS_SCOPED_REUSED')
    ?'PASS_SCOPED_X01_WEB_RULER_CANCEL_PRESENTATION':'HOLD';
  assert.notEqual(report.status,'HOLD');
}
try{
  await run();
}catch(e){
  report.status='HOLD';
  report.failure=String(e?.stack??e);
  if(page)try{await screenshot('HOLD');}catch{}
  process.exitCode=1;
}finally{
  if(cdp)await cdp.detach().catch(()=>{});
  if(context)await context.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  const data=JSON.stringify(report,null,2)+'\n';
  await fs.writeFile(path.join(OUT,'report.json'),data);
  await fs.writeFile(path.join(OUT,'report.sha256'),SHA(Buffer.from(data))+'  report.json\n');
  console.log(JSON.stringify({status:report.status,source:report.source,
    phases:report.rows.map(r=>({phase:r.phase,status:r.status,offsetBefore:r.offsetBefore,offsetAtCancel:r.offsetAtCancel,offsetAfter:r.offsetAfter})),
    failure:report.failure||null,screenshots:report.screenshots.map(s=>({file:s.file,sha256:s.sha256}))},null,2));
}
