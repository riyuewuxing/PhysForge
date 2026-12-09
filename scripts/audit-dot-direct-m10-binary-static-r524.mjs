#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// M10 binary-lagrange-roche only: normalized classroom q/r1Ratio inputs and
// the real static L1-L5/Roche map. Never start or advance a trajectory.
const PRODUCT_BASE = '6d87808f01745bd931c906cb6ebe39badfb5df7a';
const MODEL = 'astro-orbital-mechanics';
const PRESET = 'binary-lagrange-roche';
const GROUP = 'binary-system-inputs';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const WIDTH = 1440;
const HEIGHT = 900;
const AU_METERS = 1.495978707e11;
const Q_STOCK = 0.03;
const Q_EDITED = 0.12;
const R1_STOCK = 1.0;
const R1_EDITED = 1.2;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m10-binary-static');
const LEDGER = 'docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv';
const MODEL_LEDGER = 'docs/final-parallel/direct-manipulation-dot/MODEL_DIRECT_PROGRESS.tsv';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const PINS = [
  ['simulations/astro-orbital-mechanics/engine.ts', '1f97772b7ec172775f8606f0318a27069abfd284'],
  ['simulations/astro-orbital-mechanics/presets.ts', 'ce0270ea03c9c58549261fdb96695ab4a23cb7d5'],
  ['simulations/astro-orbital-mechanics/plugin.ts', '9cd24785f5c2f01500a4f6b3cf9827fbb76a3090'],
  ['apps/web/src/components/SimulationStage.tsx', '43f77395234a3bdb571c3477398b4ff2d3c4c285'],
  ['apps/web/src/components/RightControlPanel.tsx', 'c5e93d85ab46b2ac8a8898e209e775639122d23e'],
  ['apps/web/src/components/DirectScalarControls.tsx', 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/App.tsx', '474fb402dd40d8d87cb23c1f59dbfb0173e62480'],
  ['apps/web/src/store/useClassroomStore.ts', '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', 'b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c'],
  ['apps/singlefile-exporter/export.mjs', '0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['scripts/visual-audit.mjs', 'd16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report = {
  schema: 'physforge.dot-direct.m10.binary-static.v1',
  candidateOnly: true,
  productBase: PRODUCT_BASE,
  sourceRevision: null,
  model: MODEL,
  preset: PRESET,
  scope: 'one normalized classroom binary preset: real local q and r1Ratio inputs, visible native q/scale readback, five painted Lagrange marker coordinates checked against independent Newtonian roots and exact equilateral L4/L5, static Roche layer retained at t=0; no play, step, orbit advancement, route, transfer, navigation or actual spacecraft.',
  hostScope: process.env.PF_M10_STATIC_WEB_ONLY==='1'?['web; previously proved disconnected fixture not replayed']:['web','true disconnected file:// SingleFile export'],
  reused: {
    keplerPreset: 'kepler-ellipse-second-law is already paired at run 48022372778; not repeated.',
    otherM10Rows: 'solar-escape-velocity paired at run 48028163001; not repeated.',
    ledgerAtCandidateCreation: 'This Web-only retry requires the file-side result already recorded and never launches a disconnected browser.'
  },
  pins: [],
  offlineExport: null,
  rows: [],
  images: [],
  notRun: [
    'No browser/build was executed while preparing this candidate; it is not evidence or acceptance.',
    'No play, step, or time advancement is part of the eventual browser audit.',
    'hohmann-geo-transfer, solar escape, other M10 presets, spacecraft/navigation/GEO, actual trajectories, S03, hardware, formal V4, Actions, and whole-model sign-off are outside scope.'
  ],
  startedAt: new Date().toISOString()
};

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function gitBlob(file) {
  return execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function readHeadFile(file) {
  return execFileSync('git', ['show', 'HEAD:' + file], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
  });
}
function verifySourceAndScope() {
  const rev = sourceRevision();
  report.sourceRevision = rev;
  assert.notEqual(rev, 'UNKNOWN', 'audit must be tied to a real source SHA');
  execFileSync('git', ['merge-base', '--is-ancestor', PRODUCT_BASE, 'HEAD'], { cwd: ROOT });
  for (const [file, expected] of PINS) {
    const actual = gitBlob(file);
    report.pins.push({ file, expected, actual, pass: actual === expected });
    assert.equal(actual, expected, 'M10 browser harness source pin mismatch: ' + file);
  }
  const rows = readHeadFile(LEDGER).split(/\r?\n/);
  const row = rows.find(line => line.startsWith(MODEL + '\t' + PRESET + '\t'));
  assert.ok(row, 'binary preset is missing from the current direct-specialty ledger');
  assert.ok(row.includes(process.env.PF_M10_STATIC_WEB_ONLY==='1'?'\tNOT_RUN\tSCOPED_PASS\t':'\tNOT_RUN\tNOT_RUN\t'),
    'this exact binary preset is no longer unpaired; stop rather than duplicate evidence: ' + row);
  const m10 = readHeadFile(MODEL_LEDGER).split(/\r?\n/).find(line => line.startsWith(MODEL + '\t'));
  assert.ok(m10 && m10.endsWith('\tOPEN'), 'M10 is no longer OPEN; stop and reconcile current ledger');
  report.ledgerGuard = { presetRow: row, m10ModelRow: m10, result: 'still open; no status changed' };
}
function close(label, actual, expected, tolerance) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function selectorForParam(host, key) {
  return host === 'web'
    ? '[data-testid="param-slider-' + key + '"]'
    : '[data-testid="sf-param-' + key + '"]';
}
async function readParam(page, host, key) {
  const locator = page.locator(selectorForParam(host, key));
  assert.equal(await locator.count(), 1, host + ' missing native parameter ' + key);
  return locator.evaluate(el => Number(el.value));
}
async function waitParam(page, host, key, expected) {
  await page.waitForFunction(({ selector, expected }) => {
    const el = document.querySelector(selector);
    return el && Number.isFinite(Number(el.value)) && Math.abs(Number(el.value) - expected) < 1e-8;
  }, { selector: selectorForParam(host, key), expected }, { timeout: 15000 });
}
async function readWebSnapshot(page) {
  return page.getByTestId(WEB_CANVAS).evaluate(el => ({
    rendered: el.dataset.m10Rendered ? JSON.parse(el.dataset.m10Rendered) : null,
    binaryView: el.dataset.m10BinaryView ? JSON.parse(el.dataset.m10BinaryView) : null
  }));
}
async function waitWebSnapshot(page) {
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="' + 'simulation-canvas' + '"]');
    const d = c && c.dataset.m10Rendered ? JSON.parse(c.dataset.m10Rendered) : null;
    return d && d.mode === 'binary-lagrange' && d.tNorm === 0;
  }, null, { timeout: 15000 });
}
async function installPaintTrace(page) {
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const originalArc = proto.arc;
    const originalText = proto.fillText;
    window.__pfM10StaticTrace = { arcs: [], labels: [] };
    const isM10Canvas = canvas => canvas &&
      (canvas.dataset.testid === 'simulation-canvas' || canvas.dataset.testid === 'sf-canvas');
    const readNumber = (host, key) => {
      const selectors = host === 'web'
        ? ['[data-testid="param-slider-' + key + '"]', '#param-' + key]
        : ['[data-testid="sf-param-' + key + '"]', '#sf-param-' + key];
      for (const selector of selectors) {
        const el = document.querySelector(selector);
        if (el && Number.isFinite(Number(el.value))) return Number(el.value);
      }
      return null;
    };
    const push = (arr, item) => {
      arr.push(item);
      if (arr.length > 12000) arr.splice(0, arr.length - 8000);
    };
    proto.arc = function(x, y, r, ...rest) {
      const canvas = this.canvas;
      if (isM10Canvas(canvas)) {
        const host = canvas.dataset.testid === 'sf-canvas' ? 'file' : 'web';
        push(window.__pfM10StaticTrace.arcs, {
          canvasId: canvas.dataset.testid, host, x: Number(x), y: Number(y), r: Number(r),
          q: readNumber(host, 'massRatioQ'), r1Ratio: readNumber(host, 'r1Ratio')
        });
      }
      return Reflect.apply(originalArc, this, [x, y, r, ...rest]);
    };
    proto.fillText = function(text, x, y, ...rest) {
      const canvas = this.canvas;
      const value = String(text);
      if (isM10Canvas(canvas) && /^L[1-5]$/.test(value)) {
        const host = canvas.dataset.testid === 'sf-canvas' ? 'file' : 'web';
        push(window.__pfM10StaticTrace.labels, {
          canvasId: canvas.dataset.testid, host, id: value, x: Number(x), y: Number(y),
          q: readNumber(host, 'massRatioQ'), r1Ratio: readNumber(host, 'r1Ratio')
        });
      }
      return Reflect.apply(originalText, this, [text, x, y, ...rest]);
    };
  });
}
function sameNumber(a, b, tol = 1e-5) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
}
function recoverPaintedGeometry(trace, host, q, r1Ratio) {
  const canvasId = host === 'web' ? WEB_CANVAS : FILE_CANVAS;
  const arcs = trace.arcs.filter(item =>
    item.canvasId === canvasId && sameNumber(item.q, q) && sameNumber(item.r1Ratio, r1Ratio));
  let found = null;
  for (let i = 0; i + 9 < arcs.length; i++) {
    const first = arcs.slice(i, i + 5);
    const r = first[0].r;
    if (!(r > 1.5 && r < 10) || first.some(item => Math.abs(item.r - r) > 1e-7)) continue;
    const after = arcs.slice(i + 5, i + 24);
    const primary1 = after.find(item => Math.abs(item.r / r - 4) < 0.18);
    const primary2 = after.find(item => Math.abs(item.r / r - 2) < 0.12);
    if (!primary1 || !primary2 || !(primary1.x < primary2.x) ||
        primary2.x - primary1.x < 20 * r || Math.abs(primary1.y - primary2.y) > 2 * r) continue;
    found = {
      q, r1Ratio, lMarkerRadiusPx: r,
      lagrangePixels: first.map(item => ({ x: item.x, y: item.y })),
      primaryPixels: [{ x: primary1.x, y: primary1.y }, { x: primary2.x, y: primary2.y }],
      primaryPixelSeparation: primary2.x - primary1.x,
      observedArcs: arcs.length
    };
  }
  assert.ok(found, 'could not identify the real five equal-radius L1-L5 marker arcs plus the two actual painted primary centers for ' + host + ' q=' + q + ': ' + JSON.stringify(arcs.slice(-18)));
  const [p1, p2] = found.primaryPixels;
  const separation = p2.x - p1.x;
  found.normalizedLagrange = found.lagrangePixels.map(p => ({
    x: -q + (p.x - p1.x) / separation,
    y: -(p.y - p1.y) / separation
  }));
  const labelIds = new Set(trace.labels.filter(item =>
    item.canvasId === canvasId && sameNumber(item.q, q) && sameNumber(item.r1Ratio, r1Ratio)
  ).map(item => item.id));
  found.visiblePaintedLabels = ['L1', 'L2', 'L3', 'L4', 'L5'].filter(id => labelIds.has(id));
  assert.deepEqual(found.visiblePaintedLabels, ['L1', 'L2', 'L3', 'L4', 'L5'],
    host + ' real canvas did not paint all five L labels for q=' + q);
  return found;
}
function independentLagrangePoints(q) {
  // Independent point-mass force balance in the normalized rotating frame.
  // The selected roots are >=0.02 from either center; the model's 0.001 core
  // regularization therefore does not alter any of these expected roots.
  const derivative = x => x
    - (1 - q) * (x + q) / Math.pow(Math.abs(x + q), 3)
    - q * (x - (1 - q)) / Math.pow(Math.abs(x - (1 - q)), 3);
  const root = (a, b, name) => {
    let lo = a, hi = b, flo = derivative(lo), fhi = derivative(hi);
    assert.ok(Number.isFinite(flo) && Number.isFinite(fhi) && flo * fhi < 0,
      'independent ' + name + ' bracket is not sign-changing: ' + JSON.stringify({ q, a, b, flo, fhi }));
    for (let i = 0; i < 180; i++) {
      const mid = (lo + hi) / 2, fm = derivative(mid);
      if (flo * fm <= 0) { hi = mid; fhi = fm; }
      else { lo = mid; flo = fm; }
    }
    return (lo + hi) / 2;
  };
  return [
    { id: 'L1', x: root(-q + 0.02, 1 - q - 0.02, 'L1'), y: 0 },
    { id: 'L2', x: root(1 - q + 0.02, 2.5, 'L2'), y: 0 },
    { id: 'L3', x: root(-2.5, -q - 0.02, 'L3'), y: 0 },
    { id: 'L4', x: 0.5 - q, y: Math.sqrt(3) / 2 },
    { id: 'L5', x: 0.5 - q, y: -Math.sqrt(3) / 2 }
  ];
}
function verifyGeometry(found, q, host) {
  const expected = independentLagrangePoints(q);
  const actual = found.normalizedLagrange.map((point, index) => ({
    id: expected[index].id, x: point.x, y: point.y
  }));
  for (let i = 0; i < expected.length; i++) {
    close(host + ' ' + expected[i].id + ' normalized x', actual[i].x, expected[i].x, 0.012);
    close(host + ' ' + expected[i].id + ' normalized y', actual[i].y, expected[i].y, 0.012);
  }
  assert.ok(actual[0].x > -q && actual[0].x < 1 - q, host + ' L1 must lie between normalized primary centers');
  assert.ok(actual[1].x > 1 - q && actual[2].x < -q,
    host + ' L2/L3 must lie outside opposite primary centers');
  found.expectedLagrange = expected;
  found.actualNormalizedLagrange = actual;
  return found;
}
async function waitPaintFor(page, host, q, r1Ratio) {
  const canvasId = host === 'web' ? WEB_CANVAS : FILE_CANVAS;
  await page.waitForFunction(({ canvasId, q, r1Ratio }) => {
    const trace = window.__pfM10StaticTrace;
    if (!trace) return false;
    const arcs = trace.arcs.filter(item => item.canvasId === canvasId &&
      Number.isFinite(item.q) && Math.abs(item.q - q) < 1e-5 &&
      Number.isFinite(item.r1Ratio) && Math.abs(item.r1Ratio - r1Ratio) < 1e-5);
    return arcs.length >= 10;
  }, { canvasId, q, r1Ratio }, { timeout: 20000 });
  const trace = await page.evaluate(() => window.__pfM10StaticTrace);
  return verifyGeometry(recoverPaintedGeometry(trace, host, q, r1Ratio), q, host);
}
async function capture(page, host, name, report) {
  const canvas = page.getByTestId(host === 'web' ? WEB_CANVAS : FILE_CANVAS);
  const bytes = await canvas.screenshot({ animations: 'disabled' });
  const file = name + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  const entry = { host, file, sha256: hash(bytes), bytes: bytes.length };
  report.images.push(entry);
  return entry;
}
async function watchPage(page, host, origin, errors, network) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/i.test(request.url())) return;
    if (host === 'file' || new URL(request.url()).origin !== origin)
      network.push(request.url());
  });
}
async function editLocal(page, host, key, value, limits) {
  const groupButton = page.getByTestId('direct-scalar-' + GROUP);
  await groupButton.waitFor({ state: 'visible', timeout: 10000 });
  if ((await groupButton.getAttribute('aria-expanded')) !== 'true') await groupButton.click();
  const input = page.getByTestId('direct-scalar-value-' + key);
  await input.waitFor({ state: 'visible', timeout: 10000 });
  const before = await input.evaluate(el => ({
    value: Number(el.value), min: Number(el.min), max: Number(el.max),
    step: Number(el.step), valid: el.checkValidity(), type: el.type
  }));
  assert.equal(before.type, 'number', host + ' ' + key + ' local control must be a native numeric input');
  assert.equal(before.min, limits.min, host + ' ' + key + ' min changed');
  assert.equal(before.max, limits.max, host + ' ' + key + ' max changed');
  assert.equal(before.step, limits.step, host + ' ' + key + ' step changed');
  await input.fill(String(value));
  const nativeValidity = await input.evaluate(el => ({
    value: Number(el.value), min: Number(el.min), max: Number(el.max),
    step: Number(el.step), valid: el.checkValidity(), stepMismatch: el.validity.stepMismatch
  }));
  assert.ok(nativeValidity.valid && !nativeValidity.stepMismatch,
    host + ' ' + key + ' entered value is outside native range/step: ' + JSON.stringify(nativeValidity));
  close(host + ' local ' + key + ' entered value', nativeValidity.value, value, 1e-9);
  const form = input.locator('xpath=ancestor::form');
  await form.getByRole('button', { name: '应用' }).click();
  await waitParam(page, host, key, value);
  return { before, nativeValidity, applied: value, visibleGroup: true };
}
async function auditHost(page, host, origin, report) {
  const row = {
    host,
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
    status: 'HOLD',
    scope: 'binary-lagrange-roche normalized classroom q and AU scale only; no playback/time advance'
  };
  const errors = [], network = [];
  watchPage(page, host, origin, errors, network);
  try {
    if (host === 'web') {
      await selectPreset(page, PRESET, true);
      assert.equal(await page.getByTestId('preset-select').inputValue(), PRESET,
        'web page did not retain the exact binary-lagrange-roche authored stock');
      await waitWebSnapshot(page);
    }
    const canvasId = host === 'web' ? WEB_CANVAS : FILE_CANVAS;
    await page.getByTestId(canvasId).waitFor({ state: 'visible', timeout: 15000 });
    const scaleSelect = host === 'web' ? page.locator('select#param-scaleRegime') : page.locator('select[data-testid="sf-param-scaleRegime"]');
    assert.equal(await scaleSelect.count(), 1, host + ' must expose the authored regime in a native enum selector');
    const scale = await scaleSelect.inputValue();
    assert.equal(scale, 'solar-au', host + ' selected stock must remain the normalized solar-AU scale');
    close(host + ' authored q', await readParam(page, host, 'massRatioQ'), Q_STOCK, 1e-8);
    close(host + ' authored r1Ratio', await readParam(page, host, 'r1Ratio'), R1_STOCK, 1e-8);
    await waitPaintFor(page, host, Q_STOCK, R1_STOCK);
    if (host === 'web') {
      const initial = await readWebSnapshot(page);
      assert.ok(initial.rendered && initial.rendered.mode === 'binary-lagrange',
        'Web M10 canvas is missing its actual rendered-state readback');
      close('Web initial normalized time', initial.rendered.tNorm, 0, 1e-12);
      assert.equal(initial.rendered.historyCount, 1, 'binary preset should be untouched at its authored t=0 state');
      close('Web initial AU dimensional scale', initial.rendered.binaryReferenceLengthM, AU_METERS, 1e-2);
      row.webInitialReadback = initial;
    }
    row.authoredStaticGeometry = await waitPaintFor(page, host, Q_STOCK, R1_STOCK);
    await capture(page, host, 'M10_binary_' + host + '_q003_initial', report);
    const local = page.getByTestId('direct-scalar-' + GROUP);
    await local.click();
    const localScaleRegime = await page.getByTestId('direct-scalar-value-scaleRegime').inputValue();
    assert.equal(localScaleRegime, 'solar-au', host + ' local editor changed the authored abstract scale regime');
    const qChange = await editLocal(page, host, 'massRatioQ', Q_EDITED, { min: 0.01, max: 0.4, step: 0.01 });
    close(host + ' right-panel/native q', await readParam(page, host, 'massRatioQ'), Q_EDITED, 1e-8);
    const qGeometry = await waitPaintFor(page, host, Q_EDITED, R1_STOCK);
    if (host === 'web') {
      const afterQ = await readWebSnapshot(page);
      close('Web post-q normalized time', afterQ.rendered.tNorm, 0, 1e-12);
      assert.equal(afterQ.rendered.historyCount, 1, 'q edit must not advance the authored state');
      close('Web post-q AU dimensional scale', afterQ.rendered.binaryReferenceLengthM, AU_METERS, 1e-2);
      row.webAfterQReadback = afterQ;
    }
    row.qNativeEdit = qChange;
    row.qEditedGeometry = qGeometry;
    await capture(page, host, 'M10_binary_' + host + '_q012_edited', report);
    const r1Change = await editLocal(page, host, 'r1Ratio', R1_EDITED, { min: 0.5, max: 2, step: 0.1 });
    close(host + ' right-panel/native r1Ratio', await readParam(page, host, 'r1Ratio'), R1_EDITED, 1e-8);
    const scaleGeometry = await waitPaintFor(page, host, Q_EDITED, R1_EDITED);
    for (let i = 0; i < qGeometry.normalizedLagrange.length; i++) {
      close(host + ' normalized L-point invariance under SI-scale edit L' + (i + 1),
        scaleGeometry.normalizedLagrange[i].x, qGeometry.normalizedLagrange[i].x, 0.002);
      close(host + ' normalized L-point y invariance under SI-scale edit L' + (i + 1),
        scaleGeometry.normalizedLagrange[i].y, qGeometry.normalizedLagrange[i].y, 0.002);
    }
    if (host === 'web') {
      const afterScale = await readWebSnapshot(page);
      close('Web post-scale normalized time', afterScale.rendered.tNorm, 0, 1e-12);
      assert.equal(afterScale.rendered.historyCount, 1, 'scale edit must not advance the authored state');
      close('Web independent SI length conversion at 1.2 AU', afterScale.rendered.binaryReferenceLengthM,
        R1_EDITED * AU_METERS, 1e-2);
      row.webAfterScaleReadback = afterScale;
    }
    row.scaleNativeEdit = r1Change;
    row.scaleGeometryInvariant = scaleGeometry;
    row.noPlayback = true;
    row.browserErrors = errors;
    row.network = network;
    assert.deepEqual(errors, [], host + ' browser emitted errors: ' + JSON.stringify(errors));
    assert.deepEqual(network, [], host + ' accessed unexpected network: ' + JSON.stringify(network));
    await capture(page, host, 'M10_binary_' + host + '_q012_r12_static', report);
    row.status = 'PASS_SCOPED_STATIC_BINARY_Q_SCALE_AND_L1_L5_ORACLE';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    row.network = network;
    try { row.failureImage = await capture(page, host, 'M10_binary_' + host + '_HOLD', report); } catch {}
  }
  report.rows.push(row);
}
async function openWeb(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await installPaintTrace(page);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(modelId =>
    document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId,
  MODEL, { timeout: 20000 });
  return { context, page };
}
async function openFile(browser) {
  const html = path.join(OUT, PRESET + '.html');
  let stdout = '';
  try {
    stdout = execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', PRESET, '--out', html
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  } catch (error) {
    report.offlineExport = { status: 'BUILD_HOLD', error: String(error?.stderr || error?.stack || error) };
    return null;
  }
  assert.ok(fs.existsSync(html), 'SingleFile exporter exited without the M10 binary stock HTML');
  const bytes = fs.readFileSync(html);
  report.offlineExport = {
    status: 'BUILT', file: path.relative(ROOT, html), bytes: bytes.length,
    sha256: hash(bytes), stdoutTail: stdout.trim().slice(-1200)
  };
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await installPaintTrace(page);
  await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByTestId(FILE_CANVAS).waitFor({ state: 'visible', timeout: 20000 });
  return { context, page };
}
async function auditWeb(browser, report) {
  const serverInfo = await startDistServer();
  report.webOrigin = serverInfo.origin;
  const opened = await openWeb(browser, serverInfo.origin);
  try { await auditHost(opened.page, 'web', serverInfo.origin, report); }
  finally {
    await opened.context.close();
    await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
  }
}
async function auditFile(browser, report) {
  const opened = await openFile(browser);
  if (!opened) {
    report.rows.push({ host: 'file', status: 'HOLD', scope: 'disconnected file:// SingleFile only',
      error: report.offlineExport?.error || 'offline exporter did not start' });
    return;
  }
  try { await auditHost(opened.page, 'file', null, report); }
  finally { await opened.context.close(); }
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  verifySourceAndScope();
  let browser = null;
  try {
    browser = await launchBrowser();
    await auditWeb(browser, report);
    if(process.env.PF_M10_STATIC_WEB_ONLY!=='1')await auditFile(browser, report);
  } finally {
    if (browser) await browser.close();
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if (holds.length) {
    console.error('DOT_DIRECT_M10_BINARY_STATIC: HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else {
    console.log('DOT_DIRECT_M10_BINARY_STATIC: PASS_SCOPED_ONLY_NO_WHOLE_MODEL_SIGNOFF');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
