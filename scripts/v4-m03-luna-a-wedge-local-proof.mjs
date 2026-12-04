import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity';
const PRESET = 'wedge-vertical-rod';
const MODE = 'wedge-rod';
const OUT = path.resolve('artifacts/v4-m03-luna-a-wedge-local');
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

function independentWedge(state, time, speed, initialAngle = 37) {
  assert.equal(state.mode, MODE);
  near(state.t, time, 1e-9, 'same physical time');
  const a = rad(initialAngle), x = speed * time, xRod = 1.5, yRod = (2 - xRod + x) * Math.tan(a);
  near(state.xA, x, 1e-10, 'ramp translates horizontally');
  near(state.yA, 0, 1e-10, 'ramp base stays on floor');
  near(state.xB, xRod, 1e-10, 'upright rod stays on fixed x');
  near(state.yB, yRod, 1e-10, 'rod end lies on the translated incline');
  near(state.vAx, speed, 1e-10, 'wedge rightward with prescribed speed');
  near(state.vAy, 0, 1e-10, 'wedge vertical velocity is zero');
  near(state.vBx, 0, 1e-10, 'rod horizontal velocity is zero');
  near(state.vBy, speed * Math.tan(a), 1e-10, 'signed rod speed upwards');
  near(state.projection1, speed * Math.sin(a), 1e-10, 'wedge normal velocity');
  near(state.projection2, speed * Math.sin(a), 1e-10, 'rod normal velocity');
}
  
const stateNow = (canvas) => canvas.evaluate((node) => JSON.parse(node.dataset.constrainedRendered || 'null'));
const raster = (canvas) => canvas.evaluate((node) => node.toDataURL('image/png'));
const waitPaint = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
const recordPhoto = async (page, entry, name) => {
  const bytes = await page.screenshot({ path: path.join(OUT, name), timeout: 10000 });
  entry.photos[name] = sha256(bytes);
};
const waitState = (page, id, { time = 0, speed = 2, angle } = {}) => page.waitForFunction(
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
  proofAndOfflineSourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  distSha256: sha256(JSON.stringify(digestTree(DIST))),
  distIndexSha256: sha256(fs.readFileSync(path.join(DIST, 'index.html'))),
  pagesProductSource: '4a8861ed568d0be72df88b3d53d310e0be4f4395',
  pagesProductArtifact: 15870804192,
  pagesBuildRun: 47392340723,
  pagesDistZipSha256: '34d7c7dd4320d83ac1a414b607cc2acb8804fa875f5ce4d630f5bb8be0ae3d32',
  platform: process.platform,
  node: process.version,
  browser: null,
  cases: {},
  historicEvidenceNotRepeated: ['16-entry matrix and default-Ground terminal motion', 'prior actual Step, scope, speed ratio, pause, follow and reset', 'separate measured 4K Story3 clipping; host ownership']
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

async function openPagesWedge(page) {
  await page.goto(origin + '/PhysForge/?model=' + MODEL);
  await page.waitForFunction((modelId) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === modelId, MODEL, { timeout: 15000 });
  await page.getByTestId('preset-select').waitFor({ state: 'visible' });
  await selectPreset(page, PRESET, true);
  await waitState(page, 'simulation-canvas', { angle: 37 });
  await page.evaluate(() => document.fonts.ready);
  const canvas = page.getByTestId('simulation-canvas');
  independentWedge(await stateNow(canvas), 0, 2);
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
    wedgeOutline: svg.querySelector('polygon')?.getAttribute('points').split(' ').map((point) => point.split(',').map(Number)),
    centers: [...svg.querySelectorAll('circle')].map((el) => [Number(el.getAttribute('cx')), Number(el.getAttribute('cy'))])
  };
}

