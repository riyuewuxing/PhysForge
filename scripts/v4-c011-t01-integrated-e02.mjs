import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const REPOSITORY = 'riyuewuxing/PhysForge';
const BRANCH = 'cloud/v4-c011-t02-electrical-integration';
const BASE_PRODUCT = '453365a4279b215a0aac2802737f8b9ba1d49522';
const MODEL = 'em-capacitor-millikan';
const OFFLINE_PRESET = 'capacitor-reference-double-gap';
const PHONE_PRESET = 'closed-switch-const-u';
const OUT = path.resolve('artifacts/v4-fixed-p01-e02');
fs.mkdirSync(OUT, { recursive: true });
const git = (args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fileMeta = (file) => {
  const bytes = fs.readFileSync(file);
  return { path: path.relative(process.cwd(), file), bytes: bytes.length, sha256: sha256(bytes) };
};
const saveJson = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
const report = {
  schema: 'physforge-fixed-p01-e02-browser-evidence/v1',
  repository: REPOSITORY, branch: BRANCH, baseProductSha: BASE_PRODUCT,
  testedSourceSha: git(['rev-parse', 'HEAD']),
  runId: process.env.GITHUB_RUN_ID || null, runAttempt: process.env.GITHUB_RUN_ATTEMPT || null,
  runner: process.env.RUNNER_OS || null, browser: null, status: 'RUNNING', cases: [], failures: [],
  boundaries: [
    'Educational classroom simulation only; no real capacitor, high voltage, or lab procedure.',
    'Only local em-capacitor-millikan layout/render and direct regression tests are in scope.',
    'No shared Story/layout, engine, presets, other model, private build, local/user device, deploy, or main merge.',
    'Browser evidence is not independent scientific review or full-app acceptance.'
  ]
};

function observeCanvasPaint() {
  window.__p01Paint = [];
  const proto = CanvasRenderingContext2D.prototype;
  const frameByCanvas = new WeakMap();
  const originalClearRect = proto.clearRect;
  proto.clearRect = function (x, y, width, height) {
    const c = this.canvas;
    if (c && ['simulation-canvas', 'sf-canvas'].includes(c.dataset.testid) && x === 0 && y === 0)
      frameByCanvas.set(c, (frameByCanvas.get(c) || 0) + 1);
    return originalClearRect.apply(this, arguments);
  };
  const original = proto.fillText;
  proto.fillText = function (text, x, y, maxWidth) {
    const canvas = this.canvas;
    const value = String(text);
    if (canvas && ['simulation-canvas', 'sf-canvas'].includes(canvas.dataset.testid) &&
        (value === '+' || value === '−' || value.startsWith('正对 ') || value.startsWith('上板 ') || value.startsWith('下板 ') || value.startsWith('Eᵧ=') || value.includes('静电计') || value.includes('参考 Q 恒定') || value.includes('电源 U 恒定'))) {
      const r = canvas.getBoundingClientRect(), t = this.getTransform();
      const sx = (r.width / canvas.width) * t.a, sy = (r.height / canvas.height) * t.d;
      const cx = (t.a * x + t.c * y + t.e) * r.width / canvas.width;
      const cy = (t.b * x + t.d * y + t.f) * r.height / canvas.height;
      const m = this.measureText(value);
      if (window.__p01Paint.length >= 3000) window.__p01Paint.shift();
      window.__p01Paint.push({ frame: frameByCanvas.get(canvas) || 0, text: value, raw: [x, y],
        matrix: [t.a, t.b, t.c, t.d, t.e, t.f], canvasSize: [canvas.width, canvas.height],
        rect: [r.width, r.height], connected: canvas.isConnected,
        css: [getComputedStyle(canvas).width, getComputedStyle(canvas).height, getComputedStyle(canvas).display, getComputedStyle(canvas).visibility],
        x: cx, y: cy,
        box: [cx - m.actualBoundingBoxLeft * Math.abs(sx), cy - m.actualBoundingBoxAscent * Math.abs(sy),
          cx + m.actualBoundingBoxRight * Math.abs(sx), cy + m.actualBoundingBoxDescent * Math.abs(sy)],
        font: this.font });
    }
    if (maxWidth === undefined) return original.call(this, text, x, y);
    return original.call(this, text, x, y, maxWidth);
  };
}
const T = (page, id) => page.getByTestId(id);
const settle = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
});
async function openStock(page, origin, presetId, theme) {
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
  const selector = T(page, 'preset-select');
  if (!(await selector.isVisible())) {
    const menu = T(page, 'tools-menu');
    if (!(await menu.isVisible())) await T(page, 'btn-tools-menu').click();
    await T(page, 'btn-tools-parameter-panel').click();
  }
  await selector.waitFor({ state: 'visible' });
  await page.evaluate(() => { window.__p01Paint = []; });
  await selector.selectOption(presetId);
  assert.equal(await selector.inputValue(), presetId);
  const currentTheme = () => page.locator('html').getAttribute('data-theme');
  if (await currentTheme() !== theme) {
    const menu = T(page, 'tools-menu');
    if (!(await menu.isVisible())) await T(page, 'btn-tools-menu').click();
    await T(page, 'btn-theme').click();
    await page.waitForFunction((wanted) => document.documentElement.dataset.theme === wanted, theme);
    if (await menu.isVisible()) await T(page, 'btn-tools-menu').click();
  }
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="simulation-canvas"]');
    const s = JSON.parse(c?.dataset.capacitorRendered || 'null');
    return s && s.t === 0;
  });
  await settle(page);
  return T(page, 'simulation-canvas').evaluate((c) => JSON.parse(c.dataset.capacitorRendered || 'null'));
}
async function screenshot(page, name) {
  const target = path.join(OUT, name + '.png');
  await page.screenshot({ path: target, fullPage: true });
  return fileMeta(target);
}
const readCanvasState = (page, id) => T(page, id).evaluate((c) => JSON.parse(c.dataset.capacitorRendered || 'null'));

