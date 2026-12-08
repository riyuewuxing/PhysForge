#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset as selectWebPreset } from './visual-audit.mjs';

// M11-only camera parity delta. Reuses all previously proved M11 scalar,
// bob/capture, layer, and view cases; it exercises only background pan,
// native wheel, two-contact camera pinch, one inverse-mapped bob edit after
// those transforms, and the camera-only double-click reset.
const PRODUCT_BASE = '6b3275d01ce12c63632f289e1df59dc7651472b1';
const CAMERA_ROUTE_FIX = 'b329bfa801c8e8ccd63508860799193b1ef566d7'; // R182 host opt-in; product remains root-owned
const MODEL = 'mech-shm-resonance';
const PRESET = 'large-angle-nonisochronous';
const MODE = 'pendulum-compare';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const FRAME = 'shmRendered';
const VIEW = 'pendulumFraming';
const WIDTH = 1440;
const HEIGHT = 900;
const DPR = 2;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m11-camera-final',
  process.argv.includes('--web-only-bob-followup') ? 'web-bob-followup' : '');
const FILE_HTML = path.join(OUT, 'singlefile', 'm11-large-angle-camera.html');
const CAMERA_KEYS = ['width', 'height', 'scale', 'offsetX', 'offsetY'];
const STOCK = Object.freeze({
  mode: MODE, lengthL: 1.2, gravityG: 9.8, massM: 1,
  initialAngleDeg: 60, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 2.86
});
const EDIT = Object.freeze({ lengthL: 1.4, initialAngleDeg: 45 });
const hash = value => createHash('sha256').update(value).digest('hex');
const canvasId = file => file ? FILE_CANVAS : WEB_CANVAS;
const canvasSel = file => '[data-testid="' + canvasId(file) + '"]';

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function markPhase(row, name, status = 'complete', details = {}) {
  if (!Array.isArray(row.phases)) row.phases = [];
  row.phases.push({ name, status, at: new Date().toISOString(), ...details });
}
function close(actual, expected, label, tolerance = 1e-7) {
  assert.ok(Number.isFinite(Number(actual)) && Number.isFinite(Number(expected)) &&
    Math.abs(Number(actual) - Number(expected)) <= tolerance * Math.max(1, Math.abs(Number(expected))),
    label + ': expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function camera(view) {
  return Object.fromEntries(CAMERA_KEYS.map(key => [key, view?.[key]]));
}
function sameCamera(a, b, label, tolerance = 1e-7) {
  for (const key of CAMERA_KEYS) close(a?.[key], b?.[key], label + ' camera ' + key, tolerance);
}
function cameraChanged(a, b) {
  return CAMERA_KEYS.some(key => Math.abs(Number(a?.[key]) - Number(b?.[key])) > 1e-4);
}
function samePhysical(a, b, label) {
  const keys = [
    'mode','t','lengthL','gravityG','massM','initialAngleDeg','dampingGamma','driveAccelAmp','driveOmega',
    'thetaRad','thetaDeg','omega','thetaLinearRad','thetaLinearDeg','omegaLinear','kineticEnergy',
    'potentialEnergy','mechanicalEnergy','heatLostJ','driveWorkJ','energyResidual','tensionN',
    'dissipationPowerW','drivePowerW','w0','measuredPeriod','linearResponseDefined','linearResponseAmplitude'
  ];
  const projection = frame => Object.fromEntries(keys.filter(key =>
    Object.prototype.hasOwnProperty.call(frame || {}, key)).map(key => [key, frame[key]]));
  assert.deepEqual(projection(a), projection(b), label + ': actual M11 parameters/state/observables/time changed during a camera-only gesture');
}
function ppm(view) {
  return Math.max(1e-8, Math.min(view.width, view.height) * 0.24 * view.scale);
}
function worldToPage(world, snapshot) {
  const v = snapshot.view, r = snapshot.rect, scale = ppm(v);
  return {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * scale) * r.width / v.width,
    y: r.y + (0.50 * v.height + v.offsetY - world.y * scale) * r.height / v.height
  };
}
function pageToWorld(point, snapshot) {
  const v = snapshot.view, r = snapshot.rect;
  const x = (point.x - r.x) * v.width / r.width;
  const y = (point.y - r.y) * v.height / r.height;
  const scale = ppm(v);
  return {
    x: (x - 0.45 * v.width - v.offsetX) / scale,
    y: (0.50 * v.height + v.offsetY - y) / scale
  };
}
function bobWorld(frame) {
  return { x: Number(frame.lengthL) * Math.sin(Number(frame.thetaRad)),
    y: -Number(frame.lengthL) * Math.cos(Number(frame.thetaRad)) };
}
function distanceToSegment(point, start, end) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 > 0 ? Math.max(0, Math.min(1, ((point.x-start.x)*dx + (point.y-start.y)*dy) / length2)) : 0;
  return Math.hypot(point.x - (start.x + t*dx), point.y - (start.y + t*dy));
}
function inRect(point, rect, margin = 24) {
  return point.x >= rect.x + margin && point.x <= rect.x + rect.width - margin &&
    point.y >= rect.y + margin && point.y <= rect.y + rect.height - margin;
}
function physicalOracle(frame, params, label) {
  assert.equal(frame.mode, MODE, label + ' mode');
  close(frame.t, 0, label + ' initial-only time', 1e-12);
  for (const key of ['lengthL','gravityG','massM','initialAngleDeg']) close(frame[key], params[key], label + ' parameter ' + key);
  const theta = params.initialAngleDeg * Math.PI / 180;
  const potential = params.massM * params.gravityG * params.lengthL * (1 - Math.cos(theta));
  const w0 = Math.sqrt(params.gravityG / params.lengthL);
  close(frame.thetaDeg, params.initialAngleDeg, label + ' real state angle', 1e-8);
  close(frame.omega, 0, label + ' initial angular speed', 1e-12);
  close(frame.kineticEnergy, 0, label + ' initial kinetic energy', 1e-12);
  close(frame.potentialEnergy, potential, label + ' independent m g L (1-cos(theta))');
  close(frame.mechanicalEnergy, potential, label + ' initial mechanical energy');
  close(frame.energyResidual, 0, label + ' energy residual', 1e-10);
  close(frame.tensionN, params.massM * params.gravityG * Math.cos(theta),
    label + ' independent static radial tension');
  close(frame.w0, w0, label + ' independent sqrt(g/L)');
  close(frame.heatLostJ, 0, label + ' initial dissipated heat', 1e-12);
  close(frame.driveWorkJ, 0, label + ' initial external work', 1e-12);
  return { t: frame.t, lengthL: params.lengthL, initialAngleDeg: params.initialAngleDeg,
    thetaDeg: frame.thetaDeg, kineticEnergy: frame.kineticEnergy, potentialEnergy: frame.potentialEnergy,
    mechanicalEnergy: frame.mechanicalEnergy, tensionN: frame.tensionN, w0: frame.w0 };
}
async function read(page, file) {
  return page.getByTestId(canvasId(file)).evaluate((canvas, names) => {
    const parse = value => { try { return value ? JSON.parse(value) : null; } catch { return null; } };
    const r = canvas.getBoundingClientRect();
    return { rendered: parse(canvas.dataset[names.frame]), view: parse(canvas.dataset[names.view]),
      rect: { x:r.x, y:r.y, width:r.width, height:r.height, left:r.left, right:r.right, top:r.top, bottom:r.bottom },
      backing: { width:canvas.width, height:canvas.height },
      dpr: { x:canvas.width/Math.max(1,r.width), y:canvas.height/Math.max(1,r.height) },
      style: { touchAction:getComputedStyle(canvas).touchAction, cursor:getComputedStyle(canvas).cursor }
    };
  }, { frame: FRAME, view: VIEW });
}
async function waitInitial(page, file) {
  await page.waitForFunction(({ selector, frameKey, viewKey, expected }) => {
    const canvas = document.querySelector(selector);
    let frame, view;
    try { frame = JSON.parse(canvas?.dataset[frameKey] || 'null'); } catch {}
    try { view = JSON.parse(canvas?.dataset[viewKey] || 'null'); } catch {}
    return frame && view && frame.t === 0 && frame.mode === expected.mode &&
      frame.lengthL === expected.lengthL && frame.initialAngleDeg === expected.initialAngleDeg;
  }, { selector:canvasSel(file), frameKey:FRAME, viewKey:VIEW, expected:STOCK }, { timeout:20000 });
}
async function waitFrameParams(page, file, params) {
  await page.waitForFunction(({ selector, frameKey, expected }) => {
    const canvas = document.querySelector(selector);
    let frame;
    try { frame = JSON.parse(canvas?.dataset[frameKey] || 'null'); } catch {}
    return frame && frame.t === 0 && Object.entries(expected).every(([key,value]) =>
      typeof value === 'string' ? frame[key] === value :
        Number.isFinite(Number(frame[key])) && Math.abs(Number(frame[key])-value) < 1e-8);
  }, { selector:canvasSel(file), frameKey:FRAME, expected:params }, { timeout:12000 });
}
async function waitCameraChange(page, file, before, label) {
  await page.waitForFunction(({ selector, viewKey, before }) => {
    const canvas=document.querySelector(selector); let view;
    try { view=JSON.parse(canvas?.dataset[viewKey] || 'null'); } catch {}
    return view && ['scale','offsetX','offsetY'].some(key =>
      Math.abs(Number(view[key])-Number(before[key])) > 1e-4);
  }, { selector:canvasSel(file), viewKey:VIEW, before:camera(before) }, { timeout:8000 })
    .catch(error => { throw new Error(label + ' produced no measured M11 camera change: ' + error.message); });
}
async function waitTwoFrames(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
function watchPage(page, transport, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push('console: ' + message.text()); });
  page.on('request', request => {
    if (!/^https?:/i.test(request.url())) return;
    if (transport === 'file') errors.push('unexpected HTTP request from disconnected standalone: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected external web request: ' + request.url());
  });
}
async function capture(page, host, phase, report, row) {
  const bytes = await page.screenshot({ animations:'disabled' });
  const filename = host + '-' + phase + '.png';
  const destination = path.join(OUT, filename);
  fs.mkdirSync(path.dirname(destination), { recursive:true });
  fs.writeFileSync(destination, bytes);
  const item = { host, phase, file:path.relative(ROOT,destination), bytes:bytes.length,
    sha256:hash(bytes), width:bytes.readUInt32BE(16), height:bytes.readUInt32BE(20) };
  report.screenshots.push(item); row.screenshots.push(item); return item;
}
async function installEventWitness(page, file) {
  await page.evaluate(id => {
    window.__m11CameraEvents = [];
    const types = ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture',
      'touchstart','touchmove','touchend','touchcancel','wheel','dblclick'];
    for (const type of types) document.addEventListener(type, event => {
      const target = event.target instanceof Element ? event.target : null;
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const rect = canvas?.getBoundingClientRect();
      const item = { type, trusted:event.isTrusted,
        pointerId:Number.isFinite(event.pointerId)?event.pointerId:null,
        pointerType:event.pointerType||null, button:Number.isFinite(event.button)?event.button:null,
        buttons:Number.isFinite(event.buttons)?event.buttons:null,
        clientX:Number.isFinite(event.clientX)?event.clientX:null, clientY:Number.isFinite(event.clientY)?event.clientY:null,
        deltaY:Number.isFinite(event.deltaY)?event.deltaY:null,
        targetTestId:target?.closest('[data-testid]')?.getAttribute('data-testid')||null,
        hitTestId:rect&&Number.isFinite(event.clientX)?document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-testid]')?.getAttribute('data-testid')||null:null,
        captureAtListener:event instanceof PointerEvent&&canvas?canvas.hasPointerCapture(event.pointerId):null,
        touchCount:event instanceof TouchEvent?event.touches.length:null,
        changedTouchCount:event instanceof TouchEvent?event.changedTouches.length:null,
        time:performance.now()
      };
      if (event instanceof TouchEvent) item.changedTouches=Array.from(event.changedTouches,t=>({x:t.clientX,y:t.clientY}));
      window.__m11CameraEvents.push(item);
    }, true);
  }, canvasId(file));
}
async function clearEvents(page) { await page.evaluate(() => { window.__m11CameraEvents=[]; }); }
async function getEvents(page) { return page.evaluate(() => JSON.parse(JSON.stringify(window.__m11CameraEvents||[]))); }
async function hitCanvas(page, file, point) {
  return page.evaluate(({ id, point }) => {
    const el=document.elementFromPoint(point.x,point.y);
    const canvas=document.querySelector('[data-testid="'+id+'"]');
    return { isCanvas:el===canvas||Boolean(el?.closest('[data-testid="'+id+'"]')),
      targetTestId:el?.closest('[data-testid]')?.getAttribute('data-testid')||null,
      cursor:canvas?getComputedStyle(canvas).cursor:null };
  }, { id:canvasId(file), point });
}
function screenSegment(snapshot) {
  const pivot=worldToPage({x:0,y:0},snapshot), bob=worldToPage(bobWorld(snapshot.rendered),snapshot);
  return { pivot, bob };
}
const fractions = [
  [0.10,0.16],[0.26,0.16],[0.44,0.16],[0.62,0.16],[0.82,0.16],
  [0.10,0.35],[0.26,0.35],[0.44,0.35],[0.62,0.35],[0.82,0.35],
  [0.10,0.56],[0.26,0.56],[0.44,0.56],[0.62,0.56],[0.82,0.56],
  [0.10,0.77],[0.26,0.77],[0.44,0.77],[0.62,0.77],[0.82,0.77],
  [0.10,0.88],[0.44,0.88],[0.82,0.88]
];
function candidatePoints(snapshot, minimumClearance=96) {
  const segment=screenSegment(snapshot), rect=snapshot.rect;
  return fractions.map(([fx,fy]) => {
    const point={x:rect.x+rect.width*fx,y:rect.y+rect.height*fy};
    return { ...point, fx, fy, clearancePx:distanceToSegment(point,segment.pivot,segment.bob) };
  }).filter(point=>inRect(point,rect,28)&&point.clearancePx>=minimumClearance)
    .sort((a,b)=>b.clearancePx-a.clearancePx);
}
async function measuredBackground(page,file,snapshot,label,minimumClearance=96,options={}) {
  const tested=[];
  if(!options.requireFreshNativeHover) {
    for(const candidate of candidatePoints(snapshot,minimumClearance)) {
      const hit=await hitCanvas(page,file,candidate);
      tested.push({point:candidate,hit});
      if(hit.isCanvas&&hit.cursor!=='pointer') return { ...candidate, hit, testedCandidates:tested };
    }
    throw new Error(label+' has no real unobscured M11 canvas point safely away from pivot-to-bob input; candidates='+JSON.stringify(tested.slice(0,8)));
  }
  const id=canvasId(file);
  // elementFromPoint alone does not move the native pointer, so :hover cursor
  // state can still describe the previously dragged bob. This stricter branch
  // is Web-follow-up-only and rechecks after a trusted, released mousemove.
  await clearEvents(page);
  for(const candidate of candidatePoints(snapshot,minimumClearance)) {
    const before=await hitCanvas(page,file,candidate);
    const probe={point:candidate,hitBeforeHover:before};
    tested.push(probe);
    if(!before.isCanvas)continue;
    await page.mouse.move(candidate.x,candidate.y);
    await waitTwoFrames(page);
    const hit=await hitCanvas(page,file,candidate),events=await getEvents(page);
    const hoverMove=[...events].reverse().find(event=>event.type==='pointermove'&&event.trusted&&
      event.pointerType==='mouse'&&event.targetTestId===id&&event.hitTestId===id&&event.buttons===0&&
      Number.isFinite(event.clientX)&&Number.isFinite(event.clientY)&&
      Math.hypot(event.clientX-candidate.x,event.clientY-candidate.y)<=1);
    probe.hitAfterHover=hit;probe.hoverMove=hoverMove||null;
    if(hit.isCanvas&&hoverMove&&hit.cursor!=='pointer')
      return { ...candidate, hitBeforeHover:before, hit, hoverMove, testedCandidates:tested };
  }
  throw new Error(label+' has no real unobscured M11 canvas point with a trusted released pointermove and non-handle cursor after hover; candidates='+JSON.stringify(tested.slice(0,8)));
}
async function measuredPanPair(page,file,snapshot,delta={x:58,y:-42},minimumClearance=110) {
  const tested=[];
  for(const start of candidatePoints(snapshot,minimumClearance)) {
    const end={x:start.x+delta.x,y:start.y+delta.y};
    if(!inRect(end,snapshot.rect,28)||distanceToSegment(end,screenSegment(snapshot).pivot,screenSegment(snapshot).bob)<110)continue;
    const startHit=await hitCanvas(page,file,start),endHit=await hitCanvas(page,file,end);
    tested.push({start:{x:start.x,y:start.y,fx:start.fx,fy:start.fy,hit:startHit},end:{...end,hit:endHit}});
    if(startHit.isCanvas&&endHit.isCanvas&&startHit.cursor!=='pointer'&&endHit.cursor!=='pointer')
      return {start,end,delta,startHit,endHit,testedCandidates:tested};
  }
  throw new Error('No M11 pan start/end pair has real canvas hits and >110 CSS px handle clearance; '+JSON.stringify(tested.slice(0,8)));
}
async function measuredPinch(page,file,snapshot) {
  const tested=[],rect=snapshot.rect,segment=screenSegment(snapshot),startDistance=72,endDistance=116;
  for(const [fx,fy] of [[0.15,0.18],[0.50,0.18],[0.84,0.18],[0.15,0.40],[0.84,0.40],
    [0.15,0.62],[0.84,0.62],[0.15,0.82],[0.50,0.82],[0.84,0.82],[0.32,0.52],[0.68,0.52]]) {
    const center={x:rect.x+rect.width*fx,y:rect.y+rect.height*fy};
    const start=[{x:center.x-startDistance/2,y:center.y},{x:center.x+startDistance/2,y:center.y}];
    const end=[{x:center.x-endDistance/2,y:center.y},{x:center.x+endDistance/2,y:center.y}];
    const all=[...start,...end],clearancePx=Math.min(...all.map(point=>distanceToSegment(point,segment.pivot,segment.bob)));
    if(!all.every(point=>inRect(point,rect,30))||clearancePx<82)continue;
    const hitTests=[];for(const point of all)hitTests.push(await hitCanvas(page,file,point));
    tested.push({center,start,end,clearancePx,hitTests});
    if(hitTests.every(hit=>hit.isCanvas))return {center,start,end,startDistance,endDistance,
      ratio:endDistance/startDistance,clearancePx,hitTests,testedCandidates:tested};
  }
  throw new Error('No native M11 pinch pair fits the real canvas with >=82px clearance from the physical bob/rod; '+JSON.stringify(tested.slice(0,8)));
}
async function assertPointerPanTrace(page,file,label) {
  const trace=await getEvents(page),id=canvasId(file);
  const down=trace.find(event=>event.type==='pointerdown'&&event.trusted&&event.pointerType==='mouse'&&event.targetTestId===id);
  assert.ok(down,label+' trusted native mouse pointerdown on M11 canvas');
  const moves=trace.filter(event=>event.type==='pointermove'&&event.trusted&&event.pointerId===down.pointerId&&event.pointerType==='mouse'&&event.targetTestId===id);
  assert.ok(moves.length>0,label+' same real mouse pointer moved on M11 canvas');
  const up=trace.find(event=>event.type==='pointerup'&&event.trusted&&event.pointerId===down.pointerId);
  assert.ok(up,label+' same real pointerup');
  return {down,moves,up,trace};
}
async function closePanels(page,file) {
  const panelId=file?'sf-parameter-panel':'right-control-panel';
  if(file) {
    const toggle=page.getByTestId('sf-toggle-parameters');
    if(await toggle.count()&&await toggle.getAttribute('aria-expanded')==='true')await toggle.click();
  } else {
    const panel=page.getByTestId(panelId);
    if(await panel.count()&&await panel.isVisible()) {
      const close=page.getByTestId('btn-close-parameter-panel');
      assert.equal(await close.count(),1,'web parameter panel close control exists');
      await close.click();
    }
  }
  const panel=page.getByTestId(panelId);
  if(await panel.count())await panel.waitFor({state:'hidden'});
  return {panelId,visible:await panel.isVisible().catch(()=>false),
    toggleExpanded:file?await page.getByTestId('sf-toggle-parameters').getAttribute('aria-expanded'):null};
}
async function openWeb(browser,origin,row) {
  const context=await browser.newContext({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:DPR,
    locale:'zh-CN',serviceWorkers:'block',hasTouch:true,isMobile:false});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];watchPage(page,'web',origin,errors);
  try {
    const url=new URL('/PhysForge/',origin);url.searchParams.set('model',MODEL);
    await page.goto(url.toString(),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(model=>document.querySelector('[data-testid="app-shell"]')?.dataset.modelId===model,
      MODEL,{timeout:20000});
    await selectWebPreset(page,PRESET,true);await waitInitial(page,false);
    row.appOpen={url:url.toString(),model:MODEL,preset:PRESET};
    return {context,page,errors};
  } catch(error) {
    error.auditHost={context,page,errors};
    throw error;
  }
}
function exportStandalone(report) {
  fs.mkdirSync(path.dirname(FILE_HTML),{recursive:true});
  const stdout=execFileSync(process.execPath,[path.resolve(ROOT,'apps/singlefile-exporter/export.mjs'),
    '--model',MODEL,'--preset',PRESET,'--out',FILE_HTML],{cwd:ROOT,encoding:'utf8',timeout:240000,maxBuffer:12*1024*1024});
  assert.ok(fs.existsSync(FILE_HTML),'M11 standalone export did not create requested HTML');
  const bytes=fs.readFileSync(FILE_HTML);
  report.standalone={file:path.relative(ROOT,FILE_HTML),bytes:bytes.length,sha256:hash(bytes),stdout:stdout.trim().slice(-1200)};
  return FILE_HTML;
}
async function openFile(browser,file,row) {
  const context=await browser.newContext({viewport:{width:WIDTH,height:HEIGHT},deviceScaleFactor:DPR,
    locale:'zh-CN',serviceWorkers:'block',offline:true,hasTouch:true,isMobile:false});
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const errors=[];watchPage(page,'file',null,errors);
  try {
    await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
    await page.getByTestId('singlefile-shell').waitFor({state:'visible',timeout:20000});
    await page.getByTestId(FILE_CANVAS).waitFor({state:'visible',timeout:15000});
    const preset=page.locator('[data-testid="sf-preset-list"] [data-preset-id="'+PRESET+'"]');
    assert.equal(await preset.count(),1,'standalone contains exact large-angle stock selector');
    if(await preset.getAttribute('aria-pressed')!=='true')await preset.click();
    await waitInitial(page,true);
    row.appOpen={url:'file:// disconnected standalone',model:MODEL,preset:PRESET};
    return {context,page,errors};
  } catch(error) {
    error.auditHost={context,page,errors};
    throw error;
  }
}
function m11EditPose(snapshot) {
  const from=bobWorld(snapshot.rendered);
  const start=worldToPage(from,snapshot);
  const targetParams={...STOCK,...EDIT};
  const targetWorld={x:EDIT.lengthL*Math.sin(EDIT.initialAngleDeg*Math.PI/180),
    y:-EDIT.lengthL*Math.cos(EDIT.initialAngleDeg*Math.PI/180)};
  const target=worldToPage(targetWorld,snapshot);
  return {from,start,targetParams,targetWorld,target};
}
function editPoseFits(snapshot,pose,margin=28) {
  return inRect(pose.start,snapshot.rect,margin)&&inRect(pose.target,snapshot.rect,margin);
}
async function executeWebBobFollowup(page,errors,report,row) {
  const host='web';
  row.status='HOLD';markPhase(row,'web-bob-followup','started');
  try {
    const panel=await closePanels(page,false);
    assert.equal(panel.visible,false,'web parameter panel truly closed before focused camera baseline');
    await waitTwoFrames(page);
    const baseline=await read(page,false);
    assert.ok(baseline.rendered&&baseline.view&&baseline.rect.width>300&&baseline.rect.height>240,
      'web real M11 canvas/frame/view available');
    for(const [key,value] of Object.entries(STOCK)) {
      if(typeof value==='string')assert.equal(baseline.rendered[key],value,'exact named stock '+key);
      else close(baseline.rendered[key],value,'exact named stock '+key);
    }
    physicalOracle(baseline.rendered,STOCK,'Web focused stock independent physical oracle');
    row.stockPhysical=baseline.rendered;row.stockCamera=camera(baseline.view);
    row.viewport={rect:baseline.rect,backing:baseline.backing,dpr:baseline.dpr,touchAction:baseline.style.touchAction};
    await capture(page,host,'00-stock-baseline',report,row);
    await installEventWitness(page,false);

    // This delta is intentionally modest: R201 already proved Web pan/pinch/wheel,
    // but the chained zoom left the real bob outside the usable canvas.
    markPhase(row,'controlled-background-pan','started');
    const initialPan=await measuredPanPair(page,false,baseline,{x:36,y:-24},100);
    await clearEvents(page);await page.mouse.move(initialPan.start.x,initialPan.start.y);await page.mouse.down();
    await page.mouse.move(initialPan.end.x,initialPan.end.y,{steps:5});await page.mouse.up();
    await waitCameraChange(page,false,baseline.view,'Web focused non-identity background pan');
    let beforePan=baseline,afterPan=await read(page,false);
    const firstFrom=worldToPage(bobWorld(baseline.rendered),baseline);
    const firstTo=worldToPage(bobWorld(afterPan.rendered),afterPan);
    const initialResponse={x:(firstTo.x-firstFrom.x)/initialPan.delta.x,
      y:(firstTo.y-firstFrom.y)/initialPan.delta.y};
    assert.ok(Number.isFinite(initialResponse.x)&&Math.abs(initialResponse.x)>0.05&&
      Number.isFinite(initialResponse.y)&&Math.abs(initialResponse.y)>0.05,
      'initial real pan establishes a finite measured screen response for restorative drags');
    samePhysical(beforePan.rendered,afterPan.rendered,'Web focused background pan');
    close(afterPan.view.scale,beforePan.view.scale,'focused pan preserves camera zoom',1e-7);
    assert.ok(Math.hypot(afterPan.view.offsetX-beforePan.view.offsetX,
      afterPan.view.offsetY-beforePan.view.offsetY)>1,'measured background pan changes camera offset');
    let panTrace=await assertPointerPanTrace(page,false,'Web focused background pan');
    const panRows=[{pair:initialPan,before:camera(beforePan.view),after:camera(afterPan.view),
      pointerEvents:panTrace,physicsUnchanged:true}];
    await capture(page,host,'01-controlled-background-pan',report,row);
    markPhase(row,'controlled-background-pan','complete',
      {cameraBefore:camera(beforePan.view),cameraAfter:camera(afterPan.view)});

    // If the modest pan still crowds either real pose, move the camera only by
    // further trusted, measured background drags. No scene/model value is set.
    let pose=m11EditPose(afterPan);
    assert.ok(editPoseFits(baseline,m11EditPose(baseline),28),
      'the actual stock bob and 45-degree target are visible before any camera gesture');
    const restorative=[];
    for(let attempt=0;!editPoseFits(afterPan,pose,28)&&attempt<3;attempt++) {
      const xs=[pose.start.x,pose.target.x],ys=[pose.start.y,pose.target.y];
      const spanX=Math.max(...xs)-Math.min(...xs),spanY=Math.max(...ys)-Math.min(...ys);
      assert.ok(spanX<=afterPan.rect.width-56&&spanY<=afterPan.rect.height-56,
        'real bob and target pose extent can fit within the measured viewport without scaling or clipping');
      const desired={x:afterPan.rect.x+afterPan.rect.width/2-(Math.min(...xs)+Math.max(...xs))/2,
        y:afterPan.rect.y+afterPan.rect.height/2-(Math.min(...ys)+Math.max(...ys))/2};
      const beforePoint=worldToPage(pose.from,beforePan),afterPoint=worldToPage(pose.from,afterPan);
      const observed={x:afterPoint.x-beforePoint.x,y:afterPoint.y-beforePoint.y};
      const lastDelta=panRows[panRows.length-1].pair.delta;
      const ratio={x:Math.abs(lastDelta.x)>1?observed.x/lastDelta.x:initialResponse.x,
        y:Math.abs(lastDelta.y)>1?observed.y/lastDelta.y:initialResponse.y};
      assert.ok(Number.isFinite(ratio.x)&&Math.abs(ratio.x)>0.05&&Number.isFinite(ratio.y)&&Math.abs(ratio.y)>0.05,
        'actual measured pan gives finite nonzero screen response for both axes');
      let delta={x:desired.x/ratio.x,y:desired.y/ratio.y};
      const max=Math.max(Math.abs(delta.x),Math.abs(delta.y));
      if(max>80){const factor=80/max;delta={x:delta.x*factor,y:delta.y*factor};}
      assert.ok(Math.hypot(delta.x,delta.y)>=8,
        'remaining visible-locus correction is large enough for a real pointer pan');
      const pair=await measuredPanPair(page,false,afterPan,delta,100);
      beforePan=afterPan;
      await clearEvents(page);await page.mouse.move(pair.start.x,pair.start.y);await page.mouse.down();
      await page.mouse.move(pair.end.x,pair.end.y,{steps:5});await page.mouse.up();
      await waitCameraChange(page,false,beforePan.view,'Web measured restorative background pan '+(attempt+1));
      afterPan=await read(page,false);
      samePhysical(beforePan.rendered,afterPan.rendered,'Web restorative background pan '+(attempt+1));
      close(afterPan.view.scale,beforePan.view.scale,'restorative pan preserves camera zoom',1e-7);
      panTrace=await assertPointerPanTrace(page,false,'Web restorative background pan '+(attempt+1));
      restorative.push({pair,before:camera(beforePan.view),after:camera(afterPan.view),desiredScreenShift:desired,
        measuredScreenShift:observed,pointerEvents:panTrace,physicsUnchanged:true});
      panRows.push(restorative[restorative.length-1]);
      await capture(page,host,'01-restorative-pan-'+(attempt+1),report,row);
      pose=m11EditPose(afterPan);
    }
    assert.ok(editPoseFits(afterPan,pose,28),
      'real stock bob and requested 45-degree target both remain visible after measured camera-only panning; '+JSON.stringify(pose));
    assert.ok(cameraChanged(baseline.view,afterPan.view),
      'camera remains genuinely non-identity before physical bob edit');
    row.pan={initial:panRows[0],restorative,cameraAfter:camera(afterPan.view),pose};
    markPhase(row,'visible-locus','complete',{pose,camera:camera(afterPan.view),restorativePanCount:restorative.length});

    // Only after a measured camera transform, edit the actual painted bob.
    const beforeDrag=await read(page,false),dragPose=m11EditPose(beforeDrag);
    assert.ok(editPoseFits(beforeDrag,dragPose,28),'pre-drag actual bob and target remain inside measured canvas');
    assert.equal((await hitCanvas(page,false,dragPose.start)).isCanvas,true,
      'actual rendered pendulum bob start hits Web canvas');
    const painted=await page.getByTestId(WEB_CANVAS).evaluate((canvas,point)=>{
      const r=canvas.getBoundingClientRect(),ctx=canvas.getContext('2d',{willReadFrequently:true})||canvas.getContext('2d');
      const sx=canvas.width/Math.max(1,r.width),sy=canvas.height/Math.max(1,r.height);
      const bx=(point.x-r.left)*sx,by=(point.y-r.top)*sy,rad=18;
      const x0=Math.max(0,Math.floor(bx-rad*sx)),x1=Math.min(canvas.width-1,Math.ceil(bx+rad*sx));
      const y0=Math.max(0,Math.floor(by-rad*sy)),y1=Math.min(canvas.height-1,Math.ceil(by+rad*sy));
      if(!ctx||x1<x0||y1<y0)return {readable:false};
      const image=ctx.getImageData(x0,y0,x1-x0+1,y1-y0+1);let count=0,sumX=0,sumY=0;
      for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
        const k=(y*image.width+x)*4,r=image.data[k],g=image.data[k+1],b=image.data[k+2],a=image.data[k+3];
        if(a>80&&b>100&&b-r>24&&g-r>14){count++;sumX+=x0+x;sumY+=y0+y;}
      }
      return {readable:true,bluePixels:count,centroidCss:count?{x:r.left+sumX/count/sx,y:r.top+sumY/count/sy}:null,
        target:point,rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
    },dragPose.start);
    assert.ok(painted.readable&&painted.bluePixels>=20&&painted.centroidCss&&
      Math.hypot(painted.centroidCss.x-dragPose.start.x,painted.centroidCss.y-dragPose.start.y)<=4,
      'actual visible blue bob pixels agree with the real drag start within 4 CSS px: '+JSON.stringify(painted));
    await clearEvents(page);await page.mouse.move(dragPose.start.x,dragPose.start.y);await page.mouse.down();
    await page.mouse.move(dragPose.target.x,dragPose.target.y,{steps:9});
    await waitFrameParams(page,false,dragPose.targetParams);
    const duringDrag=await read(page,false);
    sameCamera(beforeDrag.view,duringDrag.view,'real bob drag under transformed camera');
    await page.mouse.up();await waitTwoFrames(page);await waitFrameParams(page,false,dragPose.targetParams);
    const editEvents=await assertPointerPanTrace(page,false,'real Web bob edit after camera pan');
    const afterDrag=await read(page,false);
    sameCamera(beforeDrag.view,afterDrag.view,'Web camera remains stable across bob edit/release');
    const editOracle=physicalOracle(afterDrag.rendered,dragPose.targetParams,'Web post-camera physical edit oracle');
    assert.notDeepEqual(
      Object.fromEntries(['lengthL','initialAngleDeg','mechanicalEnergy'].map(key=>[key,beforeDrag.rendered[key]])),
      Object.fromEntries(['lengthL','initialAngleDeg','mechanicalEnergy'].map(key=>[key,afterDrag.rendered[key]])),
      'real Web bob drag changes the intended parameter/state, not camera only');
    row.postCameraBob={pose:dragPose,paintedBob:painted,pointerEvents:editEvents,
      cameraBefore:camera(beforeDrag.view),cameraDuring:camera(duringDrag.view),cameraAfter:camera(afterDrag.view),
      parametersAfter:{lengthL:afterDrag.rendered.lengthL,initialAngleDeg:afterDrag.rendered.initialAngleDeg},
      physicalOracle:editOracle};
    await capture(page,host,'02-post-pan-actual-bob-edit',report,row);
    markPhase(row,'post-camera-bob-edit','complete',{parameters:row.postCameraBob.parametersAfter,oracle:editOracle});

    // Separate camera-only double-click reset, with exact edited physics retained.
    const resetTarget=await measuredBackground(page,false,afterDrag,'Web camera-reset background',100,{requireFreshNativeHover:true});
    assert.ok(resetTarget.hit.isCanvas,'camera-reset target remains a real canvas DOM hit after native hover');
    assert.ok(resetTarget.clearancePx>=100,'camera-reset target remains at least 100 CSS px from the actual pendulum geometry');
    assert.equal(resetTarget.hoverMove.targetTestId,WEB_CANVAS,'trusted hover pointermove targets the actual Web canvas');
    assert.equal(resetTarget.hoverMove.hitTestId,WEB_CANVAS,'trusted hover pointermove hit-tests the actual Web canvas');
    assert.equal(resetTarget.hoverMove.buttons,0,'background cursor probe uses a released pointer, not an active drag');
    markPhase(row,'camera-reset-background','complete',{point:resetTarget,measuredCursor:resetTarget.hit.cursor,
      trustedPointerMove:resetTarget.hoverMove,clearancePx:resetTarget.clearancePx});
    const afterHover=await read(page,false);
    samePhysical(afterDrag.rendered,afterHover.rendered,'released pointer hover over camera-reset background preserves edited physics');
    sameCamera(afterDrag.view,afterHover.view,'released pointer hover over camera-reset background does not pan/zoom');
    await capture(page,host,'03-camera-reset-background-hover',report,row);
    const cameraBeforeReset=camera(afterHover.view),physicalBeforeReset=afterHover.rendered;
    await clearEvents(page);await page.mouse.dblclick(resetTarget.x,resetTarget.y,{delay:90});
    await waitCameraChange(page,false,afterHover.view,'Web camera-only reset');
    await waitTwoFrames(page);
    const afterReset=await read(page,false),resetEvents=await getEvents(page);
    samePhysical(physicalBeforeReset,afterReset.rendered,'Web camera reset keeps edited physical state');
    close(afterReset.rendered.t,0,'camera reset does not advance physics clock',1e-12);
    close(afterReset.rendered.lengthL,EDIT.lengthL,'camera reset does not reset edited length');
    close(afterReset.rendered.initialAngleDeg,EDIT.initialAngleDeg,'camera reset does not reset edited angle');
    physicalOracle(afterReset.rendered,dragPose.targetParams,'Web camera-reset final physical state');
    assert.ok(cameraChanged(cameraBeforeReset,afterReset.view),
      'trusted Web double-click actually changes transformed camera');
    const resetEventsOnCanvas=resetEvents.find(event=>event.type==='dblclick'&&event.trusted&&
      event.targetTestId===WEB_CANVAS);
    assert.ok(resetEventsOnCanvas,'trusted double-click is the actual Web canvas camera-reset input');
    row.cameraOnlyReset={target:resetTarget,backgroundHoverMove:resetTarget.hoverMove,event:resetEventsOnCanvas,before:cameraBeforeReset,
      after:camera(afterReset.view),modelResetRejected:true,physicsPreserved:true};
    await capture(page,host,'04-camera-only-reset',report,row)
    await assertNoErrors(errors,host);
    row.status='PASS_SCOPED_M11_WEB_CAMERA_BOB_FOLLOWUP';
    markPhase(row,'web-bob-followup','complete',{cameraBefore:row.stockCamera,
      cameraAfterPan:camera(afterPan.view),cameraAfterReset:camera(afterReset.view),physicsAfterReset:afterReset.rendered});
  } catch(error) {
    row.status='HOLD';row.error=String(error?.stack||error);
    markPhase(row,'web-bob-followup','failed',{error:String(error?.message||error)});
    row.failureSnapshot=await read(page,false).catch(()=>null);
    row.failureEvents=await getEvents(page).catch(()=>[]);
    try{await capture(page,host,'HOLD',report,row);}catch{}
  } finally {
    row.browserErrors=errors;
    markPhase(row,'web-bob-followup','finished',{status:row.status,browserErrorCount:errors.length});
    report.hosts.push(row);
  }
}

