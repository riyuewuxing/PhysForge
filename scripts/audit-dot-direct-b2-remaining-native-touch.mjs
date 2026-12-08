import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const ROOT = process.cwd();
const MODEL = 'builder-circuit-mna';
const BASE_SHA = '4f15d22aeecd2fd4d78889f70a6c4afc181621d3';
const OUT = path.join(ROOT, 'artifacts/dot-direct-b2-remaining-touch');
const FILES = path.join(OUT, 'singlefile');
const VIEWPORT = { width: 1440, height: 900 };
const CANVAS = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const PARAM = host => host === 'web' ? 'param-slider-sliderR' : 'sf-param-sliderR';

const SETUPS = [
  {
    id: 'series-parallel-branches', topology: 'series-parallel-dynamic',
    emf: 12, internalR: 2, r1: 4, r2: 6, stock: 3, target: 9,
    minY: -0.7, maxY: 0.7, capacitance: null,
    physicalRole: 'Rp resistance on the distinct series-parallel rail; true input, not resistor-length geometry'
  },
  {
    id: 'bridge-capacitor-polarity', topology: 'rc-bridge-charge',
    emf: 12, internalR: 0.5, r1: 4, r2: 6, stock: 2, target: 10,
    minY: 0.20, maxY: 0.91, capacitance: 0.1,
    physicalRole: 'Rp resistance on the bridge-specific rail; crosses Rp=R1 balance and reverses capacitor polarity'
  }
];

