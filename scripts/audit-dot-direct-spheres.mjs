import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Safe M09 classroom sphere-only acceptance. The only selected presets are
// oblique-equal-mass-elastic and elastic-1d-heavy-hits-light. Do not add or
// exercise any detached/non-sphere mode here. This script runs no GitHub Actions.
const SOURCE_BASE = '3829555783519696d2326f5c852f8cf048276520';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.resolve(ROOT, process.env.PHYSFORGE_AUDIT_OUT || 'artifacts/dot-direct-spheres');
const SAFE = {
  oblique: {
    id: 'm09-2d-oblique-elastic',
    preset: 'oblique-equal-mass-elastic',
    mode: 'collision-2d-oblique',
    masses: [2, 2],
    radii: [0.3, 0.3],
    v10: 4,
    b: 0.36,
    e: 1
  },
  oneD: {
    id: 'm09-1d-heavy-light',
    preset: 'elastic-1d-heavy-hits-light',
    mode: 'collision-1d',
    masses: [4, 1],
    radii: [0.35, 0.25],
    v10: 3,
    v20: 0,
    b: 0,
    e: 1
  }
};

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'UNKNOWN';
  }
}
function close(name, actual, expected, tolerance = 1e-7) {
  assert.ok(Number.isFinite(actual), name + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    name + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function finiteWorldPoint(snapshot, world) {
  const v = snapshot.viewport;
  const r = snapshot.rect;
  assert.ok(v && Number.isFinite(v.scale) && v.scale > 0, 'missing finite collision viewport');
  assert.ok(r && r.width > 0 && r.height > 0, 'collision canvas has no browser rectangle');
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    'mapped control lies outside the actual model canvas: ' + JSON.stringify(point));
  return point;
}
function canvasSelector(testId) {
  return '[data-testid="' + testId + '"]';
}
async function readCanvas(locator) {
  return locator.evaluate(el => ({
    rendered: el.dataset.collisionRendered ? JSON.parse(el.dataset.collisionRendered) : null,
    viewport: el.dataset.collisionViewport ? JSON.parse(el.dataset.collisionViewport) : null,
    rect: el.getBoundingClientRect().toJSON()
  }));
}
async function waitCanvas(page, testId, mode, initial = false) {
  await page.waitForFunction(({ id, expectedMode, atInitial }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const data = JSON.parse(canvas?.dataset.collisionRendered || 'null');
    return data && data.mode === expectedMode && (!atInitial || data.t === 0);
  }, { id: testId, expectedMode: mode, atInitial: initial }, { timeout: 20000 });
}
async function waitParam(page, key, expected) {
  // The inspector may be collapsed. Read the attached DOM input value without
  // requiring it to be visible or scrolling it into view.
  await page.waitForFunction(({ name, value }) => {
    const input = document.querySelector('[data-testid="param-slider-' + name + '"]');
    return input && Math.abs(Number(input.value) - value) < 1e-6;
  }, { name: key, value: expected }, { timeout: 10000 });
}
async function screenshot(page, target, name, report) {
  const file = target + '-' + name + '.png';
  const bytes = await page.screenshot({ path: path.join(OUTPUT, file), animations: 'disabled' });
  report.images.push({ target, file, sha256: createHash('sha256').update(bytes).digest('hex') });
}
function watchPage(page, kind, webOrigin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    const origin = new URL(request.url()).origin;
    if (kind === 'file' || origin !== webOrigin) errors.push('unexpected network request: ' + request.url());
  });
}
async function dragWorld(page, canvasTestId, start, finish) {
  const canvas = page.getByTestId(canvasTestId);
  const before = await readCanvas(canvas);
  const from = finiteWorldPoint(before, start);
  const to = finiteWorldPoint(before, finish);
  const hit = await page.evaluate(({ x, y }) =>
    document.elementFromPoint(x, y)?.getAttribute('data-testid') || null, from);
  assert.equal(hit, canvasTestId, 'direct control start point is covered by an overlay');
  await page.mouse.move(from.x, from.y);
  await page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return canvas && getComputedStyle(canvas).cursor === 'pointer';
  }, canvasTestId, { timeout: 5000 });
  await page.mouse.down();
  try {
    await page.mouse.move(to.x, to.y, { steps: 12 });
  } finally {
    await page.mouse.up();
  }
  return { from, to, canvasRect: before.rect };
}
async function runToCollision(page, canvasTestId, buttonTestId) {
  await page.getByTestId(buttonTestId).click();
  await page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return JSON.parse(canvas?.dataset.collisionRendered || 'null')?.collided === 1;
  }, canvasTestId, { timeout: 15000 });
  await page.getByTestId(buttonTestId).click();
  await page.waitForTimeout(140);
  return readCanvas(page.getByTestId(canvasTestId));
}
function expectedOblique(v10, b, e) {
  const [m1, m2] = [2, 2], [r1, r2] = [0.3, 0.3];
  const sumR = r1 + r2;
  const chordX = Math.sqrt((sumR - b) * (sumR + b));
  const nx = chordX / sumR, ny = -b / sumR;
  const reducedMass = m1 * m2 / (m1 + m2);
  const normalBefore = v10 * nx;
  const impulse = (1 + e) * reducedMass * normalBefore;
  const after1 = { x: v10 - impulse * nx / m1, y: -impulse * ny / m1 };
  const after2 = { x: impulse * nx / m2, y: impulse * ny / m2 };
  const kinetic = 0.5 * m1 * (after1.x ** 2 + after1.y ** 2)
    + 0.5 * m2 * (after2.x ** 2 + after2.y ** 2);
  const initialKinetic = 0.5 * m1 * v10 * v10;
  const heat = 0.5 * reducedMass * (1 - e * e) * normalBefore * normalBefore;
  return {
    impactTime: (2.6 - chordX) / v10, normalBefore, normalAfter: -e * normalBefore, impulse,
    after1, after2, px: m1 * v10, py: 0, kinetic, initialKinetic, heat,
    vDotProduct: after1.x * after2.x + after1.y * after2.y
  };
}
function expectedOneD(e) {
  const m1 = 4, m2 = 1, v10 = 3, v20 = 0, reducedMass = m1 * m2 / (m1 + m2);
  const normalBefore = v10 - v20;
  const impulse = (1 + e) * reducedMass * normalBefore;
  const after1 = v10 - impulse / m1, after2 = v20 + impulse / m2;
  const kinetic = 0.5 * m1 * after1 * after1 + 0.5 * m2 * after2 * after2;
  const initialKinetic = 0.5 * m1 * v10 * v10;
  const heat = 0.5 * reducedMass * (1 - e * e) * normalBefore * normalBefore;
  return {
    impactTime: (2.6 - 0.6) / (v10 - v20), normalBefore, normalAfter: -e * normalBefore,
    impulse, after1, after2, px: m1 * v10 + m2 * v20, py: 0,
    kinetic, initialKinetic, heat
  };
}
function assertObliqueImpact(data, oracle) {
  assert.equal(data.mode, 'collision-2d-oblique');
  assert.equal(data.collided, 1);
  close('2D impact time (s)', data.impactTime, oracle.impactTime, 2e-9);
  close('2D normal impulse (N s)', data.normalImpulse, oracle.impulse, 2e-8);
  close('2D normal incoming speed (m/s)', data.normalBefore, oracle.normalBefore, 2e-8);
  close('2D normal outgoing speed (m/s)', data.normalAfter, oracle.normalAfter, 2e-8);
  close('2D v1x after (m/s)', data.vx1, oracle.after1.x, 2e-8);
  close('2D v1y after (m/s)', data.vy1, oracle.after1.y, 2e-8);
  close('2D v2x after (m/s)', data.vx2, oracle.after2.x, 2e-8);
  close('2D v2y after (m/s)', data.vy2, oracle.after2.y, 2e-8);
  close('2D total px (kg m/s)', data.px, oracle.px, 2e-8);
  close('2D total py (kg m/s)', data.py, oracle.py, 2e-8);
  close('2D kinetic energy (J)', data.ek, oracle.kinetic, 2e-8);
  close('2D heat loss Q (J)', data.heatLostJ, oracle.heat, 2e-8);
  close('2D energy residual (J)', data.energyResidual, 0, 2e-8);
  close('2D momentum residual (kg m/s)', data.momentumResidual, 0, 2e-8);
  assert.ok(data.gap >= -1e-9, '2D post-impact sphere penetration');
  if (Math.abs(oracle.vDotProduct) < 1e-7) close('2D post-impact velocity dot product', data.vDotProduct, 0, 2e-7);
}
function assertOneDImpact(data, oracle) {
  assert.equal(data.mode, 'collision-1d');
  assert.equal(data.collided, 1);
  close('1D impact time (s)', data.impactTime, oracle.impactTime, 2e-9);
  close('1D normal impulse (N s)', data.normalImpulse, oracle.impulse, 2e-8);
  close('1D normal incoming speed (m/s)', data.normalBefore, oracle.normalBefore, 2e-8);
  close('1D normal outgoing speed (m/s)', data.normalAfter, oracle.normalAfter, 2e-8);
  close('1D v1 after (m/s)', data.vx1, oracle.after1, 2e-8);
  close('1D v2 after (m/s)', data.vx2, oracle.after2, 2e-8);
  close('1D transverse speeds', data.vy1, 0, 1e-10);
  close('1D transverse speeds 2', data.vy2, 0, 1e-10);
  close('1D total px (kg m/s)', data.px, oracle.px, 2e-8);
  close('1D total py (kg m/s)', data.py, oracle.py, 1e-10);
  close('1D kinetic energy (J)', data.ek, oracle.kinetic, 2e-8);
  close('1D heat loss Q (J)', data.heatLostJ, oracle.heat, 2e-8);
  close('1D K+Q-K0 (J)', data.energyResidual, 0, 2e-8);
  close('1D momentum residual (kg m/s)', data.momentumResidual, 0, 2e-8);
  assert.ok(data.gap >= -1e-9, '1D post-impact sphere penetration');
}
function m09OneDRail(state) {
  const cmx = (4 * state.x1 + state.x2) / 5;
  const cmy = (4 * state.y1 + state.y2) / 5;
  const maxX = Math.max(state.x1 + 0.35, state.x2 + 0.25, cmx) + 0.52;
  const maxY = Math.max(state.y1 + 0.35, state.y2 + 0.25, cmy) + 0.68;
  const x = maxX - 0.8, y = maxY - 0.24;
  return { start: { x, y }, initialTip: { x: x + 0.8, y }, halfRestitutionTip: { x: x + 0.4, y } };
}
function exportStandalone(preset, name, report) {
  const output = path.join(OUTPUT, 'standalone', name + '.html');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  try {
    const stdout = execFileSync('pnpm', [
      '--filter', '@physforge/singlefile-exporter', 'run', 'export',
      '--model=mech-collision-recoil', '--preset=' + preset, '--out=' + output
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    if (!fs.existsSync(output)) throw new Error('singlefile exporter returned without the requested HTML output');
    const bytes = fs.readFileSync(output);
    const row = {
      preset, path: path.relative(ROOT, output),
      bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
      stdout: stdout.trim().slice(-1200), status: 'BUILT'
    };
    report.fileExports.push(row);
    return { url: pathToFileURL(output).href, row };
  } catch (error) {
    const row = { preset, path: path.relative(ROOT, output), status: 'BUILD_HOLD',
      error: String(error?.stderr || error?.stack || error).slice(0, 5000) };
    report.fileExports.push(row);
    return null;
  }
}
async function webPage(browser, origin, report, id) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'web', origin, errors);
  await page.goto(origin + '/PhysForge/?model=mech-collision-recoil', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'mech-collision-recoil',
    null, { timeout: 20000 });
  return { context, page, errors, row: { id, transport: 'web', status: 'HOLD' } };
}
async function auditWebOblique(browser, origin, report) {
  const session = await webPage(browser, origin, report, SAFE.oblique.id);
  const { context, page, errors, row } = session;
  try {
    await page.getByTestId('preset-select').selectOption(SAFE.oblique.preset);
    await waitCanvas(page, 'simulation-canvas', SAFE.oblique.mode, true);
    const canvas = page.getByTestId('simulation-canvas');
    const initial = await readCanvas(canvas);
    close('2D stock input speed', initial.rendered.v10, 4);
    close('2D stock impact offset', initial.rendered.impactParamB, 0.36);
    close('2D initial momentum px', initial.rendered.px, 8);
    close('2D initial momentum py', initial.rendered.py, 0);
    close('2D initial kinetic energy', initial.rendered.ek, 16);
    await screenshot(page, 'web', 'm09-2d-before', report);

    const vectorStart = { x: initial.rendered.x1, y: initial.rendered.y1 - 0.3 - 0.45 };
    const vectorFrom = { x: vectorStart.x + initial.rendered.v10 * 0.08, y: vectorStart.y };
    const vectorTo = { x: vectorStart.x + 6.5 * 0.08, y: vectorStart.y };
    row.vectorPointer = await dragWorld(page, 'simulation-canvas', vectorFrom, vectorTo);
    await waitParam(page, 'v10', 6.5);
    let current = await readCanvas(canvas);
    close('2D vector inverse sets v10', current.rendered.v10, 6.5);
    close('2D input-only momentum px after vector drag', current.rendered.px, 13);
    close('2D input-only kinetic energy after vector drag', current.rendered.ek, 42.25);
    close('2D vector drag preserves b', current.rendered.impactParamB, 0.36);

    row.rimPointer = await dragWorld(page, 'simulation-canvas',
      { x: current.rendered.x1, y: current.rendered.y1 },
      { x: current.rendered.x1, y: 0.52 });
    await waitParam(page, 'impactParamB', 0.52);
    current = await readCanvas(canvas);
    close('2D actual sphere-center inverse sets b', current.rendered.impactParamB, 0.52);
    close('2D initial center y follows b (m)', current.rendered.y1, 0.52);
    close('2D pre-impact total momentum px', current.rendered.px, 13);
    close('2D pre-impact kinetic energy (J)', current.rendered.ek, 42.25);
    const oracle = expectedOblique(6.5, 0.52, 1);
    row.oracle = oracle;
    await screenshot(page, 'web', 'm09-2d-after-inputs', report);

    const after = await runToCollision(page, 'simulation-canvas', 'btn-play-pause');
    assertObliqueImpact(after.rendered, oracle);
    row.actual = after.rendered;
    row.status = 'PASS_SCOPED';
    await screenshot(page, 'web', 'm09-2d-after-impact', report);
    assert.deepEqual(errors, [], 'unexpected browser errors/network requests');
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { await screenshot(page, 'web', 'm09-2d-HOLD', report); } catch { /* keep original failure */ }
  } finally {
    report.rows.push(row);
    await context.close();
  }
}
async function auditWebOneD(browser, origin, report) {
  const session = await webPage(browser, origin, report, SAFE.oneD.id);
  const { context, page, errors, row } = session;
  try {
    await page.getByTestId('preset-select').selectOption(SAFE.oneD.preset);
    await waitCanvas(page, 'simulation-canvas', SAFE.oneD.mode, true);
    const canvas = page.getByTestId('simulation-canvas');
    const initial = await readCanvas(canvas);
    close('1D stock speed', initial.rendered.v10, 3);
    close('1D stock input momentum px', initial.rendered.px, 12);
    close('1D stock kinetic energy', initial.rendered.ek, 18);
    const rail = m09OneDRail(initial.rendered);
    await screenshot(page, 'web', 'm09-1d-before', report);
    row.restitutionPointer = await dragWorld(page, 'simulation-canvas',
      rail.initialTip, rail.halfRestitutionTip);
    await waitParam(page, 'restitutionE', 0.5);
    const current = await readCanvas(canvas);
    close('1D initial momentum remains unchanged', current.rendered.px, 12);
    close('1D pre-impact kinetic energy remains unchanged', current.rendered.ek, 18);
    const oracle = expectedOneD(0.5);
    row.oracle = oracle;
    await screenshot(page, 'web', 'm09-1d-after-input', report);

    const after = await runToCollision(page, 'simulation-canvas', 'btn-play-pause');
    assertOneDImpact(after.rendered, oracle);
    row.actual = after.rendered;
    row.status = 'PASS_SCOPED';
    await screenshot(page, 'web', 'm09-1d-after-impact', report);
    assert.deepEqual(errors, [], 'unexpected browser errors/network requests');
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { await screenshot(page, 'web', 'm09-1d-HOLD', report); } catch { /* keep original failure */ }
  } finally {
    report.rows.push(row);
    await context.close();
  }
}
async function optionalFileDirect2D(page, testCase, report, row) {
  const canvas = page.getByTestId('sf-canvas');
  const before = await readCanvas(canvas);
  const fromWorld = {
    x: before.rendered.x1,
    y: before.rendered.y1 - 0.3 - 0.45
  };
  const vectorTip = { x: fromWorld.x + before.rendered.v10 * 0.08, y: fromWorld.y };
  const from = finiteWorldPoint(before, vectorTip);
  const hit = await page.evaluate(({ x, y }) =>
    document.elementFromPoint(x, y)?.getAttribute('data-testid') || null, from);
  await page.mouse.move(from.x, from.y);
  await page.waitForTimeout(120);
  const cursor = await canvas.evaluate(el => getComputedStyle(el).cursor);
  row.directHandleProbe = { hit, cursor, status: cursor === 'pointer' ? 'AVAILABLE' : 'UNSUPPORTED_BY_STANDALONE_HOST' };
  if (cursor !== 'pointer') return;
  assert.equal(hit, 'sf-canvas', 'standalone direct vector handle is covered');
  const vectorEnd = { x: fromWorld.x + 6.5 * 0.08, y: fromWorld.y };
  await dragWorld(page, 'sf-canvas', vectorTip, vectorEnd);
  await page.waitForFunction(() =>
    Math.abs(JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.collisionRendered || 'null')?.v10 - 6.5) < 1e-6);
  const changedVector = await readCanvas(canvas);
  close('standalone 2D direct vector v10', changedVector.rendered.v10, 6.5);
  await dragWorld(page, 'sf-canvas',
    { x: changedVector.rendered.x1, y: changedVector.rendered.y1 },
    { x: changedVector.rendered.x1, y: 0.52 });
  await page.waitForFunction(() =>
    Math.abs(JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.collisionRendered || 'null')?.impactParamB - 0.52) < 1e-6);
  const changedRim = await readCanvas(canvas);
  close('standalone 2D direct rim b', changedRim.rendered.impactParamB, 0.52);
  row.directHandleProbe.status = 'PASS_SCOPED';
  row.directHandleProbe.changed = { v10: changedVector.rendered.v10, b: changedRim.rendered.impactParamB };
}
async function auditStandalone(browser, exported, caseKind, report) {
  if (!exported) return;
  const config = caseKind === 'oblique' ? SAFE.oblique : SAFE.oneD;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN', serviceWorkers: 'block', offline: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'file', null, errors);
  const row = {
    id: config.id,
    transport: 'file://',
    exportSha256: exported.row.sha256,
    status: 'HOLD'
  };
  try {
    await page.goto(exported.url, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    await waitCanvas(page, 'sf-canvas', config.mode, true);
    const canvas = page.getByTestId('sf-canvas');
    let initial = await readCanvas(canvas);
    if (caseKind === 'oblique') {
      close('standalone 2D preset speed', initial.rendered.v10, 4);
      close('standalone 2D preset b', initial.rendered.impactParamB, 0.36);
      close('standalone 2D initial px', initial.rendered.px, 8);
      close('standalone 2D initial py', initial.rendered.py, 0);
      close('standalone 2D initial K', initial.rendered.ek, 16);
      await optionalFileDirect2D(page, config, report, row);
      assert.equal(row.directHandleProbe?.status,'PASS_SCOPED','standalone 2D geometry must actually move');
      initial=await readCanvas(canvas);
    } else {
      close('standalone 1D preset speed', initial.rendered.v10, 3);
      close('standalone 1D initial px', initial.rendered.px, 12);
      close('standalone 1D initial K', initial.rendered.ek, 18);
      row.directHandleProbe = { status: 'NOT_EXERCISED_ON_THIS_STANDALONE_CASE' };
    }
    await screenshot(page, 'file', config.id + '-before', report);
    const oracle = caseKind === 'oblique'
      ? expectedOblique(initial.rendered.v10, initial.rendered.impactParamB, 1)
      : expectedOneD(1);
    const after = await runToCollision(page, 'sf-canvas', 'sf-play-pause');
    if (caseKind === 'oblique') assertObliqueImpact(after.rendered, oracle);
    else assertOneDImpact(after.rendered, oracle);
    row.oracle = oracle;
    row.actual = after.rendered;
    assert.deepEqual(errors, [], 'standalone HTML made a network request or raised a browser error');
    row.status = 'PASS_SCOPED_PHYSICS';
    await screenshot(page, 'file', config.id + '-after-impact', report);
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { await screenshot(page, 'file', config.id + '-HOLD', report); } catch { /* keep original failure */ }
  } finally {
    report.rows.push(row);
    await context.close();
  }
}
let site = null;
let browser = null;
const report = {
  scope: 'M09 benign classroom sphere modes only',
  sourceBase: SOURCE_BASE,
  sourceRevision: sourceRevision(),
  createdAt: new Date().toISOString(),
  fileExports: [],
  rows: [],
  images: [],
  errors: []
};
let fatal = null;
try {
  fs.mkdirSync(OUTPUT, { recursive: true });
  site = await startDistServer();
  browser = await launchBrowser();
  const offlineOblique = exportStandalone(SAFE.oblique.preset, 'm09-oblique-equal-mass-elastic', report);
  const offlineOneD = exportStandalone(SAFE.oneD.preset, 'm09-1d-heavy-hits-light', report);
  await auditWebOblique(browser, site.origin, report);
  await auditWebOneD(browser, site.origin, report);
  await auditStandalone(browser, offlineOblique, 'oblique', report);
  await auditStandalone(browser, offlineOneD, 'oneD', report);
  const webRows = report.rows.filter(row => row.transport === 'web');
  if (webRows.length !== 2 || webRows.some(row => row.status !== 'PASS_SCOPED')) {
    throw new Error('Web M09 mouse/physics acceptance is incomplete; see report rows.');
  }
  const fileRows = report.rows.filter(row => row.transport === 'file://');
  const fileBuilds = report.fileExports.length === 2 && report.fileExports.every(row => row.status === 'BUILT');
  report.overall = !fileBuilds ? 'PASS_SCOPED_WEB_FILE_EXPORT_BUILD_HOLD'
    : fileRows.length === 2 && fileRows.every(row => row.status === 'PASS_SCOPED_PHYSICS')
      ? 'PASS_SCOPED_WEB_AND_DISCONNECTED_FILE_PHYSICS'
      : 'PASS_SCOPED_WEB_FILE_BROWSER_HOLD';
  if(report.overall!=='PASS_SCOPED_WEB_AND_DISCONNECTED_FILE_PHYSICS')throw new Error('Scoped offline result did not meet the documented native physics gate.');
} catch (error) {
  fatal = error;
  report.errors.push(String(error?.stack || error));
  report.overall = 'HOLD';
} finally {
  if (browser) await browser.close();
  if (site?.server) await new Promise(resolve => site.server.close(resolve));
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
if (fatal) throw fatal;
