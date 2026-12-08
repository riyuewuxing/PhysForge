import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset as selectWebPreset } from './visual-audit.mjs';

// M11 native-touch candidate gate. All touch input is sent through Chromium CDP
// Input.dispatchTouchEvent; the DOM instrumentation below only observes events.
const SOURCE_BASE = '7f0ae819ab4d1c27cc4f1490d347d27d84e8a085';
const MODEL = 'mech-shm-resonance';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const FRAME_DATASET = 'shmRendered';
const VIEW_DATASET = 'pendulumFraming';
const LAYER_ID = 'pendulum';
const LAYER_LABEL = '非线性摆与等时性幽灵摆';
const WIDTH = 1024;
const HEIGHT = 768;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m11-native-touch');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const CASES = [
  {
    preset: 'small-angle-pendulum-reference',
    behavior: 'safe default 2° small-angle pendulum; native touch remains a modest classroom pose adjustment',
    stock: { mode: 'pendulum-compare', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 2, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 3.13 },
    target: { lengthL: 1.4, initialAngleDeg: 6 }
  },
  {
    preset: 'large-angle-nonisochronous',
    behavior: '60° nonlinear free pendulum versus linear reference; robust visible bob displacement',
    stock: { mode: 'pendulum-compare', lengthL: 1.2, gravityG: 9.8, massM: 1,
      initialAngleDeg: 60, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 2.86 },
    target: { lengthL: 1.4, initialAngleDeg: 55 }
  },
  {
    preset: 'damped-phase-spiral',
    behavior: 'damped-free state; initial pose is edited without advancing or erasing the dissipative model',
    stock: { mode: 'damped-free', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 45, dampingGamma: 0.25, driveAccelAmp: 0, driveOmega: 3 },
    target: { lengthL: 1.6, initialAngleDeg: 30 }
  },
  {
    preset: 'forced-resonance-peak',
    behavior: 'finite damped forced response; retain the independent drive and damping conditions',
    stock: { mode: 'forced-resonance', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 2, dampingGamma: 0.45, driveAccelAmp: 0.8, driveOmega: 3.065 },
    target: { lengthL: 1, initialAngleDeg: 14 }
  },
  {
    preset: 'zero-angle-equilibrium',
    behavior: 'zero-angle boundary equilibrium moved to a finite release angle; no artificial minimum start angle',
    stock: { mode: 'pendulum-compare', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 0, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 3 },
    target: { lengthL: 1.4, initialAngleDeg: 15 }
  }
];
const FORCED_TOUCH_REUSED = CASES.find(row => row.preset === 'forced-resonance-peak');
const PENDING_TOUCH_CASES = CASES.filter(row => row.preset !== 'forced-resonance-peak');
const MAX_BOB_CONTACT_ERROR_CSS = 4;
// Covers sub-pixel canvas rasterization at DPR 1 plus radial-highlight asymmetry.
const BOB_PAINT_SCAN_RADIUS_CSS = 28;
const RESONANCE_NA = {
  preset: 'undamped-resonance',
  status: 'N/A_NOT_TOUCHED',
  reason: 'Exact undamped linear resonance is a scalar singularity case, not a distinct touch-geometry oracle. This native-touch gate leaves it unchanged; R89 physics/geometry evidence is reused and no new resonance claim is made.'
};

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'UNKNOWN';
  }
}
function close(label, actual, expected, tolerance = 2e-8) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
function canvasSelector(offline) {
  return '[data-testid="' + (offline ? FILE_CANVAS : WEB_CANVAS) + '"]';
}
function parseDataset(value) {
  try { return value ? JSON.parse(value) : null; } catch { return null; }
}
async function readCanvas(page, offline) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, names) => {
    const rect = canvas.getBoundingClientRect();
    const parse = value => { try { return value ? JSON.parse(value) : null; } catch { return null; } };
    return {
      frame: parse(canvas.dataset[names.frame]),
      viewport: parse(canvas.dataset[names.view]),
      rect: { x: rect.x, y: rect.y, left: rect.left, right: rect.right,
        top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height },
      backing: { width: canvas.width, height: canvas.height },
      devicePixelRatio: window.devicePixelRatio,
      touchAction: getComputedStyle(canvas).touchAction
    };
  }, { frame: FRAME_DATASET, view: VIEW_DATASET });
}
const CAMERA_TRANSFORM_KEYS = ['width', 'height', 'scale', 'offsetX', 'offsetY'];
function cameraTransform(viewport, label) {
  assert.ok(viewport && CAMERA_TRANSFORM_KEYS.every(key => Number.isFinite(viewport[key])),
    label + ' missing finite viewport transform fields: ' + JSON.stringify(viewport));
  // 'automatic' is a host-fit policy flag, not part of the geometric camera
  // transform. A live drag temporarily freezes it; compare it as lifecycle state.
  return {
    width: viewport.width, height: viewport.height, scale: viewport.scale,
    offsetX: viewport.offsetX, offsetY: viewport.offsetY
  };
}
function automaticCameraMode(viewport) {
  return viewport && typeof viewport.automatic === 'boolean' ? viewport.automatic : null;
}
function compareCameraTransform(reference, current, label) {
  const before = cameraTransform(reference, label + ' initial');
  const after = cameraTransform(current, label + ' comparison');
  const delta = Object.fromEntries(CAMERA_TRANSFORM_KEYS.map(key => [key, after[key] - before[key]]));
  const unchanged = CAMERA_TRANSFORM_KEYS.every(key => {
    const tolerance = key === 'width' || key === 'height' ? 0 : 1e-8;
    return Math.abs(delta[key]) <= tolerance;
  });
  const beforeAutomatic = automaticCameraMode(reference);
  const afterAutomatic = automaticCameraMode(current);
  return {
    unchanged, before, after, delta,
    automaticMode: { before: beforeAutomatic, after: afterAutomatic,
      changed: beforeAutomatic !== afterAutomatic },
    ignoredPhysicalBounds: true
  };
}
async function waitForAutomaticMode(page, offline, expected, timeout = 8000) {
  await page.waitForFunction(({ sel, viewName, expectedMode }) => {
    const canvas = document.querySelector(sel);
    let view;
    try { view = JSON.parse(canvas?.dataset[viewName] || 'null'); } catch {}
    return view && typeof view.automatic === 'boolean' && view.automatic === expectedMode;
  }, { sel: canvasSelector(offline), viewName: VIEW_DATASET, expectedMode: expected }, { timeout });
}
function pageDistance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function expectedStandaloneViewScale(frame) {
  const modeScale = frame.mode === 'forced-resonance' ? 0.85 : 1.1;
  return Math.min(1, modeScale / frame.lengthL);
}
function classifyPostReleaseFit(host, before, during, after, frame) {
  const duringToAfter = compareCameraTransform(during, after, host.name + ' post-release camera');
  const automaticModeTransition = {
    before: automaticCameraMode(before),
    duringCapture: automaticCameraMode(during),
    afterRelease: automaticCameraMode(after)
  };
  if (duringToAfter.unchanged) return {
    status: 'NO_ADDITIONAL_POST_RELEASE_TRANSFORM_CHANGE',
    automaticModeTransition, duringToAfter
  };
  if (automaticModeTransition.duringCapture === false && automaticModeTransition.afterRelease === true) {
    return { status: 'POST_RELEASE_AUTOMATIC_HOST_REFIT',
      basis: 'automatic fit was frozen during native contact and restored after release',
      automaticModeTransition, duringToAfter };
  }
  const expectedScale = expectedStandaloneViewScale(frame);
  if (host.offline && Math.abs(after.scale - expectedScale) <= 1e-9) {
    return { status: 'POST_RELEASE_PLUGIN_DEFAULT_VIEW_SCALE_REFIT',
      basis: 'standalone viewport scale matches mech-shm-resonance defaultView.scale(lengthL)',
      expectedScale, actualScale: after.scale, automaticModeTransition, duringToAfter };
  }
  return { status: 'POST_RELEASE_TRANSFORM_CHANGE_UNCLASSIFIED', automaticModeTransition, duringToAfter };
}
async function waitForFrame(page, offline, expected) {
  await page.waitForFunction(({ sel, frameName, mode, angle, length }) => {
    const canvas = document.querySelector(sel);
    let f;
    try { f = JSON.parse(canvas?.dataset[frameName] || 'null'); } catch {}
    return f && f.mode === mode && Math.abs(f.t) < 1e-12 &&
      Math.abs(f.initialAngleDeg - angle) < 1e-8 && Math.abs(f.lengthL - length) < 1e-8;
  }, { sel: canvasSelector(offline), frameName: FRAME_DATASET,
    mode: expected.mode, angle: expected.initialAngleDeg, length: expected.lengthL }, { timeout: 15000 });
}
async function selectPreset(page, offline, row) {
  if (offline) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    assert.equal(await toggle.count(), 1, 'standalone M11 parameter panel control missing');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    const item = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + row.preset + '"]');
    assert.equal(await item.count(), 1, 'standalone exact M11 stock preset missing: ' + row.preset);
    await item.click();
    assert.equal(await item.getAttribute('aria-pressed'), 'true',
      'standalone exact M11 preset selector did not activate ' + row.preset);
  } else {
    const selector = page.getByTestId('preset-select');
    assert.equal(await selector.count(), 1, 'web M11 stock preset selector missing');
    await selectWebPreset(page, row.preset, true);
    assert.equal(await selector.inputValue(), row.preset, 'web selected a different M11 preset');
  }
  await waitForFrame(page, offline, row.stock);
}
function assertStock(frame, row, label) {
  assert.ok(frame, label + ' missing actual M11 rendered state');
  for (const [key, expected] of Object.entries(row.stock)) {
    if (key === 'mode') assert.equal(frame[key], expected, label + ' stock mode');
    else close(label + ' exact stock ' + key, Number(frame[key]), Number(expected), 2e-8);
  }
  close(label + ' reset time', Number(frame.t), 0, 1e-12);
  close(label + ' initial angular velocity', Number(frame.omega), 0, 1e-12);
  close(label + ' angle readback', Number(frame.thetaDeg), Number(row.stock.initialAngleDeg), 2e-8);
  const expectedEnergy = row.stock.massM * row.stock.gravityG * row.stock.lengthL *
    (1 - Math.cos(row.stock.initialAngleDeg * Math.PI / 180));
  close(label + ' independent stock energy', Number(frame.mechanicalEnergy), expectedEnergy, 2e-8);
}
function worldToPage(snapshot, world, label) {
  const view = snapshot.viewport, rect = snapshot.rect;
  assert.ok(view && [view.width, view.height, view.scale, view.offsetX, view.offsetY]
    .every(Number.isFinite) && view.scale > 0, label + ' missing measured pendulum viewport');
  assert.ok(rect && rect.width > 0 && rect.height > 0, label + ' missing canvas CSS rectangle');
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: rect.left + (0.45 * view.width + view.offsetX + world.x * ppm) * rect.width / view.width,
    y: rect.top + (0.5 * view.height + view.offsetY - world.y * ppm) * rect.height / view.height
  };
}
function bobWorld(frame) {
  return { x: frame.lengthL * Math.sin(frame.thetaRad), y: -frame.lengthL * Math.cos(frame.thetaRad) };
}
function targetWorld(target) {
  const angle = target.initialAngleDeg * Math.PI / 180;
  return { x: target.lengthL * Math.sin(angle), y: -target.lengthL * Math.cos(angle) };
}
async function inspectPaint(page, offline, point, label) {
  const result = await page.locator(canvasSelector(offline)).evaluate((canvas, target) => {
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const sx = canvas.width / Math.max(1, rect.width), sy = canvas.height / Math.max(1, rect.height);
    const x = (target.x - rect.left) * sx, y = (target.y - rect.top) * sy;
    const cx = Math.round(x), cy = Math.round(y), radius = 18;
    const rx = Math.ceil(radius * sx), ry = Math.ceil(radius * sy);
    const x0 = Math.max(0, cx - rx), y0 = Math.max(0, cy - ry);
    const x1 = Math.min(canvas.width - 1, cx + rx), y1 = Math.min(canvas.height - 1, cy + ry);
    const output = { readable: Boolean(context), rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      candidatePage: target, candidateBacking: { x, y }, backing: { width: canvas.width, height: canvas.height },
      devicePixelRatio: window.devicePixelRatio, radiusCss: radius };
    if (!context || x1 < x0 || y1 < y0) return { ...output, blue: 0, coreBlue: 0 };
    const image = context.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    let blue = 0, coreBlue = 0, nearest = null;
    for (let py = 0; py < image.height; py++) for (let px = 0; px < image.width; px++) {
      const k = (py * image.width + px) * 4;
      const r = image.data[k], g = image.data[k + 1], b = image.data[k + 2], a = image.data[k + 3];
      if (a > 80 && b > 100 && b - r > 24 && g - r > 14) {
        const dx = (x0 + px - x) / sx, dy = (y0 + py - y) / sy;
        const d = Math.hypot(dx, dy);
        if (d <= radius) blue++;
        if (Math.abs(dx) <= 5 && Math.abs(dy) <= 5) coreBlue++;
        if (!nearest || d < nearest.distanceCss) nearest = { distanceCss: d, rgb: [r, g, b, a] };
      }
    }
    return { ...output, blue, coreBlue, nearestBluePixel: nearest };
  }, { x: point.x, y: point.y });
  assert.ok(result.readable && result.blue >= 80 && result.coreBlue >= 20,
    label + ' touch start is not on the real painted blue bob: ' + JSON.stringify(result));
  return result;
}
async function measureBobPaint(page, offline, center, label, radiusCss = BOB_PAINT_SCAN_RADIUS_CSS) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, target) => {
    const rect = canvas.getBoundingClientRect();
    const context = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const sx = canvas.width / Math.max(1, rect.width), sy = canvas.height / Math.max(1, rect.height);
    const backingX = (target.point.x - rect.left) * sx, backingY = (target.point.y - rect.top) * sy;
    const rx = Math.ceil(target.radiusCss * sx), ry = Math.ceil(target.radiusCss * sy);
    const cx = Math.round(backingX), cy = Math.round(backingY);
    const x0 = Math.max(0, cx - rx), y0 = Math.max(0, cy - ry);
    const x1 = Math.min(canvas.width - 1, cx + rx), y1 = Math.min(canvas.height - 1, cy + ry);
    const result = { readable: Boolean(context), label: target.label,
      candidatePage: target.point, candidateBacking: { x: backingX, y: backingY },
      radiusCss: target.radiusCss,
      rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
      backing: { width: canvas.width, height: canvas.height },
      devicePixelRatio: window.devicePixelRatio, bluePixelCount: 0,
      blueCentroidPage: null, nearestBluePixel: null, blueBoundsPage: null };
    if (!context || x1 < x0 || y1 < y0) return result;
    const image = context.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    let count = 0, sumX = 0, sumY = 0, nearest = null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let py = 0; py < image.height; py++) for (let px = 0; px < image.width; px++) {
      const k = (py * image.width + px) * 4;
      const r = image.data[k], g = image.data[k + 1], b = image.data[k + 2], a = image.data[k + 3];
      if (!(a > 80 && b > 100 && b - r > 24 && g - r > 14)) continue;
      const pageX = rect.left + (x0 + px + 0.5) / sx;
      const pageY = rect.top + (y0 + py + 0.5) / sy;
      const distanceCss = Math.hypot(pageX - target.point.x, pageY - target.point.y);
      if (distanceCss > target.radiusCss) continue;
      count++; sumX += pageX; sumY += pageY;
      minX = Math.min(minX, pageX); minY = Math.min(minY, pageY);
      maxX = Math.max(maxX, pageX); maxY = Math.max(maxY, pageY);
      if (!nearest || distanceCss < nearest.distanceCss) nearest = { page: { x: pageX, y: pageY }, distanceCss,
        rgb: [r, g, b, a] };
    }
    result.bluePixelCount = count;
    result.blueCentroidPage = count ? { x: sumX / count, y: sumY / count } : null;
    result.nearestBluePixel = nearest;
    result.blueBoundsPage = count ? { left: minX, top: minY, right: maxX, bottom: maxY } : null;
    return result;
  }, { point: center, radiusCss, label });
}
async function actualHit(page, offline, point) {
  return page.evaluate(({ sel, x, y }) => {
    const canvas = document.querySelector(sel);
    const target = document.elementFromPoint(x, y);
    const describe = element => {
      if (!(element instanceof Element)) return null;
      const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
      return {
        tag: element.tagName, id: element.id || null,
        testId: element.getAttribute('data-testid'),
        role: element.getAttribute('role'),
        ariaLabel: element.getAttribute('aria-label'),
        className: String(element.className || '').slice(0, 180),
        text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100),
        hidden: Boolean(element.hidden),
        rect: { x: rect.x, y: rect.y, left: rect.left, top: rect.top,
          right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height },
        style: { position: style.position, zIndex: style.zIndex,
          pointerEvents: style.pointerEvents, display: style.display, visibility: style.visibility }
      };
    };
    const ancestors = [];
    for (let node = target, depth = 0; node instanceof Element && depth < 8; node = node.parentElement, depth++) {
      ancestors.push(describe(node));
    }
    const panelSelector = '#workbench-parameter-panel,[data-testid="right-control-panel"],#sf-parameter-panel,[data-testid="sf-parameter-panel"]';
    const panelBlocker = target?.closest(panelSelector) || null;
    const pointOverlays = [...document.querySelectorAll('body *')].filter(element => {
      if (element === target || element === canvas) return false;
      const style = getComputedStyle(element), rect = element.getBoundingClientRect();
      return ['absolute', 'fixed', 'sticky'].includes(style.position) &&
        style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none' &&
        Number(style.opacity || 1) > 0.01 && x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    }).map(describe).sort((a, b) => {
      const za = Number(a.style.zIndex) || 0, zb = Number(b.style.zIndex) || 0;
      return zb - za;
    }).slice(0, 10);
    const rect = canvas?.getBoundingClientRect();
    const button = document.querySelector('[data-testid="btn-tools-parameter-panel"],[data-testid="sf-toggle-parameters"]');
    const panel = document.querySelector(panelSelector);
    const describeRect = element => {
      if (!element) return null;
      const r = element.getBoundingClientRect(), s = getComputedStyle(element);
      return { rect: { x: r.x, y: r.y, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        visible: r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden',
        hidden: Boolean(element.hidden), position: s.position, zIndex: s.zIndex, pointerEvents: s.pointerEvents,
        testId: element.getAttribute('data-testid'), id: element.id || null };
    };
    return {
      point: { x, y }, protocol: location.protocol, targetIsCanvas: target === canvas,
      target: describe(target), targetTestId: target?.getAttribute('data-testid') || null,
      canvasTestId: canvas?.getAttribute('data-testid') || null,
      touchAction: canvas ? getComputedStyle(canvas).touchAction : null,
      scroll: { x: window.scrollX, y: window.scrollY },
      canvasRect: describeRect(canvas), actualTargetAncestors: ancestors,
      closestParameterPanel: describe(panelBlocker), visibleOverlaysCoveringPoint: pointOverlays,
      parameterPanelToggle: button ? { ...describe(button), expanded: button.getAttribute('aria-expanded') } : null,
      parameterPanel: describeRect(panel)
    };
  }, { sel: canvasSelector(offline), x: point.x, y: point.y });
}
async function panelControlState(page, offline) {
  return page.evaluate(isFile => {
    const button = document.querySelector(isFile
      ? '[data-testid="sf-toggle-parameters"]'
      : '[data-testid="btn-tools-parameter-panel"]');
    const panel = document.querySelector(isFile
      ? '#sf-parameter-panel,[data-testid="sf-parameter-panel"]'
      : '#workbench-parameter-panel,[data-testid="right-control-panel"]');
    const describe = element => {
      if (!element) return null;
      const rect = element.getBoundingClientRect(), style = getComputedStyle(element);
      return { tag: element.tagName, id: element.id || null,
        testId: element.getAttribute('data-testid'), ariaExpanded: element.getAttribute('aria-expanded'),
        text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        hidden: Boolean(element.hidden),
        rect: { x: rect.x, y: rect.y, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
          width: rect.width, height: rect.height },
        style: { display: style.display, visibility: style.visibility, position: style.position, zIndex: style.zIndex } };
    };
    return { toggle: describe(button), panel: describe(panel) };
  }, offline);
}
async function closeParameterPanel(host, label) {
  const before = await panelControlState(host.page, host.offline);
  const buttonId = host.offline ? 'sf-toggle-parameters' : 'btn-tools-parameter-panel';
  const button = host.page.getByTestId(buttonId);
  assert.equal(await button.count(), 1, label + ' actual host panel-toggle control missing');
  assert.equal(await button.isVisible(), true, label + ' actual panel-toggle control not visible');
  const expanded = await button.getAttribute('aria-expanded');
  assert.equal(expanded, 'true', label + ' panel was reported as blocking but its actual toggle is not expanded');
  await button.click();
  await host.page.waitForFunction(isFile => {
    const button = document.querySelector(isFile
      ? '[data-testid="sf-toggle-parameters"]'
      : '[data-testid="btn-tools-parameter-panel"]');
    const panel = document.querySelector(isFile
      ? '#sf-parameter-panel,[data-testid="sf-parameter-panel"]'
      : '#workbench-parameter-panel,[data-testid="right-control-panel"]');
    if (button?.getAttribute('aria-expanded') !== 'false') return false;
    if (!panel) return true;
    const rect = panel.getBoundingClientRect(), style = getComputedStyle(panel);
    return Boolean(panel.hidden || style.display === 'none' || style.visibility === 'hidden' || rect.width === 0 || rect.height === 0);
  }, host.offline, { timeout: 5000 });
  await host.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const after = await panelControlState(host.page, host.offline);
  return { closedThroughActualUI: true, control: buttonId, before, after };
}
async function ensureCanvasTargets(host, initial, targetWorlds, label) {
  let snapshot = initial;
  const measure = async state => {
    const targets = targetWorlds.map(target => {
      const point = worldToPage(state, target.world, label + ' ' + target.name);
      return { name: target.name, world: target.world, page: point,
        insideCanvas: point.x >= state.rect.left && point.x <= state.rect.right &&
          point.y >= state.rect.top && point.y <= state.rect.bottom };
    });
    const hits = [];
    for (const target of targets) hits.push(await actualHit(host.page, host.offline, target.page));
    return { targets, hits };
  };
  let measured = await measure(snapshot), firstMeasured = measured, panelAdjustment = null;
  const blocked = measured.hits.filter(hit => !hit.targetIsCanvas);
  if (blocked.length && blocked.some(hit => hit.closestParameterPanel)) {
    try {
      panelAdjustment = await closeParameterPanel(host, label);
      const afterPanel = await readCanvas(host.page, host.offline);
      assert.deepEqual(afterPanel.frame, snapshot.frame, label + ' closing the real parameter panel changed model physics');
      snapshot = afterPanel;
      measured = await measure(snapshot);
    } catch (error) {
      error.targetDiagnostics = { firstSnapshot: snapshot, initialTargets: firstMeasured.targets,
        initialHits: firstMeasured.hits, attemptedPanelClose: panelAdjustment,
        panelState: await panelControlState(host.page, host.offline).catch(failure => ({ error: String(failure) })) };
      throw error;
    }
  }
  const blockedAfter = measured.hits.filter(hit => !hit.targetIsCanvas);
  if (blockedAfter.length) {
    const error = new Error(label + ' actual bob/input target remains obscured after the permitted real panel-close check');
    error.targetDiagnostics = { panelAdjustment, hitsBefore: firstMeasured.hits, hitsAfter: measured.hits,
      targetsBefore: firstMeasured.targets, targetsAfter: measured.targets,
      initialCanvasRect: initial.rect, currentCanvasRect: snapshot.rect };
    throw error;
  }
  return { snapshot, targets: measured.targets, hits: measured.hits, panelAdjustment };
}
async function holdSnapshot(host, result) {
  const current = await readCanvas(host.page, host.offline).catch(error => ({ readError: String(error), frame: null, viewport: null, rect: null }));
  const locus = result.targetLocus || {};
  const candidates = [
    ['start', locus.startPage || locus.start || result.start],
    ['target', locus.targetPage || locus.end || result.end]
  ].filter(([, point]) => point && Number.isFinite(point.x) && Number.isFinite(point.y));
  const pointHits = [];
  for (const [name, point] of candidates) {
    pointHits.push({ name, point, ...(await actualHit(host.page, host.offline, point).catch(error => ({ error: String(error) }))) });
  }
  const ui = await host.page.evaluate(() => {
    const selectors = [
      '[data-testid="app-shell"]', '[data-testid="topbar"]', '[data-testid="left-catalog-rail"]',
      '[data-testid="right-control-panel"]', '#workbench-parameter-panel',
      '[data-testid="btn-tools-parameter-panel"]', '[data-testid="sf-toggle-parameters"]',
      '[data-testid="sf-parameter-panel"]', '#sf-parameter-panel'
    ];
    const describe = element => {
      if (!element) return null;
      const r = element.getBoundingClientRect(), style = getComputedStyle(element);
      return { tag: element.tagName, id: element.id || null, testId: element.getAttribute('data-testid'),
        ariaExpanded: element.getAttribute('aria-expanded'), hidden: Boolean(element.hidden),
        rect: { x: r.x, y: r.y, left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
        style: { position: style.position, zIndex: style.zIndex, display: style.display,
          visibility: style.visibility, pointerEvents: style.pointerEvents },
        text: (element.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120) };
    };
    return { page: { href: location.href, viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
        scroll: { x: scrollX, y: scrollY }, activeElement: describe(document.activeElement) },
      ui: selectors.map(selector => ({ selector, element: describe(document.querySelector(selector)) })) };
  }).catch(error => ({ error: String(error) }));
  return { capturedAt: new Date().toISOString(), sourceBase: SOURCE_BASE, runtimeSource: sourceRevision(),
    host: host.name, offline: host.offline, preset: result.preset || result.id?.split('/')[1] || null,
    status: 'HOLD-before-next-case-or-context-cleanup', targetLocus: locus,
    exactModelSnapshot: current, targetElementSnapshots: pointHits, uiSnapshot: ui,
    completeEventTrace: await readTrace(host.page, host.offline).catch(() => []) };
}
async function captureFailureViewport(host, name, report) {
  const bytes = await host.page.screenshot({ animations: 'disabled' });
  const file = name.replace(/[^A-Za-z0-9._/-]+/g, '_') + '-viewport-HOLD.png';
  const absolute = path.join(OUT, file);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, bytes);
  const row = { file: path.relative(ROOT, absolute), sha256: hash(bytes), bytes: bytes.length };
  report.images.push(row);
  return row;
}
function installNativeEventObserver(page, offline) {
  // Observe once at document capture so retargeted got/lost events remain
  // visible. Capture is pending during pointerdown; the post-dispatch microtask
  // records the pending setPointerCapture state before Chromium emits got on
  // the next native pointer event.
  return page.evaluate(sel => {
    const canvas = document.querySelector(sel);
    if (!canvas) throw new Error('M11 native-touch audit canvas is missing: ' + sel);
    const key = '__m11NativeTouchAuditEvents';
    canvas[key] = [];
    window.__m11NativeTouchAuditCanvas = canvas;
    const describe = element => {
      if (!(element instanceof Element)) return null;
      return { tag: element.tagName, id: element.id || null,
        testId: element.getAttribute('data-testid'), role: element.getAttribute('role') };
    };
    if (!window.__m11NativeTouchAuditObserverInstalled) {
      const record = event => {
        const targetCanvas = window.__m11NativeTouchAuditCanvas;
        if (!(targetCanvas instanceof HTMLCanvasElement)) return;
        // gotpointercapture/lostpointercapture are PointerEvents too, but their names do not start with "pointer".
        // Identify every native PointerEvent by its actual finite pointerId; never infer or synthesize an ID.
        const pointer = Number.isFinite(event.pointerId);
        const pointerId = pointer ? event.pointerId : null;
        const pointTarget = Number.isFinite(event.clientX)
          ? document.elementFromPoint(event.clientX, event.clientY) : null;
        const row = {
          type: event.type, timeStamp: event.timeStamp, isTrusted: event.isTrusted,
          pointerId, pointerType: pointer ? event.pointerType : null,
          isPrimary: pointer ? event.isPrimary : null, buttons: pointer ? event.buttons : null,
          clientX: pointer ? event.clientX : null, clientY: pointer ? event.clientY : null,
          target: describe(event.target), targetIsCanvas: event.target === targetCanvas,
          targetTestId: event.target?.getAttribute?.('data-testid') || null,
          hitTarget: describe(pointTarget), hitTestId: pointTarget?.getAttribute?.('data-testid') || null,
          hasPointerCaptureAtDocumentCapture: pointer ? targetCanvas.hasPointerCapture(pointerId) : null,
          changedTouches: !pointer && event.changedTouches ? Array.from(event.changedTouches).map(point => ({
            identifier: point.identifier, clientX: point.clientX, clientY: point.clientY,
            target: describe(point.target), targetIsCanvas: point.target === targetCanvas
          })) : []
        };
        targetCanvas[key].push(row);
        if (pointer) queueMicrotask(() => {
          row.pendingCaptureAfterDispatch = targetCanvas.hasPointerCapture(pointerId);
          row.captureTargetAfterDispatch = document.elementFromPoint(event.clientX, event.clientY)?.getAttribute?.('data-testid') || null;
        });
      };
      for (const type of ['pointerdown', 'gotpointercapture', 'pointermove', 'pointerup',
        'pointercancel', 'lostpointercapture', 'touchstart', 'touchmove', 'touchend', 'touchcancel']) {
        document.addEventListener(type, record, { capture: true, passive: true });
      }
      window.__m11NativeTouchAuditObserverInstalled = true;
    }
    return { canvasPresent: true, observerTarget: 'document capture',
      observerInstalledOnce: true, canvasTestId: canvas.dataset.testid };
  }, canvasSelector(offline));
}
async function readTrace(page, offline) {
  return page.locator(canvasSelector(offline)).evaluate(canvas => canvas.__m11NativeTouchAuditEvents || []);
}
async function clearTrace(page, offline) {
  await page.locator(canvasSelector(offline)).evaluate(canvas => { canvas.__m11NativeTouchAuditEvents = []; });
}
async function waitForTraceType(page, offline, type) {
  await page.waitForFunction(({ sel, type }) =>
    (document.querySelector(sel)?.__m11NativeTouchAuditEvents || []).some(row => row.type === type),
  { sel: canvasSelector(offline), type }, { timeout: 7000 });
}
function touchPoint(point, id) {
  return { id, x: point.x, y: point.y, radiusX: 2, radiusY: 2, rotationAngle: 0, force: 0.8 };
}
async function dispatchTouch(cdp, type, point, id) {
  const touchPoints = point ? [touchPoint(point, id)] : [];
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints, modifiers: 0 });
}
async function readCapture(page, offline, pointerId) {
  return page.locator(canvasSelector(offline)).evaluate((canvas, id) => {
    const trace = canvas.__m11NativeTouchAuditEvents || [];
    const down = trace.find(event => event.type === 'pointerdown' && event.pointerId === id);
    const got = trace.find(event => event.type === 'gotpointercapture' && event.pointerId === id);
    return {
      pointerId: id,
      hasPointerCapture: canvas.hasPointerCapture(id),
      pendingCaptureAfterDispatch: down?.pendingCaptureAfterDispatch ?? false,
      gotPointerCaptureObserved: Boolean(got),
      gotPointerCaptureTarget: got?.target || null,
      activePointerCapture: Boolean(got)
    };
  }, pointerId);
}
function filterPointer(trace, pointerId) {
  return trace.filter(event => event.pointerId === pointerId);
}
function assertOrdered(label, events, names) {
  const positions = names.map(name => events.findIndex(event => event.type === name));
  assert.ok(positions.every(position => position >= 0),
    label + ' missing required native pointer events ' + JSON.stringify({ names, positions, events }));
  assert.ok(positions.every((position, index) => index === 0 || position > positions[index - 1]),
    label + ' native pointer event order mismatch ' + JSON.stringify({ names, positions, events }));
  return positions;
}
async function dispatchStart(page, cdp, offline, point, id, label) {
  await clearTrace(page, offline);
  const hit = await actualHit(page, offline, point);
  assert.ok(hit.targetIsCanvas, label + ' actual input point is obscured: ' + JSON.stringify(hit));
  assert.equal(hit.scroll.x, 0, label + ' page unexpectedly horizontally scrolled');
  assert.equal(hit.scroll.y, 0, label + ' page unexpectedly vertically scrolled');
  await dispatchTouch(cdp, 'touchStart', point, id);
  await waitForTraceType(page, offline, 'touchstart');
  await waitForTraceType(page, offline, 'pointerdown');
  // Chromium sets pending pointer capture in the handler, but gotpointercapture
  // is delivered on the next native pointer event. Wait for the post-dispatch
  // microtask observation rather than filtering only a synchronous canvas event.
  await page.waitForFunction(({ sel, key }) => {
    const events = document.querySelector(sel)?.[key] || [];
    const down = events.find(event => event.type === 'pointerdown' && event.pointerType === 'touch');
    return down?.isTrusted === true && down.pendingCaptureAfterDispatch === true;
  }, { sel: canvasSelector(offline), key: '__m11NativeTouchAuditEvents' }, { timeout: 5000 });
  const trace = await readTrace(page, offline);
  const down = trace.find(event => event.type === 'pointerdown');
  const touchstart = trace.find(event => event.type === 'touchstart');
  assert.ok(down, label + ' missing native pointerdown');
  assert.ok(touchstart, label + ' missing native DOM touchstart');
  assert.equal(touchstart.targetIsCanvas, true, label + ' native touchstart target is not the actual canvas');
  assert.equal(touchstart.isTrusted, true, label + ' touchstart is not a trusted browser event');
  assert.equal(down.pointerType, 'touch', label + ' pointerdown is not Chromium touch');
  assert.equal(down.targetIsCanvas, true, label + ' pointerdown actual target is not the canvas');
  assert.equal(down.isTrusted, true, label + ' pointerdown is not a trusted browser event');
  assert.equal(down.pendingCaptureAfterDispatch, true, label + ' actual canvas did not retain pending pointer capture after dispatch');
  return { hit, down, trace };
}
async function cleanupNativeContact(host, id) {
  const before = await readTrace(host.page, host.offline).catch(() => []);
  const sent = await dispatchTouch(host.cdp, 'touchCancel', null, id).then(() => true).catch(error => String(error));
  await host.page.waitForTimeout(60).catch(() => {});
  const after = await readTrace(host.page, host.offline).catch(() => []);
  return { contactId: id, cancelDispatch: sent,
    pointerCancelObserved: after.some(event => event.type === 'pointercancel'),
    lostCaptureObserved: after.some(event => event.type === 'lostpointercapture'),
    traceBeforeCleanup: before, traceAfterCleanup: after };
}
async function runNoMoveCancel(host, row, report) {
  const result = { id: host.name + '/' + row.preset + '/no-move-touch-cancel', preset: row.preset,
    inputContactId: 11, status: 'HOLD',
    scope: 'real native touchstart followed by explicit CDP touchCancel without any touchmove' };
  try {
    await selectPreset(host.page, host.offline, row);
    const stock = await readCanvas(host.page, host.offline);
    assertStock(stock.frame, row, result.id);
    const startWorld = bobWorld(stock.frame);
    result.targetLocus = { startWorld, candidateStartPage: worldToPage(stock, startWorld, result.id + ' candidate bob'),
      initialViewport: stock.viewport, initialCanvasRect: stock.rect, requiredHandle: 'initial-bob-pose',
      requiredLayer: LAYER_ID, requiredTime: 't=0' };
    const access = await ensureCanvasTargets(host, stock, [{ name: 'exact stock bob', world: startWorld }], result.id);
    const before = access.snapshot, start = access.targets[0].page;
    result.targetLocus = { ...result.targetLocus, startPage: start, viewport: before.viewport,
      canvasRect: before.rect, actualHit: access.hits[0], panelAdjustment: access.panelAdjustment,
      requiredHandle: 'initial-bob-pose', requiredLayer: LAYER_ID, requiredTime: 't=0' };
    result.startPaint = await inspectPaint(host.page, host.offline, start, result.id);
    result.viewport = before.viewport;
    result.touchEnvironment = host.touchEnvironment;
    await installNativeEventObserver(host.page, host.offline);
    const id = 11;
    const started = await dispatchStart(host.page, host.cdp, host.offline, start, id, result.id);
    const captureAfterDown = await readCapture(host.page, host.offline, started.down.pointerId);
    result.captureAfterDown = captureAfterDown;
    assert.equal(captureAfterDown.hasPointerCapture, true,
      result.id + ' stage did not expose pending/active pointer capture immediately after trusted touch pointerdown');
    await dispatchTouch(host.cdp, 'touchCancel', null, id);
    await waitForTraceType(host.page, host.offline, 'touchcancel');
    await waitForTraceType(host.page, host.offline, 'pointercancel');
    await waitForTraceType(host.page, host.offline, 'lostpointercapture');
    const all = await readTrace(host.page, host.offline);
    const pointer = filterPointer(all, started.down.pointerId);
    result.nativeEventTrace = all;
    result.pointerEventTrace = pointer;
    const downIndex = pointer.findIndex(event => event.type === 'pointerdown');
    const cancelIndex = pointer.findIndex(event => event.type === 'pointercancel');
    const movesBeforeCancel = pointer.filter((event, index) =>
      event.type === 'pointermove' && index > downIndex && index < cancelIndex);
    assert.equal(movesBeforeCancel.length, 0,
      result.id + ' cancellation was not a no-move cancellation: ' + JSON.stringify(movesBeforeCancel));
    assertOrdered(result.id, pointer,
      ['pointerdown', 'gotpointercapture', 'pointercancel', 'lostpointercapture']);
    assert.equal(all.some(event => event.type === 'touchcancel' && event.isTrusted), true,
      result.id + ' missing trusted native touchcancel');
    assert.equal(pointer.some(event => event.type === 'pointerup'), false,
      result.id + ' cancellation incorrectly reported a normal pointerup');
    const after = await readCanvas(host.page, host.offline);
    assert.deepEqual(after.frame, before.frame, result.id + ' no-move cancellation changed actual model state');
    assert.deepEqual(after.viewport, before.viewport, result.id + ' no-move cancellation changed the camera');
    result.captureAfterCancel = await readCapture(host.page, host.offline, started.down.pointerId);
    assert.equal(result.captureAfterCancel.hasPointerCapture, false, result.id + ' lost-capture cleanup incomplete');
    result.finalImage = await captureCanvas(host.page, host.offline, result.id, report);
    result.status = 'PASS_TRUSTED_NO_MOVE_CANCEL_CAPTURE_RELEASED';
  } catch (error) {
    result.error = String(error?.stack || error);
    if (error?.targetDiagnostics) result.targetHitDiagnostics = error.targetDiagnostics;
    result.traceOnHold = await readTrace(host.page, host.offline).catch(() => []);
    try {
      result.holdSnapshot = await holdSnapshot(host, result);
      result.failureImage = await captureCanvas(host.page, host.offline, result.id + '-HOLD', report);
      result.failureViewport = await captureFailureViewport(host, result.id, report);
    } catch (snapshotError) {
      result.holdSnapshotError = String(snapshotError?.stack || snapshotError);
    }
    result.cleanupAfterHold = await cleanupNativeContact(host, result.inputContactId).catch(error => ({ error: String(error) }));
  }
  report.rows.push(result);
}
async function runTouchPose(host, row, report) {
  const result = { id: host.name + '/' + row.preset + '/native-touch-pose', preset: row.preset,
    inputContactId: 31, status: 'HOLD', behavior: row.behavior,
    scope: 'trusted Chromium touch input; during-capture camera-transform invariance, raster-measured bob/contact locus, reset-time independent physics, separately classified post-release fit' };
  try {
    await selectPreset(host.page, host.offline, row);
    const stock = await readCanvas(host.page, host.offline);
    assertStock(stock.frame, row, result.id + ' stock');
    const startWorld = bobWorld(stock.frame);
    const target = targetWorld(row.target);
    result.targetLocus = { startWorld, targetWorld: target,
      candidateStartPage: worldToPage(stock, startWorld, result.id + ' candidate start'),
      candidateTargetPage: worldToPage(stock, target, result.id + ' candidate target'),
      initialViewport: stock.viewport, initialCanvasRect: stock.rect,
      expectedHandleId: 'initial-bob-pose', layerRequirement: LAYER_ID, timeRequirement: 't=0' };
    const access = await ensureCanvasTargets(host, stock,
      [{ name: 'stock-bob-start', world: startWorld }, { name: 'on-lattice-bob-target', world: target }], result.id);
    const before = access.snapshot, start = access.targets[0].page, end = access.targets[1].page;
    result.targetLocus = { ...result.targetLocus, startPage: start, targetPage: end,
      viewport: before.viewport, canvasRect: before.rect, expectedHandleId: 'initial-bob-pose',
      layerRequirement: LAYER_ID, timeRequirement: 't must be exactly 0',
      transform: 'measured pendulumFraming inverse: x=.45W+offsetX+worldX*ppm; y=.5H+offsetY-worldY*ppm; ppm=.24*min(W,H)*scale',
      actualStartHit: access.hits[0], actualTargetHit: access.hits[1], panelAdjustment: access.panelAdjustment };
    result.startBobPaint = await inspectPaint(host.page, host.offline, start, result.id + ' stock bob');
    result.targetHit = access.hits[0];
    assert.ok(result.targetHit.targetIsCanvas, result.id + ' real painted bob target is obscured');
    assert.equal(result.targetHit.touchAction, 'none',
      result.id + ' direct-manipulation canvas must suppress browser touch scrolling/zoom via touch-action:none');
    result.beforeFrame = before.frame;
    result.beforeViewport = before.viewport;
    result.beforeCameraTransform = cameraTransform(before.viewport, result.id + ' initial camera');
    result.beforeCanvasRect = before.rect;
    result.beforeImage = await captureCanvas(host.page, host.offline, result.id + '-before', report);

    await installNativeEventObserver(host.page, host.offline);
    const id = 31;
    const started = await dispatchStart(host.page, host.cdp, host.offline, start, id, result.id);
    result.captureAfterDown = await readCapture(host.page, host.offline, started.down.pointerId);
    assert.equal(result.captureAfterDown.hasPointerCapture, true,
      result.id + ' no pending/active capture after trusted touch pointerdown');

    await dispatchTouch(host.cdp, 'touchMove', end, id);
    await waitForTraceType(host.page, host.offline, 'touchmove');
    await waitForTraceType(host.page, host.offline, 'pointermove');
    await pageWaitForPose(host.page, host.offline, row.target);

    // These are sampled before touchEnd: this is the actual camera and raster
    // state while the native contact remains down, not a post-release inference.
    const moved = await readCanvas(host.page, host.offline);
    result.duringDragFrame = moved.frame;
    result.duringViewport = moved.viewport;
    result.duringCameraTransform = cameraTransform(moved.viewport, result.id + ' during active pointer capture');
    result.activeCameraComparison = compareCameraTransform(before.viewport, moved.viewport,
      result.id + ' initial versus active-capture camera');
    result.duringCanvasRect = moved.rect;
    result.duringDragTrace = await readTrace(host.page, host.offline);

    const nativeTouchMoves = result.duringDragTrace.filter(event => event.type === 'touchmove');
    const pointerDuring = filterPointer(result.duringDragTrace, started.down.pointerId);
    const actualPointerMove = pointerDuring.find(event => event.type === 'pointermove' &&
      event.pointerId === started.down.pointerId && event.pointerType === 'touch');
    result.nativeContact = {
      requestedTouchPageCss: end,
      pointerDownPageCss: started.down && Number.isFinite(started.down.clientX)
        ? { x: started.down.clientX, y: started.down.clientY } : null,
      pointerMovePageCss: actualPointerMove && Number.isFinite(actualPointerMove.clientX)
        ? { x: actualPointerMove.clientX, y: actualPointerMove.clientY } : null,
      pointerMoveTrusted: actualPointerMove?.isTrusted === true,
      pointerId: actualPointerMove?.pointerId ?? null,
      pointerType: actualPointerMove?.pointerType ?? null,
      buttons: actualPointerMove?.buttons ?? null,
      captureAtDocumentCapture: actualPointerMove?.hasPointerCaptureAtDocumentCapture ?? null,
      targetIsCanvas: actualPointerMove?.targetIsCanvas ?? null
    };

    const frameBobWorld = bobWorld(moved.frame);
    const mappedBobPage = worldToPage(moved, frameBobWorld, result.id + ' during rendered bob');
    result.mappedBobPageDuringCapture = mappedBobPage;
    result.paintedBobDuringCapture = await measureBobPaint(host.page, host.offline,
      mappedBobPage, result.id + ' raster bob while contact is down');
    const actualContactPage = result.nativeContact.pointerMovePageCss || end;
    result.contactPaintDuringCapture = await measureBobPaint(host.page, host.offline,
      actualContactPage, result.id + ' raster directly under native contact', MAX_BOB_CONTACT_ERROR_CSS);
    const paintedCentroid = result.paintedBobDuringCapture.blueCentroidPage;
    result.paintedBobCentroidDuringCapture = paintedCentroid;
    result.paintedCentroidToMappedBobCss = paintedCentroid ? pageDistance(paintedCentroid, mappedBobPage) : null;
    result.paintedBobToNativeContactCss = paintedCentroid ? pageDistance(paintedCentroid, actualContactPage) : null;
    result.contactToRequestedPageCss = result.nativeContact.pointerMovePageCss
      ? pageDistance(result.nativeContact.pointerMovePageCss, end) : null;
    result.cameraTransformDeltaWhileCaptured = result.activeCameraComparison.delta;
    result.viewportBoundsBefore = before.viewport?.bounds ?? null;
    result.viewportBoundsDuring = moved.viewport?.bounds ?? null;
    // Bounds intentionally differ as physical L changes; only the transform
    // fields above define camera drift for this gate.

    // Release and snapshot even on a measurable camera/locus miss, so the
    // artifact contains both the active-contact state and the later auto-fit.
    await dispatchTouch(host.cdp, 'touchEnd', null, id);
    await waitForTraceType(host.page, host.offline, 'touchend');
    await waitForTraceType(host.page, host.offline, 'pointerup');
    await waitForTraceType(host.page, host.offline, 'lostpointercapture');
    const pointerUpImmediate = await readCanvas(host.page, host.offline);
    result.viewportAtPointerUpImmediate = pointerUpImmediate.viewport;
    result.cameraTransformAtPointerUp = cameraTransform(pointerUpImmediate.viewport, result.id + ' immediate pointer-up camera');
    result.pointerUpImmediateCanvasRect = pointerUpImmediate.rect;
    const initialAutomaticMode = automaticCameraMode(before.viewport);
    const duringAutomaticMode = automaticCameraMode(moved.viewport);
    result.automaticModeLifecycle = {
      initial: initialAutomaticMode,
      duringCapture: duringAutomaticMode,
      pointerUpImmediate: automaticCameraMode(pointerUpImmediate.viewport),
      expectedDuringCapture: initialAutomaticMode === true ? false : initialAutomaticMode,
      restorationWaited: initialAutomaticMode !== null && duringAutomaticMode !== initialAutomaticMode,
      restorationError: null
    };
    if (initialAutomaticMode !== null && duringAutomaticMode !== initialAutomaticMode) {
      try {
        await waitForAutomaticMode(host.page, host.offline, initialAutomaticMode, 8000);
      } catch (error) {
        result.automaticModeLifecycle.restorationError = String(error?.message || error);
      }
    }
    const after = await readCanvas(host.page, host.offline);
    result.afterFrame = after.frame;
    result.viewportAfterAutomaticRestore = after.viewport;
    result.cameraTransformAfterAutomaticRestore = cameraTransform(after.viewport,
      result.id + ' after automatic-mode restoration camera');
    result.automaticModeLifecycle.afterRelease = automaticCameraMode(after.viewport);
    result.automaticModeLifecycle.restored = initialAutomaticMode === null
      ? null : result.automaticModeLifecycle.afterRelease === initialAutomaticMode;
    result.afterCanvasRect = after.rect;
    result.afterTrace = await readTrace(host.page, host.offline);
    const pointerAfter = filterPointer(result.afterTrace, started.down.pointerId);
    result.nativePointerUpPageCss = (() => {
      const event = pointerAfter.find(item => item.type === 'pointerup');
      return event && Number.isFinite(event.clientX) ? { x: event.clientX, y: event.clientY } : null;
    })();
    result.cameraComparisonDuringToUp = compareCameraTransform(moved.viewport, pointerUpImmediate.viewport,
      result.id + ' active-capture versus immediate pointer-up camera');
    result.cameraComparisonDuringToRestored = compareCameraTransform(moved.viewport, after.viewport,
      result.id + ' active-capture versus restored camera');
    result.cameraComparisonPointerUpToRestored = compareCameraTransform(pointerUpImmediate.viewport, after.viewport,
      result.id + ' immediate pointer-up versus restored camera');
    result.postReleaseFit = classifyPostReleaseFit(host, before.viewport, moved.viewport, after.viewport, after.frame);
    const postReleaseBobPage = worldToPage(after, bobWorld(after.frame), result.id + ' post-release painted bob');
    result.postReleaseBobPage = postReleaseBobPage;
    result.postReleaseBobPaint = await measureBobPaint(host.page, host.offline,
      postReleaseBobPage, result.id + ' post-release auto-fitted raster bob');
    result.postReleaseBobToLastContactCss = result.nativePointerUpPageCss
      ? pageDistance(result.postReleaseBobPaint.blueCentroidPage || postReleaseBobPage, result.nativePointerUpPageCss) : null;

    assert.ok(nativeTouchMoves.some(event => event.isTrusted && event.targetIsCanvas),
      result.id + ' did not observe a trusted native touchmove on the actual canvas');
    assertOrdered(result.id + ' captured move',
      pointerDuring, ['pointerdown', 'gotpointercapture', 'pointermove']);
    assert.ok(actualPointerMove && actualPointerMove.isTrusted === true &&
      actualPointerMove.buttons > 0 && actualPointerMove.hasPointerCaptureAtDocumentCapture === true &&
      actualPointerMove.targetIsCanvas,
      result.id + ' did not observe a trusted same-pointer move on the actual canvas while capture was active');
    assert.ok(result.activeCameraComparison.unchanged,
      result.id + ' one of the five camera transform fields changed while native pointer capture was active; ' +
      'bounds and automatic-fit policy are recorded separately: ' + JSON.stringify(result.activeCameraComparison));
    if (result.automaticModeLifecycle.initial !== null) {
      assert.equal(result.automaticModeLifecycle.duringCapture, result.automaticModeLifecycle.expectedDuringCapture,
        result.id + ' automatic-fit freeze mode was not the expected temporary state during captured geometry edit: ' +
        JSON.stringify(result.automaticModeLifecycle));
      assert.equal(result.automaticModeLifecycle.restored, true,
        result.id + ' automatic-fit policy did not restore its initial mode after native touch release: ' +
        JSON.stringify(result.automaticModeLifecycle));
    }
    assert.ok(result.paintedBobDuringCapture.readable && result.paintedBobDuringCapture.bluePixelCount >= 8 &&
      paintedCentroid, result.id + ' actual rasterized blue bob was not measurable during pointer capture: ' +
      JSON.stringify(result.paintedBobDuringCapture));
    assert.ok(result.paintedCentroidToMappedBobCss <= MAX_BOB_CONTACT_ERROR_CSS,
      result.id + ' rasterized bob centroid does not match the rendered physical bob coordinate within ' +
      MAX_BOB_CONTACT_ERROR_CSS + ' CSS px: ' + JSON.stringify(result.paintedBobDuringCapture));
    assert.ok(result.contactToRequestedPageCss !== null && result.contactToRequestedPageCss <= 1,
      result.id + ' actual trusted pointermove location differs from the requested native contact: ' +
      JSON.stringify(result.nativeContact));
    assert.ok(result.paintedBobToNativeContactCss !== null &&
      result.paintedBobToNativeContactCss <= MAX_BOB_CONTACT_ERROR_CSS,
      result.id + ' actual painted bob missed the still-active native contact by more than ' +
      MAX_BOB_CONTACT_ERROR_CSS + ' CSS px: ' + JSON.stringify({
        contact: actualContactPage, paintedBobCentroid: paintedCentroid,
        missCss: result.paintedBobToNativeContactCss, contactPaint: result.contactPaintDuringCapture
      }));
    assert.ok(result.contactPaintDuringCapture.bluePixelCount > 0,
      result.id + ' no actual bob-colored pixel within ' + MAX_BOB_CONTACT_ERROR_CSS +
      ' CSS px of the native pointer contact');
    assert.equal(result.duringDragFrame.t, 0, result.id + ' geometry edit advanced physics time');
    close(result.id + ' direct inverse length', Number(moved.frame.lengthL), row.target.lengthL, 1e-10);
    close(result.id + ' direct inverse angle', Number(moved.frame.initialAngleDeg),
      row.target.initialAngleDeg, 1e-10);
    for (const [key, value] of Object.entries(row.stock)) {
      if (key === 'mode' || key === 'lengthL' || key === 'initialAngleDeg') continue;
      close(result.id + ' independent unchanged condition ' + key, Number(moved.frame[key]), Number(value), 2e-8);
    }

    const pointerAfterEvents = pointerAfter;
    assertOrdered(result.id + ' release',
      pointerAfterEvents, ['pointerdown', 'gotpointercapture', 'pointermove', 'pointerup', 'lostpointercapture']);
    assert.equal(pointerAfterEvents.some(event => event.type === 'pointercancel'), false,
      result.id + ' normal drag was unexpectedly cancelled');

    const params = { ...row.stock, ...row.target };
    const angle = params.initialAngleDeg * Math.PI / 180;
    const energy = params.massM * params.gravityG * params.lengthL * (1 - Math.cos(angle));
    close(result.id + ' reset time', Number(after.frame.t), 0, 1e-12);
    close(result.id + ' final angular velocity', Number(after.frame.omega), 0, 1e-12);
    close(result.id + ' theta angle', Number(after.frame.thetaRad), angle, 2e-8);
    close(result.id + ' independent kinetic energy', Number(after.frame.kineticEnergy), 0, 1e-12);
    close(result.id + ' independent potential energy', Number(after.frame.potentialEnergy), energy, 2e-8);
    close(result.id + ' independent mechanical energy', Number(after.frame.mechanicalEnergy), energy, 2e-8);
    close(result.id + ' independent heat history', Number(after.frame.heatLostJ), 0, 1e-12);
    close(result.id + ' independent work history', Number(after.frame.driveWorkJ), 0, 1e-12);
    close(result.id + ' model residual at reset', Number(after.frame.energyResidual), 0, 2e-8);
    result.captureAfterRelease = await readCapture(host.page, host.offline, started.down.pointerId);
    assert.equal(result.captureAfterRelease.hasPointerCapture, false,
      result.id + ' pointer capture remained active after touchend');
    assert.ok(result.postReleaseBobPaint.readable && result.postReleaseBobPaint.bluePixelCount >= 8,
      result.id + ' auto-fitted post-release bob is not actually painted: ' + JSON.stringify(result.postReleaseBobPaint));
    if (result.postReleaseFit.status === 'POST_RELEASE_TRANSFORM_CHANGE_UNCLASSIFIED') {
      assert.fail(result.id + ' post-release camera transform changed but is not classified as automatic fit: ' +
        JSON.stringify(result.postReleaseFit));
    }
    result.afterImage = await captureCanvas(host.page, host.offline, result.id + '-after', report);
    result.browserErrors = host.errors;
    assert.deepEqual(host.errors, [], result.id + ' page/network error');
    result.status = 'PASS_TRUSTED_NATIVE_TOUCH_CAPTURED_INVERSE_PHYSICS';
  } catch (error) {
    result.error = String(error?.stack || error);
    if (error?.targetDiagnostics) result.targetHitDiagnostics = error.targetDiagnostics;
    result.traceOnHold = await readTrace(host.page, host.offline).catch(() => []);
    result.browserErrors = host.errors;
    try {
      result.holdSnapshot = await holdSnapshot(host, result);
      result.failureImage = await captureCanvas(host.page, host.offline, result.id + '-HOLD', report);
      result.failureViewport = await captureFailureViewport(host, result.id, report);
    } catch (snapshotError) {
      result.holdSnapshotError = String(snapshotError?.stack || snapshotError);
    }
    result.cleanupAfterHold = await cleanupNativeContact(host, result.inputContactId).catch(error => ({ error: String(error) }));
  }
  report.rows.push(result);
}