const report = {
  sourceRevision: process.env.GITHUB_SHA || (() => {
    try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
    catch { return 'UNKNOWN'; }
  })(),
  exactParent: BASE_SHA,
  model: MODEL,
  scope: {
    onlyPresets: SETUPS.map(x => x.id),
    hosts: ['file:// disconnected export'],
    executionMode: 'file-only retest; R117 web PASS rows are reused as historical evidence and are not rerun',
    modality: 'Chromium CDP Input.dispatchTouchEvent; actual touch and pointer event sequence; no synthetic DOM events or mouse fallback',
    viewport: { ...VIEWPORT, deviceScaleFactor: 2, isMobile: false, hasTouch: true },
    physicalInput: 'sliderR / Rp in ohms (0.5 Ω schema step); topology-specific handle position uses x=1.7 m and the model plugin range, never generic geometry scaling',
    visibility: 'requiredLayer=schematic is read from the actual host checkbox; touch occurs with the parameter panel closed, then the real host toolbar reopens it to verify sliderR and layer state',
    reused: [
      { receipt: 'RECEIPT_R107_R110.md', runId: 48041580446, artifactId: 16159600770, scope: 'closed-power/divider touch, capture/cancel and existing hidden-schematic gate; do not replay' },
      { receipt: 'RECEIPT_R107_R110.md', scope: 'R110 web-only actual parameter panel reopen after hidden-layer attempt; reuse event ordering and reopening procedure, no duplicate closed-power/divider tests' },
      { receipt: 'R81/R107 existing rail evidence', scope: 'mouse rail physics on bridge and series-parallel; reused, no mouse replay' },
      { receipt: 'R117 native-touch run', runId: 48043715794, artifactId: 16158518970, status: 'PASS_SCOPED_NATIVE_TOUCH', scope: 'web series-parallel and bridge touch rows reused only; this delta runs file:// rows only' }
    ],
    notRepeated: ['closed-circuit-max-power', 'divider-lamp-measurement', 'native cancellation/release-only cases', 'broad stock views', 'R117 web native-touch PASS rows (reused, not rerun)'],
    honestNA: {
      'rc-transient': 'G rail is not applicable: model exposes initial-state numerical/scalar groups, not a semantically true movable geometry.',
      'nonlinear-lamp-diode': 'G rail is not applicable: topology-specific continuous geometry is not a physical input; retain discrete switch/load and scalar inputs.'
    },
    hardwareTouch: 'NOT_RUN; Chromium CDP touch emulation is not a physical phone/tablet test.',
    strictModelAcceptance: 'NOT_RUN; these two file-origin scoped browser rows do not sign off the full B2 model.'
  },
  webDist: null,
  fileFixtures: {},
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedRequests: [],
  failedResponses: [],
  images: [],
  status: 'RUNNING'
};

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function close(actual, expected, label, tolerance = 4e-7) {
  assert.ok(Number.isFinite(actual) && Number.isFinite(expected) &&
    Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
  label + ': expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function expectedSeriesParallel(p, Rp) {
  assert.ok(Rp > 0, 'independent ideal divider oracle requires a positive Rp');
  const Rparallel = (p.r2 * Rp) / (p.r2 + Rp);
  const I = p.emf / (p.internalR + p.r1 + Rparallel);
  const terminal = p.emf - p.internalR * I;
  const Vparallel = I * Rparallel;
  const branch1 = Vparallel / p.r2;
  const branch2 = Vparallel / Rp;
  return {
    I, terminal, branch1, branch2, outputPower: terminal * I,
    Rparallel, Vparallel,
    sourcePower: p.emf * I,
    resistorLoss: p.internalR * I * I + p.r1 * I * I +
      p.r2 * branch1 * branch1 + Rp * branch2 * branch2
  };
}
function expectedBridge(p, Rp) {
  assert.ok(Rp > 0, 'bridge oracle requires a positive right-arm resistance');
  const leftArm = p.r1 + p.r2;
  const rightArm = Rp + p.r2;
  const parallel = (leftArm * rightArm) / (leftArm + rightArm);
  const I = p.emf / (p.internalR + parallel);
  const terminal = p.emf - p.internalR * I;
  const leftCurrent = terminal / leftArm;
  const rightCurrent = terminal / rightArm;
  const leftMidpoint = leftCurrent * p.r2;
  const rightMidpoint = rightCurrent * p.r2;
  const capVoltage = leftMidpoint - rightMidpoint; // u34 = V(left plate) − V(right plate)
  return {
    I, terminal, branch1: leftCurrent, branch2: rightCurrent,
    outputPower: terminal * I, leftArm, rightArm, leftMidpoint, rightMidpoint,
    capVoltage, capCharge: p.capacitance * capVoltage,
    capacitorEnergy: 0.5 * p.capacitance * capVoltage * capVoltage,
    sourcePower: p.emf * I,
    resistorLoss: p.internalR * I * I +
      p.r1 * leftCurrent * leftCurrent + p.r2 * leftCurrent * leftCurrent +
      Rp * rightCurrent * rightCurrent + p.r2 * rightCurrent * rightCurrent
  };
}
function oracle(p, Rp) {
  return p.topology === 'series-parallel-dynamic'
    ? expectedSeriesParallel(p, Rp)
    : expectedBridge(p, Rp);
}
function assertRenderedCircuit(snapshot, p, Rp, label) {
  const state = snapshot?.state;
  assert.ok(state, label + ' actual canvas exports its rendered circuit state');
  assert.equal(state.topology, p.topology, label + ' actual selected topology');
  close(state.t, 0, label + ' remains at the true initial DC operating point', 1e-9);
  assert.equal(state.solutionDefined, 1, label + ' selected classroom circuit has a defined solution');
  const expected = oracle(p, Rp);
  for (const [key, value] of [
    ['totalCurrent', expected.I], ['terminalVoltage', expected.terminal],
    ['branchCurrent1', expected.branch1], ['branchCurrent2', expected.branch2],
    ['outputPower', expected.outputPower]
  ]) close(state[key], value, label + ' independent ' + key);
  close(state.branchCurrent1 + state.branchCurrent2, state.totalCurrent,
    label + ' independent KCL source/branch current balance');
  close(state.terminalVoltage + state.totalCurrent * p.internalR, p.emf,
    label + ' independent source-loop KVL');
  close(expected.sourcePower, expected.resistorLoss,
    label + ' independent resistor-only DC power balance');
  if (p.topology === 'rc-bridge-charge') {
    close(state.capVoltage, expected.capVoltage, label + ' signed bridge capacitor voltage u34');
    close(state.capCharge, expected.capCharge, label + ' signed bridge capacitor charge Q=C*u34');
    close(state.capacitorEnergy, expected.capacitorEnergy,
      label + ' nonnegative capacitor stored energy');
    close(state.capCurrent, 0, label + ' initial DC bridge has zero capacitor current', 1e-9);
    close(expectedBridge(p, p.r1).capVoltage, 0,
      label + ' independent balance point Rp=R1 has zero bridge polarity', 1e-9);
    if (Rp < p.r1) assert.ok(state.capCharge < 0, label + ' Rp<R1 gives negative u34/Q in the declared left-minus-right convention');
    if (Rp > p.r1) assert.ok(state.capCharge > 0, label + ' Rp>R1 gives positive u34/Q in the declared left-minus-right convention');
  }
  return {
    inputOhm: Rp,
    expected,
    rendered: {
      topology: state.topology, t: state.t, solutionDefined: state.solutionDefined,
      totalCurrent: state.totalCurrent, terminalVoltage: state.terminalVoltage,
      outputPower: state.outputPower, branchCurrent1: state.branchCurrent1,
      branchCurrent2: state.branchCurrent2,
      ...(p.topology === 'rc-bridge-charge' ? {
        capVoltage: state.capVoltage, capCharge: state.capCharge,
        capacitorEnergy: state.capacitorEnergy, capCurrent: state.capCurrent
      } : {})
    }
  };
}
function railWorld(p, Rp) {
  const fraction = Rp / 20;
  return { x: 1.7, y: p.minY + fraction * (p.maxY - p.minY) };
}
function pagePoint(snapshot, world) {
  const v = snapshot.view, r = snapshot.rect;
  assert.ok(v && r && Number.isFinite(v.scale), 'actual B2 view and screen rectangle are present');
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.50 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
}
function pageToWorld(snapshot, point) {
  const v = snapshot.view, r = snapshot.rect;
  const px = (point.x - r.x) * v.width / r.width;
  const py = (point.y - r.y) * v.height / r.height;
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: (px - 0.45 * v.width - v.offsetX) / ppm,
    y: (0.50 * v.height + v.offsetY - py) / ppm
  };
}
function sameCamera(a, b, label) {
  for (const key of ['scale', 'offsetX', 'offsetY']) close(b.view[key], a.view[key], label + ' camera ' + key, 1e-9);
}
async function stateOf(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => {
    const rect=el.getBoundingClientRect();
    const view=JSON.parse(el.dataset.b2View || 'null');
    const state=JSON.parse(el.dataset.b2Rendered || 'null');
    return {
      state, view, rect:rect.toJSON(),
      canvas:{width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight,className:el.className},
      style:{touchAction:getComputedStyle(el).touchAction,display:getComputedStyle(el).display},
      browser:{devicePixelRatio,maxTouchPoints:navigator.maxTouchPoints}
    };
  });
}
async function sliderValue(page, host) {
  const value = Number(await page.getByTestId(PARAM(host)).inputValue());
  assert.ok(Number.isFinite(value), 'actual visible inspector exposes the sliderR value');
  return value;
}
async function takeShot(page, row, label) {
  const filename = row.preset + '-' + row.host + '-' + label + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, filename), animations: 'disabled' });
  const item = {
    filename, sha256: sha256(bytes), bytes: bytes.length,
    width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20)
  };
  report.images.push(item);
  row.screenshots.push(item);
  return item;
}
async function canvasHash(page, canvasId) {
  const dataUrl = await page.getByTestId(canvasId).evaluate(el => el.toDataURL('image/png'));
  return sha256(Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
}
async function canvasProbe(page,canvasId,pagePoint,expectedHex='#f472b6'){
  return page.getByTestId(canvasId).evaluate((el,{point,hex})=>{
    const rect=el.getBoundingClientRect(),ctx=el.getContext('2d');
    const backingX=(point.x-rect.left)*el.width/rect.width,backingY=(point.y-rect.top)*el.height/rect.height;
    const x=Math.floor(backingX),y=Math.floor(backingY),r=7;
    const center=ctx?.getImageData(x,y,1,1).data;
    const expected=[parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16)];
    let exactExpectedPixels=0,sampled=0;
    if(ctx){
      const left=Math.max(0,x-r),top=Math.max(0,y-r),width=Math.min(el.width,x+r+1)-left,height=Math.min(el.height,y+r+1)-top;
      const image=ctx.getImageData(left,top,width,height);sampled=width*height;
      for(let py=0;py<height;py++)for(let px=0;px<width;px++){
        const offset=(py*width+px)*4;
        if(image.data[offset+3]>220&&image.data[offset]===expected[0]&&image.data[offset+1]===expected[1]&&image.data[offset+2]===expected[2])exactExpectedPixels++;
      }
    }
    return {pagePoint:point,localCss:{x:point.x-rect.left,y:point.y-rect.top},backingPixel:{x:backingX,y:backingY},
      centerRGBA:center?Array.from(center):null,expectedColor:hex,exactExpectedColorPixelsIn15x15:exactExpectedPixels,sampledPixels:sampled,
      canvas:{width:el.width,height:el.height,clientWidth:el.clientWidth,clientHeight:el.clientHeight},rect:rect.toJSON()};
  },{point:pagePoint,hex:expectedHex});
}
async function ensureParameterLayers(page, host) {
  if (host === 'file') {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await page.getByTestId('sf-parameter-panel').waitFor({ state: 'visible' });
    await page.getByTestId('sf-layer-schematic').waitFor({ state: 'visible' });
    return page.getByTestId('sf-layer-schematic');
  }
  const panel = page.getByTestId('right-control-panel');
  if (!await panel.isVisible()) {
    const rail = page.getByTestId('rail-btn-parameters');
    if (await rail.count() && await rail.isVisible()) {
      if (await rail.getAttribute('aria-expanded') !== 'true') await rail.click();
    } else {
      const menu = page.getByTestId('btn-tools-menu');
      if (!await menu.isVisible()) await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-tools-parameter-panel').click();
    }
    await panel.waitFor({ state: 'visible' });
  }
  const details = panel.locator('details').filter({ hasText: '更多参数与图层' }).first();
  if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
  const layer = page.getByRole('checkbox', { name: '交互电路图与节点电势' });
  await layer.waitFor({ state: 'visible' });
  return layer;
}
async function closeParameterPanel(page, host) {
  if (host === 'file') {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.getAttribute('aria-expanded') === 'true') await toggle.click();
    await page.getByTestId('sf-parameter-panel').waitFor({ state: 'hidden' });
  } else {
    const close = page.getByTestId('btn-close-parameter-panel');
    if (await close.isVisible()) await close.click();
    await page.getByTestId('right-control-panel').waitFor({ state: 'hidden' });
  }
}
async function installTrace(page, canvasId) {
  return page.evaluate(id => {
    const target = document.querySelector('[data-testid="' + id + '"]');
    window.__b2R120FileNativeTouchTrace = [];
    if (!window.__b2R120FileNativeTouchTraceInstalled) {
      window.__b2R120FileNativeTouchTraceInstalled = true;
      const types = ['touchstart', 'touchmove', 'touchend', 'touchcancel',
        'pointerdown', 'pointermove', 'pointerup', 'pointercancel',
        'gotpointercapture', 'lostpointercapture'];
      const record = event => {
        const canvas = document.querySelector('[data-testid="' + id + '"]');
        const rect = canvas?.getBoundingClientRect();
        const item = {
          type: event.type,
          pointerType: event.pointerType || null,
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
          clientX: Number.isFinite(event.clientX) ? event.clientX : null,
          clientY: Number.isFinite(event.clientY) ? event.clientY : null,
          buttons: Number.isFinite(event.buttons) ? event.buttons : null,
          targetTestId: event.target?.getAttribute?.('data-testid') || null,
          hitTestId: Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
            ? document.elementFromPoint(event.clientX, event.clientY)?.getAttribute?.('data-testid') || null : null,
          localX: rect && Number.isFinite(event.clientX) ? event.clientX - rect.left : null,
          localY: rect && Number.isFinite(event.clientY) ? event.clientY - rect.top : null,
          view: canvas ? JSON.parse(canvas.dataset.b2View || 'null') : null,
          rendered: canvas ? JSON.parse(canvas.dataset.b2Rendered || 'null') : null,
          canvasSize: canvas ? {width:canvas.width,height:canvas.height,clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight} : null,
          inferredWorld: (()=>{
            const v=canvas?JSON.parse(canvas.dataset.b2View||'null'):null;
            if(!v||!rect||!Number.isFinite(event.clientX)||!Number.isFinite(event.clientY))return null;
            const px=(event.clientX-rect.left)*v.width/rect.width,py=(event.clientY-rect.top)*v.height/rect.height;
            const ppm=Math.min(v.width,v.height)*.24*v.scale;
            return {x:(px-.45*v.width-v.offsetX)/ppm,y:(.5*v.height+v.offsetY-py)/ppm};
          })(),
          time: performance.now(),
          captureAtListener: Number.isFinite(event.pointerId) && canvas
            ? canvas.hasPointerCapture(event.pointerId) : null,
          changedTouches: event.changedTouches ? Array.from(event.changedTouches, touch => ({
            identifier: touch.identifier, clientX: touch.clientX, clientY: touch.clientY
          })) : []
        };
        window.__b2R120FileNativeTouchTrace.push(item);
        if (Number.isFinite(event.pointerId)) queueMicrotask(() => {
          item.captureAfterDispatch = canvas ? canvas.hasPointerCapture(event.pointerId) : false;
        });
        if (window.__b2R120FileNativeTouchTrace.length > 160) window.__b2R120FileNativeTouchTrace.shift();
      };
      for (const type of types) document.addEventListener(type, record, true);
    }
    return {
      maxTouchPoints: navigator.maxTouchPoints,
      devicePixelRatio,
      touchAction: target ? getComputedStyle(target).touchAction : null,
      canvasRect: target?.getBoundingClientRect().toJSON() || null
    };
  }, canvasId);
}
async function trace(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__b2R120FileNativeTouchTrace || [])));
}
async function clearTrace(page) {
  await page.evaluate(() => { window.__b2R120FileNativeTouchTrace = []; });
}
function touchPoint(point, id) {
  return { x: point.x, y: point.y, id, radiusX: 4, radiusY: 4, force: 0.65 };
}
async function dispatchTouch(cdp, type, point, id) {
  await cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: point ? [touchPoint(point, id)] : []
  });
}
async function waitNative(page, phase, point, canvasId) {
  try {
    await page.waitForFunction(({ phase, id }) => {
    const events = window.__b2R120FileNativeTouchTrace || [];
    const down = events.find(e => e.type === 'pointerdown' && e.pointerType === 'touch' && e.targetTestId === id);
    const same = type => !!down && events.some(e => e.type === type && e.pointerId === down.pointerId);
    const got = !!down && events.some(e => e.type === 'gotpointercapture' &&
      e.pointerId === down.pointerId && e.captureAtListener === true);
    if (phase === 'down') return !!down && down.captureAfterDispatch === true &&
      events.some(e => e.type === 'touchstart' && e.changedTouches?.length === 1);
    if (phase === 'move') {
      const start = events.find(e => e.type === 'touchstart');
      const tm = events.find(e => e.type === 'touchmove' && e.changedTouches?.length);
      const pm = events.find(e => e.type === 'pointermove' && e.pointerType === 'touch' &&
        e.pointerId === down?.pointerId && e.targetTestId === id && e.captureAtListener === true);
      return !!down && got && !!start && !!tm && !!pm &&
        tm.time >= start.time &&
        Math.abs(tm.changedTouches[0].clientX - pm.clientX) <= 1 &&
        Math.abs(tm.changedTouches[0].clientY - pm.clientY) <= 1;
    }
    if (phase === 'up') return events.some(e => e.type === 'touchend') &&
      same('pointerup') && same('lostpointercapture');
    return false;
    }, { phase, id: canvasId }, { timeout: 6000 });
  } catch (error) {
    const diagnostics={phase,requestedPoint:point,events:await trace(page),snapshot:await stateOf(page,canvasId)};
    const enriched=new Error(String(error?.stack||error)+'\\nNATIVE_WAIT_DIAGNOSTICS '+JSON.stringify(diagnostics));
    enriched.name=error?.name||'Error';
    enriched.nativeDiagnostics=diagnostics;
    throw enriched;
  }
  const events = await trace(page);
  const down = events.find(e => e.type === 'pointerdown' && e.pointerType === 'touch');
  if (phase === 'down') {
    assert.ok(down, 'native touch start emits pointerdown');
    assert.equal(down.targetTestId, canvasId, 'native pointerdown targets the model canvas');
    assert.equal(down.captureAfterDispatch, true, 'pending pointer capture becomes active after pointerdown dispatch');
  }
  return events;
}
function assertCaptureCycle(events, canvasId, label) {
  const down = events.find(e => e.type === 'pointerdown' && e.pointerType === 'touch');
  assert.ok(down && Number.isFinite(down.pointerId), label + ' actual touch pointerdown exists');
  assert.equal(down.targetTestId, canvasId, label + ' pointerdown is on model canvas');
  const got = events.find(e => e.type === 'gotpointercapture' && e.pointerId === down.pointerId);
  assert.ok(got, label + ' actual browser grants pointer capture before next native input');
  assert.equal(got.captureAtListener, true, label + ' gotpointercapture reports active capture');
  assert.equal(got.targetTestId, canvasId, label + ' capture is the model canvas');
  const move = events.find(e => e.type === 'pointermove' && e.pointerType === 'touch' &&
    e.pointerId === down.pointerId && e.targetTestId === canvasId);
  assert.ok(move && move.captureAtListener, label + ' model canvas owns pointer capture during real touchmove');
  return { pointerId: down.pointerId, down, got, move };
}
function assertRelease(events, pointerId, canvasId, label) {
  const up = events.find(e => e.type === 'pointerup' && e.pointerId === pointerId);
  const lost = events.find(e => e.type === 'lostpointercapture' && e.pointerId === pointerId);
  assert.ok(up, label + ' native touchend emits pointerup');
  assert.ok(lost, label + ' browser emits lostpointercapture');
  assert.ok(lost.time >= up.time, label + ' capture loss follows the pointerup');
  assert.equal(up.targetTestId, canvasId, label + ' pointerup remains on captured model canvas');
  return { up, lost };
}
async function waitReleased(page, pointerId, canvasId, label) {
  await page.waitForFunction(({ id, pointer }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return canvas && !canvas.hasPointerCapture(pointer);
  }, { id: canvasId, pointer: pointerId }, { timeout: 5000 });
  return { captureAfter: await page.getByTestId(canvasId).evaluate((el, id) => el.hasPointerCapture(id), pointerId), label };
}
async function buildFileFixture(p) {
  const filename = path.join(FILES, p.id + '.html');
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', p.id, '--out', filename
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('B2 standalone file fixture failed for ' + p.id + ': ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter error').slice(-3000));
  }
  const bytes = fs.readFileSync(filename);
  return { filename, bytes: bytes.length, sha256: sha256(bytes), preset: p.id };
}
async function loadPreset(page, site, host, p, fixture) {
  const canvasId = CANVAS(host);
  if (host === 'file') {
    await page.goto(pathToFileURL(fixture.filename).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-preset-id="' + p.id + '"]').getAttribute('aria-pressed'), 'true',
      p.id + ' standalone fixture has the exact stock preset selected');
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
    await page.getByTestId('app-shell').waitFor({ state: 'visible' });
    await page.getByTestId('preset-select').selectOption(p.id);
  }
  await page.waitForFunction(({ id, topology }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const state = JSON.parse(canvas?.dataset.b2Rendered || 'null');
    const view = JSON.parse(canvas?.dataset.b2View || 'null');
    return state && view && state.t === 0 && state.topology === topology;
  }, { id: canvasId, topology: p.topology }, { timeout: 15000 });
}
async function runScenario(browser, site, host, p, fixture) {
  const row = {
    preset: p.id, topology: p.topology, host, status: 'HOLD',
    physicalRole: p.physicalRole,
    rangeWorldY: { min: p.minY, max: p.maxY, formula: 'y=minY+(sliderR/20)*(maxY-minY)' },
    worldHandle: { id: 'slider-resistor', x: 1.7, unit: 'Ω', requiredLayer: 'schematic' },
    touchMethod: 'CDP Input.dispatchTouchEvent; native touch/pointer event parity; no synthetic DOM or mouse fallback',
    nativeFallback: 'NOT_SUBSTITUTED: no mouse, script-dispatched DOM event, or fallback gesture is used in this file-only modality rerun',
    screenshots: []
  };
  const offline = host === 'file';
  const canvasId = CANVAS(host);
  row.executionScope = host==='file' ? 'file:// disconnected standalone fixture only' : 'OUT_OF_SCOPE: file-only rerun must not execute web';
  let context = null, page = null, cdp = null;
  try {
    context = await browser.newContext({
      viewport: VIEWPORT, deviceScaleFactor: 2, isMobile: false, hasTouch: true,
      locale: 'zh-CN', colorScheme: 'dark', offline, serviceWorkers: 'block'
    });
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => report.pageErrors.push(host + '/' + p.id + ': ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error') report.consoleErrors.push(host + '/' + p.id + ': ' + message.text());
    });
    page.on('request', request => {
      if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
        report.externalRequests.push(host + '/' + p.id + ': ' + request.url());
      }
    });
    page.on('requestfailed', request => report.failedRequests.push(
      host + '/' + p.id + ': ' + request.url() + ' :: ' + request.failure()?.errorText
    ));
    page.on('response', response => {
      if (response.status() >= 400) report.failedResponses.push(
        host + '/' + p.id + ': ' + response.status() + ' ' + response.url()
      );
    });
    cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await loadPreset(page, site, host, p, fixture);

    // Read the real layer and range input, then close the actual panel during
    // touch. Reopen through the host toolbar after release before judging input.
    const layer = await ensureParameterLayers(page, host);
    assert.equal(await layer.isChecked(), true, host + '/' + p.id + ' stock schematic layer is visible');
    const startInput = await sliderValue(page, host);
    assert.equal(startInput, p.stock, host + '/' + p.id + ' exact stock sliderR');
    let beforeOpen = await stateOf(page, canvasId);
    const beforeCheck = assertRenderedCircuit(beforeOpen, p, p.stock, host + '/' + p.id + ' stock independent oracle');
    await takeShot(page, row, 'stock-panel-open');
    await closeParameterPanel(page, host);
    const before = await stateOf(page, canvasId);
    assert.deepEqual(before.state, beforeOpen.state, host + '/' + p.id + ' closing inspector does not alter circuit state');
    row.preTouchCanvas = {view:before.view,rect:before.rect,canvas:before.canvas,style:before.style,browser:before.browser,rendered:before.state,pixelSha256:await canvasHash(page,canvasId)};
    const touchEnv = await installTrace(page, canvasId);
    assert.ok(touchEnv.maxTouchPoints >= 1, host + '/' + p.id + ' browser touch emulation is active');
    row.touchEnvironment = touchEnv;
    row.parameterPanelDuringTouch = 'closed via the actual host close/toggle control';
    row.schematicLayerBeforeTouch = 'checked in the actual parameter panel; layer itself remains visible';
    const startWorld = railWorld(p, p.stock);
    const targetWorld = railWorld(p, p.target);
    const start = pagePoint(before, startWorld);
    const target = pagePoint(before, targetWorld);
    row.worldGesture = {
      fromOhm: p.stock, toOhm: p.target, stepOhm: 0.5,
      from: startWorld, to: targetWorld,
      pagePoints: { start, target }, distanceCssPx: Math.hypot(target.x - start.x, target.y - start.y),
      sourceGeometry: 'actual variable-resistor rail, x=1.7 m; its vertical position encodes sliderR per topology-specific model range',
      mappingOracle:{viewport:before.view,canvasRect:before.rect,
        logicalToCss:{x:before.rect.width/before.view.width,y:before.rect.height/before.view.height},
        inverseStart:pageToWorld(before,start),inverseTarget:pageToWorld(before,target),
        pluginExpectedStart:startWorld,pluginExpectedTarget:targetWorld}
    };
    assert.ok(row.worldGesture.distanceCssPx > 28, host + '/' + p.id + ' touch gesture is not a small/slop-level motion');
    const startHit = await page.evaluate(({ id, point }) => {
      const node = document.elementFromPoint(point.x, point.y);
      return {
        testid: node?.getAttribute?.('data-testid') || null,
        tag: node?.tagName || null,
        isCanvas: node === document.querySelector('[data-testid="' + id + '"]')
      };
    }, { id: canvasId, point: start });
    const targetHit = await page.evaluate(({ id, point }) => {
      const node = document.elementFromPoint(point.x, point.y);
      return {
        testid: node?.getAttribute?.('data-testid') || null,
        tag: node?.tagName || null,
        isCanvas: node === document.querySelector('[data-testid="' + id + '"]')
      };
    }, { id: canvasId, point: target });
    row.startHit = startHit;
    row.targetHit = targetHit;
    row.handlePaintOracle={source:'model getControlHandles color #f472b6; standalone painter loops the returned visible handles at their world positions',
      stockHandlePixel:await canvasProbe(page,canvasId,start,'#f472b6'),targetPositionPixelBeforeMove:await canvasProbe(page,canvasId,target,'#f472b6')};
    assert.equal(startHit.isCanvas, true, host + '/' + p.id + ' actual finger-down begins on the model canvas');
    assert.equal(targetHit.isCanvas, true, host + '/' + p.id + ' actual finger target remains on the model canvas');
    await takeShot(page, row, 'touch-start-panel-closed');
    await clearTrace(page);
    const touchId = 44;
    await dispatchTouch(cdp, 'touchStart', start, touchId);
    row.currentPhase='native-down';
    const downEvents = await waitNative(page, 'down', start, canvasId);
    const down = downEvents.find(e => e.type === 'pointerdown' && e.pointerType === 'touch');
    assert.equal(await page.getByTestId(canvasId).evaluate((el, id) => el.hasPointerCapture(id), down.pointerId),
      true, host + '/' + p.id + ' pending native capture is active before the next touch event');
    row.currentPhase='native-move-and-pointer-capture';
    await dispatchTouch(cdp, 'touchMove', target, touchId);
    const moveEvents = await waitNative(page, 'move', target, canvasId);
    const captureCycle = assertCaptureCycle(moveEvents, canvasId, host + '/' + p.id + ' accepted touch');
    const pointerMove = captureCycle.move;
    const actualWorld = pageToWorld(before, { x: pointerMove.clientX, y: pointerMove.clientY });
    const inferredR = 20 * (actualWorld.y - p.minY) / (p.maxY - p.minY);
    close(actualWorld.x, targetWorld.x, host + '/' + p.id + ' touch inverse world x', 0.02);
    close(actualWorld.y, targetWorld.y, host + '/' + p.id + ' touch inverse world y', 0.02);
    close(inferredR, p.target, host + '/' + p.id + ' touch inverse sliderR from the actual pointer', 0.01);
    assert.ok(Math.hypot(pointerMove.clientX - start.x, pointerMove.clientY - start.y) > 28,
      host + '/' + p.id + ' actual native pointer movement exceeds small gesture slop');
    row.pointerMoveTrace={actualPointerMove:pointerMove,actualWorld,inferredSliderROhms:inferredR,eventTrace:moveEvents};
    row.afterNativeMove={state:await stateOf(page,canvasId),pixelSha256:await canvasHash(page,canvasId),
      stockPositionPixel:await canvasProbe(page,canvasId,start,'#f472b6'),targetPositionPixel:await canvasProbe(page,canvasId,target,'#f472b6')};
    const touchMove = moveEvents.find(e => e.type === 'touchmove' && e.changedTouches?.length);
    assert.ok(touchMove, host + '/' + p.id + ' genuine TouchEvent touchmove exists');
    assert.equal(touchMove.changedTouches[0].identifier, touchId,
      host + '/' + p.id + ' actual moved finger keeps its identity');
    assert.ok(Math.abs(touchMove.changedTouches[0].clientX - pointerMove.clientX) <= 1 &&
      Math.abs(touchMove.changedTouches[0].clientY - pointerMove.clientY) <= 1,
      host + '/' + p.id + ' real TouchEvent and captured PointerEvent coordinates agree');

    row.currentPhase='awaiting-independent-electrical-readback';
    await page.waitForFunction(({ id, topology, expected }) => {
      const state = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b2Rendered || 'null');
      return state && state.t === 0 && state.topology === topology &&
        Math.abs(Number(state.totalCurrent) - expected.I) <= 2e-6 * Math.max(1, Math.abs(expected.I));
    }, { id: canvasId, topology: p.topology, expected: oracle(p, p.target) }, { timeout: 10000 });
    const afterMove = await stateOf(page, canvasId);
    row.physicalReadbackDuringCapturedMove = assertRenderedCircuit(afterMove, p, p.target,
      host + '/' + p.id + ' before native release');
    sameCamera(before, afterMove, host + '/' + p.id + ' touch edit freezes scene camera');

    await dispatchTouch(cdp, 'touchEnd', null, touchId);
    const releaseEvents = await waitNative(page, 'up', target, canvasId);
    const released = assertRelease(releaseEvents, captureCycle.pointerId, canvasId,
      host + '/' + p.id + ' normal touch end');
    const captureAfter = await page.getByTestId(canvasId).evaluate((el, id) => el.hasPointerCapture(id), captureCycle.pointerId);
    assert.equal(captureAfter, false, host + '/' + p.id + ' pointer capture released after touchend');
    await page.waitForFunction(({ id, pointer }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      return !!canvas && !canvas.hasPointerCapture(pointer);
    }, { id: canvasId, pointer: captureCycle.pointerId }, { timeout: 5000 });

    // Reopen the actual parameter surface after it was closed during the
    // gesture. Do not synthesize hidden controls or infer the inspector value.
    const reopenedLayer = await ensureParameterLayers(page, host);
    assert.equal(await reopenedLayer.isChecked(), true, host + '/' + p.id + ' real schematic layer remains checked');
    const finalInput = await sliderValue(page, host);
    assert.equal(finalInput, p.target, host + '/' + p.id + ' actual reopened inspector sliderR matches the touched geometry');
    const afterRelease = await stateOf(page, canvasId);
    assert.deepEqual(afterRelease.state, afterMove.state,
      host + '/' + p.id + ' normal touch release and reopening the panel do not change electrical results');
    row.parameterPanelAfterTouch = 'reopened via the actual host parameter toolbar/toggle and real slider input was read';
    row.layerAfterTouch = { id: 'schematic', checked: true };
    row.finalInput = { key: 'sliderR', value: finalInput, unit: 'Ω' };
    row.nativeSequence = {
      pointerId: captureCycle.pointerId, pointerdown: captureCycle.down,
      gotpointercapture: captureCycle.got, touchMove, pointerMove,
      pointerup: released.up, lostpointercapture: released.lost,
      captureAfterRelease: captureAfter, eventTrace: releaseEvents
    };
    assert.ok(releaseEvents.some(e => e.type === 'touchstart') &&
      releaseEvents.some(e => e.type === 'touchmove') &&
      releaseEvents.some(e => e.type === 'touchend'),
      host + '/' + p.id + ' full native TouchEvent start/move/end chain exists');
    assert.equal(releaseEvents.some(e => e.type === 'pointercancel'), false,
      host + '/' + p.id + ' accepted touch did not become a cancellation');
    const finalCheck = assertRenderedCircuit(afterRelease, p, p.target,
      host + '/' + p.id + ' final readback');
    row.initialPhysicalOracle = beforeCheck;
    row.finalPhysicalOracle = finalCheck;
    row.cameraFrozenDuringGesture = true;
    row.status = 'PASS_SCOPED_NATIVE_TOUCH';
    row.currentPhase='completed';
    await takeShot(page, row, 'after-native-touch-panel-reopened');
    const pixels = await page.getByTestId(canvasId).evaluate(el => el.toDataURL('image/png'));
    row.actualCanvasPixelSha256 = sha256(Buffer.from(pixels.slice(pixels.indexOf(',') + 1), 'base64'));
    return row;
  } catch (error) {
    row.status = 'HOLD';
    row.failurePhase=row.currentPhase||'precondition-or-setup';
    row.error = String(error.stack || error);
    if(error?.nativeDiagnostics)row.nativeWaitDiagnostics=error.nativeDiagnostics;
    try {
      if (page) {
        row.failureTrace = await trace(page);
        row.failureSnapshot = await stateOf(page, canvasId);
        row.failureCanvasPixelSha256=await canvasHash(page,canvasId);
        if(row.worldGesture?.pagePoints)row.failureHandlePaint={
          expectedStockPosition:await canvasProbe(page,canvasId,row.worldGesture.pagePoints.start,'#f472b6'),
          requestedTargetPosition:await canvasProbe(page,canvasId,row.worldGesture.pagePoints.target,'#f472b6')};
        await takeShot(page, row, 'HOLD');
      }
    } catch {}
    return row;
  } finally {
    try { if (cdp) await cdp.detach(); } catch {}
    try { if (context) await context.close(); } catch {}
  }
}
async function main() {
  let browser = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    fs.mkdirSync(FILES, { recursive: true });
    report.scope.execution = 'file-only; no web server/browser route is started. R117 web PASS evidence is cited only and not replayed.';
    const fixtures = new Map();
    for (const p of SETUPS) {
      const fixture = await buildFileFixture(p);
      fixtures.set(p.id, fixture);
      report.fileFixtures[p.id] = {
        path: path.relative(ROOT, fixture.filename), bytes: fixture.bytes, sha256: fixture.sha256
      };
    }
    browser = await launchBrowser();
    for (const p of SETUPS) {
      const fixture = fixtures.get(p.id);
      report.rows.push(await runScenario(browser, null, 'file', p, fixture));
    }
    const globalFailures = [];
    if (report.pageErrors.length) globalFailures.push({ check: 'pageErrors', values: report.pageErrors });
    if (report.consoleErrors.length) globalFailures.push({ check: 'consoleErrors', values: report.consoleErrors });
    if (report.externalRequests.length) globalFailures.push({ check: 'unexpectedExternalRequests', values: report.externalRequests });
    if (report.failedRequests.length) globalFailures.push({ check: 'failedRequests', values: report.failedRequests });
    if (report.failedResponses.length) globalFailures.push({ check: 'failedResponses', values: report.failedResponses });
    report.globalChecks = {
      noPageErrors: report.pageErrors.length === 0,
      noConsoleErrors: report.consoleErrors.length === 0,
      noUnexpectedExternalRequests: report.externalRequests.length === 0,
      noFailedRequests: report.failedRequests.length === 0,
      noFailedResponses: report.failedResponses.length === 0
    };
    report.globalFailures = globalFailures;
    if (report.rows.length !== 2 ||
        report.rows.some(row => row.status !== 'PASS_SCOPED_NATIVE_TOUCH') ||
        globalFailures.length) {
      report.status = 'HOLD';
      report.errors = {
        rowCount: report.rows.length,
        expectedRows: 2,
        holds: report.rows.filter(row => row.status !== 'PASS_SCOPED_NATIVE_TOUCH').length,
        globalFailures: globalFailures.length
      };
      process.exitCode = 1;
    } else {
      report.status = 'PASS_FILE_SCOPED_NATIVE_TOUCH_ONLY';
      report.scope.execution = 'two G-capable topologies × file:// disconnected standalone only; R117 web PASS rows reused without replay; scoped modality evidence only';
    }
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();

    report.finishedAt = new Date().toISOString();
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify({
      status: report.status, rows: report.rows.length,
      holds: report.rows.filter(row => row.status !== 'PASS_SCOPED_NATIVE_TOUCH').length,
      report: path.relative(ROOT, path.join(OUT, 'report.json'))
    }, null, 2) + '\n');
  }
}
main();
