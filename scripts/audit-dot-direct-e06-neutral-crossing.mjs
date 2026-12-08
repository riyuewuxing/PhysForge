import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e06-neutral-crossing');
const exportsDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const preset = 'vortex-neutral-crossing';
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'E06 authored neutral single-particle classroom crossing through an ideal vortex-field model; no charged-particle beam, trajectory targeting, apparatus engineering, or hardware',
  preset,
  hosts: {},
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
  // Faraday field of an ideal uniform dB/dt inside radius R:
  // E_theta=-beta*r/2 inside and -beta*R^2/(2*r) outside.
  const c = 0.5 * beta * (r2 <= R * R ? 1 : R * R / r2);
  const Ex = c * y, Ey = -c * x;
  return { Ex, Ey, eVortexMag: Math.hypot(Ex, Ey) };
}
function forcePerMassOracle(frame) {
  const eta = frame.particleChargeRatio;
  const electricX = eta * frame.Ex;
  const electricY = eta * frame.Ey;
  const magneticX = eta * frame.vy * frame.bLocal;
  const magneticY = -eta * frame.vx * frame.bLocal;
  return {
    electricX, electricY, magneticX, magneticY,
    totalX: electricX + magneticX,
    totalY: electricY + magneticY
  };
}
function compareField(frame, label) {
  const expected = fieldOracle(frame.px, frame.py, frame.cylinderRadiusR, frame.bDotRate);
  for (const key of ['Ex', 'Ey', 'eVortexMag']) {
    assertNear(frame[key], expected[key], label + '.' + key);
  }
  return expected;
}
function pointFromView(canvasBox, view, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
async function checkFieldControlAnchor(page, canvasId, R, variant) {
  const canvas = page.getByTestId(canvasId);
  const view = await canvas.evaluate(el => JSON.parse(el.dataset.eddyView || 'null'));
  const box = await canvas.boundingBox();
  const control = page.getByTestId('direct-scalar-vortex-field-inputs');
  await control.waitFor({ state: 'visible' });
  const controlBox = await control.boundingBox();
  assert.ok(view && Number.isFinite(view.scale) && box && controlBox,
    variant + ': actual canvas view and local field control must have measurable geometry');
  const physicalAnchor = { x: 0, y: 0.42 * R };
  const target = pointFromView(box, view, physicalAnchor);
  const center = { x: controlBox.x + controlBox.width / 2, y: controlBox.y + controlBox.height / 2 };
  const distancePx = Math.hypot(center.x - target.x, center.y - target.y);
  assert.ok(distancePx <= 120, variant + ': local field-rate control must remain near its painted field glyph');
  return { physicalAnchor, targetPagePx: target, controlPagePx: controlBox, distancePx };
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
async function exportFixture(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', 'em-eddy-vortex-field',
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('SingleFile export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: hash(bytes) };
}
async function openCase(browser, site, variant, file) {
  const offline = variant === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block'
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
      const entry = page.locator('[data-preset-id="' + preset + '"]');
      await entry.waitFor({ state: 'visible' });
      await entry.click();
    } else {
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'em-eddy-vortex-field');
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ canvas }) => {
      const node = document.querySelector('[data-testid="' + canvas + '"]');
      const frame = JSON.parse(node?.dataset.eddyRendered || 'null');
      return frame && frame.t === 0 && frame.mode === 'betatron-vortex' &&
        Number.isFinite(frame.particleChargeRatio) && frame.cylinderRadiusR > 0;
    }, { canvas: canvasId });
    return { context, page, canvasId, offline, variant };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function editFieldRate(run, initial) {
  const trigger = run.page.getByTestId('direct-scalar-vortex-field-inputs');
  await trigger.waitFor({ state: 'visible' });
  await trigger.click();
  const input = run.page.getByTestId('direct-scalar-value-bDotRate');
  await input.waitFor({ state: 'visible' });
  const current = Number(await input.inputValue());
  assertNear(current, initial.bDotRate, run.variant + ' inspector initial field rate');
  const grid = await input.evaluate((el, value) => {
    const min = Number(el.getAttribute('min'));
    const max = Number(el.getAttribute('max'));
    const step = Number(el.getAttribute('step'));
    const base = Number.isFinite(min) ? min :
      (Number.isFinite(Number(el.defaultValue)) ? Number(el.defaultValue) : 0);
    const candidates = [];
    for (const preferred of [1, -1, 2, -2, 0.5, -0.5, 0.1, -0.1]) {
      const nearest = Math.round((preferred - base) / step);
      for (const delta of [-1, 0, 1]) {
        const candidate = Number((base + (nearest + delta) * step).toPrecision(12));
        if (candidate >= min && candidate <= max && Math.abs(candidate) > 1e-10 &&
          Math.abs(candidate - value) > 1e-10 && !candidates.includes(candidate)) candidates.push(candidate);
      }
    }
    candidates.sort((a, b) => Math.abs(a - 1) - Math.abs(b - 1));
    return { min, max, step, candidates };
  }, current);
  assert.ok(Number.isFinite(grid.min) && Number.isFinite(grid.max) &&
    Number.isFinite(grid.step) && grid.step > 0 && grid.candidates.length > 0,
    run.variant + ': actual bDotRate input exposes a distinct nonzero valid schema-grid value');
  const max = grid.max;
  const invalid = max + grid.step;
  await input.fill(String(invalid));
  assert.equal(await input.evaluate(el => el.validity.valid), false,
    run.variant + ': field rate rejects a native value above the authored schema maximum');
  const afterInvalid = await readFrame(run.page, run.canvasId);
  assert.equal(afterInvalid.t, 0, run.variant + ': invalid native input cannot advance the model');
  assertNear(afterInvalid.bDotRate, initial.bDotRate,
    run.variant + ': out-of-range field rate leaves the rendered model unchanged');
  assert.equal(afterInvalid.particleChargeRatio, 0,
    run.variant + ': rejected input preserves the neutral state');
  await input.fill(String(grid.candidates[0]));
  assert.equal(await input.evaluate(el => el.validity.valid), true,
    run.variant + ': new field rate is valid on the native HTML schema grid');
  await input.press('Enter');
  await run.page.waitForFunction(({ canvas, value }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t === 0 && Math.abs(frame.bDotRate - value) < 1e-10;
  }, { canvas: run.canvasId, value: grid.candidates[0] });
  return { ...grid, target: grid.candidates[0] };
}
async function advanceNeutral(run, initial, label) {
  const trigger = run.page.getByTestId('direct-scalar-vortex-field-inputs');
  const play = run.page.getByTestId(run.offline ? 'sf-play-pause' : 'btn-play-pause').first();
  await play.click();
  await run.page.waitForFunction(({ canvas, minTime }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t >= minTime;
  }, { canvas: run.canvasId, minTime: 0.10 });
  await play.click();
  await trigger.waitFor({ state: 'hidden' });
  const frame = await readFrame(run.page, run.canvasId);
  assert.ok(frame && frame.t >= 0.10 && frame.t <= 0.40, label + ': capture a real bounded advanced model frame');
  assert.equal(frame.particleChargeRatio, 0, label + ': the authored neutral control remains exactly q/m=0');
  assertNear(frame.vx, initial.vx, label + ' neutral horizontal velocity');
  assertNear(frame.vy, initial.vy, label + ' neutral vertical velocity');
  assertNear(frame.px, initial.px + initial.vx * frame.t, label + ' independent neutral x(t)=x0+vx0t', 3e-5);
  assertNear(frame.py, initial.py + initial.vy * frame.t, label + ' independent neutral y(t)=y0+vy0t', 3e-5);
  const field = compareField(frame, label + ' Faraday-field oracle at true rendered position');
  // The actual authored neutral stock has beta=0. Only the edited phase
  // has nonzero beta; preserve this independent negative control.
  if(initial.bDotRate===0) assertNear(field.eVortexMag,0,label+' zero authored induction');
  else assert.ok(field.eVortexMag > 1e-8,label+' nonzero edited induction around the neutral particle');
  const force = forcePerMassOracle(frame);
  for (const key of ['electricX', 'electricY', 'magneticX', 'magneticY', 'totalX', 'totalY']) {
    assertNear(force[key], 0, label + ' exact neutral force ' + key);
  }
  assertNear(frame.specificElectricWork, 0, label + ' zero specific electric work for q/m=0', 3e-8);
  assertNear(frame.specificKineticEnergy,
    0.5 * (initial.vx * initial.vx + initial.vy * initial.vy),
    label + ' constant specific kinetic energy', 3e-8);
  return { frame, field, force, advancedEditorHidden: !(await trigger.isVisible()) };
}
async function reset(run, expectedRate, label) {
  if (run.offline) await run.page.getByRole('button', { name: '复位', exact: true }).click();
  else await run.page.getByTestId('btn-reset').first().click();
  await run.page.waitForFunction(({ canvas }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + canvas + '"]')?.dataset.eddyRendered || 'null');
    return frame && frame.t === 0;
  }, { canvas: run.canvasId });
  const frame = await readFrame(run.page, run.canvasId);
  assertNear(frame.bDotRate, expectedRate, label + ' reset restores the exact expected field rate');
  await run.page.getByTestId('direct-scalar-vortex-field-inputs').waitFor({ state: 'visible' });
  return frame;
}
async function runHost(browser, site, variant, file) {
  const run = await openCase(browser, site, variant, file);
  try {
    const initial = await readFrame(run.page, run.canvasId);
    assert.equal(initial.mode, 'betatron-vortex');
    assert.equal(initial.particleChargeRatio, 0,
      variant + ': selected authored preset is a genuinely neutral point-particle classroom control');
    assert.ok(Math.hypot(initial.vx, initial.vy) > 0.05,
      variant + ': neutral stock actually crosses the field rather than remaining stationary');
    assert.ok(initial.cylinderRadiusR > 0 && initial.particleRadius >= 0);
    const anchor = await checkFieldControlAnchor(run.page, run.canvasId, initial.cylinderRadiusR, variant);
    const initialField = compareField(initial, variant + ' authored t=0 Faraday field');
    await capture(run.page, run.canvasId, variant + '-neutral-crossing-authored');
    const baselineMotion = await advanceNeutral(run, initial, variant + ' authored baseline');
    await capture(run.page, run.canvasId, variant + '-neutral-crossing-baseline-advanced');
    const baselineRate = initial.bDotRate;
    const resetBeforeEdit = await reset(run, baselineRate, variant + ' reset before direct edit');
    assertNear(resetBeforeEdit.px, initial.px, variant + ' reset x');
    assertNear(resetBeforeEdit.py, initial.py, variant + ' reset y');
    const edit = await editFieldRate(run, resetBeforeEdit);
    const edited = await readFrame(run.page, run.canvasId);
    assert.equal(edited.particleChargeRatio, 0, variant + ': native field edit did not change neutrality');
    assert.equal(edited.t, 0, variant + ': changing initial field history remains reset-only');
    assertNear(edited.bCurrent, initial.bCurrent, variant + ' field-rate edit preserves initial B(t=0)');
    assertNear(edited.px, initial.px, variant + ' field-rate edit preserves initial x');
    assertNear(edited.py, initial.py, variant + ' field-rate edit preserves initial y');
    assertNear(edited.vx, initial.vx, variant + ' field-rate edit preserves initial vx');
    assertNear(edited.vy, initial.vy, variant + ' field-rate edit preserves initial vy');
    const editedField = compareField(edited, variant + ' independently edited t=0 Faraday field');
    assert.ok(editedField.eVortexMag > 1e-8 || Math.hypot(edited.px, edited.py) === 0,
      variant + ': valid nonzero dB/dt creates a nonzero field away from the exact axis origin');
    const editedForce = forcePerMassOracle(edited);
    for (const key of ['electricX', 'electricY', 'magneticX', 'magneticY', 'totalX', 'totalY']) {
      assertNear(editedForce[key], 0, variant + ' edited field leaves neutral force ' + key);
    }
    await capture(run.page, run.canvasId, variant + '-neutral-crossing-edited-t0');
    const editedMotion = await advanceNeutral(run, edited, variant + ' edited field');
    assertNear(editedMotion.frame.vx, baselineMotion.frame.vx,
      variant + ' changing dB/dt preserves neutral vx');
    assertNear(editedMotion.frame.vy, baselineMotion.frame.vy,
      variant + ' changing dB/dt preserves neutral vy');
    await capture(run.page, run.canvasId, variant + '-neutral-crossing-edited-advanced');
    const resetAfterEdit = await reset(run, edit.target, variant + ' final reset');
    assert.equal(resetAfterEdit.particleChargeRatio, 0);
    await capture(run.page, run.canvasId, variant + '-neutral-crossing-reset');
    report.hosts[variant] = {
      preset,
      authoredInitial: initial,
      authoredInitialField: initialField,
      localFieldControlAnchor: anchor,
      baselineNeutralMotion: baselineMotion,
      nativeFieldRateEdit: edit,
      editedInitial: edited,
      editedField: editedField,
      editedNeutralMotion: editedMotion,
      resetReturnsToT0AndPreservesEditedRate: resetAfterEdit.bDotRate === edit.target,
      status: 'PASS_SCOPED'
    };
    return { initial, edited, baselineMotion: baselineMotion.frame, editedMotion: editedMotion.frame, edit };
  } finally {
    await run.context.close();
  }
}
function assertT0Parity(left, right, label) {
  for (const key of ['t', 'mode', 'bDotRate', 'bCurrent', 'bLocal', 'Ex', 'Ey', 'eVortexMag',
    'px', 'py', 'vx', 'vy', 'particleRadius', 'particleChargeRatio', 'cylinderRadiusR']) {
    if (typeof left[key] === 'number') assertNear(left[key], right[key], label + '.' + key, 1e-9);
    else assert.equal(left[key], right[key], label + '.' + key);
  }
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'apps/web/dist/index.html is required; build must come from the public runner');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  const file = path.join(exportsDir, preset + '.html');
  report.offlineFixture = await exportFixture(file);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    const web = await runHost(browser, site, 'web', file);
    const offline = await runHost(browser, site, 'file', file);
    assertT0Parity(web.initial, offline.initial, 'Web/file authored neutral preset');
    assertT0Parity(web.edited, offline.edited, 'Web/file direct field-rate edit');
    assertNear(web.edit.target, offline.edit.target, 'Web/file same schema-grid edit');
    report.parity = {
      checked: 'authored t=0 and native edited t=0 on a real Web host plus a disconnected file:// host',
      keys: ['mode', 'dB/dt', 'B(t=0)', 'induced E', 'neutral q/m', 'position', 'velocity', 'cylinder radius'],
      advancedFramesIndependentlyChecked: true
    };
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