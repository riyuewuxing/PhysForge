import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e04-classroom-stock.mjs [web|offline|both]');
}

const MODEL = 'em-induction-double-rod';
const BASE_SHA = '1657373a3279d982e8b3ca3fd9919b90602e41fd';
const OUT = process.env.PF_E04_STOCK_AUDIT_OUT || 'artifacts/dot-direct-e04-stock-audit';
const VIEWPORT = { width: 1440, height: 900 };
const CANVAS = offline => offline ? 'sf-canvas' : 'simulation-canvas';
const PARAM = (offline, key) => (offline ? 'sf-param-' : 'param-slider-') + key;
const PLAY = offline => offline ? 'sf-play-pause' : 'btn-play-pause';

const cases = [
  {
    preset: 'single-rod-capacitor',
    load: 'capacitor',
    targetTime: 0.70,
    edit: { mass1: 1.5, capacitance: 0.30, railWidth: 1.2 },
    invalid: { mass1: 6, capacitance: 0.02 }
  },
  {
    preset: 'single-rod-battery-drive',
    load: 'battery',
    targetTime: 3.80,
    edit: { mass1: 3.0, batteryEmf: 8.0, railWidth: 1.2 },
    invalid: { mass1: 6, batteryEmf: 13 }
  }
];

const report = {
  task: 'E04 classroom single-rod presets; scoped evidence only (not full A–G qualification)',
  model: MODEL,
  pinnedSource: BASE_SHA,
  candidateSource: process.env.GITHUB_SHA || null,
  startedAt: new Date().toISOString(),
  presets: cases.map(c => c.preset),
  rows: [],
  images: [],
  errors: [],
  limitations: [
    'This audit covers only single-rod capacitor and battery-drive classroom presets; it is not full model acceptance.',
    'Standalone file-origin E04 does not expose the native canvas handle path. The file run records that unavailable gesture and verifies the equivalent physical rail-width change through the actual inspector range control.',
    'Hardware, touch-device, projector, and all other presets are outside this script.'
  ]
};

const close = (a, b, absTol, relTol = 0) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= absTol + relTol * Math.abs(b);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const finite = (v, label) => {
  assert.ok(Number.isFinite(v), label + ' must be finite; got ' + String(v));
  return v;
};
const readState = async (page, offline) =>
  page.getByTestId(CANVAS(offline)).evaluate(el => JSON.parse(el.dataset.inductionRendered || 'null'));

async function screenshot(page, host, preset, tag) {
  const file = path.join(OUT, 'images', host + '-' + preset + '-' + tag + '.png');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const bytes = await page.screenshot({ path: file });
  report.images.push({
    host,
    preset,
    tag,
    file,
    sha256: createHash('sha256').update(bytes).digest('hex')
  });
}

function parseImageNumber(text) {
  const match = String(text).match(/-?\d+(?:\.\d+)?/);
  assert.ok(match, 'Expected a rendered numeric energy value, got: ' + text);
  return Number(match[0]);
}

async function readParam(page, offline, key) {
  const field = page.getByTestId(PARAM(offline, key));
  await field.waitFor({ state: 'attached' });
  return Number(await field.inputValue());
}

async function editDirectScalar(page, offline, group, key, invalid, valid) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  await trigger.waitFor({ state: 'visible' });
  const box = await trigger.boundingBox();
  assert.ok(box && box.width >= 24 && box.height >= 28, group + ' scalar group must be visibly reachable');
  await trigger.click();

  const field = page.getByTestId('direct-scalar-value-' + key);
  await field.waitFor({ state: 'visible' });
  await field.fill(String(invalid));
  const invalidRange = await field.evaluate(el => ({
    underflow: el.validity.rangeUnderflow,
    overflow: el.validity.rangeOverflow,
    valid: el.validity.valid,
    min: el.min,
    max: el.max
  }));
  assert.ok(invalidRange.underflow || invalidRange.overflow,
    key + ' must reject an out-of-range direct edit: ' + JSON.stringify(invalidRange));

  await field.fill(String(valid));
  assert.equal(await field.evaluate(el => el.validity.valid), true, key + ' valid direct edit must satisfy HTML constraints');
  await field.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  await page.waitForFunction(({ id, value }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Number(input.value) === value;
  }, { id: PARAM(offline, key), value: valid });
  assert.equal(await readParam(page, offline, key), valid, key + ' inspector must reflect the direct object-local edit');
}

