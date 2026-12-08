// B1 offline file-origin witness for the existing benign Lorentz-work classroom example.
// Uses real pointer and DirectScalarControls input; never synthesizes model callbacks or edits product code.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const offlineHtml = process.env.PF_B1_OFFLINE_HTML || 'artifacts/direct-offline-html/b1-lorentz-work.html';
const out = 'artifacts/dot-direct-b1-offline';
fs.mkdirSync(out, { recursive: true });
const report = {
  source: process.env.GITHUB_SHA || null,
  host: 'file:// offline fixture',
  fixture: offlineHtml,
  scope: ['B1 misconception-lorentz-work', 'rectangular magnetic-region right-edge direct control', 'field-settings magneticFieldZ scalar'],
  rows: [],
  images: [],
  errors: [],
  limits: ['Time-integrated particle entry/exit and trajectory-history behavior are not asserted by this t=0 input audit.']
};
const browser = await launchBrowser();
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  locale: 'zh-CN',
  offline: true,
  serviceWorkers: 'block'
});
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
page.on('pageerror', error => report.errors.push(error.message));
page.on('console', message => {
  if (message.type() === 'error') report.errors.push(message.text());
});
page.on('request', request => {
  if (/^https?:/.test(request.url())) report.errors.push('unexpected network request while offline: ' + request.url());
});
const canvasId = 'sf-canvas';
const paramId = key => 'sf-param-' + key;
const close = (a, b, tolerance = 1e-7) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;

async function capture(filename) {
  const bytes = await page.screenshot({ path: path.join(out, filename) });
  report.images.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function readStage() {
  return page.getByTestId(canvasId).evaluate(el => {
    const r = el.getBoundingClientRect();
    return {
      view: JSON.parse(el.dataset.b1Viewport || 'null'),
      t: Number(el.dataset.b1Time),
      autoFit: el.dataset.b1AutoFit,
      rect: { x: r.x, y: r.y, width: r.width, height: r.height }
    };
  });
}
function worldToClient(stage, x, y) {
  assert.ok(stage.view && Number.isFinite(stage.view.scale) &&
    Number.isFinite(stage.view.offsetX) && Number.isFinite(stage.view.offsetY),
  'offline stage must expose its actual fitted B1 viewport before attempting the canvas hit');
  const ppm = Math.min(stage.view.width, stage.view.height) * 0.24 * stage.view.scale;
  return {
    x: stage.rect.x + 0.45 * stage.view.width + stage.view.offsetX + x * ppm,
    y: stage.rect.y + 0.5 * stage.view.height + stage.view.offsetY - y * ppm
  };
}
async function waitParam(key, value) {
  await page.waitForFunction(({ id, value }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Number.isFinite(Number(input.value)) && Math.abs(Number(input.value) - value) < 1e-7;
  }, { id: paramId(key), value });
  assert.ok(close(Number(await page.getByTestId(paramId(key)).inputValue()), value),
    key + ' offline inspector must reflect the committed model input');
}
async function waitAtInitialEpoch() {
  await page.waitForFunction(id => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    return c?.dataset.b1Viewport && Number(c.dataset.b1Time) === 0;
  }, canvasId);
}
async function directBoundaryDrag() {
  const initial = await readStage();
  assert.ok(close(initial.t, 0), 'the field-width handle is initial-only and must be grabbed at t=0');
  const from = worldToClient(initial, 1.5, 0.65);
  const to = worldToClient(initial, 1.9, 0.85);
  const top = await page.evaluate(({ x, y, id }) =>
    document.elementFromPoint(x, y)?.getAttribute('data-testid') === id,
  { x: from.x, y: from.y, id: canvasId });
  assert.ok(top, 'the actual right boundary hit must land on the file-origin canvas, not a blocking overlay');
  await page.mouse.move(from.x, from.y);
  await page.waitForFunction(id => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    return el && getComputedStyle(el).cursor === 'pointer';
  }, canvasId);
  await page.mouse.down();
  try {
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await waitParam('fieldScale', 1.9);
    const held = await readStage();
    assert.ok(close(held.t, 0), 'changing the boundary geometry must reset/preserve the exact initial epoch');
    for (const key of ['scale', 'offsetX', 'offsetY']) {
      assert.ok(close(initial.view[key], held.view[key], 1e-6),
        'camera must remain fixed while directly dragging the field edge: ' + key);
    }
    report.boundaryPointer = {
      sourceWorld: { x: 1.5, y: 0.65 },
      targetWorld: { x: 1.9, y: 0.85 },
      actualClientSource: from,
      actualClientTarget: to,
      sourceFieldScaleM: 1.5,
      resultFieldScaleM: 1.9,
      renderedRectangularWidthM: 1.9,
      renderedRectangularHeightM: 1.6 * 1.9,
      measuredViewportUnchanged: true,
      fileOrigin: true
    };
    await capture('b1-offline-right-boundary-held.png');
  } finally {
    await page.mouse.up();
  }
  await waitAtInitialEpoch();
}
async function readVisibleParamText(key) {
  const value = page.getByTestId('param-value-' + key);
  await value.waitFor({ state: 'attached' });
  return (await value.textContent() || '').replace(/\s+/g, ' ').trim();
}

