#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// Retry only the W02 file pointercancel negative control. Pinch and camera reset
// already passed at R292 and are deliberately not rerun. The 18px movement is
// capture setup only, not a new pan-acceptance claim.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(ROOT,'apps/web/dist');
const MODEL='wave-2d-ripple-fdtd';
const PRESET='fdtd-refraction-snell';
const CANVAS='sf-canvas';
const VIEWPORT={width:1440,height:900};
const CONTACT_ID=801; // CDP ID only; the DOM pointer ID is observed independently.
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-file-cancel-only');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT_PIN='755b9ad5357cf1eef33ac1bb2c37930f42aa6364'; // exact R293 product
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const R293_WEB_PRODUCT_BLOBS=[["simulations/wave-2d-ripple-fdtd/diagram.ts","011d912b31c36c3e291675483c094631fe87aa08"],["simulations/wave-2d-ripple-fdtd/engine.ts","249281de6a20c9126877c1688bfbcd80c23ab7bb"],["simulations/wave-2d-ripple-fdtd/plugin.ts","e66ddf0ea920f5cea4fb97fd1938325ee2ac5218"],["simulations/wave-2d-ripple-fdtd/presets.ts","87b6a694cb87f231f85840c55d1087746b991bca"],["apps/web/src/components/SimulationStage.tsx","f1f7df16aabd1a8d5e8d9f0312f275704ad9a815"],["apps/web/src/App.tsx","474fb402dd40d8d87cb23c1f59dbfb0173e62480"],["apps/web/src/index.css","a50d601152c5f906aef2a2725f907eb4f9eb9ac1"],["packages/sim-sdk/src/controlHandles.ts","27fb029fe8df212b028ec4f9c239353bfa63d46b"]];
const SHA=b=>createHash('sha256').update(b).digest('hex');
const report={
  schema:'physforge.dot-direct.w02-file-cancel-only.v1',
  scope:'Disconnected file-only actual trusted background pointercancel on authored fdtd-refraction-snell at t=0, 1440x900. One 18 CSS px movement establishes native capture; no pinch/reset, receiver, scalar edit, presentation, pan/wheel acceptance replay, or product/shared UI changes.',
  model:MODEL,preset:PRESET,host:'disconnected file:// only',viewport:VIEWPORT,
  sourceCommit:SOURCE,productSource:PRODUCT,requestedProduct:PRODUCT,r293ProductContentBase:PRODUCT_PIN,build:null,
  priorEvidence:{receipt:'R292 run 48111549933 / artifact 16190319989',
    pinch:'PASS_SCOPED_WEB_PINCH',cameraOnlyReset:'PASS_SCOPED_WEB_CAMERA_ONLY_RESET',
    cancellation:'HOLD: single touch did not emit gotpointercapture after only tiny movement; no product defect claimed.',
    retry:'File-only cancellation; earlier file pinch and camera reset are not replayed.'},
  gates:{filePointerCancel:{status:'HOLD',reason:'not run'}},
  screenshots:[],errors:{page:[],console:[],external:[],http:[]},network:[],completedAt:null
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,site=null;

const by=(page,id)=>page.getByTestId(id);
function close(a,b,tol,label){
  assert.ok(Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=tol,
    label+': '+JSON.stringify({actual:a,expected:b,tolerance:tol}));
}
function viewSignature(v){
  assert.ok(v&&Number.isFinite(Number(v.scale))&&Number(v.scale)>0,'Actual W02 camera view has finite positive scale');
  return {width:Number(v.width),height:Number(v.height),scale:Number(v.scale),offsetX:Number(v.offsetX||0),offsetY:Number(v.offsetY||0)};
}
function assertViewEqual(actual,expected,label,tol=1e-5){
  const a=viewSignature(actual),e=viewSignature(expected);
  close(a.width,e.width,1e-8,label+' viewport width');close(a.height,e.height,1e-8,label+' viewport height');
  close(a.scale,e.scale,tol,label+' camera scale');close(a.offsetX,e.offsetX,1e-3,label+' camera x offset');
  close(a.offsetY,e.offsetY,1e-3,label+' camera y offset');
}
function assertRefractionT0(r,label){
  assert.ok(r,label+' actual W02 rendered state exists');
  assert.equal(r.mode,'refraction-prism',label+' exact authored refraction stock mode');
  assert.equal(r.refractiveIndexN,1.75,label+' retains authored refractive index; no edit performed');
  assert.equal(r.fieldTime,0,label+' remains at physical field time t=0');
  assert.equal(r.stepsRun,0,label+' has not executed an FDTD solver step');
  assert.equal(r.screenAverageSamples,0,label+' has no receiver-window samples');
  assert.equal(r.centerScreenIntensity,undefined,label+' does not invent a receiver measurement');
}
function physicalSnapshot(r){
  // The camera is separately published as rippleView. Preserve every rendered
  // model/engine field, not merely the handful of known input keys.
  return JSON.parse(JSON.stringify(r));
}
async function read(page){
  return by(page,CANVAS).evaluate(el=>{
    const rendered=JSON.parse(el.dataset.rippleRendered||'null');
    const view=JSON.parse(el.dataset.rippleView||'null');
    const rect=el.getBoundingClientRect();
    return {rendered,view,rect:{x:rect.x,y:rect.y,left:rect.left,top:rect.top,right:rect.right,bottom:rect.bottom,width:rect.width,height:rect.height},
      buffer:{width:el.width,height:el.height,cssWidth:el.clientWidth,cssHeight:el.clientHeight},
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}};
  });
}
async function installTrace(page){
  await page.addInitScript(()=>{
    window.__w02CancelRetryTrace={pointer:[],dblclick:[]};
    const getCanvas=()=>document.querySelector('[data-testid="sf-canvas"]');
    const record=type=>e=>{
      const canvas=getCanvas();
      let captured=false;
      try{captured=!!(canvas&&e.pointerId!==undefined&&canvas.hasPointerCapture(e.pointerId));}catch{}
      window.__w02CancelRetryTrace.pointer.push({
        type,isTrusted:e.isTrusted,pointerType:e.pointerType||null,pointerId:e.pointerId??null,
        targetCanvas:e.target===canvas,
        insideCanvas:e.target===canvas||!!(e.target instanceof Element&&e.target.closest?.('[data-testid="sf-canvas"]')===canvas),
        captured,clientX:e.clientX??null,clientY:e.clientY??null,time:performance.now()
      });
    };
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'])
      document.addEventListener(type,record(type),true);
    document.addEventListener('dblclick',e=>{
      const canvas=getCanvas();
      window.__w02CancelRetryTrace.pointer.push({type:'dblclick',isTrusted:e.isTrusted,
        targetCanvas:e.target===canvas,clientX:e.clientX,clientY:e.clientY,time:performance.now()});
    },true);
  });
}
async function getTrace(page){
  return page.evaluate(()=>JSON.parse(JSON.stringify(window.__w02CancelRetryTrace||{pointer:[] })));
}
async function capture(page,label){
  const file=path.join(OUT,label+'.png'),bytes=await page.screenshot({path:file,fullPage:false,animations:'disabled'});
  const item={label,file,bytes:bytes.length,sha256:SHA(bytes),pngPixels:{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)},
    viewport:page.viewportSize()};
  report.screenshots.push(item);return item;
}
async function canvasHit(page,point){
  return page.evaluate(({x,y})=>{
    const canvas=document.querySelector('[data-testid="sf-canvas"]'),target=document.elementFromPoint(x,y);
    return {point:{x,y},exactCanvas:target===canvas,targetTag:target?.tagName||null,
      targetTestId:target instanceof HTMLElement?target.dataset.testid||null:null,
      cursor:canvas?getComputedStyle(canvas).cursor:null};
  },point);
}
async function findPinchPair(page,sample){
  const {rect}=sample,startHalf=42,endHalf=55;
  const centers=[[.50,.47],[.48,.50],[.54,.45],[.45,.45],[.52,.56],[.58,.50]];
  for(const [fx,fy] of centers){
    const center={x:rect.x+rect.width*fx,y:rect.y+rect.height*fy};
    const start=[{x:center.x-startHalf,y:center.y,id:CONTACT_IDS[0]},
      {x:center.x+startHalf,y:center.y,id:CONTACT_IDS[1]}];
    const end=[{x:center.x-endHalf,y:center.y,id:CONTACT_IDS[0]},
      {x:center.x+endHalf,y:center.y,id:CONTACT_IDS[1]}];
    const hits=[];
    for(const point of [...start,...end])hits.push(await canvasHit(page,point));
    if(hits.every(h=>h.exactCanvas))return {center,start,end,hits,
      startDistance:2*startHalf,endDistance:2*endHalf,expectedScaleRatio:endHalf/startHalf};
  }
  throw new Error('No safe two-contact route hit-tests the actual W02 canvas at every start/end point');
}
async function findBackgroundPoint(page,sample){
  const {rect}=sample;
  for(const [fx,fy] of [[.52,.49],[.44,.48],[.58,.53],[.50,.60],[.40,.40],[.62,.42]]){
    const point={x:rect.x+rect.width*fx,y:rect.y+rect.height*fy},hit=await canvasHit(page,point);
    if(hit.exactCanvas)return {...point,hit};
  }
  throw new Error('No safe background point hit-tests the actual W02 canvas');
}
async function dispatchTouch(cdp,type,points){
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:(points||[]).map(p=>({
    x:Math.round(p.x),y:Math.round(p.y),id:p.id,radiusX:4,radiusY:4,force:.72,rotationAngle:0
  }))});
}
function nearPointerEvent(events,type,point,usedIds=[]){
  return events.find(e=>e.type===type&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&
    !usedIds.includes(e.pointerId)&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&
    Math.hypot(e.clientX-point.x,e.clientY-point.y)<=3);
}
async function waitPointerDown(page,point,usedIds=[],timeout=4000){
  await page.waitForFunction(({point,usedIds})=>{
    const events=window.__w02CancelRetryTrace?.pointer||[];
    return events.some(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&
      !usedIds.includes(e.pointerId)&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&
      Math.hypot(e.clientX-point.x,e.clientY-point.y)<=3);
  },{point,usedIds},{timeout});
  const events=(await getTrace(page)).pointer;
  const event=nearPointerEvent(events,'pointerdown',point,usedIds);
  assert.ok(event,'A trusted actual DOM touch pointerdown is observed at the intended W02 canvas point');
  return event;
}
async function enableTouch(context,page){
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const info=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,
    hasTouchEvent:'ontouchstart'in window,pointerCoarse:matchMedia('(pointer: coarse)').matches}));
  assert.ok(info.maxTouchPoints>=2,'Browser exposes two-touch capability');
  return {cdp,info};
}
async function openW02Page(browser,fixture,label){
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,serviceWorkers:'block',offline:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors={page:[],console:[],external:[],http:[]};
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.external.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)errors.http.push({status:r.status(),url:r.url()});});
  await context.route('**/*',route=>{let u;try{u=new URL(route.request().url());}catch{return route.continue();}if(/^https?:$/.test(u.protocol)){errors.external.push(u.href);return route.abort();}return route.continue();});
  await installTrace(page);
  await page.goto(pathToFileURL(fixture).href,{waitUntil:'domcontentloaded',timeout:30000});
  assert.match(page.url(),/^file:/,'actual disconnected file origin');
  await by(page,'singlefile-shell').waitFor({state:'visible'});
  await by(page,CANVAS).waitFor({state:'visible',timeout:12000});
  await page.waitForFunction(()=>{
    let r=null;try{r=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.rippleRendered||'null');}catch{}
    return r?.mode==='refraction-prism'&&r.refractiveIndexN===1.75&&r.fieldTime===0&&r.stepsRun===0&&r.screenAverageSamples===0;
  },undefined,{timeout:15000});
  const sample=await read(page);assertRefractionT0(sample.rendered,label+' exact authored stock');
  assert.equal(sample.viewport.width,VIEWPORT.width);assert.equal(sample.viewport.height,VIEWPORT.height);
  return {context,page,errors,sample,label};
}
function verifyNoRuntimeErrors(host){
  assert.deepEqual(host.errors,{page:[],console:[],external:[],http:[]},
    host.label+' has no browser, console, external-network or HTTP errors');
}
function verifyBuild(){
  const prov=path.join(DIST,'t02-build-provenance.json'),index=path.join(DIST,'index.html');
  if(!fs.existsSync(prov)||!fs.existsSync(index))return {status:'HOLD',reason:'missing exact Web build provenance'};
  const p=JSON.parse(fs.readFileSync(prov,'utf8')),indexSha=SHA(fs.readFileSync(index));
  const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{
    const f=path.join(d,e.name),rel=path.relative(DIST,f);
    return e.isDirectory()?walk(f):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(f))]];
  });
  const distSha=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:p.source===PRODUCT&&p.indexSha256===indexSha&&p.distSha256===distSha?'VERIFIED':'MISMATCH',
    provenance:p,actualIndexSha256:indexSha,actualDistSha256:distSha};
}
async function runCancelRetry(origin){
  const gate={status:'HOLD'};let host=null,cdp=null,active=false;
  try{
    host=await openW02Page(browser,origin,'W02 disconnected cancellation');
    const touch=await enableTouch(host.context,host.page);cdp=touch.cdp;
    const original=host.sample,physical=physicalSnapshot(original.rendered),rect=original.rect;
    const candidates=[[.88,.18],[.90,.78],[.84,.28],[.92,.38],[.80,.84],[.76,.14]];
    let route=null;
    for(const [fx,fy] of candidates){
      const start={x:rect.x+rect.width*fx,y:rect.y+rect.height*fy},end={x:start.x+18,y:start.y};
      if(end.x>=rect.right-2||end.y>=rect.bottom-2)continue;
      const startHit=await canvasHit(host.page,start),endHit=await canvasHit(host.page,end);
      if(startHit.exactCanvas&&endHit.exactCanvas){
        route={start,end,startHit,endHit,requiredMovementPx:18,
          reason:'far-side measured canvas margin; exact-hit-tested at both endpoints on authored t=0 stock'};
        break;
      }
    }
    assert.ok(route,'A safe background route with both endpoints on actual W02 canvas is available');
    gate.touchEnvironment=touch.info;gate.route=route;
    gate.before={view:viewSignature(original.view),rendered:physical,rect:original.rect,buffer:original.buffer,
      screenshot:await capture(host.page,'w02-file-cancel-only-before')};

    await dispatchTouch(cdp,'touchStart',[{...route.start,id:CONTACT_ID}]);active=true;
    const down=await waitPointerDown(host.page,route.start,[]);
    assert.ok(down,'Trusted actual touch pointerdown is observed on W02 canvas');
    const domId=down.pointerId;
    assert.ok(Math.hypot(down.clientX-route.start.x,down.clientY-route.start.y)<=3,
      'Observed DOM pointerdown matches its trusted client coordinate');
    const atDown=await read(host.page);
    assert.deepEqual(physicalSnapshot(atDown.rendered),physical,'Touchdown alone leaves physical state unchanged');
    const cameraAtDown=viewSignature(atDown.view);

    // One actual 18 CSS-pixel movement crosses browser tap/slop thresholds.
    // It exists only to establish the native camera/capture path, not to claim
    // a standalone pan acceptance result.
    await dispatchTouch(cdp,'touchMove',[{...route.end,id:CONTACT_ID}]);
    await host.page.waitForFunction(({id,p})=>(window.__w02CancelRetryTrace?.pointer||[]).some(e=>
      e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&e.pointerId===id&&
      Math.hypot(e.clientX-p.x,e.clientY-p.y)<=3),{id:domId,p:route.end},{timeout:7000});
    let events=(await getTrace(host.page)).pointer;
    const move=events.find(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&
      e.pointerId===domId&&Math.hypot(e.clientX-route.end.x,e.clientY-route.end.y)<=3);
    assert.ok(move,'Trusted actual touch pointermove reaches hit-tested end coordinate');
    const movedPx=Math.hypot(move.clientX-down.clientX,move.clientY-down.clientY);
    assert.ok(movedPx>=15,'Actual movement clearly exceeds browser threshold',{movedPx,required:18});
    await host.page.waitForFunction(id=>(window.__w02CancelRetryTrace?.pointer||[]).some(e=>
      e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&e.pointerId===id),
      domId,{timeout:5000});
    events=(await getTrace(host.page)).pointer;
    const got=events.filter(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&
      e.targetCanvas&&e.pointerId===domId);
    const liveBefore=await by(host.page,CANVAS).evaluate((el,id)=>el.hasPointerCapture(id),domId);
    assert.ok(got.length>0&&liveBefore,'After threshold-crossing movement, actual canvas owns pointer capture',
      {got,liveBefore,down,move});
    const moved=await read(host.page);
    assert.deepEqual(physicalSnapshot(moved.rendered),physical,'Threshold movement changes camera only; physics is unchanged');
    const cameraAtCancel=viewSignature(moved.view);
    const cameraDelta=Math.hypot(cameraAtCancel.offsetX-cameraAtDown.offsetX,cameraAtCancel.offsetY-cameraAtDown.offsetY);
    assert.ok(cameraDelta>1,'Camera baseline is snapshotted after measurable pre-cancel movement',
      {cameraAtDown,cameraAtCancel,cameraDelta});
    const touchMovesAtCancel=events.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&
      e.pointerId===domId).length;
    gate.preCancel={cdpContactId:CONTACT_ID,domPointerId:domId,idsLearnedIndependently:true,
      pointerDown:down,pointerMove:move,movedCssPixels:movedPx,requiredMovementCssPixels:18,
      cameraAtDown,cameraAfterDeliberateMovement:cameraAtCancel,cameraDelta,gotpointercapture:got,
      livePointerCapture:liveBefore,physicalStateUnchanged:true,
      screenshot:await capture(host.page,'w02-file-cancel-only-after-movement')};

    await dispatchTouch(cdp,'touchCancel',[]);active=false;
    await host.page.waitForFunction(id=>(window.__w02CancelRetryTrace?.pointer||[]).some(e=>
      e.type==='pointercancel'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&e.pointerId===id),
      domId,{timeout:7000});
    await host.page.waitForTimeout(140);
    // An independent genuine, no-button hover asks the stage to consume no new drag.
    await host.page.mouse.move(route.start.x,route.start.y);
    await host.page.waitForTimeout(160);
    const afterTrace=await getTrace(host.page);
    const cancel=afterTrace.pointer.find(e=>e.type==='pointercancel'&&e.isTrusted&&e.pointerType==='touch'&&
      e.targetCanvas&&e.pointerId===domId);
    assert.ok(cancel,'CDP touchCancel produces actual trusted DOM pointercancel on W02 canvas');
    const lost=afterTrace.pointer.find(e=>e.type==='lostpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&
      e.pointerId===domId&&e.time>=cancel.time)||null;
    const postCancelMoves=afterTrace.pointer.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&
      e.pointerId===domId&&e.time>cancel.time);
    const pointerUpsAfterCancel=afterTrace.pointer.filter(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&
      e.pointerId===domId&&e.time>=cancel.time);
    const after=await read(host.page);
    assert.deepEqual(physicalSnapshot(after.rendered),physical,'Cancellation preserves all rendered physical fields');
    assertViewEqual(after.view,cameraAtCancel,'Pointercancel leaves camera unchanged from post-movement baseline');
    assert.equal(postCancelMoves.length,0,'No trusted touch pointermove follows actual pointercancel');
    assert.equal(pointerUpsAfterCancel.length,0,'Cancelled touch is not incorrectly delivered as pointerup');
    assert.ok(lost,'Cancellation emits separate trusted lostpointercapture for actual DOM ID');
    const liveAfter=await by(host.page,CANVAS).evaluate((el,id)=>el.hasPointerCapture(id),domId);
    assert.equal(liveAfter,false,'Canvas releases actual canceled DOM pointer');
    const allMoves=afterTrace.pointer.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&
      e.pointerId===domId);
    assert.equal(allMoves.length,touchMovesAtCancel,'No latent movement appears after cancellation snapshot');
    gate.status='PASS_SCOPED_FILE_POINTERCANCEL_NO_LATENT_MOTION';
    gate.result={cancel,dispatch:{source:'CDP Input.dispatchTouchEvent touchCancel',contactId:CONTACT_ID},
      separateLostCapture:lost,captureBeforeCancel:{got,liveBefore:liveBefore},cameraAtCancel,
      cameraAfterCancel:viewSignature(after.view),postCancelMoves,pointerUpsAfterCancel,liveCaptureAfterCancel:liveAfter,
      trustedTouchMoveCountAtCancel:touchMovesAtCancel,noMovementBetweenCancelAndSnapshot:true,
      physicalStateUnchanged:true,screenshot:await capture(host.page,'w02-file-cancel-only-after-cancel')};
  }catch(e){
    gate.status='HOLD';gate.error=String(e?.stack||e);
    if(host){gate.trace=await getTrace(host.page).catch(()=>null);gate.after=await read(host.page).catch(()=>null);}
  }finally{
    if(active&&cdp)await dispatchTouch(cdp,'touchCancel',[]).catch(()=>{});
    if(cdp)await cdp.detach().catch(()=>{});
    if(host)await host.context.close().catch(()=>{});
  }
  if(host){gate.errorsByType=host.errors;try{verifyNoRuntimeErrors(host);}catch(e){
    gate.runtimeError=String(e?.message||e);if(gate.status.startsWith('PASS'))gate.status='HOLD_RUNTIME_ERRORS';}}
  report.gates.filePointerCancel=gate;
}
async function main(){
  assert.match(SOURCE,/^[0-9a-f]{40}$/i,'exact full source SHA');
  assert.equal(PRODUCT,SOURCE,'fixture product must identify exact integrated checkout');
  const fixtureArg=process.argv.find(a=>a.startsWith('--offline-html='));
  assert.ok(fixtureArg,'provide --offline-html= exact W02 refraction export built from this source');
  const fixture=path.resolve(fixtureArg.slice('--offline-html='.length));assert.ok(fs.existsSync(fixture),'exact offline fixture exists');
  const data=fs.readFileSync(fixture);
  report.offlineHtml={path:fixture,bytes:data.length,sha256:SHA(data),requiredPreset:PRESET,provenance:'Caller must prove this fixture was exported from SOURCE in the isolated runner; script hashes fixture but cannot establish its provenance.'};
  const pinned=[...R293_WEB_PRODUCT_BLOBS.filter(([p])=>p.startsWith('simulations/')),['apps/singlefile-exporter/src/SingleFileApp.tsx','0ceaefbfe33130be610f6574268c6e17f42bf036']];
  report.fileDependencyPins=pinned.map(([p,expected])=>({path:p,expected,actual:execFileSync('git',['rev-parse','HEAD:'+p],{cwd:ROOT,encoding:'utf8'}).trim()}));
  for(const p of report.fileDependencyPins)assert.equal(p.actual,p.expected,'pinned file product differs: '+p.path);
  browser=await launchBrowser();report.browser=browser.version();await runCancelRetry(fixture);
  report.overall=report.gates.filePointerCancel.status==='PASS_SCOPED_FILE_POINTERCANCEL_NO_LATENT_MOTION'?'PASS_SCOPED_FILE_POINTERCANCEL_NO_LATENT_MOTION':'HOLD';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);process.exitCode=1;}
finally{
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
    filePointerCancel:report.gates.filePointerCancel.status,
    screenshots:report.screenshots,errors:report.errors,network:report.network,fatal:report.fatal,report:file},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.overall!=='PASS_SCOPED_FILE_POINTERCANCEL_NO_LATENT_MOTION')process.exitCode=1;
}
