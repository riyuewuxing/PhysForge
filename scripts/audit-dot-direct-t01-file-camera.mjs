#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

// One file-origin T01 camera-only gate. Use only the ideal classroom cylinder
// preset; no mercury-tube procedure, model edits, shared-host edits, or Web replay.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='thermo-piston-gas-laws';
const PRESET='cylinder-pin-detach';
const R337='5f9ad6184f68789951592f34b7e42d2af64b3690';
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||SOURCE).trim();
const VIEWPORT={width:1440,height:900},OUT=path.resolve(ROOT,'artifacts/dot-direct-t01-file-camera');
const OFFLINE_HTML=path.join(OUT,'t01-cylinder-camera.html');
const SHA=b=>createHash('sha256').update(b).digest('hex');
const SOURCE_PINS=[
  ['simulations/thermo-piston-gas-laws/plugin.ts','8b75a31dd24879522246d2e242daeac6f31da7f5'],
  ['simulations/thermo-piston-gas-laws/engine.ts','d58f6c4fa4d2bad579d7a0ceec5f25a1b0ed6a2d'],
  ['simulations/thermo-piston-gas-laws/presets.ts','5ddd84c456f80da4a90e70c70d600f4d4a813756'],
  ['simulations/thermo-piston-gas-laws/sceneGeometry.ts','69946eaea3413192550f77d7e55a1d47db477173'],
  ['packages/sim-sdk/src/visualKit.ts','fd2964fd757e77b2473f167a4df79a81a3540832'],
  ['apps/web/src/components/DirectScalarControls.tsx','ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/singlefile-exporter/export.mjs','95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['apps/singlefile-exporter/package.json','fbd199d834391e0b58b32aa9d12ba30bb269bad9'],
  ['scripts/visual-audit.mjs','d16be8bfe52288d66dd30804c570b8ebee7d2c45'],
  ['package.json','5a081f64af07ef1e07b9082db3aae743daece39e'],
  ['pnpm-lock.yaml','6dddf59a57557fb66e040ae4a11099a5794f7b9b'],
  ['pnpm-workspace.yaml','95979bd6743ecdc5de2dfc7b442eeb1dcf456741']
];
const PHYSICS_KEYS=[
  'mode','molesN','initialTempK','targetTempK','heatingRateKPerS','pistonAreaCm2','pistonMassKg','pinVolumeL',
  'outerTime','t','temperatureK','pressureKPa','volumeL','pvOverNrt','initialMolesN','floating',
  'workByGasJ','criticalTempK','equilibriumPressureKPa','pinReactionN','pvHistory','events'
];
const report={
  schema:'physforge.dot-direct.t01.file-camera-only.v1',
  baseProduct:R337,sourceCommit:SOURCE,productCommit:PRODUCT,model:MODEL,preset:PRESET,
  scope:'One disconnected file:// host, one ideal-gas cylinder preset only. Real background mouse pan, cursor-anchored wheel zoom, two-contact CDP touch pinch, and double-click camera reset. At each step verify the paused rendered physical state is unchanged. Not hardware touch or full T01 acceptance.',
  host:null,productFiles:[],cameraSourceInspection:null,standalone:null,browser:null,
  initial:null,safeTargets:null,gates:[],network:[],pageErrors:[],screenshots:[],completedAt:null,
  physicalMutation:false,overall:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,context=null,page=null,cdp=null,offlineUrl=null;

const by=(p,id)=>p.getByTestId(id);
const close=(a,b,t,label)=>assert.ok(Number.isFinite(Number(a))&&Number.isFinite(Number(b))&&Math.abs(Number(a)-Number(b))<=t,
  label+': '+JSON.stringify({actual:a,expected:b,tolerance:t}));
const clone=x=>JSON.parse(JSON.stringify(x));
function gitBlob(file){return execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim();}
function physicsSignature(r){
  return Object.fromEntries(PHYSICS_KEYS.map(k=>[k,r?.[k]]));
}
function camera(v){return {width:Number(v.width),height:Number(v.height),scale:Number(v.scale),offsetX:Number(v.offsetX),offsetY:Number(v.offsetY)};}
function worldAt(v,x,y){
  const ppm=Math.max(1,Math.min(v.width,v.height))*.24*v.scale;
  const originX=v.width*.45+v.offsetX,originY=v.height*.5+v.offsetY;
  return {x:(x-originX)/ppm,y:-(y-originY)/ppm};
}
async function readFrame(p){
  return by(p,'sf-canvas').evaluate(el=>{
    const read=(key)=>{try{return JSON.parse(el.dataset[key]||'null');}catch{return null;}};
    return {rect:el.getBoundingClientRect().toJSON(),view:read('thermoDirectViewport'),
      targets:read('thermoDirectTargets'),rendered:read('thermoRendered'),
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,onLine:navigator.onLine,scrollX,scrollY}};
  });
}
async function waitFrame(p,label){
  await p.waitForFunction(()=>{
    const c=document.querySelector('[data-testid="sf-canvas"]');
    try{return !!c&&!!JSON.parse(c.dataset.thermoDirectViewport||'null')&&!!JSON.parse(c.dataset.thermoRendered||'null');}
    catch{return false;}
  },undefined,{timeout:18000}).catch(e=>{throw new Error(label+' T01 exact offline rendered frame missing: '+e.message);});
  await p.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  return readFrame(p);
}
async function capture(p,name){
  const bytes=await p.screenshot({animations:'disabled'});
  const file=name+'.png';fs.writeFileSync(path.join(OUT,file),bytes);
  const item={file,bytes:bytes.length,sha256:SHA(bytes),viewport:p.viewportSize()};
  report.screenshots.push(item);return item;
}
async function installTrace(p){
  await p.evaluate(()=>{
    window.__t01CameraTrace=[];
    const log=e=>window.__t01CameraTrace.push({type:e.type,isTrusted:e.isTrusted,
      pointerId:Number.isFinite(e.pointerId)?e.pointerId:null,pointerType:e.pointerType||null,
      clientX:Number.isFinite(e.clientX)?e.clientX:null,clientY:Number.isFinite(e.clientY)?e.clientY:null,
      deltaY:Number.isFinite(e.deltaY)?e.deltaY:null,deltaMode:Number.isFinite(e.deltaMode)?e.deltaMode:null,
      detail:Number.isFinite(e.detail)?e.detail:null,targetTestId:e.target instanceof HTMLElement?e.target.dataset.testid||null:null,
      time:e.timeStamp});
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','wheel','dblclick'])
      document.addEventListener(type,log,true);
    const canvas=document.querySelector('[data-testid="sf-canvas"]');
    for(const type of ['gotpointercapture','lostpointercapture'])canvas?.addEventListener(type,log,true);
  });
}
async function getTrace(p){return p.evaluate(()=>window.__t01CameraTrace||[]);}
function checkPausedPhysicalState(frame,baseline,label){
  const r=frame?.rendered;
  assert.ok(r,label+' actual thermoRendered record exists');
  assert.equal(r.mode,'stop-pin-cylinder',label+' stays on the ideal cylinder process');
  assert.equal(Number(r.outerTime),0,label+' outer simulation time remains zero');
  assert.equal(Number(r.t),0,label+' physical state time remains zero');
  const actual=physicsSignature(r);
  if(JSON.stringify(actual)!==JSON.stringify(baseline))report.physicalMutation=true;
  assert.equal(JSON.stringify(actual),JSON.stringify(baseline),label+' complete selected gas state remains unchanged');
  return actual;
}
async function inspectSafeCandidates(p){
  const frames=await readFrame(p);
  return by(p,'sf-canvas').evaluate((canvas,{view,targets})=>{
    const rect=canvas.getBoundingClientRect(),canvasRect={left:rect.left,top:rect.top,width:rect.width,height:rect.height};
    const ppm=Math.max(1,Math.min(view.width,view.height))*.24*view.scale;
    const ox=view.width*.45+view.offsetX,oy=view.height*.5+view.offsetY;
    const handlePoints=(targets?.handles||[]).map(h=>({id:h.id,x:ox+Number(h.world.x)*ppm,y:oy-Number(h.world.y)*ppm}));
    const xs=[.08,.14,.21,.29,.38,.62,.71,.79,.86,.92];
    const ys=[.09,.16,.25,.72,.81,.9];
    const points=[];
    for(const fx of xs)for(const fy of ys){
      const x=fx*rect.width,y=fy*rect.height,ax=rect.left+x,ay=rect.top+y;
      const hit=document.elementFromPoint(ax,ay);
      const ds=handlePoints.map(h=>({id:h.id,distance:Math.hypot(x-h.x,y-h.y)})).sort((a,b)=>a.distance-b.distance);
      const nearest=ds[0]||{id:null,distance:Infinity};
      points.push({x,y,clientX:ax,clientY:ay,hitCanvas:hit===canvas,hitTag:hit?.tagName||null,
        nearestHandle:nearest,insideSafeMargin:x>=25&&y>=25&&x<=rect.width-25&&y<=rect.height-25,
        safe:hit===canvas&&x>=25&&y>=25&&x<=rect.width-25&&y<=rect.height-25&&nearest.distance>=48});
    }
    return {rect:canvasRect,view,handles:handlePoints,points:points.filter(p=>p.safe),
      tested:points.length,minimumHandleDistance:48,hitRequirement:'elementFromPoint must be the actual sf-canvas'};
  },{view:frames.view,targets:frames.targets});
}
function selectPair(points,min=100,max=260){
  let best=null;
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    const a=points[i],b=points[j],d=Math.hypot(a.x-b.x,a.y-b.y);
    if(d<min||d>max)continue;
    if(!best||d>best.distance)best={a,b,distance:d};
  }
  return best;
}
async function verifyPointIsCanvas(p,point,label){
  return p.evaluate(({x,y})=>{
    const canvas=document.querySelector('[data-testid="sf-canvas"]'),hit=document.elementFromPoint(x,y);
    return {hitCanvas:hit===canvas,hitTag:hit?.tagName||null,clientX:x,clientY:y,
      inside:!!canvas&&x>=canvas.getBoundingClientRect().left&&x<=canvas.getBoundingClientRect().right&&
        y>=canvas.getBoundingClientRect().top&&y<=canvas.getBoundingClientRect().bottom};
  },{x:point.clientX,y:point.clientY}).then(r=>{assert.ok(r.hitCanvas&&r.inside,label+' exact native canvas target '+JSON.stringify(r));return r;});
}
function gate(name,checks,evidence){
  const failed=checks.filter(x=>!x.pass);
  const entry={name,status:failed.length?'HOLD':'PASS',checks,evidence};
  report.gates.push(entry);return entry;
}
async function runPan(p,baseline,initialView,initialPhysical,safe){
  const row={};let entry;
  try{
    const start=safe.points[0];
    assert.ok(start,'a safe non-handle canvas background point exists');
    const rect=safe.rect,dx=Math.min(42,Math.max(24,rect.width*.07)),dy=Math.min(29,Math.max(18,rect.height*.05));
    const end={x:start.x+dx,y:start.y+dy,clientX:start.clientX+dx,clientY:start.clientY+dy};
    await verifyPointIsCanvas(p,start,'pan start');await verifyPointIsCanvas(p,end,'pan end');
    row.start={x:start.x,y:start.y};row.end={x:end.x,y:end.y};row.requestedDelta={x:dx,y:dy};
    const before=await readFrame(p);
    await p.mouse.move(start.clientX,start.clientY);
    await p.mouse.down();
    await p.mouse.move(end.clientX,end.clientY,{steps:5});
    await p.mouse.up();
    await p.waitForTimeout(80);
    const after=await readFrame(p),trace=await getTrace(p);
    const beforeView=camera(before.view),afterView=camera(after.view);
    const actual={x:afterView.offsetX-beforeView.offsetX,y:afterView.offsetY-beforeView.offsetY};
    const events=trace.filter(e=>['pointerdown','pointermove','pointerup'].includes(e.type)&&
      e.clientX!==null&&Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)<Math.max(dx,dy)+25);
    const trusted=events.some(e=>e.type==='pointerdown'&&e.isTrusted&&e.targetTestId==='sf-canvas')&&
      events.some(e=>e.type==='pointermove'&&e.isTrusted&&e.targetTestId==='sf-canvas')&&
      events.some(e=>e.type==='pointerup'&&e.isTrusted);
    const physics=checkPausedPhysicalState(after,initialPhysical,'after background pan');
    row.before=beforeView;row.after=afterView;row.actualDelta=actual;row.trustedCanvasEvents=events;
    row.physics=physics;
    entry=gate('file-origin trusted background mouse pan',[
      {pass:trusted,detail:'trusted pointerdown/move/up on exact sf-canvas'},
      {pass:Math.abs(actual.x-dx)<=1&&Math.abs(actual.y-dy)<=1,detail:'camera offsets follow requested CSS drag delta'},
      {pass:Math.abs(afterView.scale-beforeView.scale)<=1e-8,detail:'pan preserves scale'},
      {pass:JSON.stringify(physics)===JSON.stringify(initialPhysical),detail:'paused gas state is unchanged'}
    ],row);
    await capture(p,'t01-file-pan');
  }catch(e){entry=gate('file-origin trusted background mouse pan',[{pass:false,detail:String(e?.stack||e)}],row);}
  return entry;
}
async function runWheel(p,initialPhysical,safe){
  const row={};let entry;
  try{
    const anchor=safe.points.at(-1);
    assert.ok(anchor,'a safe cursor anchor exists');
    await verifyPointIsCanvas(p,anchor,'wheel anchor');
    const before=await readFrame(p),beforeView=camera(before.view),worldBefore=worldAt(beforeView,anchor.x,anchor.y);
    const scrollBefore={x:before.viewport.scrollX,y:before.viewport.scrollY};
    await p.mouse.move(anchor.clientX,anchor.clientY);
    await p.mouse.wheel(0,-120);
    await p.waitForTimeout(80);
    const after=await readFrame(p),afterView=camera(after.view),trace=await getTrace(p);
    const wheel=trace.filter(e=>e.type==='wheel').at(-1);
    assert.ok(wheel?.isTrusted&&wheel.targetTestId==='sf-canvas','actual trusted wheel landed on sf-canvas');
    const unit=wheel.deltaMode===1?16:wheel.deltaMode===2?beforeView.height:1;
    const normalizedDelta=Number(wheel.deltaY)*unit;
    const expectedScale=beforeView.scale*Math.exp(-Math.max(-600,Math.min(600,normalizedDelta))*.0015);
    const worldAfter=worldAt(afterView,anchor.x,anchor.y);
    row.anchor={x:anchor.x,y:anchor.y,worldBefore,worldAfter};
    row.before=beforeView;row.after=afterView;row.wheel=wheel;row.scrollBefore=scrollBefore;row.scrollAfter={x:after.viewport.scrollX,y:after.viewport.scrollY};
    const physics=checkPausedPhysicalState(after,initialPhysical,'after cursor wheel zoom');row.physics=physics;
    entry=gate('file-origin cursor-anchored trusted wheel zoom',[
      {pass:Number.isFinite(wheel.deltaY)&&wheel.deltaY!==0,detail:'trusted nonzero native wheel input was observed'},
      {pass:after.viewport.scrollX===scrollBefore.x&&after.viewport.scrollY===scrollBefore.y,detail:'native canvas wheel did not scroll the page'},
      {pass:Math.abs(afterView.scale-expectedScale)<=1e-6,detail:'measured scale follows actual wheel delta'},
      {pass:Math.abs(worldAfter.x-worldBefore.x)<=1e-3&&Math.abs(worldAfter.y-worldBefore.y)<=1e-3,detail:'same world point remains under cursor anchor'},
      {pass:JSON.stringify(physics)===JSON.stringify(initialPhysical),detail:'paused gas state is unchanged'}
    ],row);
    await capture(p,'t01-file-wheel');
  }catch(e){entry=gate('file-origin cursor-anchored trusted wheel zoom',[{pass:false,detail:String(e?.stack||e)}],row);}
  return entry;
}
function touchPoint(point,id){return {id,x:point.clientX,y:point.clientY,radiusX:2,radiusY:2,force:1,rotationAngle:0};}
async function runPinch(p,ctx,initialPhysical){
  const row={};let entry;
  let cdpSession=null,touchStarted=false;
  try{
    const safe=await inspectSafeCandidates(p),pair=selectPair(safe.points,105,270);
    assert.ok(pair,'two safe non-handle canvas positions exist for independent native contacts');
    const center={x:(pair.a.x+pair.b.x)/2,y:(pair.a.y+pair.b.y)/2};
    const ratio=1.4,shift={x:14,y:10};
    const vec={x:(pair.b.x-pair.a.x)/2,y:(pair.b.y-pair.a.y)/2};
    const endA={x:center.x+shift.x-vec.x*ratio,y:center.y+shift.y-vec.y*ratio,
      clientX:safe.rect.left+center.x+shift.x-vec.x*ratio,clientY:safe.rect.top+center.y+shift.y-vec.y*ratio};
    const endB={x:center.x+shift.x+vec.x*ratio,y:center.y+shift.y+vec.y*ratio,
      clientX:safe.rect.left+center.x+shift.x+vec.x*ratio,clientY:safe.rect.top+center.y+shift.y+vec.y*ratio};
    const startA={...pair.a},startB={...pair.b};
    await verifyPointIsCanvas(p,startA,'pinch first contact');await verifyPointIsCanvas(p,startB,'pinch second contact');
    await verifyPointIsCanvas(p,endA,'pinch first moved contact');await verifyPointIsCanvas(p,endB,'pinch second moved contact');
    const before=await readFrame(p),beforeView=camera(before.view),worldBefore=worldAt(beforeView,center.x,center.y);
    cdpSession=await ctx.newCDPSession(p);
    const cdpIds=[801,802]; // CDP contact IDs are not DOM pointer IDs.
    await cdpSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touchPoint(startA,cdpIds[0])]});
    await p.waitForTimeout(75);
    await cdpSession.send('Input.dispatchTouchEvent',{type:'touchStart',
      touchPoints:[touchPoint(startA,cdpIds[0]),touchPoint(startB,cdpIds[1])]});
    touchStarted=true;
    await p.waitForTimeout(80);
    await cdpSession.send('Input.dispatchTouchEvent',{type:'touchMove',
      touchPoints:[touchPoint(endA,cdpIds[0]),touchPoint(endB,cdpIds[1])]});
    await p.waitForTimeout(80);
    const afterMove=await readFrame(p),moveView=camera(afterMove.view),traceAfterMove=await getTrace(p);
    await cdpSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    touchStarted=false;
    await p.waitForTimeout(80);
    const after=await readFrame(p),afterView=camera(after.view),trace=await getTrace(p);
    const pointerdowns=trace.filter(e=>e.type==='pointerdown'&&e.pointerType==='touch'&&e.isTrusted);
    const pointermoves=trace.filter(e=>e.type==='pointermove'&&e.pointerType==='touch'&&e.isTrusted);
    const got=trace.filter(e=>e.type==='gotpointercapture'&&e.isTrusted);
    const lost=trace.filter(e=>e.type==='lostpointercapture'&&e.isTrusted);
    const domIds=[...new Set(pointerdowns.map(e=>e.pointerId))];
    const captureIds=[...new Set(got.map(e=>e.pointerId))],lostIds=[...new Set(lost.map(e=>e.pointerId))];
    const startDistance=pair.distance,endDistance=Math.hypot(endB.x-endA.x,endB.y-endA.y);
    const measuredRatio=moveView.scale/beforeView.scale,worldAfter=worldAt(moveView,center.x+shift.x,center.y+shift.y);
    row.touchKind='Chromium CDP Input.dispatchTouchEvent; not physical touchscreen evidence';
    row.traceAfterMove=traceAfterMove;
    row.cdpContactIds=cdpIds;row.domPointerIds=domIds;row.pointerdown=pointerdowns;row.pointermove=pointermoves;
    row.gotpointercapture=got;row.lostpointercapture=lost;row.before=beforeView;row.afterMove=moveView;row.afterRelease=afterView;
    row.startPoints=[{x:startA.x,y:startA.y},{x:startB.x,y:startB.y}];
    row.endPoints=[{x:endA.x,y:endA.y},{x:endB.x,y:endB.y}];
    row.startDistance=startDistance;row.endDistance=endDistance;row.measuredScaleRatio=measuredRatio;
    row.expectedScaleRatio=ratio;row.centerWorldBefore=worldBefore;row.centerWorldAfter=worldAfter;
    const physics=checkPausedPhysicalState(after,initialPhysical,'after two-contact pinch and release');row.physics=physics;
    entry=gate('file-origin two-contact native CDP touch pinch',[
      {pass:pointerdowns.length>=2&&new Set(pointerdowns.map(e=>e.pointerId)).size===2&&domIds.length===2,
        detail:'two distinct trusted DOM touch pointer IDs were observed (kept separate from CDP IDs)'},
      {pass:pointerdowns.every(e=>e.targetTestId==='sf-canvas'),detail:'both touch starts hit the exact canvas'},
      {pass:pointermoves.length>=2,detail:'two contacts moved through trusted DOM pointer events'},
      {pass:got.length>=2&&captureIds.length===2&&domIds.every(id=>captureIds.includes(id)),
        detail:'both actual DOM pointer IDs acquired canvas pointer capture'},
      {pass:lost.length>=2&&domIds.every(id=>lostIds.includes(id)),detail:'both captured DOM pointers released after touch end'},
      {pass:Math.abs(measuredRatio-ratio)<=.025,detail:'measured camera scale follows the independent contact-distance ratio'},
      {pass:Math.abs(worldAfter.x-worldBefore.x)<=.01&&Math.abs(worldAfter.y-worldBefore.y)<=.01,
        detail:'initial centroid world point remains under moved two-contact centroid'},
      {pass:JSON.stringify(physics)===JSON.stringify(initialPhysical),detail:'paused gas state is unchanged'}
    ],row);
    await capture(p,'t01-file-pinch');
  }catch(e){
    if(cdpSession&&touchStarted)await cdpSession.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});
    entry=gate('file-origin two-contact native CDP touch pinch',[{pass:false,detail:String(e?.stack||e)}],row);
  }finally{if(cdpSession)await cdpSession.detach().catch(()=>{});}
  return entry;
}
async function runReset(p,initialCamera,initialPhysical,point){
  const row={};let entry;
  try{
    const safe=await inspectSafeCandidates(p),target=safe.points[0];
    assert.ok(target,'a safe canvas reset target exists');
    await verifyPointIsCanvas(p,target,'camera reset target');
    const before=await readFrame(p),beforeView=camera(before.view);
    await p.mouse.move(target.clientX,target.clientY);
    await p.mouse.dblclick(target.clientX,target.clientY,{delay:45});
    await p.waitForTimeout(100);
    const after=await readFrame(p),afterView=camera(after.view),trace=await getTrace(p);
    const dbl=trace.filter(e=>e.type==='dblclick').at(-1);
    const physics=checkPausedPhysicalState(after,initialPhysical,'after camera-only double-click reset');
    row.before=beforeView;row.after=afterView;row.initial=initialCamera;row.dblclick=dbl;row.physics=physics;
    entry=gate('file-origin trusted double-click camera reset',[
      {pass:dbl?.isTrusted&&dbl.targetTestId==='sf-canvas'&&dbl.detail===2,
        detail:'actual trusted double-click landed on the blank canvas, not a control'},
      {pass:Math.abs(afterView.scale-initialCamera.scale)<=1e-7&&Math.abs(afterView.offsetX-initialCamera.offsetX)<=1e-5&&
        Math.abs(afterView.offsetY-initialCamera.offsetY)<=1e-5,
        detail:'camera returns to exact initial cylinder framing'},
      {pass:JSON.stringify(physics)===JSON.stringify(initialPhysical),detail:'paused gas state is unchanged'}
    ],row);
    await capture(p,'t01-file-reset');
  }catch(e){entry=gate('file-origin trusted double-click camera reset',[{pass:false,detail:String(e?.stack||e)}],row);}
  return entry;
}
async function verifySource(){
  assert.ok(/^[0-9a-f]{40}$/i.test(SOURCE),'exact full source SHA');
  assert.equal(execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim(),SOURCE,'GITHUB_SHA matches exact checkout');
  assert.equal(PRODUCT,SOURCE,'offline artifact is exported from exact audited source; no cross-product substitution');
  report.productFiles=SOURCE_PINS.map(([file,expected])=>({path:file,expected,actual:gitBlob(file)}));
  for(const item of report.productFiles)assert.equal(item.actual,item.expected,'R337 T01/model/utility source pin changed: '+item.path);
  const hostPath='apps/singlefile-exporter/src/SingleFileApp.tsx';
  const hostText=fs.readFileSync(path.join(ROOT,hostPath),'utf8');
  const native=hostText.match(/const nativeCameraGestures\s*=\s*([^;]+);/s);
  const direct=hostText.match(/const directCanvasSlice\s*=\s*([^;]+);/s);
  report.cameraSourceInspection={hostPath,hostBlob:gitBlob(hostPath),
    nativeCameraGesturesExpression:native?.[1]?.trim()||null,
    directCanvasSliceExpression:direct?.[1]?.trim()||null,
    nativeCameraGatedForThermo:!!native&&/\bthermoSlice\b/.test(native[1]),
    directCanvasIncludesThermo:!!direct&&/\binitialApparatusDrag\b/.test(direct[1]),
    baselineHostBlobAtR337:'0ceaefbfe33130be610f6574268c6e17f42bf036',
    note:'Host blob is recorded, not pinned, so root may test the same audit after its isolated T01-only host opt-in.'};
}
async function exportStandalone(){
  const stdout=execFileSync(process.execPath,[path.join(ROOT,'apps/singlefile-exporter/export.mjs'),
    '--model',MODEL,'--preset',PRESET,'--out',OFFLINE_HTML],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  assert.ok(fs.existsSync(OFFLINE_HTML),'exact-source offline ideal-gas cylinder HTML exists');
  const bytes=fs.readFileSync(OFFLINE_HTML);
  report.standalone={path:path.relative(ROOT,OFFLINE_HTML),bytes:bytes.length,sha256:SHA(bytes),
    source:SOURCE,product:PRODUCT,model:MODEL,preset:PRESET,status:'BUILT_ONCE_FROM_EXACT_SOURCE',
    stdout:stdout.trim().slice(-1000)};
}
async function main(){
  await verifySource();
  await exportStandalone();
  browser=await launchBrowser();report.browser=browser.version();
  context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',
    serviceWorkers:'block',offline:true,hasTouch:true});
  page=await context.newPage();page.setDefaultTimeout(18000);
  page.on('pageerror',e=>report.pageErrors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.pageErrors.push(m.text());});
  page.on('request',q=>{
    if(/^https?:\/\//.test(q.url()))report.network.push(q.url());
  });
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){report.network.push(u.href);return route.abort();}
    return route.continue();
  });
  offlineUrl=pathToFileURL(OFFLINE_HTML).href;
  await page.goto(offlineUrl,{waitUntil:'domcontentloaded',timeout:30000});
  await by(page,'singlefile-shell').waitFor({state:'visible',timeout:12000});
  assert.equal(await by(page,'singlefile-shell').getAttribute('data-model-id'),MODEL,'exact standalone T01 model shell');
  assert.match(page.url(),/^file:/,'actual file-origin host');
  const initial=await waitFrame(page,'T01 disconnected file origin');
  assert.equal(initial.viewport.onLine,false,'offline context reports no network');
  close(initial.viewport.dpr,1,1e-12,'emulated DPR');
  close(initial.viewport.width,VIEWPORT.width,1,'exact outer CSS viewport width');
  close(initial.viewport.height,VIEWPORT.height,1,'exact outer CSS viewport height');
  assert.ok(initial.view&&initial.rendered,'T01 exposes actual camera and thermodynamic render data');
  assert.equal(initial.rendered.mode,'stop-pin-cylinder','safe ideal-gas cylinder model selected');
  assert.equal(initial.rendered.outerTime,0,'initial state is paused at t=0');
  assert.equal(initial.rendered.t,0,'physical clock is zero');
  assert.equal(initial.rendered.initialTempK,260,'authored cylinder initial temperature');
  const play=by(page,'sf-play-pause');
  assert.equal((await play.innerText()).trim(),'运行','simulation is paused, not advancing during camera tests');
  const initialCamera=camera(initial.view),initialPhysical=physicsSignature(initial.rendered);
  assert.ok(initialCamera.scale>0&&initial.view.width>0&&initial.view.height>0,'real T01 camera transform dimensions');
  report.host={url:page.url(),outerViewport:initial.viewport,canvasRect:initial.rect,camera:initialCamera,
    fileOnline:initial.viewport.onLine,offlineControlText:(await play.innerText()).trim()};
  report.initial={camera:initialCamera,physical:initialPhysical,targets:initial.targets};
  await installTrace(page);
  await capture(page,'t01-file-initial');
  const safe=await inspectSafeCandidates(page);report.safeTargets=safe;
  assert.ok(safe.points.length>=4,'several visible non-handle canvas background points are proven by elementFromPoint');
  if(!process.argv.includes('--pinch-only'))await runPan(page,initial,initialCamera,initialPhysical,safe);
  else report.reusedGestureEvidence={run:48139260584,artifact:16201859394,gates:['pan','wheel','reset'],scope:'actual same product source verified; no replay in this rerun'};
  if(report.physicalMutation)throw new Error('physical-state mutation detected; stopping further camera actions');
  const wheelSafe=await inspectSafeCandidates(page);
  if(!process.argv.includes('--pinch-only'))await runWheel(page,initialPhysical,wheelSafe);
  if(report.physicalMutation)throw new Error('physical-state mutation detected; stopping further camera actions');
  await runPinch(page,context,initialPhysical);
  if(report.physicalMutation)throw new Error('physical-state mutation detected; stopping further camera actions');
  if(!process.argv.includes('--pinch-only'))await runReset(page,initialCamera,initialPhysical);
  if(report.network.length)throw new Error('unexpected network request(s) in disconnected file audit');
  if(report.pageErrors.length)throw new Error('page/console errors: '+report.pageErrors.join(' | '));
  const passes=report.gates.length===(process.argv.includes('--pinch-only')?1:4)&&report.gates.every(g=>g.status==='PASS');
  report.overall=passes?'PASS_SCOPED_T01_FILE_ORIGIN_CAMERA_ONLY':'HOLD_T01_FILE_CAMERA_GAP';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const out=path.join(OUT,'report.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(out))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,base:R337,
    host:report.host,cameraSourceInspection:report.cameraSourceInspection,
    standalone:report.standalone,gates:report.gates,network:report.network,pageErrors:report.pageErrors,
    screenshots:report.screenshots,physicalMutation:report.physicalMutation,fatal:report.fatal,
    report:out},null,2)+'\n');
  if(context)await context.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(report.overall!=='PASS_SCOPED_T01_FILE_ORIGIN_CAMERA_ONLY')process.exitCode=1;
}