try {
  await page.goto(pathToFileURL(path.resolve(offlineHtml)).href, { waitUntil: 'domcontentloaded' });
  await page.locator('[data-preset-id="misconception-lorentz-work"]').click();
  await waitAtInitialEpoch();
  await waitParam('fieldScale', 1.5);
  await waitParam('magneticFieldZ', 2.4);
  const pre = {
    fieldScaleM: await page.getByTestId(paramId('fieldScale')).inputValue(),
    BzT: await page.getByTestId(paramId('magneticFieldZ')).inputValue(),
    canvasTime: (await readStage()).t
  };
  assert.equal(Number(pre.fieldScaleM), 1.5);
  assert.equal(Number(pre.BzT), 2.4);
  await capture('b1-offline-initial-lorentz-work.png');

  // Same actual right-edge interaction as the R8 web proof; this run stays
  // strictly file:// and requires pointer cursor + a real mouse drag.
  await directBoundaryDrag();
  assert.equal(Number(await page.getByTestId(paramId('fieldScale')).inputValue()), 1.9);

  // Edit a genuine field scalar from the apparatus-local group, then read both
  // the SI unit-bearing inspector and the independently calculated classroom radius.
  const trigger = page.getByTestId('direct-scalar-field-settings');
  await trigger.waitFor({ state: 'visible' });
  const box = await trigger.boundingBox();
  assert.ok(box && box.width >= 24 && box.height >= 28,
    'the file-origin field-settings input must be visibly anchored to the rendered model');
  await trigger.click();
  const local = page.getByTestId('direct-scalar-value-magneticFieldZ');
  await local.waitFor({ state: 'visible' });
  await local.fill('4.5');
  assert.equal(await local.evaluate(el => el.validity.valid), false,
    'the classroom field input must reject an out-of-range value above 4 T');
  await local.fill('3.2');
  await capture('b1-offline-field-local-editor.png');
  await local.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  await waitParam('magneticFieldZ', 3.2);
  await waitAtInitialEpoch();
  assert.ok(close(Number(await page.getByTestId(paramId('fieldScale')).inputValue()), 1.9),
    'editing B must preserve the independent rectangular field width');
  const fieldText = await readVisibleParamText('magneticFieldZ');
  assert.ok(/3\.20?\s*T/.test(fieldText),
    'the native parameter readback must show Bz=3.2 tesla, not merely an unlabelled scalar: ' + fieldText);

  const mass = Number(await page.getByTestId(paramId('mass')).inputValue());
  const charge = Number(await page.getByTestId(paramId('charge')).inputValue());
  const speed = Number(await page.getByTestId(paramId('initialSpeed')).inputValue());
  const B = Number(await page.getByTestId(paramId('magneticFieldZ')).inputValue());
  const fieldScale = Number(await page.getByTestId(paramId('fieldScale')).inputValue());
  const expectedRadiusM = mass * speed / Math.abs(charge * B);
  assert.ok(close(expectedRadiusM, 0.625), 'independent SI oracle for the final classroom values is R=mv/|qB|=0.625 m');

  await page.getByTestId('btn-toggle-formula-values').click();
  const readout = page.locator('[data-testid="formula-card"] [data-formula-id="larmor-r"]');
  await readout.waitFor({ state: 'visible' });
  await page.waitForFunction(() => {
    const e = document.querySelector('[data-testid="formula-card"] [data-formula-id="larmor-r"]');
    return e?.getAttribute('data-source-substituted-latex')?.includes('0.625');
  });
  const formulaTex = await readout.getAttribute('data-source-substituted-latex');
  assert.ok(formulaTex && /0\.625/.test(formulaTex) && /text\{ m\}/.test(formulaTex),
    'the visible formula card must carry the SI-valued larmor radius substitution: ' + formulaTex);
  const after = await readStage();
  assert.ok(close(after.t, 0));
  report.rows.push({
    model: 'builder-composite-em-field (B1)',
    preset: 'misconception-lorentz-work',
    interactions: ['native file-origin right-edge canvas drag', 'apparatus-local magnetic-field scalar editor'],
    inputs: { mode: 'rectangular', family: 'single', fieldScaleM: fieldScale, massKg: mass,
      chargeC: charge, magneticFieldT: B, initialSpeedMps: speed },
    independentOracle: 'R_L = m v / |q B|; 1 kg · 2 m/s / |1 C · 3.2 T| = 0.625 m',
    actualFieldReadback: { parameterLabelUnitText: fieldText, formulaSubstitution: formulaTex },
    expected: { fieldScaleM: 1.9, rectangularWidthM: 1.9, rectangularHeightM: 3.04, larmorRadiusM: expectedRadiusM },
    renderedState: { canvasTime: after.t, fieldScaleM: Number(await page.getByTestId(paramId('fieldScale')).inputValue()),
      magneticFieldT: B, paramText: fieldText, formulaTex },
    layers: { requiredFieldRegionLayerEnabled: true, initialOnlyDirectControl: true },
    fileOrigin: true
  });
  await capture('b1-offline-field-si-and-larmor-readback.png');
  assert.equal(report.rows.length, 1);
  assert.deepEqual(report.errors, []);
} catch (error) {
  report.error = String(error.stack ?? error);
  try { await capture('b1-offline-HOLD.png'); } catch {}
  throw error;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await ctx.close();
  await browser.close();
}