async function setRailWidthByNativeRange(page, key, value) {
  const field = page.getByTestId(key);
  const from = Number(await field.inputValue());
  const diff = value - from;
  const step = 0.1;
  const count = Math.round(Math.abs(diff) / step);
  assert.ok(Math.abs(Math.abs(diff) - count * step) < 1e-7,
    'rail-width fallback must lie on the actual range step');
  await field.focus();
  for (let i = 0; i < count; i++) await field.press(diff > 0 ? 'ArrowRight' : 'ArrowLeft');
  await page.waitForFunction(({ id, expected }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Math.abs(Number(input.value) - expected) < 1e-7;
  }, { id: key, expected: value });
  assert.equal(Number(await field.inputValue()), value, 'native inspector range must apply the physical rail-width value');
}

async function dragWebRodWidth(page, expectedWidth) {
  const canvas = page.getByTestId(CANVAS(false));
  const canvasBox = await canvas.boundingBox();
  assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, 'web stage canvas must be visible');
  const view = JSON.parse(await canvas.getAttribute('data-induction-view') || 'null');
  assert.ok(view && [view.width, view.height, view.scale, view.offsetX, view.offsetY].every(Number.isFinite),
    'web induction viewport must provide the actual canvas transform');
  const initial = await readState(page, false);
  assert.equal(initial.rodMode, 'single', 'only the actual single-rod stock lesson is in scope');
  assert.equal(initial.t, 0, 'rod-width drag is initial-state only');
  assert.ok(close(initial.railWidth, 1.0, 1e-7), 'stock rod starts at L=1.0 m');

  // The actual endpoint is the rod-1 radius grip from getControlHandles:
  // x=rodDisplayX(1,1)=-0.2 m; y=L/2=+0.5 m.
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  const originX = view.width * 0.45 + view.offsetX;
  const originY = view.height * 0.5 + view.offsetY;
  const worldX = initial.x1 - 1.2 - Math.max(0, initial.x1 - 1.6);
  const toClient = (x, y) => ({
    x: canvasBox.x + (originX + x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (originY - y * ppm) * canvasBox.height / view.height
  });
  const start = toClient(worldX, initial.railWidth / 2);
  const end = toClient(worldX, expectedWidth / 2);
  await page.mouse.move(start.x, start.y);
  await sleep(120);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(({ id, expected }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const d = JSON.parse(canvas?.dataset.inductionRendered || 'null');
    const field = document.querySelector('[data-testid="param-slider-railWidth"]');
    return d && d.t === 0 && Math.abs(d.railWidth - expected) < 1e-7 &&
      field && Math.abs(Number(field.value) - expected) < 1e-7;
  }, { id: CANVAS(false), expected: expectedWidth }, { timeout: 5000 });
  const after = await readState(page, false);
  assert.equal(after.t, 0, 'geometry gesture must not rewrite or advance the simulation history');
  assert.ok(close(after.railWidth, expectedWidth, 1e-7), 'actual painted rod geometry must follow the pointer grip');
  return {
    gesture: 'native pointer drag on the painted rod-1 endpoint',
    worldStart: { x: worldX, y: 0.5 },
    worldEnd: { x: worldX, y: expectedWidth / 2 },
    renderedRailWidth: after.railWidth,
    initialOnly: after.t === 0
  };
}

function inputsFrom(read) {
  return {
    magneticB: read.magneticB,
    railWidth: read.railWidth,
    mass1: read.mass1,
    resistorR: read.resistorR,
    rodResistance1: read.rodResistance1,
    v1Initial: read.v1Initial,
    externalForce: read.externalForce,
    frictionMu: read.frictionMu,
    inclineDeg: read.inclineDeg,
    ...(read.load === 'capacitor' ? { capacitance: read.capacitance } : { batteryEmf: read.batteryEmf })
  };
}