async function phoneSignCase(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'zh-CN', serviceWorkers: 'block' });
  await context.addInitScript(observeCanvasPaint);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const external = [];
  page.on('request', (request) => { if (!request.url().startsWith(origin + '/') && /^https?:/.test(request.url())) external.push(request.url()); });
  try {
    const initial = await openStock(page, origin, PHONE_PRESET, 'projector');
    assert.deepEqual([initial.sourceVoltageU0, initial.distanceMm, initial.switchMode, initial.groundMode], [200, 16, 'closed-const-u', 'bottom']);
    assert.ok(initial.fieldEy < 0, 'positive source retains the original downward field sign');
    await page.evaluate(() => { window.__p01Paint = []; });
    await T(page, 'btn-step').click();
    await page.waitForFunction(() => {
      const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorRendered || 'null');
      return state && Math.abs(state.t - 1 / 60) < 1e-8;
    });
    await settle(page);
    const stepped = await readCanvasState(page, 'simulation-canvas');
    assert.equal(stepped.sourceVoltageU0, initial.sourceVoltageU0);
    assert.equal(stepped.distanceMm, initial.distanceMm);
    assert.equal(stepped.switchMode, initial.switchMode);
    const marks = await page.evaluate(() => window.__p01Paint.filter((x) => x.text === '+' || x.text === '−'));
    const byFrame = new Map();
    for (const mark of marks) {
      const group = byFrame.get(mark.frame) || { positive: [], negative: [] };
      group[mark.text === '+' ? 'positive' : 'negative'].push(mark.y);
      byFrame.set(mark.frame, group);
    }
    const frameOrders = [...byFrame.entries()].map(([frame, group]) => ({
      frame, positiveCount: group.positive.length, negativeCount: group.negative.length,
      maxPositiveY: group.positive.length ? Math.max(...group.positive) : null,
      minNegativeY: group.negative.length ? Math.min(...group.negative) : null
    })).filter((x) => x.positiveCount && x.negativeCount);
    const validFrames = frameOrders.filter((x) => x.positiveCount >= 2 && x.negativeCount >= 2);
    const outwardOrderPassed = validFrames.length > 0 && validFrames.every((x) => x.maxPositiveY < x.minNegativeY);
    const maxPositiveY = validFrames.length ? Math.max(...validFrames.map((x) => x.maxPositiveY)) : null;
    const minNegativeY = validFrames.length ? Math.min(...validFrames.map((x) => x.minNegativeY)) : null;
    const image = await screenshot(page, 'phone-390x844-projector-polarity');
    const result = {
      name: 'closed-switch-const-u phone portrait 390x844 DPR2 projector', viewport: [390, 844, 2],
      initialPhysicalState: { t: initial.t, sourceVoltageU0: initial.sourceVoltageU0, voltageV: initial.voltageV,
        fieldEy: initial.fieldEy, chargeNC: initial.chargeNC, switchMode: initial.switchMode, groundMode: initial.groundMode },
      actualCanvasSignCount: { positive: marks.filter((x) => x.text === '+').length, negative: marks.filter((x) => x.text === '−').length, renderedFrames: frameOrders.length, validatedFrames: validFrames.length },
      actualCanvasPositiveMaxY: maxPositiveY, actualCanvasNegativeMinY: minNegativeY,
      outwardOrderPassed, stepState: {t: stepped.t, sourceVoltageU0: stepped.sourceVoltageU0, voltageV: stepped.voltageV, fieldEy: stepped.fieldEy}, screenshot: image, externalRequests: external
    };
    report.cases.push(result);
    console.log('P01_PHONE_GLYPH_CAPTURE ' + JSON.stringify({canvas: await T(page, 'simulation-canvas').evaluate((c) => ({width: c.clientWidth, height: c.clientHeight})), markCount: marks.length, frames: frameOrders, validFrames: validFrames.length, examples: marks.slice(0, 12)}));
    assert.ok(outwardOrderPassed, 'actual browser canvas glyph order failed by rendered frame: ' + JSON.stringify({markCount: marks.length, frames: frameOrders, examples: marks.slice(0, 12)}));
    assert.deepEqual(external, [], 'unexpected remote request during browser evidence');
    await T(page, 'btn-reset').click();
    await page.waitForFunction(() => {
      const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorRendered || 'null');
      return state && state.t === 0;
    });
    const reset = await readCanvasState(page, 'simulation-canvas');
    assert.deepEqual(reset, initial, 'phone state must reset exactly after the visual sign check');
    result.resetExactlyToInitial = true;
    result.adjacentInfluence = [];
    for (const [presetId, oilDropExpected] of [['millikan-oil-drop-balance', true], ['top-plate-grounded-potential', false]]) {
      const adjacentInitial = await openStock(page, origin, presetId, 'projector');
      assert.equal(await T(page, 'preset-select').inputValue(), presetId);
      assert.ok(Number.isFinite(adjacentInitial.fieldEy) && adjacentInitial.fieldEy !== 0);
      await page.evaluate(() => { window.__p01Paint = []; });
      await T(page, 'btn-step').click();
      await page.waitForFunction(() => {
        const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorRendered || 'null');
        return state && Math.abs(state.t - 1 / 60) < 1e-8;
      });
      await settle(page);
      const adjacentStepped = await readCanvasState(page, 'simulation-canvas');
      const adjacentMarks = await page.evaluate(() => window.__p01Paint.filter((x) => x.text === '+' || x.text === '−'));
      const plusY = adjacentMarks.filter(x => x.text === '+').map(x => x.y);
      const minusY = adjacentMarks.filter(x => x.text === '−').map(x => x.y);
      assert.ok(plusY.length >= 2 && minusY.length >= 2, presetId + ' must render actual signs on both plates');
      const chargeOrderPass = adjacentInitial.fieldEy < 0
        ? Math.max(...plusY) < Math.min(...minusY)
        : Math.max(...minusY) < Math.min(...plusY);
      assert.ok(chargeOrderPass, presetId + ' must retain signed physical plate polarity after the compact glyph adjustment');
      const evidence = await screenshot(page, 'phone-adjacent-' + presetId);
      if (oilDropExpected) {
        assert.ok(Number.isFinite(adjacentInitial.dropChargeC) && Number.isFinite(adjacentInitial.dropMassKg));
        assert.equal(adjacentInitial.terminal, 0);
        assert.ok(Math.abs(adjacentStepped.dropHeightMm - adjacentInitial.dropHeightMm) < 1e-7, 'equilibrium oil-drop height must remain static under one real step: ' + JSON.stringify({initial:adjacentInitial.dropHeightMm,stepped:adjacentStepped.dropHeightMm}));
        assert.ok(Math.abs(adjacentStepped.dropVyMmS) < 1e-7, 'equilibrium oil-drop velocity must remain zero under one real step: ' + JSON.stringify({velocity:adjacentStepped.dropVyMmS}));
      } else {
        assert.equal(adjacentInitial.terminal, undefined, 'oil-drop-disabled static branch must expose no terminal event');
        assert.equal(adjacentInitial.dropChargeC, undefined, 'top-ground static branch must remain oil-drop-disabled');
      }
      await T(page, 'btn-reset').click();
      await page.waitForFunction(() => {
        const state = JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.capacitorRendered || 'null');
        return state && state.t === 0;
      });
      assert.deepEqual(await readCanvasState(page, 'simulation-canvas'), adjacentInitial, presetId + ' reset must be exact');
      result.adjacentInfluence.push({
        presetId, oilDropExpected, fieldEy:adjacentInitial.fieldEy, chargeNC:adjacentInitial.chargeNC,
        dropHeightMm:adjacentInitial.dropHeightMm ?? null, dropVyMmS:adjacentInitial.dropVyMmS ?? null,
        actualSigns:{positive:plusY.length,negative:minusY.length,positiveY:[Math.min(...plusY),Math.max(...plusY)],
          negativeY:[Math.min(...minusY),Math.max(...minusY)]},
        outwardOrderPassed:chargeOrderPass, oneStepState:{t:adjacentStepped.t,dropHeightMm:adjacentStepped.dropHeightMm??null,
          dropVyMmS:adjacentStepped.dropVyMmS??null}, resetExactly:true, screenshot:evidence
      });
    }
    return result;
  } finally { await context.close(); }
}

