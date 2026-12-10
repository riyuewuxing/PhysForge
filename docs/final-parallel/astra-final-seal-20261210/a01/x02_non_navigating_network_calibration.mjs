#!/usr/bin/env node
/**
 * X02 mobile-width trusted browser-touch gate.
 *
 * Exercises only the benign classroom bulb I-V preset: native one-contact
 * touch drags the existing rheostat handle in each geometrically distinct
 * wiring (voltage-divider and current-limit), checks pointer capture, native
 * parameter/readout changes, an independent nonlinear lamp/KCL oracle, and
 * camera-landmark invariance. It then touches the former visible handle after
 * hiding the actual main layer and requires a no-op.
 *
 * Selects the Web preset only after opening its authored compact toolbar menu
 * and parameter drawer; standalone uses the already-seeded exact fixture and
 * the visible sf-toggle-parameters control. Both paths close the real panel
 * before touching the canvas. Chromium CDP touch events become trusted browser PointerEvents;
 * this is touch emulation, NOT a physical phone/tablet touchscreen test.
 * No build, Actions dispatch, shared UI or model-code edit is performed.
 *
 * Usage:
 *   node scripts/audit-dot-direct-x02-native-touch.mjs both
 *   node scripts/audit-dot-direct-x02-native-touch.mjs offline-current-limit
 *   [--web-origin=http://127.0.0.1:4173]
 *   [--offline-html=artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html]
 *   [--out=artifacts/direct-x02-native-touch]
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import http from 'node:http';
import { launchBrowser, startDistServer } from '../../../../scripts/visual-audit.mjs';

const MODEL='exp-electrical-error-lab';
const PRESET='bulb-divider-vs-limit';
const CANVAS={web:'simulation-canvas',offline:'sf-canvas'};
const WIDTH=430,HEIGHT=932,DPR=1;
const START=.50,TARGET=.70;
const OUT=path.resolve('artifacts/direct-x02-native-touch');
const offlineDefault=path.resolve(process.env.PF_X02_NATIVE_TOUCH_HTML||'artifacts/direct-offline-html/x02-bulb-divider-vs-limit.html');
const args=Object.fromEntries(process.argv.slice(2).filter(a=>a.startsWith('--')).map(a=>{
  const i=a.indexOf('=');
  return i<0?[a.slice(2),'true']:[a.slice(2,i),a.slice(i+1)];
}));
const requested=process.argv.slice(2).find(a=>!a.startsWith('--'))||'both';
const offlineCurrentLimitOnly=requested==='offline-current-limit';
if(!['both','web','offline','offline-current-limit'].includes(requested))
  throw new Error('Usage: node scripts/audit-dot-direct-x02-native-touch.mjs [both|web|offline|offline-current-limit] [--web-origin=...] [--offline-html=...] [--out=...]');
const hosts=requested==='both'?['web','offline']:offlineCurrentLimitOnly?['offline']:[requested];
const wiringModes=offlineCurrentLimitOnly?['current-limit']:['voltage-divider','current-limit'];
const skipPreviouslyVerifiedLayerNoop=offlineCurrentLimitOnly;
const defaultOut=offlineCurrentLimitOnly?'artifacts/direct-x02-native-touch-offline-current-limit':OUT;
const outRoot=path.resolve(args.out||defaultOut);
const offlineHtml=path.resolve(args['offline-html']||offlineDefault);
fs.mkdirSync(outRoot,{recursive:true});

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={
  schema:'physforge.dot-direct.x02-native-touch.v1',
  mission:'Trusted mobile-width touch edit, camera landmark invariance, and hidden-main-layer no-op',
  scope:{model:MODEL,preset:PRESET,hosts,viewport:{width:WIDTH,height:HEIGHT,deviceScaleFactor:DPR,isMobile:true},
    wiringModes,tap:{from:START,to:TARGET},runMode:requested,
    setupSequence:['open the authored compact controls','select/verify the exact seeded preset and actual visible native wiring select','close the actual panel and assert rendered physical-state invariance','touch the measured handle centre on the actual canvas','after pointerdown, use a one-CSS-pixel real same-route move only if trusted capture is not already observed; require same-pointer capture and verify actual stage telemetry before the main drag'],
    touchType:'Chromium CDP trusted touch events with two emulated touch points available; no physical device tested',
    skippedBecauseAlreadyVerified:skipPreviouslyVerifiedLayerNoop?['Standalone voltage-divider touch and standalone main-layer hidden no-op are reused from R256; this run isolates only the fresh-fixture current-limit drag.']:[],
    reusedEvidence:skipPreviouslyVerifiedLayerNoop?[{run:48085037704,artifact:16177748045,scope:'Web both bulb wirings and Web hidden-main no-op; standalone voltage-divider touch and standalone hidden-main no-op. Only standalone current-limit touch is newly tested here.'}]:[],
    excluded:['pinch/pan/wheel camera gestures','caliper-jaw and micrometer-thimble touch (remain a separate gate)',
      'all-mode whole-model acceptance','real lab hardware']},
  source:{githubSha:process.env.GITHUB_SHA||null,githubRef:process.env.GITHUB_REF||null,buildSha:process.env.PHYSFORGE_BUILD_SHA||null},
  files:{offlineHtml:null},
  rows:[],errors:[],screenshots:[],externalRequests:[],
  status:'HOLD',completedAt:null
};
let browser=null,site=null,webOrigin=args['web-origin']||process.env.PF_X02_WEB_ORIGIN||null;

function must(ok,label,details){
  assert.ok(ok,label+(details===undefined?'':': '+JSON.stringify(details)));
}
function close(actual,expected,tolerance,label){
  must(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tolerance,
    label,{actual,expected,tolerance});
}
async function canvasData(page,host){
  const id=CANVAS[host];
  const value=await page.getByTestId(id).evaluate((el)=>{
    const raw=el.dataset.electricalErrorRendered;
    if(!raw)throw new Error('Missing actual electricalErrorRendered canvas state');
    const data=JSON.parse(raw),r=el.getBoundingClientRect();
    return {data,rect:{x:r.x,y:r.y,width:r.width,height:r.height},width:el.width,height:el.height,
      clientWidth:el.clientWidth,clientHeight:el.clientHeight,canvasId:el.getAttribute('data-testid')};
  });
  must(value.rect.width>100&&value.rect.height>100,'Actual canvas has no useful mobile viewport',value.rect);
  must(value.width>0&&value.height>0,'Actual canvas has no backing pixels',{width:value.width,height:value.height});
  return value;
}
function waitForMode(page,host,wiring,timeout=15000){
  return page.waitForFunction(({id,wiring,from})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    let d=null;try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d?.mode==='bulb-iv-curve'&&d.bulbWiring===wiring&&Math.abs(Number(d.bulb?.tap)-from)<1e-9;
  },{id:CANVAS[host],wiring,from:START},{timeout});
}
function cameraSignature(d){
  const ppm=Number(d.pxPerCaliperMm),h=d.caliperHandle;
  must(Number.isFinite(ppm)&&ppm>0,'X02 renderer did not provide a finite scale landmark',d.pxPerCaliperMm);
  must(h&&Number.isFinite(Number(h.x))&&Number.isFinite(Number(h.y)),'X02 renderer did not provide a finite translation landmark',h);
  return {pxPerCaliperMm:ppm,caliperHandle:{x:Number(h.x),y:Number(h.y)}};
}
function x02WorldToCanvas(d,world){
  const ppm=Number(d.pxPerCaliperMm)/.034;
  const targetV=Number(d.targetV);
  must(Number.isFinite(ppm)&&ppm>0&&Number.isFinite(targetV),'X02 world/screen calibration missing',{ppm,targetV,caliperHandle:d.caliperHandle});
  const jawX=-1.85+targetV*.034;
  const origin={x:Number(d.caliperHandle.x)-jawX*ppm,y:Number(d.caliperHandle.y)+.76*ppm};
  return {x:origin.x+world.x*ppm,y:origin.y-world.y*ppm};
}
function rheostatWorld(wiring,f){
  return wiring==='voltage-divider'
    ?{x:-.25,y:.32+f*(1.30-.32)}
    :{x:-1.73+f*(1.73-(-1.73)),y:1.30};
}
function pagePoint(info,p){
  return {x:Math.round(info.rect.x+p.x*info.rect.width/info.width),
    y:Math.round(info.rect.y+p.y*info.rect.height/info.height)};
}
async function verifyCanvasHit(page,host,p,label){
  const hit=await page.evaluate(({id,x,y})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    const t=document.elementFromPoint(x,y),r=c?.getBoundingClientRect();
    return {targetCanvas:t===c,targetTestId:t?.getAttribute?.('data-testid')||null,
      tag:t?.tagName||null,insideCanvas:!!r&&x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom,
      rect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null};
  },{id:CANVAS[host],x:p.x,y:p.y});
  must(hit.targetCanvas&&hit.insideCanvas,label+' must land on the actual canvas',{point:p,hit});
  return hit;
}
async function attachTrace(page,host){
  return page.evaluate(id=>{
    if(window.__x02TouchListener){
      for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','pointercancel','lostpointercapture'])
        document.removeEventListener(type,window.__x02TouchListener,true);
    }
    window.__x02TouchCanvasId=id;
    window.__x02TouchTrace=[];
    window.__x02TouchListener=e=>{
      if(e.pointerType!=='touch')return;
      const c=document.querySelector('[data-testid="'+window.__x02TouchCanvasId+'"]');
      window.__x02TouchTrace.push({type:e.type,isTrusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,
        x:e.clientX,y:e.clientY,targetCanvas:e.target===c,targetTestId:e.target?.getAttribute?.('data-testid')||null,
        captured:!!c?.hasPointerCapture?.(e.pointerId),time:performance.now()});
    };
    for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','pointercancel','lostpointercapture'])
      document.addEventListener(type,window.__x02TouchListener,true);
    window.__x02TouchTrace.length=0;
  },CANVAS[host]);
}
async function touchTrace(page){return page.evaluate(()=>window.__x02TouchTrace||[]);}
async function clearTrace(page){await page.evaluate(()=>{window.__x02TouchTrace=[];});}
async function dispatchTouch(cdp,type,point){
  const points=point?[{x:point.x,y:point.y,id:71,radiusX:2,radiusY:2,rotationAngle:0,force:.8}]:[];
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points,modifiers:0});
}
async function waitForPointerDown(page,host,requireCapture=true){
  const id=CANVAS[host];
  await page.waitForFunction(({id,requireCapture})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return (window.__x02TouchTrace||[]).some(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&(!requireCapture||c?.hasPointerCapture?.(e.pointerId)));
  },{id,requireCapture},{timeout:4000});
  return page.evaluate(({id,requireCapture})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return (window.__x02TouchTrace||[]).find(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&(!requireCapture||c?.hasPointerCapture?.(e.pointerId)))||null;
  },{id,requireCapture});
}
async function waitForCapture(page,host,pointerId){
  await page.waitForFunction(({id,pointerId})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return c?.hasPointerCapture?.(pointerId)&&(window.__x02TouchTrace||[]).some(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured);
  },{id:CANVAS[host],pointerId},{timeout:3000});
}
async function captureAlreadyObserved(page,host,pointerId){
  return page.evaluate(({id,pointerId})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    return Boolean(c?.hasPointerCapture?.(pointerId)&&(window.__x02TouchTrace||[]).some(e=>
      e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===pointerId&&e.targetCanvas&&e.captured));
  },{id:CANVAS[host],pointerId});
}
async function touchDrag(cdp,page,host,start,end,wiring){
  await clearTrace(page);
  const startHit=await verifyCanvasHit(page,host,start,'touch start');
  const endHit=await verifyCanvasHit(page,host,end,'touch end');
  let active=false,point={...start};
  try{
    await dispatchTouch(cdp,'touchStart',point);active=true;
    const down=await waitForPointerDown(page,host,false);
    // Most canvases capture during pointerdown. If this real same-pointer
    // capture was not observed yet, send one genuine CSS-pixel step along the
    // measured handle route, then require trusted capture before the main drag.
    let nudge=null;
    if(!await captureAlreadyObserved(page,host,down.pointerId)){
      const dx=end.x-start.x,dy=end.y-start.y;
      nudge=Math.abs(dx)>=Math.abs(dy)
        ?{x:start.x+Math.sign(dx||1),y:start.y}
        :{x:start.x,y:start.y+Math.sign(dy||1)};
      await verifyCanvasHit(page,host,nudge,'one-CSS-pixel pointer-capture nudge');
      await dispatchTouch(cdp,'touchMove',nudge);point=nudge;
      await page.waitForTimeout(30);
    }
    await waitForCapture(page,host,down.pointerId);
    const captureTelemetry=(await canvasData(page,host)).data;
    must(captureTelemetry.mode==='bulb-iv-curve'&&captureTelemetry.bulbWiring===wiring,
      'Pointer capture must remain in the selected actual X02 bulb topology',{expected:wiring,observed:captureTelemetry.bulbWiring});
    must(Number(captureTelemetry.t)===0,'Touch capture may not advance simulation time',captureTelemetry.t);
    const captureTap=Number(captureTelemetry.bulb?.tap);
    must(Number.isFinite(captureTap)&&captureTap>=START-1e-9&&captureTap<=TARGET+1e-9&&
      Math.abs(captureTap/0.05-Math.round(captureTap/0.05))<1e-8,
      'Capture step must retain a valid grid point on the intended slider path',{captureTap,START,TARGET});
    const points=nudge?[nudge]:[];
    for(let i=1;i<=8;i++){
      const q=i/8,p={x:Math.round(start.x+(end.x-start.x)*q),y:Math.round(start.y+(end.y-start.y)*q)};
      await verifyCanvasHit(page,host,p,'touch drag step '+i);
      await dispatchTouch(cdp,'touchMove',p);point=p;
      await page.waitForTimeout(30);
      points.push(p);
    }
    await dispatchTouch(cdp,'touchEnd',null);active=false;
    await page.waitForTimeout(100);
    const events=await touchTrace(page);
    const up=events.find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.targetCanvas);
    const capture=events.find(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.targetCanvas&&e.captured);
    must(down?.isTrusted&&capture&&up,'Trusted touch lifecycle did not stay captured on the actual canvas',{down,capture,up,events});
    return {startHit,endHit,down,capture,up,captureNudge:{sent:Boolean(nudge),point:nudge,
      telemetry:{mode:captureTelemetry.mode,wiring:captureTelemetry.bulbWiring,t:captureTelemetry.t,tap:captureTap,
        voltageV:captureTelemetry.bulb?.voltageV,currentA:captureTelemetry.bulb?.currentA}},points,events};
  }catch(error){
    const events=await touchTrace(page).catch(()=>[]);
    const dom=await page.evaluate(({id,pointerId,points})=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]');
      const rect=canvas?.getBoundingClientRect();
      const hit=p=>{const el=document.elementFromPoint(p.x,p.y);return {x:p.x,y:p.y,
        tag:el?.tagName||null,testId:el?.closest?.('[data-testid]')?.getAttribute('data-testid')||el?.getAttribute?.('data-testid')||null,
        text:String(el?.innerText||el?.value||'').trim().slice(0,120)};};
      return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},
        canvas:rect?{x:rect.x,y:rect.y,width:rect.width,height:rect.height}:null,
        canvasStyle:canvas?{touchAction:getComputedStyle(canvas).touchAction,pointerEvents:getComputedStyle(canvas).pointerEvents}:null,
        rendered:canvas?.dataset.electricalErrorRendered||null,
        pointerCapture:pointerId===null?null:canvas?.hasPointerCapture?.(pointerId)??false,
        hits:points.map(hit),activeElement:document.activeElement?.getAttribute?.('data-testid')||document.activeElement?.tagName||null};
    },{id:CANVAS[host],pointerId:events.find(e=>e.type==='pointerdown')?.pointerId??null,points:[start,...(nudge?[nudge]:[]),end]})
      .catch(e=>({captureError:String(e)}));
    error.x02TouchDiagnostics={host,wiring,start,end,nudge,events,dom};
    throw error;
  }finally{
    if(active)await dispatchTouch(cdp,'touchCancel',null).catch(()=>{});
  }
}
async function trustedTap(cdp,page,host,point){
  const hit=await verifyCanvasHit(page,host,point,'hidden-layer tap');
  await clearTrace(page);
  let active=false;
  try{
    await dispatchTouch(cdp,'touchStart',point);active=true;
    const down=await waitForPointerDown(page,host,false);
    await dispatchTouch(cdp,'touchEnd',null);active=false;
    await page.waitForTimeout(100);
    const events=await touchTrace(page);
    const up=events.find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.targetCanvas);
    must(down?.isTrusted&&up,'Trusted hidden-layer tap did not reach/release the actual canvas',{down,up,hit,events});
    return {hit,down,up,events};
  }finally{
    if(active)await dispatchTouch(cdp,'touchCancel',null).catch(()=>{});
  }
}
const lampCurrent=u=>.14*Math.pow(Math.abs(u)+1e-6,.62-1)*u;
function independentBulbPoint(E,R,wiring,f){
  const Rtop=(1-f)*R;
  must(Number.isFinite(E)&&Number.isFinite(R)&&E>0&&R>0&&Rtop>0,'Independent bulb oracle requires finite positive E, R and nonzero upper segment',{E,R,f});
  const Rbottom=f*R;
  const residual=u=>wiring==='voltage-divider'
    ?(E-u)/Rtop-u/Rbottom-lampCurrent(u)
    :(E-u)/Rtop-lampCurrent(u);
  let lo=0,hi=E;
  for(let i=0;i<120;i++){
    const mid=(lo+hi)/2;
    if(residual(mid)>0)lo=mid;else hi=mid;
  }
  const voltageV=(lo+hi)/2,currentA=lampCurrent(voltageV);
  return {voltageV,currentA,RtopOhm:Rtop,
    RbottomOhm:wiring==='voltage-divider'?Rbottom:null,
    RseriesOhm:wiring==='current-limit'?Rtop:null,
    kclResidualA:Math.abs(residual(voltageV))};
}
async function openControls(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  const before={count:await panel.count(),visible:await panel.isVisible().catch(()=>false)};
  if(before.visible)return {opened:false,path:'parameter panel was already visible',before};
  if(host==='web'){
    const menu=page.getByTestId('tools-menu');
    if(!await menu.isVisible().catch(()=>false)){
      const menuToggle=page.getByTestId('btn-tools-menu');
      await menuToggle.waitFor({state:'visible'});
      await menuToggle.click();
    }
    await menu.waitFor({state:'visible'});
    const parameterToggle=menu.getByTestId('btn-tools-parameter-panel');
    await parameterToggle.waitFor({state:'visible'});
    await parameterToggle.click();
    await panel.waitFor({state:'visible'});
    return {opened:true,path:'btn-tools-menu → tools-menu → btn-tools-parameter-panel',
      before,controls:{menuToggle:'btn-tools-menu',panelToggle:'btn-tools-parameter-panel'}};
  }
  const toggle=page.getByTestId('sf-toggle-parameters');
  await toggle.waitFor({state:'visible'});
  const expandedBefore=await toggle.getAttribute('aria-expanded');
  await toggle.click();
  await panel.waitFor({state:'visible'});
  const expandedAfter=await toggle.getAttribute('aria-expanded');
  must(expandedAfter==='true','Standalone authored parameter control did not open the real panel',{expandedBefore,expandedAfter});
  return {opened:true,path:'visible sf-toggle-parameters',before,expandedBefore,expandedAfter};
}
function x02PhysicalSignature(d){
  return {mode:d.mode,bulbWiring:d.bulbWiring,E:d.E,R:d.R,t:d.t,bulb:d.bulb};
}
async function closeControls(page,host,expectedData){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  must(await panel.isVisible().catch(()=>false),'Actual '+host+' parameter panel must be open before its authored close control is used');
  const before=await canvasData(page,host);
  const beforePhysical=x02PhysicalSignature(before.data);
  if(expectedData)assert.deepEqual(beforePhysical,x02PhysicalSignature(expectedData),
    host+' panel interaction preserved the selected preset/wiring and physical state before close');
  let closeControl;
  if(host==='web'){
    closeControl=page.getByTestId('btn-close-parameter-panel');
    await closeControl.waitFor({state:'visible'});
    await closeControl.click();
    await panel.waitFor({state:'detached'});
  }else{
    closeControl=page.getByTestId('sf-toggle-parameters');
    await closeControl.waitFor({state:'visible'});
    await closeControl.click();
    await panel.waitFor({state:'hidden'});
    must(await closeControl.getAttribute('aria-expanded')==='false',
      'Standalone authored parameter toggle did not close the panel');
  }
  const after=await canvasData(page,host);
  const afterPhysical=x02PhysicalSignature(after.data);
  assert.deepEqual(afterPhysical,beforePhysical,host+' closing the authored parameter panel changes neither physical state nor camera inputs');
  return {path:host==='web'?'btn-close-parameter-panel':'sf-toggle-parameters',
    beforePhysical,afterPhysical,panelVisibleAfter:await panel.isVisible().catch(()=>false),
    canvasRectAfterClose:after.rect,access:host==='web'?'authored toolbar menu and parameter panel controls':'authored standalone header parameter toggle'};
}
async function layerCheckbox(page,host){
  const panel=host==='offline'?page.getByTestId('sf-parameter-panel'):page.getByTestId('right-control-panel');
  must(await panel.isVisible().catch(()=>false),'Actual parameter panel must be open before layer control lookup',{host});
  if(host==='offline'){
    const box=page.getByTestId('sf-layer-main');
    must(await box.count()===1,'Standalone actual main-layer checkbox missing');
    await box.waitFor({state:'visible'});
    return {box,disclosure:null};
  }
  const details=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
  await details.waitFor({state:'attached',timeout:12000});
  const wasOpen=await details.evaluate(e=>e.open);
  if(!wasOpen)await details.locator('summary').click();
  await details.waitFor({state:'visible'});
  must(await details.evaluate(e=>e.open),'Actual Web layer disclosure did not open');
  const box=details.getByRole('checkbox',{name:'MNA 误差曲线 / 刻度尺视图',exact:true});
  must(await box.count()===1,'Web actual X02 main-layer checkbox missing');
  await box.waitFor({state:'visible'});
  return {box,disclosure:{summary:'更多参数与图层',originallyOpen:wasOpen,open:await details.evaluate(e=>e.open)}};
}
async function selectWiring(page,host,wiring){
  const access=await openControls(page,host);
  let presetEvidence;
  if(host==='web'){
    const preset=page.getByTestId('preset-select');
    await preset.waitFor({state:'visible'});
    await preset.selectOption(PRESET);
    const actualPreset=await preset.inputValue();
    must(actualPreset===PRESET,'Web exact bulb preset was not selected through the visible authored preset selector',{actualPreset});
    presetEvidence={path:'visible native preset-select',value:actualPreset,tag:await preset.evaluate(el=>el.tagName)};
  }else{
    const presetButton=page.locator('[data-preset-id="'+PRESET+'"]');
    await presetButton.waitFor({state:'visible'});
    const selected=await presetButton.getAttribute('aria-pressed');
    must(selected==='true','Standalone fixture must already be seeded with the exact bulb preset; do not select a hidden or duplicate preset',{selected});
    presetEvidence={path:'exporter-seeded active preset; visibly verified without reselecting',id:PRESET,ariaPressed:selected};
  }
  const selector=host==='web'?page.locator('#param-bulbWiring'):page.getByTestId('sf-param-bulbWiring');
  await selector.waitFor({state:'visible'});
  const selectTag=await selector.evaluate(el=>el.tagName);
  must(selectTag==='SELECT','X02 wiring topology must be selected using the visible native select',{host,selectTag});
  const beforeSelection=await selector.inputValue();
  await selector.selectOption(wiring);
  const wiringReadback=await selector.inputValue();
  must(wiringReadback===wiring,'Actual authored topology select did not read back requested wiring',{host,wiringReadback,wiring});
  await waitForMode(page,host,wiring);
  const chosen=await canvasData(page,host),d=chosen.data;
  must(Number(d.t)===0,'X02 bulb touch must start from reset time zero',{t:d.t,wiring});
  close(Number(d.bulb.tap),START,1e-9,'X02 authored reset wiper');
  must(d.mode==='bulb-iv-curve'&&d.bulbWiring===wiring,'Rendered X02 topology must match the actual native select',{host,mode:d.mode,bulbWiring:d.bulbWiring,wiring});
  const closed=await closeControls(page,host,d);
  const afterClose=await canvasData(page,host);
  assert.deepEqual(x02PhysicalSignature(afterClose.data),x02PhysicalSignature(d),
    host+' stage-entry rendered state agrees with native preset/topology readback after the panel closes');
  return {...afterClose,controlAccess:{panel:access.path,preset:presetEvidence,
    wiring:{path:host==='web'?'visible #param-bulbWiring':'visible sf-param-bulbWiring',
      before:beforeSelection,selected:wiringReadback,tag:selectTag},closed}};
}
async function reset(page,host){
  const byTestId=page.getByTestId('btn-reset');
  if(await byTestId.count())await byTestId.first().click();
  else{
    const byRole=page.getByRole('button',{name:'复位'}).first();
    must(await byRole.count()>0,'X02 reset button missing on this host');
    await byRole.click();
  }
  await page.waitForTimeout(80);
}
async function openHost(host,origin){
  const context=await browser.newContext({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:DPR,
    isMobile:true,hasTouch:true,locale:'zh-CN',serviceWorkers:'block',offline:host==='offline'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const cdp=await context.newCDPSession(page);
  let networkReceipt=null;
  if(host==='offline'){
    // A second CDP client for trusted touch can leave online reporting at the
    // system default despite request blocking. Control the browser's own network
    // state and verify it against a local HTTP positive/negative endpoint.
    const srv=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'text/plain','access-control-allow-origin':'*','cache-control':'no-store','connection':'close'});res.end('A01-native-loopback');});
    await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+srv.address().port+'/native-offline-control';
    try{
      const ctrl=await browser.newContext({offline:false,serviceWorkers:'block'});const pos=await ctrl.newPage();
      // Same fetch request from a fresh blank document. A known CORP/CORS/browser policy failure must not count as disconnect.
      const yes=await pos.evaluate(async u=>{const r=await fetch(u,{mode:'cors',cache:'no-store',signal:AbortSignal.timeout(5000)});return [r.status,await r.text()]},url);assert.deepEqual(yes,[200,'A01-native-loopback']);await ctrl.close();
      await context.setOffline(true);await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
      await cdp.send('Network.overrideNetworkState',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
      // Fetch without navigating the test page: an expected chrome-error document must not destroy the observer or race the real file navigation.
      const failureWait=page.waitForEvent('requestfailed',{predicate:r=>r.url()===url,timeout:8000});
      const got=await page.evaluate(async u=>{try{const r=await fetch(u,{mode:'cors',cache:'no-store',signal:AbortSignal.timeout(5000)});return {ok:true,status:r.status}}catch(e){return {ok:false,exception:e.name,online:navigator.onLine}}},url);
      const failure=(await failureWait).failure()?.errorText||'';
      assert.equal(got.ok,false);assert.match(failure,/ERR_INTERNET_DISCONNECTED/);assert.equal(got.online,false);
      networkReceipt={sameFetchSucceedsInFreshOnlineContext:yes,offlineNativeError:failure,onlineFlag:got.online,negativeBeforeAnyRoute:true,withoutNavigation:true};
    }finally{srv.closeAllConnections();await new Promise(ok=>srv.close(ok));}
  }
  const errors={page:[],console:[],external:[]};
  report.errors.push({host,errors});
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{
    if(/^https?:/.test(r.url())&&(!origin||!r.url().startsWith(origin+'/')))errors.external.push(r.url());
  });
  await context.route('**/*',route=>{
    let u;
    try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&(!origin||u.origin!==new URL(origin).origin)){
      errors.external.push(u.href);return route.abort();
    }
    return route.continue();
  });
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const touchEnv=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,
    hasTouchEvent:'ontouchstart'in window,pointerCoarse:matchMedia('(pointer: coarse)').matches}));
  must(touchEnv.maxTouchPoints>=2,'Browser did not expose the configured two-point touch capability',touchEnv);
  let seededPreset=null;
  if(host==='web'){
    must(origin,'Web origin was not provided');
    await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
  }else{
    must(fs.existsSync(offlineHtml),'Missing standalone X02 file '+offlineHtml);
    const bytes=fs.readFileSync(offlineHtml);
    report.files.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:sha(bytes)};
    await page.goto(pathToFileURL(offlineHtml).href,{waitUntil:'domcontentloaded',timeout:30000});
    seededPreset={source:'existing standalone fixture; do not regenerate or reselect',sha256:report.files.offlineHtml.sha256};
  }
  const canvas=page.getByTestId(CANVAS[host]);
  await canvas.waitFor({state:'visible',timeout:12000});
  await canvas.scrollIntoViewIfNeeded();
  await attachTrace(page,host);
  return {context,page,cdp,canvas,touchEnv,errors,seededPreset,networkReceipt};
}
async function screenshot(page,host,label){
  const file=path.join(outRoot,host+'-'+label+'.png');
  const bytes=await page.screenshot({path:file,fullPage:true});
  report.screenshots.push({host,label,path:file,bytes:bytes.length,sha256:sha(bytes)});
}
async function runWiring(host,page,cdp,wiring){
  const info=await selectWiring(page,host,wiring),before=info.data;
  const beforeCam=cameraSignature(before);
  const start=pagePoint(info,x02WorldToCanvas(before,rheostatWorld(wiring,START)));
  const end=pagePoint(info,x02WorldToCanvas(before,rheostatWorld(wiring,TARGET)));
  await verifyCanvasHit(page,host,start,'visible handle center');
  const lifecycle=await touchDrag(cdp,page,host,start,end,wiring);
  await page.waitForFunction(({id,wiring,target})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    let d=null;try{d=JSON.parse(c?.dataset.electricalErrorRendered||'null')}catch{}
    return d?.mode==='bulb-iv-curve'&&d.bulbWiring===wiring&&Math.abs(Number(d.bulb?.tap)-target)<1e-9;
  },{id:CANVAS[host],wiring,target:TARGET},{timeout:10000});
  const after=(await canvasData(page,host)).data;
  const afterCam=cameraSignature(after);
  const oracle=independentBulbPoint(Number(after.E),Number(after.R),wiring,TARGET);
  close(Number(after.bulb?.voltageV),oracle.voltageV,2e-4,'Actual X02 bulb voltage vs independent nonlinear root');
  close(Number(after.bulb?.currentA),oracle.currentA,2e-4,'Actual X02 bulb current vs independent nonlinear root');
  must(oracle.kclResidualA<1e-10,'Independent nonlinear bulb KCL root did not converge',oracle);
  must(Math.abs(Number(after.bulb.voltageV)-Number(before.bulb.voltageV))>.02,'Touch drag did not produce a physically measurable bulb operating-point change',
    {before:before.bulb,after:after.bulb});
  close(afterCam.pxPerCaliperMm,beforeCam.pxPerCaliperMm,.01,'Camera landmark scale changed during direct touch');
  close(afterCam.caliperHandle.x,beforeCam.caliperHandle.x,.2,'Camera landmark x changed during direct touch');
  close(afterCam.caliperHandle.y,beforeCam.caliperHandle.y,.2,'Camera landmark y changed during direct touch');
  await screenshot(page,host,'bulb-'+wiring);
  const row={host,wiring,preset:PRESET,viewport:{width:WIDTH,height:HEIGHT,dpr:DPR},touchEnv:report.hosts[host].touchEnv,
    controlAccess:info.controlAccess,from:START,to:TARGET,pointerLifecycle:lifecycle,
    before:{t:before.t,E:before.E,R:before.R,bulb:before.bulb,camera:beforeCam},
    after:{t:after.t,E:after.E,R:after.R,bulb:after.bulb,camera:afterCam},
    independentOracle:oracle,cameraInvariant:true,status:'PASS_SCOPED'};
  report.rows.push(row);
  return {infoAfter:await canvasData(page,host),lastPoint:end,row};
}
async function hiddenLayerNoop(host,page,cdp,lastInfo,lastPoint){
  const before=lastInfo.data,camBefore=cameraSignature(before);
  const access=await openControls(page,host);
  const layer=await layerCheckbox(page,host),box=layer.box;
  must(await box.isChecked(),'X02 main layer must be visible before negative control',{host});
  await screenshot(page,host,'main-visible-before-hide');
  await box.uncheck();
  must(!(await box.isChecked()),'X02 main layer did not hide',{host});
  const hiddenUiState=(await canvasData(page,host)).data;
  const hiddenClose=await closeControls(page,host,hiddenUiState);
  await page.waitForTimeout(80);
  await screenshot(page,host,'main-hidden');
  const tap=await trustedTap(cdp,page,host,lastPoint);
  await page.waitForTimeout(80);
  const after=(await canvasData(page,host)).data,camAfter=cameraSignature(after);
  const fields=['mode','bulbWiring','E','R','t'];
  for(const field of fields)assert.equal(after[field],before[field],'Hidden main-layer touch changed X02 '+field);
  assert.deepEqual(after.bulb,before.bulb,'Hidden main-layer touch changed the bulb physical readback');
  close(camAfter.pxPerCaliperMm,camBefore.pxPerCaliperMm,.01,'Hidden-layer tap changed camera scale');
  close(camAfter.caliperHandle.x,camBefore.caliperHandle.x,.2,'Hidden-layer tap changed camera landmark x');
  close(camAfter.caliperHandle.y,camBefore.caliperHandle.y,.2,'Hidden-layer tap changed camera landmark y');
  const restoreAccess=await openControls(page,host);
  const restoreLayer=await layerCheckbox(page,host),restoreBox=restoreLayer.box;
  must(!(await restoreBox.isChecked()),'Hidden main-layer state must persist after reopening controls',{host});
  await restoreBox.check();
  must(await restoreBox.isChecked(),'X02 main layer did not restore',{host});
  const restoredState=(await canvasData(page,host)).data;
  const restoredClose=await closeControls(page,host,restoredState);
  await page.waitForTimeout(80);
  await screenshot(page,host,'main-restored');
  const row={host,negativeControl:'trusted touch tap on former bulb-slider handle after hiding layer main',
    setup:{openedPanel:access.path,layerDisclosure:layer.disclosure,closedPanel:hiddenClose.path,
      restoredPanel:restoreAccess.path,restoredDisclosure:restoreLayer.disclosure,restoredClosedPanel:restoredClose.path},
    pointerLifecycle:tap,unchangedPhysical:{mode:after.mode,bulbWiring:after.bulbWiring,E:after.E,R:after.R,t:after.t,bulb:after.bulb},
    cameraInvariant:true,status:'PASS_SCOPED'};
  report.rows.push(row);
}
async function runHost(host,origin,{wiringModes:hostWiringModes=['voltage-divider','current-limit'],skipLayerNoop=false}={}){
  let session=await openHost(host,origin);
  report.hosts[host]={initialNetworkReceipt:session.networkReceipt,touchEnv:session.touchEnv,viewport:{width:WIDTH,height:HEIGHT,dpr:DPR},status:'RUNNING'};
  try{
    let latest=null;
    for(const wiring of hostWiringModes){
      try{
        if(latest){await reset(session.page,host);if(host==='offline'){
          // A time reset preserves edited controls; it does not reseed an authored lesson.
          const d=(await canvasData(session.page,host)).data;close(Number(d.t),0,1e-12,'actual standalone clock reset');close(Number(d.bulb.tap),TARGET,1e-10,'reset keeps edited wiper');
          await openControls(session.page,host);const active=await session.page.locator('[data-preset-id="'+PRESET+'"]').getAttribute('aria-pressed');assert.equal(active,'false');assert.equal(await session.page.evaluate(()=>navigator.onLine),false);for(const a of Object.values(session.errors))assert.deepEqual(a,[]);
          report.resetBetweenModes={host,t:d.t,editedTap:d.bulb.tap,active,online:false};await session.cdp.detach();await session.context.close();session=await openHost(host,origin);report.resetBetweenModes.freshNetworkReceipt=session.networkReceipt;assert.equal(await session.page.evaluate(()=>navigator.onLine),false);
        }}
        latest=await runWiring(host,session.page,session.cdp,wiring);
      }catch(error){
        report.rows.push({host,wiring,status:'HOLD',error:String(error?.stack||error),
          actualFailureTrace:error?.x02TouchDiagnostics||null});
        report.hosts[host].status='HOLD';
      }
    }
    if(latest&&!skipLayerNoop){
      try{await hiddenLayerNoop(host,session.page,session.cdp,latest.infoAfter,latest.lastPoint);}
      catch(error){report.rows.push({host,negativeControl:'hidden main-layer touch no-op',status:'HOLD',error:String(error?.stack||error)});report.hosts[host].status='HOLD';}
    }else if(!latest){
      report.rows.push({host,negativeControl:'hidden main-layer touch no-op',status:'NOT_RUN',reason:'No visible touch gate reached this prerequisite'});
      report.hosts[host].status='HOLD';
    }
    const errors=session.errors;
    must(errors.page.length===0&&errors.console.length===0&&errors.external.length===0,
      'Browser errors or blocked external requests occurred',{page:errors.page,console:errors.console,external:errors.external});
    report.hosts[host].status=report.rows.filter(r=>r.host===host).every(r=>r.status==='PASS_SCOPED')?'PASS_SCOPED':'HOLD';
  }finally{
    await session.cdp.detach().catch(()=>{});
    await session.context.close();
  }
}
try{
  if(hosts.includes('offline')){
    must(fs.existsSync(offlineHtml),'Required file-origin fixture does not exist '+offlineHtml);
    const bytes=fs.readFileSync(offlineHtml);
    report.files.offlineHtml={path:offlineHtml,bytes:bytes.length,sha256:sha(bytes)};
  }
  if(hosts.includes('web')&&!webOrigin){
    site=await startDistServer();webOrigin=site.origin;
  }
  report.source.webOrigin=hosts.includes('web')?webOrigin:null;
  browser=await launchBrowser();
  report.hosts={};
  for(const host of hosts){
    try{await runHost(host,webOrigin,{wiringModes,skipLayerNoop:skipPreviouslyVerifiedLayerNoop});}
    catch(error){
      report.hosts[host]={status:'HOLD',error:String(error?.stack||error)};
      report.rows.push({host,status:'HOLD',error:String(error?.stack||error)});
    }
  }
  const passing=report.rows.length>0&&report.rows.every(r=>r.status==='PASS_SCOPED');
  report.status=passing?'PASS_SCOPED_ONLY_FOR_TRUSTED_X02_TOUCH_EDIT_AND_MAIN_LAYER_NOOP':'HOLD';
}catch(error){
  report.status='HOLD';report.fatal=String(error?.stack||error);
  throw error;
}finally{
  report.completedAt=new Date().toISOString();
  fs.writeFileSync(path.join(outRoot,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,runMode:requested,hosts:report.hosts,rows:report.rows.map(r=>({host:r.host,wiring:r.wiring,negativeControl:r.negativeControl,status:r.status})),
    output:path.join(outRoot,'report.json'),offlineHtml:report.files.offlineHtml,webOrigin:report.source.webOrigin},null,2));
  if(browser)await browser.close();
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.status==='HOLD')process.exitCode=1;
}