function capacitorOracle(p, t) {
  const b = p.magneticB * p.railWidth;
  const R = p.resistorR + p.rodResistance1;
  const m = p.mass1;
  const C = p.capacitance;
  const v0 = p.v1Initial;
  const tau = m * C * R / (m + b * b * C);
  const i0 = b * v0 / R;
  const e = Math.exp(-t / tau);
  const q = i0 * tau * (1 - e);
  const v = v0 - b * q / m;
  const x = 1 + v0 * t - (b / m) * i0 * tau * (t - tau * (1 - e));
  const kinetic = 0.5 * m * v * v;
  const capacitor = q * q / (2 * C);
  const joule = 0.5 * i0 * i0 * R * tau * (1 - Math.exp(-2 * t / tau));
  return { b, R, tau, i0, q, v, x, current: i0 * e, kinetic, capacitor, joule };
}

function batteryOracle(p, t) {
  const b = p.magneticB * p.railWidth;
  const R = p.resistorR + p.rodResistance1;
  const m = p.mass1;
  const E = p.batteryEmf;
  const tau = m * R / (b * b);
  const vInf = E / b;
  const e = Math.exp(-t / tau);
  const v = vInf * (1 - e);
  const current = E / R * e;
  const x = 1 + vInf * (t - tau * (1 - e));
  const kinetic = 0.5 * m * v * v;
  const sourceWork = E * (E / R) * tau * (1 - e);
  const joule = (E * E / R) * tau / 2 * (1 - Math.exp(-2 * t / tau));
  return { b, R, tau, vInf, v, current, x, kinetic, sourceWork, joule };
}

function integrateSamples(samples, R, E = 0) {
  let joule = 0;
  let work = 0;
  let charge = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const dt = b.t - a.t;
    if (!(dt > 0)) continue;
    joule += 0.5 * (a.current * a.current + b.current * b.current) * R * dt;
    work += 0.5 * E * (a.current + b.current) * dt;
    charge += 0.5 * (a.current + b.current) * dt;
  }
  return { joule, work, charge };
}