async function doubleGapOfflineCase(browser) {
  const exportPath = path.join(OUT, OFFLINE_PRESET + '.html');
  execFileSync(process.execPath, ['apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', OFFLINE_PRESET, '--out', exportPath],
    { stdio: 'inherit', timeout: 90000 });
  const html = fs.readFileSync(exportPath, 'utf8');
  assert.ok(html.length > 100000, 'standalone file export is unexpectedly incomplete');
  const context = await browser.newContext({ viewport: { width: 1024, height: 571 }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true });
  await context.addInitScript(observeCanvasPaint);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const external = [];
  page.on('request', (request) => { if (/^https?:/.test(request.url())) external.push(request.url()); });
  try {
    await page.goto(pathToFileURL(exportPath).href, { waitUntil: 'domcontentloaded' });
    const canvas = T(page, 'sf-canvas');
    await canvas.waitFor({ state: 'visible' });
    assert.equal(new URL(page.url()).protocol, 'file:');
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      const s = JSON.parse(c?.dataset.capacitorRendered || 'null');
      return s && s.t === 0;
    });
    await settle(page);
    const initial = await readCanvasState(page, 'sf-canvas');
    assert.deepEqual([initial.distanceMm, initial.sourceVoltageU0, initial.switchMode, initial.groundMode, initial.areaRatioS, initial.dielectricEr],
      [40, 200, 'open-const-q', 'bottom', 1, 1]);
    assert.ok(Number.isFinite(initial.chargeNC) && Math.abs(initial.chargeNC) > 0, 'finite nonzero reference charge required');
    assert.ok(Number.isFinite(initial.voltageV) && Number.isFinite(initial.fieldEy), 'initial field and voltage must remain defined');
    const stage = await canvas.evaluate((c) => {
      const r = c.getBoundingClientRect();
      return { width: r.width, height: r.height, pixels: [c.width, c.height] };
    });
    // Force a real interaction and return to t=0 so the observed paint is from the settled compact offline canvas,
    // not an initial canvas from the export bootstrap.
    const refreshStepButton = page.getByRole('button', { name: '单步', exact: true });
    const refreshResetButton = page.getByRole('button', { name: '复位', exact: true });
    await refreshStepButton.click();
    await page.waitForFunction(() => {
      const s = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorRendered || 'null');
      return s && Math.abs(s.t - 1 / 60) < 1e-8;
    });
    await settle(page);
    await refreshResetButton.click();
    await page.waitForFunction(() => {
      const s = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorRendered || 'null');
      return s && s.t === 0;
    });
    await settle(page);
    const current = await canvas.evaluate((c) => {
      const r = c.getBoundingClientRect(), css = getComputedStyle(c);
      return {width:c.width,height:c.height,rect:[r.width,r.height],connected:c.isConnected,css:[css.width,css.height,css.display,css.visibility]};
    });
    const paint = await page.evaluate(() => window.__p01Paint);
    const relevant = paint.filter((x) => x.text.startsWith('正对 400 cm²'));
    const candidates = relevant.filter((x) => x.connected && x.canvasSize?.[0] === current.width && x.canvasSize?.[1] === current.height &&
      Math.abs(x.rect?.[0]-current.rect[0]) < 1 && Math.abs(x.rect?.[1]-current.rect[1]) < 1);
    const overlap = candidates.at(-1);
    const view = await canvas.evaluate((c) => JSON.parse(c.dataset.capacitorView || 'null'));
    const startShot = await screenshot(page, 'double-gap-offline-1024x571-settled-start');
    console.log('P01_E02_OFFLINE_CROP_DIAGNOSTIC ' + JSON.stringify({stage, current, view, overlap, relevantCount: relevant.length,
      candidateCount: candidates.length, recent: relevant.slice(-5), screenshot: startShot}));
    assert.ok(overlap, 'settled offline overlap caption paint matching the visible compact canvas was not found: ' + JSON.stringify({stage,current,recent:relevant.slice(-5)}));
    assert.ok(overlap.box[0] >= 0 && overlap.box[2] <= stage.width && overlap.box[1] >= 0 && overlap.box[3] <= stage.height,
      'actual offline overlap caption ink is clipped by the canvas: ' + JSON.stringify({stage, view, overlap}));
    const currentPaint = paint.filter((x) => x.connected && x.canvasSize?.[0] === current.width && x.canvasSize?.[1] === current.height &&
      Math.abs(x.rect?.[0]-current.rect[0]) < 1 && Math.abs(x.rect?.[1]-current.rect[1]) < 1);
    const clippedInk = currentPaint.filter((x) => x.box && (x.box[0] < 0 || x.box[1] < 0 || x.box[2] > stage.width || x.box[3] > stage.height));
    assert.deepEqual(clippedInk, [], 'any actual settled-canvas text/glyph ink must remain inside the 684x220 canvas');
    const boxesOutsideSafe = view.boxes.filter((b) => b.left < view.safe.left || b.right > view.safe.right || b.top < view.safe.top || b.bottom > view.safe.bottom);
    assert.deepEqual(boxesOutsideSafe, [], 'plate, text, probe, meter, and ground geometry must remain in the standalone safe rect');
    for (const prefix of ['上板 φ=', '正对 400 cm²', '下板 φ=', 'Eᵧ=']) {
      assert.ok(currentPaint.some((x) => x.text.startsWith(prefix)), 'settled standalone canvas omitted required label ' + prefix);
    }
    const stepButton = page.getByRole('button', { name: '单步', exact: true });
    const resetButton = page.getByRole('button', { name: '复位', exact: true });
    await stepButton.click();
    await page.waitForFunction(() => {
      const s = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorRendered || 'null');
      return s && Math.abs(s.t - 1 / 60) < 1e-8;
    });
    await settle(page);
    const stepped = await readCanvasState(page, 'sf-canvas');
    assert.ok(stepped.t > initial.t);
    assert.equal(stepped.distanceMm, initial.distanceMm);
    assert.equal(stepped.switchMode, initial.switchMode);
    assert.ok(Math.abs(stepped.chargeNC - initial.chargeNC) < 1e-10);
    assert.ok(Math.abs(stepped.fieldEy - initial.fieldEy) < 1e-8);
    assert.ok(Math.abs(stepped.voltageV - initial.voltageV) < 1e-8);
    const stepShot = await screenshot(page, 'double-gap-offline-1024x571-step');
    await resetButton.click();
    await page.waitForFunction(() => {
      const s = JSON.parse(document.querySelector('[data-testid="sf-canvas"]')?.dataset.capacitorRendered || 'null');
      return s && s.t === 0;
    });
    await settle(page);
    const reset = await readCanvasState(page, 'sf-canvas');
    assert.deepEqual(reset, initial, 'offline reset must restore exact initial state');
    const resetShot = await screenshot(page, 'double-gap-offline-1024x571-reset');

    const parameterToggle = T(page, 'sf-toggle-parameters');
    if (await parameterToggle.getAttribute('aria-expanded') !== 'true') await parameterToggle.click();
    await T(page, 'sf-capacitor-layers').waitFor({ state: 'visible' });
    const plates = T(page, 'sf-layer-plates'), electrometer = T(page, 'sf-layer-electrometer');
    assert.equal(await plates.isChecked(), true);
    assert.equal(await electrometer.isChecked(), true);
    await page.evaluate(() => { window.__p01Paint = []; });
    await plates.uncheck();
    await page.waitForTimeout(160);
    const withoutPlates = await page.evaluate(() => window.__p01Paint);
    assert.equal(withoutPlates.some((x) => x.text.startsWith('正对 400 cm²')), false, 'plate layer did not respond to toggle');
    assert.equal((await readCanvasState(page, 'sf-canvas')).t, 0, 'layer toggle must not advance the clock');
    await plates.check();
    await page.waitForTimeout(160);
    assert.ok((await page.evaluate(() => window.__p01Paint)).some((x) => x.text.startsWith('正对 400 cm²')), 'plate layer did not restore caption');
    await page.evaluate(() => { window.__p01Paint = []; });
    await electrometer.uncheck();
    await page.waitForTimeout(160);
    assert.equal((await page.evaluate(() => window.__p01Paint)).some((x) => x.text.includes('静电计')), false, 'electrometer layer did not respond to toggle');
    await electrometer.check();
    await page.waitForTimeout(160);
    assert.ok((await page.evaluate(() => window.__p01Paint)).some((x) => x.text.includes('静电计')), 'electrometer layer did not restore caption');
    await screenshot(page, 'double-gap-offline-1024x571-layers-restored');
    const restoredByLayers = await readCanvasState(page, 'sf-canvas');
    assert.deepEqual(restoredByLayers, initial, 'layer controls must not mutate electrical state or time');
    assert.deepEqual(external, [], 'standalone file must make zero HTTP requests');
    const result = {
      name: 'capacitor-reference-double-gap true offline standalone', viewport: [1024, 571, 1],
      source: fileMeta(exportPath), fileProtocol: new URL(page.url()).protocol,
      navigatorOnLine: await page.evaluate(() => navigator.onLine), externalRequests: external,
      renderedStage: stage, initialState: initial, steppedState: stepped,
      resetExactlyToInitial: JSON.stringify(reset) === JSON.stringify(initial),
      actualCaptionInk: overlap, captionInkInsideCanvas: true,
      layerChecks: { platesHiddenThenRestored: true, electrometerHiddenThenRestored: true,
        physicalStateUnchanged: JSON.stringify(restoredByLayers) === JSON.stringify(initial) },
      screenshots: [startShot, stepShot, resetShot, fileMeta(path.join(OUT, 'double-gap-offline-1024x571-layers-restored.png'))]
    };
    report.cases.push(result);
    return result;
  } finally { await context.close(); }
}

