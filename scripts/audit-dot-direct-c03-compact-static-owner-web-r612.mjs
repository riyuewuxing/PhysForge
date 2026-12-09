import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'apps/web/dist');
const OUT = path.join(ROOT, 'artifacts/dot-direct-c03-compact-static-owner-web-r612');
const EXPORTS = path.join(OUT, 'singlefile');
const MODEL = 'comp-relativity-quantum-tunneling';
const PRESET = 'minkowski-lorentz-twins';
const SAFE = { mode: 'minkowski-relativity', lorentzBeta: 0.6, eventX: 3, eventCt: 5 };
const VIEWPORT = { width: 390, height: 844 };
const CONTROL_ID = 'direct-scalar-minkowski-boost-speed';
const CANVAS_IDS = { web: 'simulation-canvas', file: 'sf-canvas' };
const PINS = {
  'simulations/comp-relativity-quantum-tunneling/plugin.ts': '734bab0d613524a3940412933e70841c79c203c0',
  'simulations/comp-relativity-quantum-tunneling/presets.ts': '4a79915b641ebfda776f15d72b053c598978e247',
  'simulations/comp-relativity-quantum-tunneling/geometry.ts': 'f03629853373fce11ee15f174727d898da864c24',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/web/src/store/useClassroomStore.ts': '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx': 'b40263d01934b2bb817f322bb8284c83c569ff0f',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '1491b3c5ae0c6b81035507f8af222eb009866602',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const report = {
  schema: 'physforge.dot-direct.c03-minkowski-compact-owner.v1',
  status: 'RUNNING',
  baseCommit: 'd357d4c7760967558832ad11709ac0c88f157086',
  sourceCommit: null,
  createdAt: new Date().toISOString(),
  scope: 'Read-only compact owner/presentation witness for the exact authored Minkowski preset only; no time advance, event edit, mode switch, physics recalculation, TDSE/quantum mode, or clock-trajectory inspection.',
  model: MODEL,
  preset: PRESET,
  mode: SAFE.mode,
  viewport: host==='web'?{width:1440,height:900}:VIEWPORT,
  sourcePins: {},
  export: null,
  cases: {},
  screenshots: [],
  errors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  failures: [],
  actions: { presetChanges: 0, directEdits: 0, play: 0, step: 0, reset: 0, modeChanges: 0 }
};

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed C03 compact-owner dependency ' + file + ': ' + actual);
    report.sourcePins[file] = actual;
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual);
}
function safeFrameValue(value) {
  if (!value || value.mode !== SAFE.mode || !value.params || value.params.mode !== SAFE.mode) return null;
  // Deliberately project only the allowed static inputs. Do not inspect rendered
  // Lorentz outputs, analytic worldlines, clock paths, or quantum fields.
  const p = value.params;
  return {
    t: value.t,
    mode: value.mode,
    params: {
      mode: p.mode,
      lorentzBeta: p.lorentzBeta,
      eventX: p.eventX,
      eventCt: p.eventCt
    }
  };
}
function parseViewportValue(value) {
  if (!value) return null;
  return {
    width: value.width, height: value.height, scale: value.scale,
    offsetX: value.offsetX, offsetY: value.offsetY
  };
}
async function exportSafeFile(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', MODEL,
    '--preset', PRESET,
    '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('exact static Minkowski single-file export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown export failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(ROOT, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function capture(page, key) {
  const file = key + '.png';
  const bytes = await page.screenshot({
    path: path.join(OUT, file), animations: 'disabled', fullPage: false
  });
  report.screenshots.push({ file, bytes: bytes.length, sha256: sha256(bytes) });
}
async function runCompactCase(browser, site, html, host) {
  const offline = host === 'file';
  const key = host + '-390x844';
  const canvasId = CANVAS_IDS[host];
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN', hasTouch: true,
    serviceWorkers: 'block', offline
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => report.errors.push(key + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.consoleErrors.push(key + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(key + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(key + ': ' + response.status() + ' ' + response.url());
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && (offline || !url.startsWith(site.origin + '/'))
      ? route.abort() : route.continue();
  });

  try {
    if (offline) {
      await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
      const activePreset = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + PRESET + '"]');
      assert.equal(await activePreset.getAttribute('aria-pressed'), 'true',
        key + ': exporter must initialize the sole allowlisted preset directly without selecting another row');
    } else {
      // The route applies the exact safe preset; this audit never changes a preset in-page.
      await page.goto(site.origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET,
        { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
      assert.equal(await page.getByTestId('preset-select').inputValue(), PRESET,
        key + ': Web route must initialize the sole allowlisted preset directly');
      await page.setViewportSize(VIEWPORT);
      const close=page.getByTestId('btn-close-parameter-panel');
      if(await close.isVisible())await close.click();
      await close.waitFor({state:'hidden'});
    }

    const canvas = page.getByTestId(canvasId);
    await page.waitForFunction(({ id, mode, beta, eventX, eventCt }) => {
      const node = document.querySelector('[data-testid="' + id + '"]');
      try {
        const value = JSON.parse(node?.dataset.relativityQuantumRendered || 'null');
        const p = value?.params;
        return value && value.mode === mode && value.t === 0 &&
          p?.mode === mode && p.lorentzBeta === beta && p.eventX === eventX && p.eventCt === eventCt;
      } catch { return false; }
    }, { id: canvasId, mode: SAFE.mode, beta: SAFE.lorentzBeta,
      eventX: SAFE.eventX, eventCt: SAFE.eventCt });

    const readSafeFrame = async () => safeFrameValue(
      await canvas.evaluate(el => JSON.parse(el.dataset.relativityQuantumRendered || 'null'))
    );
    const frame = await readSafeFrame();
    assert.deepEqual(frame, {
      t: 0, mode: SAFE.mode,
      params: { mode: SAFE.mode, lorentzBeta: SAFE.lorentzBeta, eventX: SAFE.eventX, eventCt: SAFE.eventCt }
    }, key + ': only authored static Minkowski initial inputs are read');

    const camera = parseViewportValue(await canvas.evaluate(el =>
      JSON.parse(el.dataset.relativityQuantumViewport || 'null')
    ));
    assert.ok(camera && [camera.width, camera.height, camera.scale, camera.offsetX, camera.offsetY]
      .every(Number.isFinite) && camera.width > 0 && camera.height > 0 && camera.scale > 0,
      key + ': actual static Minkowski canvas viewport is finite');
    const canvasBox = await canvas.boundingBox();
    assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0 &&
      canvasBox.x >= 0 && canvasBox.y >= 0 &&
      canvasBox.x + canvasBox.width <= VIEWPORT.width + 1 &&
      canvasBox.y + canvasBox.height <= VIEWPORT.height + 1,
      key + ': actual drawing canvas remains within the compact viewport');

    const button = page.getByTestId(CONTROL_ID);
    await button.waitFor({ state: 'visible' });
    const buttonBox = await button.boundingBox();
    const buttonInfo = await button.evaluate(el => {
      const style = getComputedStyle(el);
      const group = el.closest('[data-scalar-group]');
      const rect = el.getBoundingClientRect();
      return {
        tag: el.tagName, text: (el.innerText || '').trim(),
        fontSizePx: parseFloat(style.fontSize), minHeightPx: parseFloat(style.minHeight),
        visibility: style.visibility, opacity: Number(style.opacity),
        pointerEvents: style.pointerEvents, ariaExpanded: el.getAttribute('aria-expanded'),
        groupId: group?.getAttribute('data-scalar-group') || null,
        groupHidden: group?.hidden ?? null,
        center: { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      };
    });
    assert.equal(buttonInfo.tag, 'BUTTON', key + ': model local control is a native button');
    assert.equal(buttonInfo.text, '参考系速度 β', key + ': only the safe model-local beta label is present');
    assert.equal(buttonInfo.groupId, 'minkowski-boost-speed', key + ': control belongs to the declared local scalar group');
    assert.equal(buttonInfo.groupHidden, false, key + ': required main-layer owner is actually visible');
    assert.equal(buttonInfo.ariaExpanded, 'false', key + ': control is observed without opening/editing it');
    assert.ok(buttonInfo.fontSizePx >= 12 && buttonInfo.minHeightPx >= 30 &&
      buttonInfo.visibility === 'visible' && buttonInfo.opacity > 0 &&
      buttonInfo.pointerEvents !== 'none',
      key + ': measured native control satisfies its pinned CSS contract');
    assert.ok(buttonBox && buttonBox.width > 0 && buttonBox.height >= 29.5 &&
      buttonBox.x >= 0 && buttonBox.y >= 0 &&
      buttonBox.x + buttonBox.width <= VIEWPORT.width + 1 &&
      buttonBox.y + buttonBox.height <= VIEWPORT.height + 1,
      key + ': complete native beta control fits the compact viewport');

    const hit = await page.evaluate(({ x, y, id }) => {
      const control = document.querySelector('[data-testid="' + id + '"]');
      const top = document.elementFromPoint(x, y);
      return {
        exactButtonOrChild: Boolean(control && (top === control || control.contains(top))),
        topTag: top?.tagName || null,
        topTestId: top?.closest('[data-testid]')?.getAttribute('data-testid') || null
      };
    }, { ...buttonInfo.center, id: CONTROL_ID });
    assert.ok(hit.exactButtonOrChild, key + ': real center point hits the local beta button, not an overlay');

    await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const beforeIdle = await readSafeFrame();
    await page.waitForTimeout(120);
    const afterIdle = await readSafeFrame();
    assert.deepEqual(beforeIdle, frame, key + ': initial state before idle wait remains exact');
    assert.deepEqual(afterIdle, frame, key + ': read-only idle compact presentation does not advance or mutate state');
    await capture(page, key);
    report.cases[key] = {
      status: 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_NATIVE_OWNER_ONLY',
      host, preset: PRESET, viewport: VIEWPORT, camera, canvasBox, frame,
      nativeControl: { ...buttonInfo, bounds: buttonBox }, hit,
      idleUnchanged: true, screenshot: key + '.png'
    };
  } catch (error) {
    report.failures.push({ case: key, error: String(error.stack || error) });
    report.cases[key] = { status: 'HOLD', host, preset: PRESET, viewport: VIEWPORT,
      error: String(error.stack || error) };
  } finally {
    await context.close();
  }
}
async function main() {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')),
    'approved existing Web dist is required; this audit does not build or start Actions');
  pinSources();
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(EXPORTS, { recursive: true });
  const html = path.join(EXPORTS, PRESET + '.html');
  report.export = await exportSafeFile(html);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    await runCompactCase(browser, site, html, 'web');
    // R610 verified exact disconnected compact case; do not repeat it.
    if (report.errors.length || report.consoleErrors.length ||
        report.externalRequests.length || report.failedResponses.length) {
      report.failures.push({ case: 'browser-health', error: JSON.stringify({
        errors: report.errors, consoleErrors: report.consoleErrors,
        externalRequests: report.externalRequests, failedResponses: report.failedResponses
      }) });
    }
    report.summary = {
      expected: 1,
      passed: Object.values(report.cases).filter(item =>
        item.status === 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_NATIVE_OWNER_ONLY').length,
      fullModelAcceptanceClaimed: false,
      reusedEvidence: {
        webReadOnlyOwnerR587: 'existing 1440x900 only; no event/β or analytic replay',
        fileReadOnlyOwnerR590: 'existing 1440x900 only; R594 handoff records the C03 static owner as paired',
        pairedStaticPhysicsRun: 48024875442
      }
    };
    report.status = report.failures.length === 0 && report.summary.passed === report.summary.expected
      ? 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_OWNER_ONLY' : 'HOLD';
    report.notes = report.status === 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_OWNER_ONLY'
      ? 'Compact Web/file native owner proof only. Reuses existing analytic/event/β and time-lock evidence; C03 whole model remains OPEN.'
      : 'Keep the exact Web/file compact HOLD; no physics, time, mode, or preset changes were attempted.';
    if (report.status !== 'PASS_SCOPED_C03_MINKOWSKI_COMPACT_OWNER_ONLY') process.exitCode = 1;
  } finally {
    await browser.close();
    await new Promise((resolve, reject) =>
      site.server.close(error => error ? reject(error) : resolve()));
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  }
}
main().catch(error => {
  report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error(error);
  process.exitCode = 1;
});