async function pageWaitForPose(page, offline, target) {
  await page.waitForFunction(({ sel, name, target }) => {
    const canvas = document.querySelector(sel);
    let frame;
    try { frame = JSON.parse(canvas?.dataset[name] || 'null'); } catch {}
    return frame && frame.t === 0 &&
      Math.abs(frame.lengthL - target.lengthL) < 1e-9 &&
      Math.abs(frame.initialAngleDeg - target.initialAngleDeg) < 1e-9;
  }, { sel: canvasSelector(offline), name: FRAME_DATASET, target }, { timeout: 7000 });
}
async function captureCanvas(page, offline, name, report) {
  const bytes = await page.locator(canvasSelector(offline)).screenshot({ animations: 'disabled' });
  const file = name.replace(/[^A-Za-z0-9._/-]+/g, '_') + '.png';
  const absolute = path.join(OUT, file);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, bytes);
  report.images.push({ file: path.relative(ROOT, absolute), sha256: hash(bytes), bytes: bytes.length });
  return { file: path.relative(ROOT, absolute), sha256: hash(bytes), bytes: bytes.length };
}
function watchPage(page, transport, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (transport === 'file') errors.push('unexpected HTTP(S) request from standalone file: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected web origin: ' + request.url());
  });
}
async function openHost(browser, options) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    hasTouch: true,
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const errors = [];
  watchPage(page, options.offline ? 'file' : 'web', options.origin, errors);
  if (options.offline) {
    await page.goto(pathToFileURL(options.file).href, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 20000 });
    await page.getByTestId(FILE_CANVAS).waitFor({ state: 'visible', timeout: 15000 });
  } else {
    const url = new URL('/PhysForge/', options.origin);
    url.searchParams.set('model', MODEL);
    await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(model =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
    MODEL, { timeout: 20000 });
  }
  const touchEnvironment = await page.evaluate(() => ({
    maxTouchPoints: navigator.maxTouchPoints,
    hasTouchEvent: 'ontouchstart' in window,
    pointerCoarse: matchMedia('(pointer: coarse)').matches,
    viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio }
  }));
  assert.ok(touchEnvironment.maxTouchPoints >= 1,
    'Chromium context failed to expose native touch points: ' + JSON.stringify(touchEnvironment));
  return { name: options.offline ? 'file' : 'web', offline: options.offline, context, page, cdp, errors, touchEnvironment };
}
async function ensureLayerCheckbox(page, offline) {
  if (offline) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    return page.getByTestId('sf-layer-' + LAYER_ID);
  }
  const details = page.locator('details').filter({ hasText: '更多参数与图层' });
  assert.equal(await details.count(), 1, 'web M11 layer controls missing');
  if (!await details.evaluate(el => el.open)) await details.locator('summary').click();
  return page.getByRole('checkbox', { name: LAYER_LABEL, exact: true });
}
async function runLayerLock(host, report) {
  const row = CASES[0];
  const result = { id: host.name + '/required-layer-lock', status: 'HOLD',
    scope: 'actual native touch at t=0 while the direct handle requiredLayer=pendulum is hidden' };
  try {
    await selectPreset(host.page, host.offline, row);
    const checkbox = await ensureLayerCheckbox(host.page, host.offline);
    assert.equal(await checkbox.count(), 1, result.id + ' required layer checkbox missing');
    assert.equal(await checkbox.isChecked(), true, result.id + ' required layer not visible in stock state');
    const before = await readCanvas(host.page, host.offline);
    const point = worldToPage(before, bobWorld(before.frame), result.id + ' original bob location');
    result.paintBeforeHide = await inspectPaint(host.page, host.offline, point, result.id + ' visible bob');
    await checkbox.uncheck();
    assert.equal(await checkbox.isChecked(), false, result.id + ' could not hide required layer');
    await host.page.waitForTimeout(60);
    const hidden = await readCanvas(host.page, host.offline);
    assert.equal(hidden.frame.t, 0, result.id + ' hidden-layer test must remain at reset time');
    result.hiddenLayer = LAYER_ID;
    result.hiddenPaint = await pixelCount(host.page, host.offline, point);
    assert.equal(result.hiddenPaint.blue, 0, result.id + ' hidden required layer still paints the bob');
    const target = worldToPage(hidden, targetWorld({ lengthL: 1.4, initialAngleDeg: 50 }),
      result.id + ' no-handle target');
    await installNativeEventObserver(host.page, host.offline);
    const id = 79;
    const start = await dispatchStart(host.page, host.cdp, host.offline, point, id, result.id);
    await dispatchTouch(host.cdp, 'touchMove', target, id);
    await waitForTraceAny(host.page, host.offline, ['pointermove', 'pointercancel']);
    const trace = await readTrace(host.page, host.offline);
    await dispatchTouch(host.cdp, 'touchEnd', null, id);
    const after = await readCanvas(host.page, host.offline);
    result.nativeEventTrace = trace;
    result.beforeFrame = before.frame;
    result.afterFrame = after.frame;
    result.touchDownTarget = start.down.targetTestId;
    for (const key of ['mode', 'lengthL', 'gravityG', 'massM', 'initialAngleDeg',
      'dampingGamma', 'driveAccelAmp', 'driveOmega', 'thetaRad', 'omega', 't']) {
      assert.deepEqual(after.frame[key], before.frame[key],
        result.id + ' hidden required layer must not change physical field ' + key);
    }
    assert.equal(await checkbox.isChecked(), false, result.id + ' required layer visibility unexpectedly changed');
    await checkbox.check();
    assert.equal(await checkbox.isChecked(), true, result.id + ' could not restore required layer');
    result.viewMayPan = !deepEqual(after.viewport, hidden.viewport);
    result.finalImage = await captureCanvas(host.page, host.offline, result.id + '-restored', report);
    result.browserErrors = host.errors;
    assert.deepEqual(host.errors, [], result.id + ' page/network error');
    result.status = 'PASS_HIDDEN_REQUIRED_LAYER_BLOCKS_TOUCH_GEOMETRY';
  } catch (error) {
    result.error = String(error?.stack || error);
    result.traceOnHold = await readTrace(host.page, host.offline).catch(() => []);
    try {
      const checkbox = await ensureLayerCheckbox(host.page, host.offline);
      if (await checkbox.count() && !await checkbox.isChecked()) await checkbox.check();
    } catch {}
  }
  report.rows.push(result);
}
async function waitForTraceAny(page, offline, types) {
  await page.waitForFunction(({ sel, names }) => {
    const rows = document.querySelector(sel)?.__m11NativeTouchAuditEvents || [];
    return rows.some(row => names.includes(row.type));
  }, { sel: canvasSelector(offline), names: types }, { timeout: 7000 });
}
function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
async function pixelCount(page, offline, point) {
  const result = await page.locator(canvasSelector(offline)).evaluate((canvas, target) => {
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const sx = canvas.width / Math.max(1, rect.width), sy = canvas.height / Math.max(1, rect.height);
    const cx = Math.round((target.x - rect.left) * sx), cy = Math.round((target.y - rect.top) * sy);
    const rx = Math.ceil(18 * sx), ry = Math.ceil(18 * sy);
    const x0 = Math.max(0, cx - rx), y0 = Math.max(0, cy - ry);
    const x1 = Math.min(canvas.width - 1, cx + rx), y1 = Math.min(canvas.height - 1, cy + ry);
    if (!ctx || x1 < x0 || y1 < y0) return { blue: 0 };
    const image = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    let blue = 0;
    for (let i = 0; i < image.data.length; i += 4) {
      const r = image.data[i], g = image.data[i + 1], b = image.data[i + 2], a = image.data[i + 3];
      if (a > 80 && b > 100 && b - r > 24 && g - r > 14) blue++;
    }
    return { blue, locus: { x: target.x, y: target.y } };
  }, { x: point.x, y: point.y });
  return result;
}
async function runHostCases(browser, options, report) {
  let host;
  try {
    host = await openHost(browser, options);
    report.hostEnvironments.push({ host: host.name, touch: host.touchEnvironment });
    // The correction runner defaults to web only so R160's four passing file
    // rows are not repeated; four unresolved poses are exercised on this host.
    for (const row of PENDING_TOUCH_CASES) await runTouchPose(host, row, report);
    // R134 cancellation and R119 hidden-layer evidence are reused, not replayed.
  } finally {
    if (host) {
      await host.cdp.detach().catch(() => {});
      await host.context.close();
    }
  }
}
function exportStandalone() {
  const dir = path.join(OUT, 'exports');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'm11-large-angle-touch-native.html');
  const output = execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', CASES[0].preset, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 12 * 1024 * 1024 });
  assert.ok(fs.existsSync(file), 'standalone exporter did not create a file-origin M11 fixture');
  const bytes = fs.readFileSync(file);
  return { file, receipt: { file: path.relative(ROOT, file), bytes: bytes.length,
    sha256: hash(bytes), stdout: output.trim().slice(-1000) } };
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'R160 M11 web-only native-touch correction: four unresolved length-changing pose presets, requiring five-field transform invariance and raster-measured bob/contact while captured; treat automatic-fit freeze as separate state, assert restoration after release, and classify actual post-release refit. R160 file routes, forced, cancel and hidden-layer proofs are reused.',
    sourceBase: SOURCE_BASE,
    sourceRevision: sourceRevision(),
    inputMethod: 'Playwright Chromium CDP Input.dispatchTouchEvent; no DOM-synthesized events and no model hooks',
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, touchEnabled: true },
    activeCaptureCameraGate: {
      fields: CAMERA_TRANSFORM_KEYS,
      boundsAndLaneAreRecordedButExcludedFromTransformComparison: true,
      paintedBobContactToleranceCss: MAX_BOB_CONTACT_ERROR_CSS,
      paintScanRadiusCss: BOB_PAINT_SCAN_RADIUS_CSS,
      rasterAllowance: '4 CSS px covers backing-pixel quantization at DPR 1 plus small radial-gradient/antialias centroid bias',
      automaticModeLifecyclePolicy: 'record initial, active-capture freeze, immediate pointer-up, and restored mode separately from the five transform fields; require the initial policy mode to be restored after release',
      postReleaseCameraChangePolicy: 'record separately; classify as host automatic fit or exact standalone defaultView.scale(lengthL); do not conflate with the active-contact invariant'
    },
    reusedEvidence: {
      r160: { run: 48058842119, artifact: 16167072330,
        scope: 'all four disconnected/file geometry routes passed and are reused without replay; web raw logs show the old HOLD was solely automatic:true→false being mistaken for camera drift',
        webRaw: {
          numericTransformDeltasForAllFourWhileCaptured: { width: 0, height: 0, scale: 0, offsetX: 0, offsetY: 0 },
          rasterBobCentroidToTrustedContactCssByPreset: {
            'small-angle-pendulum-reference': 0.32064580974297735,
            'large-angle-nonisochronous': 0.4933019120898341,
            'damped-phase-spiral': 0.49126413618511433,
            'zero-angle-equilibrium': 0.5179428254623589
          },
          automaticMode: 'true before → false during captured geometry edit → true after pointer release and host auto-fit'
        } },
      r141: { run: 48050715141, artifact: 16162643287,
        scope: 'forced-resonance native-touch pose passed web and file; reused without replay' },
      r134: { run: 48048411519, artifact: 16162402708, scope: 'actual web and file no-move cancel plus capture release; not repeated' },
      r119: { run: 48044117501, artifact: 16159437666,
        scope: 'web+file required-layer hidden-touch guard PASS reused; intentionally not repeated' },
      r109: { run: 48041942376, artifact: 16160115664,
        scope: 'all five alternate M11 stock views across web/file and 70 original hashes reused; no repeated view matrix' },
      r99: { run: 48039472226, artifact: 16158116101,
        scope: 'large-angle alternate view sizes, presentation/file display, POE/layer and original evidence reused' },
      r89: { run: 48035950820, artifact: 16156067160,
        scope: 'M11 web/file mouse geometry, scalar, dynamics, independent physical evidence reused; no dynamics replay' }
    },
    candidates: PENDING_TOUCH_CASES.map(row => ({ preset: row.preset, mode: row.stock.mode,
      initialAngleDeg: row.stock.initialAngleDeg, target: row.target, behavior: row.behavior })),
    reusedRoutes: [{
      preset: FORCED_TOUCH_REUSED.preset,
      status: 'PASS_REUSED_WEB_AND_FILE_FROM_R141',
      run: 48050715141, artifact: 16162643287,
      reason: 'Already passed native touch; excluded from this correction run to prevent repetition.'
    }],
    notApplicable: [RESONANCE_NA],
    notRun: [
      'No time evolution or animation is used for successful geometry rows.',
      'No complete A-G model acceptance, projector, user hardware, BYOK, or physical touchscreen device is claimed.',
      'No resonance scalar value is edited or interpreted by this native-touch geometry gate.',
      'R119 hidden-required-layer PASS is reused for web and file and deliberately not exercised again.',
      'R134 no-move cancellation/capture-release PASS is reused for web and file, not replayed.',
      'R141 forced-resonance native-touch PASS is reused for web and file, not replayed.',
      'R160 file-origin length-changing geometry PASS is reused for all four rows; this correction runner is web-only by default.',
      'Only the four remaining length-changing WEB presets are exercised by default; file-origin equivalents passed R160 and are explicitly not replayed. Use --include-file only if a future task authorizes a repeat.',
      'No other model or excluded module is loaded or exercised.'
    ],
    hostEnvironments: [], rows: [], images: [], startedAt: new Date().toISOString()
  };
  let browser, serverInfo, standalone;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    await runHostCases(browser, { offline: false, origin: serverInfo.origin }, report);
    if (process.argv.includes('--include-file')) {
      standalone = exportStandalone();
      report.standaloneExport = standalone.receipt;
      await runHostCases(browser, { offline: true, file: standalone.file }, report);
    }
  } finally {
    if (browser) await browser.close();
    if (serverInfo) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if (holds.length) {
    console.error('DOT_DIRECT_M11_NATIVE_TOUCH: HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else {
    console.log('DOT_DIRECT_M11_NATIVE_TOUCH: PASS (' + report.rows.length + '/' + report.rows.length + ')');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
