import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'ladder-sliding-wall';
const MODE = 'ladder-wall';
const OUT = path.resolve('artifacts/v4-m03-luna-a-ladder-local');
const HTML = path.join(OUT, MODEL + '-' + PRESET + '.html');
const DIST = path.resolve('apps/web/dist');
const sha256 = (source) => createHash('sha256').update(source).digest('hex');
const digestTree = (root, dir = root) => fs.readdirSync(dir, { withFileTypes: true })
  .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? digestTree(root, file) : [[path.relative(root, file), sha256(fs.readFileSync(file))]];
  });
const near = (actual, expected, tol, label) => assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tol,
  label + ': ' + JSON.stringify({ actual, expected, tol }));
const rad = (degrees) => degrees * Math.PI / 180;

function independentLadder(state, time, speed, length = 3, initialAngle = 55) {
  assert.equal(state.mode, MODE);
  near(state.t, time, 1e-9, 'same physical time');
  const y = length * Math.sin(rad(initialAngle)) - speed * time;
  const x = Math.sqrt(length ** 2 - y ** 2);
  near(state.xA, 0, 1e-10, 'A remains on wall');
  near(state.yB, 0, 1e-10, 'B remains on floor');
  near(state.yA, y, 1e-10, 'A descends with prescribed speed');
  near(state.xB, x, 1e-10, 'B moves horizontally with fixed rod length');
  near(Math.hypot(state.xB - state.xA, state.yB - state.yA), length, 1e-10, 'actual rod length');
  near(state.vAx, 0, 1e-10, 'no horizontal motion of A');
  near(state.vAy, -speed, 1e-10, 'signed downward speed of A');
  near(state.vBy, 0, 1e-10, 'no vertical motion of B');
  near(state.vBx, speed * y / x, 1e-10, 'rightward speed of B');
  near(state.projection1, speed * y / length, 1e-10, 'A projection');
  near(state.projection2, speed * y / length, 1e-10, 'B projection');
}

const stateNow = (canvas) => canvas.evaluate((node) => JSON.parse(node.dataset.constrainedRendered || 'null'));
const raster = (canvas) => canvas.evaluate((node) => node.toDataURL('image/png'));
const waitPaint = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const recordPhoto = async (page, entry, name) => {
  const bytes = await page.screenshot({ path: path.join(OUT, name), timeout: 10000 });
  entry.photos[name] = sha256(bytes);
};
const waitState = (page, id, { time = 0, speed = 1, angle } = {}) => page.waitForFunction(
  ({ id, mode, time, speed, angle }) => {
    const node = document.querySelector('[data-testid="' + id + '"]');
    const state = JSON.parse(node?.dataset.constrainedRendered || 'null');
    return state?.mode === mode && Math.abs(state.t - time) < 1e-9 && Math.abs(state.speedA - speed) < 1e-10
      && (angle === undefined || Math.abs(state.angleDeg - angle) < 1e-9) && state.geometryResidualM < 1e-10;
  }, { id, mode: MODE, time, speed, angle }, { timeout: 10000 });

fs.mkdirSync(OUT, { recursive: true });
const report = {
  modelId: MODEL,
  presetId: PRESET,
  status: 'NOT_RUN_NOT_STRICT',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  distSha256: sha256(JSON.stringify(digestTree(DIST))),
  distIndexSha256: sha256(fs.readFileSync(path.join(DIST, 'index.html'))),
  platform: process.platform,
  node: process.version,
  browser: null,
  cases: {},
  historicEvidenceNotRepeated: ['16-entry matrix and default-Ground terminal motion', 'prior actual Step, scope, speed ratio, pause, follow and reset', 'known Story2 top crop; separate host ownership']
};
let server;
let browser;
let origin;

