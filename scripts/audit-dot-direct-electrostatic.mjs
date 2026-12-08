import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-electrostatic');
const singlefiles = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const canvasFor = variant => variant === 'web' ? 'simulation-canvas' : 'sf-canvas';
const offlineFile = variant => variant === 'web' ? null : singlefiles;
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  products: {},
  rows: {},
  parity: {},
  images: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const near = (actual, expected, tolerance = 1e-7) =>
  Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
function assertNear(actual, expected, label, tolerance = 1e-7) {
  assert.ok(near(actual, expected, tolerance),
    label + ': expected ' + expected + ', got ' + actual + ' (tolerance ' + tolerance + ')');
}
function finitePositive(x) { return Math.max(1e-9, Number(x)); }
function assertNoConsoleLeak(errors, external, failed) {
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  assert.deepEqual(failed, []);
}
function coulombOracle(frame) {
  // Independent Coulomb superposition in the model's stated normalized units.
  const x = frame.px, y = frame.py, softeningSq = 1e-4;
  let phi = 0, Ex = 0, Ey = 0;
  for (const charge of [
    { q: frame.q1MicroC, x: -1.2, y: 0 },
    { q: frame.q2MicroC, x: 1.2, y: 0 }
  ]) {
    const dx = x - charge.x, dy = y - charge.y;
    const r2 = dx * dx + dy * dy + softeningSq, r = Math.sqrt(r2);
    phi += charge.q / r;
    Ex += charge.q * dx / (r2 * r);
    Ey += charge.q * dy / (r2 * r);
  }
  return { phi, Ex, Ey, eMag: Math.hypot(Ex, Ey) };
}
function transformerOracle(frame) {
  // Independent RMS phasor/load-conductance solution for the ideal two-secondary
  // network with a finite primary series resistor; not a time-domain transient.
  const n1 = finitePositive(frame.n1Ratio);
  const n2 = finitePositive(frame.n2Ratio);
  const n3 = finitePositive(frame.n3Ratio);
  const U = Math.max(0, frame.sourceU0);
  const R0 = Math.max(0, frame.primaryR0);
  const G2 = Math.max(0, frame.parallelUsersCount) / finitePositive(frame.loadR2);
  const G3 = frame.branch3Closed ? 1 / finitePositive(frame.loadR3) : 0;
  const G = (n2 / n1) ** 2 * G2 + (n3 / n1) ** 2 * G3;
  const u1 = U / (1 + R0 * G), i1 = u1 * G;
  const u2 = u1 * n2 / n1, u3 = u1 * n3 / n1;
  const i2 = u2 * G2, i3 = u3 * G3;
  const p2W = u2 * i2, p3W = u3 * i3, pOutW = p2W + p3W;
  const pInW = U * i1;
  return {
    operatingPointValid: 1, u1, i1, u2, i2, u3, i3, p2W, p3W, pOutW,
    pInW, pTransformerInW: u1 * i1, pLineLossW: i1 * i1 * R0,
    voltageDropV: i1 * R0, efficiency: pInW > 0 ? pOutW / pInW : 0
  };
}
function compareFields(actual, expected, keys, label) {
  for (const key of keys) {
    if (typeof expected[key] === 'number') assertNear(actual[key], expected[key], label + '.' + key, 1e-7);
    else assert.equal(actual[key], expected[key], label + '.' + key);
  }
}
async function readFrame(page, canvasId, datasetKey) {
  return page.getByTestId(canvasId).evaluate((canvas, key) => JSON.parse(canvas.dataset[key] || 'null'), datasetKey);
}
async function capture(page, file) {
  const bytes = await page.screenshot({ path: path.join(out, file), animations: 'disabled' });
  report.images.push({ file, sha256: hash(bytes), bytes: bytes.length });
}
async function captureCanvas(page, canvasId, file) {
  const bytes = await page.getByTestId(canvasId).screenshot({ path: path.join(out, file), animations: 'disabled' });
  report.images.push({ file, sha256: hash(bytes), bytes: bytes.length });
}
function mapWorldToPage(canvasBox, view, world) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
async function assertDirectAnchor(page, canvasId, viewKey, groupId, world, maxDistance) {
  const canvas = page.getByTestId(canvasId);
  const view = await canvas.evaluate((el, key) => JSON.parse(el.dataset[key] || 'null'), viewKey);
  assert.ok(view && Number.isFinite(view.scale), viewKey + ' viewport data is present');
  const canvasBox = await canvas.boundingBox();
  const button = page.getByTestId('direct-scalar-' + groupId);
  await button.waitFor({ state: 'visible' });
  const buttonBox = await button.boundingBox();
  assert.ok(canvasBox && buttonBox, 'canvas and local control have measurable bounds');
  const target = mapWorldToPage(canvasBox, view, world);
  const buttonCenter = { x: buttonBox.x + buttonBox.width / 2, y: buttonBox.y + buttonBox.height / 2 };
  const distance = Math.hypot(buttonCenter.x - target.x, buttonCenter.y - target.y);
  assert.ok(distance <= maxDistance,
    groupId + ' is not near its visible apparatus anchor: ' + JSON.stringify({ target, buttonCenter, distance }));
  return { world, targetPagePx: target, buttonPagePx: buttonBox, distancePx: distance, view };
}
async function e08LoadResistorPixelWitness(page, canvasId) {
  const canvas = page.getByTestId(canvasId);
  const witness = await canvas.evaluate(el => {
    const v = JSON.parse(el.dataset.transformerView || 'null');
    const rect = el.getBoundingClientRect();
    const ctx = el.getContext('2d');
    if (!v || !ctx || !rect.width || !rect.height) return { pixels: 0, unavailable: true };
    const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
    const toPixel = (x, y) => ({
      x: (0.45 * v.width + v.offsetX + x * ppm) * el.width / v.width,
      y: (0.50 * v.height + v.offsetY - y * ppm) * el.height / v.height
    });
    // R3 is the drawn resistor body, centered at (2.75,-0.63), dimensions 0.18×0.30.
    const box = { left: 2.66, right: 2.84, top: -0.48, bottom: -0.78 };
    const a = toPixel(box.left, box.top), b = toPixel(box.right, box.bottom);
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - 4));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - 4));
    const x1 = Math.min(el.width - 1, Math.ceil(Math.max(a.x, b.x) + 4));
    const y1 = Math.min(el.height - 1, Math.ceil(Math.max(a.y, b.y) + 4));
    const data = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1).data;
    let loadTonePixels = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      if (g > 60 && g > r * 1.25 && g > b * 1.03) loadTonePixels++;
    }
    return { pixels: loadTonePixels, region: { x0, y0, x1, y1 }, expectedWorldRect: box };
  });
  assert.ok(witness.pixels >= 8, 'actual load-toned R3 body pixels are visible at its physical box: ' + JSON.stringify(witness));
  return witness;
}
async function openVariant(browser, site, variant, model, preset, file) {
  const offline = variant === 'file';
  const canvasId = canvasFor(variant);
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false,
    offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push(variant + '/' + model + ': ' + error.message));
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
        (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + '/' + model + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + '/' + model + ': ' + response.status() + ' ' + response.url());
  });
  const url = offline ? pathToFileURL(file).href : site.origin + '/PhysForge/?model=' + encodeURIComponent(model);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (offline) {
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), model);
    await page.locator('[data-preset-id="' + preset + '"]').click();
  } else {
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
    await page.getByTestId('preset-select').selectOption(preset);
  }
  const datasetKey = model === 'em-electrostatic-field' ? 'electroRendered' : 'transformerRendered';
  await page.waitForFunction(({ id, key, mode }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const frame = JSON.parse(canvas?.dataset[key] || 'null');
    return frame && frame.t === 0 && frame.mode === mode;
  }, { id: canvasId, key: datasetKey, mode: model === 'em-electrostatic-field' ? 'dipole-point-charges' : 'multi-tap-transformer' });
  return { page, context, canvasId, datasetKey, offline, model, preset, variant };
}
async function verifyInitialOnly(page, canvasId, datasetKey, directGroupId, offline) {
  const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause').first();
  const trigger = page.getByTestId('direct-scalar-' + directGroupId);
  await play.click();
  await page.waitForFunction(({ id, key }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset[key] || 'null');
    return frame && frame.t > 0.05;
  }, { id: canvasId, key: datasetKey });
  await trigger.waitFor({ state: 'hidden' });
  await play.click();
  assert.equal(await trigger.isVisible(), false, 'a paused noninitial frame must not expose an initial-only editor');
  if (offline) await page.getByRole('button', { name: '复位', exact: true }).click();
  else await page.getByTestId('btn-reset').first().click();
  await page.waitForFunction(({ id, key }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset[key] || 'null');
    return frame && frame.t === 0;
  }, { id: canvasId, key: datasetKey });
  await trigger.waitFor({ state: 'visible' });
  return { runningEditorHidden: true, pausedLateEditorHidden: true, resetReturnsToInitialEditor: true };
}
async function editScalar(run, groupId, key, invalidValue, value) {
  const trigger = run.page.getByTestId('direct-scalar-' + groupId);
  await trigger.waitFor({ state: 'visible' });
  await trigger.click();
  const input = run.page.getByTestId('direct-scalar-value-' + key);
  await input.waitFor({ state: 'visible' });
  await input.fill(String(invalidValue));
  assert.equal(await input.evaluate(el => el.validity.valid), false, key + ' rejects an out-of-range value');
  await input.fill(String(value));
  const screenshot = run.variant + '-' + run.model + '-editor.png';
  await capture(run.page, screenshot);
  await input.press('Enter');
  await run.page.waitForFunction(({ id, datasetKey, key, value }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset[datasetKey] || 'null');
    return frame && Math.abs(Number(frame[key]) - value) < 1e-9 && frame.t === 0;
  }, { id: run.canvasId, datasetKey: run.datasetKey, key, value: Number(value) });
  return input;
}
async function runE01(browser, site, variant, file) {
  const run = await openVariant(browser, site, variant, 'em-electrostatic-field', 'dipole-opposite-charges', file);
  try {
    const { page, canvasId, datasetKey, offline } = run;
    const before = await readFrame(page, canvasId, datasetKey);
    assert.equal(before.mode, 'dipole-point-charges');
    assertNear(before.testChargeRatio, 0.4, 'E01 preset η');
    assertNear(before.px, -2.2, 'E01 initial x');
    assertNear(before.py, 0.9, 'E01 initial y');
    const fieldBefore = coulombOracle(before);
    for (const key of ['phi', 'Ex', 'Ey', 'eMag']) assertNear(before[key], fieldBefore[key], 'E01 pre-edit Coulomb oracle.' + key);
    const beforeForce = { x: before.testChargeRatio * fieldBefore.Ex, y: before.testChargeRatio * fieldBefore.Ey };
    const anchor = await assertDirectAnchor(page, canvasId, 'electroView', 'test-charge-ratio', { x: -2.2, y: 0.9 }, 150);
    await editScalar(run, 'test-charge-ratio', 'testChargeRatio', 2.2, -0.4);
    const after = await readFrame(page, canvasId, datasetKey);
    assertNear(after.testChargeRatio, -0.4, 'E01 direct η input');
    assert.equal(after.q1MicroC, before.q1MicroC);
    assert.equal(after.q2MicroC, before.q2MicroC);
    const fieldAfter = coulombOracle(after);
    for (const key of ['phi', 'Ex', 'Ey', 'eMag']) assertNear(after[key], fieldAfter[key], 'E01 post-edit Coulomb oracle.' + key);
    assertNear(after.Ex, before.Ex, 'changing test q/m leaves source field Ex unchanged');
    assertNear(after.Ey, before.Ey, 'changing test q/m leaves source field Ey unchanged');
    const kinetic = 0.5 * (after.vx ** 2 + after.vy ** 2);
    assertNear(after.totalEnergy, kinetic + after.testChargeRatio * fieldAfter.phi, 'E01 energy with new explicit q/m');
    const afterForce = { x: after.testChargeRatio * fieldAfter.Ex, y: after.testChargeRatio * fieldAfter.Ey };
    assertNear(afterForce.x, -beforeForce.x, 'E01 signed force x reverses with signed q/m');
    assertNear(afterForce.y, -beforeForce.y, 'E01 signed force y reverses with signed q/m');
    await capture(page, variant + '-e01-point-charge-field.png');
    await captureCanvas(page, canvasId, variant + '-e01-canvas.png');
    const gating = await verifyInitialOnly(page, canvasId, datasetKey, 'test-charge-ratio', offline);
    report.rows['e01-' + variant] = {
      preset: 'dipole-opposite-charges', directGroup: 'test-charge-ratio',
      changedKey: 'testChargeRatio', value: -0.4, initialFrame: after,
      sourceFieldOracle: fieldAfter, signedForceOracle: afterForce, anchor, gating
    };
    return { frame: after, field: fieldAfter };
  } finally {
    await run.context.close();
  }
}
async function runE08(browser, site, variant, file) {
  const run = await openVariant(browser, site, variant, 'em-transformer-grid', 'primary-resistor-parallel-users', file);
  try {
    const { page, canvasId, datasetKey, offline } = run;
    const before = await readFrame(page, canvasId, datasetKey);
    assert.equal(before.mode, 'multi-tap-transformer');
    assert.equal(before.branch3Closed, true, 'R3 is an electrically loaded branch');
    assertNear(before.loadR3, 40, 'E08 preset R3');
    const metricsBefore = transformerOracle(before);
    compareFields(before, metricsBefore,
      ['operatingPointValid','u1','i1','u2','i2','u3','i3','p2W','p3W','pOutW','pInW','pTransformerInW','pLineLossW','voltageDropV','efficiency'],
      'E08 baseline independent phasor oracle');
    const resistorPixels = await e08LoadResistorPixelWitness(page, canvasId);
    const anchor = await assertDirectAnchor(page, canvasId, 'transformerView', 'e08-secondary3-load', { x: 2.75, y: -0.63 }, 210);
    await editScalar(run, 'e08-secondary3-load', 'loadR3', 105, 20);
    const after = await readFrame(page, canvasId, datasetKey);
    assert.equal(after.branch3Closed, true);
    assertNear(after.loadR3, 20, 'E08 direct load resistance');
    const metricsAfter = transformerOracle(after);
    compareFields(after, metricsAfter,
      ['operatingPointValid','u1','i1','u2','i2','u3','i3','p2W','p3W','pOutW','pInW','pTransformerInW','pLineLossW','voltageDropV','efficiency'],
      'E08 post-edit independent phasor oracle');
    assert.ok(after.p3W > before.p3W, 'lower R3 with branch closed increases its loaded secondary power in this source-limited model');
    assert.ok(after.pOutW > before.pOutW, 'total delivered secondary power increases for this tested load change');
    await capture(page, variant + '-e08-r3-load-power.png');
    await captureCanvas(page, canvasId, variant + '-e08-canvas.png');
    const play=page.getByTestId(offline?'sf-play-pause':'btn-play-pause').first();
    assert.ok(await play.isDisabled(),'analytical transformer must not enable simulation playback');
    const gating={clock:'static analytic',playDisabled:true,timeRemainsZero:after.t===0};
    assert.equal(gating.timeRemainsZero,true);
    report.rows['e08-' + variant] = {
      preset: 'primary-resistor-parallel-users', directGroup: 'e08-secondary3-load',
      changedKey: 'loadR3', from: 40, to: 20, resistorPixels,
      before: metricsBefore, after: metricsAfter, renderedAfter: after, anchor, gating,
      modelScope: 'quasistatic RMS loaded circuit; phase marker is not a transient'
    };
    return { before, after, metricsBefore, metricsAfter };
  } finally {
    await run.context.close();
  }
}
function compareParity(a, b, keys, label) {
  for (const key of keys) assertNear(a[key], b[key], label + '.' + key, 1e-8);
}
async function buildSinglefile(model, preset, file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', model,
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('singlefile export failed for ' + model + ': ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: hash(bytes) };
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'apps/web/dist/index.html is required; build the public web app before running this audit');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(singlefiles, { recursive: true });
  const e01File = path.join(singlefiles, 'e01-electrostatic.html');
  const e08File = path.join(singlefiles, 'e08-transformer.html');
  report.products.e01 = await buildSinglefile('em-electrostatic-field', 'dipole-opposite-charges', e01File);
  report.products.e08 = await buildSinglefile('em-transformer-grid', 'primary-resistor-parallel-users', e08File);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    const caseErrors=[];
    try {
    const e01Web = await runE01(browser, site, 'web', e01File);
    const e01FileRun = await runE01(browser, site, 'file', e01File);
    compareParity(e01Web.frame, e01FileRun.frame,
      ['t','testChargeRatio','px','py','vx','vy','phi','Ex','Ey','eMag','ek','totalEnergy'],
      'E01 web/file parity');
    report.parity.e01 = {
      representativeDirectScalar: true,
      mode: 'dipole-point-charges', key: 'testChargeRatio', value: -0.4,
      matchedFields: ['t','testChargeRatio','px','py','vx','vy','phi','Ex','Ey','eMag','ek','totalEnergy']
    };
    } catch(error) { caseErrors.push({model:'E01',error:String(error.stack??error)}); }
    try {
    const e08Web = await runE08(browser, site, 'web', e08File);
    const e08FileRun = await runE08(browser, site, 'file', e08File);
    compareParity(e08Web.after, e08FileRun.after,
      ['t','loadR3','u1','i1','u2','i2','u3','i3','p2W','p3W','pOutW','pInW','pTransformerInW','pLineLossW','voltageDropV','efficiency'],
      'E08 web/file parity');
    report.parity.e08 = {
      representativeDirectScalar: true,
      mode: 'multi-tap-transformer', key: 'loadR3', value: 20,
      matchedFields: ['t','loadR3','u1','i1','u2','i2','u3','i3','p2W','p3W','pOutW','pInW','pTransformerInW','pLineLossW','voltageDropV','efficiency']
    };
    } catch(error) { caseErrors.push({model:'E08',error:String(error.stack??error)}); }
    report.caseErrors=caseErrors;
    assert.equal(caseErrors.length,0,JSON.stringify(caseErrors));
    assertNoConsoleLeak(report.pageErrors, report.externalRequests, report.failedResponses);
    report.status = 'PASS';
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
