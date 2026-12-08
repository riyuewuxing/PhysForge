import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const offline = process.argv[2] === 'offline';
const mode = offline ? 'standalone-file-touch' : 'web-browser-mouse-and-touch';
const model = 'comp-rigid-rolling-slip';
const preset = 'solid-sphere-slip-to-roll';
const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
const out = 'artifacts/dot-direct-c01-qualification-' + (offline ? 'offline' : 'web');
const SPEED_SCALE = 0.030;
const report = {
  source: process.env.GITHUB_SHA ?? process.env.GITHUB_COMMIT ?? null,
  model,
  preset,
  mode,
  reused: [
    'R19: baseline sphere friction/transition evidence; deliberately not repeated',
    'R36: backspin and incline-race dynamics; deliberately not repeated',
    'R41 / 4e11351b540bdf84cf8c37d8563ce6c304f10181: standalone background pan, cursor-wheel zoom, two-contact camera pinch, and camera reset; reused without replay'
  ],
  rows: [],
  holds: [],
  errors: [],
  images: [],
  gestures: []
};
fs.mkdirSync(out, { recursive: true });
const site = offline ? null : await startDistServer();
const browser = await launchBrowser();

function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + actual);
  assert.ok(Math.abs(actual - expected) <= tolerance,
    label + ' mismatch: actual=' + actual + ' expected=' + expected + ' tolerance=' + tolerance);
}
function intersect(a, b) {
  return a && b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
async function readFrame(page) {
  return await page.getByTestId(canvasId).evaluate(element => {
    const mechanics = element.dataset.measuredMechanics;
    const rolling = element.dataset.rigidRollingRendered;
    return {
      mechanics: mechanics ? JSON.parse(mechanics) : null,
      rolling: rolling ? JSON.parse(rolling) : null
    };
  });
}
async function waitFrame(page, predicate, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const current = await readFrame(page);
    if (current.mechanics && current.rolling && predicate(current)) return current;
    await page.waitForTimeout(25);
  }
  throw new Error('timed out waiting for ' + label + '; last=' + JSON.stringify(await readFrame(page)));
}
async function readParameter(page, key) {
  const id = offline ? 'sf-param-' + key : 'param-slider-' + key;
  const field = page.getByTestId(id);
  assert.equal(await field.count(), 1, 'expected one active parameter control ' + key);
  return Number(await field.inputValue());
}
async function waitParameter(page, key, expected) {
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    if (Math.abs(await readParameter(page, key) - expected) < 1e-8) return;
    await page.waitForTimeout(20);
  }
  throw new Error('parameter did not reach ' + key + '=' + expected);
}
async function screenshot(page, name) {
  const file = name + '.png';
  const bytes = await page.screenshot({ path: out + '/' + file, fullPage: false });
  report.images.push({ file, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length });
}
async function appContext(viewport, deviceScaleFactor = 1) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    locale: 'zh-CN',
    hasTouch: true,
    offline,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.addInitScript(({ canvasId }) => {
    Object.defineProperty(window, '__pfAuditCircles', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditSegments', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditPointers', { value: [], writable: true, configurable: true });
    Object.defineProperty(window, '__pfAuditPointerLifecycle', { value: [], writable: true, configurable: true });
    document.addEventListener('pointerdown', event => {
      window.__pfAuditPointers.push({
        pointerId: event.pointerId,
        pointerType: event.pointerType,
        target: event.target?.dataset?.testid ?? null,
        time: performance.now()
      });
      if (window.__pfAuditPointers.length > 200) window.__pfAuditPointers.splice(0, 100);
    }, true);
    for (const type of ['pointercancel', 'lostpointercapture', 'pointerup']) {
      document.addEventListener(type, event => {
        if (event.target?.dataset?.testid === canvasId) {
          window.__pfAuditPointerLifecycle.push({
            type,
            pointerId: event.pointerId,
            pointerType: event.pointerType,
            time: performance.now()
          });
        }
      }, true);
    }

    const ctxState = new WeakMap();
    const proto = CanvasRenderingContext2D.prototype;
    const original = {
      beginPath: proto.beginPath,
      arc: proto.arc,
      moveTo: proto.moveTo,
      lineTo: proto.lineTo,
      fill: proto.fill,
      stroke: proto.stroke
    };
    const state = ctx => ctxState.get(ctx) || { arcs: [], other: false, fillRecord: null, last: null, segments: [] };
    proto.beginPath = function (...args) {
      ctxState.set(this, { arcs: [], other: false, fillRecord: null, last: null, segments: [] });
      return original.beginPath.apply(this, args);
    };
    proto.arc = function (x, y, radius, ...args) {
      const current = state(this);
      current.arcs.push({ x, y, radius });
      ctxState.set(this, current);
      return original.arc.call(this, x, y, radius, ...args);
    };
    for (const name of ['rect', 'quadraticCurveTo', 'bezierCurveTo', 'closePath']) {
      const base = proto[name];
      proto[name] = function (...args) {
        const current = state(this);
        if (current.arcs.length) current.other = true;
        ctxState.set(this, current);
        return base.apply(this, args);
      };
    }
    proto.moveTo = function (x, y, ...args) {
      const current = state(this);
      current.last = { x, y };
      ctxState.set(this, current);
      return original.moveTo.call(this, x, y, ...args);
    };
    proto.lineTo = function (x, y, ...args) {
      const current = state(this);
      if (current.last) current.segments.push({ from: current.last, to: { x, y } });
      current.last = { x, y };
      ctxState.set(this, current);
      return original.lineTo.call(this, x, y, ...args);
    };
    proto.fill = function (...args) {
      const current = state(this);
      if (this.canvas?.dataset?.testid === canvasId && current.arcs.length === 1 && !current.other) {
        const circle = current.arcs[0];
        const record = {
          testid: canvasId,
          x: circle.x,
          y: circle.y,
          radius: circle.radius,
          fill: String(this.fillStyle).toLowerCase(),
          stroke: null,
          stroked: false,
          time: performance.now()
        };
        window.__pfAuditCircles.push(record);
        if (window.__pfAuditCircles.length > 12000) window.__pfAuditCircles.splice(0, 6000);
        current.fillRecord = record;
        ctxState.set(this, current);
      }
      return original.fill.apply(this, args);
    };
    proto.stroke = function (...args) {
      const current = state(this);
      if (this.canvas?.dataset?.testid === canvasId) {
        if (current.fillRecord && current.arcs.length === 1 && !current.other) {
          current.fillRecord.stroked = true;
          current.fillRecord.stroke = String(this.strokeStyle).toLowerCase();
        }
        for (const segment of current.segments) {
          window.__pfAuditSegments.push({
            from: segment.from,
            to: segment.to,
            stroke: String(this.strokeStyle).toLowerCase(),
            width: this.lineWidth,
            time: performance.now()
          });
        }
        if (window.__pfAuditSegments.length > 24000) window.__pfAuditSegments.splice(0, 12000);
      }
      return original.stroke.apply(this, args);
    };
  }, { canvasId });

  page.on('pageerror', error => report.errors.push({ mode, kind: 'pageerror', message: error.message }));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push({ mode, kind: 'console', message: message.text() });
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.errors.push({ mode, kind: 'external-request', url: request.url() });
    }
  });

  const suffix = model + '-' + preset + '.html';
  let offlineFile = suffix;
  if (offline && !fs.existsSync('artifacts/direct-offline-html/' + offlineFile)) {
    const fallback = model + '.html';
    if (fs.existsSync('artifacts/direct-offline-html/' + fallback)) offlineFile = fallback;
    else throw new Error('missing standalone C01 preset export: artifacts/direct-offline-html/' + suffix);
  }
  if (offline) {
    await page.goto(pathToFileURL(process.cwd() + '/artifacts/direct-offline-html/' + offlineFile).href);
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + model);
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
  }

  const selector = page.getByTestId('preset-select');
  if (await selector.count()) {
    await selector.selectOption(preset);
  } else if (offline) {
    assert.equal(offlineFile, suffix,
      'standalone fallback must expose a preset selector; do not silently accept another preset');
  } else {
    throw new Error('web preset selector missing');
  }
  await page.getByTestId(canvasId).waitFor({ state: 'visible' });
  await waitFrame(page, frame => frame.rolling.scenario === 'flat-bowling-slip', 'initial rolling frame');
  return { context, page, canvas: page.getByTestId(canvasId), offlineFile };
}
async function pagePointForCanvasLocal(canvas, point) {
  const geometry = await canvas.evaluate(element => ({
    rect: element.getBoundingClientRect().toJSON(),
    clientWidth: element.clientWidth,
    clientHeight: element.clientHeight
  }));
  return {
    x: geometry.rect.left + point.x * geometry.rect.width / Math.max(1, geometry.clientWidth),
    y: geometry.rect.top + point.y * geometry.rect.height / Math.max(1, geometry.clientHeight)
  };
}
async function pagePointForWorld(canvas, frame, point) {
  const m = frame.mechanics;
  const ppm = Math.max(1, Math.min(m.width, m.height)) * 0.24 * m.scale;
  return await pagePointForCanvasLocal(canvas, {
    x: m.width * 0.45 + m.offsetX + point.x * ppm,
    y: m.height * 0.5 + m.offsetY - point.y * ppm
  });
}
async function assertCanvasTarget(page, point) {
  const target = await page.evaluate(({ x, y }) => {
    return document.elementFromPoint(x, y)?.dataset?.testid ?? null;
  }, point);
  assert.equal(target, canvasId, 'pointer coordinate must hit the real C01 Canvas, got ' + target);
}
async function waitCanvasPaint(page, canvas) {
  const viewport = page.viewportSize();
  assert.ok(viewport, 'missing C01 browser viewport');
  const width = await canvas.evaluate(element => element.width);
  await page.setViewportSize({ width: viewport.width + 36, height: viewport.height });
  await page.waitForFunction(({id,width}) => document.querySelector('[data-testid="'+id+'"]')?.width !== width, {id: canvasId, width});
  await page.evaluate(() => { window.__pfAuditCircles = []; });
  await page.setViewportSize(viewport);
  await page.waitForFunction(({id,width}) => document.querySelector('[data-testid="'+id+'"]')?.width === width, {id: canvasId, width});
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
async function handleCounts(page) {
  return await page.evaluate(({ canvasId }) => {
    const colors = ['#38bdf8', '#fbbf24', '#4ade80'];
    return (window.__pfAuditCircles || []).filter(item =>
      item.testid === canvasId &&
      item.stroked &&
      item.stroke === '#ffffff' &&
      colors.includes(item.fill) &&
      item.radius >= 2 &&
      item.radius <= 16
    ).length;
  }, { canvasId });
}
async function handlePoint(page, canvas, frame, key) {
  const rolling = frame.rolling;
  if (key === 'v0Mps' || key === 'omega0Radps') {
    const local = key === 'v0Mps' ? rolling.handles.v : rolling.handles.omega;
    return await pagePointForCanvasLocal(canvas, local);
  }
  if (key === 'radiusM') {
    return await pagePointForWorld(canvas, frame, {
      x: rolling.selected.center.x,
      y: rolling.selected.center.y + rolling.selected.radius
    });
  }
  throw new Error('unknown geometry key ' + key);
}
async function touchDrag(context, page, start, end, label) {
  const before = await page.evaluate(() => window.__pfAuditPointers.length);
  const session = await context.newCDPSession(page);
  let started = false;
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: start.x, y: start.y, id: 11, radiusX: 4, radiusY: 4, force: 1 }]
    });
    started = true;
    await page.waitForTimeout(35);
    for (let step = 1; step <= 10; step++) {
      const ratio = step / 10;
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{
          x: start.x + (end.x - start.x) * ratio,
          y: start.y + (end.y - start.y) * ratio,
          id: 11,
          radiusX: 4,
          radiusY: 4,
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
  const event = await page.evaluate(({ index, canvasId }) => {
    return window.__pfAuditPointers.slice(index).find(item => item.target === canvasId) ?? null;
  }, { index: before, canvasId });
  assert.ok(event, label + ': missing Canvas pointerdown');
  assert.equal(event.target, canvasId);
  assert.equal(event.pointerType, 'touch', label + ': expected independent browser touch pointer');
  report.gestures.push({ label, pointerType: event.pointerType, start, end });
}
async function mouseDrag(page, start, end, label) {
  await assertCanvasTarget(page, start);
  await assertCanvasTarget(page, end);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  try {
    for (let step = 1; step <= 10; step++) {
      const ratio = step / 10;
      await page.mouse.move(start.x + (end.x - start.x) * ratio, start.y + (end.y - start.y) * ratio, { steps: 1 });
      await page.waitForTimeout(20);
    }
  } finally {
    await page.mouse.up();
  }
  report.gestures.push({ label, pointerType: 'mouse', start, end });
}
async function geometryDrag(setup, key, targetWorld, expected) {
  const { context, page, canvas } = setup;
  const before = await readFrame(page);
  assert.equal(before.rolling.t, 0, key + ' direct manipulation must start at t=0');
  const start = await handlePoint(page, canvas, before, key);
  const target = await pagePointForWorld(canvas, before, targetWorld);
  await assertCanvasTarget(page, start);
  await assertCanvasTarget(page, target);
  if (offline) await touchDrag(context, page, start, target, 'geometry-' + key);
  else await mouseDrag(page, start, target, 'geometry-' + key);
  await waitParameter(page, key, expected);
  const after = await waitFrame(page, frame => Math.abs(frame.rolling[key === 'v0Mps' ? 'v0' : key === 'omega0Radps' ? 'omega0' : 'R'] - expected) < 1e-8,
    'live geometry value ' + key);
  return {
    key,
    start,
    target,
    expected,
    parameter: await readParameter(page, key),
    rendered: key === 'v0Mps' ? after.rolling.v0 : key === 'omega0Radps' ? after.rolling.omega0 : after.rolling.R,
    t: after.rolling.t
  };
}
async function openGroup(page, keys) {
  const trigger = page.getByTestId('direct-scalar-slip-properties');
  await trigger.waitFor({ state: 'visible', timeout: 6000 });
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  const values = {};
  for (const key of keys) {
    const field = page.getByTestId('direct-scalar-value-' + key);
    assert.equal(await field.count(), 1, 'missing object-local scalar ' + key);
    await field.waitFor({ state: 'visible' });
    values[key] = await field.inputValue();
  }
  return { trigger, values };
}
async function closeGroup(page, trigger) {
  if (await trigger.getAttribute('aria-expanded') === 'true') await trigger.click();
}
async function applyScalar(page, key, value, isSelect = false) {
  const opened = await openGroup(page, [key]);
  const field = page.getByTestId('direct-scalar-value-' + key);
  if (isSelect) await field.selectOption(String(value));
  else await field.fill(String(value));
  const apply = field.locator('xpath=..').getByRole('button', { name: '应用' });
  await apply.click();
  if (!isSelect) await waitParameter(page, key, Number(value));
  const expectedKey = key === 'massKg' ? 'm' : key === 'muK' ? 'mu' : key;
  await waitFrame(page, frame => isSelect
    ? frame.rolling.shape === value
    : Math.abs(frame.rolling[expectedKey] - Number(value)) < 1e-8, 'scalar ' + key + ' commit');
  return { key, value: String(value) };
}
async function inspectInitialPreset(setup) {
  const { page } = setup;
  const initial = await waitFrame(page, frame =>
    frame.rolling.scenario === 'flat-bowling-slip' && Math.abs(frame.rolling.t) < 1e-9,
    'first C01 preset loaded');
  const r = initial.rolling;
  assert.equal(r.shape, 'solid-sphere');
  close(r.m, 2, 1e-9, 'initial sphere mass');
  close(r.R, 0.12, 1e-9, 'initial sphere radius');
  close(r.v0, 7, 1e-9, 'initial sphere v0');
  close(r.omega0, 0, 1e-9, 'initial sphere omega0');
  close(r.mu, 0.25, 1e-9, 'initial sphere muK');
  close(r.theta, 0, 1e-9, 'initial sphere theta');
  close(initial.mechanics.physics.slipSpeed, 7, 1e-8, 'initial signed contact-point slip');
  close(r.q.I, 0.4 * 2 * 0.12 * 0.12, 1e-9, 'sphere inertia output');
  assert.equal(await page.getByTestId(offline ? 'sf-param-inclineDeg' : 'param-slider-inclineDeg').count(), 0,
    'inactive flat-mode incline must not be exposed');
  assert.equal(await page.getByTestId('direct-scalar-value-radiusM').count(), 0,
    'radius remains a real body geometry handle, not a duplicated scalar');
  const fields = await openGroup(page, ['shape', 'massKg', 'muK']);
  assert.deepEqual(fields.values, { shape: 'solid-sphere', massKg: '2', muK: '0.25' });
  const shapeOptions = await page.getByTestId('direct-scalar-value-shape').locator('option').evaluateAll(nodes =>
    nodes.map(node => node.value));
  assert.deepEqual(shapeOptions, ['solid-sphere', 'solid-cylinder', 'hollow-sphere', 'thin-ring']);
  const massContract = await page.getByTestId('direct-scalar-value-massKg').evaluate(node => ({
    min: node.min, max: node.max, step: node.step, type: node.type
  }));
  const frictionContract = await page.getByTestId('direct-scalar-value-muK').evaluate(node => ({
    min: node.min, max: node.max, step: node.step, type: node.type
  }));
  assert.deepEqual(massContract, { min: '0.5', max: '10', step: '0.5', type: 'number' });
  assert.deepEqual(frictionContract, { min: '0', max: '0.8', step: '0.05', type: 'number' });
  await closeGroup(page, fields.trigger);
  return {
    initial: { v0: r.v0, omega0: r.omega0, radius: r.R, mass: r.m, shape: r.shape, muK: r.mu },
    shapeOptions,
    massContract,
    frictionContract,
    initialMechanics: initial.mechanics.physics
  };
}
async function testGeometryAndScalar(setup) {
  const geometry = [];
  geometry.push(await geometryDrag(setup, 'radiusM',
    { x: 0, y: 0.12 + 0.14 }, 0.14));
  if (offline) {
    const undo=setup.page.getByTestId('sf-rolling-undo'), redo=setup.page.getByTestId('sf-rolling-redo');
    await undo.tap();
    await waitParameter(setup.page,'radiusM',.12);
    await waitFrame(setup.page,f=>Math.abs(f.rolling.R-.12)<1e-8&&f.rolling.t===0,'one Undo reverses the entire native drag');
    assert.equal(await undo.isDisabled(),true,'a multipoint drag must create exactly one history entry');
    assert.equal(await setup.page.locator('[data-preset-id="'+preset+'"]').getAttribute('aria-pressed'),'true','undo restores honest stock selection');
    await redo.tap();
    await waitParameter(setup.page,'radiusM',.14);
    await waitFrame(setup.page,f=>Math.abs(f.rolling.R-.14)<1e-8&&f.rolling.t===0,'one Redo restores the complete drag');
    assert.equal(await redo.isDisabled(),true,'no intermediate drag redo remains');
    report.gestures.push({label:'file-radius-drag-is-one-undoable-transaction',restoredRadiusM:.12,redoneRadiusM:.14});
  }
  geometry.push(await geometryDrag(setup, 'v0Mps',
    { x: -3 * SPEED_SCALE, y: 1.24 - 0.09 }, -3));
  geometry.push(await geometryDrag(setup, 'v0Mps',
    { x: 8.5 * SPEED_SCALE, y: 1.24 - 0.09 }, 8.5));
  geometry.push(await geometryDrag(setup, 'omega0Radps',
    { x: -(-20) * 0.14 * SPEED_SCALE, y: 0.91 - 0.09 }, -20));
  geometry.push(await geometryDrag(setup, 'omega0Radps',
    { x: -(50) * 0.14 * SPEED_SCALE, y: 0.91 - 0.09 }, 50));

  await applyScalar(setup.page, 'shape', 'thin-ring', true);
  let frame = await readFrame(setup.page);
  close(frame.rolling.q.I, 1 * frame.rolling.m * frame.rolling.R * frame.rolling.R, 1e-8,
    'thin-ring I=mcR² input-to-output');
  await applyScalar(setup.page, 'shape', 'solid-cylinder', true);
  frame = await readFrame(setup.page);
  close(frame.rolling.q.I, 0.5 * frame.rolling.m * frame.rolling.R * frame.rolling.R, 1e-8,
    'solid-cylinder I=mcR² input-to-output');

  const opened = await openGroup(setup.page, ['massKg']);
  const mass = setup.page.getByTestId('direct-scalar-value-massKg');
  await mass.fill('2.25');
  const invalid = await mass.evaluate(node => ({
    valid: node.checkValidity(),
    stepMismatch: node.validity.stepMismatch,
    min: node.min, max: node.max, step: node.step
  }));
  assert.equal(invalid.valid, false, 'off-grid mass must be rejected natively');
  assert.equal(invalid.stepMismatch, true);
  await mass.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  close(await readParameter(setup.page, 'massKg'), 2, 1e-9, 'invalid off-grid mass no-op');
  assert.equal(await setup.page.getByTestId('direct-scalar-value-massKg').count(), 1,
    'invalid mass must leave the editor open');
  await mass.fill('2.5');
  await mass.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  await waitParameter(setup.page, 'massKg', 2.5);
  await waitFrame(setup.page, f => Math.abs(f.rolling.m - 2.5) < 1e-8, 'mass changes rendered state');
  await closeGroup(setup.page, opened.trigger);

  if (!offline) {
    await setup.page.getByTestId('btn-tools-menu').click();
    const undo = setup.page.getByTestId('btn-undo');
    const redo = setup.page.getByTestId('btn-redo');
    assert.equal(await undo.isDisabled(), false, 'direct scalar commit must be undoable');
    await undo.click();
    await waitParameter(setup.page, 'massKg', 2);
    await waitFrame(setup.page, f => Math.abs(f.rolling.m - 2) < 1e-8, 'undo restores exact mass');
    assert.equal(await redo.isDisabled(), false, 'undo must enable redo');
    await redo.click();
    await waitParameter(setup.page, 'massKg', 2.5);
    await waitFrame(setup.page, f => Math.abs(f.rolling.m - 2.5) < 1e-8, 'redo restores exact mass');
    await setup.page.getByTestId('btn-tools-menu').click();
  } else {
    const undo = setup.page.getByTestId('sf-rolling-undo');
    const redo = setup.page.getByTestId('sf-rolling-redo');
    assert.equal(await undo.isDisabled(), false, 'direct standalone scalar commit must be undoable');
    await undo.tap();
    await waitParameter(setup.page, 'massKg', 2);
    await waitFrame(setup.page, f => Math.abs(f.rolling.m - 2) < 1e-8 && f.rolling.t === 0, 'native undo restores exact initial mass');
    assert.equal(await redo.isDisabled(), false, 'standalone undo must enable redo');
    await redo.tap();
    await waitParameter(setup.page, 'massKg', 2.5);
    await waitFrame(setup.page, f => Math.abs(f.rolling.m - 2.5) < 1e-8 && f.rolling.t === 0, 'native redo restores exact initial mass');
  }
  const snapshot = { geometry, scalar: { shape: ['thin-ring', 'solid-cylinder'], massOffGrid: invalid, massUndoRedo: 'tested' } };
  if (await setup.page.getByTestId('preset-select').count()) {
    await setup.page.getByTestId('preset-select').selectOption(preset);
  } else {
    assert.equal(setup.offlineFile,model+'-'+preset+'.html','load the exact preset-named standalone first');
    const row=setup.page.locator('[data-preset-id="'+preset+'"]');
    await row.waitFor({state:'visible'});
    await row.tap();
  }
  await waitFrame(setup.page, f =>
    f.rolling.shape === 'solid-sphere' && f.rolling.m === 2 &&
    f.rolling.R === 0.12 && f.rolling.v0 === 7 && f.rolling.omega0 === 0 &&
    f.rolling.mu === 0.25 && f.rolling.t === 0, 'exact stock-preset restoration');
  if(offline) {
    assert.equal(await setup.page.getByTestId('sf-rolling-undo').isDisabled(),true,'stock reselect clears standalone undo scope');
    assert.equal(await setup.page.getByTestId('sf-rolling-redo').isDisabled(),true,'stock reselect clears standalone redo scope');
  }
  return snapshot;
}
async function findSpokeSegment(page, frame) {
  const r = frame.rolling;
  const m = frame.mechanics;
  const ppm = Math.max(1, Math.min(m.width, m.height)) * 0.24 * m.scale;
  const screen = point => ({
    x: m.width * 0.45 + m.offsetX + point.x * ppm,
    y: m.height * 0.5 + m.offsetY - point.y * ppm
  });
  const start = screen(r.selected.center);
  const tip = screen({
    x: r.selected.center.x + r.selected.radius * Math.cos(r.selected.angle),
    y: r.selected.center.y + r.selected.radius * Math.sin(r.selected.angle)
  });
  const found = await page.evaluate(({ start, tip, canvasId }) => {
    const nearPoint = (a, b, tolerance) => Math.hypot(a.x - b.x, a.y - b.y) <= tolerance;
    const list = window.__pfAuditSegments || [];
    return list.find(item =>
      item.from && item.to &&
      ((nearPoint(item.from, start, 1.8) && nearPoint(item.to, tip, 1.8)) ||
       (nearPoint(item.from, tip, 1.8) && nearPoint(item.to, start, 1.8)))
    ) ?? null;
  }, { start, tip, canvasId });
  assert.ok(found, 'painted rolling-body radial marker must match the live angle output');
  return { start, tip, line: found, expectedAngle: r.selected.angle, theta: r.theta };
}
async function prepareNoSlipRotation(setup) {
  const geometry = [];
  geometry.push(await geometryDrag(setup, 'v0Mps',
    { x: 6 * SPEED_SCALE, y: 1.24 - 0.09 }, 6));
  geometry.push(await geometryDrag(setup, 'omega0Radps',
    { x: -50 * 0.12 * SPEED_SCALE, y: 0.91 - 0.09 }, 50));
  const initial = await readFrame(setup.page);
  close(initial.rolling.v0 - initial.rolling.omega0 * initial.rolling.R, 0, 1e-8,
    '360° run starts with exact no-slip constraint v₀=ω₀R');
  assert.equal(initial.rolling.mode, 'pure-rolling');
  close(initial.rolling.q.f, 0, 1e-8, 'flat no-slip state requires no horizontal friction');
  close(initial.rolling.theta, 0, 1e-9, 'fresh no-slip initial orientation');
  await waitCanvasPaint(setup.page, setup.canvas);
  const spoke0 = await findSpokeSegment(setup.page, initial);
  return { geometry, initial, spoke0 };
}
async function runOneRevolution(setup) {
  const prepared = await prepareNoSlipRotation(setup);
  const play = setup.page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause').first();
  assert.equal(await play.count(), 1, 'rolling play control missing');
  await play.click();
  const targetTheta = 2 * Math.PI + 0.30;
  const running = await waitFrame(setup.page, frame => frame.rolling.theta >= targetTheta,
    'a complete unwrapped 360° body rotation', 12000);
  await play.click();
  const paused = await waitFrame(setup.page, frame => !setup.page.isClosed() && frame.mechanics.physics.t >= running.mechanics.physics.t,
    'paused rolling frame');
  const r = paused.rolling;
  const q = paused.mechanics.physics;
  assert.ok(r.theta > 2 * Math.PI, 'unwrapped rotation must exceed one complete turn');
  close(r.theta, r.omega * r.t, 2e-6, 'unwrapped angle θ=ωt over a complete revolution');
  close(r.selected.angle, -r.theta, 1e-8, 'rendered spoke orientation must use the signed unwrapped angle');
  close(r.v0 - r.omega0 * r.R, 0, 1e-8, 'no-slip initial constraint stays satisfied');
  close(q.slipSpeed, 0, 1e-8, 'zero contact slip through the full rotation');
  close(q.v, 6, 1e-7, 'constant center speed through the full rotation');
  close(r.energy, r.initialEnergy, 1e-7, 'no-work level-ground mechanical energy');
  const spoke = await findSpokeSegment(setup.page, paused);
  assert.ok(Math.abs(spoke.theta - r.theta) < 1e-8, 'painted radial marker follows unwrapped angle');
  assert.ok(Math.abs(r.theta - prepared.spoke0.theta) > 2 * Math.PI,
    'body orientation output must carry a full 360° turn, not wrap at a single frame');
  const direct = setup.page.getByTestId('direct-scalar-slip-properties');
  await direct.waitFor({ state: 'hidden', timeout: 5000 });
  const parametersBeforeStaleInput = {
    v0Mps: await readParameter(setup.page, 'v0Mps'),
    omega0Radps: await readParameter(setup.page, 'omega0Radps')
  };
  const oldHandle = await pagePointForCanvasLocal(setup.canvas, r.handles.v);
  const target = { x: oldHandle.x + 18, y: oldHandle.y };
  await assertCanvasTarget(setup.page, oldHandle);
  await mouseDrag(setup.page, oldHandle, target, 'late-frame-stale-geometry-is-not-editable');
  close(await readParameter(setup.page, 'v0Mps'), parametersBeforeStaleInput.v0Mps, 1e-8,
    'running/later direct pointer must not alter v0');
  close(await readParameter(setup.page, 'omega0Radps'), parametersBeforeStaleInput.omega0Radps, 1e-8,
    'running/later direct pointer must not alter omega0');

  await screenshot(setup.page, '360-degree-rendered-spoke');
  return {
    geometry: prepared.geometry,
    t: r.t,
    thetaRad: r.theta,
    turns: r.theta / (2 * Math.PI),
    omegaRadPerS: r.omega,
    viewAngleRad: r.selected.angle,
    rollingMode: r.mode,
    physics: q,
    initialSpoke: prepared.spoke0,
    finalSpoke: spoke,
    lateFrameGeometryEdit: 'blocked'
  };
}
async function testCancelLifecycle(setup) {
  if (!setup.context) {
    report.holds.push({ item: 'pointer cancellation', reason: 'browser context unavailable' });
    return { status: 'HOLD' };
  }
  const { context, page, canvas } = setup;
  const initial = await waitFrame(page, f => f.rolling.t === 0, 't=0 for pointer capture test');
  const start = await handlePoint(page, canvas, initial, 'v0Mps');
  const target = await pagePointForWorld(canvas, initial, { x: 5 * SPEED_SCALE, y: 1.24 - 0.09 });
  await assertCanvasTarget(page, start);
  await assertCanvasTarget(page, target);
  const beforeCount=await page.evaluate(()=>window.__pfAuditPointers.length);
  const beforeLifecycle=await page.evaluate(()=>window.__pfAuditPointerLifecycle.length);
  const session = await context.newCDPSession(page);
  let started = false;
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: start.x, y: start.y, id: 21, radiusX: 4, radiusY: 4, force: 1 }]
    });
    started = true;
    await page.waitForTimeout(50);
    const pointer = await page.evaluate(({ index, canvasId }) =>
      window.__pfAuditPointers.slice(index).find(item => item.target === canvasId) ?? null,
      { index: beforeCount, canvasId });
    assert.ok(pointer, 'touch handle pointerdown must reach Canvas');
    assert.equal(pointer.pointerType, 'touch');
    const captured = await canvas.evaluate((element, id) => element.hasPointerCapture(id), pointer.pointerId);
    assert.equal(captured, true, 'active direct manipulation must own pointer capture');
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: target.x, y: target.y, id: 21, radiusX: 4, radiusY: 4, force: 1 }]
    });
    await waitParameter(page, 'v0Mps', 5);
    await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    started = false;
    await page.waitForFunction(({ index }) =>
      window.__pfAuditPointerLifecycle.slice(index).some(item => item.type === 'pointercancel'),
      { index: beforeLifecycle }, { timeout: 5000 });
    const afterCancel = await readParameter(page, 'v0Mps');
    await page.waitForTimeout(80);
    close(await readParameter(page, 'v0Mps'), afterCancel, 1e-8,
      'cancel must release the captured edit rather than apply delayed stale movement');
    const lifecycle = await page.evaluate(({ index }) =>
      window.__pfAuditPointerLifecycle.slice(index),
      { index: beforeLifecycle });
    const canceled = lifecycle.filter(item => item.type === 'pointercancel');
    const lost = lifecycle.filter(item => item.type === 'lostpointercapture');
    if (!lost.length) report.holds.push({ item: 'lostpointercapture lifecycle', reason: 'this browser did not emit an observed lostpointercapture event after touchCancel; pointercancel is independently verified.' });
    report.gestures.push({
      label: 'captured-direct-handle-touch-cancel',
      pointerType: pointer.pointerType,
      pointerId: pointer.pointerId,
      captured,
      lifecycle,
      pointerCancelObserved: canceled.length > 0,
      lostPointerCaptureObserved: lost.length > 0
    });
    return { status: lost.length ? 'PASS_SCOPED' : 'HOLD_LOST_POINTER_EVENT', pointerId: pointer.pointerId, captured, valueAtCancel: afterCancel, lifecycle };
  } finally {
    if (started) await session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }).catch(() => {});
    await session.detach();
  }
}
async function testLayerContract(setup) {
  const { page, canvas } = setup;
  const details = page.locator('[data-testid="right-control-panel"] details').filter({ hasText: '更多参数与图层' }).first();
  if (!offline) {
    await details.waitFor({ state: 'visible' });
    await details.locator('summary').click();
  }
  const checkbox = offline ? page.getByTestId('sf-layer-main') : details.locator('input[type="checkbox"]');
  assert.equal(await checkbox.count(), 1, 'C01 must expose its single physical display layer on ' + mode);
  const label = await checkbox.locator('xpath=..').innerText();
  assert.match(label, /刚体滚轮与角线速度对照/);
  assert.equal(await checkbox.isChecked(), true, 'C01 main layer default must be visible');
  await waitCanvasPaint(page, canvas);
  const visibleHandleCount = await handleCounts(page);
  assert.ok(visibleHandleCount >= 2, 'expected real direct handles before hiding main layer: ' + visibleHandleCount);
  const frame = await readFrame(page);
  const vStart = await handlePoint(page, canvas, frame, 'v0Mps');
  await checkbox.uncheck();
  await page.waitForTimeout(150);
  await waitCanvasPaint(page, canvas);
  const hiddenHandleCount = await handleCounts(page);
  assert.equal(hiddenHandleCount, 0, 'hidden main layer must hide its direct geometry markers');
  assert.equal(await page.getByTestId('direct-scalar-slip-properties').isVisible(), false,
    'object-local scalar editor requires the visible main layer');
  if (offline) await touchDrag(setup.context, page, vStart, { x: vStart.x + 24, y: vStart.y }, 'hidden-layer-cannot-edit-geometry');
  else await mouseDrag(page, vStart, { x: vStart.x + 24, y: vStart.y }, 'hidden-layer-cannot-edit-geometry');
  close(await readParameter(page, 'v0Mps'), frame.rolling.v0, 1e-8,
    'geometry input is blocked while its required layer is hidden');
  await checkbox.check();
  await waitCanvasPaint(page, canvas);
  const restoredHandleCount = await handleCounts(page);
  assert.ok(restoredHandleCount >= 2, 'restored main layer must repaint its geometry markers');
  assert.equal(await page.getByTestId('direct-scalar-slip-properties').isVisible(), true,
    'restoring main layer should restore its parameter anchor');
  const resetView = page.getByTestId('btn-reset-view');
  if (await resetView.count()) await resetView.click(); // Cleanup after the intentional hidden-layer pan; standalone camera-reset proof is reused from R41.
  report.gestures.push({ label: 'hide-show-required-main-layer', layerLabel: label, visibleHandleCount, hiddenHandleCount, restoredHandleCount });
  return { status: 'PASS_SCOPED', layerLabel: label, visibleHandleCount, hiddenHandleCount, restoredHandleCount };
}
async function testPredictionMask(setup) {
  const {page,canvas}=setup;
  const frame=await readFrame(page);
  const point=await handlePoint(page,canvas,frame,'v0Mps');
  const reopen=page.getByTestId('direct-scalar-slip-properties');
  assert.equal(await reopen.isVisible(),true,'first verify the eligible scalar anchor');
  if(offline) await page.getByRole('button',{name:'POE 遮罩',exact:true}).tap();
  else {
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-poe-mask').click();
    // The tools popover remains open after selecting this toggle; intentionally
    // dismiss it before measuring background gestures in a later viewport.
    if(await page.getByTestId('btn-strobe').isVisible())await page.getByTestId('btn-tools-menu').click();
  }
  await reopen.waitFor({state:'hidden'});
  const overlay=offline?page.getByRole('button',{name:/POE 预测阶段/}):page.getByTestId('poe-mask-overlay');
  await overlay.waitFor({state:'visible'});
  const target=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return {testId:el?.getAttribute('data-testid')??null,role:el?.getAttribute('role')??null,tag:el?.tagName??null};},point);
  assert.notEqual(target.testId,canvasId,'prediction overlay must intercept the old editable handle');
  close(await readParameter(page,'v0Mps'),frame.rolling.v0,1e-8,'prediction mask leaves input unchanged');
  await screenshot(page,'1440-prediction-mask');
  if(offline) await overlay.tap();
  else await overlay.getByRole('button',{name:/揭晓观察/}).click();
  await reopen.waitFor({state:'visible'});
  await waitFrame(page,f=>Math.abs(f.rolling.v0-frame.rolling.v0)<1e-8&&f.rolling.t===frame.rolling.t,'observation restores the same physical state');
  return {status:'PASS_SCOPED',maskedTarget:target,physicalTimeS:frame.rolling.t};
}
async function viewportAndBounds(page, canvas, label) {
  const frame = await readFrame(page);
  const r = frame.rolling;
  const m = frame.mechanics;
  const box = await canvas.boundingBox();
  assert.ok(box, label + ': canvas bounding box missing');
  const viewportBounds = r.viewBounds;
  assert.ok(viewportBounds &&
    viewportBounds.left >= -1 && viewportBounds.top >= -1 &&
    viewportBounds.right <= m.width + 1 && viewportBounds.bottom <= m.height + 1,
    label + ': physical figure bounds must remain inside logical Canvas: ' + JSON.stringify({ viewportBounds, width: m.width, height: m.height }));
  close(box.width * m.dpr, await canvas.evaluate(element => element.width), 2.1,
    label + ': backing canvas width equals CSS width×DPR');
  close(box.height * m.dpr, await canvas.evaluate(element => element.height), 2.1,
    label + ': backing canvas height equals CSS height×DPR');
  return { label, viewport: box, logical: { width: m.width, height: m.height, dpr: m.dpr }, viewBounds: viewportBounds };
}
async function testCompactWebNavigation(setup) {
  if (offline) {
    report.holds.push({
      item: 'standalone 1024px gesture parity',
      reason: 'R41 already supplies standalone camera gestures at its captured viewport; this audit does not replay the same pan/zoom/pinch. Compact standalone layout remains explicitly unverified here.'
    });
    return { status: 'HOLD_REUSED_EVIDENCE_NOT_COMPACT' };
  }
  const { page, canvas } = setup;
  const initialBox=await canvas.boundingBox();
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForFunction(({id,oldWidth})=>{
    const el=document.querySelector('[data-testid="'+id+'"]');
    const size=el?.getBoundingClientRect();
    const current=el?.dataset.measuredMechanics?JSON.parse(el.dataset.measuredMechanics):null;
    return !!size&&!!current&&Math.abs(size.width-oldWidth)>20&&Math.abs(size.width-current.width)<2;
  },{id:canvasId,oldWidth:initialBox.width});
  const compactEvidence = await viewportAndBounds(page, canvas, '1024x768 web');
  const direct = page.getByTestId('direct-scalar-slip-properties');
  await direct.waitFor({ state: 'visible' });
  const opened = await openGroup(page, ['shape', 'massKg', 'muK']);
  const triggerBox = await opened.trigger.boundingBox();
  const editorBox = await page.getByTestId('direct-scalar-value-shape').boundingBox();
  assert.ok(triggerBox && editorBox, 'object-local controls must render at 1024x768');
  const stage = await canvas.boundingBox();
  assert.ok(stage && triggerBox.x >= stage.x - 1 && triggerBox.y >= stage.y - 1 &&
    triggerBox.x + triggerBox.width <= stage.x + stage.width + 1 &&
    triggerBox.y + triggerBox.height <= stage.y + stage.height + 1,
    '1024px local scalar anchor must remain within stage: ' + JSON.stringify({ triggerBox, stage }));
  assert.ok(editorBox.x >= -1 && editorBox.y >= -1 &&
    editorBox.x + editorBox.width <= 1025 && editorBox.y + editorBox.height <= 769,
    '1024px local editor input must remain within browser viewport: ' + JSON.stringify(editorBox));
  await closeGroup(page, opened.trigger);

  const resetView = page.getByTestId('btn-reset-view');
  await resetView.click();
  const compact = await waitFrame(page,f=>f.mechanics.automatic===true,'measured automatic compact camera before interaction');
  const beforePan = compact;
  const blankCandidates = [[.91,.88],[.36,.72],[.27,.65],[.50,.72],[.67,.64],[.24,.27],[.58,.28]];
  const blankTargets = await page.evaluate(({box,candidates,id})=>candidates.map(([u,v])=>{
    const x=box.x+box.width*u,y=box.y+box.height*v;
    const el=document.elementFromPoint(x,y);
    const end=document.elementFromPoint(x-28,y-20);
    return {x,y,start:el?.getAttribute('data-testid')||el?.tagName||null,end:end?.getAttribute('data-testid')||end?.tagName||null,
      clear:el?.getAttribute('data-testid')===id&&end?.getAttribute('data-testid')===id};
  }),{box:stage,candidates:blankCandidates,id:canvasId});
  const blank=blankTargets.find(item=>item.clear);
  assert.ok(blank, 'no compact live background pointer lane: '+JSON.stringify(blankTargets));
  await assertCanvasTarget(page, blank);
  await page.mouse.move(blank.x, blank.y);
  await page.mouse.down();
  await page.mouse.move(blank.x - 28, blank.y - 20, { steps: 5 });
  await page.mouse.up();
  const afterPan = await waitFrame(page, f => Math.abs(f.mechanics.offsetX - beforePan.mechanics.offsetX) > 5,
    'web background mouse pan at compact viewport');
  close(afterPan.mechanics.physics.t, beforePan.mechanics.physics.t, 1e-9,
    'background camera pan must not advance physical time');
  close(afterPan.rolling.v0, beforePan.rolling.v0, 1e-9, 'background pan leaves v0 unchanged');
  report.gestures.push({
    label: 'web-background-mouse-pan-1024x768',
    blankTargets,
    chosen: blank,
    before: { offsetX: beforePan.mechanics.offsetX, offsetY: beforePan.mechanics.offsetY },
    after: { offsetX: afterPan.mechanics.offsetX, offsetY: afterPan.mechanics.offsetY }
  });

  const beforeWheel = await readFrame(page);
  const badge = page.getByTestId('viewport-zoom-badge');
  const badgeBefore = await badge.innerText().catch(() => '');
  const center = { x: stage.x + stage.width * 0.57, y: stage.y + stage.height * 0.44 };
  await page.mouse.move(center.x, center.y);
  await page.mouse.wheel(0, -280);
  const afterWheel = await waitFrame(page, f => f.mechanics.scale > beforeWheel.mechanics.scale * 1.04,
    'cursor-wheel zoom at compact viewport');
  assert.notEqual(await badge.innerText().catch(() => ''), badgeBefore,
    'zoom badge must visibly track zoom');
  close(afterWheel.mechanics.physics.t, beforeWheel.mechanics.physics.t, 1e-9,
    'viewport zoom must not change physical time');

  await resetView.click();
  const reset = await waitFrame(page, f => f.mechanics.automatic===true&&Math.abs(f.mechanics.scale - compact.mechanics.scale) < 1e-4,
    'reset view after compact zoom');
  close(reset.mechanics.offsetX,compact.mechanics.offsetX,1e-4,'web compact auto-fit restore x');
  close(reset.mechanics.offsetY,compact.mechanics.offsetY,1e-4,'web compact auto-fit restore y');
  close(reset.mechanics.physics.t, compact.mechanics.physics.t, 1e-9,
    'reset view does not alter physical state');

  const canvasBox = await canvas.boundingBox();
  const c = { x: canvasBox.x + canvasBox.width * 0.72, y: canvasBox.y + canvasBox.height * 0.20 };
  const touchStart = [
    { x: c.x - 34, y: c.y, id: 31, radiusX: 4, radiusY: 4, force: 1 },
    { x: c.x + 34, y: c.y, id: 32, radiusX: 4, radiusY: 4, force: 1 }
  ];
  await assertCanvasTarget(page, touchStart[0]);
  await assertCanvasTarget(page, touchStart[1]);
  const beforePinch = await readFrame(page);
  const pinchStartIndex = await page.evaluate(()=>window.__pfAuditPointers.length);
  const session = await setup.context.newCDPSession(page);
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchStart });
    await page.waitForTimeout(50);
    for (let step = 1; step <= 8; step++) {
      const ratio = step / 8;
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          { ...touchStart[0], x: c.x - 34 - 24 * ratio, y: c.y - 5 * ratio },
          { ...touchStart[1], x: c.x + 34 + 24 * ratio, y: c.y + 5 * ratio }
        ]
      });
      await page.waitForTimeout(25);
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
  const afterPinch = await waitFrame(page, f => f.mechanics.scale > beforePinch.mechanics.scale * 1.25,
    'independent two-contact native-browser touch pinch at 1024x768');
  close(afterPinch.mechanics.physics.t, beforePinch.mechanics.physics.t, 1e-9,
    'two-contact pinch must not advance physics time');
  close(afterPinch.rolling.v0, beforePinch.rolling.v0, 1e-9, 'two-contact pinch leaves physical inputs unchanged');
  const pinchPointers = await page.evaluate(({ canvasId,index }) => (window.__pfAuditPointers || []).slice(index).filter(
    item => item.target === canvasId && item.pointerType === 'touch'
  ), { canvasId,index:pinchStartIndex });
  assert.ok(pinchPointers.length >= 2, 'browser must dispatch two real touch PointerEvents to the canvas');
  report.gestures.push({
    label: 'web-native-two-contact-pinch-1024x768',
    pointerDowns: pinchPointers,
    before: { scale: beforePinch.mechanics.scale, offsetX: beforePinch.mechanics.offsetX, offsetY: beforePinch.mechanics.offsetY },
    after: { scale: afterPinch.mechanics.scale, offsetX: afterPinch.mechanics.offsetX, offsetY: afterPinch.mechanics.offsetY }
  });

  await page.getByTestId('btn-reset-view').click();
  const fullscreenEntry = page.getByTestId('btn-fullscreen-speech');
  await fullscreenEntry.click();
  await page.getByTestId('fullscreen-controls').waitFor({ state: 'visible' });
  await page.waitForTimeout(200);
  const fullscreen = await viewportAndBounds(page, canvas, '1024x768 fullscreen presentation');
  const overlays = await page.evaluate(({ canvasId }) => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    const box = canvas.getBoundingClientRect();
    const r = JSON.parse(canvas.dataset.rigidRollingRendered).viewBounds;
    const scene = { left: box.left + r.left, top: box.top + r.top, right: box.left + r.right, bottom: box.top + r.bottom };
    const read = id => {
      const node = document.querySelector('[data-testid="' + id + '"]');
      if (!node || node.getClientRects().length === 0) return null;
      const b = node.getBoundingClientRect();
      return { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
    };
    return {
      scene,
      title: read('fullscreen-title'),
      formula: read('fullscreen-formula'),
      controls: read('fullscreen-controls'),
      canvas: { left: box.left, top: box.top, right: box.right, bottom: box.bottom }
    };
  }, { canvasId });
  assert.ok(overlays.scene.left >= overlays.canvas.left - 1 &&
    overlays.scene.top >= overlays.canvas.top - 1 &&
    overlays.scene.right <= overlays.canvas.right + 1 &&
    overlays.scene.bottom <= overlays.canvas.bottom + 1,
    'fullscreen physical diagram bounds must stay inside its canvas');
  for (const id of ['title', 'formula', 'controls']) {
    const obstacle = overlays[id];
    if (obstacle) assert.equal(intersect(overlays.scene, obstacle), false,
      'fullscreen physical diagram may not overlap ' + id + ': ' + JSON.stringify(overlays));
  }
  await screenshot(page, '1024-fullscreen-layout');
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await page.getByTestId('btn-fullscreen-speech').waitFor({ state: 'visible' });
  return {
    compactEvidence,
    directAnchor: triggerBox,
    directInput: editorBox,
    backgroundPan: report.gestures.find(item => item.label === 'web-background-mouse-pan-1024x768'),
    wheelZoom: { before: beforeWheel.mechanics.scale, after: afterWheel.mechanics.scale, badgeBefore, badgeAfter: await badge.innerText().catch(() => '') },
    touchPinch: report.gestures.find(item => item.label === 'web-native-two-contact-pinch-1024x768'),
    fullscreen,
    overlays
  };
}
async function testCompactFileGestures(setup) {
  const { page,canvas,context }=setup;
  await page.setViewportSize({width:1024,height:768});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const evidence=await viewportAndBounds(page,canvas,'1024x768 file');
  const box=await canvas.boundingBox();
  const zoomAt={x:box.x+box.width*.76,y:box.y+box.height*.19};
  await assertCanvasTarget(page,zoomAt);
  // The preceding hidden-layer audit intentionally panned with the camera in
  // manual mode. Acquire a real compact auto-fit baseline, not that manual pose.
  await page.mouse.dblclick(zoomAt.x,zoomAt.y);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const initial=await readFrame(page);
  await page.mouse.move(zoomAt.x,zoomAt.y);
  assert.notEqual(await canvas.evaluate(e=>getComputedStyle(e).cursor),'pointer','background is not a model handle');
  await page.mouse.down();
  await page.mouse.move(zoomAt.x+26,zoomAt.y+16,{steps:6});
  await page.mouse.up();
  const pan=await waitFrame(page,f=>Math.abs(f.mechanics.offsetX-initial.mechanics.offsetX)>20,'file compact background pan');
  close(pan.mechanics.offsetX-initial.mechanics.offsetX,26,1,'actual compact pan x');
  close(pan.mechanics.offsetY-initial.mechanics.offsetY,16,1,'actual compact pan y');
  await page.mouse.move(zoomAt.x,zoomAt.y);
  await page.mouse.wheel(0,-160);
  const wheel=await waitFrame(page,f=>f.mechanics.scale>pan.mechanics.scale*1.10,'file compact pointer wheel');
  const getWorld=f=>{
    const v=f.mechanics, ppm=.24*Math.min(v.width,v.height)*v.scale;
    return [(zoomAt.x-box.x-.45*v.width-v.offsetX)/ppm,(.5*v.height+v.offsetY-(zoomAt.y-box.y))/ppm];
  };
  const beforeWorld=getWorld(pan),afterWorld=getWorld(wheel);
  close(afterWorld[0],beforeWorld[0],.01,'cursor-locked horizontal physical coordinate');
  close(afterWorld[1],beforeWorld[1],.01,'cursor-locked vertical physical coordinate');
  const center={x:box.x+.77*box.width,y:box.y+.24*box.height};
  const pair=d=>[{x:center.x-d,y:center.y,id:74},{x:center.x+d,y:center.y,id:75}];
  for(const point of pair(26))await assertCanvasTarget(page,point);
  const cd=await context.newCDPSession(page);
  const index=await page.evaluate(()=>window.__pfAuditPointers.length);
  try{
    await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:pair(26)});
    for(let k=1;k<=8;k++) {
      await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:pair(26+2*k)});
      await page.waitForTimeout(18);
    }
    await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }finally{await cd.detach();}
  const pinch=await waitFrame(page,f=>f.mechanics.scale>wheel.mechanics.scale*1.28,'file compact native two-contact pinch');
  const started=await page.evaluate(({index,id})=>window.__pfAuditPointers.slice(index).filter(x=>x.pointerType==='touch'&&x.target===id),{index,id:canvasId});
  assert.equal(new Set(started.map(x=>x.pointerId)).size,2,'two actual native browser touch PointerEvents');
  close(pinch.mechanics.scale/wheel.mechanics.scale,42/26,.045,'pinch distance ratio');
  assert.deepEqual(pinch.mechanics.physics,initial.mechanics.physics,'camera gestures leave time and all physical observables unchanged');
  report.gestures.push({label:'file-native-compact-camera-motion',panDelta:[pan.mechanics.offsetX-initial.mechanics.offsetX,pan.mechanics.offsetY-initial.mechanics.offsetY],wheelRatio:wheel.mechanics.scale/pan.mechanics.scale,pinchRatio:pinch.mechanics.scale/wheel.mechanics.scale,touch:started,physicsUnchanged:true});
  await screenshot(page,'1024-file-native-pan-wheel-pinch');
  await page.mouse.dblclick(zoomAt.x,zoomAt.y);
  const reset=await waitFrame(page,f=>Math.abs(f.mechanics.scale-initial.mechanics.scale)<1e-7,'file compact native camera reset');
  close(reset.mechanics.offsetX,initial.mechanics.offsetX,1e-6,'file camera x reset');
  close(reset.mechanics.offsetY,initial.mechanics.offsetY,1e-6,'file camera y reset');
  assert.deepEqual(reset.mechanics.physics,initial.mechanics.physics);
  return {evidence,panDelta:[pan.mechanics.offsetX-initial.mechanics.offsetX,pan.mechanics.offsetY-initial.mechanics.offsetY],
    wheelRatio:wheel.mechanics.scale/pan.mechanics.scale,pinchRatio:pinch.mechanics.scale/wheel.mechanics.scale,touch:started,physicsUnchanged:true};
}
async function testResetSemantics(setup) {
  const { page } = setup;
  const before = await readFrame(page);
  const t = before.mechanics.physics.t;
  assert.ok(t > 1e-4, 'physics reset requires a truly advanced state');
  const params = {
    v0Mps: await readParameter(page, 'v0Mps'),
    omega0Radps: await readParameter(page, 'omega0Radps'),
    radiusM: await readParameter(page, 'radiusM'),
    massKg: await readParameter(page, 'massKg'),
    shape: before.rolling.shape
  };
  if (offline) await page.getByRole('button',{name:'复位',exact:true}).tap();
  else await page.getByTestId('btn-reset').first().click();
  const reset = await waitFrame(page, f => Math.abs(f.mechanics.physics.t) < 1e-9, 'simulation reset to t=0');
  for (const [key, expected] of Object.entries(params)) {
    if (key === 'shape') assert.equal(reset.rolling.shape, expected, 'simulation reset preserves changed shape');
    else close(await readParameter(page, key), expected, 1e-8, 'simulation reset preserves parameter ' + key);
  }
  return { status: 'PASS_SCOPED', beforeT: t, afterT: reset.mechanics.physics.t, preservedParams: params };
}
async function testFullscreen1440AndFit(setup) {
  const { page, canvas } = setup;
  await page.setViewportSize({ width: 1440, height: 900 });
  await waitFrame(page, f => f.mechanics.width > 0 && f.mechanics.height > 0, '1440x900 resize');
  const evidence = await viewportAndBounds(page, canvas, offline?'1440x900 file':'1440x900 web');
  if (offline) {
    const entry=page.getByRole('button',{name:'大屏模式',exact:true});
    const before=await readFrame(page);
    await entry.tap();
    await page.locator('.big-screen-mode').waitFor({state:'visible'});
    const big=await viewportAndBounds(page,canvas,'1440x900 file increased display mode');
    const shown=await readFrame(page);
    close(shown.rolling.t,before.rolling.t,1e-10,'presentation entry preserves physics time');
    close(shown.rolling.v0,before.rolling.v0,1e-10,'presentation entry preserves initial speed');
    await screenshot(page,'1440-file-large-display');
    await entry.tap();
    await page.locator('.big-screen-mode').waitFor({state:'detached'});
    return {evidence,bigScreen:big,scope:'native offline display mode; not browser/physical-device fullscreen'};
  }
  const entry = page.getByTestId('btn-fullscreen-speech');
  assert.equal(await entry.count(), 1, 'web presentation entry must exist');
  await entry.click();
  await page.getByTestId('fullscreen-controls').waitFor({ state: 'visible' });
  const full = await viewportAndBounds(page, canvas, '1440x900 fullscreen');
  const title = await page.getByTestId('fullscreen-title').boundingBox();
  const formula = await page.getByTestId('fullscreen-formula').boundingBox();
  assert.ok(title && formula, 'C01 full-screen title and model formulas must be visible');
  const stage = await canvas.boundingBox();
  assert.ok(stage, 'fullscreen canvas missing');
  const frame = await readFrame(page);
  const r = frame.rolling.viewBounds;
  const scene = {
    left: stage.x + r.left,
    top: stage.y + r.top,
    right: stage.x + r.right,
    bottom: stage.y + r.bottom
  };
  assert.equal(intersect(scene, title), false, 'fullscreen title may not cover the physical diagram');
  assert.equal(intersect(scene, formula), false, 'fullscreen formula panel may not cover the physical diagram');
  await screenshot(page, '1440-fullscreen-layout');
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await page.getByTestId('btn-fullscreen-speech').waitFor({ state: 'visible' });
  return { evidence, fullscreen: full, scene, title, formula };
}
async function testDprTwo() {
  const hiDpi=await appContext({width:1280,height:820},2);
  try {
    const {page,canvas}=hiDpi;
    const actual=await viewportAndBounds(page,canvas,'1280×820 native desktop CSS with 2× backing DPR');
    assert.equal(actual.logical.dpr,2,'app needs to render at full requested backing density');
    const before=await readFrame(page);
    const changed=await geometryDrag(hiDpi,'radiusM',{x:0,y:before.rolling.R+0.14},0.14);
    const after=await readFrame(page);
    close(after.rolling.R,.14,1e-8,'2x DPR hit uses CSS pixels and physical inverse');
    close(after.rolling.q.I,0.4*after.rolling.m*.14*.14,1e-9,'rotational inertia synchronizes through geometry');
    close(after.rolling.t,0,1e-9,'DPR/direct inverse does not start physics');
    await screenshot(page,'1280x820-dpr2-radius-after');
    report.rows.push({mode,status:'PASS_SCOPED',scope:'DPR2 native pointer/inverse; not physical-device evidence',actual,changed});
  } finally { await hiDpi.context.close(); }
}
async function run() {
  let setup = null;
  try {
    if(process.env.PF_C01_DPR_ONLY==='1'){
      await testDprTwo();
      assert.deepEqual(report.errors, [], 'page, console or external request errors');
      return;
    }
    setup = await appContext({ width: 1440, height: 900 }, 1);
    const initial = await inspectInitialPreset(setup);
    await screenshot(setup.page, '1440-first-preset-initial');
    const inputs = await testGeometryAndScalar(setup);
    await screenshot(setup.page, '1440-first-preset-controls-restored');

    const cancel = await testCancelLifecycle(setup);
    if (await setup.page.getByTestId('preset-select').count()) {
      await setup.page.getByTestId('preset-select').selectOption(preset);
    } else {
      await setup.page.reload();
      await waitFrame(setup.page, f => f.rolling.shape === 'solid-sphere' && f.rolling.v0 === 7 && f.rolling.t === 0,
        'standalone preset reload after canceled pointer');
    }
    const layer = await testLayerContract(setup);
    const predictionMask = await testPredictionMask(setup);
    report.gestures.push({label:'prediction-mask-and-reveal',...predictionMask});
    const initialAfterLayer = await readFrame(setup.page);
    assert.equal(initialAfterLayer.rolling.scenario, 'flat-bowling-slip');

    if (!offline) {
      const viewport1024 = await testCompactWebNavigation(setup);
      const full1440 = await testFullscreen1440AndFit(setup);
      const revolution = await runOneRevolution(setup);
      const reset = await testResetSemantics(setup);
      report.rows.push({
        mode,
        status: report.holds.length ? 'HOLD_WITH_SCOPED_PASSES' : 'PASS_SCOPED',
        viewport: '1440x900 + 1024x768',
        initial,
        inputs,
        cancel,
        layer,
        predictionMask,
        viewport1024,
        full1440,
        revolution,
        reset
      });
    } else {
      const viewport = await testFullscreen1440AndFit(setup);
      const revolution = await runOneRevolution(setup);
      const reset = await testResetSemantics(setup);
      const compact=await testCompactFileGestures(setup);
      await screenshot(setup.page,'1024-file-after-camera-reset');
      report.rows.push({
        mode,
        status: report.holds.length ? 'HOLD_WITH_SCOPED_PASSES' : 'PASS_SCOPED',
        viewport: '1440x900 + 1024x768 standalone',
        compact,
        initial,
        inputs,
        cancel,
        layer,
        predictionMask,
        viewport,
        revolution,
        reset
      });
    }
    assert.deepEqual(report.errors, [], 'page errors, console errors or external requests detected');
  } catch (error) {
    report.errors.push({ mode, kind: 'audit-failure', message: String(error?.stack ?? error) });
    if(setup) await screenshot(setup.page,'failure-current-viewport').catch(()=>{});
    report.rows.push({ mode, status: 'HOLD', reason: String(error?.message ?? error) });
    process.exitCode = 1;
  } finally {
    report.overallStatus = report.holds.length || report.rows.some(row => String(row.status).startsWith('HOLD')) ? 'HOLD' : 'PASS_SCOPED';
    if (report.overallStatus === 'HOLD') process.exitCode = 1;
    fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
    if (setup) await setup.context.close().catch(() => {});
    await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
}
await run();