function validateSeries(row, p, samples, final) {
  assert.ok(samples.length >= 12, row.preset + ' must produce enough real rendered time samples');
  const gaps = [];
  let maxCurrentErr = 0, maxSpeedErr = 0, maxPositionErr = 0, maxKvlErr = 0;
  const checked = samples.filter((_, i) => i === 0 || i === samples.length - 1 || i % Math.max(1, Math.floor(samples.length / 12)) === 0);
  for (const s of checked) {
    const oracle = p.load === 'capacitor' ? capacitorOracle(p, s.t) : batteryOracle(p, s.t);
    maxCurrentErr = Math.max(maxCurrentErr, Math.abs(s.current - oracle.current));
    maxSpeedErr = Math.max(maxSpeedErr, Math.abs(s.v1 - oracle.v));
    maxPositionErr = Math.max(maxPositionErr, Math.abs(s.x1 - oracle.x));
    if (p.load === 'capacitor') {
      const q = oracle.q;
      maxKvlErr = Math.max(maxKvlErr, Math.abs(oracle.b * s.v1 - s.current * oracle.R - q / p.capacitance));
    } else {
      maxKvlErr = Math.max(maxKvlErr, Math.abs(p.batteryEmf - s.current * oracle.R - oracle.b * s.v1));
    }
  }
  for (let i = 1; i < samples.length; i++) gaps.push(samples[i].t - samples[i - 1].t);
  const quadrature = integrateSamples(samples, p.resistorR + p.rodResistance1,
    p.load === 'battery' ? p.batteryEmf : 0);
  const endOracle = p.load === 'capacitor'
    ? capacitorOracle(p, final.t)
    : batteryOracle(p, final.t);
  const kineticActual = 0.5 * p.mass1 * final.v1 * final.v1;
  const energyResidual = p.load === 'capacitor'
    ? kineticActual + endOracle.capacitor + quadrature.joule - 0.5 * p.mass1 * p.v1Initial * p.v1Initial
    : kineticActual + quadrature.joule - quadrature.work;

  assert.ok(maxCurrentErr <= 0.04 + 0.025 * Math.max(...checked.map(s => Math.abs(
    (p.load === 'capacitor' ? capacitorOracle(p, s.t) : batteryOracle(p, s.t)).current
  ))), row.preset + ' rendered current must match the independently derived transient');
  assert.ok(maxSpeedErr <= 0.015, row.preset + ' rendered velocity must match the independent ODE solution');
  assert.ok(maxPositionErr <= 0.025, row.preset + ' rendered displacement must match the independent integral of velocity');
  assert.ok(maxKvlErr <= 0.06, row.preset + ' must preserve the signed Faraday/Kirchhoff loop equation');
  assert.ok(Math.abs(energyResidual) <= (p.load === 'capacitor' ? 0.06 : 0.18),
    row.preset + ' sampled electrical work and mechanical/storage energy must close');

  if (p.load === 'capacitor') {
    const qIntegrated = quadrature.charge;
    assert.ok(close(qIntegrated, endOracle.q, 0.025, 0.02),
      'measured current integral must agree with capacitor charge from the independent transient');
    assert.ok(final.current > 0, 'passive motional emf must charge the capacitor in the stock direction');
    assert.ok(final.v1 < p.v1Initial, 'the Lenz-law back-reaction must reduce the initial rod speed');
  } else {
    assert.ok(final.current > 0, 'battery-drive current must initially supply positive work');
    assert.ok(final.current < p.batteryEmf / (p.resistorR + p.rodResistance1),
      'back-emf must reduce current below its zero-speed source value');
    assert.ok(final.v1 > 0 && final.v1 < p.batteryEmf / endOracle.b,
      'the driven rod must accelerate toward, without overshooting, the motional-emf terminal speed');
    assert.ok(quadrature.work > 0 && quadrature.joule > 0,
      'battery work and Joule dissipation must be positive in this powered case');
  }

  return {
    samples: samples.length,
    maxSampleGapSeconds: gaps.length ? Math.max(...gaps) : null,
    checkedSamples: checked.length,
    maximumAbsoluteError: {
      currentA: maxCurrentErr,
      velocityMPerS: maxSpeedErr,
      positionM: maxPositionErr,
      signedKvlV: maxKvlErr
    },
    finalRendered: final,
    finalAnalytic: endOracle,
    sampledIntegrals: quadrature,
    energyClosureResidualJ: energyResidual
  };
}

async function readWebEnergyReadouts(page, p, final, physics) {
  const keys = p.load === 'capacitor'
    ? ['kineticEnergy', 'jouleHeat', 'capacitorEnergy']
    : ['kineticEnergy', 'jouleHeat', 'sourceWork'];
  const actual = {};
  for (const key of keys) {
    const field = page.getByTestId('e04-energy-' + key);
    await field.waitFor({ state: 'visible' });
    actual[key] = parseImageNumber(await field.innerText());
  }
  const kinetic = 0.5 * p.mass1 * final.v1 * final.v1;
  assert.ok(close(actual.kineticEnergy, kinetic, 0.0016), 'web K readout must reflect the actual rendered state');
  assert.ok(close(actual.jouleHeat, physics.sampledIntegrals.joule, p.load === 'capacitor' ? 0.035 : 0.08),
    'web Joule-heat readout must agree with independent integration of real I(t)^2 R samples');
  if (p.load === 'capacitor') {
    const qFromKvl = p.capacitance * (physics.finalAnalytic.b * final.v1 - final.current * physics.finalAnalytic.R);
    const capEnergy = qFromKvl * qFromKvl / (2 * p.capacitance);
    assert.ok(close(actual.capacitorEnergy, capEnergy, 0.003), 'web capacitor-energy readout must match charge recovered from signed KVL');
  } else {
    assert.ok(close(actual.sourceWork, physics.sampledIntegrals.work, 0.1),
      'web source-work readout must match independent integration of E I(t)');
  }
  return actual;
}

