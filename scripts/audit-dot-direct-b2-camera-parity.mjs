#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const TASK_BASE = '246de7e81210225d02a8574d01178823dc7aeadf';
const MODEL = 'builder-circuit-mna';
const PRESET = 'series-parallel-branches';
const TOPOLOGY = 'series-parallel-dynamic';
const VIEWPORT = { width: 1440, height: 900 };
const OUT = path.resolve(process.env.PF_B2_CAMERA_OUT || 'artifacts/dot-direct-b2-camera-parity');
const FILE = path.join(OUT, 'singlefile', 'b2-series-parallel.html');
const DIST = path.resolve('apps/web/dist');
const CAMERA_KEYS = ['width', 'height', 'scale', 'offsetX', 'offsetY'];
const hostCanvas = file => file ? 'sf-canvas' : 'simulation-canvas';
const hostParamId = (file, key) => (file ? 'sf-param-' : 'param-slider-') + key;
const sha256 = value => createHash('sha256').update(value).digest('hex');
const report = {
  task: 'B2 series-parallel camera parity only; safe camera gestures preserve the stock circuit; one post-camera Rp inverse-map and KCL check.',
  taskBase: TASK_BASE,
  sourceRevision: process.env.GITHUB_SHA || (() => {
    try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
    catch { return 'UNKNOWN'; }
  })(),
  model: MODEL,
  preset: PRESET,
  scope: {
    onlyModel: MODEL,
    onlyPreset: PRESET,
    hosts: ['web', 'file:// disconnected standalone'],
    viewport: { ...VIEWPORT, deviceScaleFactor: 2, hasTouch: true, isMobile: false },
    sequence: {
      web: ['verified panel closure and real canvas hit-test candidates', 'safe background click', 'native mouse pan', 'two-contact native touch pinch', 'cursor-anchored wheel zoom', 'one actual Rp handle drag after changed camera', 'trusted double-click camera reset'],
      file: ['reuse verified R140 file-origin background click/pan', 'two-contact native touch pinch', 'cursor-anchored wheel zoom', 'one actual Rp handle drag after changed camera', 'trusted double-click camera reset']
    },
    reused: [
      { runId: 48046348691, artifactId: 16160558246, receipt: 'R127', scope: 'file-origin 3→9 Ω series-parallel and 2→10 Ω bridge native rail verification; reused, not repeated as unzoomed rail evidence' },
      { runId: 48043715794, artifactId: 16158518970, receipt: 'R117', scope: 'web native-touch series-parallel/bridge PASS; reused, no rail replay' },
      { runId: 48050544939, artifactId: 16160884917, receipt: 'R140', scope: 'standalone file-origin B2 safe background click/pan with actual trusted pointer/capture trace succeeded; reused because R141 changed only M11 workflow/script/receipt files, no B2/camera product dependencies' },
      { receipt: 'R110 and prior B2 stock-view recordings', scope: 'existing panel reopen/visibility and stock display evidence reused; no broad preset or stock-view batch replay' }
    ],
    geometry: 'B2 series-parallel-dynamic model handle only: actual sliderR (Rp) on the plugin rail at x=1.7 m; y=−0.7 + (Rp/20)×1.4 m. Camera projection uses measured b2View plus measured canvas CSS rect after the parameter panel is closed; not a fixed screen coordinate.',
    physics: 'Initial DC teaching circuit only. Camera gestures must leave exact b2Rendered observables and actual inspector inputs unchanged. Post-camera Rp 3→9 Ω is independently read from the real slider and checked with parallel-resistance, KCL, KVL, and resistor power balance.',
    touch: 'Chromium CDP Input.dispatchTouchEvent with trusted TouchEvent/PointerEvent trace, active pointer-capture checks, normal up/lost-capture cleanup; no synthetic DOM events or mouse substitute for pinch.',
    reset: 'Trusted double-click on the real canvas; camera returns to the captured stock closed-panel view without resetting the post-drag circuit parameters.',
    hardwareTouch: 'NOT_RUN; CDP touch emulation is not a physical touch-device test.',
    fullModelAcceptance: 'NOT_RUN; this is one model, one stock preset and a scoped camera/one-input audit, not full B2 acceptance.'
  },
  webDist: null,
  fileFixture: null,
  hostsRun: {},
  screenshots: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};

