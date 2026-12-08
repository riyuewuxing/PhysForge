import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts/dot-direct-e01-native-touch');
const SINGLEFILE = path.join(OUT, 'e01-native-touch-equal-same-sign.html');
const MODEL = 'em-electrostatic-field';
const BASE_SHA = '208e529af5b60e175a873f0fc2006c8d8c86cec4';
const TOUCH_VIEWPORT = { width: 1440, height: 900 };
const CANVAS = variant => variant === 'web' ? 'simulation-canvas' : 'sf-canvas';
const VIEWPORT_DATASET = 'electroView';
const SOFTENING_SQ = 1e-4;
const SINGLEFILE_EXPORT_PRESET = 'equal-same-sign-charges';

const SCENARIOS = [
  {
    preset: 'equal-same-sign-charges',
    mode: 'dipole-point-charges',
    key: 'x1',
    from: { x: -1.2, y: 0 },
    to: { x: -0.9, y: 0 },
    target: -0.9,
    touchDisplacementRationale: '0.3 m is three valid 0.1 m schema steps, large enough to avoid relying on a near-threshold native touch move; the same classroom dipole/source-position scope is preserved.',
    description: 'same-sign classroom dipole: move the authored q1 source position'
  },
  {
    preset: 'uniform-three-point-trisection',
    mode: 'uniform-three-point',
    key: 'startY',
    from: { x: -1.2, y: 0.5 },
    to: { x: -1.2, y: 0.8 },
    target: 0.8,
    touchDisplacementRationale: '0.3 m is three valid 0.1 m schema steps, large enough to avoid relying on a near-threshold native touch move; the same classroom initial-probe-position scope is preserved.',
    description: 'uniform three-potential classroom field: move only the initial probe ordinate'
  }
];

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PF_DIRECT_E01_TOUCH_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function sha256(bytes) { return createHash('sha256').update(bytes).digest('hex'); }
function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function readPointField(p, x, y) {
  let phi = 0, Ex = 0, Ey = 0;
  for (const c of [
    { q: p.q1MicroC, x: Number.isFinite(p.x1) ? p.x1 : -1.2 },
    { q: p.q2MicroC, x: Number.isFinite(p.x2) ? p.x2 : 1.2 }
  ]) {
    const dx = x - c.x, dy = y;
    const r2 = dx * dx + dy * dy + SOFTENING_SQ;
    const r = Math.sqrt(r2);
    phi += c.q / r;
    Ex += c.q * dx / (r2 * r);
    Ey += c.q * dy / (r2 * r);
  }
  return { phi, Ex, Ey, eMag: Math.hypot(Ex, Ey) };
}
function assertPointReadout(frame, label, sourceX = -1.2) {
  const expected = readPointField({ ...frame, x1: sourceX, x2: 1.2 }, frame.px, frame.py);
  for (const key of ['phi', 'Ex', 'Ey', 'eMag']) {
    assertNear(frame[key], expected[key], label + '.' + key, 2e-8);
  }
  return expected;
}
function inferPointSourceX(frame, expectedX) {
  // x1 is deliberately not trusted from plugin parameters; infer it uniquely
  // from the independently calculated softened-Coulomb field at the rendered
  // initial probe point. The unchanged peer source is at x2=+1.2 m.
  const min = -2.2, max = -0.3, step = 0.1;
  const candidates = [];
  for (let index = 0; index <= Math.round((max - min) / step); index++) {
    const x1 = Number((min + index * step).toFixed(1));
    const prediction = readPointField({
      q1MicroC: frame.q1MicroC, q2MicroC: frame.q2MicroC, x1, x2: 1.2
    }, frame.px, frame.py);
    const residual = Math.max(
      Math.abs(Number(frame.phi) - prediction.phi),
      Math.abs(Number(frame.Ex) - prediction.Ex),
      Math.abs(Number(frame.Ey) - prediction.Ey)
    );
    candidates.push({ x1, residual });
  }
  candidates.sort((a, b) => a.residual - b.residual);
  const best = candidates[0];
  const matches = candidates.filter(candidate => candidate.residual <= 2e-8);
  assert.ok(best && best.residual <= 2e-8,
    'independent Coulomb-field inverse must identify a schema-grid q1 position; best=' + JSON.stringify(best));
  assert.equal(matches.length, 1,
    'independent Coulomb-field inverse must identify one q1 position; matches=' + JSON.stringify(matches));
  assertNear(best.x1, expectedX, 'independently inferred q1 position', 1e-9);
  return {
    value: best.x1, expected: expectedX, residual: best.residual, matchCount: matches.length,
    method: 'unique 0.1 m schema-grid inverse from independently calculated softened-Coulomb phi/Ex/Ey',
    topCandidates: candidates.slice(0, 3)
  };
}
function planeField(p) {
  const A = { x: -1.4, y: -0.9, phi: p.phiA };
  const B = { x: 0.2, y: 1.1, phi: p.phiB };
  const C = { x: 1.5, y: -0.7, phi: p.phiC };
  const ax = B.x - A.x, ay = B.y - A.y;
  const bx = C.x - A.x, by = C.y - A.y;
  const det = ax * by - ay * bx;
  assert.ok(Math.abs(det) > 1e-12, 'three classroom potential samples must be noncollinear');
  const gx = ((B.phi - A.phi) * by - ay * (C.phi - A.phi)) / det;
  const gy = (ax * (C.phi - A.phi) - (B.phi - A.phi) * bx) / det;
  return { A, Ex: -gx, Ey: -gy };
}
function planePotential(p, x, y) {
  const f = planeField(p);
  return f.A.phi - f.Ex * (x - f.A.x) - f.Ey * (y - f.A.y);
}
function assertPlaneReadout(frame, label) {
  const field = planeField(frame);
  assertNear(frame.Ex, field.Ex, label + '.independent Ex from three samples', 2e-8);
  assertNear(frame.Ey, field.Ey, label + '.independent Ey from three samples', 2e-8);
  assertNear(frame.phi, planePotential(frame, frame.px, frame.py), label + '.independent potential at rendered probe', 2e-8);
  assertNear(frame.eMag, Math.hypot(field.Ex, field.Ey), label + '.independent field magnitude', 2e-8);
  return field;
}
async function readFrame(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroRendered || 'null'));
}
async function readView(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroView || 'null'));
}
function mapWorld(canvasBox, view, world) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
function pageToWorld(canvasBox, view, point) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  const x = (point.x - canvasBox.x) * view.width / canvasBox.width;
  const y = (point.y - canvasBox.y) * view.height / canvasBox.height;
  return {
    x: (x - (0.45 * view.width + view.offsetX)) / ppm,
    y: (0.50 * view.height + view.offsetY - y) / ppm
  };
}
async function capture(page, variant, preset, stage, report) {
  const bytes = await page.screenshot({ animations: 'disabled', fullPage: false });
  const filename = variant + '-' + preset + '-' + stage + '.png';
  fs.writeFileSync(path.join(OUT, filename), bytes);
  report.images.push({ filename, bytes: bytes.length, sha256: sha256(bytes) });
  return filename;
}
function installTouchTrace(page, canvasId) {
  return page.evaluate(id => {
    if (!window.__e01NativeTouchTraceInstalled) {
      window.__e01NativeTouchTraceInstalled = true;
      window.__e01NativeTouchTrace = [];
      const eventTypes = [
        'touchstart', 'touchmove', 'touchend', 'touchcancel',
        'pointerdown', 'pointermove', 'pointerup', 'pointercancel',
        'gotpointercapture', 'lostpointercapture'
      ];
      const add = event => {
        const canvas = document.querySelector('[data-testid="' + id + '"]');
        const rect = canvas?.getBoundingClientRect();
        const record = {
          type: event.type,
          pointerType: event.pointerType || null,
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
          isPrimary: typeof event.isPrimary === 'boolean' ? event.isPrimary : null,
          clientX: Number.isFinite(event.clientX) ? event.clientX : null,
          clientY: Number.isFinite(event.clientY) ? event.clientY : null,
          buttons: Number.isFinite(event.buttons) ? event.buttons : null,
          targetTestId: event.target?.getAttribute?.('data-testid') || null,
          hitTestId: Number.isFinite(event.clientX) && Number.isFinite(event.clientY)
            ? document.elementFromPoint(event.clientX, event.clientY)?.getAttribute?.('data-testid') || null
            : null,
          localX: rect && Number.isFinite(event.clientX) ? event.clientX - rect.left : null,
          localY: rect && Number.isFinite(event.clientY) ? event.clientY - rect.top : null,
          time: performance.now(),
          captureAtListener: Number.isFinite(event.pointerId) && canvas
            ? canvas.hasPointerCapture(event.pointerId) : null,
          changedTouches: event.changedTouches ? Array.from(event.changedTouches, touch => ({
            identifier: touch.identifier, clientX: touch.clientX, clientY: touch.clientY,
            pageX: touch.pageX, pageY: touch.pageY, screenX: touch.screenX, screenY: touch.screenY
          })) : [],
          activeTouches: event.touches ? Array.from(event.touches, touch => ({
            identifier: touch.identifier, clientX: touch.clientX, clientY: touch.clientY
          })) : []
        };
        window.__e01NativeTouchTrace.push(record);
        if (Number.isFinite(event.pointerId)) {
          queueMicrotask(() => {
            record.captureAfterDispatch = canvas ? canvas.hasPointerCapture(event.pointerId) : false;
          });
        }
        if (window.__e01NativeTouchTrace.length > 160) window.__e01NativeTouchTrace.shift();
      };
      for (const type of eventTypes) document.addEventListener(type, add, true);
    }
    window.__e01NativeTouchTrace = [];
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return {
      devicePixelRatio: window.devicePixelRatio,
      maxTouchPoints: navigator.maxTouchPoints,
      coarsePointer: matchMedia('(pointer: coarse)').matches,
      mobileUa: navigator.userAgent,
      canvasRect: canvas?.getBoundingClientRect().toJSON() || null,
      classList: canvas ? [...canvas.classList] : []
    };
  }, canvasId);
}
async function getTrace(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__e01NativeTouchTrace || [])));
}
async function touchFailureSnapshot(page, canvasId, context = {}) {
  try {
    return await page.evaluate(({ id, context }) => {
      const canvas = id ? document.querySelector('[data-testid="' + id + '"]') : null;
      const rect = canvas?.getBoundingClientRect();
      const trace = JSON.parse(JSON.stringify(window.__e01NativeTouchTrace || []));
      const pointerIds = [...new Set(trace.filter(e => Number.isFinite(e.pointerId)).map(e => e.pointerId))];
      const captureStates = Object.fromEntries(pointerIds.map(pointerId => {
        try { return [pointerId, !!canvas?.hasPointerCapture(pointerId)]; }
        catch { return [pointerId, null]; }
      }));
      const point = context.point;
      return {
        phase: context.phase || null,
        error: context.error || null,
        capturedAt: new Date().toISOString(),
        page: { url: location.href, readyState: document.readyState, viewport: { width: innerWidth, height: innerHeight },
          devicePixelRatio, maxTouchPoints: navigator.maxTouchPoints },
        canvas: canvas ? {
          testId: id, rect: rect.toJSON(), className: canvas.className,
          cursor: canvas.style.cursor, pointerEvents: getComputedStyle(canvas).pointerEvents,
          touchAction: getComputedStyle(canvas).touchAction, captureStates,
          electroRendered: canvas.dataset.electroRendered || null
        } : null,
        requestedPoint: point || null,
        hitAtRequestedPoint: point ? (() => {
          const hit = document.elementFromPoint(point.x, point.y);
          return { testId: hit?.getAttribute?.('data-testid') || null, tag: hit?.tagName || null,
            canvasHit: hit === canvas };
        })() : null,
        trace
      };
    }, { id: canvasId, context });
  } catch (snapshotError) {
    return { phase: context.phase || null, error: context.error || null,
      snapshotError: String(snapshotError.stack || snapshotError), trace: await getTrace(page).catch(() => []) };
  }
}
async function clearTouchTrace(page) {
  await page.evaluate(() => { window.__e01NativeTouchTrace = []; });
}
async function elementAtPoint(page, canvasId, point) {
  return page.evaluate(({ id, x, y }) => {
    const target = document.elementFromPoint(x, y);
    return {
      testId: target?.getAttribute?.('data-testid') || null,
      tag: target?.tagName || null,
      isCanvas: target === document.querySelector('[data-testid="' + id + '"]'),
      x, y
    };
  }, { id: canvasId, x: point.x, y: point.y });
}
function touchPoint(point, id) {
  return { x: point.x, y: point.y, id, radiusX: 2, radiusY: 2, force: 0.6 };
}
async function waitForTrace(page, predicate, timeout = 5000, canvasId = null, point = null) {
  try {
    await page.waitForFunction(({ source, id }) => {
      const events = window.__e01NativeTouchTrace || [];
      const down = events.find(e => e.type === 'pointerdown' && e.pointerType === 'touch' &&
        (id === null || e.targetTestId === id));
      const samePointer = type => !!down && events.some(e => e.type === type && e.pointerId === down.pointerId);
      const gotCapture = !!down && events.some(e => e.type === 'gotpointercapture' && e.pointerId === down.pointerId);
      if (source === 'down-capture') {
        // The pending capture already applies, but Chromium may emit
        // gotpointercapture only before its next actual pointer event.
        const start = events.find(e => e.type === 'touchstart');
        return !!down && down.captureAfterDispatch === true && start?.activeTouches?.length === 1;
      }
      if (source === 'cancel-release') return samePointer('pointercancel') && samePointer('lostpointercapture');
      if (source === 'up-release') return samePointer('pointerup') && samePointer('lostpointercapture');
      if (source === 'native-touch-move') {
        const start = events.find(e => e.type === 'touchstart');
        const touchMove = events.find(e => e.type === 'touchmove' && e.changedTouches?.length);
        const pointerMove = events.find(e => e.type === 'pointermove' && e.pointerType === 'touch' &&
          e.pointerId === down?.pointerId && (id === null || e.targetTestId === id));
        return !!down && gotCapture && !!start && !!touchMove && !!pointerMove &&
          touchMove.time >= start.time &&
          Math.abs(touchMove.changedTouches[0].clientX - pointerMove.clientX) <= 1 &&
          Math.abs(touchMove.changedTouches[0].clientY - pointerMove.clientY) <= 1;
      }
      return false;
    }, { source: predicate, id: canvasId }, { timeout });
  } catch (error) {
    const diagnostic = await touchFailureSnapshot(page, canvasId, {
      phase: 'waitForTrace:' + predicate, point, error: String(error.stack || error)
    });
    throw attachDiagnostics(error, diagnostic);
  }
}
function eventOf(trace, type, pointerId) {
  return trace.find(event => event.type === type &&
    (pointerId === undefined || event.pointerId === pointerId));
}
function assertCaptureCycle(trace, phase, canvasId) {
  const down = trace.find(event => event.type === 'pointerdown' && event.pointerType === 'touch');
  assert.ok(down && Number.isFinite(down.pointerId), phase + ' missing actual browser pointerdown with pointerType=touch');
  const got = eventOf(trace, 'gotpointercapture', down.pointerId);
  assert.ok(got, phase + ' did not acquire native pointer capture');
  assert.equal(got.captureAtListener, true, phase + ' gotpointercapture event must report active native capture');
  assert.equal(got.targetTestId, down.targetTestId, phase + ' capture target differs from pointer-down target');
  assert.equal(down.targetTestId, canvasId, phase + ' pointer-down did not target the actual E01 canvas');
  return { pointerId: down.pointerId, down, got };
}
function assertReleased(trace, pointerId, releaseType, phase) {
  const release = eventOf(trace, releaseType, pointerId);
  const lost = eventOf(trace, 'lostpointercapture', pointerId);
  assert.ok(release, phase + ' missing native ' + releaseType + ' for captured pointer');
  assert.ok(lost, phase + ' did not emit lostpointercapture');
  assert.ok(lost.time >= release.time, phase + ' capture loss preceded release/cancel');
  return { release, lost };
}
function assertInitialGeometry(frame, scenario, label) {
  assert.ok(frame && frame.t === 0, label + ' geometry editing must remain at t=0');
  assert.equal(frame.mode, scenario.mode, label + ' selected the expected discrete model mode');
  if (scenario.key === 'x1') {
    assertPointReadout(frame, label + ' initial independently calculated Coulomb field');
    return inferPointSourceX(frame, -1.2);
  }
  assertPlaneReadout(frame, label + ' initial independently calculated three-point field');
  assertNear(frame.px, -1.2, label + ' unchanged initial horizontal coordinate', 1e-9);
  assertNear(frame.py, 0.5, label + ' painted initial vertical coordinate', 1e-9);
  return { value: frame.py, expected: 0.5, method: 'rendered py at t=0 is the initial probe ordinate' };
}
async function selectPreset(run, scenario) {
  if (run.variant === 'file') {
    const toggle=run.page.getByTestId('sf-toggle-parameters');
    if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')!=='true')await toggle.tap();
    await run.page.locator('[data-preset-id="' + scenario.preset + '"]').tap();
  } else {
    await run.page.getByTestId('preset-select').selectOption(scenario.preset);
  }
  await run.page.waitForFunction(({ id, mode }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const frame = JSON.parse(canvas?.dataset.electroRendered || 'null');
    return frame && frame.t === 0 && frame.mode === mode;
  }, { id: run.canvasId, mode: scenario.mode }, { timeout: 12000 });
}
async function dispatchNativeTouch(session, type, point, id) {
  const points = point ? [touchPoint(point, id)] : [];
  await session.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}