async function desktopAndSvgCases(browser, origin) {
  const results = [];
  for (const [width, height] of [[1024, 571], [1280, 720]]) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
    await context.addInitScript(observeCanvasPaint);
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const external = [];
    page.on('request', (request) => { if (!request.url().startsWith(origin + '/') && /^https?:/.test(request.url())) external.push(request.url()); });
    try {
      const initial = await openStock(page, origin, OFFLINE_PRESET, 'projector');
      assert.deepEqual([initial.distanceMm, initial.switchMode, initial.sourceVoltageU0], [40, 'open-const-q', 200]);
      await page.waitForTimeout(100);
      const canvas = T(page, 'simulation-canvas');
      const bounds = await canvas.evaluate((c) => {
        const r = c.getBoundingClientRect();
        return { width: r.width, height: r.height, pixelWidth: c.width, pixelHeight: c.height };
      });
      const overlap = (await page.evaluate(() => window.__p01Paint)).find((x) => x.text.startsWith('正对 400 cm²'));
      assert.ok(overlap && overlap.box[0] >= 0 && overlap.box[2] <= bounds.width && overlap.box[1] >= 0 && overlap.box[3] <= bounds.height,
        'desktop double-gap caption ink missing/clipped at ' + width + 'x' + height);
      const image = await screenshot(page, 'web-double-gap-' + width + 'x' + height);
      if (width === 1024) {
        const control = T(page, 'btn-export-studio');
        if (await control.isVisible()) await control.click();
        else {
          const menu = T(page, 'tools-menu');
          if (!(await menu.isVisible())) await T(page, 'btn-tools-menu').click();
          await T(page, 'btn-export-studio-menu').click();
        }
        await T(page, 'svg-preview-box').waitFor({ state: 'visible' });
        const [download] = await Promise.all([page.waitForEvent('download'), T(page, 'btn-download-svg').click()]);
        const svgPath = path.join(OUT, 'double-gap-web-export.svg');
        await download.saveAs(svgPath);
        const svg = fs.readFileSync(svgPath, 'utf8');
        const info = await page.evaluate((source) => {
          const d = new DOMParser().parseFromString(source, 'image/svg+xml'), e = d.documentElement;
          return { root: e.localName, parseError: !!d.querySelector('parsererror'), viewBox: e.getAttribute('viewBox'),
            textCount: e.querySelectorAll('text').length, lineCount: e.querySelectorAll('line').length,
            primitiveCount: e.querySelectorAll('text,line,circle,rect,polygon,polyline,path').length };
        }, svg);
        assert.equal(info.root, 'svg');
        assert.equal(info.parseError, false);
        assert.ok(info.viewBox && info.primitiveCount > 5, 'actual SVG export lacks diagram primitives');
        results.push({ name: 'double-gap 1024x571 Export Studio SVG', svg: fileMeta(svgPath), svgInfo: info });
      }
      assert.deepEqual(external, [], 'unexpected remote request at ' + width + 'x' + height);
      results.push({ name: 'web double-gap projector ' + width + 'x' + height, viewport: [width, height, 1],
        stage: bounds, initialState: { t: initial.t, distanceMm: initial.distanceMm, switchMode: initial.switchMode,
          voltageV: initial.voltageV, fieldEy: initial.fieldEy }, captionInk: overlap, screenshot: image, externalRequests: external });
    } finally { await context.close(); }
  }
  report.cases.push(...results);
  return results;
}