try {
  assert.equal(report.distSha256, '1a5fdbdb487765c68a6e3461b82ff015322dcd8dc8a0f02f3e585ce836644ea4',
    'online teacher tools must exercise the same sealed current-relevant Pages product as Story3');
  assert.equal(report.distIndexSha256, '1c723fb3698edb2d282dcfe39f2df85c7883e84e429167f09ff65e07aba33d4e');
  const serving = await startDistServer();
  server = serving.server;
  origin = serving.origin;
  browser = await launchBrowser();
  report.browser = browser.version();

  await browserCase('measure-export', 720, async (page, entry) => {
    const canvas = await openPagesWedge(page);
    const initial = await stateNow(canvas);
    entry.initial = initial;
    const { map, view } = await screenMap(canvas);
    entry.measurementView = view;
    const length = Number(await page.getByTestId('param-slider-heightOrLength').inputValue());
    assert.equal(length, 2);
    const height = length * Math.tan(rad(initial.angleDeg));
    const xLeft = initial.xA, xRight = initial.xA + length;
    const apex = map(xLeft, height), right = map(xRight, 0), leftBase = map(xLeft, 0);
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
    await drag(page.getByTestId('ruler-handle-0'), apex);
    await drag(page.getByTestId('ruler-handle-1'), right);
    const ruler = (await page.getByTestId('ruler-measurement').textContent())?.trim() || '';
    const hypotenuse = Math.hypot(length, height);
    entry.ruler = { reading: ruler, expectedM: hypotenuse, worldSegment: [[xLeft, height], [xRight, 0]] };
    near(Number(ruler.match(/L=([0-9.]+) m/)?.[1]), hypotenuse, 0.00051, 'teacher ruler gives true inclined surface length');
    await recordPhoto(page, entry, 'wedge-ruler-ramp.png');
    assert.deepEqual(await stateNow(canvas), initial, 'ruler is not a physics input');

    await page.getByTestId('btn-menu-tool-protractor').click();
    await page.getByTestId('protractor-measurement').waitFor({ state: 'visible' });
    const circles = page.getByTestId('ruler-toolbox-overlay').locator('circle');
    assert.equal(await circles.count(), 4, 'ring plus the three ordered protractor handles');
    await drag(circles.nth(2), right);
    await drag(circles.nth(1), leftBase);
    await drag(circles.nth(3), apex);
    const protractor = (await page.getByTestId('protractor-measurement').textContent())?.trim() || '';
    entry.protractor = { reading: protractor, rays: 'incline right end to lower-left base and upper-left apex' };
    near(Number(protractor.match(/([0-9.]+)°/)?.[1]), 37, 0.11, 'teacher protractor gives true incline/floor angle');
    await recordPhoto(page, entry, 'wedge-protractor-37.png');
    assert.deepEqual(await stateNow(canvas), initial, 'protractor is not a physics input');

    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-export-studio').click();
    const preview = page.getByTestId('svg-preview-box').locator('svg');
    await preview.waitFor({ state: 'visible' });
    const facts = await preview.evaluate(svgFacts);
    entry.svgPreview = facts;
    assert.equal(facts.viewBox, '0 0 900 560');
    assert.equal(facts.title, '关联速度 · 真实几何与速度分解');
    for (const label of ['斜面 A', '竖杆 B', '速度空间 · 同帧统一比例', '斜面材料点法向投影', '竖杆接触点法向投影', 'vA', 'vB', 'vₙ', 'vₜ']) {
      assert.ok(facts.labels.includes(label), 'actual print preview missing ' + label);
    }
    assert.equal(facts.labels.filter((label) => label === 'vₙ=1.20 m/s').length, 2);
    assert.ok(!facts.labels.some((text) => /张力|合力|固定滑轮|^v∥|^v⊥/.test(text)), 'wedge print must not use rope axes or invented forces');
    assert.equal(facts.centers.length, 1);
    assert.equal(facts.wedgeOutline?.length, 3);
    const same = (a, b) => a[0] === b[0] && a[1] === b[1];
    const [base, top, tip] = facts.wedgeOutline, [b] = facts.centers;
    assert.equal(base[0], top[0], 'printed wedge left edge is vertical');
    assert.equal(base[1], tip[1], 'printed wedge base is horizontal');
    near(Math.atan2(tip[1] - top[1], tip[0] - top[0]), rad(37), 2e-5, 'printed incline angle');
    const expectedY = top[1] + (tip[1] - top[1]) * (b[0] - top[0]) / (tip[0] - top[0]);
    near(b[1], expectedY, 0.002, 'printed rod center lies on actual inclined surface');
    assert.ok(facts.allLines.some((l) => !l.marker && !l.dash && same(l.points.slice(0, 2), b) && l.points[2] === b[0] && l.points[3] < b[1]), 'printed rod starts at contact and extends vertically');
    const va = facts.allLines.find((l) => l.marker && same(l.points.slice(0, 2), base));
    const vb = facts.allLines.find((l) => l.marker && same(l.points.slice(0, 2), b));
    assert.ok(va && va.points[2] > base[0] && va.points[3] === base[1], 'printed wedge representative velocity points right');
    assert.ok(vb && vb.points[2] === b[0] && vb.points[3] < b[1], 'printed rod velocity at the contact points up');
    near((b[1] - vb.points[3]) / (va.points[2] - base[0]), Math.tan(rad(37)), 5e-5, 'printed wedge/rod velocity scale ratio');
    await recordPhoto(page, entry, 'wedge-export-studio.png');
    const previewBytes = await preview.screenshot({ path: path.join(OUT, 'wedge-svg-preview.png'), timeout: 10000 });
    entry.photos['wedge-svg-preview.png'] = sha256(previewBytes);

    const downloaded = page.waitForEvent('download');
    await page.getByTestId('btn-download-svg').click();
    const download = await downloaded;
    assert.equal(download.suggestedFilename(), MODEL + '-diagram.svg');
    const savePath = path.join(OUT, 'wedge-user-export.svg');
    await download.saveAs(savePath);
    const bytes = fs.readFileSync(savePath);
    const downloadText = bytes.toString('utf8');
    assert.ok(downloadText.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    const matching = await preview.evaluate((svg, source) => {
      const saved = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement;
      const take = (root) => [...root.querySelectorAll('line,circle,polygon,text')].map((node) => ({
        name: node.localName, attributes: [...node.attributes].map((a) => [a.name, a.value]).sort(), content: node.textContent
      }));
      return saved.localName === 'svg' && JSON.stringify(take(svg)) === JSON.stringify(take(saved));
    }, downloadText);
    assert.equal(matching, true, 'native SVG matches current preview');
    entry.download = { bytes: bytes.length, sha256: sha256(bytes), matchesPreview: matching, filename: download.suggestedFilename() };
    assert.deepEqual(await stateNow(canvas), initial, 'the export UI must not change physics');
  });

  await browserCase('parameter-geometry-layer', 720, async (page, entry) => {
    const canvas = await openPagesWedge(page);
    const drive = page.getByTestId('param-slider-driveSpeed');
    assert.equal(await drive.inputValue(), '2');
    await drive.focus();
    await drive.press('ArrowRight');
    await waitState(page, 'simulation-canvas', { speed: 2.5, angle: 37 });
    assert.equal(await drive.inputValue(), '2.5');
    independentWedge(await stateNow(canvas), 0, 2.5);
    entry.drive = { before: 2, after: 2.5, action: 'ArrowRight', state: await stateNow(canvas) };

    const beforeDrag = await stateNow(canvas);
    const { map, box } = await screenMap(canvas);
    const start = map(beforeDrag.xA, 2 * Math.tan(rad(37)));
    const targetAngle = 32, targetWorldY = 2 * Math.tan(rad(targetAngle));
    const target = map(beforeDrag.xA, targetWorldY);
    for (const point of [start, target]) assert.ok(point.x > box.x && point.x < box.x + box.width && point.y > box.y && point.y < box.y + box.height);
    await page.mouse.move(start.x, start.y);
    await waitPaint(page);
    await recordPhoto(page, entry, 'wedge-apex-handle-hover.png');
    await page.mouse.down();
    await page.mouse.move(target.x, target.y, { steps: 7 });
    await page.mouse.up();
    await waitState(page, 'simulation-canvas', { speed: 2.5, angle: targetAngle });
    assert.equal(await page.getByTestId('param-slider-initialAngleDeg').inputValue(), String(targetAngle));
    independentWedge(await stateNow(canvas), 0, 2.5, targetAngle);
    entry.angle = { before: 37, after: targetAngle, start, target, targetWorldY, state: await stateNow(canvas) };
    await page.mouse.move(box.x + box.width - 4, box.y + box.height - 4);
    await waitPaint(page);
    await recordPhoto(page, entry, 'wedge-after-apex-drag.png');

    // The prior native matrix already exercised decomposition off/on. Check
    // only the independent geometry toggle and exact backing-raster restore.
    const panel = page.getByTestId('right-control-panel');
    await panel.locator('summary').filter({ hasText: '更多参数与图层' }).click();
    const geom = panel.locator('label').filter({ hasText: '真实约束几何' }).locator('input[type="checkbox"]');
    assert.equal(await geom.isChecked(), true);
    await waitPaint(page);
    const physical = await stateNow(canvas), before = await raster(canvas);
    await geom.uncheck();
    await waitPaint(page);
    const off = await raster(canvas);
    assert.notEqual(off, before);
    await recordPhoto(page, entry, 'wedge-geometry-off.png');
    await geom.check();
    await waitPaint(page);
    const restored = await raster(canvas);
    assert.equal(restored, before);
    assert.deepEqual(await stateNow(canvas), physical);
    entry.rawCanvasGeometryLayerDigests = { before: sha256(before), geometryOff: sha256(off), restored: sha256(restored) };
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
    await waitState(page, 'sf-canvas', { angle: 37 });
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
    independentWedge(entry.initial, 0, 2);
    const drive = page.getByTestId('sf-param-driveSpeed');
    await drive.waitFor({ state: 'visible' });
    const input = await drive.evaluate((node) => ({ min: node.min, max: node.max, step: node.step, value: node.value, disabled: node.disabled }));
    assert.deepEqual(input, { min: '0', max: '5', step: '0.5', value: '2', disabled: false });
    await waitPaint(page);
    const rawBefore = await raster(canvas);
    assert.ok(rawBefore.length > 1000, 'offline native Canvas contains a backing raster');
    await recordPhoto(page, entry, 'wedge-singlefile-initial.png');
    await page.getByRole('button', { name: '单步', exact: true }).click();
    await waitState(page, 'sf-canvas', { time: 1 / 60 });
    const clock = page.getByTestId('sf-summary-clock');
    await page.waitForFunction(() => Math.abs(Number(document.querySelector('[data-testid="sf-summary-clock"]')?.dataset.sampleTime) - 1 / 60) < 1e-9);
    const steppedClock = Number(await clock.getAttribute('data-sample-time'));
    const stepped = await stateNow(canvas);
    independentWedge(stepped, 1 / 60, 2);
    const rawAfter = await raster(canvas);
    assert.notEqual(rawAfter, rawBefore);
    await recordPhoto(page, entry, 'wedge-singlefile-step.png');
    await waitPaint(page);
    assert.deepEqual(await stateNow(canvas), stepped, 'paused offline state is held');
    await drive.focus();
    assert.equal(await drive.evaluate((node) => document.activeElement === node), true);
    await drive.press('ArrowRight');
    await waitState(page, 'sf-canvas', { speed: 2.5, angle: 37 });
    assert.equal(await drive.inputValue(), '2.5');
    assert.equal(Number(await clock.getAttribute('data-sample-time')), 0);
    const reset = await stateNow(canvas);
    independentWedge(reset, 0, 2.5);
    entry.controls = { input, key: 'ArrowRight', sliderAfter: 2.5, steppedClock, stepped, reset, initialRasterSha256: sha256(rawBefore), steppedRasterSha256: sha256(rawAfter) };
    await recordPhoto(page, entry, 'wedge-singlefile-parameter.png');
  }, true);

  const failed = Object.entries(report.cases).filter(([, value]) => value.status !== 'PASS_AUTOMATION_ONLY');
  if (failed.length) {
    report.status = 'FAILED_PARTIAL_RETAINED_NOT_STRICT';
    throw Error(failed.map(([name, row]) => name + ': ' + row.failure).join('\n'));
  }
  report.status = 'M03_WEDGE_LOCAL_GAPS_AUTOMATION_PASS_NOT_STRICT';
} catch (error) {
  report.failure = String(error?.stack || error);
  throw error;
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
