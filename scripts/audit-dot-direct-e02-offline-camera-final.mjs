#!/usr/bin/env node
/**
 * E02 standalone camera-only audit. Requires an exact public single-file
 * export and the model-local capacitorSlice camera opt-in in SingleFileApp.
 * One real paused Single Step prepares a finite t>0 state; then native
 * background pan, cursor-anchored wheel, two-contact browser pinch and a
 * separate camera reset must preserve the complete rendered physical state.
 *
 * Run in the approved public cloud runner at the exact source checkout:
 *   PHYSFORGE_PRODUCT_SHA=<40-hex-source-sha> \
 *   node scripts/audit-dot-direct-e02-offline-camera-final.mjs
 *
 * This may invoke the existing public standalone exporter for one E02 HTML
 * fixture. It opens no Web host and does not invoke Actions or user devices.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {launchBrowser} from './visual-audit.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const MODEL='em-capacitor-millikan';
const PRESET='millikan-oil-drop-balance';
const FLAGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{const i=x.indexOf('=');return[i<0?x.slice(2):x.slice(2,i),i<0?'true':x.slice(i+1)];}));
const PINCH_RESET_ONLY=FLAGS['pinch-reset-only']==='true';
const OUT=path.resolve(ROOT,'artifacts/dot-direct-e02-offline-camera-final');
const SHA=bytes=>createHash('sha256').update(bytes).digest('hex');
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||'').trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'})).trim();
const SOURCES=[
 'simulations/em-capacitor-millikan/PHYSICS_SPEC.md',
 'simulations/em-capacitor-millikan/engine.ts',
 'simulations/em-capacitor-millikan/plugin.ts',
 'simulations/em-capacitor-millikan/layout.ts',
 'simulations/em-capacitor-millikan/presets.ts',
 'apps/singlefile-exporter/src/SingleFileApp.tsx',
 'scripts/audit-dot-direct-e02-offline-camera-final.mjs'
];
const report={
 schema:'physforge.dot-direct.e02-offline-camera-final.v1',
 scope:'One disconnected millikan-oil-drop-balance standalone fixture; native background pan, cursor-anchored wheel zoom, two real browser touch contacts/pinch, and separate camera reset. No direct physics parameter is changed.',
 model:MODEL,preset:PRESET,runMode:PINCH_RESET_ONLY?'pinch-reset-only':'full-camera-delta',host:'actual disconnected file:// SingleFile HTML',
 productSource:PRODUCT_SOURCE||'MISSING_ENV_PHYSFORGE_PRODUCT_SHA',sourceCommit:SOURCE_COMMIT,
 sourceFiles:[],sourceContract:null,export:null,browser:null,fixture:null,
 limitations:[
  'Exactly one native Single Step prepares a paused t>0 physical state; this is not a dynamic/settling or measurement claim.',
  'Every camera action is checked against the complete stable data-capacitor-rendered object and must change no physical input, state, time, output, or formula.',
  'Two contacts use Chromium CDP as trusted browser touch events, not physical touchscreen hardware.',
  'Only this authored classroom preset and standalone 1440×900 CSS viewport/DPR 1 are covered.',
  'Earlier standalone direct-input/layer/time-gate evidence is reused, not replayed; this script covers camera-only interactions.',
  'No Web host, other browser engine, mobile/high-DPI/fullscreen/projector, BYOK, physical-device, full E02 A–G, or whole-model acceptance is claimed.'
 ],
 openGates:['Run once in the approved public cloud runner on the exact product source; verify product/test/artifact identity and review its evidence before any formal closure.'],
 status:'HOLD'
};
fs.mkdirSync(OUT,{recursive:true});

function close(actual,expected,tolerance,label){
 assert.ok(Number.isFinite(actual)&&Number.isFinite(expected)&&Math.abs(actual-expected)<=tolerance,
  label+': got '+actual+', expected '+expected+' ± '+tolerance);
}
function assertView(v,label){
 assert.ok(v&&Number.isFinite(v.width)&&Number.isFinite(v.height)&&v.width>0&&v.height>0,
  label+' has a measured positive model viewport');
 assert.ok(Number.isFinite(v.scale)&&v.scale>0&&Number.isFinite(v.offsetX)&&Number.isFinite(v.offsetY),
  label+' camera is finite');
}
function physicalSnapshot(rendered){
 assert.ok(rendered&&typeof rendered==='object','actual capacitorRendered state exists');
 return JSON.parse(JSON.stringify(rendered));
}
function assertPhysicalSame(actual,baseline,label){
 assert.deepEqual(physicalSnapshot(actual),baseline,label+' changed no rendered physical input/state/output; camera is measured separately');
}
function stateDigest(rendered,parameters){
 return SHA(Buffer.from(JSON.stringify({rendered:physicalSnapshot(rendered),parameters})));
}
async function inputSnapshot(page){
 return page.locator('[data-testid^="sf-param-"]').evaluateAll(elements=>elements.map(el=>({
  testId:el.getAttribute('data-testid'),tag:el.tagName,type:el.type||null,
  value:el.type==='checkbox'||el.type==='radio'?Boolean(el.checked):el.value,
  min:el.min||null,max:el.max||null,step:el.step||null
 })).sort((a,b)=>a.testId.localeCompare(b.testId)));
}
async function assertInputsSame(page,baseline,label){
 assert.deepEqual(await inputSnapshot(page),baseline,label+' changed a standalone model-parameter input');
}
function screenToWorld(local,v){
 const ppm=.24*Math.min(v.width,v.height)*v.scale;
 assert.ok(Number.isFinite(ppm)&&ppm>0,'measured viewport has positive world-to-screen scale');
 return{x:(local.x-(.45*v.width+v.offsetX))/ppm,
        y:(.5*v.height+v.offsetY-local.y)/ppm};
}
function worldToScreen(world,v){
 const ppm=.24*Math.min(v.width,v.height)*v.scale;
 return{x:.45*v.width+v.offsetX+world.x*ppm,
        y:.5*v.height+v.offsetY-world.y*ppm};
}
function cameraSame(a,b,label,tol=.01){
 close(a.scale,b.scale,tol,label+' scale');
 close(a.offsetX,b.offsetX,tol,label+' horizontal offset');
 close(a.offsetY,b.offsetY,tol,label+' vertical offset');
}
function sourceContract(source){
 const native=source.match(/const\s+nativeCameraGestures\s*=\s*([^;]+);/);
 const direct=source.match(/const\s+directCanvasSlice\s*=\s*([^;]+);/);
 const fitAt=source.indexOf('if(capacitorSlice&&drawState!==null');
 const fitBlock=fitAt<0?'':source.slice(fitAt,fitAt+900);
 const resetAt=source.indexOf('onDoubleClick={e=>{');
 const resetBlock=resetAt<0?'':source.slice(resetAt,resetAt+1200);
 const presetAt=source.lastIndexOf('setActivePresetId(preset.id);');
 const presetBlock=presetAt<0?'':source.slice(Math.max(0,presetAt-320),presetAt+320);
 const contract={
  nativeCameraExpression:native?.[1]?.trim()||'NOT_FOUND',
  directCanvasExpression:direct?.[1]?.trim()||'NOT_FOUND',
  nativeCameraIncludesCapacitor:!!native&&/\bcapacitorSlice\b/.test(native[1]),
  directCanvasIncludesCapacitor:!!direct&&/\bcapacitorSlice\b/.test(direct[1]),
  capacitorAutoFitManualViewGuard:/!\s*rollingManualView\.current/.test(fitBlock),
  capacitorDoubleClickActiveGestureGuard:resetBlock.includes('capacitorSlice')&&resetBlock.includes('rollingViewGesture.current'),
  distinctCameraReset:resetBlock.includes('rollingManualView.current=false')&&resetBlock.includes('resolveSliceCamera'),
  presetSelectionClearsManualCamera:presetBlock.includes('capacitorSlice')&&presetBlock.includes('rollingManualView.current=false'),
  cursorAnchoredWheelPath:/if\s*\(\s*!nativeCameraGestures\s*\|\|\s*!canvas\s*\)\s*return/.test(source)&&
   source.includes('zoomViewportAtCursor')&&source.includes("addEventListener('wheel'"),
  telemetryAvailable:source.includes('canvas.dataset.capacitorRendered=')&&source.includes('canvas.dataset.capacitorView=')
 };
 const required=['nativeCameraIncludesCapacitor','directCanvasIncludesCapacitor','capacitorAutoFitManualViewGuard',
  'capacitorDoubleClickActiveGestureGuard','distinctCameraReset','presetSelectionClearsManualCamera',
  'cursorAnchoredWheelPath','telemetryAvailable'];
 const missing=required.filter(key=>!contract[key]);
 if(missing.length)throw new Error('E02 standalone camera source prerequisite HOLD: '+missing.join(', ')+'; observed='+JSON.stringify(contract));
 return contract;
}
function sourceAudit(){
 assert.match(PRODUCT_SOURCE,/^[0-9a-f]{40}$/i,'PHYSFORGE_PRODUCT_SHA must pin the exact 40-hex product source');
 assert.match(SOURCE_COMMIT,/^[0-9a-f]{40}$/i,'script/source checkout must be pinned at a full Git SHA');
 assert.equal(SOURCE_COMMIT,PRODUCT_SOURCE,'checkout SHA must exactly match PHYSFORGE_PRODUCT_SHA');
 for(const rel of SOURCES){
  const file=path.join(ROOT,rel);
  assert.ok(fs.existsSync(file),'required exact source is missing: '+rel);
  const bytes=fs.readFileSync(file);
  report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes)});
 }
 const app=fs.readFileSync(path.join(ROOT,'apps/singlefile-exporter/src/SingleFileApp.tsx'),'utf8');
 report.sourceContract=sourceContract(app);
}
function by(page,id){return page.getByTestId(id);}
async function read(page){
 const canvas=by(page,'sf-canvas');
 const [rendered,view,rect]=await Promise.all([
  canvas.getAttribute('data-capacitor-rendered'),
  canvas.getAttribute('data-capacitor-view'),
  canvas.boundingBox()
 ]);
 assert.ok(rendered&&view&&rect,'real standalone canvas exposes rendered state, measured camera, and bounds');
 const s=JSON.parse(rendered),v=JSON.parse(view);
 assertView(v,'actual standalone camera');
 assert.ok(rect.width>250&&rect.height>250,'actual canvas has useful dimensions');
 return{s,v,rect};
}
async function waitState(page,kind){
 await page.waitForFunction(({testId,kind})=>{
  const c=document.querySelector('[data-testid="'+testId+'"]');
  const s=JSON.parse(c?.dataset.capacitorRendered||'null');
  if(!s)return false;
  if(kind==='stock')return s.t===0&&s.oilDropEnabled===true&&s.switchMode==='closed-const-u'&&
   s.sourceVoltageU0===200&&s.distanceMm===20;
  if(kind==='step')return Number.isFinite(s.t)&&s.t>0&&Number.isFinite(s.dropHeightMm)&&Number.isFinite(s.dropVyMmS);
  return false;
 },{testId:'sf-canvas',kind},{timeout:12000});
 await page.waitForTimeout(100);
}
async function selectExactPreset(page){
 const panel=by(page,'sf-parameter-panel');
 if(await panel.getAttribute('hidden')!==null)await by(page,'sf-toggle-parameters').click();
 await page.waitForFunction(()=>{const p=document.querySelector('[data-testid="sf-parameter-panel"]');return p&&!p.hidden;});
 const entry=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
 assert.equal(await entry.count(),1,'exact authored E02 balance preset entry exists');
 await entry.click();
 await waitState(page,'stock');
 const s=(await read(page)).s;
 for(const [key,value] of Object.entries({
  t:0,oilDropEnabled:true,switchMode:'closed-const-u',sourceVoltageU0:200,distanceMm:20
 }))assert.equal(s[key],value,'authored stock rendered physics '+key);
 const params=await inputSnapshot(page);
 const probe=page.getByTestId('sf-param-probeFracP');
 assert.equal(await probe.count(),1,'authored live P-probe fraction has its own native standalone input');
 assert.equal(await probe.isVisible(),true,'P-probe fraction input is visibly exposed in the expanded parameter panel');
 const probeValue=Number(await probe.inputValue());
 assert.ok(Number.isFinite(probeValue),'native probe-fraction input is numeric');
 assert.equal(probeValue,.5,'authored balance preset initializes the probe fraction at one half');
 const capturedProbe=params.find(p=>p.testId==='sf-param-probeFracP');
 assert.ok(capturedProbe&&Number(capturedProbe.value)===probeValue,'parameter snapshot records the actual native P-probe input');
 for(const [key,value] of Object.entries({dropStartFrac:.5,dropChargeSteps:2,dropMassScale:1,stokesDrag:6})){
  const input=page.getByTestId('sf-param-'+key);
  assert.equal(await input.count(),1,'authored preset input exists: '+key);
  assert.equal(Number(await input.inputValue()),value,'authored preset parameter is read from its native control: '+key);
 }
 return s;
}
async function screenshot(page,name){
 const canvasBytes=await by(page,'sf-canvas').screenshot({animations:'disabled'});
 const pageBytes=await page.screenshot({animations:'disabled'});
 const canvasPath=name+'.canvas.png',pagePath=name+'.page.png';
 fs.writeFileSync(path.join(OUT,canvasPath),canvasBytes);
 fs.writeFileSync(path.join(OUT,pagePath),pageBytes);
 return{
  canvas:{path:canvasPath,bytes:canvasBytes.length,sha256:SHA(canvasBytes)},
  page:{path:pagePath,bytes:pageBytes.length,sha256:SHA(pageBytes)},
  viewport:page.viewportSize()
 };
}
async function installTrace(page){
 await page.evaluate(()=>{
  const canvas=document.querySelector('[data-testid="sf-canvas"]');
  window.__e02CameraTrace={pointer:[],wheel:[],dblclick:[]};
  for(const type of ['pointerdown','pointermove','gotpointercapture','lostpointercapture','pointerup','pointercancel']){
   document.addEventListener(type,e=>{
    if(e.target===canvas||canvas?.hasPointerCapture?.(e.pointerId))
     window.__e02CameraTrace.pointer.push({type,trusted:e.isTrusted,pointerType:e.pointerType,
      pointerId:e.pointerId,targetCanvas:e.target===canvas,captured:canvas?.hasPointerCapture?.(e.pointerId)||false,
      x:e.clientX,y:e.clientY});
   },true);
  }
  document.addEventListener('wheel',e=>{
   if(e.target===canvas||canvas?.contains(e.target))
    window.__e02CameraTrace.wheel.push({trusted:e.isTrusted,targetCanvas:e.target===canvas,
     deltaX:e.deltaX,deltaY:e.deltaY,deltaMode:e.deltaMode,x:e.clientX,y:e.clientY});
  },true);
  document.addEventListener('dblclick',e=>{
   if(e.target===canvas)window.__e02CameraTrace.dblclick.push({trusted:e.isTrusted,x:e.clientX,y:e.clientY});
  },true);
 });
}
async function traces(page){return page.evaluate(()=>window.__e02CameraTrace);}
async function canvasHits(page,points){
 return page.evaluate(points=>points.map(p=>{
  const canvas=document.querySelector('[data-testid="sf-canvas"]'),target=document.elementFromPoint(p.x,p.y);
  return{id:p.id??null,x:p.x,y:p.y,targetCanvas:target===canvas,
   targetTag:target?.tagName||null,targetTestId:target?.getAttribute?.('data-testid')||null,
   canvasRect:canvas?.getBoundingClientRect().toJSON()||null};
 }),points);
}
async function safePoint(page,rect,label){
 const candidates=[[.50,.50],[.42,.42],[.58,.42],[.42,.58],[.58,.58],[.32,.50],[.68,.50],
  [.50,.32],[.50,.68],[.25,.45],[.75,.45],[.25,.60],[.75,.60],[.12,.12],[.88,.12],[.12,.88],[.88,.88]];
 for(const [fx,fy] of candidates){
  const point={x:Math.round(rect.x+rect.width*fx),y:Math.round(rect.y+rect.height*fy)};
  const hit=(await canvasHits(page,[point]))[0];
  if(!hit.targetCanvas)continue;
  await page.mouse.move(point.x,point.y);await page.waitForTimeout(35);
  const cursor=await by(page,'sf-canvas').evaluate(el=>getComputedStyle(el).cursor);
  if(cursor!=='pointer')return{...point,cursor,hit};
 }
 throw new Error(label+' found no unobscured canvas background pixel away from an active direct handle');
}
async function safeTouchPair(page,rect){
 const fractions=[.50,.45,.55,.40,.60,.32,.68,.24,.76,.18,.82];
 for(const fy of fractions)for(const fx of fractions)for(const [dx,dy] of [[52,0],[0,52],[42,18],[42,-18]]){
  const points=[
   {id:71,x:Math.round(rect.x+rect.width*fx-dx/2),y:Math.round(rect.y+rect.height*fy-dy/2)},
   {id:72,x:Math.round(rect.x+rect.width*fx+dx/2),y:Math.round(rect.y+rect.height*fy+dy/2)}
  ];
  const hits=await canvasHits(page,points);
  if(!hits.every(hit=>hit.targetCanvas))continue;
  let safe=true;
  for(const point of points){
   await page.mouse.move(point.x,point.y);await page.waitForTimeout(25);
   if(await by(page,'sf-canvas').evaluate(el=>getComputedStyle(el).cursor)==='pointer'){safe=false;break;}
  }
  if(safe)return{points,hits};
 }
 throw new Error('No two distinct canvas background contact points were visible outside direct handles/overlays');
}
async function dispatchTouch(cdp,type,points){
 await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({
  id:p.id,x:Math.round(p.x),y:Math.round(p.y),radiusX:2,radiusY:2,rotationAngle:0,force:.8
 })),modifiers:0});
}
async function waitTouchDown(page,count){
 await page.waitForFunction(count=>{
  const ev=window.__e02CameraTrace?.pointer||[];
  const downs=ev.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
  return new Set(downs.map(e=>e.pointerId)).size>=count;
 },count,{timeout:4000});
}
async function nativePinch(page,cdp,rect,physicalBaseline,inputBaseline,baselineDigest){
 const chosen=await safeTouchPair(page,rect);
 let [a,b]=chosen.points;
 await page.evaluate(()=>{window.__e02CameraTrace.pointer=[];});
 const touch=await page.evaluate(()=>({maxTouchPoints:navigator.maxTouchPoints,hasTouch:'ontouchstart'in window}));
 assert.ok(touch.maxTouchPoints>=2,'real file page has two touch points enabled');
 await dispatchTouch(cdp,'touchStart',[a]);
 await waitTouchDown(page,1);
 const firstDown=(await traces(page)).pointer.find(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch');
 assert.ok(firstDown?.targetCanvas,'first trusted touch contact starts on actual canvas');
 let firstCaptured=await by(page,'sf-canvas').evaluate((el,id)=>el.hasPointerCapture(id),firstDown.pointerId);
 let nudge=null;
 if(!firstCaptured){
  nudge={id:a.id,x:a.x+1,y:a.y+1};
  assert.ok((await canvasHits(page,[nudge]))[0].targetCanvas,'one-pixel real capture nudge stays on canvas');
  await dispatchTouch(cdp,'touchMove',[nudge]);a={...a,x:nudge.x,y:nudge.y};
  await page.waitForTimeout(50);
  firstCaptured=await by(page,'sf-canvas').evaluate((el,id)=>el.hasPointerCapture(id),firstDown.pointerId);
 }
 assert.ok(firstCaptured,'first touch contact obtains actual canvas pointer capture');
 await dispatchTouch(cdp,'touchStart',[a,b]);
 await waitTouchDown(page,2);
 let all=(await traces(page)).pointer;
 const downs=all.filter(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='touch'&&e.targetCanvas);
 const ids=[...new Set(downs.map(e=>e.pointerId))].slice(0,2);
 assert.equal(ids.length,2,'two distinct trusted touch pointerdowns begin on the canvas');
 let captured=ids.every(id=>all.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===id&&e.captured));
 if(!captured){
  const moves=[{...a,x:a.x+1,y:a.y+1},{...b,x:b.x+1,y:b.y+1}];
  assert.ok((await canvasHits(page,moves)).every(e=>e.targetCanvas),'capture completion nudge remains on canvas');
  await dispatchTouch(cdp,'touchMove',moves);a=moves[0];b=moves[1];
  await page.waitForTimeout(50);all=(await traces(page)).pointer;
  captured=ids.every(id=>all.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.pointerId===id&&e.captured));
 }
 assert.ok(captured,'both distinct touch contacts obtain real canvas capture before pinch');
 const before=(await read(page)).v;
 const center={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 const local={x:center.x-rect.x,y:center.y-rect.y};
 const anchor=screenToWorld(local,before);
 const vector={x:b.x-a.x,y:b.y-a.y},factor=1.16;
 for(let i=1;i<=8;i++){
  const f=1+(factor-1)*i/8;
  await dispatchTouch(cdp,'touchMove',[
   {id:a.id,x:center.x-vector.x*f/2,y:center.y-vector.y*f/2},
   {id:b.id,x:center.x+vector.x*f/2,y:center.y+vector.y*f/2}
  ]);
 }
 await dispatchTouch(cdp,'touchEnd',[]);await page.waitForTimeout(130);
 const after=await read(page),eventList=(await traces(page)).pointer;
 assertPhysicalSame(after.s,physicalBaseline,'two-contact native file pinch');
 await assertInputsSame(page,inputBaseline,'two-contact native file pinch');
 const physicsDigest=stateDigest(after.s,await inputSnapshot(page));
 assert.equal(physicsDigest,baselineDigest,'pinch preserves the hash of measured rendered state plus actual model input controls');
 const capturedEvents=eventList.filter(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='touch'&&e.captured);
 const ups=eventList.filter(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='touch');
 assert.ok(ids.every(id=>capturedEvents.some(e=>e.pointerId===id)),'both native contacts are captured and witnessed');
 assert.ok(ids.every(id=>ups.some(e=>e.pointerId===id)),'both native contacts are released and witnessed');
 assert.ok(after.v.scale>before.scale*1.05,'native two-contact pinch changes actual camera magnification');
 const anchorAfter=worldToScreen(anchor,after.v);
 close(anchorAfter.x,local.x,1.1,'pinch preserves horizontal scene point under contact centroid');
 close(anchorAfter.y,local.y,1.1,'pinch preserves vertical scene point under contact centroid');
 return{status:'PASS_TWO_TRUSTED_FILE_TOUCH_CONTACTS',before,after:after.v,factor,anchor,centroid:local,anchorAfter,
  physicsDigest,contacts:{start:[a,b],domHits:chosen.hits,firstDown,firstCaptured,capturedEvents,ups,nudge},
  screenshot:await screenshot(page,'after-two-contact-pinch')};
}
async function waitCameraStable(page,expected,label){
 await page.waitForTimeout(160);
 const now=await read(page);cameraSame(now.v,expected,label+' camera remains stable through rendering');return now;
}
async function exportFixture(){
 const out=path.join(OUT,'standalone-millikan-oil-drop-camera.html');
 const stdout=execFileSync('pnpm',['--filter','@physforge/singlefile-exporter','run','export',
  '--model='+MODEL,'--preset='+PRESET,'--out='+out],
  {cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
 assert.ok(fs.existsSync(out),'exact standalone HTML export exists');
 const bytes=fs.readFileSync(out);
 report.export={model:MODEL,preset:PRESET,path:path.relative(ROOT,out),bytes:bytes.length,sha256:SHA(bytes),
  origin:'file://',exporterOutputTail:stdout.trim().slice(-1600),status:'BUILT'};
 return{url:pathToFileURL(out).href};
}
async function auditFile(browser,fixture){
 const row={status:'HOLD',url:fixture.url,model:MODEL,preset:PRESET,network:[],browserErrors:[],gestures:{}};
 let context,page,cdp;
 try{
  context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,hasTouch:true,
   isMobile:false,locale:'zh-CN',serviceWorkers:'block'});
  await context.setOffline(true);
  await context.route('**/*',route=>{
   let url;try{url=new URL(route.request().url());}
   catch{row.network.push(route.request().url());return route.abort();}
   if(url.protocol==='http:'||url.protocol==='https:'){row.network.push(url.href);return route.abort();}
   return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(15000);
  page.on('pageerror',e=>row.browserErrors.push('pageerror: '+e.message));
  page.on('console',m=>{if(m.type()==='error')row.browserErrors.push('console: '+m.text());});
  page.on('request',r=>{if(/^https?:/.test(r.url()))row.network.push(r.url());});
  page.on('response',r=>{if(r.status()>=400)row.browserErrors.push('HTTP '+r.status()+' '+r.url());});
  cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
  await page.goto(fixture.url,{waitUntil:'domcontentloaded'});
  await by(page,'singlefile-shell').waitFor({state:'visible'});
  const canvas=by(page,'sf-canvas');await canvas.waitFor({state:'visible'});
  assert.match(page.url(),/^file:/,'actual standalone page is disconnected file:// origin');
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  await selectExactPreset(page);
  const initial=await read(page),baseView=initial.v,initialInputs=await inputSnapshot(page);
  assert.equal(initial.s.t,0,'exact selected stock starts at t=0');
  row.initial={rendered:physicalSnapshot(initial.s),inputs:initialInputs,physicsDigest:stateDigest(initial.s,initialInputs),view:initial.v,rect:initial.rect,
   buffer:await canvas.evaluate(el=>[el.width,el.height])};
  row.initialScreenshot=await screenshot(page,'initial-stock');
  await installTrace(page);
  const step=page.getByRole('button',{name:'单步',exact:true});
  assert.equal(await step.count(),1,'one standalone Single Step control exists');
  assert.equal(await step.isDisabled(),false,'single step is enabled');
  await step.click();
  await waitState(page,'step');
  const prepared=await read(page),baseline=physicalSnapshot(prepared.s),baselineView=prepared.v,inputBaseline=await inputSnapshot(page);
  const baselineDigest=stateDigest(prepared.s,inputBaseline);
  assert.deepEqual(inputBaseline,initialInputs,'single step changes physical time/state but leaves every authored parameter input unchanged');
  assert.ok(prepared.s.t>0,'one real click creates paused positive simulation time');
  for(const key of ['dropHeightMm','dropVyMmS','dropAcceleration','dropChargeC','dropMassKg',
   'dropElectricForceN','dropWeightN','fieldEy','voltageV','chargeNC','phiPV'])
   assert.ok(Number.isFinite(prepared.s[key]),'prepared rendered physical value is finite: '+key);
  row.prepared={rendered:baseline,inputs:inputBaseline,physicsDigest:baselineDigest,view:baselineView,fixtureOnly:{nativeSingleStepClicks:1,ongoingTrajectoryClaim:false},
   screenshot:await screenshot(page,'prepared-positive-time-state')};

  if(PINCH_RESET_ONLY){
   // The prior R243 run already verified pan and anchored wheel on this exact
   // fixture. In focused mode, use no pan/wheel assertions or repeated host
   // scopes: a fresh genuine native pinch itself creates the nonidentity camera
   // that the separate reset must restore.
   const pinch=await nativePinch(page,cdp,prepared.rect,baseline,inputBaseline,baselineDigest);
   const pinched=await read(page);
   assertPhysicalSame(pinched.s,baseline,'focused two-contact pinch');
   await assertInputsSame(page,inputBaseline,'focused two-contact pinch');
   assert.equal(stateDigest(pinched.s,await inputSnapshot(page)),baselineDigest,'focused pinch preserves physics-plus-input digest');
   const pinchedStable=await waitCameraStable(page,pinched.v,'focused pinch');
   row.gestures.pinch={status:'PASS_TWO_CONTACT_NATIVE_FILE_PINCH',...pinch,stableCamera:pinchedStable.v,
    physicalStateUnchanged:true,hardwareTouch:'NOT_RUN_CDP_BROWSER_TOUCH_ONLY'};
   const resetPoint=await safePoint(page,pinchedStable.rect,'focused camera reset target');
   const beforeReset=await read(page);
   assertPhysicalSame(beforeReset.s,baseline,'focused camera reset precondition');
   await assertInputsSame(page,inputBaseline,'focused camera reset precondition');
   assert.equal(stateDigest(beforeReset.s,await inputSnapshot(page)),baselineDigest,'focused pre-reset digest remains unchanged');
   assert.ok(Math.abs(beforeReset.v.scale-baselineView.scale)>1e-4||Math.abs(beforeReset.v.offsetX-baselineView.offsetX)>1e-3||Math.abs(beforeReset.v.offsetY-baselineView.offsetY)>1e-3,
    'actual native pinch created a nonidentity camera for the separate reset');
   const resetStart=(await traces(page)).dblclick.length;
   await page.mouse.move(resetPoint.x,resetPoint.y);
   assert.notEqual(await canvas.evaluate(el=>getComputedStyle(el).cursor),'pointer','focused reset target is not a direct handle');
   await page.mouse.dblclick(resetPoint.x,resetPoint.y,{delay:80});
   await page.waitForFunction(({scale,offsetX,offsetY})=>{
    const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorView||'null');
    return v&&Math.abs(v.scale-scale)<1e-5&&Math.abs(v.offsetX-offsetX)<1e-4&&Math.abs(v.offsetY-offsetY)<1e-4;
   },baselineView,{timeout:10000});
   await page.waitForTimeout(120);
   const reset=await read(page),resetEvents=(await traces(page)).dblclick.slice(resetStart);
   assertPhysicalSame(reset.s,baseline,'focused separate camera-only reset');
   await assertInputsSame(page,inputBaseline,'focused separate camera-only reset');
   const resetDigest=stateDigest(reset.s,await inputSnapshot(page));
   assert.equal(resetDigest,baselineDigest,'focused camera reset preserves physics-plus-input digest');
   cameraSame(reset.v,baselineView,'focused camera reset restores authored starting view',1e-4);
   assert.ok(resetEvents.some(e=>e.trusted),'focused reset is a genuine trusted browser double-click');
   assert.ok(resetEvents.every(e=>e.x>=reset.rect.x&&e.x<=reset.rect.x+reset.rect.width&&e.y>=reset.rect.y&&e.y<=reset.rect.y+reset.rect.height),
    'focused reset event lands inside actual canvas bounds');
   row.gestures.reset={status:'PASS_DISTINCT_CAMERA_RESET_PHYSICS_UNCHANGED',physicsDigest:resetDigest,point:resetPoint,
    before:beforeReset.v,after:reset.v,events:resetEvents,modelResetButtonUsed:false,physicalStateUnchanged:true,
    screenshot:await screenshot(page,'after-focused-camera-reset')};
   row.events=await traces(page);
   assert.deepEqual(row.browserErrors,[],'focused standalone file page has no console/page errors');
   assert.deepEqual(row.network,[],'focused disconnected file fixture makes no HTTP(S) requests');
   row.status='PASS_SCOPED_DISCONNECTED_E02_CAMERA_ONLY';
   return row;
  }

  // Native background pan: use real hit-tests and reject active direct handles.
  const start=await safePoint(page,prepared.rect,'pan start');
  const end={x:Math.min(Math.round(prepared.rect.x+prepared.rect.width-8),start.x+46),
   y:Math.min(Math.round(prepared.rect.y+prepared.rect.height-8),start.y+31)};
  const panHits=await canvasHits(page,[start,end]);
  assert.ok(panHits.every(h=>h.targetCanvas),'native pan endpoints both hit real canvas');
  await page.mouse.move(start.x,start.y);await page.waitForTimeout(40);
  assert.notEqual(await canvas.evaluate(el=>getComputedStyle(el).cursor),'pointer','pan start is not an active direct handle');
  const panBefore=await read(page);
  await page.mouse.down();
  try{await page.mouse.move(end.x,end.y,{steps:10});}finally{await page.mouse.up();}
  await page.waitForTimeout(100);
  const panAfter=await read(page),panEvents=(await traces(page)).pointer;
  assertPhysicalSame(panAfter.s,baseline,'native background pan');
  await assertInputsSame(page,inputBaseline,'native background pan');
  assert.ok(Math.abs(panAfter.v.offsetX-panBefore.v.offsetX)>2||Math.abs(panAfter.v.offsetY-panBefore.v.offsetY)>2,
   'background mouse drag changes the measured camera translation');
  close(panAfter.v.scale,panBefore.v.scale,1e-6,'background drag preserves zoom scale');
  assert.ok(panEvents.some(e=>e.type==='pointerdown'&&e.trusted&&e.pointerType==='mouse'&&e.targetCanvas),
   'mouse pan begins with a trusted pointerdown at the canvas');
  assert.ok(panEvents.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.pointerType==='mouse'&&e.captured),
   'mouse pan captures the real browser pointer');
  assert.ok(panEvents.some(e=>e.type==='pointerup'&&e.trusted&&e.pointerType==='mouse'),
   'mouse pan releases the browser pointer');
  const panDigest=stateDigest(panAfter.s,await inputSnapshot(page));
  assert.equal(panDigest,baselineDigest,'pan preserves measured physics-plus-input digest');
  const panStable=await waitCameraStable(page,panAfter.v,'native pan');
  row.gestures.pan={status:'PASS_NATIVE_BACKGROUND_PAN',start,end,physicsDigest:panDigest,domHits:panHits,
   before:panBefore.v,after:panStable.v,events:panEvents.filter(e=>e.pointerType==='mouse'),
   physicalStateUnchanged:true,screenshot:await screenshot(page,'after-background-pan')};

  // Trusted wheel zoom: independently retain the actual world point under cursor.
  const wheelPoint=await safePoint(page,panStable.rect,'wheel cursor');
  const wheelLocal={x:wheelPoint.x-panStable.rect.x,y:wheelPoint.y-panStable.rect.y};
  const wheelBefore=await read(page),worldAnchor=screenToWorld(wheelLocal,wheelBefore.v);
  assert.ok((await canvasHits(page,[wheelPoint]))[0].targetCanvas,'wheel lands on the real canvas');
  await page.mouse.move(wheelPoint.x,wheelPoint.y);
  await page.mouse.wheel(0,-120);await page.waitForTimeout(120);
  const wheelAfter=await read(page),wheelEvents=(await traces(page)).wheel;
  assertPhysicalSame(wheelAfter.s,baseline,'native cursor-anchored wheel zoom');
  await assertInputsSame(page,inputBaseline,'native cursor-anchored wheel zoom');
  assert.ok(wheelAfter.v.scale>wheelBefore.v.scale*1.05,'wheel changes measured zoom');
  const anchored=worldToScreen(worldAnchor,wheelAfter.v);
  close(anchored.x,wheelLocal.x,.9,'wheel keeps horizontal world anchor beneath cursor');
  close(anchored.y,wheelLocal.y,.9,'wheel keeps vertical world anchor beneath cursor');
  assert.ok(wheelEvents.some(e=>e.trusted&&e.targetCanvas&&e.deltaY<0),'wheel evidence is a trusted native event on canvas');
  const wheelDigest=stateDigest(wheelAfter.s,await inputSnapshot(page));
  assert.equal(wheelDigest,baselineDigest,'wheel preserves measured physics-plus-input digest');
  const wheelStable=await waitCameraStable(page,wheelAfter.v,'cursor-anchored wheel');
  row.gestures.wheel={status:'PASS_NATIVE_CURSOR_ANCHORED_WHEEL',physicsDigest:wheelDigest,cursor:{...wheelPoint,local:wheelLocal},
   worldAnchor,before:wheelBefore.v,after:wheelStable.v,worldAnchorAfter:anchored,events:wheelEvents,
   physicalStateUnchanged:true,screenshot:await screenshot(page,'after-cursor-anchored-wheel')};

  // Two actual browser touch contacts, with capture/release evidence and a
  // midpoint anchor check. The native path is fully disconnected file://.
  const pinch=await nativePinch(page,cdp,wheelStable.rect,baseline,inputBaseline,baselineDigest);
  const pinchCurrent=await read(page);
  assertPhysicalSame(pinchCurrent.s,baseline,'native two-contact pinch');
  await assertInputsSame(page,inputBaseline,'native two-contact pinch');
  assert.equal(stateDigest(pinchCurrent.s,await inputSnapshot(page)),baselineDigest,'post-pinch physics-plus-input digest remains unchanged');
  const pinchStable=await waitCameraStable(page,pinchCurrent.v,'native pinch');
  row.gestures.pinch={status:'PASS_TWO_CONTACT_NATIVE_FILE_PINCH',...pinch,
   stableCamera:pinchStable.v,physicalStateUnchanged:true,hardwareTouch:'NOT_RUN_CDP_BROWSER_TOUCH_ONLY'};

  // Separate camera reset; never press model reset, and prove the stepped
  // physical state remains byte-equivalent while the measured view is restored.
  const resetPoint=await safePoint(page,pinchStable.rect,'camera reset target');
  const beforeReset=await read(page);
  assertPhysicalSame(beforeReset.s,baseline,'camera reset precondition');
  await assertInputsSame(page,inputBaseline,'camera reset precondition');
  assert.equal(stateDigest(beforeReset.s,await inputSnapshot(page)),baselineDigest,'pre-reset physics-plus-input digest remains unchanged');
  assert.ok(Math.abs(beforeReset.v.scale-baselineView.scale)>1e-4||
   Math.abs(beforeReset.v.offsetX-baselineView.offsetX)>1e-3||Math.abs(beforeReset.v.offsetY-baselineView.offsetY)>1e-3,
   'there is a real nonidentity manual camera to reset');
  const resetStart=(await traces(page)).dblclick.length;
  await page.mouse.move(resetPoint.x,resetPoint.y);
  assert.notEqual(await canvas.evaluate(el=>getComputedStyle(el).cursor),'pointer','reset target is not a direct manipulation handle');
  await page.mouse.dblclick(resetPoint.x,resetPoint.y,{delay:80});
  await page.waitForFunction(({scale,offsetX,offsetY})=>{
   const v=JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorView||'null');
   return v&&Math.abs(v.scale-scale)<1e-5&&Math.abs(v.offsetX-offsetX)<1e-4&&Math.abs(v.offsetY-offsetY)<1e-4;
  },baselineView,{timeout:10000});
  await page.waitForTimeout(120);
  const reset=await read(page),resetEvents=(await traces(page)).dblclick.slice(resetStart);
  assertPhysicalSame(reset.s,baseline,'separate camera-only reset');
  await assertInputsSame(page,inputBaseline,'separate camera-only reset');
  const resetDigest=stateDigest(reset.s,await inputSnapshot(page));
  assert.equal(resetDigest,baselineDigest,'reset preserves measured physics-plus-input digest');
  cameraSame(reset.v,baselineView,'camera reset returns to authored starting view',1e-4);
  assert.ok(resetEvents.some(e=>e.trusted),'camera reset is a real trusted browser double-click');
  assert.ok(resetEvents.every(e=>e.x>=reset.rect.x&&e.x<=reset.rect.x+reset.rect.width&&
   e.y>=reset.rect.y&&e.y<=reset.rect.y+reset.rect.height),'reset gesture lands inside actual canvas bounds');
  row.gestures.reset={status:'PASS_DISTINCT_CAMERA_RESET_PHYSICS_UNCHANGED',physicsDigest:resetDigest,point:resetPoint,
   before:beforeReset.v,after:reset.v,events:resetEvents,modelResetButtonUsed:false,
   physicalStateUnchanged:true,screenshot:await screenshot(page,'after-distinct-camera-reset')};
  row.events=await traces(page);
  assert.deepEqual(row.browserErrors,[],'no file page/console errors');
  assert.deepEqual(row.network,[],'disconnected file-origin page makes no HTTP(S) requests');
  row.status='PASS_SCOPED_DISCONNECTED_E02_CAMERA_ONLY';
 }catch(error){
  row.status='HOLD';row.error=String(error?.stack||error);
  if(page&&!page.isClosed())try{row.failureScreenshot=await screenshot(page,'HOLD');}catch{}
 }finally{await context?.close().catch(()=>{});}
 return row;
}
async function main(){
 sourceAudit();
 const fixture=await exportFixture();
 const browser=await launchBrowser();
 try{
  report.browser=browser.version();
  report.fixture=await auditFile(browser,fixture);
  if(report.fixture.status!=='PASS_SCOPED_DISCONNECTED_E02_CAMERA_ONLY')
   throw new Error('one exact standalone E02 camera-only audit did not pass');
 }finally{await browser.close().catch(()=>{});}
 report.status='PASS_SCOPED_DISCONNECTED_E02_CAMERA_ONLY';
}
try{await main();}
catch(error){report.status='HOLD';report.failure=String(error?.stack||error);}
finally{
 report.completedAt=new Date().toISOString();
 try{report.outputs=fs.readdirSync(OUT).filter(name=>/\.(png|html)$/.test(name)).map(name=>{
  const bytes=fs.readFileSync(path.join(OUT,name));return{path:name,bytes:bytes.length,sha256:SHA(bytes)};
 });}catch{report.outputs=[];}
 const receipt=path.join(OUT,'report.json');
 fs.writeFileSync(receipt,JSON.stringify(report,null,2)+'\n');
 report.receipt={path:path.relative(ROOT,receipt),bytes:fs.statSync(receipt).size,sha256:SHA(fs.readFileSync(receipt))};
 console.log(JSON.stringify(report,null,2));
}
if(report.status!=='PASS_SCOPED_DISCONNECTED_E02_CAMERA_ONLY')process.exitCode=1;
