import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const OUT = path.resolve('artifacts/v4-m03-luna-a-boat-singlefile');
const HTML = path.join(OUT, 'mech-constrained-velocity-boat-dock-winch.html');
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
  exportCommand: 'node apps/singlefile-exporter/export.mjs --model=mech-constrained-velocity --preset=boat-dock-winch --out=<absolute artifact path>',
  bundleBytes: null,
  bundleSha256: null,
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
  execFileSync('node', [
    'apps/singlefile-exporter/export.mjs',
    '--model=' + MODEL,
    '--preset=' + PRESET,
    '--out=' + HTML
  ], { stdio: 'inherit' });
  assert.ok(fs.existsSync(HTML), 'singlefile exporter must produce the requested M03 boat HTML');
  const bytes = fs.readFileSync(HTML);
  const sourceHtml = bytes.toString('utf8');
  report.bundleBytes = bytes.length;
  report.bundleSha256 = sha256(bytes);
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

  await page.getByTestId('sf-toggle-parameters').click();
  const drive = page.getByTestId('sf-param-driveSpeed');
  const driveBefore = Number(await drive.inputValue());
  assert.equal(driveBefore, 1.5, 'exported boat preset must retain its real preset parameters');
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

  const driveBox = await drive.boundingBox();
  assert.ok(driveBox, 'offline M03 drive-speed range input must be visible');
  const driveInputMeta = await drive.evaluate((node) => ({
    type: node.type, min: node.min, max: node.max, step: node.step,
    width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height
  }));
  await page.mouse.click(
    driveBox.x + driveBox.width * 0.95,
    driveBox.y + driveBox.height / 2
  );
  await page.waitForFunction((previous) =>
    Number(document.querySelector('[data-testid="sf-param-driveSpeed"]')?.value) > previous,
  driveBefore, { timeout: 5000 });
  const driveAfter = Number(await drive.inputValue());
  assert.ok(driveAfter > driveBefore, 'offline singlefile pointer interaction must change drive speed');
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
    parameterPointer: { before: driveBefore, after: driveAfter, control: driveInputMeta },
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
