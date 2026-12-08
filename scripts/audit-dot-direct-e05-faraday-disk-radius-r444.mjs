// Audit-only E05 Faraday-disk radius-handle case.
// This is a low-voltage ideal classroom model, not a real generator construction guide.
// Uses actual pointer capture on the visible disk-radius handle in Web and file:// hosts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const BASELINE = 'db13f317534835908c8ebb8fcb0ccb41a8a0fa5c';
const MODEL = 'em-wireframe-rotation';
const PRESET = 'faraday-copper-disk';
const runMode = process.argv[2] || 'both';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e05-faraday-disk-radius-r444.mjs [web|offline|both]');
}
if (runMode === 'both') {
  const errors=[];
  for(const phase of ['web','offline']){
    try{execFileSync(process.execPath,[path.resolve(process.argv[1]),phase],{stdio:'inherit',env:process.env});}
    catch(e){errors.push({phase,status:e.status??null});}
  }
  assert.deepEqual(errors,[],'both independent hosts run before parity');
  const web = JSON.parse(fs.readFileSync('artifacts/dot-direct-e05-faraday-disk-web/report.json', 'utf8'));
  const file = JSON.parse(fs.readFileSync('artifacts/dot-direct-e05-faraday-disk-offline/report.json', 'utf8'));
  assert.deepEqual(web.errors, []);
  assert.deepEqual(file.errors, []);
  assert.equal(web.rows.length, 1);
  assert.equal(file.rows.length, 1);
  const comparable = row => ({
    model: row.model,
    preset: row.preset,
    params: row.params,
    oracle: row.oracle,
    expected: row.expected,
    rendered: row.rendered,
    interaction: row.interaction
  });
  assert.deepEqual(comparable(web.rows[0]), comparable(file.rows[0]),
    'real Web and disconnected file:// radius gesture and physical readbacks must match');
  fs.mkdirSync('artifacts/dot-direct-e05-faraday-disk', { recursive: true });
  fs.writeFileSync('artifacts/dot-direct-e05-faraday-disk/summary.json', JSON.stringify({
    source: process.env.GITHUB_SHA || null,
    baseline: BASELINE,
    status: 'PASS_SCOPED',
    scope: [MODEL + ' · ' + PRESET],
    comparison: 'real native t=0 conductor-radius drag, independent disk flux and motional-emf/energy equations match on Web and disconnected file://',
    web: 'artifacts/dot-direct-e05-faraday-disk-web/report.json',
    offline: 'artifacts/dot-direct-e05-faraday-disk-offline/report.json',
    rows: 1,
    errors: []
  }, null, 2));
  console.log('E05 FARADAY-DISK REAL RADIUS GESTURE + FLUX/EMF WEB/FILE: PASS');
  process.exit(0);
}

const offline = runMode === 'offline';
const out = 'artifacts/dot-direct-e05-faraday-disk-' + (offline ? 'offline' : 'web');
const offlineFixture = process.env.PF_E05_FARADAY_DISK_OFFLINE_HTML ||
  'artifacts/direct-offline-html/e05-faraday-copper-disk.html';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const renderedName = 'wireRendered';
const viewName = 'wireView';
const readbackId = (offline ? 'sf-param-' : 'param-slider-') + 'loopSizeL';
const resistanceReadbackId = (offline ? 'sf-param-' : 'param-slider-') + 'resistanceR';
const report = {
  source: process.env.GITHUB_SHA || null,
  baseline: BASELINE,
  host: offline ? 'file:// disconnected SingleFile host' : 'served Web host',
  fixture: offline ? offlineFixture : null,
  scope: [MODEL + ' · ' + PRESET],
  events: [],
  images: [],
  rows: [],
  errors: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();
const close = (a, b, tol = 1e-8) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;

async function readStage(page) {
  return page.getByTestId(canvasId).evaluate((el, names) => {
    const r = el.getBoundingClientRect();
    return {
      frame: JSON.parse(el.dataset[names.rendered] || 'null'),
      view: JSON.parse(el.dataset[names.view] || 'null'),
      rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      cursor: getComputedStyle(el).cursor
    };
  }, { rendered: renderedName, view: viewName });
}

async function takeScreenshot(page, filename) {
  const bytes = await page.screenshot({ path: path.join(out, filename) });
  report.images.push({ file: filename, sha256: createHash('sha256').update(bytes).digest('hex') });
}

function worldToClient(stage, x, y) {
  const v = stage.view;
  assert.ok(v && Number.isFinite(v.scale) && Number.isFinite(v.offsetX) && Number.isFinite(v.offsetY),
    'the actual E05 fitted camera must be published before selecting the radius handle');
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: stage.rect.x + v.width * 0.45 + v.offsetX + x * ppm,
    y: stage.rect.y + v.height * 0.5 + v.offsetY - y * ppm
  };
}

