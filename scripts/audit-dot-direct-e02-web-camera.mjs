#!/usr/bin/env node
/**
 * E02 Web-only native camera audit on the exact closed classroom capacitor stock.
 * Separately verifies trusted canvas background pan, pointer-anchored wheel zoom,
 * then the real camera-reset button. Full rendered electrostatic readback must
 * remain byte-for-byte JSON-equivalent and t=0 through every camera-only action.
 *
 * Requires the already-approved public Web dist from R303 and its matching
 * t02-build-provenance.json. It does not build, use Actions, open file://, edit
 * product files, repeat the prior Web pinch/probe/gap tests, or inspect hardware.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {launchBrowser,startDistServer} from './visual-audit.mjs';

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const BASE='4a8a32aa3e51071b1f98a42fc3b497c24d5c52a1';
const MODEL='em-capacitor-millikan';
const PRESET='closed-switch-const-u';
const VIEW={width:1440,height:900};
const DIST=path.join(ROOT,'apps/web/dist');
const OUT=path.resolve(ROOT,'artifacts/dot-direct-e02-web-camera');
const ARGS=Object.fromEntries(process.argv.slice(2).filter(x=>x.startsWith('--')).map(x=>{
  const k=x.slice(2).split('=',1)[0];return[k,x.includes('=')?x.slice(x.indexOf('=')+1):'true'];
}));
const PRODUCT_SOURCE=(process.env.PHYSFORGE_PRODUCT_SHA||process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SOURCE_COMMIT=(process.env.GITHUB_SHA||execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim()).trim();
const SHA=b=>createHash('sha256').update(b).digest('hex');
const BLOBS={
 'simulations/em-capacitor-millikan/PHYSICS_SPEC.md':'c7177aaf02b46149e5548b956aaada1ecd41e9f0',
 'simulations/em-capacitor-millikan/engine.ts':'92991b2a04611bb118386790b1765b791fcd8434',
 'simulations/em-capacitor-millikan/plugin.ts':'7629f64ef56b6c82073514a016fdafd58e8e5b7a',
 'simulations/em-capacitor-millikan/presets.ts':'c81b4acb19f6079abab95e881b2b390191ae1575',
 'simulations/em-capacitor-millikan/layout.ts':'e363aebcf51ec0a59659438f36b7a40171c44c59',
 'apps/web/src/App.tsx':'474fb402dd40d8d87cb23c1f59dbfb0173e62480',
 'apps/web/src/components/SimulationStage.tsx':'f1f7df16aabd1a8d5e8d9f0312f275704ad9a815',
 'apps/web/src/components/DirectScalarControls.tsx':'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8',
 'apps/web/src/stage/ViewportController.ts':'caa92a4ebc74fe4be45a8c5e109e1f876a27c17b'
};
const SOURCES=[...Object.keys(BLOBS),'apps/web/src/stage/ViewportController.ts'];
const STOCK_PARAMS={
 switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
 distanceMm:16,refDistanceMm:20,areaRatioS:.85,refAreaRatioS:1,
 dielectricEr:2.5,refDielectricEr:1,probeFracP:.5,oilDropEnabled:false,
 dropChargeSteps:2,dropMassScale:1,stokesDrag:4
};
const RENDERED_STOCK={switchMode:'closed-const-u',groundMode:'bottom',sourceVoltageU0:200,
 distanceMm:16,areaRatioS:.85,dielectricEr:2.5,oilDropEnabled:false,dropChargeSteps:2};
const report={
 schema:'physforge.dot-direct.e02-web-native-camera.v1',
 mission:'Only one exact closed-switch-const-u E02 classroom stock; prove native Web background pan, cursor-anchored wheel zoom and separate camera reset while the complete actual electrostatic readback remains unchanged at t=0.',
 model:MODEL,preset:PRESET,productSourcePin:BASE,sourceCommit:SOURCE_COMMIT,
 viewport:VIEW,host:'public Web dist only',status:'HOLD',completedAt:null,
 scope:[
  'Select and verify the exact authored closed-switch-const-u stock: U0=200 V, d=16 mm, S=.85, εr=2.5, bottom ground, no oil drop.',
  'Hit-test a canvas background point against the real canvas DOM target, renderer cursor and actual measured capacitorLayout boxes; record true native pointer capture while panning.',
  'Use one actual trusted wheel event on the stage container; verify zoom changes and the camera-space coordinates beneath the cursor are invariant under the authored anchor transform.',
  'Use the separate real 居中复位 button after pan and zoom; verify its measured camera transform returns to the initial transform.',
  'After each action, compare the entire data-capacitor-rendered JSON object to the initial one and require t=0.'
 ],
 reusedEvidence:[
  {receipt:'E02 R231 Web pinch/probe/gap receipt',status:'reused_not_replayed',detail:'Prior real Web pinch and camera-aware probe/gap edit are not repeated here.'},
  {receipt:'E02 R247 disconnected camera receipt',status:'reused_not_replayed',detail:'Prior standalone pan/wheel/pinch/reset is not opened or repeated.'},
  {receipt:'W02 R272/R285 and X02 camera methods',status:'method_only',detail:'Safe hit-tested native pointer, trace and anchor-check patterns; no W02/X02 evidence is claimed for E02.'}
 ],
 boundaries:[
  'This is only a model-specific Web camera interaction delta, not full E02 qualification or any formal A–G acceptance.',
  'No probe/plate drag, pinch, physics input edit, simulation time advance, oil-drop movement, disconnected file host or other E02 stock is run.',
  'No browser Fullscreen API, hardware/touch-device validation, product/UI/workflow/ledger edits, build, Actions or deployment.'
 ],
 expectedSourceBlobs:BLOBS,sourceFiles:[],build:null,browser:null,webOrigin:null,
 events:{pan:null,wheel:null,reset:null},snapshots:{},screenshots:[],browserErrors:[],externalRequests:[],errors:[]
};
const must=(ok,msg,extra)=>assert.ok(ok,msg+(extra===undefined?'':': '+JSON.stringify(extra)));
const close=(a,b,t,msg)=>must(Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=t,msg,{actual:a,expected:b,tolerance:t});
function git(args){try{return execFileSync('git',args,{cwd:ROOT,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{return null;}}
function rect(r){return{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}
function camera(v){return{scale:v.scale,offsetX:v.offsetX,offsetY:v.offsetY,width:v.width,height:v.height};}
function stateSha(rendered){return SHA(Buffer.from(JSON.stringify(rendered)));}
function anchor(v,cursorX,cursorY){
 const dx=cursorX-v.width*.45,dy=cursorY-v.height*.5;
 return{x:(dx-v.offsetX)/v.scale,y:(dy-v.offsetY)/v.scale};
}
function verifySources(){
 for(const rel of SOURCES){
  const abs=path.join(ROOT,rel);
  if(!fs.existsSync(abs)){report.errors.push('missing exact source file: '+rel);continue;}
  const bytes=fs.readFileSync(abs),expected=BLOBS[rel]||null,actual=git(['rev-parse','HEAD:'+rel]);
  report.sourceFiles.push({path:rel,bytes:bytes.length,sha256:SHA(bytes),gitBlob:actual,expectedBlob:expected});
  if(expected&&actual!==expected)report.errors.push('product source blob mismatch: '+rel+' expected '+expected+' got '+actual);
  if(expected&&actual===null)report.errors.push('cannot resolve product source blob: '+rel);
 }
 if(PRODUCT_SOURCE!==SOURCE_COMMIT||SOURCE_COMMIT!==git(['rev-parse','HEAD']))report.errors.push('Web build, GitHub SHA and exact checkout must match');
 if(!/^[0-9a-f]{40}$/i.test(SOURCE_COMMIT))report.errors.push('source/audit commit is not a full Git SHA');
}
function verifyBuildProvenance(){
 const file=path.join(DIST,'t02-build-provenance.json'),index=path.join(DIST,'index.html');
 if(!fs.existsSync(file)||!fs.existsSync(index))return{status:'HOLD',reason:'Missing prebuilt public Web dist or t02-build-provenance.json'};
 const provenance=JSON.parse(fs.readFileSync(file,'utf8')),indexSha=SHA(fs.readFileSync(index)),files=[];
 const walk=dir=>fs.readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(ent=>{
  const abs=path.join(dir,ent.name),rel=path.relative(DIST,abs);
  return ent.isDirectory()?walk(abs):rel==='t02-build-provenance.json'?[]:[[rel,SHA(fs.readFileSync(abs))]];
 });
 for(const item of walk(DIST))files.push(item);
 const distSha=SHA(Buffer.from(JSON.stringify(files)));
 return{status:provenance.source===PRODUCT_SOURCE&&provenance.indexSha256===indexSha&&provenance.distSha256===distSha?'VERIFIED':'MISMATCH',
  provenance,actualIndexSha256:indexSha,actualDistSha256:distSha,sourceMatchesProduct:provenance.source===PRODUCT_SOURCE};
}
function installWatch(page,origin){
 page.on('pageerror',e=>report.browserErrors.push('pageerror: '+e.message));
 page.on('console',m=>{if(m.type()==='error')report.browserErrors.push('console: '+m.text());});
 page.on('request',req=>{try{const u=new URL(req.url());if(['http:','https:'].includes(u.protocol)&&u.origin!==origin)report.externalRequests.push(req.url());}
  catch{report.externalRequests.push(req.url());}});
 page.on('response',r=>{if(r.status()>=400)report.browserErrors.push(r.status()+' '+r.url());});
}
async function sync(page){await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});}
async function read(page){
 return page.getByTestId('simulation-canvas').evaluate(el=>({
  rendered:JSON.parse(el.dataset.capacitorRendered||'null'),
  view:JSON.parse(el.dataset.capacitorView||'null'),
  canvasRect:el.getBoundingClientRect().toJSON(),
  canvasBuffer:[el.width,el.height]
 }));
}
async function capture(page,name){
 const canvas=await page.getByTestId('simulation-canvas').screenshot({animations:'disabled'});
 const full=await page.screenshot({animations:'disabled'});
 const canvasFile=name+'.canvas.png',pageFile=name+'.page.png';
 fs.writeFileSync(path.join(OUT,canvasFile),canvas);fs.writeFileSync(path.join(OUT,pageFile),full);
 const pair={name,viewport:page.viewportSize(),
  canvas:{file:canvasFile,bytes:canvas.length,sha256:SHA(canvas)},
  page:{file:pageFile,bytes:full.length,sha256:SHA(full)}};
 report.screenshots.push(pair);return pair;
}
function assertStock(rendered,label){
 must(rendered&&typeof rendered==='object',label+' actual rendered state exists');
 must(rendered.t===0,label+' remains at true initial time',{t:rendered.t});
 for(const [k,v] of Object.entries(RENDERED_STOCK))must(rendered[k]===v,label+' exact rendered stock '+k,{actual:rendered[k],expected:v});
}
async function selectActualStock(page){
 await page.waitForFunction((id)=>document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id')===id,MODEL,{timeout:20000});
 if(!(await page.getByTestId('right-control-panel').isVisible().catch(()=>false)))
  await page.getByTestId('btn-tools-parameter-panel').click();
 const select=page.getByTestId('preset-select');
 must(await select.count()===1,'real authored preset selector exists');
 await select.selectOption(PRESET);
 must(await select.inputValue()===PRESET,'real native preset selector shows the exact authored stock id');
 await page.waitForFunction(()=>{try{const c=document.querySelector('[data-testid="simulation-canvas"]');
  const r=JSON.parse(c?.dataset.capacitorRendered||'null'),v=JSON.parse(c?.dataset.capacitorView||'null');
  return r&&v&&r.t===0&&r.switchMode==='closed-const-u'&&r.groundMode==='bottom'&&r.sourceVoltageU0===200&&
   r.distanceMm===16&&r.areaRatioS===.85&&r.dielectricEr===2.5&&r.oilDropEnabled===false;
 }catch{return false;}},{timeout:15000});
 await sync(page);
 const actual=await read(page);assertStock(actual.rendered,'exact authored Web stock');
 must(actual.view&&Number.isFinite(actual.view.scale)&&actual.view.scale>0,'actual rendered camera telemetry exists');
 must(Array.isArray(actual.view.boxes)&&actual.view.boxes.length>0,'actual capacitor layout hit-test boxes exist');
 return actual;
}
async function installTrace(page){
 await page.evaluate(()=>{
  const canvas=document.querySelector('[data-testid="simulation-canvas"]');
  const stage=document.querySelector('[data-testid="stage-canvas-box"]');
  window.__e02WebCameraTrace={pointer:[],wheel:[],click:[]};
  for(const type of ['pointerdown','pointermove','gotpointercapture','pointerup','lostpointercapture','pointercancel']){
   document.addEventListener(type,e=>{
    if(e.target===canvas||canvas?.hasPointerCapture?.(e.pointerId))
     window.__e02WebCameraTrace.pointer.push({type,trusted:e.isTrusted,targetCanvas:e.target===canvas,
      pointerId:e.pointerId,captured:canvas?.hasPointerCapture?.(e.pointerId)??false,x:e.clientX,y:e.clientY});
   },true);
  }
  // Bubble phase runs after the Stage's non-passive native wheel handler.
  document.addEventListener('wheel',e=>{
   if(stage?.contains(e.target))window.__e02WebCameraTrace.wheel.push({trusted:e.isTrusted,targetCanvas:e.target===canvas,
    deltaX:e.deltaX,deltaY:e.deltaY,cancelable:e.cancelable,defaultPrevented:e.defaultPrevented,x:e.clientX,y:e.clientY});
  },false);
  document.addEventListener('click',e=>{
   const button=e.target instanceof Element?e.target.closest('[data-testid="btn-reset-view"]'):null;
   if(button)window.__e02WebCameraTrace.click.push({trusted:e.isTrusted,targetResetButton:button.dataset.testid==='btn-reset-view'});
  },true);
 });
}
async function safeBackgroundPoint(page,view){
 const canvas=page.getByTestId('simulation-canvas'),b=await canvas.evaluate(el=>el.getBoundingClientRect().toJSON());
 must(b&&b.width>260&&b.height>240,'actual visible E02 canvas has enough area for safe camera interaction');
 const candidates=[
  [.035,.035],[.965,.035],[.035,.965],[.965,.965],
  [.08,.08],[.92,.08],[.08,.92],[.92,.92],
  [.05,.50],[.95,.50],[.50,.04],[.50,.96],
  [.18,.08],[.82,.08],[.18,.92],[.82,.92]
 ];
 for(const [fx,fy] of candidates){
  const point={x:b.x+b.width*fx,y:b.y+b.height*fy};
  const local={x:(point.x-b.x)*view.width/b.width,y:(point.y-b.y)*view.height/b.height};
  const excluded=view.boxes.some(box=>local.x>=box.left-18&&local.x<=box.right+18&&local.y>=box.top-18&&local.y<=box.bottom+18);
  if(excluded)continue;
  const hit=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return{
   canvas:el?.getAttribute('data-testid')==='simulation-canvas',tag:el?.tagName||null,
   cursor:el?getComputedStyle(el).cursor:null};},point);
  if(hit.canvas&&hit.cursor==='grab')return{...point,local,hit,canvasRect:rect(b),candidate:[fx,fy]};
 }
 throw new Error('No safe unobscured canvas background point outside every actual capacitorLayout box; refusing to pan on painted content.');
}
function assertPhysicalInvariant(before,after,label){
 assertStock(after,label);
 assert.deepEqual(after,before,label+' complete data-capacitor-rendered state is unchanged');
 return stateSha(after);
}
async function runWeb(page){
 const row={host:'Web',model:MODEL,preset:PRESET,expectedFullPresetParameters:STOCK_PARAMS,status:'HOLD',baseline:null,pan:null,wheel:null,reset:null,
  nativeTrace:null,errors:[]};
 try{
  const base=await selectActualStock(page);
  const baselineStateSha=stateSha(base.rendered);
  row.baseline={rendered:base.rendered,renderedStateSha256:baselineStateSha,view:camera(base.view),boxes:base.view.boxes,canvasRect:rect(base.canvasRect),buffer:base.canvasBuffer};
  report.snapshots.baseline=row.baseline;
  assertStock(base.rendered,'baseline');
  must(base.rendered.t===0&&base.view.width===Math.floor(base.canvasRect.width)&&base.view.height===Math.floor(base.canvasRect.height),
   'actual t=0 camera size matches painted Web canvas',{view:[base.view.width,base.view.height],rect:[base.canvasRect.width,base.canvasRect.height]});
  row.baselineScreenshot=await capture(page,'e02-closed-stock-web-camera-baseline');

  await installTrace(page);
  const panStart=await safeBackgroundPoint(page,base.view);
  const dx=46,dy=28,panEnd={x:panStart.x+dx,y:panStart.y+dy};
  must(panEnd.x<panStart.canvasRect.right-4&&panEnd.y<panStart.canvasRect.bottom-4,'native pan end remains on canvas bounds',{panStart,panEnd});
  await page.mouse.move(panStart.x,panStart.y);await page.waitForTimeout(80);
  const cursor=await page.getByTestId('simulation-canvas').evaluate(el=>getComputedStyle(el).cursor);
  assert.equal(cursor,'grab','the measured background is not a direct handle before pointer-down');
  const elementAtStart=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')||null,panStart);
  assert.equal(elementAtStart,'simulation-canvas','pan starts on actual canvas, not an overlay or UI control');
  await page.mouse.down();
  try{await page.mouse.move(panEnd.x,panEnd.y,{steps:10});}finally{await page.mouse.up();}
  await page.waitForFunction(({oldX,oldY})=>{try{const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorView||'null');
   return v&&(Math.abs(v.offsetX-oldX)>2||Math.abs(v.offsetY-oldY)>2);}catch{return false;}},
   {oldX:base.view.offsetX,oldY:base.view.offsetY},{timeout:8000});
  const panned=await read(page),panStateSha=assertPhysicalInvariant(base.rendered,panned.rendered,'after native pan');
  assert.equal(panStateSha,baselineStateSha,'pan preserves SHA-256 of complete rendered physical state');
  close(panned.view.scale,base.view.scale,.001,'pan leaves camera scale invariant');
  close(panned.view.offsetX,base.view.offsetX+dx,2,'native horizontal pan matches physical pointer delta');
  close(panned.view.offsetY,base.view.offsetY+dy,2,'native vertical pan matches physical pointer delta');
  row.pan={start:panStart,end:panEnd,expectedDelta:{x:dx,y:dy},cameraBefore:camera(base.view),cameraAfter:camera(panned.view),
   renderedStateDigestEqual:true,renderedStateSha256:panStateSha,renderedState:panned.rendered};
  report.snapshots.afterPan={rendered:panned.rendered,renderedStateSha256:panStateSha,view:camera(panned.view),boxes:panned.view.boxes,canvasRect:rect(panned.canvasRect),buffer:panned.canvasBuffer};
  row.panScreenshot=await capture(page,'e02-closed-stock-web-camera-pan');

  const zoomPoint=await safeBackgroundPoint(page,panned.view);
  const stageRect=rect(await page.getByTestId('stage-canvas-box').evaluate(el=>el.getBoundingClientRect().toJSON()));
  must(zoomPoint.x>=stageRect.left&&zoomPoint.x<=stageRect.right&&zoomPoint.y>=stageRect.top&&zoomPoint.y<=stageRect.bottom,
   'wheel target is within actual stage event listener bounds',{zoomPoint,stageRect});
  must(Math.abs(panned.view.width-stageRect.width)<=2&&Math.abs(panned.view.height-stageRect.height)<=2,
   'wheel event local position maps to actual Viewport dimensions',{viewport:[panned.view.width,panned.view.height],stage:[stageRect.width,stageRect.height]});
  await page.mouse.move(zoomPoint.x,zoomPoint.y);await page.waitForTimeout(60);
  const wheelHit=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y),c=document.querySelector('[data-testid="simulation-canvas"]');return{onCanvas:el===c,cursor:c?getComputedStyle(c).cursor:null};},zoomPoint);
  must(wheelHit.onCanvas&&wheelHit.cursor==='grab','wheel cursor is over true canvas background, not a model handle or UI overlay',wheelHit);
  await page.mouse.wheel(0,-120);
  await page.waitForFunction(({scale})=>{try{const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorView||'null');
   return v&&v.scale>scale+1e-4;}catch{return false;}},{scale:panned.view.scale},{timeout:8000});
  const zoomed=await read(page),zoomStateSha=assertPhysicalInvariant(base.rendered,zoomed.rendered,'after anchored wheel zoom');
  assert.equal(zoomStateSha,baselineStateSha,'wheel zoom preserves SHA-256 of complete rendered physical state');
  must(zoomed.view.scale>panned.view.scale,'trusted wheel actually changes camera scale');
  const actual=await page.evaluate(()=>window.__e02WebCameraTrace?.wheel??[]);
  must(actual.length===1&&actual[0].trusted&&actual[0].targetCanvas&&actual[0].defaultPrevented&&
   Math.abs(actual[0].x-zoomPoint.x)<=1&&Math.abs(actual[0].y-zoomPoint.y)<=1,
   'actual trusted wheel event resolves requested position within one CSS pixel',actual);
  const cx=actual[0].x-stageRect.left,cy=actual[0].y-stageRect.top;
  const anchorBefore=anchor(panned.view,cx,cy),anchorAfter=anchor(zoomed.view,cx,cy);
  close(anchorAfter.x,anchorBefore.x,1e-6,'wheel preserves cursor anchored camera-space x');
  close(anchorAfter.y,anchorBefore.y,1e-6,'wheel preserves cursor anchored camera-space y');
  close(zoomed.view.width,panned.view.width,0,'wheel does not resize virtual viewport width');
  close(zoomed.view.height,panned.view.height,0,'wheel does not resize virtual viewport height');
  row.wheel={point:zoomPoint,stageRect,cameraBefore:camera(panned.view),cameraAfter:camera(zoomed.view),
   trustedWheelClient:{x:actual[0].x,y:actual[0].y},cursorLocal:{x:cx,y:cy},cameraSpaceAnchorBefore:anchorBefore,cameraSpaceAnchorAfter:anchorAfter,
   defaultPreventedExpected:true,renderedStateDigestEqual:true,renderedStateSha256:zoomStateSha,renderedState:zoomed.rendered};
  report.snapshots.afterWheel={rendered:zoomed.rendered,renderedStateSha256:zoomStateSha,view:camera(zoomed.view),boxes:zoomed.view.boxes,canvasRect:rect(zoomed.canvasRect),buffer:zoomed.canvasBuffer};
  row.wheelScreenshot=await capture(page,'e02-closed-stock-web-camera-wheel');

  const reset=page.getByTestId('btn-reset-view');
  must(await reset.count()===1&&await reset.isVisible(),'separate real camera reset control is present');
  await reset.click();
  await page.waitForFunction(({scale,offsetX,offsetY})=>{try{const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorView||'null');
   return v&&Math.abs(v.scale-scale)<1e-4&&Math.abs(v.offsetX-offsetX)<.5&&Math.abs(v.offsetY-offsetY)<.5;}catch{return false;}},
   {scale:base.view.scale,offsetX:base.view.offsetX,offsetY:base.view.offsetY},{timeout:8000});
  const resetState=await read(page),resetStateSha=assertPhysicalInvariant(base.rendered,resetState.rendered,'after separate camera reset');
  assert.equal(resetStateSha,baselineStateSha,'camera reset preserves SHA-256 of complete rendered physical state');
  close(resetState.view.scale,base.view.scale,1e-4,'camera reset restores initial stock scale');
  close(resetState.view.offsetX,base.view.offsetX,.5,'camera reset restores initial horizontal offset');
  close(resetState.view.offsetY,base.view.offsetY,.5,'camera reset restores initial vertical offset');
  assert.deepEqual(resetState.view.boxes,base.view.boxes,'camera reset restores actual initial capacitor label/layout geometry');
  const trace=await page.evaluate(()=>window.__e02WebCameraTrace||null);
  must(trace,'native browser event trace exists');
  must(trace.pointer.some(e=>e.type==='pointerdown'&&e.trusted&&e.targetCanvas),'pan begins with trusted native pointerdown on canvas');
  must(trace.pointer.some(e=>e.type==='gotpointercapture'&&e.trusted&&e.targetCanvas),'canvas obtains trusted native pointer capture');
  must(trace.pointer.some(e=>e.type==='pointermove'&&e.trusted&&e.targetCanvas&&e.captured),'pan moves under true canvas pointer capture');
  must(trace.pointer.some(e=>e.type==='pointerup'&&e.trusted&&e.targetCanvas),'pan ends in trusted native pointerup');
  must(trace.wheel.length===1&&trace.wheel[0].trusted&&trace.wheel[0].targetCanvas&&trace.wheel[0].deltaY<0&&trace.wheel[0].cancelable&&trace.wheel[0].defaultPrevented,
   'exactly one trusted cancelable wheel reached canvas and Stage consumed it',trace.wheel);
  must(trace.click.some(e=>e.trusted&&e.targetResetButton),'separate camera reset is activated by trusted real-button click');
  row.nativeTrace=trace;report.events={pan:row.pan,wheel:row.wheel,reset:{button:'btn-reset-view',cameraBefore:camera(zoomed.view),cameraAfter:camera(resetState.view),renderedStateDigestEqual:true,trustedClick:true}};
  report.snapshots.afterReset={rendered:resetState.rendered,renderedStateSha256:resetStateSha,view:camera(resetState.view),boxes:resetState.view.boxes,canvasRect:rect(resetState.canvasRect),buffer:resetState.canvasBuffer};
  row.resetScreenshot=await capture(page,'e02-closed-stock-web-camera-reset');
  must(report.browserErrors.length===0,'browser console/page-error list empty',report.browserErrors);
  must(report.externalRequests.length===0,'no external network requests were made',report.externalRequests);
  row.status='PASS_SCOPED_E02_WEB_NATIVE_PAN_ANCHORED_WHEEL_AND_CAMERA_RESET';
 }catch(error){
  row.status='HOLD';row.error=String(error?.stack||error);
  try{row.nativeTrace=await page.evaluate(()=>window.__e02WebCameraTrace||null);}catch{}
  try{row.failure=await read(page);}catch{}
  try{row.failureScreenshot=await capture(page,'e02-closed-stock-web-camera-failure');}catch{}
 }
 return row;
}
fs.mkdirSync(OUT,{recursive:true});
let browser,server;
try{
 verifySources();
 if(report.errors.length)throw new Error(report.errors.join('\n'));
 report.build=verifyBuildProvenance();
 if(report.build.status!=='VERIFIED')throw new Error('exact integrated public Web build provenance with R303 dependency pins is not verified: '+JSON.stringify(report.build));
 const started=await startDistServer();server=started.server;report.webOrigin=started.origin;
 browser=await launchBrowser();report.browser=browser.version();
 const context=await browser.newContext({viewport:VIEW,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'});
 await context.route('**/*',route=>{
  let u;try{u=new URL(route.request().url());}catch{report.externalRequests.push(route.request().url());return route.abort();}
  if((u.protocol==='http:'||u.protocol==='https:')&&u.origin!==report.webOrigin){report.externalRequests.push(route.request().url());return route.abort();}
  return route.continue();
 });
 const page=await context.newPage();installWatch(page,report.webOrigin);
 const url=new URL('/PhysForge/',report.webOrigin);url.searchParams.set('model',MODEL);url.searchParams.set('audit','direct-e02-web-camera');
 await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:30000});
 await page.waitForFunction(()=>!!document.querySelector('[data-testid="simulation-canvas"]'),{timeout:20000});
 const row=await runWeb(page);report.hosts=[row];
 report.status=row.status;
 report.errors.push(...row.errors);
 await context.close();
}catch(error){
 report.status='HOLD';report.errors.push(String(error?.stack||error));
}finally{
 if(browser)await browser.close().catch(()=>{});
 if(server)await new Promise(resolve=>server.close(resolve));
 report.completedAt=new Date().toISOString();
 fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2)+'\n');
 fs.writeFileSync(path.join(OUT,'report.sha256'),SHA(fs.readFileSync(path.join(OUT,'report.json')))+'  report.json\n');
 console.log(JSON.stringify({status:report.status,source:SOURCE_COMMIT,product:PRODUCT_SOURCE,
  build:report.build,hosts:(report.hosts||[]).map(x=>({host:x.host,status:x.status,error:x.error})),
  events:report.events,screenshots:report.screenshots,errors:report.errors,browserErrors:report.browserErrors,
  externalRequests:report.externalRequests},null,2));
}
if(report.status!=='PASS_SCOPED_E02_WEB_NATIVE_PAN_ANCHORED_WHEEL_AND_CAMERA_RESET')process.exitCode=1;
