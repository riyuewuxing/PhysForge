import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
const mode = offline ? 'file-touch' : 'web-mouse';
const out = 'artifacts/dot-direct-c01-complete-' + (offline ? 'offline' : 'web');
const model = 'comp-rigid-rolling-slip';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
let activePreset = 'unknown';
const report = {
  source: process.env.GITHUB_SHA ?? process.env.GITHUB_COMMIT ?? null,
  mode,
  reused: ['solid-sphere-slip-to-roll / R19 only; no rerun'],
  rows: [],
  images: [],
  errors: [],
  pointers: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();

const gravity = 9.8;
const inertia = { 'solid-sphere': 0.4, 'solid-cylinder': 0.5, 'hollow-sphere': 2 / 3, 'thin-ring': 1 };
const parameterId = key => (offline ? 'sf-param-' : 'param-slider-') + key;

function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ' mismatch: actual=' + actual + ' expected=' + expected + ' tolerance=' + tolerance);
}
function fmt(value, digits = 2) {
  return Number(Number(value).toFixed(digits)).toString();
}
async function readMechanics(page) {
  return await page.getByTestId(canvasId).evaluate((element) => {
    const raw = element.dataset.measuredMechanics;
    return raw ? JSON.parse(raw) : null;
  });
}
async function waitMechanics(page) {
  await page.waitForFunction(({ canvasId }) => {
    const element = document.querySelector('[data-testid="' + canvasId + '"]');
    if (!element?.dataset.measuredMechanics) return false;
    try {
      const data = JSON.parse(element.dataset.measuredMechanics);
      return data.model === 'comp-rigid-rolling-slip' && data.physics && Number.isFinite(data.physics.t);
    } catch { return false; }
  }, { canvasId });
}
async function readParameter(page, key) {
  const field = page.getByTestId(parameterId(key));
  assert.equal(await field.count(), 1, 'expected one model field ' + key);
  return Number(await field.inputValue());
}
async function waitParameter(page, key, expected) {
  await page.waitForFunction(({ id, expected }) => {
    const field = document.querySelector('[data-testid="' + id + '"]');
    return field && Number.isFinite(Number(field.value)) && Math.abs(Number(field.value) - expected) < 1e-8;
  }, { id: parameterId(key), expected });
}
async function screenshot(page, label) {
  const file = label + '.png';
  const bytes = await page.screenshot({ path: out + '/' + file });
  report.images.push({ file, sha256: createHash('sha256').update(bytes).digest('hex') });
}
async function appContext(preset) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    hasTouch: offline,
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const states = new WeakMap();
    Object.defineProperty(window, '__pfAuditCircles', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditText', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditPointers', { value: [], writable: true, configurable: true });
    document.addEventListener('pointerdown', event => {
      window.__pfAuditPointers.push({
        pointerType: event.pointerType,
        target: event.target?.dataset?.testid ?? null,
        time: performance.now()
      });
      if (window.__pfAuditPointers.length > 100) window.__pfAuditPointers.splice(0, 50);
    }, true);
    const state = canvas => states.get(canvas) || { arcs: [], other: false, record: null };
    const beginPath = proto.beginPath;
    const arc = proto.arc;
    const fill = proto.fill;
    const stroke = proto.stroke;
    const fillText = proto.fillText;
    proto.beginPath = function (...args) {
      states.set(this, { arcs: [], other: false, record: null });
      return beginPath.apply(this, args);
    };
    proto.arc = function (x, y, radius, ...args) {
      const current = state(this);
      current.arcs.push({ x, y, radius });
      states.set(this, current);
      return arc.call(this, x, y, radius, ...args);
    };
    for (const name of ['moveTo', 'lineTo', 'rect', 'quadraticCurveTo', 'bezierCurveTo', 'closePath']) {
      const original = proto[name];
      proto[name] = function (...args) {
        const current = state(this);
        if (current.arcs.length) current.other = true;
        states.set(this, current);
        return original.apply(this, args);
      };
    }
    proto.fill = function (...args) {
      const current = state(this);
      if (current.arcs.length === 1 && !current.other) {
        const circle = current.arcs[0];
        const record = {
          testid: this.canvas?.dataset?.testid ?? null,
          x: circle.x,
          y: circle.y,
          radius: circle.radius,
          fill: String(this.fillStyle).toLowerCase(),
          stroke: null,
          lineWidth: null,
          stroked: false,
          time: performance.now()
        };
        window.__pfAuditCircles.push(record);
        if (window.__pfAuditCircles.length > 8000) window.__pfAuditCircles.splice(0, 4000);
        current.record = record;
        states.set(this, current);
      }
      return fill.apply(this, args);
    };
    proto.stroke = function (...args) {
      const current = state(this);
      if (current.record && current.arcs.length === 1 && !current.other) {
        current.record.stroked = true;
        current.record.stroke = String(this.strokeStyle).toLowerCase();
        current.record.lineWidth = this.lineWidth;
        states.set(this, current);
      }
      return stroke.apply(this, args);
    };
    proto.fillText = function (text, ...args) {
      if (this.canvas?.dataset?.testid) {
        window.__pfAuditText.push({
          testid: this.canvas.dataset.testid,
          text: String(text),
          time: performance.now()
        });
        if (window.__pfAuditText.length > 12000) window.__pfAuditText.splice(0, 6000);
      }
      return fillText.call(this, text, ...args);
    };
  });
  page.on('pageerror', error => report.errors.push({ preset, kind: 'pageerror', message: error.message }));
  page.on('request', request => {
    if (/^https?:/.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.errors.push({ preset, kind: 'external-request', url: request.url() });
    }
  });

  const suffix = model + '-' + preset + '.html';
  const fallback = model + '.html';
  let offlineFile = suffix;
  if (offline && !fs.existsSync('artifacts/direct-offline-html/' + offlineFile)) offlineFile = fallback;
  if (offline) {
    await page.goto(pathToFileURL(process.cwd() + '/artifacts/direct-offline-html/' + offlineFile).href);
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + model);
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
  }
  const selector = page.getByTestId('preset-select');
  if (await selector.count()) await selector.selectOption(preset);
  else if (offline) {
    // A named per-preset file is valid only if its own initial live values match the requested stock preset.
    assert.ok(offlineFile === suffix, 'offline fixture lacks preset selector and named preset export: ' + offlineFile);
  } else {
    throw new Error('web model preset selector missing');
  }
  await page.getByTestId(canvasId).waitFor({ state: 'visible' });
  await waitMechanics(page);
  return { context, page, canvas: page.getByTestId(canvasId), offlineFile };
}
async function assertCanvasTarget(page, point) {
  const target = await page.evaluate(({ x, y }) => {
    const element = document.elementFromPoint(x, y);
    return element?.dataset?.testid ?? null;
  }, point);
  assert.equal(target, canvasId, 'direct pointer must hit the real simulation Canvas, found ' + target);
}
async function canvasPoint(canvas, view, world) {
  const rect = await canvas.evaluate(element => element.getBoundingClientRect().toJSON());
  const client = await canvas.evaluate(element => ({ width: element.clientWidth, height: element.clientHeight }));
  const ppm = Math.max(1, Math.min(view.width, view.height)) * 0.24 * view.scale;
  const localX = view.width * 0.45 + view.offsetX + world.x * ppm;
  const localY = view.height * 0.5 + view.offsetY - world.y * ppm;
  return {
    x: rect.left + localX * rect.width / Math.max(1, client.width),
    y: rect.top + localY * rect.height / Math.max(1, client.height)
  };
}
async function refreshPaintedControls(page, canvas) {
  await page.evaluate(() => { window.__pfAuditCircles = []; });
  const rect = await canvas.evaluate(element => element.getBoundingClientRect().toJSON());
  await page.mouse.move(rect.left + rect.width - 3, rect.top + rect.height - 3);
  await page.waitForTimeout(80);
}
async function findPaintedHandle(page, color) {
  await page.waitForFunction(({ canvasId, color }) => (window.__pfAuditCircles || []).some(
    item => item.testid === canvasId && item.stroked && item.fill === color &&
      item.stroke === '#ffffff' && item.radius >= 6 && item.radius <= 16
  ), { canvasId, color });
  const candidates = await page.evaluate(({ canvasId, color }) => {
    const matches = (window.__pfAuditCircles || []).filter(item =>
      item.testid === canvasId && item.stroked && item.fill === color &&
      item.stroke === '#ffffff' && item.radius >= 6 && item.radius <= 16
    );
    const clusters = new Map();
    for (const item of matches) {
      const key = [Math.round(item.x), Math.round(item.y), Math.round(item.radius)].join(':');
      const current = clusters.get(key);
      if (current) current.count++;
      else clusters.set(key, { x: item.x, y: item.y, radius: item.radius, count: 1, last: item.time });
    }
    return [...clusters.values()].sort((a, b) => b.count - a.count);
  }, { canvasId, color });
  assert.ok(candidates.length > 0, 'painted direct handle not found: ' + color);
  assert.ok(candidates[0].count >= 2, 'handle not observed in two paint frames: ' + JSON.stringify(candidates));
  assert.ok(!candidates[1] || candidates[0].count >= candidates[1].count * 1.5,
    'ambiguous painted handle clusters: ' + JSON.stringify(candidates.slice(0, 6)));
  return candidates[0];
}
async function pointerDrag(context, page, canvas, start, end) {
  await assertCanvasTarget(page, start);
  await assertCanvasTarget(page, end);
  const before = await page.evaluate(() => window.__pfAuditPointers.length);
  if (offline) {
    const session = await context.newCDPSession(page);
    let started = false;
    try {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: start.x, y: start.y, id: 1, radiusX: 3, radiusY: 3, force: 1 }]
      });
      started = true;
      await page.waitForTimeout(40);
      for (let step = 1; step <= 10; step++) {
        const ratio = step / 10;
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{
            x: start.x + (end.x - start.x) * ratio,
            y: start.y + (end.y - start.y) * ratio,
            id: 1,
            radiusX: 3,
            radiusY: 3,
            force: 1
          }]
        });
        await page.waitForTimeout(22);
      }
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      started = false;
    } finally {
      if (started) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {});
      await session.detach();
    }
  } else {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
      for (let step = 1; step <= 10; step++) {
        const ratio = step / 10;
        await page.mouse.move(start.x + (end.x - start.x) * ratio, start.y + (end.y - start.y) * ratio, { steps: 1 });
        await page.waitForTimeout(22);
      }
    } finally {
      await page.mouse.up();
    }
  }
  const event = await page.evaluate(({ index, canvasId }) => window.__pfAuditPointers.slice(index).find(item => item.target === canvasId) ?? null, { index: before, canvasId });
  assert.ok(event, 'pointerdown event was not recorded on the canvas');
  assert.equal(event.target, canvasId);
  assert.equal(event.pointerType, offline ? 'touch' : 'mouse', 'browser pointer parity mismatch');
  report.pointers.push({ preset: activePreset, pointerType: event.pointerType, target: event.target, start, end });
}
async function clickControl(page, locator) {
  if (offline) await locator.tap();
  else await locator.click();
}
async function openGroup(page, group, keys) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  assert.equal(await trigger.count(), 1, 'missing direct scalar group ' + group);
  await trigger.waitFor({ state: 'visible' });
  if ((await trigger.getAttribute('aria-expanded')) !== 'true') await clickControl(page, trigger);
  for (const key of keys) {
    const field = page.getByTestId('direct-scalar-value-' + key);
    assert.equal(await field.count(), 1, 'missing scalar group key ' + key);
    await field.waitFor({ state: 'visible' });
  }
  const values = {};
  for (const key of keys) values[key] = await page.getByTestId('direct-scalar-value-' + key).inputValue();
  return { trigger, values };
}
async function closeGroup(page, trigger) {
  if ((await trigger.getAttribute('aria-expanded')) === 'true') await clickControl(page, trigger);
}
async function submitField(page, field) {
  const apply = field.locator('xpath=..').getByRole('button', { name: '应用' });
  if (offline) await apply.tap();
  else await apply.click();
}
async function setScalar(page, group, key, value, select = false) {
  const opened = await openGroup(page, group, [key]);
  const field = page.getByTestId('direct-scalar-value-' + key);
  if (select) await field.selectOption(String(value));
  else await field.fill(String(value));
  await submitField(page, field);
  if (!select) await waitParameter(page, key, Number(value));
  const verify = await openGroup(page, group, [key]);
  assert.equal(verify.values[key], String(value), 'direct scalar did not persist: ' + key);
  await closeGroup(page, verify.trigger);
  return { key, value: String(value) };
}
async function rejectOffGridScalar(page, group, key, invalid, unchanged, validValue) {
  const opened = await openGroup(page, group, [key]);
  const field = page.getByTestId('direct-scalar-value-' + key);
  await field.fill(String(invalid));
  const validity = await field.evaluate(element => ({
    valid: element.checkValidity(),
    stepMismatch: element.validity.stepMismatch,
    min: element.min,
    max: element.max,
    step: element.step
  }));
  assert.equal(validity.stepMismatch, true, 'expected native step rejection for ' + key + ': ' + JSON.stringify(validity));
  assert.equal(validity.valid, false);
  await submitField(page, field);
  await page.waitForTimeout(80);
  close(await readParameter(page, key), unchanged, 1e-8, 'off-grid input must be a no-op for ' + key);
  const stillOpen = page.getByTestId('direct-scalar-value-' + key);
  assert.equal(await stillOpen.count(), 1, 'invalid input unexpectedly closed its group');
  await stillOpen.fill(String(validValue));
  await submitField(page, stillOpen);
  await waitParameter(page, key, validValue);
  const verify = await openGroup(page, group, [key]);
  close(Number(verify.values[key]), validValue, 1e-8, 'valid scalar after off-grid no-op');
  await closeGroup(page, verify.trigger);
  return { key, invalid, valid: validValue, validity };
}
async function geometryDrag(context, page, canvas, color, worldTarget, key, expected) {
  const before=await readMechanics(page);
  const rolling=await canvas.evaluate(el=>JSON.parse(el.dataset.rigidRollingRendered||'null'));
  assert.ok(rolling?.t===0&&rolling.selected,'live painted rolling geometry required');
  const selected=rolling.selected;
  const handle=key==='v0Mps'?{x:rolling.v0*.03,y:1.24-.09}
    : key==='omega0Radps'?{x:-rolling.omega0*rolling.R*.03,y:.91-.09}
    : key==='radiusM'?{x:selected.center.x,y:selected.center.y+selected.radius}
    : selected.trackEnd;
  const start = await canvasPoint(canvas, before, handle);
  if(key==='v0Mps'||key==='omega0Radps'){
    const recorded=rolling.handles[key==='v0Mps'?'v':'omega'];
    const rect=await canvas.boundingBox();
    close(start.x,rect.x+recorded.x,1,'native start and painted speed arrow x');
    close(start.y,rect.y+recorded.y,1,'native start and painted speed arrow y');
  }
  const target = await canvasPoint(canvas, before, worldTarget);
  await pointerDrag(context, page, canvas, start, target);
  await waitParameter(page, key, expected);
  return {
    markerColor: color,
    markerWorld: { x: handle.x, y: handle.y },
    targetWorld: worldTarget,
    start,
    target,
    value: await readParameter(page, key)
  };
}
async function waitForTime(page, atLeast) {
  await page.waitForFunction(({ canvasId, atLeast }) => {
    const element = document.querySelector('[data-testid="' + canvasId + '"]');
    if (!element?.dataset.measuredMechanics) return false;
    const data = JSON.parse(element.dataset.measuredMechanics);
    return data.physics.t >= atLeast;
  }, { canvasId, atLeast }, { timeout: 12000 });
}
async function playPause(page) {
  let button = page.getByTestId('btn-play-pause').first();
  if (await button.count() === 0) button = page.getByTestId('sf-play-pause').first();
  assert.ok(await button.count() > 0, 'play/pause control missing');
  await clickControl(page, button);
  return button;
}
async function playUntil(page, atLeast) {
  const button = await playPause(page);
  try { await waitForTime(page, atLeast); }
  finally { await clickControl(page, button); }
  await page.waitForTimeout(50);
  return await readMechanics(page);
}
async function assertHiddenAtTime(context, page, canvas, group, oldStart, newTargetWorld, key, expected) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  await trigger.waitFor({ state: 'hidden' });
  await page.evaluate(() => { window.__pfAuditCircles = []; });
  const rect = await canvas.evaluate(element => element.getBoundingClientRect().toJSON());
  await page.mouse.move(rect.left + rect.width - 3, rect.top + rect.height - 3);
  await page.waitForTimeout(80);
  const handles = await page.evaluate(({ canvasId }) => (window.__pfAuditCircles || []).filter(item =>
    item.testid === canvasId && item.stroked && item.stroke === '#ffffff' &&
    ['#38bdf8', '#fbbf24', '#4ade80'].includes(item.fill) &&
    item.radius >= 6 && item.radius <= 16
  ).length, { canvasId });
  assert.equal(handles, 0, 'initial direct handles remained painted after time advanced');
  const view = await readMechanics(page);
  const target = await canvasPoint(canvas, view, newTargetWorld);
  await pointerDrag(context, page, canvas, oldStart, target);
  close(await readParameter(page, key), expected, 1e-8, 'stale post-time pointer must not alter ' + key);
}


