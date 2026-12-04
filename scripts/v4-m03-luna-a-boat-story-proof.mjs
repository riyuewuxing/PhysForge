import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const CAPTION = '1. 河岸定滑轮收绳拉船（变加速靠岸）';
const OUT = path.resolve('artifacts/v4-m03-luna-a-boat-story');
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

fs.mkdirSync(OUT, { recursive: true });
const report = {
  modelId: MODEL,
  presetId: PRESET,
  intendedDeckId: MODEL + ':presets',
  status: 'NOT_RUN',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  distSha256: sha256(Buffer.from(JSON.stringify(walk(DIST)))),
  indexSha256: sha256(fs.readFileSync(path.join(DIST, 'index.html'))),
  browser: null,
  viewport: { width: 1280, height: 720, deviceScaleFactor: 1, locale: 'zh-CN' },
  theme: null,
  initial: null,
  story: null,
  afterExit: null,
  controls: null,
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
const appMode = () => page.getByTestId('app-shell').getAttribute('data-app-mode');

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
      && Number.isFinite(state.ropeLength1M) && state.geometryResidualM < 1e-10;
  }, null, { timeout: 10000 });
  await page.evaluate(() => document.fonts.ready);
  const initial = await stateNow();
  assert.equal(initial.mode, 'rope-pull-boat');
  assert.equal(initial.t, 0);
  report.theme = await page.evaluate(() => document.documentElement.dataset.theme || 'unset');
  report.initial = physicalState(initial);
  await page.screenshot({ path: path.join(OUT, 'boat-story-before.png') });

  await page.getByTestId('btn-fullscreen-speech').click();
  const storyToggle = page.getByTestId('btn-toggle-story');
  await storyToggle.waitFor({ state: 'visible' });
  assert.equal((await storyToggle.textContent())?.trim(), '分镜讲课');
  assert.equal(await storyToggle.isDisabled(), false);
  const beforeStory = await stateNow();
  assert.deepEqual(physicalState(beforeStory), physicalState(initial),
    'entering fullscreen changed boat physics');

  // The app generates a stock preset-based StoryDeck for legacy plugins with no authored deck.
  // Enter through the real fullscreen control; do not call StoryRunner directly.
  await storyToggle.click();
  await page.waitForFunction((expectedCaption) => {
    const shell = document.querySelector('[data-testid="app-shell"]');
    const hud = document.querySelector('[data-testid="story-hud"]');
    const caption = document.querySelector('[data-testid="story-caption"]')?.textContent?.trim();
    const progress = document.querySelector('[data-testid="story-progress"]')?.textContent?.trim();
    const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered || 'null');
    return shell?.dataset.appMode === 'story' && caption === expectedCaption && progress === '1/4'
      && state?.mode === 'rope-pull-boat' && state?.t === 0 && !!hud;
  }, CAPTION, { timeout: 15000 });

  const storyToggleText = (await storyToggle.textContent())?.trim();
  assert.equal(storyToggleText, '自由演说', 'the real app did not enter stock Story mode');
  const hud = page.getByTestId('story-hud');
  const caption = (await page.getByTestId('story-caption').textContent())?.trim();
  const progress = (await page.getByTestId('story-progress').textContent())?.trim();
  assert.equal(caption, CAPTION);
  assert.equal(progress, '1/4');
  assert.equal(await page.getByTestId('btn-story-prev').isDisabled(), true);
  assert.equal(await page.getByTestId('btn-story-next').isDisabled(), false);
  const play = page.locator('[data-testid="btn-play-pause"]:visible').first();
  assert.equal(await play.getAttribute('aria-label'), '运行', 'stock reset-pause beat should be paused');

  const storyState = await stateNow();
  assert.deepEqual(physicalState(storyState), physicalState(initial),
    'stock boat Story beat did not resolve to the selected boat preset at t=0');
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, 'boat-stock-story-beat-1-of-4.png') });
  await page.waitForTimeout(160);
  assert.deepEqual(physicalState(await stateNow()), physicalState(storyState),
    'paused Story beat advanced without user input');

  report.story = {
    appMode: await appMode(),
    button: storyToggleText,
    deckId: report.intendedDeckId,
    beatIndex: 0,
    beatCount: 4,
    caption,
    progress,
    previousDisabled: await page.getByTestId('btn-story-prev').isDisabled(),
    nextDisabled: await page.getByTestId('btn-story-next').isDisabled(),
    playLabel: await play.getAttribute('aria-label'),
    state: physicalState(storyState)
  };

  await storyToggle.click();
  await page.waitForFunction(() =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'stage'
      && !document.querySelector('[data-testid="story-hud"]'), null, { timeout: 10000 });
  const speechState = await stateNow();
  assert.deepEqual(physicalState(speechState), physicalState(storyState),
    'leaving Story mode changed boat physics');
  await page.screenshot({ path: path.join(OUT, 'boat-stock-story-exit.png') });
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  const afterExit = await stateNow();
  assert.deepEqual(physicalState(afterExit), physicalState(storyState),
    'exiting fullscreen changed the boat physics');
  report.afterExit = { appMode: await appMode(), state: physicalState(afterExit) };
  // Exact-current shared-host controls affected by the post-run M03 Stage updates:
  // 1/60 user Step, paused uPlot sample synchronization, actual block-a badge,
  // follow-entry camera continuity, one further paused Step, and ground restore.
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
  const waitTime = (time) => page.waitForFunction((expected) => {
    const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered || 'null');
    return state && Math.abs(state.t - expected) < 1e-9;
  }, time, { timeout: 8000 });
  const viewNow = () => page.evaluate(() => JSON.parse(
    document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedViewport || 'null'
  ));
  const near = (actual, expected, tolerance, label) => assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': ' + JSON.stringify({ actual, expected, tolerance })
  );
  const chartInitial = await syncChart(0, 1);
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
  await page.getByTestId('btn-tools-menu').click();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  await page.waitForFunction(() => !!window.pfActualFrameBadge, null, { timeout: 4000 });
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
  await page.getByTestId('btn-tools-menu').click();
  const groundRestored = await stateNow();
  assert.deepEqual(physicalState(groundRestored), physicalState(followStep),
    'returning to ground frame changed the physical state');
  const groundRestoredView = await viewNow();
  await page.screenshot({ path: path.join(OUT, 'boat-current-host-ground-restored.png') });
  report.controls = {
    initialChart: chartInitial,
    firstStep: { state: physicalState(firstStep), chart: chartFirstStep },
    followEntry: { badge: frameBadge, state: physicalState(followEntry), groundView, followView: followEntryView },
    followStep: {
      state: physicalState(followStep), chart: chartFollowStep,
      anchorAtEntry, anchorAfterStep, view: followStepView
    },
    pausedAfterStep: { frozen: true, chart: chartWhilePaused },
    groundRestored: { state: physicalState(groundRestored), view: groundRestoredView }
  };

  assert.deepEqual(report.pageErrors, [], 'browser page errors');
  assert.deepEqual(report.externalRequests, [], 'unexpected network requests');
  report.status = 'BOAT_GENERATED_STOCK_STORY_BEAT_PASS_AUTOMATION_ONLY';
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
