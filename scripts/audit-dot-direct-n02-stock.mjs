import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Narrow, idealized N02 classroom audit only. Rutherford uses a fixed-centre
// point-Coulomb comparison, not a source/apparatus/aiming procedure. Bohr uses
// the pedagogical n-only hydrogen energy ladder, not an electron trajectory.
// The already validated Balmer representative is referenced, never rerun.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.resolve(ROOT, 'artifacts/dot-direct-n02-stock');
const AUDIT_BASE_SHA = '94a0484fd20cb7a085c7ba7ada9a3d8793ad71d3';
const REUSED_BALMER = {
  preset: 'bohr-balmer-ensemble-vs-single',
  runId: '48024551338',
  web: 'SCOPED_PASS',
  file: 'SCOPED_PASS',
  scope: 'Actual probe-energy input, local mode and positive emission spectrum; reused without retesting'
};
const HC_EV_NM = 1239.8419843320026;
const E_CHARGE_C = 1.602176634e-19;
const K_COULOMB_SI = 8.9875517923e9;
const BOHR_RYDBERG_EV = 13.6;
const BOHR_PHOTON_TOLERANCE_EV = 0.005;
const PROBE_RAIL = { x: 0.43, y: -3.55, w: 1.72, min: 5, max: 15 };
const IMPACT_RAIL_X = -160 / 65;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PF_DIRECT_N02_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'UNKNOWN';
  }
}
function close(name, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), name + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    name + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function readParamValue(page, key, prefix) {
  return page.locator(prefix==='param-slider-'?'[data-testid="'+prefix+key+'"], #param-'+key:'[data-testid="'+prefix+key+'"]').first().evaluate(el => {
    if ('value' in el) {
      const n = Number(el.value);
      return Number.isFinite(n) && el.tagName !== 'SELECT' ? n : el.value;
    }
    return null;
  });
}
async function waitParam(page, key, value, prefix) {
  await page.waitForFunction(({ name, expected, idPrefix }) => {
    const input = document.querySelector('[data-testid="' + idPrefix + name + '"]') ||
      (idPrefix==='param-slider-'?document.getElementById('param-'+name):null);
    if (!input) return false;
    const actual = input.value;
    return typeof expected === 'number'
      ? Number.isFinite(Number(actual)) && Math.abs(Number(actual) - expected) < 1e-6
      : actual === expected;
  }, { name: key, expected: value, idPrefix: prefix }, { timeout: 12000 });
}
async function applyLocalScalar(page, groupId, fieldKey, value, kind) {
  const trigger = page.getByTestId('direct-scalar-' + groupId);
  await trigger.waitFor({ state: 'visible', timeout: 8000 });
  await trigger.click();
  const input = page.getByTestId('direct-scalar-value-' + fieldKey);
  await input.waitFor({ state: 'visible', timeout: 5000 });
  if (kind === 'select') await input.selectOption(String(value));
  else await input.fill(String(value));
  await input.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
}
async function readSnapshot(canvas, renderName, viewportName) {
  return canvas.evaluate((el, names) => ({
    rendered: el.dataset[names.render] ? JSON.parse(el.dataset[names.render]) : null,
    viewport: el.dataset[names.viewport] ? JSON.parse(el.dataset[names.viewport]) : null,
    handles: el.dataset.atomicHandles ? JSON.parse(el.dataset.atomicHandles) : [],
    rect: el.getBoundingClientRect().toJSON(),
    canvasPointerClass: el.classList.contains('touch-none')
  }), { render: renderName, viewport: viewportName });
}
function worldToPage(snapshot, world) {
  const v = snapshot.viewport, r = snapshot.rect;
  assert.ok(v && Number.isFinite(v.width) && Number.isFinite(v.height) &&
    Number.isFinite(v.scale) && v.scale > 0, 'missing actual finite N02 model viewport');
  assert.ok(r && r.width > 0 && r.height > 0, 'N02 canvas has no browser rectangle');
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + (v.offsetX || 0) + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + (v.offsetY || 0) - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    'mapped authored N02 handle lies outside its actual canvas: ' + JSON.stringify(point));
  return point;
}
async function hitTest(page, testId, point) {
  return page.evaluate(({ id, x, y }) => {
    const target = document.elementFromPoint(x, y);
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return {
      isCanvas: target === canvas,
      targetTag: target?.tagName || null,
      targetTestId: target?.getAttribute('data-testid') || null,
      cursor: canvas ? getComputedStyle(canvas).cursor : null
    };
  }, { id: testId, x: point.x, y: point.y });
}
async function dragWorld(page, testId, snapshot, fromWorld, toWorld) {
  const from = worldToPage(snapshot, fromWorld);
  const to = worldToPage(snapshot, toWorld);
  const hit = await hitTest(page, testId, from);
  assert.ok(hit.isCanvas, 'actual N02 handle point is intercepted: ' + JSON.stringify(hit));
  await page.mouse.move(from.x, from.y);
  await page.waitForFunction(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return canvas && getComputedStyle(canvas).cursor === 'pointer';
  }, testId, { timeout: 6000 });
  await page.mouse.down();
  try {
    await page.mouse.move(to.x, to.y, { steps: 1 });
  } finally {
    await page.mouse.up();
  }
  return { from, to, hit };
}
function rutherfordOracle(alphaEnergyMev, targetZ, impactParamFm) {
  assert.ok(alphaEnergyMev > 0 && targetZ > 0 && Number.isFinite(impactParamFm),
    'ideal Coulomb oracle requires finite positive energy/Z and finite b');
  const energyJ = alphaEnergyMev * 1e6 * E_CHARGE_C;
  const semiLatusScaleFm = (K_COULOMB_SI * 2 * targetZ * E_CHARGE_C * E_CHARGE_C) /
    (2 * energyJ * 1e-15);
  const analyticalAngleRad = 2 * Math.atan2(semiLatusScaleFm, Math.abs(impactParamFm));
  return {
    model: 'classical fixed-centre point-Coulomb textbook approximation',
    alphaEnergyMev, targetZ, impactParamFm,
    coulombScaleFm: semiLatusScaleFm,
    angleDeg: analyticalAngleRad * 180 / Math.PI,
    closestApproachFm: semiLatusScaleFm + Math.hypot(semiLatusScaleFm, impactParamFm)
  };
}
function assertRutherford(rendered, params, label) {
  assert.ok(rendered && rendered.mode === 'rutherford', label + ' missing Rutherford rendered state');
  close(label + ' alpha energy input', rendered.alphaEnergyMev, params.alphaEnergyMev, 1e-8);
  close(label + ' fixed-centre target-Z input', rendered.targetZ, params.targetZ, 1e-8);
  close(label + ' impact-parameter input', rendered.impactParamFm, params.impactParamFm, 1e-8);
  close(label + ' remains at initial-state edit boundary', rendered.t, 0, 0);
  const oracle = rutherfordOracle(params.alphaEnergyMev, params.targetZ, params.impactParamFm);
  close(label + ' independently calculated classical angle', rendered.analyticalAngleDeg, oracle.angleDeg, 1e-5);
  close(label + ' independently calculated closest approach', rendered.minDistanceFm, oracle.closestApproachFm, 1e-5);
  close(label + ' simulated asymptotic angle matches independent solution', rendered.rutherfordAngleDeg, oracle.angleDeg, 1e-4);
  assert.ok(Math.abs(rendered.numericalClosestFm - oracle.closestApproachFm) <= 1e-5,
    label + ' numerical closest approach disagrees with independent fixed-centre solution');
  assert.ok(rendered.energyDriftRel <= 1e-6, label + ' energy-drift invariant exceeded');
  assert.ok(rendered.angularMomentumDriftRel <= 1e-8, label + ' angular-momentum invariant exceeded');
  assert.ok(rendered.angleErrorRad <= 1e-4, label + ' integrated angle invariant exceeded');
  assert.ok(rendered.maxPositionErrorFm <= 1e-5, label + ' numerical position invariant exceeded');
  return oracle;
}
function bohrEnergyEv(n) { return -BOHR_RYDBERG_EV / (n * n); }
function bohrGroundTransitionEv(n) { return BOHR_RYDBERG_EV * (1 - 1 / (n * n)); }
function bohrSpectrumOracle(nMax, populationMode) {
  return {
    nMax, populationMode,
    lineCount: populationMode === 'single-atom' ? nMax - 1 : nMax * (nMax - 1) / 2,
    totalCombinationLines: nMax * (nMax - 1) / 2,
    maxSingleAtomLines: nMax - 1,
    hAlphaNm: HC_EV_NM / (bohrEnergyEv(3) - bohrEnergyEv(2))
  };
}
function assertBohrSpectrum(rendered, nMax, populationMode, label) {
  assert.ok(rendered && rendered.mode === 'bohr', label + ' missing Bohr rendered state');
  const oracle = bohrSpectrumOracle(nMax, populationMode);
  close(label + ' remains static rather than a simulated electron trajectory', rendered.t, 0, 0);
  close(label + ' independent cascade/ensemble line count', rendered.bohrLinesCount, oracle.lineCount, 0);
  close(label + ' independent ensemble combination count', rendered.totalCombinationLines, oracle.totalCombinationLines, 0);
  close(label + ' independent single-atom line maximum', rendered.maxSingleAtomLines, oracle.maxSingleAtomLines, 0);
  close(label + ' independent H-alpha wavelength', rendered.hAlphaNm, oracle.hAlphaNm, 0.02);
  return oracle;
}
function assertElectronExcitation(rendered, energyEv, expectedLevel, label) {
  const need = bohrGroundTransitionEv(expectedLevel);
  assert.ok(rendered && rendered.mode === 'bohr', label + ' missing Bohr rendered state');
  close(label + ' electron excitation accepted', rendered.excitationAccepted, 1, 0);
  close(label + ' reached level', rendered.reachedLevel, expectedLevel, 0);
  close(label + ' ideal ground-to-level energy transfer', rendered.absorbedEnergyEv, need, 1e-10);
  close(label + ' outgoing electron residual energy', rendered.residualElectronEv, energyEv - need, 1e-10);
  close(label + ' did not exceed ionization threshold', rendered.ionized, 0, 0);
  return { probeEnergyEv: energyEv, targetLevelN: expectedLevel, transferEv: need,
    residualElectronEv: energyEv - need, model: 'idealized n-only classroom comparison' };
}
function assertOffResonantPhoton(rendered, energyEv, label) {
  const transitionEnergies = Array.from({ length: 7 }, (_, i) => i + 2).map(n => bohrGroundTransitionEv(n));
  const nearestMismatchEv = Math.min(...transitionEnergies.map(e => Math.abs(e - energyEv)));
  assert.ok(nearestMismatchEv > BOHR_PHOTON_TOLERANCE_EV,
    label + ' chosen teaching photon energy is within the authored resonance tolerance');
  assert.ok(energyEv < BOHR_RYDBERG_EV, label + ' chosen energy must remain below the ideal model ionization threshold');
  close(label + ' off-resonant photon not absorbed', rendered.excitationAccepted, 0, 0);
  close(label + ' off-resonant photon not ionizing', rendered.ionized, 0, 0);
  close(label + ' transmitted photon energy', rendered.transmittedPhotonEv, energyEv, 1e-8);
  return { photonEnergyEv: energyEv, nearestAllowedTransitionMismatchEv: nearestMismatchEv,
    ionizationThresholdEv: BOHR_RYDBERG_EV, toleranceEv: BOHR_PHOTON_TOLERANCE_EV };
}
function assertResonantPhoton(rendered, energyEv, levelN, label) {
  const need = bohrGroundTransitionEv(levelN);
  close(label + ' resonance input equals independent Bohr energy difference', energyEv, need, 1e-10);
  close(label + ' resonance accepted', rendered.excitationAccepted, 1, 0);
  close(label + ' resonance reaches expected n-only level', rendered.reachedLevel, levelN, 0);
  close(label + ' absorbed photon energy', rendered.absorbedEnergyEv, need, 1e-10);
  close(label + ' resonance mismatch', rendered.resonanceMismatchEv, energyEv - need, 1e-10);
  close(label + ' resonance remains below ionization threshold', rendered.ionized, 0, 0);
  return { photonEnergyEv: energyEv, levelN, transitionEnergyEv: need,
    model: 'idealized single-photon n-only transition' };
}
function bohrProbeHandleWorld(energyEv) {
  return {
    x: PROBE_RAIL.x + (energyEv - PROBE_RAIL.min) / (PROBE_RAIL.max - PROBE_RAIL.min) * PROBE_RAIL.w,
    y: PROBE_RAIL.y
  };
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
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id,
  model, { timeout: 20000 });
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
  const row = { id: key, transport: 'file://', status: 'HOLD' };
  try {
    await page.goto(exported.url, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    await page.getByTestId('sf-canvas').waitFor({ state: 'visible' });
    row.exportSha256 = exported.entry.sha256;
    return { context, page, errors, row };
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    report.rows.push(row);
    await context.close();
    return null;
  }
}
async function screenshot(page, name, report, testId) {
  const bytes = await page.getByTestId(testId).screenshot({ animations: 'disabled' });
  const file = name.replace(/[^a-zA-Z0-9_.-]/g,'-') + '.png';
  fs.writeFileSync(path.join(OUTPUT, file), bytes);
  report.images.push({ file, sha256: hash(bytes), bytes: bytes.length });
  return hash(bytes);
}
function exportStandalone(model, preset, name, report) {
  const output = path.join(OUTPUT, 'standalone-' + name + '.html');
  try {
    const stdout = execFileSync('pnpm', [
      '--filter', '@physforge/singlefile-exporter', 'run', 'export',
      '--model=' + model, '--preset=' + preset, '--out=' + output
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    if (!fs.existsSync(output)) throw new Error('exporter exited without requested HTML file');
    const bytes = fs.readFileSync(output);
    const entry = {
      model, preset, path: path.relative(ROOT, output), bytes: bytes.length,
      sha256: hash(bytes), stdout: stdout.trim().slice(-1200), status: 'BUILT'
    };
    report.fileExports.push(entry);
    return { url: pathToFileURL(output).href, entry };
  } catch (error) {
    const entry = {
      model, preset, path: path.relative(ROOT, output), status: 'BUILD_HOLD',
      error: String(error?.stderr || error?.stack || error).slice(0, 5000)
    };
    report.fileExports.push(entry);
    return null;
  }
}
function nativeHandleState(snapshot, id) {
  const handle = (snapshot.handles || []).find(item => item.id === id);
  return {
    handle,
    supportsCanvasPointer: Boolean(snapshot.canvasPointerClass && handle &&
      handle.position && Number.isFinite(handle.position.x) && Number.isFinite(handle.position.y))
  };
}
function inputPrefix(transport) { return transport === 'web' ? 'param-slider-' : 'sf-param-'; }
function canvasTestId(transport) { return transport === 'web' ? 'simulation-canvas' : 'sf-canvas'; }
function datasetViewportName(transport) { return transport === 'web' ? 'atomicView' : 'atomicDirectViewport'; }

async function auditRutherford(browser, origin, exported, transport, report) {
  const id = 'modern-rutherford-bohr/rutherford-gold-foil-scatter';
  let session;
  if (transport === 'web') {
    const opened = await openWebModel(browser, origin, 'modern-rutherford-bohr');
    session = { ...opened, row: { id, transport, status: 'HOLD' } };
  } else session = await openFileModel(browser, exported, id, report);
  if (!session) return null;
  const { context, page, errors, row } = session;
  const prefix = inputPrefix(transport), canvasId = canvasTestId(transport);
  try {
    if (transport === 'web') {
      await page.getByTestId('preset-select').selectOption('rutherford-gold-foil-scatter');
    }
    await waitParam(page, 'alphaEnergyMev', 5, prefix);
    await waitParam(page, 'targetZ', 79, prefix);
    await waitParam(page, 'impactParamFm', 25, prefix);
    const canvas = page.getByTestId(canvasId);
    await page.waitForFunction(({ testId, viewportName }) => {
      const c = document.querySelector('[data-testid="' + testId + '"]');
      return c?.dataset.atomicRendered && c?.dataset.atomicHandles &&
        c?.dataset[viewportName] && document.querySelector('[data-testid="' +
          (testId === 'simulation-canvas' ? 'param-slider-alphaEnergyMev' : 'sf-param-alphaEnergyMev') + '"]');
    }, { testId: canvasId, viewportName: datasetViewportName(transport) }, { timeout: 20000 });
    let snapshot = await readSnapshot(canvas, 'atomicRendered', datasetViewportName(transport));
    close('N02 Rutherford stock alpha energy', snapshot.rendered.alphaEnergyMev, 5, 1e-8);
    close('N02 Rutherford stock fixed-centre target Z', snapshot.rendered.targetZ, 79, 0);
    close('N02 Rutherford stock signed model parameter b', snapshot.rendered.impactParamFm, 25, 0);
    row.beforeImage = await screenshot(page, 'n02-rutherford-' + transport + '-before', report, canvasId);

    // Edit only the local, visible model inputs. These are static initial-state
    // scalar changes, not changes to a running trajectory or shared inspector.
    await applyLocalScalar(page, 'n02-rutherford-alpha', 'alphaEnergyMev', 6);
    await waitParam(page, 'alphaEnergyMev', 6, prefix);
    await applyLocalScalar(page, 'n02-rutherford-target', 'targetZ', 50);
    await waitParam(page, 'targetZ', 50, prefix);
    snapshot = await readSnapshot(canvas, 'atomicRendered', datasetViewportName(transport));
    close('N02 Rutherford locally edited alpha value', await readParamValue(page, 'alphaEnergyMev', prefix), 6, 1e-8);
    close('N02 Rutherford locally edited target value', await readParamValue(page, 'targetZ', prefix), 50, 0);

    const initialHandleState = nativeHandleState(snapshot, 'impact-param-b');
    row.nativePointer = {
      support: initialHandleState.supportsCanvasPointer ? 'SUPPORTED' : 'NOT_SUPPORTED',
      canvasPointerClass: snapshot.canvasPointerClass,
      authoredHandle: initialHandleState.handle || null,
      test: 'actual visible native input for signed impact parameter; target 40 fm in the abstract fixed-centre model'
    };
    if (initialHandleState.supportsCanvasPointer) {
      const targetB = 40;
      const startWorld = initialHandleState.handle.position;
      const targetWorld = { x: IMPACT_RAIL_X, y: targetB / 65 };
      row.directPointer = await dragWorld(page, canvasId, snapshot, startWorld, targetWorld);
      await waitParam(page, 'impactParamFm', targetB, prefix);
    } else {
      row.nativePointer.result = 'HOLD: native canvas pointer is unavailable or its authored N02 handle was not exposed';
    }

    snapshot = await readSnapshot(canvas, 'atomicRendered', datasetViewportName(transport));
    const b = Number(await readParamValue(page, 'impactParamFm', prefix));
    const k = Number(await readParamValue(page, 'alphaEnergyMev', prefix));
    const z = Number(await readParamValue(page, 'targetZ', prefix));
    row.actualParameters = { alphaEnergyMev: k, targetZ: z, impactParamFm: b };
    row.independentOracle = assertRutherford(snapshot.rendered, row.actualParameters, 'N02 Rutherford ' + transport);
    row.actualReadback = snapshot.rendered;
    row.afterImage = await screenshot(page, 'n02-rutherford-' + transport + '-after', report, canvasId);
    assert.notEqual(row.afterImage, row.beforeImage, 'N02 Rutherford host canvas did not change after scoped inputs');
    assert.deepEqual(errors, [], 'unexpected N02 Rutherford ' + transport + ' network request or page error');
    row.status = initialHandleState.supportsCanvasPointer
      ? 'PASS_SCOPED_LOCAL_SCALARS_NATIVE_HANDLE_AND_IDEAL_COULOMB_ORACLE'
      : 'HOLD_NATIVE_POINTER_UNSUPPORTED_SCALARS_AND_ORACLE_CHECKED';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'n02-rutherford-' + transport + '-HOLD', report, canvasId); } catch {}
  } finally {
    report.rows.push(row);
    await context.close();
  }
  return row;
}

