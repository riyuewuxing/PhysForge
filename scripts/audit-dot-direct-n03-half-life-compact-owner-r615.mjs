import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const ROOT = process.cwd();
const DIST = path.join(ROOT, 'apps/web/dist');
const OUT = path.join(ROOT, 'artifacts/dot-direct-n03-half-life-compact-owner-r615');
const EXPORTS = path.join(OUT, 'singlefile');
const MODEL = 'modern-nuclear-recoil-decay';
const PRESET = 'half-life-mc-ensemble';
const STOCK = { mode: 'half-life-mc', nucleiCountN0: 1600, halfLifeS: 2, seed: 20261122 };
const VIEWPORTS = [
  { name: '390x844', width: 390, height: 844 }
];
const PINS = {
  'simulations/modern-nuclear-recoil-decay/plugin.ts': '9fa80c6c358dc9304baab94c10ac04a93013cace',
  'simulations/modern-nuclear-recoil-decay/engine.ts': '08917a60bf1ace721d61de427491256589dddf68',
  'simulations/modern-nuclear-recoil-decay/presets.ts': 'b09e78dbbe7af2805f768fe29de3cfd15732423f',
  'simulations/modern-nuclear-recoil-decay/portraitLayout.ts': '30bb28604a2a448abe95bc64d5da77627d6c4fef',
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
  schema: 'physforge.dot-direct.n03-half-life-compact-owner.v1',
  status: 'RUNNING',
  baseCommit: '8097fdc301cfd0105d1bfbe354a91656c1965fb4',
  sourceCommit: null,
  createdAt: new Date().toISOString(),
  scope: 'Read-only 390x844 portrait static owner/readability/hit audit for the already approved synthetic half-life classroom preset only. Existing 1280/1920/3840 Web/File evidence and timing/physics proof are reused, not repeated. No decay-chain, recoil/isotope, source/material, or apparatus mode is selected or exercised. No direct edit, Play, step, reset, or time advance.',
  mode: STOCK.mode,
  preset: PRESET,
  sourcePins: {},
  export: null,
  cases: {},
  screenshots: [],
  errors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  failures: [],
  actions: { presetChangesAfterLoad: 0, directEdits: 0, play: 0, step: 0, reset: 0 }
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed N03 half-life presentation dependency ' + file + ': ' + actual);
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
  if (!value || value.mode !== STOCK.mode) return null;
  const { mode, outerTime, t, nucleiCountN0, halfLifeS, seed, remainingCount,
    remainingFraction, expectedRemainingCount } = value;
  return { mode, outerTime, t, nucleiCountN0, halfLifeS, seed, remainingCount,
    remainingFraction, expectedRemainingCount };
}
function viewportPoint(canvasBox, view, world) {
  assert.ok(view && [view.width, view.height, view.scale, view.offsetX, view.offsetY].every(Number.isFinite),
    'finite actual N03 half-life framing is required');
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
async function exportSinglefile(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', MODEL,
    '--preset', PRESET,
    '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('safe half-life single-file export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown export failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(ROOT, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function capture(page, key) {
  const filename = key + '.png';
  const bytes = await page.screenshot({
    path: path.join(OUT, filename), animations: 'disabled', fullPage: false
  });
  report.screenshots.push({ file: filename, bytes: bytes.length, sha256: sha256(bytes) });
}
async function runCase(browser, site, html, viewport, host) {
  const key = host + '-' + viewport.name;
  const offline = host === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1, locale: 'zh-CN', hasTouch: true, isMobile: true,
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
    } else {
      // Initial preset is in the URL so no other N03 mode is loaded or selected.
      await page.goto(site.origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET,
        { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    }
    const deviceView = await page.evaluate(() => ({
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      visualWidth: window.visualViewport?.width ?? null,
      visualHeight: window.visualViewport?.height ?? null,
      devicePixelRatio: window.devicePixelRatio
    }));
    assert.equal(deviceView.innerWidth, viewport.width, key + ': actual portrait layout viewport width');
    assert.equal(deviceView.innerHeight, viewport.height, key + ': actual portrait layout viewport height');
    close(deviceView.visualWidth, viewport.width, 0.5, key + ': visual viewport width');
    close(deviceView.visualHeight, viewport.height, 0.5, key + ': visual viewport height');
    assert.equal(deviceView.devicePixelRatio, 1, key + ': captured CSS pixel geometry uses DPR 1');

    const canvas = page.getByTestId(canvasId);
    const readFrame = async () => safeFrameValue(
      await canvas.evaluate(el => JSON.parse(el.dataset.nuclearRendered || 'null'))
    );
    await page.waitForFunction(({ id, mode, N0, T, seed }) => {
      const node = document.querySelector('[data-testid="' + id + '"]');
      try {
        const r = JSON.parse(node?.dataset.nuclearRendered || 'null');
        return r && r.mode === mode && r.t === 0 && r.outerTime === 0 &&
          r.nucleiCountN0 === N0 && r.halfLifeS === T && r.seed === seed;
      } catch { return false; }
    }, { id: canvasId, mode: STOCK.mode, N0: STOCK.nucleiCountN0,
      T: STOCK.halfLifeS, seed: STOCK.seed });
    const initial = await canvas.evaluate(el => ({
      frame: JSON.parse(el.dataset.nuclearRendered || 'null'),
      view: JSON.parse(el.dataset.nuclearFraming || 'null'),
      rect: el.getBoundingClientRect().toJSON()
    }));
    const frame = safeFrameValue(initial.frame);
    assert.ok(frame, key + ': only the allowlisted half-life frame may be read');
    assert.equal(frame.mode, STOCK.mode);
    close(frame.t, 0, 1e-12, key + ' begins at t=0');
    close(frame.outerTime, 0, 1e-12, key + ' outer time remains t=0');
    assert.equal(frame.nucleiCountN0, STOCK.nucleiCountN0);
    close(frame.halfLifeS, STOCK.halfLifeS, 1e-12, key + ' authored half-life');
    assert.equal(frame.seed, STOCK.seed);
    assert.equal(frame.remainingCount, STOCK.nucleiCountN0);
    close(frame.expectedRemainingCount, STOCK.nucleiCountN0, 1e-9, key + ' expected count at t=0');
    close(frame.remainingFraction, 1, 1e-12, key + ' remaining fraction at t=0');

    const canvasBox = await canvas.boundingBox();
    assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0 &&
      canvasBox.x >= 0 && canvasBox.y >= 0 &&
      canvasBox.x + canvasBox.width <= viewport.width + 1 &&
      canvasBox.y + canvasBox.height <= viewport.height + 1,
      key + ': actual half-life canvas must be visible within the viewport: ' + JSON.stringify(canvasBox));
    const readoutId = offline ? 'sf-f05-readouts' : 'f05-readouts';
    const panel = page.getByTestId(readoutId);
    await panel.waitFor({ state: 'visible' });
    const panelInfo = await panel.evaluate(el => {
      const rect = el.getBoundingClientRect(), style = getComputedStyle(el);
      return { text: (el.innerText || '').trim(), x: rect.x, y: rect.y, width: rect.width,
        height: rect.height, fontSizePx: parseFloat(style.fontSize), clientWidth: el.clientWidth,
        scrollWidth: el.scrollWidth, clientHeight: el.clientHeight, scrollHeight: el.scrollHeight,
        sampleTimeText: el.getAttribute('data-sample-time'),
        sampleTime: Number(el.getAttribute('data-sample-time')) };
    });
    assert.match(panelInfo.text, /样本未衰变核数/u, key + ': sample label remains visible');
    assert.match(panelInfo.text, /理论期望核数/u, key + ': expectation label remains visible');
    assert.ok(panelInfo.fontSizePx >= 10, key + ': measured readout font size is at least the scoped 10px floor');
    const sample = page.getByTestId(offline ? 'sf-f05-remainingCount' : 'f05-remainingCount');
    const mean = page.getByTestId(offline ? 'sf-f05-expectedRemainingCount' : 'f05-expectedRemainingCount');
    const countText = (await sample.innerText()).trim();
    const meanText = (await mean.innerText()).trim();
    const numeric = /^(\d+(?:\.\d+)?)\s+个$/u;
    const countMatch = numeric.exec(countText), meanMatch = numeric.exec(meanText);
    assert.ok(countMatch && meanMatch, key + ': actual count and theoretical-mean readouts remain visible as counts in 个');
    assert.equal(Number(countMatch[1]), frame.remainingCount,
      key + ': visible sample count matches the unchanged t=0 rendered ensemble');
    close(Number(meanMatch[1]), frame.expectedRemainingCount, 0.00051,
      key + ': visible theoretical mean matches the t=0 rendered state to displayed precision');
    assert.ok(panelInfo.x >= 0 && panelInfo.y >= 0 &&
      panelInfo.x + panelInfo.width <= viewport.width + 1 &&
      panelInfo.y + panelInfo.height <= viewport.height + 1,
      key + ': readout panel remains inside viewport');
    assert.ok(panelInfo.scrollWidth <= panelInfo.clientWidth + 1 &&
      panelInfo.scrollHeight <= panelInfo.clientHeight + 1,
      key + ': readout panel has no internally clipped labels or values');
    assert.notEqual(panelInfo.sampleTimeText, null, key + ': readout exposes its actual sample-time witness');
    close(panelInfo.sampleTime, 0, 1e-12, key + ' readouts sample actual t=0');

    const trigger = page.getByTestId('direct-scalar-n03-half-life-initial-sample');
    await trigger.waitFor({ state: 'visible' });
    const triggerBox = await trigger.boundingBox();
    const triggerInfo = await trigger.evaluate(el => ({
      tag: el.tagName, role: el.getAttribute('role'), text: (el.innerText || '').trim(),
      fontSizePx: parseFloat(getComputedStyle(el).fontSize),
      minHeightPx: parseFloat(getComputedStyle(el).minHeight),
      ariaExpanded: el.getAttribute('aria-expanded'),
      visibility: getComputedStyle(el).visibility,
      opacity: Number(getComputedStyle(el).opacity),
      pointerEvents: getComputedStyle(el).pointerEvents,
      scalarGroupId: el.closest('[data-scalar-group]')?.getAttribute('data-scalar-group') || null,
      scalarGroupHidden: el.closest('[data-scalar-group]')?.hidden ?? null
    }));
    assert.equal(triggerInfo.tag, 'BUTTON', key + ': N0 handle is a real native button');
    assert.equal(triggerInfo.text, 't=0 初始样本', key + ': visible owner keeps its exact N0 label');
    assert.equal(triggerInfo.scalarGroupId, 'n03-half-life-initial-sample',
      key + ': button remains in the declared model-local scalar owner');
    assert.equal(triggerInfo.scalarGroupHidden, false, key + ': scalar owner container is not hidden');
    assert.ok(triggerInfo.fontSizePx >= 12 && triggerInfo.minHeightPx >= 30 &&
      triggerInfo.visibility === 'visible' && triggerInfo.opacity > 0 &&
      triggerInfo.pointerEvents !== 'none',
      key + ': compact owner satisfies the pinned 12px/30px native button contract');
    assert.ok(triggerInfo.ariaExpanded === 'false', key + ': the editor is not opened or mutated');
    assert.ok(triggerBox && triggerBox.width > 0 && triggerBox.height >= 29.5 &&
      triggerBox.x >= 0 && triggerBox.y >= 0 &&
      triggerBox.x + triggerBox.width <= viewport.width + 1 &&
      triggerBox.y + triggerBox.height <= viewport.height + 1,
      key + ': native N0 control is reachable inside viewport');
    const center = { x: triggerBox.x + triggerBox.width / 2, y: triggerBox.y + triggerBox.height / 2 };
    const hit = await page.evaluate(({ x, y, testId }) => {
      const control = document.querySelector('[data-testid="' + testId + '"]');
      const top = document.elementFromPoint(x, y);
      return { exactButtonOrChild: Boolean(control && (top === control || control.contains(top))),
        topTag: top?.tagName || null, topTestId: top?.closest('[data-testid]')?.getAttribute('data-testid') || null };
    }, { ...center, testId: 'direct-scalar-n03-half-life-initial-sample' });
    assert.ok(hit.exactButtonOrChild, key + ': actual native N0 handle center must hit its own button');

    const anchor = viewportPoint(canvasBox, initial.view, { x: 0.15, y: 0.9 });
    const anchorDistance = Math.hypot(center.x - anchor.x, center.y - anchor.y);
    assert.ok(anchorDistance <= 150,
      key + ': visible N0 handle remains anchored near the plotted t=0 sample: ' +
        JSON.stringify({ anchor, center, anchorDistance }));

    await page.evaluate(() => new Promise(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const before = await readFrame();
    await page.waitForTimeout(120);
    const after = await readFrame();
    assert.deepEqual(after, frame, key + ': read-only idle presentation must not advance or resample the half-life state');
    assert.deepEqual(before, frame, key + ': frame before idle interval equals initial authored state');
    await capture(page, key);
    report.cases[key] = {
      status: 'PASS_SCOPED_STATIC_PRESENTATION_READ_ONLY',
      host, viewport, mobileEmulation: { isMobile: true, hasTouch: true, deviceScaleFactor: 1 },
      deviceView, preset: PRESET, frame, canvasBox, panelInfo,
      visibleReadouts: { sample: countText, expectation: meanText },
      triggerBox, triggerInfo, nativeHit: hit, anchor, anchorDistance,
      idleNoAdvance: true, screenshot: key + '.png'
    };
  } catch (error) {
    report.failures.push({ case: key, error: String(error.stack || error) });
    report.cases[key] = { status: 'HOLD', host, viewport, error: String(error.stack || error) };
  } finally {
    await context.close();
  }
}
async function main() {
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')),
    'approved public Web dist is required; this script never builds or launches Actions');
  pinSources();
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(EXPORTS, { recursive: true });
  const html = path.join(EXPORTS, PRESET + '.html');
  report.export = await exportSinglefile(html);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const viewport of VIEWPORTS) {
      await runCase(browser, site, html, viewport, 'web');
      await runCase(browser, site, html, viewport, 'file');
    }
    if (report.errors.length || report.consoleErrors.length ||
        report.externalRequests.length || report.failedResponses.length) {
      report.failures.push({ case: 'browser-health', error: JSON.stringify({
        errors: report.errors, consoleErrors: report.consoleErrors,
        externalRequests: report.externalRequests, failedResponses: report.failedResponses
      }) });
    }
    report.summary = {
      expected: 2,
      passed: Object.values(report.cases).filter(item =>
        item.status === 'PASS_SCOPED_STATIC_PRESENTATION_READ_ONLY').length,
      fullDirectAcceptanceClaimed: false,
      reusedEvidence: {
        desktopReadOnlyRun: 48207945616, desktopReadOnlyArtifact: 16239409232,
        source: 'R603/R607 exact 1280x720, 1920x1080 and 3840x2160 Web/File views reused; not replayed.',
        timingPhysicsRun: 48025399524,
        scope: 'Prior 120 native single-step half-life transitions and reset evidence reused; this compact audit does not repeat time, edits or physics.'
      }
    };
    report.status = report.failures.length === 0 &&
      report.summary.passed === report.summary.expected
      ? 'PASS_SCOPED_N03_HALF_LIFE_COMPACT_OWNER_ONLY' : 'HOLD';
    report.notes = report.status === 'PASS_SCOPED_N03_HALF_LIFE_COMPACT_OWNER_ONLY'
      ? 'One compact portrait Web/file owner/readability proof only. Desktop viewports and prior physics are reused; N03 whole-model ledger remains OPEN.'
      : 'Preserve exact per-host compact HOLD; do not expand beyond the half-life classroom preset.';
    if (report.status !== 'PASS_SCOPED_N03_HALF_LIFE_COMPACT_OWNER_ONLY') process.exitCode = 1;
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
