import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const NATIVE_TOUCH = process.env.PF_DIRECT_E01_TOUCH === '1';
const OUT = path.join(ROOT, NATIVE_TOUCH ? 'artifacts/dot-direct-e01-q2-vector-touch' : 'artifacts/dot-direct-e01-remaining-geometry');
const SINGLEFILES = path.join(OUT, 'singlefile');
const MODEL = 'em-electrostatic-field';
const PRESET = 'dipole-opposite-charges';
const MODE = 'dipole-point-charges';
const VIEWPORT = { width: 1440, height: 900 };
const ARROW_SECONDS = 0.18;
const SOFTENING_SQ = 1e-4;
const X1_STOCK = -1.2;
const X2_STOCK = 1.2;
const X2_TARGET = 1.6;
const TARGET_V0 = { x: 3.0, y: -1.0 };
const CANVAS = variant => variant === 'web' ? 'simulation-canvas' : 'sf-canvas';

const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: {
    model: MODEL,
    preset: PRESET,
    mode: MODE,
    hosts: ['web', 'file'],
    pointerModality: NATIVE_TOUCH ? 'native Chromium CDP touch, not physical touchscreen' : 'native browser mouse',
    onlyRoles: ['positive-axis q2 source x2', 'initial velocity vector G inverse at 0.18 s scale'],
    inputClassifications: {
      G: 'q2 source position x2 is a true model geometry input; the initial v0 arrow endpoint is a 0.18 s-scaled vector geometry input only at t=0.',
      S: 'q1/q2 charge magnitudes, q/m ratio, and field quantities remain numerical parameters or outputs; this audit edits none of them.',
      D: 'dipole-point-charges is a discrete mode; it is selected as the stock preset and never interpolated.',
      O: 'phi, Ex, Ey, |E|, force and total energy are dependent physical outputs, independently recalculated below.'
    },
    reusedEvidence: [
      { milestone: 'R114', runId: 48042848075, artifactId: 16160190733, reused: 'opposite-dipole q2 and vector native mouse proofs, not repeated as mouse here' },
      { milestone: 'R102', runId: 48040576303, artifactId: 16159206239, reused: 'both-host native cancellation and uniform-trisection y0=.5→.8; not replayed' },
      { milestone: 'R105', runId: 48041073010, artifactId: 16158629095, sourceSha256: '9818d6ec85dc77157168fda189f1ddfa8ad332d838591f79fde900223c9c2723', reused: 'both-host same-sign x1=-1.2→-.9 source inverse; not replayed' },
      { milestone: 'R77/R90', reused: 'prior scoped mouse/compact presentation and physical evidence; no repeated q1, y0, cancellation, compact or presentation scope' }
    ],
    initialOnlyContract: 'Both q2 source and v0 vector handles are valid only before simulation history (t=0); the test never advances time.',
    excluded: ['fixed-centerline deflection-tube geometry', 'S03', 'hardware/native-device acceptance'],
    overallModelStatus: 'OPEN; this narrowly scoped script cannot sign the whole E01 model.',
    hardware: 'NOT_RUN'
  },
  products: {},
  rows: [],
  caseFailures: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: [],
  images: [],
  status: 'RUNNING'
};

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const near = (a, b, tolerance = 1e-8) => Number.isFinite(a) && Math.abs(a - b) <= tolerance;
function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(near(actual, expected, tolerance),
    label + ': expected ' + expected + ', got ' + actual + ' (tolerance ' + tolerance + ')');
}
function readPointField(params, x, y) {
  let phi = 0, Ex = 0, Ey = 0;
  for (const charge of [
    { q: params.q1MicroC, x: params.x1 },
    { q: params.q2MicroC, x: params.x2 }
  ]) {
    const dx = x - charge.x, dy = y;
    const r2 = dx * dx + dy * dy + SOFTENING_SQ;
    const r = Math.sqrt(r2);
    phi += charge.q / r;
    Ex += charge.q * dx / (r2 * r);
    Ey += charge.q * dy / (r2 * r);
  }
  return { phi, Ex, Ey, eMag: Math.hypot(Ex, Ey) };
}
function inferSourcePair(frame) {
  assert.equal(frame.mode, MODE, 'independent source inversion runs only for the point-charge dipole');
  const candidates = [];
  for (let i = 0; i <= 19; i++) {
    const x1 = Number((-2.2 + i * 0.1).toFixed(1));
    for (let j = 0; j <= 19; j++) {
      const x2 = Number((0.3 + j * 0.1).toFixed(1));
      const predicted = readPointField({
        q1MicroC: frame.q1MicroC, q2MicroC: frame.q2MicroC, x1, x2
      }, frame.px, frame.py);
      const residual = Math.max(
        Math.abs(Number(frame.phi) - predicted.phi),
        Math.abs(Number(frame.Ex) - predicted.Ex),
        Math.abs(Number(frame.Ey) - predicted.Ey)
      );
      candidates.push({ x1, x2, residual });
    }
  }
  candidates.sort((a, b) => a.residual - b.residual);
  const matches = candidates.filter(x => x.residual <= 2e-8);
  assert.ok(candidates[0] && candidates[0].residual <= 2e-8,
    'independent softened-Coulomb inverse must identify source positions on the declared 0.1 m grid: ' + JSON.stringify(candidates[0]));
  assert.equal(matches.length, 1,
    'independent softened-Coulomb inverse must uniquely identify x1/x2: ' + JSON.stringify(matches));
  return {
    x1: matches[0].x1, x2: matches[0].x2, residual: matches[0].residual,
    matchCount: matches.length, method: 'unique 0.1 m-grid inverse of independently calculated softened-Coulomb phi, Ex and Ey'
  };
}
function assertPhysicalReadback(frame, expected, label) {
  assert.equal(frame.t, 0, label + ' remains the actual initial state');
  const sources = inferSourcePair(frame);
  assertNear(sources.x1, X1_STOCK, label + ' q1 remains at its stock location', 1e-9);
  assertNear(sources.x2, expected.x2, label + ' q2 source x2 is independently inverted', 1e-9);
  assertNear(frame.px, -2.2, label + ' particle initial x remains fixed', 1e-9);
  assertNear(frame.py, 0.9, label + ' particle initial y remains fixed', 1e-9);
  const field = readPointField({
    q1MicroC: frame.q1MicroC, q2MicroC: frame.q2MicroC, x1: sources.x1, x2: sources.x2
  }, frame.px, frame.py);
  for (const key of ['phi', 'Ex', 'Ey', 'eMag']) assertNear(frame[key], field[key], label + ' independent ' + key, 2e-8);
  assertNear(frame.q1MicroC, 3, label + ' q1 magnitude unchanged', 1e-12);
  assertNear(frame.q2MicroC, -3, label + ' q2 magnitude unchanged', 1e-12);
  const kinetic = 0.5 * (frame.vx ** 2 + frame.vy ** 2);
  assertNear(frame.totalEnergy, kinetic + frame.testChargeRatio * field.phi,
    label + ' normalized initial K + eta*phi', 2e-7);
  return { sources, field, kinetic, independentlyCalculatedTotalEnergy: kinetic + frame.testChargeRatio * field.phi };
}
function mapWorld(box, view, world) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: box.x + (0.45 * view.width + view.offsetX + world.x * ppm) * box.width / view.width,
    y: box.y + (0.50 * view.height + view.offsetY - world.y * ppm) * box.height / view.height
  };
}
function pageToWorld(box, view, point) {
  const x = (point.x - box.x) * view.width / box.width;
  const y = (point.y - box.y) * view.height / box.height;
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: (x - (0.45 * view.width + view.offsetX)) / ppm,
    y: (0.50 * view.height + view.offsetY - y) / ppm
  };
}
function cameraState(view) {
  assert.ok(view && Number.isFinite(view.scale) && Number.isFinite(view.offsetX) && Number.isFinite(view.offsetY),
    'the actual model camera is exposed');
  return {
    width: view.width, height: view.height,
    scale: view.scale, offsetX: view.offsetX, offsetY: view.offsetY
  };
}
async function readFrame(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroRendered || 'null'));
}
async function readView(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroView || 'null'));
}
async function settlePaint(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function canvasHash(page, canvasId) {
  const data = await page.getByTestId(canvasId).evaluate(el => el.toDataURL('image/png'));
  return hash(Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
}
async function capture(page, variant, stage) {
  const filename = variant + '-' + PRESET + '-' + stage + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, filename), animations: 'disabled' });
  const item = { filename, sha256: hash(bytes), bytes: bytes.length };
  report.images.push(item);
  return item;
}
function installPointerTrace(page, canvasId) {
  return page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    window.__e01RemainingGeometryTrace = [];
    if (!window.__e01RemainingGeometryTraceInstalled) {
      const record = event => {
        const rect = canvas?.getBoundingClientRect();
        const hit = Number.isFinite(event.clientX) ? document.elementFromPoint(event.clientX, event.clientY) : null;
        const item = {
          type: event.type, trusted: event.isTrusted, pointerType: event.pointerType || null, pointerId: event.pointerId ?? null,
          clientX: event.clientX, clientY: event.clientY, buttons: event.buttons,
          targetTestId: event.target?.dataset?.testid || null,
          hitTestId: hit?.dataset?.testid || null,
          localX: rect ? event.clientX - rect.left : null,
          localY: rect ? event.clientY - rect.top : null, timeStamp: event.timeStamp,
          captureAtListener: Number.isFinite(event.pointerId) ? canvas?.hasPointerCapture(event.pointerId) : null,
          touchPoints: Array.from(event.changedTouches || [], t => ({ id: t.identifier, x: t.clientX, y: t.clientY }))
        };
        window.__e01RemainingGeometryTrace.push(item);
        if (Number.isFinite(event.pointerId)) queueMicrotask(() => {
          item.pendingCaptureAfterDispatch = canvas?.hasPointerCapture(event.pointerId);
        });
        if (window.__e01RemainingGeometryTrace.length > 160) window.__e01RemainingGeometryTrace.shift();
      };
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture',
        'touchstart', 'touchmove', 'touchend', 'touchcancel']) {
        document.addEventListener(type, record, true);
      }
      window.__e01RemainingGeometryTraceInstalled = true;
    }
    return { canvasPresent: !!canvas };
  }, canvasId);
}
async function dispatchNativeTouch(run, type, p, id) {
  await run.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p.x, y: p.y, id, radiusX: 2, radiusY: 2, force: 0.6 }] : [] });
}
async function touchStart(run, from, id) {
  await dispatchNativeTouch(run, 'touchStart', from, id);
  await run.page.waitForFunction(canvasId => {
    const a = window.__e01RemainingGeometryTrace || [];
    const d = a.find(x => x.type === 'pointerdown' && x.pointerType === 'touch' && x.targetTestId === canvasId);
    return d?.trusted && d.pendingCaptureAfterDispatch && a.some(x => x.type === 'touchstart' && x.trusted && x.touchPoints.length === 1);
  }, run.canvasId, { timeout: 7000 });
}
async function traceOf(run) {
  return run.page.evaluate(() => window.__e01RemainingGeometryTrace || []);
}
async function validateTouchCycle(run, pointerEnd, touchEnd, role) {
  await run.page.waitForFunction(({ p, t }) => {
    const a = window.__e01RemainingGeometryTrace || [];
    return a.some(x => x.type === p) && a.some(x => x.type === t) && a.some(x => x.type === 'lostpointercapture');
  }, { p: pointerEnd, t: touchEnd }, { timeout: 7000 });
  const trace = await traceOf(run);
  const down = trace.find(x => x.type === 'pointerdown' && x.pointerType === 'touch');
  const same = type => trace.find(x => x.type === type && x.pointerId === down?.pointerId);
  const got = same('gotpointercapture'), end = same(pointerEnd), lost = same('lostpointercapture');
  const final = trace.find(x => x.type === touchEnd);
  assert.ok(down?.trusted && got?.trusted && end?.trusted && lost?.trusted && final?.trusted, role + ' trusted native same-pointer and TouchEvent lifecycle');
  assert.equal(got.targetTestId, run.canvasId, role + ' capture target is actual E01 canvas');
  assert.equal(got.captureAtListener, true, role + ' gotpointercapture registers actual capture');
  assert.ok(down.timeStamp <= got.timeStamp && got.timeStamp <= end.timeStamp && end.timeStamp <= lost.timeStamp,
    role + ' native event order is down, got, release or cancel, lost');
  assert.equal(await run.page.getByTestId(run.canvasId).evaluate((el, id) => el.hasPointerCapture(id), down.pointerId), false, role + ' no capture after actual release');
  return { down, got, end, lost, trace };
}
async function cancelAndAccept(run, role, from, to) {
  const before = await readFrame(run.page, run.canvasId);
  const view = cameraState(await readView(run.page, run.canvasId));
  await touchStart(run, from, 101);
  await dispatchNativeTouch(run, 'touchCancel', null, 101);
  const cancellation = await validateTouchCycle(run, 'pointercancel', 'touchcancel', role + ' cancel');
  assert.equal(cancellation.trace.some(x => x.type === 'touchmove' || x.type === 'pointermove'), false, role + ' cancel without movement');
  assert.deepEqual(await readFrame(run.page, run.canvasId), before, role + ' cancel preserves every rendered field');
  assert.deepEqual(cameraState(await readView(run.page, run.canvasId)), view, role + ' cancel preserves camera');
  await installPointerTrace(run.page, run.canvasId);
  await touchStart(run, from, 202);
  await dispatchNativeTouch(run, 'touchMove', to, 202);
  await run.page.waitForFunction(() => {
    const a = window.__e01RemainingGeometryTrace || [];
    return a.some(x => x.type === 'touchmove' && x.trusted) && a.some(x => x.type === 'pointermove' && x.pointerType === 'touch' && x.trusted);
  }, null, { timeout: 7000 });
  await dispatchNativeTouch(run, 'touchEnd', null, 202);
  const accepted = await validateTouchCycle(run, 'pointerup', 'touchend', role + ' accepted');
  const move = accepted.trace.find(x => x.type === 'pointermove' && x.pointerId === accepted.down.pointerId);
  const actual = accepted.trace.find(x => x.type === 'touchmove')?.touchPoints?.[0];
  assert.ok(move?.trusted && move.captureAtListener && move.targetTestId === run.canvasId && actual?.id === 202, role + ' native touch coordinates belong to captured canvas move');
  assert.ok(Math.hypot(move.clientX - actual.x, move.clientY - actual.y) <= 1, role + ' real touch/pointer coordinates correlate');
  return { cancellation, accepted };
}
async function dragNativePointer(run, role, handleId, fromWorld, toWorld, expectedReadback) {
  const canvas = run.page.getByTestId(run.canvasId);
  const viewBefore = await readView(run.page, run.canvasId);
  const box = await canvas.boundingBox();
  assert.ok(viewBefore && box, role + ' requires actual rendered world map and canvas bounds');
  const from = mapWorld(box, viewBefore, fromWorld);
  const to = mapWorld(box, viewBefore, toWorld);
  const startHit = await run.page.evaluate(({ x, y }) => {
    const node = document.elementFromPoint(x, y);
    return { testid: node?.dataset.testid || null, tag: node?.tagName || null };
  }, from);
  assert.equal(startHit.testid, run.canvasId, role + ' pointer-down hits the real model canvas');
  await installPointerTrace(run.page, run.canvasId);
  let touch = null;
  if (NATIVE_TOUCH) touch = await cancelAndAccept(run, role, from, to);
  else {
  await run.page.mouse.move(from.x, from.y);
  await run.page.waitForFunction(({ id, x, y }) => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    return !!c && getComputedStyle(c).cursor === 'pointer' &&
      document.elementFromPoint(x, y)?.dataset?.testid === id;
  }, { id: run.canvasId, x: from.x, y: from.y }, { timeout: 6000 });
  await run.page.mouse.down();
  await run.page.mouse.move(to.x, to.y, { steps: 10 });
  await run.page.mouse.up();
  }
  await run.page.waitForFunction(({ id, role, value }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
    if (!frame || frame.t !== 0) return false;
    if (role === 'q2-source-x') return Number.isFinite(frame.phi) && Number.isFinite(frame.Ex) && Number.isFinite(frame.Ey);
    return Math.abs(Number(frame.vx) - value.x) < 1e-9 && Math.abs(Number(frame.vy) - value.y) < 1e-9;
  }, { id: run.canvasId, role, value: expectedReadback }, { timeout: 12000 });
  await settlePaint(run.page);
  const trace = await run.page.evaluate(() => window.__e01RemainingGeometryTrace || []);
  const downs = trace.filter(x => x.type === 'pointerdown');
  const ups = trace.filter(x => x.type === 'pointerup');
  assert.ok(downs.length >= 1, role + ' has a real browser pointerdown');
  assert.ok(ups.length >= 1, role + ' has a real browser pointerup');
  assert.equal(downs.at(-1).pointerType, NATIVE_TOUCH ? 'touch' : 'mouse', role + ' real native pointer type');
  assert.equal(downs.at(-1).hitTestId, run.canvasId, role + ' pointerdown hits the model canvas');
  const lastMove = trace.filter(x => x.type === 'pointermove' && x.buttons === 1).at(-1);
  assert.ok(lastMove, role + ' records a pressed native pointermove');
  assert.ok(Math.hypot(lastMove.clientX - to.x, lastMove.clientY - to.y) <= 1.5,
    role + ' actual pointermove reaches the requested target');
  const observedView = await readView(run.page, run.canvasId);
  assert.deepEqual(cameraState(observedView), cameraState(viewBefore),
    role + ' direct geometry edit must not pan or zoom the scene');
  const after = await readFrame(run.page, run.canvasId);
  return {
    role, handleId, pointerType: downs.at(-1).pointerType,
    fromWorld, toWorld, expectedReadback,
    fromPagePx: from, toPagePx: to,
    actualPointerDown: downs.at(-1), actualLastPressedMove: lastMove, actualPointerUp: ups.at(-1),
    touchLifecycle: touch, sourceHit: startHit, cameraBefore: cameraState(viewBefore), cameraAfter: cameraState(observedView),
    readbackFrame: after
  };
}
async function selectPreset(run) {
  if (run.offline) {
    const control = run.page.locator('[data-preset-id="' + PRESET + '"]');
    await control.click();
    assert.equal(await control.getAttribute('aria-pressed'), 'true');
  } else {
    await run.page.getByTestId('preset-select').selectOption(PRESET);
  }
  await run.page.waitForFunction(({ id }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
    return frame && frame.mode === 'dipole-point-charges' && frame.t === 0;
  }, { id: run.canvasId });
}
async function revealParticleLayer(run) {
  if (run.variant === 'web') {
    const details = run.page.getByTestId('right-control-panel').locator('details').filter({ hasText: '更多参数与图层' }).first();
    await details.waitFor({ state: 'visible' });
    if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
  }
  const layer = run.variant === 'web'
    ? run.page.getByRole('checkbox', { name: '试探粒子及轨迹', exact: true })
    : run.page.getByTestId('sf-layer-particle');
  await layer.waitFor({ state: 'visible' });
  assert.equal(await layer.isChecked(), true, 'the model-declared particle layer required by v0 is actually visible');
  return {
    layerId: 'particle', requiredByHandle: 'initial-velocity',
    actualHostControl: run.variant === 'web' ? 'checkbox: 试探粒子及轨迹' : 'sf-layer-particle',
    checked: true, sourceMarkerNote: 'q2 source symbols are model-painted irrespective of optional field layers'
  };
}
async function buildSinglefile() {
  const output = path.join(SINGLEFILES, 'e01-' + PRESET + '.html');
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', PRESET, '--out', output
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('single-file export failed: ' + String(result.stderr || result.stdout || result.error || 'unknown error').slice(-3000));
  }
  const bytes = fs.readFileSync(output);
  return { file: output, bytes: bytes.length, sha256: hash(bytes) };
}
async function openRun(browser, site, variant, file) {
  const offline = variant === 'file';
  const canvasId = CANVAS(variant);
  const context = await browser.newContext({
    viewport: VIEWPORT, locale: 'zh-CN', offline, hasTouch: NATIVE_TOUCH, deviceScaleFactor: NATIVE_TOUCH ? 2 : 1, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push(variant + ': ' + error.message));
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + ': ' + response.status() + ' ' + response.url());
  });
  const url = offline ? pathToFileURL(file).href : site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (offline) {
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
  } else {
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
  }
  const run = { page, context, canvasId, offline, variant };
  if (NATIVE_TOUCH) {
    run.cdp = await context.newCDPSession(page);
    await run.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  }
  await selectPreset(run);
  return run;
}
async function runVariant(browser, site, variant, fixture) {
  const file = fixture.file;
  const run = await openRun(browser, site, variant, file);
  const rows = [];
  let initial, initialPhysical, initialView, originalScreenshot;
  try {
    const layerEvidence = await revealParticleLayer(run);
    initial = await readFrame(run.page, run.canvasId);
    assert.equal(initial.mode, MODE);
    assert.equal(initial.t, 0);
    assertNear(initial.q1MicroC, 3, variant + ' stock q1', 1e-12);
    assertNear(initial.q2MicroC, -3, variant + ' stock q2', 1e-12);
    assertNear(initial.px, -2.2, variant + ' stock particle x', 1e-12);
    assertNear(initial.py, 0.9, variant + ' stock particle y', 1e-12);
    assertNear(initial.vx, 2.2, variant + ' stock initial vx', 1e-12);
    assertNear(initial.vy, 0.2, variant + ' stock initial vy', 1e-12);
    initialPhysical = assertPhysicalReadback(initial, { x2: X2_STOCK }, variant + ' stock independent field');
    initialView = cameraState(await readView(run.page, run.canvasId));
    originalScreenshot = await capture(run.page, variant, 'initial');
  } catch (error) {
    const failure = {
      variant, preset: PRESET, status: 'HOLD',
      message: 'initial host/layer/frame setup failed: ' + String(error.message || error),
      stack: String(error.stack || error)
    };
    report.caseFailures.push(failure);
    rows.push(
      { variant, preset: PRESET, role: 'positive-axis q2 source geometry', status: 'HOLD', failure: failure.message },
      { variant, preset: PRESET, role: 'initial velocity vector at true 0.18 s scale', status: 'HOLD', failure: failure.message }
    );
    await run.context.close();
    return rows;
  }

  let q2Passed = false;
  try {
    const q2BeforePixels = await canvasHash(run.page, run.canvasId);
    const q2 = await dragNativePointer(run, 'q2-source-x', 'q2-pos',
      { x: X2_STOCK, y: 0 }, { x: X2_TARGET, y: 0 }, { x: X2_TARGET });
    const q2After = await readFrame(run.page, run.canvasId);
    const q2Physical = assertPhysicalReadback(q2After, { x2: X2_TARGET }, variant + ' moved q2');
    const q2AfterPixels = await canvasHash(run.page, run.canvasId);
    assert.notEqual(q2AfterPixels, q2BeforePixels, variant + ' q2 geometry drag changes actual painted pixels');
    const q2Screenshot = await capture(run.page, variant, 'q2-positive-axis');
    rows.push({
      variant, role: 'positive-axis q2 source geometry', status: 'PASS_SCOPED',
      interaction: q2, independentPhysics: q2Physical,
      sourceBefore: initialPhysical.sources, sourceAfter: q2Physical.sources,
      actualCanvasPixelSha256Before: q2BeforePixels, actualCanvasPixelSha256After: q2AfterPixels,
      screenshots: [originalScreenshot, q2Screenshot],
      initialOnly: q2After.t === 0, layer: 'q2 source handle has no optional-layer dependency',
      camera: { before: initialView, after: q2.cameraAfter }
    });
    q2Passed = true;
  } catch (error) {
    const message = String(error.message || error);
    report.caseFailures.push({
      variant, preset: PRESET, role: 'positive-axis q2 source geometry',
      status: 'HOLD', message, stack: String(error.stack || error), trace: await traceOf(run).catch(() => []), actual: await readFrame(run.page, run.canvasId).catch(() => null)
    });
    await capture(run.page, variant, 'q2-touch-hold').catch(() => {});
    if (NATIVE_TOUCH) await dispatchNativeTouch(run, 'touchCancel', null, 202).catch(() => {});
    rows.push({
      variant, preset: PRESET, role: 'positive-axis q2 source geometry',
      status: 'HOLD', message
    });
    // Isolate the vector test from any partial q2 drag so a failure in one
    // role does not suppress an otherwise independently runnable role.
    try { await selectPreset(run); }
    catch (resetError) {
      const resetMessage = 'could not restore the stock initial preset after q2 HOLD: ' + String(resetError.message || resetError);
      report.caseFailures.push({ variant, preset: PRESET, role: 'vector setup', status: 'HOLD', message: resetMessage });
      rows.push({
        variant, preset: PRESET, role: 'initial velocity vector at true 0.18 s scale',
        status: 'HOLD', message: resetMessage
      });
      await run.context.close();
      return rows;
    }
  }

  try {
    const layerEvidence = await revealParticleLayer(run);
    const vectorBefore = await readFrame(run.page, run.canvasId);
    assert.equal(vectorBefore.t, 0, variant + ' vector remains initial-only');
    const vectorLengthBefore = Math.hypot(vectorBefore.vx, vectorBefore.vy) * ARROW_SECONDS;
    assert.ok(vectorLengthBefore >= 0.18, variant + ' preset actually paints a hittable v0 arrow');
    const origin = { x: vectorBefore.px, y: vectorBefore.py };
    const arrowTipBefore = {
      x: origin.x + vectorBefore.vx * ARROW_SECONDS,
      y: origin.y + vectorBefore.vy * ARROW_SECONDS
    };
    const arrowTipTarget = {
      x: origin.x + TARGET_V0.x * ARROW_SECONDS,
      y: origin.y + TARGET_V0.y * ARROW_SECONDS
    };
    const vectorBeforePixels = await canvasHash(run.page, run.canvasId);
    const vector = await dragNativePointer(run, 'initial-v0-vector-0.18s', 'initial-velocity',
      arrowTipBefore, arrowTipTarget, TARGET_V0);
    const vectorAfter = await readFrame(run.page, run.canvasId);
    assert.equal(vectorAfter.t, 0, variant + ' velocity geometry cannot acquire history');
    assertNear(vectorAfter.vx, TARGET_V0.x, variant + ' v0x inverse from 0.18 s endpoint', 1e-9);
    assertNear(vectorAfter.vy, TARGET_V0.y, variant + ' v0y inverse from 0.18 s endpoint', 1e-9);
    assertNear(vectorAfter.px, origin.x, variant + ' velocity vector preserves initial x origin', 1e-9);
    assertNear(vectorAfter.py, origin.y, variant + ' velocity vector preserves initial y origin', 1e-9);
    const physical = assertPhysicalReadback(vectorAfter, { x2: q2Passed ? X2_TARGET : X2_STOCK },
      variant + ' vector-edited independent field and energy');
    const inferredV0 = {
      x: (arrowTipTarget.x - origin.x) / ARROW_SECONDS,
      y: (arrowTipTarget.y - origin.y) / ARROW_SECONDS,
      secondsScale: ARROW_SECONDS
    };
    assertNear(inferredV0.x, vectorAfter.vx, variant + ' geometric vector inverse x', 1e-9);
    assertNear(inferredV0.y, vectorAfter.vy, variant + ' geometric vector inverse y', 1e-9);
    const vectorAfterPixels = await canvasHash(run.page, run.canvasId);
    assert.notEqual(vectorAfterPixels, vectorBeforePixels, variant + ' v0 vector edit changes actual painted arrow pixels');
    const vectorScreenshot = await capture(run.page, variant, 'v0-vector-018s');
    rows.push({
      variant, role: 'initial velocity vector at true 0.18 s scale', status: 'PASS_SCOPED',
      interaction: vector,
      vectorInverse: {
        origin, arrowTipBefore, arrowTipTarget, scaleSeconds: ARROW_SECONDS,
        inferredV0, actualRenderedInitialVelocity: { x: vectorAfter.vx, y: vectorAfter.vy },
        requiredLayer: layerEvidence
      },
      independentPhysics: physical,
      actualCanvasPixelSha256Before: vectorBeforePixels, actualCanvasPixelSha256After: vectorAfterPixels,
      screenshots: [vectorScreenshot], initialOnly: vectorAfter.t === 0,
      camera: { before: initialView, after: vector.cameraAfter }
    });
  } catch (error) {
    const message = String(error.message || error);
    report.caseFailures.push({
      variant, preset: PRESET, role: 'initial velocity vector at true 0.18 s scale',
      status: 'HOLD', message, stack: String(error.stack || error), trace: await traceOf(run).catch(() => []), actual: await readFrame(run.page, run.canvasId).catch(() => null)
    });
    await capture(run.page, variant, 'v0-touch-hold').catch(() => {});
    if (NATIVE_TOUCH) await dispatchNativeTouch(run, 'touchCancel', null, 202).catch(() => {});
    rows.push({
      variant, preset: PRESET, role: 'initial velocity vector at true 0.18 s scale',
      status: 'HOLD', message
    });
  }
  await run.context.close();
  return rows;
}
async function main() {
  let site = null, browser = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    fs.mkdirSync(SINGLEFILES, { recursive: true });
    const dist = path.join(ROOT, 'apps/web/dist/index.html');
    assert.ok(fs.existsSync(dist), 'a prebuilt apps/web/dist is required; this audit does not build the web app');
    report.products.webDistIndex = { file: path.relative(ROOT, dist), sha256: hash(fs.readFileSync(dist)) };
    const fixture = await buildSinglefile();
    report.products.fileFixture = { file: path.relative(ROOT, fixture.file), bytes: fixture.bytes, sha256: fixture.sha256 };
    site = await startDistServer();
    browser = await launchBrowser();
    for (const variant of ['web', 'file']) {
      const rows = await runVariant(browser, site, variant, fixture);
      report.rows.push(...rows);
    }
    const globalFailures = [];
    if (report.pageErrors.length) globalFailures.push({ check: 'pageErrors', values: report.pageErrors });
    if (report.externalRequests.length) globalFailures.push({ check: 'unexpectedExternalRequests', values: report.externalRequests });
    if (report.failedResponses.length) globalFailures.push({ check: 'failedResponses', values: report.failedResponses });
    report.globalChecks = {
      noPageErrors: report.pageErrors.length === 0,
      noUnexpectedExternalRequests: report.externalRequests.length === 0,
      noFailedResponses: report.failedResponses.length === 0
    };
    report.globalFailures = globalFailures;
    const expectedRows = 4;
    const passRows = report.rows.filter(row => row.status === 'PASS_SCOPED').length;
    if (report.caseFailures.length || globalFailures.length || passRows !== expectedRows) {
      report.status = 'HOLD';
      report.errors = { caseFailures: report.caseFailures.length, globalFailures: globalFailures.length, passRows, expectedRows };
      process.exitCode = 1;
    } else {
      report.status = 'PASS_SCOPED';
      report.scope.execution = 'browser-owned runner produced web and disconnected file evidence; a scoped pass is not E01 model acceptance';
    }
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
    report.finishedAt = new Date().toISOString();
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify({
      status: report.status,
      rows: report.rows.length,
      caseFailures: report.caseFailures.length,
      products: report.products,
      report: path.relative(ROOT, path.join(OUT, 'report.json'))
    }, null, 2) + '\n');
  }
}
main();
