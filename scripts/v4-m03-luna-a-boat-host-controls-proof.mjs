import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const OUT = path.resolve('artifacts/v4-m03-luna-a-boat-host-controls');
const DIST = path.resolve('apps/web/dist');
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const walk = (root, current = root) => fs.readdirSync(current, { withFileTypes: true })
  .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap((entry) => {
    const file = path.join(current, entry.name);
    return entry.isDirectory()
      ? walk(root, file)
      : [[path.relative(root, file), sha256(fs.readFileSync(file))]];
  });
const physicalState = (state) => ({
  mode: state?.mode,
  t: state?.t,
  xA: state?.xA, yA: state?.yA,
  xB: state?.xB, yB: state?.yB,
  vAx: state?.vAx, vAy: state?.vAy,
  ropeLength1M: state?.ropeLength1M,
  angleDeg: state?.angleDeg,
  accelBoatMag: state?.accelBoatMag,
  geometryResidualM: state?.geometryResidualM,
  projectionResidual: state?.projectionResidual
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
  initial: null,
  initialChart: null,
  firstStep: null,
  followEntry: null,
  followStep: null,
  pausedAfterStep: null,
  groundRestored: null,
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
const waitTime = (time) => page.waitForFunction((expected) => {
  const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered || 'null');
  return state && Math.abs(state.t - expected) < 1e-9;
}, time, { timeout: 8000 });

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
  // Observe the production Canvas badge itself; do not infer the frame from a hidden store value.
  await context.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
      if (this.canvas.dataset.testid === 'simulation-canvas'
        && String(text).startsWith('随动参考系锁定:')) window.pfActualFrameBadge = String(text);
      return original.call(this, text, ...args);
    };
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
      && Number.isFinite(state.ropeLength1M) && state.geometryResidualM < 1e-10;
  }, null, { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  const initial = await stateNow();
  assert.equal(initial.mode, 'rope-pull-boat');
  assert.equal(initial.t, 0);
  report.theme = await page.evaluate(() => document.documentElement.dataset.theme || 'unset');
  report.initial = physicalState(initial);

  const scope = page.getByTestId('uplot-container');
  if (!await scope.isVisible()) {
    const expand = page.getByTestId('btn-expand-oscilloscope');
    if (await expand.isVisible()) await expand.click();
  }
  await scope.waitFor({ state: 'attached' });
  const chartNow = () => scope.evaluate((node) => ({
    count: Number(node.dataset.sampleCount),
    t: Number(node.dataset.lastSampleT),
    channelA: node.dataset.plotChannelA,
    channelB: node.dataset.plotChannelB
  }));
  const syncChart = async (time, count) => {
    await page.waitForFunction(({ expectedTime, expectedCount }) => {
      const node = document.querySelector('[data-testid="uplot-container"]');
      return node && Math.abs(Number(node.dataset.lastSampleT) - expectedTime) < 1e-9
        && Number(node.dataset.sampleCount) === expectedCount;
    }, { expectedTime: time, expectedCount: count }, { timeout: 4000 });
    return chartNow();
  };
  report.initialChart = await syncChart(0, 1);
  const transport = page.getByTestId('topbar-transport');
  const stepButton = transport.getByTestId('btn-step');
  const playButton = transport.getByTestId('btn-play-pause');
  assert.equal(await playButton.getAttribute('aria-label'), '运行', 'the control proof must start paused');

  await stepButton.click();
  await waitTime(1 / 60);
  const firstStep = await stateNow();
  near(firstStep.t, 1 / 60, 1e-9, 'first user Step advances exactly 1/60 s');
  const chartFirstStep = await syncChart(1 / 60, 2);
  await page.screenshot({ path: path.join(OUT, 'boat-current-host-first-step-scope.png') });

  const groundView = await viewNow();
  await page.getByTestId('btn-tools-menu').click();
  const frameSelect = page.getByTestId('select-reference-frame');
  await page.evaluate(() => { window.pfActualFrameBadge = null; });
  await frameSelect.selectOption('block-a');
  assert.equal(await frameSelect.inputValue(), 'block-a', 'the UI did not select the actual M03 frame');
  await page.getByTestId('btn-tools-menu').click();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await page.waitForFunction(() => !!window.pfActualFrameBadge, null, { timeout: 8000 });
  const frameBadge = await page.evaluate(() => window.pfActualFrameBadge);
  assert.ok(String(frameBadge).includes('随动参考系锁定:'), 'the actual Canvas follow-frame badge was not painted');
  const followEntry = await stateNow();
  assert.deepEqual(physicalState(followEntry), physicalState(firstStep),
    'selecting block-a follow frame changed the physical state');
  const followEntryView = await viewNow();
  near(followEntryView.scale, groundView.scale, 1e-9, 'follow entry scale continuity');
  near(followEntryView.offsetX, groundView.offsetX, 0.01, 'follow entry x camera continuity');
  near(followEntryView.offsetY, groundView.offsetY, 0.01, 'follow entry y camera continuity');

  const screenAnchor = (state, view) => {
    const ppm = 0.24 * Math.min(view.width, view.height) * view.scale;
    return {
      x: 0.45 * view.width + view.offsetX + ppm * state.xA,
      y: 0.50 * view.height + view.offsetY - ppm * state.yA
    };
  };
  const anchorAtEntry = screenAnchor(followEntry, followEntryView);
  await stepButton.click();
  await waitTime(2 / 60);
  const followStep = await stateNow();
  near(followStep.t, 2 / 60, 1e-9, 'follow-frame Step advances exactly 1/60 s');
  const chartFollowStep = await syncChart(2 / 60, 3);
  const followStepView = await viewNow();
  const anchorAfterStep = screenAnchor(followStep, followStepView);
  near(anchorAfterStep.x, anchorAtEntry.x, 0.02, 'block-a stays at its follow-entry screen x');
  near(anchorAfterStep.y, anchorAtEntry.y, 0.02, 'block-a stays at its follow-entry screen y');
  await page.screenshot({ path: path.join(OUT, 'boat-current-host-follow-step-scope.png') });

  await page.waitForTimeout(120);
  assert.deepEqual(physicalState(await stateNow()), physicalState(followStep),
    'paused follow-frame single step continued advancing');
  const chartWhilePaused = await syncChart(2 / 60, 3);
  await page.getByTestId('btn-tools-menu').click();
  await frameSelect.selectOption('ground');
  assert.equal(await frameSelect.inputValue(), 'ground', 'the UI did not restore the ground frame');
  await page.getByTestId('btn-tools-menu').click();
  const groundRestored = await stateNow();
  assert.deepEqual(physicalState(groundRestored), physicalState(followStep),
    'returning to ground frame changed the physical state');
  const groundRestoredView = await viewNow();
  await page.screenshot({ path: path.join(OUT, 'boat-current-host-ground-restored.png') });

  report.firstStep = { state: physicalState(firstStep), chart: chartFirstStep };
  report.followEntry = { badge: frameBadge, state: physicalState(followEntry), groundView, followView: followEntryView };
  report.followStep = { state: physicalState(followStep), chart: chartFollowStep, anchorAtEntry, anchorAfterStep, view: followStepView };
  report.pausedAfterStep = { frozen: true, chart: chartWhilePaused };
  report.groundRestored = { state: physicalState(groundRestored), view: groundRestoredView };
  assert.deepEqual(report.pageErrors, [], 'browser page errors');
  assert.deepEqual(report.externalRequests, [], 'unexpected network requests');
  report.status = 'BOAT_CURRENT_HOST_PAUSED_FOLLOW_STEP_SCOPE_SYNC_PASS_AUTOMATION_ONLY';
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
