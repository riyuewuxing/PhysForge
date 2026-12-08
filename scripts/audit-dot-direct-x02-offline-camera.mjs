#!/usr/bin/env node
/**
 * X02 standalone/file-origin camera and physics-freeze audit.
 *
 * Run on a candidate SingleFileApp build after a model-scoped X02 native camera
 * opt-in is approved. This file does not edit the shared host and must not be
 * treated as a pass until run against the exact candidate export.
 *
 * Scope: exact authored caliper-micrometer-drill fixture; advance and pause
 * once to establish a real frozen nonzero-time state; then trusted blank-canvas
 * pan, cursor-anchored wheel zoom, two-contact pinch, and exact camera-only
 * double-click reset. Physics/readouts must remain unchanged throughout.
 * No instrument drag, parameter edit, layer toggle, physics oracle rerun,
 * Actions, or physical touch hardware test.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const MODEL = 'exp-electrical-error-lab';
const PRESET = 'caliper-micrometer-drill';
const CANVAS = 'sf-canvas';
const VIEWPORT = { width: 1440, height: 900, dpr: 1 };
const PINNED_BASE = '6f5f7bc1e7ed65729c67e35d06c8e88562e46d9f';
const OUT = path.resolve('artifacts/direct-x02-offline-camera');
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith('--')).map(x => {
  const i = x.indexOf('=');
  return i < 0 ? [x.slice(2), 'true'] : [x.slice(2, i), x.slice(i + 1)];
}));
const offlineHtml = path.resolve(args.html || 'artifacts/direct-offline-html/x02-caliper-micrometer-drill.html');
const outRoot = path.resolve(args.out || OUT);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const report = {
  schema: 'physforge.dot-direct.x02-offline-camera.v1',
  scope: 'Standalone/file-origin X02 caliper-micrometer-drill stock: real playback then pause; trusted background pan, anchored wheel zoom, two-contact pinch, camera-only double-click reset; assert exact native readback/frozen-time invariance. Camera opt-in is a prerequisite from the candidate product source; this script does not change hosts.',
  source: {
    pinnedCodeBase: PINNED_BASE,
    checkoutSha: process.env.GITHUB_SHA || null,
    checkoutRef: process.env.GITHUB_REF || null,
    candidateHostCommit: process.env.PF_X02_CAMERA_HOST_COMMIT || null,
    offlineHtml: null
  },
  productApplicability: {
    r279Standalone: 'NATIVE_CAMERA_GUARD_OMITS_X02; camera interaction expected to HOLD until reviewed model-only opt-in is in candidate host',
    web: 'OUT_OF_SCOPE_FOR_THIS_SCRIPT'
  },
  host: 'Standalone file:// offline browser context',
  model: MODEL,
  preset: PRESET,
  viewport: VIEWPORT,
  stateGate: null,
  camera: {},
  errors: [],
  externalRequests: [],
  screenshots: [],
  status: 'HOLD',
  completedAt: null
};
fs.mkdirSync(outRoot, { recursive: true });

function must(ok, label, details) {
  assert.ok(ok, label + (details === undefined ? '' : ': ' + JSON.stringify(details)));
}
function near(actual, expected, tolerance, label) {
  must(Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance,
    label, { actual, expected, tolerance });
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function handles(d) {
  const a = d.caliperHandle, b = d.microHandle;
  must(a && b && Number.isFinite(Number(a.x)) && Number.isFinite(Number(a.y))
    && Number.isFinite(Number(b.x)) && Number.isFinite(Number(b.y)),
  'Actual X02 render telemetry must provide caliper and micrometer landmarks', { a, b });
  return {
    caliper: { x: Number(a.x), y: Number(a.y) },
    micrometer: { x: Number(b.x), y: Number(b.y) }
  };
}
function physical(d) {
  return {
    mode: d.mode,
    t: Number(d.t),
    E: d.E,
    r: d.r,
    rA: d.rA,
    rV: d.rV,
    emf: d.emf,
    half: d.half,
    halfSupply: d.halfSupply,
    bulbWiring: d.bulbWiring,
    R: d.R,
    bulb: d.bulb,
    instrument: d.instrument,
    N: Number(d.N),
    targetV: Number(d.targetV),
    targetM: Number(d.targetM)
  };
}
function cameraPair(d) {
  const h = handles(d);
  return {
    caliper: h.caliper,
    micrometer: h.micrometer,
    separation: distance(h.caliper, h.micrometer),
    angleRad: Math.atan2(h.micrometer.y - h.caliper.y, h.micrometer.x - h.caliper.x),
    pxPerCaliperMm: Number(d.pxPerCaliperMm),
    pxPerMicroMm: Number(d.pxPerMicroMm)
  };
}
async function read(page) {
  return page.getByTestId(CANVAS).evaluate(el => {
    const raw = el.dataset.electricalErrorRendered;
    if (!raw) throw new Error('Missing X02 electricalErrorRendered dataset');
    const d = JSON.parse(raw), r = el.getBoundingClientRect();
    return {
      data: d,
      rect: { x: r.x, y: r.y, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
      backing: { width: el.width, height: el.height, clientWidth: el.clientWidth, clientHeight: el.clientHeight },
      url: location.href,
      browser: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio }
    };
  });
}
async function hitCanvas(page, p) {
  return page.evaluate(({ x, y }) => {
    const c = document.querySelector('[data-testid="sf-canvas"]');
    const el = document.elementFromPoint(x, y);
    return {
      exactCanvas: el === c,
      actualTestId: el instanceof HTMLElement ? el.getAttribute('data-testid') : null,
      tag: el && el.tagName || null,
      point: { x, y }
    };
  }, p);
}
function localClearance(local, d) {
  const h = handles(d);
  return Math.min(distance(local, h.caliper), distance(local, h.micrometer));
}
async function safeBlankPoint(page, sample, label, minClearance) {
  const fractions = [[.08,.12],[.92,.12],[.08,.88],[.92,.88],[.18,.50],[.82,.50],
    [.25,.18],[.75,.18],[.25,.82],[.75,.82],[.50,.12],[.50,.88],[.17,.30],[.83,.70]];
  for (const [fx, fy] of fractions) {
    const p = { x: sample.rect.x + sample.rect.width * fx, y: sample.rect.y + sample.rect.height * fy };
    const local = { x: p.x - sample.rect.x, y: p.y - sample.rect.y };
    const clearance = localClearance(local, sample.data);
    if (clearance < minClearance) continue;
    const hit = await hitCanvas(page, p);
    if (hit.exactCanvas) return { ...p, local, hit, clearancePx: clearance, label };
  }
  throw new Error('No verified blank X02 canvas hit away from both instrument landmarks: ' + label);
}
async function safePanPair(page, sample) {
  const fractions = [[.10,.22],[.88,.22],[.10,.78],[.88,.78],[.25,.18],[.75,.18],
    [.25,.82],[.75,.82],[.50,.14],[.50,.86]];
  const delta = { x: 46, y: 31 };
  for (const [fx, fy] of fractions) {
    const start = { x: sample.rect.x + sample.rect.width * fx, y: sample.rect.y + sample.rect.height * fy };
    const end = { x: start.x + delta.x, y: start.y + delta.y };
    const a = { x: start.x - sample.rect.x, y: start.y - sample.rect.y };
    const b = { x: end.x - sample.rect.x, y: end.y - sample.rect.y };
    const clearance = Math.min(localClearance(a, sample.data), localClearance(b, sample.data));
    if (clearance < 75) continue;
    const startHit = await hitCanvas(page, start), endHit = await hitCanvas(page, end);
    if (startHit.exactCanvas && endHit.exactCanvas) return { start, end, delta, startHit, endHit, minHandleClearancePx: clearance };
  }
  throw new Error('No actual background pan route hits sf-canvas while clearing both X02 landmarks');
}
async function safePinchPair(page, sample) {
  const centers = [[.27,.35],[.50,.32],[.73,.35],[.28,.67],[.50,.68],[.72,.67],[.42,.48],[.62,.48]];
  const startHalf = 46, endHalf = 62;
  for (const [fx, fy] of centers) {
    const center = { x: sample.rect.x + sample.rect.width * fx, y: sample.rect.y + sample.rect.height * fy };
    const start = [{ x: center.x - startHalf, y: center.y, id: 501 }, { x: center.x + startHalf, y: center.y, id: 502 }];
    const end = [{ x: center.x - endHalf, y: center.y, id: 501 }, { x: center.x + endHalf, y: center.y, id: 502 }];
    const all = [...start, ...end];
    const local = all.map(p => ({ x: p.x - sample.rect.x, y: p.y - sample.rect.y }));
    if (local.some(p => localClearance(p, sample.data) < 78)) continue;
    const hits = [];
    for (const p of all) hits.push(await hitCanvas(page, p));
    if (hits.every(h => h.exactCanvas)) return {
      center, start, end, startDistance: 2 * startHalf, endDistance: 2 * endHalf,
      expectedScaleRatio: endHalf / startHalf, hits,
      minHandleClearancePx: Math.min(...local.map(p => localClearance(p, sample.data)))
    };
  }
  throw new Error('No two-contact pinch route hits sf-canvas while avoiding both X02 instruments');
}
async function installTrace(page) {
  await page.addInitScript(() => {
    window.__pfX02OfflineCameraTrace = { pointer: [], wheel: [], dblclick: [] };
    const canvas = () => document.querySelector('[data-testid="sf-canvas"]');
    const save = type => e => {
      const c = canvas(), target = e.target;
      let captured = false;
      try { captured = !!(c && e.pointerId !== undefined && c.hasPointerCapture(e.pointerId)); } catch {}
      window.__pfX02OfflineCameraTrace.pointer.push({
        type, trusted: e.isTrusted, pointerType: e.pointerType || null, pointerId: e.pointerId ?? null,
        targetCanvas: target === c, insideCanvas: target === c || !!(target instanceof Element && target.closest?.('[data-testid="sf-canvas"]') === c),
        captured, clientX: e.clientX ?? null, clientY: e.clientY ?? null, time: performance.now()
      });
    };
    for (const type of ['pointerdown','pointermove','pointerup','pointercancel','gotpointercapture','lostpointercapture'])
      document.addEventListener(type, save(type), true);
    document.addEventListener('wheel', e => {
      window.__pfX02OfflineCameraTrace.wheel.push({
        trusted: e.isTrusted, targetCanvas: e.target === canvas(), deltaX: e.deltaX, deltaY: e.deltaY,
        clientX: e.clientX, clientY: e.clientY, time: performance.now()
      });
    }, true);
    document.addEventListener('dblclick', e => {
      window.__pfX02OfflineCameraTrace.dblclick.push({
        trusted: e.isTrusted, targetCanvas: e.target === canvas(),
        clientX: e.clientX, clientY: e.clientY, time: performance.now()
      });
    }, true);
  });
}
async function trace(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__pfX02OfflineCameraTrace || { pointer: [], wheel: [], dblclick: [] })));
}
async function waitMoved(page, before, timeout) {
  await page.waitForFunction(({ x, y }) => {
    const c = document.querySelector('[data-testid="sf-canvas"]');
    let d = null;
    try { d = JSON.parse(c?.dataset.electricalErrorRendered || 'null'); } catch {}
    return d && d.caliperHandle && Math.hypot(Number(d.caliperHandle.x) - x, Number(d.caliperHandle.y) - y) > .75;
  }, { x: Number(before.data.caliperHandle.x), y: Number(before.data.caliperHandle.y) }, { timeout });
}
async function screenshot(page, name) {
  const file = path.join(outRoot, name + '.png');
  const bytes = await page.screenshot({ path: file, fullPage: false, animations: 'disabled' });
  report.screenshots.push({ file, bytes: bytes.length, sha256: sha(bytes), viewport: page.viewportSize() });
  return file;
}
async function stablePausedTime(page, previous) {
  await page.waitForFunction(({ id, previous }) => {
    const button = document.querySelector('[data-testid="sf-play-pause"]');
    const c = document.querySelector('[data-testid="' + id + '"]');
    let d = null;
    try { d = JSON.parse(c?.dataset.electricalErrorRendered || 'null'); } catch {}
    const paused = (button?.textContent || '').includes('运行');
    return paused && d && Number.isFinite(Number(d.t)) && Math.abs(Number(d.t) - previous) < 1e-9;
  }, { id: CANVAS, previous }, { timeout: 7000 });
}
function assertPhysical(before, after, label) {
  assert.deepEqual(physical(after.data), physical(before.data), label + ' changed X02 physics or readbacks');
  must(Number(after.data.t) > 0, label + ' must preserve the genuine frozen nonzero-time state', after.data.t);
}
async function dispatchTouch(cdp, type, points) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id, radiusX: 4, radiusY: 4, force: .72, rotationAngle: 0 }))
  });
}
async function waitCaptured(page, ids) {
  await page.waitForFunction(ids => {
    const c = document.querySelector('[data-testid="sf-canvas"]');
    const e = window.__pfX02OfflineCameraTrace?.pointer || [];
    return ids.every(id => e.some(q => q.type === 'gotpointercapture' && q.trusted
      && q.pointerType === 'touch' && q.targetCanvas && q.pointerId === id));
  }, ids, { timeout: 5000 });
  const state = await page.getByTestId(CANVAS).evaluate((el, ids) => ids.map(id => ({ id, captured: el.hasPointerCapture(id) })), ids);
  must(state.every(x => x.captured), 'Both trusted touch pointer IDs captured by actual sf-canvas', state);
  return state;
}
async function generateExport() {
  fs.mkdirSync(path.dirname(offlineHtml), { recursive: true });
  execFileSync(process.execPath, [
    path.resolve('apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', offlineHtml
  ], { stdio: 'inherit' });
}
let browser = null;
let context = null;
async function main() {
  if (!args['reuse-html']) await generateExport();
  must(fs.existsSync(offlineHtml), 'Missing exported X02 standalone HTML', offlineHtml);
  const htmlBytes = fs.readFileSync(offlineHtml);
  report.source.offlineHtml = { path: offlineHtml, bytes: htmlBytes.length, sha256: sha(htmlBytes) };

  browser = await launchBrowser();
  try {
    context = await browser.newContext({
      viewport: { width: VIEWPORT.width, height: VIEWPORT.height },
      deviceScaleFactor: VIEWPORT.dpr,
      locale: 'zh-CN',
      hasTouch: true,
      offline: true,
      serviceWorkers: 'block'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await installTrace(page);
    page.on('pageerror', e => report.errors.push({ type: 'pageerror', message: e.message }));
    page.on('console', m => { if (m.type() === 'error') report.errors.push({ type: 'console', message: m.text() }); });
    page.on('request', r => {
      if (/^https?:/.test(r.url())) report.externalRequests.push(r.url());
    });
    await page.goto(pathToFileURL(offlineHtml).href, { waitUntil: 'load', timeout: 30000 });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible' });
    await page.getByTestId(CANVAS).waitFor({ state: 'visible' });
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      let d = null; try { d = JSON.parse(c?.dataset.electricalErrorRendered || 'null'); } catch {}
      return d && d.mode === 'caliper-micrometer' && Number(d.t) === 0
        && Number(d.N) === 50 && Number(d.targetV) === 23.46 && Number(d.targetM) === 5.73;
    }, null, { timeout: 15000 });

    const stock = await read(page);
    const stockPhysics = physical(stock.data);
    const stockCamera = cameraPair(stock.data);
    must(stock.url.startsWith('file:'), 'Standalone run must actually be from a file origin', stock.url);
    must(stock.browser.width === VIEWPORT.width && stock.browser.height === VIEWPORT.height,
      'Expected measured offline browser viewport', stock.browser);
    must(stock.rect.width > 400 && stock.rect.height > 300, 'Rendered X02 canvas has useful area', stock.rect);
    must(Number.isFinite(stockCamera.pxPerCaliperMm) && stockCamera.pxPerCaliperMm > 0
      && Number.isFinite(stockCamera.pxPerMicroMm) && stockCamera.pxPerMicroMm > 0,
    'Standalone camera has finite physical screen-scale telemetry', stockCamera);
    must(stockCamera.separation > 30, 'Independent meter landmarks are too close for camera measurement', stockCamera);
    report.stock = {
      url: stock.url, viewport: stock.browser, canvas: stock.rect, backing: stock.backing,
      preset: PRESET, readback: stockPhysics, cameraLandmarks: stockCamera,
      screenshot: await screenshot(page, 'x02-offline-camera-stock')
    };

    // The one selected pre-gesture interlock: enter a genuine running state, pause,
    // and establish a stable nonzero-time snapshot before testing camera-only input.
    const play = page.getByTestId('sf-play-pause');
    must(await play.isEnabled(), 'X02 class-mode play/pause control is enabled');
    const textBefore = await play.innerText();
    must(textBefore.includes('运行'), 'Fixture begins in the paused state', textBefore);
    await play.click();
    await page.waitForFunction(() => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      let d = null; try { d = JSON.parse(c?.dataset.electricalErrorRendered || 'null'); } catch {}
      const b = document.querySelector('[data-testid="sf-play-pause"]');
      return d && Number(d.t) > 0.02 && (b?.textContent || '').includes('暂停');
    }, null, { timeout: 8000 });
    const running = await read(page);
    const runningT = Number(running.data.t);
    must(runningT > 0.02, 'Actual run control must advance model time before pause', runningT);
    await play.click();
    await stablePausedTime(page, Number((await read(page)).data.t));
    await page.waitForTimeout(100);
    const frozen = await read(page);
    const frozenPhysics = physical(frozen.data);
    must(Number(frozen.data.t) > 0.02, 'Freeze gate must remain at a genuine nonzero model time', frozen.data.t);
    must((await play.innerText()).includes('运行'), 'Actual model is paused before camera gestures', await play.innerText());
    const afterFreezeSettle = await read(page);
    assert.deepEqual(physical(afterFreezeSettle.data), frozenPhysics, 'X02 physics/readout continued changing after pause');
    report.stateGate = {
      status: 'PASS_SCOPED_FROZEN_NONZERO_STATE',
      actualPlayPauseControl: 'sf-play-pause',
      start: stockPhysics,
      running: physical(running.data),
      paused: frozenPhysics,
      elapsedToPaused: frozenPhysics.t,
      screenshot: await screenshot(page, 'x02-offline-camera-frozen')
    };

    const baseline = await read(page);
    const baselinePhysics = physical(baseline.data);
    const baselineCamera = cameraPair(baseline.data);
    assert.deepEqual(baselinePhysics, frozenPhysics, 'Camera baseline must use the verified frozen state');
    report.camera.baseline = { physics: baselinePhysics, landmarks: baselineCamera, canvas: baseline.rect };

    // Trusted native mouse pan on blank canvas; exact hits and displacement of two
    // independent rendered apparatus landmarks are the camera oracle.
    const pan = await safePanPair(page, baseline);
    await page.mouse.move(pan.start.x, pan.start.y);
    await page.mouse.down();
    await page.mouse.move(pan.end.x, pan.end.y, { steps: 7 });
    await page.mouse.up();
    await waitMoved(page, baseline, 7000);
    const afterPan = await read(page);
    assertPhysical(baseline, afterPan, 'Actual blank-background pan');
    const h0 = handles(baseline.data), h1 = handles(afterPan.data);
    const dx1 = h1.caliper.x - h0.caliper.x, dy1 = h1.caliper.y - h0.caliper.y;
    const dx2 = h1.micrometer.x - h0.micrometer.x, dy2 = h1.micrometer.y - h0.micrometer.y;
    near(dx1, dx2, 1.5, 'Pan moves both meter landmarks by same x translation');
    near(dy1, dy2, 1.5, 'Pan moves both meter landmarks by same y translation');
    near(Math.abs(dx1), pan.delta.x, 2, 'Pan x scale equals true CSS pointer displacement');
    near(Math.abs(dy1), pan.delta.y, 2, 'Pan y scale equals true CSS pointer displacement');
    const panTrace = await trace(page);
    const pDown = panTrace.pointer.find(e => e.type === 'pointerdown' && e.trusted && e.pointerType === 'mouse' && e.targetCanvas);
    const pCapture = panTrace.pointer.find(e => e.type === 'gotpointercapture' && e.trusted && e.pointerType === 'mouse' && e.targetCanvas);
    const pUp = panTrace.pointer.find(e => e.type === 'pointerup' && e.trusted && e.pointerType === 'mouse' && e.targetCanvas);
    must(pDown && pCapture && pUp, 'Blank pan has trusted mouse down/capture/up on sf-canvas', { pDown, pCapture, pUp });
    report.camera.pan = {
      status: 'PASS_SCOPED', route: pan, landmarksBefore: { caliper: h0.caliper, micrometer: h0.micrometer },
      landmarksAfter: { caliper: h1.caliper, micrometer: h1.micrometer }, measuredTranslation: { dx1, dy1, dx2, dy2 },
      events: { down: pDown, capture: pCapture, up: pUp }, physicsPreserved: true,
      screenshot: await screenshot(page, 'x02-offline-camera-pan')
    };

    const beforeWheel = await read(page);
    const anchor = await safeBlankPoint(page, beforeWheel, 'cursor-anchored wheel', 65);
    const beforeWheelHandles = handles(beforeWheel.data);
    const beforeDistances = {
      caliper: distance(beforeWheelHandles.caliper, anchor.local),
      micrometer: distance(beforeWheelHandles.micrometer, anchor.local)
    };
    must(beforeDistances.caliper > 40 && beforeDistances.micrometer > 40,
      'Wheel anchor must not overlap either instrument landmark', beforeDistances);
    await page.mouse.move(anchor.x, anchor.y);
    await page.mouse.wheel(0, -80);
    await page.waitForFunction(({ x, y }) => {
      const c = document.querySelector('[data-testid="sf-canvas"]');
      let d = null; try { d = JSON.parse(c?.dataset.electricalErrorRendered || 'null'); } catch {}
      return d && Math.hypot(Number(d.caliperHandle.x) - x, Number(d.caliperHandle.y) - y) > .75;
    }, { x: beforeWheel.data.caliperHandle.x, y: beforeWheel.data.caliperHandle.y }, { timeout: 7000 });
    const afterWheel = await read(page);
    assertPhysical(baseline, afterWheel, 'Actual cursor-anchored wheel zoom');
    const afterWheelHandles = handles(afterWheel.data);
    const afterDistances = {
      caliper: distance(afterWheelHandles.caliper, anchor.local),
      micrometer: distance(afterWheelHandles.micrometer, anchor.local)
    };
    const ratios = {
      caliper: afterDistances.caliper / beforeDistances.caliper,
      micrometer: afterDistances.micrometer / beforeDistances.micrometer
    };
    near(ratios.caliper, ratios.micrometer, .04, 'Wheel zoom uses one anchored camera scale for both landmarks');
    const expectedWheel = Math.exp(.12);
    must(ratios.caliper > expectedWheel - .07 && ratios.caliper < expectedWheel + .07,
      'Actual wheel movement is consistent with the one-event offline camera zoom', { ratios, expectedWheel });
    const wheelEvents = (await trace(page)).wheel.filter(e => e.trusted && e.targetCanvas && e.deltaY < 0);
    must(wheelEvents.length > 0, 'Zoom came from a trusted wheel event directly targeted at sf-canvas', wheelEvents);
    report.camera.wheel = {
      status: 'PASS_SCOPED', anchor, beforeDistances, afterDistances, scaleRatios: ratios,
      expectedScaleFrom80CssPixels: expectedWheel, trustedEvents: wheelEvents, physicsPreserved: true,
      screenshot: await screenshot(page, 'x02-offline-camera-wheel')
    };

    const beforePinch = await read(page);
    const pinch = await safePinchPair(page, beforePinch);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
    const touchEnvironment = await page.evaluate(() => ({ maxTouchPoints: navigator.maxTouchPoints, hasTouch: 'ontouchstart' in window }));
    must(touchEnvironment.maxTouchPoints >= 2, 'Chromium CDP context exposes two touch points', touchEnvironment);
    const contactIds = pinch.start.map(p => p.id);
    let touchActive = false;
    try {
      await dispatchTouch(cdp, 'touchStart', [pinch.start[0]]);
      touchActive = true;
      await page.waitForTimeout(50);
      const trustedDowns = async () => (await trace(page)).pointer.filter(e =>
        e.type === 'pointerdown' && e.trusted && e.pointerType === 'touch' && e.targetCanvas);
      const atContact = (event, point) =>
        Math.hypot(Number(event.clientX) - point.x, Number(event.clientY) - point.y) < 3;
      let first = (await trustedDowns()).find(e => atContact(e, pinch.start[0]));
      if (!first) {
        const nudge = { ...pinch.start[0], x: pinch.start[0].x + 1 };
        must((await hitCanvas(page, nudge)).exactCanvas, 'One-CSS-pixel first-contact nudge stays on actual sf-canvas', nudge);
        await dispatchTouch(cdp, 'touchMove', [nudge]);
        pinch.start[0] = nudge;
        await page.waitForTimeout(60);
      }
      first = (await trustedDowns()).find(e => atContact(e, pinch.start[0]));
      must(first, 'First trusted DOM touch is observed at the first CDP contact location', {
        events: (await trace(page)).pointer.slice(-20), contact: pinch.start[0]
      });
      await page.waitForFunction(id => window.__pfX02OfflineCameraTrace.pointer.some(e =>
        e.type === 'gotpointercapture' && e.trusted && e.pointerType === 'touch'
        && e.targetCanvas && e.pointerId === id), first.pointerId, { timeout: 5000 });

      await dispatchTouch(cdp, 'touchStart', [pinch.start[0], pinch.start[1]]);
      await page.waitForTimeout(80);
      let trustedDownRecords = await trustedDowns();
      let second = trustedDownRecords.find(e => e.pointerId !== first.pointerId && atContact(e, pinch.start[1]));
      let secondCapture = second && (await trace(page)).pointer.some(e =>
        e.type === 'gotpointercapture' && e.trusted && e.pointerType === 'touch'
        && e.targetCanvas && e.pointerId === second.pointerId);
      if (!second || !secondCapture) {
        const nudge = { ...pinch.start[1], x: pinch.start[1].x + 1 };
        must((await hitCanvas(page, nudge)).exactCanvas, 'One-CSS-pixel second-contact nudge stays on actual sf-canvas', nudge);
        await dispatchTouch(cdp, 'touchMove', [pinch.start[0], nudge]);
        pinch.start[1] = nudge;
        await page.waitForTimeout(80);
        trustedDownRecords = await trustedDowns();
        second = trustedDownRecords.find(e => e.pointerId !== first.pointerId && atContact(e, pinch.start[1]));
      }
      must(second && second.pointerId !== first.pointerId && atContact(second, pinch.start[1]),
        'Second distinct trusted DOM touch matches second CDP contact location', {
          first, second, contacts: pinch.start, recentPointerEvents: (await trace(page)).pointer.slice(-24)
        });
      const domIds = [first.pointerId, second.pointerId];
      let captures = null;
      report.nativeContactToDom = contactIds.map((contactId, index) => ({
        contactId, pointerId: domIds[index], contactPoint: pinch.start[index]
      }));
      const started = await read(page);
      assertPhysical(beforePinch, started, 'Touch pinch start');
      const center = { x: pinch.center.x - beforePinch.rect.x, y: pinch.center.y - beforePinch.rect.y };
      const distancesBefore = Object.fromEntries(Object.entries(handles(beforePinch.data)).map(([k, p]) => [k, distance(p, center)]));
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const points = pinch.end.map((p, j) => ({
          id: contactIds[j],
          x: Math.round(pinch.start[j].x + (p.x - pinch.start[j].x) * f),
          y: Math.round(pinch.start[j].y + (p.y - pinch.start[j].y) * f)
        }));
        await dispatchTouch(cdp, 'touchMove', points);
        if (i === 1) {
          report.pendingPinch = { points, observed: (await trace(page)).pointer.filter(e => e.pointerType === 'touch') };
          captures = await waitCaptured(page, domIds).catch(async error => {
            report.pendingPinch.error = String(error?.stack || error);
            report.pendingPinch.observed = (await trace(page)).pointer.filter(e => e.pointerType === 'touch');
            report.pendingPinch.liveCapture = await page.getByTestId(CANVAS).evaluate((el, ids) => ids.map(id => ({ id, captured: el.hasPointerCapture(id) })), domIds);
            throw error;
          });
        }
        await page.waitForTimeout(45);
      }
      await page.waitForFunction(({ x, y }) => {
        const c = document.querySelector('[data-testid="sf-canvas"]');
        let d = null; try { d = JSON.parse(c?.dataset.electricalErrorRendered || 'null'); } catch {}
        return d && Math.hypot(Number(d.caliperHandle.x) - x, Number(d.caliperHandle.y) - y) > 2;
      }, { x: beforePinch.data.caliperHandle.x, y: beforePinch.data.caliperHandle.y }, { timeout: 8000 });
      const duringPinch = await read(page);
      assertPhysical(beforePinch, duringPinch, 'Actual two-contact pinch');
      await dispatchTouch(cdp, 'touchEnd', []);
      touchActive = false;
      await page.waitForTimeout(120);
      const afterPinch = await read(page);
      assertPhysical(beforePinch, afterPinch, 'Released two-contact pinch');
      const afterHandles = handles(afterPinch.data);
      const distancesAfter = Object.fromEntries(Object.entries(afterHandles).map(([k, p]) => [k, distance(p, center)]));
      const pinchRatios = Object.fromEntries(Object.keys(distancesBefore).map(k => [k, distancesAfter[k] / distancesBefore[k]]));
      near(pinchRatios.caliper, pinchRatios.micrometer, .07, 'Pinch uses one camera scale for both X02 instruments');
      must(pinchRatios.caliper > pinch.expectedScaleRatio - .10 && pinchRatios.caliper < pinch.expectedScaleRatio + .10,
        'Two-touch scale agrees with actual 92→124 CSS-pixel contact distance', { pinchRatios, expected: pinch.expectedScaleRatio });
      const allTouch = (await trace(page)).pointer.filter(e => e.trusted && e.pointerType === 'touch' && domIds.includes(e.pointerId));
      const downs = allTouch.filter(e => e.type === 'pointerdown' && e.targetCanvas);
      const ups = allTouch.filter(e => e.type === 'pointerup' && e.targetCanvas);
      const cancels = allTouch.filter(e => e.type === 'pointercancel');
      must(new Set(downs.map(e => e.pointerId)).size === 2, 'Two distinct trusted contacts begin on sf-canvas', downs);
      must(new Set(ups.map(e => e.pointerId)).size === 2 && ups.length >= 2, 'Both contacts end normally on sf-canvas', ups);
      must(cancels.length === 0, 'Pinch has no pointercancel', cancels);
      must(allTouch.some(e => e.type === 'pointermove' && e.captured && e.targetCanvas),
        'Touch pinch includes a move during native pointer capture', allTouch);
      report.camera.pinch = {
        status: 'PASS_SCOPED', contactPlan: pinch, capture: captures, touchEnvironment,
        scaleRatios: pinchRatios, expectedRatio: pinch.expectedScaleRatio, events: allTouch,
        physicsPreserved: true, hardwareTouch: 'NOT_RUN_BROWSER_CDP_TOUCH_EMULATION_ONLY',
        screenshot: await screenshot(page, 'x02-offline-camera-pinch')
      };
    } finally {
      if (touchActive) await dispatchTouch(cdp, 'touchCancel', []).catch(() => {});
      await cdp.detach().catch(() => {});
    }

    const beforeReset = await read(page);
    const resetPoint = await safeBlankPoint(page, beforeReset, 'camera-only double-click reset', 65);
    await page.mouse.move(resetPoint.x, resetPoint.y);
    await page.mouse.dblclick(resetPoint.x, resetPoint.y, { delay: 80 });
    await page.waitForTimeout(150);
    const afterReset = await read(page);
    assertPhysical(baseline, afterReset, 'Actual camera-only double-click reset');
    const finalCamera = cameraPair(afterReset.data);
    near(finalCamera.caliper.x, baselineCamera.caliper.x, 1, 'Camera reset restores caliper x');
    near(finalCamera.caliper.y, baselineCamera.caliper.y, 1, 'Camera reset restores caliper y');
    near(finalCamera.micrometer.x, baselineCamera.micrometer.x, 1, 'Camera reset restores micrometer x');
    near(finalCamera.micrometer.y, baselineCamera.micrometer.y, 1, 'Camera reset restores micrometer y');
    near(finalCamera.pxPerCaliperMm, baselineCamera.pxPerCaliperMm, .001, 'Camera reset restores caliper scale');
    near(finalCamera.pxPerMicroMm, baselineCamera.pxPerMicroMm, .001, 'Camera reset restores micrometer scale');
    const resets = (await trace(page)).dblclick.filter(e => e.trusted && e.targetCanvas);
    must(resets.length > 0, 'Camera reset is a genuine trusted double-click at sf-canvas', resets);
    report.camera.reset = {
      status: 'PASS_SCOPED', point: resetPoint, before: cameraPair(beforeReset.data), after: finalCamera,
      trustedEvents: resets, physicsPreserved: true,
      screenshot: await screenshot(page, 'x02-offline-camera-after-reset')
    };
    if (report.errors.length || report.externalRequests.length) {
      report.status = 'HOLD';
      throw new Error('Offline page errors/external requests: ' + JSON.stringify({ errors: report.errors, externalRequests: report.externalRequests }));
    }
    report.status = 'PASS_SCOPED_X02_OFFLINE_CAMERA_FROZEN_PHYSICS';
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
  }
}
async function run() {
  try { await main(); }
  catch (error) {
    report.status = 'HOLD';
    report.fatal = String(error && error.stack || error);
    process.exitCode = 1;
  } finally {
    report.completedAt = new Date().toISOString();
    const reportPath = path.join(outRoot, 'report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    process.stdout.write(JSON.stringify({
      status: report.status, source: report.source, stateGate: report.stateGate && report.stateGate.status,
      camera: Object.fromEntries(Object.entries(report.camera).map(([k, v]) => [k, v && v.status || (k === 'baseline' ? 'RECORDED' : 'HOLD')])),
      readback: report.camera.reset && report.camera.reset.after,
      screenshots: report.screenshots, errors: report.errors, externalRequests: report.externalRequests,
      fatal: report.fatal, report: reportPath
    }, null, 2) + '\n');
  }
}
await run();