async function openFixture() {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => report.errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') report.errors.push(m.text()); });
  page.on('request', req => {
    if (offline && /^https?:/.test(req.url())) report.errors.push('offline fixture made network request: ' + req.url());
    if (!offline && site && /^https?:/.test(req.url()) && !req.url().startsWith(site.origin + '/')) {
      report.errors.push('non-local Web request: ' + req.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(offlineFixture)).href
      : site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) {
      const card = page.locator('[data-preset-id="' + PRESET + '"]');
      await card.waitFor({ state: 'visible' });
      await card.click();
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
      await page.getByTestId('preset-select').selectOption(PRESET);
    }
    await page.waitForFunction(({ id, name }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(el?.dataset[name] || 'null');
      return d && d.mode === 'faraday-disk' && d.t === 0 &&
        d.magneticB === 1.2 && d.loopSizeL === 1 && d.omegaRadS === 5 &&
        true; // resistanceR is not part of the actual wireRendered snapshot; read it from the authored UI control below.
    }, { id: canvasId, name: renderedName });
    return { ctx, page };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}

try {
  const { ctx, page } = await openFixture();
  try {
    const initial = await readStage(page);
    const stock = initial.frame;
    assert.equal(stock.mode, 'faraday-disk');
    assert.ok(close(stock.t, 0));
    assert.equal(stock.loopSizeL, 1);
    assert.equal(stock.magneticB, 1.2);
    assert.equal(stock.omegaRadS, 5);
    const initialResistanceInput = page.getByTestId(resistanceReadbackId);
    await initialResistanceInput.waitFor({ state: 'attached' });
    const stockResistance = Number(await initialResistanceInput.evaluate(el => el.value));
    assert.ok(close(stockResistance, 0.4), 'actual authored resistance control must show the stock 0.4 Ω; wireRendered does not publish resistanceR');
    assert.ok(close(stock.fluxWb, 1.2 * Math.PI));
    assert.ok(close(stock.emfV, 3));
    assert.ok(close(stock.currentA, 7.5));
    assert.ok(close(stock.emTorqueNm, -4.5));
    assert.ok(close(stock.drivePowerW, 22.5));

    const canvas = page.getByTestId(canvasId);
    await canvas.evaluate(el => {
      window.__e05RadiusEvents = [];
      for (const type of ['pointerdown', 'gotpointercapture', 'pointermove', 'pointerup', 'lostpointercapture']) {
        el.addEventListener(type, ev => window.__e05RadiusEvents.push({
          type, trusted: ev.isTrusted, pointerId: ev.pointerId, pointerType: ev.pointerType,
          button: ev.button, clientX: ev.clientX, clientY: ev.clientY,
          hasCapture: el.hasPointerCapture?.(ev.pointerId) || false
        }), true);
      }
    });

    const from = worldToClient(initial, 1, 0);
    const to = worldToClient(initial, 0.8, 0);
    const hit = await page.evaluate(({ x, y, id }) => ({
      target: document.elementFromPoint(x, y)?.getAttribute('data-testid') || document.elementFromPoint(x, y)?.tagName || null,
      isCanvas: document.elementFromPoint(x, y) === document.querySelector('[data-testid="' + id + '"]')
    }), { x: from.x, y: from.y, id: canvasId });
    assert.ok(hit.isCanvas, 'the true radius endpoint must be on the visible canvas, not blocked by UI');
    await page.mouse.move(from.x, from.y);
    await page.waitForFunction(id => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      return el && getComputedStyle(el).cursor === 'pointer';
    }, canvasId);
    await takeScreenshot(page, 'faraday-disk-stock-radius-handle.png');
    const capturedViews=[];
    await page.mouse.down();
    try { for(let k=1;k<=12;k++){
      const live=await readStage(page), point=worldToClient(live,1-.2*k/12,0);
      await page.mouse.move(point.x,point.y);
      const sample=await readStage(page);
      capturedViews.push({seq:k, radius:sample.frame.loopSizeL,view:sample.view});
    } } finally { await page.mouse.up(); }
    report.capturedViews=capturedViews;

    await page.waitForFunction(({ id, name }) => {
      const el = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(el?.dataset[name] || 'null');
      return d && d.mode === 'faraday-disk' && Math.abs(d.t)<1e-9 && Math.abs(d.loopSizeL-.8)<1e-8;
    }, { id: canvasId, name: renderedName });
    const actual = await readStage(page);
    const frame = actual.frame;
    const input = page.getByTestId(readbackId);
    await input.waitFor({ state: 'attached' });
    const inspectorRadius = Number(await input.evaluate(el => el.value));
    assert.ok(close(inspectorRadius, 0.8), 'the ordinary parameter inspector must show the committed physical disk radius');

    const B = 1.2, radius = 0.8, omega = 5, R = 0.4;
    const flux = B * Math.PI * radius * radius;
    const coefficient = 0.5 * B * radius * radius;
    const emf = coefficient * omega;
    const current = emf / R;
    const torque = -coefficient * current;
    const power = emf * current;
    assert.ok(close(frame.t, 0) && close(frame.angleRad, 0), 'radius geometry is a genuine initial-state edit');
    assert.ok(close(frame.fluxWb, flux), 'disk flux must follow the independently derived πR² magnetic area');
    assert.ok(close(frame.emfV, emf), 'rotating-disk motional emf must follow the independent radial integral ½BωR²');
    assert.ok(close(frame.currentA, current));
    assert.ok(close(frame.emTorqueNm, torque));
    assert.ok(close(frame.drivePowerW, power));
    assert.ok(close(frame.sweptFluxWb, 0), 'no angular sweep has occurred at the actual t=0 initial state');
    assert.ok(close(frame.driveWorkJ, 0) && close(frame.jouleHeatJ, 0));
    assert.ok(close(frame.energyResidualJ, 0));
    assert.ok(emf <= 2, 'this stock geometry adjustment must remain in the explicitly low-voltage classroom range');
    assert.equal(frame.loopSizeL, 0.8);
    assert.equal(frame.magneticB, B);
    assert.equal(frame.omegaRadS, omega);
    const resistanceAfter = Number(await page.getByTestId(resistanceReadbackId).evaluate(el => el.value));
    assert.ok(close(resistanceAfter, R), 'radius edit must preserve the authored 0.4 Ω load control');

    const events = await canvas.evaluate(el => window.__e05RadiusEvents);
    assert.ok(events.some(e => e.type === 'pointerdown' && e.trusted && e.pointerType === 'mouse' && e.button === 0),
      'radius edit must start from a genuine primary mouse-pointer event');
    assert.ok(events.some(e => e.type === 'gotpointercapture' && e.trusted &&
      events.find(d => d.type === 'pointerdown')?.pointerId === e.pointerId && e.hasCapture),
      'the real canvas must capture the radius pointer before dragging');
    assert.ok(events.filter(e => e.type === 'pointermove' && e.trusted).length >= 3,
      'drag must include multiple actual pointer samples, not a direct callback');
    assert.ok(events.some(e => e.type === 'pointerup' && e.trusted && e.pointerType === 'mouse'),
      'radius gesture must finish with the captured real pointer');
    for (const key of ['scale', 'offsetX', 'offsetY']) {
      assert.ok(capturedViews.length===12&&capturedViews.every(sample=>close(sample.view[key],initial.view[key],1e-6)),
        'canvas camera must remain frozen through direct radius edit (' + key + ')');
    }

    await takeScreenshot(page, 'faraday-disk-radius-0_8m-low-voltage.png');
    report.events = events.filter(e => e.trusted);
    report.rows.push({
      model: MODEL,
      preset: PRESET,
      params: { mode: 'faraday-disk', magneticB: B, radiusM: radius, omegaRadS: omega, initialResistanceR: stockResistance, resistanceR: resistanceAfter },
      interaction: { type: 'trusted native mouse-radius drag', control: 'loop-size', requiredLayer: 'conductor',
        fromRadiusM: 1, toRadiusM: radius, inspectorRadiusM: inspectorRadius, initialOnly: true },
      oracle: 'disk area A=πR²; flux Φ=BA; radial motional emf ℰ=∫₀ᴿ(ωrB)dr=½BωR²; I=ℰ/R; τ=−½BωR²I; P=ℰI=I²R',
      expected: { t: 0, loopSizeL: radius, fluxWb: flux, emfV: emf, currentA: current,
        emTorqueNm: torque, drivePowerW: power, sweptFluxWb: 0, driveWorkJ: 0, jouleHeatJ: 0, energyResidualJ: 0 },
      rendered: { t: frame.t, loopSizeL: frame.loopSizeL, fluxWb: frame.fluxWb, emfV: frame.emfV,
        currentA: frame.currentA, emTorqueNm: frame.emTorqueNm, drivePowerW: frame.drivePowerW,
        sweptFluxWb: frame.sweptFluxWb, driveWorkJ: frame.driveWorkJ, jouleHeatJ: frame.jouleHeatJ,
        energyResidualJ: frame.energyResidualJ },
      pointerCapture: { primaryMouse: true, capturedPointerId: events.find(e => e.type === 'gotpointercapture')?.pointerId ?? null },
      cameraBefore: initial.view,
      cameraAfter: actual.view,
      screenshots: report.images.slice(),
      parity: offline ? 'disconnected file:// host' : 'served Web host'
    });
    assert.deepEqual(report.errors, []);
  } finally {
    await ctx.close();
  }
} catch (e) {
  report.error = String(e.stack || e);
  throw e;
} finally {
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise((resolve, reject) =>
    site.server.close(error => error ? reject(error) : resolve()));
}
