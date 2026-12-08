import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset as selectWebPreset } from './visual-audit.mjs';

// M11-only browser audit for the five safe stock states whose direct-input
// ledger rows are still NOT_RUN. The small-angle stock has real prior web/file
// evidence and is deliberately reused, not replayed here.
const PRODUCT_BASE = 'f0ab22e68f1b8d9f338c3ba746ea57df07d4c5a6';
const MODEL = 'mech-shm-resonance';
const WEB_CANVAS = 'simulation-canvas';
const FILE_CANVAS = 'sf-canvas';
const FRAME_DATASET = 'shmRendered';
const VIEW_DATASET = 'pendulumFraming';
const WIDTH = 1440;
const HEIGHT = 900;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, process.argv.includes('--pointer-diagnostic')
  ? 'artifacts/dot-direct-m11-pointer-diagnostic'
  : process.argv.includes('--web-followup')
    ? 'artifacts/dot-direct-m11-web-followup'
    : 'artifacts/dot-direct-m11-stock');
const POINTER_DIAGNOSTIC_PRESETS = new Set(['large-angle-nonisochronous', 'forced-resonance-peak']);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

const CASES = [
  {
    preset: 'large-angle-nonisochronous',
    stock: { mode: 'pendulum-compare', lengthL: 1.2, gravityG: 9.8, massM: 1,
      initialAngleDeg: 60, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 2.86 },
    groupKeys: ['gravityG', 'massM'],
    absentKeys: ['dampingGamma', 'driveAccelAmp', 'driveOmega'],
    scalar: { key: 'gravityG', value: 10.2 },
    pose: { lengthL: 1.4, angleDeg: 60 },
    motion: 'large-angle-free-period'
  },
  {
    preset: 'damped-phase-spiral',
    stock: { mode: 'damped-free', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 45, dampingGamma: 0.25, driveAccelAmp: 0, driveOmega: 3 },
    groupKeys: ['gravityG', 'massM', 'dampingGamma'],
    absentKeys: ['driveAccelAmp', 'driveOmega'],
    scalar: { key: 'dampingGamma', value: 0.30 },
    pose: { lengthL: 1.6, angleDeg: 30 },
    motion: 'damped-free-energy'
  },
  {
    preset: 'forced-resonance-peak',
    stock: { mode: 'forced-resonance', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 2, dampingGamma: 0.45, driveAccelAmp: 0.8, driveOmega: 3.065 },
    groupKeys: ['gravityG', 'massM', 'dampingGamma', 'driveAccelAmp', 'driveOmega'],
    absentKeys: [],
    scalar: { key: 'driveOmega', value: 3.2 },
    pose: { lengthL: 1.3, angleDeg: 25 },
    motion: 'forced-finite-response'
  },
  {
    preset: 'zero-angle-equilibrium',
    stock: { mode: 'pendulum-compare', lengthL: 1, gravityG: 9.8, massM: 1,
      initialAngleDeg: 0, dampingGamma: 0, driveAccelAmp: 0, driveOmega: 3 },
    groupKeys: ['gravityG', 'massM'],
    absentKeys: ['dampingGamma', 'driveAccelAmp', 'driveOmega'],
    scalar: { key: 'massM', value: 1.5 },
    pose: { lengthL: 1.4, angleDeg: 15 },
    motion: 'zero-equilibrium-to-release'
  },
  {
    preset: 'undamped-resonance',
    stock: { mode: 'forced-resonance', lengthL: 1, gravityG: 9, massM: 1,
      initialAngleDeg: 0, dampingGamma: 0, driveAccelAmp: 0.8, driveOmega: 3 },
    groupKeys: ['gravityG', 'massM', 'dampingGamma', 'driveAccelAmp', 'driveOmega'],
    absentKeys: [],
    scalar: { key: 'driveAccelAmp', value: 1.0 },
    pose: { lengthL: 1, angleDeg: 10 },
    motion: 'undamped-exact-resonance'
  }
];