let browser;
let server;
try {
  const served = await startDistServer();
  server = served.server;
  const origin = served.origin;
  browser = await launchBrowser();
  report.browser = browser.version();
  const phone = await phoneSignCase(browser, origin);
  const offline = await doubleGapOfflineCase(browser);
  const desktop = await desktopAndSvgCases(browser, origin);
  report.status = 'PASS_SCOPED';
  report.finishedAt = new Date().toISOString();
  report.resultSummary = {
    phoneOutwardPolarity: phone.outwardOrderPassed,
    phoneSingleStepExactReset: phone.resetExactlyToInitial === true,
    doubleGapOfflineCaptionInsideActualCanvas: offline.captionInkInsideCanvas,
    trueOfflineZeroNetwork: offline.externalRequests.length === 0,
    offlineSingleStepAndExactReset: offline.resetExactlyToInitial,
    offlineLayerControls: offline.layerChecks,
    publicWeb1024And1280: desktop.filter((x) => x.name.startsWith('web double-gap')).length === 2,
    SVGExport: desktop.some((x) => x.svgInfo?.root === 'svg')
  };
  saveJson(path.join(OUT, 'report.json'), report);
  const files = fs.readdirSync(OUT).filter((name) => name !== 'SHA256SUMS' && name !== 'report.json');
  const sumLines = files.map((name) => sha256(fs.readFileSync(path.join(OUT, name))) + '  ' + name).sort();
  fs.writeFileSync(path.join(OUT, 'SHA256SUMS'), sumLines.join('\n') + '\n');
  console.log('P01_E02_SHA256SUMS ' + sumLines.join(' | '));
  console.log('P01_E02_REPORT_SHA256 ' + sha256(fs.readFileSync(path.join(OUT, 'report.json'))));
  console.log('P01_E02_MANIFEST_SHA256 ' + sha256(fs.readFileSync(path.join(OUT, 'SHA256SUMS'))));
  console.log('P01_E02_CASE_EVIDENCE ' + JSON.stringify(report.cases));
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) fs.appendFileSync(summaryPath,
    '## P01-E02 scoped browser evidence\n\n' + JSON.stringify(report.resultSummary, null, 2) + '\n\n' +
    'Tested source: ' + report.testedSourceSha + '; browser: ' + report.browser + '; evidence: artifacts/v4-fixed-p01-e02/.\n');
  console.log('P01_E02_RESULT ' + JSON.stringify({ status: report.status, source: report.testedSourceSha, browser: report.browser, results: report.resultSummary }));
} catch (error) {
  report.status = 'HOLD';
  report.finishedAt = new Date().toISOString();
  report.failures.push({ message: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : null });
  saveJson(path.join(OUT, 'report.json'), report);
  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) fs.appendFileSync(summaryPath, '## P01-E02 browser evidence: HOLD\n\n' + report.failures[0].message + '\n');
  console.error(error);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
