import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e02-drop-gap-delta');
const sfDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const model = 'em-capacitor-millikan';
const canvasFor = file => file ? 'sf-canvas' : 'simulation-canvas';
const presets = [
  { id: 'millikan-free-fall', mode: 'drop', expectedVoltage: 0, terminal: 'bottom', dragFrac: .6 },
  { id: 'millikan-rise-contact', mode: 'drop', expectedVoltage: 400, terminal: 'top', dragFrac: .4 },
  { id: 'capacitor-reference-double-gap', mode: 'gap', expectedVoltage: 400, terminal: null }
];
const EPSILON_0 = 8.8541878128e-12;
const BASE_AREA_M2 = .04;
const ELEMENTARY_CHARGE = 1.602176634e-19;
const CLASSROOM_G = 9.8;
const DROP_MASS_BASE = 2 * ELEMENTARY_CHARGE * 10000 / CLASSROOM_G;
const DISPLAY_LENGTH_PER_M = 70;
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'E02 only: millikan-free-fall, millikan-rise-contact, capacitor-reference-double-gap. Native Web and disconnected single-file canvas interactions. No repeat of other five verified stocks, layer/POE audit, product edits, builds, or Actions.',
  sources: {},
  products: {},
  rows: {},
  images: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const hash = b => createHash('sha256').update(b).digest('hex');
