import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'boat-dock-winch';
const OUT = path.resolve('artifacts/v4-m03-luna-a-boat-export');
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

fs.mkdirSync(OUT, { recursive: true });
const report = {
  modelId: MODEL,
  presetId: PRESET,
  status: 'NOT_RUN',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  distSha256: sha256(Buffer.from(JSON.stringify(walk(DIST)))),
  indexSha256: sha256(fs.readFileSync(path.join(DIST, 'index.html'))),
  browser: null,
  initialState: null,
  ruler: null,
  protractor: null,
  export: null,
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
const closeEnough = (actual, expected, tolerance, label) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': ' + JSON.stringify({ actual, expected, tolerance }));

try {
  const running = await startDistServer();
  server = running.server;
  browser = await launchBrowser();
  report.browser = browser.version();
  context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    serviceWorkers: 'block',
    acceptDownloads: true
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
  const canvas = page.getByTestId('simulation-canvas');
  const initial = await stateNow();
  assert.equal(initial.mode, 'rope-pull-boat');
  assert.equal(initial.t, 0);
  const positionA = { x: initial.xA, y: initial.yA };
  const positionB = { x: initial.xB, y: initial.yB };
  assert.ok([positionA.x, positionA.y, positionB.x, positionB.y].every(Number.isFinite),
    'rendered M03 position summary is incomplete');
  closeEnough(positionB.x, 0, 1e-10, 'fixed pulley x');
  closeEnough(positionA.y, 0, 1e-10, 'boat waterline y');
  closeEnough(Math.hypot(positionB.x - positionA.x, positionB.y - positionA.y),
    initial.ropeLength1M, 1e-10, 'physical cable length');
  report.initialState = {
    t: initial.t,
    mode: initial.mode,
    positionBoat: positionA,
    positionFixedPulley: positionB,
    ropeLength1M: initial.ropeLength1M,
    geometryResidualM: initial.geometryResidualM,
    projectionResidual: initial.projectionResidual
  };
  await page.screenshot({ path: path.join(OUT, 'boat-dock-winch-before-tools.png') });

  // Actual teacher-tool UI: measure the boat-to-fixed-pulley cable in metric space.
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-menu-tool-ruler').click();
  const ruler = page.getByTestId('ruler-toolbox-overlay');
  await ruler.waitFor({ state: 'visible' });
  const viewport = JSON.parse(await canvas.getAttribute('data-constrained-viewport'));
  const canvasBox = await canvas.boundingBox();
  assert.ok(canvasBox, 'simulation canvas has no browser box');
  const ppm = 0.24 * Math.min(viewport.width, viewport.height) * viewport.scale;
  const worldToPage = (point) => ({
    x: canvasBox.x + 0.45 * viewport.width + viewport.offsetX + ppm * point.x,
    y: canvasBox.y + 0.50 * viewport.height + viewport.offsetY - ppm * point.y
  });
  const dragLocator = async (handle, point, label) => {
    const source = await handle.boundingBox();
    assert.ok(source, label + ' is not hit-testable');
    const target = worldToPage(point);
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 6 });
    await page.mouse.up();
  };
  const dragHandle = async (testId, point) => dragLocator(page.getByTestId(testId), point, testId);
  await dragHandle('ruler-handle-0', positionA);
  await dragHandle('ruler-handle-1', positionB);
  const rulerText = (await page.getByTestId('ruler-measurement').textContent())?.trim() ?? '';
  const rulerMatch = rulerText.match(/L=([0-9]+(?:\.[0-9]+)?) m/);
  assert.ok(rulerMatch, 'M03 boat ruler did not expose a metric length: ' + rulerText);
  const rulerLength = Number(rulerMatch[1]);
  closeEnough(rulerLength, initial.ropeLength1M, 0.00051, 'ruler agrees with the actual cable length');
  report.ruler = { reading: rulerText, measuredLengthM: rulerLength, actualRopeLengthM: initial.ropeLength1M };
  await page.screenshot({ path: path.join(OUT, 'boat-dock-winch-ruler-cable.png') });
  assert.deepEqual(await stateNow(), initial, 'ruler manipulation changed model physics');

  // Protractor rays are placed on the boat-to-pulley rope and horizontal ground ray.
  await page.getByTestId('btn-menu-tool-protractor').click();
  await page.getByTestId('protractor-measurement').waitFor({ state: 'visible' });
  // The actual SVG tool exposes a ring plus its three ray handles in authored order:
  // circle[0] is the ring, then [1]=ray start, [2]=vertex, [3]=ray end.
  const protractorCircles = page.getByTestId('ruler-toolbox-overlay').locator('circle');
  assert.equal(await protractorCircles.count(), 4, 'the actual protractor ring/three-handle structure changed');
  await dragLocator(protractorCircles.nth(2), positionA, 'protractor vertex handle');
  await dragLocator(protractorCircles.nth(1), { x: positionA.x - 1, y: positionA.y }, 'protractor horizontal ray handle');
  await dragLocator(protractorCircles.nth(3), positionB, 'protractor rope ray handle');
  const protractorText = (await page.getByTestId('protractor-measurement').textContent())?.trim() ?? '';
  const angleMatch = protractorText.match(/([0-9]+(?:\.[0-9]+)?)°/);
  assert.ok(angleMatch, 'M03 boat protractor did not expose an angle: ' + protractorText);
  const measuredAngleDeg = Number(angleMatch[1]);
  closeEnough(measuredAngleDeg, initial.angleDeg, 0.11, 'protractor agrees with the rope inclination');
  report.protractor = { reading: protractorText, measuredAngleDeg, actualInitialAngleDeg: initial.angleDeg };
  await page.screenshot({ path: path.join(OUT, 'boat-dock-winch-protractor-angle.png') });
  assert.deepEqual(await stateNow(), initial, 'protractor manipulation changed model physics');

  // Close the tool menu and open the actual user-facing Export Studio.
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-export-studio').click();
  const drawer = page.getByTestId('export-studio-drawer');
  await drawer.waitFor({ state: 'visible' });
  const preview = page.getByTestId('svg-preview-box').locator('svg');
  await preview.waitFor({ state: 'visible' });
  const previewFacts = await preview.evaluate((svg) => ({
    width: svg.getAttribute('width'),
    height: svg.getAttribute('height'),
    viewBox: svg.getAttribute('viewBox'),
    text: [...svg.querySelectorAll('text')].map((node) => (node.textContent || '').trim()).filter(Boolean),
    lineCount: svg.querySelectorAll('line').length,
    pathCount: svg.querySelectorAll('path').length,
    circleCount: svg.querySelectorAll('circle').length,
    polylineCount: svg.querySelectorAll('polyline').length,
    title: svg.querySelector('title')?.textContent || ''
  }));
  assert.ok(previewFacts.viewBox, 'the real SVG preview has no viewBox');
  assert.ok(previewFacts.text.includes('固定滑轮'), 'the SVG preview omitted the fixed pulley');
  assert.ok(previewFacts.text.includes('速度空间 · 同帧统一比例'), 'the SVG preview omitted the velocity-space panel');
  assert.ok(previewFacts.text.some((text) => text.startsWith('l=') && text.endsWith(' m')), 'the SVG preview omitted the actual rope length');
  assert.ok(previewFacts.text.includes('v船') && previewFacts.text.includes('v∥') && previewFacts.text.includes('v⊥'),
    'the SVG preview omitted the real vector decomposition labels');
  assert.ok(previewFacts.lineCount + previewFacts.pathCount + previewFacts.circleCount + previewFacts.polylineCount >= 6,
    'the SVG preview contains too little rendered geometry');
  report.export = { previewFacts };
  await page.screenshot({ path: path.join(OUT, 'boat-dock-winch-export-studio.png') });
  await preview.screenshot({ path: path.join(OUT, 'boat-dock-winch-svg-preview.png') });

  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId('btn-download-svg').click();
  const download = await downloadPromise;
  assert.equal(download.suggestedFilename(), MODEL + '-diagram.svg');
  const svgPath = path.join(OUT, 'boat-dock-winch-actual-user-export.svg');
  await download.saveAs(svgPath);
  const downloadedSvg = fs.readFileSync(svgPath);
  const svgText = downloadedSvg.toString('utf8');
  assert.ok(svgText.includes('<svg xmlns="http://www.w3.org/2000/svg"'), 'download is not an SVG document');
  assert.ok(svgText.includes('固定滑轮'), 'download omitted the fixed pulley');
  assert.ok(svgText.includes('速度空间 · 同帧统一比例'), 'download omitted the vector-space panel');
  assert.ok(svgText.includes('v船') && svgText.includes('v∥') && svgText.includes('v⊥'),
    'download omitted one or more actual velocity decomposition labels');
  assert.ok(svgText.includes('l='), 'download omitted the actual rope length');
  report.export.downloadFilename = download.suggestedFilename();
  report.export.downloadBytes = downloadedSvg.length;
  report.export.downloadSha256 = sha256(downloadedSvg);
  report.export.downloadPath = path.basename(svgPath);
  report.export.svgText = previewFacts.text;
  assert.deepEqual(report.pageErrors, [], 'browser page errors');
  assert.deepEqual(report.externalRequests, [], 'unexpected network requests');
  assert.deepEqual(await stateNow(), initial, 'export or measurement tools changed model physics');
  report.status = 'BOAT_RULER_PROTRACTOR_AND_USER_SVG_PATH_PASS_NOT_VISUAL_SIGNOFF';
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