function close(actual, expected, label, tolerance = 1e-7) {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
  label + ': expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function sameCamera(a, b, label, tolerance = 1e-6) {
  for (const key of CAMERA_KEYS) close(a?.[key], b?.[key], label + ' camera ' + key, tolerance);
}
function samePhysics(a, b, label) {
  assert.deepEqual(a, b, label + ': a camera gesture must preserve the complete rendered B2 observation object and time');
}
function ppm(view) {
  return Math.max(1e-8, Math.min(view.width, view.height) * 0.24 * view.scale);
}
function camera(view) {
  return Object.fromEntries(CAMERA_KEYS.map(key => [key, view?.[key]]));
}
function worldToPage(point, snapshot) {
  const view = snapshot.view, rect = snapshot.rect, scale = ppm(view);
  return {
    x: rect.x + (0.45 * view.width + view.offsetX + point.x * scale) * rect.width / view.width,
    y: rect.y + (0.50 * view.height + view.offsetY - point.y * scale) * rect.height / view.height
  };
}
function pageToWorld(point, snapshot) {
  const view = snapshot.view, rect = snapshot.rect;
  const x = (point.x - rect.x) * view.width / rect.width;
  const y = (point.y - rect.y) * view.height / rect.height;
  const scale = ppm(view);
  return {
    x: (x - 0.45 * view.width - view.offsetX) / scale,
    y: (0.50 * view.height + view.offsetY - y) / scale
  };
}
function handleWorld(Rp) {
  return { x: 1.7, y: -0.7 + (Rp / 20) * 1.4 };
}
function inRect(point, rect, margin = 12) {
  return point.x >= rect.x + margin && point.x <= rect.x + rect.width - margin &&
    point.y >= rect.y + margin && point.y <= rect.y + rect.height - margin;
}
function pointClearance(point, handle) {
  return Math.hypot(point.x - handle.x, point.y - handle.y);
}
const BACKGROUND_FRACTIONS = [
  [0.10,0.18],[0.24,0.18],[0.42,0.18],[0.62,0.18],[0.80,0.18],[0.92,0.18],
  [0.10,0.35],[0.24,0.35],[0.42,0.35],[0.62,0.35],[0.80,0.35],[0.92,0.35],
  [0.10,0.55],[0.24,0.55],[0.42,0.55],[0.62,0.55],[0.80,0.55],[0.92,0.55],
  [0.10,0.78],[0.24,0.78],[0.42,0.78],[0.62,0.78],[0.80,0.78],[0.92,0.78]
];
function backgroundCandidatePoints(snapshot, Rp, minimum = 84) {
  const rect = snapshot.rect, handle = worldToPage(handleWorld(Rp), snapshot);
  return BACKGROUND_FRACTIONS.map(([fx,fy]) => {
    const point = { x: rect.x + rect.width * fx, y: rect.y + rect.height * fy };
    return { ...point, fx, fy, clearance: pointClearance(point, handle) };
  }).filter(point => inRect(point, rect, 24) && point.clearance >= minimum)
    .sort((a,b) => b.clearance-a.clearance);
}
async function measuredCanvasPoint(page, file, snapshot, Rp, minimum = 84, label = 'background') {
  const tested = [];
  for (const point of backgroundCandidatePoints(snapshot, Rp, minimum)) {
    const hit = await hitCanvas(page,file,point);
    tested.push({x:point.x,y:point.y,fx:point.fx,fy:point.fy,clearance:point.clearance,...hit});
    if (hit.isCanvas) return { ...point, hitTest:hit, testedCandidates:tested, targetLabel:label };
  }
  throw new Error('No actual elementFromPoint-visible canvas '+label+' point survived '+tested.length+
    ' measured candidates; candidates='+JSON.stringify(tested.slice(0,8)));
}
async function measuredCanvasPanPair(page,file,snapshot,Rp,delta={x:46,y:-34}) {
  const tested=[];
  for(const start of backgroundCandidatePoints(snapshot,Rp,84)){
    const end={x:start.x+delta.x,y:start.y+delta.y};
    if(!inRect(end,snapshot.rect,24)||pointClearance(end,worldToPage(handleWorld(Rp),snapshot))<84)continue;
    const startHit=await hitCanvas(page,file,start),endHit=await hitCanvas(page,file,end);
    tested.push({start:{x:start.x,y:start.y,fx:start.fx,fy:start.fy,hit:startHit},
      end:{x:end.x,y:end.y,hit:endHit}});
    if(startHit.isCanvas&&endHit.isCanvas)return {start,end,delta,startHit,endHit,testedCandidates:tested};
  }
  throw new Error('No measured pan pair has unobscured actual canvas hit-tests at both endpoints; candidates='+
    JSON.stringify(tested.slice(0,8)));
}
async function measuredCanvasPinch(page,file,snapshot,Rp) {
  const rect=snapshot.rect,handle=worldToPage(handleWorld(Rp),snapshot),tested=[];
  const startDistance=100,endDistance=110;
  for(const [fx,fy] of [[0.16,0.18],[0.50,0.18],[0.84,0.18],[0.16,0.42],[0.84,0.42],
    [0.16,0.66],[0.84,0.66],[0.16,0.82],[0.50,0.82],[0.84,0.82],[0.32,0.52],[0.68,0.52]]){
    const center={x:rect.x+rect.width*fx,y:rect.y+rect.height*fy};
    const start=[{x:center.x-startDistance/2,y:center.y},{x:center.x+startDistance/2,y:center.y}];
    const end=[{x:center.x-endDistance/2,y:center.y},{x:center.x+endDistance/2,y:center.y}];
    const points=[...start,...end],clearances=points.map(point=>pointClearance(point,handle));
    if(!points.every(point=>inRect(point,rect,28))||Math.min(...clearances)<62)continue;
    const hits=[];
    for(const point of points)hits.push(await hitCanvas(page,file,point));
    tested.push({center,clearancePx:Math.min(...clearances),hits});
    if(hits.every(hit=>hit.isCanvas))return {center,start,end,startDistance,endDistance,
      ratio:endDistance/startDistance,clearancePx:Math.min(...clearances),hitTests:hits,testedCandidates:tested};
  }
  throw new Error('No real two-contact pinch candidate has all start/end points above 62 CSS px from Rp and hit-tested to canvas; candidates='+
    JSON.stringify(tested.slice(0,8)));
}
function expectedCircuit(params, Rp) {
  assert.ok(Rp > 0 && params.r2 > 0, 'series-parallel DC oracle requires positive branch resistances');
  const parallel = params.r2 * Rp / (params.r2 + Rp);
  const current = params.emf / (params.internalR + params.r1 + parallel);
  const terminalVoltage = params.emf - current * params.internalR;
  const branchVoltage = current * parallel;
  const branchCurrent1 = branchVoltage / params.r2;
  const branchCurrent2 = branchVoltage / Rp;
  return {
    parallelResistance: parallel,
    totalCurrent: current,
    terminalVoltage,
    branchVoltage,
    branchCurrent1,
    branchCurrent2,
    outputPower: terminalVoltage * current,
    sourcePower: params.emf * current,
    resistorLoss: params.internalR * current * current + params.r1 * current * current +
      params.r2 * branchCurrent1 * branchCurrent1 + Rp * branchCurrent2 * branchCurrent2
  };
}
function verifyRenderedCircuit(snapshot, params, Rp, label) {
  const state = snapshot.rendered;
  assert.ok(state, label + ' canvas exports actual b2Rendered observations');
  assert.equal(state.topology, TOPOLOGY, label + ' exact stock topology');
  close(state.t, 0, label + ' remains at initial DC operating point');
  assert.equal(state.solutionDefined, 1, label + ' stock circuit solution is defined');
  const expected = expectedCircuit(params, Rp);
  for (const key of ['totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower']) {
    close(state[key], expected[key], label + ' independent ' + key, 3e-7);
  }
  close(state.branchCurrent1 + state.branchCurrent2, state.totalCurrent, label + ' independent KCL branch sum', 3e-7);
  close(state.terminalVoltage + state.totalCurrent * params.internalR, params.emf, label + ' independent source KVL', 3e-7);
  close(expected.sourcePower, expected.resistorLoss, label + ' independent DC source/resistor power balance', 5e-7);
  return { inputRpOhm:Rp,expected,rendered:{
    topology:state.topology,t:state.t,solutionDefined:state.solutionDefined,
    totalCurrent:state.totalCurrent,terminalVoltage:state.terminalVoltage,
    branchCurrent1:state.branchCurrent1,branchCurrent2:state.branchCurrent2,outputPower:state.outputPower
  }};
}
async function read(page, file) {
  const id = hostCanvas(file);
  return page.getByTestId(id).evaluate(el => {
    const rect = el.getBoundingClientRect();
    return {
      rendered: JSON.parse(el.dataset.b2Rendered || 'null'),
      view: JSON.parse(el.dataset.b2View || 'null'),
      rect: rect.toJSON(),
      canvas: { width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight },
      style: { touchAction:getComputedStyle(el).touchAction,display:getComputedStyle(el).display }
    };
  });
}
async function readInputs(page, file) {
  const panelId = file ? 'sf-parameter-panel' : 'right-control-panel';
  return page.getByTestId(panelId).evaluate(panel => Array.from(
    panel.querySelectorAll('input[type="range"],input[type="number"],input[type="checkbox"],select'),
    el => ({
      testId: el.getAttribute('data-testid') || '',
      type: el.type || el.tagName.toLowerCase(),
      value: el.type === 'checkbox' ? Boolean(el.checked) : String(el.value)
    })
  ));
}
async function paramValue(page, file, key) {
  const value = Number(await page.getByTestId(hostParamId(file,key)).inputValue());
  assert.ok(Number.isFinite(value), (file ? 'file' : 'web') + ' actual visible input ' + key + ' is finite');
  return value;
}
function valuesByTestId(inputs) {
  return Object.fromEntries(inputs.filter(item=>item.testId).map(item=>[item.testId,item.value]));
}
function modelParamsFromInputs(inputs,file) {
  const values=valuesByTestId(inputs),prefix=file?'sf-param-':'param-slider-';
  const params={emf:Number(values[prefix+'emf']),internalR:Number(values[prefix+'internalR']),
    r1:Number(values[prefix+'r1']),r2:Number(values[prefix+'r2']),sliderR:Number(values[prefix+'sliderR'])};
  for(const [key,value] of Object.entries(params))assert.ok(Number.isFinite(value),'actual inspector exposes finite '+key);
  return params;
}
async function ensureInspectorAndLayer(page, file) {
  if(file){
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
    await page.getByTestId('sf-parameter-panel').waitFor({state:'visible'});
    const layer=page.getByTestId('sf-layer-schematic');
    await layer.waitFor({state:'visible'});
    if(!await layer.isChecked())await layer.check();
    return {panel:'file standalone parameter panel',layerChecked:await layer.isChecked()};
  }
  const panel=page.getByTestId('right-control-panel');
  if(!await panel.isVisible()){
    const rail=page.getByTestId('rail-btn-parameters');
    if(await rail.count()&&await rail.isVisible()){
      if(await rail.getAttribute('aria-expanded')!=='true')await rail.click();
    }else{
      const menu=page.getByTestId('btn-tools-menu');
      if(!await menu.isVisible())await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-tools-parameter-panel').click();
    }
    await panel.waitFor({state:'visible'});
  }
  const details=panel.locator('details').filter({hasText:'更多参数与图层'}).first();
  if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
  const layer=page.getByRole('checkbox',{name:'交互电路图与节点电势'});
  await layer.waitFor({state:'visible'});
  if(!await layer.isChecked())await layer.check();
  return {panel:'web right-control-panel',layerChecked:await layer.isChecked()};
}
async function closeInspector(page,file) {
  const panelId=file?'sf-parameter-panel':'right-control-panel';
  const toggleId=file?'sf-toggle-parameters':null;
  if(file){
    const toggle=page.getByTestId(toggleId);
    if(await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
    await page.getByTestId(panelId).waitFor({state:'hidden'});
  }else{
    const close=page.getByTestId('btn-close-parameter-panel');
    if(await close.isVisible())await close.click();
    await page.getByTestId(panelId).waitFor({state:'hidden'});
  }
  const panelState=await page.evaluate(id=>{
    const node=document.querySelector('[data-testid="'+id+'"]');
    if(!node)return {present:false,visible:false,rect:null,display:null,visibility:null,opacity:null,pointerEvents:null,ariaExpanded:null};
    const style=getComputedStyle(node),r=node.getBoundingClientRect();
    const intersects=r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight;
    return {present:true,visible:style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity)>0&&intersects,
      rect:r.toJSON(),display:style.display,visibility:style.visibility,opacity:style.opacity,pointerEvents:style.pointerEvents,
      ariaExpanded:node.getAttribute('aria-expanded')};
  },panelId);
  assert.equal(panelState.visible,false,(file?'file':'web')+' actual DOM panel is unmounted or visually closed before canvas interaction');
  let toolsMenuProof=null;
  if(!file){
    const toolsMenu=page.getByTestId('tools-menu');
    if(await toolsMenu.count()&&await toolsMenu.isVisible()){
      const toggle=page.getByTestId('btn-tools-menu');
      if(await toggle.count()&&await toggle.isVisible()){
        await toggle.click();
        await toolsMenu.waitFor({state:'hidden'});
      }
    }
    toolsMenuProof={present:await toolsMenu.count()>0,visible:await toolsMenu.count()?await toolsMenu.isVisible():false};
  }
  let ariaExpanded=null;
  if(toggleId)ariaExpanded=await page.getByTestId(toggleId).getAttribute('aria-expanded');
  else{
    const rail=page.getByTestId('rail-btn-parameters');
    if(await rail.count())ariaExpanded=await rail.getAttribute('aria-expanded');
  }
  if(ariaExpanded!==null)assert.equal(ariaExpanded,'false',(file?'file':'web')+' parameter-panel control confirms closed state');
  return {panelId,panelState,ariaExpanded,toolsMenuProof,verifiedAt:'direct DOM visibility/hit-test overlay check after hidden-state wait'};
}
async function settle(page) {
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
}
async function capture(page,host,row,phase) {
  const filename=host+'-'+phase+'.png';
  const bytes=await page.screenshot({path:path.join(OUT,filename),animations:'disabled'});
  const item={host,phase,filename,bytes:bytes.length,sha256:sha256(bytes),
    pngWidth:bytes.readUInt32BE(16),pngHeight:bytes.readUInt32BE(20)};
  report.screenshots.push(item);row.screenshots.push(item);return item;
}
async function canvasPixelProbe(page,file,point,colorHex='#f472b6') {
  return page.getByTestId(hostCanvas(file)).evaluate((el,{point,hex})=>{
    const rect=el.getBoundingClientRect(),ctx=el.getContext('2d');
    const bx=(point.x-rect.left)*el.width/rect.width,by=(point.y-rect.top)*el.height/rect.height;
    const x=Math.floor(bx),y=Math.floor(by),radius=8;
    const center=ctx?.getImageData(x,y,1,1).data;
    const rgb=[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
    const left=Math.max(0,x-radius),top=Math.max(0,y-radius);
    const width=Math.min(el.width,x+radius+1)-left,height=Math.min(el.height,y+radius+1)-top;
    const data=ctx?.getImageData(left,top,width,height).data;let exact=0;
    if(data)for(let i=0;i<data.length;i+=4)if(data[i+3]>220&&data[i]===rgb[0]&&data[i+1]===rgb[1]&&data[i+2]===rgb[2])exact++;
    return {pagePoint:point,localCss:{x:point.x-rect.left,y:point.y-rect.top},backingPixel:{x:bx,y:by},
      centerRGBA:center?Array.from(center):null,expectedColor:hex,exactColorPixelsIn17x17:exact,
      rect:rect.toJSON(),canvas:{width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight}};
  },{point,hex:colorHex});
}
async function hitCanvas(page,file,point) {
  return page.evaluate(({file,point})=>{
    const el=document.elementFromPoint(point.x,point.y);
    const canvas=document.querySelector('[data-testid="'+(file?'sf-canvas':'simulation-canvas')+'"]');
    return {targetTestId:el?.closest('[data-testid]')?.getAttribute('data-testid')||null,
      isCanvas:el===canvas||Boolean(el?.closest('[data-testid="'+(file?'sf-canvas':'simulation-canvas')+'"]'))};
  },{file,point});
}
async function witnessEvents(page,file) {
  await page.evaluate(file=>{
    window.__b2CameraTrace=[];
    const types=['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture',
      'touchstart','touchmove','touchend','touchcancel','wheel','dblclick'];
    for(const type of types)document.addEventListener(type,event=>{
      const target=event.target instanceof Element?event.target:null;
      const canvas=document.querySelector('[data-testid="'+(file?'sf-canvas':'simulation-canvas')+'"]');
      const rect=canvas?.getBoundingClientRect();
      const item={type,trusted:event.isTrusted,pointerId:Number.isFinite(event.pointerId)?event.pointerId:null,
        pointerType:event.pointerType||null,button:Number.isFinite(event.button)?event.button:null,
        buttons:Number.isFinite(event.buttons)?event.buttons:null,detail:Number.isFinite(event.detail)?event.detail:null,
        clientX:Number.isFinite(event.clientX)?event.clientX:null,clientY:Number.isFinite(event.clientY)?event.clientY:null,
        deltaY:Number.isFinite(event.deltaY)?event.deltaY:null,
        targetTestId:target?.closest('[data-testid]')?.getAttribute('data-testid')||null,
        hitTestId:Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)
          ?document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-testid]')?.getAttribute('data-testid')||null:null,
        captureAtListener:Number.isFinite(event.pointerId)&&canvas?canvas.hasPointerCapture(event.pointerId):null,
        localX:rect&&Number.isFinite(event.clientX)?event.clientX-rect.left:null,
        localY:rect&&Number.isFinite(event.clientY)?event.clientY-rect.top:null,
        touches:event.touches?Array.from(event.touches,t=>({identifier:t.identifier,clientX:t.clientX,clientY:t.clientY})):[],
        changedTouches:event.changedTouches?Array.from(event.changedTouches,t=>({identifier:t.identifier,clientX:t.clientX,clientY:t.clientY})):[],
        time:performance.now()};
      window.__b2CameraTrace.push(item);
      if(Number.isFinite(event.pointerId))queueMicrotask(()=>{
        item.captureAfterDispatch=canvas?canvas.hasPointerCapture(event.pointerId):false;
      });
      if(window.__b2CameraTrace.length>500)window.__b2CameraTrace.shift();
    },true);
  },file);
}
async function clearEvents(page){await page.evaluate(()=>{window.__b2CameraTrace=[];});}
async function events(page){return page.evaluate(()=>JSON.parse(JSON.stringify(window.__b2CameraTrace||[])));}
function assertCaptureRelease(ev,canvasId,pointerType,label,{requireCapturedMove=true}={}) {
  const down=ev.find(item=>item.type==='pointerdown'&&item.pointerType===pointerType&&item.targetTestId===canvasId);
  assert.ok(down&&down.trusted,label+' trusted '+pointerType+' pointerdown targets canvas');
  const got=ev.find(item=>item.type==='gotpointercapture'&&item.pointerId===down.pointerId&&item.targetTestId===canvasId);
  assert.ok(got&&got.trusted,label+' browser-issued gotpointercapture for same pointer');
  const up=ev.find(item=>item.type==='pointerup'&&item.pointerId===down.pointerId);
  const lost=ev.find(item=>item.type==='lostpointercapture'&&item.pointerId===down.pointerId);
  assert.ok(up&&up.trusted,label+' trusted pointerup for same pointer');
  assert.ok(lost&&lost.trusted,label+' trusted lostpointercapture after release');
  assert.ok(lost.time>=up.time,label+' capture release follows pointerup');
  const allMoves=ev.filter(item=>item.type==='pointermove'&&item.pointerId===down.pointerId&&item.targetTestId===canvasId);
  const capturedMoves=allMoves.filter(item=>item.time>=got.time&&item.time<=up.time&&item.captureAtListener===true);
  if(requireCapturedMove)assert.ok(capturedMoves.length>0,label+' real same-pointer movement occurs while canvas holds pointer capture');
  return {pointerId:down.pointerId,down,got,allMoveCount:allMoves.length,capturedMoveCount:capturedMoves.length,
    capturedMoves,up,lost,captureMoveRequired:requireCapturedMove};
}
async function waitCameraChange(page,file,before,kind) {
  const id=hostCanvas(file);
  await page.waitForFunction(({id,old,kind})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const v=JSON.parse(el?.dataset.b2View||'null');
    return v&&(kind==='zoom'?v.scale>old.scale+1e-4:
      Math.hypot(v.offsetX-old.offsetX,v.offsetY-old.offsetY)>1e-3);
  },{id,old:camera(before.view),kind},{timeout:6000});
}
async function contextPage(browser,site,file,row) {
  const context=await browser.newContext({viewport:VIEWPORT,deviceScaleFactor:2,isMobile:false,hasTouch:true,
    locale:'zh-CN',colorScheme:'dark',offline:file,serviceWorkers:'block'});
  const page=await context.newPage();page.setDefaultTimeout(12000);
  const host=file?'file':'web';
  page.on('pageerror',error=>report.pageErrors.push(host+': '+error.message));
  page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push(host+': '+message.text());});
  page.on('request',request=>{
    if(/^https?:/i.test(request.url())&&(file||!request.url().startsWith(site.origin+'/')))
      report.externalRequests.push(host+': '+request.url());
  });
  page.on('requestfailed',request=>report.failedRequests.push(host+': '+request.url()+' :: '+request.failure()?.errorText));
  page.on('response',response=>{if(response.status()>=400)report.failedResponses.push(host+': '+response.status()+' '+response.url());});
  await page.goto(file?pathToFileURL(FILE).href:site.origin+'/PhysForge/?model='+encodeURIComponent(MODEL),{waitUntil:'domcontentloaded'});
  if(file){
    await page.getByTestId('singlefile-shell').waitFor({state:'visible'});
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'),MODEL,'standalone exact model');
    const preset=page.locator('[data-preset-id="'+PRESET+'"]');
    await preset.waitFor({state:'visible'});if(await preset.getAttribute('aria-pressed')!=='true')await preset.click();
    assert.equal(await preset.getAttribute('aria-pressed'),'true','standalone exact stock preset');
  }else{
    await page.getByTestId('app-shell').waitFor({state:'visible'});
    await page.getByTestId('preset-select').selectOption(PRESET);
  }
  const panel=await ensureInspectorAndLayer(page,file);
  const paramsSnapshot=await readInputs(page,file);
  const inputs=modelParamsFromInputs(paramsSnapshot,file);
  assert.equal(inputs.emf,12,'exact stock source emf');
  assert.equal(inputs.internalR,2,'exact stock source resistance');
  assert.equal(inputs.r1,4,'exact stock R1');
  assert.equal(inputs.r2,6,'exact stock R2');
  assert.equal(inputs.sliderR,3,'exact series-parallel stock Rp');
  const initial=await read(page,file);
  assert.ok(initial.view&&initial.rendered,'B2 view and rendered output are actual dataset readbacks');
  assert.equal(initial.rendered.topology,TOPOLOGY,'exact selected mode');
  close(initial.rendered.t,0,host+' initial t=0');
  const stockOracle=verifyRenderedCircuit(initial,inputs,3,host+' actual stock independent oracle');
  await capture(page,host,row,'00-stock-panel-open');
  const panelClosedProof=await closeInspector(page,file);
  await settle(page);
  const baseline=await read(page,file);
  assert.deepEqual(baseline.rendered,initial.rendered,host+' closing inspector leaves circuit physics unchanged');
  await witnessEvents(page,file);
  const canvasMetrics=await page.getByTestId(hostCanvas(file)).evaluate(el=>({
    dpr:devicePixelRatio,bufferWidth:el.width,bufferHeight:el.height,cssWidth:el.getBoundingClientRect().width,
    cssHeight:el.getBoundingClientRect().height,touchAction:getComputedStyle(el).touchAction
  }));
  assert.equal(canvasMetrics.dpr,2,host+' actual DPR=2');
  assert.ok(canvasMetrics.bufferWidth>=Math.floor(canvasMetrics.cssWidth*1.95)&&canvasMetrics.bufferHeight>=Math.floor(canvasMetrics.cssHeight*1.95),
    host+' actual canvas backing buffer supports DPR2');
  assert.equal(canvasMetrics.touchAction,'none',host+' direct canvas uses touch-action none');
  const actualHandle=worldToPage(handleWorld(3),baseline);
  const marker=await canvasPixelProbe(page,file,actualHandle);
  assert.ok(marker.exactColorPixelsIn17x17>0,host+' painted visible B2 Rp marker is present at the measured plugin handle coordinate');
  const rowData={host,preset:PRESET,topology:TOPOLOGY,viewport:VIEWPORT,dpr:2,inspectorPanel:panel,
    actualStockParams:inputs,actualInputSnapshot:paramsSnapshot,stockRenderedOracle:stockOracle,
    baselineCamera:camera(baseline.view),baselineViewport:{view:baseline.view,canvasRect:baseline.rect,canvas:baseline.canvas,style:baseline.style},
    measuredActualPaintedRpHandle:{world:handleWorld(3),page:actualHandle,pixel:marker,clearanceReference:'all background start/end/touch points are measured relative to this rendered handle'},
    panelClosedProof,canvasMetrics,screenshots:[],status:'RUNNING'};
  row.baseline= {camera:camera(baseline.view),rendered:baseline.rendered};
  row.detail=rowData;
  return {host,file,context,page,row,baseline,inputs,paramsSnapshot,canvasId:hostCanvas(file),initialView:camera(baseline.view)};
}
async function safeClickAndPan(run) {
  const {page,file,host,row,baseline,canvasId}=run;
  const point=await measuredCanvasPoint(page,file,baseline,3,84,'safe background click');
  assert.equal((await hitCanvas(page,file,point)).isCanvas,true,host+' real safe click target lies on actual canvas');
  const preClick=await read(page,file);
  await clearEvents(page);await page.mouse.click(point.x,point.y);
  await page.waitForTimeout(50);const postClick=await read(page,file);const clickEvents=await events(page);
  sameCamera(preClick.view,postClick.view,host+' safe background click leaves camera unchanged');
  samePhysics(preClick.rendered,postClick.rendered,host+' safe background click');
  const clickCapture=assertCaptureRelease(clickEvents,canvasId,'mouse',host+' safe background click',{requireCapturedMove:false});
  await capture(page,host,row,'01-safe-background-click');
  const panPair=await measuredCanvasPanPair(page,file,postClick,3,{x:46,y:-34});
  const panStart=panPair.start,panEnd=panPair.end,delta=panPair.delta;
  assert.ok(inRect(panEnd,postClick.rect,24),host+' background-pan destination remains inside canvas');
  assert.equal((await hitCanvas(page,file,panStart)).isCanvas,true,host+' pan begins on canvas');
  assert.equal((await hitCanvas(page,file,panEnd)).isCanvas,true,host+' pan ends on canvas');
  const before=await read(page,file);
  await clearEvents(page);await page.mouse.move(panStart.x,panStart.y);await page.mouse.down();
  await page.mouse.move(panEnd.x,panEnd.y,{steps:6});await page.mouse.up();
  await waitCameraChange(page,file,before,'pan');
  const after=await read(page,file),panEvents=await events(page);
  const panPointerCapture=assertCaptureRelease(panEvents,canvasId,'mouse',host+' background pan');
  const scaleX=before.view.width/before.rect.width,scaleY=before.view.height/before.rect.height;
  close(after.view.scale,before.view.scale,host+' pan preserves zoom',1e-8);
  close(after.view.offsetX-before.view.offsetX,delta.x*scaleX,host+' pan world-view x follows CSS displacement',1e-5);
  close(after.view.offsetY-before.view.offsetY,delta.y*scaleY,host+' pan world-view y follows CSS displacement',1e-5);
  samePhysics(before.rendered,after.rendered,host+' background pan');
  row.detail.backgroundClick={point,clearanceFromRpHandlePx:point.clearance,hitTest:point.hitTest,testedCandidates:point.testedCandidates,events:clickEvents,pointerCapture:clickCapture,physicsPreserved:true,cameraPreserved:true};
  row.detail.pan={start:panStart,end:panEnd,deltaCss:delta,expectedLogicalOffsetDelta:{x:delta.x*scaleX,y:delta.y*scaleY},
    candidateSearch:{startHit:panPair.startHit,endHit:panPair.endHit,testedCandidates:panPair.testedCandidates},
    before:camera(before.view),after:camera(after.view),pointerCapture:panPointerCapture,events:panEvents,physicsPreserved:true};
  await capture(page,host,row,'02-background-pan');
  return after;
}
async function nativePinch(run,beforePinch) {
  const {page,file,host,row,canvasId,context}=run;
  const points=await measuredCanvasPinch(page,file,beforePinch,3);
  for(const [i,point] of [...points.start,...points.end].entries()){
    assert.ok(inRect(point,beforePinch.rect,26),host+' pinch contact '+i+' remains on actual canvas');
    assert.equal((await hitCanvas(page,file,point)).isCanvas,true,host+' pinch contact '+i+' hits the canvas');
  }
  const anchorBefore=pageToWorld(points.center,beforePinch),ratioExpected=points.ratio;
  const cdp=await context.newCDPSession(page);let ended=false;
  const touch=(point,id)=>({x:point.x,y:point.y,id,radiusX:4,radiusY:4,force:0.7});
  try{
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    await clearEvents(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[touch(points.start[0],301),touch(points.start[1],302)]});
    await page.waitForTimeout(80);
    const startEvents=await events(page);
    const down=startEvents.filter(item=>item.type==='pointerdown'&&item.pointerType==='touch'&&item.targetTestId===canvasId);
    const pointerIds=[...new Set(down.map(item=>item.pointerId))];
    assert.equal(pointerIds.length,2,host+' two actual native touch pointer ids reach model canvas');
    const twoContactStart=startEvents.find(item=>item.type==='touchstart'&&item.trusted&&item.touches.length===2&&item.changedTouches.length>=1);
    assert.ok(twoContactStart,host+' trusted TouchEvent start reports two active contacts (TouchEvent.touches), with at least one changed contact');
    for(const expected of points.start){
      const nearest=twoContactStart.touches.reduce((best,touch)=>Math.min(best,Math.hypot(touch.clientX-expected.x,touch.clientY-expected.y)),Infinity);
      assert.ok(nearest<=2,host+' active TouchEvent contact maps to a real dispatched start point within 2 CSS px');
    }
    const captures=await page.getByTestId(canvasId).evaluate((el,ids)=>ids.map(pointerId=>({pointerId,captured:el.hasPointerCapture(pointerId)})),pointerIds);
    assert.deepEqual(captures.map(item=>item.captured),[true,true],host+' both actual touch pointers remain captured by model canvas');
    const atStart=await read(page,file);sameCamera(beforePinch.view,atStart.view,host+' two-finger touchstart alone does not mutate camera');
    samePhysics(beforePinch.rendered,atStart.rendered,host+' native touchstart');
    const steps=5;
    for(let i=1;i<=steps;i++){
      const fraction=i/steps;
      const moved=points.start.map((point,j)=>({x:point.x+(points.end[j].x-point.x)*fraction,
        y:point.y+(points.end[j].y-point.y)*fraction,id:301+j}));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:moved.map(p=>touch(p,p.id))});
      await page.waitForTimeout(20);
    }
    await page.waitForFunction(({id,oldScale})=>{
      const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2View||'null');
      return v&&v.scale>oldScale+1e-4;
    },{id:canvasId,oldScale:beforePinch.view.scale},{timeout:5000});
    const afterMove=await read(page,file),moveEvents=await events(page);
    assert.ok(afterMove.view.scale>beforePinch.view.scale,host+' genuine two-contact pinch expands view');
    close(afterMove.view.scale/atStart.view.scale,ratioExpected,host+' native pinch scale follows actual two-finger separation ratio',0.045);
    const anchorAfter=pageToWorld(points.center,afterMove);
    close(anchorAfter.x,anchorBefore.x,host+' pinch midpoint world x is fixed',0.02);
    close(anchorAfter.y,anchorBefore.y,host+' pinch midpoint world y is fixed',0.02);
    samePhysics(beforePinch.rendered,afterMove.rendered,host+' native two-finger pinch');
    const moveTouch=moveEvents.filter(item=>item.type==='touchmove'&&item.trusted&&item.touches.length===2&&item.changedTouches.length>=1);
    assert.ok(moveTouch.length>0,host+' trusted native touchmove exists');
    for(const pointerId of pointerIds){
      const capture=moveEvents.find(item=>item.type==='gotpointercapture'&&item.pointerId===pointerId&&item.targetTestId===canvasId);
      const move=moveEvents.find(item=>item.type==='pointermove'&&item.pointerType==='touch'&&item.pointerId===pointerId&&item.targetTestId===canvasId);
      assert.ok(capture&&capture.trusted,host+' browser-issued gotpointercapture for touch '+pointerId);
      assert.ok(move&&move.trusted&&move.captureAtListener,host+' same captured touch pointer moved on canvas '+pointerId);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});ended=true;
    await page.waitForFunction(({id,ids})=>{
      const canvas=document.querySelector('[data-testid="'+id+'"]');
      return canvas&&ids.every(pointerId=>!canvas.hasPointerCapture(pointerId));
    },{id:canvasId,ids:pointerIds},{timeout:5000});
    const afterEnd=await read(page,file),endEvents=await events(page);
    sameCamera(afterMove.view,afterEnd.view,host+' touchend release does not move camera');
    samePhysics(beforePinch.rendered,afterEnd.rendered,host+' native pinch after end');
    assert.ok(endEvents.some(item=>item.type==='touchend'&&item.trusted),host+' trusted touchend exists');
    assert.equal(endEvents.some(item=>item.type==='pointercancel'&&item.pointerType==='touch'),false,host+' normal pinch is not cancelled');
    const cleanup=pointerIds.map(pointerId=>{
      const up=endEvents.find(item=>item.type==='pointerup'&&item.pointerId===pointerId);
      const lost=endEvents.find(item=>item.type==='lostpointercapture'&&item.pointerId===pointerId);
      assert.ok(up&&up.trusted,host+' same touch pointerup '+pointerId);
      assert.ok(lost&&lost.trusted,host+' same touch lostpointercapture '+pointerId);
      assert.ok(lost.time>=up.time,host+' pointer capture releases after touch pointerup '+pointerId);
      return {pointerId,pointerup:up,lostpointercapture:lost};
    });
    row.detail.pinch={center:points.center,start:points.start,end:points.end,startDistance:points.startDistance,
      endDistance:points.endDistance,expectedRatio:ratioExpected,actualRatio:afterEnd.view.scale/atStart.view.scale,
      worldAnchorBefore:anchorBefore,worldAnchorAfter:anchorAfter,captures,cleanup,twoContactStart,
      measuredHitTests:points.hitTests,testedCandidates:points.testedCandidates,events:endEvents,
      before:camera(beforePinch.view),after:camera(afterEnd.view),physicsPreserved:true};
    await capture(page,host,row,'03-two-contact-native-pinch');
    return afterEnd;
  }finally{
    if(!ended)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}).catch(()=>{});
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:false}).catch(()=>{});
    await cdp.detach().catch(()=>{});
  }
}
async function wheelZoom(run,beforeWheel) {
  const {page,file,host,row}=run,point=await measuredCanvasPoint(page,file,beforeWheel,3,82,'wheel anchor'),worldBefore=pageToWorld(point,beforeWheel);
  assert.equal((await hitCanvas(page,file,point)).isCanvas,true,host+' wheel anchor is an actual clear canvas point');
  await clearEvents(page);await page.mouse.move(point.x,point.y);await page.mouse.wheel(0,-80);
  await page.waitForFunction(({id,scale})=>{
    const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2View||'null');
    return v&&v.scale>scale+1e-4;
  },{id:hostCanvas(file),scale:beforeWheel.view.scale},{timeout:6000});
  const after=await read(page,file),ev=await events(page);
  assert.ok(after.view.scale>beforeWheel.view.scale,host+' trusted cursor wheel increases real camera scale');
  const worldAfter=pageToWorld(point,after);
  close(worldAfter.x,worldBefore.x,host+' wheel anchor world x',0.02);
  close(worldAfter.y,worldBefore.y,host+' wheel anchor world y',0.02);
  samePhysics(beforeWheel.rendered,after.rendered,host+' cursor-anchored wheel');
  const wheelEvent=ev.find(item=>item.type==='wheel'&&item.trusted);
  assert.ok(wheelEvent,host+' browser reports a trusted real wheel event');
  row.detail.wheel={point,hitTest:point.hitTest,testedCandidates:point.testedCandidates,worldBefore,worldAfter,before:camera(beforeWheel.view),after:camera(after.view),trustedEvent:wheelEvent,physicsPreserved:true};
  await capture(page,host,row,'04-cursor-anchored-wheel');
  return after;
}
async function postCameraRpEdit(run,beforeEdit) {
  const {page,file,host,row,canvasId}=run;
  assert.ok(Math.hypot(beforeEdit.view.offsetX-run.initialView.offsetX,beforeEdit.view.offsetY-run.initialView.offsetY)>1 ||
    Math.abs(beforeEdit.view.scale-run.initialView.scale)>1e-4,host+' actual pan/zoom changed the camera before Rp edit');
  const from=handleWorld(3),to=handleWorld(9),start=worldToPage(from,beforeEdit),target=worldToPage(to,beforeEdit);
  assert.ok(inRect(start,beforeEdit.rect,24)&&inRect(target,beforeEdit.rect,24),host+' post-camera Rp 3→9 targets remain inside measured canvas');
  const hit=await hitCanvas(page,file,start);assert.equal(hit.isCanvas,true,host+' post-camera Rp drag begins on actual canvas');
  const pixel=await canvasPixelProbe(page,file,start);
  assert.ok(pixel.exactColorPixelsIn17x17>0,host+' post-camera painted Rp handle agrees with actual b2View and canvas rectangle');
  const beforeParams=await ensureInspectorAndLayer(page,file);
  const paramsBefore=await readInputs(page,file),inputsBefore=modelParamsFromInputs(paramsBefore,file);
  assert.equal(inputsBefore.sliderR,3,host+' actual Rp is still stock 3 Ω after camera gestures');
  samePhysics(beforeEdit.rendered,(await read(page,file)).rendered,host+' opening actual panel after camera');
  const panelClosedAfterCamera=await closeInspector(page,file);await settle(page);
  const measured=await read(page,file);
  const startMeasured=worldToPage(from,measured),targetMeasured=worldToPage(to,measured);
  assert.ok(inRect(startMeasured,measured.rect,24)&&inRect(targetMeasured,measured.rect,24),host+' actual post-panel-closure view keeps inverse targets visible');
  const before=await read(page,file);
  await clearEvents(page);await page.mouse.move(startMeasured.x,startMeasured.y);await page.mouse.down();
  await page.mouse.move(targetMeasured.x,targetMeasured.y,{steps:8});await page.mouse.up();
  const expected=expectedCircuit(inputsBefore,9);
  await page.waitForFunction(({id,expected})=>{
    const state=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2Rendered||'null');
    return state&&state.topology==='series-parallel-dynamic'&&state.t===0&&
      Math.abs(Number(state.totalCurrent)-expected.totalCurrent)<=3e-7*Math.max(1,Math.abs(expected.totalCurrent));
  },{id:canvasId,expected},{timeout:8000});
  const after=await read(page,file),editEvents=await events(page);
  sameCamera(before.view,after.view,host+' actual geometry edit after manual camera must not move camera');
  const pointerCapture=assertCaptureRelease(editEvents,canvasId,'mouse',host+' post-camera actual Rp handle edit');
  const pointerMoves=editEvents.filter(item=>item.type==='pointermove'&&item.pointerId===pointerCapture.pointerId&&item.pointerType==='mouse');
  const terminalMove=pointerMoves.at(-1);
  assert.ok(terminalMove&&Number.isFinite(terminalMove.clientX),host+' actual final mouse pointer event is read back');
  const world=pageToWorld({x:terminalMove.clientX,y:terminalMove.clientY},before);
  const inferredRp=20*(world.y+0.7)/1.4;
  close(inferredRp,9,host+' inverse-mapped actual pointer means Rp=9 Ω',0.13);
  const oracle=verifyRenderedCircuit(after,inputsBefore,9,host+' post-camera independent DC oracle and KCL');
  const targetPixel=await canvasPixelProbe(page,file,targetMeasured);
  await capture(page,host,row,'05-post-camera-rp-9-ohm-panel-closed');
  const panel=await ensureInspectorAndLayer(page,file);
  const paramsAfter=await readInputs(page,file),inputsAfter=modelParamsFromInputs(paramsAfter,file);
  assert.equal(inputsAfter.sliderR,9,host+' actual reopened slider confirms Rp=9 Ω');
  for(const key of ['emf','internalR','r1','r2'])close(inputsAfter[key],inputsBefore[key],host+' camera edit does not alter '+key,1e-10);
  for(const [key,value] of Object.entries(inputsBefore)){
    if(key==='sliderR')continue;
    assert.equal(valuesByTestId(paramsAfter)[hostParamId(file,key)],valuesByTestId(paramsBefore)[hostParamId(file,key)],
      host+' actual inspector input is camera/geometry-stable '+key);
  }
  row.detail.postCameraRpEdit={startWorld:from,targetWorld:to,measuredStart:startMeasured,measuredTarget:targetMeasured,
    beforeView:camera(before.view),afterView:camera(after.view),actualInverse:{pointer:terminalMove,world,inferredRp},
    actualRpInputBefore:inputsBefore.sliderR,actualRpInputAfter:inputsAfter.sliderR,
    actualPaintedHandleBefore:pixel,actualPaintedHandleAfter:targetPixel,
    initialParams:inputsBefore,finalParams:inputsAfter,panel,panelClosedAfterCamera,pointerCapture,events:editEvents,
    independentDCKclOracle:oracle,physicsChangedByGeometry:true,cameraPreserved:true};
  row.postEditExpected=expected;row.postEditRendered=after.rendered;row.postEditInput=inputsAfter;
  return {after,inputsAfter,panel};
}
async function resetCamera(run,baseline,afterEdit) {
  const {page,file,host,row}=run,point=await measuredCanvasPoint(page,file,afterEdit,9,82,'camera reset double-click');
  assert.ok(inRect(point,afterEdit.rect,24),host+' camera-reset double-click target remains on canvas');
  assert.equal((await hitCanvas(page,file,point)).isCanvas,true,host+' camera reset uses actual canvas');
  await clearEvents(page);await page.mouse.dblclick(point.x,point.y,{delay:90});
  await page.waitForFunction(({id,target})=>{
    const v=JSON.parse(document.querySelector('[data-testid="'+id+'"]')?.dataset.b2View||'null');
    return v&&Math.abs(v.scale-target.scale)<1e-6&&Math.abs(v.offsetX-target.offsetX)<1e-4&&Math.abs(v.offsetY-target.offsetY)<1e-4;
  },{id:hostCanvas(file),target:camera(baseline.view)},{timeout:7000});
  const reset=await read(page,file),resetEvents=await events(page);
  sameCamera(reset.view,baseline.view,host+' trusted double-click restores captured stock closed-panel camera',1e-5);
  samePhysics(reset.rendered,afterEdit.rendered,host+' camera reset preserves edited B2 electrical state');
  const dbl=resetEvents.find(item=>item.type==='dblclick'&&item.trusted&&item.targetTestId===hostCanvas(file));
  assert.ok(dbl,host+' trusted double-click on canvas is the actual reset input');
  await capture(page,host,row,'06-double-click-camera-reset');
  const panel=await ensureInspectorAndLayer(page,file);
  const finalInputs=await readInputs(page,file),finalParams=modelParamsFromInputs(finalInputs,file);
  assert.equal(finalParams.sliderR,9,host+' actual Rp remains 9 Ω after camera-only reset');
  const finalRead=await read(page,file);
  samePhysics(reset.rendered,finalRead.rendered,host+' opening parameter panel after reset preserves electrical state');
  row.detail.cameraReset={point,hitTest:point.hitTest,testedCandidates:point.testedCandidates,
    before:camera(afterEdit.view),after:camera(reset.view),expectedStockCamera:camera(baseline.view),
    method:'trusted canvas dblclick',event:dbl,physicsAfterReset:reset.rendered,finalParams,panel};
  row.detail.status='PASS_SCOPED_B2_CAMERA_AND_POSTCAMERA_RP_KCL';
  row.status=row.detail.status;
  return {reset,finalInputs,finalParams};
}
async function runHost(browser,site,file) {
  const host=file?'file':'web',row={host,status:'RUNNING',screenshots:[]};let run=null;
  try{
    run=await contextPage(browser,site,file,row);report.hostsRun[host]=row;
    row.initialCamera=run.initialView;
    let afterPan;
    if(file){
      row.detail.reusedR140FileBackgroundClickPan={runId:48050544939,artifactId:16160884917,
        sourceHead:'4e551cae0a9186ba55d7dce055af065eef6aa334',
        sourceDiffToR141:['.github/workflows/v4-dot-direct-m11-native-touch.yml',
          'docs/final-parallel/direct-manipulation-dot/RECEIPT_R141_M11_MOTION_PENDING.md',
          'scripts/audit-dot-direct-m11-native-touch.mjs'],
        decision:'reuse verified file click/pan evidence; no repeated background gesture, start this independent fresh native-pinch check at stock camera',
        repeated:false};
      afterPan=run.baseline;
    }else afterPan=await safeClickAndPan(run);
    const afterPinch=await nativePinch(run,afterPan);
    const afterWheel=await wheelZoom(run,afterPinch);
    const edit=await postCameraRpEdit(run,afterWheel);
    const reset=await resetCamera(run,run.baseline,edit.after);
    row.status='PASS_SCOPED_B2_CAMERA_AND_POSTCAMERA_RP_KCL';
    row.summary={cameraGestures:file?'R140 reused file click/pan + captured native two-finger pinch + cursor-anchored wheel':
      'background click/pan + captured native two-finger pinch + cursor-anchored wheel',
      postCameraRp:'3→9 Ω',KCL:'branchCurrent1+branchCurrent2=totalCurrent',
      reset:'trusted double-click restores actual baseline camera without resetting Rp'};
  }catch(error){
    row.status='HOLD';row.error=String(error?.stack||error);
    try{if(run?.page){row.failureSnapshot=await read(run.page,file);row.failureEvents=await events(run.page);await capture(run.page,host,row,'HOLD');}}catch{}
  }finally{if(run)await run.context.close().catch(()=>{});}
  report.hostsRun[host]=row;return row;
}
async function main(){
  let site=null,browser=null;
  try{
    fs.mkdirSync(OUT,{recursive:true});fs.mkdirSync(path.dirname(FILE),{recursive:true});
    const distFile=path.join(DIST,'index.html');
    assert.ok(fs.existsSync(distFile),'public prebuilt web dist must already exist; this audit does not run a build');
    report.webDist={path:path.relative(process.cwd(),distFile),sha256:sha256(fs.readFileSync(distFile))};
    const result=spawnSync(process.execPath,['apps/singlefile-exporter/export.mjs','--model',MODEL,'--preset',PRESET,'--out',FILE],
      {encoding:'utf8',timeout:240000,maxBuffer:8*1024*1024});
    if(result.error||result.status!==0)throw new Error('public standalone B2 fixture export failed: '+String(result.stderr||result.stdout||result.error||'unknown').slice(-3000));
    const fixture=fs.readFileSync(FILE);report.fileFixture={path:path.relative(process.cwd(),FILE),bytes:fixture.length,sha256:sha256(fixture)};
    site=await startDistServer();browser=await launchBrowser();
    await runHost(browser,site,false);
    await runHost(browser,site,true);
    const globalFailures=[];
    for(const [name,values] of Object.entries({pageErrors:report.pageErrors,consoleErrors:report.consoleErrors,
      unexpectedExternalRequests:report.externalRequests,failedRequests:report.failedRequests,failedResponses:report.failedResponses}))
      if(values.length)globalFailures.push({check:name,values});
    report.globalChecks={noPageErrors:!report.pageErrors.length,noConsoleErrors:!report.consoleErrors.length,
      noUnexpectedExternalRequests:!report.externalRequests.length,noFailedRequests:!report.failedRequests.length,
      noFailedResponses:!report.failedResponses.length};
    report.globalFailures=globalFailures;
    const web=report.hostsRun.web,file=report.hostsRun.file;
    if(web?.status!=='PASS_SCOPED_B2_CAMERA_AND_POSTCAMERA_RP_KCL'||file?.status!=='PASS_SCOPED_B2_CAMERA_AND_POSTCAMERA_RP_KCL'||globalFailures.length){
      report.status='HOLD';process.exitCode=1;
    }else{
      const a=web.postEditRendered,b=file.postEditRendered;
      for(const key of ['t','totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'])
        close(a[key],b[key],'web/file B2 post-camera physics parity '+key,5e-7);
      assert.equal(web.postEditInput.sliderR,9,'web actual final Rp');
      assert.equal(file.postEditInput.sliderR,9,'file actual final Rp');
      report.parity={preset:PRESET,topology:TOPOLOGY,postCameraRp:9,
        fields:['t','totalCurrent','terminalVoltage','branchCurrent1','branchCurrent2','outputPower'],
        scope:'same single B2 stock preset and post-camera direct input on actual web and disconnected standalone hosts'};
      report.status='PASS_SCOPED_B2_CAMERA_AND_POSTCAMERA_RP_KCL_ONLY';
    }
  }catch(error){report.status='HOLD';report.error=String(error?.stack||error);process.exitCode=1;}
  finally{
    if(browser)await browser.close().catch(()=>{});
    if(site)await new Promise(resolve=>site.server.close(resolve));
    report.finishedAt=new Date().toISOString();
    fs.mkdirSync(OUT,{recursive:true});
    fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
    process.stdout.write(JSON.stringify({status:report.status,hosts:Object.fromEntries(Object.entries(report.hostsRun).map(([host,row])=>[host,row.status])),
      screenshots:report.screenshots.length,report:path.relative(process.cwd(),path.join(OUT,'report.json'))},null,2)+'\n');
  }
}
main();