const near = (a, b, t = 1e-7) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= t;
function eq(a, b, label, t = 1e-7) {
  assert.ok(near(a, b, t), label + ': expected ' + b + ', got ' + a + ' ±' + t);
}
function numText(s) {
  const m = String(s).match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i);
  assert.ok(m, 'numeric display: ' + s);
  return Number(m[0]);
}
async function paint(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function payload(run) {
  return run.page.getByTestId(run.canvas).evaluate((el, file) => {
    const objects = [];
    for (const [key, raw] of Object.entries(el.dataset)) {
      try {
        const value = JSON.parse(raw);
        if (value && typeof value === 'object' && !Array.isArray(value)) objects.push({ key, value });
      } catch {}
    }
    const f = objects.find(x => Number.isFinite(x.value.t) &&
      Number.isFinite(x.value.voltageV) && Number.isFinite(x.value.capacitancePF) &&
      Number.isFinite(x.value.phiPV));
    const hasViewport = x => Number.isFinite(x.value.width) && Number.isFinite(x.value.height) &&
      Number.isFinite(x.value.scale) &&
      (Number.isFinite(x.value.offsetX) || Number.isFinite(x.value.offsetRatioX)) &&
      (Number.isFinite(x.value.offsetY) || Number.isFinite(x.value.offsetRatioY));
    // Web's Stage can retain another model's canvas dataset after route changes.
    // Its first generic View object is not necessarily the viewport being painted
    // now; use the E02-owned painted geometry as the source for direct hit mapping.
    const v = file ? objects.find(hasViewport) : objects.find(x =>
      x.key === 'capacitorView' && hasViewport(x) && Array.isArray(x.value.boxes));
    return { frameKey: f?.key || null, frame: f?.value || null,
      viewKey: v?.key || null, view: v?.value || null, datasetKeys: Object.keys(el.dataset) };
  }, run.file);
}
async function frame(run) {
  const p = await payload(run);
  assert.ok(p.frame, run.variant + '/' + run.preset.id + ' capacitor numeric frame unavailable: ' + JSON.stringify(p));
  return p.frame;
}
async function record(run, step) {
  const p = await payload(run);
  const item = { step, at: new Date().toISOString(), frame: p.frame, frameKey: p.frameKey,
    viewKey: p.viewKey, view: p.view, datasetKeys: p.datasetKeys };
  const row = report.rows[run.key];
  row.checkpoints = row.checkpoints || [];
  row.checkpoints.push(item);
  row.lastObservation = item;
  return item;
}
async function capture(run, name) {
  const bytes = await run.page.screenshot({ path: path.join(out, name), animations: 'disabled' });
  report.images.push({ file: name, sha256: hash(bytes), bytes: bytes.length, row: run.key });
}
async function captureCanvas(run, name) {
  const bytes = await run.page.getByTestId(run.canvas).screenshot({ path: path.join(out, name), animations: 'disabled' });
  report.images.push({ file: name, sha256: hash(bytes), bytes: bytes.length, row: run.key });
}
function inputId(run, key) { return (run.file ? 'sf-param-' : 'param-slider-') + key; }
async function param(run, key) {
  const id = inputId(run, key);
  const input = run.page.getByTestId(id).first();
  const count = await input.count();
  assert.equal(count, 1, run.variant + '/' + run.preset.id + ' expected exactly one active ' + key + ' input; count=' + count);
  let disclosure = null, openedByAudit = false, canvasBefore = null, wasOpen = null;
  if (!run.file && !(await input.isVisible())) {
    const matches = run.page.locator('details').filter({ hasText: '更多参数与图层' });
    assert.ok(await matches.count() > 0, key + ' is hidden but the authored 更多参数与图层 disclosure is absent');
    disclosure = matches.first();
    const summary = disclosure.locator('summary').first();
    assert.ok((await summary.innerText()).includes('更多参数与图层'),
      'use only the authored 更多参数与图层 disclosure for hidden parameter readback');
    wasOpen = await disclosure.evaluate(el => el.open);
    canvasBefore = await run.page.getByTestId(run.canvas).boundingBox();
    if (!wasOpen) {
      await summary.click();
      openedByAudit = true;
    }
    report.rows[run.key].detailsReadbacks = report.rows[run.key].detailsReadbacks || [];
  }
  let value;
  try {
    if (openedByAudit && disclosure) {
      await disclosure.waitFor({ state: 'visible' });
      assert.equal(await disclosure.evaluate(el => el.open), true,
        key + ' opened the authored parameter disclosure');
    }
    if (!run.file) await input.waitFor({ state: 'visible' });
    const raw = Number(await input.inputValue());
    let display;
    if (run.file) display = await input.locator('xpath=..').locator('span.font-mono').innerText();
    else display = await run.page.getByTestId('param-value-' + key).innerText();
    const shown = numText(display);
    eq(shown, raw, run.variant + '/' + run.preset.id + ' ' + key + ' visible input/readout');
    value = raw;
  } finally {
    if (openedByAudit && disclosure) {
      const summary = disclosure.locator('summary').first();
      if (await disclosure.evaluate(el => el.open)) await summary.click();
      await run.page.waitForTimeout(40);
      await paint(run.page);
      const closed = await disclosure.evaluate(el => !el.open);
      assert.equal(closed, true, key + ' restore collapsed authored details for center safety');
      const canvas = run.page.getByTestId(run.canvas);
      assert.equal(await canvas.isVisible(), true, 'canvas stays visible after closing parameter details');
      const canvasAfter = await canvas.boundingBox();
      const shift = canvasBefore && canvasAfter ? Math.max(
        Math.abs(canvasAfter.x - canvasBefore.x), Math.abs(canvasAfter.y - canvasBefore.y),
        Math.abs(canvasAfter.width - canvasBefore.width), Math.abs(canvasAfter.height - canvasBefore.height)
      ) : null;
      assert.ok(shift === null || shift <= 2.5,
        key + ' closing parameter details preserves canvas center/bounds: ' + JSON.stringify({ canvasBefore, canvasAfter, shift }));
      report.rows[run.key].detailsReadbacks.push({
        key, inputId: id, disclosure: '更多参数与图层', wasOpen, openedByAudit,
        closedAfterRead: closed, canvasBefore, canvasAfter, maxBoundsShiftPx: shift
      });
    }
  }
  return value;
}
async function panel(run) {
  if (!run.file) {
    await run.page.getByTestId('right-control-panel').waitFor({ state: 'visible' });
    return;
  }
  const button = run.page.getByTestId('sf-toggle-parameters');
  await button.waitFor({ state: 'visible' });
  if (await button.getAttribute('aria-expanded') !== 'true') await button.click();
  assert.equal(await button.getAttribute('aria-expanded'), 'true');
}
function extractFrameFromPage(canvasId) {
  const el = document.querySelector('[data-testid="' + canvasId + '"]');
  if (!el) return null;
  for (const raw of Object.values(el.dataset)) {
    try {
      const o = JSON.parse(raw);
      if (o && Number.isFinite(o.t) && Number.isFinite(o.voltageV) &&
          Number.isFinite(o.capacitancePF) && Number.isFinite(o.phiPV)) return o;
    } catch {}
  }
  return null;
}
async function open(browser, site, file, preset, html) {
  const ctx = await browser.newContext({ viewport, locale: 'zh-CN', hasTouch: false,
    offline: file, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => report.pageErrors.push((file ? 'file/' : 'web/') + preset.id + ': ' + e.message));
  page.on('request', q => {
    if (/^https?:/i.test(q.url()) && (file || !q.url().startsWith(site.origin + '/')))
      report.externalRequests.push((file ? 'file/' : 'web/') + preset.id + ': ' + q.url());
  });
  page.on('response', q => {
    if (q.status() >= 400) report.failedResponses.push((file ? 'file/' : 'web/') + preset.id + ': ' + q.status() + ' ' + q.url());
  });
  const variant = file ? 'file' : 'web';
  const canvas = canvasFor(file);
  const key = variant + '-' + preset.id;
  const run = { page, context: ctx, site, variant, file, canvas, preset, key };
  report.rows[key] = { variant, preset: preset.id, mode: preset.mode, status: 'RUNNING',
    startedAt: new Date().toISOString(), datasetKeys: null, checkpoints: [], gestures: [] };
  if (file) {
    await page.goto(pathToFileURL(html.file).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), model);
    await page.locator('[data-preset-id="' + preset.id + '"]').click();
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(model), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
    await page.getByTestId('preset-select').selectOption(preset.id);
  }
  await panel(run);
  await page.waitForFunction(canvasId => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    if (!el) return false;
    return Object.values(el.dataset).some(raw => {
      try { const o = JSON.parse(raw); return o && Number.isFinite(o.t) &&
        Number.isFinite(o.voltageV) && Number.isFinite(o.capacitancePF) && Number.isFinite(o.phiPV); }
      catch { return false; }
    });
  }, canvas, { timeout: 15000 });
  await paint(page);
  const p = await payload(run);
  assert.ok(p.frame, 'model rendered frame exists');
  if (!file) assert.equal(p.viewKey, 'capacitorView',
    'Web direct input must use the current E02-owned capacitorView, never a stale generic model View: ' + JSON.stringify(p.datasetKeys));
  assert.ok(p.view, 'actual model viewport data exists: ' + JSON.stringify(p.datasetKeys));
  await assertLiveWebE02View(run, p);
  report.rows[key].frameKey = p.frameKey;
  report.rows[key].viewKey = p.viewKey;
  report.rows[key].datasetKeys = p.datasetKeys;
  await record(run, 'selected preset initial frame');
  return run;
}
async function assertLiveWebE02View(run, p) {
  if (run.file) return;
  const view = p.view;
  assert.ok(Array.isArray(view?.boxes),
    'current E02 capacitorView must include its model-owned painted geometry');
  const boxId = run.preset.mode === 'drop' ? 'drop-dot' : 'gap-line';
  const painted = view.boxes.find(box => box.id === boxId);
  assert.ok(painted && [painted.left, painted.right, painted.top, painted.bottom].every(Number.isFinite),
    'current E02 capacitorView must contain the visible ' + boxId + ' geometry; missing means the required model layer is not painted or the view is stale');
  const canvasBox = await run.page.getByTestId(run.canvas).boundingBox();
  assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, 'current E02 canvas bounds');
  assert.ok(Math.abs(view.width - canvasBox.width) <= 1.5 && Math.abs(view.height - canvasBox.height) <= 1.5,
    'capacitorView dimensions must match the current E02 canvas, not retained route data: ' +
      JSON.stringify({ view: { width: view.width, height: view.height }, canvas: canvasBox }));
  if (run.preset.mode === 'drop') {
    eq(p.frame.t, 0, 'initial-height handle is only expected at current t=0');
    assert.ok(Number.isFinite(p.frame.dropHeightMm) && Number.isFinite(p.frame.distanceMm) &&
      p.frame.distanceMm > 0, 'live E02 rendered drop position readback');
  }
  const world = run.preset.mode === 'drop'
    ? dropWorld({ distanceMm: p.frame.distanceMm, areaRatioS: p.frame.areaRatioS },
        p.frame.dropHeightMm / p.frame.distanceMm)
    : { x: -1.74, y: 0 };
  const expected = pagePoint(run, world, view, canvasBox);
  const paintedCenter = {
    x: canvasBox.x + ((painted.left + painted.right) / 2) * canvasBox.width / view.width,
    y: canvasBox.y + ((painted.top + painted.bottom) / 2) * canvasBox.height / view.height
  };
  const centerErrorPx = Math.hypot(expected.x - paintedCenter.x, expected.y - paintedCenter.y);
  assert.ok(centerErrorPx <= 1.5,
    'world-to-screen mapping must agree with the current painted E02 ' + boxId + ' anchor: ' +
      JSON.stringify({ world, expected, paintedCenter, centerErrorPx, viewKey: p.viewKey }));
  report.rows[run.key].viewWitness = {
    key: p.viewKey, paintedGeometry: boxId, world,
    expectedPage: expected, paintedCenterPage: paintedCenter, centerErrorPx,
    canvasBounds: canvasBox, viewport: { width: view.width, height: view.height,
      scale: view.scale, offsetX: view.offsetX, offsetY: view.offsetY }
  };
}

