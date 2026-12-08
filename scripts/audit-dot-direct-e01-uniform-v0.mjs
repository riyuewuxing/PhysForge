import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e01-uniform-v0');
const singlefiles = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const model = 'em-electrostatic-field';
const preset = 'uniform-three-point-trisection';
const canvasIdFor = variant => variant === 'web' ? 'simulation-canvas' : 'sf-canvas';
const targetV0 = { x: 1.8, y: 1.0 };
const eta = 0.3;
const onlyFileTouch = process.argv.includes('--only-file-touch') || process.env.DOT_E01_UNIFORM_V0_ONLY === 'file-touch';
const origin = { x: -1.2, y: 0.5 };
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: onlyFileTouch ? 'E01 uniform-three-point-trisection file-touch delta only; the three R151-passing routes are reused and not replayed' : 'E01 uniform-three-point-trisection direct v0 vector only; no dipole or y0 replay',
  selectedRoutes: onlyFileTouch ? ['file-touch'] : ['web-mouse', 'web-touch', 'file-mouse', 'file-touch'],
  reusedEvidence: onlyFileTouch ? [{
    runId: 48054326603, artifactId: 16164452024,
    routes: { 'web-mouse': 'PASS', 'web-touch': 'PASS', 'file-mouse': 'PASS', 'file-touch': 'FAIL: v0 vector endpoint selected initial-y handle' },
    replayed: false,
    fileTouchIncident: {
      canvas: { x: 11, y: 72, width: 1100, height: 583 },
      viewport: { width: 1100, height: 583, scale: 0.85, offsetX: -44, offsetY: -58.3 },
      touchDown: { x: 340.6893615723, y: 245.7339935303, isTrusted: true, pointerType: 'touch' },
      y0AnchorDistanceCssPx: 21.40776, touchAnchorRadiusCssPx: 22,
      before: { t: 0, px: -1.2, py: 0.5, vx: 1, vy: 0 },
      after: { t: 0, px: -1.2, py: 0.7, vx: 1, vy: 0 },
      sourceCause: 'point-first pickControlHandle scans initial-particle-y before the v0 vector; the v0 endpoint is within the larger touch radius',
      references: ['apps/singlefile-exporter/src/SingleFileApp.tsx', 'packages/sim-sdk/src/controlHandles.ts', 'simulations/em-electrostatic-field/plugin.ts']
    }
  }] : [],
  shortArrowFallback: { status: 'NOT_TESTED', note: 'No fallback claim is made by this receipt.' },
  products: {},
  rows: {},
  parity: {},
  images: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const near = (a, b, tol = 1e-8) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(near(actual, expected, tolerance),
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function uniformOracle(frame) {
  // Independent solution of the two potential-difference equations at the
  // model's authored A/B/C coordinates, then phi = phiA - E·(r-A).
  const A = { x: -1.4, y: -0.9, phi: frame.phiA };
  const B = { x: 0.2, y: 1.1, phi: frame.phiB };
  const C = { x: 1.5, y: -0.7, phi: frame.phiC };
  const ax = B.x - A.x, ay = B.y - A.y;
  const bx = C.x - A.x, by = C.y - A.y;
  const det = ax * by - ay * bx;
  assert.ok(Math.abs(det) > 1e-9, 'independent field solve is nonsingular');
  const dB = B.phi - A.phi, dC = C.phi - A.phi;
  const Ex = -((dB * by - ay * dC) / det);
  const Ey = -((ax * dC - dB * bx) / det);
  const phi = A.phi - Ex * (frame.px - A.x) - Ey * (frame.py - A.y);
  return { Ex, Ey, eMag: Math.hypot(Ex, Ey), phi };
}
function energyOracle(frame, field) {
  const ek = 0.5 * (frame.vx * frame.vx + frame.vy * frame.vy);
  return { ek, totalEnergy: ek + eta * field.phi };
}
function worldToPage(world, view, box) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: box.x + (0.45 * view.width + view.offsetX + world.x * ppm) * box.width / view.width,
    y: box.y + (0.50 * view.height + view.offsetY - world.y * ppm) * box.height / view.height
  };
}
async function frameOf(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroRendered || 'null'));
}
async function viewOf(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroView || 'null'));
}
async function waitPaint(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function capture(page, file) {
  const bytes = await page.screenshot({ path: path.join(out, file), animations: 'disabled' });
  report.images.push({ file, sha256: sha256(bytes), bytes: bytes.length });
}
async function captureCanvas(page, canvasId, file) {
  const bytes = await page.getByTestId(canvasId).screenshot({ path: path.join(out, file), animations: 'disabled' });
  report.images.push({ file, sha256: sha256(bytes), bytes: bytes.length });
}
async function greenArrowWitness(run, v0, label, requireVisible = true) {
  const view = await viewOf(run.page, run.canvasId);
  assert.ok(view && Number.isFinite(view.scale) && view.width > 0 && view.height > 0,
    run.variant + ' electroView is available');
  const witness = await run.page.getByTestId(run.canvasId).evaluate((canvas, input) => {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { pixels: 0, noContext: true };
    const view = input.view;
    const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
    const point = (x, y) => ({
      x: (0.45 * view.width + view.offsetX + x * ppm) * canvas.width / view.width,
      y: (0.50 * view.height + view.offsetY - y * ppm) * canvas.height / view.height
    });
    const a = point(input.origin.x, input.origin.y);
    const b = point(input.origin.x + input.v0.x * 0.18, input.origin.y + input.v0.y * 0.18);
    const seen = new Set();
    const samples = [];
    // Sample the shaft away from both the particle disk and arrowhead.
    for (const f of [0.34, 0.46, 0.58, 0.68]) {
      const x = a.x + (b.x - a.x) * f;
      const y = a.y + (b.y - a.y) * f;
      let at = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const px = Math.round(x + dx), py = Math.round(y + dy);
        if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
        const idx = (py * canvas.width + px) * 4;
        const data = ctx.getImageData(px, py, 1, 1).data;
        if (data[1] > 65 && data[1] > data[0] * 1.2 && data[1] > data[2] * 1.08) {
          seen.add(idx);
          at++;
        }
      }
      samples.push({ fraction: f, green: at });
    }
    return {
      pixels: seen.size, samples,
      shaftCssPx: Math.hypot(b.x - a.x, b.y - a.y) * Math.min(view.width / canvas.width, view.height / canvas.height),
      originCanvasPx: a, tipCanvasPx: b
    };
  }, { view, origin, v0 });
  witness.label = label;
  witness.view = view;
  if (requireVisible) assert.ok(!witness.noContext && witness.pixels >= 4,
    label + ' visible native canvas v0 shaft pixels: ' + JSON.stringify(witness));
  return witness;
}
async function setParticleLayer(run, visible) {
  let checkbox;
  if (run.offline) {
    checkbox = run.page.getByTestId('sf-layer-particle');
  } else {
    const details = run.page.locator('details').filter({ hasText: '更多参数与图层' }).first();
    assert.equal(await details.count(), 1, 'web more-parameters/layers details exists');
    if (!(await details.evaluate(el => el.open))) await details.locator('summary').click();
    const label = run.page.locator('label').filter({ hasText: '试探粒子及轨迹' });
    assert.equal(await label.count(), 1, 'web particle layer has one actual checkbox');
    checkbox = label.locator('input[type="checkbox"]');
  }
  const before = await checkbox.isChecked();
  if (before !== visible) await checkbox.click();
  await waitPaint(run.page);
  assert.equal(await checkbox.isChecked(), visible, 'particle layer control changed to requested state');
  return { before, visible };
}
async function installPointerTrace(run) {
  await run.page.evaluate(canvasId => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    if (!canvas) throw new Error('canvas missing before native input trace');
    window.__dotE01PointerTrace = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      document.addEventListener(type, event => {
        if (event.target === canvas) window.__dotE01PointerTrace.push({
          type, pointerType: event.pointerType, pointerId: event.pointerId,
          isTrusted: event.isTrusted, x: event.clientX, y: event.clientY,
          button: event.button, wallTime: new Date().toISOString()
        });
      }, true);
    }
  }, run.canvasId);
}
async function nativeDrag(run, kind, from, to, prefix) {
  // Keep each physical gesture's trusted PointerEvent trace independently attributable.
  await run.page.evaluate(() => { window.__dotE01PointerTrace = []; });
  if (kind === 'mouse') {
    await run.page.mouse.move(from.x, from.y);
    await run.page.mouse.down();
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      await run.page.mouse.move(
        from.x + (to.x - from.x) * i / steps,
        from.y + (to.y - from.y) * i / steps
      );
      await run.page.waitForTimeout(6);
    }
    await run.page.mouse.up();
  } else {
    assert.equal(kind, 'touch');
    const cdp = await run.context.newCDPSession(run.page);
    const touch = (x, y) => ({
      x, y, id: 17, radiusX: 6, radiusY: 6, rotationAngle: 0, force: 1
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [touch(from.x, from.y)]
    });
    const steps = 12;
    for (let i = 1; i <= steps; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [touch(
          from.x + (to.x - from.x) * i / steps,
          from.y + (to.y - from.y) * i / steps
        )]
      });
      await run.page.waitForTimeout(6);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  }
  const trace = await run.page.evaluate(() => window.__dotE01PointerTrace || []);
  const row = report.rows[run.rowKey];
  if (row) {
    row.pointerTraces = row.pointerTraces || [];
    row.pointerTraces.push({ label: prefix, createdAt: new Date().toISOString(), events: trace });
  }
  const downs = trace.filter(item => item.type === 'pointerdown');
  const ups = trace.filter(item => item.type === 'pointerup');
  const moves = trace.filter(item => item.type === 'pointermove');
  assert.ok(downs.length >= 1 && ups.length >= 1 && moves.length >= 4,
    prefix + ' delivered down/move/up PointerEvents to the real simulation canvas: ' + JSON.stringify(trace));
  for (const item of [...downs, ...moves, ...ups]) {
    assert.equal(item.pointerType, kind, prefix + ' actual browser pointer type');
    assert.equal(item.isTrusted, true, prefix + ' trusted browser input, not DOM-dispatched synthetic event');
  }
  return { down: downs.length, move: moves.length, up: ups.length, events: trace };
}
async function editViaVector(run, kind) {
  const before = await frameOf(run.page, run.canvasId);
  const view = await viewOf(run.page, run.canvasId);
  const box = await run.page.getByTestId(run.canvasId).boundingBox();
  assert.ok(box && view);
  const startWorld = {
    x: origin.x + before.vx * 0.18,
    y: origin.y + before.vy * 0.18
  };
  const endWorld = {
    x: origin.x + targetV0.x * 0.18,
    y: origin.y + targetV0.y * 0.18
  };
  const start = worldToPage(startWorld, view, box);
  const end = worldToPage(endWorld, view, box);
  const particleOriginPage = worldToPage(origin, view, box);
  const particleOriginDistanceCssPx = Math.hypot(start.x - particleOriginPage.x, start.y - particleOriginPage.y);
  const initialPixelWitness = await greenArrowWitness(run, { x: before.vx, y: before.vy }, 'before-' + kind);
  report.rows[run.rowKey].vectorInput = {
    before, view, canvasBox: box, startWorld, endWorld, startPage: start, endPage: end,
    inverseSeconds: 0.18, targetV0,
    nearbyParticleOrigin: { world: origin, page: particleOriginPage, distanceCssPx: particleOriginDistanceCssPx, touchRadiusCssPx: 22 },
    startedAt: new Date().toISOString()
  };
  const trace = await nativeDrag(run, kind, start, end, run.variant + '/' + kind + '/vector-edit');
  // Record what the native input actually selected before any v0 assertion.
  await waitPaint(run.page);
  const after = await frameOf(run.page, run.canvasId);
  report.rows[run.rowKey].vectorAttemptReadback = after;
  report.rows[run.rowKey].vectorAttemptDiagnosis = {
    expectedV0: targetV0,
    actualV0: { x: after.vx, y: after.vy },
    expectedOrigin: origin,
    actualPosition: { x: after.px, y: after.py },
    pointerType: kind,
    vectorEndpointStartDistanceFromParticleOriginCssPx: particleOriginDistanceCssPx,
    touchAnchorRadiusCssPx: kind === 'touch' ? 22 : null,
    likelyCompetingHandle: kind === 'touch' && particleOriginDistanceCssPx <= 22 ? 'initial-particle-y' : null
  };
  await capture(run.page, run.variant + '-' + kind + '-e01-uniform-v0-attempt.png');
  await captureCanvas(run.page, run.canvasId, run.variant + '-' + kind + '-e01-uniform-v0-attempt-canvas.png');
  if (!near(after.vx, targetV0.x, 1e-8) || !near(after.vy, targetV0.y, 1e-8)) {
    throw new Error('Native ' + kind + ' v0-vector edit did not change both v0 components. Actual=' +
      JSON.stringify({ vx: after.vx, vy: after.vy, px: after.px, py: after.py, t: after.t }) +
      '; expected=' + JSON.stringify(targetV0) + '; touch-target diagnostics=' +
      JSON.stringify(report.rows[run.rowKey].vectorAttemptDiagnosis));
  }
  assert.equal(after.mode, 'uniform-three-point');
  assertNear(after.t, 0, 'direct v0 drag preserves initial time');
  assertNear(after.vx, targetV0.x, 'v0x recovered through 0.18 s endpoint inverse');
  assertNear(after.vy, targetV0.y, 'v0y recovered through 0.18 s endpoint inverse');
  assertNear(after.px, origin.x, 'drag does not move particle x0');
  assertNear(after.py, origin.y, 'drag does not move particle y0');
  const field = uniformOracle(after);
  for (const key of ['Ex', 'Ey', 'eMag', 'phi']) assertNear(after[key], field[key], 'independent uniform-plane oracle.' + key, 1e-7);
  const energy = energyOracle(after, field);
  assertNear(after.ek, energy.ek, 'independent kinetic-energy readback', 1e-8);
  assertNear(after.totalEnergy, energy.totalEnergy, 'independent total energy readback', 1e-7);
  const selectors = run.offline
    ? { vx: 'sf-param-v0x', vy: 'sf-param-v0y' }
    : { vx: 'param-slider-v0x', vy: 'param-slider-v0y' };
  const sliderX = run.page.getByTestId(selectors.vx);
  const sliderY = run.page.getByTestId(selectors.vy);
  const sliderValues = { v0x: await sliderX.inputValue(), v0y: await sliderY.inputValue() };
  report.rows[run.rowKey].sliderValues = sliderValues;
  assert.equal(sliderValues.v0x, String(targetV0.x), 'v0x inspector slider synchronizes to vector drag');
  assert.equal(sliderValues.v0y, String(targetV0.y), 'v0y inspector slider synchronizes to vector drag');
  const afterPixelWitness = await greenArrowWitness(run, targetV0, 'after-' + kind);
  await capture(run.page, run.variant + '-' + kind + '-e01-uniform-v0.png');
  await captureCanvas(run.page, run.canvasId, run.variant + '-' + kind + '-e01-uniform-v0-canvas.png');
  return {
    before, after, field, energy, view, startWorld, endWorld, startPage: start, endPage: end,
    inverseSeconds: 0.18, inverseComponents: ['v0x', 'v0y'], initialPixelWitness, afterPixelWitness, trace
  };
}
function assertUniformKinematics(start, end, label) {
  const dt = end.t - start.t;
  assert.ok(dt > 1e-5, label + ' continues forward in simulation time during the attempted late drag');
  const field = uniformOracle(start);
  const ax = eta * field.Ex, ay = eta * field.Ey;
  assertNear(end.vx, start.vx + ax * dt, label + ' continuous vx', 3e-4);
  assertNear(end.vy, start.vy + ay * dt, label + ' continuous vy', 3e-4);
  assertNear(end.px, start.px + start.vx * dt + 0.5 * ax * dt * dt, label + ' continuous x', 4e-4);
  assertNear(end.py, start.py + start.vy * dt + 0.5 * ay * dt * dt, label + ' continuous y', 4e-4);
  return { dt, ax, ay };
}
async function checkNonzeroLocks(run, kind) {
  const play = run.page.getByTestId(run.offline ? 'sf-play-pause' : 'btn-play-pause').first();
  await play.click();
  await run.page.waitForFunction(canvasId => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.dataset.electroRendered || 'null');
    return frame && frame.t > 0.05;
  }, run.canvasId);
  const runningBefore = await frameOf(run.page, run.canvasId);
  report.rows[run.rowKey].runningBefore = runningBefore;
  const view = await viewOf(run.page, run.canvasId);
  const box = await run.page.getByTestId(run.canvasId).boundingBox();
  assert.ok(view && box);
  const staleTip = { x: origin.x + targetV0.x * 0.18, y: origin.y + targetV0.y * 0.18 };
  const attemptedTip = { x: staleTip.x + 0.09, y: staleTip.y + 0.09 };
  const traceStart = worldToPage(staleTip, view, box);
  const traceEnd = worldToPage(attemptedTip, view, box);
  const duringTrace = await nativeDrag(run, kind, traceStart, traceEnd, run.variant + '/' + kind + '/late-running-lock');
  const runningAfter = await frameOf(run.page, run.canvasId);
  report.rows[run.rowKey].runningAfter = runningAfter;
  const runningContinuity = assertUniformKinematics(runningBefore, runningAfter, 'late running drag');
  report.rows[run.rowKey].runningContinuity = runningContinuity;
  // Stop at a real nonzero state; sample twice to prove the clock actually paused.
  await play.click();
  await run.page.waitForTimeout(120);
  const pausedBefore = await frameOf(run.page, run.canvasId);
  await run.page.waitForTimeout(120);
  const pausedStable = await frameOf(run.page, run.canvasId);
  assertNear(pausedStable.t, pausedBefore.t, 'pause freezes nonzero E01 model time', 1e-12);
  for (const key of ['px', 'py', 'vx', 'vy']) assertNear(pausedStable[key], pausedBefore[key], 'paused state stable.' + key, 1e-10);
  const pauseView = await viewOf(run.page, run.canvasId);
  const pauseBox = await run.page.getByTestId(run.canvasId).boundingBox();
  assert.ok(pauseView && pauseBox);
  const oldPosition = worldToPage(staleTip, pauseView, pauseBox);
  const newPosition = worldToPage({ x: staleTip.x - 0.08, y: staleTip.y + 0.08 }, pauseView, pauseBox);
  const pausedTrace = await nativeDrag(run, kind, oldPosition, newPosition, run.variant + '/' + kind + '/late-paused-lock');
  await waitPaint(run.page);
  const pausedAfter = await frameOf(run.page, run.canvasId);
  report.rows[run.rowKey].pausedBefore = pausedBefore;
  report.rows[run.rowKey].pausedStable = pausedStable;
  report.rows[run.rowKey].pausedAfter = pausedAfter;
  for (const key of ['t', 'px', 'py', 'vx', 'vy']) assertNear(pausedAfter[key], pausedStable[key], 'late paused input cannot mutate physical state.' + key, 1e-10);
  const reset = run.offline ? run.page.getByRole('button', { name: '复位', exact: true }).first()
    : run.page.getByTestId('btn-reset').first();
  await reset.click();
  await run.page.waitForFunction(canvasId => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.dataset.electroRendered || 'null');
    return frame && frame.t === 0;
  }, run.canvasId);
  const resetFrame = await frameOf(run.page, run.canvasId);
  assertNear(resetFrame.vx, targetV0.x, 'reset recreates edited v0x');
  assertNear(resetFrame.vy, targetV0.y, 'reset recreates edited v0y');
  return { runningBefore, runningAfter, runningContinuity, duringTrace, pausedBefore, pausedStable, pausedAfter, pausedTrace, resetFrame };
}
async function openRun(browser, site, variant, kind, singlefile) {
  const offline = variant === 'file';
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: kind === 'touch',
    offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => report.pageErrors.push(variant + '/' + kind + ': ' + error.message));
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
        (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + '/' + kind + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + '/' + kind + ': ' + response.status() + ' ' + response.url());
  });
  const url = offline
    ? pathToFileURL(singlefile).href
    : site.origin + '/PhysForge/?model=' + encodeURIComponent(model);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (offline) {
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), model);
    await page.locator('[data-preset-id="' + preset + '"]').click();
  } else {
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
    await page.getByTestId('preset-select').selectOption(preset);
  }
  const canvasId = canvasIdFor(variant);
  await page.waitForFunction(id => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
    return frame && frame.t === 0 && frame.mode === 'uniform-three-point';
  }, canvasId);
  const rowKey = variant + '-' + kind;
  const run = { page, context, site, variant, kind, offline, canvasId, singlefile, rowKey };
  report.rows[rowKey] = { status: 'RUNNING', variant, kind, preset, mode: 'uniform-three-point', startedAt: new Date().toISOString() };
  await installPointerTrace(run);
  return run;
}
async function verifyOriginTouchHandle(run) {
  const before = await frameOf(run.page, run.canvasId);
  const view = await viewOf(run.page, run.canvasId);
  const box = await run.page.getByTestId(run.canvasId).boundingBox();
  assert.ok(view && box, 'file-touch origin witness has native viewport');
  const initialY = before.py;
  const movedY = Number((initialY + 0.1).toFixed(2));
  const start = worldToPage({ x: origin.x, y: initialY }, view, box);
  const raised = worldToPage({ x: origin.x, y: movedY }, view, box);
  const trace = await nativeDrag(run, 'touch', start, raised, 'file/touch/exact-particle-origin-y0-witness');
  await waitPaint(run.page);
  const moved = await frameOf(run.page, run.canvasId);
  report.rows[run.rowKey].originHandleWitness = {
    before, touchedWorld: { x: origin.x, y: initialY }, movedWorld: { x: origin.x, y: movedY },
    startPage: start, endPage: raised, pointerTrace: trace, afterMove: moved
  };
  assertNear(moved.py, movedY, 'exact origin touch still selects startY handle');
  assertNear(moved.vx, before.vx, 'origin handle touch preserves v0x');
  assertNear(moved.vy, before.vy, 'origin handle touch preserves v0y');
  assertNear(moved.px, before.px, 'origin handle touch preserves particle x0');
  const restoreStart = worldToPage({ x: origin.x, y: moved.py }, view, box);
  const restoreEnd = worldToPage({ x: origin.x, y: initialY }, view, box);
  const restoreTrace = await nativeDrag(run, 'touch', restoreStart, restoreEnd, 'file/touch/exact-particle-origin-y0-restore');
  await waitPaint(run.page);
  const restored = await frameOf(run.page, run.canvasId);
  Object.assign(report.rows[run.rowKey].originHandleWitness, { restoreStart, restoreEnd, restoreTrace, afterRestore: restored });
  assertNear(restored.py, initialY, 'origin handle touch restores exact startY');
  assertNear(restored.vx, before.vx, 'origin restore preserves v0x');
  assertNear(restored.vy, before.vy, 'origin restore preserves v0y');
  assertNear(restored.t, 0, 'origin touch witness remains initial-state only');
  return { initialY, movedY, restoredY: restored.py, vectorUnchanged: restored.vx === before.vx && restored.vy === before.vy };
}
async function runOne(browser, site, variant, kind, singlefile) {
  const run = await openRun(browser, site, variant, kind, singlefile);
  try {
    await waitPaint(run.page);
    const before = await frameOf(run.page, run.canvasId);
    report.rows[run.rowKey].initialFrame = before;
    report.rows[run.rowKey].viewport = await viewOf(run.page, run.canvasId);
    assert.equal(before.mode, 'uniform-three-point');
    assertNear(before.t, 0, 'trisection initial frame time');
    assertNear(before.vx, 1.0, 'trisection initial vx0');
    assertNear(before.vy, 0, 'trisection initial vy0');
    assertNear(before.px, origin.x, 'trisection initial x0');
    assertNear(before.py, origin.y, 'trisection initial y0');
    assertNear(before.testChargeRatio, eta, 'trisection eta');
    assertNear(before.phiA, 0, 'trisection A potential');
    assertNear(before.phiB, 4, 'trisection B potential');
    assertNear(before.phiC, 12, 'trisection C potential');
    const initialField = uniformOracle(before);
    for (const key of ['Ex', 'Ey', 'eMag', 'phi']) assertNear(before[key], initialField[key], 'initial independent plane-field oracle.' + key, 1e-7);
    const initialEnergy = energyOracle(before, initialField);
    assertNear(before.ek, initialEnergy.ek, 'initial kinetic-energy oracle');
    assertNear(before.totalEnergy, initialEnergy.totalEnergy, 'initial total-energy oracle', 1e-7);
    const view = await viewOf(run.page, run.canvasId);
    const box = await run.page.getByTestId(run.canvasId).boundingBox();
    assert.ok(view && box && Number.isFinite(view.scale), 'native host viewport and canvas bounds');
    const baselineArrow = await greenArrowWitness(run, { x: before.vx, y: before.vy }, 'initial-' + variant + '-' + kind);
    report.rows[run.rowKey].baselineArrow = baselineArrow;
    assert.ok(baselineArrow.shaftCssPx > 12, 'initial classroom v0 arrow has a measurable shaft, not a subpixel handle');
    await capture(run.page, variant + '-' + kind + '-e01-uniform-before.png');
    await captureCanvas(run.page, run.canvasId, variant + '-' + kind + '-e01-uniform-before-canvas.png');
    const layerOff = await setParticleLayer(run, false);
    const hiddenArrow = await greenArrowWitness(run, { x: before.vx, y: before.vy }, 'particle-hidden-' + variant + '-' + kind, false);
    report.rows[run.rowKey].hiddenArrow = hiddenArrow;
    assert.ok(hiddenArrow.pixels < Math.max(2, baselineArrow.pixels * 0.25),
      'real v0 shaft disappears when its required particle layer is hidden: ' + JSON.stringify({ baselineArrow, hiddenArrow }));
    const layerOn = await setParticleLayer(run, true);
    const restoredArrow = await greenArrowWitness(run, { x: before.vx, y: before.vy }, 'particle-restored-' + variant + '-' + kind);
    report.rows[run.rowKey].restoredArrow = restoredArrow;
    assert.ok(restoredArrow.pixels >= 4, 'particle layer restores actual painted v0 arrow');

    if (variant === 'file' && kind === 'touch') {
      report.rows[run.rowKey].originHandleWitnessResult = await verifyOriginTouchHandle(run);
    }
    const edit = await editViaVector(run, kind);
    report.rows[run.rowKey].vectorEdit = edit;
    const restrictions = await checkNonzeroLocks(run, kind);
    report.rows[run.rowKey].physicalPhaseLocks = restrictions;
    Object.assign(report.rows[run.rowKey], {
      status: 'PASS',
      input: 'native ' + kind + ' PointerEvents on canvas; handle initial-velocity; not inspector edit',
      layer: { off: layerOff, hiddenPixels: hiddenArrow, on: layerOn, restoredPixels: restoredArrow },
      finishedAt: new Date().toISOString()
    });
    return { final: restrictions.resetFrame };
  } catch (error) {
    const row = report.rows[run.rowKey] || (report.rows[run.rowKey] = {});
    row.status = 'FAIL';
    row.error = String(error.stack || error);
    row.failedAt = new Date().toISOString();
    try { row.lastFrame = await frameOf(run.page, run.canvasId); } catch {}
    try { row.lastViewport = await viewOf(run.page, run.canvasId); } catch {}
    try { row.pointerEvents = await run.page.evaluate(() => window.__dotE01PointerTrace || []); } catch {}
    throw error;
  } finally {
    await run.context.close();
  }
}
async function buildSinglefile(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', model,
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('E01 uniform standalone export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}
function assertNoLeaks() {
  assert.deepEqual(report.pageErrors, [], 'no browser page errors');
  assert.deepEqual(report.externalRequests, [], 'no external requests (especially from file-origin host)');
  assert.deepEqual(report.failedResponses, [], 'no failed HTTP responses');
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'apps/web/dist/index.html must be produced by the approved public runner before this audit');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(singlefiles, { recursive: true });
  const file = path.join(singlefiles, 'e01-uniform-three-point-trisection.html');
  report.products.e01 = await buildSinglefile(file);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    const results = {};
    const routes = onlyFileTouch ? [['file', 'touch']] :
      ['web', 'file'].flatMap(variant => ['mouse', 'touch'].map(kind => [variant, kind]));
    for (const [variant, kind] of routes) {
      results[variant + '-' + kind] = await runOne(browser, site, variant, kind, file);
    }
    const fields = ['t', 'px', 'py', 'vx', 'vy', 'Ex', 'Ey', 'eMag', 'phi', 'ek', 'totalEnergy'];
    if (onlyFileTouch) {
      report.parity = {
        tested: ['file-touch'],
        reusedFromRun: 48054326603,
        reusedArtifact: 16164452024,
        reusedRoutesNotReplayed: ['web-mouse', 'web-touch', 'file-mouse'],
        finalPhysicalFields: fields,
        directInputs: ['v0x', 'v0y'],
        allReturnToT0OnReset: true
      };
    } else {
      for (const key of fields) {
        assertNear(results['web-mouse'].final[key], results['web-touch'].final[key], 'web mouse/touch final parity.' + key, 1e-8);
        assertNear(results['file-mouse'].final[key], results['file-touch'].final[key], 'file mouse/touch final parity.' + key, 1e-8);
        assertNear(results['web-mouse'].final[key], results['file-mouse'].final[key], 'web/file final parity.' + key, 1e-8);
      }
      report.parity = {
        tested: ['web-mouse', 'web-touch', 'file-mouse', 'file-touch'],
        sharedPreset: preset,
        mode: 'uniform-three-point',
        finalPhysicalFields: fields,
        directInputs: ['v0x', 'v0y'],
        allReturnToT0OnReset: true
      };
    }
    report.status = 'PASS';
    assertNoLeaks();
  } catch (error) {
    report.status = 'FAIL';
    report.error = String(error.stack || error);
    throw error;
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}
main().catch(error => {
  if (report.status === 'RUNNING') report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
