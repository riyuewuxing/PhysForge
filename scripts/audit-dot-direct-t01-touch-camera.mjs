#!/usr/bin/env node
/**
 * T01 Web-only native camera/direct-touch/layer qualification.
 *
 * Scope is intentionally Web-only. R221 already produced and verified the
 * standalone file-origin half; this run references that exact evidence rather
 * than regenerating the export or repeating its native-touch/layer checks.
 * The Web test uses only the authored cylinder-pin-detach preset. The
 * --web-hidden-only=true mode reuses R236's verified native camera/pin evidence
 * and exercises only the remaining apparatus-hidden no-op/invariance gate.
 *
 * No model physics matrix, build, Actions, local device or real apparatus use.
 * The model is a conceptual ideal-gas classroom simulation only.
 *
 * After an approved public build:
 *   node scripts/audit-dot-direct-t01-touch-camera.mjs
 *   [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t01-touch-camera-web]
 *   [--web-hidden-only=true]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const MODEL='thermo-piston-gas-laws', PRESET='cylinder-pin-detach';
const SOURCE_BASE='69201dfa05308a19e6ce1ea31949ddd95a213d96';
const CANVAS_ID='simulation-canvas';
const R=8.31446261815324, P_ATM=101325, G=9.8;
const DEFAULT={mode:'stop-pin-cylinder',molesN:.25,initialTempK:260,targetTempK:420,heatingRateKPerS:60,
  pistonAreaCm2:50,pistonMassKg:10,pinVolumeL:5,tubeTiltDeg:0,mercuryCm:20,tubeLengthCm:75,
  tankVolumeL:10,pumpDeltaVL:2,pumpStrokesK:3,pumpDirection:'extract'};
const PARAM_KEYS=Object.keys(DEFAULT);
const FILE_EVIDENCE={runId:48075025298,artifactId:16173662446,status:'PASS_SCOPED',
  verified:'Standalone file-origin pin-volume native touch 5.0→5.5 and apparatus-hidden touch no-op; two-contact camera path NOT_SUPPORTED.',
  reusePolicy:'Reference only. Do not regenerate the standalone HTML or rerun any file-origin action in this Web-only follow-up.'};
const WEB_CAMERA_PIN_EVIDENCE={runId:48078969594,artifactId:16177195386,status:'PASS_SCOPED_COMPONENTS',
  verified:'Web native two-contact camera gate completed and actual pin-volume native touch changed 5.0→5.5. The run stopped at a source-side authored-parameter comparison false-positive before hidden-layer testing.',
  reusePolicy:'In --web-hidden-only mode, reuse these exact camera/pin results and do not repeat either gesture.'};
const args=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
if(args.help==='true'){console.log('Web-only. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t01-touch-camera-web --web-hidden-only=true');process.exit(0);}
const OUT=path.resolve(args.out||'artifacts/direct-t01-touch-camera-web');fs.mkdirSync(OUT,{recursive:true});
const report={mission:'T01 Web-only native camera/direct-touch/hidden-apparatus gate',sourceBase:SOURCE_BASE,
  model:MODEL,preset:PRESET,hostScope:['Web only'],fileEvidenceReused:FILE_EVIDENCE,
  webCameraPinEvidenceReused:WEB_CAMERA_PIN_EVIDENCE,
  priorEvidenceReused:'R221 file-origin evidence and R236 Web camera/pin evidence are reusable; no other T01 physics or stock row is replayed.',
  geometryOracle:{handle:'pin-volume',requiredLayer:'apparatus',baselineL:5,targetL:5.5,bottomWorldY:-.96,
    maxVolumeL:'max(10, n R max(T0,Ttarget) 1000 / (P_ATM + m g / A)) × 1.08',
    scaleWorldYPerL:'1.74 / maxVolumeL'},
  input:{expectedBuildSha:process.env.PHYSFORGE_BUILD_SHA||null,runnerHead:null,webOrigin:null},
  web:{status:'PENDING',camera:{status:'PENDING'},directTouch:{status:'PENDING'},hiddenLayerNoOp:{status:'PENDING'},errors:null},
  artifacts:[],completedAt:null};
let browser=null,site=null,failed=[];
function hashFile(f){return createHash('sha256').update(fs.readFileSync(f)).digest('hex');}
function gitHead(){try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function must(ok,label,actual){if(!ok)throw new Error(label+(actual===undefined?'':': '+JSON.stringify(actual)));}
function close(actual,expected,tol,label){must(Number.isFinite(actual)&&Math.abs(actual-expected)<=tol,label,{actual,expected,tolerance:tol});}
const canvas=page=>page.getByTestId(CANVAS_ID);
async function data(page,name){const raw=await canvas(page).getAttribute('data-'+name);must(raw,'Web canvas missing data-'+name);return JSON.parse(raw);}
async function thermo(page){return data(page,'thermo-rendered');}
async function targets(page){return data(page,'thermo-direct-targets');}
async function view(page){return data(page,'thermo-direct-viewport');}
function authoredParams(s){return Object.fromEntries(PARAM_KEYS.map(k=>[k,s[k]]));}
function physical(s){return {authored:authoredParams(s),observed:{mode:s.mode,pinVolumeL:s.pinVolumeL,molesN:s.molesN,
  initialTempK:s.initialTempK,targetTempK:s.targetTempK,volumeL:s.volumeL,pressureKPa:s.pressureKPa,
  temperatureK:s.temperatureK,outerTime:s.outerTime,pvHistory:s.pvHistory,events:s.events}};}
function worldToScreen(v,world){
  const ppm=Math.max(1,Math.min(v.width,v.height))*.24*v.scale;
  return{x:v.width*.45+v.offsetX+world.x*ppm,y:v.height*.5+v.offsetY-world.y*ppm};
}
async function pagePoint(c,local,v){
  const r=await c.evaluate(e=>e.getBoundingClientRect().toJSON());
  return{x:r.left+local.x*r.width/v.width,y:r.top+local.y*r.height/v.height};
}
async function canvasHitTests(page,points){
  return page.evaluate(({id,points})=>{
    const c=document.querySelector('[data-testid="'+id+'"]'),r=c?.getBoundingClientRect();
    return points.map(p=>{
      const t=document.elementFromPoint(p.x,p.y);
      return{id:p.id??null,label:p.label??null,x:p.x,y:p.y,targetCanvas:t===c,insideCanvasRect:!!r&&p.x>=r.left&&p.x<=r.right&&p.y>=r.top&&p.y<=r.bottom,
        targetTag:t?.tagName||null,targetTestId:t?.getAttribute?.('data-testid')||null,
        targetClass:typeof t?.className==='string'?t.className:null,
        canvasRect:r?{x:r.x,y:r.y,width:r.width,height:r.height}:null};
    });
  },{id:CANVAS_ID,points});
}
async function assertCanvasHit(page,point,label){
  const hit=(await canvasHitTests(page,[{label,...point}]))[0];
  must(hit.targetCanvas&&hit.insideCanvasRect,label+' must target the actual Web canvas',{hit});
  return hit;
}
function setTouchTrace(page){
  return page.evaluate(id=>{
    const types=['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel'];
    if(window.__pfTouchListener)for(const t of types)document.removeEventListener(t,window.__pfTouchListener,true);
    window.__pfTouchCanvasId=id;window.__pfTouchTrace=[];
    window.__pfTouchListener=e=>{
      if(e.pointerType!=='touch')return;
      const c=document.querySelector('[data-testid="'+window.__pfTouchCanvasId+'"]');
      window.__pfTouchTrace.push({type:e.type,trusted:e.isTrusted,pointerType:e.pointerType,pointerId:e.pointerId,
        x:e.clientX,y:e.clientY,targetCanvas:e.target===c,targetTestId:e.target?.getAttribute?.('data-testid')||null,
        captured:!!c?.hasPointerCapture?.(e.pointerId),time:performance.now()});
    };
    for(const t of types)document.addEventListener(t,window.__pfTouchListener,true);
  },CANVAS_ID);
}
async function trace(page){return page.evaluate(()=>window.__pfTouchTrace||[]);}
async function clearTrace(page){await page.evaluate(()=>{window.__pfTouchTrace=[];});}
function inHandleKeepout(p,handles,radius=44){
  return handles.some(h=>h.screen&&Math.hypot(p.x-h.screen.x,p.y-h.screen.y)<radius);
}
function pinchPath(a,b,ratio=1.3,steps=8){
  const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2,dx=(b.x-a.x)/2,dy=(b.y-a.y)/2,rows=[];
  for(let i=0;i<=steps;i++){
    const f=1+(ratio-1)*i/steps;
    rows.push([{x:cx-dx*f,y:cy-dy*f},{x:cx+dx*f,y:cy+dy*f}]);
  }
  return rows;
}
async function freePinchPair(page,v,rect,handles){
  const rejected=[];
  for(const fy of [.12,.18,.24,.32,.50,.68,.76,.82,.88]){
    for(const fx of [.12,.18,.24,.32,.50,.68,.76,.82,.88]){
      for(const [dx,dy] of [[48,0],[42,12],[42,-12],[0,48],[0,56]]){
        const a={x:fx*v.width-dx/2,y:fy*v.height-dy/2},b={x:fx*v.width+dx/2,y:fy*v.height+dy/2};
        if(a.x<12||b.x>v.width-12||a.y<12||b.y>v.height-12)continue;
        const path=pinchPath(a,b,1.3,8);
        if(path.flat().some(p=>inHandleKeepout(p,handles)))continue;
        const toPage=p=>({x:rect.x+p.x*rect.width/v.width,y:rect.y+p.y*rect.height/v.height});
        const pagePath=path.flat().map((p,i)=>({...toPage(p),id:'step-'+i}));
        const hits=await canvasHitTests(page,pagePath);
        if(hits.every(h=>h.targetCanvas&&h.insideCanvasRect))
          return{a:{...toPage(a),id:41},b:{...toPage(b),id:42},localA:a,localB:b,
            path:pinchPath(toPage(a),toPage(b),1.3,8),hits,rejectedCandidates:rejected.slice(0,12)};
        if(rejected.length<12)rejected.push({points:pagePath,hits});
      }
    }
  }
  throw new Error('No safe two-contact path remained after actual elementFromPoint/Canvas-bounds filtering: '+JSON.stringify(rejected));
}
async function touchDispatch(cdp,type,points=[]){
  await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({x:Math.round(p.x),y:Math.round(p.y),id:p.id,
    radiusX:2,radiusY:2,rotationAngle:0,force:.8})),modifiers:0});
}
async function waitForCanvasDowns(page,count,timeout=4000){
  try{await page.waitForFunction(count=>{
    const e=window.__pfTouchTrace||[],d=e.filter(x=>x.type==='pointerdown'&&x.trusted&&x.pointerType==='touch'&&x.targetCanvas);
    return new Set(d.map(x=>x.pointerId)).size>=count;
  },count,{timeout});}
  catch(e){throw new Error('Trusted Web canvas touch pointerdown count '+count+' absent: '+String(e)+' trace='+JSON.stringify(await trace(page)));}
}
async function captureState(page,ids){
  return page.evaluate(({id,ids})=>{
    const c=document.querySelector('[data-testid="'+id+'"]'),e=window.__pfTouchTrace||[];
    return ids.map(pointerId=>({pointerId,hasPointerCapture:!!c?.hasPointerCapture?.(pointerId),
      gotPointerCapture:e.some(q=>q.type==='gotpointercapture'&&q.trusted&&q.pointerType==='touch'&&q.targetCanvas&&q.pointerId===pointerId&&q.captured)}));
  },{id:CANVAS_ID,ids});
}
async function waitCapture(page,ids,timeout=2000){
  await page.waitForFunction(({id,ids})=>{
    const c=document.querySelector('[data-testid="'+id+'"]'),e=window.__pfTouchTrace||[];
    return ids.every(id=>!!c?.hasPointerCapture?.(id)&&e.some(q=>q.type==='gotpointercapture'&&q.trusted&&q.pointerType==='touch'&&q.targetCanvas&&q.pointerId===id&&q.captured));
  },{id:CANVAS_ID,ids},{timeout});
}
async function nativePinch(cdp,page,pair){
  const touchEnv=await page.evaluate(()=>({
    maxTouchPoints:navigator.maxTouchPoints,hasTouchEvent:'ontouchstart'in window,
    pointerCoarse:matchMedia('(pointer: coarse)').matches
  }));
  must(touchEnv.maxTouchPoints>=2,'Web Chromium touch emulation does not expose two points',touchEnv);
  await clearTrace(page);
  let active=false,first={...pair.a},second={...pair.b},nudge1=null,nudge2=null;
  try{
    await touchDispatch(cdp,'touchStart',[first]);active=true;
    await waitForCanvasDowns(page,1);
    let downs=(await trace(page)).filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
    must(downs.length>=1,'First trusted contact did not hit actual Web canvas',{downs,hits:pair.hits,trace:await trace(page)});
    const id1=downs.at(-1).pointerId;
    let cap=await captureState(page,[id1]);
    if(!cap[0]?.hasPointerCapture||!cap[0]?.gotPointerCapture){
      nudge1={...first,x:first.x+1,y:first.y+1};
      const hit=(await canvasHitTests(page,[{label:'first-capture-nudge',...nudge1}]))[0];
      must(hit.targetCanvas&&hit.insideCanvasRect,'One-pixel capture nudge left actual canvas',{hit});
      await touchDispatch(cdp,'touchMove',[nudge1]);first=nudge1;
      await page.waitForTimeout(60);cap=await captureState(page,[id1]);
    }
    must(cap[0]?.hasPointerCapture&&cap[0]?.gotPointerCapture,'First ordered touch lacks observed Canvas pointer capture',{cap,trace:await trace(page),hits:pair.hits,nudge1});
    const secondHit=(await canvasHitTests(page,[{label:'second-contact',...second}]))[0];
    must(secondHit.targetCanvas&&secondHit.insideCanvasRect,'Second prefiltered contact no longer targets Canvas',{secondHit});
    await touchDispatch(cdp,'touchStart',[first,second]);
    await waitForCanvasDowns(page,2);
    downs=(await trace(page)).filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
    const ids=[...new Set(downs.map(e=>e.pointerId))].slice(0,2);
    must(downs.length>=2&&ids.length===2,'Two ordered trusted contact downs did not both land on Web canvas',{downs,hits:pair.hits});
    cap=await captureState(page,ids);
    if(!cap.every(e=>e.hasPointerCapture&&e.gotPointerCapture)){
      nudge2={first:{...first,x:first.x+1,y:first.y+1},second:{...second,x:second.x+1,y:second.y+1}};
      const hits=await canvasHitTests(page,[{label:'first-capture-nudge',...nudge2.first},{label:'second-capture-nudge',...nudge2.second}]);
      must(hits.every(h=>h.targetCanvas&&h.insideCanvasRect),'Capture nudge left actual canvas',{hits});
      await touchDispatch(cdp,'touchMove',[nudge2.first,nudge2.second]);
      first=nudge2.first;second=nudge2.second;
      await page.waitForTimeout(60);cap=await captureState(page,ids);
    }
    must(cap.length===2&&cap.every(e=>e.hasPointerCapture&&e.gotPointerCapture),
      'Both trusted contacts lack actual pointer capture before pinch',{cap,trace:await trace(page),hits:pair.hits});
    const cameraBefore=await view(page),physicsBefore=physical(await thermo(page));
    const pPath=pinchPath(first,second,1.3,8);
    for(let i=1;i<pPath.length;i++){
      const points=pPath[i];
      const hits=await canvasHitTests(page,points.map((p,j)=>({label:'pinch-'+i+'-'+j,...p})));
      must(hits.every(h=>h.targetCanvas&&h.insideCanvasRect),'Pinch motion left the DOM-verified canvas',{hits});
      await touchDispatch(cdp,'touchMove',[{...points[0],id:first.id},{...points[1],id:second.id}]);
      await page.waitForTimeout(25);
    }
    await touchDispatch(cdp,'touchEnd',[]);active=false;await page.waitForTimeout(200);
    const cameraAfter=await view(page),physicsAfter=physical(await thermo(page)),events=await trace(page);
    const downsFinal=events.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch');
    const captures=events.filter(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.captured);
    const ups=events.filter(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch');
    must(downsFinal.length>=2&&new Set(downsFinal.map(e=>e.pointerId)).size>=2&&downsFinal.every(e=>e.targetCanvas),
      'Two distinct trusted touch downs on the actual Web canvas were not observed',{downsFinal,events});
    must(captures.length>=2&&new Set(captures.map(e=>e.pointerId)).size>=2&&captures.every(e=>e.targetCanvas),
      'Both trusted Web touch contacts were not independently captured',{captures,events});
    must(ups.length>=2&&new Set(ups.map(e=>e.pointerId)).size>=2&&ups.every(e=>e.targetCanvas),
      'Both trusted Web touch contacts were not independently released',{ups,events});
    must(Math.abs(cameraAfter.scale-cameraBefore.scale)>.03,'Two-contact Web pinch did not produce a measurable scale change',{cameraBefore,cameraAfter});
    must(JSON.stringify(physicsBefore)===JSON.stringify(physicsAfter),'Native camera pinch changed T01 thermodynamic state',{physicsBefore,physicsAfter});
    return{status:'PASS',touchEnvironment:touchEnv,selectedPair:{a:pair.a,b:pair.b,domHits:pair.hits,rejectedCandidates:pair.rejectedCandidates},
      startup:{firstPointerDown:downsFinal[0],orderedDistinctPointerIds:[...new Set(downsFinal.map(e=>e.pointerId))].slice(0,2),nudge1,nudge2},
      pointerLifecycle:{downs:downsFinal,captures,ups},cameraBefore,cameraAfter,scaleDelta:cameraAfter.scale-cameraBefore.scale,
      physicsInvariant:true,events};
  }finally{
    if(active)await touchDispatch(cdp,'touchCancel',[]).catch(()=>{});
  }
}
function targetPinWorld(startState,handle,targetL){
  const areaM2=startState.pistonAreaCm2*1e-4;
  const peq=P_ATM+startState.pistonMassKg*G/areaM2;
  const vmax=Math.max(10,startState.molesN*R*Math.max(startState.initialTempK,startState.targetTempK)*1000/peq)*1.08;
  const dyPerL=1.74/vmax;
  const expectedStart=-.96+startState.pinVolumeL*dyPerL;
  close(handle.world.y,expectedStart,1e-9,'R214 runtime pin world position differs from authored cylinder geometry');
  return{world:{x:handle.world.x,y:-.96+targetL*dyPerL},dyPerL,maxVolumeL:vmax,expectedStartY:expectedStart};
}
async function nativeDirectTouch(cdp,page,start,end){
  const hits=await canvasHitTests(page,[{label:'handle-start',...start},{label:'handle-end',...end}]);
  must(hits.every(h=>h.targetCanvas&&h.insideCanvasRect),'Native pin touch endpoint misses canvas',{hits});
  await clearTrace(page);
  let active=false,point={...start},nudge=null;
  try{
    await touchDispatch(cdp,'touchStart',[{...point,id:51}]);active=true;
    await waitForCanvasDowns(page,1);
    let events=await trace(page),down=events.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
    must(down,'Actual direct pin touch did not begin on Web canvas',{events,hits});
    let cap=await captureState(page,[down.pointerId]);
    const length=Math.hypot(end.x-start.x,end.y-start.y);
    const ux=length?((end.x-start.x)/length):0,uy=length?((end.y-start.y)/length):0;
    if(!cap[0]?.hasPointerCapture||!cap[0]?.gotPointerCapture){
      nudge={x:start.x+ux,y:start.y+uy,id:51};
      const h=(await canvasHitTests(page,[{label:'pin-handle-capture-nudge',...nudge}]))[0];
      must(h.targetCanvas&&h.insideCanvasRect,'Direct-touch capture nudge left canvas',{h});
      await touchDispatch(cdp,'touchMove',[nudge]);point=nudge;await page.waitForTimeout(60);
      cap=await captureState(page,[down.pointerId]);
    }
    must(cap[0]?.hasPointerCapture&&cap[0]?.gotPointerCapture,'Direct pin touch did not capture the trusted pointer',{cap,events:await trace(page)});
    const steps=6;
    for(let i=1;i<=steps;i++){
      const q=i/steps,p={id:51,x:start.x+(end.x-start.x)*q,y:start.y+(end.y-start.y)*q};
      const h=(await canvasHitTests(page,[{label:'pin-drag-'+i,...p}]))[0];
      must(h.targetCanvas&&h.insideCanvasRect,'Direct pin touch left actual canvas',{h});
      await touchDispatch(cdp,'touchMove',[p]);await page.waitForTimeout(35);
    }
    await touchDispatch(cdp,'touchEnd',[]);active=false;await page.waitForTimeout(120);
    events=await trace(page);
    const up=events.find(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId);
    const captured=events.find(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===down.pointerId&&e.captured);
    must(down.targetCanvas&&captured?.targetCanvas&&up?.targetCanvas,'Direct touch lifecycle did not stay on actual canvas',{down,captured,up,events});
    return{pointerDown:down,capturedPointer:captured,pointerUp:up,nudge,from:start,to:end,hits,events};
  }finally{
    if(active)await touchDispatch(cdp,'touchCancel',[]).catch(()=>{});
  }
}
async function nativeHiddenTap(cdp,page,point){
  const hit=(await canvasHitTests(page,[{label:'hidden-former-handle',...point}]))[0];
  must(hit.targetCanvas&&hit.insideCanvasRect,'Hidden handle coordinate no longer maps to the canvas',{hit});
  await clearTrace(page);
  let active=false;
  try{
    await touchDispatch(cdp,'touchStart',[{...point,id:61}]);active=true;await page.waitForTimeout(40);
    await touchDispatch(cdp,'touchEnd',[]);active=false;await page.waitForTimeout(120);
    const events=await trace(page),down=events.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch');
    must(down&&down.targetCanvas,'Hidden-layer negative control did not deliver a trusted touch to the canvas',{hit,events});
    return{pointerDown:down,hit,events};
  }finally{if(active)await touchDispatch(cdp,'touchCancel',[]).catch(()=>{});}
}
async function canvasBackingHash(c){
  const data=await c.evaluate(el=>el.toDataURL('image/png'));
  return createHash('sha256').update(Buffer.from(data.slice(data.indexOf(',')+1),'base64')).digest('hex');
}
async function screenshot(page,c,label){
  const file=path.join(OUT,label+'.png'),bytes=await page.screenshot({path:file,fullPage:true});
  const entry={label,path:file,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,
    canvasBackingSha256:await canvasBackingHash(c)};
  report.artifacts.push(entry);return entry;
}
async function waitParams(page,expected){
  await page.waitForFunction(({id,expected})=>{
    const c=document.querySelector('[data-testid="'+id+'"]');
    try{const s=JSON.parse(c?.dataset.thermoRendered||'null');return s&&Object.entries(expected).every(([k,v])=>s[k]===v);}
    catch{return false;}
  },{id:CANVAS_ID,expected},{timeout:12000});
}
async function getLayerCheckbox(page){
  const details=page.locator('[data-testid="right-control-panel"] details').filter({hasText:'更多参数与图层'}).first();
  await details.waitFor({state:'visible',timeout:10000});
  if(!(await details.evaluate(e=>e.open)))await details.locator('summary').click();
  const box=details.locator('label').filter({hasText:'实际状态装置图'}).locator('input[type="checkbox"]');
  must(await box.count()===1,'Web apparatus layer checkbox missing');
  return box;
}
async function runWeb(origin){
  report.input.webOrigin=origin;report.input.runnerHead=gitHead();
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,locale:'zh-CN',hasTouch:true,offline:false,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  let cdp=null;
  const errors={page:[],console:[],external:[]};report.web.errors=errors;
  page.on('pageerror',e=>errors.page.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.console.push(m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(origin).origin)errors.external.push(r.url());});
  await context.route('**/*',route=>{
    const u=new URL(route.request().url());
    if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(origin).origin){errors.external.push(u.href);return route.abort();}
    return route.continue();
  });
  try{
    cdp=await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    report.web.touchEmulation={status:'CONFIGURED_BEFORE_NAVIGATION',maxTouchPoints:2,samePageSessionUsedForAllTouchEvents:true};
    await page.goto(origin+'/PhysForge/?model='+MODEL,{waitUntil:'domcontentloaded',timeout:30000});
    await page.waitForFunction(id=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL,{timeout:30000});
    const c=canvas(page);await c.waitFor({state:'visible'});await c.scrollIntoViewIfNeeded();
    const presetSelect=page.getByTestId('preset-select');must(await presetSelect.count()===1,'Web preset selector missing');
    await presetSelect.selectOption(PRESET);
    await page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      try{const s=JSON.parse(c?.dataset.thermoRendered||'null');return s?.mode==='stop-pin-cylinder'&&s.pinVolumeL===5;}
      catch{return false;}
    },CANVAS_ID,{timeout:20000});
    await setTouchTrace(page);
    const initial=await thermo(page),d0=await targets(page),v0=await view(page),box0=await c.boundingBox();
    must(box0,'Web canvas bounding rectangle missing');
    const canvasInfo=await c.evaluate(e=>({width:e.clientWidth,height:e.clientHeight,backingWidth:e.width,backingHeight:e.height}));
    for(const [key,value] of Object.entries(DEFAULT))must(initial[key]===value,'Web authored cylinder-pin-detach baseline mismatch '+key,{actual:initial[key],expected:value});
    must(d0.time===0&&!d0.playing&&d0.scrub===null&&!d0.masked&&d0.layers.includes('apparatus'),
      'Web stock not at reset-time visible-apparatus state',d0);
    must(d0.handles?.length===1&&d0.handles[0].id==='pin-volume','Web stock should expose only the pin-volume handle',d0.handles);
    must([v0.width,v0.height,v0.scale,v0.offsetX,v0.offsetY].every(Number.isFinite)&&v0.width>0&&v0.height>0&&v0.scale>0,
      'Web direct viewport invalid',v0);
    report.web.identity={modelId:MODEL,preset:PRESET,canvas:canvasInfo,viewport:v0,layerIds:d0.layers,visibleHandle:d0.handles[0]};
    report.web.baselinePhysical=physical(initial);await screenshot(page,c,'web-stock-before');
    let s=initial,d=d0,v=v0;
    if(args['web-hidden-only']==='true'){
      report.web.camera={status:'REUSED_R236_PASS',evidence:WEB_CAMERA_PIN_EVIDENCE};
      report.web.directTouch={status:'REUSED_R236_PASS',evidence:WEB_CAMERA_PIN_EVIDENCE};
    }else{
      const pair=await freePinchPair(page,v0,box0,d0.handles);
      report.web.camera={status:'RUNNING',candidatePair:{a:pair.a,b:pair.b,hits:pair.hits,rejectedCandidates:pair.rejectedCandidates}};
      const cameraResult=await nativePinch(cdp,page,pair);
      report.web.camera=cameraResult;
      await screenshot(page,c,'web-after-native-camera-pinch');
      s=await thermo(page);d=await targets(page);v=await view(page);
      must(d.time===0&&!d.playing&&d.scrub===null&&!d.masked&&d.layers.includes('apparatus')&&d.handles.some(h=>h.id==='pin-volume'),
        'Web transformed camera lost the honest editable pin handle',d);
      const before=physical(s),beforeAuthored=authoredParams(s),handle=d.handles.find(h=>h.id==='pin-volume');
      const target=targetPinWorld(s,handle,5.5),start=await pagePoint(c,handle.screen,v);
      const end=await pagePoint(c,worldToScreen(v,target.world),v),canvasBox=await c.boundingBox();
      const direct=await nativeDirectTouch(cdp,page,start,end);
      await waitParams(page,{pinVolumeL:5.5});
      s=await thermo(page);d=await targets(page);
      const afterAuthored=authoredParams(s);
      const changed=Object.fromEntries(PARAM_KEYS.filter(k=>beforeAuthored[k]!==afterAuthored[k])
        .map(k=>[k,{before:beforeAuthored[k],after:afterAuthored[k]}]));
      must(JSON.stringify(Object.keys(changed))===JSON.stringify(['pinVolumeL']),
        'Web native pin touch changed unrelated authored inputs from complete like-for-like snapshots',{beforeAuthored,afterAuthored,changed});
      close(s.volumeL,5.5,2e-8,'Web direct pin geometry did not update reset-time cylinder volume');
      must(s.outerTime===0,'Web direct pin touch advanced physical time',s.outerTime);
      const after=physical(s);
      report.web.directTouch={status:'PASS',before,after,beforeAuthored,afterAuthored,onlyAuthoredParameterChanged:changed,
        geometry:target,gesture:direct,cameraAfterTouch:await view(page)};
      await screenshot(page,c,'web-after-transformed-native-pin-touch');
    }
    const checkbox=await getLayerCheckbox(page);
    must(await checkbox.isChecked(),'Apparatus should be visible before layer negative control');
    await page.waitForTimeout(120);
    const visibleView=await view(page),visibleTargets=await targets(page),visibleHandle=visibleTargets.handles.find(h=>h.id==='pin-volume');
    must(visibleHandle,'Pin handle missing before layer hide',visibleTargets);
    const visiblePoint=await pagePoint(c,visibleHandle.screen,visibleView),visibleState=physical(await thermo(page)),visibleHash=await canvasBackingHash(c);
    await checkbox.uncheck();
    await page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      try{const d=JSON.parse(c?.dataset.thermoDirectTargets||'null');return d&&!d.layers.includes('apparatus')&&!d.handles.some(h=>h.id==='pin-volume');}
      catch{return false;}
    },CANVAS_ID,{timeout:8000});
    const hidden=await targets(page),hiddenHash=await canvasBackingHash(c);
    must(!hidden.layers.includes('apparatus')&&!hidden.handles.some(h=>h.id==='pin-volume'),
      'Hidden apparatus must remove its actual pin handle from direct targets',hidden);
    const hiddenPoint=visiblePoint;
    await screenshot(page,c,'web-apparatus-hidden');
    const hiddenTouch=await nativeHiddenTap(cdp,page,hiddenPoint);
    await page.waitForTimeout(120);
    const afterHidden=await thermo(page),afterHiddenPhysical=physical(afterHidden),hiddenView=await view(page);
    must(JSON.stringify(afterHiddenPhysical)===JSON.stringify(visibleState),
      'Native touch at former painted handle changed physical parameters/readouts', {before:visibleState,after:afterHiddenPhysical});
    must(JSON.stringify(hiddenView)===JSON.stringify(visibleView),'Hidden-layer no-op changed camera',{before:visibleView,after:hiddenView});
    await checkbox.check();
    await page.waitForFunction(id=>{
      const c=document.querySelector('[data-testid="'+id+'"]');
      try{const d=JSON.parse(c?.dataset.thermoDirectTargets||'null');return d&&d.layers.includes('apparatus')&&d.handles.some(h=>h.id==='pin-volume');}
      catch{return false;}
    },CANVAS_ID,{timeout:8000});
    const restored=await targets(page),restoredPhysical=physical(await thermo(page)),restoredHash=await canvasBackingHash(c);
    must(JSON.stringify(restoredPhysical)===JSON.stringify(visibleState),'Restoring apparatus layer changed physical state',{visibleState,restoredPhysical});
    must(hiddenHash!==restoredHash,'Apparatus hide/restore did not change the actual Canvas pixels',{hiddenHash,restoredHash});
    report.web.hiddenLayerNoOp={status:'PASS',layerId:'apparatus',hiddenLayers:hidden.layers,hiddenHandles:hidden.handles.map(h=>h.id),
      formerHandleScreen:visibleHandle.screen,hiddenTouch,unchangedPhysical:afterHiddenPhysical,cameraUnchanged:true,
      canvasBackingSha256:{visible:visibleHash,hidden:hiddenHash,restored:restoredHash},restoredHandle:restored.handles.find(h=>h.id==='pin-volume')};
    await screenshot(page,c,'web-apparatus-restored');
    must(errors.page.length===0&&errors.external.length===0,'Web browser errors or blocked external requests occurred',errors);
    report.web.status='PASS_SCOPED_WEB_ONLY';
  }catch(error){
    report.web.status='HOLD';report.web.failure=String(error?.stack||error);
    failed.push(String(error?.message||error));
    try{await screenshot(page,canvas(page),'web-failure-state');}catch{}
  }finally{if(cdp)await cdp.detach();await context.close();}
}
async function main(){
  const requested=args['web-origin']?args['web-origin'].replace(/\/$/,''):null;
  site=requested?null:await startDistServer();const webOrigin=requested||site.origin;
  report.input.webOrigin=webOrigin;report.input.runnerHead=gitHead();
  browser=await launchBrowser();
  await runWeb(webOrigin);
}
try{await main();}
catch(error){failed.push('runner: '+String(error?.stack||error));report.runnerFailure=String(error?.stack||error);}
finally{
  report.completedAt=new Date().toISOString();
  report.status=failed.length?'HOLD':'PASS_SCOPED_WEB_ONLY';
  report.failures=failed;
  const reportPath=path.join(OUT,'report.json');fs.writeFileSync(reportPath,JSON.stringify(report,null,2));
  console.log(JSON.stringify({status:report.status,report:reportPath,fileEvidenceReused:FILE_EVIDENCE,
    web:{status:report.web.status,camera:report.web.camera?.status,directTouch:report.web.directTouch?.status,hiddenLayerNoOp:report.web.hiddenLayerNoOp?.status}},null,2));
  if(browser)await browser.close();
  if(site?.server)await new Promise(resolve=>site.server.close(resolve));
  if(failed.length)process.exitCode=1;
}