async function runBackspin() {
  const preset = 'bowling-backspin-return';
  activePreset = preset;
  let setup;
  try {
    setup = await appContext(preset);
    const { context, page, canvas } = setup;
    let live = await readMechanics(page);
    assert.equal(live.model, model);
    close(live.physics.t, 0, 1e-8, 'backspin starts at t=0');
    close(live.physics.v, 4, 1e-8, 'backspin baseline COM speed');
    close(live.physics.omegaR, -14.4, 1e-8, 'backspin baseline omega R');
    close(live.physics.slipSpeed, 18.4, 1e-8, 'backspin baseline signed slip');
    close(await readParameter(page, 'v0Mps'), 4, 1e-8, 'preset v0');
    close(await readParameter(page, 'omega0Radps'), -120, 1e-8, 'preset omega0');
    close(await readParameter(page, 'radiusM'), 0.12, 1e-8, 'preset physical radius');
    assert.equal(await page.getByTestId(parameterId('inclineDeg')).count(), 0,
      'flat mode must not expose inactive inclineDeg');

    const fields = await openGroup(page, 'slip-properties', ['shape', 'massKg', 'muK']);
    assert.deepEqual(fields.values, { shape: 'solid-sphere', massKg: '2', muK: '0.3' });
    assert.equal(await page.getByTestId('direct-scalar-value-radiusM').count(), 0,
      'radius is a real geometry handle, not a duplicate local scalar in flat mode');
    await closeGroup(page, fields.trigger);
    await screenshot(page, 'backspin-preset-t0');

    const velocityDrag = await geometryDrag(context, page, canvas, '#38bdf8',
      { x: 5 * 0.03, y: 1.24 - 0.09 }, 'v0Mps', 5);
    const omegaDrag = await geometryDrag(context, page, canvas, '#fbbf24',
      { x: -(-100) * 0.12 * 0.03, y: 0.91 - 0.09 }, 'omega0Radps', -100);
    const radiusDrag = await geometryDrag(context, page, canvas, '#4ade80',
      { x: 0, y: 0.12 + 0.16 }, 'radiusM', 0.16);

    const offGrid = await rejectOffGridScalar(page, 'slip-properties', 'massKg', 2.25, 2, 2.5);
    const scalarChanges = [];
    scalarChanges.push(await setScalar(page, 'slip-properties', 'shape', 'solid-cylinder', true));
    scalarChanges.push(await setScalar(page, 'slip-properties', 'massKg', 2.5));
    scalarChanges.push(await setScalar(page, 'slip-properties', 'muK', 0.35));

    live = await readMechanics(page);
    const q0 = live.physics;
    const m = 2.5, R = 0.16, c = inertia['solid-cylinder'], v0 = 5, omega0 = -100, mu = 0.35;
    const u0 = v0 - omega0 * R;
    const expectedTc = Math.abs(u0) / (mu * gravity * (1 + 1 / c));
    const expectedVc = (v0 + c * R * omega0) / (1 + c);
    const expectedAlpha = mu * gravity / (c * R);
    const expectedInitialEnergy = 0.5 * m * v0 * v0 + 0.5 * c * m * R * R * omega0 * omega0;
    close(q0.t, 0, 1e-8, 'backspin edited idle frame');
    close(q0.v, v0, 1e-8, 'backspin edited v0');
    close(q0.omegaR, omega0 * R, 1e-8, 'backspin edited omega0 R');
    close(q0.slipSpeed, u0, 1e-8, 'backspin edited u0');
    close(q0.frictionN, -mu * m * gravity, 1e-8, 'backspin kinetic friction');
    close(q0.accelerationMps2, -mu * gravity, 1e-8, 'backspin translational acceleration');
    close(q0.angularMomentumContact, m * R * (v0 + c * R * omega0), 1e-8,
      'backspin initial contact angular momentum');
    close(q0.currentEnergyJ + q0.dissipatedEnergyJ, expectedInitialEnergy, 1e-6,
      'backspin initial energy plus heat');
    assert.ok(expectedTc > v0 / (mu * gravity),
      'chosen case must stop and reverse its COM before the no-slip event');
    assert.ok(expectedVc < 0, 'chosen case must enter reverse rolling');
    await screenshot(page, 'backspin-edited-t0');

    await page.evaluate(() => { window.__pfAuditCircles = []; });
    const reversing = await playUntil(page, 1.6);
    const qr = reversing.physics;
    assert.ok(qr.t >= 1.6 && qr.t < expectedTc - 0.1, 'sample must lie after stop but before rolling lock');
    const expectedVAt = v0 - mu * gravity * qr.t;
    const expectedSlipAt = u0 - mu * gravity * (1 + 1 / c) * qr.t;
    const expectedXAt = v0 * qr.t - 0.5 * mu * gravity * qr.t * qr.t;
    close(qr.v, expectedVAt, 0.04, 'backspin live COM velocity before lock');
    close(qr.slipSpeed, expectedSlipAt, 0.05, 'backspin live contact slip before lock');
    close(qr.x, expectedXAt, 0.06, 'backspin live displacement before lock');
    close(qr.frictionN, -mu * m * gravity, 1e-7, 'backspin live kinetic friction before lock');
    close(qr.accelerationMps2, -mu * gravity, 1e-7, 'backspin live acceleration before lock');
    close(qr.angularMomentumContact, m * R * (v0 + c * R * omega0), 1e-6,
      'backspin conserved contact angular momentum');
    close(qr.currentEnergyJ + qr.dissipatedEnergyJ, expectedInitialEnergy, 1e-5,
      'backspin live energy and analytic heat closure');
    assert.ok(qr.v < 0 && qr.slipSpeed > 0 && qr.x > 0,
      'backspin must reverse COM while contact point still slips forward and x remains positive');
    await screenshot(page, 'backspin-reversing-before-lock');
    await assertHiddenAtTime(context, page, canvas, 'slip-properties',
      omegaDrag.start, { x: 90 * R * 0.03, y: 0.91 - 0.09 }, 'omega0Radps', -100);

    await page.evaluate(() => { window.__pfAuditCircles = []; });
    const locked = await playUntil(page, expectedTc + 0.08);
    const ql = locked.physics;
    assert.ok(ql.t >= expectedTc + 0.08, 'post-event sample time');
    close(ql.v, expectedVc, 2e-5, 'backspin exact hybrid event speed');
    close(ql.omegaR, expectedVc, 2e-5, 'backspin exact rolling contact speed');
    close(ql.slipSpeed, 0, 2e-5, 'backspin post-event no-slip condition');
    close(ql.accelerationMps2, 0, 1e-7, 'backspin horizontal rolling has no acceleration after lock');
    close(ql.currentEnergyJ + ql.dissipatedEnergyJ, expectedInitialEnergy, 1e-5,
      'backspin post-event energy and analytic heat closure');
    const expectedXAtLock = v0 * expectedTc - 0.5 * mu * gravity * expectedTc * expectedTc;
    close(ql.x, expectedXAtLock + expectedVc * (ql.t - expectedTc), 0.06,
      'backspin post-event analytic x');
    await screenshot(page, 'backspin-post-lock');

    const expectedReturnTime = expectedTc + expectedXAtLock / Math.abs(expectedVc);
    const returned = await playUntil(page, expectedReturnTime + 0.15);
    const qx = returned.physics;
    assert.ok(qx.t >= expectedReturnTime + 0.15);
    close(qx.x, expectedXAtLock + expectedVc * (qx.t - expectedTc), 0.06,
      'backspin reverse-roll position after origin crossing');
    assert.ok(qx.x < 0, 'backspin must actually pass back through x=0');
    close(qx.v, expectedVc, 2e-5, 'backspin reverse rolling speed remains constant');
    close(qx.slipSpeed, 0, 2e-5, 'backspin remains in pure rolling');
    await screenshot(page, 'backspin-returned-past-origin');

    report.rows.push({
      model,
      preset,
      status: 'PASS_SCOPED',
      mode,
      baseline: { v0Mps: 4, omega0Radps: -120, radiusM: 0.12, shape: 'solid-sphere', massKg: 2, muK: 0.3 },
      geometry: { velocityDrag, omegaDrag, radiusDrag },
      scalarChanges,
      offGrid,
      physics: {
        editedInputs: { v0Mps: v0, omega0Radps: omega0, radiusM: R, shape: 'solid-cylinder', massKg: m, muK: mu },
        u0,
        transitionTimeExpectedS: expectedTc,
        transitionSpeedExpectedMps: expectedVc,
        comStopTimeS: v0 / (mu * gravity),
        returnToOriginExpectedS: expectedReturnTime,
        initialEnergyJ: expectedInitialEnergy,
        preLock: { t: qr.t, x: qr.x, v: qr.v, u: qr.slipSpeed, frictionN: qr.frictionN },
        postLock: { t: ql.t, x: ql.x, v: ql.v, omegaR: ql.omegaR, u: ql.slipSpeed },
        afterOrigin: { t: qx.t, x: qx.x, v: qx.v, u: qx.slipSpeed }
      }
    });
  } catch (error) {
    report.rows.push({ model, preset, status: 'HOLD', mode, error: String(error?.stack ?? error) });
    if (setup) await screenshot(setup.page, 'backspin-HOLD').catch(() => {});
  } finally {
    if (setup) await setup.context.close();
  }
}

