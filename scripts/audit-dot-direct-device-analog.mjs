import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'web';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-device-analog.mjs [web|offline|both]');
}
if (runMode === 'both') {
  for (const phase of ['web', 'offline']) {
    execFileSync(process.execPath, [path.resolve(process.argv[1]), phase], {
      stdio: 'inherit',
      env: process.env
    });
  }
  const web = JSON.parse(fs.readFileSync('artifacts/dot-direct-device-analog-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/dot-direct-device-analog-offline/report.json', 'utf8'));
  const comparable = report => report.rows.map(row => ({
    model: row.model,
    preset: row.preset,
    inputs: row.inputs,
    expected: row.expected,
    rendered: row.rendered
  }));
  assert.deepEqual(web.errors, []);
  assert.deepEqual(file.errors, []);
  assert.equal(web.rows.length, 2);
  assert.equal(file.rows.length, 2);
  assert.deepEqual(comparable(web), comparable(file),
    'Hall and flowmeter inputs, analytic signed readbacks, and rendered results must match between web and file://');
  fs.mkdirSync('artifacts/dot-direct-device-analog', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-device-analog/summary.json', JSON.stringify({
    source: process.env.GITHUB_SHA || null,
    status: 'PASS_SCOPED',
    scope: ['hall-sensor', 'em-flowmeter'],
    comparison: 'actual edited local scalar + independent signed/magnitude oracle + rendered readback agree across web and file://',
    web: 'artifacts/dot-direct-device-analog-web/report.json',
    offline: 'artifacts/dot-direct-device-analog-offline/report.json',
    rows: web.rows.length,
    errors: []
  }, null, 2));
  console.log('S02 HALL/FLOWMETER WEB + FILE PARITY: PASS');
  process.exit(0);
}

const offline = runMode === 'offline';
const out = 'artifacts/dot-direct-device-analog-' + (offline ? 'offline' : 'web');
const offlineHall = process.env.PF_S02_HALL_OFFLINE_HTML || 'artifacts/direct-offline-html/s02-hall.html';
const offlineFlow = process.env.PF_S02_FLOW_OFFLINE_HTML || 'artifacts/direct-offline-html/s02-flowmeter.html';
fs.mkdirSync(out, { recursive: true });
const report = {
  source: process.env.GITHUB_SHA || null,
  offline,
  fixtureFiles: offline ? { hall: offlineHall, flowmeter: offlineFlow } : null,
  scope: ['hall-sensor', 'em-flowmeter'],
  rows: [],
  images: [],
  errors: []
};
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const close = (a, b, tolerance = 1e-8) => Number.isFinite(a) && Math.abs(a - b) <= tolerance;
const readFrame = async page => page.getByTestId(canvasId).evaluate(el =>
  JSON.parse(el.dataset.deviceRendered || 'null'));

async function open(preset, modelDevice, html) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(message.text());
  });
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.errors.push('non-local request: ' + request.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(html)).href
      : site.origin + '/PhysForge/?model=stse-em-devices-suite';
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'stse-em-devices-suite');
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ id, device }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const frame = JSON.parse(canvas?.dataset.deviceRendered || 'null');
      return frame?.device === device && (frame.demoTime??frame.outerTime) === 0;
    }, { id: canvasId, device: modelDevice });
    return { ctx, page };
  } catch (error) {
    await ctx.close();
    throw error;
  }
}

async function screenshot(page, filename) {
  const bytes = await page.screenshot({ path: path.join(out, filename) });
  report.images.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function readNumber(page, key) {
  const field = page.getByTestId(paramId(key));
  await field.waitFor({ state: 'attached' });
  return Number(await field.inputValue());
}
async function readLocalSelect(page, group, key) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  await trigger.waitFor({ state: 'visible' });
  await trigger.click();
  const field = page.getByTestId('direct-scalar-value-' + key);
  await field.waitFor({ state: 'visible' });
  const value = await field.inputValue();
  await trigger.click();
  return value;
}
async function editLocalScalar(page, group, key, invalidValue, validValue) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  await trigger.waitFor({ state: 'visible' });
  const bounds = await trigger.boundingBox();
  assert.ok(bounds && bounds.width >= 24 && bounds.height >= 28,
    group + ' apparatus-local input must be visible in the rendered scene');
  await trigger.click();
  const field = page.getByTestId('direct-scalar-value-' + key);
  await field.waitFor({ state: 'visible' });
  await field.fill(String(invalidValue));
  assert.equal(await field.evaluate(element => element.validity.valid), false,
    key + ' must reject an out-of-range classroom value');
  await field.fill(String(validValue));
  await screenshot(page, group + '-' + key + '-editor.png');
  await field.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  const inspector = page.getByTestId(paramId(key));
  await page.waitForFunction(({ id, value }) =>
    Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value,
  { id: paramId(key), value: validValue });
  assert.equal(Number(await inspector.inputValue()), validValue,
    'the physical local edit must reach the authoritative model parameter');
}

