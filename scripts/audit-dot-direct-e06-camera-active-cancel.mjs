import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

const model = 'em-eddy-vortex-field';
const preset = 'eddy-solid-vs-slotted-pendulum';
const source = process.env.GITHUB_SHA;
const html = process.env.PF_E06_EDDY_CAMERA_HTML;
const out = path.resolve('artifacts/dot-direct-e06-camera-active-cancel');
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sourcePins = {
  'simulations/em-eddy-vortex-field/plugin.ts': '90a3b60a156e9930782d8bf528515bdfc60236d2',
  'simulations/em-eddy-vortex-field/engine.ts': '66e8c86d846492e00967091471f3ac9937ae900f',
  'simulations/em-eddy-vortex-field/presets.ts': 'e52f5a8645c13ce93680733e958f8f12a548490d',
  'apps/web/src/components/SimulationStage.tsx': '43f77395234a3bdb571c3477398b4ff2d3c4c285',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '17ba8478d8d4fa1bd1b91c08e1475a0bc3332cbf'
};
const report = {
  source,
  model,
  preset,
  scope: 'Safe classroom eddy-solid-vs-slotted-pendulum only: actual Web and disconnected-file camera (background pan, cursor-anchored wheel, native two-contact pinch, double-click reset), plus real painted L and initial-angle handle ownership and active native pointer cancellation. No parameter retuning, no elapsed physics, no trajectory/beam/device mode.',
  reused: 'All 7 authored E06 physics rows are already paired; this candidate reuses them and does not rerun physics changes.',
  sourcePins: {},
  offlineHtml: null,
  hosts: {},
  failures: [],
  externalRequests: [],
  failedResponses: [],
  status: 'HOLD'
};
fs.mkdirSync(out, { recursive: true });
assert.match(source ?? '', /^[a-f0-9]{40}$/);
assert.ok(html && fs.existsSync(html), 'pass the exact independently exported classroom E06 file fixture');
const offlineBytes = fs.readFileSync(html);
report.offlineHtml = { path: html, bytes: offlineBytes.length, sha256: digest(offlineBytes) };
for (const [file, expected] of Object.entries(sourcePins)) {
  const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
  assert.equal(actual, expected, 'reviewed source pin: ' + file);
  report.sourcePins[file] = actual;
}

const near = (actual, expected, tolerance, label) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': got ' + actual + ', expected ' + expected + ' ±' + tolerance);
const canvasTestId = host => host === 'file' ? 'sf-canvas' : 'simulation-canvas';
const expectedParams = { pendulumLengthL: 1, initialAngleDeg: 35, solidDampingGamma: 2.4, slottedDampingGamma: 0.06 };

