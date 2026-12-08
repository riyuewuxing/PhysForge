#!/usr/bin/env node
/**
 * One-stock T01 native touch/camera and apparatus-layer gate.
 *
 * Uses only the authored cylinder-pin-detach teaching preset. It reuses all
 * prior T01 thermo/cylinder physics evidence and does not repeat its physical
 * oracle. This script adds one actual Web two-finger camera transform followed
 * by a native touch drag on the transformed pin-volume handle, then a layer-off
 * native touch no-op. The disconnected SingleFile host is checked for the same
 * direct touch and layer gate; its source contract excludes thermoSlice from
 * nativeCameraGestures, so unchanged camera state is reported as unsupported
 * only when trusted touch events were actually observed on its Canvas.
 *
 * After an approved public build and same-build standalone export:
 *   node scripts/audit-dot-direct-t01-touch-camera.mjs --offline-html=/abs/path/T01.html
 *   [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t01-touch-camera]
 *
 * This runner does not build, invoke Actions, access a local device, or make
 * real-material/laboratory recommendations.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL = 'thermo-piston-gas-laws';
const PRESET = 'cylinder-pin-detach';
const BASE = '69201dfa05308a19e6ce1ea31949ddd95a213d96';
const CANVAS = { web: 'simulation-canvas', file: 'sf-canvas' };
const AUTHORED_KEYS = ['mode','molesN','initialTempK','targetTempK','heatingRateKPerS',
  'pistonAreaCm2','pistonMassKg','pinVolumeL','tubeTiltDeg','mercuryCm','tubeLengthCm',
  'tankVolumeL','pumpDeltaVL','pumpStrokesK','pumpDirection'];
const DEFAULT = {
  mode:'stop-pin-cylinder', molesN:0.25, initialTempK:260, targetTempK:420,
  heatingRateKPerS:60, pistonAreaCm2:50, pistonMassKg:10, pinVolumeL:5,
  tubeTiltDeg:0, mercuryCm:20, tubeLengthCm:75, tankVolumeL:10,
  pumpDeltaVL:2, pumpStrokesK:3, pumpDirection:'extract'
};
const R = 8.31446261815324, P_ATM = 101325, G = 9.8;
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith('--')).map(x => {
  const key = x.slice(2).split('=', 1)[0];
  return [key, x.includes('=') ? x.slice(x.indexOf('=') + 1) : 'true'];
}));
if (args.help === 'true') {
  console.log('Required: --offline-html=/abs/path/T01.html. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t01-touch-camera');
  process.exit(0);
}
if (!args['offline-html']) throw new Error('Required --offline-html is missing; file-origin behavior cannot be inferred.');
const offlineHtml = path.resolve(args['offline-html']);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error('Standalone HTML not found: ' + offlineHtml);
const OUT = path.resolve(args.out || 'artifacts/direct-t01-touch-camera');
fs.mkdirSync(OUT, { recursive: true });

const report = {
  mission:'T01 single-stock native touch / camera transform / hidden apparatus no-op',
  sourceBase:BASE, model:MODEL, preset:PRESET,
  reuse:'Prior cylinder-pin-detach physics and T01 stock evidence are reused; this runner does not repeat an independent thermodynamic qualification.',
  cameraContract:{
    web:'Generic SimulationStage native two-touch pinch updates the stage camera.',
    standalone:'SingleFileApp nativeCameraGestures excludes thermoSlice. Runtime reports unsupported only if trusted touch pointer events reach sf-canvas while the viewport remains unchanged.'
  },
  input:{
    offlineHtml:{path:offlineHtml,sha256:hashFile(offlineHtml),bytes:fs.statSync(offlineHtml).size},
    webOrigin:args['web-origin']||'local apps/web/dist static server',
    expectedBuildSha:process.env.PHYSFORGE_BUILD_SHA||null,
    runnerHead:gitHead()
  },
  geometryOracle:{
    handle:'pin-volume',requiredLayer:'apparatus',baselineL:5,targetL:5.5,
    bottomWorldY:-0.96,maxVolumeL:'max(10, n R max(T0,Ttarget) 1000 / (P_ATM + m g / A)) × 1.08',
    scaleWorldYPerL:'1.74 / maxVolumeL',
    note:'Only the authored stock pin-volume input is changed; no history/derived path is dragged.'
  },
  hosts:{}, artifacts:[], completedAt:null
};

let browser = null, site = null, failures = [];
function hashFile(file){return createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
function gitHead(){try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function must(ok,label,actual){if(!ok)throw new Error(label+(actual===undefined?'':': '+JSON.stringify(actual)));}
function close(a,b,tol,label){must(Number.isFinite(a)&&Math.abs(a-b)<=tol,label,{actual:a,expected:b,tolerance:tol});}
function canvas(page,offline){return page.getByTestId(offline?CANVAS.file:CANVAS.web);}
async function readJsonAttr(c,name){const raw=await c.getAttribute('data-'+name);must(raw,'Canvas missing data-'+name);return JSON.parse(raw);}
async function state(page,offline){return readJsonAttr(canvas(page,offline),'thermo-rendered');}
async function targets(page,offline){return readJsonAttr(canvas(page,offline),'thermo-direct-targets');}
async function viewport(page,offline){return readJsonAttr(canvas(page,offline),'thermo-direct-viewport');}
function physical(s){return {mode:s.mode,pinVolumeL:s.pinVolumeL,molesN:s.molesN,initialTempK:s.initialTempK,targetTempK:s.targetTempK,
  volumeL:s.volumeL,pressureKPa:s.pressureKPa,temperatureK:s.temperatureK,outerTime:s.outerTime,
  pvHistory:s.pvHistory,events:s.events};}
function viewPoint(v,world){
  const ppm=Math.max(1,Math.min(v.width,v.height))*0.24*v.scale;
  return {x:v.width*0.45+v.offsetX+world.x*ppm,y:v.height*0.5+v.offsetY-world.y*ppm};
}
async function pagePoint(c,local,v){
  const rect=await c.evaluate(e=>e.getBoundingClientRect().toJSON());
  return {x:rect.left+local.x*rect.width/v.width,y:rect.top+local.y*rect.height/v.height};
}
async function assertCanvasHit(page,cid,point,label){
  const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')||null,point);
  must(hit===cid,label+' must hit the real Canvas, not a panel/overlay',{point,hit,expected:cid});
}
async function waitRendered(page,offline,predicate,label){
  const cid=offline?CANVAS.file:CANVAS.web;
  await page.waitForFunction(({cid,keys,target})=>{
    const el=document.querySelector('[data-testid="'+cid+'"]');
    if(!el?.dataset.thermoRendered)return false;
    try{
      const s=JSON.parse(el.dataset.thermoRendered);
      return keys.every(k=>s[k]===target[k]);
    }catch{return false;}
  },{cid,keys:Object.keys(predicate),target:predicate},{timeout:15000});
  const s=await state(page,offline);
  for(const [k,v] of Object.entries(predicate))must(s[k]===v,label+' parameter/readback mismatch '+k,{actual:s[k],expected:v});
  return s;
}
async function waitTargets(page,offline,predicate,label){
  const cid=offline?CANVAS.file:CANVAS.web;
  await page.waitForFunction(({cid,predicate})=>{
    const el=document.querySelector('[data-testid="'+cid+'"]');
    try{return Boolean(el?.dataset.thermoDirectTargets)&&predicate(JSON.parse(el.dataset.thermoDirectTargets));}
    catch{return false;}
  },{cid,predicate:undefined},{timeout:5000}).catch(()=>{});
  const d=await targets(page,offline);
  must(predicate(d),label,d);
  return d;
}
async function saveEvidence(page,c,host,label){
  const shot=path.join(OUT,host+'-'+label+'.png');
  const bytes=await page.screenshot({path:shot,fullPage:true});
  const png={host,label,path:shot,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};
  report.artifacts.push(png);
  const canvasHash=await c.evaluate(el=>el.toDataURL('image/png'));
  const backing=createHash('sha256').update(Buffer.from(canvasHash.slice(canvasHash.indexOf(',')+1),'base64')).digest('hex');
  png.canvasBackingSha256=backing;
  return png;
}
async function installTrace(page){
  await page.addInitScript(()=>{
    Object.defineProperty(window,'__pfDirectTouchTrace',{value:[],writable:true,configurable:true});
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
      document.addEventListener(type,e=>{
        if(e.pointerType==='touch')window.__pfDirectTouchTrace.push({
          type,pointerId:e.pointerId,pointerType:e.pointerType,isTrusted:e.isTrusted,
          target:e.target?.getAttribute?.('data-testid')||null,x:e.clientX,y:e.clientY,time:performance.now()
        });
      },true);
    }
  });
}
async function readTrace(page){return page.evaluate(()=>window.__pfDirectTouchTrace||[]);}
function touchPoint(p,id){return {x:p.x,y:p.y,id,radiusX:4,radiusY:4,force:1};}
async function nativePinch(context,page,canvasBox,ratio,label){
  const start=[{x:canvasBox.x+canvasBox.width*0.78,y:canvasBox.y+canvasBox.height*0.84},
    {x:canvasBox.x+canvasBox.width*0.92,y:canvasBox.y+canvasBox.height*0.84}];
  await assertCanvasHit(page,canvasBox.testid,{x:start[0].x,y:start[0].y},label+' first contact');
  await assertCanvasHit(page,canvasBox.testid,{x:start[1].x,y:start[1].y},label+' second contact');
  const center={x:(start[0].x+start[1].x)/2,y:(start[0].y+start[1].y)/2};
  const end=start.map(p=>({x:center.x+(p.x-center.x)*ratio,y:center.y+(p.y-center.y)*ratio}));
  const traceBefore=(await readTrace(page)).length, session=await context.newCDPSession(page);
  let active=false;
  try{
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint(start[0],11),touchPoint(start[1],12)]});active=true;
    await page.waitForTimeout(50);
    for(let step=1;step<=5;step++){
      const q=step/5;
      await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[
        touchPoint({x:start[0].x+(end[0].x-start[0].x)*q,y:start[0].y+(end[0].y-start[0].y)*q},11),
        touchPoint({x:start[1].x+(end[1].x-start[1].x)*q,y:start[1].y+(end[1].y-start[1].y)*q},12)
      ]});
      await page.waitForTimeout(25);
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});active=false;
  }finally{
    if(active)await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});
    await session.detach();
  }
  const trace=(await readTrace(page)).slice(traceBefore);
  const downs=trace.filter(e=>e.type==='pointerdown'&&e.target===canvasBox.testid&&e.isTrusted);
  const moves=trace.filter(e=>e.type==='pointermove'&&e.target===canvasBox.testid&&e.isTrusted);
  return {start,end,trustedCanvasTouchDowns:downs.length,trustedCanvasTouchMoves:moves.length,
    pointerTypes:[...new Set(trace.map(e=>e.pointerType))],trace};
}
async function nativeTouchDrag(context,page,canvasBox,start,end,label){
  await assertCanvasHit(page,canvasBox.testid,start,label+' touch start');
  await assertCanvasHit(page,canvasBox.testid,end,label+' touch end');
  const traceBefore=(await readTrace(page)).length,session=await context.newCDPSession(page);
  let active=false,pointer=null,captured=false;
  try{
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint(start,21)]});active=true;
    await page.waitForTimeout(35);
    pointer=(await readTrace(page)).slice(traceBefore).find(e=>e.type==='pointerdown')||null;
    must(pointer&&pointer.target===canvasBox.testid&&pointer.pointerType==='touch'&&pointer.isTrusted,
      label+' did not deliver a trusted native touch pointerdown to Canvas',pointer);
    captured=await page.getByTestId(canvasBox.testid).evaluate((el,id)=>el.hasPointerCapture(id),pointer.pointerId);
    must(captured,label+' direct handle must capture its native pointer',{pointerId:pointer.pointerId,captured});
    for(let step=1;step<=6;step++){
      const q=step/6;
      await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[touchPoint({
        x:start.x+(end.x-start.x)*q,y:start.y+(end.y-start.y)*q
      },21)]});
      await page.waitForTimeout(35);
    }
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});active=false;
  }finally{
    if(active)await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});
    await session.detach();
  }
  return {pointer,captured,trace:(await readTrace(page)).slice(traceBefore),start,end};
}
async function nativeTouchTap(context,page,canvasBox,point,label){
  await assertCanvasHit(page,canvasBox.testid,point,label+' former handle point');
  const traceBefore=(await readTrace(page)).length,session=await context.newCDPSession(page);
  let active=false;
  try{
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint(point,31)]});active=true;
    await page.waitForTimeout(50);
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});active=false;
  }finally{
    if(active)await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]}).catch(()=>{});
    await session.detach();
  }
  const trace=(await readTrace(page)).slice(traceBefore);
  const down=trace.find(e=>e.type==='pointerdown');
  must(down&&down.target===canvasBox.testid&&down.pointerType==='touch'&&down.isTrusted,
    label+' did not deliver a trusted hidden-layer touch to Canvas',down);
  return {pointer:down,trace,point};
}
async function selectorAndBaseline(page,offline){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.count()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    const choice=page.getByTestId('sf-f01-presets');
    must(await choice.count()===1,'standalone T01 preset selector missing');
    await choice.selectOption(PRESET);
  }else{
    const choice=page.getByTestId('preset-select');
    must(await choice.count()===1,'Web preset selector missing');
    await choice.selectOption(PRESET);
  }
  const cid=offline?CANVAS.file:CANVAS.web;
  await page.waitForFunction(({cid})=>{
    const e=document.querySelector('[data-testid="'+cid+'"]');
    try{const s=JSON.parse(e?.dataset.thermoRendered||'null');return s?.mode==='stop-pin-cylinder'&&s.pinVolumeL===5;}
    catch{return false;}
  },{cid},{timeout:20000});
  const s=await state(page,offline);
  for(const [k,v] of Object.entries(DEFAULT))must(s[k]===v,'authored cylinder-pin-detach baseline mismatch '+k,{actual:s[k],expected:v});
  const d=await targets(page,offline),v=await viewport(page,offline);
  must(d.time===0&&d.playing===false&&d.scrub===null&&d.masked===false&&d.layers.includes('apparatus'),
    'baseline is not editable at the honest reset-time visible-apparatus state',d);
  must(d.handles?.length===1&&d.handles[0].id==='pin-volume'&&d.handles[0].requiredLayer==='apparatus',
    'expected only the authored cylinder pin-volume direct handle',d.handles);
  must([v.width,v.height,v.scale,v.offsetX,v.offsetY].every(Number.isFinite)&&v.width>0&&v.height>0&&v.scale>0,
    'actual published viewport is invalid',v);
  return {s,d,v};
}
async function layerCheckbox(page,offline){
  if(offline){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.count()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    const box=page.getByTestId('sf-layer-apparatus');
    must(await box.count()===1,'standalone apparatus layer checkbox missing');
    return box;
  }
  const details=page.locator('[data-testid="right-control-panel"] details').filter({hasText:'更多参数与图层'}).first();
  await details.waitFor({state:'visible',timeout:10000});
  if(!(await details.evaluate(el=>el.open)))await details.locator('summary').click();
  const box=details.locator('label').filter({hasText:'实际状态装置图'}).locator('input[type="checkbox"]');
  must(await box.count()===1,'Web apparatus layer checkbox missing');
  return box;
}
async function openHost(browser,host,offline,webOrigin){
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,offline,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors={page:[],console:[],external:[]};
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{
    if(/^https?:/.test(r.url())){
      const allow=offline?null:webOrigin;
      if(!allow||new URL(r.url()).origin!==new URL(allow).origin)errors.external.push(r.url());
    }
  });
  if(webOrigin)await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(webOrigin).origin){errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  await installTrace(page);
  const url=offline?pathToFileURL(offlineHtml).href:webOrigin+'/PhysForge/?model='+MODEL;
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(({cid})=>Boolean(document.querySelector('[data-testid="'+cid+'"]')?.dataset.thermoRendered),
    {cid:offline?CANVAS.file:CANVAS.web},{timeout:30000});
  if(!offline){
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,
      MODEL,{timeout:30000});
  }
  const cv=canvas(page,offline);await cv.waitFor({state:'visible'});
  const {s,d,v}=await selectorAndBaseline(page,offline);
  await page.waitForTimeout(80);
  return {host,offline,context,page,cv,cid:offline?CANVAS.file:CANVAS.web,errors,url,baseline:s,targetBaseline:d,viewportBaseline:v};
}
function targetWorldYAfterPinMove(startState,currentHandle,targetL){
  const areaM2=startState.pistonAreaCm2*1e-4;
  const equilibrium=P_ATM+startState.pistonMassKg*G/areaM2;
  const maxVolume=Math.max(10,startState.molesN*R*Math.max(startState.initialTempK,startState.targetTempK)*1000/equilibrium)*1.08;
  const scale=1.74/maxVolume;
  return {worldY:-0.96+targetL*scale,scaleWorldYPerL:scale,maxVolumeL:maxVolume,
    inferredStartY:-0.96+startState.pinVolumeL*scale,reportedStartY:currentHandle.world.y};
}
async function runHost(browser,host,offline,webOrigin){
  const out={host,mode:offline?'file-origin':'web',status:'RUNNING',url:null,errors:null,
    camera:{status:'PENDING'},directTouch:{status:'PENDING'},hiddenLayerNoOp:{status:'PENDING'},screenshots:[]};
  report.hosts[host]=out;
  let setup=null;
  try{
    setup=await openHost(browser,host,offline,webOrigin);
    out.url=setup.url;
    const {page,cv,cid,context}=setup;
    out.identity={modelId:offline?MODEL:await page.getByTestId('app-shell').getAttribute('data-model-id'),
      canvas:await cv.evaluate(e=>({width:e.clientWidth,height:e.clientHeight,backingWidth:e.width,backingHeight:e.height})),
      initialViewport:setup.viewportBaseline,layers:setup.targetBaseline.layers,visibleHandle:setup.targetBaseline.handles[0]};
    await saveEvidence(page,cv,host,'stock-before-gesture');
    const physicalBefore=physical(await state(page,offline));
    const box0=await cv.boundingBox();must(box0,'simulation canvas has no visible bounding rectangle');
    box0.testid=cid;
    const cameraBefore=await viewport(page,offline);
    const pinch=await nativePinch(context,page,box0,1.3,host+' native camera pinch');
    const cameraAfter=await viewport(page,offline);
    const physicalAfterPinch=physical(await state(page,offline));
    const cameraDelta={before:cameraBefore,after:cameraAfter,scaleChanged:Math.abs(cameraAfter.scale-cameraBefore.scale)>1e-4,
      offsetsChanged:Math.abs(cameraAfter.offsetX-cameraBefore.offsetX)>1e-3||Math.abs(cameraAfter.offsetY-cameraBefore.offsetY)>1e-3};
    const pinchEventsOk=pinch.trustedCanvasTouchDowns>=2&&pinch.trustedCanvasTouchMoves>=2;
    if(cameraDelta.scaleChanged||cameraDelta.offsetsChanged){
      must(pinchEventsOk,host+' viewport changed without two trusted Canvas touch contacts',pinch);
      must(JSON.stringify(physicalAfterPinch)===JSON.stringify(physicalBefore),host+' camera gesture altered thermodynamic state',{
        before:physicalBefore,after:physicalAfterPinch});
      out.camera={status:'PASS',gesture:pinch,delta:cameraDelta,physicsInvariant:true};
    }else if(offline&&pinchEventsOk){
      out.camera={status:'NOT_SUPPORTED',reason:'Two trusted native touch contacts and moves reached sf-canvas, but its published viewport remained unchanged; standalone host source omits thermoSlice from nativeCameraGestures.',gesture:pinch,delta:cameraDelta,physicsInvariant:JSON.stringify(physicalAfterPinch)===JSON.stringify(physicalBefore)};
    }else{
      out.camera={status:'HOLD',reason:'Camera gesture was not proven; camera state did not change and trusted canvas contacts were insufficient.',gesture:pinch,delta:cameraDelta};
    }
    await saveEvidence(page,cv,host,'after-camera-gesture');
    let current=await state(page,offline),d=await targets(page,offline),v=await viewport(page,offline);
    let h=d.handles?.find(q=>q.id==='pin-volume');
    must(h&&d.time===0&&!d.playing&&d.scrub===null&&!d.masked&&d.layers.includes('apparatus'),
      host+' transformed view no longer exposes the reset-time apparatus pin handle',d);
    const beforeTouch={...current};
    const targetPinL=5.5;
    const world=targetWorldYAfterPinMove(current,h,targetPinL);
    close(world.inferredStartY,h.world.y,0.03,host+' runtime pin geometry differs from independent authored geometry');
    const startLocal=h.screen;
    const endLocal=viewPoint(v,{x:h.world.x,y:world.worldY});
    const rect=await cv.boundingBox();rect.testid=cid;
    const start=await pagePoint(cv,startLocal,v),end=await pagePoint(cv,endLocal,v);
    const input=await nativeTouchDrag(context,page,rect,start,end,host+' native direct pin-volume touch');
    await waitRendered(page,offline,{pinVolumeL:targetPinL},host+' direct handle touch');
    current=await state(page,offline);
    const changed=Object.fromEntries(AUTHORED_KEYS.filter(k=>beforeTouch[k]!==current[k]).map(k=>[k,{before:beforeTouch[k],after:current[k]}]));
    must(JSON.stringify(Object.keys(changed))===JSON.stringify(['pinVolumeL']),host+' direct touch changed unrelated authored inputs',changed);
    close(current.volumeL,targetPinL,2e-8,host+' reset-time gas volume does not follow the pin limit');
    must(current.outerTime===0,'direct pin touch advanced physical time',current.outerTime);
    const postTouchTargets=await targets(page,offline),postTouchHandle=postTouchTargets.handles?.find(q=>q.id==='pin-volume');
    must(postTouchHandle&&postTouchTargets.layers.includes('apparatus'),host+' handle disappeared after a valid direct touch',postTouchTargets);
    out.directTouch={status:'PASS',before:{pinVolumeL:beforeTouch.pinVolumeL,volumeL:beforeTouch.volumeL,outerTime:beforeTouch.outerTime},
      after:{pinVolumeL:current.pinVolumeL,volumeL:current.volumeL,outerTime:current.outerTime},
      onlyAuthoredParameterChanged:changed,gesture:input,geometry:world,cameraAfterTouch:await viewport(page,offline)};
    await saveEvidence(page,cv,host,'after-camera-transformed-native-touch');
    const restoredCameraBeforeLayer=await viewport(page,offline),visibleStateBeforeLayer=physical(current);
    const checkbox=await layerCheckbox(page,offline);
    must(await checkbox.isChecked(),host+' apparatus layer should be restored/visible before masking');
    await checkbox.uncheck();
    await page.waitForFunction(({cid})=>{
      const e=document.querySelector('[data-testid="'+cid+'"]');
      try{const d=JSON.parse(e?.dataset.thermoDirectTargets||'null');return d&&!d.layers.includes('apparatus')&&!d.handles.some(h=>h.id==='pin-volume');}
      catch{return false;}
    },{cid},{timeout:7000});
    const masked=await targets(page,offline);
    must(!masked.layers.includes('apparatus')&&!masked.handles.some(q=>q.id==='pin-volume'),
      host+' hidden apparatus still exposes pin-volume direct target',masked);
    const maskedHash=await cv.evaluate(el=>createHashForCanvas(el));
    const oldHandleLocal=postTouchHandle.screen,hiddenPagePoint=await pagePoint(cv,oldHandleLocal,restoredCameraBeforeLayer);
    const hiddenRect=await cv.boundingBox();hiddenRect.testid=cid;
    await saveEvidence(page,cv,host,'apparatus-hidden-before-noop');
    const hiddenBefore=physical(await state(page,offline));
    const hiddenTouch=await nativeTouchTap(context,page,hiddenRect,hiddenPagePoint,host+' hidden-layer no-op');
    await page.waitForTimeout(120);
    const hiddenAfter=await state(page,offline),hiddenAfterPhysical=physical(hiddenAfter);
    must(JSON.stringify(hiddenAfterPhysical)===JSON.stringify(hiddenBefore),host+' touch at a hidden apparatus marker changed physical state',{
      before:hiddenBefore,after:hiddenAfter});
    must(hiddenAfter.pinVolumeL===current.pinVolumeL,host+' hidden apparatus touch changed pin volume',{before:current.pinVolumeL,after:hiddenAfter.pinVolumeL});
    const hiddenCameraAfter=await viewport(page,offline);
    must(JSON.stringify(hiddenCameraAfter)===JSON.stringify(restoredCameraBeforeLayer),
      host+' zero-motion hidden tap changed the camera',{before:restoredCameraBeforeLayer,after:hiddenCameraAfter});
    await checkbox.check();
    await page.waitForFunction(({cid})=>{
      const e=document.querySelector('[data-testid="'+cid+'"]');
      try{const d=JSON.parse(e?.dataset.thermoDirectTargets||'null');return d&&d.layers.includes('apparatus')&&d.handles.some(h=>h.id==='pin-volume');}
      catch{return false;}
    },{cid},{timeout:7000});
    const restored=await targets(page,offline);
    must(restored.layers.includes('apparatus')&&restored.handles.some(q=>q.id==='pin-volume'),
      host+' apparatus layer restore did not return the model-local input',restored);
    const restoredPhysical=physical(await state(page,offline));
    must(JSON.stringify(restoredPhysical)===JSON.stringify(hiddenBefore),
      host+' restoring a display layer changed physical state',{before:hiddenBefore,after:restoredPhysical});
    const restoredHash=await cv.evaluate(el=>createHashForCanvas(el));
    must(maskedHash!==restoredHash,host+' hiding/restoring apparatus did not change rendered canvas');
    out.hiddenLayerNoOp={status:'PASS',layerId:'apparatus',hiddenLayers:masked.layers,hiddenHandles:masked.handles.map(q=>q.id),
      hiddenTap:hiddenTouch,unchangedParameters:{pinVolumeL:hiddenAfter.pinVolumeL},
      unchangedPhysics:{pressureKPa:hiddenAfter.pressureKPa,volumeL:hiddenAfter.volumeL,temperatureK:hiddenAfter.temperatureK,outerTime:hiddenAfter.outerTime},
      cameraUnchanged:true,restoredHandle:restored.handles.find(q=>q.id==='pin-volume'),canvasBackingSha256:{hidden:maskedHash,restored:restoredHash}};
    await saveEvidence(page,cv,host,'apparatus-restored');
    out.errors=setup.errors;
    out.status=(out.camera.status==='PASS'||(offline&&out.camera.status==='NOT_SUPPORTED'))&&out.directTouch.status==='PASS'&&out.hiddenLayerNoOp.status==='PASS'&&
      !setup.errors.page.length&&!setup.errors.external.length?'PASS_SCOPED':'HOLD';
    if(out.status!=='PASS_SCOPED')failures.push(host+' scoped gates incomplete: '+out.status);
  }catch(error){
    out.status='FAIL';
    out.error=String(error?.stack||error);
    out.errors=setup?.errors||out.errors;
    failures.push(host+': '+String(error?.message||error));
    if(setup?.page&&setup?.cv){
      try{await saveEvidence(setup.page,setup.cv,host,'failure-state');}catch{}
    }
  }finally{if(setup?.context)await setup.context.close();}
  return out;
}
function createHashForCanvas(el){
  const data=el.toDataURL('image/png');
  return data.slice(data.indexOf(',')+1);
}
async function main(){
  if(args['web-origin'])report.input.webOrigin=args['web-origin'].replace(/\/$/,'');
  else{site=await startDistServer();report.input.webOrigin=site.origin;}
  browser=await launchBrowser();
  await runHost(browser,'web',false,report.input.webOrigin);
  await runHost(browser,'file',true,report.input.webOrigin);
}
try{await main();}
catch(error){failures.push('runner: '+String(error?.stack||error));report.runnerError=String(error?.stack||error);}
finally{
  report.completedAt=new Date().toISOString();
  report.status=failures.length?'HOLD':'PASS_SCOPED_WITH_FILE_CAMERA_LIMITATION';
  report.failures=failures;
  const reportPath=path.join(OUT,'report.json');
  fs.writeFileSync(reportPath,JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,report:reportPath,hosts:Object.fromEntries(Object.entries(report.hosts).map(([k,v])=>[k,{status:v.status,camera:v.camera?.status,directTouch:v.directTouch?.status,hiddenLayerNoOp:v.hiddenLayerNoOp?.status}]))},null,2));
  if(browser)await browser.close();
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(failures.length)process.exitCode=1;
}
