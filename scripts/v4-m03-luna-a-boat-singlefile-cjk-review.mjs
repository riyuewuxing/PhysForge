import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const OUT = path.resolve(process.env.M03_SINGLEFILE_CJK_OUT || 'artifacts/v4-m03-luna-a-boat-singlefile-cjk');
const HTML = path.resolve(process.env.M03_SINGLEFILE_CJK_HTML || '');
const SOURCE_REPORT = path.resolve(process.env.M03_SINGLEFILE_SOURCE_REPORT || '');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

fs.mkdirSync(OUT, { recursive: true });
const report = {
  modelId: MODEL,
  presetId: PRESET,
  status: 'NOT_RUN',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  bundleSourceRunId: Number(process.env.M03_SINGLEFILE_SOURCE_RUN_ID) || null,
  bundleSourceSha: null,
  bundleBytes: null,
  bundleSha256: null,
  origin: null,
  browser: null,
  viewport: { width: 1280, height: 800, deviceScaleFactor: 1, locale: 'zh-CN' },
  fontAvailability: null,
  initial: null,
  screenshots: [],
  pageErrors: [],
  externalHttpRequests: [],
  noControlsAltered: true
};

let browser;
let context;
let page;
try {
  assert.ok(HTML && SOURCE_REPORT, 'existing exact singlefile and its source report must be supplied');
  const sourceReport = JSON.parse(fs.readFileSync(SOURCE_REPORT, 'utf8'));
  report.bundleSourceSha = sourceReport.sourceSha;
  const bytes = fs.readFileSync(HTML);
  const html = bytes.toString('utf8');
  report.bundleBytes = bytes.length;
  report.bundleSha256 = sha256(bytes);
  assert.equal(report.bundleBytes, sourceReport.bundleBytes, 'screenshot replay reuses exact original HTML byte count');
  assert.equal(report.bundleSha256, sourceReport.bundleSha256, 'screenshot replay reuses exact original HTML SHA-256');
  assert.ok(html.includes('离线课堂单文件切片'), 'existing bundle must identify the offline classroom singlefile');
  const htmlLower = html.toLowerCase();
  const hasRemoteCdn = ['https://unpkg.com', 'https://cdn.jsdelivr.net', 'https://esm.sh']
    .some((host) => htmlLower.includes(host));
  assert.equal(hasRemoteCdn, false, 'the singlefile must not depend on a remote CDN');

  browser = await launchBrowser();
  report.browser = browser.version();
  context = await browser.newContext({
    viewport: report.viewport,
    deviceScaleFactor: report.viewport.deviceScaleFactor,
    locale: report.viewport.locale,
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
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(resolve))
  ));

  const shell = page.getByTestId('singlefile-shell');
  const clock = page.getByTestId('sf-summary-clock');
  const canvas = page.getByTestId('sf-canvas');
  const panelToggle = page.getByTestId('sf-toggle-parameters');
  const panel = page.getByTestId('sf-parameter-panel');
  const play = page.getByTestId('sf-play-pause');
  const time = Number(await clock.getAttribute('data-sample-time'));
  report.origin = new URL(page.url()).protocol;
  assert.equal(report.origin, 'file:', 'screenshot must come from direct file-origin execution');
  assert.equal(await shell.getAttribute('data-model-id'), MODEL);
  assert.ok(Math.abs(time) < 1e-12, 'screenshot-only replay must leave the existing bundle at initial time');
  assert.equal(await panelToggle.getAttribute('aria-expanded'), 'true',
    '1280px source-default parameter panel should be expanded for the CJK screenshot');
  assert.equal(await panel.getAttribute('hidden'), null, 'parameter panel must be visibly rendered');
  assert.match(await play.innerText(), /运行/, 'no playback action is sent; product remains paused');
  const panelText = await panel.innerText();
  assert.ok(panelText.includes('驱动速率'), 'visible actual boat parameter label is present in the screenshot state');
  report.fontAvailability = await page.evaluate(() => ({
    documentFontsStatus: document.fonts.status,
    notoCjkScCheck: document.fonts.check('16px "Noto Sans CJK SC"', '离线参数'),
    bodyFontFamily: getComputedStyle(document.body).fontFamily,
    panelFontFamily: getComputedStyle(document.querySelector('[data-testid="sf-parameter-panel"]')).fontFamily
  }));
  const canvasDataUrl = await canvas.evaluate((node) => node.toDataURL('image/png'));
  report.initial = {
    timeSeconds: time,
    paused: true,
    parameterPanelExpanded: true,
    panelTextExcerpt: panelText.slice(0, 180),
    canvasBacking: await canvas.evaluate((node) => ({ width: node.width, height: node.height })),
    canvasSha256: sha256(Buffer.from(canvasDataUrl)),
    fontAvailability: report.fontAvailability
  };
  const fullPath = path.join(OUT, 'boat-singlefile-cjk-1280x800.png');
  await page.screenshot({ path: fullPath, fullPage: false });
  report.screenshots.push({ path: path.basename(fullPath), scope: 'full 1280x800 native-DPR frame' });
  const panelPath = path.join(OUT, 'boat-singlefile-cjk-parameter-panel.png');
  await panel.screenshot({ path: panelPath });
  report.screenshots.push({ path: path.basename(panelPath), scope: 'visible parameter-panel crop from same untouched state' });

  assert.deepEqual(report.pageErrors, [], 'CJK screenshot-only page errors');
  assert.deepEqual(report.externalHttpRequests, [], 'offline file-origin replay must make zero external HTTP requests');
  report.status = 'BOAT_SINGLEFILE_CJK_SCREENSHOT_ONLY_AUTOMATION_PASS_REVIEW_REQUIRED';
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