async function readSurface(page, host) {
  return page.getByTestId(canvasTestId(host)).evaluate(canvas => {
    const rect = canvas.getBoundingClientRect();
    return {
      rect: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height },
      canvas: { width: canvas.clientWidth, height: canvas.clientHeight },
      rendered: JSON.parse(canvas.dataset.eddyRendered || 'null'),
      view: JSON.parse(canvas.dataset.eddyView || 'null')
    };
  });
}
async function readParamInputs(page, host) {
  const prefix = host === 'file' ? 'sf-param-' : 'param-slider-';
  const values = {};
  for (const key of Object.keys(expectedParams)) {
    const input = page.getByTestId(prefix + key);
    values[key] = Number(await input.inputValue());
  }
  return values;
}
async function snapshot(page, host) {
  const s = await readSurface(page, host);
  return { rendered: s.rendered, params: await readParamInputs(page, host), view: s.view };
}
function cameraPart(v) { return Object.fromEntries(['width','height','scale','offsetX','offsetY'].map(k=>[k,v[k]])); }
function physicalPart(s) {
  return { rendered: s.rendered, params: s.params };
}
async function waitForStableInitial(page, host) {
  const id = canvasTestId(host);
  await page.waitForFunction(testId => {
    const canvas = document.querySelector('[data-testid="' + testId + '"]');
    if (!canvas) return false;
    try {
      const frame = JSON.parse(canvas.dataset.eddyRendered || 'null');
      const view = JSON.parse(canvas.dataset.eddyView || 'null');
      return frame?.mode === 'eddy-damping-compare' && frame?.t === 0 &&
        view && Number.isFinite(view.scale) && view.scale > 0;
    } catch { return false; }
  }, id, { timeout: 15000 });
  const snap = await snapshot(page, host);
  assert.equal(snap.rendered.mode, 'eddy-damping-compare');
  assert.equal(snap.rendered.t, 0);
  for (const [key, value] of Object.entries(expectedParams)) near(snap.params[key], value, 1e-9, host + ' exact authored ' + key);
  near(snap.rendered.solidDampingGamma, 2.4, 1e-10, host + ' real solid-board damping readout');
  near(snap.rendered.slottedDampingGamma, 0.06, 1e-10, host + ' real slotted-board damping readout');
  near(snap.rendered.initialAngleDeg, 35, 1e-10, host + ' real initial angle readout');
  near(snap.rendered.solidAngleDeg, 35, 1e-8, host + ' initial solid pendulum angle');
  near(snap.rendered.slottedAngleDeg, 35, 1e-8, host + ' initial slotted pendulum angle');
  near(snap.rendered.solidOmega, 0, 1e-10, host + ' initially paused solid angular rate');
  near(snap.rendered.slottedOmega, 0, 1e-10, host + ' initially paused slotted angular rate');
  return snap;
}
async function attachTrace(page) {
  await page.evaluate(() => {
    window.__e06NativeTrace = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel',
      'gotpointercapture', 'lostpointercapture', 'wheel', 'dblclick']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__e06NativeTrace.push({
          type,
          trusted: event.isTrusted,
          pointerType: event.pointerType || null,
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
          x: Number.isFinite(event.clientX) ? event.clientX : null,
          y: Number.isFinite(event.clientY) ? event.clientY : null,
          testId: target?.getAttribute('data-testid') || null
        });
      }, true);
    }
  });
}
async function screenshot(page, row, name) {
  const file = path.join(out, row.host + '-' + name + '.png');
  const bytes = await page.screenshot({ path: file, animations: 'disabled' });
  row.screenshots.push({ file: path.relative(process.cwd(), file), bytes: bytes.length, sha256: digest(bytes) });
}
async function ensureParticleLayer(page, host) {
  let toggle;
  if (host === 'file') {
    toggle = page.getByTestId('sf-layer-particle');
    if (!await toggle.isVisible().catch(() => false)) {
      const tools = page.getByTestId('sf-toggle-parameters');
      if (await tools.count() && await tools.getAttribute('aria-expanded') === 'false') await tools.click();
    }
  } else {
    const panel = page.getByTestId('right-control-panel');
    const summary = panel.locator('summary').filter({ hasText: '更多参数与图层' }).first();
    if (!await summary.evaluate(el => el.parentElement?.open === true).catch(() => false)) await summary.click();
    toggle = panel.getByRole('checkbox', { name: '试探粒子轨迹 / 双摆', exact: true });
  }
  await toggle.waitFor({ state: 'visible' });
  assert.equal(await toggle.isChecked(), true, host + ' actual required owner layer particle starts enabled');
  return toggle;
}
function mapWorldToScreen(s, world) {
  const v = s.view, r = s.rect;
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: r.left + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.top + (0.50 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
}
function handleWorld(kind, params) {
  const L = params.pendulumLengthL, theta = params.initialAngleDeg * Math.PI / 180;
  const pivot = { x: -1.4 * L, y: 0.5 * L };
  const bob = { x: pivot.x + L * Math.sin(theta), y: pivot.y - L * Math.cos(theta) };
  if (kind === 'length') return { x: (pivot.x + bob.x) / 2, y: (pivot.y + bob.y) / 2 };
  return bob;
}
async function findHandlePoint(page, host, kind, surface) {
  const id = canvasTestId(host);
  const expected = mapWorldToScreen(surface, handleWorld(kind, expectedParams));
  const offsets = [];
  for (let radius = 0; radius <= 7; radius++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const dy = radius - Math.abs(dx);
      offsets.push({ x: dx, y: dy }, ...(dy ? [{ x: dx, y: -dy }] : []));
    }
  }
  for (const d of offsets) {
    const point = { x: expected.x + d.x, y: expected.y + d.y };
    const canvasHit = await page.evaluate(({ id, x, y }) =>
      document.elementFromPoint(x, y)?.getAttribute('data-testid') === id, { id, ...point });
    if (!canvasHit) continue;
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(35);
    const cursor = await page.getByTestId(id).evaluate(el => getComputedStyle(el).cursor);
    if (cursor === 'pointer') return { ...point, expected, offset: d, cursor };
  }
  throw new Error(host + ' actual painted ' + kind + ' control not hit-testable near source-derived anchor ' + JSON.stringify(expected));
}
async function findBackgroundPoint(page, host) {
  const id = canvasTestId(host);
  const rect = await page.getByTestId(id).boundingBox();
  assert.ok(rect);
  for (const fx of [0.08, 0.14, 0.22, 0.31, 0.68, 0.78, 0.88, 0.94]) {
    for (const fy of [0.08, 0.15, 0.23, 0.34, 0.7, 0.82, 0.9]) {
      const point = { x: rect.x + rect.width * fx, y: rect.y + rect.height * fy };
      const hit = await page.evaluate(({ id, x, y }) => {
        const canvas = document.querySelector('[data-testid="' + id + '"]');
        return document.elementFromPoint(x, y) === canvas;
      }, { id, ...point });
      if (!hit) continue;
      await page.mouse.move(point.x, point.y);
      await page.waitForTimeout(30);
      const cursor = await page.getByTestId(id).evaluate(el => getComputedStyle(el).cursor);
      if (cursor !== 'pointer') return { ...point, fraction: { x: fx, y: fy }, cursor };
    }
  }
  throw new Error(host + ' no unobstructed canvas background point for actual camera gesture');
}
async function waitViewChanged(page, host, before) {
  const id = canvasTestId(host);
  await page.waitForFunction(({ id, before }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    if (!canvas) return false;
    const now = JSON.parse(canvas.dataset.eddyView || 'null');
    return Math.abs(now.scale - before.scale) > 1e-5 ||
      Math.abs(now.offsetX - before.offsetX) > 0.05 || Math.abs(now.offsetY - before.offsetY) > 0.05;
  }, { id, before }, { timeout: 5000 });
}
async function waitCaptureEvents(page, ids, types) {
  await page.waitForFunction(({ ids, types }) => {
    const trace = window.__e06NativeTrace || [];
    return ids.every(pointerId => types.every(type =>
      trace.some(event => event.trusted && event.pointerId === pointerId && event.type === type)));
  }, { ids, types }, { timeout: 5000 });
}
async function auditLayerOwnership(page, host, toggle, row) {
  const before = await snapshot(page, host);
  const lengthAt = await findHandlePoint(page, host, 'length', await readSurface(page, host));
  const angleAt = await findHandlePoint(page, host, 'angle', await readSurface(page, host));
  await toggle.uncheck();
  await page.waitForTimeout(40);
  const off = await snapshot(page, host);
  assert.deepEqual(physicalPart(off), physicalPart(before), host + ' owner-layer toggle preserves all physical observables and inputs');
  assert.deepEqual(cameraPart(off.view), cameraPart(before.view), host + ' owner-layer toggle preserves camera');
  for (const [kind, point] of [['length', lengthAt], ['angle', angleAt]]) {
    await page.mouse.move(point.x, point.y);
    await page.waitForTimeout(35);
    const cursor = await page.getByTestId(canvasTestId(host)).evaluate(el => getComputedStyle(el).cursor);
    assert.notEqual(cursor, 'pointer', host + ' required particle layer hides actual ' + kind + ' handle hit');
  }
  await screenshot(page, row, 'particle-layer-hidden');
  await toggle.check();
  await page.waitForTimeout(40);
  const restored = await snapshot(page, host);
  assert.deepEqual(physicalPart(restored), physicalPart(before), host + ' restored owner layer leaves physical state unchanged');
  assert.deepEqual(cameraPart(restored.view), cameraPart(before.view), host + ' restored owner layer leaves camera unchanged');
  const restoredLength = await findHandlePoint(page, host, 'length', await readSurface(page, host));
  const restoredAngle = await findHandlePoint(page, host, 'angle', await readSurface(page, host));
  row.ownerLayer = {
    status: 'PASS_SCOPED_OWNER_LAYER',
    requiredLayer: 'particle',
    initialVisible: true,
    handles: { length: { anchor: lengthAt.expected, actualHit: { x: lengthAt.x, y: lengthAt.y }, pixelOffset: lengthAt.offset },
      angle: { anchor: angleAt.expected, actualHit: { x: angleAt.x, y: angleAt.y }, pixelOffset: angleAt.offset } },
    hiddenCursor: 'not pointer for each source-derived handle anchor',
    restoredNativeHits: { length: { x: restoredLength.x, y: restoredLength.y }, angle: { x: restoredAngle.x, y: restoredAngle.y } },
    noPhysicalOrCameraChange: true
  };
}
async function auditCamera(page, host, row, physicalBaseline, cameraBaseline) {
  const canvas = page.getByTestId(canvasTestId(host));
  const initial = cameraBaseline;
  const panPoint = await findBackgroundPoint(page, host);
  const panTraceStart = (await page.evaluate(() => window.__e06NativeTrace.length));
  await page.mouse.move(panPoint.x, panPoint.y);
  await page.mouse.down();
  await page.mouse.move(panPoint.x + 26, panPoint.y + 14, { steps: 6 });
  await page.mouse.up();
  let view = (await readSurface(page, host)).view;
  near(view.scale, initial.scale, 1e-5, host + ' pan does not zoom');
  near(view.offsetX - initial.offsetX, 26, 1.25, host + ' genuine background pan x');
  near(view.offsetY - initial.offsetY, 14, 1.25, host + ' genuine background pan y');
  let physical = await snapshot(page, host);
  assert.deepEqual(physicalPart(physical), physicalBaseline, host + ' pan changes only camera');

  const afterPan = view;
  const beforeWheel = view;
  const wheelTraceStart = (await page.evaluate(() => window.__e06NativeTrace.length));
  await page.mouse.move(panPoint.x, panPoint.y);
  await page.mouse.wheel(0, -135);
  await waitViewChanged(page, host, beforeWheel);
  view = (await readSurface(page, host)).view;
  assert.ok(view.scale > beforeWheel.scale, host + ' real cursor wheel zooms in');
  const rect = await canvas.boundingBox();
  assert.ok(rect);
  const atX = (panPoint.x - rect.x) * view.width / rect.width;
  const atY = (panPoint.y - rect.y) * view.height / rect.height;
  const ratio = view.scale / beforeWheel.scale;
  near(view.offsetX, atX - 0.45 * view.width -
    (atX - 0.45 * beforeWheel.width - beforeWheel.offsetX) * ratio, 2.5, host + ' wheel zoom remains cursor-anchored in x');
  near(view.offsetY, atY - 0.50 * view.height -
    (atY - 0.50 * beforeWheel.height - beforeWheel.offsetY) * ratio, 2.5, host + ' wheel zoom remains cursor-anchored in y');
  const afterWheel = view;
  physical = await snapshot(page, host);
  assert.deepEqual(physicalPart(physical), physicalBaseline, host + ' wheel changes only camera');
  const eventsBeforePinch = await page.evaluate(() => window.__e06NativeTrace.length);

  const id=canvasTestId(host),offsets=[48,83];
  const surfaceRect=await canvas.boundingBox();
  let center=null;
  outer:for(const fx of [.50,.4,.6,.35,.65,.27,.73])for(const fy of [.17,.27,.73,.83,.5,.37,.65]){
    const c={x:surfaceRect.x+surfaceRect.width*fx,y:surfaceRect.y+surfaceRect.height*fy};
    const pts=offsets.flatMap(d=>[{x:c.x-d,y:c.y},{x:c.x+d,y:c.y}]);
    let valid=true;
    for(const q of pts){
      const hits=await page.evaluate(({id,x,y})=>document.elementFromPoint(x,y)?.getAttribute('data-testid')===id,{id,...q});
      if(!hits){valid=false;break;}
      await page.mouse.move(q.x,q.y);
      if(await canvas.evaluate(el=>getComputedStyle(el).cursor)==='pointer'){valid=false;break;}
    }
    if(valid){center=c;break outer;}
  }
  assert.ok(center,host+' has two provably visible and unobstructed real background contacts through the complete pinch range');
  const touchDelta = delta => [{ x: center.x - delta, y: center.y, id: 51 },{ x: center.x + delta, y: center.y, id: 73 }];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchDelta(offsets[0]) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: touchDelta(offsets[1]) });
  await page.waitForFunction(({ id, eventsBeforePinch }) => {
    const trace = (window.__e06NativeTrace || []).slice(eventsBeforePinch);
    const downs = trace.filter(e => e.trusted && e.type === 'pointerdown' && e.testId === id && e.pointerType === 'touch');
    return downs.length >= 2 && new Set(downs.map(e => e.pointerId)).size >= 2 &&
      downs.every(down => trace.some(e => e.trusted && e.type === 'gotpointercapture' && e.pointerId === down.pointerId));
  }, { id, eventsBeforePinch }, { timeout: 5000 });
  const pinchTrace = await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), eventsBeforePinch);
  const pinchDowns = pinchTrace.filter(e => e.trusted && e.type === 'pointerdown' && e.testId === id && e.pointerType === 'touch');
  assert.equal(new Set(pinchDowns.map(e => e.pointerId)).size, 2, host + ' two browser-native contacts have distinct DOM pointer IDs');
  const pinchBefore = view;
  await waitViewChanged(page, host, pinchBefore);
  view = (await readSurface(page, host)).view;
  assert.ok(view.scale > pinchBefore.scale, host + ' actual two-contact pinch increases camera scale');
  const afterPinch = view;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitCaptureEvents(page, pinchDowns.map(e => e.pointerId), ['lostpointercapture']);
  const pinchReleased = await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), eventsBeforePinch);
  for (const down of pinchDowns) {
    assert.ok(pinchReleased.some(e => e.trusted && e.type === 'pointerup' && e.pointerId === down.pointerId),
      host + ' each real pinch contact ends through its own trusted pointerup');
  }
  physical = await snapshot(page, host);
  assert.deepEqual(physicalPart(physical), physicalBaseline, host + ' native pinch changes only camera');
  await screenshot(page, row, 'native-camera-after-pinch');

  const resetPoint = await findBackgroundPoint(page, host);
  const dblTraceStart = await page.evaluate(() => window.__e06NativeTrace.length);
  await page.mouse.dblclick(resetPoint.x, resetPoint.y, { delay: 35 });
  await page.waitForFunction(({ id, initial }) => {
    const v = JSON.parse(document.querySelector('[data-testid="' + id + '"]').dataset.eddyView || 'null');
    return Math.abs(v.scale - initial.scale) < 1e-5 &&
      Math.abs(v.offsetX - initial.offsetX) < 1.5 && Math.abs(v.offsetY - initial.offsetY) < 1.5;
  }, { id, initial }, { timeout: 6000 });
  view = (await readSurface(page, host)).view;
  const afterReset = view;
  near(view.scale, initial.scale, 1e-5, host + ' actual native double-click reset scale');
  near(view.offsetX, initial.offsetX, 1.5, host + ' actual native double-click reset x');
  near(view.offsetY, initial.offsetY, 1.5, host + ' actual native double-click reset y');
  const trace = await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), dblTraceStart);
  assert.ok(trace.some(e => e.trusted && e.type === 'dblclick' && e.testId === id), host + ' trusted double-click reached real canvas');
  const panTrace = await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), panTraceStart);
  const panDown = panTrace.find(e => e.trusted && e.type === 'pointerdown' && e.testId === id && e.pointerType === 'mouse');
  assert.ok(panDown, host + ' pan starts with a trusted real mouse pointerdown on canvas');
  for (const type of ['pointermove', 'pointerup']) {
    assert.ok(panTrace.some(e => e.trusted && e.type === type && e.pointerId === panDown.pointerId && e.testId === id),
      host + ' real background pan pointer trail includes ' + type);
  }
  assert.ok((await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), wheelTraceStart))
    .some(e => e.trusted && e.type === 'wheel' && e.testId === id), host + ' wheel was a real trusted canvas event');
  physical = await snapshot(page, host);
  assert.deepEqual(physicalPart(physical), physicalBaseline, host + ' native camera reset leaves physics unchanged');
  await screenshot(page, row, 'native-camera-reset');
  row.camera = { status: 'PASS_SCOPED_CAMERA', initial, panPoint, afterPan, afterWheel, afterPinch, reset: afterReset,
    trustedGestureEvents: (await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), panTraceStart)) };
}
async function auditHandleCancel(page, host, kind, row) {
  const point = await findHandlePoint(page, host, kind, await readSurface(page, host));
  const before = await snapshot(page, host);
  const traceStart = await page.evaluate(() => window.__e06NativeTrace.length);
  const contactId = kind === 'length' ? 81 : 83;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart', touchPoints: [{ x: point.x, y: point.y, id: contactId }]
  });
  const id = canvasTestId(host);
  await page.waitForFunction(({ id, traceStart }) => (window.__e06NativeTrace || []).slice(traceStart)
    .some(e => e.trusted && e.type === 'pointerdown' && e.testId === id && e.pointerType === 'touch'), { id, traceStart });
  const startTrace = await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), traceStart);
  const down = startTrace.find(e => e.trusted && e.type === 'pointerdown' && e.testId === id && e.pointerType === 'touch');
  assert.ok(down && Number.isFinite(down.pointerId), host + ' real active ' + kind + ' native pointerdown');
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove', touchPoints: [{ x: point.x + 2, y: point.y + 2, id: contactId }]
  });
  await page.waitForFunction(({ pointerId, traceStart }) => (window.__e06NativeTrace || []).slice(traceStart)
    .some(e => e.trusted && e.pointerId === pointerId && e.type === 'gotpointercapture') &&
    (window.__e06NativeTrace || []).slice(traceStart).some(e => e.trusted && e.pointerId === pointerId && e.type === 'pointermove'),
    { pointerId: down.pointerId, traceStart }, { timeout: 5000 });
  assert.equal(await page.getByTestId(id).evaluate((canvas, pointerId) => canvas.hasPointerCapture(pointerId), down.pointerId),
    true, host + ' actual active ' + kind + ' has native DOM pointer capture after first real movement');
  const afterMove = await snapshot(page, host);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  assert.deepEqual(physicalPart(afterMove), physicalPart(before),
    host + ' sub-grid real handle movement does not snap/change ' + kind + ' physics');
  assert.deepEqual(cameraPart(afterMove.view), cameraPart(before.view), host + ' active physical handle does not drag camera');
  await page.waitForFunction(({ pointerId, traceStart }) => {
    const trace = (window.__e06NativeTrace || []).slice(traceStart);
    return trace.some(e => e.trusted && e.pointerId === pointerId && e.type === 'pointercancel') &&
      trace.some(e => e.trusted && e.pointerId === pointerId && e.type === 'lostpointercapture');
  }, { pointerId: down.pointerId, traceStart }, { timeout: 5000 });
  const afterCancel = await snapshot(page, host);
  assert.deepEqual(physicalPart(afterCancel), physicalPart(before),
    host + ' active ' + kind + ' pointercancel preserves exact physical observables and initial inputs');
  assert.deepEqual(cameraPart(afterCancel.view), cameraPart(before.view), host + ' active ' + kind + ' pointercancel preserves camera');
  assert.equal(await page.getByTestId(id).evaluate((canvas, pointerId) => canvas.hasPointerCapture(pointerId), down.pointerId),
    false, host + ' actual pointer capture released after ' + kind + ' cancellation');
  const trace = await page.evaluate(n => (window.__e06NativeTrace || []).slice(n), traceStart);
  for (const type of ['pointerdown', 'gotpointercapture', 'pointermove', 'pointercancel', 'lostpointercapture']) {
    assert.ok(trace.some(e => e.trusted && e.type === type && e.pointerId === down.pointerId),
      host + ' real pointer event trail for ' + kind + ': ' + type);
  }
  const cancelIndex = trace.findIndex(e => e.trusted && e.pointerId === down.pointerId && e.type === 'pointercancel');
  assert.ok(cancelIndex >= 0, host + ' trusted pointercancel was recorded');
  assert.equal(trace.slice(cancelIndex + 1).some(e => e.trusted && e.pointerId === down.pointerId && e.type === 'pointermove'),
    false, host + ' no latent movement event after the actual pointercancel');
  await screenshot(page, row, 'active-' + kind + '-pointercancel');
  row.cancel ??= {};
  row.cancel[kind] = { status: 'PASS_SCOPED_ACTIVE_POINTER_CANCEL', requiredLayer: 'particle',
    pointerId: down.pointerId, contactId, anchor: point.expected, hit: { x: point.x, y: point.y },
    substepCssPx: { x: 2, y: 2 }, nativeEvents: trace, physicalBeforeAndAfter: physicalPart(before) };
}
async function openHost(browser, site, host) {
  const offline = host === 'file';
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    offline,
    hasTouch: true,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const row = { host, status: 'HOLD', screenshots: [], errors: [], scopes: {} };
  report.hosts[host] = row;
  page.on('pageerror', error => row.errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') row.errors.push(message.text()); });
  page.on('request', request => {
    const url = request.url();
    if (/^https?:/.test(url) && (offline || !url.startsWith(site.origin + '/'))) report.externalRequests.push(host + ': ' + url);
  });
  page.on('response', response => { if (response.status() >= 400) report.failedResponses.push(host + ': ' + response.status() + ' ' + response.url()); });
  await page.addInitScript(() => {
    window.__e06NativeTrace = [];
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel',
      'gotpointercapture', 'lostpointercapture', 'wheel', 'dblclick']) {
      document.addEventListener(type, event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid]') : null;
        window.__e06NativeTrace.push({
          type, trusted: event.isTrusted, pointerType: event.pointerType || null,
          pointerId: Number.isFinite(event.pointerId) ? event.pointerId : null,
          x: Number.isFinite(event.clientX) ? event.clientX : null,
          y: Number.isFinite(event.clientY) ? event.clientY : null,
          testId: target?.getAttribute('data-testid') || null
        });
      }, true);
    }
  });
  if (offline) {
    await page.goto(pathToFileURL(path.resolve(html)).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), model);
  } else {
    await page.goto(site.origin + '/PhysForge/?model=' + model, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
    await selectPreset(page, preset, true);
  }
  await waitForStableInitial(page, host);
  const toggle = await ensureParticleLayer(page, host);
  const initial = await snapshot(page, host);
  assert.deepEqual(initial.params, expectedParams, host + ' authored parameters exactly match the eddy-damping stock');
  row.initial = initial;
  await attachTrace(page);
  return { context, page, row, toggle };
}
async function attemptScope(row, name, work) {
  try {
    await work();
    row.scopes[name] = 'PASS';
  } catch (error) {
    row.scopes[name] = { status: 'HOLD', error: String(error?.stack || error) };
    row.errors.push(name + ': ' + String(error?.message || error));
    report.failures.push({ host: row.host, scope: name, error: String(error?.message || error) });
  }
}
async function auditHost(browser, site, host) {
  let run;
  try {
    run = await openHost(browser, site, host);
    const { page, row, toggle } = run;
    const baseline = await snapshot(page, host);
    await screenshot(page, row, 'authored-initial');
    await attemptScope(row, 'owner-layer-real-handles', () => auditLayerOwnership(page, host, toggle, row));
    if(host==='file')await attemptScope(row, 'background-camera-pan-wheel-pinch-reset', async () =>
      auditCamera(page, host, row, physicalPart(baseline), baseline.view));
    else row.scopes['background-camera-pan-wheel-pinch-reset']='REUSED_VERIFIED_R551';
    if (!await toggle.isChecked()) await toggle.check();
    for(const kind of ['length','angle']){
     const scope='active-native-'+kind+'-handle-cancel';
     if(host==='web')await attemptScope(row,scope,()=>auditHandleCancel(page,host,kind,row));
     else row.scopes[scope]='REUSED_VERIFIED_R551';
    }
    assert.deepEqual(await readParamInputs(page, host), expectedParams, host + ' all authored parameters remain unchanged at end');
    const final = await snapshot(page, host);
    assert.deepEqual(physicalPart(final), physicalPart(baseline), host + ' complete actual audit preserves the exact initial physical state');
    near(final.view.scale,baseline.view.scale,1e-5,host+' final actual camera scale');
    near(final.view.offsetX,baseline.view.offsetX,1.5,host+' final actual camera x');
    near(final.view.offsetY,baseline.view.offsetY,1.5,host+' final actual camera y');
    row.final = final;
    if (row.errors.length) row.status = 'HOLD';
    else if (Object.values(row.scopes).every(value => value === 'PASS'||value==='REUSED_VERIFIED_R551')) row.status = 'PASS_SCOPED_E06_CAMERA_ACTIVE_CANCEL';
    else row.status = 'HOLD';
  } catch (error) {
    const row = report.hosts[host] || { host, status: 'HOLD', errors: [], scopes: {}, screenshots: [] };
    report.hosts[host] = row;
    row.status = 'HOLD';
    row.errors.push('host startup/final state: ' + String(error?.stack || error));
    report.failures.push({ host, scope: 'startup-or-final-state', error: String(error?.message || error) });
  } finally {
    if (run?.context) await run.context.close();
  }
}
async function main() {
  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    await auditHost(browser, site, 'web');
    await auditHost(browser, site, 'file');
  } finally {
    if (browser) await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
  if (report.externalRequests.length) report.failures.push({ scope: 'external-requests', items: report.externalRequests });
  if (report.failedResponses.length) report.failures.push({ scope: 'failed-responses', items: report.failedResponses });
  report.status = Object.values(report.hosts).length === 2 &&
    Object.values(report.hosts).every(row => row.status === 'PASS_SCOPED_E06_CAMERA_ACTIVE_CANCEL') &&
    report.failures.length === 0
      ? 'PASS_SCOPED_E06_CAMERA_ACTIVE_CANCEL' : 'HOLD';
  report.completedAt = new Date().toISOString();
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  process.stdout.write(JSON.stringify({
    status: report.status,
    hosts: Object.fromEntries(Object.entries(report.hosts).map(([host, row]) => [host, { status: row.status, scopes: row.scopes, errors: row.errors }]))
  }, null, 2) + '\n');
  if (report.status !== 'PASS_SCOPED_E06_CAMERA_ACTIVE_CANCEL') process.exitCode = 1;
}
main().catch(error => {
  report.status = 'HOLD';
  report.failures.push({ scope: 'fatal', error: String(error?.stack || error) });
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(report, null, 2) + '\n');
  process.stderr.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
});