async function openCase(browser, site, offline, preset, fixturePath) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const pageErrors = [];
  const network = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && (offline || !r.url().startsWith(site.origin + '/'))) {
      network.push(r.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(fixturePath)).href
      : site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) await page.locator('[data-preset-id="' + preset + '"]').click();
    else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ id, presetId }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(canvas?.dataset.inductionRendered || 'null');
      return d && d.rodMode === 'single' && d.t === 0 && Number.isFinite(d.current) &&
        Number.isFinite(d.v1) && Number.isFinite(d.railWidth) &&
        (presetId === 'single-rod-capacitor' || presetId === 'single-rod-battery-drive');
    }, { id: CANVAS(offline), presetId: preset }, { timeout: 12000 });
    return { ctx, page, pageErrors, network };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}

async function runCase(browser, site, offline, config) {
  const host = offline ? 'file' : 'web';
  const fixture = path.join(OUT, 'fixtures', config.preset + '.html');
  if (offline) {
    fs.mkdirSync(path.dirname(fixture), { recursive: true });
    execFileSync(process.execPath, [
      path.resolve('apps/single-file-exporter/export.mjs'),
      '--model', MODEL, '--preset', config.preset, '--out', fixture
    ], { stdio: 'inherit' });
  }

  const opened = await openCase(browser, site, offline, config.preset, fixture);
  const { ctx, page, pageErrors, network } = opened;
  try {
    const start = await readState(page, offline);
    assert.equal(start.rodMode, 'single');
    assert.equal(start.t, 0);
    assert.ok(close(start.railWidth, 1.0, 1e-7), 'stock preset must begin with its authored one-metre rod');

    await editDirectScalar(page, offline, 'rod1-inputs', 'mass1', config.invalid.mass1, config.edit.mass1);
    const loadKey = config.load === 'capacitor' ? 'capacitance' : 'batteryEmf';
    await editDirectScalar(page, offline, 'single-load-input', loadKey,
      config.invalid[loadKey], config.edit[loadKey]);

    let geometry;
    if (offline) {
      geometry = {
        canvasHandle: 'NOT_AVAILABLE: standalone file-origin induction scope does not expose the native canvas handle path',
        inspectorFallback: 'native keyboard interaction on the actual rail-width range input'
      };
      await setRailWidthByNativeRange(page, PARAM(true, 'railWidth'), config.edit.railWidth);
    } else {
      geometry = await dragWebRodWidth(page, config.edit.railWidth);
    }

    const keys = [
      'magneticB', 'railWidth', 'mass1', 'resistorR', 'rodResistance1',
      'externalForce', 'frictionMu', 'inclineDeg', 'v1Initial'
    ];
    if (config.load === 'capacitor') keys.push('capacitance');
    else keys.push('batteryEmf');
    const read = {};
    for (const key of keys) read[key] = await readParam(page, offline, key);
    read.load = config.load;

    assert.equal(read.mass1, config.edit.mass1);
    assert.equal(read.railWidth, config.edit.railWidth);
    assert.equal(read[loadKey], config.edit[loadKey]);
    assert.equal(read.externalForce, 0);
    assert.equal(read.frictionMu, 0);
    assert.equal(read.inclineDeg, 0);
    assert.equal(read.rodResistance1, 0);
    const p = inputsFrom(read);
    assert.ok(p.magneticB > 0 && p.resistorR > 0 && p.mass1 > 0,
      'all independent physical inputs must be finite and physically in the classroom range');

    const afterEdits = await readState(page, offline);
    assert.equal(afterEdits.t, 0, 'direct edits are allowed only before simulation history begins');
    assert.ok(close(afterEdits.railWidth, p.railWidth, 1e-7));
    assert.ok(close(afterEdits.magneticB, p.magneticB, 1e-7));
    await screenshot(page, host, config.preset, 'direct-inputs-initial');

    const initialExpectedCurrent = config.load === 'capacitor'
      ? (p.magneticB * p.railWidth * p.v1Initial) / (p.resistorR + p.rodResistance1)
      : (read.batteryEmf - p.magneticB * p.railWidth * p.v1Initial) / (p.resistorR + p.rodResistance1);
    assert.ok(close(afterEdits.current, initialExpectedCurrent, 1e-6),
      'actual initial rendered current must have the correct signed Faraday/source circuit value');

    const samples = [afterEdits];
    await page.getByTestId(PLAY(offline)).click();
    const deadline = Date.now() + 24000;
    let lastT = afterEdits.t;
    while (Date.now() < deadline) {
      await page.waitForTimeout(20);
      const state = await readState(page, offline);
      if (state && Number.isFinite(state.t) && state.t > lastT + 1e-7) {
        samples.push(state);
        lastT = state.t;
      }
      if (state && state.t >= config.targetTime) break;
    }
    const lastSeen = await readState(page, offline);
    assert.ok(lastSeen && lastSeen.t >= config.targetTime,
      config.preset + ' must render a continuous transient through t=' + config.targetTime + 's, reached ' + (lastSeen?.t ?? 'none'));
    await page.getByTestId(PLAY(offline)).click();
    await page.waitForTimeout(140);
    const final = await readState(page, offline);
    assert.ok(final && final.t >= config.targetTime, 'pause must preserve the sampled physical state');

    const row = {
      host,
      model: MODEL,
      preset: config.preset,
      inputs: p,
      interactions: {
        objectLocalScalars: [
          { key: 'mass1', value: p.mass1, rejectedOutOfRange: config.invalid.mass1 },
          { key: loadKey, value: p[loadKey], rejectedOutOfRange: config.invalid[loadKey] }
        ],
        rodGeometry: geometry,
        actualInitialCurrentA: afterEdits.current,
        initialOnly: afterEdits.t === 0
      },
      physics: validateSeries({ preset: config.preset }, p, samples, final),
      webEnergyReadouts: null
    };
    if (!offline) row.webEnergyReadouts = await readWebEnergyReadouts(page, p, final, row.physics);
    await screenshot(page, host, config.preset, 'played-analytic-readback');
    if (pageErrors.length || network.length) {
      throw new Error(host + ' ' + config.preset + ' page errors/network requests: ' +
        JSON.stringify({ pageErrors, network }));
    }
    row.pageErrors = pageErrors;
    row.externalNetworkRequests = network;
    report.rows.push(row);
  } finally {
    await ctx.close();
  }
}

