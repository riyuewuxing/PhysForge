// B1 read-only owner/hit presentation witness.
// Only the approved educational negative-control stock is opened. No input is
// submitted, no play/step/reset occurs, and no trajectory/beam group is used.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const PRODUCT_BASE = '7c15d83a0d898798d590fa0aa914c2d84d22672d';
const PRODUCT_BLOBS = {
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'packages/sim-sdk/src/controlHandles.ts': '27fb029fe8df212b028ec4f9c239353bfa63d46b',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '3aad5d21327169aa22163fa3553b8f52c4a504d3',
  'simulations/em-bounded-magnetic-field/plugin.ts': '535eb0b6796d98f4f475b92e04773aff26622c3e'
};
const offlineHtml = process.env.PF_B1_OFFLINE_HTML || 'artifacts/direct-offline-html/b1-lorentz-work.html';
const output = 'artifacts/dot-codex-b1-readonly-dual';
fs.mkdirSync(output, { recursive: true });
assert.ok(fs.existsSync(offlineHtml), 'runner must provide the disconnected B1 teaching fixture via PF_B1_OFFLINE_HTML');
const site = await startDistServer();
const browser = await launchBrowser();
const report = {
  candidateSource: process.env.GITHUB_SHA || null,
  productBaseline: PRODUCT_BASE,
  productBlobs: PRODUCT_BLOBS,
  testSourceSha256: createHash('sha256').update(fs.readFileSync(fileURLToPath(import.meta.url))).digest('hex'),
  offlineFixture: path.resolve(offlineHtml),
  offlineFixtureSha256: createHash('sha256').update(fs.readFileSync(offlineHtml)).digest('hex'),
  scope: 'Supplemental read-only native field-owner reachability and Bz/T numeric range readback on existing B1 misconception-lorentz-work; one standard 1440x900 CSS viewport; no new acceptance count',
  hosts: [],
  images: [],
  errors: [],
  limits: [
    'No parameter was submitted or changed; no play, step, reset, physics replay, trajectory or beam group was used.',
    'This is not a Lorentz-work physics result and does not assert any beam functionality.',
    'One standard viewport only; responsive, touch, fullscreen, export and hardware acceptance remain NOT_RUN.'
  ]
};
const close = (a, b, eps = 1e-7) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= eps;
async function capture(page, name) {
  const bytes = await page.screenshot({ path: path.join(output, name) });
  report.images.push({ file: name, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function readCanvas(page, id) {
  return page.getByTestId(id).evaluate(el => ({
    viewport: JSON.parse(el.dataset.b1Viewport || 'null'),
    time: Number(el.dataset.b1Time),
    rect: el.getBoundingClientRect().toJSON()
  }));
}
async function readInput(page, testId) {
  const input = page.getByTestId(testId);
  await input.waitFor({ state: 'visible' });
  return Number(await input.inputValue());
}
function project(stage, x, y) {
  assert.ok(stage.viewport && Number.isFinite(stage.viewport.scale) &&
    Number.isFinite(stage.viewport.offsetX) && Number.isFinite(stage.viewport.offsetY),
  'B1 must expose its measured viewport before scene hit projection');
  const k = Math.min(stage.viewport.width, stage.viewport.height) * 0.24 * stage.viewport.scale;
  return {
    x: stage.rect.x + 0.45 * stage.viewport.width + stage.viewport.offsetX + x * k,
    y: stage.rect.y + 0.5 * stage.viewport.height + stage.viewport.offsetY - y * k
  };
}
async function auditHost(host) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline: host.offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => {
    if (host.offline && /^https?:/.test(request.url())) errors.push('unexpected network request from file fixture: ' + request.url());
    if (!host.offline && /^https?:/.test(request.url()) && !request.url().startsWith(site.origin + '/')) {
      errors.push('unexpected external request: ' + request.url());
    }
  });
  const canvasId = host.offline ? 'sf-canvas' : 'simulation-canvas';
  const paramId = key => (host.offline ? 'sf-param-' : 'param-slider-') + key;
  let parameterPanelInitiallyOpen = true;
  let openedParameterPanelForReadback = false;
  let parameterDisclosureInitiallyOpen = true;
  let openedParameterDisclosureForReadback = false;
  try {
    if (host.offline) {
      await page.goto(pathToFileURL(path.resolve(offlineHtml)).href, { waitUntil: 'domcontentloaded' });
      assert.equal(new URL(page.url()).protocol, 'file:', 'standalone witness must remain true file://');
      await page.locator('[data-preset-id="misconception-lorentz-work"]').click();
    } else {
      await page.goto(site.origin + '/PhysForge/?model=builder-composite-em-field');
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'builder-composite-em-field');
      await page.getByTestId('preset-select').selectOption('misconception-lorentz-work');
    }
    await page.waitForFunction(id => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      return !!canvas?.dataset.b1Viewport && Number(canvas.dataset.b1Time) === 0;
    }, canvasId);
    if (!host.offline) {
      const panelToggle = page.getByTestId('rail-btn-parameters');
      await panelToggle.waitFor({ state: 'visible' });
      parameterPanelInitiallyOpen = (await panelToggle.getAttribute('aria-expanded')) === 'true';
      if (!parameterPanelInitiallyOpen) {
        await panelToggle.click();
        await page.waitForFunction(() =>
          document.querySelector('[data-testid="rail-btn-parameters"]')?.getAttribute('aria-expanded') === 'true');
        openedParameterPanelForReadback = true;
      }
      await page.getByTestId('right-control-panel').waitFor({ state: 'visible' });
      const disclosure = page.locator('[data-testid="right-control-panel"] details').first();
      await disclosure.waitFor({ state: 'visible' });
      parameterDisclosureInitiallyOpen = await disclosure.evaluate(el => el.open);
      if (!parameterDisclosureInitiallyOpen) {
        await disclosure.locator('summary').click();
        await page.waitForFunction(() =>
          document.querySelector('[data-testid="right-control-panel"] details')?.open === true);
        openedParameterDisclosureForReadback = true;
      }
    }
    assert.deepEqual(await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio })),
      { width: 1440, height: 900, dpr: 1 });
    const canvas = page.getByTestId(canvasId);
    const initial = await readCanvas(page, canvasId);
    assert.ok(close(initial.time, 0), 'audit starts at the authored initial epoch');
    const fieldScale = await readInput(page, paramId('fieldScale'));
    const magneticFieldZ = await readInput(page, paramId('magneticFieldZ'));
    assert.ok(close(fieldScale, 1.5), 'selected stock must retain its existing fieldScale=1.5');
    await capture(page, host.id + '-initial.png');

    // Hover the existing rectangular field edge only. No pointerdown is sent.
    const edge = project(initial, 1.5, 0.65);
    const edgeHit = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return { id: el?.getAttribute('data-testid') || null, tag: el?.tagName || null };
    }, edge);
    assert.equal(edgeHit.id, canvasId, 'the projected painted field edge must be visible and unobstructed');
    await page.mouse.move(edge.x, edge.y);
    await page.waitForFunction(id =>
      getComputedStyle(document.querySelector('[data-testid="' + id + '"]')).cursor === 'pointer', canvasId);
    const hoverState = await readCanvas(page, canvasId);
    assert.ok(close(hoverState.time, 0));
    for (const key of ['scale', 'offsetX', 'offsetY']) {
      assert.ok(close(hoverState.viewport[key], initial.viewport[key]),
        'read-only hover must preserve camera ' + key);
    }
    assert.ok(close(await readInput(page, paramId('fieldScale')), fieldScale) &&
      close(await readInput(page, paramId('magneticFieldZ')), magneticFieldZ),
    'hover must not alter field inputs');

    // Open only the actual model-local field-region owner, never beam-settings.
    const owner = page.getByTestId('direct-scalar-field-settings');
    await owner.waitFor({ state: 'visible' });
    assert.equal((await owner.textContent() || '').trim(), '场区参数');
    const ownerBox = await owner.boundingBox();
    const canvasBox = await canvas.boundingBox();
    assert.ok(ownerBox && canvasBox && ownerBox.width >= 24 && ownerBox.height >= 28,
      'field-region owner must have a real visible hit area');
    assert.ok(ownerBox.x >= canvasBox.x && ownerBox.y >= canvasBox.y &&
      ownerBox.x + ownerBox.width <= canvasBox.x + canvasBox.width &&
      ownerBox.y + ownerBox.height <= canvasBox.y + canvasBox.height,
    'field-region owner must be inside the scene canvas at the standard viewport');
    const ownerPoint = { x: ownerBox.x + ownerBox.width / 2, y: ownerBox.y + ownerBox.height / 2 };
    const ownerHit = await page.evaluate(({ x, y }) => {
      const el = document.elementFromPoint(x, y);
      return { id: el?.getAttribute('data-testid') || null, tag: el?.tagName || null };
    }, ownerPoint);
    assert.equal(ownerHit.id, 'direct-scalar-field-settings',
      'owner button must be the actual topmost, hittable native target');
    await page.mouse.click(ownerPoint.x, ownerPoint.y);
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="direct-scalar-field-settings"]')?.getAttribute('aria-expanded') === 'true');
    const bz = page.getByTestId('direct-scalar-value-magneticFieldZ');
    await bz.waitFor({ state: 'visible' });
    const readback = await bz.evaluate(el => ({
      value: el.value, min: el.min, max: el.max, step: el.step, type: el.type,
      label: document.querySelector('label[for="' + el.id + '"]')?.textContent?.replace(/\s+/g, ' ').trim() || ''
    }));
    assert.equal(readback.type, 'number');
    assert.deepEqual([readback.min, readback.max, readback.step], ['-4', '4', '0.2']);
    assert.ok(/Bz/.test(readback.label) && /T/.test(readback.label),
      'read-only field owner must retain the Bz name and tesla unit');
    assert.ok(close(Number(readback.value), magneticFieldZ), 'opening the field owner must not change its value');
    await capture(page, host.id + '-field-owner-open.png');

    // Close the owner without touching its editor or applying any value.
    await page.mouse.click(ownerPoint.x, ownerPoint.y);
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="direct-scalar-field-settings"]')?.getAttribute('aria-expanded') === 'false');
    const finalCanvas = await readCanvas(page, canvasId);
    const finalValues = {
      fieldScale: await readInput(page, paramId('fieldScale')),
      magneticFieldZ: await readInput(page, paramId('magneticFieldZ'))
    };
    assert.ok(close(finalCanvas.time, initial.time), 'owner inspection must preserve t=0');
    for (const key of ['scale', 'offsetX', 'offsetY']) {
      assert.ok(close(finalCanvas.viewport[key], initial.viewport[key], 1e-6),
        'owner inspection must preserve camera ' + key);
    }
    assert.deepEqual(finalValues, { fieldScale, magneticFieldZ },
      'read-only owner inspection must preserve all in-scope inputs');
    if (openedParameterDisclosureForReadback) {
      const disclosure = page.locator('[data-testid="right-control-panel"] details').first();
      await disclosure.locator('summary').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="right-control-panel"] details')?.open === false);
    }
    if (openedParameterPanelForReadback) {
      await page.getByTestId('rail-btn-parameters').click();
      await page.waitForFunction(() =>
        document.querySelector('[data-testid="rail-btn-parameters"]')?.getAttribute('aria-expanded') === 'false');
      assert.equal((await page.getByTestId('rail-btn-parameters').getAttribute('aria-expanded')), 'false',
        'readback cleanup must restore the parameter rail to its initial closed state');
    }
    assert.deepEqual(errors, []);
    report.hosts.push({
      host: host.id,
      origin: host.offline ? 'file://' : 'web',
      viewport: { cssWidth: 1440, cssHeight: 900, deviceScaleFactor: 1 },
      preset: 'misconception-lorentz-work',
      sceneEdge: { world: { x: 1.5, y: 0.65 }, client: edge, elementAtPoint: edgeHit.id, hoverCursor: 'pointer', downSent: false },
      owner: { label: '场区参数', box: ownerBox, elementAtCenter: ownerHit.id, field: readback, submitSent: false },
      inputsBeforeAndAfter: { before: { fieldScale, magneticFieldZ }, after: finalValues },
      parameterPanelRestoration: { initiallyOpen: parameterPanelInitiallyOpen, openedForReadback: openedParameterPanelForReadback, restored: !openedParameterPanelForReadback || (await page.getByTestId('rail-btn-parameters').getAttribute('aria-expanded')) === 'false' },
      parameterDisclosureRestoration: { initiallyOpen: parameterDisclosureInitiallyOpen, openedForReadback: openedParameterDisclosureForReadback, restored: !openedParameterDisclosureForReadback || (await page.locator('[data-testid="right-control-panel"] details').first().evaluate(el => !el.open)) },
      timeBeforeAndAfter: { before: initial.time, after: finalCanvas.time },
      cameraUnchanged: true,
      runtimeErrors: errors
    });
  } catch (error) {
    report.errors.push(host.id + ': ' + String(error.stack || error));
    try { await capture(page, host.id + '-HOLD.png'); } catch {}
    throw error;
  } finally {
    await context.close();
  }
}
try {
  for (const host of [{ id: 'web', offline: false }, { id: 'file', offline: true }]) {
    try { await auditHost(host); } catch (error) {
      console.error('B1_DUAL_HOST_ERROR ' + host.id + ' ' + String(error.stack || error));
      /* Keep the failed host receipt and continue the other host. */
    }
  }
  assert.equal(report.hosts.length, 2);
  assert.deepEqual(report.errors, []);
} finally {
  const reportBytes = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(output, 'report.json'), reportBytes);
  console.log('B1_DUAL_REPORT_SHA256 ' + createHash('sha256').update(reportBytes).digest('hex'));
  console.log('B1_DUAL_SCREENSHOT_SHA256 ' + JSON.stringify(report.images));
  console.log('B1_DUAL_REPORT_JSON ' + reportBytes.toString('utf8'));
  await browser.close();
  await new Promise(resolve => site.server.close(resolve));
}