async function browserCase(name, height, body, offline = false) {
  const entry = {
    status: 'NOT_RUN',
    viewport: { width: 1280, height, dpr: 1, locale: 'zh-CN' },
    pageErrors: [], externalRequests: [], photos: {}
  };
  report.cases[name] = entry;
  const context = await browser.newContext({
    viewport: { width: 1280, height }, deviceScaleFactor: 1, locale: 'zh-CN',
    serviceWorkers: 'block', acceptDownloads: true
  });
  context.setDefaultTimeout(10000);
  if (offline) {
    await context.route(/^https?:/, (route) => {
      entry.externalRequests.push(route.request().url());
      return route.abort();
    });
  }
  const page = await context.newPage();
  page.on('pageerror', (error) => entry.pageErrors.push(error.message));
  if (!offline) page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/')) entry.externalRequests.push(request.url());
  });
  try {
    await body(page, entry);
    assert.deepEqual(entry.pageErrors, [], 'uncaught browser errors');
    assert.deepEqual(entry.externalRequests, [], 'unexpected external HTTP');
    entry.status = 'PASS_AUTOMATION_ONLY';
  } catch (error) {
    entry.status = 'FAIL';
    entry.failure = String(error?.stack || error);
    if (!page.isClosed()) try { await recordPhoto(page, entry, name + '-failure.png'); } catch {}
  } finally { await context.close(); }
}

async function openPagesLadder(page) {
  await page.goto(origin + '/PhysForge/?model=' + MODEL);
  await page.waitForFunction((modelId) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === modelId, MODEL, { timeout: 15000 });
  await page.getByTestId('preset-select').waitFor({ state: 'visible' });
  await selectPreset(page, PRESET, true);
  await waitState(page, 'simulation-canvas', { angle: 55 });
  await page.evaluate(() => document.fonts.ready);
  const canvas = page.getByTestId('simulation-canvas');
  independentLadder(await stateNow(canvas), 0, 1);
  assert.equal(await page.getByTestId('btn-play-pause').getAttribute('aria-label'), '运行', 'actual preset starts paused');
  return canvas;
}

async function screenMap(canvas) {
  const view = JSON.parse(await canvas.getAttribute('data-constrained-viewport'));
  const box = await canvas.boundingBox();
  assert.ok(box, 'Canvas is visible');
  near(view.width, box.width, 1, 'Canvas physical CSS width');
  near(view.height, box.height, 1, 'Canvas physical CSS height');
  const ppm = 0.24 * Math.min(view.width, view.height) * view.scale;
  assert.ok(ppm > 1);
  return {
    box, view, ppm,
    map: (x, y) => ({ x: box.x + 0.45 * view.width + view.offsetX + ppm * x, y: box.y + 0.50 * view.height + view.offsetY - ppm * y })
  };
}

function svgFacts(svg) {
  const allLines = [...svg.querySelectorAll('line')].filter((el) => !el.closest('defs')).map((el) => ({
    points: ['x1', 'y1', 'x2', 'y2'].map((attr) => Number(el.getAttribute(attr))),
    marker: el.getAttribute('marker-end'), dash: el.hasAttribute('stroke-dasharray')
  }));
  return {
    viewBox: svg.getAttribute('viewBox'),
    title: svg.querySelector('title')?.textContent,
    labels: [...svg.querySelectorAll('text')].map((el) => el.textContent.trim()),
    allLines,
    centers: [...svg.querySelectorAll('circle')].map((el) => [Number(el.getAttribute('cx')), Number(el.getAttribute('cy'))])
  };
}