async function runRace() {
  const preset = 'four-rigid-bodies-incline-race';
  activePreset = preset;
  let setup;
  try {
    setup = await appContext(preset);
    const { context, page, canvas } = setup;
    let live = await readMechanics(page);
    assert.equal(live.model, model);
    close(live.physics.t, 0, 1e-8, 'race starts at t=0');
    close(live.physics.x, 0, 1e-8, 'race baseline x');
    close(live.physics.v, 0, 1e-8, 'race starts at rest');
    close(await readParameter(page, 'inclineDeg'), 25, 1e-8, 'race baseline angle');
    close(await readParameter(page, 'radiusM'), 0.12, 1e-8, 'race baseline physical radius');
    close(await readParameter(page, 'massKg'), 1.5, 1e-8, 'race baseline mass');
    assert.equal(await page.getByTestId(parameterId('v0Mps')).count(), 0, 'race must hide inactive v0Mps');
    assert.equal(await page.getByTestId(parameterId('omega0Radps')).count(), 0, 'race must hide inactive omega0Radps');
    assert.equal(await page.getByTestId(parameterId('muK')).count(), 0, 'race must hide inactive kinetic muK');

    const fields = await openGroup(page, 'race-properties', ['shape', 'massKg', 'radiusM']);
    assert.deepEqual(fields.values, { shape: 'solid-sphere', massKg: '1.5', radiusM: '0.12' });
    assert.equal(await page.getByTestId('direct-scalar-value-muK').count(), 0,
      'race scalar group must not expose irrelevant kinetic friction');
    await closeGroup(page, fields.trigger);
    const thetaBaseline = 25 * Math.PI / 180;
    close(live.physics.accelerationMps2, gravity * Math.sin(thetaBaseline) / (1 + inertia['solid-sphere']),
      1e-7, 'race baseline selected-sphere acceleration');
    close(live.physics.requiredStaticMu,
      inertia['solid-sphere'] / (1 + inertia['solid-sphere']) * Math.tan(thetaBaseline),
      1e-7, 'race baseline required static friction');
    await screenshot(page, 'race-preset-t0');

    const origin = { x: -1.35, y: 1.02 };
    const lineLength = 0.78;
    const requestedThetaDegrees = 32;
    const newThetaDegrees = 30;
    const newTheta = newThetaDegrees * Math.PI / 180;
    const requestedTheta = requestedThetaDegrees * Math.PI / 180;
    const angleDrag = await geometryDrag(context, page, canvas, '#fbbf24',
      { x: origin.x + lineLength * Math.cos(requestedTheta), y: origin.y - lineLength * Math.sin(requestedTheta) },
      'inclineDeg', newThetaDegrees);
    assert.equal(await readParameter(page, 'inclineDeg'), 30,
      'off-grid 32-degree track gesture must snap to 30 degrees');

    const offGrid = await rejectOffGridScalar(page, 'race-properties', 'radiusM', 0.13, 0.12, 0.16);
    const scalarChanges = [];
    scalarChanges.push(await setScalar(page, 'race-properties', 'shape', 'thin-ring', true));
    scalarChanges.push(await setScalar(page, 'race-properties', 'massKg', 2.5));
    const current = await openGroup(page, 'race-properties', ['radiusM']);
    close(Number(current.values.radiusM), 0.16, 1e-8, 'race physical radius scalar');
    await closeGroup(page, current.trigger);

    live = await readMechanics(page);
    const q0 = live.physics;
    const m = 2.5, R = 0.16, c = inertia['thin-ring'];
    const a = gravity * Math.sin(newTheta) / (1 + c);
    const requiredMu = c / (1 + c) * Math.tan(newTheta);
    const staticForce = -c / (1 + c) * m * gravity * Math.sin(newTheta);
    close(q0.t, 0, 1e-8, 'edited race idle frame');
    close(q0.v, 0, 1e-8, 'race still starts at rest after scalar changes');
    close(q0.x, 0, 1e-8, 'race still starts at origin after scalar changes');
    close(q0.accelerationMps2, a, 1e-7, 'selected thin-ring ideal-rolling acceleration');
    close(q0.requiredStaticMu, requiredMu, 1e-7, 'selected thin-ring static-friction threshold');
    close(q0.frictionN, staticForce, 1e-7, 'selected thin-ring static friction direction/magnitude');
    close(q0.omegaR, 0, 1e-8, 'race starts with no angular speed');
    await screenshot(page, 'race-edited-t0');

    await page.evaluate(() => { window.__pfAuditCircles = []; });
    const moving = await playUntil(page, 0.6);
    const q = moving.physics;
    assert.ok(q.t >= 0.6);
    close(q.accelerationMps2, a, 1e-7, 'race measured acceleration');
    close(q.x, 0.5 * a * q.t * q.t, 0.04, 'race selected thin-ring x(t)');
    close(q.v, a * q.t, 0.03, 'race selected thin-ring v(t)');
    close(q.omegaR, q.v, 0.03, 'race pure-rolling omega R');
    close(q.slipSpeed, 0, 1e-7, 'race pure rolling');
    close(q.requiredStaticMu, requiredMu, 1e-7, 'race live required static friction');
    close(q.frictionN, staticForce, 1e-6, 'race live static friction');
    close(q.currentEnergyJ, 0, 0.002, 'race total kinetic plus potential energy from rest');

    const outputRows = await page.evaluate(({ canvasId }) =>
      (window.__pfAuditText || []).filter(entry => entry.testid === canvasId).map(entry => entry.text), { canvasId });
    const positionRows = outputRows.filter(text => /^s=[\d.]+ m · v=[\d.]+ m\/s$/.test(text)).slice(-4);
    const accelerationRows = outputRows.filter(text => /^a=[\d.]+ m\/s² · μₛ≥[\d.]+$/.test(text)).slice(-4);
    assert.equal(positionRows.length, 4, 'expected four live painted distance/speed rows');
    assert.equal(accelerationRows.length, 4, 'expected four live painted acceleration/traction rows');
    const shapes = [
      { id: 'solid-sphere', c: 0.4 },
      { id: 'solid-cylinder', c: 0.5 },
      { id: 'hollow-sphere', c: 2 / 3 },
      { id: 'thin-ring', c: 1 }
    ];
    const paintedTimeEstimates = [];
    for (let index = 0; index < shapes.length; index++) {
      const shape = shapes[index];
      const ai = gravity * Math.sin(newTheta) / (1 + shape.c);
      const mu = shape.c / (1 + shape.c) * Math.tan(newTheta);
      assert.equal(accelerationRows[index],
        'a=' + fmt(ai) + ' m/s² · μₛ≥' + fmt(mu, 3),
        'painted physical acceleration/traction row for ' + shape.id);
      const match = positionRows[index].match(/^s=([\d.]+) m · v=([\d.]+) m\/s$/);
      assert.ok(match, 'could not parse painted row for ' + shape.id + ': ' + positionRows[index]);
      const displayedDistance = Number(match[1]);
      const displayedVelocity = Number(match[2]);
      const estimatedTime = displayedVelocity / ai;
      close(displayedDistance, 0.5 * ai * estimatedTime * estimatedTime, 0.012,
        'independent displayed distance for ' + shape.id);
      assert.ok(Math.abs(estimatedTime - q.t) < 0.08,
        'painted ' + shape.id + ' speed must belong to the measured live frame; got t=' + estimatedTime + ' vs ' + q.t);
      paintedTimeEstimates.push(estimatedTime);
    }
    assert.ok(paintedTimeEstimates.every(t => Math.abs(t - q.t) < 0.08),
      'all four painted bodies must share the observed simulation time');
    assert.ok(shapes[0].c < shapes[1].c && shapes[1].c < shapes[2].c && shapes[2].c < shapes[3].c);
    const vRows = positionRows.map(text => Number(text.match(/v=([\d.]+) m\/s$/)[1]));
    assert.ok(vRows[0] > vRows[1] && vRows[1] > vRows[2] && vRows[2] > vRows[3],
      'lighter inertia ratio must be visibly faster at common time');
    const expectedThinRingDistance = 0.5 * a * q.t * q.t;
    close(Number(positionRows[3].match(/^s=([\d.]+)/)[1]), expectedThinRingDistance, 0.012,
      'painted selected thin-ring distance');
    close(Number(positionRows[3].match(/v=([\d.]+)/)[1]), q.v, 0.02,
      'painted selected thin-ring speed');
    await screenshot(page, 'race-four-body-live');

    await page.evaluate(() => { window.__pfAuditCircles = []; });
    const ringOrigin = { x: 1.35, y: -1.03 };
    const formerAngleTarget = {
      x: ringOrigin.x + lineLength * Math.cos(35 * Math.PI / 180),
      y: ringOrigin.y - lineLength * Math.sin(35 * Math.PI / 180)
    };
    const oldStart = angleDrag.start;
    await assertHiddenAtTime(context, page, canvas, 'race-properties', oldStart,
      formerAngleTarget, 'inclineDeg', 30);
    report.rows.push({
      model,
      preset,
      status: 'PASS_SCOPED',
      mode,
      baseline: { scenario: 'incline-race', shape: 'solid-sphere', massKg: 1.5, radiusM: 0.12, inclineDeg: 25 },
      geometry: angleDrag,
      scalarChanges,
      offGrid,
      physics: {
        editedInputs: { shape: 'thin-ring', massKg: m, radiusM: R, requestedInclineDeg: requestedThetaDegrees, snappedInclineDeg: newThetaDegrees },
        inactive: { v0Mps: 'hidden; initialized to zero', omega0Radps: 'hidden; initialized to zero', muK: 'hidden; not used in ideal race' },
        selectedAccelerationMps2: a,
        selectedStaticFrictionN: staticForce,
        selectedRequiredStaticMu: requiredMu,
        live: { t: q.t, x: q.x, v: q.v, omegaR: q.omegaR, frictionN: q.frictionN, energyJ: q.currentEnergyJ },
        paintedRows: { distanceVelocity: positionRows, accelerationAndTraction: accelerationRows, bodyTimeEstimates: paintedTimeEstimates }
      }
    });
  } catch (error) {
    report.rows.push({ model, preset, status: 'HOLD', mode, error: String(error?.stack ?? error) });
    if (setup) await screenshot(setup.page, 'race-HOLD').catch(() => {});
  } finally {
    if (setup) await setup.context.close();
  }
}

try {
  await runBackspin();
  await runRace();
  assert.equal(report.rows.length, 2, 'expected backspin and race cases only; R19 sphere is reused');
  assert.ok(report.rows.every(row => row.status === 'PASS_SCOPED'), JSON.stringify(report.rows));
  assert.deepEqual(report.errors, [], 'unexpected page errors or external requests');
} finally {
  fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
  await browser.close();
  if (site) await new Promise(resolve => site.server.close(resolve));
}
