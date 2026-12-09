import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts/dot-direct-e03-pendulum-presentation-r584');
const EXPORTS = path.join(OUT, 'singlefile');
const MODEL = 'em-ac-field-oscilloscope';
const MODE = 'equivalent-gravity';
const VIEWPORTS = [
  { width: 1280, height: 720, name: '1280x720' },
  { width: 1920, height: 1080, name: '1920x1080' },
  { width: 3840, height: 2160, name: '3840x2160' }
];
const PRESETS = [
  { id: 'equivalent-gravity-tilted', length: 1.2, angleDeg: -10, fieldX: 9.8, fieldY: 0 },
  { id: 'equivalent-gravity-zero', length: 1.2, angleDeg: 35, fieldX: 0, fieldY: 9.8 },
  { id: 'equivalent-rod-compression', length: 1.2, angleDeg: 0, fieldX: 0, fieldY: 12 }
];
const SOURCE_PINS = {
  'simulations/em-ac-field-oscilloscope/plugin.ts': '9ff419a6669e19f75ec71fcb6eb5e47d49fd5a93',
  'simulations/em-ac-field-oscilloscope/engine.ts': '5265987e9a0f1d51e138502e885f01e991d407d0',
  'simulations/em-ac-field-oscilloscope/presets.ts': 'b1fe169f3fc8e9373c69798a60bc2773f11f9f86',
  'packages/sim-sdk/src/controlHandles.ts': '27fb029fe8df212b028ec4f9c239353bfa63d46b',
  'apps/web/src/components/SimulationStage.tsx': '43c34a5b73562a10deafb287bf4f6117ae073691',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '77b153b8dd84af460af783a91ccbc023b0ebc46a',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const report = {
  status: 'RUNNING',
  sourceCommit: null,
  baseCommit: '8d04683d838e7a89cae777d403f14bfd81ad9289',
  createdAt: new Date().toISOString(),
  scope: 'Only 16 unverified cases from R576; preserve 11 already-passed exact rows. Presentation/reachability only for the three benign equivalent-gravity classroom pendulum presets: equivalent-gravity-tilted, equivalent-gravity-zero, equivalent-rod-compression. Web workbench Stage + real app fullscreen and disconnected file:// Stage at 1280x720, 1920x1080, 3840x2160. No physics replay, parameter edit, CRT/beam, apparatus, or other presets.',
  claimBoundary: 'This is a scoped view/handle-owner/readability candidate only, not E03 physics or full-model acceptance.',
  hosts: ['web-workbench', 'web-app-fullscreen', 'disconnected-file'],
  viewports: VIEWPORTS,
  presets: PRESETS,
  sourcePins: {},
  exports: {},
  cases: {},
  screenshots: [],
  externalRequests: [],
  failedResponses: [],
  pageErrors: [],
  consoleErrors: [],
  failures: []
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function near(actual, expected, label, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function radians(deg) { return deg * Math.PI / 180; }
function expectedBob(length, angleDeg) {
  const a = radians(angleDeg);
  return { x: length * Math.sin(a), y: -length * Math.cos(a) };
}
function expectedLabel(preset) {
  return 'L=' + preset.length.toFixed(1) + ' m · θ=' + preset.angleDeg.toFixed(0) + '°';
}
function pinSources() {
  for (const [file, expected] of Object.entries(SOURCE_PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed source dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function canvasId(host) { return host === 'file' ? 'sf-canvas' : 'simulation-canvas'; }
function frameId(host) { return canvasId(host); }
function worldToPage(view, rect, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  const point = {
    x: rect.x + (0.45 * view.width + view.offsetX + world.x * ppm) * rect.width / view.width,
    y: rect.y + (0.50 * view.height + view.offsetY - world.y * ppm) * rect.height / view.height
  };
  assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y), 'real camera maps the authored bob to finite page coordinates');
  return point;
}
function validateFrame(frame, preset, label) {
  assert.ok(frame, label + ' exposes the actual rendered E03 frame');
  assert.equal(frame.mode, MODE, label + ' is the safe equivalent-gravity teaching mode');
  assert.equal(frame.t, 0, label + ' remains on the authored initial state');
  const point = expectedBob(preset.length, preset.angleDeg);
  near(frame.eqX, point.x, label + ' rendered bob x matches the authored geometry', 1e-8);
  near(frame.eqY, point.y, label + ' rendered bob y matches the authored geometry', 1e-8);
  near(frame.eqFieldAccelX, preset.fieldX, label + ' unchanged authored horizontal field', 1e-8);
  near(frame.eqFieldAccelY, preset.fieldY, label + ' unchanged authored vertical field', 1e-8);
  near(frame.eqOmega, 0, label + ' no simulated motion', 1e-12);
  return point;
}
async function readFrame(page, host) {
  return page.getByTestId(frameId(host)).evaluate(el => JSON.parse(el.dataset.acRendered || 'null'));
}
async function readView(page, host) {
  return page.getByTestId(frameId(host)).evaluate(el => JSON.parse(el.dataset.acView || 'null'));
}
async function capture(page, name) {
  const bytes = await page.screenshot({ path: path.join(OUT, name + '.png'), animations: 'disabled' });
  report.screenshots.push({ file: name + '.png', bytes: bytes.length, sha256: sha256(bytes) });
}
async function exportFixture(file, presetId) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', presetId, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('approved exact source standalone export failed for ' + presetId + ': ' +
      String(result.stderr || result.stdout || result.error || 'unknown').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  assert.ok(bytes.length > 0 && bytes.length < 2_500_000,
    'standalone export is nonempty and below the existing raw-size gate: ' + bytes.length);
  return { file: path.relative(ROOT, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function installObservers(page, host, site) {
  const id = canvasId(host);
  await page.addInitScript(testId => {
    window.__pfE03Presentation = { text: [], pointers: [] };
    const canvasText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
      const result = maxWidth === undefined
        ? canvasText.call(this, text, x, y)
        : canvasText.call(this, text, x, y, maxWidth);
      const canvas = this.canvas;
      if (canvas instanceof HTMLCanvasElement && canvas.dataset.testid === testId && String(text).trim()) {
        const m = this.measureText(String(text));
        const tr = this.getTransform();
        const box = canvas.getBoundingClientRect();
        const sx = canvas.width ? box.width / canvas.width : 0;
        const sy = canvas.height ? box.height / canvas.height : 0;
        const local = [
          { x: x - m.actualBoundingBoxLeft, y: y - m.actualBoundingBoxAscent },
          { x: x + m.actualBoundingBoxRight, y: y - m.actualBoundingBoxAscent },
          { x: x - m.actualBoundingBoxLeft, y: y + m.actualBoundingBoxDescent },
          { x: x + m.actualBoundingBoxRight, y: y + m.actualBoundingBoxDescent }
        ];
        const screen = local.map(p => ({
          x: box.left + (tr.a * p.x + tr.c * p.y + tr.e) * sx,
          y: box.top + (tr.b * p.x + tr.d * p.y + tr.f) * sy
        }));
        const numeric = /([0-9]+(?:\.[0-9]+)?)px/.exec(this.font);
        const fontSize = numeric ? Number(numeric[1]) : null;
        const cssScaleX = Math.hypot(tr.a, tr.b) * sx;
        const cssScaleY = Math.hypot(tr.c, tr.d) * sy;
        const bounds = {
          left: Math.min(...screen.map(p => p.x)), right: Math.max(...screen.map(p => p.x)),
          top: Math.min(...screen.map(p => p.y)), bottom: Math.max(...screen.map(p => p.y))
        };
        window.__pfE03Presentation.text.push({
          testid: testId, text: String(text), font: this.font, fontSizeLocalPx: fontSize,
          fontSizeCssPx: fontSize === null ? null : fontSize * Math.sqrt(Math.max(0, cssScaleX * cssScaleY)),
          widthCssPx: m.width * cssScaleX, inkWidthCssPx: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) * cssScaleX,
          inkHeightCssPx: (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * cssScaleY,
          bounds, x, y, textAlign: this.textAlign, textBaseline: this.textBaseline
        });
      }
      return result;
    };
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'gotpointercapture', 'lostpointercapture', 'pointercancel']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__pfE03Presentation.pointers.push({
          type: event.type, trusted: event.isTrusted, pointerType: event.pointerType, pointerId: event.pointerId,
          testid: target ? target.getAttribute('data-testid') : null, x: event.clientX, y: event.clientY
        });
      }, true);
    }
  }, id);
  if (host === 'web') {
    await page.route('**/*', route => {
      const url = route.request().url();
      if (/^https?:/i.test(url) && site && !url.startsWith(site.origin + '/')) return route.abort();
      return route.continue();
    });
  }
  page.on('pageerror', error => report.pageErrors.push(host + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.consoleErrors.push(host + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (host === 'file' || !site || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(host + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(host + ': ' + response.status() + ' ' + response.url());
  });
}
async function openWeb(browser, site, viewport, preset) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, locale: 'zh-CN', hasTouch: false, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await installObservers(page, 'web', site);
  try {
    await page.goto(site.origin + '/PhysForge/?model=' + MODEL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    await page.getByTestId('preset-select').selectOption(preset.id);
    await page.waitForFunction(({ testid, mode }) => {
      const canvas = document.querySelector('[data-testid="' + testid + '"]');
      const frame = JSON.parse(canvas?.dataset.acRendered || 'null');
      return frame && frame.mode === mode && frame.t === 0;
    }, { testid: 'simulation-canvas', mode: MODE });
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function openFile(browser, viewport, htmlFile, preset) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1, locale: 'zh-CN', hasTouch: false, offline: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await installObservers(page, 'file', null);
  try {
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
    await page.locator('[data-preset-id="' + preset.id + '"]').click();
    await page.waitForFunction(({ testid, mode }) => {
      const canvas = document.querySelector('[data-testid="' + testid + '"]');
      const frame = JSON.parse(canvas?.dataset.acRendered || 'null');
      return frame && frame.mode === mode && frame.t === 0;
    }, { testid: 'sf-canvas', mode: MODE });
    return { context, page };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function inspectPresentation(page, host, viewport, preset, kind, caseName) {
  const id = canvasId(host);
  const canvas = page.getByTestId(id);
  const frameBefore = await readFrame(page, host);
  const point = validateFrame(frameBefore, preset, caseName + ' before hover');
  const view = await readView(page, host);
  const box = await canvas.boundingBox();
  assert.ok(view && box && [view.width, view.height, view.scale, view.offsetX, view.offsetY].every(Number.isFinite),
    caseName + ' has a real finite camera and canvas rectangle');
  // Raw CSS canvas perimeter includes the app's 1px border in some
  // viewports. Enforce exact visible content, not its padded element box.
  const visible={left:Math.max(0,box.x),top:Math.max(0,box.y),
    right:Math.min(viewport.width,box.x+box.width),bottom:Math.min(viewport.height,box.y+box.height)};
  assert.ok(visible.right-visible.left>=box.width-1.05 &&
    visible.bottom-visible.top>=box.height-1.05,caseName+' stage may lose only its measured perimeter: '+JSON.stringify({box,visible}));
  const client = worldToPage(view, box, point);
  assert.ok(client.x >= visible.left+2 && client.x <= visible.right-2 &&
    client.y >= visible.top+2 && client.y <= visible.bottom-2,
    caseName + ' authored bob point remains within the visible Stage');
  const hit = await page.evaluate(({ x, y, testid }) => {
    const canvas = document.querySelector('[data-testid="' + testid + '"]');
    const top = document.elementFromPoint(x, y);
    return {
      exactCanvas: top === canvas,
      hitTag: top?.tagName || null,
      hitTestId: top?.closest('[data-testid]')?.getAttribute('data-testid') || null,
      inside: !!canvas && x >= canvas.getBoundingClientRect().left && x <= canvas.getBoundingClientRect().right &&
        y >= canvas.getBoundingClientRect().top && y <= canvas.getBoundingClientRect().bottom
    };
  }, { x: client.x, y: client.y, testid: id });
  assert.ok(hit.exactCanvas && hit.inside,
    caseName + ' true bob location is directly reachable on its native canvas: ' + JSON.stringify(hit));

  const expected = expectedLabel(preset);
  await page.evaluate(() => { if (window.__pfE03Presentation) { window.__pfE03Presentation.text = []; } });
  await page.mouse.move(client.x, client.y);
  await page.waitForFunction(({ testid, text }) => {
    const canvas = document.querySelector('[data-testid="' + testid + '"]');
    return canvas?.style.cursor === 'pointer' &&
      window.__pfE03Presentation?.text?.some(item => item.testid === testid && item.text === text);
  }, { testid: id, text: expected });
  await page.waitForTimeout(40);
  const hover = await page.evaluate(({ testid, x, y }) => {
    const canvas = document.querySelector('[data-testid="' + testid + '"]');
    const paint = window.__pfE03Presentation || { text: [], pointers: [] };
    return { cursor: canvas?.style.cursor, text: paint.text, pointers: paint.pointers,
      hoveredPoint: { x, y } };
  }, { testid: id, x: client.x, y: client.y });
  const label = [...hover.text].reverse().find(item => item.testid === id && item.text === expected);
  assert.ok(label, caseName + ' actual Canvas text paint contains the exact hovered eq-bob label');
  assert.ok(label.bounds && [label.bounds.left, label.bounds.right, label.bounds.top, label.bounds.bottom].every(Number.isFinite),
    caseName + ' exact painted label has measurable screen-space bounds');
  assert.ok(label.fontSizeCssPx >= 10 && label.inkWidthCssPx >= 20 && label.inkHeightCssPx >= 8,
    caseName + ' painted label meets a readable on-screen text size: ' + JSON.stringify(label));
  assert.ok(label.bounds.left>=visible.left+2 && label.bounds.right<=visible.right-2 &&
    label.bounds.top>=visible.top+2 && label.bounds.bottom<=visible.bottom-2,
    caseName+' actual label has at least 2 CSS pixels inside the visible Stage: '+JSON.stringify({ink:label.bounds,visible}));
  const samplePoints = [
    { x: (label.bounds.left + label.bounds.right) / 2, y: (label.bounds.top + label.bounds.bottom) / 2 },
    { x: label.bounds.left + 1, y: label.bounds.top + 1 },
    { x: label.bounds.right - 1, y: label.bounds.bottom - 1 }
  ];
  const obstruction = await page.evaluate(({ testid, points }) => {
    const canvas = document.querySelector('[data-testid="' + testid + '"]');
    return points.map(p => {
      const top = document.elementFromPoint(p.x, p.y);
      return { x: p.x, y: p.y, exactCanvas: top === canvas, topTag: top?.tagName || null,
        topTestId: top?.closest('[data-testid]')?.getAttribute('data-testid') || null };
    });
  }, { testid: id, points: samplePoints });
  assert.ok(obstruction.every(p => p.exactCanvas),
    caseName + ' actual painted label has no DOM overlay obstruction: ' + JSON.stringify(obstruction));
  const nativeTrail = hover.pointers.filter(e => e.trusted && e.type === 'pointermove' && e.testid === id);
  assert.ok(nativeTrail.some(e => Math.hypot(e.x - client.x, e.y - client.y) <= 1),
    caseName + ' genuine trusted browser hover reached the exact native canvas coordinate');
  const frameAfter = await readFrame(page, host);
  validateFrame(frameAfter, preset, caseName + ' after hover');
  near(frameAfter.t, frameBefore.t, caseName + ' hover did not advance simulation time', 0);
  near(frameAfter.eqX, frameBefore.eqX, caseName + ' hover did not change bob x', 1e-12);
  near(frameAfter.eqY, frameBefore.eqY, caseName + ' hover did not change bob y', 1e-12);
  near(frameAfter.eqFieldAccelX, frameBefore.eqFieldAccelX, caseName + ' hover did not mutate field parameters', 1e-12);
  near(frameAfter.eqFieldAccelY, frameBefore.eqFieldAccelY, caseName + ' hover did not mutate field parameters', 1e-12);
  const allText = hover.text.filter(item => item.testid === id && item.text !== expected && item.bounds);
  const intersections = allText.filter(item =>
    Math.min(item.bounds.right, label.bounds.right) - Math.max(item.bounds.left, label.bounds.left) > 1 &&
    Math.min(item.bounds.bottom, label.bounds.bottom) - Math.max(item.bounds.top, label.bounds.top) > 1
  ).map(item => ({ text: item.text, bounds: item.bounds }));
  assert.deepEqual(intersections, [], caseName + ' hovered input label does not overlap another painted text label');
  report.cases[caseName] = {
    status: 'PASS_SCOPED_VIEW',
    host, viewport, preset: preset.id, kind,
    initialFrame: frameBefore, unchangedFrameAfterHover: frameAfter,
    camera: view, canvas: box, visibleContentProof:visible, bobWorld: point, bobClient: client, actualTopElementAtBob: hit,
    inputOwner: { nativeCanvasCursor: hover.cursor, paintedLabel: label, trustedPointerMove: nativeTrail },
    labelObstructionSamples: obstruction, otherTextOverlaps: intersections,
    visibleBounds: { viewportWidth: viewport.width, viewportHeight: viewport.height },
    screenshot: caseName + '.png'
  };
  await capture(page, caseName);
}
async function executeCase(name, work) {
  try { await work(); }
  catch (error) {
    report.failures.push({ case: name, error: String(error.stack || error) });
    report.cases[name] = { status: 'HOLD', error: String(error.stack || error) };
  }
}
async function runWebCase(browser, site, viewport, preset) {
  const name = 'web-' + viewport.name + '-' + preset.id;
  const opened = await openWeb(browser, site, viewport, preset);
  try {
    if(viewport.width!==1920)await executeCase(name + '-stage', async () => {
      await inspectPresentation(opened.page, 'web', viewport, preset, 'workbench-stage', name + '-stage');
    });
    await executeCase(name + '-fullscreen', async () => {
      await opened.page.getByTestId('btn-fullscreen-speech').click();
      await opened.page.getByTestId('fullscreen-title').waitFor({ state: 'visible' });
      await opened.page.getByTestId('fullscreen-controls').waitFor({ state: 'visible' });
      const title = (await opened.page.getByTestId('fullscreen-title').innerText()).trim();
      assert.ok(title.length > 0, 'actual fullscreen presentation title is readable');
      const exit = opened.page.getByTestId('btn-exit-fullscreen-speech');
      await exit.waitFor({ state: 'visible' });
      await inspectPresentation(opened.page, 'web', viewport, preset, 'app-fullscreen', name + '-fullscreen');
    });
  } finally {
    await opened.context.close();
  }
}
async function runFileCase(browser, viewport, htmlFile, preset) {
  const name = 'file-' + viewport.name + '-' + preset.id;
  const opened = await openFile(browser, viewport, htmlFile, preset);
  try {
    await executeCase(name, async () => {
      await inspectPresentation(opened.page, 'file', viewport, preset, 'disconnected-file-stage', name);
    });
  } finally {
    await opened.context.close();
  }
}
async function main() {
  report.checkpoint = 'R566 read-only source pin; this script does not run Actions or edit application/product files.';
  assert.ok(fs.existsSync(path.join(ROOT, 'apps/web/dist/index.html')),
    'approved public Web dist is required; this audit never dispatches a build or Actions');
  pinSources();
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(EXPORTS, { recursive: true });
  for (const preset of PRESETS.filter(p=>p.id==='equivalent-gravity-tilted')) {
    const file = path.join(EXPORTS, preset.id + '.html');
    report.exports[preset.id] = await exportFixture(file, preset.id);
  }
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const viewport of VIEWPORTS) {
      for (const preset of PRESETS) {
        await executeCase('web-wrapper-' + viewport.name + '-' + preset.id,
          () => runWebCase(browser, site, viewport, preset));
        if(viewport.width===1280&&preset.id==='equivalent-gravity-tilted')await executeCase('file-wrapper-' + viewport.name + '-' + preset.id,
          () => runFileCase(browser, viewport, path.join(EXPORTS, preset.id + '.html'), preset));
      }
    }
    const expectedCases = 16;
    const passed = Object.values(report.cases).filter(c => c.status === 'PASS_SCOPED_VIEW').length;
    report.summary = { expectedViewCases: expectedCases, passedViewCases: passed, failures: report.failures.length,
      hostViewSplit: { webWorkbenchAndFullscreen: 15, disconnectedFile: 1 } };
    if (report.pageErrors.length || report.consoleErrors.length || report.externalRequests.length || report.failedResponses.length) {
      report.failures.push({ case: 'global-browser-health', error: JSON.stringify({
        pageErrors: report.pageErrors, consoleErrors: report.consoleErrors,
        externalRequests: report.externalRequests, failedResponses: report.failedResponses
      }) });
    }
    report.status = report.failures.length === 0 && passed === expectedCases
      ? 'PASS_SCOPED_PRESENTATION_ONLY' : 'HOLD';
    report.reviewNotes = report.status === 'PASS_SCOPED_PRESENTATION_ONLY'
      ? 'Only Stage/fullscreen/file reachability, actual eq-bob hover ownership, initial geometry/time lock, and measured tooltip readability passed. No physics replay or E03 full acceptance is claimed.'
      : 'At least one exact viewport/host/input/readability gate failed or browser health was not clean. Preserve each passing case, fix only proven local defect, and do not promote to full acceptance.';
    if (report.status !== 'PASS_SCOPED_PRESENTATION_ONLY') process.exitCode = 1;
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    await new Promise((resolve, reject) => site.server.close(error => error ? reject(error) : resolve()));
  }
}
main().catch(error => {
  report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
