// Native CDP-touch audit for two distinct B3 geometry roles only:
// slab thickness (actual lower glass boundary) and prism apex angle (actual prism vertex).
// Reuses R70 physics/scalar, R95 lifecycle and R109 large-display evidence; this is not a
// B3-wide touch or full-model qualification. Input.dispatchTouchEvent is the only gesture source.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const BASE_SHA='a5366e019497470d6dce63227646aa8a8a2a1f45';
const SCRIPT_PATH='scripts/audit-dot-direct-b3-native-touch.mjs';
const MODEL='builder-optics-ray';
const VIEWPORT={width:1440,height:900};
const DPR=2;
const OFFLINE_HTML=path.resolve('artifacts/direct-offline-html/optics.html');
const OUT=path.resolve('artifacts/dot-direct-b3-native-touch');
const STOCKS=[
  {
    preset:'parallel-glass-slab',mode:'parallel-slab',role:'actual glass lower-boundary thickness',
    key:'slabThickness',initial:1.0,target:1.2,incident:50,n1:1.5,
    handle:'slab-thickness',layer:'medium',
    world:value=>({x:1.65,y:-value/2}),
  },
  {
    preset:'prism-dispersion',mode:'prism-dispersion',role:'actual prism lower-right vertex / apex angle',
    key:'prismApexDeg',initial:60,target:50,incident:45,n1:1.52,
    handle:'prism-apex',layer:'medium',
    world:value=>({x:1.6*Math.tan(degToRad(value)/2),y:-0.64}),
  }
];
const report={
  scope:'B3 actual native touchscreen-style CDP gesture on two distinct genuine G roles: slab thickness boundary and prism apex; web + disconnected file; 1440x900 CSS DPR2',
  sourceBase:BASE_SHA,
  source:null,
  webBuild:null,
  fileFixture:null,
  reuse:[
    'R70 B3 prism and double-slit compact physical/scalar proof reused; no re-run',
    'R95 B3 initial state, hidden-layer/lifecycle and reset proof reused; no display/lifecycle repetition',
    'R109 B3 six web immersive and six offline large-display proof reused; no presentation repetition',
    'R100/R102 event-order contract reused: pending capture after down, gotpointercapture at next pointer event, same-pointer release/cancel and lost capture'
  ],
  modality:{
    viewport:VIEWPORT,deviceScaleFactor:DPR,isMobile:false,hasTouch:true,
    hardwareDevice:'NOT_RUN; browser-native CDP touch emulation is not a physical touchscreen'
  },
  nA:[
    {preset:'double-slit-interference',reason:'pinned opticalControlHandles explicitly returns [] for double-slit; λ/d/L are scalar inputs, so canvas-touch geometry is not applicable and no fake touch handle is created.'}
  ],
  notRun:[
    'tir-water-air incident-ray angle',
    'optical-fiber core-width/incident-ray geometry',
    'thin-lens object-distance/focal-length geometry'
  ],
  holds:[
    'Only slab-thickness and prism-apex native touch roles are exercised; remaining handle-bearing B3 presets are NOT_RUN, not N/A.',
    'Browser touch emulation uses CDP; actual phone/tablet hardware, OS edge gestures and touch firmware are NOT_RUN.',
    'No B3-wide touch, all-mode acceptance, or V4 signoff is claimed.',
    'Exact screenshot hashes establish source and capture provenance; visual interpretation remains scoped to these two interactions.',
    'The runner needs a prebuilt public web dist and exact offline optics.html; this script does not build or invoke Actions.'
  ],
  cases:[],
  screenshots:[],
  pageErrors:[],
  externalRequests:[],
  failedResponses:[],
  status:'NOT_RUN'
};
const canvasId=host=>host==='file'?'sf-canvas':'simulation-canvas';
const paramId=(host,key)=>(host==='file'?'sf-param-':'param-slider-')+key;
const close=(a,b,tol=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;
const degToRad=value=>value*Math.PI/180;
const radToDeg=value=>value*180/Math.PI;
let browser,site;

function git(args){return execFileSync('git',args,{encoding:'utf8'}).trim();}
function verifySource(){
  const head=git(['rev-parse','HEAD']);
  const controlsBlob=git(['rev-parse',BASE_SHA+':simulations/optics-ray-studio/controls.ts']);
  assert.equal(controlsBlob,'3d14fd75fb772cf17e37da2318a9f40b91039535',
    'pinned R113 direct-handle geometry/layer contract must match the reviewed source blob');
  assert.equal(git(['merge-base',BASE_SHA,head]),BASE_SHA,'checkout must descend from exact R113 source base');
  const changed=git(['diff','--name-only',BASE_SHA,head]).split('\n').filter(Boolean);
  assert.ok(changed.every(file=>file===SCRIPT_PATH),'only this isolated B3 native-touch script may differ from exact base');
  const stampPath=path.resolve('apps/web/dist/t02-build-provenance.json');
  let webBuild={status:'UNSTAMPED'};
  if(fs.existsSync(stampPath)){
    const stamp=JSON.parse(fs.readFileSync(stampPath,'utf8'));
    assert.ok(typeof stamp.source==='string'&&stamp.source.length>=40,'web dist stamp must provide source SHA');
    assert.equal(git(['merge-base',BASE_SHA,stamp.source]),BASE_SHA,'built web product must descend from exact R113 base');
    const buildChanges=git(['diff','--name-only',BASE_SHA,stamp.source]).split('\n').filter(Boolean);
    assert.ok(buildChanges.every(file=>file===SCRIPT_PATH),'web build may differ from base only by this audit script');
    webBuild={status:'VERIFIED',...stamp};
  }
  const fileBytes=fs.readFileSync(OFFLINE_HTML);
  const fileFixture={path:path.relative(process.cwd(),OFFLINE_HTML),bytes:fileBytes.length,
    sha256:createHash('sha256').update(fileBytes).digest('hex'),source:'NOT independently stamped here'};
  return {head,controlsBlob,webBuild,fileFixture};
}
function slabOracle(thickness,n,incidentDeg){
  const theta1=degToRad(incidentDeg);
  const sinTheta2=Math.sin(theta1)/n;
  assert.ok(Number.isFinite(sinTheta2)&&Math.abs(sinTheta2)<1,'air-to-glass Snell solution is propagating');
  const theta2=Math.asin(sinTheta2);
  return {
    refractedAngleDeg:radToDeg(theta2),
    lateralShift:thickness*Math.sin(theta1-theta2)/Math.cos(theta2)
  };
}
function prismIndex(nYellow,wavelengthNm){
  const lambdaUm=wavelengthNm/1000;
  return nYellow+.016*(nYellow-1)*(1/(lambdaUm*lambdaUm)-1/(.589*.589));
}
function prismDeviationOracle(incidentDeg,apexDeg,nYellow){
  // The model reports its fixed 589 nm yellow spectral ray; nYellow is defined at 589 nm.
  const n=prismIndex(nYellow,589);
  const i=degToRad(incidentDeg),a=degToRad(apexDeg);
  const r1=Math.asin(Math.sin(i)/n);
  const r2=a-r1;
  const exitSine=n*Math.sin(r2);
  assert.ok(Number.isFinite(exitSine)&&Math.abs(exitSine)<1,'selected 589nm prism ray exits without total internal reflection');
  return radToDeg(i+Math.asin(exitSine)-a);
}
async function readCanvas(page,host){
  return page.getByTestId(canvasId(host)).evaluate(el=>({
    frame:JSON.parse(el.dataset.b3Rendered||'null'),
    view:JSON.parse(el.dataset.b3View||'null'),
    rect:(()=>{const r=el.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})(),
    cursor:getComputedStyle(el).cursor
  }));
}
function worldToClient(snapshot,world){
  const v=snapshot.view,r=snapshot.rect;
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  return {
    x:r.x+(.45*v.width+v.offsetX+world.x*ppm)*r.width/v.width,
    y:r.y+(.50*v.height+v.offsetY-world.y*ppm)*r.height/v.height
  };
}
function pageToWorld(snapshot,point){
  const v=snapshot.view,r=snapshot.rect;
  const px=(point.x-r.x)*v.width/r.width,py=(point.y-r.y)*v.height/r.height;
  const ppm=.24*Math.min(v.width,v.height)*v.scale;
  return {
    x:(px-.45*v.width-v.offsetX)/ppm,
    y:(.50*v.height+v.offsetY-py)/ppm
  };
}
async function readParam(page,host,key){
  return Number(await page.getByTestId(paramId(host,key)).evaluate(el=>el.value));
}
async function waitParam(page,host,key,value){
  await page.waitForFunction(({id,value})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    return el&&Number.isFinite(Number(el.value))&&Math.abs(Number(el.value)-value)<=1e-8;
  },{id:paramId(host,key),value},{timeout:12000});
}
async function waitFrame(page,host,mode){
  await page.waitForFunction(({id,mode})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const frame=JSON.parse(el?.dataset.b3Rendered||'null');
    return frame?.mode===mode&&frame.t===0;
  },{id:canvasId(host),mode},{timeout:12000});
}
async function setPreset(page,host,preset){
  if(host==='web'){
    await page.getByTestId('preset-select').selectOption(preset);
    assert.equal(await page.getByTestId('preset-select').inputValue(),preset,'web selected exact B3 stock');
  }else{
    const panel=page.getByTestId('sf-parameter-panel');
    if(await panel.isHidden()){
      const toggle=page.getByTestId('sf-toggle-parameters');
      await toggle.click();
    }
    const button=page.locator('[data-preset-id="'+preset+'"]');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true','offline selected exact B3 stock');
  }
}
async function findMediumLayer(page,host){
  if(host==='file'){
    const control=page.getByTestId('sf-layer-medium');
    if(await control.count())return control;
    return null;
  }
  const details=page.locator('details').filter({hasText:'更多参数与图层'}).first();
  if(await details.count()&&!(await details.evaluate(el=>el.open)))await details.locator('summary').click();
  const control=page.getByRole('checkbox',{name:'光学介质与几何轮廓',exact:true});
  return await control.count()?control:null;
}
async function installTrace(page,host){
  await page.evaluate(id=>{
    window.__b3NativeTouchTrace=[];
    const types=['touchstart','touchmove','touchend','touchcancel',
      'pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'];
    const add=event=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]');
      const rect=canvas?.getBoundingClientRect();
      const record={
        type:event.type,pointerType:event.pointerType||null,
        pointerId:Number.isFinite(event.pointerId)?event.pointerId:null,
        isPrimary:typeof event.isPrimary==='boolean'?event.isPrimary:null,
        clientX:Number.isFinite(event.clientX)?event.clientX:null,
        clientY:Number.isFinite(event.clientY)?event.clientY:null,
        targetTestId:event.target?.getAttribute?.('data-testid')||null,
        targetClosestTestId:event.target?.closest?.('[data-testid]')?.getAttribute('data-testid')||null,
        hitTestId:Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)
          ? document.elementFromPoint(event.clientX,event.clientY)?.closest?.('[data-testid]')?.getAttribute('data-testid')||null:null,
        localX:rect&&Number.isFinite(event.clientX)?event.clientX-rect.left:null,
        localY:rect&&Number.isFinite(event.clientY)?event.clientY-rect.top:null,
        buttons:Number.isFinite(event.buttons)?event.buttons:null,time:performance.now(),
        captureAtListener:Number.isFinite(event.pointerId)&&canvas?canvas.hasPointerCapture(event.pointerId):null,
        changedTouches:event.changedTouches?Array.from(event.changedTouches,t=>({
          identifier:t.identifier,clientX:t.clientX,clientY:t.clientY,pageX:t.pageX,pageY:t.pageY
        })):[],
        activeTouches:event.touches?Array.from(event.touches,t=>({
          identifier:t.identifier,clientX:t.clientX,clientY:t.clientY
        })):[]
      };
      window.__b3NativeTouchTrace.push(record);
      if(Number.isFinite(event.pointerId))queueMicrotask(()=>{
        record.captureAfterDispatch=canvas?canvas.hasPointerCapture(event.pointerId):false;
      });
      if(window.__b3NativeTouchTrace.length>200)window.__b3NativeTouchTrace.shift();
    };
    for(const type of types)window.addEventListener(type,add,true);
  },canvasId(host));
}
async function clearTrace(page){await page.evaluate(()=>{window.__b3NativeTouchTrace=[];});}
async function getTrace(page){return page.evaluate(()=>window.__b3NativeTouchTrace||[]);}
async function dispatchTouch(cdp,type,point,id){
  const touchPoints=point?[{x:point.x,y:point.y,id,radiusX:2,radiusY:2,force:.6}]:[];
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
}
async function waitDownCapture(page,host){
  const id=canvasId(host);
  await page.waitForFunction(({id})=>{
    const events=window.__b3NativeTouchTrace||[];
    const down=events.find(e=>e.type==='pointerdown'&&e.pointerType==='touch'&&e.targetTestId===id);
    const start=events.find(e=>e.type==='touchstart');
    return Boolean(down&&down.captureAfterDispatch===true&&start&&start.activeTouches?.length===1);
  },{id},{timeout:6000});
  const trace=await getTrace(page);
  const down=trace.find(e=>e.type==='pointerdown'&&e.pointerType==='touch'&&e.targetTestId===id);
  assert.ok(down&&Number.isFinite(down.pointerId),'native touch pointerdown is on actual canvas');
  assert.equal(down.captureAtListener,false,'capture is pending while the capture-phase pointerdown listener runs');
  assert.equal(down.captureAfterDispatch,true,'canvas has pending pointer capture after the native down dispatch');
  const captured=await page.getByTestId(id).evaluate((el,pointer)=>el.hasPointerCapture(pointer),down.pointerId);
  assert.equal(captured,true,'actual model canvas owns pointer capture before next pointer event');
  return down;
}
function eventFor(trace,type,pointerId){
  return trace.find(e=>e.type===type&&(pointerId===undefined||e.pointerId===pointerId));
}
function assertCapture(trace,host,phase){
  const id=canvasId(host);
  const down=trace.find(e=>e.type==='pointerdown'&&e.pointerType==='touch');
  assert.ok(down&&Number.isFinite(down.pointerId),phase+' has actual touch pointerdown');
  assert.equal(down.targetTestId,id,phase+' pointerdown targets B3 canvas');
  const got=eventFor(trace,'gotpointercapture',down.pointerId);
  assert.ok(got,phase+' has gotpointercapture for the same pointer');
  assert.equal(got.captureAtListener,true,phase+' capture event confirms active capture');
  assert.equal(got.targetTestId,id,phase+' capture target is B3 canvas');
  const downIndex=trace.indexOf(down),gotIndex=trace.indexOf(got);
  assert.ok(gotIndex>downIndex,phase+' gotpointercapture is dispatched after pointerdown');
  assert.ok(got.time>=down.time,phase+' capture occurs after the down event');
  const nextPointer=trace.slice(downIndex+1).find(event=>event.pointerId===down.pointerId&&
    ['pointermove','pointercancel','pointerup'].includes(event.type));
  if(nextPointer)assert.ok(gotIndex<trace.indexOf(nextPointer),
    phase+' gotpointercapture is delivered before the next same-pointer event');
  return {down,got,pointerId:down.pointerId};
}
async function waitLost(page,host,pointerId,phase){
  const id=canvasId(host);
  await page.waitForFunction(({id,pointerId})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    return canvas&&!canvas.hasPointerCapture(pointerId);
  },{id,pointerId},{timeout:6000});
}
async function assertSourceCanvas(page,host,point,label){
  const found=await page.evaluate(({id,x,y})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    const top=document.elementFromPoint(x,y);
    return {
      isCanvas:Boolean(canvas&&top&&(top===canvas||canvas.contains(top))),
      target:top?.getAttribute?.('data-testid')||null,
      closest:top?.closest?.('[data-testid]')?.getAttribute?.('data-testid')||null,
      rect:canvas?(()=>{const r=canvas.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height};})():null
    };
  },{id:canvasId(host),x:point.x,y:point.y});
  assert.ok(found.isCanvas,label+' real touch point is not a clear target on the B3 model canvas: '+JSON.stringify(found));
  return found;
}
function assertReleased(trace,pointerId,releaseType,phase){
  const release=eventFor(trace,releaseType,pointerId);
  const lost=eventFor(trace,'lostpointercapture',pointerId);
  assert.ok(release,phase+' has native same-pointer '+releaseType);
  assert.ok(lost,phase+' has same-pointer lostpointercapture');
  assert.ok(lost.time>=release.time,phase+' capture loss follows the native release');
  return {release,lost};
}
async function waitTrace(page,host,kind){
  const id=canvasId(host);
  await page.waitForFunction(({id,kind})=>{
    const events=window.__b3NativeTouchTrace||[];
    const down=events.find(e=>e.type==='pointerdown'&&e.pointerType==='touch'&&e.targetTestId===id);
    if(!down)return false;
    const same=type=>events.some(e=>e.type===type&&e.pointerId===down.pointerId);
    if(kind==='cancel'){
      return same('pointercancel')&&same('lostpointercapture')&&events.some(e=>e.type==='touchcancel');
    }
    if(kind==='move'){
      const got=same('gotpointercapture');
      const touchMove=events.find(e=>e.type==='touchmove'&&e.changedTouches?.length);
      const pointerMove=events.find(e=>e.type==='pointermove'&&e.pointerType==='touch'&&e.pointerId===down.pointerId);
      return got&&!!touchMove&&!!pointerMove&&Math.abs(touchMove.changedTouches[0].clientX-pointerMove.clientX)<=1&&
        Math.abs(touchMove.changedTouches[0].clientY-pointerMove.clientY)<=1;
    }
    if(kind==='up')return same('pointerup')&&same('lostpointercapture')&&events.some(e=>e.type==='touchend');
    return false;
  },{id,kind},{timeout:6000});
}
async function cancelGesture(page,cdp,host,startPoint,touchId,before){
  await clearTrace(page);
  const target=await assertSourceCanvas(page,host,startPoint,'native cancel start');
  await dispatchTouch(cdp,'touchStart',startPoint,touchId);
  const down=await waitDownCapture(page,host);
  await dispatchTouch(cdp,'touchCancel',null,touchId);
  await waitTrace(page,host,'cancel');
  await waitLost(page,host,down.pointerId,'native cancellation');
  const trace=await getTrace(page);
  const cycle=assertCapture(trace,host,'native cancellation');
  const released=assertReleased(trace,cycle.pointerId,'pointercancel','native cancellation');
  assert.ok(trace.some(e=>e.type==='touchstart'),'cancellation has actual touchstart');
  assert.ok(trace.some(e=>e.type==='touchcancel'),'cancellation has actual touchcancel');
  assert.equal(trace.some(e=>e.type==='touchmove'),false,'cancellation contains no touch movement');
  assert.equal(trace.some(e=>e.type==='pointermove'&&e.pointerId===cycle.pointerId),false,
    'cancellation contains no same-pointer movement');
  const captureAfter=await page.getByTestId(canvasId(host)).evaluate((el,p)=>el.hasPointerCapture(p),cycle.pointerId);
  assert.equal(captureAfter,false,'native cancel releases same-pointer canvas capture');
  const after=await readCanvas(page,host);
  assert.deepEqual(after.frame,before.frame,'no-movement native cancel preserves complete rendered physical frame');
  assert.deepEqual(after.view,before.view,'no-movement native cancel preserves camera');
  return {status:'PASS_NO_MOVE_CANCEL_RELEASE',startHit:target,cycle,released,trace,frameUnchanged:true,viewUnchanged:true};
}
async function readParamState(page,host,stock){
  const target=await readParam(page,host,stock.key);
  const incident=await readParam(page,host,'incidentAngleDeg');
  const n1=await readParam(page,host,'n1');
  return {target,incident,n1};
}
function assertPhysical(stock,frame,params,label){
  if(stock.mode==='parallel-slab'){
    const expected=slabOracle(params.target,params.n1,params.incident);
    assert.ok(close(frame.refractedAngleDeg,expected.refractedAngleDeg,1e-8),label+' Snell refracted angle');
    assert.ok(close(frame.lateralShift,expected.lateralShift,1e-8),label+' independent plate lateral shift');
    return expected;
  }
  const expected=prismDeviationOracle(params.incident,params.target,params.n1);
  assert.ok(close(frame.prismDeviationDeg,expected,1e-5),label+' 589nm prism deviation');
  return {prismDeviationDeg:expected};
}
async function openHost(host,stock){
  const offline=host==='file';
  const context=await browser.newContext({
    viewport:VIEWPORT,deviceScaleFactor:DPR,isMobile:false,hasTouch:true,
    locale:'zh-CN',colorScheme:'dark',offline,serviceWorkers:'block'
  });
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror',error=>report.pageErrors.push(host+' '+stock.preset+': '+error.message));
    page.on('request',request=>{
      if(/^https?:/i.test(request.url())&&(!site||!request.url().startsWith(site.origin+'/')))
        report.externalRequests.push(host+' '+stock.preset+': '+request.url());
    });
    page.on('response',response=>{
      if(response.status()>=400)report.failedResponses.push(host+' '+stock.preset+': '+response.status()+' '+response.url());
    });
    const url=offline?pathToFileURL(OFFLINE_HTML).href:site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL);
    await page.goto(url,{waitUntil:'domcontentloaded'});
    if(offline){
      await page.getByTestId('singlefile-shell').waitFor({state:'visible'});
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL);
    }else{
      await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:20000});
    }
    await setPreset(page,host,stock.preset);
    await waitFrame(page,host,stock.mode);
    await installTrace(page,host);
    const modality=await page.evaluate(()=>({
      viewport:{width:innerWidth,height:innerHeight},devicePixelRatio,
      maxTouchPoints:navigator.maxTouchPoints,hasTouchListenerTarget:typeof TouchEvent!=='undefined',
      coarsePointer:matchMedia('(pointer: coarse)').matches,onLine:navigator.onLine
    }));
    assert.deepEqual(modality.viewport,VIEWPORT,'native touch audit uses exact CSS viewport');
    assert.equal(modality.devicePixelRatio,DPR,'native touch audit uses exact emulated DPR');
    if(offline)assert.equal(modality.onLine,false,'standalone file host is fully disconnected');
    report.hosts.push({host,preset:stock.preset,modality});
    return {context,page,offline,host,stock,canvasId:canvasId(host),modality};
  }catch(error){await context.close();throw error;}
}
async function capture(page,host,stock,stage){
  const filename=host+'-'+stock.preset+'-'+stage+'-1440x900-dpr2.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename),animations:'disabled',fullPage:false});
  const pixelWidth=bytes.readUInt32BE(16),pixelHeight=bytes.readUInt32BE(20);
  assert.equal(pixelWidth,VIEWPORT.width*DPR,'PNG pixel width matches CSS viewport × DPR');
  assert.equal(pixelHeight,VIEWPORT.height*DPR,'PNG pixel height matches CSS viewport × DPR');
  report.screenshots.push({host,preset:stock.preset,stage,file:filename,pixelWidth,pixelHeight,
    bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  return filename;
}
async function handleCase(run,cdp){
  const {page,host,stock}=run;
  const row={host,preset:stock.preset,mode:stock.mode,role:stock.role,handle:stock.handle,status:'RUNNING'};
  let activeTouchId=null;
  try{
    const before=await readCanvas(page,host);
    assert.ok(before.frame&&before.frame.mode===stock.mode&&before.frame.t===0,'exact stock model is in paused initial state');
    assert.ok(before.view&&Number.isFinite(before.view.scale),'painted B3 camera and viewport are available');
    const initialValues=await readParamState(page,host,stock);
    assert.ok(close(initialValues.target,stock.initial,1e-8),'selected stock geometry input value is exact');
    assert.ok(close(initialValues.incident,stock.incident,1e-8),'selected stock incidence input is exact');
    assert.ok(close(initialValues.n1,stock.n1,1e-8),'selected stock reference material input is exact');
    const medium=await findMediumLayer(page,host);
    if(medium){
      assert.equal(await medium.isChecked(),true,'actual geometry layer is visible before native touch');
      row.mediumLayer='checked-visible';
    }else{
      row.mediumLayer='NOT_EXPOSED';
      report.holds.push(host+' '+stock.preset+' medium layer checkbox is not exposed; the actual G action still must resolve against its declared layer.');
    }
    const initialOracle=assertPhysical(stock,before.frame,initialValues,'initial '+host+'/'+stock.preset);
    const fromWorld=stock.world(initialValues.target);
    const from=worldToClient(before,fromWorld);
    const targetWorld=stock.world(stock.target);
    const to=worldToClient(before,targetWorld);
    assert.ok(from.x>before.rect.x&&from.x<before.rect.x+before.rect.width&&
      from.y>before.rect.y&&from.y<before.rect.y+before.rect.height,'actual handle and touch target remain in painted canvas');
    assert.ok(to.x>before.rect.x&&to.x<before.rect.x+before.rect.width&&
      to.y>before.rect.y&&to.y<before.rect.y+before.rect.height,'on-lattice geometry target remains in painted canvas');
    row.initial={input:initialValues,frame:before.frame,view:before.view,world:fromWorld,css:from,oracle:initialOracle};
    const noMove=await cancelGesture(page,cdp,host,from,101,before);
    assert.equal(await readParam(page,host,stock.key),stock.initial,'native cancel leaves geometry input unchanged');
    row.cancellation=noMove;

    await clearTrace(page);
    const startHit=await assertSourceCanvas(page,host,from,'accepted native touch');
    activeTouchId=202;
    await dispatchTouch(cdp,'touchStart',from,activeTouchId);
    const down=await waitDownCapture(page,host);
    const traceDown=await getTrace(page);
    row.downCapture={pointerId:down.pointerId,capturePendingAfterDispatch:down.captureAfterDispatch,
      target:down.targetTestId,trace:traceDown};
    await dispatchTouch(cdp,'touchMove',to,activeTouchId);
    await waitTrace(page,host,'move');
    const movementTrace=await getTrace(page);
    const cycle=assertCapture(movementTrace,host,'accepted touch');
    const move=eventFor(movementTrace,'pointermove',cycle.pointerId);
    assert.ok(move,'native touch creates actual pointermove for captured pointer');
    assert.equal(move.targetTestId,canvasId(host),'captured touchmove remains targeted at B3 canvas');
    assert.equal(move.captureAtListener,true,'canvas capture is active during touch movement');
    const touchMove=movementTrace.find(event=>event.type==='touchmove'&&event.changedTouches?.length);
    assert.ok(touchMove,'native touchmove record exists');
    assert.ok(Math.abs(touchMove.changedTouches[0].clientX-move.clientX)<=1&&
      Math.abs(touchMove.changedTouches[0].clientY-move.clientY)<=1,'touchmove and pointermove same coordinate');
    const inverse=pageToWorld(before,{x:move.clientX,y:move.clientY});
    assert.ok(Math.abs(inverse.x-targetWorld.x)<=.02&&Math.abs(inverse.y-targetWorld.y)<=.02,
      'inverse of actual touch CSS coordinate matches the model-local geometry target '+JSON.stringify({inverse,targetWorld}));
    const heldView=await readCanvas(page,host);
    for(const key of ['scale','offsetX','offsetY'])
      assert.ok(close(heldView.view[key],before.view[key],1e-9),'camera remains frozen during real touch move '+key);
    await waitParam(page,host,stock.key,stock.target);
    const params={target:await readParam(page,host,stock.key),
      incident:await readParam(page,host,'incidentAngleDeg'),n1:await readParam(page,host,'n1')};
    assert.ok(close(params.incident,stock.incident,1e-8),'G touch does not change independently authored incidence');
    assert.ok(close(params.n1,stock.n1,1e-8),'G touch does not change material input');
    const afterHeld=await readCanvas(page,host);
    assert.equal(afterHeld.frame.t,0,'geometry touch only edits initial state');
    assert.equal(afterHeld.frame.mode,stock.mode,'discrete optical mode remains unchanged');
    if(medium)assert.equal(await medium.isChecked(),true,'required optical medium/geometry layer remains visible after native touch');
    const expected=assertPhysical(stock,afterHeld.frame,params,'after native touch '+host+'/'+stock.preset);
    const released=await (async()=>{
      await dispatchTouch(cdp,'touchEnd',null,activeTouchId);
      activeTouchId=null;
      await waitTrace(page,host,'up');
      await waitLost(page,host,cycle.pointerId,'native touch end');
      const trace=await getTrace(page);
      const events=assertReleased(trace,cycle.pointerId,'pointerup','native touch end');
      const captureAfter=await page.getByTestId(canvasId(host)).evaluate((el,p)=>el.hasPointerCapture(p),cycle.pointerId);
      assert.equal(captureAfter,false,'native touchend releases B3 canvas capture');
      return {events,captureAfter,trace};
    })();
    row.accepted={
      status:'PASS_NATIVE_TOUCH_G',
      startHit,downCapture:cycle.down,capture:cycle.got,move,
      worldAtActualMove:inverse,requestedWorldTarget:targetWorld,
      touchMove,pointerRelease:released.events.release,lostCapture:released.events.lost,
      captureAfter:released.captureAfter,inputAfter:params,independentPhysicalOracle:expected,
      frame:afterHeld.frame,view:afterHeld.view,trace:released.trace
    };
    await capture(page,host,stock,'after-native-touch');
    const reset=host==='web'?page.getByTestId('btn-reset'):page.getByRole('button',{name:'复位',exact:true}).first();
    await reset.click();
    await waitFrame(page,host,stock.mode);
    assert.ok(close(await readParam(page,host,stock.key),stock.target,1e-8),
      'reset preserves the independently changed authored geometry parameter');
    row.reset={status:'PASS',t:0,inputRetained:await readParam(page,host,stock.key)};
    await setPreset(page,host,stock.preset);
    await waitFrame(page,host,stock.mode);
    assert.ok(close(await readParam(page,host,stock.key),stock.initial,1e-8),
      'reselect exact stock restores authored geometry parameter');
    const finalCanvas=await readCanvas(page,host);
    assert.equal(finalCanvas.frame.t,0,'reselected stock restores initial time');
    row.reselect={status:'PASS',frame:finalCanvas.frame,input:await readParam(page,host,stock.key)};
    row.status='PASS_SCOPED';
  }catch(error){
    row.status='FAIL';
    row.error=String(error?.stack??error);
    try{
      if(activeTouchId!==null){
        await dispatchTouch(cdp,'touchCancel',null,activeTouchId);
        activeTouchId=null;
        await page.waitForTimeout(80);
      }
    }catch{}
    try{await capture(page,host,stock,'FAIL-HOLD');}catch{}
    try{
      // Each host/preset is isolated; this UI reselection cleans up only this case.
      await setPreset(page,host,stock.preset);
    }catch{}
  }
  report.cases.push(row);
  return row;
}
async function runOne(host,stock){
  let context,page,cdp;
  try{
    ({context,page}=await openHost(host,stock));
    cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
    const row=await handleCase({context,page,offline:host==='file',host,stock},cdp);
    return row;
  }finally{
    try{if(cdp)await cdp.detach();}catch{}
    if(context)await context.close();
  }
}
try{
  fs.mkdirSync(OUT,{recursive:true});
  assert.ok(fs.existsSync(OFFLINE_HTML),'exact offline optics.html is required; do not build locally or fetch a stale fixture');
  const provenance=verifySource();
  report.source=provenance.head;
  report.handleContractBlob=provenance.controlsBlob;
  report.webBuild=provenance.webBuild;
  report.fileFixture=provenance.fileFixture;
  if(provenance.webBuild.status==='UNSTAMPED')
    report.holds.push('No t02-build-provenance.json was present; exact checkout is verified but web dist provenance is not independently stamped.');
  browser=await launchBrowser();
  site=await startDistServer();
  for(const host of ['web','file'])for(const stock of STOCKS)await runOne(host,stock);
  if(report.pageErrors.length||report.externalRequests.length||report.failedResponses.length){
    for(const error of report.pageErrors)report.cases.push({status:'FAIL',error});
    for(const error of report.externalRequests)report.cases.push({status:'FAIL',error});
    for(const error of report.failedResponses)report.cases.push({status:'FAIL',error});
  }
  const failures=report.cases.filter(item=>item.status==='FAIL');
  report.status=failures.length?'OPEN_WITH_FAILURES':'PASS_SCOPED';
  if(failures.length)throw new Error('B3 native touch audit recorded '+failures.length+' failing row(s); inspect traces/screenshots.');
}catch(error){
  report.status='FAIL';
  report.error=String(error?.stack??error);
  throw error;
}finally{
  if(browser)await browser.close();
  if(site)await new Promise(resolve=>site.server.close(resolve));
  fs.mkdirSync(OUT,{recursive:true});
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
}