async function main() {
  fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
  const browser = await launchBrowser();
  let site = null;
  try {
    if (runMode === 'web' || runMode === 'both') site = await startDistServer();
    for (const config of cases) {
      if (runMode === 'web' || runMode === 'both') {
        try { await runCase(browser, site, false, config); }
        catch (e) { report.errors.push({ host: 'web', preset: config.preset, error: String(e.stack || e) }); }
      }
      if (runMode === 'offline' || runMode === 'both') {
        try { await runCase(browser, null, true, config); }
        catch (e) { report.errors.push({ host: 'file', preset: config.preset, error: String(e.stack || e) }); }
      }
    }
    if (runMode === 'both') {
      const comparable = report.rows.map(row => ({
        host: row.host,
        preset: row.preset,
        inputs: row.inputs,
        initialCurrentA: row.interactions.actualInitialCurrentA
      }));
      for (const config of cases) {
        const web = comparable.find(row => row.host === 'web' && row.preset === config.preset);
        const file = comparable.find(row => row.host === 'file' && row.preset === config.preset);
        assert.ok(web && file, config.preset + ' must have actual web and file-origin results');
        assert.deepEqual(web.inputs, file.inputs, config.preset + ' inputs must match across hosts');
        assert.ok(close(web.initialCurrentA, file.initialCurrentA, 1e-8),
          config.preset + ' initial physical current must match across hosts');
      }
    }
    if (report.errors.length) throw new Error('E04 scoped audit failures: ' + report.errors.length);
    if (runMode === 'both' && report.rows.length !== 4) throw new Error('Expected two presets on two hosts');
    if (runMode !== 'both' && report.rows.length !== 2) throw new Error('Expected two scoped presets on one host');
    report.status = runMode === 'both' ? 'PASS_SCOPED_WEB_FILE' : 'PASS_SCOPED_' + runMode.toUpperCase();
    report.finishedAt = new Date().toISOString();
    console.log('E04 SCOPED DIRECT CLASSROOM AUDIT: ' + report.status);
  } finally {
    report.finishedAt ||= new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    if (site) await new Promise((resolve, reject) =>
      site.server.close(error => error ? reject(error) : resolve()));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
