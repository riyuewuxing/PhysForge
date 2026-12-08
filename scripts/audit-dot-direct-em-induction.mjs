import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'web';
if (!['web', 'offline', 'both'].includes(runMode)) throw new Error('Usage: node scripts/audit-dot-direct-em-induction.mjs [web|offline|both]');
if (runMode === 'both') {
  for (const phase of ['web', 'offline']) {
    execFileSync(process.execPath, [path.resolve(process.argv[1]), phase], { stdio: 'inherit', env: process.env });
  }
  const web = JSON.parse(fs.readFileSync('artifacts/dot-direct-em-induction-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/dot-direct-em-induction-offline/report.json', 'utf8'));
  const comparable = report => report.rows.map(row => ({
    model: row.model, preset: row.preset, inputs: row.inputs,
    effectiveL2: row.effectiveL2, expectedA: row.expectedA, renderedA: row.renderedA,
    expected: row.expected, rendered: row.rendered
  }));
  assert.deepEqual(web.errors, []);
  assert.deepEqual(file.errors, []);
  assert.equal(web.rows.length, 2);
  assert.equal(file.rows.length, 2);
  assert.deepEqual(comparable(web), comparable(file), 'web and file:// exports must produce identical input, oracle, and rendered physics results');
  const summary = {
    source: process.env.GITHUB_SHA || null,
    status: 'PASS_SCOPED',
    comparison: 'E04/E05 identical finite inputs, independent analytic oracles, and rendered initial readbacks between web and file://',
    web: 'artifacts/dot-direct-em-induction-web/report.json',
    offline: 'artifacts/dot-direct-em-induction-offline/report.json',
    rows: web.rows.length,
    errors: []
  };
  fs.mkdirSync('artifacts/dot-direct-em-induction', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-em-induction/summary.json', JSON.stringify(summary, null, 2));
  console.log('E04/E05 WEB + FILE PARITY: PASS');
  process.exit(0);
}
const offline = runMode === 'offline';
const out = 'artifacts/dot-direct-em-induction-' + (offline ? 'offline' : 'web');
const offlineE04 = process.env.PF_E04_OFFLINE_HTML || 'artifacts/direct-offline-html/e04.html';
const offlineE05 = process.env.PF_E05_OFFLINE_HTML || 'artifacts/direct-offline-html/e05.html';
fs.mkdirSync(out, { recursive: true });
const report = {
  source: process.env.GITHUB_SHA || null,
  offline,
  fixtureFiles: offline ? { e04: offlineE04, e05: offlineE05 } : null,
  rows: [],
  images: [],
  errors: []
};
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const paramId = key => (offline ? 'sf-param-' : 'param-slider-') + key;
const close = (a, b, tol = 1e-8) => Number.isFinite(a) && Math.abs(a - b) <= tol;

async function open(model, preset, html, touch = false) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    hasTouch: touch,
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && (!site || !r.url().startsWith(site.origin + '/'))) {
      report.errors.push('non-local request: ' + r.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(html)).href
      : site.origin + '/PhysForge/?model=' + encodeURIComponent(model);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.locator('[data-preset-id="' + preset + '"]').click();
    } else {
      await page.waitForFunction(modelId =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === modelId, model);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ id, modelId }) => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(e?.dataset[modelId === 'em-induction-double-rod' ? 'inductionRendered' : 'wireRendered'] || 'null');
      if (!d || d.t !== 0) return false;
      return modelId === 'em-induction-double-rod' ? d.rodMode === 'double' : d.mode === 'rotating-rod';
    }, { id: canvasId, modelId: model });
    return { ctx, page };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}

