import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// Focused native-browser direct-manipulation audit only:
// C03 Minkowski event and signed beta, plus the idealized classroom S04
// normalized Kepler phase-comparison preset. No TDSE, gravity-assist scene,
// hardware, weapons, targeting, or mission/trajectory design.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-compound-space');
const VIEWPORT = { width: 1440, height: 900 };
const C03 = {
  model: 'comp-relativity-quantum-tunneling',
  preset: 'minkowski-lorentz-twins',
  rendered: 'relativityQuantumRendered',
  viewport: 'relativityQuantumViewport'
};
const S04 = {
  model: 'stse-gravity-assist-rendezvous',
  preset: 'rendezvous-prograde-paradox',
  rendered: 'orbitCompareRendered',
  viewport: 'orbitCompareViewport'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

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
function near(name, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), name + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    name + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
function snapshot(canvas, renderedName, viewportName) {
  return canvas.evaluate((el, names) => ({
    rendered: el.dataset[names.rendered] ? JSON.parse(el.dataset[names.rendered]) : null,
    viewport: el.dataset[names.viewport] ? JSON.parse(el.dataset[names.viewport]) : null,
    rect: el.getBoundingClientRect().toJSON()
  }), { rendered: renderedName, viewport: viewportName });
}
async function waitSnapshot(page, canvasId, renderedName, viewportName) {
  await page.waitForFunction(({ canvasId, renderedName, viewportName }) => {
    const c = document.querySelector('[data-testid="' + canvasId + '"]');
    return c && c.dataset[renderedName] && c.dataset[viewportName];
  }, { canvasId, renderedName, viewportName }, { timeout: 20000 });
}
function worldToPage(s, world, label) {
  const v = s.viewport, r = s.rect;
  assert.ok(v && [v.width, v.height, v.scale, v.offsetX, v.offsetY].every(Number.isFinite) && v.scale > 0,
    label + ' missing finite canvas viewport: ' + JSON.stringify(v));
  assert.ok(r && r.width > 0 && r.height > 0, label + ' missing browser canvas rectangle');
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    label + ' mapped outside canvas: ' + JSON.stringify(point));
  return point;
}
async function hitTest(page, canvasId, point) {
  return page.evaluate(({ canvasId, x, y }) => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    const hit = document.elementFromPoint(x, y);
    return {
      isCanvas: hit === canvas,
      hitTestId: hit?.getAttribute('data-testid') || null,
      cursor: canvas ? getComputedStyle(canvas).cursor : null
    };
  }, { canvasId, x: point.x, y: point.y });
}
async function dragWorld(page, canvasId, before, from, to, label) {
  const a = worldToPage(before, from, label + ' source');
  const b = worldToPage(before, to, label + ' target');
  const hit = await hitTest(page, canvasId, a);
  assert.ok(hit.isCanvas, label + ' physical handle is obstructed: ' + JSON.stringify(hit));
  await page.mouse.move(a.x, a.y);
  await page.waitForTimeout(80);
  const cursor = await page.locator('[data-testid="' + canvasId + '"]').evaluate(el => getComputedStyle(el).cursor);
  await page.mouse.down();
  try {
    await page.mouse.move(b.x, b.y, { steps: 5 });
  } finally {
    await page.mouse.up();
  }
  return { fromPage: a, toPage: b, hit, cursorAfterHover: cursor };
}
async function inputValue(page, offline, key) {
  const testId = (offline ? 'sf-param-' : 'param-slider-') + key;
  const locator = page.getByTestId(testId);
  assert.equal(await locator.count(), 1, 'missing native parameter input ' + testId);
  return locator.evaluate(el => Number(el.value));
}
async function waitInput(page, offline, key, expected) {
  const testId = (offline ? 'sf-param-' : 'param-slider-') + key;
  await page.waitForFunction(({ testId, expected }) => {
    const el = document.querySelector('[data-testid="' + testId + '"]');
    return el && Number.isFinite(Number(el.value)) && Math.abs(Number(el.value) - expected) < 1e-8;
  }, { testId, expected }, { timeout: 12000 });
}
function lorentzOracle(beta, x, ct) {
  const gamma = 1 / Math.sqrt(1 - beta * beta);
  const xPrime = gamma * (x - beta * ct);
  const ctPrime = gamma * (ct - beta * x);
  return {
    gamma, xPrime, ctPrime,
    interval: ct * ct - x * x,
    stayProperTime: 10,
    travelerProperTime: 10 * Math.sqrt(1 - beta * beta)
  };
}
function assertC03(r, expected, label) {
  assert.ok(r && r.mode === 'minkowski-relativity', label + ' is not the isolated Minkowski model');
  near(label + ' immutable clock', r.t, 0, 1e-12);
  const p = r.params;
  near(label + ' actual signed beta', p.lorentzBeta, expected.beta, 1e-10);
  near(label + ' actual event x', p.eventX, expected.x, 1e-10);
  near(label + ' actual event ct', p.eventCt, expected.ct, 1e-10);
  const o = lorentzOracle(expected.beta, expected.x, expected.ct);
  near(label + ' gamma independent readback', r.lorentz.gamma, o.gamma);
  near(label + ' x-prime independent readback', r.lorentz.xPrime, o.xPrime);
  near(label + ' ct-prime independent readback', r.lorentz.ctPrime, o.ctPrime);
  near(label + ' invariant interval', r.lorentz.s2, o.interval);
  near(label + ' interval transform error', r.lorentz.err, 0, 1e-7);
  near(label + ' observer gamma', r.obs.gammaFactor, o.gamma);
  near(label + ' displayed x-prime', r.obs.eventXPrime, o.xPrime);
  near(label + ' displayed ct-prime', r.obs.eventCtPrime, o.ctPrime);
  near(label + ' second-frame interval', r.obs.intervalPrimeS2, o.interval);
  near(label + ' proper time, stay', r.obs.twinStayProperTime, o.stayProperTime);
  near(label + ' proper time, traveler', r.obs.twinTravelerProperTime, o.travelerProperTime);
  return o;
}
async function setC03Beta(page, offline, value, row) {
  // Both workbench and exported-file hosts expose the same model-local scalar
  // control anchored to the spacetime diagram, not the general inspector.
  const localButton = page.getByTestId('direct-scalar-minkowski-boost-speed');
  assert.equal(await localButton.count(), 1, 'missing C03 model-local signed-beta control');
  await localButton.waitFor({ state: 'visible', timeout: 7000 });
  await localButton.click();
  const field = page.getByTestId('direct-scalar-value-lorentzBeta');
  await field.waitFor({ state: 'visible', timeout: 5000 });
  await field.fill(String(value));
  await field.locator('xpath=ancestor::form').getByRole('button', { name: '应用' }).click();
  row.betaControlPath = offline ? 'standalone model-local scalar control' : 'live model-local scalar control';
}
function solveKeplerPhase(speedRatio) {
  // Idealized dimensionless two-body comparison: mu=1, r0=1, prograde
  // tangential speed v=1+Delta-v/v0. This checks phase only, not a mission.
  const energy = 0.5 * speedRatio * speedRatio - 1;
  assert.ok(energy < 0, 'S04 direct setting must remain on a bound Kepler ellipse');
  const a = -1 / (2 * energy);
  const e = 1 - 1 / a; // r0=1 is periapsis for a prograde tangential impulse
  assert.ok(e >= 0 && e < 1, 'S04 selected ellipse is physically bounded');
  const targetPeriod = 2 * Math.PI;
  const meanMotion = Math.sqrt(1 / (a * a * a));
  const meanAnomaly = meanMotion * targetPeriod;
  let eccentricAnomaly = meanAnomaly;
  for (let i = 0; i < 32; i++) {
    const f = eccentricAnomaly - e * Math.sin(eccentricAnomaly) - meanAnomaly;
    const fp = 1 - e * Math.cos(eccentricAnomaly);
    eccentricAnomaly -= f / fp;
  }
  const chaserAngle = 2 * Math.atan2(
    Math.sqrt(1 + e) * Math.sin(eccentricAnomaly / 2),
    Math.sqrt(1 - e) * Math.cos(eccentricAnomaly / 2)
  );
  return {
    source: 'independent Kepler equation, dimensionless mu=1 and r0=1',
    speedRatio, specificEnergy: energy, semiMajorAxis: a, eccentricity: e,
    targetPeriod, chaserAngle,
    phaseLag: targetPeriod + 0.08 - chaserAngle
  };
}
function assertS04Initial(r, viewport, deltaV, label) {
  assert.ok(r && r.mode === 'rendezvous', label + ' is not the idealized phase-comparison mode');
  assert.equal(r.rendezvousBurn, 'prograde-boost', label + ' must use only the benign prograde textbook preset');
  assert.equal(r.observationFrame, 'ground', label + ' must use the inertial ground frame');
  assert.ok(r.frameOrigin && Number.isFinite(r.frameOrigin.x) && Number.isFinite(r.frameOrigin.y),
    label + ' missing actual ground-frame origin');
  near(label + ' actual frame origin x', r.frameOrigin.x, 0, 1e-12);
  near(label + ' actual frame origin y', r.frameOrigin.y, 0, 1e-12);
  assert.ok(viewport && viewport.observationFrame === 'ground', label + ' viewport missing ground-frame identity');
  for (const [key, value] of Object.entries({ frameOrigin: { x: 0, y: 0 }, projectionOrigin: { x: 0, y: 0 } })) {
    const actual = viewport[key];
    assert.ok(actual && Number.isFinite(actual.x) && Number.isFinite(actual.y),
      label + ' viewport missing ' + key);
    near(label + ' viewport ' + key + ' x', actual.x, value.x, 1e-12);
    near(label + ' viewport ' + key + ' y', actual.y, value.y, 1e-12);
  }
  near(label + ' actual physics time', r.t, 0, 1e-12);
  near(label + ' outer physics time', r.outerTime, 0, 1e-12);
  near(label + ' actual initial radial x', r.posX, 1, 1e-9);
  near(label + ' actual initial radial y', r.posY, 0, 1e-9);
  near(label + ' normalized initial radius', Math.hypot(r.posX, r.posY), 1, 1e-9);
  near(label + ' initial chaser angle', r.chaserAngleRad, 0, 1e-9);
  near(label + ' initial target angle', r.targetAngleRad, 0.08, 1e-9);
  near(label + ' actual initial phase lag', r.phaseLagRad, 0.08, 1e-9);
  near(label + ' initial heliocentric speed', r.helioSpeed, 1 + deltaV, 1e-8);
  near(label + ' initial specific-energy change', r.deltaHelioEnergy, 0, 1e-9);
}
async function openWeb(browser, origin, model, report) {
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  watchPage(page, 'web', origin, report);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', model);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(modelId =>
    document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId,
  model, { timeout: 20000 });
  return { context, page };
}
function watchPage(page, transport, webOrigin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (transport === 'file') errors.push('network from file export: ' + request.url());
    else if (new URL(request.url()).origin !== webOrigin) errors.push('unexpected web origin: ' + request.url());
  });
}
async function screenshot(page, canvas, file) {
  const bytes = await canvas.screenshot({ animations: 'disabled' });
  fs.writeFileSync(path.join(OUT, file), bytes);
  return { file, sha256: hash(bytes) };
}
async function runC03(page, offline, transport, report) {
  const row = {
    id: C03.model + '/' + C03.preset, transport, status: 'HOLD',
    scope: 'Minkowski spacetime event E and signed beta only'
  };
  try {
    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    const canvas = page.getByTestId(canvasId);
    if (!offline) {
      await selectPreset(page, C03.preset, true);
    }
    await waitSnapshot(page, canvasId, C03.rendered, C03.viewport);
    const initial = await snapshot(canvas, C03.rendered, C03.viewport);
    assertC03(initial.rendered, { beta: 0.6, x: 3, ct: 5 }, 'C03 initial');
    assert.ok(initial.viewport, 'C03 missing actual source viewport');
    row.initial = initial.rendered;
    row.initialViewport = initial.viewport;
    row.before = await screenshot(page, canvas, 'c03-' + transport + '-before.png');

    const targetX = 4, targetCt = 5.5;
    const e0 = initial.rendered.event;
    const p0 = initial.rendered.params;
    const eventTarget = {
      x: e0.x + 0.225 * (targetX - p0.eventX),
      y: e0.y + 0.225 * (targetCt - p0.eventCt)
    };
    row.eventPointer = await dragWorld(page, canvasId, initial,
      { x: e0.x, y: e0.y }, eventTarget, 'C03 direct event E');
    await waitInput(page, offline, 'eventX', targetX);
    await waitInput(page, offline, 'eventCt', targetCt);
    const eventSnapshot = await snapshot(canvas, C03.rendered, C03.viewport);
    assertC03(eventSnapshot.rendered, { beta: 0.6, x: targetX, ct: targetCt }, 'C03 direct event readback');
    row.afterEvent = eventSnapshot.rendered;
    row.afterEventImage = await screenshot(page, canvas, 'c03-' + transport + '-event.png');

    await setC03Beta(page, offline, 0.4, row);
    await waitInput(page, offline, 'lorentzBeta', 0.4);
    const betaSnapshot = await snapshot(canvas, C03.rendered, C03.viewport);
    const independent = assertC03(betaSnapshot.rendered, { beta: 0.4, x: targetX, ct: targetCt }, 'C03 signed beta readback');
    row.afterBeta = betaSnapshot.rendered;
    row.independentLorentzReadback = independent;
    row.afterBetaImage = await screenshot(page, canvas, 'c03-' + transport + '-beta.png');
    assert.notEqual(row.afterBetaImage.sha256, row.before.sha256,
      'C03 actual canvas geometry/readout did not visibly respond to event/beta edits');

    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
    assert.equal(await play.isDisabled(), true, 'C03 analytic-static preset must not offer time playback');
    if (offline) {
      const step = page.getByRole('button', { name: '单步', exact: true });
      if (await step.count()) assert.equal(await step.isDisabled(), true, 'C03 static single-step must be disabled');
    } else {
      const step = page.getByTestId('btn-step');
      if (await step.count()) assert.equal(await step.isDisabled(), true, 'C03 static single-step must be disabled');
    }
    await page.waitForTimeout(160);
    const frozen = await snapshot(canvas, C03.rendered, C03.viewport);
    near('C03 frozen physics clock after parameter edits', frozen.rendered.t, 0, 1e-12);
    row.finalClock = frozen.rendered.t;
    row.status = 'PASS_SCOPED_NATIVE_WEB_AND_FILE_EVENT_BETA_STATIC_CLOCK';
  } catch (error) {
    row.error = String(error?.stack || error);
    try { row.failureImage = await screenshot(page, page.getByTestId(offline ? 'sf-canvas' : 'simulation-canvas'), 'c03-' + transport + '-HOLD.png'); } catch {}
  }
  report.rows.push(row);
}
async function runS04(page, offline, transport, report) {
  const row = {
    id: S04.model + '/' + S04.preset, transport, status: 'HOLD',
    scope: 'idealized classroom prograde Kepler phase comparison only; explicitly not rendezvous/docking or mission design'
  };
  try {
    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    const canvas = page.getByTestId(canvasId);
    if (!offline) {
      await selectPreset(page, S04.preset, true);
    }
    await waitSnapshot(page, canvasId, S04.rendered, S04.viewport);
    const initial = await snapshot(canvas, S04.rendered, S04.viewport);
    const deltaV0 = await inputValue(page, offline, 'deltaVFraction');
    near('S04 stock direct Delta-v fraction', deltaV0, 0.06, 1e-8);
    assertS04Initial(initial.rendered, initial.viewport, deltaV0, 'S04 initial');
    row.initial = initial.rendered;
    row.initialViewport = initial.viewport;
    row.before = await screenshot(page, canvas, 's04-' + transport + '-before.png');

    // At t=0 the exact normalized apparatus is r=(1,0), v=(0,1+deltaV).
    // The visible direct vector endpoint is origin + 0.42*v. Drag it to the
    // same prograde ray with v=1.12, changing only the initial Delta-v input.
    const speed0 = initial.rendered.helioSpeed;
    const from = { x: initial.rendered.posX, y: initial.rendered.posY + 0.42 * speed0 };
    const targetDeltaV = 0.12;
    const speedTarget = 1 + targetDeltaV;
    const to = { x: initial.rendered.posX, y: initial.rendered.posY + 0.42 * speedTarget };
    row.velocityPointer = await dragWorld(page, canvasId, initial, from, to, 'S04 initial prograde velocity vector');
    await waitInput(page, offline, 'deltaVFraction', targetDeltaV);
    await page.waitForFunction(({ canvasId, renderName }) => {
      const r = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.dataset[renderName] || 'null');
      return r && r.t === 0 && r.mode === 'rendezvous' && r.observationFrame === 'ground';
    }, { canvasId, renderName: S04.rendered }, { timeout: 10000 });
    const after = await snapshot(canvas, S04.rendered, S04.viewport);
    assertS04Initial(after.rendered, after.viewport, targetDeltaV, 'S04 after direct vector drag');
    const oracle = solveKeplerPhase(after.rendered.helioSpeed);
    row.actualInput = { deltaVFraction: targetDeltaV, normalizedInitialSpeed: after.rendered.helioSpeed };
    row.afterDirectInput = after.rendered;
    row.independentKeplerOracle = oracle;
    row.afterInputImage = await screenshot(page, canvas, 's04-' + transport + '-after-input.png');
    assert.notEqual(row.afterInputImage.sha256, row.before.sha256,
      'S04 direct vector drag did not alter actual rendered geometry/readout');

    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
    assert.equal(await play.isDisabled(), false, 'S04 evolving comparison should have an available play control');
    await play.click();
    await page.waitForFunction(({ canvasId, renderName, t }) => {
      const r = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.dataset[renderName] || 'null');
      return r && r.t > t;
    }, { canvasId, renderName: S04.rendered, t: 2 * Math.PI + 0.03 }, { timeout: 35000 });
    await play.click();
    await page.waitForTimeout(120);
    const run = await snapshot(canvas, S04.rendered, S04.viewport);
    assert.ok(run.rendered.t > 2 * Math.PI + 0.02, 'S04 actual native physics clock did not advance past the target period');
    assert.ok(Number.isFinite(run.rendered.phaseLagFirstPeriodRad),
      'S04 did not produce actual first-target-period phase comparison');
    near('S04 independent first-period Kepler phase lag', run.rendered.phaseLagFirstPeriodRad, oracle.phaseLag, 2e-3);
    row.firstTargetPeriod = {
      actualTime: run.rendered.t,
      actualPhaseLagRad: run.rendered.phaseLagFirstPeriodRad,
      independentKeplerOracle: oracle
    };
    row.afterRunImage = await screenshot(page, canvas, 's04-' + transport + '-after-one-period.png');

    // Initial-condition vector handles are required to disappear after the
    // actual trajectory starts. Attempt the original mouse gesture again;
    // it must not silently rewrite Delta-v at t>0.
    const oldHandle = worldToPage(initial, from, 'S04 stale initial-condition handle');
    await page.mouse.move(oldHandle.x, oldHandle.y);
    await page.mouse.down();
    try { await page.mouse.move(oldHandle.x + 18, oldHandle.y + 10, { steps: 3 }); }
    finally { await page.mouse.up(); }
    await page.waitForTimeout(120);
    near('S04 post-start direct-control lockout preserves Delta-v',
      await inputValue(page, offline, 'deltaVFraction'), targetDeltaV, 1e-8);
    const afterGuard = await snapshot(canvas, S04.rendered, S04.viewport);
    assert.ok(afterGuard.rendered.t > 2 * Math.PI, 'S04 stale handle attempt changed/reset the physical clock');
    row.postStartGuard = { t: afterGuard.rendered.t, deltaVFraction: targetDeltaV };
    row.status = 'PASS_SCOPED_NATIVE_WEB_AND_FILE_PHYSICS_DIRECT_VECTOR_PHASE_AND_INITIAL_ONLY_GUARD';
  } catch (error) {
    row.error = String(error?.stack || error);
    try { row.failureImage = await screenshot(page, page.getByTestId(offline ? 'sf-canvas' : 'simulation-canvas'), 's04-' + transport + '-HOLD.png'); } catch {}
  }
  report.rows.push(row);
}
function exportHtml(model, preset, name) {
  const file = path.join(OUT, name + '.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', model, '--preset', preset, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'single-file exporter did not produce ' + file);
  return file;
}
async function auditTransport(browser, transport, origin, report) {
  let context, page;
  try {
    if (transport === 'web') {
      const opened = await openWeb(browser, origin, C03.model, report.browserErrors);
      context = opened.context;
      page = opened.page;
      await runC03(page, false, transport, report);
      const next = await openWeb(browser, origin, S04.model, report.browserErrors);
      await context.close();
      context = next.context;
      page = next.page;
      await runS04(page, false, transport, report);
    } else {
      const c03File = exportHtml(C03.model, C03.preset, 'standalone-c03-minkowski');
      context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, offline: true, serviceWorkers: 'block' });
      page = await context.newPage();
      page.setDefaultTimeout(15000);
      watchPage(page, 'file', '', report.browserErrors);
      await page.goto(pathToFileURL(c03File).href, { waitUntil: 'domcontentloaded' });
      await runC03(page, true, transport, report);
      await context.close();
      const s04File = exportHtml(S04.model, S04.preset, 'standalone-s04-phase');
      context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, offline: true, serviceWorkers: 'block' });
      page = await context.newPage();
      page.setDefaultTimeout(15000);
      watchPage(page, 'file', '', report.browserErrors);
      await page.goto(pathToFileURL(s04File).href, { waitUntil: 'domcontentloaded' });
      await runS04(page, true, transport, report);
    }
  } finally {
    if (context) await context.close();
  }
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const phaseArg = process.argv.find(arg => arg.startsWith('--phase='));
  const phase = phaseArg ? phaseArg.slice('--phase='.length) : 'all';
  assert.ok(['all', 'web', 'file'].includes(phase), 'use --phase=all|web|file');
  const report = {
    mission: 'scoped benign C03 Minkowski event/beta + S04 idealized classroom Kepler phase',
    sourceRevision: sourceRevision(),
    phase,
    viewport: VIEWPORT,
    browserErrors: [],
    rows: [],
    startedAt: new Date().toISOString()
  };
  let browser, serverInfo;
  try {
    browser = await launchBrowser();
    if (phase === 'web' || phase === 'all') {
      serverInfo = await startDistServer();
      report.webOrigin = serverInfo.origin;
      await auditTransport(browser, 'web', serverInfo.origin, report);
    }
    if (phase === 'file' || phase === 'all') {
      await auditTransport(browser, 'file', '', report);
    }
  } finally {
    if (browser) await browser.close();
    if (serverInfo?.server) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if(report.rows.length!==(phase==='all'?4:2))holds.push({id:'required-rows',status:'HOLD',actual:report.rows.length});
  if (report.browserErrors.length) holds.push({ id: 'browser-runtime', status: 'HOLD', errors: report.browserErrors });
  console.log(JSON.stringify(report, null, 2));
  if (holds.length) {
    console.error('DOT_DIRECT_COMPOUND_SPACE: HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else {
    console.log('DOT_DIRECT_COMPOUND_SPACE: PASS (' + report.rows.length + '/' + report.rows.length + ')');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
