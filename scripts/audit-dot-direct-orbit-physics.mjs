import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// Focused direct-manipulation audit for benign academic orbital mechanics
// (M10 Kepler ellipse) and conical pendulum (M07) only.
// No mixed/detached presets, hardware, weapons, or Actions.
const SOURCE_BASE = 'f6eba2721aec0f23917aa997dec211f1b904e21b';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.resolve(ROOT, 'artifacts/dot-direct-orbit-physics');
const WEB = [
  { model: 'astro-orbital-mechanics', preset: 'kepler-ellipse-second-law', key: 'm10-kepler' },
  { model: 'mech-conical-turntable', preset: 'conical-pendulum-steady', key: 'm07-cone' }
];
const G = 6.6743e-11;
const M_EARTH = 5.972e24;
const EARTH_ORBIT_REF_M = 7.0e6;
const CLASSROOM_G = 9.8;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function close(name, actual, expected, tolerance = 1e-7) {
  assert.ok(Number.isFinite(actual), name + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance,
    name + ' expected ' + expected + ' ± ' + tolerance + ', got ' + actual);
}
function numberInput(page, key, testPrefix = 'param-slider-') {
  return page.locator('[data-testid="' + testPrefix + key + '"]').evaluate(el => Number(el.value));
}
async function waitParam(page, key, value, testPrefix = 'param-slider-') {
  await page.waitForFunction(({ name, expected, prefix }) => {
    const input = document.querySelector('[data-testid="' + prefix + name + '"]');
    return input && Math.abs(Number(input.value) - expected) < 1e-6;
  }, { name: key, expected: value, prefix: testPrefix }, { timeout: 12000 });
}
function readSnapshot(locator, renderName, viewportName) {
  return locator.evaluate((el, names) => ({
    rendered: el.dataset[names.render] ? JSON.parse(el.dataset[names.render]) : null,
    viewport: el.dataset[names.viewport] ? JSON.parse(el.dataset[names.viewport]) : null,
    rect: el.getBoundingClientRect().toJSON()
  }), { render: renderName, viewport: viewportName });
}
function readViewport(locator, viewportName) {
  return locator.evaluate((el, name) => ({
    viewport: el.dataset[name] ? JSON.parse(el.dataset[name]) : null,
    rect: el.getBoundingClientRect().toJSON()
  }), viewportName);
}
function worldToPage(snapshot, world) {
  const v = snapshot.viewport, r = snapshot.rect;
  assert.ok(v && Number.isFinite(v.width) && Number.isFinite(v.height) &&
    Number.isFinite(v.scale) && v.scale > 0, 'missing actual finite model viewport');
  assert.ok(r && r.width > 0 && r.height > 0, 'model canvas has no browser rectangle');
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    'mapped physical handle lies outside its actual canvas: ' + JSON.stringify(point));
  return point;
}
async function hitTest(page, testId, point) {
  return page.evaluate(({ id, x, y }) => {
    const target = document.elementFromPoint(x, y);
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    return { hitTestId: target?.getAttribute('data-testid') || null,
      isCanvas: target === canvas, cursor: canvas ? getComputedStyle(canvas).cursor : null };
  }, { id: testId, x: point.x, y: point.y });
}
async function dragWorld(page, testId, snapshot, fromWorld, toWorld) {
  const from = worldToPage(snapshot, fromWorld), to = worldToPage(snapshot, toWorld);
  const hit = await hitTest(page, testId, from);
  assert.ok(hit.isCanvas, 'actual handle point is intercepted: ' + JSON.stringify(hit));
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
async function cursorAt(page, testId, point) {
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(100);
  return hitTest(page, testId, point);
}
async function screenshot(page, name, report, testId = 'simulation-canvas') {
  const bytes = await page.getByTestId(testId).screenshot({ animations: 'disabled' });
  const file = name + '.png';
  fs.writeFileSync(path.join(OUTPUT, file), bytes);
  report.images.push({ file, sha256: hash(bytes) });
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
function m10IndependentReadback(v0Ratio, r1Ratio) {
  const mu = G * M_EARTH;
  const r = EARTH_ORBIT_REF_M * r1Ratio;
  const vCircular = Math.sqrt(mu / r);
  const v0 = v0Ratio * vCircular;
  const specificEnergy = 0.5 * v0 * v0 - mu / r;
  const semiMajorAxis = -mu / (2 * specificEnergy);
  const eccentricity = Math.abs((r * v0 * v0 / mu) - 1);
  const period = 2 * Math.PI * Math.sqrt(semiMajorAxis ** 3 / mu);
  return { source: 'independent Newtonian point-mass oracle, from observed direct input',
    r1M: r, vCircularMPerS: vCircular, v0Ratio, v0MPerS: v0,
    specificEnergyJPerKg: specificEnergy, semimajorAxisM: semiMajorAxis,
    eccentricity, periodS: period, periapsisM: semiMajorAxis * (1 - eccentricity) };
}
function assertM10Readback(readback, v0Ratio, r1Ratio, label) {
  assert.ok(readback && readback.mode === 'kepler-ellipse', label + ' missing actual M10 physics snapshot');
  const oracle = m10IndependentReadback(v0Ratio, r1Ratio);
  close(label + ' frame initial position xNorm', readback.xNorm, 1, 1e-10);
  close(label + ' frame initial position yNorm', readback.yNorm, 0, 1e-10);
  close(label + ' frame initial vxNorm', readback.vxNorm, 0, 1e-10);
  close(label + ' frame initial vyNorm', readback.vyNorm, v0Ratio, 1e-10);
  close(label + ' actual rNorm', readback.rNorm, 1, 1e-10);
  close(label + ' actual speedNorm', readback.speedNorm, v0Ratio, 1e-10);
  close(label + ' independent dimensional radius rSI', readback.rSI, oracle.r1M, 1e-4);
  close(label + ' independent dimensional speed speedSI', readback.speedSI, oracle.v0MPerS, 1e-6);
  close(label + ' independent normalized energy', readback.energyNorm, 0.5 * v0Ratio * v0Ratio - 1, 1e-10);
  close(label + ' independent angular momentum', readback.angularMomNorm, v0Ratio, 1e-10);
  close(label + ' independent eccentricity', readback.eccentricity, oracle.eccentricity, 1e-10);
  close(label + ' independent semi-major axis', readback.aSI, oracle.semimajorAxisM, 1e-4);
  return oracle;
}
function m07IndependentReadback(lengthM, omegaRadS, massKg) {
  const threshold = Math.sqrt(CLASSROOM_G / lengthM);
  const cosTheta = CLASSROOM_G / (omegaRadS * omegaRadS * lengthM);
  assert.ok(cosTheta > 0 && cosTheta < 1, 'selected M07 state must be on rotating cone branch');
  const theta = Math.acos(cosTheta);
  return { source: 'independent conical-pendulum balance',
    lengthM, omegaRadS, massKg, thresholdRadS: threshold,
    tensionN: massKg * omegaRadS * omegaRadS * lengthM,
    thetaRad: theta, thetaDeg: theta * 180 / Math.PI,
    radiusM: lengthM * Math.sin(theta),
    periodS: 2 * Math.PI / omegaRadS,
    verticalTensionN: massKg * CLASSROOM_G };
}
async function openWebModel(browser, origin, model, report) {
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
async function auditM10Web(browser, origin, report) {
  const { context, page, errors } = await openWebModel(browser, origin, 'astro-orbital-mechanics', report);
  const row = { id: 'astro-orbital-mechanics/kepler-ellipse-second-law', transport: 'web', status: 'HOLD' };
  try {
    await page.getByTestId('preset-select').selectOption('kepler-ellipse-second-law');
    const canvas = page.getByTestId('simulation-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="simulation-canvas"]');
      return c?.dataset.m10Viewport && c?.dataset.orbitDirectPhysics &&
        document.querySelector('[data-testid="param-slider-v0Ratio"]');
    }, null, { timeout: 20000 });
    const initialRatio = await numberInput(page, 'v0Ratio');
    close('stock M10 direct input v0/vcirc', initialRatio, 1.2, 1e-6);
    const initial = await readSnapshot(canvas, 'orbitDirectPhysics', 'm10Viewport');
    assert.ok(initial.rendered && initial.viewport, 'M10 physical snapshot or viewport missing');
    const initialOracle = assertM10Readback(initial.rendered, initialRatio, await numberInput(page, 'r1Ratio'), 'M10 initial');
    close('M10 initial physics time', initial.rendered.t, 0, 1e-10);
    const speed = Math.hypot(initial.rendered.vxNorm, initial.rendered.vyNorm);
    const tangent = { x: initial.rendered.vxNorm / speed, y: initial.rendered.vyNorm / speed };
    const initialHandle = { x: initial.rendered.xNorm + 0.35 * initial.rendered.vxNorm,
      y: initial.rendered.yNorm + 0.35 * initial.rendered.vyNorm };
    const targetRatio = 1.3;
    const target = { x: initial.rendered.xNorm + 0.35 * targetRatio * tangent.x,
      y: initial.rendered.yNorm + 0.35 * targetRatio * tangent.y };
    row.initialReadback = initial.rendered;
    row.initialIndependentDimensionalReadback = initialOracle;
    row.beforeImage = await screenshot(page, 'm10-kepler-before', report);
    row.directPointer = await dragWorld(page, 'simulation-canvas', initial, initialHandle, target);
    await waitParam(page, 'v0Ratio', targetRatio);
    const observedRatio = await numberInput(page, 'v0Ratio');
    close('M10 actual direct mouse readback v0/vcirc', observedRatio, targetRatio, 1e-6);
    const observedR1Ratio = await numberInput(page, 'r1Ratio');
    const after = await readSnapshot(canvas, 'orbitDirectPhysics', 'm10Viewport');
    assert.ok(after.rendered, 'M10 actual post-drag physics snapshot missing');
    const dimensional = assertM10Readback(after.rendered, observedRatio, observedR1Ratio, 'M10 after direct drag');
    close('M10 post-drag physics time remains initial', after.rendered.t, 0, 1e-10);
    assert.ok(dimensional.specificEnergyJPerKg < 0 && dimensional.eccentricity < 1,
      'M10 selected state must remain a bound ellipse');
    row.actualInput = { v0Ratio: observedRatio, r1Ratio: observedR1Ratio };
    row.actualReadback = after.rendered;
    row.independentDimensionalReadback = dimensional;
    row.afterInputImage = await screenshot(page, 'm10-kepler-after-input', report);
    assert.notEqual(row.afterInputImage, row.beforeImage, 'direct manipulation did not change the actual rendered canvas');

    await page.getByTestId('btn-play-pause').click();
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="simulation-canvas"]');
      const q = JSON.parse(c?.dataset.orbitDirectPhysics || 'null');
      return q && q.t > 0.05;
    }, null, { timeout: 12000 });
    await page.getByTestId('btn-play-pause').click();
    await page.waitForTimeout(120);
    const run = await readSnapshot(canvas, 'orbitDirectPhysics', 'm10Viewport');
    assert.ok(run.rendered.t > 0.05, 'M10 time guard was not exercised at t > 0');
    row.afterRunImage = await screenshot(page, 'm10-kepler-after-run', report);
    assert.notEqual(row.afterRunImage, row.afterInputImage, 'M10 canvas did not visibly advance during playback');
    const oldControlWorld = { x: initial.rendered.xNorm + 0.35 * targetRatio * tangent.x,
      y: initial.rendered.yNorm + 0.35 * targetRatio * tangent.y };
    const oldPoint = worldToPage(run, oldControlWorld);
    const guard = await cursorAt(page, 'simulation-canvas', oldPoint);
    row.postTimeGuard = { t: run.rendered.t, cursor: guard.cursor, hitIsCanvas: guard.isCanvas };
    const frozenInput = await numberInput(page, 'v0Ratio');
    await page.mouse.down();
    try { await page.mouse.move(oldPoint.x + 24, oldPoint.y + 8, { steps: 1 }); }
    finally { await page.mouse.up(); }
    await page.waitForTimeout(100);
    close('M10 post-time direct guard preserves v0/vcirc', await numberInput(page, 'v0Ratio'), frozenInput, 1e-6);
    assert.equal(frozenInput, targetRatio);
    assert.deepEqual(errors, [], 'unexpected external request or web page error');
    row.status = 'PASS_SCOPED_WEB_DIRECT_AND_INITIAL_TIME_GUARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'm10-kepler-HOLD', report); } catch { /* preserve first failure */ }
  } finally {
    report.rows.push(row);
    await context.close();
  }
}
async function auditM07Web(browser, origin, report) {
  const { context, page, errors } = await openWebModel(browser, origin, 'mech-conical-turntable', report);
  const row = { id: 'mech-conical-turntable/conical-pendulum-steady', transport: 'web', status: 'HOLD' };
  try {
    await page.getByTestId('preset-select').selectOption('conical-pendulum-steady');
    const canvas = page.getByTestId('simulation-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="simulation-canvas"]');
      return c?.dataset.turntableRendered && c?.dataset.turntableViewport &&
        document.querySelector('[data-testid="param-slider-pendulumLength"]');
    }, null, { timeout: 20000 });
    const before = await readSnapshot(canvas, 'turntableRendered', 'turntableViewport');
    close('M07 initial time', before.rendered.t, 0, 1e-10);
    close('M07 stock mode', before.rendered.mode === 'conical-pendulum' ? 1 : 0, 1, 0);
    const length0 = await numberInput(page, 'pendulumLength');
    close('M07 stock rope length', length0, 1.5, 1e-6);
    const origin = { x: 0, y: 1.1 };
    const bob = { x: before.rendered.xA, y: before.rendered.yA };
    const targetLength = 1.8;
    const radial = { x: (bob.x - origin.x) * targetLength / length0,
      y: origin.y + (bob.y - origin.y) * targetLength / length0 };
    row.beforeImage = await screenshot(page, 'm07-cone-before', report);
    row.directPointer = await dragWorld(page, 'simulation-canvas', before, bob, radial);
    await waitParam(page, 'pendulumLength', targetLength);
    const after = await readSnapshot(canvas, 'turntableRendered', 'turntableViewport');
    close('M07 direct geometry readback length', after.rendered.ropeLength, targetLength, 1e-9);
    const massKg = await numberInput(page, 'massA'), omega = await numberInput(page, 'omega');
    const oracle = m07IndependentReadback(targetLength, omega, massKg);
    close('M07 independent Tension readback', after.rendered.tensionN, oracle.tensionN, 1e-8);
    close('M07 independent cone angle readback', after.rendered.coneAngleDeg, oracle.thetaDeg, 1e-8);
    close('M07 independent horizontal radius readback', after.rendered.rA, oracle.radiusM, 1e-8);
    close('M07 independent vertical force balance', after.rendered.coneTensionY, oracle.verticalTensionN, 1e-8);
    close('M07 independent vertical net force', after.rendered.coneNetY, 0, 1e-8);
    close('M07 independent period', after.rendered.period, oracle.periodS, 1e-8);
    close('M07 rotation branch', after.rendered.rotatingCone, 1, 0);
    row.actualInput = { massKg, omegaRadS: omega, pendulumLengthM: targetLength };
    row.actualReadback = after.rendered;
    row.independentDimensionalReadback = oracle;
    row.afterInputImage = await screenshot(page, 'm07-cone-after-input', report);
    assert.notEqual(row.afterInputImage, row.beforeImage, 'M07 mouse geometry did not alter rendered apparatus');

    await page.getByTestId('btn-play-pause').click();
    await page.waitForFunction(() => {
      const r = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.turntableRendered || 'null');
      return r && r.t > 0.05;
    }, null, { timeout: 12000 });
    await page.getByTestId('btn-play-pause').click();
    await page.waitForTimeout(120);
    const advanced = await readSnapshot(canvas, 'turntableRendered', 'turntableViewport');
    assert.ok(advanced.rendered.t > 0.05, 'M07 time guard was not exercised at t>0');
    const currentBob = { x: advanced.rendered.xA, y: advanced.rendered.yA };
    const currentLength = await numberInput(page, 'pendulumLength');
    const attempted = { x: origin.x + (currentBob.x - origin.x) * 1.1,
      y: origin.y + (currentBob.y - origin.y) * 1.1 };
    const oldHandlePoint = worldToPage(advanced, currentBob);
    const guard = await cursorAt(page, 'simulation-canvas', oldHandlePoint);
    await page.mouse.down();
    try {
      const targetPoint = worldToPage(advanced, attempted);
      await page.mouse.move(targetPoint.x, targetPoint.y, { steps: 1 });
    } finally { await page.mouse.up(); }
    await page.waitForTimeout(100);
    close('M07 post-time direct guard preserves length', await numberInput(page, 'pendulumLength'), currentLength, 1e-6);
    row.postTimeGuard = { t: advanced.rendered.t, cursor: guard.cursor, actualLengthM: currentLength };
    assert.deepEqual(errors, [], 'unexpected external request or web page error');
    row.afterRunImage = await screenshot(page, 'm07-cone-after-run', report);
    row.status = 'PASS_SCOPED_WEB_DIRECT_PHYSICS_AND_INITIAL_TIME_GUARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'm07-cone-HOLD', report); } catch { /* preserve first failure */ }
  } finally {
    report.rows.push(row);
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
    const entry = { model, preset, path: path.relative(ROOT, output),
      status: 'BUILD_HOLD', error: String(error?.stderr || error?.stack || error).slice(0, 5000) };
    report.fileExports.push(entry);
    return null;
  }
}
async function openOffline(browser, exported, report, key) {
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
async function auditM07File(browser, exported, report) {
  const session = await openOffline(browser, exported, report, 'mech-conical-turntable/conical-pendulum-steady');
  if (!session) return;
  const { context, page, errors, row } = session;
  try {
    await page.getByTestId('sf-turntable-readouts').waitFor({ state: 'visible' });
    const canvas = page.getByTestId('sf-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      return c?.dataset.turntableRendered && c?.dataset.turntableViewport &&
        document.querySelector('[data-testid="sf-param-pendulumLength"]');
    }, null, { timeout: 20000 });
    const before = await readSnapshot(canvas, 'turntableRendered', 'turntableViewport');
    close('M07 offline initial time', before.rendered.t, 0, 1e-10);
    assert.equal(before.rendered.mode, 'conical-pendulum');
    const length0 = before.rendered.ropeLength;
    const massKg = Number(await page.locator('[data-testid="sf-param-massA"]').evaluate(el => el.value));
    const omega = Number(await page.locator('[data-testid="sf-param-omega"]').evaluate(el => el.value));
    const targetLength = 1.8;
    const origin = { x: 0, y: 1.1 };
    const bob = { x: before.rendered.xA, y: before.rendered.yA };
    const target = { x: origin.x + (bob.x - origin.x) * targetLength / length0,
      y: origin.y + (bob.y - origin.y) * targetLength / length0 };
    row.beforeImage = await screenshot(page, 'm07-cone-offline-before', report, 'sf-canvas');
    row.directPointer = await dragWorld(page, 'sf-canvas', before, bob, target);
    await waitParam(page, 'pendulumLength', targetLength, 'sf-param-');
    const after = await readSnapshot(canvas, 'turntableRendered', 'turntableViewport');
    close('M07 offline actual geometry length', after.rendered.ropeLength, targetLength, 1e-9);
    const oracle = m07IndependentReadback(targetLength, omega, massKg);
    close('M07 offline actual tension', after.rendered.tensionN, oracle.tensionN, 1e-8);
    close('M07 offline actual angle', after.rendered.coneAngleDeg, oracle.thetaDeg, 1e-8);
    close('M07 offline actual radius', after.rendered.rA, oracle.radiusM, 1e-8);
    close('M07 offline vertical force balance', after.rendered.coneTensionY, oracle.verticalTensionN, 1e-8);
    close('M07 offline period', after.rendered.period, oracle.periodS, 1e-8);
    const read = async key => Number((await page.getByTestId('sf-turntable-' + key).innerText()).match(/-?\d+(?:\.\d+)?/)?.[0]);
    close('M07 visible offline tension readout', await read('tensionN'), oracle.tensionN, 0.0006);
    close('M07 visible offline angle readout', await read('coneAngleDeg'), oracle.thetaDeg, 0.0006);
    close('M07 visible offline radius readout', await read('rA'), oracle.radiusM, 0.0006);
    close('M07 visible offline period readout', await read('period'), oracle.periodS, 0.0006);
    row.actualReadback = after.rendered;
    row.independentDimensionalReadback = oracle;
    row.afterInputImage = await screenshot(page, 'm07-cone-offline-after-input', report, 'sf-canvas');
    assert.notEqual(row.afterInputImage, row.beforeImage, 'offline direct geometry did not alter the apparatus');

    await page.getByTestId('sf-play-pause').click();
    await page.waitForFunction(() => {
      const r = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.turntableRendered || 'null');
      return r && r.t > 0.05;
    }, null, { timeout: 12000 });
    await page.getByTestId('sf-play-pause').click();
    await page.waitForTimeout(100);
    const advanced = await readSnapshot(canvas, 'turntableRendered', 'turntableViewport');
    assert.ok(advanced.rendered.t > 0.05, 'M07 standalone time guard not exercised at t > 0');
    const currentLength = Number(await page.locator('[data-testid="sf-param-pendulumLength"]').evaluate(el => el.value));
    const currentBob = { x: advanced.rendered.xA, y: advanced.rendered.yA };
    const attempted = { x: origin.x + (currentBob.x - origin.x) * 1.1,
      y: origin.y + (currentBob.y - origin.y) * 1.1 };
    const currentPoint = worldToPage(advanced, currentBob);
    const guard = await cursorAt(page, 'sf-canvas', currentPoint);
    await page.mouse.down();
    try { const to = worldToPage(advanced, attempted); await page.mouse.move(to.x, to.y, { steps: 1 }); }
    finally { await page.mouse.up(); }
    await page.waitForTimeout(100);
    close('M07 offline post-time handle lockout', Number(await page.locator('[data-testid="sf-param-pendulumLength"]').evaluate(el => el.value)), currentLength, 1e-6);
    row.postTimeGuard = { t: advanced.rendered.t, cursor: guard.cursor, actualLengthM: currentLength };
    assert.deepEqual(errors, [], 'disconnected M07 file made an external request or raised a page error');
    row.afterRunTime = advanced.rendered.t;
    row.status = 'PASS_SCOPED_DISCONNECTED_DIRECT_PHYSICS_AND_TIME_GUARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'm07-cone-offline-HOLD', report, 'sf-canvas'); } catch { /* keep first failure */ }
  } finally { report.rows.push(row); await context.close(); }
}
async function auditM10File(browser, exported, report) {
  const session = await openOffline(browser, exported, report, 'astro-orbital-mechanics/kepler-ellipse-second-law');
  if (!session) return;
  const { context, page, errors, row } = session;
  try {
    const canvas = page.getByTestId('sf-canvas');
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      return c?.dataset.orbitDirectPhysics && c?.dataset.m10Viewport &&
        document.querySelector('[data-testid="sf-param-v0Ratio"]');
    }, null, { timeout: 20000 });
    const initialRatio = await numberInput(page, 'v0Ratio', 'sf-param-');
    close('M10 offline selected preset v0/vcirc', initialRatio, 1.2, 1e-6);
    const initial = await readSnapshot(canvas, 'orbitDirectPhysics', 'm10Viewport');
    const initialR1Ratio = await numberInput(page, 'r1Ratio', 'sf-param-');
    const initialOracle = assertM10Readback(initial.rendered, initialRatio, initialR1Ratio, 'M10 disconnected initial');
    close('M10 offline initial time', initial.rendered.t, 0, 1e-10);
    const speed = Math.hypot(initial.rendered.vxNorm, initial.rendered.vyNorm);
    const tangent = { x: initial.rendered.vxNorm / speed, y: initial.rendered.vyNorm / speed };
    const origin = { x: initial.rendered.xNorm, y: initial.rendered.yNorm };
    const initialHandle = { x: origin.x + 0.35 * initial.rendered.vxNorm,
      y: origin.y + 0.35 * initial.rendered.vyNorm };
    const targetRatio = 1.3;
    const target = { x: origin.x + 0.35 * targetRatio * tangent.x,
      y: origin.y + 0.35 * targetRatio * tangent.y };
    row.initialReadback = initial.rendered;
    row.initialIndependentDimensionalReadback = initialOracle;
    row.beforeImage = await screenshot(page, 'm10-kepler-offline-before', report, 'sf-canvas');
    row.directPointer = await dragWorld(page, 'sf-canvas', initial, initialHandle, target);
    await waitParam(page, 'v0Ratio', targetRatio, 'sf-param-');
    const observed = await numberInput(page, 'v0Ratio', 'sf-param-');
    close('M10 offline direct input readback', observed, targetRatio, 1e-6);
    const after = await readSnapshot(canvas, 'orbitDirectPhysics', 'm10Viewport');
    const oracle = assertM10Readback(after.rendered, observed, initialR1Ratio, 'M10 disconnected after drag');
    close('M10 offline direct edit remains initial', after.rendered.t, 0, 1e-10);
    row.actualReadback = after.rendered;
    row.independentDimensionalReadback = oracle;
    row.afterInputImage = await screenshot(page, 'm10-kepler-offline-after-input', report, 'sf-canvas');
    assert.notEqual(row.afterInputImage, row.beforeImage, 'offline M10 direct input did not change rendered orbit');

    await page.getByTestId('sf-play-pause').click();
    await page.waitForFunction(() => {
      const r = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.orbitDirectPhysics || 'null');
      return r && r.t > 0.05 && Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime) > 0.05;
    }, null, { timeout: 12000 });
    await page.getByTestId('sf-play-pause').click();
    await page.waitForTimeout(100);
    const advanced = await readSnapshot(canvas, 'orbitDirectPhysics', 'm10Viewport');
    assert.ok(advanced.rendered.t > 0.05, 'M10 standalone time guard not exercised at t > 0');
    const currentInput = await numberInput(page, 'v0Ratio', 'sf-param-');
    const oldHandleWorld = { x: origin.x + 0.35 * targetRatio * tangent.x,
      y: origin.y + 0.35 * targetRatio * tangent.y };
    const oldPoint = worldToPage(advanced, oldHandleWorld);
    const guard = await cursorAt(page, 'sf-canvas', oldPoint);
    await page.mouse.down();
    try { await page.mouse.move(oldPoint.x + 22, oldPoint.y + 10, { steps: 1 }); }
    finally { await page.mouse.up(); }
    await page.waitForTimeout(100);
    close('M10 offline post-time handle lockout', await numberInput(page, 'v0Ratio', 'sf-param-'), currentInput, 1e-6);
    assert.equal(currentInput, targetRatio);
    assert.ok(await page.getByTestId('sf-scope-channels').count(), 'M10 file telemetry channel controls absent');
    const sampleCount = Number(await page.getByTestId('sf-uplot').getAttribute('data-sample-count'));
    assert.ok(Number.isFinite(sampleCount) && sampleCount > 0, 'M10 disconnected telemetry samples are absent');
    row.postTimeGuard = { t: advanced.rendered.t, cursor: guard.cursor, v0Ratio: currentInput };
    row.telemetrySampleCount = sampleCount;
    row.afterRunImage = await screenshot(page, 'm10-kepler-offline-after-run', report, 'sf-canvas');
    assert.deepEqual(errors, [], 'disconnected M10 file made an external request or raised a page error');
    row.status = 'PASS_SCOPED_DISCONNECTED_DIRECT_PHYSICS_AND_TIME_GUARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await screenshot(page, 'm10-kepler-offline-HOLD', report, 'sf-canvas'); } catch { /* preserve first failure */ }
  } finally { report.rows.push(row); await context.close(); }
}
let site = null, browser = null, fatal = null;
const report = { scope: 'M10 bound Kepler ellipse and M07 conical pendulum only',
  sourceBase: SOURCE_BASE, sourceRevision: sourceRevision(), createdAt: new Date().toISOString(),
  fileExports: [], rows: [], images: [], errors: [] };