async function auditBohrProbe(browser, origin, exported, transport, report) {
  const id = 'modern-rutherford-bohr/bohr-photon-vs-electron-excitation';
  let session;
  if (transport === 'web') {
    const opened = await openWebModel(browser, origin, 'modern-rutherford-bohr');
    session = { ...opened, row: { id, transport, status: 'HOLD' } };
  } else session = await openFileModel(browser, exported, id, report);
  if (!session) return null;
  const { context, page, errors, row } = session;
  const prefix = inputPrefix(transport), canvasId = canvasTestId(transport);
  try {
    if (transport === 'web') {
      await page.getByTestId('preset-select').selectOption('bohr-photon-vs-electron-excitation');
    }
    await waitParam(page, 'probeEnergyEv', 12.5, prefix);
    await waitParam(page, 'excitedLevelN', 4, prefix);
    await waitParam(page, 'populationMode', 'single-atom', prefix);
    await waitParam(page, 'probeKind', 'electron', prefix);
    const canvas = page.getByTestId(canvasId);
    await page.waitForFunction(({ testId, viewportName }) => {
      const c = document.querySelector('[data-testid="' + testId + '"]');
      return c?.dataset.atomicRendered && c?.dataset.atomicHandles &&
        c?.dataset[viewportName] && document.querySelector('[data-testid="' +
          (testId === 'simulation-canvas' ? 'param-slider-probeEnergyEv' : 'sf-param-probeEnergyEv') + '"]');
    }, { testId: canvasId, viewportName: datasetViewportName(transport) }, { timeout: 20000 });
    let snapshot = await readSnapshot(canvas, 'atomicRendered', datasetViewportName(transport));
    close('N02 Bohr stock probe energy', snapshot.rendered.probeEnergyEv, 12.5, 1e-8);
    close('N02 Bohr stock selected n-max', snapshot.rendered.excitedLevelN, 4, 0);
    close('N02 Bohr stock population mode', snapshot.rendered.populationMode === 'single-atom' ? 1 : 0, 1, 0);
    close('N02 Bohr stock probe kind is electron', snapshot.rendered.probeKind === 'electron' ? 1 : 0, 1, 0);
    row.beforeImage = await screenshot(page, 'n02-bohr-photon-electron-' + transport + '-before', report, canvasId);
    const startingSpectrum = assertBohrSpectrum(snapshot.rendered, 4, 'single-atom', 'N02 electron stock ' + transport);
    row.independentElectronExcitation = assertElectronExcitation(snapshot.rendered, 12.5, 3,
      'N02 stock 12.5 eV idealized electron probe ' + transport);

    // Exercise only the model-local teaching inputs, then compare the retained
    // rendered state to independent E_n=-13.6/n^2 calculations.
    await applyLocalScalar(page, 'n02-bohr-emission', 'excitedLevelN', 5);
    await waitParam(page, 'excitedLevelN', 5, prefix);
    await applyLocalScalar(page, 'n02-bohr-emission', 'populationMode', 'ensemble', 'select');
    await waitParam(page, 'populationMode', 'ensemble', prefix);
    await applyLocalScalar(page, 'n02-bohr-probe-kind', 'probeKind', 'photon', 'select');
    await waitParam(page, 'probeKind', 'photon', prefix);
    snapshot = await readSnapshot(canvas, 'atomicRendered', datasetViewportName(transport));
    close('N02 Bohr edited n-max input', await readParamValue(page, 'excitedLevelN', prefix), 5, 0);
    close('N02 Bohr edited ensemble mode', snapshot.rendered.populationMode === 'ensemble' ? 1 : 0, 1, 0);
    close('N02 Bohr edited photon kind', snapshot.rendered.probeKind === 'photon' ? 1 : 0, 1, 0);
    row.independentEditedSpectrum = assertBohrSpectrum(snapshot.rendered, 5, 'ensemble',
      'N02 edited photon/ensemble ' + transport);
    row.independentOffResonantPhoton = assertOffResonantPhoton(snapshot.rendered, 12.5,
      'N02 12.5 eV off-resonant photon ' + transport);
    const imageAfterMode = await screenshot(page, 'n02-bohr-photon-electron-' + transport + '-after-mode', report, canvasId);
    assert.notEqual(imageAfterMode, row.beforeImage, 'N02 Bohr teaching canvas did not change after local mode/population inputs');

    const handleState = nativeHandleState(snapshot, 'probe-energy');
    row.nativePointer = {
      support: handleState.supportsCanvasPointer ? 'SUPPORTED' : 'NOT_SUPPORTED',
      canvasPointerClass: snapshot.canvasPointerClass,
      authoredHandle: handleState.handle || null,
      test: 'actual visible probe-energy rail, moved to the independently calculated 1→4 transition'
    };
    let targetEnergy = 12.5;
    if (handleState.supportsCanvasPointer) {
      targetEnergy = bohrGroundTransitionEv(4);
      row.directPointer = await dragWorld(page, canvasId, snapshot, handleState.handle.position,
        bohrProbeHandleWorld(targetEnergy));
      await waitParam(page, 'probeEnergyEv', targetEnergy, prefix);
    } else {
      row.nativePointer.result = 'HOLD: native canvas pointer is unavailable or its authored N02 handle was not exposed';
    }
    snapshot = await readSnapshot(canvas, 'atomicRendered', datasetViewportName(transport));
    const energyReadback = Number(await readParamValue(page, 'probeEnergyEv', prefix));
    close('N02 Bohr local probe-energy input readback', energyReadback, targetEnergy, 1e-6);
    if (handleState.supportsCanvasPointer) {
      row.independentResonantPhoton = assertResonantPhoton(snapshot.rendered, targetEnergy, 4,
        'N02 exact idealized photon resonance ' + transport);
      row.afterImage = await screenshot(page, 'n02-bohr-photon-electron-' + transport + '-after-handle', report, canvasId);
      assert.notEqual(row.afterImage, imageAfterMode, 'N02 Bohr canvas did not change after native probe-energy handle drag');
    } else {
      row.actualReadback = snapshot.rendered;
      row.afterImage = imageAfterMode;
      assertOffResonantPhoton(snapshot.rendered, targetEnergy, 'N02 no-handle photon state ' + transport);
    }
    row.actualParameters = {
      excitedLevelN: Number(await readParamValue(page, 'excitedLevelN', prefix)),
      populationMode: await readParamValue(page, 'populationMode', prefix),
      probeKind: await readParamValue(page, 'probeKind', prefix),
      probeEnergyEv: energyReadback
    };
    row.actualReadback = snapshot.rendered;
    row.stockIndependentSpectrum = startingSpectrum;
    assert.deepEqual(errors, [], 'unexpected N02 Bohr ' + transport + ' network request or page error');
    row.status = handleState.supportsCanvasPointer
      ? 'PASS_SCOPED_LOCAL_SCALARS_NATIVE_HANDLE_AND_BOHR_ORACLE'
      : 'HOLD_NATIVE_POINTER_UNSUPPORTED_SCALARS_AND_ORACLE_CHECKED';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'n02-bohr-photon-electron-' + transport + '-HOLD', report, canvasId); } catch {}
  } finally {
    report.rows.push(row);
    await context.close();
  }
  return row;
}
function checkHostParity(report, id, fields) {
  const web = report.rows.find(row => row.id === id && row.transport === 'web');
  const file = report.rows.find(row => row.id === id && row.transport === 'file://');
  if (!web || !file || !web.actualReadback || !file.actualReadback) {
    report.parity.push({ id, status: 'NOT_COMPARABLE', reason: 'one host did not produce a rendered readback' });
    return;
  }
  const comparisons = [];
  for (const field of fields) {
    const a = web.actualReadback[field], b = file.actualReadback[field];
    if (typeof a === 'number' && typeof b === 'number') close('N02 cross-host ' + field, a, b, 1e-8);
    else assert.equal(a, b, 'N02 cross-host mismatch for ' + field);
    comparisons.push({ field, web: a, file: b, equalWithin: 1e-8 });
  }
  report.parity.push({ id, status: 'PASS_SCOPED_READBACK_PARITY', comparisons });
}
function requiredPass(row) {
  return Boolean(row && row.status.startsWith('PASS_SCOPED_LOCAL_SCALARS_NATIVE_HANDLE'));
}