function capGeometry(p) {
  const halfD = p.distanceMm * .001 * DISPLAY_LENGTH_PER_M / 2;
  const shift = 3 * (1 - Math.max(.05, Math.min(1, p.areaRatioS)));
  const left = -1.5 + shift, right = 1.5;
  return { halfD, left, right,
    dropX: left + .65 * (right - left),
    probeX: left + .25 * (right - left) };
}
function capMetrics(p) {
  const d = Math.max(.002, p.distanceMm * .001);
  const area = Math.max(.05, p.areaRatioS) * BASE_AREA_M2;
  const er = Math.max(1, p.dielectricEr);
  const capacitanceF = EPSILON_0 * er * area / d;
  const referenceCapacitanceF = EPSILON_0 * Math.max(1, p.refDielectricEr) *
    Math.max(.05, p.refAreaRatioS) * BASE_AREA_M2 / Math.max(.002, p.refDistanceMm * .001);
  const referenceChargeC = referenceCapacitanceF * p.sourceVoltageU0;
  const open = p.switchMode === 'open-const-q';
  const chargeC = open ? referenceChargeC : capacitanceF * p.sourceVoltageU0;
  const voltageV = open ? chargeC / capacitanceF : p.sourceVoltageU0;
  const gradient = open ? chargeC / (EPSILON_0 * er * area) : voltageV / d;
  const fieldEy = gradient === 0 ? 0 : -gradient;
  const phiBottomV = p.groundMode === 'bottom' ? 0 : p.groundMode === 'top' ? -voltageV : -voltageV / 2;
  const phiTopV = phiBottomV + voltageV;
  const phiPV = phiBottomV + voltageV * Math.max(0, Math.min(1, p.probeFracP));
  return { d, area, er, capacitanceF, referenceCapacitanceF, referenceChargeC,
    chargeC, voltageV, gradient, fieldEy, fieldE: Math.abs(fieldEy),
    phiBottomV, phiTopV, phiPV, energyJ: .5 * capacitanceF * voltageV * voltageV,
    electrometerAngleDeg: Math.min(82, Math.abs(voltageV) * .16) };
}
async function capacitorParams(run) {
  const open = run.preset.id === 'capacitor-reference-double-gap';
  return {
    switchMode: open ? 'open-const-q' : 'closed-const-u',
    groundMode: 'bottom',
    sourceVoltageU0: await param(run, 'sourceVoltageU0'),
    distanceMm: await param(run, 'distanceMm'),
    refDistanceMm: open ? await param(run, 'refDistanceMm') : 20,
    areaRatioS: await param(run, 'areaRatioS'),
    refAreaRatioS: open ? await param(run, 'refAreaRatioS') : 1,
    dielectricEr: await param(run, 'dielectricEr'),
    refDielectricEr: open ? await param(run, 'refDielectricEr') : 1,
    probeFracP: await param(run, 'probeFracP'),
    oilDropEnabled: run.preset.mode === 'drop',
    dropStartFrac: run.preset.mode === 'drop' ? await param(run, 'dropStartFrac') : null,
    dropChargeSteps: run.preset.mode === 'drop' ? await param(run, 'dropChargeSteps') : 0,
    dropMassScale: run.preset.mode === 'drop' ? await param(run, 'dropMassScale') : 1,
    stokesDrag: run.preset.mode === 'drop' ? await param(run, 'stokesDrag') : 0
  };
}
async function checkCap(run, p, label) {
  const f = await frame(run), m = capMetrics(p);
  eq(f.t, 0, label + ' initial-only electrostatic parameters');
  eq(f.capacitancePF, m.capacitanceF * 1e12, label + ' independent parallel-plate C');
  eq(f.chargeNC, m.chargeC * 1e9, label + ' independent signed Q');
  eq(f.voltageV, m.voltageV, label + ' independent U');
  eq(f.fieldE, m.fieldE, label + ' independent |E|');
  eq(f.fieldEy, m.fieldEy, label + ' independent signed E_y');
  eq(f.phiBottomV, m.phiBottomV, label + ' lower plate reference');
  eq(f.phiTopV, m.phiTopV, label + ' upper plate potential');
  eq(f.phiPV, m.phiPV, label + ' actual observation point phi(P)');
  eq(f.storedEnergyUJ, m.energyJ * 1e6, label + ' independent capacitor energy');
  eq(f.electrometerAngleDeg, m.electrometerAngleDeg, label + ' meter-angle readback');
  assert.equal(Object.hasOwn(f, 'referenceChargeNC'), p.switchMode === 'open-const-q',
    label + ' reference-charge field only in open-Q mode');
  if (p.switchMode === 'open-const-q')
    eq(f.referenceChargeNC, m.referenceChargeC * 1e9, label + ' independent fixed reference Q');
  return { frame: f, metrics: m };
}
function dropPhysics(p) {
  const m = capMetrics(p), n = Math.max(0, Math.round(p.dropChargeSteps));
  const q = n === 0 ? 0 : -n * ELEMENTARY_CHARGE;
  const mass = Math.max(.1, p.dropMassScale) * DROP_MASS_BASE;
  const beta = Math.max(0, p.stokesDrag);
  const electricForceN = q * m.fieldEy;
  const weightN = mass * CLASSROOM_G;
  const acceleration = (electricForceN - weightN) / mass;
  const y0 = p.dropStartFrac * m.d;
  const contact = acceleration < 0 ? 'bottom' : acceleration > 0 ? 'top' : null;
  const travel = contact === 'bottom' ? y0 : contact === 'top' ? m.d - y0 : 0;
  const hitTime = contact && beta === 0 ? Math.sqrt(2 * travel / Math.abs(acceleration)) : null;
  const hitVelocity = hitTime === null ? null : Math.sign(acceleration) * Math.sqrt(2 * Math.abs(acceleration) * travel);
  const energy = (y, v) => .5 * mass * v * v + (mass * CLASSROOM_G - q * m.fieldEy) * y;
  return { cap: m, n, q, mass, beta, electricForceN, weightN, acceleration,
    y0, contact, travel, hitTime, hitVelocity, energy };
}
async function dropParams(run) { return await capacitorParams(run); }
async function inactiveReferenceRecord(run, p) {
  assert.equal(p.switchMode, 'closed-const-u', 'only closed-U scenes have inactive historical reference inputs');
  const keys = ['refDistanceMm', 'refAreaRatioS', 'refDielectricEr'];
  const fields = [];
  for (const key of keys) {
    const input = run.page.getByTestId(inputId(run, key)).first();
    const count = await input.count();
    const visible = count ? await input.isVisible() : false;
    assert.equal(visible, false, key + ' is not exposed as an active closed-U editor');
    fields.push({ key, inputCount: count, visible, inspected: false });
  }
  const record = { mode: p.switchMode, status: 'inactive-not-exposed',
    reason: 'closed constant-voltage mode does not render active historical-reference controls; no editor was invented or opened',
    fields };
  report.rows[run.key].inactiveHistoricalReference = record;
  return record;
}
async function checkDropInitial(run, p, label) {
  const cap = await checkCap(run, p, label);
  const phys = dropPhysics(p), f = cap.frame;
  eq(f.dropChargeSteps, phys.n, label + ' independent integer electron count');
  eq(f.dropChargeC, phys.q, label + ' signed q=−ne');
  eq(f.dropMassKg, phys.mass, label + ' teaching mass from source scale');
  eq(f.dropHeightMm, p.dropStartFrac * p.distanceMm, label + ' actual initial h₀/d');
  eq(f.dropVyMmS, 0, label + ' actual initial velocity');
  eq(f.dropElectricForceN, phys.electricForceN, label + ' signed qE force');
  eq(f.dropWeightN, phys.weightN, label + ' mg');
  eq(f.dropDragForceN, 0, label + ' zero-drag stock');
  eq(f.dropAcceleration, phys.acceleration, label + ' independent net acceleration');
  eq(f.terminal, 0, label + ' no contact before release');
  assert.ok(phys.hitTime !== null && phys.hitVelocity !== null, label + ' nonzero contact acceleration');
  return { frame: f, capMetrics: cap.metrics, dropPhysics: phys };
}
function pagePoint(run, world, view, box) {
  const offsetX = Number.isFinite(view.offsetX) ? view.offsetX : view.offsetRatioX * view.width;
  const offsetY = Number.isFinite(view.offsetY) ? view.offsetY : view.offsetRatioY * view.height;
  const ppm = Math.min(view.width, view.height) * .24 * view.scale;
  return { x: box.x + (.45 * view.width + offsetX + world.x * ppm) * box.width / view.width,
    y: box.y + (.50 * view.height + offsetY - world.y * ppm) * box.height / view.height };
}
function dropWorld(p, fraction) {
  const g = capGeometry(p);
  return { x: g.dropX, y: -g.halfD + 2 * g.halfD * fraction };
}
function probeWorld(p, fraction) {
  const g = capGeometry(p);
  return { x: g.probeX, y: -g.halfD + 2 * g.halfD * fraction };
}
function plateWorld(distanceMm) {
  return { x: -1.74, y: distanceMm * .001 * DISPLAY_LENGTH_PER_M / 2 };
}
async function beginTrace(run, gesture) {
  await run.page.getByTestId(run.canvas).evaluate((el, label) => {
    if (!el.__e02TraceInstalled) {
      el.__e02TraceInstalled = true;
      for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
        el.addEventListener(type, e => {
          const trace = window.__e02Trace;
          if (trace) trace.events.push({
            type: e.type, trusted: e.isTrusted, pointerType: e.pointerType,
            x: e.clientX, y: e.clientY, targetCanvas: e.target === el
          });
        }, true);
      }
    }
    window.__e02Trace = { label, events: [] };
  }, gesture);
}
async function drag(run, fromWorld, toWorld, label) {
  const box = await run.page.getByTestId(run.canvas).boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, label + ' canvas bounds');
  const p0 = await payload(run), view = p0.view;
  assert.ok(view, label + ' actual viewport data');
  const from = pagePoint(run, fromWorld, view, box), to = pagePoint(run, toWorld, view, box);
  await beginTrace(run, label);
  await run.page.mouse.move(from.x, from.y);
  await run.page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await run.page.mouse.move(from.x + (to.x - from.x) * i / 12,
      from.y + (to.y - from.y) * i / 12);
    await run.page.waitForTimeout(5);
  }
  await run.page.mouse.up();
  await run.page.waitForTimeout(80);
  await paint(run.page);
  const trace = await run.page.evaluate(() => window.__e02Trace || null);
  assert.ok(trace && trace.events.some(e => e.type === 'pointerdown') &&
    trace.events.some(e => e.type === 'pointerup') &&
    trace.events.filter(e => e.type === 'pointermove').length >= 4,
    label + ' real native canvas pointer sequence');
  for (const e of trace.events) {
    assert.equal(e.trusted, true, label + ' trusted event');
    assert.equal(e.pointerType, 'mouse', label + ' native mouse pointer');
    assert.equal(e.targetCanvas, true, label + ' actual canvas target');
  }
  const result = { label, fromWorld, toWorld, fromPage: from, toPage: to,
    viewBefore: view, canvasBounds: box, trace };
  report.rows[run.key].gestures.push(result);
  await record(run, label + ' after gesture');
  return result;
}
async function setProbe(run, p, target, label) {
  const before = await frame(run);
  const old = p.probeFracP;
  await drag(run, probeWorld(p, old), probeWorld(p, target), label);
  const next = await capacitorParams(run);
  eq(next.probeFracP, target, label + ' direct P readout');
  eq(next.dropStartFrac, p.dropStartFrac, label + ' live probe preserves reset-only droplet h₀/d');
  const after = await frame(run);
  const metrics = capMetrics(next);
  eq(after.phiPV, metrics.phiPV, label + ' P potential changes by position only');
  eq(after.t, before.t, label + ' live P edit preserves clock');
  for (const k of ['capacitancePF', 'chargeNC', 'voltageV', 'fieldE', 'fieldEy',
    'dropHeightMm', 'dropVyMmS', 'dropElectricForceN', 'dropWeightN', 'dropAcceleration', 'terminal']) {
    if (Object.hasOwn(before, k) || Object.hasOwn(after, k))
      eq(after[k], before[k], label + ' does not change trajectory/field ' + k);
  }
  return { before, after, paramsBefore: p, paramsAfter: next, expectedPhiPV: metrics.phiPV };
}
async function setDropStart(run, p, target, label) {
  const before = await frame(run);
  await drag(run, dropWorld(p, p.dropStartFrac), dropWorld(p, target), label);
  const next = await dropParams(run);
  eq(next.dropStartFrac, target, label + ' direct h₀/d parameter readout');
  const after = await frame(run);
  eq(after.t, 0, label + ' remains a t=0 initial condition');
  eq(after.dropHeightMm, target * next.distanceMm, label + ' actual droplet moves to requested initial height');
  eq(after.dropVyMmS, 0, label + ' initial-velocity reset remains zero');
  eq(next.probeFracP, p.probeFracP, label + ' probe readout is independent of h₀ drag');
  const checked = await checkDropInitial(run, next, label + ' independent field/mass check');
  return { before, after, paramsBefore: p, paramsAfter: next, checked };
}
async function setSlowPlayback(run) {
  const select = run.page.locator('select[aria-label*="倍速"],select[aria-label*="速度"]').first();
  if (!await select.count()) return { found: false };
  const options = await select.locator('option').evaluateAll(nodes => nodes.map(n => ({ value: n.value, text: n.textContent || '' })));
  const candidates = options.map(o => ({ ...o, n: parseFloat(o.value) }))
    .filter(o => Number.isFinite(o.n) && o.n > 0 && o.n <= .25).sort((a, b) => b.n - a.n);
  if (!candidates.length) return { found: true, options, selected: await select.inputValue(), slowed: false };
  await select.selectOption(candidates[0].value);
  return { found: true, options, selected: await select.inputValue(), slowed: true };
}
function playButton(run) { return run.page.getByTestId(run.file ? 'sf-play-pause' : 'btn-play-pause').first(); }
async function pauseAtLiveTime(run, expectedHitTime) {
  const speed = await setSlowPlayback(run);
  report.rows[run.key].playbackRate = speed;
  const button = playButton(run);
  await button.waitFor({ state: 'visible' });
  await button.click();
  await run.page.waitForFunction(({ id, tMax }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    if (!el) return false;
    for (const raw of Object.values(el.dataset)) try {
      const o = JSON.parse(raw);
      if (o && Number.isFinite(o.t) && Number.isFinite(o.voltageV) &&
        Number.isFinite(o.capacitancePF) && Number.isFinite(o.phiPV) && o.t > .004 && o.t < tMax) return true;
    } catch {}
    return false;
  }, { id: run.canvas, tMax: expectedHitTime * .5 }, { timeout: 8000 });
  await button.click();
  await run.page.waitForTimeout(60);
  const sample = await frame(run);
  assert.ok(sample.t > 0 && sample.t < expectedHitTime * .5,
    run.variant + '/' + run.preset.id + ' pause at a true pre-contact time: ' + JSON.stringify(sample));
  assert.equal(sample.terminal, 0, 'paused sample remains before first contact');
  return { speed, frame: sample, capturedAt: new Date().toISOString() };
}
async function runToContact(run, phys) {
  const b = playButton(run);
  await b.click();
  await run.page.waitForFunction(({ id, direction }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    if (!el) return false;
    for (const raw of Object.values(el.dataset)) try {
      const o = JSON.parse(raw);
      if (o && Number.isFinite(o.t) && Number.isFinite(o.voltageV) &&
        Number.isFinite(o.capacitancePF) && Number.isFinite(o.phiPV) &&
        o.terminal === 1 && o.dropContact === (direction === 'bottom' ? -1 : 1)) return true;
    } catch {}
    return false;
  }, { id: run.canvas, direction: phys.contact }, { timeout: 15000 });
  const f = await frame(run);
  const yContact = phys.contact === 'bottom' ? 0 : phys.cap.d;
  eq(f.terminal, 1, run.variant + ' actual terminal flag');
  eq(f.dropContact, phys.contact === 'bottom' ? -1 : 1, run.variant + ' correct contact boundary');
  eq(f.dropHeightMm, yContact * 1e3, run.variant + ' event is on actual plate surface');
  eq(f.t, phys.hitTime, run.variant + ' independent ballistic first-contact time', 2e-6);
  eq(f.dropVyMmS, phys.hitVelocity * 1e3, run.variant + ' collision-preceding signed velocity', 2e-3);
  eq(f.dropAcceleration, phys.acceleration, run.variant + ' force-derived acceleration at contact');
  eq(f.dropElectricForceN, phys.electricForceN, run.variant + ' force readback at event');
  eq(f.dropWeightN, phys.weightN, run.variant + ' weight readback at event');
  eq(f.dropDragForceN, 0, run.variant + ' zero-drag event');
  const e0 = phys.energy(phys.y0, 0), e1 = phys.energy(yContact, phys.hitVelocity);
  eq(e1, e0, run.variant + ' independent mechanical plus electric energy at first contact',
    Math.max(1e-30, Math.abs(e0) * 1e-8));

  // The canvas frame is authoritative for the physical event. Capture it before
  // waiting for the React teaching readout, which can paint on the next frame.
  await paint(run.page);
  await record(run, 'actual first contact event and independent energy');
  await captureCanvas(run, run.key + '-contact-canvas.png');

  // Preserve the previously passing disconnected-file contract: its visible
  // teaching state is rendered in the exported shell, not the Web panel DOM.
  if (run.file) {
    const body = await run.page.locator('body').innerText();
    const visibleContact = body.includes('首次触板');
    await capture(run, run.key + '-contact.png');
    assert.ok(visibleContact, run.variant + ' visible first-contact teaching state');
    return { frame: f, expectedContact: phys.contact, expectedTime: phys.hitTime,
      expectedVelocity: phys.hitVelocity, independentEnergyInitialJ: e0,
      independentEnergyAtContactJ: e1, visibleContactText: '首次触板',
      contactTeachingState: { selector: 'body.innerText()', expectedText: '首次触板',
        visibleAfterWait: visibleContact, source: 'SingleFile exported teaching readout' } };
  }

  const expectedText = phys.contact === 'bottom'
    ? '首次触下板 · 停止'
    : '首次触上板 · 停止';
  const readout = run.page.getByTestId('capacitor-readouts');
  const heading = readout.locator('.font-semibold').first();
  const selector = '[data-testid="capacitor-readouts"] .font-semibold';
  const startedAt = Date.now();
  const readoutCount = await readout.count();
  const visibleBeforeWait = readoutCount > 0 && await readout.isVisible();
  const firstText = visibleBeforeWait ? (await heading.innerText()).trim() : null;
  const teachingState = {
    selector, expectedText, readoutCount, visibleBeforeWait, firstText,
    source: 'RightControlPanel E02 terminal/dropContact heading',
    waitTimeoutMs: 2000,
    startedAt: new Date().toISOString()
  };
  report.rows[run.key].contactTeachingState = teachingState;

  let waitError = null;
  try {
    await run.page.waitForFunction(({ expected }) => {
      const section = document.querySelector('[data-testid="capacitor-readouts"]');
      const heading = section?.querySelector('.font-semibold');
      if (!section || !heading || !section.getClientRects().length) return false;
      const style = getComputedStyle(section);
      return style.display !== 'none' && style.visibility !== 'hidden' &&
        heading.textContent?.trim() === expected;
    }, { expected: expectedText }, { timeout: teachingState.waitTimeoutMs });
  } catch (error) {
    waitError = String(error?.message || error);
  }

  const visibleAfterWait = readoutCount > 0 && await readout.isVisible();
  const actualText = visibleAfterWait ? (await heading.innerText()).trim() : null;
  teachingState.visibleAfterWait = visibleAfterWait;
  teachingState.actualText = actualText;
  teachingState.waitedMs = Date.now() - startedAt;
  teachingState.waitError = waitError;
  report.rows[run.key].contactTeachingState = teachingState;
  // Keep an actual full-page image even when the UI never reaches the expected
  // visible state; it distinguishes a stale DOM assertion from missing display.
  await capture(run, run.key + '-contact.png');
  assert.ok(visibleAfterWait,
    run.variant + ' E02 capacitor-readouts heading must be visible after first contact: ' +
      JSON.stringify(teachingState));
  assert.equal(actualText, expectedText,
    run.variant + ' direction-specific first-contact teaching readout: ' +
      JSON.stringify(teachingState));
  return { frame: f, expectedContact: phys.contact, expectedTime: phys.hitTime,
    expectedVelocity: phys.hitVelocity, independentEnergyInitialJ: e0,
    independentEnergyAtContactJ: e1, visibleContactText: actualText,
    contactTeachingState: teachingState };
}
async function runDrop(browser, site, file, preset, html) {
  const run = await open(browser, site, file, preset, html);
  try {
    let p = await dropParams(run);
    const inactiveRefs = await inactiveReferenceRecord(run, p);
    eq(p.sourceVoltageU0, preset.expectedVoltage, run.key + ' exact stock source voltage');
    eq(p.distanceMm, 20, run.key + ' stock plate gap');
    eq(p.probeFracP, .4, run.key + ' stock live P height');
    eq(p.dropStartFrac, .5, run.key + ' authored/default stock initial h₀/d');
    eq(p.dropChargeSteps, 2, run.key + ' stock −2e drop');
    eq(p.dropMassScale, 1, run.key + ' stock teaching mass scale');
    eq(p.stokesDrag, 0, run.key + ' stock zero-drag event');
    eq(p.areaRatioS, 1, run.key + ' stock overlap');
    eq(p.dielectricEr, 1, run.key + ' stock dielectric');
    assert.equal(p.switchMode, 'closed-const-u');
    assert.equal(p.groundMode, 'bottom');
    const base = await checkDropInitial(run, p, 'stock t=0');
    await capture(run, run.key + '-stock-before.png');
    await captureCanvas(run, run.key + '-stock-before-canvas.png');
    const moved = await setDropStart(run, p, preset.dragFrac, 'native initial-height ' + p.dropStartFrac + '→' + preset.dragFrac);
    p = moved.paramsAfter;
    await capture(run, run.key + '-edited-initial-height.png');
    const restored = await setDropStart(run, p, .5, 'native initial-height restore to authored 0.5');
    p = restored.paramsAfter;
    await capture(run, run.key + '-initial-height-restored.png');
    const atStock = await checkDropInitial(run, p, 'restored stock before release');
    assert.ok(near(atStock.frame.dropHeightMm, 10), 'restored exact 10 mm stock height');
    const phys = dropPhysics(p);
    const live = preset.id === 'millikan-rise-contact' ? await pauseAtLiveTime(run, phys.hitTime) : null;
    let sensor = null;
    if (live) {
      const before = await frame(run), oldProbe = await param(run, 'probeFracP');
      sensor = await setProbe(run, p, .65, 'live P probe ' + oldProbe + '→0.65 during paused drop motion');
      p = sensor.paramsAfter;
      await capture(run, run.key + '-live-probe-moved.png');
      sensor = { ...sensor, restore: await setProbe(run, p, .4, 'live P probe restore to stock 0.4') };
      p = sensor.restore.paramsAfter;
      await capture(run, run.key + '-live-probe-restored.png');
      const after = await frame(run);
      eq(after.t, before.t, 'restoring live probe keeps time');
      eq(after.dropHeightMm, before.dropHeightMm, 'restoring live probe keeps actual drop height');
      eq(after.dropVyMmS, before.dropVyMmS, 'restoring live probe keeps actual drop velocity');
      eq(after.phiPV, capMetrics(p).phiPV, 'restored stock P potential');
    }
    const event = await runToContact(run, dropPhysics(p));
    const row = report.rows[run.key];
    row.status = 'PASS';
    row.finishedAt = new Date().toISOString();
    row.stockBaseline = { params: moved.paramsBefore, initial: base.frame };
    row.initialHeightDrag = moved;
    row.initialHeightRestore = restored;
    row.restoredStock = { params: p, frame: atStock.frame };
    row.liveProbe = sensor;
    row.inactiveHistoricalReference = inactiveRefs;
    row.firstContact = event;
  } catch (e) {
    const row = report.rows[run.key];
    row.status = 'FAIL'; row.finishedAt = new Date().toISOString(); row.error = String(e.stack || e);
    try { row.failureObservation = await record(run, 'raw state at failure'); } catch {}
    throw e;
  } finally {
    await run.context.close();
  }
}
async function runGap(browser, site, file, preset, html) {
  const run = await open(browser, site, file, preset, html);
  try {
    let p = await capacitorParams(run);
    assert.equal(p.switchMode, 'open-const-q');
    assert.equal(p.groundMode, 'bottom');
    eq(p.distanceMm, 40, run.key + ' current stock distance');
    eq(p.refDistanceMm, 20, run.key + ' historical reference distance');
    eq(p.sourceVoltageU0, 200, run.key + ' historical reference voltage');
    eq(p.areaRatioS, 1, run.key + ' current overlap ratio');
    eq(p.refAreaRatioS, 1, run.key + ' historical overlap ratio');
    eq(p.dielectricEr, 1, run.key + ' current dielectric');
    eq(p.refDielectricEr, 1, run.key + ' reference dielectric');
    eq(p.probeFracP, .25, run.key + ' stock live probe fraction');
    const base = await checkCap(run, p, 'reference-Q stock');
    assert.ok(near(base.frame.voltageV, 400), 'double gap gives 400 V from fixed reference Q');
    assert.ok(near(base.frame.fieldE, 10000), 'double gap retains 10 kV/m from fixed Q');
    assert.equal(base.frame.referenceChargeNC, base.metrics.referenceChargeC * 1e9);
    await capture(run, run.key + '-stock-before.png');
    await captureCanvas(run, run.key + '-stock-before-canvas.png');
    const refBefore = { d0: await param(run, 'refDistanceMm'), Uref: await param(run, 'sourceVoltageU0'),
      s0: await param(run, 'refAreaRatioS'), er0: await param(run, 'refDielectricEr') };
    await drag(run, plateWorld(40), plateWorld(36), 'native present-plate gap 40→36 mm');
    await run.page.waitForFunction(id => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      const s = e?.ownerDocument.querySelector('[data-testid="param-slider-distanceMm"]') ||
        e?.ownerDocument.querySelector('[data-testid="sf-param-distanceMm"]');
      return s && Math.abs(Number(s.value) - 36) < 1e-9;
    }, run.canvas, { timeout: 5000 });
    p = await capacitorParams(run);
    eq(p.distanceMm, 36, run.key + ' actual current d after pointer geometry');
    eq(p.refDistanceMm, 20, run.key + ' historical d₀ remains fixed, not dragged');
    eq(p.sourceVoltageU0, 200, run.key + ' historical reference U₀ remains fixed');
    eq(p.refAreaRatioS, 1, run.key + ' historical area remains fixed');
    eq(p.refDielectricEr, 1, run.key + ' historical εr remains fixed');
    const changedParams = p;
    const changed = await checkCap(run, changedParams, 'native current-gap 36 mm');
    eq(changed.frame.chargeNC, base.frame.chargeNC, run.key + ' current Q remains reference Q');
    eq(changed.frame.fieldEy, base.frame.fieldEy, run.key + ' signed E stays unchanged after d move');
    eq(changed.frame.voltageV, 360, run.key + ' U scales with current d');
    eq(changed.frame.phiPV, 90, run.key + ' moving probe readout tracks live P fraction and U');
    const refAfter = { d0: await param(run, 'refDistanceMm'), Uref: await param(run, 'sourceVoltageU0'),
      s0: await param(run, 'refAreaRatioS'), er0: await param(run, 'refDielectricEr') };
    assert.deepEqual(refAfter, refBefore, 'the direct plate manipulation never edits historical reference inputs');
    await capture(run, run.key + '-present-gap-36mm.png');
    await captureCanvas(run, run.key + '-present-gap-36mm-canvas.png');
    await drag(run, plateWorld(36), plateWorld(40), 'native current-plate gap restore 36→40 mm');
    p = await capacitorParams(run);
    eq(p.distanceMm, 40, run.key + ' current d restored');
    eq(p.refDistanceMm, 20, run.key + ' historical d₀ remains 20 after restore');
    const restored = await checkCap(run, p, 'stock gap restored');
    eq(restored.frame.chargeNC, base.frame.chargeNC, run.key + ' restored Q');
    eq(restored.frame.fieldEy, base.frame.fieldEy, run.key + ' restored field');
    eq(restored.frame.voltageV, 400, run.key + ' restored voltage');
    eq(restored.frame.phiPV, 100, run.key + ' restored probe potential');
    await capture(run, run.key + '-stock-restored.png');
    await captureCanvas(run, run.key + '-stock-restored-canvas.png');
    report.rows[run.key].status = 'PASS';
    report.rows[run.key].finishedAt = new Date().toISOString();
    report.rows[run.key].referenceGap = { historicalReferenceAvailability: { mode: 'open-const-q', editor: 'active only via authored numeric inputs', nativeReadback: refBefore }, stock: { params: refBefore, frame: base.frame },
      changedCurrentDistance: { params: changedParams, metrics: changed.metrics, frame: changed.frame, referenceReadbackAfterMove: refAfter },
      restored: { params: p, metrics: restored.metrics, frame: restored.frame } };
  } catch (e) {
    const row = report.rows[run.key];
    row.status = 'FAIL'; row.finishedAt = new Date().toISOString(); row.error = String(e.stack || e);
    try { row.failureObservation = await record(run, 'raw state at failure'); } catch {}
    throw e;
  } finally {
    await run.context.close();
  }
}
function sourceContract() {
  const paths = [
    'simulations/em-capacitor-millikan/plugin.ts',
    'simulations/em-capacitor-millikan/engine.ts',
    'simulations/em-capacitor-millikan/presets.ts',
    'simulations/em-capacitor-millikan/layout.ts'
  ];
  const src = Object.fromEntries(paths.map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
  const p = src[paths[0]], e = src[paths[1]], presetsSource = src[paths[2]];
  const handleAt = p.indexOf('getControlHandles:'), handleEnd = p.indexOf('sceneSerializer:', handleAt);
  assert.ok(handleAt >= 0 && handleEnd > handleAt, 'E02 direct-handle source contract region');
  const handles = p.slice(handleAt, handleEnd);
  const c = {
    epsilon0: e.includes('export const EPSILON_0 = 8.8541878128e-12'),
    classroomGravity: e.includes('DROP_MASS_BASE=2*ELEMENTARY_CHARGE*10000/CLASSROOM_GRAVITY'),
    historicalReferenceQ: e.includes('const referenceChargeC=referenceCapacitanceF*p.sourceVoltageU0') &&
      e.includes("const open=p.switchMode==='open-const-q'") && e.includes('const chargeC=open?referenceChargeC:capacitanceF*p.sourceVoltageU0'),
    currentGapHandleOnly: handles.includes("id:'top-plate-dist'") &&
      handles.includes('distanceMm:snapCapacitorParam(Math.abs(wp.y)*2000/DISPLAY_LENGTH_PER_M'),
    noHistoricalReferenceHandle: !handles.includes('refDistanceMm') && !handles.includes('refAreaRatioS') && !handles.includes('refDielectricEr'),
    t0DropPositionOnly: handles.includes('const initial=state.t<=1e-12&&!state.terminal') &&
      handles.includes('if(initial&&p.oilDropEnabled)') && handles.includes("id:'drop-initial-height'") &&
      handles.includes('dropStartFrac:snapCapacitorParam'),
    liveProbeOnlyChangesP: handles.includes("id:'probe-p'") &&
      handles.includes('probeFracP:snapCapacitorParam') &&
      !handles.slice(handles.indexOf("id:'probe-p'")).includes('dropStartFrac:'),
    defaultDropStart: e.includes('dropYFrac:p.dropStartFrac??.5'),
    terminalStopsAtFirstContact: e.includes("if(state.terminal)return {nextState:state,events:[],halt:true,advancedTime:0}") &&
      e.includes("id:'drop-contact-'+boundary") && e.includes("label:boundary==='bottom'?'首次触及下板 · 碰撞前停止':'首次触及上板 · 碰撞前停止'"),
    targetPresetsPresent: ['millikan-free-fall','millikan-rise-contact','capacitor-reference-double-gap'].every(id => presetsSource.includes("id:'" + id + "'"))
  };
  const fieldKeys = p.slice(p.indexOf('getParamFields:'), p.indexOf('presets:'));
  c.historicalFieldsModeGated = fieldKeys.includes("p.switchMode==='open-const-q'?['refDistanceMm','refAreaRatioS','refDielectricEr']:[]");
  for (const [key, value] of Object.entries(c)) assert.ok(value, 'E02 exact source contract failed: ' + key);
  report.sources = Object.fromEntries(paths.map(file => [file, { sha256: hash(Buffer.from(src[file])) }]));
  report.sourceContract = c;
}
async function makeFile(preset) {
  const file = path.join(sfDir, preset.id + '.html');
  const result = spawnSync(process.execPath, ['apps/singlefile-exporter/export.mjs',
    '--model', model, '--preset', preset.id, '--out', file], {
    cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024
  });
  if (result.error || result.status !== 0)
    throw new Error('offline export failed for ' + preset.id + ': ' +
      String(result.stderr || result.stdout || result.error || 'unknown').slice(-2000));
  const bytes = fs.readFileSync(file);
  return { file, bytes: bytes.length, sha256: hash(bytes) };
}
function noLeaks() {
  assert.deepEqual(report.pageErrors, []);
  assert.deepEqual(report.externalRequests, []);
  assert.deepEqual(report.failedResponses, []);
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'approved public runner must provide web dist');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(sfDir, { recursive: true });
  sourceContract();
  const webOnly = process.argv.includes('--web-only') || process.argv.includes('--only-web');
  const webDropsOnly = process.argv.includes('--web-drops-only') || process.argv.includes('--web-only-drops');
  const selectedPresets = webDropsOnly ? presets.filter(p => p.mode === 'drop') : presets;
  report.selectedPresets = selectedPresets.map(p => p.id);
  report.hostFilter = webDropsOnly
    ? 'Two Web-only drop stocks; R192 Web gap PASS and prior file PASS receipts are reused, not rerun'
    : webOnly ? 'Web only; prior disconnected-file PASS rows are reused, not rerun'
      : 'Web plus disconnected file';
  if (webDropsOnly) report.scope =
    'E02 only: millikan-free-fall and millikan-rise-contact on Web. The separately PASSed capacitor-reference-double-gap Web row and all disconnected-file rows are reused without replay.';
  const variants = (webOnly || webDropsOnly) ? [false] : [false, true];
  const htmlByPreset = {};
  if (webDropsOnly) {
    report.reusedEvidence = {
      files: {
        runId: 48064990816, artifactId: 16168489581,
        rows: presets.map(p => 'file-' + p.id),
        status: 'parent-confirmed PASS; not regenerated or rerun'
      },
      webGap: {
        runId: 48068349856, artifactId: 16170702683,
        rows: ['web-capacitor-reference-double-gap'],
        status: 'parent-confirmed PASS; not replayed'
      }
    };
  } else if (webOnly) {
    // Preserve the established flat evidence shape for the existing --web-only flag.
    report.reusedEvidence = {
      runId: 48064990816, artifactId: 16168489581,
      rows: presets.map(p => 'file-' + p.id),
      status: 'parent-confirmed PASS; not regenerated or rerun'
    };
  } else {
    for (const preset of selectedPresets) {
      const product = await makeFile(preset);
      htmlByPreset[preset.id] = product;
      report.products[preset.id] = product;
    }
  }
  const site = await startDistServer();
  const browser = await launchBrowser();
  const failures = [];
  try {
    for (const preset of selectedPresets) {
      for (const file of variants) {
        const key = (file ? 'file-' : 'web-') + preset.id;
        try {
          if (preset.mode === 'drop') await runDrop(browser, site, file, preset, htmlByPreset[preset.id]);
          else await runGap(browser, site, file, preset, htmlByPreset[preset.id]);
        } catch (e) {
          const row = report.rows[key] || { variant: file ? 'file' : 'web', preset: preset.id, mode: preset.mode };
          row.status = 'FAIL'; row.finishedAt = row.finishedAt || new Date().toISOString();
          row.error = row.error || String(e.stack || e);
          report.rows[key] = row;
          failures.push(key + ': ' + String(e.message || e));
        }
      }
    }
    try { noLeaks(); } catch (e) { failures.push('global network/page-error guard: ' + String(e.message || e)); }
    report.status = failures.length ? 'FAIL' : webDropsOnly ? 'PASS_WEB_DROPS_ONLY' : webOnly ? 'PASS_WEB_ONLY' : 'PASS';
    if (failures.length) report.errors = failures;
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
  if (failures.length) throw new Error(failures.join('\n'));
}
main().catch(e => {
  if (report.status === 'RUNNING') report.status = 'FAIL';
  report.error = String(e.stack || e);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.error(e);
  process.exitCode = 1;
});
