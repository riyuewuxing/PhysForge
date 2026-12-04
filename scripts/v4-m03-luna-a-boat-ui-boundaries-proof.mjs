import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const OUT = path.resolve('artifacts/v4-m03-luna-a-boat-ui-boundaries');
const DIST = path.resolve('apps/web/dist');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const walk = (root, current = root) => fs.readdirSync(current, { withFileTypes: true })
  .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap((entry) => {
    const file = path.join(current, entry.name);
    return entry.isDirectory()
      ? walk(root, file)
      : [[path.relative(root, file), sha256(fs.readFileSync(file))]];
  });
const physical = (state) => ({
  mode: state?.mode, t: state?.t,
  xA: state?.xA, yA: state?.yA, xB: state?.xB, yB: state?.yB,
  vAx: state?.vAx, vAy: state?.vAy, angleDeg: state?.angleDeg,
  accelBoatMag: state?.accelBoatMag, ropeLength1M: state?.ropeLength1M,
  geometryResidualM: state?.geometryResidualM, projectionResidual: state?.projectionResidual
});
const near = (actual, expected, tolerance, label) => assert.ok(
  Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
  label + ': ' + JSON.stringify({ actual, expected, tolerance })
);

fs.mkdirSync(OUT, { recursive: true });
const report = {
  modelId: MODEL,
  presetId: PRESET,
  status: 'NOT_RUN',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  distSha256: sha256(Buffer.from(JSON.stringify(walk(DIST)))),
  indexSha256: sha256(fs.readFileSync(path.join(DIST, 'index.html'))),
  browser: null,
  viewport: { width: 1280, height: 720, deviceScaleFactor: 1, locale: 'zh-CN' },
  theme: null,
  parameter: null,
  angleHandle: null,
  layers: null,
  zoom: null,
  pan: null,
  resetView: null,
  storyNavigation: null,
  storyCamera: 'NOT_ASSERTED; generated fallback beat schema has no camera instruction',
  pageErrors: [],
  externalRequests: []
};
let server;
let browser;
let context;
let page;
const stateNow = () => page.evaluate(() => JSON.parse(
  document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered || 'null'
));
const viewNow = () => page.evaluate(() => JSON.parse(
  document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedViewport || 'null'
));
const waitStablePaint = () => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
});
const canvasDataUrl = () => page.getByTestId('simulation-canvas').evaluate((canvas) => canvas.toDataURL('image/png'));
const waitMode = async (mode) => page.waitForFunction((expected) => {
  const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered || 'null');
  return state && state.mode === expected;
}, mode, { timeout: 12000 });
const waitParam = async (key, value) => page.waitForFunction(({ k, v }) => {
  const node = document.querySelector('[data-testid="param-slider-' + k + '"]');
  return node && Number(node.value) === v;
}, { k: key, v: value }, { timeout: 8000 });

