import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const OUT = path.resolve(process.env.M03_SINGLEFILE_PROOF_OUT || 'artifacts/v4-m03-luna-a-boat-singlefile');
const HTML = process.env.M03_SINGLEFILE_REPLAY_HTML
  ? path.resolve(process.env.M03_SINGLEFILE_REPLAY_HTML)
  : path.join(OUT, 'mech-constrained-velocity-boat-dock-winch.html');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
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
  exportCommand: null,
  bundleSourceSha: null,
  bundleSourceRunId: null,
  bundleBytes: null,
  bundleSha256: null,
  parameterPanel: null,
  driveInput: null,
  driveFocus: null,
  driveFocusAfterStep: null,
  driveAfterKeyboard: null,
  drivePointerFallback: null,
  pagesControlComparison: {
    runId: 47385654163,
    selector: 'param-slider-driveSpeed',
    observed: 'actual Pages UI ArrowRight changed 1.5 to 2',
    expectedRange: { type: 'range', min: '0', max: '5', step: '0.5', initialValue: 1.5, disabled: false, ariaDisabled: null }
  },
  browser: null,
  origin: null,
  initial: null,
  replay: null,
  pageErrors: [],
  externalHttpRequests: []
};

let browser;
let context;
let page;
try {
  if (!process.env.M03_SINGLEFILE_REPLAY_HTML) {
    report.exportCommand = 'node apps/singlefile-exporter/export.mjs --model=' + MODEL
      + ' --preset=' + PRESET + ' --out=<absolute artifact path>';
    execFileSync('node', [
      'apps/singlefile-exporter/export.mjs',
      '--model=' + MODEL,
      '--preset=' + PRESET,
      '--out=' + HTML
    ], { stdio: 'inherit' });
    report.bundleSourceSha = report.sourceSha;
  } else {
    report.bundleSourceRunId = Number(process.env.M03_SINGLEFILE_SOURCE_RUN_ID) || null;
    const sourceReport = JSON.parse(fs.readFileSync(
      path.resolve(process.env.M03_SINGLEFILE_SOURCE_REPORT), 'utf8'
    ));
    report.bundleSourceSha = sourceReport.sourceSha;
  }
  assert.ok(fs.existsSync(HTML), 'singlefile exporter must produce the requested M03 boat HTML');
  const bytes = fs.readFileSync(HTML);
  const sourceHtml = bytes.toString('utf8');
  report.bundleBytes = bytes.length;
  report.bundleSha256 = sha256(bytes);
  if (process.env.M03_SINGLEFILE_SOURCE_REPORT) {
    const sourceReport = JSON.parse(fs.readFileSync(
      path.resolve(process.env.M03_SINGLEFILE_SOURCE_REPORT), 'utf8'
    ));
    assert.equal(report.bundleBytes, sourceReport.bundleBytes, 'reused exact boat bundle byte count');
    assert.equal(report.bundleSha256, sourceReport.bundleSha256, 'reused exact boat bundle SHA-256');
  }
  assert.ok(sourceHtml.includes('离线课堂单文件切片'), 'bundle must identify the offline singlefile shell');
  assert.ok(!/(https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|esm\.sh))/i.test(sourceHtml),
    'standalone M03 bundle must not reference a remote CDN');

  browser = await launchBrowser();
  report.browser = browser.version();
  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  await context.route(/^https?:/, async (route) => {
    report.externalHttpRequests.push(route.request().url());
    await route.abort();
  });
  page = await context.newPage();
  page.on('pageerror', (error) => report.pageErrors.push(error.message));
  await page.goto(pathToFileURL(HTML).href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((modelId) =>
    document.querySelector('[data-testid="singlefile-shell"]')?.dataset.modelId === modelId
    && document.querySelector('[data-testid="sf-summary-clock"]')
    && document.querySelector('[data-testid="sf-canvas"]')?.width > 0,
  MODEL, { timeout: 15000 });

  const shell = page.getByTestId('singlefile-shell');
  const clock = page.getByTestId('sf-summary-clock');
  const canvas = page.getByTestId('sf-canvas');
  const initialTime = Number(await clock.getAttribute('data-sample-time'));
  assert.equal(await shell.getAttribute('data-model-id'), MODEL);
  near(initialTime, 0, 1e-12, 'offline singlefile must start at preset t=0');
  const beforeCanvas = await canvas.evaluate((node) => ({
    width: node.width,
    height: node.height,
    dataUrl: node.toDataURL('image/png')
  }));
  assert.ok(beforeCanvas.width > 0 && beforeCanvas.height > 0, 'actual singlefile Canvas must have a nonzero backing store');
  assert.ok(beforeCanvas.dataUrl.length > 1000, 'actual singlefile Canvas must render a nonempty raster');
  await page.screenshot({ path: path.join(OUT, 'singlefile-initial.png') });

  const panelToggle = page.getByTestId('sf-toggle-parameters');
  const panelExpandedBefore = await panelToggle.getAttribute('aria-expanded');
  if (panelExpandedBefore !== 'true') {
    await panelToggle.click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="sf-toggle-parameters"]')?.getAttribute('aria-expanded') === 'true',
    null, { timeout: 5000 });
  }
  const parameterPanel = page.getByTestId('sf-parameter-panel');
  await page.waitForFunction(() => {
    const panel = document.querySelector('[data-testid="sf-parameter-panel"]');
    return panel && !panel.hidden;
  }, null, { timeout: 5000 });
  report.parameterPanel = { expandedBefore: panelExpandedBefore, expandedAfter: await panelToggle.getAttribute('aria-expanded') };
  const drive = page.getByTestId('sf-param-driveSpeed');
  await drive.waitFor({ state: 'visible' });
  const driveBefore = Number(await drive.inputValue());
  assert.equal(driveBefore, 1.5, 'exported boat preset must retain its real preset parameters');
  const driveMeta = await drive.evaluate((node) => ({
    type: node.type, min: node.min, max: node.max, step: node.step,
    value: node.value, disabled: node.disabled,
    ariaDisabled: node.getAttribute('aria-disabled')
  }));
  report.driveInput = driveMeta;
  assert.equal(driveMeta.type, 'range');
  assert.equal(driveMeta.min, '0');
  assert.equal(driveMeta.max, '5');
  assert.equal(driveMeta.step, '0.5');
  assert.equal(driveMeta.value, '1.5');
  assert.equal(driveMeta.disabled, false);
  assert.equal(driveMeta.ariaDisabled, null);
  await drive.focus();
  const isActuallyFocused = await drive.evaluate((node) => document.activeElement === node);
  report.driveFocus = { documentActiveElementIsRangeInput: isActuallyFocused };
  assert.equal(isActuallyFocused, true, 'visible offline range input must receive keyboard focus');
  const play = page.getByTestId('sf-play-pause');
  assert.match(await play.innerText(), /运行/, 'singlefile replay should begin paused');
  await page.getByRole('button', { name: '单步', exact: true }).click();
  await page.waitForFunction(() => {
    const time = Number(document.querySelector('[data-testid="sf-summary-clock"]')?.getAttribute('data-sample-time'));
    return Number.isFinite(time) && Math.abs(time - 1 / 60) < 1e-9;
  }, null, { timeout: 8000 });
  const afterTime = Number(await clock.getAttribute('data-sample-time'));
  near(afterTime, 1 / 60, 1e-9, 'offline singlefile user Step must advance one exact 1/60 s teaching step');
  const afterCanvas = await canvas.evaluate((node) => node.toDataURL('image/png'));
  assert.notEqual(afterCanvas, beforeCanvas.dataUrl, 'offline singlefile boat Canvas must reflect the stepped physical state');
  await page.screenshot({ path: path.join(OUT, 'singlefile-after-step.png') });

  // The Step button takes focus; explicitly restore focus to the actual visible
  // range input before sending a keyboard action. This avoids a harness-only
  // no-op and lets the artifact distinguish a delivered key from pointer use.
  await drive.focus();
  const focusAfterStep = await drive.evaluate((node) => document.activeElement === node);
  report.driveFocusAfterStep = focusAfterStep;
  assert.equal(focusAfterStep, true, 'visible offline range input must regain focus after Step');
  await page.keyboard.press('ArrowRight');
  let keyboardDelivered = false;
  try {
    await page.waitForFunction(() =>
      Number(document.querySelector('[data-testid="sf-param-driveSpeed"]')?.value) === 2,
    null, { timeout: 1500 });
    keyboardDelivered = true;
  } catch {}
  const driveAfterKeyboard = Number(await drive.inputValue());
  report.driveAfterKeyboard = driveAfterKeyboard;

  let driveAfterInteraction = driveAfterKeyboard;
  let pointerFallback = null;
  if (!keyboardDelivered) {
    // Documented real pointer drag fallback: move the actual range thumb from
    // its current fraction to the authored 2.0 m/s position (40% of [0,5]).
    const box = await drive.boundingBox();
    assert.ok(box, 'offline pointer fallback requires the visible real range input');
    const metrics = await drive.evaluate((node) => ({
      min: Number(node.min), max: Number(node.max), value: Number(node.value),
      thumbWidthPx: Number.parseFloat(getComputedStyle(node, '::-webkit-slider-thumb').width)
    }));
    const thumbWidth = Number.isFinite(metrics.thumbWidthPx) && metrics.thumbWidthPx > 0
      ? metrics.thumbWidthPx : 16;
    const fromFraction = (metrics.value - metrics.min) / (metrics.max - metrics.min);
    const toFraction = (2 - metrics.min) / (metrics.max - metrics.min);
    const trackWidth = Math.max(1, box.width - thumbWidth);
    const y = box.y + box.height / 2;
    const fromX = box.x + thumbWidth / 2 + trackWidth * fromFraction;
    const toX = box.x + thumbWidth / 2 + trackWidth * toFraction;
    await page.mouse.move(fromX, y);
    await page.mouse.down();
    await page.mouse.move(toX, y, { steps: 8 });
    await page.mouse.up();
    await page.waitForFunction(() =>
      Number(document.querySelector('[data-testid="sf-param-driveSpeed"]')?.value) === 2,
    null, { timeout: 5000 });
    driveAfterInteraction = Number(await drive.inputValue());
    pointerFallback = {
      gesture: 'real mouse drag on the visible native range thumb',
      from: { x: fromX, value: metrics.value },
      to: { x: toX, expectedValue: 2 },
      input: { min: metrics.min, max: metrics.max, step: driveMeta.step, disabled: driveMeta.disabled },
      after: driveAfterInteraction
    };
    report.drivePointerFallback = pointerFallback;
  }
  assert.equal(driveAfterInteraction, 2,
    'offline keyboard or documented pointer interaction must set the same 0.5 m/s step as Pages');
  near(Number(await clock.getAttribute('data-sample-time')), 0, 1e-12,
    'offline parameter change must reset the model clock');
  await page.screenshot({ path: path.join(OUT, 'singlefile-parameter-reset.png') });

  report.origin = new URL(page.url()).protocol;
  assert.equal(report.origin, 'file:', 'replay must open the singlefile directly, not through the web app or a server');
  report.initial = {
    modelId: await shell.getAttribute('data-model-id'),
    clockTimeS: initialTime,
    backingCanvas: { width: beforeCanvas.width, height: beforeCanvas.height },
    initialCanvasSha256: sha256(Buffer.from(beforeCanvas.dataUrl)),
    presetDriveSpeed: driveBefore
  };
  report.replay = {
    directFileOrigin: true,
    oneUserStepSeconds: afterTime,
    steppedCanvasSha256: sha256(Buffer.from(afterCanvas)),
    parameterKeyboard: {
      before: driveBefore, after: driveAfterKeyboard, expected: 2,
      delivered: driveAfterKeyboard === 2, control: driveMeta,
      focusedBeforeStep: isActuallyFocused, focusedAfterStep: focusAfterStep
    },
    parameterPointerFallback: pointerFallback,
    clockResetAfterParameterChangeS: Number(await clock.getAttribute('data-sample-time'))
  };
  assert.deepEqual(report.pageErrors, [], 'singlefile replay page errors');
  assert.deepEqual(report.externalHttpRequests, [], 'offline singlefile must make zero external HTTP requests');
  report.status = 'M03_BOAT_SINGLEFILE_OFFLINE_REPLAY_PASS_AUTOMATION_ONLY';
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
}