const onlyFile=process.env.PF_N02_FILE_DELTA==='1';
let server = null, browser = null, fatal = null;
const report = {
  scope: 'Two previously unverified N02 stock presets only: idealized fixed-centre Rutherford classroom calculation and n-only Bohr photon/electron transition comparison.',
  declaredBaseSha: AUDIT_BASE_SHA,
  sourceRevision: sourceRevision(),
  createdAt: new Date().toISOString(),
  exclusions: [
    'No radioactive source, experimental apparatus, operational aiming, or real material-use instructions.',
    'No electron orbit/probability interpretation; Bohr is an n-only teaching energy-level model.',
    'No excluded S03 or weapon functionality, Actions, local MCP, deployment, private workflow, or formal model sign-off.'
  ],
  reusedEvidence: [REUSED_BALMER],
  stockLedgerRows: [
    { model: 'modern-rutherford-bohr', preset: 'rutherford-gold-foil-scatter', previousWeb: 'NOT_RUN', previousFile: 'NOT_RUN' },
    { model: 'modern-rutherford-bohr', preset: 'bohr-balmer-ensemble-vs-single', previousWeb: 'SCOPED_PASS', previousFile: 'SCOPED_PASS', action: 'REUSED_WITHOUT_RETEST', runId: '48024551338' },
    { model: 'modern-rutherford-bohr', preset: 'bohr-photon-vs-electron-excitation', previousWeb: 'NOT_RUN', previousFile: 'NOT_RUN' }
  ],
  fileExports: [], rows: [], parity: [], images: [], errors: [],
  fullModelQualification: 'NOT_RUN'
};
try {
  fs.mkdirSync(OUTPUT, { recursive: true });
  if(!onlyFile)server = await startDistServer();
  browser = await launchBrowser();
  const rutherfordFile = exportStandalone(
    'modern-rutherford-bohr', 'rutherford-gold-foil-scatter', 'rutherford-classroom', report);
  const bohrFile = exportStandalone(
    'modern-rutherford-bohr', 'bohr-photon-vs-electron-excitation', 'bohr-photon-electron', report);

  if(!onlyFile)await auditRutherford(browser, server.origin, rutherfordFile, 'web', report);
  await auditRutherford(browser, server?.origin??null, rutherfordFile, 'file://', report);
  if(!onlyFile)await auditBohrProbe(browser, server.origin, bohrFile, 'web', report);
  await auditBohrProbe(browser, server?.origin??null, bohrFile, 'file://', report);

  if(!onlyFile)checkHostParity(report, 'modern-rutherford-bohr/rutherford-gold-foil-scatter', [
    'rutherfordAngleDeg', 'analyticalAngleDeg', 'minDistanceFm', 'numericalClosestFm',
    'energyDriftRel', 'angularMomentumDriftRel', 'maxPositionErrorFm'
  ]);
  if(!onlyFile)checkHostParity(report, 'modern-rutherford-bohr/bohr-photon-vs-electron-excitation', [
    'bohrLinesCount', 'totalCombinationLines', 'maxSingleAtomLines',
    'excitationAccepted', 'reachedLevel', 'ionized', 'absorbedEnergyEv', 'resonanceMismatchEv'
  ]);

  const expectedIds = [
    'modern-rutherford-bohr/rutherford-gold-foil-scatter',
    'modern-rutherford-bohr/bohr-photon-vs-electron-excitation'
  ];
  const missing = [];
  for (const id of expectedIds) {
    for (const transport of onlyFile?['file://']:['web', 'file://']) {
      const row = report.rows.find(item => item.id === id && item.transport === transport);
      if (!requiredPass(row)) missing.push({ id, transport, status: row?.status || 'MISSING' });
    }
  }
  const exportsBuilt = report.fileExports.length === 2 &&
    report.fileExports.every(entry => entry.status === 'BUILT');
  report.scopedOutcome = missing.length === 0 && exportsBuilt
    ? (onlyFile?'PASS_SCOPED_N02_FILE_DELTA_ONLY':'PASS_SCOPED_N02_TWO_STOCK_PRESETS_WEB_AND_FILE')
    : 'HOLD';
  report.strictAcceptance = 'NOT_RUN';
  if (missing.length) throw new Error('N02 stock audit has required host/pointer gaps: ' + JSON.stringify(missing));
  if (!exportsBuilt) throw new Error('N02 stock standalone exports did not both build');
} catch (error) {
  fatal = error;
  report.errors.push(String(error?.stack || error));
  report.scopedOutcome = 'HOLD';
} finally {
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
  fs.mkdirSync(OUTPUT, { recursive: true });
  fs.writeFileSync(path.join(OUTPUT, 'report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
if (fatal) throw fatal;