async function screenshot(page, file) {
  const bytes = await page.screenshot({ path: path.join(out, file) });
  report.images.push({ file, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function readParam(page, key) {
  const field = page.getByTestId(paramId(key));
  await field.waitFor({ state: 'attached' });
  return Number(await field.inputValue());
}
async function editScalar(page, group, key, invalid, valid) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  await trigger.waitFor({ state: 'visible' });
  const box = await trigger.boundingBox();
  assert.ok(box && box.width >= 24 && box.height >= 28, group + ' direct-input control must be actually visible');
  await trigger.click();
  const field = page.getByTestId('direct-scalar-value-' + key);
  await field.waitFor({ state: 'visible' });
  await field.fill(String(invalid));
  assert.equal(await field.evaluate(e => e.validity.valid), false, key + ' must reject its out-of-range value');
  await field.fill(String(valid));
  await screenshot(page, group + '-' + key + '-editor.png');
  await field.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  const inspector = page.getByTestId(paramId(key));
  await page.waitForFunction(({ id, value }) =>
    Number(document.querySelector('[data-testid="' + id + '"]')?.value) === value,
    { id: paramId(key), value: valid });
  assert.equal(Number(await inspector.inputValue()), valid, key + ' inspector must reflect direct edit');
}

async function auditE04() {
  const preset = 'double-rod-momentum-conservation';
  const { ctx, page } = await open('em-induction-double-rod', preset, offlineE04, false);
  try {
    const original=await page.waitForFunction(id=>{
      const e=document.querySelector('[data-testid="'+id+'"]'),d=JSON.parse(e?.dataset.inductionRendered||'null');
      return d?.rodMode==='double'&&d.t===0&&Math.abs(d.current-3.6)<1e-8?d:false;
    },canvasId);
    report.e04Original=await original.jsonValue();
    await editScalar(page, 'rod1-inputs', 'rodResistance1', 3.1, 1.0);
    const p = {};
    for (const key of ['magneticB', 'railWidth', 'railWidth2', 'v1Initial', 'v2Initial', 'resistorR', 'rodResistance1', 'rodResistance2']) {
      p[key] = await readParam(page, key);
    }
    // Exact stock input R=1.5 Ω is off the HTML range lattice (step .2).
    // The range element may report 1.6, not the underlying preset value.
    const stockResistorFromRange=p.resistorR;
    assert.ok(close(stockResistorFromRange,1.5)||close(stockResistorFromRange,1.6));
    p.resistorR=1.5;
    report.e04Sampling={stockResistorFromRange,appliedInputs:p};
    const effectiveL2 = p.railWidth2 > 0 ? p.railWidth2 : p.railWidth;
    const expectedCurrent =
      (p.magneticB * (p.railWidth * p.v1Initial - effectiveL2 * p.v2Initial)) /
      Math.max(p.resistorR + p.rodResistance1 + p.rodResistance2, 1e-4);
    const actual = await page.waitForFunction(({id,expected}) => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(e?.dataset.inductionRendered || 'null');
      return d?.rodMode === 'double' && d.t===0&&Number.isFinite(d.current)&&Math.abs(d.current-expected)<1e-8?d:false;
    },{id:canvasId,expected:expectedCurrent});
    const rendered = await actual.jsonValue();
    assert.ok(close(rendered.magneticB, p.magneticB));
    assert.ok(close(rendered.railWidth, p.railWidth));
    assert.ok(close(rendered.current, expectedCurrent), 'E04 rendered initial current must satisfy the independent motional-emf / series-resistance oracle');
    assert.ok(close(rendered.current, 3.0), 'reference preset with r1=1 Ω should yield 3 A');
    report.rows.push({
      model: 'E04 em-induction-double-rod',
      preset,
      edit: { key: 'rodResistance1', value: p.rodResistance1, rejectedOutOfRange: 3.1 },
      oracle: 'I = B(L1 v1 − L2 v2) / (R + r1 + r2), using L2=L1 when the optional width is 0',
      inputs: p,
      effectiveL2,
      expectedA: expectedCurrent,
      renderedA: rendered.current,
      initialEpoch: rendered.t === 0,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
    await screenshot(page, 'e04-initial-current.png');
  } finally {
    await ctx.close();
  }
}

async function auditE05() {
  const preset = 'rotating-rod-cutting';
  const { ctx, page } = await open('em-wireframe-rotation', preset, offlineE05, false);
  try {
    await editScalar(page, 'field-B', 'magneticB', 3.1, 2.0);
    const p = {};
    for (const key of ['magneticB', 'loopSizeL', 'omegaRadS', 'resistanceR']) p[key] = await readParam(page, key);
    // Exact named rotating-rod fixture R=.5 Ω does not lie on .2-based
    // HTML range steps. The PhysicsSpec/preset stores .5, not .4/.6.
    const rangeResistance=p.resistanceR;
    assert.ok(Math.abs(rangeResistance-.5)<=.100000000001);
    p.resistanceR=.5;
    report.e05Sampling={rangeResistance,appliedInputs:p};
    const expectedEmf = 0.5 * p.magneticB * p.omegaRadS * p.loopSizeL ** 2;
    const expectedCurrent = expectedEmf / Math.max(p.resistanceR, 0.05);
    const expectedTorque = -0.5 * p.magneticB * expectedCurrent * p.loopSizeL ** 2;
    const expectedPower = expectedEmf * expectedCurrent;
    const actual = await page.waitForFunction(({id,expected}) => {
      const e = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(e?.dataset.wireRendered || 'null');
      return d?.mode === 'rotating-rod' && d.t===0&&Number.isFinite(d.emfV)&&Math.abs(d.emfV-expected)<1e-8?d:false;
    },{id:canvasId,expected:expectedEmf});
    const rendered = await actual.jsonValue();
    assert.ok(close(rendered.magneticB, p.magneticB));
    assert.ok(close(rendered.emfV, expectedEmf), 'E05 rendered emf must satisfy the independent rotational motional-emf oracle');
    assert.ok(close(rendered.currentA, expectedCurrent));
    assert.ok(close(rendered.emTorqueNm, expectedTorque));
    assert.ok(close(rendered.drivePowerW, expectedPower));
    assert.ok(close(rendered.emfV, 4.0), 'reference preset with B=2 T should yield 4 V');
    report.rows.push({
      model: 'E05 em-wireframe-rotation',
      preset,
      edit: { key: 'magneticB', value: p.magneticB, rejectedOutOfRange: 3.1 },
      oracle: 'ε = ½BωL²; I=ε/R; τ=−½BIL²; Pdrive=εI',
      inputs: p,
      expected: { emfV: expectedEmf, currentA: expectedCurrent, emTorqueNm: expectedTorque, drivePowerW: expectedPower },
      rendered: { emfV: rendered.emfV, currentA: rendered.currentA, emTorqueNm: rendered.emTorqueNm, drivePowerW: rendered.drivePowerW },
      initialEpoch: rendered.t === 0,
      parity: offline ? 'file:// offline fixture' : 'web fixture'
    });
    await screenshot(page, 'e05-rotating-rod-readback.png');
  } finally {
    await ctx.close();
  }
}

try {
  await auditE04();
  await auditE05();
  assert.equal(report.rows.length, 2);
  assert.deepEqual(report.errors, []);
} catch (e) {
  report.error = String(e.stack ?? e);
  throw e;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise((resolve, reject) =>
    site.server.close(error => error ? reject(error) : resolve()));
}
