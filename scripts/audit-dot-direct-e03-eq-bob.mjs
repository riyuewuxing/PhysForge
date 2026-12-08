import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-e03-eq-bob');
const exportsDir = path.join(out, 'singlefile');
const viewport = { width: 1440, height: 900 };
const modelId = 'em-ac-field-oscilloscope';
const presetId = 'equivalent-gravity-tilted';
const initial = { length: 1.2, angleDeg: -10, fieldX: 9.8, fieldY: 0 };
const targetAngleDeg = -5;
const selected = process.argv[2] || 'both';
assert.ok(['web', 'offline', 'both'].includes(selected), 'use web, offline, or both');
const runWeb = selected !== 'offline';
const runOffline = selected !== 'web';
const canvasIdFor = variant => variant === 'offline' ? 'sf-canvas' : 'simulation-canvas';

const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  status: 'RUNNING',
  scope: 'E03 adjacent safe classroom pure-math geometry only: equivalent-gravity bob initial-state manipulation. No screen/CRT mode, apparatus, equipment, voltage, radiation, or hardware.',
  selectedPreset: presetId,
  candidate: { changedInput: 'initialAngleDeg via the actual eq-bob geometry handle', fromDeg: initial.angleDeg, toDeg: targetAngleDeg, lengthM: initial.length },
  exports: {},
  runs: {},
  parity: {},
  screenshots: [],
  nativeEvents: {},
  errors: [],
  externalRequests: [],
  failedResponses: []
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function near(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function rad(deg) { return deg * Math.PI / 180; }
function worldToPage(view, rect, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  const point = {
    x: rect.x + (0.45 * view.width + view.offsetX + world.x * ppm) * rect.width / view.width,
    y: rect.y + (0.50 * view.height + view.offsetY - world.y * ppm) * rect.height / view.height
  };
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), 'painted bob mapping requires finite client coordinates');
  return point;
}
function expectedBob(length, angleDeg) {
  const theta = rad(angleDeg);
  return { x: length * Math.sin(theta), y: -length * Math.cos(theta) };
}
function independentReadback(frame) {
  const x = frame.eqX, y = frame.eqY, omega = frame.eqOmega;
  const length = Math.hypot(x, y);
  const theta = Math.atan2(x, -y);
  const gx = frame.eqFieldAccelX;
  const gy = frame.eqFieldAccelY - 9.8;
  return {
    length,
    angleDeg: theta * 180 / Math.PI,
    xExpected: length * Math.sin(theta),
    yExpected: -length * Math.cos(theta),
    gEff: Math.hypot(gx, gy),
    thetaDDot: (gx * Math.cos(theta) + gy * Math.sin(theta)) / length,
    rodForceN: length * omega * omega + gx * Math.sin(theta) - gy * Math.cos(theta),
    energyJ: 0.5 * length * length * omega * omega -
      length * (gx * Math.sin(theta) - gy * Math.cos(theta))
  };
}
async function readFrame(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.acRendered || 'null'));
}
async function readView(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.acView || 'null'));
}
async function capture(page, canvasId, name) {
  const pageBytes = await page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvasBytes = await page.getByTestId(canvasId).screenshot({ path: path.join(out, name + '-canvas.png'), animations: 'disabled' });
  report.screenshots.push(
    { file: name + '.png', bytes: pageBytes.length, sha256: sha256(pageBytes) },
    { file: name + '-canvas.png', bytes: canvasBytes.length, sha256: sha256(canvasBytes) }
  );
}
async function exportFixture(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', modelId,
    '--preset', presetId,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('exact standalone export failed: ' + String(result.stderr || result.stdout || result.error || 'unknown error').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function openRun(browser, site, variant, htmlFile) {
  const offline = variant === 'offline';
  const canvasId = canvasIdFor(variant);
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(() => {
    window.__pfE03Pointer = [];
    for (const type of ['pointerdown','pointermove','pointerup','gotpointercapture','lostpointercapture','pointercancel']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target : null;
        const marked = target?.closest('[data-testid]');
        window.__pfE03Pointer.push({
          type: event.type,
          trusted: event.isTrusted,
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          testid: marked?.getAttribute('data-testid') || null,
          x: event.clientX,
          y: event.clientY
        });
      }, true);
    }
  });
  page.on('pageerror', error => report.errors.push(variant + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(variant + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + ': ' + response.status() + ' ' + response.url());
  });
  try {
    const url = offline ? pathToFileURL(htmlFile).href : site.origin + '/PhysForge/?model=' + modelId;
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), modelId);
      await page.locator('[data-preset-id="' + presetId + '"]').click();
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
      await page.getByTestId('preset-select').selectOption(presetId);
    }
    await page.waitForFunction(({ canvas, mode }) => {
      const el = document.querySelector('[data-testid="' + canvas + '"]');
      const frame = JSON.parse(el?.dataset.acRendered || 'null');
      return frame && frame.t === 0 && frame.mode === mode;
    }, { canvas: canvasId, mode: 'equivalent-gravity' });
    return { context, page, canvasId, variant, offline };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function validateAndDrag(run) {
  const before = await readFrame(run.page, run.canvasId);
  const view = await readView(run.page, run.canvasId);
  const canvas = run.page.getByTestId(run.canvasId);
  const rect = await canvas.boundingBox();
  assert.ok(before && view && rect, run.variant + ' has actual E03 scene, view, and canvas bounds');
  assert.equal(before.mode, 'equivalent-gravity');
  assert.equal(before.t, 0, run.variant + ' direct geometry edit starts on valid initial-state surface');
  assert.equal(before.eqFieldAccelX, initial.fieldX);
  assert.equal(before.eqFieldAccelY, initial.fieldY);
  near(before.eqOmega, 0, run.variant + ' pendulum begins at rest', 1e-12);
  const beforeGeometry = independentReadback(before);
  near(beforeGeometry.length, initial.length, run.variant + ' authored pendulum length', 1e-9);
  near(beforeGeometry.angleDeg, initial.angleDeg, run.variant + ' authored bob angle', 1e-8);
  const stockBob = expectedBob(initial.length, initial.angleDeg);
  near(before.eqX, stockBob.x, run.variant + ' original endpoint x', 1e-9);
  near(before.eqY, stockBob.y, run.variant + ' original endpoint y', 1e-9);

  const source = worldToPage(view, rect, stockBob);
  const targetWorld = expectedBob(initial.length, targetAngleDeg);
  const target = worldToPage(view, rect, targetWorld);
  const hit = await run.page.evaluate(({ x, y, testid }) => {
    const el = document.querySelector('[data-testid="' + testid + '"]');
    const hit = document.elementFromPoint(x, y);
    return {
      exactCanvasHit: hit === el,
      hitTag: hit?.tagName || null,
      hitTestId: hit?.closest('[data-testid]')?.getAttribute('data-testid') || null,
      sourceInsideCanvas: !!el && x >= el.getBoundingClientRect().left && x <= el.getBoundingClientRect().right &&
        y >= el.getBoundingClientRect().top && y <= el.getBoundingClientRect().bottom
    };
  }, { x: source.x, y: source.y, testid: run.canvasId });
  assert.ok(hit.exactCanvasHit && hit.sourceInsideCanvas,
    run.variant + ' native pointer starts on the visible bob canvas target: ' + JSON.stringify(hit));
  assert.ok(target.x >= rect.x && target.x <= rect.x + rect.width && target.y >= rect.y && target.y <= rect.y + rect.height,
    run.variant + ' target remains on the actual simulation canvas');

  await capture(run.page, run.canvasId, run.variant + '-equivalent-gravity-stock');
  await run.page.mouse.move(source.x, source.y);
  // Capture is dispatched by the browser before the next pointer event, not synchronously by down.
  await run.page.mouse.down();
  try { await run.page.mouse.move(target.x, target.y, { steps: 6 }); }
  finally { await run.page.mouse.up(); }
  report.nativeEvents[run.variant] = await run.page.evaluate(() => window.__pfE03Pointer || []);
  report.runs[run.variant] = {stage:'pointer sequence sent', source, target, measured: await readFrame(run.page, run.canvasId)};
  await run.page.waitForFunction(({ canvas, angle }) => {
    const el = document.querySelector('[data-testid="' + canvas + '"]');
    const frame = JSON.parse(el?.dataset.acRendered || 'null');
    return frame && frame.t === 0 && Math.abs(frame.eqThetaDeg - angle) < 1e-8;
  }, { canvas: run.canvasId, angle: targetAngleDeg });

  const after = await readFrame(run.page, run.canvasId);
  const afterView = await readView(run.page, run.canvasId);
  const afterGeometry = independentReadback(after);
  const targetBob = expectedBob(initial.length, targetAngleDeg);
  near(afterGeometry.length, initial.length, run.variant + ' measured length remains 1.2 m after angular edit', 1e-8);
  near(afterGeometry.angleDeg, targetAngleDeg, run.variant + ' independently inferred bob angle', 1e-8);
  near(after.eqX, targetBob.x, run.variant + ' independent metric endpoint x', 1e-8);
  near(after.eqY, targetBob.y, run.variant + ' independent metric endpoint y', 1e-8);
  near(afterGeometry.xExpected, after.eqX, run.variant + ' geometric inverse x closure', 1e-10);
  near(afterGeometry.yExpected, after.eqY, run.variant + ' geometric inverse y closure', 1e-10);
  near(after.eqFieldAccelX, initial.fieldX, run.variant + ' edit preserves applied horizontal equivalent acceleration', 1e-10);
  near(after.eqFieldAccelY, initial.fieldY, run.variant + ' edit preserves vertical equivalent acceleration', 1e-10);
  near(after.eqOmega, 0, run.variant + ' direct edit leaves the pendulum at rest', 1e-12);
  near(after.eqThetaDDot, afterGeometry.thetaDDot, run.variant + ' independent angular acceleration readback', 1e-9);
  near(after.rodForceN, afterGeometry.rodForceN, run.variant + ' independent signed rod constraint readback', 1e-9);
  near(after.eqTotalEnergy, afterGeometry.energyJ, run.variant + ' independent initial energy readback', 1e-9);
  assert.ok(afterView && Number.isFinite(afterView.scale));
  const pointer = await run.page.evaluate(() => window.__pfE03Pointer || []);
  const trusted = pointer.filter(e => e.trusted);
  const down = trusted.find(e => e.type === 'pointerdown' && e.testid === run.canvasId);
  const downAt = trusted.indexOf(down);
  const afterDown = downAt >= 0 ? trusted.slice(downAt) : [];
  const pointerCapture = afterDown.find(e => e.type === 'gotpointercapture' && e.pointerId === down.pointerId);
  const move = afterDown.find(e => e.type === 'pointermove' && e.testid === run.canvasId && e.pointerId === down.pointerId);
  const up = afterDown.find(e => e.type === 'pointerup' && e.testid === run.canvasId && e.pointerId === down.pointerId);
  const lost = afterDown.find(e => e.type === 'lostpointercapture' && e.pointerId === down.pointerId);
  assert.ok(down && pointerCapture && move && up && lost, run.variant + ' has real trusted pointerdown/capture/move/up/lost-capture trail for the canvas drag');
  await capture(run.page, run.canvasId, run.variant + '-equivalent-gravity-edited');
  report.nativeEvents[run.variant] = trusted;
  report.runs[run.variant] = {
    presetId,
    host: run.variant,
    control: 'eq-bob',
    before: { rendered: before, inferred: beforeGeometry, view, canvas: rect, sourcePagePoint: source },
    pointerTarget: target,
    nativeCapture: { pointerId: down.pointerId, down, capture, up, lost },
    after: { rendered: after, inferred: afterGeometry, view: afterView },
    geometricTarget: targetWorld,
    status: 'PASS_SCOPED'
  };
  return { before, after, beforeGeometry, afterGeometry };
}
async function runVariant(browser, site, variant, htmlFile) {
  const run = await openRun(browser, site, variant, htmlFile);
  try { return await validateAndDrag(run); }
  finally { await run.context.close(); }
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')), 'apps/web/dist/index.html is required; use the approved public Web build');
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  let htmlFile = null;
  if (runOffline) {
    htmlFile = path.join(exportsDir, presetId + '.html');
    report.exports[presetId] = await exportFixture(htmlFile);
  }
  const site = runWeb ? await startDistServer() : null;
  const browser = await launchBrowser();
  try {
    const outputs = {};
    if (runWeb) outputs.web = await runVariant(browser, site, 'web', htmlFile);
    if (runOffline) outputs.offline = await runVariant(browser, site, 'offline', htmlFile);
    if (outputs.web && outputs.offline) {
      for (const key of ['eqFieldAccelX','eqFieldAccelY','eqX','eqY','eqThetaDeg','eqOmega','rodForceN','eqTotalEnergy','eqThetaDDot']) {
        near(outputs.web.after[key], outputs.offline.after[key], 'Web/file independent bob-scene parity.' + key, 1e-9);
      }
      report.parity[presetId] = {
        nativeEditedStateWebFileMatched: true,
        matchedKeys: ['eqFieldAccelX','eqFieldAccelY','eqX','eqY','eqThetaDeg','eqOmega','rodForceN','eqTotalEnergy','eqThetaDDot'],
        gestureAndScreenshotsCheckedIndependentlyPerHost: true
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
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
}
main().catch(error => {
  report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