try {
  fs.mkdirSync(OUTPUT, { recursive: true });
  site = await startDistServer();
  browser = await launchBrowser();
  const onlyM07=process.env.PF_DIRECT_ORBIT_ONLY==='M07';
  const m10File=onlyM07?null:exportStandalone('astro-orbital-mechanics','kepler-ellipse-second-law','m10-kepler',report);
  const m07File = exportStandalone('mech-conical-turntable', 'conical-pendulum-steady', 'm07-cone', report);
  if(!onlyM07)await auditM10Web(browser,site.origin,report);
  await auditM07Web(browser, site.origin, report);
  if(!onlyM07)await auditM10File(browser,m10File,report);
  await auditM07File(browser, m07File, report);
  const required = report.rows.filter(row => row.transport === 'web');
  if (required.length !== (onlyM07?1:2) || required.some(row => !row.status.startsWith('PASS_SCOPED_WEB'))) {
    throw new Error('M07/M10 actual web handle and physics checks remain incomplete; inspect report rows.');
  }
  const filesBuilt = report.fileExports.length === (onlyM07?1:2) && report.fileExports.every(row => row.status === 'BUILT');
  const filesPassed = report.rows.filter(row => row.transport === 'file://').length === (onlyM07?1:2) &&
    report.rows.filter(row => row.transport === 'file://').every(row => row.status.startsWith('PASS_SCOPED_DISCONNECTED'));
  report.overall = filesBuilt && filesPassed
    ? 'PASS_SCOPED_WEB_DIRECT_AND_DISCONNECTED_FILE_PHYSICS'
    : 'PASS_SCOPED_WEB_DIRECT_FILE_BUILD_OR_READBACK_HOLD';
  if(!filesBuilt||!filesPassed)throw new Error('Explicit scoped disconnected physics/direct-event gate did not pass');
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