async function waitCaptureRelease(page, pointerId, canvasId, phase = 'capture-release') {
  try {
    await page.waitForFunction(({ id, pointer }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      return canvas && !canvas.hasPointerCapture(pointer);
    }, { id: canvasId, pointer: pointerId }, { timeout: 5000 });
  } catch (error) {
    const diagnostic = await touchFailureSnapshot(page, canvasId, {
      phase, error: String(error.stack || error)
    });
    throw attachDiagnostics(error, diagnostic);
  }
}
async function runCancellation(page, cdp, run, scenario, startPoint, beforeFrame) {
  await clearTouchTrace(page);
  const sourceElement = await elementAtPoint(page, run.canvasId, startPoint);
  assert.ok(sourceElement.isCanvas,
    'native touch-cancel begins on the physical model handle canvas: ' + JSON.stringify(sourceElement));
  await dispatchNativeTouch(cdp, 'touchStart', startPoint, 101);
  await waitForTrace(page, 'down-capture', 5000, run.canvasId, startPoint);
  const traceDown = await getTrace(page);
  const down = traceDown.find(event => event.type === 'pointerdown' && event.pointerType === 'touch');
  const canvasCapture = await page.getByTestId(run.canvasId).evaluate(
    (el, pointerId) => el.hasPointerCapture(pointerId), down.pointerId);
  assert.equal(canvasCapture, true, run.variant + '/' + scenario.preset + ' canvas must hold native touch capture before cancel');
  await dispatchNativeTouch(cdp, 'touchCancel', null, 101);
  await waitForTrace(page, 'cancel-release', 5000, run.canvasId, startPoint);
  await waitCaptureRelease(page, down.pointerId, run.canvasId,
    run.variant + '/' + scenario.preset + '/cancel release');
  const trace = await getTrace(page);
  const cycle = assertCaptureCycle(trace, run.variant + '/' + scenario.preset + '/cancel cycle', run.canvasId);
  assert.ok(cycle.got.time >= cycle.down.time, 'native capture event must belong to the current pointerdown');
  assert.ok(trace.some(event => event.type === 'touchstart'), run.variant + '/' + scenario.preset + ' must record the browser-native touchstart');
  assert.ok(trace.some(event => event.type === 'touchcancel'), run.variant + '/' + scenario.preset + ' must record the browser-native touchcancel');
  assert.equal(trace.some(event => event.type === 'touchmove'), false,
    run.variant + '/' + scenario.preset + ' cancellation test intentionally ends before any touch movement');
  const released = assertReleased(trace, cycle.pointerId, 'pointercancel',
    run.variant + '/' + scenario.preset + '/touchcancel');
  const after = await readFrame(page, run.canvasId);
  assert.equal(after.t, 0, run.variant + '/' + scenario.preset + ' cancelled touch leaves initial time unchanged');
  if (scenario.key === 'x1') {
    const readback = inferPointSourceX(after, -1.2);
    assertPointReadout(after, run.variant + '/' + scenario.preset + ' unchanged Coulomb readout after cancel');
    assertNear(readback.value, -1.2, 'cancel preserves original q1 position', 1e-9);
  } else {
    assertPlaneReadout(after, run.variant + '/' + scenario.preset + ' unchanged uniform field after cancel');
    assertNear(after.py, 0.5, 'cancel preserves original painted py', 1e-9);
  }
  const currentView = await readView(page, run.canvasId);
  for (const key of ['scale', 'offsetX', 'offsetY']) {
    assertNear(currentView[key], beforeFrame.view[key], 'cancel does not transform camera ' + key, 1e-9);
  }
  const cursor = await page.getByTestId(run.canvasId).evaluate(el => el.style.cursor);
  return {
    touchType: 'CDP Input.dispatchTouchEvent',
    beginElement: sourceElement,
    pointerId: cycle.pointerId,
    pointerDown: cycle.down,
    captureEvent: cycle.got,
    cancelEvent: released.release,
    releaseCaptureEvent: released.lost,
    hasCaptureAfterCancel: await page.getByTestId(run.canvasId).evaluate((el, p) => el.hasPointerCapture(p), cycle.pointerId),
    canvasCursorAfterCancel: cursor,
    noParameterMutation: true,
    staysAtInitialTime: true,
    noCameraMutation: true,
    trace,
    image: await capture(page, run.variant, scenario.preset, 'after-native-cancel', run.report)
  };
}
async function runCompletedTouch(page, cdp, run, scenario, startPoint, targetPoint, beforeFrame) {
  await clearTouchTrace(page);
  const initialFrame = await readFrame(page, run.canvasId);
  const expectedField = scenario.key === 'x1'
    ? readPointField({
        q1MicroC: initialFrame.q1MicroC,
        q2MicroC: initialFrame.q2MicroC,
        x1: scenario.target,
        x2: 1.2
      }, initialFrame.px, initialFrame.py)
    : null;
  const sourceElement = await elementAtPoint(page, run.canvasId, startPoint);
  assert.ok(sourceElement.isCanvas,
    'native touch drag begins on physical model geometry: ' + JSON.stringify(sourceElement));
  await dispatchNativeTouch(cdp, 'touchStart', startPoint, 202);
  await waitForTrace(page, 'down-capture', 5000, run.canvasId, startPoint);
  const traceDown = await getTrace(page);
  const down = traceDown.find(event => event.type === 'pointerdown' && event.pointerType === 'touch');
  const capturedBeforeMove = await page.getByTestId(run.canvasId).evaluate(
    (el, pointerId) => el.hasPointerCapture(pointerId), down.pointerId);
  assert.equal(capturedBeforeMove, true, run.variant + '/' + scenario.preset + ' canvas capture persists during touch drag');

  await dispatchNativeTouch(cdp, 'touchMove', targetPoint, 202);
  await waitForTrace(page, 'native-touch-move', 5000, run.canvasId, targetPoint);
  const traceDuring = await getTrace(page);
  const cycle = assertCaptureCycle(traceDuring, run.variant + '/' + scenario.preset + '/accepted cycle', run.canvasId);
  assert.ok(cycle.got.time >= cycle.down.time, 'native capture event must belong to the current pointerdown');
  const move = traceDuring.find(event => event.type === 'pointermove' && event.pointerType === 'touch' && event.pointerId === cycle.pointerId);
  assert.ok(move && move.targetTestId === run.canvasId,
    run.variant + '/' + scenario.preset + ' captured native touch move remains delivered to the model canvas');
  assert.equal(move.captureAtListener, true,
    run.variant + '/' + scenario.preset + ' pointer capture is active while moving the touch');
  const moveWorld = pageToWorld(beforeFrame.canvasRect, beforeFrame.view, {
    x: move.clientX, y: move.clientY
  });
  assertNear(moveWorld.x, scenario.to.x,
    run.variant + '/' + scenario.preset + ' browser-native touch world x matches requested geometry', 0.02);
  assertNear(moveWorld.y, scenario.to.y,
    run.variant + '/' + scenario.preset + ' browser-native touch world y matches requested geometry', 0.02);
  await dispatchNativeTouch(cdp, 'touchEnd', null, 202);
  await waitForTrace(page, 'up-release', 5000, run.canvasId, targetPoint);
  const trace = await getTrace(page);
  assert.ok(trace.some(event => event.type === 'touchstart'), run.variant + '/' + scenario.preset + ' must record native touchstart');
  assert.ok(trace.some(event => event.type === 'touchmove'), run.variant + '/' + scenario.preset + ' must record native touchmove');
  assert.ok(trace.some(event => event.type === 'touchend'), run.variant + '/' + scenario.preset + ' must record native touchend');
  const released = assertReleased(trace, cycle.pointerId, 'pointerup',
    run.variant + '/' + scenario.preset + '/touchend');
  await waitCaptureRelease(page, cycle.pointerId, run.canvasId,
    run.variant + '/' + scenario.preset + '/touchend release');
  const captureAfterRelease = await page.getByTestId(run.canvasId).evaluate(
    (el, pointerId) => el.hasPointerCapture(pointerId), cycle.pointerId);
  assert.equal(captureAfterRelease, false,
    run.variant + '/' + scenario.preset + ' pointer capture is released after native touchend');

  await page.waitForFunction(({ id, key, target, field }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
    if (!frame || frame.t !== 0) return false;
    if (key === 'startY') return Math.abs(Number(frame.py) - target) <= 1e-8;
    return ['phi', 'Ex', 'Ey'].every(name => Number.isFinite(frame[name]) &&
      Math.abs(Number(frame[name]) - Number(field[name])) <= 2e-8);
  }, {
    id: run.canvasId, key: scenario.key, target: scenario.target, field: expectedField
  }, { timeout: 12000 });
  const frame = await readFrame(page, run.canvasId);
  assert.equal(frame.t, 0, run.variant + '/' + scenario.preset + ' native geometry edit remains an initial-state edit');
  assert.equal(frame.mode, scenario.mode, run.variant + '/' + scenario.preset + ' mode is unchanged after touch');
  let physicalReadback;
  if (scenario.key === 'x1') {
    assertPointReadout(frame, run.variant + '/' + scenario.preset + ' post-touch independent Coulomb readout', scenario.target);
    physicalReadback = inferPointSourceX(frame, scenario.target);
    assertNear(physicalReadback.value, scenario.target,
      run.variant + '/' + scenario.preset + ' independently inferred moved q1 source', 1e-9);
  } else {
    assertPlaneReadout(frame, run.variant + '/' + scenario.preset + ' post-touch independent three-potential field');
    assertNear(frame.py, scenario.target,
      run.variant + '/' + scenario.preset + ' painted initial probe ordinate after touch', 1e-8);
    physicalReadback = {
      value: frame.py, expected: scenario.target,
      method: 'rendered t=0 py is the directly manipulated initial probe ordinate'
    };
  }
  const afterView = await readView(page, run.canvasId);
  for (const key of ['scale', 'offsetX', 'offsetY']) {
    assertNear(afterView[key], beforeFrame.view[key],
      run.variant + '/' + scenario.preset + ' direct touch geometry does not pan/zoom ' + key, 1e-9);
  }
  const images = await capture(page, run.variant, scenario.preset, 'after-native-touch', run.report);
  return {
    touchType: 'CDP Input.dispatchTouchEvent',
    beginElement: sourceElement,
    pointerId: cycle.pointerId,
    pointerDown: cycle.down,
    captureEvent: cycle.got,
    moveEvent: move,
    worldAtActualTouchMove: moveWorld,
    requestedWorldTarget: scenario.to,
    expectedPointerRelease: released.release,
    releaseCaptureEvent: released.lost,
    hasCaptureAfterRelease: captureAfterRelease,
    physicalReadback,
    renderedReadback: {
      mode: frame.mode, t: frame.t, px: frame.px, py: frame.py,
      phi: frame.phi, Ex: frame.Ex, Ey: frame.Ey, eMag: frame.eMag,
      x1: Number.isFinite(frame.x1) ? frame.x1 : null,
      startY: Number.isFinite(frame.startY) ? frame.startY : null
    },
    image: images,
    trace
  };
}
function initialViewSnapshot(view, rect) {
  return {
    view: { width: view.width, height: view.height, scale: view.scale, offsetX: view.offsetX, offsetY: view.offsetY },
    canvasRect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
  };
}
async function openRun(browser, variant, site, file, report) {
  const offline = variant === 'file';
  const canvasId = CANVAS(variant);
  const context = await browser.newContext({
    viewport: TOUCH_VIEWPORT, deviceScaleFactor: 2, isMobile: false, hasTouch: true,
    locale: 'zh-CN', colorScheme: 'dark', offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const run = { page, context, canvasId, variant, offline, report };
  page.on('pageerror', error => report.pageErrors.push(variant + ': ' + error.message));
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(
      variant + ': ' + response.status() + ' ' + response.url());
  });
  const url = offline ? pathToFileURL(file).href :
    site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (offline) {
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
  } else {
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id,
    MODEL, { timeout: 20000 });
  }
  const modality = await page.evaluate(() => ({
    devicePixelRatio, maxTouchPoints: navigator.maxTouchPoints,
    coarsePointer: matchMedia('(pointer: coarse)').matches,
    viewport: { width: innerWidth, height: innerHeight },
    orientation: screen.orientation?.type || null
  }));
  report.hosts.push({ variant, fixtureSha256: offline ? report.fileFixture.sha256 : null, modality });
  return run;
}
function attachDiagnostics(error, diagnostics) {
  error.message = String(error.message || error) + ' | E01 native-touch diagnostics=' + JSON.stringify(diagnostics);
  error.e01Diagnostics = diagnostics;
  return error;
}
async function auditScenario(run, scenario, cdp) {
  const row = {
    variant: run.variant,
    fixtureSha256: run.variant === 'file' ? run.report.fileFixture?.sha256 || null : null,
    preset: scenario.preset,
    mode: scenario.mode,
    geometryInput: { key: scenario.key, from: scenario.from, to: scenario.to, target: scenario.target,
      touchDisplacementRationale: scenario.touchDisplacementRationale },
    status: 'HOLD',
    reselectedPreset: true
  };
  try {
    await selectPreset(run, scenario);
    const frame = await readFrame(run.page, run.canvasId);
    const view = await readView(run.page, run.canvasId);
    const canvasRect = await run.page.getByTestId(run.canvasId).boundingBox();
    assert.ok(frame && view && canvasRect, 'actual E01 host frame, view and canvas rectangle are present');
    const initialPhysicalState = assertInitialGeometry(frame, scenario, run.variant + '/' + scenario.preset);
    row.initialState = { t: frame.t, mode: frame.mode, readback: initialPhysicalState,
      canvasPointerClass: await run.page.getByTestId(run.canvasId).getAttribute('class') };
    row.initialImage = await capture(run.page, run.variant, scenario.preset, 'before-touch', run.report);
    row.touchEnvironment = await installTouchTrace(run.page, run.canvasId);
    row.nativeTouchDisplacement = {
      worldUnits: Math.hypot(scenario.to.x - scenario.from.x, scenario.to.y - scenario.from.y),
      rationale: scenario.touchDisplacementRationale
    };
    row.worldToPageContract = 'CSS pixel mapping from measured electroView, 0.45 width origin, 0.50 height origin and 0.24*min(viewport)*scale';
    row.viewport = initialViewSnapshot(view, canvasRect);
    const fromPage = mapWorld(canvasRect, view, scenario.from);
    const targetPage = mapWorld(canvasRect, view, scenario.to);
    row.expectedPagePoints = { from: fromPage, to: targetPage };
    row.cdpMethod = 'Input.dispatchTouchEvent';
    row.cdpSessionAttached = true;

    // R102 already proved cancellation for both same-sign hosts and all
    // trisection paths; the delta only dispatches the missing accepted move.
    if (deltaSameSign) {
      row.cancelStatus = 'REUSED_R102_CANCEL_BOTH_HOSTS';
      row.cancelEvidence = { runId: '48040576303', artifactId: '16159206239' };
    } else {
    // First touch is cancelled before movement. It must acquire capture and
    // release it through pointercancel without changing the model at t=0.
    try {
      row.cancelSequence = await runCancellation(run.page, cdp, run, scenario, fromPage, {
        view, canvasRect
      });
      row.cancelStatus = 'PASS_NATIVE_TOUCH_CAPTURE_CANCEL_RELEASE_NO_STATE_CHANGE';
    } catch (error) {
      row.cancelStatus = 'HOLD';
      row.cancelFailure = String(error.stack || error);
      row.cancelDiagnostics = error.e01Diagnostics ||
        await touchFailureSnapshot(run.page, run.canvasId, {
          phase: run.variant + '/' + scenario.preset + '/cancellation failure',
          point: fromPage, error: String(error.stack || error)
        });
      try {
        await dispatchNativeTouch(cdp, 'touchCancel', null, 101);
        await run.page.waitForTimeout(100);
        const diagnosticPointerIds = row.cancelDiagnostics?.trace
          ?.filter(event => event.type === 'pointerdown' && event.pointerType === 'touch')
          .map(event => event.pointerId) || [];
        const cleanupPointerId = diagnosticPointerIds.at(-1);
        if (Number.isFinite(cleanupPointerId)) {
          try {
            await waitCaptureRelease(run.page, cleanupPointerId, run.canvasId,
              run.variant + '/' + scenario.preset + '/cleanup cancellation release');
            row.cancelCleanupReleasedCapture = true;
          } catch (releaseError) {
            row.cancelCleanupReleasedCapture = false;
            row.cancelCleanupReleaseError = String(releaseError.stack || releaseError);
            row.cancelCleanupReleaseDiagnostics = releaseError.e01Diagnostics || null;
          }
        } else {
          row.cancelCleanupReleasedCapture = 'NO_CAPTURED_POINTER_OBSERVED';
        }
        row.cancelCleanupSnapshot = await touchFailureSnapshot(run.page, run.canvasId, {
          phase: run.variant + '/' + scenario.preset + '/after cleanup cancel', point: fromPage
        });
      } catch (cleanupError) {
        row.cancelCleanupError = String(cleanupError.stack || cleanupError);
      }
    }

    }
    // Reselect the same discrete preset after cancellation to prove that each
    // accepted geometry touch starts from the authored stock initial state.
    await selectPreset(run, scenario);
    const resetFrame = await readFrame(run.page, run.canvasId);
    const resetView = await readView(run.page, run.canvasId);
    const resetRect = await run.page.getByTestId(run.canvasId).boundingBox();
    assert.ok(resetFrame && resetView && resetRect, 'preset reselect restores an actual initial E01 host frame');
    row.reselectedState = { t: resetFrame.t, mode: resetFrame.mode,
      physicalState: assertInitialGeometry(resetFrame, scenario, run.variant + '/' + scenario.preset + ' reselect') };
    const resetWorld = mapWorld(resetRect, resetView, scenario.from);
    const targetWorld = mapWorld(resetRect, resetView, scenario.to);
    row.acceptedSequence = await runCompletedTouch(run.page, cdp, run, scenario, resetWorld, targetWorld, {
      view: resetView, canvasRect: resetRect
    });
    row.status = deltaSameSign ? 'PASS_SCOPED_NATIVE_TOUCH_GEOMETRY_ONLY_REUSED_CANCEL' :
      row.cancelStatus === 'PASS_NATIVE_TOUCH_CAPTURE_CANCEL_RELEASE_NO_STATE_CHANGE'
      ? 'PASS_SCOPED_NATIVE_TOUCH_CANCEL_RELEASE_AND_GEOMETRY_READBACK'
      : 'HOLD_CANCEL_CAPTURE_OR_RELEASE_GAP';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    row.diagnostics = error.e01Diagnostics ||
      await touchFailureSnapshot(run.page, run.canvasId, {
        phase: run.variant + '/' + scenario.preset + '/scenario failure',
        point: row.expectedPagePoints?.to || row.expectedPagePoints?.from,
        error: String(error.stack || error)
      });
    try {
      // Failure must not leave a CDP touch contact across the next preset.
      await dispatchNativeTouch(cdp, 'touchCancel', null, 202);
      row.scenarioCleanup = await touchFailureSnapshot(run.page, run.canvasId, { phase: 'after final scope cleanup' });
    } catch (cleanupError) {
      row.scenarioCleanupError = String(cleanupError.stack || cleanupError);
    }
    try {
      row.failureImage = await capture(run.page, run.variant, scenario.preset, 'HOLD', run.report);
    } catch (captureError) {
      row.screenshotError = String(captureError);
    }
  }
  run.report.rows.push(row);
  return row;
}
async function buildSinglefileFixture() {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', MODEL,
    '--preset', SINGLEFILE_EXPORT_PRESET,
    '--out', SINGLEFILE
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('E01 exact single-file fixture export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(SINGLEFILE);
  return {
    path: path.relative(ROOT, SINGLEFILE), bytes: bytes.length, sha256: sha256(bytes),
    sourcePreset: SINGLEFILE_EXPORT_PRESET, status: 'BUILT'
  };
}
const deltaSameSign = process.env.PF_E01_TOUCH_OFFSET_READBACK_ONLY === '1';
const selectedScenarios = deltaSameSign ? SCENARIOS.filter(x => x.key === 'x1') : SCENARIOS;
const report = {
  deltaSameSign,
  scope: 'Native browser touch only: initial-state E01 direct geometry for same-sign dipole q1 x1 and uniform three-point trisection startY; schema-valid three-step (0.3 m) touch displacement avoids relying on near-slop movement.',
  declaredBaseSha: BASE_SHA,
  sourceRevision: sourceRevision(),
  createdAt: new Date().toISOString(),
  touchMethod: 'Chromium CDP Input.dispatchTouchEvent touchStart/touchMove/touchEnd/touchCancel in hasTouch Chromium emulation at desktop CSS dimensions; native touch/pointer events must correlate by order/coordinates and pointerId, with same-pointer capture and release.',
  modalities: {
    viewportCssPixels: TOUCH_VIEWPORT, deviceScaleFactor: 2,
    colorScheme: 'dark', isMobile: false, hasTouch: true,
    hardwareDevice: 'NOT_RUN'
  },
  reuse: {
    priorMouseAnddynamicProofs: [
      { runId: '48032521524', scope: 'R77 browser-native mouse and independent geometry readbacks for the two scoped E01 stock cases' },
      { runId: '48033903207', scope: 'R82 standalone-file mouse geometry and independent readbacks for the two scoped E01 stock cases' }
    ],
    unrelatedE01PhysicalAndotherPresetChecks: 'REUSED; not repeated',
    fileFixturePolicy: 'Build exactly one standalone E01 file from equal-same-sign-charges; reselect both named presets inside the same file host/session.'
  },
  fileFixture: null,
  hosts: [],
  rows: [],
  images: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: [],
  globalChecks: null,
  strictModelAcceptance: 'NOT_RUN',
  status: 'RUNNING'
};
let site = null, browser = null, fileRun = null, webRun = null, fatal = null;
try {
  fs.mkdirSync(OUT, { recursive: true });
  assert.ok(fs.existsSync(path.join(ROOT, 'apps/web/dist/index.html')),
    'public web dist is required for scoped touch audit; no private Actions are invoked');
  report.fileFixture = await buildSinglefileFixture();
  site = await startDistServer();
  browser = await launchBrowser();
  webRun = await openRun(browser, 'web', site, null, report);
  fileRun = await openRun(browser, 'file', site, SINGLEFILE, report);
  for (const scenario of selectedScenarios) {
    const cdpWeb = await webRun.context.newCDPSession(webRun.page);
    const cdpFile = await fileRun.context.newCDPSession(fileRun.page);
    try {
      await cdpWeb.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await cdpFile.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await auditScenario(webRun, scenario, cdpWeb);
    } catch (error) {
      report.rows.push({
        variant: 'web', preset: scenario.preset, mode: scenario.mode, status: 'HOLD',
        error: String(error.stack || error), phase: 'CDP native touch setup'
      });
    } finally {
      try { await cdpWeb.detach(); } catch {}
    }
    try {
      await cdpFile.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
      await auditScenario(fileRun, scenario, cdpFile);
    } catch (error) {
      report.rows.push({
        variant: 'file', preset: scenario.preset, mode: scenario.mode, status: 'HOLD',
        error: String(error.stack || error), phase: 'CDP native touch setup'
      });
    } finally {
      try { await cdpFile.detach(); } catch {}
    }
  }
  const expected = new Set(selectedScenarios.flatMap(scenario => ['web/' + scenario.preset, 'file/' + scenario.preset]));
  const missing = [...expected].filter(key => !report.rows.some(row =>
    row.variant + '/' + row.preset === key && row.status === (deltaSameSign ?
      'PASS_SCOPED_NATIVE_TOUCH_GEOMETRY_ONLY_REUSED_CANCEL' : 'PASS_SCOPED_NATIVE_TOUCH_CANCEL_RELEASE_AND_GEOMETRY_READBACK')));
  const browserFailures = report.pageErrors.length || report.externalRequests.length || report.failedResponses.length;
  report.globalChecks = {
    scopedStockGeometriesOnEachHost: expected.size === (deltaSameSign ? 2 : 4) && missing.length === 0,
    noPageErrors: report.pageErrors.length === 0,
    noUnexpectedExternalRequests: report.externalRequests.length === 0,
    noFailedResponses: report.failedResponses.length === 0,
    oneFileFixtureReused: report.fileFixture?.status === 'BUILT' &&
      report.rows.filter(row => row.variant === 'file').length === selectedScenarios.length &&
      report.rows.filter(row => row.variant === 'file').every(row => row.fixtureSha256 === report.fileFixture.sha256)
  };
  report.missingOrHeld = [...missing];
  report.status = missing.length === 0 && !browserFailures && report.globalChecks.oneFileFixtureReused
    ? 'PASS_SCOPED_NATIVE_TOUCH_COVERAGE_ONLY'
    : 'HOLD';
} catch (error) {
  fatal = error;
  report.status = 'HOLD';
  report.error = String(error.stack || error);
} finally {
  if (webRun) {
    try { await webRun.context.close(); } catch {}
  }
  if (fileRun) {
    try { await fileRun.context.close(); } catch {}
  }
  if (browser) await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
if (fatal) throw fatal;
if (report.status==='HOLD') process.exitCode=1;
