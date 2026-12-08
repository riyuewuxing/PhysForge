import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset as selectWebPreset } from './visual-audit.mjs';

const MODEL = 'mech-shm-resonance';
const PRESET = 'large-angle-nonisochronous';
const LAYER_ID = 'pendulum';
const LAYER_LABEL = '非线性摆与等时性幽灵摆';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const FRAME_DATASET = 'shmRendered';
const VIEW_DATASET = 'pendulumFraming';
const BASE = '2efcdf0f09573cc7a1a742cb6754f24a2dde2e00';
const WIDTHS = [
  { id: 'web-compact-1024x768-dpr1', width: 1024, height: 768, dpr: 1 },
  { id: 'web-wide-1440x900-dpr1', width: 1440, height: 900, dpr: 1 },
  { id: 'web-wide-1440x900-dpr2', width: 1440, height: 900, dpr: 2 }
];
const LARGE = { id: 'large-display-1920x1080-dpr2', width: 1920, height: 1080, dpr: 2 };
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m11-stock-view');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const EXPECTED = {
  mode: 'pendulum-compare', lengthL: 1.2, gravityG: 9.8, massM: 1,
  initialAngleDeg: 60, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 2.86
};
const PHYSICAL_READOUT_KEYS = [
  't', 'mode', 'lengthL', 'initialAngleDeg', 'gravityG', 'massM', 'dampingGamma',
  'driveAccelAmp', 'driveOmega', 'thetaRad', 'thetaLinearRad', 'omega', 'omegaLinear',
  'kineticEnergy', 'potentialEnergy', 'mechanicalEnergy', 'heatLostJ', 'driveWorkJ',
  'energyResidual', 'measuredPeriod', 'measuredPeriodLinear', 'linearResponseAmplitude',
  'linearResponseDefined'
];

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'UNKNOWN';
  }
}
function close(label, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
function canvasSelector(offline) {
  return '[data-testid="' + (offline ? FILE_CANVAS : WEB_CANVAS) + '"]';
}
function parseDataset(value) {
  try { return value ? JSON.parse(value) : null; } catch { return null; }
}
async function readCanvas(page, offline) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, names) => {
    const rect = canvas.getBoundingClientRect();
    const parse = value => { try { return value ? JSON.parse(value) : null; } catch { return null; } };
    return {
      frame: parse(canvas.dataset[names.frame]),
      view: parse(canvas.dataset[names.view]),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom },
      backing: { width: canvas.width, height: canvas.height },
      cssStyle: { width: canvas.style.width, height: canvas.style.height },
      pixelRatio: { x: canvas.width / Math.max(1, rect.width), y: canvas.height / Math.max(1, rect.height) },
      devicePixelRatio: window.devicePixelRatio,
      model: document.querySelector(names.offline ? '[data-testid="singlefile-shell"]' : '[data-testid="app-shell"]')?.dataset.modelId || null
    };
  }, { frame: FRAME_DATASET, view: VIEW_DATASET, offline });
}
async function waitForInitial(page, offline) {
  await page.waitForFunction(({ canvasSelector, frameName, viewName, expected }) => {
    const canvas = document.querySelector(canvasSelector);
    let frame, view;
    try { frame = JSON.parse(canvas?.dataset[frameName] || 'null'); } catch {}
    try { view = JSON.parse(canvas?.dataset[viewName] || 'null'); } catch {}
    return frame && view && frame.t === 0 && frame.mode === expected.mode &&
      frame.lengthL === expected.lengthL && frame.initialAngleDeg === expected.initialAngleDeg;
  }, { canvasSelector: canvasSelector(offline), frameName: FRAME_DATASET,
    viewName: VIEW_DATASET, expected: EXPECTED }, { timeout: 20000 });
}
function physicalProjection(frame) {
  assert.ok(frame && typeof frame === 'object', 'missing model-owned physical readout');
  const out = {};
  for (const key of PHYSICAL_READOUT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(frame, key)) out[key] = frame[key];
  }
  for (const key of ['t', 'lengthL', 'initialAngleDeg', 'gravityG', 'massM',
    'thetaRad', 'omega', 'mechanicalEnergy']) {
    assert.ok(Number.isFinite(Number(out[key])), 'required physical readout is not finite: ' + key);
  }
  return out;
}
function assertStock(frame, label) {
  assert.equal(frame.mode, EXPECTED.mode, label + ' mode');
  for (const [key, expected] of Object.entries(EXPECTED)) {
    if (key === 'mode') continue;
    close(label + ' actual stock ' + key, Number(frame[key]), expected, 2e-8);
  }
  close(label + ' initial time', Number(frame.t), 0, 1e-12);
  close(label + ' initial angular speed', Number(frame.omega), 0, 1e-12);
  close(label + ' initial gravity potential', Number(frame.potentialEnergy),
    EXPECTED.massM * EXPECTED.gravityG * EXPECTED.lengthL * (1 - Math.cos(Math.PI / 3)), 2e-8);
}
function assertSamePhysical(label, actual, baseline) {
  assert.deepEqual(physicalProjection(actual), physicalProjection(baseline),
    label + ' must preserve all model-owned physical readouts exactly');
}
async function readDisplayedReadout(page, offline) {
  const ids = offline ? ['sf-shm-readouts', 'shm-readouts'] : ['shm-readouts'];
  for (const id of ids) {
    const locator = page.locator('[data-testid="' + id + '"]');
    if (await locator.count()) {
      return locator.evaluate(el => ({ text: (el.innerText || el.textContent || '').trim(),
        visible: Boolean(el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden') }));
    }
  }
  return null;
}
function watchPage(page, transport, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (transport === 'file') errors.push('unexpected HTTP(S) request from standalone file: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected web origin: ' + request.url());
  });
}
async function screenshot(page, name, report) {
  await page.mouse.up();
  const bytes = await page.screenshot({ animations: 'disabled' });
  const file = name + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  report.images.push({ file, sha256: hash(bytes), bytes: bytes.length });
  return hash(bytes);
}
async function inspectLayout(page, offline, spec) {
  const snapshot = await readCanvas(page, offline);
  const layout = await page.evaluate(({ canvasSelector, offline }) => {
    const rect = selector => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height,
        right: r.right, bottom: r.bottom, visible: Boolean(r.width > 0 && r.height > 0 &&
          getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden') };
    };
    const shellSelector = offline ? '[data-testid="singlefile-shell"]' : '[data-testid="app-shell"]';
    const shell = document.querySelector(shellSelector);
    const buttons = Array.from(document.querySelectorAll('[data-testid="direct-scalar-pendulum-dynamic-inputs"]'));
    return {
      window: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      document: { clientWidth: document.documentElement.clientWidth,
        scrollWidth: document.documentElement.scrollWidth,
        clientHeight: document.documentElement.clientHeight,
        scrollHeight: document.documentElement.scrollHeight },
      shell: rect(shellSelector),
      stage: rect(offline ? '[data-testid="sf-canvas"]' : '[data-testid="presentation-stage-area"]'),
      canvas: rect(canvasSelector),
      panel: rect(offline ? '[data-testid="sf-parameter-panel"]' : '[data-testid="right-control-panel"]'),
      topbar: rect(offline ? 'header' : '[data-testid="topbar"]'),
      shellClasses: shell?.className || '',
      activeButtons: document.querySelectorAll('button:active').length,
      directScalar: buttons.map(el => {
        const r = el.getBoundingClientRect(), style = getComputedStyle(el);
        return { hidden: el.hidden, display: style.display, visibility: style.visibility,
          rect: { x: r.x, y: r.y, width: r.width, height: r.height } };
      })
    };
  }, { canvasSelector: canvasSelector(offline), offline });
  return { ...snapshot, layout, expectedViewport: spec };
}
async function assertLayout(snapshot, spec, label) {
  assert.equal(snapshot.model, MODEL, label + ' wrong model in actual surface');
  assert.ok(snapshot.rect.width >= 320 && snapshot.rect.height >= 240,
    label + ' real app canvas has no classroom-sized drawing area: ' + JSON.stringify(snapshot.rect));
  const expectedDpr = Math.min(spec.dpr, 2);
  close(label + ' actual horizontal backing DPR', snapshot.pixelRatio.x, expectedDpr, 0.035);
  close(label + ' actual vertical backing DPR', snapshot.pixelRatio.y, expectedDpr, 0.035);
  assert.ok(snapshot.layout.document.scrollWidth <= snapshot.layout.document.clientWidth + 2,
    label + ' causes document horizontal overflow: ' + JSON.stringify(snapshot.layout.document));
  assert.ok(snapshot.layout.canvas.visible, label + ' canvas not visible in actual UI');
  assert.ok(snapshot.view && snapshot.view.width > 0 && snapshot.view.height > 0 &&
    Number.isFinite(snapshot.view.scale) && snapshot.view.scale > 0,
    label + ' missing measured actual pendulum viewport');
}
async function openWeb(browser, origin, spec) {
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: spec.dpr,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  watchPage(page, 'web', origin, errors);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(model =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
    MODEL, { timeout: 20000 });
  await selectWebPreset(page, PRESET, true);
  await waitForInitial(page, false);
  return { context, page, errors };
}
async function openStandalone(browser, file, spec) {
  const context = await browser.newContext({
    viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: spec.dpr,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  watchPage(page, 'file', null, errors);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByTestId(FILE_CANVAS).waitFor({ state: 'visible', timeout: 15000 });
  await waitForInitial(page, true);
  return { context, page, errors };
}
async function rasterBobProbe(page, offline, snapshot) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, names) => {
    const frame = JSON.parse(canvas.dataset[names.frame] || 'null');
    const view = JSON.parse(canvas.dataset[names.view] || 'null');
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    if (!context || !frame || !view) return { readable: false };
    const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
    const localX = (0.45 * view.width + view.offsetX + frame.lengthL * Math.sin(frame.thetaRad) * ppm) * rect.width / view.width;
    const localY = (0.5 * view.height + view.offsetY + frame.lengthL * Math.cos(frame.thetaRad) * ppm) * rect.height / view.height;
    const sx = canvas.width / Math.max(1, rect.width), sy = canvas.height / Math.max(1, rect.height);
    const cx = Math.round(localX * sx), cy = Math.round(localY * sy);
    const halfX = Math.max(2, Math.ceil(18 * sx)), halfY = Math.max(2, Math.ceil(18 * sy));
    const x0 = Math.max(0, cx - halfX), y0 = Math.max(0, cy - halfY);
    const x1 = Math.min(canvas.width - 1, cx + halfX), y1 = Math.min(canvas.height - 1, cy + halfY);
    const image = context.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    let blue = 0;
    const coreHalfX = Math.max(1, Math.round(5 * sx)), coreHalfY = Math.max(1, Math.round(5 * sy));
    let coreBlue = 0;
    for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
      const k = (y * image.width + x) * 4, r = image.data[k], g = image.data[k + 1], b = image.data[k + 2], a = image.data[k + 3];
      if (a > 80 && b > 100 && b - r > 24 && g - r > 14) {
        const dx = x0 + x - cx, dy = y0 + y - cy;
        if (Math.hypot(dx / sx, dy / sy) <= 18) blue++;
        if (Math.abs(dx) <= coreHalfX && Math.abs(dy) <= coreHalfY) coreBlue++;
      }
    }
    const center = context.getImageData(Math.max(0, Math.min(canvas.width - 1, cx)),
      Math.max(0, Math.min(canvas.height - 1, cy)), 1, 1).data;
    return { readable: true, modelPointCss: { x: localX, y: localY },
      backingPoint: { x: cx, y: cy }, bluePixelsRadius18Css: blue,
      bluePixelsCore10Css: coreBlue, centerPixel: Array.from(center) };
  }, { frame: FRAME_DATASET, view: VIEW_DATASET, offline });
}
async function scalarGroupState(page) {
  const locator = page.locator('[data-testid="direct-scalar-pendulum-dynamic-inputs"]');
  const count = await locator.count();
  if (!count) return { count: 0, visible: false };
  const visible = await locator.first().isVisible();
  const rect = await locator.first().evaluate(el => {
    const r = el.getBoundingClientRect();
    return { hidden: el.hidden, width: r.width, height: r.height,
      left: r.left, top: r.top, display: getComputedStyle(el).display,
      visibility: getComputedStyle(el).visibility };
  });
  return { count, visible, rect };
}
async function ensureLayerPanelOpen(page, offline) {
  if (offline) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    assert.equal(await toggle.count(), 1, 'standalone parameter/layer panel toggle missing');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await page.getByTestId('sf-layer-' + LAYER_ID).waitFor({ state: 'visible' });
    return page.getByTestId('sf-layer-' + LAYER_ID);
  }
  const details = page.locator('details').filter({ hasText: '更多参数与图层' });
  assert.equal(await details.count(), 1, 'web M11 parameter/layer details missing');
  const open = await details.evaluate(el => el.open);
  if (!open) await details.locator('summary').click();
  const checkbox = page.getByRole('checkbox', { name: LAYER_LABEL, exact: true });
  assert.equal(await checkbox.count(), 1, 'web M11 pendulum-layer checkbox missing');
  return checkbox;
}
async function assertUiReleased(page, label) {
  await page.mouse.up();
  const result=await page.evaluate(()=>({activeButtons:document.querySelectorAll('button:active').length,
    documentFullscreen:Boolean(document.fullscreenElement),
    focusedTestId:document.activeElement?.getAttribute('data-testid')||null}));
  assert.equal(result.activeButtons,0,label+' leaves a mouse button visibly depressed');return result;
}
async function toggleLayerAndCheck(page, offline, row, report, expectedFrame, baselineReadout) {
  const checkbox = await ensureLayerPanelOpen(page, offline);
  assert.equal(await checkbox.isChecked(), true, row.id + ' stock layer must initially be visible');
  const beforeProbe = await rasterBobProbe(page, offline, expectedFrame);
  assert.ok(beforeProbe.readable && beforeProbe.bluePixelsRadius18Css >= 80 &&
    beforeProbe.bluePixelsCore10Css >= 20,
    row.id + ' real blue bob not visible at measured position before hiding layer: ' + JSON.stringify(beforeProbe));
  const beforeGroup = await scalarGroupState(page);
  assert.equal(beforeGroup.count, 1, row.id + ' object-local scalar group absent with main layer visible');
  assert.equal(beforeGroup.visible, true, row.id + ' object-local scalar group hidden while its layer is visible');
  const readBefore = await readCanvas(page, offline);
  const readoutBefore = await readDisplayedReadout(page, offline);
  if (readoutBefore) assert.ok(readoutBefore.text.length > 0, row.id + ' physical readout has no text');
  if (baselineReadout) assert.deepEqual(readoutBefore, baselineReadout,
    row.id + ' panel readout changed before layer interaction');
  await screenshot(page, row.id + '-before-layer-hide', report);
  await checkbox.uncheck();
  await page.waitForTimeout(80);
  const hiddenCanvas = await readCanvas(page, offline);
  assertSamePhysical(row.id + ' hiding pendulum layer', hiddenCanvas.frame, readBefore.frame);
  const hiddenReadout = await readDisplayedReadout(page, offline);
  if (readoutBefore) assert.deepEqual(hiddenReadout, readoutBefore,
    row.id + ' layer visibility changed physical readout text');
  const hiddenProbe = await rasterBobProbe(page, offline, hiddenCanvas);
  assert.ok(hiddenProbe.readable && hiddenProbe.bluePixelsRadius18Css === 0,
    row.id + ' main pendulum layer hide did not erase the measured bob pixel locus: ' + JSON.stringify(hiddenProbe));
  const hiddenGroup = await scalarGroupState(page);
  assert.equal(hiddenGroup.visible, false, row.id + ' object-local scalar affordance remained visible after its required layer was hidden');
  report.layerHide = { layerId: LAYER_ID, label: LAYER_LABEL, beforeProbe, hiddenProbe,
    physicalReadoutUnchanged: true, directScalarBefore: beforeGroup, directScalarHidden: hiddenGroup,
    hiddenImage: await screenshot(page, row.id + '-layer-hidden', report) };
  await checkbox.check();
  await page.waitForTimeout(80);
  const revealedCanvas = await readCanvas(page, offline);
  assertSamePhysical(row.id + ' revealing pendulum layer', revealedCanvas.frame, readBefore.frame);
  const revealedProbe = await rasterBobProbe(page, offline, revealedCanvas);
  assert.ok(revealedProbe.readable && revealedProbe.bluePixelsRadius18Css >= 80 &&
    revealedProbe.bluePixelsCore10Css >= 20,
    row.id + ' pendulum layer reveal failed to restore actual bob: ' + JSON.stringify(revealedProbe));
  const revealedGroup = await scalarGroupState(page);
  assert.equal(revealedGroup.visible, true, row.id + ' object-local scalar affordance did not return with its required layer');
  const revealedReadout = await readDisplayedReadout(page, offline);
  if (readoutBefore) assert.deepEqual(revealedReadout, readoutBefore,
    row.id + ' layer reveal changed physical readout text');
  report.layerHide.revealedProbe = revealedProbe;
  report.layerHide.directScalarRevealed = revealedGroup;
  report.layerHide.physicalReadoutAfterRevealUnchanged = true;
  report.layerHide.revealedImage = await screenshot(page, row.id + '-layer-revealed', report);
}
async function togglePoeAndCheck(page, offline, row, report, expectedFrame, baselineReadout) {
  if (!offline) {
    const menu = page.getByTestId('btn-tools-menu');
    assert.equal(await menu.count(), 1, row.id + ' actual app tools menu missing');
    await menu.click();
    await page.getByTestId('tools-menu').waitFor({ state: 'visible' });
  }
  const maskButton = offline
    ? page.getByRole('button', { name: 'POE 遮罩', exact: true })
    : page.getByTestId('btn-poe-mask');
  assert.equal(await maskButton.count(), 1, row.id + ' POE predict/observe control unavailable');
  await maskButton.click();
  if (offline) {
    await page.getByRole('button', { name: 'POE 预测阶段 · 点击揭晓观察', exact: true }).waitFor({ state: 'visible' });
  } else {
    await page.getByTestId('poe-mask-overlay').waitFor({ state: 'visible' });
  }
  await page.waitForTimeout(50);
  const masked = await readCanvas(page, offline);
  assertSamePhysical(row.id + ' POE Predict mask', masked.frame, expectedFrame.frame);
  const groupMasked = await scalarGroupState(page);
  assert.equal(groupMasked.visible, false, row.id + ' object-local control must not render above the Predict mask');
  const readoutMasked = await readDisplayedReadout(page, offline);
  if (baselineReadout) assert.deepEqual(readoutMasked, baselineReadout,
    row.id + ' POE Predict mask changed physical readout text');
  report.poePredict = { maskControl: 'clicked actual app control', overlayVisible: true,
    directScalarSuppressed: groupMasked, physicalReadoutUnchanged: true,
    image: await screenshot(page, row.id + '-poe-predict-mask', report) };
  const reveal = offline
    ? page.getByRole('button', { name: 'POE 预测阶段 · 点击揭晓观察', exact: true })
    : page.getByRole('button', { name: '揭晓观察（Observe）', exact: true });
  await reveal.click();
  if (offline) await reveal.waitFor({ state: 'detached' });
  else await page.getByTestId('poe-mask-overlay').waitFor({ state: 'hidden' });
  await page.waitForTimeout(50);
  const observed = await readCanvas(page, offline);
  assertSamePhysical(row.id + ' POE Observe reveal', observed.frame, expectedFrame.frame);
  const groupRevealed = await scalarGroupState(page);
  assert.equal(groupRevealed.visible, true, row.id + ' object-local control did not return after Observe reveal');
  const readoutObserved = await readDisplayedReadout(page, offline);
  if (baselineReadout) assert.deepEqual(readoutObserved, baselineReadout,
    row.id + ' POE Observe reveal changed physical readout text');
  report.poePredict.overlayDismissed = true;
  report.poePredict.directScalarRestored = groupRevealed;
  report.poePredict.physicalReadoutAfterRevealUnchanged = true;
  report.poePredict.revealImage = await screenshot(page, row.id + '-poe-observe-reveal', report);
  if (!offline) {
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('tools-menu').waitFor({ state: 'hidden' });
  }
}
async function runWebView(browser, origin, spec, baseline, baselineReadout, report) {
  const row = { id: spec.id, transport: 'web', status: 'HOLD', viewport: spec };
  let opened;
  try {
    opened = await openWeb(browser, origin, spec);
    const { page, errors } = opened;
    const snap = await inspectLayout(page, false, spec);
    await assertLayout(snap, spec, spec.id);
    assertStock(snap.frame, spec.id);
    if (baseline) assertSamePhysical(spec.id + ' vs compact web baseline', snap.frame, baseline);
    const readout = await readDisplayedReadout(page, false);
    assert.ok(readout?.visible && readout.text.length > 0, spec.id + ' lacks a visible native M11 readout');
    if (baselineReadout) assert.deepEqual(readout, baselineReadout, spec.id + ' visible M11 readout changed with viewport/DPR');
    row.frame = physicalProjection(snap.frame);
    row.readout = readout;
    row.layout = snap.layout;
    row.viewport = { requested: spec, actualDevicePixelRatio: snap.devicePixelRatio,
      logical: snap.view, canvasRect: snap.rect, backing: snap.backing, ratio: snap.pixelRatio };
    row.initialImage = await screenshot(page, 'm11-view-' + spec.id + '-initial', report);
    if (spec.id === 'web-wide-1440x900-dpr1') {
      await toggleLayerAndCheck(page, false, row, report, snap, readout);
      await togglePoeAndCheck(page, false, row, report, snap, readout);
    }
    row.errors = errors;
    assert.deepEqual(errors, [], spec.id + ' unexpected page/network errors');
    row.releasedUi = await assertUiReleased(page, spec.id);
    row.finalImage = await screenshot(page, 'm11-view-' + spec.id + '-released', report);
    row.status = 'PASS_M11_VIEW_PHYSICS_INVARIANT_WEB';
  } catch (error) {
    row.error = String(error?.stack || error);
    try {
      if (opened?.page) row.failureImage = await screenshot(opened.page, 'm11-view-' + spec.id + '-HOLD', report);
    } catch {}
  } finally {
    report.rows.push(row);
    if (opened) await opened.context.close();
  }
}
async function runPresentation(browser, origin, baseline, report) {
  const spec = { id: 'web-app-bigscreen-presentation-1920x1080-dpr1', width: 1920, height: 1080, dpr: 1 };
  const row = { id: spec.id, transport: 'web', status: 'HOLD', viewport: spec };
  let opened;
  try {
    opened = await openWeb(browser, origin, spec);
    const { page, errors } = opened;
    const initial = await readCanvas(page, false);
    assertSamePhysical(spec.id + ' source vs compact web baseline', initial.frame, baseline);
    const readout = await readDisplayedReadout(page, false);
    assert.ok(readout?.visible && readout.text.length > 0, spec.id + ' lacks a pre-presentation physical readout');
    const big = page.getByTestId('btn-big-screen');
    const bigExposed=await big.isVisible();
    if(bigExposed){await big.click();await page.waitForFunction(()=>document.querySelector('[data-testid="app-shell"]')?.classList.contains('big-screen-mode'));}
    row.optionalWebLargeControl=bigExposed?'ACTUAL_CONTROL':'NOT_EXPOSED_WEB; real presentation checked separately';
    const fullscreen = page.getByTestId('btn-fullscreen-speech');
    assert.equal(await fullscreen.count(), 1, 'actual app presentation control missing');
    await fullscreen.click();
    await page.getByTestId('fullscreen-title').waitFor({ state: 'visible', timeout: 10000 });
    await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible' });
    await page.waitForTimeout(100);
    const presented = await inspectLayout(page, false, spec);
    await assertLayout(presented, spec, spec.id + ' presentation');
    assertSamePhysical(spec.id + ' after big-screen/presentation transition', presented.frame, initial.frame);
    assertSamePhysical(spec.id + ' vs compact web baseline', presented.frame, baseline);
    const formula = page.getByTestId('fullscreen-formula');
    row.presentation = {
      appBigScreenClass: presented.layout.shellClasses.includes('big-screen-mode'),
      fullscreenTitle: await page.getByTestId('fullscreen-title').innerText(),
      formulaVisible: await formula.isVisible().catch(() => false),
      formulaText: await formula.innerText().catch(() => ''),
      documentFullscreenElement: Boolean(await page.evaluate(() => document.fullscreenElement)),
      physicalReadoutUnchanged: true,
      layout: presented.layout,
      canvas: { rect: presented.rect, backing: presented.backing, dpr: presented.pixelRatio, viewport: presented.view }
    };
    row.initialImage = await screenshot(page, 'm11-view-presentation-large-display', report);
    await assertUiReleased(page, spec.id + ' presentation');
    await page.getByTestId('btn-exit-fullscreen-speech').click();
    await page.getByTestId('btn-fullscreen-speech').waitFor({ state: 'visible', timeout: 10000 });
    const afterExit = await readCanvas(page, false);
    assertSamePhysical(spec.id + ' exit presentation', afterExit.frame, initial.frame);
    if(bigExposed){await page.getByTestId('btn-big-screen').click();await page.waitForFunction(()=>!document.querySelector('[data-testid="app-shell"]')?.classList.contains('big-screen-mode'));}
    row.releasedUi = await assertUiReleased(page, spec.id + ' after exit');
    row.finalImage = await screenshot(page, 'm11-view-presentation-after-exit', report);
    row.errors = errors;
    assert.deepEqual(errors, [], spec.id + ' unexpected page/network errors');
    row.status = 'PASS_M11_APP_PRESENTATION_PHYSICS_INVARIANT';
  } catch (error) {
    row.error = String(error?.stack || error);
    try {
      if (opened?.page) row.failureImage = await screenshot(opened.page, 'm11-view-presentation-HOLD', report);
    } catch {}
  } finally {
    report.rows.push(row);
    if (opened) await opened.context.close();
  }
}
function exportStandalone(report) {
  const file = path.join(OUT, 'm11-large-angle-native.html');
  const output = execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 12 * 1024 * 1024 });
  assert.ok(fs.existsSync(file), 'standalone exporter did not create the requested HTML');
  const bytes = fs.readFileSync(file);
  report.standaloneExport = { status: 'BUILT', file: path.relative(ROOT, file),
    bytes: bytes.length, sha256: hash(bytes), stdout: output.trim().slice(-1200) };
  return file;
}
async function runStandalone(browser, file, baseline, report) {
  const spec = LARGE;
  const row = { id: 'native-file-large-display-1920x1080-dpr2', transport: 'offline-file', status: 'HOLD', viewport: spec };
  let opened;
  try {
    opened = await openStandalone(browser, file, spec);
    const { page, errors } = opened;
    const snap = await inspectLayout(page, true, spec);
    await assertLayout(snap, spec, row.id);
    assertStock(snap.frame, row.id);
    assertSamePhysical(row.id + ' vs web compact baseline', snap.frame, baseline);
    const readout = await readDisplayedReadout(page, true);
    assert.ok(readout?.visible && readout.text.length > 0, row.id + ' lacks a visible native standalone M11 readout');
    row.frame = physicalProjection(snap.frame);
    row.readout = readout;
    row.layout = snap.layout;
    row.canvas = { rect: snap.rect, backing: snap.backing, pixelRatio: snap.pixelRatio, view: snap.view };
    row.initialImage = await screenshot(page, 'm11-view-native-file-large-display-initial', report);
    await toggleLayerAndCheck(page, true, row, report, snap, readout);
    await togglePoeAndCheck(page, true, row, report, snap, readout);
    const bigButton = page.getByRole('button', { name: '大屏模式', exact: true });
    assert.equal(await bigButton.count(), 1, row.id + ' standalone big-screen control missing');
    await bigButton.click();
    await page.waitForFunction(() => document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    const big = await readCanvas(page, true);
    assertSamePhysical(row.id + ' standalone big-screen mode', big.frame, snap.frame);
    row.bigScreen = { classEnabled: true, physicalReadoutUnchanged: true,
      layout: (await inspectLayout(page, true, spec)).layout,
      image: await screenshot(page, 'm11-view-native-file-big-screen', report) };
    await bigButton.click();
    await page.waitForFunction(() => !document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
    const afterBig = await readCanvas(page, true);
    assertSamePhysical(row.id + ' after exiting big-screen mode', afterBig.frame, snap.frame);
    row.releasedUi = await assertUiReleased(page, row.id);
    row.finalImage = await screenshot(page, 'm11-view-native-file-large-display-released', report);
    row.errors = errors;
    assert.deepEqual(errors, [], row.id + ' unexpected browser/network errors');
    row.status = 'PASS_M11_NATIVE_FILE_LARGE_DISPLAY_PHYSICS_INVARIANT';
  } catch (error) {
    row.error = String(error?.stack || error);
    try {
      if (opened?.page) row.failureImage = await screenshot(opened.page, 'm11-view-native-file-large-display-HOLD', report);
    } catch {}
  } finally {
    report.rows.push(row);
    if (opened) await opened.context.close();
  }
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M11 view-only gate: native web compact/wide/2x DPR, real app big-screen/presentation, and disconnected standalone large-display rendering; reuse R89 physics/geometry proofs',
    sourceBase: BASE,
    sourceRevision: sourceRevision(),
    reusedEvidence: {
      m11StockDynamicAndGeometry: { run: 48035950820, artifact: 16156067160,
        artifactSha256: 'e598805fe60115217f1ba977a05661d0a051e7a8664a61c395e75629b972b5da',
        sourceCommit: '4b1b0be314479901cd466f14afa332b342ce5c56',
        scope: 'R89 web/file dynamic/physics/direct-input pass for all four previously open M11 rows; no dynamics or geometry repeated here' },
      smallAngleBaseline: { runs: [48019482518, 48020091359],
        scope: 'previously accepted small-angle web/file direct proof reused; not rerun' }
    },
    notRun: [
      'No animation, direct drag, numerical input edit, or physics dynamics replay is performed by this view-only runner.',
      'No strict A-G acceptance or model-level full qualification is claimed.',
      'No hardware, actual classroom display/projector, user device, browser fullscreen OS/display, or BYOK test is claimed.',
      'No other model or excluded module is rendered or exercised.'
    ],
    requestedWebViewports: WIDTHS,
    largeDisplayViewport: LARGE,
    rows: [],
    images: [],
    startedAt: new Date().toISOString()
  };
  let browser, serverInfo, baseline, baselineReadout;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    for (let index = 0; index < WIDTHS.length; index++) {
      const rowStart = report.rows.length;
      await runWebView(browser, serverInfo.origin, WIDTHS[index], baseline, baselineReadout, report);
      if (index === 0) {
        const first = report.rows[rowStart];
        baseline = first?.frame;
        baselineReadout = first?.readout;
        assert.ok(baseline, 'compact web baseline did not produce physics frame');
        assert.ok(baselineReadout, 'compact web baseline did not produce visible readout text');
      }
    }
    await runPresentation(browser, serverInfo.origin, baseline, report);
    const file = exportStandalone(report);
    await runStandalone(browser, file, baseline, report);
  } finally {
    if (browser) await browser.close();
    if (serverInfo) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if (holds.length) {
    console.error('DOT_DIRECT_M11_STOCK_VIEW: HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else {
    console.log('DOT_DIRECT_M11_STOCK_VIEW: PASS (' + report.rows.length + '/' + report.rows.length + ')');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
