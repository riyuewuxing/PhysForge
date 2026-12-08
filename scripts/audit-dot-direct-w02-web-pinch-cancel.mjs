#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02 Web-only camera delta. Reuses previously verified Web pan/wheel and
// tests only two-contact pinch, an independent camera-only dblclick reset, and
// one actual pointercancel/no-latent-motion negative control. No solver run.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(ROOT,'apps/web/dist');
const MODEL='wave-2d-ripple-fdtd';
const PRESET='fdtd-refraction-snell';
const CANVAS='simulation-canvas';
const VIEWPORT={width:1440,height:900};
const CONTACT_IDS=[701,702]; // CDP contact IDs only; DOM pointer IDs are observed separately.
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-web-pinch-cancel');
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const report={
  schema:'physforge.dot-direct.w02-web-pinch-cancel.v1',
  scope:'W02 exact authored fdtd-refraction-snell Web stock at t=0, 1440x900. Only trusted two-contact background pinch, independent camera-only double-click reset, and a separate trusted pointercancel/no-latent-motion negative control. No pan/wheel replay, direct scalar/geometry edits, receiver run, file://, presentation matrix, or product/shared UI changes.',
  model:MODEL,preset:PRESET,host:'public Web only',viewport:VIEWPORT,
  sourceCommit:SOURCE,productSource:PRODUCT,build:null,
  reusedEvidence:[
    'W02 Web background pan and anchored wheel were previously verified on refraction; this audit deliberately does not repeat them.',
    'W02 disconnected file camera pan/wheel/pinch/reset were previously verified; no file-origin route is repeated.'
  ],
  physicalBaseline:null,
  gates:{
    webPinch:{status:'HOLD',reason:'not run'},
    webCameraReset:{status:'HOLD',reason:'not run'},
    webPointerCancel:{status:'HOLD',reason:'not run'}
  },
  screenshots:[],errors:[],network:[],completedAt:null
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
    window.__w02PinchCancelTrace={pointer:[],dblclick:[]};
    const getCanvas=()=>document.querySelector('[data-testid="simulation-canvas"]');
    const record=type=>e=>{
      const canvas=getCanvas();
      let captured=false;
      try{captured=!!(canvas&&e.pointerId!==undefined&&canvas.hasPointerCapture(e.pointerId));}catch{}
      window.__w02PinchCancelTrace.pointer.push({
        type,isTrusted:e.isTrusted,pointerType:e.pointerType||null,pointerId:e.pointerId??null,
        targetCanvas:e.target===canvas,
        insideCanvas:e.target===canvas||!!(e.target instanceof Element&&e.target.closest?.('[data-testid="simulation-canvas"]')===canvas),
        captured,clientX:e.clientX??null,clientY:e.clientY??null,time:performance.now()
      });
    };
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'])
      document.addEventListener(type,record(type),true);
    document.addEventListener('dblclick',e=>{
      const canvas=getCanvas();
      window.__w02PinchCancelTrace.pointer.push({type:'dblclick',isTrusted:e.isTrusted,
        targetCanvas:e.target===canvas,clientX:e.clientX,clientY:e.clientY,time:performance.now()});
    },true);
  });
}
async function getTrace(page){
  return page.evaluate(()=>JSON.parse(JSON.stringify(window.__w02PinchCancelTrace||{pointer:[] })));
}
async function capture(page,label){
  const file=path.join(OUT,label+'.png'),bytes=await page.screenshot({path:file,fullPage:false,animations:'disabled'});
  const item={label,file,bytes:bytes.length,sha256:SHA(bytes),pngPixels:{width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)},
    viewport:page.viewportSize()};
  report.screenshots.push(item);return item;
}
async function canvasHit(page,point){
  return page.evaluate(({x,y})=>{
    const canvas=document.querySelector('[data-testid="simulation-canvas"]'),target=document.elementFromPoint(x,y);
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
    const events=window.__w02PinchCancelTrace?.pointer||[];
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
async function openW02Page(browser,origin,label){
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,
    serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors={page:[],console:[],external:[],http:[]};
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/i.test(r.url())&&new URL(r.url()).origin!==origin)errors.external.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)errors.http.push({status:r.status(),url:r.url()});});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(origin).origin){errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  await installTrace(page);
  await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
  await by(page,CANVAS).waitFor({state:'visible',timeout:12000});
  await by(page,'preset-select').selectOption(PRESET);
  await page.waitForFunction(()=>{
    const c=document.querySelector('[data-testid="simulation-canvas"]');
    let r=null;try{r=JSON.parse(c?.dataset.rippleRendered||'null');}catch{}
    return r?.mode==='refraction-prism'&&r.refractiveIndexN===1.75&&r.fieldTime===0&&
      r.stepsRun===0&&r.screenAverageSamples===0;
  },undefined,{timeout:15000});
  const sample=await read(page);assertRefractionT0(sample.rendered,label+' exact authored stock');
  assert.equal(sample.viewport.width,VIEWPORT.width,label+' exact scoped viewport width');
  assert.equal(sample.viewport.height,VIEWPORT.height,label+' exact scoped viewport height');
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
async function runPinchAndReset(origin){
  const gate={pinch:{status:'HOLD'},reset:{status:'HOLD'},errors:null};
  let host,cdp,contactsActive=false;
  try{
    host=await openW02Page(browser,origin,'W02 Web pinch/reset');
    const touch=await enableTouch(host.context,host.page);cdp=touch.cdp;
    const before=host.sample,physical=physicalSnapshot(before.rendered);
    report.physicalBaseline={mode:before.rendered.mode,refractiveIndexN:before.rendered.refractiveIndexN,
      fieldTime:before.rendered.fieldTime,stepsRun:before.rendered.stepsRun,screenAverageSamples:before.rendered.screenAverageSamples,
      viewport:before.viewport,view:viewSignature(before.view),renderedSha256:SHA(Buffer.from(JSON.stringify(physical)))};
    gate.touchEnvironment=touch.info;
    gate.before={view:viewSignature(before.view),rendered:physical,rect:before.rect,buffer:before.buffer,
      screenshot:await capture(host.page,'w02-web-pinch-before')};
    const pair=await findPinchPair(host.page,before);
    gate.pinchesStartEnd=pair;
    const startA={...pair.start[0]},startB={...pair.start[1]};
    let currentA={...startA},currentB={...startB};
    const domPointerIds=[];
    let events=(await getTrace(host.page)).pointer;
    await dispatchTouch(cdp,'touchStart',[{...currentA}]);contactsActive=true;
    await host.page.waitForTimeout(80);
    let downA=nearPointerEvent((await getTrace(host.page)).pointer,'pointerdown',currentA,[]);
    let fallbackNudge=null;
    if(!downA){
      fallbackNudge={...currentA,x:currentA.x+1};
      assert.ok((await canvasHit(host.page,fallbackNudge)).exactCanvas,'First-contact capture nudge stays on actual canvas');
      await dispatchTouch(cdp,'touchMove',[fallbackNudge]);currentA=fallbackNudge;
      await host.page.waitForTimeout(80);
      downA=nearPointerEvent((await getTrace(host.page)).pointer,'pointerdown',currentA,[]);
    }
    assert.ok(downA,'First trusted DOM pointerdown is tied to the actual first CDP touch coordinates');
    domPointerIds.push(downA.pointerId);
    assert.ok(Math.hypot(downA.clientX-currentA.x,downA.clientY-currentA.y)<=3,'First DOM pointerdown matches actual client coordinates');
    await dispatchTouch(cdp,'touchStart',[currentA,currentB]);
    await host.page.waitForTimeout(80);
    let downB=nearPointerEvent((await getTrace(host.page)).pointer,'pointerdown',currentB,domPointerIds);
    let secondNudge=null;
    if(!downB){
      secondNudge={...currentB,x:currentB.x+1};
      assert.ok((await canvasHit(host.page,secondNudge)).exactCanvas,'Second-contact capture nudge stays on actual canvas');
      await dispatchTouch(cdp,'touchMove',[currentA,secondNudge]);currentB=secondNudge;
      await host.page.waitForTimeout(80);
      downB=nearPointerEvent((await getTrace(host.page)).pointer,'pointerdown',currentB,domPointerIds);
    }
    assert.ok(downB,'Second distinct trusted DOM pointerdown is tied to the second actual CDP touch coordinates');
    assert.ok(Math.hypot(downB.clientX-currentB.x,downB.clientY-currentB.y)<=3,'Second DOM pointerdown matches actual client coordinates');
    domPointerIds.push(downB.pointerId);
    assert.equal(new Set(domPointerIds).size,2,'Two actual touch contacts create two distinct DOM pointer IDs');
    gate.nativeContactToDom=[{cdpContactId:CONTACT_IDS[0],domPointerId:domPointerIds[0],down:downA},
      {cdpContactId:CONTACT_IDS[1],domPointerId:domPointerIds[1],down:downB}];
    // Do not equate CDP contact IDs with DOM pointer IDs. Capture is asserted
    // only after the first physical-equivalent contact movement below.
    const startSample=await read(host.page);assert.deepEqual(physicalSnapshot(startSample.rendered),physical,'Contact start changes no physical/rendered W02 state');
    gate.pinchStartView=viewSignature(startSample.view);
    const center={x:(currentA.x+currentB.x)/2,y:(currentA.y+currentB.y)/2};
    const dx=currentB.x-currentA.x,dy=currentB.y-currentA.y,dist=Math.hypot(dx,dy);
    assert.ok(dist>50,'Actual two-contact start span is distinct and measurable');
    const ux=dx/dist,uy=dy/dist,actualExpectedRatio=pair.endDistance/dist,targetHalf=dist*.5*actualExpectedRatio;
    const endA={x:center.x-ux*targetHalf,y:center.y-uy*targetHalf,id:CONTACT_IDS[0]};
    const endB={x:center.x+ux*targetHalf,y:center.y+uy*targetHalf,id:CONTACT_IDS[1]};
    const firstMoveA={x:center.x-ux*(dist*.5+1),y:center.y-uy*(dist*.5+1),id:CONTACT_IDS[0]};
    const firstMoveB={x:center.x+ux*(dist*.5+1),y:center.y+uy*(dist*.5+1),id:CONTACT_IDS[1]};
    for(const point of [firstMoveA,firstMoveB,endA,endB])
      assert.ok((await canvasHit(host.page,point)).exactCanvas,'Every pinch point remains on the exact W02 canvas');
    const moveEventsBefore=(await getTrace(host.page)).pointer.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch');
    await dispatchTouch(cdp,'touchMove',[firstMoveA,firstMoveB]);
    await host.page.waitForFunction(ids=>{
      const events=window.__w02PinchCancelTrace?.pointer||[];
      return ids.every(id=>events.some(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&e.pointerId===id));
    },domPointerIds,{timeout:5000});
    const afterFirstMoveTrace=await getTrace(host.page);
    const captureEvents=domPointerIds.map(id=>afterFirstMoveTrace.pointer.find(e=>e.type==='gotpointercapture'&&
      e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&e.pointerId===id)||null);
    await host.page.getByTestId(CANVAS).waitFor({state:'visible'});
    const liveCapture=await by(host.page,CANVAS).evaluate((el,ids)=>ids.map(id=>({domPointerId:id,captured:el.hasPointerCapture(id)})),domPointerIds);
    assert.ok(captureEvents.every(Boolean)&&liveCapture.every(x=>x.captured),
      'After first real two-contact movement, both distinct trusted DOM pointers have actual canvas pointer capture',
      {captureEvents,liveCapture});
    gate.captureAfterFirstRealMove={afterRealMove:true,captureEvents,liveCapture,
      pointerMoves:afterFirstMoveTrace.pointer.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&domPointerIds.includes(e.pointerId)),
      priorTouchMoveCount:moveEventsBefore.length};
    let lastView=viewSignature((await read(host.page)).view);
    for(let step=2;step<=7;step++){
      const f=step/7,pa={id:CONTACT_IDS[0],x:currentA.x+(endA.x-currentA.x)*f,y:currentA.y+(endA.y-currentA.y)*f},
        pb={id:CONTACT_IDS[1],x:currentB.x+(endB.x-currentB.x)*f,y:currentB.y+(endB.y-currentB.y)*f};
      await dispatchTouch(cdp,'touchMove',[pa,pb]);await host.page.waitForTimeout(45);
      const current=await read(host.page);assert.deepEqual(physicalSnapshot(current.rendered),physical,'Pinch motion is camera-only; model and engine state stay exact');
      lastView=viewSignature(current.view);
    }
    await host.page.waitForFunction(({id,scale})=>{
      let v=null;try{v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleView||'null');}catch{}
      return v&&Number(v.scale)>scale*1.08;
    },{id:CANVAS,scale:gate.pinchStartView.scale},{timeout:8000});
    const during=await read(host.page);assert.deepEqual(physicalSnapshot(during.rendered),physical,'Pinch preserves every rendered physical field');
    const measuredRatio=Number(during.view.scale)/gate.pinchStartView.scale;
    close(measuredRatio,actualExpectedRatio,.12,'W02 camera scale follows the actual two-contact separation ratio');
    assert.ok(measuredRatio>1.12,'Two real contacts produce measurable camera magnification');
    gate.pinch={status:'PINCH_METRICS_PASS_PENDING_RELEASE',touchEnvironment:touch.info,contactIdsAreSeparateFromDomPointerIds:true,
      nativeContactToDom:gate.nativeContactToDom,firstRealMovement:{firstMoveA,firstMoveB},
      captureAfterFirstRealMove:gate.captureAfterFirstRealMove,
      startView:gate.pinchStartView,endView:viewSignature(during.view),measuredScaleRatio:measuredRatio,
      expectedScaleRatio:actualExpectedRatio,physicalStateUnchanged:true,
      screenshot:await capture(host.page,'w02-web-pinch-after')};
    await dispatchTouch(cdp,'touchEnd',[]);contactsActive=false;await host.page.waitForTimeout(120);
    const afterEndTrace=await getTrace(host.page);
    const pointerUps=domPointerIds.map(id=>afterEndTrace.pointer.find(e=>e.type==='pointerup'&&e.isTrusted&&e.pointerType==='touch'&&
      e.targetCanvas&&e.pointerId===id)||null);
    const lost=domPointerIds.map(id=>afterEndTrace.pointer.find(e=>e.type==='lostpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&
      e.pointerId===id)||null);
    const liveAfterEnd=await by(host.page,CANVAS).evaluate((el,ids)=>ids.map(id=>({domPointerId:id,captured:el.hasPointerCapture(id)})),domPointerIds);
    assert.ok(pointerUps.every(Boolean)&&lost.every(Boolean)&&liveAfterEnd.every(x=>!x.captured),
      'Both captured DOM pointers release on actual touch end',{pointerUps,lost,liveAfterEnd});
    const afterEnd=await read(host.page);assert.deepEqual(physicalSnapshot(afterEnd.rendered),physical,'Touch release changes no physical state');
    gate.pinch.release={status:'PASS_SCOPED_BOTH_POINTERS_RELEASE',pointerUps,lost,liveAfterEnd};
    gate.pinch.status='PASS_SCOPED_WEB_PINCH';
    gate.pinch.screenshotAfterRelease=await capture(host.page,'w02-web-pinch-released');
    const resetPoint=await findBackgroundPoint(host.page,afterEnd);
    const resetBefore=viewSignature(afterEnd.view);
    await host.page.mouse.move(resetPoint.x,resetPoint.y);
    await host.page.mouse.dblclick(resetPoint.x,resetPoint.y,{delay:80});
    await host.page.waitForFunction(({id,v})=>{
      let x=null;try{x=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleView||'null');}catch{}
      return x&&Math.abs(Number(x.scale)-v.scale)<1e-5&&Math.abs(Number(x.offsetX||0)-v.offsetX)<1e-3&&
        Math.abs(Number(x.offsetY||0)-v.offsetY)<1e-3;
    },{id:CANVAS,v:viewSignature(before.view)},{timeout:10000});
    const resetAfter=await read(host.page);assert.deepEqual(physicalSnapshot(resetAfter.rendered),physical,'Double-click camera reset changes no W02 physical/model field');
    assertViewEqual(resetAfter.view,before.view,'Actual camera-only reset restores exact authored stock view');
    const resetEvents=(await getTrace(host.page)).pointer.filter(e=>e.type==='dblclick'&&e.isTrusted&&e.targetCanvas);
    assert.ok(resetEvents.length>0,'Camera reset came from trusted actual canvas double-click');
    gate.reset={status:'PASS_SCOPED_WEB_CAMERA_ONLY_RESET',point:resetPoint,cameraBeforeReset:resetBefore,
      authoredViewRestored:viewSignature(resetAfter.view),trustedDoubleClick:resetEvents,physicalStateUnchanged:true,
      screenshot:await capture(host.page,'w02-web-camera-reset')};
  }catch(e){
    gate.errors=String(e?.stack||e);
    if(gate.pinch.status!=='PASS_SCOPED_WEB_PINCH')gate.pinch={status:'HOLD',error:String(e?.message||e),
      trace:host?await getTrace(host.page).catch(()=>null):null};
    if(gate.reset.status!=='PASS_SCOPED_WEB_CAMERA_ONLY_RESET')gate.reset={status:'HOLD',error:String(e?.message||e)};
  }finally{
    if(contactsActive&&cdp)await dispatchTouch(cdp,'touchCancel',[]).catch(()=>{});
    if(cdp)await cdp.detach().catch(()=>{});
    if(host)await host.context.close().catch(()=>{});
  }
  if(host){gate.errorsByType=host.errors;try{verifyNoRuntimeErrors(host);}catch(e){gate.runtimeError=String(e?.message||e);
      if(gate.pinch.status.startsWith('PASS'))gate.pinch.status='HOLD_RUNTIME_ERRORS';
      if(gate.reset.status.startsWith('PASS'))gate.reset.status='HOLD_RUNTIME_ERRORS';}}
  report.gates.webPinch=gate.pinch;report.gates.webCameraReset=gate.reset;
}
async function runCancelNegativeControl(origin){
  const gate={status:'HOLD'};let host=null,cdp,active=false;
  try{
    host=await openW02Page(browser,origin,'W02 Web pointercancel negative control');
    const touch=await enableTouch(host.context,host.page);cdp=touch.cdp;
    const baseline=host.sample,physical=physicalSnapshot(baseline.rendered);
    const point=await findBackgroundPoint(host.page,baseline);
    gate.touchEnvironment=touch.info;gate.point=point;
    gate.before={view:viewSignature(baseline.view),rendered:physical,
      screenshot:await capture(host.page,'w02-web-cancel-before')};
    await dispatchTouch(cdp,'touchStart',[{...point,id:801}]);active=true;
    await host.page.waitForTimeout(80);
    let events=(await getTrace(host.page)).pointer;
    let down=nearPointerEvent(events,'pointerdown',point,[]);
    let nudge=null;
    if(!down){
      nudge={...point,x:point.x+1};
      assert.ok((await canvasHit(host.page,nudge)).exactCanvas,'Cancellation nudge remains on safe actual W02 canvas background');
      await dispatchTouch(cdp,'touchMove',[{...nudge,id:801}]);await host.page.waitForTimeout(80);
      events=(await getTrace(host.page)).pointer;
      down=nearPointerEvent(events,'pointerdown',nudge,[]);
    }
    assert.ok(down,'A trusted actual canvas touch pointerdown is observed before cancel');
    const domId=down.pointerId;
    assert.ok(Math.hypot(down.clientX-(nudge||point).x,down.clientY-(nudge||point).y)<=3,
      'DOM pointer ID is derived from the trusted actual client coordinates, not CDP contact ID');
    const beforeCancel=await read(host.page);assert.deepEqual(physicalSnapshot(beforeCancel.rendered),physical,'Pre-cancel contact changed no physical state');
    const viewAtCancel=viewSignature(beforeCancel.view);
    const movesBefore=events.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===domId);
    const captureBeforeCancel=events.find(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&
      e.targetCanvas&&e.pointerId===domId)||null;
    const liveBeforeCancel=await by(host.page,CANVAS).evaluate((el,id)=>el.hasPointerCapture(id),domId);
    assert.ok(captureBeforeCancel&&liveBeforeCancel,'Actual canceled background pointer is captured before cancellation',
      {captureBeforeCancel,liveBeforeCancel});
    gate.beforeCancel={domPointerId:domId,cdpContactId:801,contactIdsRemainDistinct:true,nudge,
      pointerDown:down,actualView:viewAtCancel,preCancelTouchMoves:movesBefore,captureBeforeCancel,liveBeforeCancel};
    await dispatchTouch(cdp,'touchCancel',[]);active=false;
    await host.page.waitForFunction(id=>{
      const e=window.__w02PinchCancelTrace?.pointer||[];
      return e.some(x=>x.type==='pointercancel'&&x.isTrusted&&x.pointerType==='touch'&&x.targetCanvas&&x.pointerId===id);
    },domId,{timeout:5000});
    await host.page.waitForTimeout(250);
    const afterTrace=await getTrace(host.page);
    const cancel=afterTrace.pointer.find(e=>e.type==='pointercancel'&&e.isTrusted&&e.pointerType==='touch'&&
      e.targetCanvas&&e.pointerId===domId);
    assert.ok(cancel,'CDP touchCancel creates an actual trusted DOM pointercancel on the W02 canvas');
    const lost=afterTrace.pointer.find(e=>e.type==='lostpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===domId)||null;
    const after=await read(host.page);
    assert.deepEqual(physicalSnapshot(after.rendered),physical,'Canceled background gesture preserves every physical W02 field');
    assertViewEqual(after.view,beforeCancel.view,'Pointercancel consumes no latent camera movement after cancellation',1e-5);
    const postCancelMoves=afterTrace.pointer.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&e.pointerId===domId&&e.time>cancel.time);
    assert.equal(postCancelMoves.length,0,'No touch movement is delivered after actual pointercancel');
    const live=await by(host.page,CANVAS).evaluate((el,id)=>el.hasPointerCapture(id),domId);
    assert.ok(lost,'Canceled pointer emits trusted lostpointercapture on the actual DOM pointer ID');
    assert.equal(live,false,'Canceled pointer is no longer captured by the real W02 canvas');
    gate.status='PASS_SCOPED_WEB_POINTERCANCEL_NO_LATENT_MOTION';
    gate.result={pointercancel:cancel,lostCapture:lost,captureBeforeCancel:gate.beforeCancel.captureBeforeCancel,
      actualViewBeforeAndAfterCancel:viewAtCancel,postCancelMoves,liveCaptureAfterCancel:live,
      noPhysicalMutation:true,noMovementBetweenCancelAndSnapshot:true};
    gate.afterScreenshot=await capture(host.page,'w02-web-cancel-after');
  }catch(e){
    gate.status='HOLD';gate.error=String(e?.stack||e);
    gate.trace=host?await getTrace(host.page).catch(()=>null):null;
    if(host)try{gate.after=await read(host.page);}catch{}
  }finally{
    if(active&&cdp)await dispatchTouch(cdp,'touchCancel',[]).catch(()=>{});
    if(cdp)await cdp.detach().catch(()=>{});
    if(host)await host.context.close().catch(()=>{});
  }
  if(host){gate.errorsByType=host.errors;try{verifyNoRuntimeErrors(host);}catch(e){gate.runtimeError=String(e?.message||e);
      if(gate.status.startsWith('PASS'))gate.status='HOLD_RUNTIME_ERRORS';}}
  report.gates.webPointerCancel=gate;
}
async function main(){
  if(!/^[0-9a-f]{40}$/i.test(SOURCE)||!/^[0-9a-f]{40}$/i.test(PRODUCT))
    throw new Error('Exact source and product build must be pinned to full Git SHAs');
  report.build=verifyBuild();
  assert.equal(report.build.status,'VERIFIED','Exact public Web build provenance matches tested product SHA');
  const started=await startDistServer();site=started;browser=await launchBrowser();
  report.browser=browser.version();report.webOrigin=site.origin;
  await runPinchAndReset(site.origin);
  // Always use a fresh, independent Web page for cancellation so the first
  // gate's camera transform cannot hide or pollute the negative control.
  await runCancelNegativeControl(site.origin);
  const passes=Object.values(report.gates).every(g=>g.status&&g.status.startsWith('PASS_SCOPED'));
  const cameraPass=report.gates.webPinch.status==='PASS_SCOPED_WEB_PINCH'&&
    report.gates.webCameraReset.status==='PASS_SCOPED_WEB_CAMERA_ONLY_RESET';
  report.overall=passes?'PASS_SCOPED_W02_WEB_PINCH_RESET_AND_CANCEL':
    cameraPass?'PARTIAL_PINCH_RESET_PASS_CANCEL_HOLD':'HOLD';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);process.exitCode=1;}
finally{
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
    gates:Object.fromEntries(Object.entries(report.gates).map(([key,value])=>[key,value.status||value.pinch?.status||'HOLD'])),
    screenshots:report.screenshots,errors:report.errors,network:report.network,fatal:report.fatal,report:file},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(report.overall!=='PASS_SCOPED_W02_WEB_PINCH_RESET_AND_CANCEL')process.exitCode=1;
}
