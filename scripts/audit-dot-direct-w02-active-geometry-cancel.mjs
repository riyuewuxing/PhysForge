#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

// W02-only native active-geometry cancellation delta. The ordinary fast double-slit
// handle is moved from d=30 to d=34 while a real trusted touch remains active;
// native touchCancel must terminate that pointer without reverting the latest
// valid aperture state, advancing the solver, or producing latent movement.
// This does not repeat R254's geometry acceptance or R305's background cancel.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='wave-2d-ripple-fdtd';
const PRESET='fdtd-double-slit-fast';
const PRODUCT_PIN='2e0aa37eaa4c037eda782df2f3a0f930d7a5060c'; // exact R317 product-equivalent baseline
const PRODUCT=(process.env.PHYSFORGE_PRODUCT_SHA||PRODUCT_PIN).trim();
const SOURCE=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const VIEWPORT={width:1440,height:900};
const CONTACT_ID=717; // CDP contact ID only; actual DOM pointer ID comes from trusted pointerdown.
const SOURCE_PINS=[
  ['simulations/wave-2d-ripple-fdtd/plugin.ts','e66ddf0ea920f5cea4fb97fd1938325ee2ac5218'],
  ['simulations/wave-2d-ripple-fdtd/engine.ts','249281de6a20c9126877c1688bfbcd80c23ab7bb'],
  ['simulations/wave-2d-ripple-fdtd/presets.ts','87b6a694cb87f231f85840c55d1087746b991bca'],
  ['apps/web/src/components/SimulationStage.tsx','f1f7df16aabd1a8d5e8d9f0312f275704ad9a815'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx','0ceaefbfe33130be610f6574268c6e17f42bf036'],
  ['packages/sim-sdk/src/controlHandles.ts','27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  ['apps/web/src/App.tsx','474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/index.css','a50d601152c5f906aef2a2725f907eb4f9eb9ac1']
];
const WEB_ONLY=process.argv.includes('--web-only');
const PASS=WEB_ONLY?'PASS_SCOPED_ACTIVE_GEOMETRY_TOUCH_CANCEL_WEB_ONLY':'PASS_SCOPED_ACTIVE_GEOMETRY_TOUCH_CANCEL_WEB_AND_DISCONNECTED_FILE';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-w02-active-geometry-cancel');
const DIST=path.resolve(ROOT,'apps/web/dist');
const CANVAS=file=>file?'sf-canvas':'simulation-canvas';
const SHA=b=>createHash('sha256').update(b).digest('hex');
const report={
  schema:'physforge.dot-direct.w02-active-geometry-cancel.v1',
  overall:'HOLD',
  scope:'One exact valid classroom stock, fdtd-double-slit-fast, at t=0 in public Web and disconnected file://. Real native active slit-separation handle motion d=30→34 while captured; then native touchCancel and separate lostpointercapture. Verify last rendered aperture/physical state remains unchanged and no solver advancement or latent touch movement occurs.',
  model:MODEL,preset:PRESET,productSource:PRODUCT,sourceCommit:SOURCE,requestedProduct:PRODUCT_PIN,
  viewport:VIEWPORT,cdpContactId:CONTACT_ID,domPointerId:'observed independently from trusted pointerdown',
  reusedEvidence:[
    'R254: exact W02 fast-double actual native geometry setup and independent d=30→34 aperture verification reused as fixture/motion contract; this package makes no new standalone G-acceptance claim.',
    'R305: actual Web background touchCancel/lostpointercapture is already proven; this package tests only the distinct missing active-geometry-handle cancellation path in Web and file://.',
    'R182/R147/R152: valid aperture geometry and disconnected file interaction history reused; no invalid overlap row is loaded.'
  ],
  exclusions:[
    'fdtd-overlap-invalid is never opened, selected, sampled or built as a test case.',
    'No fast-double direct geometry PASS is inferred from the cancellation test alone; R254 remains its separate geometry evidence.',
    'No refraction, wave-source scalar, receiver, camera, pinch, pan, wheel, fullscreen or hardware test is repeated.',
    'Classroom scalar-acoustic FDTD analogy only; no claim about real water, operational propagation, energy flux, far-field pattern, steady-state output, or physical touch hardware.'
  ],
  productBlobPins:[],build:null,export:null,browser:null,hosts:[],errors:[],completedAt:null
};
fs.mkdirSync(OUT,{recursive:true});
let browser=null,server=null,origin=null;

const by=(page,id)=>page.getByTestId(id);
const close=(actual,expected,tolerance,label)=>{
  assert.ok(Number.isFinite(Number(actual))&&Number.isFinite(Number(expected))&&
    Math.abs(Number(actual)-Number(expected))<=tolerance,
    label+': '+JSON.stringify({actual,expected,tolerance}));
};
function clone(value){return JSON.parse(JSON.stringify(value));}
function snapshot(sample){return clone(sample.rendered);}
function expectedApertures(width,separation){
  const first=Math.round(75-(width-1)/2-separation/2);
  return [first,first+separation].map(firstJ=>({
    firstJ,lastJ:firstJ+width-1,centerJ:firstJ+(width-1)/2,widthCells:width
  }));
}
function assertApertures(r,separation,label){
  const actual=r.geometry?.apertures,expected=expectedApertures(5,separation);
  assert.equal(r.geometry?.valid,true,label+' valid physical aperture geometry');
  assert.equal(r.geometry?.separationCells,separation,label+' actual integer-grid separation');
  assert.equal(r.geometry?.widthCells,5,label+' aperture width unchanged');
  assert.equal(actual?.length,2,label+' exactly two independent physical openings');
  for(let i=0;i<2;i++)for(const k of ['firstJ','lastJ','centerJ','widthCells'])
    close(actual[i][k],expected[i][k],0,label+' aperture '+i+' '+k);
  return {expected,actual};
}
function assertT0(sample,separation,label){
  const r=sample.rendered;assert.ok(r,label+' actual W02 rendered dataset');
  assert.equal(r.mode,'double-slit',label+' exact ordinary double-slit mode');
  for(const [key,value] of Object.entries({wavelengthCells:10,waveSpeed:2,amplitude:1,
    slitSepCells:separation,slitWidthCells:5}))
    close(r[key],value,0,label+' actual '+key);
  assert.equal(r.fieldTime,0,label+' exact physical field time remains t=0');
  assert.equal(r.stepsRun,0,label+' no FDTD solver step has run');
  assert.equal(r.screenAverageSamples,0,label+' no receiver samples exist at t=0');
  assert.equal(r.centerScreenIntensity,undefined,label+' no synthetic receiver readout');
  assert.ok(sample.view&&Number.isFinite(sample.view.scale)&&sample.view.scale>0,label+' actual positive camera scale');
  assert.ok(sample.rect.width>0&&sample.rect.height>0,label+' actual visible canvas bounds');
  const apertures=assertApertures(r,separation,label);
  return {rendered:r,apertures};
}
async function read(page,file){
  return by(page,CANVAS(file)).evaluate(el=>{
    const rendered=JSON.parse(el.dataset.rippleRendered||'null');
    const view=JSON.parse(el.dataset.rippleView||'null');
    const rect=el.getBoundingClientRect();
    return {rendered,view,rect:{x:rect.x,y:rect.y,left:rect.left,top:rect.top,right:rect.right,
      bottom:rect.bottom,width:rect.width,height:rect.height},
      buffer:{width:el.width,height:el.height,cssWidth:el.clientWidth,cssHeight:el.clientHeight},
      viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio}};
  });
}
async function sync(page){
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
}
async function installTrace(page,file){
  await page.addInitScript((canvasId)=>{
    window.__w02ActiveGeometryCancelTrace=[];
    const getCanvas=()=>document.querySelector('[data-testid="'+canvasId+'"]');
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture']){
      document.addEventListener(type,e=>{
        const canvas=getCanvas();let captured=false;
        try{captured=!!(canvas&&e.pointerId!==undefined&&canvas.hasPointerCapture(e.pointerId));}catch{}
        window.__w02ActiveGeometryCancelTrace.push({
          seq:window.__w02ActiveGeometryCancelTrace.length,type,isTrusted:e.isTrusted,
          pointerType:e.pointerType||null,pointerId:e.pointerId??null,targetCanvas:e.target===canvas,
          insideCanvas:e.target===canvas||(e.target instanceof Element&&e.target.closest?.('[data-testid="'+canvasId+'"]')===canvas),
          captured,clientX:e.clientX??null,clientY:e.clientY??null,time:performance.now()
        });
      },true);
    }
  },CANVAS(file));
}
async function trace(page){
  return page.evaluate(()=>JSON.parse(JSON.stringify(window.__w02ActiveGeometryCancelTrace||[])));
}
async function canvasHit(page,file,point){
  return page.evaluate(({x,y,id})=>{
    const canvas=document.querySelector('[data-testid="'+id+'"]'),target=document.elementFromPoint(x,y);
    return {point:{x,y},exactCanvas:target===canvas,targetTag:target?.tagName||null,
      targetTestId:target instanceof HTMLElement?target.dataset.testid||null:null,
      className:target instanceof HTMLElement?String(target.className).slice(0,100):null};
  },{x:point.x,y:point.y,id:CANVAS(file)});
}
function worldToPage(sample,world){
  const v=sample.view,r=sample.rect;
  const ppm=Math.max(1e-6,Math.min(Math.max(1,v.width),Math.max(1,v.height))*.24*Math.max(1e-6,v.scale));
  const ox=v.width*.45+(Number(v.offsetX)||0),oy=v.height*.5+(Number(v.offsetY)||0);
  const local={x:ox+world.x*ppm,y:oy-world.y*ppm};
  const point={x:r.left+local.x,y:r.top+local.y};
  assert.ok(local.x>=0&&local.y>=0&&local.x<r.width&&local.y<r.height,'native geometry handle anchor maps inside actual canvas');
  assert.ok(point.x>=0&&point.y>=0&&point.x<VIEWPORT.width&&point.y<VIEWPORT.height,'native geometry touch coordinate maps inside visible viewport');
  return {world,local,page:point,ppm,view:{width:v.width,height:v.height,scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY},canvasRect:r};
}
function geometryGesture(sample,targetSeparation,label){
  const apertures=sample.rendered.geometry.apertures;
  assert.equal(apertures?.length,2,label+' two physical slit centers before drag');
  const wallX=0; // (WALL_I - 68) * DX for the authored wall plane
  const firstY=(75-apertures[0].centerJ)*.05;
  const secondY=(75-apertures[1].centerJ)*.05;
  const midpoint=(firstY+secondY)/2;
  const targetY=midpoint+(targetSeparation/2)*.05;
  assert.notEqual(Math.abs(firstY-midpoint),Math.abs(targetY-midpoint),label+' native movement is nonzero');
  return {
    start:worldToPage(sample,{x:wallX-.5,y:firstY}),
    end:worldToPage(sample,{x:wallX-.5,y:targetY}),
    targetSeparation,midpoint,
    actualHandle:'plugin.getControlHandles: id=slit-sep, requiredLayer=waveField, t=0 valid-state guard',
    mapping:'actual continuous screen point -> rounded half-separation in integer cells -> even d; expected authored d=34'
  };
}
async function capture(page,label,row){
  const bytes=await page.screenshot({animations:'disabled'});
  const name=label+'.png';fs.writeFileSync(path.join(OUT,name),bytes);
  const shot={file:name,bytes:bytes.length,sha256:SHA(bytes),viewport:page.viewportSize()};
  row.screenshots.push(shot);return shot;
}
async function dispatchTouch(cdp,type,points=[]){
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({
    x:Math.round(p.x),y:Math.round(p.y),id:CONTACT_ID,radiusX:4,radiusY:4,force:.8,rotationAngle:0
  }))});
}
function findEvent(events,type,pointerId){
  return events.find(e=>e.type===type&&e.pointerId===pointerId);
}
async function waitEvent(page,type,pointerId,timeout=6000){
  await page.waitForFunction(({type,pointerId})=>(window.__w02ActiveGeometryCancelTrace||[]).some(
    e=>e.type===type&&e.pointerId===pointerId&&e.isTrusted&&e.pointerType==='touch'),{type,pointerId},{timeout});
  return (await trace(page)).find(e=>e.type===type&&e.pointerId===pointerId&&e.isTrusted&&e.pointerType==='touch');
}
async function waitRenderedSep(page,file,separation,label){
  await page.waitForFunction(({id,separation})=>{
    let r=null;try{r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
    return r?.mode==='double-slit'&&Number(r.slitSepCells)===separation&&Number(r.fieldTime)===0&&Number(r.stepsRun)===0;
  },{id:CANVAS(file),separation},{timeout:9000}).catch(e=>{throw new Error(label+' actual geometry readback not reached: '+e.message);});
  return read(page,file);
}
async function openHost(file){
  const row={host:file?'disconnected file://':'public Web',preset:PRESET,status:'HOLD',
    screenshots:[],errors:{page:[],console:[],external:[],http:[]},network:[],
    traces:[],geometry:null,cancellation:null};
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:1,locale:'zh-CN',
    serviceWorkers:'block',offline:file,hasTouch:true});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>row.errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')row.errors.console.push(m.text());});
  page.on('request',q=>{if(!/^https?:\/\//.test(q.url()))return;let same=false;
    try{same=!file&&new URL(q.url()).origin===new URL(origin).origin;}catch{}
    if(!same)row.errors.external.push(q.url());});
  page.on('response',r=>{if(r.status()>=400)row.errors.http.push({status:r.status(),url:r.url()});});
  await context.route('**/*',route=>{
    let u;try{u=new URL(route.request().url());}catch{return route.continue();}
    if(u.protocol==='http:'||u.protocol==='https:'){
      const same=!file&&u.origin===new URL(origin).origin;
      if(!same){row.network.push(u.href);return route.abort();}
    }
    return route.continue();
  });
  await installTrace(page,file);
  if(file){
    await page.goto(report.export.url,{waitUntil:'domcontentloaded',timeout:30000});
    await by(page,'singlefile-shell').waitFor({state:'visible',timeout:12000});
    await by(page,'sf-canvas').waitFor({state:'visible',timeout:12000});
    assert.match(page.url(),/^file:/,'real disconnected file-origin standalone app');
    const list=by(page,'sf-preset-list');
    await list.waitFor({state:'visible',timeout:10000});
    const stock=list.locator('button[data-preset-id="'+PRESET+'"]');
    assert.equal(await stock.count(),1,'exact real fast-double preset button is unique in standalone app');
    await stock.click();
  }else{
    await page.goto(origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===id,MODEL,{timeout:30000});
    await by(page,'simulation-canvas').waitFor({state:'visible',timeout:12000});
    await by(page,'preset-select').selectOption(PRESET);
  }
  await page.waitForFunction(id=>{
    let r=null;try{r=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.rippleRendered||'null');}catch{}
    return r?.mode==='double-slit'&&r.wavelengthCells===10&&r.waveSpeed===2&&r.amplitude===1&&
      r.slitSepCells===30&&r.slitWidthCells===5&&r.fieldTime===0&&r.stepsRun===0&&r.screenAverageSamples===0;
  },CANVAS(file),{timeout:18000});
  await sync(page);const initial=await read(page,file);assertT0(initial,30,row.host+' exact authored fast-double stock');
  assert.equal(initial.viewport.width,VIEWPORT.width,row.host+' actual requested viewport width');
  assert.equal(initial.viewport.height,VIEWPORT.height,row.host+' actual requested viewport height');
  row.stock={params:{mode:initial.rendered.mode,wavelengthCells:initial.rendered.wavelengthCells,
    waveSpeed:initial.rendered.waveSpeed,amplitude:initial.rendered.amplitude,
    slitSepCells:initial.rendered.slitSepCells,slitWidthCells:initial.rendered.slitWidthCells},
    geometry:initial.rendered.geometry,view:initial.view,rect:initial.rect,buffer:initial.buffer};
  await capture(page,(file?'file':'web')+'-stock-d30',row);
  return {context,page,row,initial};
}
async function openNativeTouch(page){
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  const info=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,
    hasTouchEvent:'ontouchstart'in window,pointerCoarse:matchMedia('(pointer: coarse)').matches}));
  assert.ok(info.maxTouchPoints>=1,'browser exposes an actual touch-capable pointer environment');
  return {cdp,info};
}
async function verifyProductPins(){
  assert.equal(PRODUCT,PRODUCT_PIN,'Only the exact R317 product-equivalent baseline may run');
  assert.ok(/^[0-9a-f]{40}$/i.test(SOURCE),'Audit source commit must be a full Git SHA');
  report.productBlobPins=SOURCE_PINS.map(([file,expected])=>({
    path:file,expected,actual:execFileSync('git',['rev-parse','HEAD:'+file],{cwd:ROOT,encoding:'utf8'}).trim()
  }));
  for(const row of report.productBlobPins)assert.equal(row.actual,row.expected,'Exact R317 W02/gesture dependency pin differs: '+row.path);
}
function verifyBuild(){
  const provenancePath=path.join(DIST,'t02-build-provenance.json'),indexPath=path.join(DIST,'index.html');
  if(!fs.existsSync(provenancePath)||!fs.existsSync(indexPath))return {status:'HOLD',reason:'missing exact public Web build provenance'};
  const provenance=JSON.parse(fs.readFileSync(provenancePath,'utf8')),indexSha256=SHA(fs.readFileSync(indexPath));
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const full=path.join(dir,entry.name),rel=path.relative(DIST,full);
    return entry.isDirectory()?walk(full):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(full))]];
  });
  const distSha256=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  return {status:provenance.source===PRODUCT&&provenance.indexSha256===indexSha256&&provenance.distSha256===distSha256?'VERIFIED':'MISMATCH',
    provenance,actualIndexSha256:indexSha256,actualDistSha256:distSha256};
}
async function runActiveCancel(file){
  let opened=null,cdp=null,contactActive=false;
  const row={host:file?'disconnected file://':'public Web',preset:PRESET,status:'HOLD',
    screenshots:[],errors:{page:[],console:[],external:[],http:[]},network:[],
    reusedSetup:'R254 actual valid fast-double geometry direct setup; cancellation path is new scope'};
  try{
    opened=await openHost(file);Object.assign(row,opened.row);
    const page=opened.page,initial=opened.initial;
    const touch=await openNativeTouch(page);cdp=touch.cdp;row.touchEnvironment=touch.info;
    const start=initial;
    const gesture=geometryGesture(start,34,row.host+' active geometry final move');
    const excursion=geometryGesture(start,42,row.host+' larger valid active geometry excursion');
    const startHit=await canvasHit(page,file,gesture.start.page),endHit=await canvasHit(page,file,gesture.end.page);
    assert.ok(startHit.exactCanvas&&endHit.exactCanvas,row.host+' actual start/end points hit-test to exact canvas');
    row.route={gesture,excursion,startHit,endHit,cdpContactId:CONTACT_ID,coordinates:'trusted Input.dispatchTouchEvent; DOM pointerId observed separately'};
    const original=snapshot(start),originalView=clone(start.view);
    await dispatchTouch(cdp,'touchStart',[gesture.start.page]);contactActive=true;
    await page.waitForFunction(({x,y})=>(window.__w02ActiveGeometryCancelTrace||[]).some(e=>
      e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&
      Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)&&Math.hypot(e.clientX-x,e.clientY-y)<=3),
      {x:gesture.start.page.x,y:gesture.start.page.y},{timeout:6000});
    let events=await trace(page);
    const down=events.find(e=>e.type==='pointerdown'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&
      Math.hypot(e.clientX-gesture.start.page.x,e.clientY-gesture.start.page.y)<=3);
    assert.ok(down,'real trusted DOM pointerdown landed on exact W02 handle canvas');
    const domPointerId=down.pointerId;
    assert.equal(typeof domPointerId,'number','DOM pointer ID learned from actual trusted input, not guessed from CDP ID');
    assert.deepEqual(snapshot(await read(page,file)),original,row.host+' pointerdown alone leaves actual W02 state unchanged');
    row.pointerDown={domPointerId,cdpContactId:CONTACT_ID,isSeparateIdSource:true,event:down};
    const duration=18,steps=8;
    const excursionHit=await canvasHit(page,file,excursion.end.page);
    assert.ok(excursionHit.exactCanvas,row.host+' larger valid excursion remains on real canvas');
    for(let i=1;i<=steps;i++){
      const f=i/steps;
      await dispatchTouch(cdp,'touchMove',[{
        x:gesture.start.page.x+(excursion.end.page.x-gesture.start.page.x)*f,
        y:gesture.start.page.y+(excursion.end.page.y-gesture.start.page.y)*f
      }]);
      await page.waitForTimeout(duration);
    }
    assertT0(await waitRenderedSep(page,file,42,row.host+' held finger reaches valid d=42'),42,row.host+' real excursion while same contact active');
    for(let i=1;i<=steps;i++){
      const f=i/steps;
      await dispatchTouch(cdp,'touchMove',[{
        x:excursion.end.page.x+(gesture.end.page.x-excursion.end.page.x)*f,
        y:excursion.end.page.y+(gesture.end.page.y-excursion.end.page.y)*f
      }]);
      await page.waitForTimeout(duration);
    }
    const moved=await waitRenderedSep(page,file,34,row.host+' active handle geometry');
    const state=assertT0(moved,34,row.host+' actual edited geometry while touch remains active');
    events=await trace(page);
    const pointerMoves=events.filter(e=>e.type==='pointermove'&&e.isTrusted&&e.pointerType==='touch'&&e.targetCanvas&&e.pointerId===domPointerId);
    assert.ok(pointerMoves.length>=1,row.host+' one or more trusted native touch pointermoves reached canvas');
    const endMove=pointerMoves.findLast(e=>Math.hypot(e.clientX-gesture.end.page.x,e.clientY-gesture.end.page.y)<=3);
    assert.ok(endMove,row.host+' actual final native pointermove reached target point');
    assert.ok(endMove.seq>down.seq,row.host+' actual movement occurred after real pointerdown');
    const measuredMovePx=Math.max(...pointerMoves.map(p=>Math.hypot(p.clientX-down.clientX,p.clientY-down.clientY)));
    assert.ok(measuredMovePx>=8,row.host+' active geometry touch moved a meaningful measured CSS distance',{measuredMovePx});
    const captureEvent=events.find(e=>e.type==='gotpointercapture'&&e.isTrusted&&e.pointerType==='touch'&&
      e.targetCanvas&&e.pointerId===domPointerId);
    assert.ok(captureEvent&&captureEvent.seq>down.seq&&captureEvent.seq<endMove.seq,row.host+' actual canvas acquired pointer capture for geometry gesture');
    const liveCapture=await by(page,CANVAS(file)).evaluate((el,id)=>el.hasPointerCapture(id),domPointerId);
    assert.equal(events.some(e=>e.type==='pointerup'&&e.pointerId===domPointerId&&e.seq>down.seq),false,
      row.host+' touch contact remains active with no premature pointerup before cancellation');
    assert.equal(events.some(e=>e.type==='pointercancel'&&e.pointerId===domPointerId&&e.seq>down.seq),false,
      row.host+' touch contact has not already been canceled before requested touchCancel');
    assert.equal(liveCapture,true,row.host+' actual DOM canvas still owns active touch before cancel');
    assert.ok(endMove.captured,row.host+' actual last movement saw live pointer capture');
    assert.equal(state.rendered.slitSepCells,34,row.host+' meaningful geometry change d=30→34 committed before cancel');
    assert.deepEqual(state.rendered.geometry.apertures,expectedApertures(5,34),row.host+' moved aperture state independently recomputed');
    assert.equal(state.rendered.fieldTime,0,row.host+' physics field remains exactly at t=0 during geometry change');
    assert.equal(state.rendered.stepsRun,0,row.host+' solver remains unadvanced during geometry change');
    row.activeBeforeCancel={state:snapshot(moved),geometry:state.apertures,liveCapture,
      domPointerId,cdpContactId:CONTACT_ID,pointerDown:down,lastRealMove:endMove,measuredMovePx,
      gotPointerCapture:captureEvent,pointerMoveCount:pointerMoves.length,
      screenshot:await capture(page,(file?'file':'web')+'-geometry-active-d34',row)};
    const activeSnapshot=snapshot(moved),activeView=clone(moved.view),activeSeq=events.length;
    await dispatchTouch(cdp,'touchCancel',[]);contactActive=false;
    await waitEvent(page,'pointercancel',domPointerId);
    await waitEvent(page,'lostpointercapture',domPointerId);
    await page.waitForTimeout(250);
    await sync(page);
    const after=await read(page,file),afterTrace=await trace(page);
    const cancel=findEvent(afterTrace, 'pointercancel',domPointerId);
    const lost=findEvent(afterTrace,'lostpointercapture',domPointerId);
    assert.ok(cancel&&lost,row.host+' actual separate native cancel and lostcapture events');
    assert.ok(cancel.isTrusted&&cancel.pointerType==='touch'&&cancel.targetCanvas,row.host+' pointercancel is true trusted canvas touch');
    assert.ok(lost.isTrusted&&lost.pointerType==='touch'&&lost.targetCanvas,row.host+' lostpointercapture is distinct trusted canvas event');
    assert.ok(lost.seq>cancel.seq&&lost.time>=cancel.time,row.host+' lost capture follows cancellation as a separate event');
    const afterCancelMoves=afterTrace.filter(e=>e.pointerId===domPointerId&&e.isTrusted&&e.pointerType==='touch'&&
      e.type==='pointermove'&&e.seq>cancel.seq);
    const afterCancelUps=afterTrace.filter(e=>e.pointerId===domPointerId&&e.isTrusted&&e.pointerType==='touch'&&
      e.type==='pointerup'&&e.seq>cancel.seq);
    assert.deepEqual(afterCancelMoves,[],row.host+' no latent trusted touch movement after cancel');
    assert.deepEqual(afterCancelUps,[],row.host+' canceled native touch is not also treated as pointerup');
    const captureAfter=await by(page,CANVAS(file)).evaluate((el,id)=>el.hasPointerCapture(id),domPointerId);
    assert.equal(captureAfter,false,row.host+' browser released pointer capture after cancel');
    const finalState=assertT0(after,34,row.host+' after cancellation remains at last valid geometry');
    assert.deepEqual(snapshot(after),activeSnapshot,row.host+' cancellation preserves the complete rendered physical state');
    assert.deepEqual(finalState.apertures.expected,expectedApertures(5,34),row.host+' final aperture state remains independently valid');
    const {automatic:beforeAutomatic,...beforeGeometry}=activeView;
    const {automatic:afterAutomatic,...afterGeometry}=after.view;
    assert.deepEqual(afterGeometry,beforeGeometry,row.host+' exact camera coordinates and bounds did not move during cancel');
    if(!file){
      assert.equal(beforeAutomatic,false,'active geometry contact actually freezes automatic fitting');
      assert.equal(afterAutomatic,originalView.automatic,'cancel restores the original camera fitting mode after release');
    }else assert.equal(afterAutomatic,beforeAutomatic,'file camera fitting flag is invariant');
    row.cameraPolicy={beforeAutomatic,afterAutomatic,baselineAutomatic:originalView.automatic,transformUnchanged:true};
    row.afterCancel={state:snapshot(after),geometry:finalState.apertures,domPointerId,cdpContactId:CONTACT_ID,
      pointerCancel:cancel,lostPointerCapture:lost,postCancelMoves:afterCancelMoves,postCancelUps:afterCancelUps,
      hasPointerCapture:captureAfter,lastTouchSequenceAtCancel:activeSeq,
      screenshot:await capture(page,(file?'file':'web')+'-geometry-cancel-settled-d34',row)};
    row.events=afterTrace;
    const errs=Object.values(row.errors).flat();assert.deepEqual(errs,[],row.host+' no page/console/external HTTP/browser errors');
    assert.deepEqual(row.network,[],row.host+' no external network requests');
    row.status='PASS_SCOPED_ACTIVE_GEOMETRY_TOUCH_CANCEL_PRESERVES_LAST_STATE';
  }catch(e){
    row.status='HOLD';row.failure=String(e?.stack||e);
    if(opened){
      row.events=await trace(opened.page).catch(()=>[]);
      row.failureState=await read(opened.page,file).catch(()=>null);
      try{await capture(opened.page,(file?'file':'web')+'-geometry-cancel-failure',row);}catch{}
    }
  }finally{
    if(contactActive&&cdp)await dispatchTouch(cdp,'touchCancel',[]).catch(()=>{});
    if(cdp)await cdp.detach().catch(()=>{});
    if(opened)await opened.context.close().catch(()=>{});
  }
  if(opened){row.errors=opened.row.errors;row.network=opened.row.network;}
  return row;
}
async function exportFixture(){
  const out=path.join(OUT,'standalone-fdtd-double-slit-fast-r317.html');
  const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
    '--model='+MODEL,'--preset='+PRESET,'--out='+out],
    {cwd:ROOT,encoding:'utf8',timeout:300000,maxBuffer:8*1024*1024});
  if(!fs.existsSync(out))throw Error('Exact disconnected standalone export was not produced');
  const bytes=fs.readFileSync(out);
  report.export={status:'BUILT_ONCE_FOR_FILE_HOST',model:MODEL,preset:PRESET,bytes:bytes.length,sha256:SHA(bytes),
    stdout:stdout.trim().slice(-1200),file:path.relative(ROOT,out),url:pathToFileURL(out).href};
  return report.export;
}
async function main(){
  assert.equal(PRODUCT,PRODUCT_PIN,'Refusing any product except exact R317 product-equivalent baseline');
  await verifyProductPins();
  const plugin=fs.readFileSync(path.join(ROOT,'simulations/wave-2d-ripple-fdtd/plugin.ts'),'utf8');
  assert.ok(plugin.includes("id:'slit-sep'")&&plugin.includes("requiredLayer:'waveField'"),
    'Pinned plugin retains real model-local slit-separation handle and required wave layer');
  assert.ok(plugin.includes('if(s.t!==0||!s.geometry.valid)return []'),
    'Pinned geometry handle stays restricted to valid initial state');
  const gestureSource=fs.readFileSync(path.join(ROOT,'apps/web/src/components/SimulationStage.tsx'),'utf8');
  assert.ok(gestureSource.includes('canvas.setPointerCapture?.(e.pointerId)')&&gestureSource.includes('onPointerCancel={(e) => {'),
    'Pinned host handles trusted native capture and pointer cancellation');
  const provenancePath=path.join(DIST,'t02-build-provenance.json'),indexPath=path.join(DIST,'index.html');
  if(!fs.existsSync(provenancePath)||!fs.existsSync(indexPath))throw Error('Missing exact R317 Web build provenance');
  const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(entry=>{
    const full=path.join(dir,entry.name),rel=path.relative(DIST,full);
    return entry.isDirectory()?walk(full):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(full))]];
  });
  const provenance=JSON.parse(fs.readFileSync(provenancePath,'utf8'));
  const indexSha256=SHA(fs.readFileSync(indexPath)),distSha256=SHA(Buffer.from(JSON.stringify(walk(DIST))));
  const provenanceSourceMatches=provenance.source===PRODUCT||provenance.source===SOURCE;
  report.build={provenance,indexSha256,distSha256,acceptedSourceSHAs:[PRODUCT,SOURCE],
    sourceBlobPinsMatch:true,status:provenanceSourceMatches&&
      provenance.indexSha256===indexSha256&&provenance.distSha256===distSha256?'VERIFIED':'MISMATCH'};
  assert.equal(report.build.status,'VERIFIED','Web build must match byte-for-byte dist hashes and either exact R317 product SHA or this script-only checkout with exact R317 product blob pins');
  const started=await startDistServer();server=started.server;origin=started.origin;
  browser=await launchBrowser();report.browser=browser.version();report.webOrigin=origin;
  if(!WEB_ONLY)await exportFixture();
  else report.reusedEvidence.push({host:'disconnected file://',runId:48132215481,artifactId:16201165193,scope:'actual native active geometry cancellation; not rerun'});
  report.hosts.push(await runActiveCancel(false));
  if(!WEB_ONLY)report.hosts.push(await runActiveCancel(true));
  report.overall=report.hosts.length===(WEB_ONLY?1:2)&&report.hosts.every(h=>h.status==='PASS_SCOPED_ACTIVE_GEOMETRY_TOUCH_CANCEL_PRESERVES_LAST_STATE')?PASS:'HOLD';
}
try{await main();}
catch(e){report.overall='HOLD';report.fatal=String(e?.stack||e);}
finally{
  report.completedAt=new Date().toISOString();
  const file=path.join(OUT,'report.json');fs.writeFileSync(file,JSON.stringify(report,null,2)+'\n');
  fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(file))+'  report.json\n');
  process.stdout.write(JSON.stringify({overall:report.overall,source:SOURCE,product:PRODUCT,build:report.build,
    export:report.export,hosts:report.hosts.map(h=>({host:h.host,status:h.status,failure:h.failure,
      before:h.activeBeforeCancel?.state?.geometry,after:h.afterCancel?.state?.geometry,
      cancel:h.afterCancel?.pointerCancel?.type,lost:h.afterCancel?.lostPointerCapture?.type,
      screenshots:h.screenshots})),fatal:report.fatal,report:file},null,2)+'\n');
  if(browser)await browser.close().catch(()=>{});
  if(server)await new Promise(resolve=>server.close(resolve));
  if(report.overall!==PASS)process.exitCode=1;
}
