import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// M10 scope: only the distinct classroom Kepler escape-threshold preset.
// The unchanged kepler-ellipse-second-law proof is deliberately reused rather
// than repeated. No Hohmann/transfer, intercept, route, or mixed-mode presets.
const PRODUCT_BASE = 'c285b7661b8a72fe25dc420473f0a3c197f6c8bc';
const MODEL = 'astro-orbital-mechanics';
const PRESET = 'solar-escape-velocity';
const CANVAS = 'simulation-canvas';
const OFFLINE_CANVAS = 'sf-canvas';
const RENDERED = 'orbitDirectPhysics';
const VIEWPORT = 'm10Viewport';
const WIDTH = 1440;
const HEIGHT = 900;
const INITIAL_ESCAPE_RATIO = Math.SQRT2;
const DIRECT_TARGET_RATIO = 1.30;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m10-kepler-stock');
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
function close(label, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
function snapshot(canvas, offline) {
  return canvas.evaluate((el, names) => ({
    rendered: el.dataset[names.rendered] ? JSON.parse(el.dataset[names.rendered]) : null,
    viewport: el.dataset[names.viewport] ? JSON.parse(el.dataset[names.viewport]) : null,
    rect: el.getBoundingClientRect().toJSON()
  }), { rendered: RENDERED, viewport: VIEWPORT, offline });
}
async function waitForSnapshot(page, offline) {
  const canvasId = offline ? OFFLINE_CANVAS : CANVAS;
  await page.waitForFunction(({ canvasId, rendered, viewport }) => {
    const c = document.querySelector('[data-testid="' + canvasId + '"]');
    return c && c.dataset[rendered] && c.dataset[viewport];
  }, { canvasId, rendered: RENDERED, viewport: VIEWPORT }, { timeout: 20000 });
}
function readbackParameterSelector(offline, key) {
  return offline ? '[data-testid="sf-param-' + key + '"]' : '#param-' + key;
}
async function readParameter(page, offline, key) {
  const selector = readbackParameterSelector(offline, key);
  const input = page.locator(selector);
  assert.equal(await input.count(), 1, 'missing actual mode parameter ' + selector);
  return input.evaluate(el => el.tagName === 'SELECT' ? el.value : Number(el.value));
}
async function waitParameter(page, offline, key, expected) {
  const selector = readbackParameterSelector(offline, key);
  await page.waitForFunction(({ selector, expected }) => {
    const el = document.querySelector(selector);
    return el && Number.isFinite(Number(el.value)) && Math.abs(Number(el.value) - expected) < 1e-8;
  }, { selector, expected }, { timeout: 12000 });
}
function worldToPage(s, world, label) {
  const v = s.viewport, r = s.rect;
  assert.ok(v && [v.width, v.height, v.scale, v.offsetX, v.offsetY].every(Number.isFinite) && v.scale > 0,
    label + ' missing actual finite viewport: ' + JSON.stringify(v));
  assert.ok(r && r.width > 0 && r.height > 0, label + ' missing browser canvas rectangle');
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  const point = {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    label + ' maps outside its actual canvas: ' + JSON.stringify(point));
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
async function directVectorDrag(page, canvasId, before, fromWorld, toWorld, label) {
  const from = worldToPage(before, fromWorld, label + ' handle source');
  const to = worldToPage(before, toWorld, label + ' direct target');
  const hit = await hitTest(page, canvasId, from);
  assert.ok(hit.isCanvas, label + ' handle is intercepted: ' + JSON.stringify(hit));
  await page.mouse.move(from.x, from.y);
  await page.waitForFunction(id => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    return c && getComputedStyle(c).cursor === 'pointer';
  }, canvasId, { timeout: 6000 });
  const cursor = await page.locator('[data-testid="' + canvasId + '"]').evaluate(el => getComputedStyle(el).cursor);
  await page.mouse.down();
  try { await page.mouse.move(to.x, to.y, { steps: 5 }); }
  finally { await page.mouse.up(); }
  return { from, to, hit, cursorAfterHover: cursor };
}
function independentKepler(state) {
  const x = state.xNorm, y = state.yNorm, vx = state.vxNorm, vy = state.vyNorm;
  const r = Math.hypot(x, y), v2 = vx * vx + vy * vy;
  assert.ok(r > 0 && Number.isFinite(v2), 'M10 actual state must be finite and noncentral');
  const energy = 0.5 * v2 - 1 / r; // dimensionless central mu=1
  const angularMomentum = x * vy - y * vx;
  const eccentricity = Math.sqrt(Math.max(0, 1 + 2 * energy * angularMomentum * angularMomentum));
  return { rNorm: r, speedNorm: Math.sqrt(v2), energyNorm: energy, angularMomNorm: angularMomentum, eccentricity };
}
function assertM10Readback(state, label, tolerance = 2e-8) {
  assert.ok(state && state.mode === 'kepler-ellipse', label + ' must remain the isolated Kepler classroom mode');
  const independent = independentKepler(state);
  close(label + ' independent normalized radius', state.rNorm, independent.rNorm, tolerance);
  close(label + ' independent normalized speed', state.speedNorm, independent.speedNorm, tolerance);
  close(label + ' independent specific energy', state.energyNorm, independent.energyNorm, tolerance);
  close(label + ' independent angular momentum', state.angularMomNorm, independent.angularMomNorm, tolerance);
  close(label + ' independent eccentricity', state.eccentricity, independent.eccentricity, tolerance);
  return independent;
}
function assertEscapeThreshold(state, label) {
  close(label + ' preset speed ratio', state.v0Ratio, INITIAL_ESCAPE_RATIO, 1e-10);
  close(label + ' initial position x', state.xNorm, 1, 1e-10);
  close(label + ' initial position y', state.yNorm, 0, 1e-10);
  close(label + ' initial radial velocity vx', state.vxNorm, 0, 1e-10);
  close(label + ' initial tangential velocity vy', state.vyNorm, INITIAL_ESCAPE_RATIO, 1e-10);
  const physics = assertM10Readback(state, label + ' parabolic threshold');
  close(label + ' independent escape energy', physics.energyNorm, 0, 1e-8);
  close(label + ' independent parabolic eccentricity', physics.eccentricity, 1, 1e-8);
  close(label + ' independent angular momentum', physics.angularMomNorm, INITIAL_ESCAPE_RATIO, 1e-8);
  return physics;
}
function assertDirectBoundEllipse(state, label) {
  close(label + ' actual direct speed parameter', state.v0Ratio, DIRECT_TARGET_RATIO, 1e-9);
  close(label + ' actual direct initial tangential speed', state.vyNorm, DIRECT_TARGET_RATIO, 1e-9);
  close(label + ' actual direct initial radial speed remains zero', state.vxNorm, 0, 1e-10);
  const physics = assertM10Readback(state, label + ' bound ellipse');
  close(label + ' independent specific energy', physics.energyNorm, 0.5 * DIRECT_TARGET_RATIO ** 2 - 1, 1e-8);
  close(label + ' independent eccentricity', physics.eccentricity, Math.abs(DIRECT_TARGET_RATIO ** 2 - 1), 1e-8);
  assert.ok(physics.energyNorm < 0 && physics.eccentricity < 1,
    label + ' direct edit must be a bound ellipse, not an invented escape route');
  return physics;
}
function watchPage(page, transport, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (transport === 'file') errors.push('network from offline export: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected web origin: ' + request.url());
  });
}
async function capture(page, canvas, outName, report) {
  const bytes = await canvas.screenshot({ animations: 'disabled' });
  const file = outName + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  const digest = hash(bytes);
  report.images.push({ file, sha256: digest });
  return digest;
}
async function openWeb(browser, origin, report) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'web', origin, errors);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(modelId =>
    document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId,
  MODEL, { timeout: 20000 });
  return { context, page, errors };
}
async function openFile(browser, report) {
  const file = path.join(OUT, 'standalone-solar-escape-velocity.html');
  let stdout = '';
  try {
    stdout = execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', PRESET, '--out', file
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  } catch (error) {
    report.fileExport = { status: 'BUILD_HOLD', error: String(error?.stderr || error?.stack || error) };
    return null;
  }
  assert.ok(fs.existsSync(file), 'SingleFile exporter exited without an HTML file');
  const bytes = fs.readFileSync(file);
  report.fileExport = { status: 'BUILT', file: path.relative(ROOT, file), bytes: bytes.length,
    sha256: hash(bytes), stdout: stdout.trim().slice(-1200) };
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'file', null, errors);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 15000 });
  await page.getByTestId(OFFLINE_CANVAS).waitFor({ state: 'visible', timeout: 15000 });
  return { context, page, errors };
}
async function auditSolarEscape(page, offline, transport, errors, report) {
  const row = {
    id: MODEL + '/' + PRESET,
    transport,
    status: 'HOLD',
    scope: 'dimensionless Kepler escape threshold and one bounded direct-vector edit; no route/transfer/intercept'
  };
  const canvasId = offline ? OFFLINE_CANVAS : CANVAS;
  const canvas = page.getByTestId(canvasId);
  const inputControlPrefix = offline ? 'sf-param-' : 'param-slider-';
  const controlSelector = offline ? '#sf-param-v0Ratio' : '#param-v0Ratio';
  try {
    if (!offline) {
      await selectPreset(page, PRESET, true);
      assert.equal(await page.getByTestId('preset-select').inputValue(), PRESET,
        'web preset selector did not retain the specific classroom case');
    }
    await waitForSnapshot(page, offline);
    const initial = await snapshot(canvas, offline);
    assert.ok(initial.rendered && initial.viewport, 'missing actual M10 source readback or viewport');
    const regime = await readParameter(page, offline, 'scaleRegime');
    assert.equal(regime, 'solar-au', 'selected distinct stock preset must retain its idealized solar-AU scale');
    const simSpeed = await readParameter(page, offline, 'simSpeed');
    close('M10 selected normal simulation speed (no acceleration multiplier)', Number(simSpeed), 1, 1e-10);
    const nativeRatio = await readParameter(page, offline, 'v0Ratio');
    const initialOracle = assertEscapeThreshold(initial.rendered, 'M10 ' + transport);
    // The stock sqrt(2) parameter is intentionally between 0.01 range steps.
    // Record the native range's nearest step, but treat the plugin's actual
    // parameter snapshot as authoritative for physics.
    assert.ok(Math.abs(Number(nativeRatio) - INITIAL_ESCAPE_RATIO) <= 0.006,
      'stock parameter widget is not within one native 0.01 step of sqrt(2): ' + nativeRatio);
    close('M10 immutable initial time', initial.rendered.t, 0, 1e-12);
    row.selectedParameters = {
      preset: PRESET, mode: initial.rendered.mode, scaleRegime: regime,
      pluginV0Ratio: initial.rendered.v0Ratio, nativeInputV0Ratio: nativeRatio,
      r1Ratio: await readParameter(page, offline, 'r1Ratio'), simSpeed
    };
    row.initialReadback = initial.rendered;
    row.independentInitialEscapeOracle = initialOracle;
    row.beforeImage = await capture(page, canvas, 'solar-escape-' + transport + '-before', report);

    const initialVelocity = Math.hypot(initial.rendered.vxNorm, initial.rendered.vyNorm);
    close('M10 actual escape vector speed', initialVelocity, INITIAL_ESCAPE_RATIO, 1e-10);
    const tangent = { x: initial.rendered.vxNorm / initialVelocity, y: initial.rendered.vyNorm / initialVelocity };
    const origin = { x: initial.rendered.xNorm, y: initial.rendered.yNorm };
    const handle = {
      x: origin.x + 0.35 * initial.rendered.vxNorm,
      y: origin.y + 0.35 * initial.rendered.vyNorm
    };
    const target = {
      x: origin.x + 0.35 * DIRECT_TARGET_RATIO * tangent.x,
      y: origin.y + 0.35 * DIRECT_TARGET_RATIO * tangent.y
    };
    row.directVectorPointer = await directVectorDrag(page, canvasId, initial, handle, target,
      'M10 escape-threshold initial velocity');
    await waitParameter(page, offline, 'v0Ratio', DIRECT_TARGET_RATIO);
    await page.waitForFunction(({ canvasId, rendered, expected }) => {
      const c = document.querySelector('[data-testid="' + canvasId + '"]');
      const r = JSON.parse(c?.dataset[rendered] || 'null');
      return r && r.t === 0 && r.mode === 'kepler-ellipse' && Math.abs(r.v0Ratio - expected) < 1e-9;
    }, { canvasId, rendered: RENDERED, expected: DIRECT_TARGET_RATIO }, { timeout: 12000 });
    const after = await snapshot(canvas, offline);
    const boundOracle = assertDirectBoundEllipse(after.rendered, 'M10 direct drag ' + transport);
    row.directInput = { v0Ratio: await readParameter(page, offline, 'v0Ratio') };
    row.directReadback = after.rendered;
    row.independentBoundOrbitOracle = boundOracle;
    row.afterInputImage = await capture(page, canvas, 'solar-escape-' + transport + '-after-input', report);
    assert.notEqual(row.afterInputImage, row.beforeImage,
      'M10 initial-condition drag did not change the actual rendered apparatus');

    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
    assert.equal(await play.isDisabled(), false, 'M10 live Kepler mode must have a genuine Play control');
    await play.click();
    await page.waitForFunction(({ canvasId, rendered }) => {
      const c = document.querySelector('[data-testid="' + canvasId + '"]');
      const r = JSON.parse(c?.dataset[rendered] || 'null');
      return r && r.t > 0.05 && r.tNorm > 0;
    }, { canvasId, rendered: RENDERED }, { timeout: 18000 });
    const live = await snapshot(canvas, offline);
    assert.ok(live.rendered.t > 0.05 && live.rendered.tNorm > 0,
      'M10 actual simulation clock is not advancing at normal speed');
    close('M10 playback preserved ordinary speed multiplier', Number(await readParameter(page, offline, 'simSpeed')), 1, 1e-10);
    const liveOracle = assertM10Readback(live.rendered, 'M10 live solar escape edit ' + transport, 4e-4);
    row.livePhysics = live.rendered;
    row.independentLiveOrbitOracle = liveOracle;
    row.playingGuardStart = {
      time: live.rendered.t,
      normalizedTime: live.rendered.tNorm,
      v0Ratio: live.rendered.v0Ratio,
      cursorBeforeGesture: null
    };
    const currentVectorEnd = {
      x: live.rendered.xNorm + 0.35 * live.rendered.vxNorm,
      y: live.rendered.yNorm + 0.35 * live.rendered.vyNorm
    };
    const start = worldToPage(live, currentVectorEnd, 'M10 actual would-be running velocity handle');
    const blockedHit = await hitTest(page, canvasId, start);
    assert.ok(blockedHit.isCanvas,
      'M10 running current vector gesture was intercepted before reaching canvas: ' + JSON.stringify(blockedHit));
    row.playingGuardStart.hitTest = blockedHit;
    const v0BeforeBlockedGesture = await readParameter(page, offline, 'v0Ratio');
    await page.mouse.move(start.x, start.y);
    await page.waitForTimeout(40);
    row.playingGuardStart.cursorBeforeGesture =
      await page.getByTestId(canvasId).evaluate(el => getComputedStyle(el).cursor);
    await page.mouse.down();
    try { await page.mouse.move(start.x + 22, start.y + 10, { steps: 3 }); }
    finally { await page.mouse.up(); }
    await waitParameter(page, offline, 'v0Ratio', v0BeforeBlockedGesture);
    const timeBefore = live.rendered.t;
    await page.waitForFunction(({ canvasId, rendered, timeBefore }) => {
      const c = document.querySelector('[data-testid="' + canvasId + '"]');
      const r = JSON.parse(c?.dataset[rendered] || 'null');
      return r && r.t > timeBefore + 1e-7;
    }, { canvasId, rendered: RENDERED, timeBefore }, { timeout: 6000 });
    const afterBlocked = await snapshot(canvas, offline);
    close('M10 input remains unchanged during actual running direct gesture',
      await readParameter(page, offline, 'v0Ratio'), DIRECT_TARGET_RATIO, 1e-8);
    close('M10 plugin retains direct parameter during playback',
      afterBlocked.rendered.v0Ratio, DIRECT_TARGET_RATIO, 1e-8);
    assert.ok(afterBlocked.rendered.t > live.rendered.t,
      'M10 physical time must continue advancing during the rejected running gesture');
    assert.equal(errors.length, 0, 'browser/file errors or unexpected network requests: ' + JSON.stringify(errors));
    await play.click();
    row.playingGuardEnd = {
      time: afterBlocked.rendered.t,
      normalizedTime: afterBlocked.rendered.tNorm,
      v0Ratio: afterBlocked.rendered.v0Ratio,
      gestureBlocked: true,
      physicsContinued: true
    };
    row.afterPlayingImage = await capture(page, canvas, 'solar-escape-' + transport + '-while-playing', report);
    row.status = 'PASS_SCOPED_SOLAR_ESCAPE_WEB_FILE_DIRECT_ORACLE_AND_PLAY_LOCKOUT';
  } catch (error) {
    row.error = String(error?.stack || error);
    row.browserErrors = errors;
    try { row.failureImage = await capture(page, canvas, 'solar-escape-' + transport + '-HOLD', report); } catch {}
  } finally {
    report.rows.push(row);
  }
}
async function auditWeb(browser, report) {
  const serverInfo = await startDistServer();
  report.webOrigin = serverInfo.origin;
  const opened = await openWeb(browser, serverInfo.origin, report);
  try {
    await auditSolarEscape(opened.page, false, 'web', opened.errors, report);
  } finally {
    await opened.context.close();
    await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
  }
}
async function auditOffline(browser, report) {
  const opened = await openFile(browser, report);
  if (!opened) {
    report.rows.push({
      id: MODEL + '/' + PRESET, transport: 'file://',
      status: 'HOLD', error: report.fileExport?.error || 'offline exporter did not start'
    });
    return;
  }
  try {
    await auditSolarEscape(opened.page, true, 'file', opened.errors, report);
  } finally {
    await opened.context.close();
  }
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M10 classroom solar-AU escape-threshold preset only',
    productBase: PRODUCT_BASE,
    sourceRevision: sourceRevision(),
    reusedPriorProof: {
      preset: 'kepler-ellipse-second-law',
      harness: 'scripts/audit-dot-direct-orbit-physics.mjs',
      disposition: 'REUSED_NOT_RERUN',
      sourceIdentityCheck: {
        'simulations/astro-orbital-mechanics/engine.ts': 'unchanged between prior source f6eba2721aec0f23917aa997dec211f1b904e21b and product base',
        'simulations/astro-orbital-mechanics/presets.ts': 'unchanged between prior source and product base',
        'simulations/astro-orbital-mechanics/orbitGuide.ts': 'unchanged between prior source and product base',
        'simulations/astro-orbital-mechanics/plugin.ts': 'only the safe kepler-ellipse canvas dataset instrumentation was added; initial vector-control logic unchanged'
      }
    },
    notRun: [
      'All transfer, intercept, real-world-routing, and mixed-mode presets are NOT_RUN by scope.'
    ],
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
    images: [],
    rows: [],
    startedAt: new Date().toISOString()
  };
  let browser;
  try {
    browser = await launchBrowser();
    await auditWeb(browser, report);
    await auditOffline(browser, report);
  } finally {
    if (browser) await browser.close();
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if (holds.length) {
    console.error('DOT_DIRECT_M10_KEPLER_STOCK: HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else {
    console.log('DOT_DIRECT_M10_KEPLER_STOCK: PASS (' + report.rows.length + '/' + report.rows.length + ')');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
