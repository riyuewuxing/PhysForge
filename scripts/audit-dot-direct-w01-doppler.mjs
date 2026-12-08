// Scoped, abstract classroom Doppler audit for W01; no aircraft, projectile, device,
// operational use, excluded sonic-boundary preset, or replay of the nine accepted stocks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-w01-doppler');
const FILES = path.join(OUT, 'singlefile');
const MODEL = 'wave-vibration-coupling';
const PRODUCT_BASE = 'af0d5d72cc4f1538308ef2a0df93f3ad66077ea8';
const requested = process.argv[2] ?? 'both';
if (!['both', 'web', 'offline'].includes(requested)) throw new Error('Usage: node scripts/audit-dot-direct-w01-doppler.mjs [both|web|offline]');
const hosts = requested === 'both' ? ['web', 'offline'] : [requested];
const canvasId = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const paramId = (host, key) => (host === 'web' ? 'param-slider-' : 'sf-param-') + key;
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  schema: 'physforge.dot-direct-w01-doppler.v1',
  scope: 'four named classroom Doppler stocks only; no sonic-boundary stock or operational application',
  model: MODEL, requested, hosts, productBase: PRODUCT_BASE,
  sourceCommit: process.env.GITHUB_SHA || (() => {
    try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
    catch { return 'UNKNOWN'; }
  })(),
  products: {}, rows: [], images: [], runtime: [], errors: [], status: 'RUNNING'
};
const cases = [
  { id: 'doppler-moving-source', original: { beta: .55, f: 1.8, lambda: 1, x: 2, y: 0 }, beta: .60, probe: { x: 2.1, y: .1 }, branches: 1 },
  { id: 'supersonic-mach-cone', original: { beta: 1.15, f: 2, lambda: .9, x: 2, y: 0 }, beta: 1.20, probe: { x: 2.1, y: .1 }, branches: 2 },
  { id: 'doppler-offaxis', original: { beta: .50, f: 1.5, lambda: 2, x: 1.4, y: 1.1 }, beta: .55, probe: { x: 1.5, y: 1.2 }, branches: 1 },
  { id: 'doppler-two-branches', original: { beta: 1.20, f: 1.5, lambda: 2, x: 0, y: 0 }, beta: 1.15, probe: { x: .1, y: .1 }, branches: 2 }
];
const sourcePaths = [
  'simulations/wave-vibration-coupling/plugin.ts',
  'simulations/wave-vibration-coupling/engine.ts',
  'simulations/wave-vibration-coupling/diagram.ts',
  'apps/web/src/App.tsx',
  'apps/web/src/components/SimulationStage.tsx',
  'apps/singlefile-exporter/src/SingleFileApp.tsx',
  'apps/singlefile-exporter/export.mjs'
];
function near(label, actual, expected, tol = 1e-7) {
  assert.ok(Number.isFinite(actual), label + ' must be finite, got ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tol, label + ': expected ' + expected + ' ± ' + tol + ', got ' + actual);
}
function manifest(dir) {
  const files = [];
  function walk(at) {
    for (const e of fs.readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(at, e.name);
      if (e.isDirectory()) walk(file);
      else if (e.isFile()) {
        const bytes = fs.readFileSync(file);
        files.push({ path: path.relative(dir, file).replaceAll(path.sep, '/'), bytes: bytes.length, sha256: sha(bytes) });
      }
    }
  }
  walk(dir); files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, sha256: sha(Buffer.from(JSON.stringify(files))) };
}
function sourceManifest() {
  return sourcePaths.map(file => {
    const bytes = fs.readFileSync(path.join(ROOT, file));
    return { path: file, bytes: bytes.length, sha256: sha(bytes) };
  });
}
async function exportOffline(file) {
  const r = spawnSync(process.execPath, ['apps/singlefile-exporter/export.mjs', '--model', MODEL,
    '--preset', 'doppler-moving-source', '--out', file],
  { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error('W01 single-file export failed: ' +
    String(r.stderr || r.stdout || r.error || 'unknown exporter failure').slice(-3000));
  const bytes = fs.readFileSync(file);
  return { file: path.relative(ROOT, file), bytes: bytes.length, sha256: sha(bytes) };
}
async function frame(page, host) {
  return page.getByTestId(canvasId(host)).evaluate(el => {
    const rendered = JSON.parse(el.dataset.waveRendered || 'null');
    const view = JSON.parse(el.dataset.waveView || 'null');
    if (!rendered || !view) throw new Error('Missing measured W01 waveRendered/waveView');
    const r = el.getBoundingClientRect();
    return { rendered, view, rect: { x: r.x, y: r.y, width: r.width, height: r.height }, cursor: getComputedStyle(el).cursor };
  });
}
async function shot(page, label) {
  const file = label + '.png', bytes = await page.screenshot({ path: path.join(OUT, file) });
  report.images.push({ file, bytes: bytes.length, sha256: sha(bytes) });
}
async function settle(page, host) {
  await page.waitForFunction(id => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const f = JSON.parse(el?.dataset.waveRendered || 'null');
    return f && f.mode === 'doppler' && f.t === 0;
  }, canvasId(host), { timeout: 20000 });
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(r => requestAnimationFrame(r)); });
}
async function preset(page, host, id) {
  if (host === 'offline') await page.locator('[data-preset-id="' + id + '"]').click();
  else await page.getByTestId('preset-select').selectOption(id);
  await settle(page, host);
}
function mapPoint(rect, view, p) {
  const scale = Math.min(view.width, view.height) * .24 * view.scale;
  const x = .45 * view.width + view.offsetX + p.x * scale;
  const y = .50 * view.height + view.offsetY - p.y * scale;
  return { x: rect.x + x * rect.width / view.width, y: rect.y + y * rect.height / view.height };
}
async function checkScalarAnchor(page, host) {
  const canvas = page.getByTestId(canvasId(host));
  const measured = await canvas.evaluate(el => ({
    view: JSON.parse(el.dataset.waveView || 'null'), rect: el.getBoundingClientRect().toJSON()
  }));
  assert.ok(measured.view && Number.isFinite(measured.view.scale), 'measured W01 viewport is available');
  const chip = page.getByTestId('direct-scalar-moving-source');
  await chip.waitFor({ state: 'visible' });
  const box = await chip.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'authored object-local speed control is visible');
  const target = mapPoint(measured.rect, measured.view, { x: -2, y: .62 });
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const distance = Math.hypot(center.x - target.x, center.y - target.y);
  assert.ok(distance <= 230, 'speed-ratio chip remains near the moving-source anchor: ' + JSON.stringify({ target, center, distance }));
  return { group: 'moving-source', anchorWorld: { x: -2, y: .62 }, target, box, distancePx: distance };
}
async function panelValue(page, host, key, expected) {
  await page.waitForFunction(({ id, value }) => {
    const e = document.querySelector('[data-testid="' + id + '"]');
    return e && Math.abs(Number(e.value) - value) <= 1e-6;
  }, { id: paramId(host, key), value: expected }, { timeout: 10000 });
}
async function editRatio(page, host, target, before) {
  await page.getByTestId('direct-scalar-moving-source').click();
  const input = page.getByTestId('direct-scalar-value-sourceSpeedRatio');
  await input.waitFor({ state: 'visible' });
  const range = await input.evaluate(e => ({ type: e.type, min: e.min, max: e.max, step: e.step, value: Number(e.value) }));
  near('ratio editor initial value', range.value, before.sourceSpeedRatio);
  near('ratio editor minimum', Number(range.min), 0);
  near('ratio editor maximum', Number(range.max), 1.2);
  near('ratio editor authored increment', Number(range.step), .05);
  await input.fill('1.3');
  const rejected = await input.evaluate(e => ({ value: e.value, valid: e.validity.valid }));
  assert.equal(rejected.valid, false, 'out-of-range speed ratio rejected by native input');
  const unchanged = (await frame(page, host)).rendered;
  near('rejected edit does not change product', unchanged.sourceSpeedRatio, before.sourceSpeedRatio);
  near('rejected edit leaves initial time unchanged', unchanged.t, 0);
  await shot(page, host + '-'+before.sourceSpeedRatio.toFixed(2)+'-range-rejection');
  await input.fill(String(target));
  const accepted = await input.evaluate(e => ({ value: e.value, valid: e.validity.valid }));
  assert.equal(accepted.valid, true, 'valid authored step is accepted');
  await input.press('Enter');
  await page.waitForFunction(({ id, target }) => {
    const f = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.waveRendered || 'null');
    return f && f.t === 0 && Math.abs(f.sourceSpeedRatio - target) < 1e-8;
  }, { id: canvasId(host), target }, { timeout: 12000 });
  await panelValue(page, host, 'sourceSpeedRatio', target);
  return { group: 'moving-source', key: 'sourceSpeedRatio', range, rejected, accepted, value: target };
}
async function pointerTrace(page, host) {
  await page.evaluate(id => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    if (!c) throw new Error('W01 canvas absent');
    window.__w01DopplerPointerTrace = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) c.addEventListener(type, e => {
      window.__w01DopplerPointerTrace.push({
        type, trusted: e.isTrusted, pointerType: e.pointerType, pointerId: e.pointerId,
        x: e.clientX, y: e.clientY, captured: c.hasPointerCapture(e.pointerId)
      });
    }, true);
  }, canvasId(host));
}
async function dragProbe(page, host, from, to) {
  const before = await frame(page, host);
  const a = mapPoint(before.rect, before.view, from), b = mapPoint(before.rect, before.view, to);
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    return { tag: el?.tagName || null, testId: el?.getAttribute('data-testid') || null };
  }, a);
  assert.equal(hit.testId, canvasId(host), 'native probe pointer begins on W01 canvas, not an overlay');
  await pointerTrace(page, host);
  await page.mouse.move(a.x, a.y, { steps: 2 });
  await page.waitForFunction(id => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    return c && getComputedStyle(c).cursor === 'pointer';
  }, canvasId(host), { timeout: 5000 });
  await page.mouse.down();
  try { await page.mouse.move(b.x, b.y, { steps: 10 }); await page.mouse.up(); }
  catch (e) { await page.mouse.up().catch(() => {}); throw e; }
  const x = Number(to.x.toFixed(1)), y = Number(to.y.toFixed(1));
  await panelValue(page, host, 'probeX', x);
  await panelValue(page, host, 'probeY', y);
  const f = (await frame(page, host)).rendered;
  near('pointer-edited probe x', f.probeX, x);
  near('pointer-edited probe y', f.receiverY, y);
  const trace = await page.evaluate(() => window.__w01DopplerPointerTrace || []);
  const native = trace.filter(e => e.trusted && e.pointerType === 'mouse');
  assert.ok(native.some(e => e.type === 'pointerdown'), 'trusted pointerdown recorded');
  assert.ok(native.some(e => e.type === 'pointermove'), 'trusted pointermove recorded');
  assert.ok(native.some(e => e.type === 'pointerup'), 'trusted pointerup recorded');
  return { from, to: { x, y }, hit, trustedEvents: native };
}
function rootsIndependent(f) {
  const c = f.waveSpeed, beta = f.sourceSpeedRatio, t = f.t, x = f.probeX, y = f.receiverY;
  assert.ok([c, beta, t, x, y].every(Number.isFinite), 'finite arrival-oracle inputs');
  if (!(c > 0) || !(t > 0)) return [];
  const residual = tau => c * (t - tau) - Math.hypot(x - (-2 + beta * c * tau), y);
  const roots = [], count = 4096;
  let a = 0, fa = residual(a);
  for (let i = 1; i <= count; i++) {
    const b = t * i / count, fb = residual(b);
    if (Math.abs(fa) < 1e-12) roots.push(a);
    if (fa * fb < 0) {
      let lo = a, hi = b, flo = fa;
      for (let k = 0; k < 64; k++) {
        const m = (lo + hi) / 2, fm = residual(m);
        if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; }
      }
      roots.push((lo + hi) / 2);
    }
    a = b; fa = fb;
  }
  if (Math.abs(fa) < 1e-12) roots.push(t);
  return roots.sort((a, b) => a - b).filter((v, i, all) => i === 0 || Math.abs(v - all[i - 1]) > 1e-7);
}
function checkWavefronts(f, id) {
  const c = f.waveSpeed, beta = f.sourceSpeedRatio, frequency = f.frequency;
  near(id + ' c=lambda*f', c, f.wavelength * frequency, 1e-10);
  near(id + ' u=beta*c', f.sourceSpeed, beta * c, 1e-10);
  near(id + ' source position', f.sourceX, -2 + beta * c * f.t, 1e-8);
  assert.ok(Array.isArray(f.wavefronts) && f.wavefronts.length > 0, id + ' actual wavefront circles present');
  const n = Math.floor(f.t * frequency + 32 * Number.EPSILON * Math.max(1, Math.abs(f.t * frequency)));
  const first = Math.max(0, n - 39);
  assert.equal(f.wavefronts.length, n - first + 1, id + ' exact finite integer-period wavefront count');
  near(id + ' total emitted wavefront count', f.emittedCount, n + 1, 0);
  for (let i = 0; i < f.wavefronts.length; i++) {
    const j = first + i, q = f.wavefronts[i];
    assert.ok([q.cx, q.cy, q.emittedAt].every(Number.isFinite), id + ' finite circle center and emission time');
    near(id + ' phase-zero emission j', q.emittedAt * frequency, j, 1e-8);
    near(id + ' source center at emission', q.cx, -2 + beta * c * q.emittedAt, 1e-8);
    near(id + ' source track y', q.cy, 0, 1e-10);
    const radius = c * (f.t - q.emittedAt);
    assert.ok(Number.isFinite(radius) && radius >= -1e-9, id + ' finite causal circle radius');
  }
}
function checkPhysics(f, target) {
  assert.equal(f.mode, 'doppler');
  for (const key of ['t', 'frequency', 'wavelength', 'sourceSpeedRatio', 'waveSpeed', 'sourceSpeed',
    'sourceX', 'arrivalCount', 'backFreq', 'probeSampleDefined']) {
    assert.ok(Number.isFinite(f[key]), target.id + ' finite physical readout ' + key);
  }
  assert.equal(f.probeSampleDefined, 1, target.id + ' receiver state is physically defined');
  const beta = f.sourceSpeedRatio, frequency = f.frequency;
  near(target.id + ' edited beta', beta, target.beta);
  near(target.id + ' rear-axis Doppler limit', f.backFreq, frequency / (1 + beta), 1e-8);
  if (beta < 1) {
    assert.ok(Number.isFinite(f.frontFreq), target.id + ' front-axis limit remains finite');
    near(target.id + ' front-axis Doppler limit', f.frontFreq, frequency / (1 - beta), 1e-8);
  } else {
    assert.equal(Object.hasOwn(f, 'frontFreq'), false, target.id + ' no forward periodic frequency claimed at beta>=1');
    near(target.id + ' Mach angle', f.machAngleDeg, Math.asin(1 / beta) * 180 / Math.PI, 1e-8);
  }
  checkWavefronts(f, target.id);
  const oracle = rootsIndependent(f);
  assert.equal(oracle.length, target.branches, target.id + ' independently solved retarded-time branches');
  assert.equal(f.arrivalCount, target.branches, target.id + ' rendered branch count');
  assert.ok(Array.isArray(f.retardedTimes), target.id + ' raw causal emission times present');
  const actual = f.retardedTimes.slice().sort((a, b) => a - b);
  assert.equal(actual.length, oracle.length);
  for (let i = 0; i < oracle.length; i++) {
    near(target.id + ' retarded root ' + i, actual[i], oracle[i], 2e-6);
    assert.ok(actual[i] >= -1e-8 && actual[i] <= f.t + 1e-8, target.id + ' causal retarded-time bounds');
    const distance = Math.hypot(f.probeX - (-2 + beta * f.waveSpeed * actual[i]), f.receiverY);
    near(target.id + ' independent distance= c(t-tau) ' + i, distance, f.waveSpeed * (f.t - actual[i]), 2e-6);
  }
  if (target.branches === 1) {
    const tau = oracle[0], dx = f.probeX - (-2 + beta * f.waveSpeed * tau);
    const nx = dx / Math.hypot(dx, f.receiverY);
    near(target.id + ' independently derived local frequency', f.localFrequencyHz,
      frequency / Math.abs(1 - beta * nx), 2e-6);
  } else {
    assert.equal(Object.hasOwn(f, 'localFrequencyHz'), false,
      target.id + ' multiple arrivals are not collapsed to a false single local frequency');
  }
  return {
    time: f.t, waveSpeed: f.waveSpeed, sourceSpeed: f.sourceSpeed, sourceX: f.sourceX,
    frontFreq: f.frontFreq ?? null, backFreq: f.backFreq, machAngleDeg: f.machAngleDeg ?? null,
    branchCount: oracle.length, retardedTimes: oracle, localFrequencyHz: f.localFrequencyHz ?? null,
    wavefronts: f.wavefronts.map(w => ({ cx: w.cx, cy: w.cy, emittedAt: w.emittedAt }))
  };
}
function witnessWindow(target, f) {
  const c = f.waveSpeed, beta = f.sourceSpeedRatio, x = f.probeX, y = f.receiverY;
  const firstArrival = Math.hypot(x + 2, y) / c;
  if (target.branches === 1) return { lower: firstArrival + .05, upper: firstArrival + .35, firstArrival };
  const sourceXCrossing = (x + 2) / (beta * c);
  return { lower: sourceXCrossing + .03, upper: firstArrival - .025, firstArrival, sourceXCrossing };
}
async function advanceWitness(page, host, target) {
  const button = host === 'web' ? page.getByTestId('btn-step') : page.getByRole('button', { name: '单步', exact: true });
  assert.ok(await button.isEnabled(), 'actual W01 one-step control is enabled');
  const window = witnessWindow(target, (await frame(page, host)).rendered);
  assert.ok(window.upper > window.lower, target.id + ' has a valid sample window ' + JSON.stringify(window));
  let f = (await frame(page, host)).rendered;
  for (let steps = 0; steps < 500; steps++) {
    if (f.t >= window.lower && f.t <= window.upper && f.arrivalCount === target.branches) return { frame: f, window, steps };
    if (f.t > window.upper) throw new Error(target.id + ' missed the scoped branch/time window ' +
      JSON.stringify({ t: f.t, arrivalCount: f.arrivalCount, window }));
    const oldT = f.t;
    await button.click();
    await page.waitForFunction(({ id, t }) => {
      const next = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.waveRendered || 'null');
      return next && next.t > t + 1e-10;
    }, { id: canvasId(host), t: oldT }, { timeout: 5000 });
    f = (await frame(page, host)).rendered;
  }
  throw new Error(target.id + ' did not reach its physical witness within 500 safe single steps');
}
async function reset(page, host, target) {
  const button = host === 'web' ? page.getByTestId('btn-reset') : page.getByRole('button', { name: '复位', exact: true });
  await button.click();
  await page.waitForFunction(id => {
    const f = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.waveRendered || 'null');
    return f && f.t === 0;
  }, canvasId(host), { timeout: 10000 });
  const f = (await frame(page, host)).rendered;
  near(target.id + ' reset preserves speed-ratio edit', f.sourceSpeedRatio, target.beta);
  near(target.id + ' reset preserves probe x', f.probeX, target.probe.x);
  near(target.id + ' reset preserves probe y', f.receiverY, target.probe.y);
  await page.getByTestId('direct-scalar-moving-source').waitFor({ state: 'visible' });
  return { t: f.t, beta: f.sourceSpeedRatio, probe: { x: f.probeX, y: f.receiverY } };
}
async function openCase(browser, site, host, target, html, diagnostic) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    locale: 'zh-CN', hasTouch: false, offline: host === 'offline', serviceWorkers: 'block'
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => diagnostic.pageErrors.push(String(e.message || e)));
    page.on('request', r => {
      if (/^https?:/i.test(r.url()) && (host === 'offline' || !r.url().startsWith(site.origin + '/'))) diagnostic.externalRequests.push(r.url());
    });
    page.on('response', r => { if (r.status() >= 400) diagnostic.failedResponses.push(r.status() + ' ' + r.url()); });
    if (host === 'web') {
      await page.route('**/*', route => {
        const url = route.request().url();
        if (/^https?:/i.test(url) && !url.startsWith(site.origin + '/')) return route.abort();
        return route.continue();
      });
      await page.goto(site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    } else {
      await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
    }
    await preset(page, host, target.id);
    const f = (await frame(page, host)).rendered;
    assert.equal(f.mode, 'doppler');
    assert.equal(f.t, 0);
    near(target.id + ' stock beta', f.sourceSpeedRatio, target.original.beta);
    near(target.id + ' stock frequency', f.frequency, target.original.f);
    near(target.id + ' stock wavelength', f.wavelength, target.original.lambda);
    near(target.id + ' stock probe x', f.probeX, target.original.x);
    near(target.id + ' stock probe y', f.receiverY, target.original.y);
    return { context, page, initial: f };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function runCase(browser, site, host, target, html) {
  const diagnostic = { host, preset: target.id, pageErrors: [], externalRequests: [], failedResponses: [] };
  report.runtime.push(diagnostic);
  let opened;
  try {
    opened = await openCase(browser, site, host, target, html, diagnostic);
    const { page, initial } = opened;
    const anchor = await checkScalarAnchor(page, host);
    await shot(page, host + '-' + target.id + '-before');
    const scalar = await editRatio(page, host, target.beta, initial);
    await shot(page, host + '-' + target.id + '-ratio');
    const pointer = await dragProbe(page, host, { x: initial.probeX, y: initial.receiverY }, target.probe);
    await shot(page, host + '-' + target.id + '-probe');
    const edited = (await frame(page, host)).rendered;
    near(target.id + ' final ratio', edited.sourceSpeedRatio, target.beta);
    near(target.id + ' final probe x', edited.probeX, target.probe.x);
    near(target.id + ' final probe y', edited.receiverY, target.probe.y);
    assert.equal(edited.t, 0, 'direct controls leave a truthful initial state');
    const witness = await advanceWitness(page, host, target);
    const physics = checkPhysics(witness.frame, target);
    const trigger = page.getByTestId('direct-scalar-moving-source');
    const editorHidden = !(await trigger.isVisible());
    assert.ok(editorHidden, 'initial-only source scalar is unavailable after the first real step');
    await shot(page, host + '-' + target.id + '-physical');
    const resetState = await reset(page, host, target);
    await shot(page, host + '-' + target.id + '-reset');
    assert.deepEqual(diagnostic.pageErrors, [], target.id + ' browser errors');
    assert.deepEqual(diagnostic.externalRequests, [], target.id + ' external requests');
    assert.deepEqual(diagnostic.failedResponses, [], target.id + ' failed responses');
    return {
      host, preset: target.id, status: 'PASS_SCOPED', scalar, scalarAnchor: anchor,
      probePointer: pointer, physicalWindow: witness.window, oneStepCount: witness.steps,
      physics, initialOnlyGate: editorHidden, reset: resetState
    };
  } finally { if (opened?.context) await opened.context.close(); }
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(FILES, { recursive: true });
  report.products.sourceFiles = sourceManifest();
  const dist = path.join(ROOT, 'apps/web/dist');
  if (hosts.includes('web')) {
    assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'Root runner must build public web app before audit');
    report.products.webDist = manifest(dist);
  }
  let html = path.join(FILES, 'w01-doppler-moving-source.html');
  if (hosts.includes('offline')) {
    try { report.products.offlineHtml = await exportOffline(html); }
    catch (e) { report.products.offlineExportError = String(e.stack || e); html = ''; }
  }
  let site = null, browser = null, globalError = null;
  try {
    if (hosts.includes('web')) site = await startDistServer();
    browser = await launchBrowser();
    for (const host of hosts) for (const target of cases) {
      try {
        if (host === 'offline' && !html) throw new Error('NOT_RUN: single-file export unavailable');
        report.rows.push(await runCase(browser, site, host, target, html));
      } catch (e) {
        const error = String(e?.stack || e);
        report.rows.push({ host, preset: target.id, status: error.includes('NOT_RUN:') ? 'NOT_RUN' : 'FAIL', error });
        report.errors.push({ host, preset: target.id, error });
      }
    }
  } catch (e) { globalError = String(e?.stack || e); report.errors.push({ global: true, error: globalError }); }
  finally {
    if (browser) await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
  for (const host of hosts) for (const target of cases) {
    if (!report.rows.some(row => row.host === host && row.preset === target.id)) {
      report.rows.push({ host, preset: target.id, status: 'NOT_RUN', error: globalError || 'No row was executed' });
    }
  }
  const expected = hosts.length * cases.length;
  const passed = report.rows.filter(row => row.status === 'PASS_SCOPED').length;
  const failed = report.rows.filter(row => row.status === 'FAIL').length;
  const notRun = report.rows.filter(row => row.status === 'NOT_RUN').length;
  report.counts = { expected, passed, failed, notRun };
  report.status = passed === expected && failed === 0 && notRun === 0 ? 'PASS_SCOPED' : 'INCOMPLETE';
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: report.status, counts: report.counts, rows: report.rows.map(r => ({
    host: r.host, preset: r.preset, status: r.status, error: r.error
  })) }, null, 2));
  if (report.status !== 'PASS_SCOPED') process.exitCode = 1;
}
main().catch(error => {
  report.status = 'FATAL';
  report.errors.push({ global: true, error: String(error?.stack || error) });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error(String(error?.stack || error));
  process.exitCode = 1;
});
