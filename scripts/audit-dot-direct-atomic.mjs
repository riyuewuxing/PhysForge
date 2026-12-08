import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Scoped N01/N02 classroom physics audit. It exercises only visible-light
// photoelectric effect and the Bohr hydrogen teaching spectrum. No Rutherford
// operating procedure, radioactive source, hardware, deployment, or Actions.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.resolve(ROOT, 'artifacts/dot-direct-atomic');
const HC_EV_NM = 1239.8419843320026;
const ELECTRON_WORK_NA_EV = 2.36;
const BOHR_RYDBERG_EV = 13.6;
const BOHR_PHOTON_TOLERANCE_EV = 0.005;
const PROBE_RAIL = { x: 0.43, y: -3.55, w: 1.72, min: 5, max: 15 };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PF_DIRECT_ATOMIC_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function close(name, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), name + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    name + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function photoOracle(wavelengthNm, workFunctionEv) {
  assert.ok(Number.isFinite(wavelengthNm) && wavelengthNm > 0, 'finite positive wavelength required');
  const photonEnergyEv = HC_EV_NM / wavelengthNm;
  const maxKineticEv = Math.max(0, photonEnergyEv - workFunctionEv);
  return { wavelengthNm, workFunctionEv, photonEnergyEv, maxKineticEv,
    cutoffWavelengthNm: HC_EV_NM / workFunctionEv,
    thresholdPassed: photonEnergyEv > workFunctionEv };
}
function assertPhotoPhysics(rendered, wavelengthNm, label) {
  const oracle = photoOracle(wavelengthNm, ELECTRON_WORK_NA_EV);
  assert.ok(rendered && rendered.mode === 'photoelectric', label + ' missing photoelectric rendered state');
  assert.ok(wavelengthNm >= 380 && wavelengthNm <= 780, label + ' must stay in visible light');
  close(label + ' independent photon energy hc/lambda', rendered.photonEnergyEv, oracle.photonEnergyEv, 2e-9);
  close(label + ' independent Na work function', rendered.workFunctionEv, oracle.workFunctionEv, 1e-12);
  close(label + ' independent Einstein maximum kinetic energy', rendered.maxKineticEv, oracle.maxKineticEv, 2e-9);
  close(label + ' independent stopping potential in volts', rendered.stoppingVoltageV, oracle.maxKineticEv, 2e-9);
  close(label + ' independent cutoff wavelength', rendered.cutoffWavelengthNm, oracle.cutoffWavelengthNm, 2e-8);
  assert.equal(rendered.thresholdPassed, 1, label + ' should be above the Na threshold');
  assert.equal(rendered.emissionActive, 1, label + ' should emit at nonzero intensity');
  assert.equal(rendered.stoppingDefined, 1, label + ' should define a stopping voltage');
  return oracle;
}
function bohrEnergyEv(n) { return -BOHR_RYDBERG_EV / (n * n); }
function bohrTransitionEv(upperN) { return BOHR_RYDBERG_EV * (1 - 1 / (upperN * upperN)); }
function bohrOracle(nMax, populationMode) {
  const lines = populationMode === 'single-atom' ? nMax - 1 : nMax * (nMax - 1) / 2;
  const hAlphaDeltaEv = bohrEnergyEv(3) - bohrEnergyEv(2);
  return { nMax, populationMode, lineCount: lines, ensembleCombinations: nMax * (nMax - 1) / 2,
    maxSingleAtomLines: nMax - 1, hAlphaDeltaEv, hAlphaNm: HC_EV_NM / hAlphaDeltaEv };
}
function assertBohrSpectrum(rendered, nMax, populationMode, label) {
  const oracle = bohrOracle(nMax, populationMode);
  assert.ok(rendered && rendered.mode === 'bohr', label + ' missing Bohr rendered state');
  close(label + ' independent Bohr line count', rendered.bohrLinesCount, oracle.lineCount, 0);
  close(label + ' independent ensemble combination count', rendered.totalCombinationLines, oracle.ensembleCombinations, 0);
  close(label + ' independent single atom upper limit', rendered.maxSingleAtomLines, oracle.maxSingleAtomLines, 0);
  close(label + ' independent H-alpha wavelength (3→2)', rendered.hAlphaNm, oracle.hAlphaNm, 0.02);
  return oracle;
}
function numberInput(page, key, prefix) {
  return page.locator('[data-testid="' + prefix + key + '"]').evaluate(el => Number(el.value));
}
async function waitParam(page, key, value, prefix) {
  await page.waitForFunction(({ name, expected, idPrefix }) => {
    const input = document.querySelector('[data-testid="' + idPrefix + name + '"]');
    return input && Math.abs(Number(input.value) - expected) < 1e-6;
  }, { name: key, expected: value, idPrefix: prefix }, { timeout: 12000 });
}
async function readSnapshot(canvas, renderName, viewportName) {
  return canvas.evaluate((el, names) => ({
    rendered: el.dataset[names.render] ? JSON.parse(el.dataset[names.render]) : null,
    viewport: el.dataset[names.viewport] ? JSON.parse(el.dataset[names.viewport]) : null,
    rect: el.getBoundingClientRect().toJSON()
  }), { render: renderName, viewport: viewportName });
}
function worldToPage(snapshot, world) {
  const v = snapshot.viewport, r = snapshot.rect;
  assert.ok(v && Number.isFinite(v.width) && Number.isFinite(v.height) &&
    Number.isFinite(v.scale) && v.scale > 0, 'missing actual finite model viewport');
  assert.ok(r && r.width > 0 && r.height > 0, 'canvas has no browser rectangle');
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + (v.offsetX || 0) + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + (v.offsetY || 0) - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    'mapped physical handle lies outside its actual canvas: ' + JSON.stringify(point));
  return point;
}
async function hitTest(page, testId, point) {
  return page.evaluate(({ id, x, y }) => {
    const target = document.elementFromPoint(x, y);
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return { isCanvas: target === canvas, cursor: canvas ? getComputedStyle(canvas).cursor : null };
  }, { id: testId, x: point.x, y: point.y });
}
async function dragWorld(page, testId, snapshot, fromWorld, toWorld) {
  const from = worldToPage(snapshot, fromWorld), to = worldToPage(snapshot, toWorld);
  const hit = await hitTest(page, testId, from);
  assert.ok(hit.isCanvas, 'actual model handle point is intercepted: ' + JSON.stringify(hit));
  await page.mouse.move(from.x, from.y);
  await page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return canvas && getComputedStyle(canvas).cursor === 'pointer';
  }, testId, { timeout: 6000 });
  await page.mouse.down();
  try { await page.mouse.move(to.x, to.y, { steps: 1 }); }
  finally { await page.mouse.up(); }
  return { from, to, hit };
}
function quantumWavelengthHandleWorld(wavelengthNm, viewport) {
  const portrait = viewport.width <= 500 && viewport.height >= 1.25 * viewport.width;
  const apparatus = portrait ? { x: 1.20, y: 1.82 } : { x: 0, y: 0 };
  return { x: -2.28 + apparatus.x, y: -0.15 + (750 - wavelengthNm) / 550 * 0.80 + apparatus.y };
}
function bohrProbeHandleWorld(energyEv) {
  return { x: PROBE_RAIL.x + (energyEv - PROBE_RAIL.min) /
    (PROBE_RAIL.max - PROBE_RAIL.min) * PROBE_RAIL.w, y: PROBE_RAIL.y };
}
async function screenshot(page, name, report, testId) {
  const bytes = await page.getByTestId(testId).screenshot({ animations: 'disabled' });
  const file = name + '.png';
  fs.writeFileSync(path.join(OUTPUT, file), bytes);
  report.images.push({ file, sha256: hash(bytes), bytes: bytes.length });
  return hash(bytes);
}
function watchPage(page, kind, webOrigin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    const origin = new URL(request.url()).origin;
    if (kind === 'file' || origin !== webOrigin) errors.push('unexpected network request: ' + request.url());
  });
}
async function openWebModel(browser, origin, model) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'web', origin, errors);
  await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(model), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(id =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model, { timeout: 20000 });
  return { context, page, errors };
}
async function openFileModel(browser, exported, key, report) {
  if (!exported) return null;
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'file', null, errors);
  const row = { id: key, transport: 'file://', exportSha256: exported.entry.sha256, status: 'HOLD' };
  try {
    await page.goto(exported.url, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    await page.getByTestId('sf-canvas').waitFor({ state: 'visible' });
    return { context, page, errors, row };
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    report.rows.push(row);
    await context.close();
    return null;
  }
}
async function clickApplyScalar(page, groupId, fieldKey, value, kind = 'number') {
  const trigger = page.getByTestId('direct-scalar-' + groupId);
  await trigger.waitFor({ state: 'visible', timeout: 8000 });
  await trigger.click();
  const input = page.getByTestId('direct-scalar-value-' + fieldKey);
  await input.waitFor({ state: 'visible', timeout: 5000 });
  if (kind === 'select') await input.selectOption(String(value));
  else await input.fill(String(value));
  await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
}
function pushRow(report, row) { report.rows.push(row); }
async function auditN01Web(browser, origin, report) {
  const { context, page, errors } = await openWebModel(browser, origin, 'modern-photoelectric-compton');
  const row = { id: 'modern-photoelectric-compton/photoelectric-sodium-violet', transport: 'web', status: 'HOLD' };
  try {
    await page.getByTestId('preset-select').selectOption('photoelectric-sodium-violet');
    await waitParam(page, 'wavelengthNm', 405, 'param-slider-');
    const canvas = page.getByTestId('simulation-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="simulation-canvas"]');
      return c?.dataset.quantumRendered && c?.dataset.quantumView &&
        document.querySelector('[data-testid="param-slider-wavelengthNm"]') &&
        document.querySelector('[data-testid="param-slider-intensityRel"]');
    }, null, { timeout: 20000 });
    const before = await readSnapshot(canvas, 'quantumRendered', 'quantumView');
    const wavelength0 = await numberInput(page, 'wavelengthNm', 'param-slider-');
    close('N01 preset wavelength', wavelength0, 405, 1e-6);
    close('N01 preset intensity', await numberInput(page, 'intensityRel', 'param-slider-'), 1.4, 1e-6);
    const initialOracle = assertPhotoPhysics(before.rendered, wavelength0, 'N01 initial');
    row.beforeImage = await screenshot(page, 'n01-web-before', report, 'simulation-canvas');

    // The N01 handle has no DOM payload; its authored stable point is mapped
    // from the current rendered wavelength and actual model viewport.
    const targetWavelength = 430;
    const fromWorld = quantumWavelengthHandleWorld(wavelength0, before.viewport);
    const toWorld = quantumWavelengthHandleWorld(targetWavelength, before.viewport);
    row.directHandle = { id: 'incident-wavelength', beforeWorld: fromWorld, targetWorld: toWorld };
    row.directPointer = await dragWorld(page, 'simulation-canvas', before, fromWorld, toWorld);
    await waitParam(page, 'wavelengthNm', targetWavelength, 'param-slider-');
    const wavelengthAfter = await numberInput(page, 'wavelengthNm', 'param-slider-');
    const afterDrag = await readSnapshot(canvas, 'quantumRendered', 'quantumView');
    const wavelengthOracle = assertPhotoPhysics(afterDrag.rendered, wavelengthAfter, 'N01 after visible wavelength drag');
    close('N01 wavelength drag readback', wavelengthAfter, targetWavelength, 1e-6);
    assert.notEqual(await screenshot(page, 'n01-web-after-wavelength', report, 'simulation-canvas'), row.beforeImage,
      'actual N01 canvas did not change after direct wavelength drag');
    row.initialIndependentOracle = initialOracle;
    row.wavelengthAfterDrag = wavelengthAfter;
    row.wavelengthIndependentOracle = wavelengthOracle;

    // Absolute current scale is an authored empirical model curve. Check only
    // the independent physical intensity proportionality at fixed lambda/U.
    const currentBefore = afterDrag.rendered.currentMa;
    assert.ok(Number.isFinite(currentBefore) && currentBefore > 0, 'N01 visible-light photocurrent must be positive');
    const targetIntensity = 2.8;
    await clickApplyScalar(page, 'n01-photo-source', 'intensityRel', targetIntensity);
    await waitParam(page, 'intensityRel', targetIntensity, 'param-slider-');
    const afterIntensity = await readSnapshot(canvas, 'quantumRendered', 'quantumView');
    close('N01 local-source intensity readback', afterIntensity.rendered.intensityRel, targetIntensity, 1e-6);
    const currentAfter = afterIntensity.rendered.currentMa;
    close('N01 current follows intensity proportionality', currentAfter / currentBefore,
      targetIntensity / 1.4, 2e-7);
    assertPhotoPhysics(afterIntensity.rendered, targetWavelength, 'N01 after intensity change');
    row.intensityDirectScalar = { source: 'visible model-local scalar group', before: 1.4,
      after: targetIntensity, currentBeforeMa: currentBefore, currentAfterMa: currentAfter,
      proportionalityRatio: currentAfter / currentBefore,
      scope: 'validates relative intensity law only; absolute photocurrent curve is empirical'};
    row.afterImage = await screenshot(page, 'n01-web-after-intensity', report, 'simulation-canvas');
    assert.deepEqual(errors, [], 'unexpected N01 web network request or page error');
    row.status = 'PASS_SCOPED_WEB_VISIBLE_WAVELENGTH_AND_CURRENT_RATIO';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'n01-web-HOLD', report, 'simulation-canvas'); } catch {}
  } finally {
    pushRow(report, row);
    await context.close();
  }
}
async function auditN02Web(browser, origin, report) {
  const { context, page, errors } = await openWebModel(browser, origin, 'modern-rutherford-bohr');
  const row = { id: 'modern-rutherford-bohr/bohr-balmer-ensemble-vs-single', transport: 'web', status: 'HOLD' };
  try {
    await page.getByTestId('preset-select').selectOption('bohr-balmer-ensemble-vs-single');
    await waitParam(page, 'probeEnergyEv', 12.09, 'param-slider-');
    const canvas = page.getByTestId('simulation-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="simulation-canvas"]');
      return c?.dataset.atomicRendered && c?.dataset.atomicView && c?.dataset.atomicHandles &&
        document.querySelector('[data-testid="param-slider-probeEnergyEv"]');
    }, null, { timeout: 20000 });
    const before = await readSnapshot(canvas, 'atomicRendered', 'atomicView');
    close('N02 stock energy input', before.rendered.probeEnergyEv, 12.09, 1e-6);
    const initialOracle = assertBohrSpectrum(before.rendered, 6, 'ensemble', 'N02 initial ensemble');
    const resonantEnergy = bohrTransitionEv(3);
    close('N02 preset resonance selects n=3 from ground', before.rendered.excitationAccepted, 1, 0);
    close('N02 resonance target level', before.rendered.reachedLevel, 3, 0);
    close('N02 preset resonance mismatch', before.rendered.resonanceMismatchEv,
      before.rendered.probeEnergyEv - resonantEnergy, 1e-8);
    row.beforeImage = await screenshot(page, 'n02-web-before', report, 'simulation-canvas');

    const targetEnergy = 12.5;
    const handles = await canvas.evaluate(el => JSON.parse(el.dataset.atomicHandles || '[]'));
    const handle = handles.find(item => item.id === 'probe-energy');
    assert.ok(handle && handle.position && Number.isFinite(handle.position.x) && Number.isFinite(handle.position.y),
      'N02 stable probe-energy handle missing from the native model host');
    row.handleBefore = handle;
    row.directPointer = await dragWorld(page, 'simulation-canvas', before,
      handle.position, bohrProbeHandleWorld(targetEnergy));
    await waitParam(page, 'probeEnergyEv', targetEnergy, 'param-slider-');
    const after = await readSnapshot(canvas, 'atomicRendered', 'atomicView');
    close('N02 actual stable-handle energy readback', after.rendered.probeEnergyEv, targetEnergy, 1e-6);
    const transitions = Array.from({ length: 5 }, (_, index) => index + 2).map(n => ({
      upperN: n, deltaEv: bohrTransitionEv(n), mismatchEv: Math.abs(targetEnergy - bohrTransitionEv(n))
    }));
    const nearestMismatch = Math.min(...transitions.map(item => item.mismatchEv));
    assert.ok(nearestMismatch > BOHR_PHOTON_TOLERANCE_EV,
      'chosen photon energy accidentally lies within the Bohr resonance tolerance');
    assert.ok(targetEnergy < BOHR_RYDBERG_EV, 'chosen photon energy must remain below H ionization energy');
    close('N02 off-resonant photon is not absorbed', after.rendered.excitationAccepted, 0, 0);
    close('N02 off-resonant photon is not ionizing', after.rendered.ionized, 0, 0);
    close('N02 off-resonant photon transmits unchanged', after.rendered.transmittedPhotonEv, targetEnergy, 1e-8);
    close('N02 ensemble spectrum remains independent of probe', after.rendered.bohrLinesCount, 15, 0);
    close('N02 H-alpha line remains independent of probe', after.rendered.hAlphaNm, initialOracle.hAlphaNm, 0.02);
    row.independentTransitionComparison = transitions;
    row.actualReadback = after.rendered;
    row.independentSpectrumOracle = initialOracle;
    row.afterImage = await screenshot(page, 'n02-web-after-probe', report, 'simulation-canvas');
    assert.notEqual(row.afterImage, row.beforeImage, 'N02 actual spectrum canvas did not change after probe input');
    assert.deepEqual(errors, [], 'unexpected N02 web network request or page error');
    row.status = 'PASS_SCOPED_WEB_BOHR_HANDLE_AND_RESONANCE';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'n02-web-HOLD', report, 'simulation-canvas'); } catch {}
  } finally {
    pushRow(report, row);
    await context.close();
  }
}
function exportStandalone(model, preset, name, report) {
  const output = path.join(OUTPUT, 'standalone-' + name + '.html');
  try {
    const stdout = execFileSync('pnpm', [
      '--filter', '@physforge/singlefile-exporter', 'run', 'export',
      '--model=' + model, '--preset=' + preset, '--out=' + output
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    if (!fs.existsSync(output)) throw new Error('exporter exited without the requested HTML file');
    const bytes = fs.readFileSync(output);
    const entry = { model, preset, path: path.relative(ROOT, output),
      bytes: bytes.length, sha256: hash(bytes), stdout: stdout.trim().slice(-1200), status: 'BUILT' };
    report.fileExports.push(entry);
    return { url: pathToFileURL(output).href, entry };
  } catch (error) {
    const entry = { model, preset, path: path.relative(ROOT, output), status: 'BUILD_HOLD',
      error: String(error?.stderr || error?.stack || error).slice(0, 5000) };
    report.fileExports.push(entry);
    return null;
  }
}
async function auditN01File(browser, exported, report) {
  const session = await openFileModel(browser, exported, 'modern-photoelectric-compton/photoelectric-sodium-violet', report);
  if (!session) return;
  const { context, page, errors, row } = session;
  try {
    const canvas = page.getByTestId('sf-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      return c?.dataset.quantumRendered && document.querySelector('[data-testid="sf-param-wavelengthNm"]');
    }, null, { timeout: 20000 });
    const before = await readSnapshot(canvas, 'quantumRendered', 'quantumDirectViewport');
    close('N01 file selected wavelength', before.rendered.wavelengthNm, 405, 1e-6);
    const oracle = assertPhotoPhysics(before.rendered, 405, 'N01 disconnected initial');
    row.beforeImage = await screenshot(page, 'n01-file-before', report, 'sf-canvas');

    const canvasHandleSupport = await canvas.evaluate(el => el.classList.contains('touch-none'));
    row.canvasPointerHandle = canvasHandleSupport
      ? 'PENDING: direct Canvas pointer support detected; actual incident-wavelength drag is required below'
      : 'NOT_SUPPORTED: current single-file slice is not opted into canvas handle events';
    let currentSnapshot = before;
    let wavelengthActual = 405;
    if (canvasHandleSupport) {
      assert.ok(before.viewport, 'N01 single-file painted handle lacks its measured quantumDirectViewport payload');
      const targetWavelength = 430;
      const fromWorld = quantumWavelengthHandleWorld(wavelengthActual, before.viewport);
      const toWorld = quantumWavelengthHandleWorld(targetWavelength, before.viewport);
      row.directHandle = { id: 'incident-wavelength', beforeWorld: fromWorld, targetWorld: toWorld };
      row.directPointer = await dragWorld(page, 'sf-canvas', before, fromWorld, toWorld);
      await waitParam(page, 'wavelengthNm', targetWavelength, 'sf-param-');
      wavelengthActual = await numberInput(page, 'wavelengthNm', 'sf-param-');
      close('N01 file direct wavelength readback', wavelengthActual, targetWavelength, 1e-6);
      currentSnapshot = await readSnapshot(canvas, 'quantumRendered', 'quantumDirectViewport');
      row.wavelengthIndependentOracle = assertPhotoPhysics(currentSnapshot.rendered, wavelengthActual,
        'N01 disconnected after painted visible-wavelength drag');
      row.canvasPointerHandle = 'PASS: actual incident-wavelength canvas handle drag';
      row.afterWavelengthImage = await screenshot(page, 'n01-file-after-wavelength', report, 'sf-canvas');
      assert.notEqual(row.afterWavelengthImage, row.beforeImage,
        'N01 disconnected canvas did not change after direct wavelength drag');
    }
    const currentBefore = currentSnapshot.rendered.currentMa;
    assert.ok(Number.isFinite(currentBefore) && currentBefore > 0, 'N01 file visible-light photocurrent absent');
    const targetIntensity = 2.8;
    await clickApplyScalar(page, 'n01-photo-source', 'intensityRel', targetIntensity);
    await waitParam(page, 'intensityRel', targetIntensity, 'sf-param-');
    const after = await readSnapshot(canvas, 'quantumRendered', 'quantumDirectViewport');
    close('N01 file local-source intensity readback', after.rendered.intensityRel, targetIntensity, 1e-6);
    const currentAfter = after.rendered.currentMa;
    close('N01 file relative current proportionality', currentAfter / currentBefore, 2, 2e-7);
    assertPhotoPhysics(after.rendered, wavelengthActual, 'N01 disconnected after intensity input');
    row.actualReadback = after.rendered;
    row.independentOracle = oracle;
    row.localScalarDirectInput = { group: 'n01-photo-source', intensityBefore: 1.4, intensityAfter: targetIntensity,
      currentBeforeMa: currentBefore, currentAfterMa: currentAfter, ratio: currentAfter / currentBefore,
      scope: 'relative intensity law only; absolute current curve is empirical'};
    row.afterImage = await screenshot(page, 'n01-file-after-intensity', report, 'sf-canvas');
    assert.deepEqual(errors, [], 'N01 disconnected file made an external request or raised a page error');
    row.status = canvasHandleSupport
      ? 'PASS_SCOPED_DISCONNECTED_FILE_HANDLE_SCALAR_AND_PHYSICS'
      : 'PASS_SCOPED_DISCONNECTED_FILE_SCALAR_PHYSICS_NO_CANVAS_HANDLE';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'n01-file-HOLD', report, 'sf-canvas'); } catch {}
  } finally {
    pushRow(report, row);
    await context.close();
  }
}
async function auditN02File(browser, exported, report) {
  const session = await openFileModel(browser, exported, 'modern-rutherford-bohr/bohr-balmer-ensemble-vs-single', report);
  if (!session) return;
  const { context, page, errors, row } = session;
  try {
    const canvas = page.getByTestId('sf-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      return c?.dataset.atomicRendered && document.querySelector('[data-testid="sf-param-populationMode"]');
    }, null, { timeout: 20000 });
    const before = await readSnapshot(canvas, 'atomicRendered', 'atomicDirectViewport');
    const initialOracle = assertBohrSpectrum(before.rendered, 6, 'ensemble', 'N02 disconnected ensemble');
    close('N02 disconnected resonant probe', before.rendered.excitationAccepted, 1, 0);
    close('N02 disconnected resonance level', before.rendered.reachedLevel, 3, 0);
    row.beforeImage = await screenshot(page, 'n02-file-before', report, 'sf-canvas');

    const canvasHandleSupport = await canvas.evaluate(el => el.classList.contains('touch-none'));
    row.canvasPointerHandle = canvasHandleSupport
      ? 'PENDING: direct Canvas pointer support detected; actual probe-energy drag is required below'
      : 'NOT_SUPPORTED: current single-file slice is not opted into canvas handle events';
    await clickApplyScalar(page, 'n02-bohr-emission', 'populationMode', 'single-atom', 'select');
    await page.waitForFunction(() => {
      const rendered = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.atomicRendered || 'null');
      return rendered?.populationMode === 'single-atom' && rendered?.bohrLinesCount === 5;
    }, null, { timeout: 12000 });
    let current = await readSnapshot(canvas, 'atomicRendered', 'atomicDirectViewport');
    const singleOracle = assertBohrSpectrum(current.rendered, 6, 'single-atom', 'N02 disconnected single atom');
    close('N02 group count remains population independent', current.rendered.totalCombinationLines, 15, 0);
    close('N02 independent ensemble-v-single line count', current.rendered.bohrLinesCount, 5, 0);
    close('N02 H-alpha remains unchanged', current.rendered.hAlphaNm, initialOracle.hAlphaNm, 0.02);
    close('N02 probe remains resonant and independent of emitter population', current.rendered.excitationAccepted, 1, 0);
    row.afterPopulationImage = await screenshot(page, 'n02-file-after-population', report, 'sf-canvas');
    assert.notEqual(row.afterPopulationImage, row.beforeImage,
      'N02 disconnected spectrum did not change with single-atom population');

    if (canvasHandleSupport) {
      assert.ok(current.viewport, 'N02 single-file painted handle lacks its measured atomicDirectViewport payload');
      const targetEnergy = 12.5;
      const currentEnergy = current.rendered.probeEnergyEv;
      row.directHandle = { id: 'probe-energy', beforeWorld: bohrProbeHandleWorld(currentEnergy),
        targetWorld: bohrProbeHandleWorld(targetEnergy) };
      row.directPointer = await dragWorld(page, 'sf-canvas', current,
        bohrProbeHandleWorld(currentEnergy), bohrProbeHandleWorld(targetEnergy));
      await waitParam(page, 'probeEnergyEv', targetEnergy, 'sf-param-');
      current = await readSnapshot(canvas, 'atomicRendered', 'atomicDirectViewport');
      close('N02 file direct probe-energy readback', current.rendered.probeEnergyEv, targetEnergy, 1e-6);
      const transitions = Array.from({ length: 5 }, (_, index) => index + 2).map(n => ({
        upperN: n, deltaEv: bohrTransitionEv(n), mismatchEv: Math.abs(targetEnergy - bohrTransitionEv(n))
      }));
      assert.ok(Math.min(...transitions.map(item => item.mismatchEv)) > BOHR_PHOTON_TOLERANCE_EV,
        'N02 file direct probe input unexpectedly lies within a resonance');
      close('N02 file off-resonant photon not absorbed', current.rendered.excitationAccepted, 0, 0);
      close('N02 file off-resonant photon remains non-ionizing', current.rendered.ionized, 0, 0);
      close('N02 file off-resonant photon transmits unchanged', current.rendered.transmittedPhotonEv, targetEnergy, 1e-8);
      close('N02 file spectrum remains independent of probe', current.rendered.bohrLinesCount, 5, 0);
      row.independentTransitionComparison = transitions;
      row.canvasPointerHandle = 'PASS: actual probe-energy canvas handle drag';
      row.afterProbeImage = await screenshot(page, 'n02-file-after-probe', report, 'sf-canvas');
      assert.notEqual(row.afterProbeImage, row.afterPopulationImage,
        'N02 disconnected canvas did not change after the painted probe-energy drag');
    }
    row.actualReadback = current.rendered;
    row.independentEnsembleOracle = initialOracle;
    row.independentSingleOracle = singleOracle;
    row.afterImage = await screenshot(page, 'n02-file-after-all-inputs', report, 'sf-canvas');
    assert.deepEqual(errors, [], 'N02 disconnected file made an external request or raised a page error');
    row.status = canvasHandleSupport
      ? 'PASS_SCOPED_DISCONNECTED_FILE_HANDLE_SCALAR_AND_SPECTRUM'
      : 'PASS_SCOPED_DISCONNECTED_FILE_SCALAR_SPECTRUM_NO_CANVAS_HANDLE';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'n02-file-HOLD', report, 'sf-canvas'); } catch {}
  } finally {
    pushRow(report, row);
    await context.close();
  }
}
let server = null, browser = null, fatal = null;
const report = {
  scope: 'N01 visible-light photoelectric wavelength/current-ratio handles and N02 Bohr hydrogen spectrum/probe resonance only',
  branch: 'cloud/v4-direct-dot-atomic-harness',
  sourceRevision: sourceRevision(),
  createdAt: new Date().toISOString(),
  exclusions: ['Rutherford operational use', 'radioactive-source handling', 'hardware', 'deployment', 'Actions'],
  scientificScope: {
    n01: 'SI hc/lambda and Na work function independently check photon energy, threshold, Kmax and stopping potential; intensity current is tested by proportionality ratio only because the absolute current curve is empirical.',
    n02: 'Independent Bohr E_n=-13.6/n^2 eV transitions, 3→2 H-alpha wavelength, ensemble combinatorics and 0.005 eV photon resonance tolerance.',
    fileHost: 'The offline host is checked with its authored local scalar controls and, when its canvas advertises touch-none pointer support, the actual painted N01/N02 handles are dragged. Unsupported canvas input is explicitly recorded, never represented as a handle pass.'
  },
  fileExports: [], rows: [], images: [], errors: []
};
try {
  fs.mkdirSync(OUTPUT, { recursive: true });
  server = await startDistServer();
  browser = await launchBrowser();
  const onlyN02=process.env.PF_DIRECT_ATOMIC_ONLY==='N02';
  const n01File = onlyN02?null:exportStandalone('modern-photoelectric-compton', 'photoelectric-sodium-violet', 'n01-photoelectric', report);
  const n02File = exportStandalone('modern-rutherford-bohr', 'bohr-balmer-ensemble-vs-single', 'n02-bohr', report);
  if(!onlyN02)await auditN01Web(browser,server.origin,report);
  await auditN02Web(browser, server.origin, report);
  if(!onlyN02)await auditN01File(browser,n01File,report);
  await auditN02File(browser, n02File, report);

  const requiredRows = [
    ['web', 'modern-photoelectric-compton/photoelectric-sodium-violet', 'PASS_SCOPED_WEB'],
    ['web', 'modern-rutherford-bohr/bohr-balmer-ensemble-vs-single', 'PASS_SCOPED_WEB'],
    ['file://', 'modern-photoelectric-compton/photoelectric-sodium-violet', 'PASS_SCOPED_DISCONNECTED'],
    ['file://', 'modern-rutherford-bohr/bohr-balmer-ensemble-vs-single', 'PASS_SCOPED_DISCONNECTED']
  ];
  const missing = requiredRows.filter(([,id])=>!onlyN02||id.includes('modern-rutherford')).filter(([transport, id, prefix]) =>
    !report.rows.some(row => row.transport === transport && row.id === id && row.status.startsWith(prefix)));
  report.overall = missing.length === 0 && report.fileExports.length === (onlyN02?1:2) &&
    report.fileExports.every(entry => entry.status === 'BUILT')
    ? 'PASS_SCOPED_N01_N02_WEB_AND_DISCONNECTED_FILE'
    : 'HOLD';
  if (missing.length) throw new Error('Scoped N01/N02 web and offline rows incomplete: ' + JSON.stringify(missing));
  if (report.fileExports.some(entry => entry.status !== 'BUILT')) throw new Error('N01/N02 standalone file export did not build');
} catch (error) {
  fatal = error;
  report.errors.push(String(error?.stack || error));
  report.overall = 'HOLD';
} finally {
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
if (fatal) throw fatal;