const WEB_FOLLOWUP_PRESETS = new Set([
  'large-angle-nonisochronous', 'damped-phase-spiral',
  'forced-resonance-peak', 'zero-angle-equilibrium'
]);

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
function close(label, actual, expected, tolerance = 1e-8) {
  assert.ok(Number.isFinite(actual), label + ' is non-finite: ' + String(actual));
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    label + ' expected ' + expected + ' ± relative ' + tolerance + ', got ' + actual);
}
function selector(offline) {
  return '[data-testid="' + (offline ? FILE_CANVAS : WEB_CANVAS) + '"]';
}
function currentFrame(page, offline) {
  return page.locator(selector(offline)).evaluate((canvas, names) => ({
    rendered: canvas.dataset[names.frame] ? JSON.parse(canvas.dataset[names.frame]) : null,
    viewport: canvas.dataset[names.view] ? JSON.parse(canvas.dataset[names.view]) : null,
    rect: canvas.getBoundingClientRect().toJSON()
  }), { frame: FRAME_DATASET, view: VIEW_DATASET });
}
async function waitForFrame(page, offline, predicate, arg, timeout = 15000) {
  await page.waitForFunction(({ canvasSelector, dataset, predicateName, expected }) => {
    const canvas = document.querySelector(canvasSelector);
    const frame = canvas?.dataset[dataset] ? JSON.parse(canvas.dataset[dataset]) : null;
    if (!frame) return false;
    if (predicateName === 'initial') return frame.t === 0 && frame.mode === expected.mode;
    if (predicateName === 'params') return frame.t === 0 && Object.entries(expected).every(([k, v]) =>
      Number.isFinite(Number(frame[k])) && Math.abs(Number(frame[k]) - Number(v)) < 1e-8);
    if (predicateName === 'time') return Number.isFinite(frame.t) && frame.t >= expected;
    if (predicateName === 'period') return Number.isFinite(frame.measuredPeriod) && frame.measuredPeriod > 0;
    return false;
  }, { canvasSelector: selector(offline), dataset: FRAME_DATASET,
    predicateName: predicate, expected: arg }, { timeout });
}
function worldToPage(snapshot, world, label) {
  const v = snapshot.viewport, r = snapshot.rect;
  assert.ok(v && [v.width, v.height, v.scale, v.offsetX, v.offsetY].every(Number.isFinite) && v.scale > 0,
    label + ' missing measured M11 viewport: ' + JSON.stringify(v));
  assert.ok(r && r.width > 0 && r.height > 0, label + ' missing real canvas CSS rectangle');
  const ppm = Math.max(1e-6, Math.min(v.width, v.height) * 0.24 * v.scale);
  const point = {
    x: r.x + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.y + (0.5 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
  assert.ok(point.x >= r.left && point.x <= r.right && point.y >= r.top && point.y <= r.bottom,
    label + ' maps outside the actual M11 canvas: ' + JSON.stringify(point));
  return point;
}
async function hitTest(page, offline, point) {
  return page.evaluate(({ canvasSelector, x, y }) => {
    const canvas = document.querySelector(canvasSelector);
    const hit = document.elementFromPoint(x, y);
    return {
      isCanvas: hit === canvas,
      hitTestId: hit?.getAttribute('data-testid') || null,
      cursor: canvas ? getComputedStyle(canvas).cursor : null
    };
  }, { canvasSelector: selector(offline), x: point.x, y: point.y });
}
function expectedEnergy(params, angleRad, omega = 0) {
  return 0.5 * params.massM * params.lengthL ** 2 * omega ** 2 +
    params.massM * params.gravityG * params.lengthL * (1 - Math.cos(angleRad));
}
function independentlyReadM11(frame, label, initialEnergy) {
  assert.ok(frame && Number.isFinite(frame.t), label + ' missing actual M11 frame');
  const theta = frame.thetaRad, omega = frame.omega;
  const L = frame.lengthL, m = frame.massM, g = frame.gravityG;
  assert.ok([theta, omega, L, m, g].every(Number.isFinite) && L > 0 && m > 0 && g > 0,
    label + ' has invalid actual pendulum state/parameters');
  const angleDeg = theta * 180 / Math.PI;
  const kinetic = 0.5 * m * L * L * omega * omega;
  const potential = m * g * L * (1 - Math.cos(theta));
  const mechanical = kinetic + potential;
  const balance = mechanical + frame.heatLostJ - frame.driveWorkJ;
  close(label + ' independent angle conversion', frame.thetaDeg, angleDeg, 2e-8);
  close(label + ' independent kinetic energy', frame.kineticEnergy, kinetic, 2e-8);
  close(label + ' independent gravitational potential', frame.potentialEnergy, potential, 2e-8);
  close(label + ' independent mechanical energy', frame.mechanicalEnergy, mechanical, 2e-8);
  close(label + ' E+Q-W against observed initial energy', balance, initialEnergy, 3e-4);
  close(label + ' plugin residual against independent balance', frame.energyResidual,
    Math.abs(balance - initialEnergy), 3e-4);
  return { angleDeg, kineticEnergy: kinetic, potentialEnergy: potential, mechanicalEnergy: mechanical,
    heatLostJ: frame.heatLostJ, driveWorkJ: frame.driveWorkJ, energyBalanceJ: balance,
    energyResidualJ: Math.abs(balance - initialEnergy) };
}
function ellipticKByAGM(k) {
  assert.ok(k >= 0 && k < 1, 'complete elliptic integral requires 0≤k<1');
  let a = 1, b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 20; i++) {
    const nextA = (a + b) / 2;
    const nextB = Math.sqrt(a * b);
    a = nextA; b = nextB;
  }
  return Math.PI / (2 * a);
}
function exactPendulumPeriod(lengthL, gravityG, angleDeg) {
  const k = Math.sin((angleDeg * Math.PI / 180) / 2);
  return 4 * Math.sqrt(lengthL / gravityG) * ellipticKByAGM(k);
}
function analyticForcedResponse(params) {
  const w0 = Math.sqrt(params.gravityG / params.lengthL);
  const wRes = params.gravityG / params.lengthL > 2 * params.dampingGamma ** 2
    ? Math.sqrt(params.gravityG / params.lengthL - 2 * params.dampingGamma ** 2) : 0;
  const resonant = params.dampingGamma === 0 &&
    Math.abs(params.driveOmega - w0) <= 4 * Number.EPSILON * w0;
  if (resonant) return { w0, wRes, defined: false, amplitude: null };
  const amplitude = params.driveAccelAmp /
    Math.hypot(w0 * w0 - params.driveOmega * params.driveOmega, 2 * params.dampingGamma * params.driveOmega);
  return { w0, wRes, defined: Number.isFinite(amplitude), amplitude };
}
function assertInitialPhysics(frame, params, label) {
  assert.equal(frame.mode, params.mode, label + ' mode mismatch');
  close(label + ' initial time', frame.t, 0, 1e-12);
  close(label + ' actual selected length', frame.lengthL, params.lengthL, 1e-10);
  close(label + ' actual selected gravity', frame.gravityG, params.gravityG, 1e-10);
  close(label + ' actual selected mass', frame.massM, params.massM, 1e-10);
  close(label + ' actual selected angle', frame.initialAngleDeg, params.initialAngleDeg, 1e-10);
  const expected = expectedEnergy(params, params.initialAngleDeg * Math.PI / 180);
  const oracle = independentlyReadM11(frame, label, expected);
  close(label + ' initial potential-energy oracle', frame.mechanicalEnergy, expected, 2e-8);
  close(label + ' initial omega', frame.omega, 0, 1e-12);
  return { initialEnergy: expected, physics: oracle };
}
function watchPage(page, transport, origin, errors) {
  page.on('pageerror', error => errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (transport === 'file') errors.push('unexpected network from offline file: ' + request.url());
    else if (new URL(request.url()).origin !== origin) errors.push('unexpected web origin: ' + request.url());
  });
}
async function capture(page, offline, name, report) {
  const bytes = await page.locator(selector(offline)).screenshot({ animations: 'disabled' });
  const file = name + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  const digest = hash(bytes);
  report.images.push({ file, sha256: digest });
  return digest;
}
async function selectPreset(page, offline, preset) {
  if (offline) {
    const item = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + preset + '"]');
    assert.equal(await item.count(), 1, 'offline M11 missing stock preset selector: ' + preset);
    await item.click();
  } else {
    const control = page.getByTestId('preset-select');
    assert.equal(await control.count(), 1, 'web M11 missing stock preset selector');
    await selectWebPreset(page, preset, true);
  }
  await waitForFrame(page, offline, 'initial', { mode: CASES.find(x => x.preset === preset).stock.mode });
}
async function openScalarGroup(page, report, preset, offline) {
  const id = 'direct-scalar-pendulum-dynamic-inputs';
  const query = '[data-testid="' + id + '"]';
  const candidates = await page.locator(query).evaluateAll(nodes => nodes.map((el, index) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const ancestors = [];
    for (let node = el; node && ancestors.length < 7; node = node.parentElement) {
      const s = getComputedStyle(node), r = node.getBoundingClientRect();
      ancestors.push({
        tag: node.tagName, id: node.id || null, testId: node.getAttribute('data-testid'),
        className: typeof node.className === 'string' ? node.className.slice(0, 120) : '',
        hidden: node.hidden, display: s.display, visibility: s.visibility, opacity: s.opacity,
        overflowX: s.overflowX, overflowY: s.overflowY,
        rect: { x: r.x, y: r.y, width: r.width, height: r.height }
      });
    }
    const centerX = rect.x + rect.width / 2, centerY = rect.y + rect.height / 2;
    const hit = rect.width > 0 && rect.height > 0 ? document.elementFromPoint(centerX, centerY) : null;
    return {
      index, text: (el.textContent || '').trim(), ariaExpanded: el.getAttribute('aria-expanded'),
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      display: style.display, visibility: style.visibility, opacity: style.opacity,
      pointerEvents: style.pointerEvents, hidden: el.hidden,
      centerHit: hit ? { tag: hit.tagName, testId: hit.getAttribute('data-testid') } : null,
      ancestors
    };
  }));
  const canvasState = await page.locator(selector(offline)).evaluate(el => {
    const parse = value => { try { return value ? JSON.parse(value) : null; } catch { return null; } };
    const r = el.getBoundingClientRect();
    return {
      tag: el.tagName, rect: { x: r.x, y: r.y, width: r.width, height: r.height },
      backingSize: { width: el.width, height: el.height },
      appModel: document.querySelector('[data-testid="app-shell"]')?.dataset.modelId || null,
      pendulumViewport: parse(el.dataset.pendulumFraming),
      renderedState: parse(el.dataset.shmRendered)
    };
  });
  const visible = page.locator(query + ':visible');
  const visibleCount = await visible.count();
  report.scalarTriggerEvidence = {
    preset, transport: offline ? 'file' : 'web', visibleCount, candidates, canvasState
  };
  assert.equal(visibleCount, 1, preset + ' requires exactly one visible local scalar trigger; DOM evidence: ' +
    JSON.stringify(report.scalarTriggerEvidence));
  const trigger = visible;
  await trigger.waitFor({ state: 'visible' });
  if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click();
  return trigger;
}
async function applyScalarAndCheck(page, offline, row, report) {
  const trigger = await openScalarGroup(page, report, row.preset, offline);
  const actualKeys = [];
  for (const key of row.groupKeys) {
    const input = page.getByTestId('direct-scalar-value-' + key);
    assert.equal(await input.count(), 1, row.preset + ' direct scalar missing mode-valid key ' + key);
    actualKeys.push(key);
  }
  for (const key of row.absentKeys) {
    assert.equal(await page.getByTestId('direct-scalar-value-' + key).count(), 0,
      row.preset + ' exposed an irrelevant scalar key ' + key);
  }
  const key = row.scalar.key, value = row.scalar.value;
  assert.ok(row.groupKeys.includes(key), row.preset + ' scalar selection is not in its declared local group');
  const input = page.getByTestId('direct-scalar-value-' + key);
  await input.fill(String(value));
  assert.equal(await input.evaluate(el => el.checkValidity()), true,
    row.preset + ' scalar value violates its declared numeric schema');
  await input.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  await waitForFrame(page, offline, 'params', { [key]: value });
  const after = (await currentFrame(page, offline)).rendered;
  close(row.preset + ' true model readback for changed ' + key, after[key], value, 1e-10);
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false',
    row.preset + ' scalar editor should close after commit');
  report.scalarInput = { key, value, groupKeys: actualKeys, absentKeys: row.absentKeys };
  return after;
}
async function inspectBobPaintAt(page, point, preset) {
  return page.locator(selector(false)).evaluate((canvas, target) => {
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    const backingX = (target.x - rect.left) * scaleX;
    const backingY = (target.y - rect.top) * scaleY;
    const radiusCss = 18;
    const halfX = Math.max(2, Math.ceil(radiusCss * scaleX));
    const halfY = Math.max(2, Math.ceil(radiusCss * scaleY));
    const cx = Math.round(backingX), cy = Math.round(backingY);
    const x0 = Math.max(0, cx - halfX), y0 = Math.max(0, cy - halfY);
    const x1 = Math.min(canvas.width - 1, cx + halfX), y1 = Math.min(canvas.height - 1, cy + halfY);
    const base = {
      tag: canvas.tagName, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      backingSize: { width: canvas.width, height: canvas.height }, scaleX, scaleY,
      candidatePage: { x: target.x, y: target.y }, candidateBacking: { x: backingX, y: backingY }
    };
    if (!ctx || x1 < x0 || y1 < y0) return { ...base, readable: false, reason: 'no readable 2D canvas context or empty bounds' };
    const image = ctx.getImageData(x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    const isBluePaint = (r, g, b, a) => a > 80 && b > 100 && b - r > 24 && g - r > 14;
    let patchBlue = 0, coreBlue = 0, sumX = 0, sumY = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let nearest = null;
    const coreHalfX = Math.max(1, Math.round(5 * scaleX));
    const coreHalfY = Math.max(1, Math.round(5 * scaleY));
    for (let py = 0; py < image.height; py++) {
      for (let px = 0; px < image.width; px++) {
        const k = (py * image.width + px) * 4;
        const r = image.data[k], g = image.data[k + 1], b = image.data[k + 2], a = image.data[k + 3];
        if (!isBluePaint(r, g, b, a)) continue;
        const bx = x0 + px, by = y0 + py;
        const dx = (bx - backingX) / scaleX, dy = (by - backingY) / scaleY;
        const d = Math.hypot(dx, dy);
        if (d <= radiusCss) {
          patchBlue++;
          sumX += bx; sumY += by;
          minX = Math.min(minX, bx); maxX = Math.max(maxX, bx);
          minY = Math.min(minY, by); maxY = Math.max(maxY, by);
        }
        if (Math.abs(dx) <= 5 && Math.abs(dy) <= 5) coreBlue++;
        if (!nearest || d < nearest.distanceCss) {
          nearest = {
            distanceCss: d,
            page: { x: rect.left + (bx + .5) / scaleX, y: rect.top + (by + .5) / scaleY },
            rgb: [r, g, b, a]
          };
        }
      }
    }
    const pixel = ctx.getImageData(
      Math.max(0, Math.min(canvas.width - 1, cx)),
      Math.max(0, Math.min(canvas.height - 1, cy)), 1, 1).data;
    return {
      ...base, readable: true,
      pixelAtCandidate: Array.from(pixel),
      blueBobProbe: {
        colorRule: 'alpha>80, B>100, B-R>24, G-R>14',
        radiusCss, bluePixelsWithinRadius: patchBlue, bluePixelsWithinCore10x10: coreBlue,
        boundsBacking: patchBlue ? { minX, maxX, minY, maxY } : null,
        centroidPage: patchBlue ? {
          x: rect.left + (sumX / patchBlue + .5) / scaleX,
          y: rect.top + (sumY / patchBlue + .5) / scaleY
        } : null,
        nearestBluePixel: nearest
      }
    };
  }, { x: point.x, y: point.y });
}

async function dragBob(page, offline, row, before, report) {
  const canvas = page.locator(selector(offline));
  const startWorld = {
    x: before.rendered.lengthL * Math.sin(before.rendered.thetaRad),
    y: -before.rendered.lengthL * Math.cos(before.rendered.thetaRad)
  };
  const targetRad = row.pose.angleDeg * Math.PI / 180;
  const targetWorld = {
    x: row.pose.lengthL * Math.sin(targetRad),
    y: -row.pose.lengthL * Math.cos(targetRad)
  };
  const start = worldToPage(before, startWorld, row.preset + ' actual bob start');
  const end = worldToPage(before, targetWorld, row.preset + ' physical bob target');
  if (!offline) {
    const mappingEvidence = await inspectBobPaintAt(page, start, row.preset);
    report.bobPaintMappingEvidence = mappingEvidence;
    assert.ok(mappingEvidence.readable &&
      mappingEvidence.blueBobProbe.bluePixelsWithinRadius >= 80 &&
      mappingEvidence.blueBobProbe.bluePixelsWithinCore10x10 >= 20,
      row.preset + ' pointer start must overlap the actual painted bob, not merely the canvas; pixel/transform evidence: ' +
        JSON.stringify(mappingEvidence));
  }
  const hit = await hitTest(page, offline, start);
  assert.ok(hit.isCanvas, row.preset + ' actual bob is obscured: ' + JSON.stringify(hit));
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  try { await page.mouse.move(end.x, end.y, { steps: 5 }); }
  finally { await page.mouse.up(); }
  await waitForFrame(page, offline, 'params', {
    lengthL: row.pose.lengthL, initialAngleDeg: row.pose.angleDeg
  });
  const after = await currentFrame(page, offline);
  close(row.preset + ' direct bob length inverse', after.rendered.lengthL, row.pose.lengthL, 1e-10);
  close(row.preset + ' direct bob angle inverse', after.rendered.initialAngleDeg, row.pose.angleDeg, 1e-10);
  close(row.preset + ' direct drag kept the reset-time state', after.rendered.t, 0, 1e-12);
  assert.equal(await page.getByTestId('direct-scalar-pendulum-dynamic-inputs').isVisible(), true,
    row.preset + ' local scalar controls should remain available while held');
  report.geometryGesture = { startWorld, targetWorld, pageStart: start, pageEnd: end, hit,
    expected: { lengthL: row.pose.lengthL, initialAngleDeg: row.pose.angleDeg } };
  return after;
}
async function liveBlockedGesture(page, offline, row, current, report) {
  const canvas = page.locator(selector(offline));
  const frame = current.rendered;
  const wouldBeBob = {
    x: frame.lengthL * Math.sin(frame.thetaRad),
    y: -frame.lengthL * Math.cos(frame.thetaRad)
  };
  const point = worldToPage(current, wouldBeBob, row.preset + ' running bob point');
  const hit = await hitTest(page, offline, point);
  assert.ok(hit.isCanvas, row.preset + ' running bob position is obscured: ' + JSON.stringify(hit));
  const trigger = page.getByTestId('direct-scalar-pendulum-dynamic-inputs');
  assert.equal(await trigger.isVisible(), false,
    row.preset + ' initial-condition scalar controls must be hidden during playback');
  const before = { t: frame.t, lengthL: frame.lengthL, initialAngleDeg: frame.initialAngleDeg,
    gravityG: frame.gravityG, massM: frame.massM, dampingGamma: frame.dampingGamma,
    driveAccelAmp: frame.driveAccelAmp, driveOmega: frame.driveOmega };
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  try { await page.mouse.move(point.x + 18, point.y + 11, { steps: 3 }); }
  finally { await page.mouse.up(); }
  await page.waitForFunction(({ canvasSelector, dataset, before }) => {
    const c = document.querySelector(canvasSelector);
    const f = JSON.parse(c?.dataset[dataset] || 'null');
    return f && f.t > before.t + 0.025;
  }, { canvasSelector: selector(offline), dataset: FRAME_DATASET, before }, { timeout: 7000 });
  const after = (await currentFrame(page, offline)).rendered;
  for (const key of ['lengthL', 'initialAngleDeg', 'gravityG', 'massM', 'dampingGamma', 'driveAccelAmp', 'driveOmega']) {
    close(row.preset + ' parameter locked during play: ' + key, after[key], before[key], 1e-10);
  }
  report.playbackGuard = { pointer: point, hit, start: before, endTime: after.t, unchangedInputs: true };
  return after;
}
async function pauseIfRunning(page, offline) {
  const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
  const label = (await play.getAttribute('aria-label') || '') + ' ' + await play.innerText();
  if (/暂停/.test(label)) await play.click();
}

async function installM11PointerTrace(page) {
  await page.locator(selector(false)).evaluate((canvas, names) => {
    const key = '__physforgeM11PointerTrace';
    canvas[key] = [];
    const parse = value => {
      try { return value ? JSON.parse(value) : null; } catch { return null; }
    };
    const record = (type, phase, eventData) => {
      const rect = canvas.getBoundingClientRect();
      const viewport = parse(canvas.dataset[names.view]);
      const frame = parse(canvas.dataset[names.frame]);
      const sx = eventData.clientX - rect.left;
      const sy = eventData.clientY - rect.top;
      let world = null;
      if (viewport && Number.isFinite(viewport.width) && Number.isFinite(viewport.height) &&
          Number.isFinite(viewport.scale) && viewport.scale > 0 && rect.width > 0 && rect.height > 0) {
        const x = sx * viewport.width / rect.width;
        const y = sy * viewport.height / rect.height;
        const ppm = Math.max(1e-6, Math.min(viewport.width, viewport.height) * 0.24 * viewport.scale);
        world = {
          x: (x - (0.45 * viewport.width + viewport.offsetX)) / ppm,
          y: -((y - (0.5 * viewport.height + viewport.offsetY)) / ppm)
        };
      }
      let captured = false;
      try { captured = canvas.hasPointerCapture(eventData.pointerId); } catch {}
      const entry = {
        type, phase, at: performance.now(),
        pointerId: eventData.pointerId, pointerType: eventData.pointerType,
        button: eventData.button, buttons: eventData.buttons,
        client: { x: eventData.clientX, y: eventData.clientY },
        canvasCss: { x: sx, y: sy },
        computedWorld: world,
        targetTestId: eventData.targetTestId,
        hasPointerCapture: captured,
        cursorInline: canvas.style.cursor || null,
        cursorComputed: getComputedStyle(canvas).cursor,
        rendered: frame,
        viewport
      };
      canvas[key].push(entry);
      if (canvas[key].length > 300) canvas[key].splice(0, canvas[key].length - 300);
    };
    const types = ['pointermove', 'pointerdown', 'gotpointercapture', 'pointerup',
      'lostpointercapture', 'pointercancel'];
    for (const type of types) {
      for (const capture of [true, false]) {
        canvas.addEventListener(type, event => {
          const data = {
            pointerId: event.pointerId, pointerType: event.pointerType,
            button: event.button, buttons: event.buttons,
            clientX: event.clientX, clientY: event.clientY,
            targetTestId: event.target?.getAttribute?.('data-testid') || null
          };
          record(type, capture ? 'native-capture-before-react' : 'native-target-before-root-react', data);
          requestAnimationFrame(() => record(type, 'post-react-frame', data));
        }, { capture, passive: true });
      }
    }
    canvas.dataset.m11PointerTraceInstalled = 'true';
  }, { frame: FRAME_DATASET, view: VIEW_DATASET });
}

async function runPointerDiagnosticCase(page, row, errors, report) {
  const result = {
    id: MODEL + '/' + row.preset,
    transport: 'web',
    status: 'DIAGNOSTIC_HOLD',
    scope: 'native pointer phase/capture and exact measured-locus diagnosis for two previously unverified benign M11 geometry gestures; not a full acceptance row'
  };
  try {
    await selectPreset(page, false, row.preset);
    const before = await currentFrame(page, false);
    assert.ok(before.rendered && before.viewport, row.preset + ' missing actual frame/viewport');
    for (const [key, expected] of Object.entries(row.stock)) {
      if (key === 'mode') assert.equal(before.rendered[key], expected, row.preset + ' stock mode');
      else close(row.preset + ' source stock ' + key, before.rendered[key], expected, 2e-8);
    }
    const independent = assertInitialPhysics(before.rendered, row.stock, row.preset + ' pointer diagnostic source');
    const startWorld = {
      x: before.rendered.lengthL * Math.sin(before.rendered.thetaRad),
      y: -before.rendered.lengthL * Math.cos(before.rendered.thetaRad)
    };
    const angle = row.pose.angleDeg * Math.PI / 180;
    const targetWorld = {
      x: row.pose.lengthL * Math.sin(angle),
      y: -row.pose.lengthL * Math.cos(angle)
    };
    const start = worldToPage(before, startWorld, row.preset + ' exact current bob');
    const end = worldToPage(before, targetWorld, row.preset + ' physically valid target bob');
    const v = before.viewport;
    const rect = before.rect;
    const ppm = Math.max(1e-6, Math.min(v.width, v.height) * 0.24 * v.scale);
    const worldToCanvasCss = point => ({
      x: (0.45 * v.width + v.offsetX + point.x * ppm) * rect.width / v.width,
      y: (0.5 * v.height + v.offsetY - point.y * ppm) * rect.height / v.height
    });
    const targetCanvasCss = worldToCanvasCss(targetWorld);
    const targetLocus = {
      world: targetWorld,
      canvasCss: targetCanvasCss,
      normalizedCanvas: { x: targetCanvasCss.x / rect.width, y: targetCanvasCss.y / rect.height },
      viewport: v,
      viewportWorldBounds: v.bounds ?? v.worldBounds ?? v.lane ?? null,
      insideActualCanvas: targetCanvasCss.x >= 0 && targetCanvasCss.x <= rect.width &&
        targetCanvasCss.y >= 0 && targetCanvasCss.y <= rect.height,
      page: end
    };
    result.presetFrame = before.rendered;
    result.independentInitialPhysics = independent;
    result.locus = { startWorld, target: targetLocus, pageStart: start, canvasRect: rect,
      expectedHandleId: 'initial-bob-pose',
      mapping: 'same measured pendulumFraming inverse used by worldToPage; target is validated inside the actual CSS canvas' };
    assert.ok(targetLocus.insideActualCanvas, row.preset + ' target bob is not on the actual canvas lattice: ' + JSON.stringify(targetLocus));
    const paint = await inspectBobPaintAt(page, start, row.preset);
    result.startBobRasterProbe = paint;
    assert.ok(paint.readable && paint.blueBobProbe.bluePixelsWithinRadius >= 80 &&
      paint.blueBobProbe.bluePixelsWithinCore10x10 >= 20,
      row.preset + ' must begin on the actual painted blue bob; raster proof: ' + JSON.stringify(paint));
    const directHit = await hitTest(page, false, start);
    result.elementHit = directHit;
    assert.ok(directHit.isCanvas, row.preset + ' bob is obscured: ' + JSON.stringify(directHit));
    await installM11PointerTrace(page);
    const canvas = page.locator(selector(false));
    await page.mouse.move(start.x, start.y);
    await page.waitForTimeout(150);
    const hover = await canvas.evaluate(el => ({
      inlineCursor: el.style.cursor || null,
      computedCursor: getComputedStyle(el).cursor,
      trace: el.__physforgeM11PointerTrace || []
    }));
    result.hoverPickEvidence = {
      ...hover,
      interpretation: hover.computedCursor === 'pointer'
        ? 'Stage cursor indicates its pickControlHandle selected a direct handle at this measured bob locus.'
        : 'No pointer cursor was observed at the measured bob; canvas hit alone does not establish a direct-handle pick.'
    };
    if (hover.computedCursor === 'pointer') {
      await page.mouse.down();
      try {
        await page.mouse.move(end.x, end.y, { steps: 5 });
      } finally {
        await page.mouse.up();
      }
      await page.waitForTimeout(120);
    } else {
      result.gestureDisposition = 'NOT_ATTEMPTED: no direct-handle hover selection; avoided turning the diagnostic into a camera-pan gesture';
    }
    const after = await currentFrame(page, false);
    result.afterPointerFrame = after.rendered;
    result.finalViewport = after.viewport;
    result.nativePointerTrace = await canvas.evaluate(el => el.__physforgeM11PointerTrace || []);
    result.nativeCaptureSummary = {
      pointerDownCount: result.nativePointerTrace.filter(e => e.type === 'pointerdown' && e.phase === 'native-capture-before-react').length,
      gotPointerCaptureCount: result.nativePointerTrace.filter(e => e.type === 'gotpointercapture').length,
      capturedDuringMoveCount: result.nativePointerTrace.filter(e => e.type === 'pointermove' && e.hasPointerCapture).length,
      lostPointerCaptureCount: result.nativePointerTrace.filter(e => e.type === 'lostpointercapture').length,
      pointerMovesWhilePressed: result.nativePointerTrace.filter(e => e.type === 'pointermove' && e.buttons > 0).length,
      cursorValues: [...new Set(result.nativePointerTrace.map(e => e.cursorComputed))]
    };
    result.parameterDelta = {
      lengthL: after.rendered.lengthL - before.rendered.lengthL,
      initialAngleDeg: after.rendered.initialAngleDeg - before.rendered.initialAngleDeg
    };
    result.directInverseReadback = {
      expected: { lengthL: row.pose.lengthL, initialAngleDeg: row.pose.angleDeg },
      actual: { lengthL: after.rendered.lengthL, initialAngleDeg: after.rendered.initialAngleDeg },
      exactExpectedPoseObserved: Math.abs(after.rendered.lengthL - row.pose.lengthL) < 1e-10 &&
        Math.abs(after.rendered.initialAngleDeg - row.pose.angleDeg) < 1e-10,
      stayedAtResetTime: after.rendered.t === 0
    };
    result.browserErrors = errors;
    result.failureImage = await capture(page, false, 'm11-' + row.preset + '-pointer-diagnostic', report);
    if (result.hoverPickEvidence.computedCursor === 'pointer' &&
        result.directInverseReadback.exactExpectedPoseObserved &&
        result.directInverseReadback.stayedAtResetTime && errors.length === 0) {
      result.status = 'PASS_POINTER_DIAGNOSTIC_DIRECT_INVERSE';
    }
  } catch (error) {
    result.error = String(error?.stack || error);
    result.browserErrors = errors;
    try { result.failureImage = await capture(page, false, 'm11-' + row.preset + '-pointer-diagnostic-HOLD', report); } catch {}
  } finally {
    report.rows.push(result);
  }
}

async function runCase(page, offline, transport, row, errors, report) {
  const result = {
    id: MODEL + '/' + row.preset, transport, status: 'HOLD',
    scope: 'safe M11 stock preset only; real initial bob, scalar group, independent energy/orbit or resonance oracle, live lockout and reset'
  };
  try {
    await selectPreset(page, offline, row.preset);
    const canvas = page.locator(selector(offline));
    let initial = await currentFrame(page, offline);
    assert.ok(initial.rendered && initial.viewport, row.preset + ' lacks actual physics frame/viewport');
    for (const [key, expected] of Object.entries(row.stock)) {
      if (key === 'mode') assert.equal(initial.rendered[key], expected, row.preset + ' stock mode');
      else close(row.preset + ' stock input ' + key, initial.rendered[key], expected, 2e-8);
    }
    const stockOracle = assertInitialPhysics(initial.rendered, row.stock, row.preset + ' stock');
    if (row.preset === 'zero-angle-equilibrium') {
      close('zero-angle stock energy must be exactly the real equilibrium value', stockOracle.initialEnergy, 0, 1e-12);
      close('zero-angle stock angular velocity', initial.rendered.omega, 0, 1e-12);
    }
    if (row.preset === 'forced-resonance-peak') {
      const peak = analyticForcedResponse(row.stock);
      close('stock forced drive frequency near analytic damped displacement peak',
        row.stock.driveOmega, peak.wRes, 5e-5);
    }
    if (row.preset === 'undamped-resonance') {
      const exact = analyticForcedResponse(row.stock);
      assert.equal(exact.defined, false, 'stock undamped singular branch must have no finite linear response');
      assert.equal(initial.rendered.linearResponseDefined, 0,
        'stock exact resonance must be explicitly marked as no finite periodic linear solution');
      assert.equal(initial.rendered.linearResponseAmplitude, undefined,
        'undefined analytic amplitude must not be replaced with an artificial finite cap');
    }
    result.stock = initial.rendered;
    result.stockIndependentPhysics = stockOracle;
    result.beforeImage = await capture(page, offline, 'm11-' + row.preset + '-' + transport + '-stock', report);

    let afterScalar = await applyScalarAndCheck(page, offline, row, result);
    let scalarParams = { ...row.stock, [row.scalar.key]: row.scalar.value };
    const current = await currentFrame(page, offline);
    afterScalar = current;
    const scalarOracle = assertInitialPhysics(afterScalar.rendered, scalarParams, row.preset + ' scalar edit');
    result.scalarEditedPhysics = scalarOracle;

    const afterGeometry = await dragBob(page, offline, row, afterScalar, result);
    const params = { ...scalarParams, lengthL: row.pose.lengthL, initialAngleDeg: row.pose.angleDeg };
    const initialPostDrag = assertInitialPhysics(afterGeometry.rendered, params, row.preset + ' after actual bob drag');
    result.initialIndependentPhysics = initialPostDrag;
    result.afterGeometryImage = await capture(page, offline, 'm11-' + row.preset + '-' + transport + '-direct', report);

    if (row.motion === 'undamped-exact-resonance') {
      const resonance = analyticForcedResponse(params);
      assert.equal(resonance.defined, false);
      assert.equal(afterGeometry.rendered.linearResponseDefined, 0);
      assert.equal(afterGeometry.rendered.linearResponseAmplitude, undefined);
      if (offline) await page.getByTestId('sf-shm-unbounded').waitFor({ state: 'visible' });
    }
    if (row.motion === 'forced-finite-response') {
      const resonance = analyticForcedResponse(params);
      assert.equal(resonance.defined, true);
      close('forced actual analytic amplitude', afterGeometry.rendered.linearResponseAmplitude, resonance.amplitude, 2e-8);
      close('forced actual analytic defined flag', afterGeometry.rendered.linearResponseDefined, 1, 1e-12);
    }

    const initialEnergy = initialPostDrag.initialEnergy;
    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
    assert.equal(await play.isDisabled(), false, row.preset + ' play control should be enabled');
    await play.click();
    const minTime = row.motion === 'large-angle-free-period' ? 0.8 :
      row.motion === 'damped-free-energy' ? 2.0 :
      row.motion === 'forced-finite-response' ? 1.2 :
      row.motion === 'zero-equilibrium-to-release' ? 1.0 : 1.5;
    await waitForFrame(page, offline, 'time', minTime, 18000);
    let live = await currentFrame(page, offline);
    const liveOracle = independentlyReadM11(live.rendered, row.preset + ' live', initialEnergy);
    result.liveStartPhysics = liveOracle;

    if (row.motion === 'large-angle-free-period') {
      await waitForFrame(page, offline, 'period', null, 18000);
      live = await currentFrame(page, offline);
      const period = live.rendered.measuredPeriod;
      const exact = exactPendulumPeriod(params.lengthL, params.gravityG, params.initialAngleDeg);
      const smallAngle = 2 * Math.PI * Math.sqrt(params.lengthL / params.gravityG);
      close('M11 actual 60-degree measured period vs independent elliptic integral',
        period, exact, 2e-3);
      assert.ok(period > smallAngle * 1.04,
        'large-angle pendulum should measurably outlast its small-angle linear reference');
      assert.ok(Math.abs(live.rendered.thetaRad - live.rendered.thetaLinearRad) > 0.05,
        'large-angle non-isochronism should produce a real phase difference from the linear ghost');
      result.largeAnglePeriod = { measured: period, independentElliptic: exact, linearSmallAngle: smallAngle,
        phaseDifferenceRad: live.rendered.thetaRad - live.rendered.thetaLinearRad };
    }
    if (row.motion === 'damped-free-energy') {
      assert.ok(live.rendered.mechanicalEnergy < initialEnergy - 0.05,
        'damped-free mechanical energy did not observably decline');
      assert.ok(live.rendered.heatLostJ > 0, 'damped-free energy loss must accrue as positive heat');
      close('damped-free zero external work', live.rendered.driveWorkJ, 0, 1e-12);
    }
    if (row.motion === 'forced-finite-response') {
      assert.ok(live.rendered.heatLostJ > 0, 'forced damped stock should accumulate positive dissipated heat');
      assert.ok(Math.abs(live.rendered.driveWorkJ) > 1e-6,
        'forced stock should exhibit nonzero signed external work after actual motion');
    }
    if (row.motion === 'zero-equilibrium-to-release') {
      assert.ok(live.rendered.mechanicalEnergy > 0, 'direct release from zero-angle stock must create real motion/energy');
      assert.ok(Math.abs(live.rendered.thetaRad) > 1e-4 || Math.abs(live.rendered.omega) > 1e-4,
        'zero-angle edited pendulum did not leave its true equilibrium');
    }
    if (row.motion === 'undamped-exact-resonance') {
      close('undamped exact resonance has no damping heat', live.rendered.heatLostJ, 0, 1e-12);
      assert.ok(Math.abs(live.rendered.thetaRad) < 5 && Math.abs(live.rendered.omega) < 20,
        'actual nonlinear motion should remain finite in this short physical window');
      assert.equal(live.rendered.linearResponseDefined, 0);
      assert.equal(live.rendered.linearResponseAmplitude, undefined);
    }
    result.livePhysics = live.rendered;
    result.liveIndependentPhysics = independentlyReadM11(live.rendered, row.preset + ' post-run', initialEnergy);

    const afterGesture = await liveBlockedGesture(page, offline, row, live, result);
    result.blockedGestureIndependentPhysics =
      independentlyReadM11(afterGesture, row.preset + ' after blocked running gesture', initialEnergy);
    await pauseIfRunning(page, offline);

    if (offline) {
      await page.getByRole('button', { name: '复位', exact: true }).click();
    } else {
      await page.getByTestId('btn-reset').click();
    }
    await waitForFrame(page, offline, 'params', {
      lengthL: params.lengthL, initialAngleDeg: params.initialAngleDeg,
      [row.scalar.key]: row.scalar.value
    });
    const reset = await currentFrame(page, offline);
    const resetPhysics = assertInitialPhysics(reset.rendered, params, row.preset + ' reset');
    close(row.preset + ' reset kept all numerical edits', reset.rendered[row.scalar.key], row.scalar.value, 1e-10);
    assert.equal(await page.getByTestId('direct-scalar-pendulum-dynamic-inputs').isVisible(), true,
      row.preset + ' local scalar group must return after reset to t=0');
    if (row.motion === 'forced-finite-response') {
      const oracle = analyticForcedResponse(params);
      close('forced analytic response survives physical reset', reset.rendered.linearResponseAmplitude, oracle.amplitude, 2e-8);
    }
    if (row.motion === 'undamped-exact-resonance') {
      assert.equal(reset.rendered.linearResponseDefined, 0);
      assert.equal(reset.rendered.linearResponseAmplitude, undefined);
    }
    result.resetPhysics = resetPhysics;
    result.resetImage = await capture(page, offline, 'm11-' + row.preset + '-' + transport + '-reset', report);
    assert.equal(errors.length, 0,
      row.preset + ' unexpected browser/network errors: ' + JSON.stringify(errors));
    result.status = 'PASS_SCOPED_M11_STOCK_DIRECT_PHYSICS_PLAYBACK_RESET_' + transport.toUpperCase();
  } catch (error) {
    result.error = String(error?.stack || error);
    result.browserErrors = errors;
    try { result.failureImage = await capture(page, offline, 'm11-' + row.preset + '-' + transport + '-HOLD', report); } catch {}
    await pauseIfRunning(page, offline).catch(() => {});
  } finally {
    report.rows.push(result);
  }
}
async function openWeb(browser, origin) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'web', origin, errors);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(model =>
    document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
    MODEL, { timeout: 20000 });
  return { context, page, errors };
}
async function exportStandalone(report) {
  const file = path.join(OUT, 'm11-stock-standalone.html');
  try {
    const stdout = execFileSync(process.execPath, [
      path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
      '--model', MODEL, '--preset', 'small-angle-pendulum-reference', '--out', file
    ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
    assert.ok(fs.existsSync(file), 'M11 exporter reported success without creating the standalone HTML');
    const bytes = fs.readFileSync(file);
    report.fileExport = { status: 'BUILT', file: path.relative(ROOT, file), bytes: bytes.length,
      sha256: hash(bytes), stdout: stdout.trim().slice(-1200) };
  } catch (error) {
    report.fileExport = { status: 'HOLD', error: String(error?.stderr || error?.stack || error) };
    throw error;
  }
  return file;
}
async function openOffline(browser, file) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1,
    locale: 'zh-CN', serviceWorkers: 'block', offline: true
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  watchPage(page, 'file', null, errors);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('singlefile-shell').waitFor({ state: 'visible', timeout: 20000 });
  await page.getByTestId(FILE_CANVAS).waitFor({ state: 'visible', timeout: 15000 });
  return { context, page, errors };
}
async function main() {
  const pointerDiagnostic = process.argv.includes('--pointer-diagnostic');
  const webFollowup = process.argv.includes('--web-followup');
  assert.ok(!(pointerDiagnostic && webFollowup), 'choose one M11 audit mode');
  const selectedCases = pointerDiagnostic
    ? CASES.filter(row => POINTER_DIAGNOSTIC_PRESETS.has(row.preset))
    : webFollowup ? CASES.filter(row => WEB_FOLLOWUP_PRESETS.has(row.preset)) : CASES;
  assert.equal(pointerDiagnostic ? selectedCases.length : webFollowup ? selectedCases.length : CASES.length,
    pointerDiagnostic ? 2 : webFollowup ? 4 : CASES.length,
    'unexpected M11 audit case selection');
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: pointerDiagnostic
      ? 'M11 web-only native pointer-phase/capture and measured target-locus diagnosis for two prior direct-geometry HOLDs'
      : webFollowup
        ? 'M11 web-only diagnostic of four previously unverified direct-input cases; do not replay offline or prior pass'
        : 'M11 safe stock direct-input coverage; five untested presets, reuse first named proof',
    runMode: pointerDiagnostic ? 'WEB_ONLY_TWO_NATIVE_POINTER_DIAGNOSTICS' : webFollowup ? 'WEB_ONLY_FOUR_UNVERIFIED_CASES' : 'FULL_WEB_AND_FILE',
    auditScriptBase: '351aa1ce283c9a040886341524f09cf73c309c4c',
    productBase: PRODUCT_BASE,
    sourceRevision: sourceRevision(),
    reusedPriorProof: {
      preset: 'small-angle-pendulum-reference',
      disposition: 'REUSED_NOT_RERUN',
      directLedgerRuns: [48019482518, 48020091359],
      ledgerScope: 'real bob pose and initial energy plus web/file running energy readback',
      strictNamedBaseline: 'docs/v4-m11-dot-small-angle-strict-closure.json'
    },
    freshScope: selectedCases.map(row => ({
      preset: row.preset, mode: row.stock.mode, scalarKeys: row.groupKeys, scalarEdit: row.scalar,
      directPose: row.pose, motionOracle: row.motion
    })),
    notRun: pointerDiagnostic ? [
      'Only two safe M11 web geometry rows are sampled. No offline/file cases or scalar-only checks are run.',
      'Damped-phase-spiral and zero-angle-equilibrium web checks are excluded here because the preceding run showed their visible scalar trigger absent; the root owns the model-anchor correction.',
      'Playback, reset, strict qualification, custom presets and hardware are NOT_RUN by this diagnostic.'
    ] : webFollowup ? [
      'small-angle-pendulum-reference direct proof is reused; not replayed.',
      'undamped-resonance web direct proof is reused; not replayed.',
      'All standalone/file-origin cases are intentionally NOT_RUN in this web-only follow-up.',
      'Unlisted/custom M11 states and hardware or device acceptance are NOT_RUN.'
    ] : [
      'small-angle-pendulum-reference was reused from its existing web/file direct proof, not repeated.',
      'Unlisted/custom M11 states and hardware or device acceptance are NOT_RUN.'
    ],
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 },
    images: [],
    rows: [],
    startedAt: new Date().toISOString()
  };
  let browser, serverInfo, web, offline;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    web = await openWeb(browser, serverInfo.origin);
    if (pointerDiagnostic) {
      for (const row of selectedCases) await runPointerDiagnosticCase(web.page, row, web.errors, report);
    } else {
      for (const row of selectedCases) await runCase(web.page, false, 'web', row, web.errors, report);
    }

    if (!webFollowup && !pointerDiagnostic) {
      const file = await exportStandalone(report);
      offline = await openOffline(browser, file);
      for (const row of selectedCases) await runCase(offline.page, true, 'file', row, offline.errors, report);
    }
  } finally {
    if (web) await web.context.close();
    if (offline) await offline.context.close();
    if (browser) await browser.close();
    if (serverInfo) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if (holds.length) {
    console.error((pointerDiagnostic ? 'DOT_DIRECT_M11_POINTER_DIAGNOSTIC' : 'DOT_DIRECT_M11_STOCK') + ': HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else {
    console.log((pointerDiagnostic ? 'DOT_DIRECT_M11_POINTER_DIAGNOSTIC' : 'DOT_DIRECT_M11_STOCK') + ': PASS (' + report.rows.length + '/' + report.rows.length + ')');
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}
