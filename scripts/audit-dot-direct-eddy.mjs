import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-eddy');
const exportsDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const cases = [
  {
    id: 'betatron-vortex-acceleration',
    label: 'inside uniform-B region',
    radius: 1.2,
    particleRadius: 0.9,
    b0: 1.0,
    beta: 1.5,
    betaAfter: -1.5,
    eta: 1.6
  },
  {
    id: 'outer-region-1overr-decay',
    label: 'outside 1/r induced-field region',
    radius: 0.8,
    particleRadius: 1.25,
    b0: 0.5,
    beta: 2.0,
    betaAfter: -2.0,
    eta: 1.2
  }
];
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'E06 classroom-only initial vortex field scalar; no hardware/control-system use',
  cases: {},
  parity: {},
  images: [],
  errors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function fieldOracle(x, y, R, beta) {
  const r2 = x * x + y * y;
  if (r2 === 0 || R <= 0 || beta === 0) return { Ex: 0, Ey: 0, eVortexMag: 0 };
  // Faraday field of an imposed, spatially uniform dB/dt inside radius R:
  // E_theta=-beta*r/2 inside and -beta*R^2/(2*r) outside.
  const c = 0.5 * beta * (r2 <= R * R ? 1 : R * R / r2);
  const Ex = c * y, Ey = -c * x;
  return { Ex, Ey, eVortexMag: Math.hypot(Ex, Ey) };
}
function forceOracle(frame, eta) {
  const electricX = eta * frame.Ex;
  const electricY = eta * frame.Ey;
  // In the model's +z-out-of-screen convention, v x B=(vy*B,-vx*B).
  const magneticX = eta * frame.vy * frame.bLocal;
  const magneticY = -eta * frame.vx * frame.bLocal;
  return {
    electricX, electricY, magneticX, magneticY,
    totalX: electricX + magneticX,
    totalY: electricY + magneticY
  };
}
function compareOracle(frame, expected, label) {
  for (const key of ['Ex', 'Ey', 'eVortexMag']) assertNear(frame[key], expected[key], label + '.' + key);
}
function viewPoint(canvasBox, view, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
async function checkFieldAnchor(page, canvasId, variant, R) {
  const canvas = page.getByTestId(canvasId);
  const viewKey = 'eddyView';
  const view = await canvas.evaluate((el, key) => JSON.parse(el.dataset[key] || 'null'), viewKey);
  const canvasBox = await canvas.boundingBox();
  const button = page.getByTestId('direct-scalar-vortex-field-inputs');
  await button.waitFor({ state: 'visible' });
  const buttonBox = await button.boundingBox();
  assert.ok(view && Number.isFinite(view.scale) && canvasBox && buttonBox,
    variant + ': canvas, view and field scalar control are measurable');
  const target = viewPoint(canvasBox, view, { x: 0, y: 0.42 * R });
  const center = { x: buttonBox.x + buttonBox.width / 2, y: buttonBox.y + buttonBox.height / 2 };
  const distancePx = Math.hypot(center.x - target.x, center.y - target.y);
  assert.ok(distancePx <= 120,
    variant + ': scalar control must remain beside the painted B glyph, not generic controls: ' +
      JSON.stringify({ target, center, distancePx }));
  return { physicalAnchor: { x: 0, y: 0.42 * R }, targetPagePx: target, buttonPagePx: buttonBox, distancePx };
}
async function capture(page, canvasId, name) {
  const pageBytes = await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvasBytes = await page.getByTestId(canvasId).screenshot({
    path: path.join(out, name + '-canvas.png'), animations: 'disabled'
  });
  report.images.push(
    { file: name + '.png', sha256: hash(pageBytes), bytes: pageBytes.length },
    { file: name + '-canvas.png', sha256: hash(canvasBytes), bytes: canvasBytes.length }
  );
}
async function readFrame(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.eddyRendered || 'null'));
}
async function openCase(browser, site, variant, preset, file) {
  const offline = variant === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport,
    locale: 'zh-CN',
    hasTouch: false,
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(variant + '/' + preset + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(variant + '/' + preset + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + '/' + preset + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      report.failedResponses.push(variant + '/' + preset + ': ' + response.status() + ' ' + response.url());
    }
  });
  try {
    const url = offline ? pathToFileURL(file).href :
      site.origin + '/PhysForge/?model=em-eddy-vortex-field';
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), 'em-eddy-vortex-field');
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'em-eddy-vortex-field');
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ id, canvas }) => {
      const node = document.querySelector('[data-testid="' + canvas + '"]');
      const frame = JSON.parse(node?.dataset.eddyRendered || 'null');
      return frame && frame.t === 0 && frame.mode === 'betatron-vortex' &&
        frame.cylinderRadiusR === id.radius && frame.particleRadius === id.particleRadius;
    }, { id: cases.find(item => item.id === preset), canvas: canvasId });
    return { context, page, canvasId, offline, variant, preset };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function editBeta(run, target) {
  const trigger = run.page.getByTestId('direct-scalar-vortex-field-inputs');
  await trigger.waitFor({ state: 'visible' });
  await trigger.click();
  const input = run.page.getByTestId('direct-scalar-value-bDotRate');
  await input.waitFor({ state: 'visible' });
  await input.fill('3.1');
  assert.equal(await input.evaluate(el => el.validity.valid), false, 'E06 beta rejects outside-schema input');
  await input.fill(String(target));
  assert.equal(await input.evaluate(el => el.validity.valid), true, 'E06 beta is a valid 0.1 T/s grid value');
  await input.press('Enter');
  await run.page.waitForFunction(({ canvas, value }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t === 0 && Math.abs(frame.bDotRate - value) < 1e-10;
  }, { canvas: run.canvasId, value: target });
  return input;
}
async function checkInitialOnly(run) {
  const trigger = run.page.getByTestId('direct-scalar-vortex-field-inputs');
  const play = run.page.getByTestId(run.offline ? 'sf-play-pause' : 'btn-play-pause').first();
  await play.click();
  await run.page.waitForFunction(canvas => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t > 0.05;
  }, run.canvasId);
  await trigger.waitFor({ state: 'hidden' });
  await play.click();
  assert.equal(await trigger.isVisible(), false, 'paused advanced frames still forbid rewriting initial field history');
  if (run.offline) await run.page.getByRole('button', { name: '复位', exact: true }).click();
  else await run.page.getByTestId('btn-reset').first().click();
  await run.page.waitForFunction(canvas => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t === 0;
  }, run.canvasId);
  await trigger.waitFor({ state: 'visible' });
  return { runningAndPausedAdvancedEditorHidden: true, resetReturnsToInitialEditor: true };
}
async function exportSinglefile(preset, file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', 'em-eddy-vortex-field',
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('singlefile export failed for ' + preset + ': ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: hash(bytes) };
}
async function runCase(browser, site, variant, item, file) {
  const run = await openCase(browser, site, variant, item.id, file);
  try {
    const before = await readFrame(run.page, run.canvasId);
    assert.equal(before.t, 0);
    assert.equal(before.mode, 'betatron-vortex');
    assert.equal(before.cylinderRadiusR, item.radius);
    assert.equal(before.particleRadius, item.particleRadius);
    assert.equal(before.bDotRate, item.beta);
    assert.equal(before.particleChargeRatio, item.eta);
    assert.equal(before.bCurrent, item.b0);
    assert.equal(before.inCore, item.particleRadius < item.radius ? 1 : 0);
    assertNear(before.py, 0, 'initial y');
    assertNear(before.px, item.particleRadius, 'initial x');
    const initialField = fieldOracle(before.px, before.py, item.radius, item.beta);
    compareOracle(before, initialField, 'E06 ' + item.id + ' independent initial Faraday field');
    const initialForce = forceOracle(before, item.eta);
    const anchor = await checkFieldAnchor(run.page, run.canvasId, variant, item.radius);
    await capture(run.page, run.canvasId, variant + '-' + item.id + '-before');
    await editBeta(run, item.betaAfter);
    const after = await readFrame(run.page, run.canvasId);
    assert.equal(after.t, 0, 'direct edit resets to the defined initial-condition surface only');
    assertNear(after.bDotRate, item.betaAfter, 'edited dB/dt');
    assertNear(after.bCurrent, item.b0, 'B(t=0) is independent of edited dB/dt');
    assert.equal(after.px, before.px);
    assert.equal(after.py, before.py);
    assert.equal(after.vx, before.vx);
    assert.equal(after.vy, before.vy);
    assertNear(after.bLocal, before.bLocal, 'local magnetic field remains fixed at t=0');
    const changedField = fieldOracle(after.px, after.py, item.radius, item.betaAfter);
    compareOracle(after, changedField, 'E06 ' + item.id + ' independent edited Faraday field');
    assertNear(changedField.Ex, -initialField.Ex, 'signed E_x reverses with dB/dt');
    assertNear(changedField.Ey, -initialField.Ey, 'signed E_y reverses with dB/dt');
    assertNear(changedField.eVortexMag, initialField.eVortexMag, 'field magnitude remains symmetric on beta sign reversal');
    const changedForce = forceOracle(after, item.eta);
    assertNear(changedForce.magneticX, initialForce.magneticX, 'magnetic x-force unchanged at fixed B and velocity');
    assertNear(changedForce.magneticY, initialForce.magneticY, 'magnetic y-force unchanged at fixed B and velocity');
    assertNear(changedForce.electricX, -initialForce.electricX, 'electric x-force reverses with dB/dt');
    assertNear(changedForce.electricY, -initialForce.electricY, 'electric y-force reverses with dB/dt');
    if (item.particleRadius > item.radius) {
      assert.equal(after.bLocal, 0, 'outside the finite magnetized cylinder, local B is zero');
      assertNear(changedField.eVortexMag, Math.abs(item.betaAfter) * item.radius ** 2 / (2 * item.particleRadius),
        'outside E field follows enclosed magnetic-flux 1/r law');
      assertNear(changedForce.totalX, 0, 'outside magnetic region there is no Lorentz magnetic force');
    } else {
      assert.ok(after.bLocal !== 0, 'particle remains in the interior where the imposed B is nonzero');
    }
    await capture(run.page, run.canvasId, variant + '-' + item.id + '-after');
    const gating = await checkInitialOnly(run);
    report.cases[variant + '/' + item.id] = {
      label: item.label, preset: item.id, changed: { bDotRate: [item.beta, item.betaAfter] },
      initialRendered: before, editedRendered: after,
      independentInitialField: initialField, independentEditedField: changedField,
      initialForcePerMass: initialForce, editedForcePerMass: changedForce,
      fieldAnchor: anchor, gating,
      status: 'PASS_SCOPED'
    };
    return { frame: after, field: changedField, force: changedForce };
  } finally {
    await run.context.close();
  }
}
function compareParity(left, right, label) {
  const keys = ['t', 'bDotRate', 'bCurrent', 'bLocal', 'Ex', 'Ey', 'eVortexMag', 'px', 'py', 'vx', 'vy',
    'particleRadius', 'particleSpeed', 'specificKineticEnergy', 'specificElectricWork',
    'specificEnergyResidual', 'inCore', 'boundaryAmbiguous'];
  for (const key of keys) assertNear(left[key], right[key], label + '.' + key, 1e-9);
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'apps/web/dist/index.html is required; use the public web build before this audit');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  const files = new Map();
  for (const item of cases) {
    const file = path.join(exportsDir, item.id + '.html');
    report['export-' + item.id] = await exportSinglefile(item.id, file);
    files.set(item.id, file);
  }
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const item of cases) {
      const web = await runCase(browser, site, 'web', item, files.get(item.id));
      const file = await runCase(browser, site, 'file', item, files.get(item.id));
      compareParity(web.frame, file.frame, item.id + ' web/file E06 physics parity');
      report.parity[item.id] = {
        checkedAtInitialCondition: true,
        selectedAndEditedPreset: item.id,
        key: 'bDotRate',
        value: item.betaAfter,
        matchedRenderedFields: ['t', 'bDotRate', 'bCurrent', 'bLocal', 'Ex', 'Ey', 'eVortexMag', 'px', 'py',
          'vx', 'vy', 'particleRadius', 'particleSpeed', 'specificKineticEnergy', 'specificElectricWork',
          'specificEnergyResidual', 'inCore', 'boundaryAmbiguous']
      };
    }
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.externalRequests, []);
    assert.deepEqual(report.failedResponses, []);
    report.status = 'PASS_SCOPED';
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
