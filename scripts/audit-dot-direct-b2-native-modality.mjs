import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const MODEL = 'builder-circuit-mna';
const PRESET = 'closed-circuit-max-power';
const BASE_SHA = '971bd8a9d6445bc93c5ec5e00df16fee1010e025';
const host = process.argv[2] === 'offline' ? 'file' : 'web';
const isFile = host === 'file';
const missingClosedOnly = !isFile && process.argv[3] === 'closed-only';
const CANVAS_ID = isFile ? 'sf-canvas' : 'simulation-canvas';
const PARAM_ID = isFile ? 'sf-param-sliderR' : 'param-slider-sliderR';
const OUT = path.join(ROOT, 'artifacts/dot-direct-b2-native-modality-' + host);
const FIXTURE = path.join(OUT, 'closed-circuit-max-power.html');
const VIEWPORT = { width: 1440, height: 900 };
const TOUCHES = [
  {
    id: 'closed-power-physical-variable-resistor',
    preset: 'closed-circuit-max-power',
    topology: 'closed-power',
    startR: 2,
    targetR: 6,
    emf: 12,
    internalR: 2,
    handleKind: 'actual vertical variable-resistor body / Rp sliderR electrical input',
    showWhenIdle: true,
    pointForR(R) { return { x: 1.7, y: -0.7 + 1.4 * R / 20 }; }
  },
  {
    id: 'divider-physical-wiper',
    preset: 'divider-lamp-measurement',
    topology: 'divider-lamp',
    startR: 10,
    targetR: 14,
    emf: 12,
    internalR: 1,
    handleKind: 'actual divider wiper / Rp sliderR electrical input; not resistor-length geometry',
    showWhenIdle: false,
    pointForR(R) { return { x: 0.17, y: -1.093 + 2.52 * R / 20 }; }
  }
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  package: 'B2 browser-native touch modality only; reuse prior circuit physics and stock-view evidence',
  declaredProductBase: BASE_SHA,
  sourceRevision: sourceRevision(),
  host,
  viewport: { ...VIEWPORT, deviceScaleFactor: 2, isMobile: false, hasTouch: true, colorScheme: 'dark' },
  hardwareTouch: 'NOT_RUN; this exercises Chromium CDP touch events, not a physical phone/tablet',
  reusedEvidence: {
    r99CompactStockAndLayerView: { runId: '48039472252', detail: 'nine presets per host at 560x800 with 36 PNGs per host; no replay here' },
    r94WideStockView: { detail: 'previously reported nine presets per host; no replay here' },
    r88DirectRailMouse: { runId: '48035505347', detail: 'divider and both closed-power mouse rail/wiper proofs on web and file; no mouse/physics replay here' },
    r81DirectRailMouse: { detail: 'bridge and series-parallel rail geometry using mouse PointerEvents; reused' },
    r85CircuitIndependentPhysics: { detail: 'nonlinear load physics oracles; reused' },
    scopeNote: 'Only missing browser touch-start/move/cancel/end, native pointer capture/release, and the schematic-hidden direct-target gate are evaluated.'
  },
  fileFixture: null,
  rows: [],
  layerGuard: null,
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'HOLD',
  strictModelAcceptance: 'NOT_RUN'
};

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PF_DIRECT_B2_TOUCH_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function close(actual, expected, label, tolerance = 2e-6) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ': expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function stateOf(page) {
  return page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas) return null;
    return {
      state: JSON.parse(canvas.dataset.b2Rendered || 'null'),
      view: JSON.parse(canvas.dataset.b2View || 'null'),
      rect: canvas.getBoundingClientRect().toJSON(),
      canvas: { width: canvas.width, height: canvas.height, className: canvas.className }
    };
  }, CANVAS_ID);
}
async function sliderValue(page) {
  const value = Number(await page.getByTestId(PARAM_ID).inputValue());
  assert.ok(Number.isFinite(value), 'actual B2 sliderR inspector input is readable');
  return value;
}
function pagePoint(snapshot, world) {
  const v = snapshot.view, r = snapshot.rect;
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.50 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
}
async function elementAt(page, point) {
  return page.evaluate(({ id, point }) => {
    const target = document.elementFromPoint(point.x, point.y);
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return {
      point,
      targetTestId: target?.getAttribute?.('data-testid') || null,
      targetTag: target?.tagName || null,
      isCanvas: target === canvas
    };
  }, { id: CANVAS_ID, point });
}
function oracle(spec, R) {
  if (spec.topology === 'closed-power') {
    const I = spec.emf / (spec.internalR + R);
    const U = spec.emf - spec.internalR * I;
    const P = I * I * R;
    return { I, U, P, eta: P / (spec.emf * I), branch1: I, branch2: 0 };
  }
  const bulbCurrent = v => 0.25 * Math.pow(v + 1e-6, -0.35) * v;
  const series = 20 - R + spec.internalR;
  let low = 0, high = spec.emf;
  for (let i = 0; i < 80; i++) {
    const v = (low + high) / 2;
    if (v + series * (v / R + bulbCurrent(v)) < spec.emf) low = v;
    else high = v;
  }
  const U = (low + high) / 2;
  const branch1 = U / R;
  const branch2 = bulbCurrent(U);
  const I = branch1 + branch2;
  return { I, U, P: U * branch2, eta: (U * branch2) / (spec.emf * I), branch1, branch2 };
}
function checkState(actual, spec, R, label) {
  const expected = oracle(spec, R);
  assert.ok(actual && actual.state, label + ' actual rendered B2 frame exists');
  assert.equal(actual.state.topology, spec.topology, label + ' selected physical circuit topology');
  close(actual.state.t, 0, label + ' direct live rail edit stays at current t=0', 1e-9);
  assert.equal(actual.state.solutionDefined, 1, label + ' classroom circuit has a defined solution');
  close(actual.state.totalCurrent, expected.I, label + ' independent source/loop current');
  close(actual.state.terminalVoltage, expected.U, label + ' independent load/lamp voltage');
  close(actual.state.outputPower, expected.P, label + ' independent load power');
  close(actual.state.branchCurrent1, expected.branch1, label + ' independent branch current 1');
  close(actual.state.branchCurrent2, expected.branch2, label + ' independent branch current 2');
  close(actual.state.branchCurrent1 + actual.state.branchCurrent2, actual.state.totalCurrent, label + ' KCL branch-current sum');
  return { inputR: R, expected, rendered: {
    topology: actual.state.topology, t: actual.state.t, totalCurrent: actual.state.totalCurrent,
    terminalVoltage: actual.state.terminalVoltage, outputPower: actual.state.outputPower,
    branchCurrent1: actual.state.branchCurrent1, branchCurrent2: actual.state.branchCurrent2
  } };
}
async function rawCanvasHash(page) {
  const dataUrl = await page.getByTestId(CANVAS_ID).evaluate(el => el.toDataURL('image/png'));
  return sha256(Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
}
async function takeShot(page, row, suffix) {
  const filename = row.id + '-' + suffix + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, filename) });
  const item = { file: filename, sha256: sha256(bytes), bytes: bytes.length,
    width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  row.screenshots.push(item);
  return item;
}
async function installTrace(page) {
  return page.evaluate(id => {
    const target = document.querySelector('[data-testid="' + id + '"]');
    if (!window.__b2NativeTouchTraceInstalled) {
      window.__b2NativeTouchTraceInstalled = true;
      window.__b2NativeTouchTrace = [];
      const types = ['touchstart','touchmove','touchend','touchcancel',
        'pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'];
      const record = event => {
        const canvas = document.querySelector('[data-testid="' + id + '"]');
        const rect = canvas?.getBoundingClientRect();
        const item = {
          type: event.type, pointerType: event.pointerType || null,
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
          isPrimary: typeof event.isPrimary === 'boolean' ? event.isPrimary : null,
          clientX: Number.isFinite(event.clientX) ? event.clientX : null,
          clientY: Number.isFinite(event.clientY) ? event.clientY : null,
          buttons: Number.isFinite(event.buttons) ? event.buttons : null,
          targetTestId: event.target?.getAttribute?.('data-testid') || null,
          hitTestId: Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
            ? document.elementFromPoint(event.clientX, event.clientY)?.getAttribute?.('data-testid') || null : null,
          localX: rect && Number.isFinite(event.clientX) ? event.clientX - rect.left : null,
          localY: rect && Number.isFinite(event.clientY) ? event.clientY - rect.top : null,
          time: performance.now(),
          captureAtListener: Number.isFinite(event.pointerId) && canvas
            ? canvas.hasPointerCapture(event.pointerId) : null,
          changedTouches: event.changedTouches ? Array.from(event.changedTouches, touch => ({
            identifier: touch.identifier, clientX: touch.clientX, clientY: touch.clientY
          })) : []
        };
        window.__b2NativeTouchTrace.push(item);
        if (Number.isFinite(event.pointerId)) queueMicrotask(() => {
          item.captureAfterDispatch = canvas ? canvas.hasPointerCapture(event.pointerId) : false;
        });
        if (window.__b2NativeTouchTrace.length > 160) window.__b2NativeTouchTrace.shift();
      };
      for (const type of types) document.addEventListener(type, record, true);
    }
    window.__b2NativeTouchTrace = [];
    return {
      devicePixelRatio: window.devicePixelRatio, maxTouchPoints: navigator.maxTouchPoints,
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      canvasRect: target?.getBoundingClientRect().toJSON() || null,
      touchAction: target ? getComputedStyle(target).touchAction : null
    };
  }, CANVAS_ID);
}
async function trace(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__b2NativeTouchTrace || [])));
}
async function snapshotFailure(page, phase, point, error) {
  try {
    return await page.evaluate(({ id, phase, point, error }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const trace = JSON.parse(JSON.stringify(window.__b2NativeTouchTrace || []));
      const rect = canvas?.getBoundingClientRect();
      const ids = [...new Set(trace.filter(e => Number.isFinite(e.pointerId)).map(e => e.pointerId))];
      const captureStates = Object.fromEntries(ids.map(pointerId => {
        try { return [pointerId, !!canvas?.hasPointerCapture(pointerId)]; }
        catch { return [pointerId, null]; }
      }));
      const hit = point ? document.elementFromPoint(point.x, point.y) : null;
      return {
        phase, error, capturedAt: new Date().toISOString(),
        page: { url: location.href, readyState: document.readyState, viewport: { width: innerWidth, height: innerHeight },
          dpr: devicePixelRatio, maxTouchPoints: navigator.maxTouchPoints },
        canvas: canvas ? { testId: id, rect: rect.toJSON(), cursor: canvas.style.cursor,
          touchAction: getComputedStyle(canvas).touchAction, captureStates } : null,
        requestedPoint: point || null,
        hit: hit ? { tag: hit.tagName, testId: hit.getAttribute('data-testid') || null,
          isCanvas: hit === canvas } : null,
        trace
      };
    }, { id: CANVAS_ID, phase, point, error });
  } catch (snapshotError) {
    return { phase, error, snapshotError: String(snapshotError.stack || snapshotError), trace: await trace(page).catch(() => []) };
  }
}
async function clearTrace(page) {
  await page.evaluate(() => { window.__b2NativeTouchTrace = []; });
}
function attachDiagnostics(error, diagnostic) {
  error.message = String(error.message || error) + ' | B2 native-touch diagnostic=' + JSON.stringify(diagnostic);
  error.b2TouchDiagnostics = diagnostic;
  return error;
}
async function waitTrace(page, kind, point, timeout = 5000) {
  try {
    await page.waitForFunction(({ kind, id }) => {
      const events = window.__b2NativeTouchTrace || [];
      const down = events.find(e => e.type === 'pointerdown' && e.pointerType === 'touch' && e.targetTestId === id);
      const same = type => !!down && events.some(e => e.type === type && e.pointerId === down.pointerId);
      const got = !!down && events.some(e => e.type === 'gotpointercapture' && e.pointerId === down.pointerId);
      if (kind === 'down') return !!down && down.captureAfterDispatch === true &&
        events.some(e => e.type === 'touchstart' && e.changedTouches?.length === 1);
      if (kind === 'cancel') return events.some(e => e.type === 'touchcancel') &&
        same('pointercancel') && same('lostpointercapture');
      if (kind === 'move') {
        const start = events.find(e => e.type === 'touchstart');
        const touchMove = events.find(e => e.type === 'touchmove' && e.changedTouches?.length);
        const pointerMove = events.find(e => e.type === 'pointermove' && e.pointerType === 'touch' &&
          e.pointerId === down?.pointerId && e.targetTestId === id);
        return !!down && got && !!start && !!touchMove && !!pointerMove &&
          touchMove.time >= start.time &&
          Math.abs(touchMove.changedTouches[0].clientX - pointerMove.clientX) <= 1 &&
          Math.abs(touchMove.changedTouches[0].clientY - pointerMove.clientY) <= 1;
      }
      if (kind === 'up') return events.some(e => e.type === 'touchend') &&
        same('pointerup') && same('lostpointercapture');
      return false;
    }, { kind, id: CANVAS_ID }, { timeout });
  } catch (error) {
    throw attachDiagnostics(error, await snapshotFailure(page, 'wait:' + kind, point, String(error.stack || error)));
  }
}
function sameCamera(a, b, label) {
  for (const key of ['scale','offsetX','offsetY']) close(b.view[key], a.view[key], label + ' camera ' + key, 1e-9);
}
function assertPointerCapture(traceRows, phase) {
  const down = traceRows.find(e => e.type === 'pointerdown' && e.pointerType === 'touch');
  assert.ok(down && Number.isFinite(down.pointerId), phase + ' actual pointerdown(pointerType=touch) is captured');
  assert.equal(down.targetTestId, CANVAS_ID, phase + ' pointerdown targets the correct B2 canvas');
  const got = traceRows.find(e => e.type === 'gotpointercapture' && e.pointerId === down.pointerId);
  assert.ok(got, phase + ' obtains capture on the same native touch pointer');
  assert.equal(got.captureAtListener, true, phase + ' gotpointercapture reflects active capture');
  assert.equal(got.targetTestId, CANVAS_ID, phase + ' capture belongs to the model canvas');
  return { pointerId: down.pointerId, down, got };
}
function assertRelease(traceRows, pointerId, release, phase) {
  const rel = traceRows.find(e => e.type === release && e.pointerId === pointerId);
  const lost = traceRows.find(e => e.type === 'lostpointercapture' && e.pointerId === pointerId);
  assert.ok(rel, phase + ' emits native ' + release + ' for the captured pointer');
  assert.ok(lost, phase + ' emits lostpointercapture for that pointer');
  assert.ok(lost.time >= rel.time, phase + ' capture loss is after pointer release/cancel');
  return { release: rel, lost };
}
function touchPoint(point, id) { return { x: point.x, y: point.y, id, radiusX: 4, radiusY: 4, force: 0.65 }; }
async function dispatchTouch(cdp, type, point, id) {
  await cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: point ? [touchPoint(point, id)] : []
  });
}
async function captureReleased(page, pointerId, phase, point) {
  try {
    await page.waitForFunction(({ id, pointer }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      return canvas && !canvas.hasPointerCapture(pointer);
    }, { id: CANVAS_ID, pointer: pointerId }, { timeout: 5000 });
  } catch (error) {
    throw attachDiagnostics(error, await snapshotFailure(page, phase, point, String(error.stack || error)));
  }
}
async function cleanupOutstandingTouch(page, cdp, phase) {
  const events = await trace(page);
  const down = [...events].reverse().find(event => event.type === 'pointerdown' && event.pointerType === 'touch');
  if (!down || !Number.isFinite(down.pointerId)) return { status: 'NO_CAPTURED_TOUCH_POINTER_IN_TRACE' };
  const held = await page.getByTestId(CANVAS_ID).evaluate((el, pointerId) => el.hasPointerCapture(pointerId), down.pointerId);
  if (!held) return { status: 'CAPTURE_ALREADY_RELEASED', pointerId: down.pointerId };
  await dispatchTouch(cdp, 'touchCancel', null, 31);
  await page.waitForTimeout(100);
  await captureReleased(page, down.pointerId, phase, { x: down.clientX, y: down.clientY });
  return { status: 'CLEANUP_TOUCHCANCEL_RELEASED_CAPTURE', pointerId: down.pointerId,
    traceAfterCleanup: await trace(page) };
}
async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function screenshotHash(page, row, tag) { return takeShot(page, row, tag); }
async function ensureParameterLayers(page, reveal = true) {
  if (isFile) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await page.getByTestId('sf-parameter-panel').waitFor({ state: 'visible' });
    const layer = page.getByTestId('sf-layer-schematic');
    await layer.waitFor({ state: 'visible' });
    if (reveal && !(await layer.isChecked())) await layer.check();
    return layer;
  }
  const panel = page.getByTestId('right-control-panel');
  if (!(await panel.isVisible())) {
    const rail = page.getByTestId('rail-btn-parameters');
    if (await rail.count() && await rail.isVisible()) {
      if (await rail.getAttribute('aria-expanded') !== 'true') await rail.click();
    } else {
      const menu = page.getByTestId('tools-menu');
      if (!(await menu.isVisible())) await page.getByTestId('btn-tools-menu').click();
      await page.getByTestId('btn-tools-parameter-panel').click();
    }
    await panel.waitFor({ state: 'visible' });
  }
  const details = panel.locator('details').filter({ hasText: '更多参数与图层' }).first();
  if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
  const layer = page.getByRole('checkbox', { name: '交互电路图与节点电势' });
  await layer.waitFor({ state: 'visible' });
  if (reveal && !(await layer.isChecked())) await layer.check();
  return layer;
}
async function closeParameterPanel(page) {
  if (isFile) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.getAttribute('aria-expanded') === 'true') await toggle.click();
    await page.getByTestId('sf-parameter-panel').waitFor({ state: 'hidden' });
    return;
  }
  const close = page.getByTestId('btn-close-parameter-panel');
  if (await close.isVisible()) await close.click();
  await page.getByTestId('right-control-panel').waitFor({ state: 'hidden' });
}
async function setSchematicVisible(page, visible) {
  const layer = await ensureParameterLayers(page, false);
  if ((await layer.isChecked()) !== visible) {
    if (visible) await layer.check();
    else await layer.uncheck();
  }
  await settle(page);
  assert.equal(await layer.isChecked(), visible, 'schematic layer checkbox matches requested state');
  return layer;
}
async function loadPreset(page, site, scenario, reportRow) {
  if (isFile) {
    const bytes = fs.readFileSync(FIXTURE);
    report.fileFixture = { path: path.relative(ROOT, FIXTURE), bytes: bytes.length, sha256: sha256(bytes), status: 'BUILT' };
    await page.goto(pathToFileURL(FIXTURE).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-preset-id="' + scenario.preset + '"]').getAttribute('aria-pressed'), 'true',
      'standalone fixture is the exact selected B2 stock preset');
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
    await page.getByTestId('app-shell').waitFor({ state: 'visible' });
    await page.getByTestId('preset-select').selectOption(scenario.preset);
  }
  await page.waitForFunction(({ id, topology }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const state = JSON.parse(canvas?.dataset.b2Rendered || 'null');
    const view = JSON.parse(canvas?.dataset.b2View || 'null');
    return state && view && state.t === 0 && state.topology === topology;
  }, { id: CANVAS_ID, topology: scenario.topology }, { timeout: 15000 });
  const values = await page.evaluate(id => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input ? Number(input.value) : null;
  }, PARAM_ID);
  assert.equal(values, scenario.startR, scenario.preset + ' stock sliderR');
  if (isFile) reportRow.fileFixtureSha256 = report.fileFixture.sha256;
}
async function assertTouchEnv(page) {
  const env = await installTrace(page);
  assert.ok(env.maxTouchPoints >= 1, 'touch emulation exposes at least one touch point');
  return env;
}
async function visibleCancel(page, cdp, row, scenario, startPoint, before) {
  await clearTrace(page);
  const hit = await elementAt(page, startPoint);
  row.cancelStartHit = hit;
  assert.ok(hit.isCanvas, 'visible physical B2 resistor/wiper coordinate lands on the real canvas');
  await dispatchTouch(cdp, 'touchStart', startPoint, 11);
  await waitTrace(page, 'down', startPoint);
  const downRows = await trace(page);
  const down = downRows.find(e => e.type === 'pointerdown' && e.pointerType === 'touch');
  const held = await page.getByTestId(CANVAS_ID).evaluate((el, pointerId) => el.hasPointerCapture(pointerId), down.pointerId);
  assert.equal(held, true, 'canvas holds native touch capture before cancellation');
  await dispatchTouch(cdp, 'touchCancel', null, 11);
  await waitTrace(page, 'cancel', startPoint);
  await captureReleased(page, down.pointerId, row.id + '/cancel release', startPoint);
  const events = await trace(page);
  const cycle = assertPointerCapture(events, row.id + '/cancel');
  assert.ok(events.some(e => e.type === 'touchstart'), 'browser emitted touchstart');
  assert.ok(events.some(e => e.type === 'touchcancel'), 'browser emitted touchcancel');
  assert.equal(events.some(e => e.type === 'touchmove'), false, 'cancel phase deliberately has no touch movement');
  const release = assertRelease(events, cycle.pointerId, 'pointercancel', row.id + '/cancel');
  const after = await stateOf(page);
  const inputAfter = await sliderValue(page);
  assert.equal(inputAfter, scenario.startR, 'touchcancel does not mutate the actual sliderR control');
  assert.deepEqual(after.state, before.state, 'touchcancel leaves all rendered B2 values unchanged');
  sameCamera(before, after, 'touchcancel');
  row.cancel = {
    status: 'PASS_NATIVE_TOUCH_CANCEL_POINTERCANCEL_CAPTURE_RELEASE_NO_MODEL_OR_CAMERA_CHANGE',
    pointerId: cycle.pointerId, pointerdown: cycle.down, gotpointercapture: cycle.got,
    pointercancel: release.release, lostpointercapture: release.lost,
    captureAfter: await page.getByTestId(CANVAS_ID).evaluate((el, p) => el.hasPointerCapture(p), cycle.pointerId),
    sliderRBefore: scenario.startR, sliderRAfter: inputAfter,
    renderedFrameUnchanged: true, cameraUnchanged: true, trace: events
  };
  await screenshotHash(page, row, 'after-native-touch-cancel');
}
async function hiddenLayerGuard(page, cdp, row, scenario) {
  assert.equal(scenario.id, 'closed-power-physical-variable-resistor');
  const beforeLayer = await stateOf(page);
  const inputBefore = await sliderValue(page);
  assert.equal(inputBefore, scenario.startR);
  row.layerGuard = { requiredLayer: 'schematic', sourceRequiredLayer: true };
  await takeShot(page, row, 'schematic-visible-before-hide');
  const initialRaw = await rawCanvasHash(page);
  await setSchematicVisible(page, false);
  await closeParameterPanel(page);
  const hiddenRaw = await rawCanvasHash(page);
  row.layerGuard.checkboxHidden = true;
  row.layerGuard.rawCanvasChangedWhenHidden = hiddenRaw !== initialRaw;
  assert.notEqual(hiddenRaw, initialRaw, 'hidden schematic changes actual rendered canvas');
  const snapshot = await stateOf(page);
  assert.deepEqual(snapshot.state, beforeLayer.state, 'hiding schematic does not alter circuit state');
  const start = pagePoint(snapshot, scenario.pointForR(scenario.startR));
  const target = pagePoint(snapshot, scenario.pointForR(scenario.targetR));
  const startHit = await elementAt(page, start);
  row.layerGuard.startHit = startHit;
  assert.ok(startHit.isCanvas, 'hidden physical rail coordinates still land on real canvas, not an overlay');
  await clearTrace(page);
  await dispatchTouch(cdp, 'touchStart', start, 31);
  await waitTrace(page, 'down', start);
  // gotpointercapture only dispatches before the next native pointer event.
  await dispatchTouch(cdp, 'touchMove', target, 31);
  await waitTrace(page, 'move', target);
  await dispatchTouch(cdp, 'touchEnd', null, 31);
  await waitTrace(page, 'up', target);
  const events = await trace(page);
  const cycle = assertPointerCapture(events, row.id + '/hidden schematic cycle');
  const release = assertRelease(events, cycle.pointerId, 'pointerup', row.id + '/hidden schematic end');
  await captureReleased(page, cycle.pointerId, row.id + '/hidden schematic release', target);
  const after = await stateOf(page);
  await ensureParameterLayers(page, false);
  const inputAfter = await sliderValue(page);
  assert.equal(inputAfter, scenario.startR, 'requiredLayer-hidden B2 control cannot accept native touch input');
  assert.deepEqual(after.state, beforeLayer.state, 'hidden schematic touch leaves all rendered circuit outputs unchanged');
  row.layerGuard = {
    ...row.layerGuard, status: 'PASS_REQUIRED_LAYER_HIDES_NATIVE_DIRECT_TARGET',
    inputBefore, inputAfter, renderedFrameUnchanged: true,
    pointerDown: cycle.down, gotpointercapture: cycle.got,
    touchMove: events.find(e => e.type === 'touchmove') || null,
    pointerMove: events.find(e => e.type === 'pointermove' && e.pointerType === 'touch' && e.pointerId === cycle.pointerId) || null,
    pointerUp: release.release, lostpointercapture: release.lost,
    viewBeforeHiddenGesture: snapshot.view,
    viewAfterHiddenGesture: after.view,
    trace: events
  };
  await screenshotHash(page, row, 'native-touch-while-schematic-hidden');
  const restoredLayer = await setSchematicVisible(page, true);
  assert.equal(await restoredLayer.isChecked(), true);
  row.layerGuard.restoredLayer = true;
  row.layerGuard.restoredState = await stateOf(page);
  assert.deepEqual(row.layerGuard.restoredState.state, beforeLayer.state, 'restoring schematic does not alter circuit state');
  await screenshotHash(page, row, 'schematic-restored');
}
async function acceptedTouch(page, cdp, row, scenario) {
  const before = await stateOf(page);
  const inputBefore = await sliderValue(page);
  assert.equal(inputBefore, scenario.startR, 'accepted touch starts from stock sliderR');
  const physicalBefore = checkState(before, scenario, scenario.startR, 'independent initial oracle');
  const from = pagePoint(before, scenario.pointForR(scenario.startR));
  const to = pagePoint(before, scenario.pointForR(scenario.targetR));
  row.acceptedStartHit = await elementAt(page, from);
  row.acceptedTargetHit = await elementAt(page, to);
  assert.ok(row.acceptedStartHit.isCanvas && row.acceptedTargetHit.isCanvas,
    'actual rail/wiper endpoints are inside the canvas');
  row.worldGeometry = {
    handle: scenario.handleKind,
    inputKey: 'sliderR', semantic: 'electrical resistance in ohms; direct rail/wiper movement represents its circuit input, not physical resistor length',
    from: scenario.pointForR(scenario.startR), to: scenario.pointForR(scenario.targetR),
    requestedInputR: { from: scenario.startR, to: scenario.targetR, stepOhm: 0.5 },
    pagePoints: { from, to }, pageDistanceCss: Math.hypot(to.x - from.x, to.y - from.y),
    directHandleShowWhenIdle: scenario.showWhenIdle
  };
  assert.ok(row.worldGeometry.pageDistanceCss > 28, 'touch movement exceeds a small near-slop gesture');
  await clearTrace(page);
  await dispatchTouch(cdp, 'touchStart', from, 22);
  await waitTrace(page, 'down', from);
  const initialEvents = await trace(page);
  const down = initialEvents.find(e => e.type === 'pointerdown' && e.pointerType === 'touch');
  const capture = await page.getByTestId(CANVAS_ID).evaluate((el, pointerId) => el.hasPointerCapture(pointerId), down.pointerId);
  assert.equal(capture, true, 'canvas holds native touch capture during direct rail drag');
  await dispatchTouch(cdp, 'touchMove', to, 22);
  await waitTrace(page, 'move', to);
  const movedEvents = await trace(page);
  const cycle = assertPointerCapture(movedEvents, row.id + '/accepted cycle');
  const touchMove = movedEvents.find(e => e.type === 'touchmove' && e.changedTouches?.length);
  const pointerMove = movedEvents.find(e => e.type === 'pointermove' && e.pointerType === 'touch' && e.pointerId === cycle.pointerId);
  assert.ok(touchMove && pointerMove, 'same native movement generates TouchEvent and PointerEvent');
  assert.equal(pointerMove.targetTestId, CANVAS_ID, 'captured pointermove stays on the physical model canvas');
  assert.equal(pointerMove.captureAtListener, true, 'pointer capture remains active on actual direct edit');
  const actualPage = { x: pointerMove.clientX, y: pointerMove.clientY };
  const actualWorld = {
    x: (actualPage.x - before.rect.x) * before.view.width / before.rect.width,
    y: (actualPage.y - before.rect.y) * before.view.height / before.rect.height
  };
  const ppm = Math.min(before.view.width, before.view.height) * 0.24 * before.view.scale;
  actualWorld.x = (actualWorld.x - 0.45 * before.view.width - before.view.offsetX) / ppm;
  actualWorld.y = (0.50 * before.view.height + before.view.offsetY - actualWorld.y) / ppm;
  close(actualWorld.x, scenario.pointForR(scenario.targetR).x, 'native touch inverse x', 0.025);
  close(actualWorld.y, scenario.pointForR(scenario.targetR).y, 'native touch inverse y', 0.025);
  const afterMove = await stateOf(page);
  sameCamera(before, afterMove, 'visible direct rail touch');
  await page.waitForFunction(({ id, target }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Number(input.value) === target;
  }, { id: PARAM_ID, target: scenario.targetR }, { timeout: 8000 });
  await dispatchTouch(cdp, 'touchEnd', null, 22);
  await waitTrace(page, 'up', to);
  const events = await trace(page);
  const release = assertRelease(events, cycle.pointerId, 'pointerup', row.id + '/accepted release');
  await captureReleased(page, cycle.pointerId, row.id + '/accepted capture release', to);
  const after = await stateOf(page);
  const inputAfter = await sliderValue(page);
  assert.equal(inputAfter, scenario.targetR, 'native touch changed the actual sliderR inspector input');
  const physicalAfter = checkState(after, scenario, scenario.targetR, 'independent post-touch circuit oracle');
  sameCamera(before, after, 'visible direct rail touch after release');
  assert.equal(after.state.t, 0, 'direct B2 rheostat input remains a live DC operating-point edit at t=0');
  assert.ok(events.some(e => e.type === 'touchstart') && events.some(e => e.type === 'touchmove') && events.some(e => e.type === 'touchend'),
    'actual native TouchEvents start/move/end are present');
  assert.ok(!events.some(e => e.type === 'pointercancel'), 'accepted touch ends normally, not by cancellation');
  row.accepted = {
    status: 'PASS_NATIVE_TOUCH_DIRECT_RAIL_AND_ELECTRICAL_READBACK',
    pointerId: cycle.pointerId, pointerdown: cycle.down, gotpointercapture: cycle.got,
    touchMove, pointerMove, worldAtActualPointerMove: actualWorld,
    requestedWorldTarget: scenario.pointForR(scenario.targetR),
    pointerup: release.release, lostpointercapture: release.lost,
    captureAfter: await page.getByTestId(CANVAS_ID).evaluate((el, p) => el.hasPointerCapture(p), cycle.pointerId),
    input: { key: 'sliderR', before: inputBefore, after: inputAfter, unit: 'Ω' },
    oracleBefore: physicalBefore, oracleAfter: physicalAfter,
    renderedAfter: {
      topology: after.state.topology, t: after.state.t,
      totalCurrent: after.state.totalCurrent, terminalVoltage: after.state.terminalVoltage,
      outputPower: after.state.outputPower, branchCurrent1: after.state.branchCurrent1,
      branchCurrent2: after.state.branchCurrent2
    },
    cameraFrozen: true, trace: events
  };
  await screenshotHash(page, row, 'after-native-touch-direct-edit');
}
async function buildFileFixture(scenario, row) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', MODEL, '--preset', scenario.preset, '--out', FIXTURE
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('exact B2 standalone file fixture failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-2500));
  }
  const bytes = fs.readFileSync(FIXTURE);
  const fixture = { path: path.relative(ROOT, FIXTURE), bytes: bytes.length, sha256: sha256(bytes), sourcePreset: scenario.preset, status: 'BUILT' };
  row.fileFixture = fixture;
  return fixture;
}
async function runScenario(browser, site, scenario) {
  const row = {
    id: scenario.id, preset: scenario.preset, topology: scenario.topology, host,
    status: 'HOLD', nativeTouchMethod: 'CDP Input.dispatchTouchEvent; no synthetic DOM dispatch and no mouse fallback',
    semantics: scenario.handleKind, screenshots: []
  };
  let context = null, page = null, cdp = null;
  try {
    if (isFile) await buildFileFixture(scenario, row);
    context = await browser.newContext({
      viewport: VIEWPORT, deviceScaleFactor: 2, isMobile: false, hasTouch: true,
      locale: 'zh-CN', colorScheme: 'dark', offline: isFile, serviceWorkers: 'block'
    });
    page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => report.pageErrors.push(scenario.id + ': ' + error.message));
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(scenario.id + ': ' + message.text()); });
    page.on('request', request => {
      if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
        report.externalRequests.push(scenario.id + ': ' + request.url());
      }
    });
    page.on('requestfailed', request => report.failedResponses.push(scenario.id + ': ' + request.url() + ' :: ' + request.failure()?.errorText));
    cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await loadPreset(page, site, scenario, row);
    row.touchEnvironment = await assertTouchEnv(page);
    let initial = await stateOf(page);
    row.stockState = checkState(initial, scenario, scenario.startR, 'stock');
    row.stockInputR = await sliderValue(page);
    await takeShot(page, row, 'stock');

    const visiblePoint = pagePoint(initial, scenario.pointForR(scenario.startR));
    row.expectedCancelPagePoint = visiblePoint;
    if (missingClosedOnly) row.cancel = { status: 'REUSED_EXACT_R107_WEB_CLOSED_CANCEL', run: 48041580446, artifact: 16159600770 };
    else await visibleCancel(page, cdp, row, scenario, visiblePoint, initial);

    if (scenario.id === 'closed-power-physical-variable-resistor') {
      try {
        await hiddenLayerGuard(page, cdp, row, scenario);
      } catch (error) {
        row.layerGuard = {
          ...(row.layerGuard || {}), status: 'HOLD',
          error: String(error.stack || error),
          diagnostics: error.b2TouchDiagnostics || await snapshotFailure(page, 'hidden-layer failure', row.expectedCancelPagePoint, String(error.stack || error))
        };
        try {
          row.layerGuard.cleanup = await cleanupOutstandingTouch(page, cdp,
            scenario.id + '/hidden-layer failure cleanup release');
        } catch (cleanupError) {
          row.layerGuard.cleanup = {
            status: 'HOLD',
            error: String(cleanupError.stack || cleanupError),
            diagnostics: cleanupError.b2TouchDiagnostics || await snapshotFailure(page, 'hidden-layer cleanup failure', row.expectedCancelPagePoint, String(cleanupError.stack || cleanupError))
          };
        }
      }
    } else {
      row.layerGuard = { status: 'REUSED', reason: 'same requiredLayer=schema and R99 view hide/restore gate; no duplicate hidden-layer gesture for shared handle contract.' };
    }
    if (row.layerGuard?.cleanup?.status === 'HOLD') {
      row.accepted = {
        status: 'NOT_RUN_STUCK_NATIVE_CAPTURE',
        reason: 'The preceding hidden-layer touch cleanup could not prove pointer release; do not start another gesture in a possibly captured context.'
      };
    } else {
      try {
        initial = await stateOf(page);
        await acceptedTouch(page, cdp, row, scenario);
      } catch (error) {
        row.accepted = {
          status: 'HOLD', error: String(error.stack || error),
          diagnostics: error.b2TouchDiagnostics || await snapshotFailure(page, 'accepted-touch failure', row.expectedCancelPagePoint, String(error.stack || error))
        };
      }
    }
    const cancelled = missingClosedOnly ? row.cancel?.status === 'REUSED_EXACT_R107_WEB_CLOSED_CANCEL' :
      row.cancel?.status === 'PASS_NATIVE_TOUCH_CANCEL_POINTERCANCEL_CAPTURE_RELEASE_NO_MODEL_OR_CAMERA_CHANGE';
    const passed = cancelled &&
      row.accepted?.status === 'PASS_NATIVE_TOUCH_DIRECT_RAIL_AND_ELECTRICAL_READBACK' &&
      (scenario.id !== 'closed-power-physical-variable-resistor' || row.layerGuard?.status === 'PASS_REQUIRED_LAYER_HIDES_NATIVE_DIRECT_TARGET');
    row.status = passed ? 'PASS_SCOPED_NATIVE_TOUCH' : 'HOLD';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    if (page) row.diagnostics = error.b2TouchDiagnostics ||
      await snapshotFailure(page, 'scenario failure', row.expectedCancelPagePoint || null, String(error.stack || error));
    try { if (page) await takeShot(page, row, 'HOLD'); } catch {}
  } finally {
    try { if (cdp) await cdp.detach(); } catch {}
    try { if (context) await context.close(); } catch {}
  }
  report.rows.push(row);
  return row;
}

let site = null, browser = null, fatal = null;
try {
  fs.mkdirSync(OUT, { recursive: true });
  if (!isFile) site = await startDistServer();
  browser = await launchBrowser();
  const selected = missingClosedOnly ? TOUCHES.filter(scenario => scenario.id === 'closed-power-physical-variable-resistor') : TOUCHES;
  for (const scenario of selected) await runScenario(browser, site, scenario);
  report.status = report.rows.length === selected.length &&
    report.rows.every(row => row.status === 'PASS_SCOPED_NATIVE_TOUCH') &&
    report.pageErrors.length === 0 && report.consoleErrors.length === 0 &&
    report.externalRequests.length === 0 && report.failedResponses.length === 0
      ? 'PASS_SCOPED_NATIVE_TOUCH_ONLY' : 'HOLD';
} catch (error) {
  fatal = error;
  report.status = 'HOLD';
  report.error = String(error.stack || error);
} finally {
  report.finishedAt = new Date().toISOString();
  report.exitStatus = report.status;
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
if (fatal || report.status !== 'PASS_SCOPED_NATIVE_TOUCH_ONLY') process.exitCode = 1;
