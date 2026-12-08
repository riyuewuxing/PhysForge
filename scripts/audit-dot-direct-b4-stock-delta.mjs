// Scoped real-browser B4 stock delta: two benign ideal collisions and the ideal spring oscillator.
// Records genuine browser/file-origin interactions and actual model readbacks; this is not a full B4/A-G signoff.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASE_SHA = 'fb5953be4d12db9c23821825a3e64c3f3d1e1635';
const MODEL = 'builder-mechanics-lab';
const RUN_MODE = process.argv[2] || 'both';
const PRESET_FILTER = process.argv[3] || 'all';
const SETUPS = [
  { id: 'elastic-equal-mass', restitution: 1, massRatio: 1 },
  { id: 'inelastic-collision', restitution: 0, massRatio: 2 },
  { id: 'ideal-spring-oscillator', springK: 20 }
];
const selected = PRESET_FILTER === 'all' ? SETUPS : PRESET_FILTER === 'collision'
  ? SETUPS.filter(x => x.id !== 'ideal-spring-oscillator') : SETUPS.filter(x => x.id === PRESET_FILTER);
if (!['web', 'offline', 'both'].includes(RUN_MODE)) throw new Error('Usage: node scripts/audit-dot-direct-b4-stock-delta.mjs [web|offline|both] [collision|all|elastic-equal-mass|inelastic-collision|ideal-spring-oscillator]');
if (!selected.length) throw new Error('Refusing out-of-scope B4 preset: ' + PRESET_FILTER);
const HOSTS = RUN_MODE === 'both' ? ['web', 'offline'] : [RUN_MODE];
const ROOT = process.cwd();
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-b4-stock-delta');
const SHOTS = path.join(OUT, 'screenshots');
const FILES = path.join(OUT, 'fixtures');
const report = {
  schema: 'physforge.dot-direct-b4-stock-delta.v1',
  baseSha: BASE_SHA,
  sourceHead: null,
  sourceFiles: {},
  webDist: null,
  scope: {
    model: MODEL,
    presets: selected.map(x => x.id),
    hosts: HOSTS,
    excluded: ['Atwood (already scoped elsewhere)', 'all other B4 modes', 'W01 and all non-B4 models'],
    preserved: [
      'Only actual mass-ratio canvas handle for collision cases, plus the existing spring-stiffness object-local editor; no invented controls.',
      'Stock collision proof is captured before the mass handle is changed; a second independent check verifies the edited physical mass.',
      'The native simulation clock is used at 0.25x. Each paused sample records the actual timestamp and follow-up drift.',
      'file:// means disconnected standalone export; it is not physical-device/touch acceptance.'
    ],
    standaloneViewportNote: 'At R136 the offline SingleFileApp exposes b4Rendered but not b4Viewport. Collision input geometry is derived only from actual canvas CSS dimensions plus the exact source-authored B4 collision camera (scale .58, offsetRatioX .05, offsetRatioY 0); the standalone host does not expose a live viewport dataset. No shared product telemetry is changed.',
    acceptanceLimit: 'Scoped model-input and physics receipt only. Full B4 acceptance, all A–G gates, hardware and strict ledger remain NOT_RUN.'
  },
  retainedEvidence: [
    { artifact: 'scripts/dot-b4-spring-stock-closure.mjs', use: 'Historical stock-k=20 analytic oscillator receipt; not replayed as the new k=25 object-local control delta.' },
    { artifact: 'simulations/mech-free-sandbox/plugin.ts', use: 'R127 source contract for actual collision mass-ratio canvas handle, spring scalar group, schema and visible layer.' },
    { artifact: 'simulations/mech-free-sandbox/engine.ts', use: 'R127 source contract for collision and exact analytic spring dynamics.' }
  ],
  rows: [],
  externalRequests: [],
  pageErrors: [],
  status: 'INCOMPLETE',
  startedAt: new Date().toISOString()
};
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(FILES, { recursive: true });

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = file => fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null;
const canvasId = host => host === 'web' ? 'simulation-canvas' : 'sf-canvas';
const paramId = (host, key) => (host === 'web' ? 'param-slider-' : 'sf-param-') + key;
const close = (actual, expected, tolerance) => Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance;
function persist() {
  report.updatedAt = new Date().toISOString();
  const target = path.join(OUT, 'report.json');
  const temp = target + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(report, null, 2));
  fs.renameSync(temp, target);
}
async function readState(page, host) {
  const id = canvasId(host);
  return page.getByTestId(id).evaluate((el, hostName) => {
    const rect = el.getBoundingClientRect();
    const frame = JSON.parse(el.dataset.b4Rendered || 'null');
    let viewport = JSON.parse(el.dataset.b4Viewport || 'null');
    let viewportSource = viewport ? 'canvas.dataset.b4Viewport' : null;
    if (!viewport && hostName === 'offline' && frame?.scenario === 'elastic-collision') {
      // SingleFileApp updates its private viewportRef from stageBox dimensions;
      // the public CSS canvas size is the actual width/height used there.
      // The named collision preset has the source-authored B4 defaultView:
      // scale .58, offsetRatioX .05, offsetRatioY 0. Resolve these exact
      // constants using the shared SDK's documented ratio convention.
      const width = Math.max(1, Math.floor(el.clientWidth || rect.width));
      const height = Math.max(1, Math.floor(el.clientHeight || rect.height));
      viewport = { width, height, scale: 0.58, offsetX: width * 0.05, offsetY: 0 };
      viewportSource = 'R136 source-derived collision camera: CSS canvas dimensions + B4 defaultView scale=.58, offsetRatioX=.05, offsetRatioY=0; no live standalone viewport telemetry';
    }
    return {
      frame, viewport, viewportSource,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      cssCanvas: { width: el.clientWidth, height: el.clientHeight },
      backing: { width: el.width, height: el.height },
      cursor: getComputedStyle(el).cursor
    };
  }, host);
}
async function readParam(page, host, key) {
  const input = page.getByTestId(paramId(host, key));
  return Number(await input.inputValue());
}
async function screenshot(page, host, preset, phase, row) {
  const filename = host + '-' + preset + '-' + phase + '.png';
  const full = path.join(SHOTS, filename);
  const bytes = await page.screenshot({ path: full, fullPage: false, animations: 'disabled' });
  const item = { path: path.relative(ROOT, full), bytes: bytes.length, sha256: sha256(bytes) };
  row.screenshots.push({ phase, ...item });
  persist();
  return item;
}
function worldToClient(info, world) {
  const v = info.viewport;
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  const logical = {
    x: v.width * 0.45 + v.offsetX + world.x * ppm,
    y: v.height * 0.5 + v.offsetY - world.y * ppm
  };
  return {
    x: info.rect.x + logical.x * info.rect.width / v.width,
    y: info.rect.y + logical.y * info.rect.height / v.height,
    ppm
  };
}
function solveCollision(m2, e, u1 = 2.6, u2 = 0) {
  const m1 = 1;
  return {
    m1, m2, e, u1, u2,
    v1: ((m1 - e * m2) * u1 + (1 + e) * m2 * u2) / (m1 + m2),
    v2: ((1 + e) * m1 * u1 + (m2 - e * m1) * u2) / (m1 + m2)
  };
}
function assertCollisionSamples(row, label, massRatio, restitution, samples) {
  const analytic = solveCollision(massRatio, restitution);
  assert.ok(close(samples.before.actualT, 0.5, 0.10), label + ' pre-contact actual simulation time');
  assert.ok(close(samples.before.pauseDrift, 0, 1e-6), label + ' pre-contact paused clock is stable');
  assert.ok(samples.before.actualT < row.contactTime, label + ' pre-contact sample precedes first contact');
  assert.ok(close(samples.before.frame.primaryVx, 2.6, 0.08), label + ' pre-contact primary velocity');
  assert.ok(close(samples.before.frame.secondaryVx, 0, 0.08), label + ' pre-contact secondary velocity');
  assert.ok(close(samples.before.frame.totalMomentumX, 2.6, 0.08), label + ' pre-contact total momentum');
  assert.ok(close(samples.before.frame.kineticEnergy, 3.38, 0.12), label + ' pre-contact kinetic energy');
  assert.ok(close(samples.after.actualT, 1.0, 0.12), label + ' post-contact actual simulation time');
  assert.ok(close(samples.after.pauseDrift, 0, 1e-6), label + ' post-contact paused clock is stable');
  assert.ok(samples.after.actualT > row.contactTime, label + ' post-contact sample follows first contact');
  assert.ok(samples.after.frame.rapierActive === 1 && samples.after.frame.engineUnavailable === 0, label + ' real Rapier collision engine is active');
  assert.ok(close(samples.after.frame.primaryVx, analytic.v1, 0.15), label + ' independent 1D collision primary velocity');
  assert.ok(close(samples.after.frame.secondaryVx, analytic.v2, 0.15), label + ' independent 1D collision secondary velocity');
  assert.ok(close(samples.after.frame.totalMomentumX, 2.6, 0.08), label + ' momentum conservation');
  const expectedEnergy = 0.5 * analytic.m1 * analytic.v1 ** 2 + 0.5 * analytic.m2 * analytic.v2 ** 2;
  assert.ok(close(samples.after.frame.kineticEnergy, expectedEnergy, 0.16), label + ' independent post-collision kinetic energy');
}
async function makeOfflineFixture(preset) {
  const envName = 'PF_B4_' + preset.toUpperCase().replaceAll('-', '_') + '_HTML';
  const override = process.env[envName];
  const file = path.resolve(ROOT, override || path.join('artifacts/dot-direct-b4-stock-delta/fixtures', preset + '.html'));
  if (!override && !fs.existsSync(file)) {
    execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', preset, '--out', file
    ], { cwd: ROOT, stdio: 'inherit', timeout: 240000 });
  }
  if (!fs.existsSync(file)) throw new Error('Missing standalone fixture: ' + file + ' (set ' + envName + ' or allow the scoped B4 exporter to create it)');
  const bytes = fs.readFileSync(file);
  return { file, bytes: bytes.length, sha256: sha256(bytes), url: pathToFileURL(file).href };
}
async function selectPreset(page, host, preset) {
  if (host === 'web') await page.getByTestId('preset-select').selectOption(preset);
  await page.waitForFunction(({ id, preset }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const frame = JSON.parse(el?.dataset.b4Rendered || 'null');
    return frame && frame.t === 0 && frame.scenario === (preset === 'ideal-spring-oscillator' ? 'spring-oscillator' : 'elastic-collision');
  }, { id: canvasId(host), preset }, { timeout: 20000 });
}
async function setSpeed(page) {
  const speed = page.locator('select[aria-label="播放倍速"]:visible');
  await speed.waitFor({ state: 'visible', timeout: 10000 });
  await speed.selectOption('0.25');
  return speed.inputValue();
}
async function sampleAt(page, host, targetT, label, row) {
  const id = canvasId(host);
  const play = page.getByTestId(host === 'web' ? 'btn-play-pause' : 'sf-play-pause');
  await play.click();
  await page.waitForFunction(({ id, targetT }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b4Rendered || 'null');
    return frame && (frame.t >= targetT || frame.engineUnavailable === 1);
  }, { id, targetT }, { timeout: 45000 });
  await play.click();
  await page.waitForTimeout(160);
  const afterPause = await readState(page, host);
  await page.waitForTimeout(160);
  const pauseConfirm = await readState(page, host);
  const item = {
    label,
    targetT,
    actualT: afterPause.frame?.t ?? null,
    pauseConfirmT: pauseConfirm.frame?.t ?? null,
    pauseDrift: (pauseConfirm.frame?.t ?? NaN) - (afterPause.frame?.t ?? NaN),
    frame: afterPause.frame,
    confirmationFrame: pauseConfirm.frame
  };
  row.samples.push(item);
  persist();
  return item;
}
async function runCollision(page, host, setup, row, phaseLabel) {
  const actualMass = await readParam(page, host, 'massRatio');
  const actualE = await readParam(page, host, 'restitution');
  const initial = await readState(page, host);
  row[phaseLabel] = {
    params: { massRatio: actualMass, restitution: actualE },
    initial: initial.frame,
    sourceGeometry: { m1Kg: 1, b1StartM: -1.8, b2StartM: 0.6, radiusEachM: 0.25, initialV1Mps: 2.6, initialV2Mps: 0 },
    independentExpected: solveCollision(actualMass, actualE)
  };
  await screenshot(page, host, setup.id, phaseLabel + '-initial', row);
  row.clock = { speed: await setSpeed(page) };
  const before = await sampleAt(page, host, 0.5, phaseLabel + '-pre-contact', row);
  await screenshot(page, host, setup.id, phaseLabel + '-pre-contact', row);
  const after = await sampleAt(page, host, 1.0, phaseLabel + '-post-contact', row);
  await screenshot(page, host, setup.id, phaseLabel + '-post-contact', row);
  row[phaseLabel].samples = { before, after };
}
async function dragCollisionMass(page, host, setup, row) {
  const id = canvasId(host);
  const before = await readState(page, host);
  const fromWorld = { x: 0.6, y: -0.2 };
  const toWorld = { x: 0.6, y: 0.05 };
  const from = worldToClient(before, fromWorld);
  const to = worldToClient(before, toWorld);
  const hit = await page.evaluate(({ id, from, to }) => ({
    protocol: location.protocol,
    start: document.elementFromPoint(from.x, from.y)?.getAttribute('data-testid') || null,
    end: document.elementFromPoint(to.x, to.y)?.getAttribute('data-testid') || null,
    canvasRect: document.querySelector('[data-testid="' + id + '"]').getBoundingClientRect().toJSON()
  }), { id, from, to });
  row.directInput = {
    method: 'Playwright browser mouse input to source-declared B4 mass-ratio point handle; no DOM-dispatched events',
    handleId: 'mass-ratio',
    worldStart: fromWorld,
    worldTarget: toWorld,
    expectedMassRatioDelta: 0.5,
    transform: { viewport: before.viewport, canvasRect: before.rect, pixelsPerMeter: from.ppm, clientStart: from, clientTarget: to },
    hit,
    frameBefore: before.frame,
    actualInputBefore: await readParam(page, host, 'massRatio'),
    pointerTrace: []
  };
  await screenshot(page, host, setup.id, 'before-native-mass-handle', row);
  await page.evaluate(id => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    window.__dotB4StockPointerTrace = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
      c.addEventListener(type, e => window.__dotB4StockPointerTrace.push({
        type, pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY,
        target: e.target?.getAttribute?.('data-testid') || null,
        time: performance.now(),
        frame: JSON.parse(c.dataset.b4Rendered || 'null')
      }), true);
    }
  }, id);
  await page.mouse.move(from.x, from.y, { steps: 3 });
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(180);
  const after = await readState(page, host);
  row.directInput.pointerTrace = await page.evaluate(() => window.__dotB4StockPointerTrace || []);
  row.directInput.frameAfter = after.frame;
  row.directInput.actualInputAfter = await readParam(page, host, 'massRatio');
  row.directInput.screenshot = await screenshot(page, host, setup.id, 'after-native-mass-handle', row);
  row.directInput.changed = row.directInput.actualInputAfter !== row.directInput.actualInputBefore;
  persist();
}
async function runSpring(page, host, setup, row) {
  const initial = await readState(page, host);
  row.stock = { springK: await readParam(page, host, 'springK'), frame: initial.frame };
  await screenshot(page, host, setup.id, 'stock-initial', row);
  const group = page.locator('[data-scalar-group="spring-stiffness"]');
  const trigger = group.getByTestId('direct-scalar-spring-stiffness');
  await trigger.waitFor({ state: 'visible', timeout: 12000 });
  row.directInput = {
    method: 'existing object-local spring stiffness group; actual schema-backed numeric editor',
    group: 'spring-stiffness',
    triggerBox: await trigger.boundingBox(),
    visible: await trigger.isVisible(),
    requiredLayer: 'bodies',
    field: null
  };
  await trigger.click();
  const input = group.locator('input[name="springK"]');
  await input.waitFor({ state: 'visible', timeout: 5000 });
  row.directInput.field = await input.evaluate(el => ({
    name: el.name, min: el.min, max: el.max, step: el.step, initialValue: el.value, type: el.type
  }));
  await input.fill('25');
  row.directInput.requestedValue = Number(await input.inputValue());
  await group.getByRole('button', { name: '应用', exact: true }).click();
  await page.waitForFunction(id => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const f = JSON.parse(el?.dataset.b4Rendered || 'null');
    return f && f.t === 0 && f.scenario === 'spring-oscillator';
  }, canvasId(host), { timeout: 10000 });
  const after = await readState(page, host);
  row.directInput.actualValue = await readParam(page, host, 'springK');
  row.directInput.frameAfter = after.frame;
  row.directInput.screenshot = await screenshot(page, host, setup.id, 'after-local-spring-k-25', row);
  const speed = await setSpeed(page);
  row.clock = { speed, frequencyRadPerSecond: 5, periodSeconds: 2 * Math.PI / 5, massKg: 1, equilibriumXMetres: -0.45, amplitudeMetres: 1.25 };
  const period = row.clock.periodSeconds;
  const samples = [];
  for (const [name, fraction] of [['quarter', 0.25], ['half', 0.5], ['three-quarter', 0.75], ['full-period', 1]]) {
    const item = await sampleAt(page, host, period * fraction, name, row);
    samples.push(item);
    await screenshot(page, host, setup.id, name, row);
  }
  row.periodSamples = samples;
  row.periodFormula = 'x=-0.45+1.25 cos(5t); vx=-6.25 sin(5t); K=0.5 vx^2; U=0.5(25)(x+0.45)^2; K+U=19.53125 J, evaluated at each captured actual t';
  const assertions = [];
  assertions.push(() => assert.equal(row.stock.springK, 20, host + ' stock spring preset k'));
  assertions.push(() => assert.equal(row.directInput.actualValue, 25, host + ' direct scalar changes actual model k'));
  assertions.push(() => assert.equal(row.directInput.frameAfter.kineticEnergy, 0, host + ' direct scalar keeps initial state at rest'));
  assertions.push(() => assert.ok(close(row.directInput.frameAfter.springPotentialEnergy, 19.53125, 1e-6), host + ' initial spring potential energy after k edit'));
  for (const s of samples) {
    const t = s.actualT;
    const x = -0.45 + 1.25 * Math.cos(5 * t);
    const vx = -6.25 * Math.sin(5 * t);
    const kEnergy = 0.5 * vx * vx;
    const uEnergy = 0.5 * 25 * (x + 0.45) ** 2;
    assertions.push(() => assert.ok(close(s.pauseDrift, 0, 1e-6), host + '/' + s.label + ' actual paused clock'));
    assertions.push(() => assert.ok(close(s.frame.primaryX, x, 2e-5), host + '/' + s.label + ' independent oscillator displacement'));
    assertions.push(() => assert.ok(close(s.frame.primaryVx, vx, 2e-5), host + '/' + s.label + ' independent oscillator velocity'));
    assertions.push(() => assert.ok(close(s.frame.kineticEnergy, kEnergy, 3e-5), host + '/' + s.label + ' kinetic energy'));
    assertions.push(() => assert.ok(close(s.frame.springPotentialEnergy, uEnergy, 3e-5), host + '/' + s.label + ' spring potential energy'));
    assertions.push(() => assert.ok(close(s.frame.springMechanicalEnergy, 19.53125, 5e-5), host + '/' + s.label + ' total oscillator energy'));
  }
  return assertions;
}
async function runCase(browser, site, host, setup, fixture) {
  const row = {
    host, model: MODEL, preset: setup.id, status: 'RUNNING',
    source: { head: report.sourceHead, files: report.sourceFiles },
    offlineFixture: fixture ? { path: path.relative(ROOT, fixture.file), bytes: fixture.bytes, sha256: fixture.sha256 } : null,
    screenshots: [], samples: [], pageErrors: [], failedRequests: [], externalHttpRequests: [],
    observationsPersistedBeforeAssertions: true
  };
  report.rows.push(row);
  persist();
  let context, page;
  let extraAssertions = [];
  try {
    context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'zh-CN', deviceScaleFactor: 1, serviceWorkers: 'block' });
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => row.pageErrors.push(String(error.message || error)));
    page.on('requestfailed', request => row.failedRequests.push({ url: request.url(), failure: request.failure()?.errorText || null }));
    page.on('request', request => {
      const url = request.url();
      if (/^https?:\/\//i.test(url) && !(site && url.startsWith(site.origin + '/'))) row.externalHttpRequests.push(url);
    });
    if (host === 'web') await page.goto(site.origin + '/PhysForge/?model=' + MODEL, { waitUntil: 'domcontentloaded' });
    else await page.goto(fixture.url, { waitUntil: 'domcontentloaded' });
    row.location = await page.evaluate(() => ({ href: location.href, protocol: location.protocol }));
    if (host === 'web') {
      await page.waitForFunction(model => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model, MODEL, { timeout: 20000 });
      await selectPreset(page, host, setup.id);
    } else await selectPreset(page, host, setup.id);
    row.actualInitial = await readState(page, host);
    await screenshot(page, host, setup.id, 'loaded-stock', row);
    if (setup.id === 'ideal-spring-oscillator') {
      extraAssertions = await runSpring(page, host, setup, row);
    } else {
      row.contactTime = (0.6 - (-1.8) - 0.25 - 0.25) / 2.6;
      await runCollision(page, host, setup, row, 'stockPhysics');
      row.resetControl = host === 'web' ? 'data-testid=btn-reset (visible web button label: 重置)' : 'offline button accessible name: 复位';
      if (host === 'web') await page.getByTestId('btn-reset').click();
      else await page.getByRole('button', { name: '复位', exact: true }).click();
      await page.waitForFunction(id => {
        const f = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.b4Rendered || 'null');
        return f && f.t === 0 && f.scenario === 'elastic-collision';
      }, canvasId(host), { timeout: 12000 });
      await dragCollisionMass(page, host, setup, row);
      row.editedPhysics = {
        params: {
          massRatio: row.directInput.actualInputAfter,
          restitution: await readParam(page, host, 'restitution')
        }
      };
      row.clock = { speed: await setSpeed(page) };
      const before = await sampleAt(page, host, 0.5, 'edited-pre-contact', row);
      await screenshot(page, host, setup.id, 'edited-pre-contact', row);
      const after = await sampleAt(page, host, 1.0, 'edited-post-contact', row);
      await screenshot(page, host, setup.id, 'edited-post-contact', row);
      row.editedPhysics.samples = { before, after };
    }
    await screenshot(page, host, setup.id, 'final', row);
    persist();

    const assertions = [];
    if (setup.id === 'ideal-spring-oscillator') {
      assertions.push(...extraAssertions);
    } else {
      const stockParams = row.stockPhysics.params;
      const expectedStock = setup;
      const actualStart = row.stockPhysics.initial;
      assertions.push(() => assert.equal(row.actualInitial.frame.scenario, 'elastic-collision', host + '/' + setup.id + ' collision scenario'));
      assertions.push(() => assert.ok(close(stockParams.massRatio, expectedStock.massRatio, 0.01), host + '/' + setup.id + ' authored stock mass ratio'));
      assertions.push(() => assert.ok(close(stockParams.restitution, expectedStock.restitution, 0.01), host + '/' + setup.id + ' authored stock restitution'));
      assertions.push(() => assert.ok(close(actualStart.totalMomentumX, 2.6, 0.03), host + '/' + setup.id + ' authored initial momentum'));
      assertions.push(() => assert.ok(close(actualStart.kineticEnergy, 3.38, 0.03), host + '/' + setup.id + ' authored initial kinetic energy'));
      assertions.push(() => assertCollisionSamples(row, host + '/' + setup.id + '/stock', stockParams.massRatio, stockParams.restitution, row.stockPhysics.samples));
      assertions.push(() => assert.ok(row.directInput.hit.start === canvasId(host) && row.directInput.hit.end === canvasId(host), host + '/' + setup.id + ' real canvas handle geometry is under the pointer'));
      assertions.push(() => assert.ok(row.directInput.pointerTrace.some(e => e.type === 'pointerdown') && row.directInput.pointerTrace.some(e => e.type === 'pointermove') && row.directInput.pointerTrace.some(e => e.type === 'pointerup'), host + '/' + setup.id + ' actual browser pointer sequence captured'));
      assertions.push(() => assert.ok(row.directInput.pointerTrace.every(e => e.pointerType === 'mouse' && e.target === canvasId(host)), host + '/' + setup.id + ' captured native pointer events target the model canvas'));
      assertions.push(() => assert.ok(close(row.directInput.actualInputAfter, row.directInput.actualInputBefore + 0.5, 0.01), host + '/' + setup.id + ' actual local mass-ratio handle readback'));
      assertions.push(() => assert.ok(row.directInput.frameAfter.t === 0 && close(row.directInput.frameAfter.totalMomentumX, 2.6, 0.03) && close(row.directInput.frameAfter.kineticEnergy, 3.38, 0.03), host + '/' + setup.id + ' mass edit is an initial-only input and preserves the initial physical state'));
      assertions.push(() => assert.equal(row.editedPhysics.params.restitution, stockParams.restitution, host + '/' + setup.id + ' direct mass change preserves stock restitution'));
      assertions.push(() => assertCollisionSamples(row, host + '/' + setup.id + '/direct-edited', row.editedPhysics.params.massRatio, row.editedPhysics.params.restitution, row.editedPhysics.samples));
    }
    assertions.push(() => assert.equal(row.location.protocol, host === 'web' ? 'http:' : 'file:', host + '/' + setup.id + ' expected host protocol'));
    assertions.push(() => assert.deepEqual(row.pageErrors, [], host + '/' + setup.id + ' browser errors'));
    assertions.push(() => assert.deepEqual(row.failedRequests, [], host + '/' + setup.id + ' failed resource requests'));
    assertions.push(() => assert.deepEqual(row.externalHttpRequests, [], host + '/' + setup.id + ' no external network dependency'));
    assertions.forEach(fn => fn());

    row.status = 'PASS_SCOPED_PHYSICS_AND_INPUT';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error.stack || error);
    try {
      if (page) {
        row.failureState = await readState(page, host);
        row.failurePointerTrace = await page.evaluate(() => window.__dotB4StockPointerTrace || []);
        await screenshot(page, host, setup.id, 'HOLD', row);
      }
    } catch (e) {
      row.captureFailure = String(e.stack || e);
    }
    process.exitCode = 1;
  } finally {
    if (context) await context.close().catch(() => {});
    persist();
  }
}
async function main() {
  report.sourceHead = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  const sourcePaths = [
    'simulations/mech-free-sandbox/plugin.ts',
    'simulations/mech-free-sandbox/engine.ts',
    'apps/web/src/components/SimulationStage.tsx',
    'apps/web/src/components/DirectScalarControls.tsx',
    'apps/singlefile-exporter/src/SingleFileApp.tsx'
  ];
  for (const file of sourcePaths) report.sourceFiles[file] = hashFile(path.resolve(ROOT, file));
  let site = null;
  let browser = null;
  try {
    if (HOSTS.includes('web')) {
      const dist = path.resolve(ROOT, 'apps/web/dist/index.html');
      if (!fs.existsSync(dist)) throw new Error('Prebuilt public web dist is required; this scoped audit does not build the web app.');
      report.webDist = { path: path.relative(ROOT, dist), bytes: fs.statSync(dist).size, sha256: hashFile(dist) };
      site = await startDistServer();
      report.webOrigin = site.origin;
    }
    browser = await launchBrowser();
    report.browserVersion = browser.version();
    persist();
    for (const setup of selected) {
      for (const host of HOSTS) {
        let fixture = null;
        if (host === 'offline') {
          try {
            fixture = await makeOfflineFixture(setup.id);
            rowFixtureRecord(setup.id, fixture);
          } catch (error) {
            const row = { host, model: MODEL, preset: setup.id, status: 'HOLD', offlineFixture: null, screenshots: [], samples: [], error: 'Fixture preparation failed: ' + String(error.stack || error) };
            report.rows.push(row); persist(); process.exitCode = 1; continue;
          }
        }
        await runCase(browser, site, host, setup, fixture);
      }
    }
    report.status = report.rows.length > 0 && report.rows.every(r => r.status === 'PASS_SCOPED_PHYSICS_AND_INPUT')
      ? 'PASS_SCOPED_B4_STOCK_DELTA_ONLY'
      : 'HOLD';
  } catch (error) {
    report.status = 'HOLD';
    report.error = String(error.stack || error);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (site) await new Promise(resolve => site.server.close(resolve));
    report.finishedAt = new Date().toISOString();
    persist();
    console.log('B4 scoped delta: ' + report.status + '; report: ' + path.join(OUT, 'report.json'));
  }
}
function rowFixtureRecord(preset, fixture) {
  report.offlineFixtures = report.offlineFixtures || {};
  report.offlineFixtures[preset] = { path: path.relative(ROOT, fixture.file), bytes: fixture.bytes, sha256: fixture.sha256 };
  persist();
}
main().catch(error => {
  report.status = 'HOLD';
  report.error = String(error.stack || error);
  process.exitCode = 1;
  persist();
});
