import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
const host = offline ? 'disconnected-file' : 'web';
const model = 'comp-rigid-rolling-slip';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const out = 'artifacts/dot-direct-c01-stock-view-gates-' + host;
const presets = [
  {
    id: 'bowling-backspin-return',
    scenario: 'flat-bowling-slip',
    shape: 'solid-sphere',
    massKg: 2,
    radiusM: 0.12,
    v0Mps: 4,
    omega0Radps: -120,
    muK: 0.30,
    inclineDeg: 25,
    formulaIds: ['rolling-slip', 'rolling-friction', 'rolling-transition', 'rolling-momentum', 'rolling-heat']
  },
  {
    id: 'four-rigid-bodies-incline-race',
    scenario: 'incline-race',
    shape: 'solid-sphere',
    massKg: 1.5,
    radiusM: 0.12,
    v0Mps: 0,
    omega0Radps: 0,
    muK: 0.30,
    inclineDeg: 25,
    formulaIds: ['rolling-inertia', 'rolling-incline', 'rolling-static', 'rolling-energy']
  }
];
const report = {
  source: process.env.GITHUB_SHA ?? process.env.GITHUB_COMMIT ?? null,
  model,
  host,
  scope: presets.map(row => row.id),
  limits: ['Native browser and disconnected-file test only; physical projector/device acceptance is not claimed', 'DPR2 is separately measured at 1440x900 CSS for each preset'],
  reused: [
    'R19 stock sphere and friction evidence; no repeat',
    'R36 web/file backspin and race physical-event evidence; no repeat',
    'R41 standalone camera gestures; no repeat',
    'R76 exact web/file C01 remaining-input audit; no repeat'
  ],
  rows: [],
  images: [],
  holds: [],
  errors: [],
  network: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();

function close(actual, expected, tol, label) {
  assert.ok(Number.isFinite(actual), label + ' is not finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tol,
    label + ': actual=' + actual + ' expected=' + expected + ' tolerance=' + tol);
}
function intersects(a, b) {
  return Boolean(a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top);
}
async function readFrame(page) {
  return page.getByTestId(canvasId).evaluate(element => ({
    mechanics: element.dataset.measuredMechanics ? JSON.parse(element.dataset.measuredMechanics) : null,
    rolling: element.dataset.rigidRollingRendered ? JSON.parse(element.dataset.rigidRollingRendered) : null
  }));
}
async function waitFrame(page, predicate, label, timeout = 10000) {
  await page.waitForFunction(({ id, predicateText }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas?.dataset.rigidRollingRendered || !canvas?.dataset.measuredMechanics) return false;
    return true;
  }, { id: canvasId, predicateText: label }, { timeout });
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const frame = await readFrame(page);
    if (frame.mechanics && frame.rolling && predicate(frame)) return frame;
    await page.waitForTimeout(25);
  }
  throw new Error('timed out waiting for ' + label + '; last=' + JSON.stringify(await readFrame(page)));
}
async function image(page, name, clip) {
  const path = out + '/' + name + '.png';
  const bytes = await page.screenshot({ path, ...(clip ? { clip } : {}) });
  const digest = createHash('sha256').update(bytes).digest('hex');
  report.images.push({ name, path, sha256: digest, bytes: bytes.length });
  return digest;
}
async function canvasClipHash(page, canvas, name) {
  const box = await canvas.boundingBox();
  assert.ok(box, name + ': canvas bounds missing');
  return image(page, name, { x: box.x, y: box.y, width: box.width, height: box.height });
}
async function pausePaint(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await page.waitForTimeout(80);
}
async function assertViewBounds(page, label) {
  const canvas = page.getByTestId(canvasId);
  const frame = await waitFrame(page, f => f.rolling.viewBounds, label + ' rendered bounds');
  const box = await canvas.boundingBox();
  const r = frame.rolling.viewBounds;
  const m = frame.mechanics;
  assert.ok(box && r, label + ': actual canvas or model view bounds absent');
  assert.ok(r.left >= -1 && r.top >= -1 && r.right <= m.width + 1 && r.bottom <= m.height + 1,
    label + ': physical diagram spills outside canvas: ' + JSON.stringify({ r, width: m.width, height: m.height }));
  close(box.width * m.dpr, await canvas.evaluate(el => el.width), 2.1, label + ' backing width = CSS × DPR');
  close(box.height * m.dpr, await canvas.evaluate(el => el.height), 2.1, label + ' backing height = CSS × DPR');
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  const pageBox = { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
  assert.ok(pageBox.left >= -1 && pageBox.top >= -1 && pageBox.right <= viewport.width + 1 && pageBox.bottom <= viewport.height + 1,
    label + ': canvas is outside browser viewport: ' + JSON.stringify({ pageBox, viewport }));
  return { label, viewport, canvas: box, logical: { width: m.width, height: m.height, dpr: m.dpr }, viewBounds: r };
}
async function appContext(preset, viewport = { width: 1440, height: 900 }, deviceScaleFactor = 1) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    locale: 'zh-CN',
    hasTouch: offline,
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push({ preset, kind: 'pageerror', message: error.message }));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push({ preset, kind: 'console', message: message.text() });
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url())) {
      const allowed = site && request.url().startsWith(site.origin + '/');
      if (!allowed) report.network.push({ preset, url: request.url(), offline });
    }
  });
  page.on('requestfailed', request => {
    if (/^https?:/i.test(request.url())) report.network.push({ preset, failed: true, url: request.url(), offline });
  });
  const named = model + '-' + preset.id + '.html';
  let file = named;
  if (offline && !fs.existsSync('artifacts/direct-offline-html/' + file)) {
    file = model + '.html';
    if (!fs.existsSync('artifacts/direct-offline-html/' + file)) {
      throw new Error('missing disconnected C01 fixture for ' + preset.id);
    }
  }
  if (offline) {
    await page.goto(pathToFileURL(process.cwd() + '/artifacts/direct-offline-html/' + file).href);
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + model);
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
  }
  const selector = page.getByTestId('preset-select');
  if (await selector.count()) {
    await selector.selectOption(preset.id);
  } else if (offline) {
    assert.equal(file, named, 'disconnected fixture without selector must be the exact named preset export');
  } else {
    throw new Error('web C01 preset selector missing');
  }
  const canvas = page.getByTestId(canvasId);
  await canvas.waitFor({ state: 'visible' });
  await waitFrame(page, f => f.rolling.scenario === preset.scenario && f.rolling.t === 0, preset.id + ' initial state');
  return { context, page, canvas, file };
}
async function assertStockReadout(setup, preset) {
  const { page } = setup;
  const frame = await readFrame(page);
  const r = frame.rolling;
  const q = frame.mechanics.physics;
  assert.equal(r.scenario, preset.scenario);
  assert.equal(r.shape, preset.shape);
  close(r.m, preset.massKg, 1e-9, preset.id + ' mass');
  close(r.R, preset.radiusM, 1e-9, preset.id + ' physical radius');
  close(r.v0, preset.v0Mps, 1e-9, preset.id + ' initial translation');
  close(r.omega0, preset.omega0Radps, 1e-9, preset.id + ' initial angular velocity');
  close(r.mu, preset.muK, 1e-9, preset.id + ' stored kinetic friction');
  close(r.t, 0, 1e-9, preset.id + ' remains at reset time');
  if (preset.scenario === 'flat-bowling-slip') {
    close(q.t, 0, 1e-9, 'backspin readout time');
    close(q.v, 4, 1e-8, 'backspin COM velocity output');
    close(q.omegaR, -14.4, 1e-8, 'backspin angular rim velocity output');
    close(q.slipSpeed, 18.4, 1e-8, 'backspin signed contact slip output');
    close(q.frictionN, -preset.muK * preset.massKg * 9.8, 1e-8, 'backspin initial kinetic friction readout');
    close(q.accelerationMps2, -preset.muK * 9.8, 1e-8, 'backspin initial acceleration readout');
  } else {
    const c = 0.4;
    const theta = preset.inclineDeg * Math.PI / 180;
    const a = 9.8 * Math.sin(theta) / (1 + c);
    const muRequired = c / (1 + c) * Math.tan(theta);
    close(q.t, 0, 1e-9, 'race readout time');
    close(q.x, 0, 1e-8, 'race starts at the origin');
    close(q.v, 0, 1e-8, 'race starts at rest');
    close(q.accelerationMps2, a, 1e-7, 'race selected-sphere ideal-roll acceleration readout');
    close(q.requiredStaticMu, muRequired, 1e-7, 'race minimum-static-friction readout');
    close(q.frictionN, -c / (1 + c) * preset.massKg * 9.8 * Math.sin(theta), 1e-7,
      'race static friction readout is uphill and distinct from muK');
    assert.equal(await page.getByTestId(offline ? 'sf-param-v0Mps' : 'param-slider-v0Mps').count(), 0,
      'race does not expose the irrelevant initial speed');
    assert.equal(await page.getByTestId(offline ? 'sf-param-omega0Radps' : 'param-slider-omega0Radps').count(), 0,
      'race does not expose the irrelevant initial spin');
    assert.equal(await page.getByTestId(offline ? 'sf-param-muK' : 'param-slider-muK').count(), 0,
      'race does not misrepresent kinetic friction as a race input');
  }
  const readoutToggle = page.getByTestId('btn-stage-readouts');
  let openedReadouts = false;
  if (await readoutToggle.count() && (await readoutToggle.getAttribute('aria-expanded')) !== 'true') {
    await readoutToggle.click();
    openedReadouts = true;
    await page.getByTestId('stage-formula-values').waitFor({ state: 'visible' });
  }
  const readoutIds = await page.locator('[data-formula-id^="rolling-"]').evaluateAll(nodes =>
    nodes.filter(node => node.getClientRects().length > 0).map(node => node.getAttribute('data-formula-id')));
  for (const id of preset.formulaIds) {
    assert.ok(readoutIds.includes(id), preset.id + ' visible model readout/formula missing: ' + id + '; seen=' + readoutIds.join(','));
  }
  if (openedReadouts) await readoutToggle.click();
  if (preset.scenario === 'flat-bowling-slip') {
    assert.equal(await page.getByTestId(offline ? 'sf-param-inclineDeg' : 'param-slider-inclineDeg').count(), 0,
      'flat-mode backspin must not expose the irrelevant incline parameter');
  }
  return {
    inputs: { scenario: r.scenario, shape: r.shape, massKg: r.m, physicalRadiusM: r.R, v0Mps: r.v0, omega0Radps: r.omega0, muK: r.mu, t: r.t },
    physicsReadout: q,
    visibleFormulaIds: readoutIds,
    viewBounds: r.viewBounds
  };
}
async function mainLayerControl(page) {
  if (offline) return page.getByTestId('sf-layer-main');
  const details = page.locator('[data-testid="right-control-panel"] details').filter({ hasText: '更多参数与图层' }).first();
  await details.waitFor({ state: 'visible' });
  if (!(await details.evaluate(element => element.open))) await details.locator('summary').click();
  return details.locator('input[type="checkbox"]');
}
async function verifyLayerMaskAndRestore(setup, preset) {
  const { page, canvas } = setup;
  const triggerId = preset.scenario === 'flat-bowling-slip' ? 'direct-scalar-slip-properties' : 'direct-scalar-race-properties';
  const anchor = page.getByTestId(triggerId);
  await anchor.waitFor({ state: 'visible' });
  const checkbox = await mainLayerControl(page);
  // Open the inspector section before the baseline. Its DOM/panel overlay is
  // included in screenshot clips, but is not a change to the painted diagram.
  const digestBacking=async()=>createHash('sha256').update(await canvas.evaluate(el=>el.toDataURL('image/png'))).digest('hex');
  await page.mouse.move(3,3);
  await pausePaint(page);
  const before = await readFrame(page);
  const visibleHash = await digestBacking();
  await canvasClipHash(page, canvas, preset.id + '-1440-main-layer-visible');
  assert.equal(await checkbox.count(), 1, preset.id + ' must expose one main display layer control');
  const layerLabel = await checkbox.locator('xpath=..').innerText();
  assert.match(layerLabel, /刚体滚轮与角线速度对照/);
  assert.equal(await checkbox.isChecked(), true);
  await checkbox.uncheck();
  await pausePaint(page);
  assert.equal(await anchor.isVisible(), false, 'main-layer hidden state must hide object-local anchor');
  const hiddenHash = await digestBacking();
  await canvasClipHash(page, canvas, preset.id + '-1440-main-layer-hidden');
  assert.notEqual(hiddenHash, visibleHash, 'hiding physical layer must visibly change the actual canvas');
  await checkbox.check();
  await pausePaint(page);
  assert.equal(await anchor.isVisible(), true, 'restoring main layer must restore anchor');
  await page.mouse.move(3,3);
  await pausePaint(page);
  const restoredHash = await digestBacking();
  await canvasClipHash(page, canvas, preset.id + '-1440-main-layer-restored');
  assert.equal(restoredHash, visibleHash, 'restored main layer should render the exact initial physical view');
  const afterLayer = await readFrame(page);
  assert.deepEqual(afterLayer.mechanics.physics, before.mechanics.physics, 'layer toggle must not change physical readouts');

  if (offline) {
    await page.getByRole('button', { name: 'POE 遮罩', exact: true }).tap();
  } else {
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-poe-mask').click();
    if (await page.getByTestId('btn-strobe').isVisible().catch(() => false)) await page.getByTestId('btn-tools-menu').click();
  }
  const overlay = offline ? page.getByRole('button', { name: /POE 预测阶段/ }) : page.getByTestId('poe-mask-overlay');
  await overlay.waitFor({ state: 'visible' });
  await anchor.waitFor({ state: 'hidden' });
  const masked = await readFrame(page);
  assert.deepEqual(masked.mechanics.physics, before.mechanics.physics, 'mask leaves model readout unchanged');
  await image(page, preset.id + '-1440-prediction-mask');
  if (offline) await overlay.tap();
  else await overlay.getByRole('button', { name: /揭晓观察/ }).click();
  await anchor.waitFor({ state: 'visible' });
  const revealed = await waitFrame(page, f => f.rolling.scenario === preset.scenario && f.rolling.t === 0,
    preset.id + ' post-mask restored state');
  assert.deepEqual(revealed.mechanics.physics, before.mechanics.physics, 'reveal restores the exact physical readout');
  assert.equal(await checkbox.isChecked(), true, 'layer state restored after mask');
  await image(page, preset.id + '-1440-mask-revealed');
  return { layerLabel, visibleHash, hiddenHash, restoredHash, predictionMask: 'masked controls; reveal restores t=0 physical state', readoutBefore: before.mechanics.physics, readoutAfter: revealed.mechanics.physics };
}
async function presentationBounds(page, label) {
  const result = await assertViewBounds(page, label);
  const overlays = await page.evaluate(({ id }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const box = canvas.getBoundingClientRect();
    const r = JSON.parse(canvas.dataset.rigidRollingRendered).viewBounds;
    const rect = element => {
      if (!element || element.getClientRects().length === 0) return null;
      const b = element.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    return {
      canvas: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
      scene: { left: box.left + r.left, top: box.top + r.top, right: box.left + r.right, bottom: box.top + r.bottom },
      title: rect(document.querySelector('[data-testid="fullscreen-title"]')),
      formula: rect(document.querySelector('[data-testid="fullscreen-formula"]')),
      controls: rect(document.querySelector('[data-testid="fullscreen-controls"]')),
      fullscreenElement: document.fullscreenElement?.tagName ?? null,
      fullscreenEnabled: document.fullscreenEnabled
    };
  }, { id: canvasId });
  assert.ok(overlays.title && overlays.controls, label + ': presentation title and controls must be visible');
  for (const key of ['title', 'formula', 'controls']) {
    if (overlays[key]) assert.equal(intersects(overlays.scene, overlays[key]), false,
      label + ': physical diagram overlaps ' + key + ': ' + JSON.stringify(overlays));
  }
  return { ...result, overlays };
}
async function enterNativePresentation(page, preset, label) {
  const button = page.getByTestId('btn-fullscreen-speech');
  await button.waitFor({ state: 'visible' });
  // A real Playwright click supplies transient user activation. A capture-phase
  // harness listener requests browser Fullscreen API while that activation is live;
  // the application button itself still enters its own presentation state.
  await page.evaluate(() => {
    const button = document.querySelector('[data-testid="btn-fullscreen-speech"]');
    if (!button) throw new Error('presentation entry missing');
    window.__pfNativeFullscreenResult = null;
    window.__pfNativeFullscreenPromise = null;
    button.addEventListener('click', () => {
      window.__pfNativeFullscreenPromise = document.documentElement.requestFullscreen({ navigationUI: 'hide' })
        .then(() => ({ ok: true, active: Boolean(document.fullscreenElement), element: document.fullscreenElement?.tagName ?? null }))
        .catch(error => ({ ok: false, name: error?.name ?? 'Error', message: error?.message ?? String(error) }));
    }, { capture: true, once: true });
  });
  await button.click();
  await page.getByTestId('fullscreen-controls').waitFor({ state: 'visible' });
  const native = await page.evaluate(async () => window.__pfNativeFullscreenPromise
    ? await window.__pfNativeFullscreenPromise : { ok: false, name: 'NoFullscreenPromise' });
  if (!native.ok || !native.active) {
    report.holds.push({ preset, label, item: 'browser-native Fullscreen API', evidence: native });
  }
  const bounds = await presentationBounds(page, label);
  if (native.ok) assert.ok(bounds.overlays.fullscreenElement, label + ': native Fullscreen API state did not persist through presentation layout');
  await image(page, label + '-browser-presentation');
  return { native, bounds };
}
async function exitPresentation(page) {
  const exit = page.getByTestId('btn-exit-fullscreen-speech');
  if (await exit.isVisible().catch(() => false)) await exit.click();
  await page.getByTestId('btn-fullscreen-speech').waitFor({ state: 'visible' });
  await page.evaluate(async () => {
    if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen().catch(() => {});
  });
  await page.waitForFunction(() => !document.fullscreenElement);
}
async function verifyWebViewports(setup, preset) {
  const { page, canvas } = setup;
  const regular = {};
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(viewport);
    await pausePaint(page);
    const label = preset.id + '-' + viewport.width + 'x' + viewport.height;
    regular[viewport.width + 'x' + viewport.height] = await assertViewBounds(page, label + '-regular');
    await image(page, label + '-regular');
    const entered = await enterNativePresentation(page, preset.id, label);
    regular[viewport.width + 'x' + viewport.height].presentation = entered;
    await exitPresentation(page);
    const restored = await waitFrame(page, f => f.rolling.scenario === preset.scenario && f.rolling.t === 0,
      label + ' return from presentation');
    assert.equal(restored.rolling.shape, preset.shape);
    close(restored.rolling.v0, preset.v0Mps, 1e-9, label + ' exit preserves v0');
    close(restored.rolling.omega0, preset.omega0Radps, 1e-9, label + ' exit preserves omega0');
    await image(page, label + '-after-presentation-restored');
  }
  return regular;
}
async function verifyOfflineDisplays(setup, preset) {
  const { page, canvas } = setup;
  const outputs = {};
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
    await page.setViewportSize(viewport);
    await pausePaint(page);
    const label = preset.id + '-' + viewport.width + 'x' + viewport.height;
    outputs[viewport.width + 'x' + viewport.height] = await assertViewBounds(page, label + '-disconnected-regular');
    await image(page, label + '-disconnected-regular');
    const entry = page.getByRole('button', { name: '大屏模式', exact: true });
    await entry.waitFor({ state: 'visible' });
    const before = await readFrame(page);
    await entry.tap();
    await page.locator('.big-screen-mode').waitFor({ state: 'visible' });
    const after = await waitFrame(page, f => f.rolling.scenario === preset.scenario && f.rolling.t === 0,
      label + ' disconnected large display');
    assert.deepEqual(after.mechanics.physics, before.mechanics.physics, 'large-display mode does not alter physical state');
    outputs[viewport.width + 'x' + viewport.height].largeDisplay = await assertViewBounds(page, label + '-disconnected-large-display');
    const status = await page.locator('.big-screen-mode').evaluate(el => {
      const b = el.getBoundingClientRect();
      return { bounds: { left: b.left, top: b.top, right: b.right, bottom: b.bottom }, text: el.innerText };
    });
    const viewportBox = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    assert.ok(status.bounds.left >= -1 && status.bounds.top >= -1 && status.bounds.right <= viewportBox.width + 1 &&
      status.bounds.bottom <= viewportBox.height + 1, label + ': large-display container clips outside viewport');
    outputs[viewport.width + 'x' + viewport.height].largeDisplay.container = status;
    await image(page, label + '-disconnected-large-display');
    await entry.tap();
    await page.locator('.big-screen-mode').waitFor({ state: 'detached' });
    const restored = await waitFrame(page, f => f.rolling.scenario === preset.scenario && f.rolling.t === 0,
      label + ' exit disconnected large display');
    assert.deepEqual(restored.mechanics.physics, before.mechanics.physics, 'exit restores the exact model readout');
    await image(page, label + '-disconnected-restored');
  }
  return outputs;
}
async function verifyDpr2(preset) {
  let setup;
  try {
    setup = await appContext(preset, { width: 1440, height: 900 }, 2);
    const readout = await assertStockReadout(setup, preset);
    const bounds = await assertViewBounds(setup.page, preset.id + '-1440x900-dpr2-' + host);
    assert.equal(bounds.logical.dpr, 2, 'DPR2 run must use a real 2x backing store');
    await image(setup.page, preset.id + '-1440x900-dpr2-stock');
    return { status: 'PASS_SCOPED', deviceScaleFactor: 2, cssViewport: { width: 1440, height: 900 }, bounds, readout };
  } finally {
    if (setup) await setup.context.close().catch(() => {});
  }
}
async function runPreset(preset) {
  let setup;
  try {
    setup = await appContext(preset);
    const { page } = setup;
    const readout = await assertStockReadout(setup, preset);
    const row = { preset: preset.id, host, status: 'PENDING', initialReadout: readout };
    await image(page, preset.id + '-1440x900-stock');
    if (offline) {
      row.layerMask = await verifyLayerMaskAndRestore(setup, preset);
      row.display = await verifyOfflineDisplays(setup, preset);
    } else {
      row.layerMask = await verifyLayerMaskAndRestore(setup, preset);
      row.presentation = await verifyWebViewports(setup, preset);
    }
    row.dpr2 = await verifyDpr2(preset);
    const final = await waitFrame(page, f => f.rolling.scenario === preset.scenario && f.rolling.t === 0,
      preset.id + ' final stock restoration');
    assert.equal(final.rolling.shape, preset.shape);
    close(final.rolling.m, preset.massKg, 1e-9, 'final stock mass');
    close(final.rolling.R, preset.radiusM, 1e-9, 'final stock radius');
    close(final.rolling.v0, preset.v0Mps, 1e-9, 'final stock v0');
    close(final.rolling.omega0, preset.omega0Radps, 1e-9, 'final stock omega0');
    row.finalReadout = final.mechanics.physics;
    row.status = report.holds.some(item => item.preset === preset.id) ? 'HOLD_WITH_SCOPED_PASSES' : 'PASS_SCOPED';
    report.rows.push(row);
  } catch (error) {
    report.errors.push({ preset: preset.id, kind: 'audit-failure', message: String(error?.stack ?? error) });
    report.rows.push({ preset: preset.id, host, status: 'HOLD', reason: String(error?.message ?? error) });
  } finally {
    if (setup) await setup.context.close().catch(() => {});
  }
}
try {
  for (const preset of presets) await runPreset(preset);
  if (report.network.length) report.holds.push({ item: offline ? 'disconnected network isolation' : 'web external requests', requests: report.network });
  if (report.rows.length !== presets.length) report.errors.push({ kind: 'scope', expectedRows: presets.length, actualRows: report.rows.length });
} finally {
  report.overallStatus = report.errors.length || report.holds.length || report.rows.some(row => row.status !== 'PASS_SCOPED')
    ? 'HOLD' : 'PASS_SCOPED';
  fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
if (report.overallStatus === 'HOLD') process.exitCode = 1;