async function executeCameraCase(page,file,host,errors,report,row) {
  row.status='HOLD';markPhase(row,'case','started');
  const panel=await closePanels(page,file);assert.equal(panel.visible,false,host+' parameter panel truly closed before camera baseline');
  markPhase(row,'panel-close','complete',panel);
  await waitTwoFrames(page);
  const baseline=await read(page,file);
  markPhase(row,'stock-baseline','measured',{camera:camera(baseline.view),rect:baseline.rect,physical:baseline.rendered});
  assert.ok(baseline.rendered&&baseline.view&&baseline.rect.width>300&&baseline.rect.height>240,host+' real M11 canvas/frame/view available');
  for(const [key,value] of Object.entries(STOCK)) {
    if(typeof value==='string')assert.equal(baseline.rendered[key],value,host+' exact named stock '+key);
    else close(baseline.rendered[key],value,host+' exact named stock '+key);
  }
  const stockOracle=physicalOracle(baseline.rendered,STOCK,host+' stock independent physical oracle');
  row.panelClosed=panel;row.viewport={width:WIDTH,height:HEIGHT,dpr:DPR,rect:baseline.rect,backing:baseline.backing,
    actualDpr:baseline.dpr,touchAction:baseline.style.touchAction};
  row.stockCamera=camera(baseline.view);row.stockPhysical=baseline.rendered;row.stockOracle=stockOracle;
  await capture(page,host,'00-stock-baseline',report,row);
  await installEventWitness(page,file);

  // Real mouse pan on a measured, unobscured background point; camera only.
  markPhase(row,'background-pan','started');
  const panPair=await measuredPanPair(page,file,baseline);
  assert.equal((await hitCanvas(page,file,panPair.start)).isCanvas,true,host+' pan starts at actual canvas');
  assert.equal((await hitCanvas(page,file,panPair.end)).isCanvas,true,host+' pan ends at actual canvas');
  const prePan=await read(page,file);
  await clearEvents(page);await page.mouse.move(panPair.start.x,panPair.start.y);await page.mouse.down();
  await page.mouse.move(panPair.end.x,panPair.end.y,{steps:7});await page.mouse.up();
  await waitCameraChange(page,file,prePan.view,host+' trusted background pan');
  const afterPan=await read(page,file),panTrace=await assertPointerPanTrace(page,file,host+' background pan');
  samePhysical(prePan.rendered,afterPan.rendered,host+' background pan');
  markPhase(row,'background-pan','complete',{cameraBefore:camera(prePan.view),cameraAfter:camera(afterPan.view)});
  close(afterPan.view.scale,prePan.view.scale,host+' pan preserves camera zoom',1e-7);
  assert.ok(Math.hypot(afterPan.view.offsetX-prePan.view.offsetX,afterPan.view.offsetY-prePan.view.offsetY)>1,
    host+' actual mouse pan changes measured offsets');
  row.pan={pair:panPair,before:camera(prePan.view),after:camera(afterPan.view),events:panTrace,physicsUnchanged:true};
  await capture(page,host,'01-background-pan',report,row);

  // Native two-contact browser pinch; verify real pointer IDs/capture and world anchor.
  markPhase(row,'native-pinch','started');
  const pinch=await measuredPinch(page,file,afterPan);
  const anchorBefore=pageToWorld(pinch.center,afterPan),cdp=await page.context().newCDPSession(page);
  const touch=(point,id)=>({x:point.x,y:point.y,id,radiusX:4,radiusY:4,force:0.7});
  try {
    await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    await clearEvents(page);
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[
      touch(pinch.start[0],411),touch(pinch.start[1],412)
    ]});
    await page.waitForTimeout(80);
    const startEvents=await getEvents(page);
    const downs=startEvents.filter(event=>event.type==='pointerdown'&&event.trusted&&event.pointerType==='touch'&&event.targetTestId===canvasId(file));
    const pointerIds=[...new Set(downs.map(event=>event.pointerId))];
    assert.equal(pointerIds.length,2,host+' two actual touch pointer IDs reach the M11 canvas');
    const touchStart=startEvents.find(event=>event.type==='touchstart'&&event.trusted&&event.touchCount===2);
    assert.ok(touchStart,host+' trusted TouchEvent reports two simultaneous native contacts');
    const captures=await page.getByTestId(canvasId(file)).evaluate((canvas,ids)=>
      ids.map(pointerId=>({pointerId,captured:canvas.hasPointerCapture(pointerId)})),pointerIds);
    assert.deepEqual(captures.map(item=>item.captured),[true,true],host+' both pinch pointers are captured by actual canvas');
    sameCamera((await read(page,file)).view,afterPan.view,host+' touchstart alone does not alter camera');
    samePhysical((await read(page,file)).rendered,afterPan.rendered,host+' native touchstart preserves physics');
    const steps=6;
    for(let i=1;i<=steps;i++){
      const f=i/steps;
      const moved=pinch.start.map((point,j)=>({x:point.x+(pinch.end[j].x-point.x)*f,
        y:point.y+(pinch.end[j].y-point.y)*f,id:411+j}));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:moved.map(point=>touch(point,point.id))});
      await page.waitForTimeout(24);
    }
    await waitCameraChange(page,file,afterPan.view,host+' genuine two-contact native pinch');
    const duringPinch=await read(page,file);
    assert.ok(duringPinch.view.scale>afterPan.view.scale,host+' genuine two-contact gesture zooms camera');
    close(duringPinch.view.scale/afterPan.view.scale,pinch.ratio,host+' pinch scale follows actual contact-separation ratio',0.06);
    const anchorAfter=pageToWorld(pinch.center,duringPinch);
    close(anchorAfter.x,anchorBefore.x,host+' native pinch midpoint world x remains anchored',0.025);
    close(anchorAfter.y,anchorBefore.y,host+' native pinch midpoint world y remains anchored',0.025);
    samePhysical(afterPan.rendered,duringPinch.rendered,host+' native pinch');
    const moveEvents=await getEvents(page);
    const trustedMoves=moveEvents.filter(event=>event.type==='touchmove'&&event.trusted&&event.touchCount===2);
    assert.ok(trustedMoves.length>0,host+' native trusted two-contact touchmove recorded');
    for(const pointerId of pointerIds){
      const got=moveEvents.find(event=>event.type==='gotpointercapture'&&event.trusted&&event.pointerId===pointerId&&event.targetTestId===canvasId(file));
      const move=moveEvents.find(event=>event.type==='pointermove'&&event.trusted&&event.pointerType==='touch'&&event.pointerId===pointerId&&event.targetTestId===canvasId(file));
      assert.ok(got,host+' browser-issued capture for same pinch pointer '+pointerId);
      assert.ok(move&&move.captureAtListener===true,host+' same captured touch pointer moved on model canvas '+pointerId);
    }
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForFunction(({selector,ids})=>{
      const canvas=document.querySelector(selector);return canvas&&ids.every(id=>!canvas.hasPointerCapture(id));
    },{selector:canvasSel(file),ids:pointerIds},{timeout:5000});
    const afterPinch=await read(page,file),endEvents=await getEvents(page);
    sameCamera(afterPinch.view,duringPinch.view,host+' touchend only releases pointers');
    samePhysical(afterPan.rendered,afterPinch.rendered,host+' native pinch completion');
    assert.ok(endEvents.some(event=>event.type==='touchend'&&event.trusted),host+' trusted touchend confirms normal pinch cleanup');
    assert.equal(endEvents.some(event=>event.type==='pointercancel'&&event.pointerType==='touch'),false,
      host+' pinch ended normally without pointercancel');
    for(const pointerId of pointerIds){
      const up=endEvents.find(event=>event.type==='pointerup'&&event.trusted&&event.pointerId===pointerId);
      const lost=endEvents.find(event=>event.type==='lostpointercapture'&&event.trusted&&event.pointerId===pointerId);
      assert.ok(up&&lost,host+' actual pointerup/lostcapture cleanup for '+pointerId);
      assert.ok(lost.time>=up.time,host+' lost capture follows real pointerup for '+pointerId);
    }
    row.pinch={points:pinch,pointerIds,captures,touchStart,events:endEvents,
      before:camera(afterPan.view),during:camera(duringPinch.view),after:camera(afterPinch.view),
      worldAnchorBefore:anchorBefore,worldAnchorAfter:anchorAfter,physicsUnchanged:true};
    await capture(page,host,'02-native-two-contact-pinch',report,row);
    markPhase(row,'native-pinch','complete',{pointerIds,cameraBefore:camera(afterPan.view),cameraDuring:camera(duringPinch.view),cameraAfter:camera(afterPinch.view)});
    // Wheel zoom must be a real trusted wheel with cursor-anchored world position.
    markPhase(row,'cursor-wheel','started');
    const wheelPoint=await measuredBackground(page,file,afterPinch,host+' wheel anchor',90);
    const wheelAnchorBefore=pageToWorld(wheelPoint,afterPinch);
    assert.equal((await hitCanvas(page,file,wheelPoint)).isCanvas,true,host+' wheel point hits actual canvas');
    await clearEvents(page);await page.mouse.move(wheelPoint.x,wheelPoint.y);await page.mouse.wheel(0,-80);
    await waitCameraChange(page,file,afterPinch.view,host+' cursor anchored wheel');
    const afterWheel=await read(page,file),wheelEvents=await getEvents(page);
    assert.ok(afterWheel.view.scale>afterPinch.view.scale,host+' trusted wheel increases camera zoom');
    const wheelAnchorAfter=pageToWorld(wheelPoint,afterWheel);
    close(wheelAnchorAfter.x,wheelAnchorBefore.x,host+' wheel anchor world x',0.025);
    close(wheelAnchorAfter.y,wheelAnchorBefore.y,host+' wheel anchor world y',0.025);
    samePhysical(afterPinch.rendered,afterWheel.rendered,host+' cursor-anchored wheel');
    const wheelEvent=wheelEvents.find(event=>event.type==='wheel'&&event.trusted&&event.targetTestId===canvasId(file));
    assert.ok(wheelEvent,host+' trusted wheel targets actual M11 canvas');
    row.wheel={point:wheelPoint,event:wheelEvent,worldBefore:wheelAnchorBefore,worldAfter:wheelAnchorAfter,
      before:camera(afterPinch.view),after:camera(afterWheel.view),physicsUnchanged:true};
    await capture(page,host,'03-cursor-anchored-wheel',report,row);
    markPhase(row,'cursor-wheel','complete',{cameraBefore:camera(afterPinch.view),cameraAfter:camera(afterWheel.view),worldAnchorBefore:wheelAnchorBefore,worldAnchorAfter:wheelAnchorAfter});

    // Real native mouse drag of the actual bob after transformed camera.
    assert.ok(cameraChanged(baseline.view,afterWheel.view),host+' camera has truly transformed before physical edit');
    markPhase(row,'post-transform-bob-edit','started');
    const paramsBefore={...STOCK},from=bobWorld(afterWheel.rendered);
    const start=worldToPage(from,afterWheel);
    const targetParams={...STOCK,...EDIT};
    const targetWorld={x:EDIT.lengthL*Math.sin(EDIT.initialAngleDeg*Math.PI/180),
      y:-EDIT.lengthL*Math.cos(EDIT.initialAngleDeg*Math.PI/180)};
    const target=worldToPage(targetWorld,afterWheel);
    assert.ok(inRect(start,afterWheel.rect,28)&&inRect(target,afterWheel.rect,28),
      host+' actual bob start/target are inside current transformed measured canvas');
    const startHit=await hitCanvas(page,file,start);
    assert.ok(startHit.isCanvas,host+' actual painted bob start belongs to M11 canvas');
    const painted=await page.getByTestId(canvasId(file)).evaluate((canvas,point)=>{
      const r=canvas.getBoundingClientRect(),ctx=canvas.getContext('2d',{willReadFrequently:true})||canvas.getContext('2d');
      const sx=canvas.width/Math.max(1,r.width),sy=canvas.height/Math.max(1,r.height);
      const bx=(point.x-r.left)*sx,by=(point.y-r.top)*sy,rad=18;
      const x0=Math.max(0,Math.floor(bx-rad*sx)),x1=Math.min(canvas.width-1,Math.ceil(bx+rad*sx));
      const y0=Math.max(0,Math.floor(by-rad*sy)),y1=Math.min(canvas.height-1,Math.ceil(by+rad*sy));
      if(!ctx||x1<x0||y1<y0)return {readable:false};
      const image=ctx.getImageData(x0,y0,x1-x0+1,y1-y0+1);let count=0,sumX=0,sumY=0;
      for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
        const k=(y*image.width+x)*4,r=image.data[k],g=image.data[k+1],b=image.data[k+2],a=image.data[k+3];
        if(a>80&&b>100&&b-r>24&&g-r>14){count++;sumX+=x0+x;sumY+=y0+y;}
      }
      return {readable:true,bluePixels:count,centroidCss:count?{x:r.left+sumX/count/sx,y:r.top+sumY/count/sy}:null,
        target:point,rect:{x:r.x,y:r.y,width:r.width,height:r.height}};
    },start);
    assert.ok(painted.readable&&painted.bluePixels>=20&&painted.centroidCss&&
      Math.hypot(painted.centroidCss.x-start.x,painted.centroidCss.y-start.y)<=4,
      host+' real blue rendered bob center must agree with the actual transformed-camera contact within 4 CSS px: '+JSON.stringify(painted));
    const beforeDrag=await read(page,file);
    await clearEvents(page);await page.mouse.move(start.x,start.y);await page.mouse.down();
    await page.mouse.move(target.x,target.y,{steps:9});
    await waitFrameParams(page,file,targetParams);
    const duringDrag=await read(page,file);
    sameCamera(beforeDrag.view,duringDrag.view,host+' actual bob inverse edit keeps transformed camera stable');
    await page.mouse.up();await waitTwoFrames(page);
    await waitFrameParams(page,file,targetParams);
    const editTrace=await assertPointerPanTrace(page,file,host+' actual post-camera bob edit');
    const afterDrag=await read(page,file);
    sameCamera(beforeDrag.view,afterDrag.view,host+' after release camera remains stable following bob edit');
    const editOracle=physicalOracle(afterDrag.rendered,targetParams,host+' actual post-camera bob edit independent oracle');
    assert.notDeepEqual(
      Object.fromEntries(['lengthL','initialAngleDeg','mechanicalEnergy'].map(key=>[key,beforeDrag.rendered[key]])),
      Object.fromEntries(['lengthL','initialAngleDeg','mechanicalEnergy'].map(key=>[key,afterDrag.rendered[key]])),
      host+' real bob gesture changes the intended physical input/state rather than camera only');
    row.postCameraBob={startWorld:from,targetWorld,measuredStart:start,measuredTarget:target,
      paintedBob:painted,startHit,parametersBefore:paramsBefore,parametersAfter:{lengthL:afterDrag.rendered.lengthL,
        initialAngleDeg:afterDrag.rendered.initialAngleDeg},physicalOracle:editOracle,
      cameraBefore:camera(beforeDrag.view),cameraDuring:camera(duringDrag.view),cameraAfter:camera(afterDrag.view),
      pointerEvents:editTrace,physicsChangeWasIntentional:true};
    await capture(page,host,'04-post-camera-actual-bob-edit',report,row);
    markPhase(row,'post-transform-bob-edit','complete',{parameters:row.postCameraBob.parametersAfter,camera:camera(afterDrag.view),oracle:editOracle});

    // Canvas double-click resets only the camera. Model reset is explicitly
    // rejected by exact post-edit parameters and physical readback below.
    markPhase(row,'camera-only-reset','started');
    const resetTarget=await measuredBackground(page,file,afterDrag,host+' camera-only reset target',100);
    const cameraBeforeReset=camera(afterDrag.view);
    const physicalBeforeReset=afterDrag.rendered;
    await clearEvents(page);await page.mouse.dblclick(resetTarget.x,resetTarget.y,{delay:90});
    await waitCameraChange(page,file,afterDrag.view,host+' canvas camera reset');
    await waitTwoFrames(page);
    const afterReset=await read(page,file),resetEvents=await getEvents(page);
    samePhysical(physicalBeforeReset,afterReset.rendered,host+' camera reset must preserve edited M11 physical state');
    close(afterReset.rendered.t,0,host+' camera reset must not advance physics time',1e-12);
    close(afterReset.rendered.lengthL,EDIT.lengthL,host+' camera reset does not invoke model reset length');
    close(afterReset.rendered.initialAngleDeg,EDIT.initialAngleDeg,host+' camera reset does not invoke model reset angle');
    assert.ok(cameraChanged(cameraBeforeReset,afterReset.view),host+' trusted double-click actually changes the transformed camera');
    const dbl=resetEvents.find(event=>event.type==='dblclick'&&event.trusted&&event.targetTestId===canvasId(file));
    assert.ok(dbl,host+' actual trusted canvas double-click is the reset input');
    row.cameraOnlyReset={target:resetTarget,event:dbl,before:cameraBeforeReset,after:camera(afterReset.view),
      modelResetRejected:true,physicsPreserved:true,physicalFrame:afterReset.rendered};
    await capture(page,host,'05-camera-only-reset',report,row);
    markPhase(row,'camera-only-reset','complete',{cameraBefore:cameraBeforeReset,cameraAfter:camera(afterReset.view),physicalStatePreserved:true});
    await assertNoErrors(errors,host);
    row.status='PASS_SCOPED_M11_CAMERA_PARITY';
  } catch(error) {
    markPhase(row,'case','failed',{error:String(error?.message||error)});
    row.error=String(error?.stack||error);
    row.failureSnapshot=await read(page,file).catch(()=>null);
    row.failureEvents=await getEvents(page).catch(()=>[]);
    try { await capture(page,host,'HOLD',report,row); } catch {}
  } finally {
    row.browserErrors=errors;
    markPhase(row,'case','finished',{status:row.status,browserErrorCount:errors.length});
    report.hosts.push(row);
  }
}
async function main() {
  fs.mkdirSync(OUT,{recursive:true});
  const webOnlyFollowup=process.argv.includes('--web-only-bob-followup');
  const report={task:webOnlyFollowup?'M11 Web-only bob-edit camera follow-up; reuse R201 Web pinch/wheel plus standalone PASS; no full-model acceptance claim':'M11 one-stock camera parity only; no full-model acceptance claim',
    productBase:PRODUCT_BASE,sourceRevision:sourceRevision(),standaloneRoutePrerequisite:CAMERA_ROUTE_FIX,
    model:MODEL,preset:PRESET,mode:MODE,
    reusedEvidence:[
      {runs:[48063610745],scope:'R179 all six M11 direct scalar role deltas passed Web/file; reused, no scalar re-run'},
      {runs:[48035950820,48039472226,48041942376],scope:'M11 real mouse geometry/dynamics and stock view/presentation coverage; reused, no motion or view re-run'},
      {runs:[48044117501,48048411519,48050715141,48058842119,48061028197],
        scope:'M11 layer/cancel/forced touch and actual bob capture/locus on both hosts; reused, no capture replay'}
    ],
    notRun:[
      'No M11 scalar edits, playback/animation, direct layer/POE test, alternate-stock matrix, or full A–G/model signoff.',
      'No physical user touchscreen, projector, device, browser fullscreen OS, or hardware acceptance; CDP touch is browser automation only.',
      'No other model or excluded S03/unsafe content is loaded or exercised.'
    ],
    requestedViewport:{width:WIDTH,height:HEIGHT,deviceScaleFactor:DPR,hasTouch:true,isMobile:false},
    webOrigin:null,standalone:null,hosts:[],screenshots:[],startedAt:new Date().toISOString()};
  if(webOnlyFollowup){
    report.reusedEvidence=[
      {run:48069642434,artifact:16171542840,host:'file',scope:'R201 full file camera route PASS; actual 45-degree bob edit and camera-only reset preserve edited state; not rerun.'},
      {run:48069642434,artifact:16171542840,host:'web',scope:'R201 trusted pan, pinch and wheel plus physical invariance passed; the subsequent bob edit HOLD was only due to actual start/target outside viewport. Reuse only passed camera gestures; no claim of continuity across runs.'}
    ];
    report.notRun=[
      'File host is deliberately not rerun; its complete scoped PASS is reused from R201.',
      'Web pinch and wheel are deliberately not rerun; R201 evidence is reused. This follow-up independently performs a modest trusted pan, real bob edit, and separate camera-only reset.',
      'No Web animation/playback, scalar/layer/POE, alternate-stock matrix, or full A-G/model signoff.',
      'No physical user touchscreen, projector, device, OS fullscreen, or hardware acceptance; only browser/CDP proof.',
      'No other model or excluded S03/unsafe content is loaded or exercised.'
    ];
  }
  let browser,serverInfo,exportPath;
  try {
    browser=await launchBrowser();
    serverInfo=await startDistServer();
    report.webOrigin=serverInfo.origin;
    if(webOnlyFollowup){
      const webRow={host:'web',status:'RUNNING',screenshots:[],phases:[]};
      let web;
      try {
        markPhase(webRow,'host-open','started');
        web=await openWeb(browser,serverInfo.origin,webRow);
        markPhase(webRow,'host-open','complete',webRow.appOpen);
        await executeWebBobFollowup(web.page,web.errors,report,webRow);
        if(!report.hosts.includes(webRow))report.hosts.push(webRow);
      } catch(error) {
        web=web||error?.auditHost;
        webRow.status='HOLD';webRow.error=String(error?.stack||error);
        markPhase(webRow,'host-open','failed',{error:String(error?.message||error)});
        if(web?.page){
          webRow.failureSnapshot=await read(web.page,false).catch(()=>null);
          webRow.browserErrors=web.errors;
          try{await capture(web.page,'web','HOST-OPEN-HOLD',report,webRow);}catch{}
        }
        if(!report.hosts.includes(webRow))report.hosts.push(webRow);
      } finally { if(web?.context)await web.context.close(); }
    } else {
      const webRow={host:'web',status:'RUNNING',screenshots:[],phases:[]};
      let web;
      try {
        markPhase(webRow,'host-open','started');
        web=await openWeb(browser,serverInfo.origin,webRow);
        markPhase(webRow,'host-open','complete',webRow.appOpen);
        await executeCameraCase(web.page,false,'web',web.errors,report,webRow);
        if(!report.hosts.includes(webRow))report.hosts.push(webRow);
      } catch(error) {
        web=web||error?.auditHost;
        webRow.status='HOLD';webRow.error=String(error?.stack||error);
        markPhase(webRow,'host-open','failed',{error:String(error?.message||error)});
        if(web?.page) {
          webRow.failureSnapshot=await read(web.page,false).catch(()=>null);
          webRow.browserErrors=web.errors;
          try{await capture(web.page,'web','HOST-OPEN-HOLD',report,webRow);}catch{}
        }
        if(!report.hosts.includes(webRow))report.hosts.push(webRow);
      } finally { if(web?.context)await web.context.close(); }

      const fileRow={host:'file',status:'RUNNING',screenshots:[],phases:[]};
      let offline;
      try {
        markPhase(fileRow,'standalone-export','started');
        exportPath=exportStandalone(report);
        markPhase(fileRow,'standalone-export','complete',{sha256:report.standalone.sha256,bytes:report.standalone.bytes});
        markPhase(fileRow,'host-open','started');
        offline=await openFile(browser,exportPath,fileRow);
        markPhase(fileRow,'host-open','complete',fileRow.appOpen);
        await executeCameraCase(offline.page,true,'file',offline.errors,report,fileRow);
        if(!report.hosts.includes(fileRow))report.hosts.push(fileRow);
      } catch(error) {
        offline=offline||error?.auditHost;
        fileRow.status='HOLD';fileRow.error=String(error?.stack||error);
        markPhase(fileRow,'host-or-export','failed',{error:String(error?.message||error)});
        if(offline?.page) {
          fileRow.failureSnapshot=await read(offline.page,true).catch(()=>null);
          fileRow.browserErrors=offline.errors;
          try{await capture(offline.page,'file','HOST-OPEN-HOLD',report,fileRow);}catch{}
        }
        if(!report.hosts.includes(fileRow))report.hosts.push(fileRow);
      } finally { if(offline?.context)await offline.context.close(); }
    }
  } finally {
    if(browser)await browser.close();
    if(serverInfo)await new Promise((resolve,reject)=>serverInfo.server.close(error=>error?reject(error):resolve()));
    report.finishedAt=new Date().toISOString();
    fs.writeFileSync(path.join(OUT,'summary.json'),JSON.stringify(report,null,2));
  }
  console.log(JSON.stringify(report,null,2));
  const passStatus=webOnlyFollowup?'PASS_SCOPED_M11_WEB_CAMERA_BOB_FOLLOWUP':'PASS_SCOPED_M11_CAMERA_PARITY';
  const holds=report.hosts.filter(row=>row.status!==passStatus);
  const expectedHosts=webOnlyFollowup?1:2;
  assert.equal(report.hosts.length,expectedHosts,'M11 scoped audit host count');
  assert.equal(holds.length,0,'M11 camera audit has '+holds.length+' HOLD host(s)');
  console.log(webOnlyFollowup?'DOT_DIRECT_M11_WEB_CAMERA_BOB_FOLLOWUP: PASS (1/1 Web host; R201 file/pinch/wheel reused)':'DOT_DIRECT_M11_CAMERA_PARITY: PASS (2/2 hosts)');
}
async function assertNoErrors(errors,host) {
  assert.deepEqual(errors,[],host+' page errors, console errors or forbidden network requests');
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url) {
  main().catch(error=>{console.error(error);process.exitCode=1;});
}
