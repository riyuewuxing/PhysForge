#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// N02 only: safe Bohr teaching spectrum. This audit tests actual camera reachability
// on the native Web canvas and the disconnected single-file canvas; it edits no physics.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '9ee8a30c2935d9b89403a8a9c4a58664a49c4837';
const SOURCE = (process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT, encoding: 'utf8'
})).trim();
const MODEL = 'modern-rutherford-bohr';
const PRESET = 'bohr-balmer-ensemble-vs-single';
const VIEW = { width: 1440, height: 900 };
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-n02-bohr-camera');
const HTML = path.join(OUT, PRESET + '.html');
const SHA = b => createHash('sha256').update(b).digest('hex');
const PINS = [
  ['simulations/modern-rutherford-bohr/plugin.ts', '9c063b4cd70a85c05cd2304b9302d892252445cf'],
  ['simulations/modern-rutherford-bohr/presets.ts', '04170d8ab5952e7c70d4f5a4ca67b8c21fea7025'],
  ['simulations/modern-rutherford-bohr/engine.ts', 'aa2c016ab74e964281b4caf1081c1df26076fe26'],
  ['simulations/modern-rutherford-bohr/sceneGeometry.ts', 'c8ce65915553539ea1f5c938cb3b5ddb8274bef5'],
  ['apps/web/src/components/SimulationStage.tsx', '0cfa832339b32077386b0557726d98ce0d031bff'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', '2469c2b1247224906b1b499d477a8b72b74f94ea'],
  ['apps/singlefile-exporter/export.mjs', '0e8099e5bec793ccf75c72a2d57f983a6eec17bc'],
  ['apps/web/src/stage/ViewportController.ts', 'caa92a4ebc74fe4be45a8c5e109e1f876a27c17b'],
  ['scripts/visual-audit.mjs', 'd16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report = {
  schema: 'physforge.dot-direct.n02.bohr-camera.v1',
  base: BASE, source: SOURCE, model: MODEL, preset: PRESET, viewport: VIEW,
  scope: 'Only the safe static Bohr n=6 ensemble teaching spectrum. Test actual Web and disconnected file-origin canvas reachability for native blank-background pan, cursor-anchored wheel zoom, two-contact pinch, and camera-only double-click reset. Every camera gesture must preserve the exact rendered Bohr readback at t=0. No probe/parameter edits, no Rutherford/scattering, no real apparatus/source, no other model or preset, no ledger promotion or whole-model acceptance.',
  reused: {
    r362: 'RECEIPT_R367_O01_M01_N02_SCOPED.md; trusted probe-kind keyboard selection at fixed energy, both hosts; not repeated',
    r386: 'N02_BOHR_MAIN_LAYER_GATE_R378.md / RECEIPT_R387_X01_WEB_AND_N02_BOHR_LAYER.md; main-layer hide/restore, both hosts; not repeated',
    r434: 'N02_BOHR_KEYBOARD_FOCUS_R425.md; trusted local-button focus and Escape recovery, both hosts; not repeated',
    r245: 'RECEIPT_R47.md; actual native N02 probe-energy manipulation and independent readback; not repeated'
  },
  pins: [], sourceDiagnosis: null, offlineArtifact: null, hostRows: [],
  network: [], pageErrors: [], overall: 'HOLD', completedAt: null
};
await fs.mkdir(OUT, { recursive: true });
function blobSha(file) {
  return execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function sourceText(file) {
  return execFileSync('git', ['show', 'HEAD:' + file], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
  });
}
function cameraOnly(v) {
  return { width: v.width, height: v.height, scale: v.scale, offsetX: v.offsetX, offsetY: v.offsetY };
}
function close(a, b, tolerance, label) {
  assert.ok(Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance,
    label + ': ' + a + ' vs ' + b + ' ±' + tolerance);
}
function changed(a, b, key) {
  return Math.abs(Number(a[key]) - Number(b[key])) > 1e-5;
}
function worldAt(snapshot, point) {
  const v = snapshot.viewport, r = snapshot.rect;
  const x = (point.x - r.left) * v.width / r.width;
  const y = (point.y - r.top) * v.height / r.height;
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  return {
    x: (x - 0.45 * v.width - v.offsetX) / ppm,
    y: (0.5 * v.height + v.offsetY - y) / ppm
  };
}
function assertStaticSame(before, after, label) {
  assert.deepEqual(after.rendered, before.rendered, label + ': camera gesture changed N02 rendered physics/readout');
  assert.equal(after.rendered.mode, 'bohr', label + ': not on safe Bohr mode');
  assert.equal(after.rendered.outerTime, 0, label + ': Bohr comparison must remain at t=0');
}
function cameraTrace(page, canvasId) {
  return page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    window.__n02CameraTrace = [];
    const types = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel',
      'gotpointercapture', 'lostpointercapture', 'wheel', 'dblclick'];
    for (const type of types) document.addEventListener(type, e => {
      const target = e.target instanceof Element ? e.target : null;
      const record = {
        type, trusted: e.isTrusted, targetCanvas: target === canvas,
        pointerId: 'pointerId' in e ? e.pointerId : null,
        pointerType: 'pointerType' in e ? e.pointerType : null,
        clientX: 'clientX' in e ? e.clientX : null, clientY: 'clientY' in e ? e.clientY : null,
        deltaY: 'deltaY' in e ? e.deltaY : null, defaultPrevented: e.defaultPrevented
      };
      window.__n02CameraTrace.push(record);
      if (type === 'wheel') queueMicrotask(() => { record.defaultPrevented = e.defaultPrevented; });
    }, true);
  }, canvasId);
}
async function snapshot(page, host) {
  const id = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  const viewKey = host === 'web' ? 'atomicView' : 'atomicDirectViewport';
  return page.getByTestId(id).evaluate((el, key) => ({
    rendered: JSON.parse(el.dataset.atomicRendered || 'null'),
    viewport: JSON.parse(el.dataset[key] || 'null'),
    handles: JSON.parse(el.dataset.atomicHandles || '[]'),
    rect: el.getBoundingClientRect().toJSON()
  }), viewKey);
}
async function blankPath(page, host) {
  const id = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  return page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const rect = canvas.getBoundingClientRect();
    const viewKey = id === 'simulation-canvas' ? 'atomicView' : 'atomicDirectViewport';
    const view = JSON.parse(canvas.dataset[viewKey] || 'null');
    const handles = JSON.parse(canvas.dataset.atomicHandles || '[]');
    const handlePoints = handles.map(h => h.screen && Number.isFinite(h.screen.x) && Number.isFinite(h.screen.y)
      ? { x: rect.left + h.screen.x * rect.width / view.width, y: rect.top + h.screen.y * rect.height / view.height }
      : null).filter(Boolean);
    const overlayRects = [...document.querySelectorAll('[data-testid^="direct-scalar-n02-bohr-"]')]
      .filter(e => e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().height > 0)
      .map(e => e.getBoundingClientRect().toJSON());
    const candidates = [];
    for (const fx of [0.08, 0.18, 0.32, 0.68, 0.82, 0.92]) {
      for (const fy of [0.08, 0.18, 0.32, 0.68, 0.82, 0.92]) {
        const p = { x: rect.left + rect.width * fx, y: rect.top + rect.height * fy };
        if (document.elementFromPoint(p.x, p.y) !== canvas) continue;
        if (overlayRects.some(r => p.x >= r.left - 10 && p.x <= r.right + 10 && p.y >= r.top - 10 && p.y <= r.bottom + 10)) continue;
        if (handlePoints.some(h => Math.hypot(p.x - h.x, p.y - h.y) < 75)) continue;
        candidates.push(p);
      }
    }
    for (const a of candidates) for (const b of candidates) {
      if (Math.hypot(a.x - b.x, a.y - b.y) < 65) continue;
      let safe = true;
      for (let i = 0; i <= 8; i++) {
        const p = { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 };
        if (document.elementFromPoint(p.x, p.y) !== canvas ||
            overlayRects.some(r => p.x >= r.left - 10 && p.x <= r.right + 10 && p.y >= r.top - 10 && p.y <= r.bottom + 10) ||
            handlePoints.some(h => Math.hypot(p.x - h.x, p.y - h.y) < 75)) { safe = false; break; }
      }
      if (safe) return { a, b, rect: rect.toJSON(), canvasId: id };
    }
    throw new Error('No unobstructed, independently handle-clear canvas background path is reachable by elementFromPoint');
  }, id);
}
async function openPage(host, context, origin) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => report.pageErrors.push(host + ': ' + String(e)));
  page.on('console', m => { if (m.type() === 'error') report.pageErrors.push(host + ': ' + m.text()); });
  if (host === 'web') {
    await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    await page.getByTestId('preset-select').selectOption(PRESET);
  } else {
    await page.goto(pathToFileURL(HTML).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
  }
  const id = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  const key = host === 'web' ? 'atomicView' : 'atomicDirectViewport';
  await page.waitForFunction(({ id, key }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    try {
      const r = JSON.parse(canvas?.dataset.atomicRendered || 'null');
      const v = JSON.parse(canvas?.dataset[key] || 'null');
      return r?.mode === 'bohr' && r?.populationMode === 'ensemble' &&
        r?.outerTime === 0 && v && Number.isFinite(v.scale) && v.scale > 0 &&
        Number.isFinite(v.width) && Number.isFinite(v.height);
    } catch { return false; }
  }, { id, key }, { timeout: 20000 });
  const canvas = page.getByTestId(id);
  await canvas.waitFor({ state: 'visible' });
  const q = await snapshot(page, host);
  assert.ok(q.rect.width > 0 && q.rect.height > 0, host + ': actual Bohr canvas has no visible rect');
  assert.ok(q.rect.left >= 0 && q.rect.top >= 0 &&
    q.rect.right <= VIEW.width + 1 && q.rect.bottom <= VIEW.height + 1,
    host + ': actual Bohr canvas is outside the requested stage viewport: ' + JSON.stringify(q.rect));
  await cameraTrace(page, id);
  return { page, id, initial: q };
}
async function recordShot(page, host, gate, row) {
  const bytes = await page.screenshot({ animations: 'disabled' });
  const file = host + '-' + gate + '.png';
  await fs.writeFile(path.join(OUT, file), bytes);
  row.screenshot = { file, bytes: bytes.length, sha256: SHA(bytes) };
}
async function runGate(host, context, origin, gateName, task) {
  const row = { host, gate: gateName, status: 'HOLD', checks: [], error: null, trace: [] };
  report.hostRows.push(row);
  let page = null;
  try {
    const opened = await openPage(host, context, origin);
    page = opened.page;
    const { id, initial } = opened;
    row.stage = { canvasTestId: id, rect: initial.rect, viewport: cameraOnly(initial.viewport),
      model: { mode: initial.rendered.mode, populationMode: initial.rendered.populationMode, outerTime: initial.rendered.outerTime } };
    const reachabilityPath = await blankPath(page, host);
    row.initialCanvasHit = await page.evaluate(({ id, x, y }) =>
      document.elementFromPoint(x, y) === document.querySelector('[data-testid="' + id + '"]'),
      { id, x: reachabilityPath.a.x, y: reachabilityPath.a.y });
    row.safeBackgroundPath = reachabilityPath;
    assert.equal(row.initialCanvasHit, true, host + ': model blank canvas path is not reachable');
    await recordShot(page, host, gateName + '-before', row);
    const result = await task({ page, id, initial, row });
    row.checks.push(...result.checks);
    row.trace = await page.evaluate(() => window.__n02CameraTrace || []);
    await recordShot(page, host, gateName + '-after', row);
    row.status = row.checks.length > 0 && row.checks.every(c => c.pass) ? 'SCOPED_PASS' : 'HOLD';
  } catch (e) {
    row.error = String(e?.stack || e);
    if (page) {
      row.trace = await page.evaluate(() => window.__n02CameraTrace || []).catch(() => []);
      await recordShot(page, host, gateName + '-hold', row).catch(() => {});
    }
    row.status = 'HOLD';
  } finally {
    if (page) await page.close().catch(() => {});
  }
}
async function pinchPair(page, host) {
  const id = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  return page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const rect = canvas.getBoundingClientRect();
    const view = JSON.parse(canvas.dataset[id === 'simulation-canvas' ? 'atomicView' : 'atomicDirectViewport'] || 'null');
    const handles = JSON.parse(canvas.dataset.atomicHandles || '[]');
    const handlePoints = handles.map(h => h.screen && Number.isFinite(h.screen.x) && Number.isFinite(h.screen.y)
      ? { x: rect.left + h.screen.x * rect.width / view.width, y: rect.top + h.screen.y * rect.height / view.height }
      : null).filter(Boolean);
    const overlays = [...document.querySelectorAll('[data-testid^="direct-scalar-n02-bohr-"]')]
      .map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
    const safe = p => document.elementFromPoint(p.x, p.y) === canvas &&
      !overlays.some(r => p.x >= r.left - 10 && p.x <= r.right + 10 && p.y >= r.top - 10 && p.y <= r.bottom + 10) &&
      !handlePoints.some(h => Math.hypot(p.x - h.x, p.y - h.y) < 75);
    const candidates = [];
    for (const fx of [0.08, 0.18, 0.32, 0.68, 0.82, 0.92]) {
      for (const fy of [0.08, 0.18, 0.32, 0.68, 0.82, 0.92]) {
        const p = { x: rect.left + rect.width * fx, y: rect.top + rect.height * fy };
        if (safe(p)) candidates.push(p);
      }
    }
    for (const a of candidates) for (const b of candidates) {
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d < 90) continue;
      const ux = dx / d, uy = dy / d, cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const half = Math.min(34, d * 0.32);
      const p1 = { x: cx - ux * half, y: cy - uy * half };
      const p2 = { x: cx + ux * half, y: cy + uy * half };
      const p1End = { x: cx - ux * (half + 26), y: cy - uy * (half + 26) };
      const p2End = { x: cx + ux * (half + 26), y: cy + uy * (half + 26) };
      if (![p1, p2, p1End, p2End].every(safe)) continue;
      let pathsSafe = true;
      for (let i = 0; i <= 5; i++) {
        const t = i / 5;
        const q1 = { x: p1.x + (p1End.x - p1.x) * t, y: p1.y + (p1End.y - p1.y) * t };
        const q2 = { x: p2.x + (p2End.x - p2.x) * t, y: p2.y + (p2End.y - p2.y) * t };
        if (!safe(q1) || !safe(q2)) { pathsSafe = false; break; }
      }
      if (pathsSafe) return { a: p1, b: p2, aEnd: p1End, bEnd: p2End, canvasId: id };
    }
    throw new Error('No two-contact camera path is clear of DOM overlays and actual model handles');
  }, id);
}
function check(name, pass, detail) { return { name, pass: Boolean(pass), detail }; }
async function panGate({ page, id, initial }) {
  const path = await blankPath(page, id === 'simulation-canvas' ? 'web' : 'file');
  const before = await snapshot(page, id === 'simulation-canvas' ? 'web' : 'file');
  const distance = Math.hypot(path.b.x - path.a.x, path.b.y - path.a.y);
  await page.mouse.move(path.a.x, path.a.y);
  await page.mouse.down();
  await page.mouse.move(path.b.x, path.b.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(100);
  const after = await snapshot(page, id === 'simulation-canvas' ? 'web' : 'file');
  const events = await page.evaluate(() => window.__n02CameraTrace || []);
  const trusted = events.some(e => e.type === 'pointerdown' && e.trusted && e.targetCanvas && e.pointerType === 'mouse') &&
    events.some(e => e.type === 'pointermove' && e.trusted && e.targetCanvas && e.pointerType === 'mouse');
  assertStaticSame(before, after, 'native background pan');
  const moved = changed(before.viewport, after.viewport, 'offsetX') || changed(before.viewport, after.viewport, 'offsetY');
  return { checks: [
    check('actual blank canvas path hit-tested', true, { from: path.a, to: path.b, distance }),
    check('trusted native mouse events target exact N02 canvas', trusted, events.filter(e => e.pointerType === 'mouse')),
    check('camera offsets changed after background drag', moved, { before: cameraOnly(before.viewport), after: cameraOnly(after.viewport) }),
    check('rendered Bohr readback unchanged at t=0', true, { mode: after.rendered.mode, outerTime: after.rendered.outerTime })
  ] };
}
async function wheelGate({ page, id, initial }) {
  const host = id === 'simulation-canvas' ? 'web' : 'file';
  const path = await blankPath(page, host);
  const before = await snapshot(page, host);
  const anchor = { x: path.a.x, y: path.a.y }, worldBefore = worldAt(before, anchor);
  await page.mouse.move(anchor.x, anchor.y);
  await page.mouse.wheel(0, -160);
  await page.waitForTimeout(100);
  const after = await snapshot(page, host);
  const events = await page.evaluate(() => window.__n02CameraTrace || []);
  const wheel = events.filter(e => e.type === 'wheel' && e.trusted && e.targetCanvas);
  const zoomed = changed(before.viewport, after.viewport, 'scale');
  assertStaticSame(before, after, 'cursor-anchored wheel zoom');
  const worldAfter = worldAt(after, anchor);
  return { checks: [
    check('trusted wheel event reached exact N02 canvas and was consumed', wheel.length > 0 && wheel.at(-1).defaultPrevented,
      { events: wheel }),
    check('camera scale changed after wheel', zoomed, { before: before.viewport.scale, after: after.viewport.scale }),
    check('cursor anchor world point remained invariant', Math.hypot(worldBefore.x - worldAfter.x, worldBefore.y - worldAfter.y) <= 0.02,
      { worldBefore, worldAfter, tolerance: 0.02 }),
    check('rendered Bohr readback unchanged at t=0', true, { mode: after.rendered.mode, outerTime: after.rendered.outerTime })
  ] };
}
async function pinchGate({ page, id, initial }) {
  const host = id === 'simulation-canvas' ? 'web' : 'file';
  const contacts = await pinchPair(page, host);
  const before = await snapshot(page, host);
  const { a, b, aEnd: a2, bEnd: b2 } = contacts;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const point = (p, contactId) => ({ id: contactId, x: p.x, y: p.y, radiusX: 3, radiusY: 3, force: 1 });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(a, 41)] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(a, 41), point(b, 42)] });
  for (let i = 1; i <= 5; i++) {
    const t = i / 5;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [
      point({ x: a.x + (a2.x - a.x) * t, y: a.y }, 41),
      point({ x: b.x + (b2.x - b.x) * t, y: b.y }, 42)
    ] });
    await page.waitForTimeout(25);
  }
  await page.waitForTimeout(100);
  const afterMove = await snapshot(page, host);
  const events = await page.evaluate(() => window.__n02CameraTrace || []);
  const downs = events.filter(e => e.type === 'pointerdown' && e.trusted && e.targetCanvas && e.pointerType === 'touch');
  const captures = events.filter(e => e.type === 'gotpointercapture' && e.trusted && e.targetCanvas && e.pointerType === 'touch');
  const moves = events.filter(e => e.type === 'pointermove' && e.trusted && e.targetCanvas && e.pointerType === 'touch');
  const changedScale = changed(before.viewport, afterMove.viewport, 'scale');
  const changedOffset = changed(before.viewport, afterMove.viewport, 'offsetX') || changed(before.viewport, afterMove.viewport, 'offsetY');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  const after = await snapshot(page, host);
  assertStaticSame(before, after, 'two-contact native pinch');
  const pointerIds = [...new Set(downs.map(e => e.pointerId))];
  const distinct = pointerIds.length === 2;
  const movedBoth = pointerIds.every(pid => {
    const down = downs.find(e => e.pointerId === pid);
    return Boolean(down && moves.some(e => e.pointerId === pid &&
      Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 8));
  });
  const capturedBoth = pointerIds.every(pid => captures.some(e => e.pointerId === pid));
  return { checks: [
    check('two trusted native contacts reached exact canvas with distinct DOM pointer ids', downs.length >= 2 && distinct,
      { downs, cdpContactIds: [41, 42] }),
    check('both contacts made real native pointer movement', movedBoth, { moves, downs }),
    check('both native pointers acquired real canvas capture by completed pinch', capturedBoth, { captures }),
    check('two-contact pinch changed camera scale or offset', changedScale || changedOffset,
      { before: cameraOnly(before.viewport), after: cameraOnly(afterMove.viewport) }),
    check('rendered Bohr readback unchanged at t=0', true, { mode: after.rendered.mode, outerTime: after.rendered.outerTime })
  ] };
}
async function resetGate({ page, id }) {
  const host = id === 'simulation-canvas' ? 'web' : 'file';
  const blank = await blankPath(page, host);
  const before = await snapshot(page, host);
  await page.mouse.move(blank.a.x, blank.a.y);
  await page.mouse.down();
  await page.mouse.move(blank.b.x, blank.b.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(80);
  const moved = await snapshot(page, host);
  if (!(changed(before.viewport, moved.viewport, 'offsetX') || changed(before.viewport, moved.viewport, 'offsetY') ||
      changed(before.viewport, moved.viewport, 'scale'))) {
    return { checks: [check('reset has a direct camera state to restore', false,
      { reason: 'the actual native background pan path did not change the camera; reset is not credited from an unchanged default view',
        before: cameraOnly(before.viewport), afterPan: cameraOnly(moved.viewport) })] };
  }
  const eventsBefore = await page.evaluate(() => (window.__n02CameraTrace || []).length);
  await page.mouse.click(blank.a.x, blank.a.y, { clickCount: 2, delay: 35 });
  await page.waitForTimeout(100);
  const after = await snapshot(page, host);
  const events = await page.evaluate(() => window.__n02CameraTrace || []);
  const dbl = events.slice(eventsBefore).some(e => e.type === 'dblclick' && e.trusted && e.targetCanvas);
  assertStaticSame(before, after, 'camera-only double-click reset');
  const reset = ['width', 'height', 'scale', 'offsetX', 'offsetY'].every(k =>
    Math.abs(Number(after.viewport[k]) - Number(before.viewport[k])) <= 1e-5);
  return { checks: [
    check('trusted double-click reached exact N02 canvas', dbl, events.filter(e => e.type === 'dblclick')),
    check('double-click restored authored default camera only', reset,
      { before: cameraOnly(before.viewport), after: cameraOnly(after.viewport) }),
    check('rendered Bohr readback unchanged at t=0', true, { mode: after.rendered.mode, outerTime: after.rendered.outerTime })
  ] };
}
async function main() {
  assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(), SOURCE,
    'exact candidate source SHA');
  report.pins = PINS.map(([file, expected]) => ({ path: file, expected, actual: blobSha(file) }));
  for (const p of report.pins) assert.equal(p.actual, p.expected, 'R478 source pin changed: ' + p.path);
  const plugin = sourceText('simulations/modern-rutherford-bohr/plugin.ts');
  const web = sourceText('apps/web/src/components/SimulationStage.tsx');
  const fileApp = sourceText('apps/singlefile-exporter/src/SingleFileApp.tsx');
  const native = fileApp.match(/const nativeCameraGestures=([^;]+);/);
  const direct = fileApp.match(/const directCanvasSlice=([^;]+);/);
  const resizeUpdate = fileApp.match(/const updateSize = \(\) => \{([\\s\\S]*?)\\n    \};\\n    updateSize\(\);/);
  report.sourceDiagnosis = {
    safeBohrPresetPresent: sourceText('simulations/modern-rutherford-bohr/presets.ts').includes('bohr-balmer-ensemble-vs-single'),
    bohrIsStaticAnalytic: plugin.includes("timeSemantics:p=>p.mode==='bohr'?'static-analytic':'evolving'"),
    webPublishesActualBohrCamera: web.includes('canvas.dataset.atomicView=JSON.stringify'),
    standalonePublishesActualBohrCamera: fileApp.includes('atomicDirectViewport'),
    standaloneDirectCanvasEligibility: direct?.[1] ?? 'NOT_FOUND',
    standaloneNativeCameraEligibility: native?.[1] ?? 'NOT_FOUND',
    standaloneN02CameraEligibilityMissing: Boolean(native && !native[1].includes('atomicSlice')),
    standaloneResizeReappliesDefaultCameraWithoutManualViewGuard: Boolean(resizeUpdate &&
      resizeUpdate[1].includes('resolveSliceCamera(latestRef.current.params,width,height)') &&
      !resizeUpdate[1].includes('rollingManualView')),
    diagnosis: 'On this exact baseline the standalone canvas is in initialApparatusDrag/directCanvasSlice, but atomicSlice is absent from nativeCameraGestures. The standalone pointer pan/pinch, wheel listener, and double-click reset are gated by nativeCameraGestures. In addition, ResizeObserver updateSize reapplies resolveSliceCamera without checking rollingManualView, so a resize resets any manual camera. No N02 per-frame auto-fit was found in the idle draw path. These are source diagnoses; runtime behavior still requires actual browser evidence.'
  };
  assert.ok(report.sourceDiagnosis.safeBohrPresetPresent && report.sourceDiagnosis.bohrIsStaticAnalytic &&
    report.sourceDiagnosis.webPublishesActualBohrCamera && report.sourceDiagnosis.standalonePublishesActualBohrCamera,
    'N02 safe fixture/host camera source contract missing');
  const stdout = execFileSync(process.execPath, [path.join(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', HTML],
    { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 8 * 1024 * 1024 });
  const bytes = await fs.readFile(HTML);
  report.offlineArtifact = { path: path.relative(ROOT, HTML), bytes: bytes.length,
    sha256: SHA(bytes), builtFrom: SOURCE, model: MODEL, preset: PRESET,
    status: 'BUILT_FROM_EXACT_CANDIDATE', stdout: stdout.trim().slice(-1000) };
  const browser = await launchBrowser();
  const server = await startDistServer();
  const webContext = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, locale: 'zh-CN',
    serviceWorkers: 'block', hasTouch: true });
  await webContext.route('**/*', route => {
    let u; try { u = new URL(route.request().url()); } catch { return route.continue(); }
    if ((u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== server.origin) {
      report.network.push({ host: 'web', url: u.href }); return route.abort();
    }
    return route.continue();
  });
  const fileContext = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1, locale: 'zh-CN',
    serviceWorkers: 'block', hasTouch: true, offline: true });
  await fileContext.route('**/*', route => {
    let u; try { u = new URL(route.request().url()); } catch { return route.continue(); }
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      report.network.push({ host: 'file', url: u.href }); return route.abort();
    }
    return route.continue();
  });
  for (const [host, context] of [['web', webContext], ['file', fileContext]]) {
    await runGate(host, context, server.origin, 'background-pan', panGate);
    await runGate(host, context, server.origin, 'anchored-wheel', wheelGate);
    await runGate(host, context, server.origin, 'two-contact-pinch', pinchGate);
    await runGate(host, context, server.origin, 'camera-reset', resetGate);
  }
  await webContext.close().catch(() => {});
  await fileContext.close().catch(() => {});
  await browser.close().catch(() => {});
  if (server.server) await new Promise(resolve => server.server.close(resolve));
  if (report.network.length) report.overall = 'HOLD_EXTERNAL_NETWORK';
  else if (report.pageErrors.length) report.overall = 'HOLD_BROWSER_ERRORS';
  else if (report.hostRows.length === 8 && report.hostRows.every(r => r.status === 'SCOPED_PASS'))
    report.overall = 'PASS_SCOPED_N02_BOHR_CAMERA_BOTH_HOSTS';
  else report.overall = 'HOLD_N02_BOHR_CAMERA';
}
try { await main(); }
catch (e) { report.overall = 'HOLD'; report.fatal = String(e?.stack || e); }
finally {
  report.completedAt = new Date().toISOString();
  const file = path.join(OUT, 'report.json');
  await fs.writeFile(file, JSON.stringify(report, null, 2) + '\n');
  await fs.writeFile(path.join(OUT, 'report.sha256'), SHA(await fs.readFile(file)) + '  report.json\n');
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  if (report.overall !== 'PASS_SCOPED_N02_BOHR_CAMERA_BOTH_HOSTS') process.exitCode = 1;
}