async function auditHallSensor() {
  const preset = 'hall-electron-vs-hole';
  const { ctx, page } = await open(preset, 'hall-sensor', offlineHall);
  try {
    await editLocalScalar(page, 'hall-material-inputs', 'hallCurrentA', 8.5, 4.0);
    const inputs = {
      currentA: await readNumber(page, 'hallCurrentA'),
      magneticFieldT: await readNumber(page, 'bFieldT'),
      densityPerM3: await readNumber(page, 'hallDensityPerM3'),
      thicknessM: await readNumber(page, 'hallThicknessM'),
      carrierType: await readLocalSelect(page, 'hall-material-inputs', 'carrierType')
    };
    const chargeSign = inputs.carrierType === 'electron' ? -1 : inputs.carrierType === 'hole' ? 1 : NaN;
    assert.ok(Number.isFinite(chargeSign), 'preset must expose a signed Hall carrier type');
    const expectedMv = chargeSign * inputs.currentA * inputs.magneticFieldT /
      (Math.max(1e20, inputs.densityPerM3) * 1.602176634e-19 * Math.max(1e-5, inputs.thicknessM)) * 1000;
    const rendered = await page.waitForFunction(id => {
      const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.deviceRendered || 'null');
      return frame?.device === 'hall-sensor' && (frame.demoTime??frame.outerTime) === 0 &&
        Number.isFinite(frame.hallVoltageMv) ? frame : false;
    }, canvasId).then(handle => handle.jsonValue());
    assert.equal(inputs.carrierType, 'electron', 'the representative Hall case must retain the N-type electron preset');
    assert.ok(expectedMv < 0 && rendered.hallVoltageMv < 0,
      'with +x conventional current, +z field, and electron carriers, U=Vlower−Vupper must be negative');
    assert.ok(close(rendered.hallCurrentA, inputs.currentA));
    assert.ok(close(rendered.hallVoltageMv, expectedMv),
      'rendered signed Hall voltage must match U_H=−IB/(ned)');
    report.rows.push({
      model: 'S02 stse-em-devices-suite / Hall sensor',
      device: 'hall-sensor',
      preset,
      edit: { group: 'hall-material-inputs', key: 'hallCurrentA', value: inputs.currentA, rejectedOutOfRange: 8.5 },
      oracle: 'U_H = s I B/(n e d), U=V_lower−V_upper; s=−1 for electron carriers',
      inputs,
      expected: { hallVoltageMv: expectedMv },
      rendered: { hallCurrentA: rendered.hallCurrentA, hallVoltageMv: rendered.hallVoltageMv },
      initialEpoch: (rendered.demoTime??rendered.outerTime) === 0,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
    await screenshot(page, 'hall-electron-signed-voltage.png');
  } finally {
    await ctx.close();
  }
}

async function auditFlowmeter() {
  const preset = 'flowmeter-open-circuit';
  const { ctx, page } = await open(preset, 'em-flowmeter', offlineFlow);
  try {
    await editLocalScalar(page, 'flowmeter-inputs', 'flowDiameterM', 0.65, 0.25);
    const inputs = {
      magneticFieldT: await readNumber(page, 'bFieldT'),
      speedMps: await readNumber(page, 'particleSpeedMps'),
      diameterM: await readNumber(page, 'flowDiameterM')
    };
    const expectedVoltageMv = inputs.magneticFieldT * inputs.diameterM * inputs.speedMps * 1000;
    const expectedRate = Math.PI * inputs.diameterM ** 2 * inputs.speedMps / 4;
    const rendered = await page.waitForFunction(id => {
      const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.deviceRendered || 'null');
      return frame?.device === 'em-flowmeter' && (frame.demoTime??frame.outerTime) === 0 &&
        Number.isFinite(frame.flowVoltageMv) && Number.isFinite(frame.flowRateM3ps) ? frame : false;
    }, canvasId).then(handle => handle.jsonValue());
    assert.ok(inputs.magneticFieldT > 0 && inputs.speedMps > 0 && inputs.diameterM > 0);
    assert.ok(expectedVoltageMv > 0 && rendered.flowVoltageMv > 0,
      'with +z field and +x flow, U=Vlower−Vupper must be positive');
    assert.ok(close(rendered.flowVoltageMv, expectedVoltageMv),
      'rendered motional voltage must match U=BDv');
    assert.ok(close(rendered.flowRateM3ps, expectedRate),
      'rendered volume flow must match circular cross-section area times mean speed');
    report.rows.push({
      model: 'S02 stse-em-devices-suite / electromagnetic flowmeter',
      device: 'em-flowmeter',
      preset,
      edit: { group: 'flowmeter-inputs', key: 'flowDiameterM', value: inputs.diameterM, rejectedOutOfRange: 0.65 },
      oracle: 'U=BDv, Q=(πD²/4)v, with U=V_lower−V_upper and +x flow through +z field',
      inputs,
      expected: { flowVoltageMv: expectedVoltageMv, flowRateM3ps: expectedRate },
      rendered: { flowVoltageMv: rendered.flowVoltageMv, flowRateM3ps: rendered.flowRateM3ps },
      initialEpoch: (rendered.demoTime??rendered.outerTime) === 0,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
    await screenshot(page, 'flowmeter-positive-voltage-and-rate.png');
  } finally {
    await ctx.close();
  }
}

try {
  await auditHallSensor();
  await auditFlowmeter();
  assert.equal(report.rows.length, 2);
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.error = String(error.stack ?? error);
  throw error;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise((resolve, reject) =>
    site.server.close(error => error ? reject(error) : resolve()));
}