try {
  const running = await startDistServer();
  server = running.server;
  browser = await launchBrowser();
  report.browser = browser.version();
  context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  page = await context.newPage();
  page.on('pageerror', (error) => report.pageErrors.push(error.message));
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(running.origin + '/')) {
      report.externalRequests.push(request.url());
    }
  });

  await page.goto(running.origin + '/PhysForge/?model=' + MODEL);
  await page.waitForFunction((id) =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL, { timeout: 15000 });
  await page.getByTestId('preset-select').waitFor({ state: 'visible' });
  await selectPreset(page, PRESET, true);
  await page.waitForFunction(() => {
    const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered || 'null');
    return state?.mode === 'rope-pull-boat' && state.t === 0
      && Number.isFinite(state.geometryResidualM) && state.geometryResidualM < 1e-10;
  }, null, { timeout: 10000 });
  await waitStablePaint();
  const initialState = await stateNow();
  assert.equal(initialState.mode, 'rope-pull-boat');
  assert.equal(initialState.t, 0);
  const playButton = page.getByTestId('btn-play-pause');
  assert.equal(await playButton.getAttribute('aria-label'), '运行', 'the new control-boundary pass must start paused');
  report.theme = await page.evaluate(() => document.documentElement.dataset.theme || 'unset');
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-start.png') });

  // Real keyboard interaction with the visible parameter range input.
  const drive = page.getByTestId('param-slider-driveSpeed');
  const driveBefore = Number(await drive.inputValue());
  assert.equal(driveBefore, 1.5, 'expected boat preset drive-speed default');
  await drive.focus();
  await drive.press('ArrowRight');
  await waitParam('driveSpeed', 2);
  const driveAfter = Number(await drive.inputValue());
  assert.equal(driveAfter, 2);
  await waitMode('rope-pull-boat');
  assert.equal((await stateNow()).t, 0);
  report.parameter = {
    selector: 'param-slider-driveSpeed',
    inputBefore: driveBefore,
    keyboardAction: 'ArrowRight',
    inputAfter: driveAfter,
    physicalState: physical(await stateNow())
  };
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-parameter-updated.png') });

  // Drag the plugin's actual t=0 initial-angle handle. The screen/world transform
  // is the exact sim-sdk worldToScreen origin and pixels-per-meter equation.
  const canvas = page.getByTestId('simulation-canvas');
  const box = await canvas.boundingBox();
  assert.ok(box, 'M03 Canvas must have a real bounding box');
  const view = await viewNow();
  const state = await stateNow();
  near(view.width, box.width, 1, 'Canvas viewport width mapping');
  near(view.height, box.height, 1, 'Canvas viewport height mapping');
  for (const key of ['xA', 'yA', 'geometryResidualM', 'projectionResidual']) {
    assert.ok(Number.isFinite(state[key]), 'M03 current Canvas telemetry missing ' + key);
  }
  const ppm = 0.24 * Math.min(view.width, view.height) * view.scale;
  const worldToPage = (x, y) => ({
    x: box.x + 0.45 * view.width + view.offsetX + x * ppm,
    y: box.y + 0.50 * view.height + view.offsetY - y * ppm
  });
  const handleStart = worldToPage(state.xA, state.yA);
  const angleBefore = Number(await page.getByTestId('param-slider-initialAngleDeg').inputValue());
  assert.equal(angleBefore, 25, 'expected stock boat preset angle');
  const targetAngle = 32;
  const size = Number(await page.getByTestId('param-slider-heightOrLength').inputValue());
  const targetWorldX = size / Math.tan(targetAngle * Math.PI / 180);
  const handleTarget = worldToPage(targetWorldX, 0);
  assert.ok(handleStart.x >= box.x && handleStart.x <= box.x + box.width
    && handleStart.y >= box.y && handleStart.y <= box.y + box.height, 'initial-angle handle point lies in the actual Canvas');
  assert.ok(handleTarget.x >= box.x && handleTarget.x <= box.x + box.width
    && handleTarget.y >= box.y && handleTarget.y <= box.y + box.height, 'angle drag target lies in the actual Canvas');
  await page.mouse.move(handleStart.x, handleStart.y);
  await page.mouse.down();
  await page.mouse.move(handleTarget.x, handleTarget.y, { steps: 8 });
  await page.mouse.up();
  await waitParam('initialAngleDeg', targetAngle);
  const angleAfter = Number(await page.getByTestId('param-slider-initialAngleDeg').inputValue());
  assert.equal(angleAfter, targetAngle);
  await waitMode('rope-pull-boat');
  assert.equal((await stateNow()).t, 0);
  report.angleHandle = {
    controlId: 'initial-angle',
    handleStartWorld: { x: state.xA, y: state.yA },
    targetWorld: { x: targetWorldX, y: 0 },
    beforeDeg: angleBefore,
    afterDeg: angleAfter,
    onDragRule: 'boat angle = atan2(size, worldX), clamped to [15,75] and rounded; target 32 degrees',
    physicalStateAfter: physical(await stateNow())
  };
  await page.mouse.move(box.x + box.width - 8, box.y + box.height - 8);
  await waitStablePaint();
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-angle-handle.png') });

  // Toggle each actual M03 layer via the visible panel labels and require the
  // Canvas raster to change, then restore the exact two-layer view.
  const layerDisclosure = page.locator('[data-testid="right-control-panel"] summary').filter({ hasText: '更多参数与图层' });
  await layerDisclosure.click();
  const geometry = page.locator('[data-testid="right-control-panel"] label').filter({ hasText: '真实约束几何' }).locator('input[type="checkbox"]');
  const decomposition = page.locator('[data-testid="right-control-panel"] label').filter({ hasText: '合速度与正交分量' }).locator('input[type="checkbox"]');
  assert.equal(await geometry.isChecked(), true);
  assert.equal(await decomposition.isChecked(), true);
  const fullLayers = await canvasDataUrl();
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-layers-both.png') });
  await geometry.uncheck();
  await waitStablePaint();
  const geometryHidden = await canvasDataUrl();
  assert.notEqual(geometryHidden, fullLayers, 'hiding geometry must visibly change the real Canvas raster');
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-layer-geometry-hidden.png') });
  await geometry.check();
  await waitStablePaint();
  const geometryRestored = await canvasDataUrl();
  assert.equal(geometryRestored, fullLayers, 'restoring geometry must restore the stable two-layer Canvas raster');
  await decomposition.uncheck();
  await waitStablePaint();
  const vectorsHidden = await canvasDataUrl();
  assert.notEqual(vectorsHidden, fullLayers, 'hiding decomposition must visibly change the real Canvas raster');
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-layer-decomposition-hidden.png') });
  await decomposition.check();
  await waitStablePaint();
  const layersRestored = await canvasDataUrl();
  assert.equal(layersRestored, fullLayers, 'restoring decomposition must restore the stable two-layer Canvas raster');
  report.layers = {
    geometrySelector: 'visible layer label 真实约束几何 > input[type=checkbox]',
    decompositionSelector: 'visible layer label 合速度与正交分量 > input[type=checkbox]',
    initialChecks: { geometry: true, decomposition: true },
    pixelRasterSha256: {
      both: sha256(fullLayers),
      geometryHidden: sha256(geometryHidden),
      decompositionHidden: sha256(vectorsHidden),
      restored: sha256(layersRestored)
    },
    assertions: 'each individual toggle changed Canvas pixels; restoring both returned exact base64 PNG'
  };

  // Actual wheel zoom, blank-canvas drag pan, and visible reset-view control.
  const stableBeforeViewGestures = await viewNow();
  const gestureX = box.x + 22;
  const gestureY = box.y + 22;
  const beforeViewState = physical(await stateNow());
  await page.mouse.move(gestureX, gestureY);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction((scale) => {
    const v = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedViewport || 'null');
    return v && v.scale > scale + 1e-6;
  }, stableBeforeViewGestures.scale, { timeout: 5000 });
  const zoomedView = await viewNow();
  assert.equal(zoomedView.offsetX === stableBeforeViewGestures.offsetX
    && zoomedView.offsetY === stableBeforeViewGestures.offsetY, false, 'cursor-anchored wheel zoom should move camera offsets');
  assert.deepEqual(physical(await stateNow()), beforeViewState, 'zoom must not change the boat physics state');
  report.zoom = { before: stableBeforeViewGestures, after: zoomedView, wheelDeltaY: -120 };
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-zoomed.png') });

  const beforePan = await viewNow();
  await page.mouse.move(gestureX, gestureY);
  await page.mouse.down();
  await page.mouse.move(gestureX + 48, gestureY + 34, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction((before) => {
    const v = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedViewport || 'null');
    return v && Math.abs(v.offsetX - before.offsetX) > 10 && Math.abs(v.offsetY - before.offsetY) > 10;
  }, beforePan, { timeout: 5000 });
  const pannedView = await viewNow();
  assert.equal(pannedView.scale, beforePan.scale, 'blank-canvas drag pan must preserve zoom');
  assert.deepEqual(physical(await stateNow()), beforeViewState, 'pan must not change the boat physics state');
  report.pan = { before: beforePan, after: pannedView, pointerDeltaCss: { x: 48, y: 34 } };
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-panned.png') });

  const resetButton = page.getByTestId('btn-reset-view');
  assert.equal(await resetButton.isVisible(), true, 'actual Stage reset-view control must be visible');
  await resetButton.click();
  await page.waitForFunction((before) => {
    const v = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedViewport || 'null');
    return v && Math.abs(v.scale - before.scale) < 1e-5
      && Math.abs(v.offsetX - before.offsetX) < 0.1
      && Math.abs(v.offsetY - before.offsetY) < 0.1;
  }, stableBeforeViewGestures, { timeout: 8000 });
  const resetView = await viewNow();
  assert.deepEqual(physical(await stateNow()), beforeViewState, 'reset-view must not change the boat physics state');
  report.resetView = {
    selector: 'btn-reset-view',
    beforeGestures: stableBeforeViewGestures,
    afterZoomPanReset: resetView,
    restored: true
  };
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-view-reset.png') });

  // The generated Story beat is reached only as a precondition for testing its
  // next/previous navigation; Story1 is not re-scored or captured here.
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.getByTestId('btn-toggle-story').click();
  const storyHud = page.getByTestId('story-hud');
  await storyHud.waitFor({ state: 'visible' });
  await page.getByTestId('btn-story-next').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === '2/4', null, { timeout: 10000 });
  await waitMode('ladder-wall');
  const storySecondCaption = await page.getByTestId('story-caption').innerText();
  assert.ok(storySecondCaption.includes('靠墙直杆两端关联下滑'), 'generated Story next must show the ladder preset beat');
  const storySecondState = physical(await stateNow());
  assert.equal(storySecondState.t, 0);
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-story-second-beat.png') });

  await page.getByTestId('btn-story-prev').click();
  await page.waitForFunction(() => document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === '1/4', null, { timeout: 10000 });
  await waitMode('rope-pull-boat');
  const storyReturnCaption = await page.getByTestId('story-caption').innerText();
  assert.ok(storyReturnCaption.includes('河岸定滑轮收绳拉船'), 'generated Story previous must return to the boat preset beat');
  const storyReturnState = physical(await stateNow());
  assert.equal(storyReturnState.t, 0);
  report.storyNavigation = {
    precondition: 'entered generated Story1 but deliberately did not screenshot or re-score Story1; Story1 entry/exit evidence is run 47381866254',
    next: { progress: '2/4', caption: storySecondCaption, state: storySecondState },
    previous: { progress: '1/4', caption: storyReturnCaption, state: storyReturnState },
    camera: 'not evaluated; generated fallback beats carry no camera instruction'
  };
  await page.screenshot({ path: path.join(OUT, 'boat-boundaries-story-return.png') });

  assert.deepEqual(report.pageErrors, [], 'browser page errors');
  assert.deepEqual(report.externalRequests, [], 'unexpected external network requests');
  report.status = 'BOAT_UI_BOUNDARIES_PASS_AUTOMATION_ONLY';
} catch (error) {
  report.failure = String(error?.stack || error);
  if (page && !page.isClosed()) {
    try { await page.screenshot({ path: path.join(OUT, 'failure.png'), timeout: 5000 }); } catch {}
  }
  throw error;
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await context?.close();
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