try {
  const serving = await startDistServer();
  server = serving.server;
  origin = serving.origin;
  browser = await launchBrowser();
  report.browser = browser.version();

  await browserCase('measure-export', 720, async (page, entry) => {
    const canvas = await openPagesLadder(page);
    const initial = await stateNow(canvas);
    entry.initial = initial;
    const { map, view } = await screenMap(canvas);
    entry.measurementView = view;
    const A = map(initial.xA, initial.yA), B = map(initial.xB, initial.yB);
    const O = map(0, 0);
    const drag = async (locator, target) => {
      const box = await locator.boundingBox();
      assert.ok(box, 'teacher tool handle must be hit-testable');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(target.x, target.y, { steps: 6 });
      await page.mouse.up();
    };

    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-menu-tool-ruler').click();
    await page.getByTestId('ruler-toolbox-overlay').waitFor({ state: 'visible' });
    await drag(page.getByTestId('ruler-handle-0'), A);
    await drag(page.getByTestId('ruler-handle-1'), B);
    const ruler = (await page.getByTestId('ruler-measurement').textContent())?.trim() || '';
    entry.ruler = { reading: ruler, worldSegments: [[initial.xA, initial.yA], [initial.xB, initial.yB]] };
    near(Number(ruler.match(/L=([0-9.]+) m/)?.[1]), 3, 0.00051, 'teacher ruler gives true rod length');
    await recordPhoto(page, entry, 'ladder-ruler-rod.png');
    assert.deepEqual(await stateNow(canvas), initial, 'ruler is not a physics input');

    await page.getByTestId('btn-menu-tool-protractor').click();
    await page.getByTestId('protractor-measurement').waitFor({ state: 'visible' });
    const circles = page.getByTestId('ruler-toolbox-overlay').locator('circle');
    assert.equal(await circles.count(), 4, 'ring plus the three ordered protractor handles');
    await drag(circles.nth(2), B);
    await drag(circles.nth(1), O);
    await drag(circles.nth(3), A);
    const protractor = (await page.getByTestId('protractor-measurement').textContent())?.trim() || '';
    entry.protractor = { reading: protractor, rays: 'B→wall/floor corner and B→A' };
    near(Number(protractor.match(/([0-9.]+)°/)?.[1]), 55, 0.11, 'teacher protractor gives rod/floor inclination');
    await recordPhoto(page, entry, 'ladder-protractor-floor-rod.png');
    assert.deepEqual(await stateNow(canvas), initial, 'protractor is not a physics input');

    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-export-studio').click();
    const preview = page.getByTestId('svg-preview-box').locator('svg');
    await preview.waitFor({ state: 'visible' });
    const facts = await preview.evaluate(svgFacts);
    entry.svgPreview = facts;
    assert.equal(facts.viewBox, '0 0 900 560');
    assert.equal(facts.title, '关联速度 · 真实几何与速度分解');
    for (const label of ['A', 'B', 'L=3.00 m', '速度空间 · 同帧统一比例', '上端沿杆投影', '下端沿杆投影', 'vA', 'vB', 'v∥', 'v⊥']) {
      assert.ok(facts.labels.includes(label), 'actual print preview missing ' + label);
    }
    assert.ok(!facts.labels.some((label) => /张力|合力|固定滑轮/.test(label)), 'print must not imply a force or pulley');
    assert.equal(facts.centers.length, 2);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const [a, b] = facts.centers;
    const rod = facts.allLines.find((l) => !l.marker && !l.dash && same(l.points.slice(0, 2), a) && same(l.points.slice(2), b));
    assert.ok(rod, 'printed rod connects the two actual endpoint centers');
    const [ax, ay, bx, by] = rod.points;
    near(Math.atan2(by - ay, bx - ax), rad(55), 2e-5, 'printed rod angle');
    assert.ok(facts.allLines.some((l) => !l.marker && !l.dash && l.points[0] === ax && l.points[2] === ax && l.points[1] === by && l.points[3] < ay), 'printed wall meets floor and contains A');
    assert.ok(facts.allLines.some((l) => !l.marker && !l.dash && l.points[1] === by && l.points[3] === by && l.points[0] < ax && l.points[2] > bx), 'printed floor contains B and wall/floor junction');
    const va = facts.allLines.find((l) => l.marker && same(l.points.slice(0, 2), a));
    const vb = facts.allLines.find((l) => l.marker && same(l.points.slice(0, 2), b));
    assert.ok(va && va.points[2] === ax && va.points[3] > ay, 'printed A arrow originates on A and points down');
    assert.ok(vb && vb.points[2] > bx && vb.points[3] === by, 'printed B arrow originates on B and points right');
    near((vb.points[2] - bx) / (va.points[3] - ay), Math.tan(rad(55)), 5e-5, 'printed endpoint velocity scale ratio');
    await recordPhoto(page, entry, 'ladder-export-studio.png');
    const previewBytes = await preview.screenshot({ path: path.join(OUT, 'ladder-svg-preview.png'), timeout: 10000 });
    entry.photos['ladder-svg-preview.png'] = sha256(previewBytes);

    const downloadEvent = page.waitForEvent('download');
    await page.getByTestId('btn-download-svg').click();
    const download = await downloadEvent;
    assert.equal(download.suggestedFilename(), MODEL + '-diagram.svg');
    const savePath = path.join(OUT, 'ladder-user-export.svg');
    await download.saveAs(savePath);
    const bytes = fs.readFileSync(savePath);
    const downloadText = bytes.toString('utf8');
    assert.ok(downloadText.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'), 'actual downloaded file is an SVG');
    const matching = await preview.evaluate((svg, downloaded) => {
      const saved = new DOMParser().parseFromString(downloaded, 'image/svg+xml').documentElement;
      const take = (root) => [...root.querySelectorAll('line,circle,text')].map((element) => ({
        name: element.localName,
        attributes: [...element.attributes].map((a) => [a.name, a.value]).sort(),
        content: element.textContent
      }));
      return saved.localName === 'svg' && JSON.stringify(take(svg)) === JSON.stringify(take(saved));
    }, downloadText);
    assert.equal(matching, true, 'native download text/geometry matches user preview');
    entry.download = { bytes: bytes.length, sha256: sha256(bytes), matchesPreview: matching, filename: download.suggestedFilename() };
    assert.deepEqual(await stateNow(canvas), initial, 'the export UI must not change model physics');
  });

  await browserCase('parameter-layers', 720, async (page, entry) => {
    const canvas = await openPagesLadder(page);
    const drive = page.getByTestId('param-slider-driveSpeed');
    assert.equal(await drive.inputValue(), '1');
    await drive.focus();
    await drive.press('ArrowRight');
    await waitState(page, 'simulation-canvas', { speed: 1.5, angle: 55 });
    assert.equal(await drive.inputValue(), '1.5');
    independentLadder(await stateNow(canvas), 0, 1.5);
    entry.drive = { before: 1, after: 1.5, input: 'ArrowRight', actualState: await stateNow(canvas) };

    const beforeDrag = await stateNow(canvas);
    const { map, box } = await screenMap(canvas);
    const start = map(beforeDrag.xA, beforeDrag.yA);
    const targetAngle = 47;
    const targetWorldY = 3 * Math.sin(rad(targetAngle));
    const target = map(0, targetWorldY);
    for (const point of [start, target]) assert.ok(point.x > box.x && point.x < box.x + box.width && point.y > box.y && point.y < box.y + box.height);
    await page.mouse.move(start.x, start.y);
    await waitPaint(page);
    await recordPhoto(page, entry, 'ladder-initial-angle-hover.png');
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 7 });
    await page.mouse.up();
    await waitState(page, 'simulation-canvas', { speed: 1.5, angle: targetAngle });
    assert.equal(await page.getByTestId('param-slider-initialAngleDeg').inputValue(), String(targetAngle));
    independentLadder(await stateNow(canvas), 0, 1.5, 3, targetAngle);
    entry.angle = { before: 55, after: targetAngle, start, target, targetWorldY, actualState: await stateNow(canvas) };
    await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4);
    await waitPaint(page);
    await recordPhoto(page, entry, 'ladder-after-angle-drag.png');

    const panel = page.getByTestId('right-control-panel');
    await panel.locator('summary').filter({ hasText: '更多参数与图层' }).click();
    const geom = panel.locator('label').filter({ hasText: '真实约束几何' }).locator('input[type="checkbox"]');
    const decomp = panel.locator('label').filter({ hasText: '合速度与正交分量' }).locator('input[type="checkbox"]');
    assert.equal(await geom.isChecked(), true);
    assert.equal(await decomp.isChecked(), true);
    await waitPaint(page);
    const physical = await stateNow(canvas), before = await raster(canvas);
    const digests = { both: sha256(before) };
    await geom.uncheck();
    await waitPaint(page);
    const geomOff = await raster(canvas);
    assert.notEqual(geomOff, before);
    digests.geometryOff = sha256(geomOff);
    await recordPhoto(page, entry, 'ladder-geometry-layer-off.png');
    await geom.check();
    await waitPaint(page);
    assert.equal(await raster(canvas), before);
    await decomp.uncheck();
    await waitPaint(page);
    const decompOff = await raster(canvas);
    assert.notEqual(decompOff, before);
    digests.decompositionOff = sha256(decompOff);
    await recordPhoto(page, entry, 'ladder-decomposition-layer-off.png');
    await decomp.check();
    await waitPaint(page);
    const restored = await raster(canvas);
    assert.equal(restored, before);
    assert.deepEqual(await stateNow(canvas), physical);
    digests.restored = sha256(restored);
    entry.rawCanvasLayerDigests = digests;
  });

  await browserCase('file-origin', 800, async (page, entry) => {
    const bytes = fs.readFileSync(HTML);
    const html = bytes.toString('utf8');
    entry.bundle = { filename: path.basename(HTML), bytes: bytes.length, sha256: sha256(bytes), isolation: 'actual exporter rejects unrelated models and dependencies before writing output' };
    assert.ok(html.includes('离线课堂单文件切片'));
    assert.ok(!/(https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|esm\.sh))/i.test(html));
    await page.goto(pathToFileURL(HTML).href, { waitUntil: 'domcontentloaded' });
    entry.origin = new URL(page.url()).protocol;
    assert.equal(entry.origin, 'file:');
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
    const canvas = page.getByTestId('sf-canvas');
    await waitState(page, 'sf-canvas', { angle: 55 });
    await page.evaluate(() => document.fonts.ready);
    const play = page.getByTestId('sf-play-pause');
    assert.match(await play.innerText(), /运行/);
    const toggle = page.getByTestId('sf-toggle-parameters');
    if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    const presets = await page.getByTestId('sf-preset-list').locator('button[data-preset-id]').evaluateAll((buttons) => buttons.map((button) => button.dataset.presetId));
    assert.deepEqual(presets, ['boat-dock-winch', 'ladder-sliding-wall', 'wedge-vertical-rod', 'dual-rope-asymmetric']);
    entry.sameM03PresetIds = presets;
    entry.initial = await stateNow(canvas);
    independentLadder(entry.initial, 0, 1);
    const drive = page.getByTestId('sf-param-driveSpeed');
    await drive.waitFor({ state: 'visible' });
    const input = await drive.evaluate((node) => ({ min: node.min, max: node.max, step: node.step, value: node.value, disabled: node.disabled }));
    assert.deepEqual(input, { min: '0', max: '5', step: '0.5', value: '1', disabled: false });
    await waitPaint(page);
    const rawBefore = await raster(canvas);
    assert.ok(rawBefore.length > 1000, 'offline native Canvas contains a backing raster');
    await recordPhoto(page, entry, 'ladder-singlefile-initial.png');
    await page.getByRole('button', { name: '单步', exact: true }).click();
    await waitState(page, 'sf-canvas', { time: 1 / 60 });
    const clock = page.getByTestId('sf-summary-clock');
    await page.waitForFunction(() => Math.abs(Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime) - 1 / 60) < 1e-9);
    const steppedClock = Number(await clock.getAttribute('data-sample-time'));
    const stepped = await stateNow(canvas);
    independentLadder(stepped, 1 / 60, 1);
    const rawAfter = await raster(canvas);
    assert.notEqual(rawAfter, rawBefore);
    await recordPhoto(page, entry, 'ladder-singlefile-step.png');
    await waitPaint(page);
    assert.deepEqual(await stateNow(canvas), stepped, 'paused offline state is held');
    await drive.focus();
    assert.equal(await drive.evaluate((node) => document.activeElement === node), true);
    await drive.press('ArrowRight');
    await waitState(page, 'sf-canvas', { speed: 1.5, angle: 55 });
    assert.equal(await drive.inputValue(), '1.5');
    assert.equal(Number(await clock.getAttribute('data-sample-time')), 0);
    const reset = await stateNow(canvas);
    independentLadder(reset, 0, 1.5);
    entry.controls = { input, key: 'ArrowRight', sliderAfter: 1.5, steppedClock, stepped, reset, initialRasterSha256: sha256(rawBefore), steppedRasterSha256: sha256(rawAfter) };
    await recordPhoto(page, entry, 'ladder-singlefile-parameter.png');
  }, true);

  const failed = Object.entries(report.cases).filter(([, value]) => value.status !== 'PASS_AUTOMATION_ONLY');
  if (failed.length) {
    report.status = 'FAILED_PARTIAL_RETAINED_NOT_STRICT';
    throw Error(failed.map(([name, row]) => name + ': ' + row.failure).join('\n'));
  }
  report.status = 'M03_LADDER_LOCAL_GAPS_AUTOMATION_PASS_NOT_STRICT';
} catch (error) {
  report.failure = String(error?.stack || error);
  throw error;
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
