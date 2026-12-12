import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from '../../../../scripts/visual-audit.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'artifacts/dot-direct-e01-stock');
const SINGLEFILES = path.join(OUT, 'singlefile');
const MODEL = 'em-electrostatic-field';
const VIEWPORT = { width: 1440, height: 900 };
const CANVAS = variant => variant === 'web' ? 'simulation-canvas' : 'sf-canvas';
const DATASET = 'electroRendered';
const SOFTENING_SQ = 1e-4;

// Re-read all original R77 classroom exercises, plus opposite charge with a sign flip.
const CASES = [
  {
    preset: 'dipole-opposite-charges', mode: 'dipole-point-charges',
    groups: ['test-charge-ratio'],
    anchors: { 'test-charge-ratio': { x:-2.2,y:.9 } },
    edits: [{group:'test-charge-ratio',key:'testChargeRatio',invalid:2.2,value:-.4}]
  },
  {
    preset: 'equal-same-sign-charges', mode: 'dipole-point-charges',
    groups: ['test-charge-ratio'],
    anchors: { 'test-charge-ratio': { x: -2.2, y: 1.0 } },
    geometry: { id: 'q1-pos', key: 'x1', from: { x: -1.2, y: 0 }, to: { x: -1.1, y: 0 }, value: -1.1 },
    edits: [{ group: 'test-charge-ratio', key: 'testChargeRatio', invalid: 2.2, value: 0.4 }]
  },
  {
    preset: 'uniform-three-point-trisection', mode: 'uniform-three-point',
    groups: ['test-charge-ratio', 'uniform-potential-a', 'uniform-potential-b', 'uniform-potential-c'],
    anchors: {
      'test-charge-ratio': { x: -1.2, y: 0.5 },
      'uniform-potential-a': { x: -1.4, y: -0.9 },
      'uniform-potential-b': { x: 0.2, y: 1.1 },
      'uniform-potential-c': { x: 1.5, y: -0.7 }
    },
    geometry: { id: 'initial-particle-y', key: 'startY', from: { x: -1.2, y: 0.5 }, to: { x: -1.2, y: 0.6 }, value: 0.6 },
    edits: [
      { group: 'uniform-potential-a', key: 'phiA', invalid: 11, value: 1 },
      { group: 'uniform-potential-b', key: 'phiB', invalid: 13, value: 5 },
      { group: 'uniform-potential-c', key: 'phiC', invalid: 21, value: 9 }
    ]
  },
  {
    preset: 'uniform-reordered-potential', mode: 'uniform-three-point',
    groups: ['test-charge-ratio', 'uniform-potential-a', 'uniform-potential-b', 'uniform-potential-c'],
    anchors: {
      'test-charge-ratio': { x: -1.2, y: 0.5 },
      'uniform-potential-a': { x: -1.4, y: -0.9 },
      'uniform-potential-b': { x: 0.2, y: 1.1 },
      'uniform-potential-c': { x: 1.5, y: -0.7 }
    },
    edits: [{ group: 'uniform-potential-a', key: 'phiA', invalid: 11, value: 3 }]
  },
  {
    preset: 'uniform-equal-potential', mode: 'uniform-three-point',
    groups: ['test-charge-ratio', 'uniform-potential-a', 'uniform-potential-b', 'uniform-potential-c'],
    anchors: {
      'test-charge-ratio': { x: -1.2, y: 0.5 },
      'uniform-potential-a': { x: -1.4, y: -0.9 },
      'uniform-potential-b': { x: 0.2, y: 1.1 },
      'uniform-potential-c': { x: 1.5, y: -0.7 }
    },
    edits: [{ group: 'uniform-potential-b', key: 'phiB', invalid: 13, value: 5 }]
  },
  {
    preset: 'deflection-capacitor-tube', mode: 'deflection-tube',
    groups: ['tube-entry-inputs', 'tube-deflection-voltage'],
    anchors: { 'tube-entry-inputs': { x: -1.4, y: 0 }, 'tube-deflection-voltage': { x: 0, y: 1 } },
    edits: [
      { group: 'tube-entry-inputs', key: 'testChargeRatio', invalid: 2.2, value: 1.2 },
      { group: 'tube-entry-inputs', key: 'uAccelV', invalid: 34, value: 18 },
      { group: 'tube-deflection-voltage', key: 'uDeflectV', invalid: 17, value: 10 }
    ]
  },
  {
    preset: 'deflection-plate-contact', mode: 'deflection-tube',
    groups: ['tube-entry-inputs', 'tube-deflection-voltage'],
    anchors: { 'tube-entry-inputs': { x: -1.4, y: 0 }, 'tube-deflection-voltage': { x: 0, y: 1 } },
    edits: [{ group: 'tube-deflection-voltage', key: 'uDeflectV', invalid: 17, value: 14 }]
  },
  {
    preset: 'deflection-negative-charge', mode: 'deflection-tube',
    groups: ['tube-entry-inputs', 'tube-deflection-voltage'],
    anchors: { 'tube-entry-inputs': { x: -1.4, y: 0 }, 'tube-deflection-voltage': { x: 0, y: 1 } },
    edits: [
      { group: 'tube-entry-inputs', key: 'testChargeRatio', invalid: -2.2, value: -0.8 },
      { group: 'tube-deflection-voltage', key: 'uDeflectV', invalid: 17, value: 10 }
    ]
  },
  {
    preset: 'deflection-neutral', mode: 'deflection-tube',
    groups: ['tube-entry-inputs', 'tube-deflection-voltage'],
    anchors: { 'tube-entry-inputs': { x: -1.4, y: 0 }, 'tube-deflection-voltage': { x: 0, y: 1 } },
    edits: [
      { group: 'tube-entry-inputs', key: 'uAccelV', invalid: 34, value: 20 },
      { group: 'tube-deflection-voltage', key: 'uDeflectV', invalid: 17, value: 10 }
    ]
  }
];

// Exact R77 retry only: set E01_DIRECT_REPLAY=r77-file-holds to exercise the
// two known failing standalone-file cases. This intentionally reuses all R77
// web successes and six file successes instead of duplicating those runs.
const R77_FILE_HOLD_PRESETS = new Set([
  'equal-same-sign-charges',
  'uniform-three-point-trisection'
]);
const FOCUSED_OFFLINE_REPLAY = process.env.E01_DIRECT_REPLAY === 'r77-file-holds';
const ACTIVE_CASES = FOCUSED_OFFLINE_REPLAY
  ? CASES.filter(row => R77_FILE_HOLD_PRESETS.has(row.preset))
  : CASES;
const ACTIVE_VARIANTS = FOCUSED_OFFLINE_REPLAY ? ['file'] : ['web', 'file'];

const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: {
    model: MODEL,
    eligibleStockPresets: CASES.map(row => row.preset),
    selectedPresets: ACTIVE_CASES.map(row => row.preset),
    selectedHosts: ACTIVE_VARIANTS,
    executionFilter: FOCUSED_OFFLINE_REPLAY ? 'E01_DIRECT_REPLAY=r77-file-holds; file host only' : 'unfiltered stock audit',
    overallQualification: FOCUSED_OFFLINE_REPLAY ? 'NOT_RUN' : 'NOT_CLAIMED_BY_THIS_REPORT',
    reusedEvidence: FOCUSED_OFFLINE_REPLAY ? {
      source: 'R77 prior web and file run; this focused replay does not re-run prior passes',
      runId: 48032521524, artifactId: 16154644337,
      artifactSha256: '1bddec4ddac3cc0ec12738b505f3627f76fe4da4c34a4c487b7bed044dd75b65',
      webPassed: 8, priorFilePassed: 6,
      reusedFor: 'all eight web cases and the six already-passing file cases'
    } : null,
    excludedByReuse: null, sharedCompiler: 'G1b exact bank including opposite charge',
    classification: {
      G: 'dipole source positions x1/x2 and valid initial particle y0/v0 vector are geometry inputs; uniform sample-point potentials are not movable points; the tube entry and plate geometry are fixed model boundaries.',
      S: 'source charge magnitudes and q/m or tube voltages are numeric inputs; local canvas editors are only the schema-approved q/m, point-potential, and tube-input groups.',
      D: 'mode/preset is a discrete selection, never interpolated.',
      O: 'electric field, potential, force, path, energy and contact/exit outcomes are outputs; no output is a direct manipulation input.'
    },
    physicalUnits: 'Point-charge preset uses the engine normalized q*/r and E* convention (q values are in microC with the declared 1e-6 charge scale); the three-point plane and tube use V, V/m, C/kg, m, s, and m/s.'
  },
  products: {},
  rows: [],
  caseFailures: [],
  parityFailures: [],
  parity: {},
  images: [],
  pageErrors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const near = (a, b, tolerance = 1e-8) => Number.isFinite(a) && Math.abs(a - b) <= tolerance;
function assertNear(actual, expected, label, tolerance = 1e-8) {
  assert.ok(near(actual, expected, tolerance),
    label + ': expected ' + expected + ', got ' + actual + ' (tolerance ' + tolerance + ')');
}
function readPointField(p, x, y) {
  let phi = 0, Ex = 0, Ey = 0;
  for (const c of [
    { q: p.q1MicroC, x: Number.isFinite(p.x1) ? p.x1 : -1.2 },
    { q: p.q2MicroC, x: Number.isFinite(p.x2) ? p.x2 : 1.2 }
  ]) {
    const dx = x - c.x, dy = y;
    const r2 = dx * dx + dy * dy + SOFTENING_SQ;
    const r = Math.sqrt(r2);
    phi += c.q / r;
    Ex += c.q * dx / (r2 * r);
    Ey += c.q * dy / (r2 * r);
  }
  return { phi, Ex, Ey, eMag: Math.hypot(Ex, Ey) };
}
function assertPointReadout(frame, label) {
  const expected = readPointField(frame, frame.px, frame.py);
  for (const key of ['phi', 'Ex', 'Ey', 'eMag']) assertNear(frame[key], expected[key], label + '.' + key, 2e-8);
  return expected;
}
function assertEqualChargeSymmetry(frame, label) {
  assert.equal(frame.q1MicroC, frame.q2MicroC, label + ' equal positive charges');
  const x1 = Number.isFinite(frame.x1) ? frame.x1 : -1.2;
  const x2 = Number.isFinite(frame.x2) ? frame.x2 : 1.2;
  assertNear(x1, -x2, label + ' mirrored source coordinates');
  const middle = readPointField(frame, 0, 0);
  const above = readPointField(frame, 0, 0.6);
  const below = readPointField(frame, 0, -0.6);
  assertNear(middle.Ex, 0, label + ' midpoint Ex', 1e-12);
  assertNear(middle.Ey, 0, label + ' midpoint Ey', 1e-12);
  assertNear(middle.phi, 2 * frame.q1MicroC / Math.sqrt(x1 ** 2 + SOFTENING_SQ),
    label + ' softened Coulomb midpoint potential', 1e-12);
  assertNear(above.phi, below.phi, label + ' reflection-even potential', 1e-12);
  assertNear(above.Ex, 0, label + ' reflection-even Ex', 1e-12);
  assertNear(above.Ey, -below.Ey, label + ' reflection-odd Ey', 1e-12);
  assert.ok(above.Ey > 0, label + ' field points outward above two positive charges');
}
function planeField(p) {
  const A = { x: -1.4, y: -0.9, phi: p.phiA };
  const B = { x: 0.2, y: 1.1, phi: p.phiB };
  const C = { x: 1.5, y: -0.7, phi: p.phiC };
  const ax = B.x - A.x, ay = B.y - A.y;
  const bx = C.x - A.x, by = C.y - A.y;
  const det = ax * by - ay * bx;
  const gx = ((B.phi - A.phi) * by - ay * (C.phi - A.phi)) / det;
  const gy = (ax * (C.phi - A.phi) - (B.phi - A.phi) * bx) / det;
  return { A, Ex: -gx, Ey: -gy };
}
function planePotential(p, x, y) {
  const f = planeField(p);
  return f.A.phi - f.Ex * (x - f.A.x) - f.Ey * (y - f.A.y);
}
function assertPlaneReadout(frame, label) {
  const field = planeField(frame);
  assertNear(frame.Ex, field.Ex, label + '.Ex', 2e-8);
  assertNear(frame.Ey, field.Ey, label + '.Ey', 2e-8);
  assertNear(frame.phi, planePotential(frame, frame.px, frame.py), label + '.phi', 2e-8);
  assertNear(frame.eMag, Math.hypot(field.Ex, field.Ey), label + '.eMag', 2e-8);
  return field;
}
function pointDerivative(y, p) {
  const e = readPointField(p, y[0], y[1]);
  return [y[2], y[3], p.testChargeRatio * e.Ex, p.testChargeRatio * e.Ey];
}
function rk4Point(initial, p, duration) {
  const state = [initial.px, initial.py, initial.vx, initial.vy];
  if (duration <= 0) return state;
  const count = Math.max(1, Math.ceil(duration / 0.00025));
  const h = duration / count;
  const add = (a, b, s) => a.map((v, i) => v + b[i] * s);
  for (let n = 0; n < count; n++) {
    const k1 = pointDerivative(state, p);
    const k2 = pointDerivative(add(state, k1, h / 2), p);
    const k3 = pointDerivative(add(state, k2, h / 2), p);
    const k4 = pointDerivative(add(state, k3, h), p);
    for (let i = 0; i < 4; i++) state[i] += h * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]) / 6;
  }
  return state;
}
function assertPointEnergy(frame, expectedEnergy, label) {
  const energy = 0.5 * (frame.vx ** 2 + frame.vy ** 2) + frame.testChargeRatio * frame.phi;
  assertNear(frame.totalEnergy, energy, label + ' K + eta*phi', 2e-7);
  assertNear(frame.totalEnergy, expectedEnergy, label + ' conserved initial energy', 4e-5);
  assert.ok(Number.isFinite(frame.energyResidual) && frame.energyResidual < 4e-5,
    label + ' independent trajectory keeps finite bounded energy residual');
}
function expectedTube(initial, p, time) {
  const eta = p.testChargeRatio;
  const vx0 = Math.sqrt(2 * Math.abs(eta) * p.uAccelV);
  const entryTime = vx0 > 0 ? 0.4 / vx0 : Infinity;
  const ay = eta * p.uDeflectV / 2;
  const flight = vx0 > 0 ? 2 / vx0 : Infinity;
  const wallTime = ay === 0 ? Infinity : Math.sqrt(2 / Math.abs(ay));
  const contact = wallTime <= flight ? entryTime + wallTime : Infinity;
  if (contact <= time) {
    const tw = wallTime;
    return {
      px: -1 + vx0 * tw, py: Math.sign(ay), vx: vx0, vy: ay * tw,
      tubePhase: 3, terminal: 1, tubeWork: 0.5 * (ay * tw) ** 2,
      contactTime: contact
    };
  }
  if (eta === 0 || vx0 === 0 || time < entryTime) {
    return { px: -1.4 + vx0 * time, py: 0, vx: vx0, vy: 0, tubePhase: 0, terminal: 0, tubeWork: 0 };
  }
  if (time < entryTime + flight) {
    const t = time - entryTime;
    return {
      px: -1 + vx0 * t, py: 0.5 * ay * t * t, vx: vx0, vy: ay * t,
      tubePhase: 1, terminal: 0, tubeWork: 0.5 * (ay * t) ** 2
    };
  }
  const t = flight;
  const yExit = 0.5 * ay * t * t;
  const vyExit = ay * t;
  const dt = time - entryTime - flight;
  return {
    px: 1 + vx0 * dt, py: yExit + vyExit * dt, vx: vx0, vy: vyExit,
    tubePhase: 2, terminal: 0, tubeWork: 0.5 * vyExit ** 2, yExit
  };
}
async function readFrame(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => JSON.parse(el.dataset.electroRendered || 'null'));
}
async function capture(run, filename) {
  const bytes = await run.page.screenshot({ path: path.join(OUT, filename), animations: 'disabled' });
  report.images.push({ filename, sha256: hash(bytes), bytes: bytes.length });
}
function mapWorld(canvasBox, view, world) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
function pageToWorld(canvasBox, view, point) {
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  const x = (point.x - canvasBox.x) * view.width / canvasBox.width;
  const y = (point.y - canvasBox.y) * view.height / canvasBox.height;
  return {
    x: (x - (0.45 * view.width + view.offsetX)) / ppm,
    y: (0.50 * view.height + view.offsetY - y) / ppm
  };
}
function inferPointSourceX(frame, expectedX) {
  // electroRendered intentionally exports physical readouts, not the editable
  // x1 parameter. Infer x1 from the three independent t=0 Coulomb readouts.
  // The peer q2 remains at the stock x2=+1.2 m in this one scoped geometry case.
  const min = -2.2, max = -0.3, step = 0.1;
  const candidates = [];
  for (let index = 0; index <= Math.round((max - min) / step); index++) {
    const x1 = Number((min + index * step).toFixed(1));
    const prediction = readPointField({
      q1MicroC: frame.q1MicroC, q2MicroC: frame.q2MicroC, x1, x2: 1.2
    }, frame.px, frame.py);
    const residual = Math.max(
      Math.abs(Number(frame.phi) - prediction.phi),
      Math.abs(Number(frame.Ex) - prediction.Ex),
      Math.abs(Number(frame.Ey) - prediction.Ey)
    );
    candidates.push({ x1, residual });
  }
  candidates.sort((a, b) => a.residual - b.residual);
  const best = candidates[0];
  const matches = candidates.filter(candidate => candidate.residual <= 2e-8);
  assert.ok(best && best.residual <= 2e-8,
    'independent Coulomb field inversion must identify a schema-grid q1 x1; best=' + JSON.stringify(best));
  assert.equal(matches.length, 1,
    'independent Coulomb field inversion must uniquely identify q1 x1; matches=' + JSON.stringify(matches));
  return {
    value: best.x1, expected: expectedX, matchesExpected: Math.abs(best.x1 - expectedX) <= 1e-9,
    method: 'unique schema-grid inverse of independent softened-Coulomb phi/Ex/Ey',
    residual: best.residual, matchCount: matches.length, topCandidates: candidates.slice(0, 3)
  };
}
async function assertGroupAnchors(run, scenario) {
  const canvas = run.page.getByTestId(run.canvasId);
  const view = await canvas.evaluate(el => JSON.parse(el.dataset.electroView || 'null'));
  const canvasBox = await canvas.boundingBox();
  assert.ok(view && Number.isFinite(view.scale) && canvasBox, 'painted E01 world-to-canvas map is present');
  const observed = {};
  for (const group of scenario.groups) {
    const button = run.page.getByTestId('direct-scalar-' + group);
    await button.waitFor({ state: 'visible' });
    const box = await button.boundingBox();
    assert.ok(box, group + ' is a visible t=0 input control');
    const target = mapWorld(canvasBox, view, scenario.anchors[group]);
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const distance = Math.hypot(center.x - target.x, center.y - target.y);
    assert.ok(distance <= 220,
      group + ' must remain near its actual semantic input anchor: ' + JSON.stringify({ target, center, distance }));
    observed[group] = { world: scenario.anchors[group], targetPagePx: target, controlPagePx: box, distancePx: distance };
  }
  return observed;
}
async function selectPreset(run) {
  if (run.offline) {
    await run.page.locator('[data-preset-id="' + run.preset + '"]').click();
  } else {
    await run.page.getByTestId('preset-select').selectOption(run.preset);
  }
  await run.page.waitForFunction(({ id, mode }) => {
    const c = document.querySelector('[data-testid="' + id + '"]');
    const frame = JSON.parse(c?.dataset.electroRendered || 'null');
    return frame && frame.t === 0 && frame.mode === mode;
  }, { id: run.canvasId, mode: run.mode });
}
async function dragGeometry(run, gesture) {
  const canvas = run.page.getByTestId(run.canvasId);
  const view = await canvas.evaluate(el => JSON.parse(el.dataset.electroView || 'null'));
  const box = await canvas.boundingBox();
  assert.ok(view && box, 'visible world map exists before geometry gesture');
  const from = mapWorld(box, view, gesture.from), to = mapWorld(box, view, gesture.to);
  const before = await readFrame(run.page, run.canvasId);
  const expectedField = gesture.key === 'x1'
    ? readPointField({ q1MicroC: before.q1MicroC, q2MicroC: before.q2MicroC, x1: gesture.value, x2: 1.2 }, before.px, before.py)
    : null;
  const element = await run.page.evaluate(({ x, y }) => {
    const node = document.elementFromPoint(x, y);
    return { testid: node?.dataset.testid || null, tag: node?.tagName || null };
  }, from);
  await run.page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    window.__e01DirectPointerTrace = [];
    const record = event => {
      const rect = canvas?.getBoundingClientRect();
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      window.__e01DirectPointerTrace.push({
        type: event.type, pointerType: event.pointerType || null,
        clientX: event.clientX, clientY: event.clientY, buttons: event.buttons,
        targetTestId: event.target?.dataset?.testid || null,
        hitTestId: hit?.dataset?.testid || null,
        localX: rect ? event.clientX - rect.left : null,
        localY: rect ? event.clientY - rect.top : null
      });
      if (window.__e01DirectPointerTrace.length > 80) window.__e01DirectPointerTrace.shift();
    };
    for (const type of ['pointerdown', 'pointermove', 'pointerup']) document.addEventListener(type, record, true);
  }, run.canvasId);
  let phase = 'start-hit';
  try {
    assert.equal(element.testid, run.canvasId, 'geometry gesture starts on the real canvas rather than a panel overlay');
    await run.page.mouse.move(from.x, from.y);
    phase = 'pointer-down';
    await run.page.waitForFunction(id => getComputedStyle(document.querySelector('[data-testid="' + id + '"]')).cursor === 'pointer',
      run.canvasId, { timeout: 5000 });
    await run.page.mouse.down();
    phase = 'dragging';
    try { await run.page.mouse.move(to.x, to.y, { steps: 10 }); }
    finally { await run.page.mouse.up(); }
    phase = 'waiting-for-physical-readback';
    await run.page.waitForFunction(({ id, key, value, expectedField }) => {
      const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
      if (!frame || frame.t !== 0) return false;
      if (key === 'x1') {
        // x1 is not in the exported frame; verify the independently predicted
        // field from the moved source instead of waiting on a nonexistent key.
        return ['phi', 'Ex', 'Ey'].every(field => Number.isFinite(frame[field]) &&
          Math.abs(Number(frame[field]) - expectedField[field]) <= 2e-8);
      }
      if (key === 'startY') return Math.abs(Number(frame.py) - value) < 1e-8;
      return false;
    }, { id: run.canvasId, key: gesture.key, value: gesture.value, expectedField }, { timeout: 12000 });
    const actual = await readFrame(run.page, run.canvasId);
    let readback;
    if (gesture.key === 'x1') {
      readback = inferPointSourceX(actual, gesture.value);
      assertNear(readback.value, gesture.value, run.preset + ' direct q1 x1 from independent field inversion', 1e-9);
    } else if (gesture.key === 'startY') {
      readback = { value: actual.py, method: 'rendered t=0 particle ordinate py equals initial startY' };
      assertNear(readback.value, gesture.value, run.preset + ' direct initial particle y', 1e-8);
    } else {
      throw new Error('No independent rendered-state readback oracle is defined for ' + gesture.key);
    }
    return {
      handleId: gesture.id, fromWorld: gesture.from, toWorld: gesture.to,
      fromPagePx: from, toPagePx: to, readbackKey: gesture.key,
      readback: readback.value, readbackMethod: readback.method,
      readbackResidual: readback.residual ?? null,
      viewport: view, canvasRect: box, elementAtStart: element
    };
  } catch (error) {
    const observed = await readFrame(run.page, run.canvasId).catch(() => null);
    const browserState = await run.page.evaluate(id => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const rect = canvas?.getBoundingClientRect();
      let frame = null, view = null;
      try { frame = JSON.parse(canvas?.dataset.electroRendered || 'null'); } catch {}
      try { view = JSON.parse(canvas?.dataset.electroView || 'null'); } catch {}
      const pointerTrace = Array.isArray(window.__e01DirectPointerTrace) ? window.__e01DirectPointerTrace : [];
      return {
        browserViewport: { width: innerWidth, height: innerHeight, devicePixelRatio, orientation: screen.orientation?.type || null },
        canvasRect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
        view, frame, pointerTrace: pointerTrace.slice(-32)
      };
    }, run.canvasId).catch(e => ({ diagnosticReadError: String(e) }));
    const pointerTrace = (browserState.pointerTrace || []).map(event => ({
      ...event,
      inferredWorld: Number.isFinite(event.clientX) && Number.isFinite(event.clientY) && box && view
        ? pageToWorld(box, view, { x: event.clientX, y: event.clientY }) : null
    }));
    let inferredGeometry = null;
    if (observed && gesture.key === 'x1') {
      try { inferredGeometry = inferPointSourceX(observed, gesture.value); }
      catch (inferenceError) { inferredGeometry = { status: 'HOLD', message: String(inferenceError.message) }; }
    } else if (observed && gesture.key === 'startY') {
      inferredGeometry = { value: observed.py, expected: gesture.value, method: 'rendered t=0 particle ordinate py' };
    }
    const diagnostics = {
      phase, gesture, expectedPagePx: { from, to }, expectedWorld: { from: gesture.from, to: gesture.to },
      worldToCanvasContract: 'CSS page coordinates -> canvas-local view.width/view.height -> 0.45w + offsetX; 0.50h + offsetY; ppm=min(view.width,view.height)*0.24*scale',
      elementAtStart: element, frameBefore: before, frameObserved: browserState.frame || observed,
      inferredGeometry, viewport: browserState.view || view, canvasRect: browserState.canvasRect || box,
      browserViewport: browserState.browserViewport || null, pointerTrace
    };
    error.e01Diagnostics = diagnostics;
    try { await capture(run, run.variant + '-' + run.preset + '-geometry-failure.png'); }
    catch (screenshotError) { diagnostics.screenshotError = String(screenshotError); }
    error.message = String(error.message || error) + ' | E01 geometry diagnostics=' + JSON.stringify(diagnostics);
    throw error;
  }
}
async function openVariant(browser, site, variant, scenario, file) {
  const offline = variant === 'file';
  const canvasId = CANVAS(variant);
  const context = await browser.newContext({
    viewport: VIEWPORT, locale: 'zh-CN', offline, hasTouch: false, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.pageErrors.push(variant + '/' + scenario.preset + ': ' + error.message));
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (!site || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + '/' + scenario.preset + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + '/' + scenario.preset + ': ' + response.status() + ' ' + response.url());
  });
  const url = offline ? pathToFileURL(file).href : site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (offline) {
    await page.getByTestId('singlefile-shell').waitFor();
    assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), MODEL);
  } else {
    await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
  }
  const run = { page, context, canvasId, offline, variant, preset: scenario.preset, mode: scenario.mode };
  await selectPreset(run);
  return run;
}
async function editScalar(run, edit) {
  const trigger = run.page.getByTestId('direct-scalar-' + edit.group);
  await trigger.waitFor({ state: 'visible' });
  const before = await readFrame(run.page, run.canvasId);
  const input = run.page.getByTestId('direct-scalar-value-' + edit.key);
  await trigger.click();
  await input.waitFor({ state: 'visible' });
  await input.fill(String(edit.invalid));
  assert.equal(await input.evaluate(el => el.validity.valid), false,
    run.preset + '/' + edit.key + ' rejects the out-of-range attempted edit');
  const still = await readFrame(run.page, run.canvasId);
  assertNear(still[edit.key], before[edit.key], run.preset + '/' + edit.key + ' invalid edit leaves physical model unchanged', 1e-12);
  assert.equal(still.t, 0, run.preset + '/' + edit.key + ' invalid edit cannot advance/reset simulation state');
  await input.fill(String(edit.value));
  await capture(run, run.variant + '-' + run.preset + '-' + edit.key + '-editor.png');
  await input.press('Enter');
  await run.page.waitForFunction(({ id, key, value }) => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
    return frame && frame.t === 0 && Math.abs(Number(frame[key]) - value) < 1e-9;
  }, { id: run.canvasId, key: edit.key, value: edit.value });
  return { group: edit.group, key: edit.key, rejected: edit.invalid, accepted: edit.value, stayedAtInitial: true };
}
function assertCommonInitial(frame, scenario) {
  assert.equal(frame.mode, scenario.mode, scenario.preset + ' is the selected discrete E01 mode');
  assert.equal(frame.t, 0, scenario.preset + ' initial-only controls start at t=0');
  if (scenario.mode === 'dipole-point-charges') {
    assertPointReadout(frame, scenario.preset + ' independent Coulomb readback');
    assertPointEnergy(frame, frame.totalEnergy, scenario.preset + ' initial normalized energy');
  } else if (scenario.mode === 'uniform-three-point') {
    assertPlaneReadout(frame, scenario.preset + ' independent three-point gradient');
    const expectedEnergy = 0.5 * (frame.vx ** 2 + frame.vy ** 2) + frame.testChargeRatio * frame.phi;
    assertNear(frame.totalEnergy, expectedEnergy, scenario.preset + ' initial K + q*phi', 2e-7);
  } else {
    const expectedVx = Math.sqrt(2 * Math.abs(frame.testChargeRatio) * frame.uAccelV);
    assertNear(frame.px, -1.4, scenario.preset + ' fixed tube entry x', 1e-12);
    assertNear(frame.py, 0, scenario.preset + ' fixed tube centerline y', 1e-12);
    assertNear(frame.vx, expectedVx, scenario.preset + ' U1 supplies the mass-normalized launch speed', 2e-8);
    assertNear(frame.vy, 0, scenario.preset + ' tube launch has no fabricated vertical speed', 1e-12);
    assert.equal(frame.terminal, 0, scenario.preset + ' begins before any wall event');
  }
}
async function traceAndCheck(run, initial) {
  const play = run.page.getByTestId(run.offline ? 'sf-play-pause' : 'btn-play-pause').first();
  await play.click();
  if (run.preset === 'deflection-plate-contact') {
    await run.page.waitForFunction(id => {
      const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
      return frame && frame.terminal === 1;
    }, run.canvasId, { timeout: 12000 });
  } else {
    await run.page.waitForFunction(id => {
      const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
      return frame && frame.t > 0.12;
    }, run.canvasId);
  }
  const actual = await readFrame(run.page, run.canvasId);
  assert.ok(actual.t > 0, run.preset + ' has a real advancing browser trajectory');
  if (run.mode === 'dipole-point-charges') {
    const p = actual;
    const expected = rk4Point(initial, initial, actual.t);
    for (const [key, index] of [['px', 0], ['py', 1], ['vx', 2], ['vy', 3]]) {
      assertNear(actual[key], expected[index], run.preset + ' independent fine-step Coulomb RK4 ' + key, 5e-5);
    }
    assertPointReadout(actual, run.preset + ' played Coulomb oracle');
    assertPointEnergy(actual, initial.totalEnergy, run.preset + ' played trajectory energy');
  } else if (run.mode === 'uniform-three-point') {
    const field = assertPlaneReadout(actual, run.preset + ' played plane-field oracle');
    const dt = actual.t;
    const expected = {
      px: initial.px + initial.vx * dt + 0.5 * initial.testChargeRatio * field.Ex * dt * dt,
      py: initial.py + initial.vy * dt + 0.5 * initial.testChargeRatio * field.Ey * dt * dt,
      vx: initial.vx + initial.testChargeRatio * field.Ex * dt,
      vy: initial.vy + initial.testChargeRatio * field.Ey * dt
    };
    for (const key of Object.keys(expected)) assertNear(actual[key], expected[key], run.preset + ' analytic uniform-field trace ' + key, 3e-6);
    const energy = 0.5 * (actual.vx ** 2 + actual.vy ** 2) + actual.testChargeRatio * actual.phi;
    assertNear(actual.totalEnergy, energy, run.preset + ' played K + q*phi', 2e-7);
    assertNear(actual.totalEnergy, initial.totalEnergy, run.preset + ' conservative plane energy', 3e-5);
  } else {
    const expected = expectedTube(initial, actual, actual.t);
    for (const key of ['px', 'py', 'vx', 'vy', 'tubeWork']) {
      assertNear(actual[key], expected[key], run.preset + ' exact piecewise plate trace ' + key, 4e-6);
    }
    assert.equal(actual.tubePhase, expected.tubePhase, run.preset + ' piecewise apparatus state');
    assert.equal(actual.terminal, expected.terminal, run.preset + ' exact wall terminal flag');
    if (run.preset === 'deflection-plate-contact') {
      assertNear(actual.t, expected.contactTime, run.preset + ' first contact time', 2e-7);
      assertNear(actual.py, 1, run.preset + ' contact is at the upper physical plate', 1e-12);
      assert.ok(actual.yExit === undefined, run.preset + ' terminal contact must not invent an exit ordinate');
    }
    if (run.preset === 'deflection-neutral') {
      assertNear(actual.px, -1.4, run.preset + ' neutral particle remains at the entry point', 1e-12);
      assertNear(actual.py, 0, run.preset + ' neutral particle remains on the centerline', 1e-12);
    }
    assert.ok(Number.isFinite(actual.energyResidual) && actual.energyResidual < 1e-7,
      run.preset + ' work-energy residual remains finite and bounded');
  }
  const hidden = {};
  for (const group of run.scenario.groups) {
    const trigger = run.page.getByTestId('direct-scalar-' + group);
    hidden[group] = !(await trigger.isVisible());
    assert.equal(hidden[group], true, run.preset + '/' + group + ' initial-condition editor is hidden while the clock is noninitial');
  }
  await capture(run, run.variant + '-' + run.preset + '-played.png');
  return { initial, actual, gating: { hiddenWhilePlaying: hidden, restoredAfterReset: true } };
}
async function resetAndVerify(run) {
  if (run.offline) await run.page.getByRole('button', { name: '复位', exact: true }).click();
  else await run.page.getByTestId('btn-reset').first().click();
  await run.page.waitForFunction(id => {
    const frame = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.dataset.electroRendered || 'null');
    return frame && frame.t === 0;
  }, run.canvasId);
  const visible = {};
  for (const group of run.scenario.groups) {
    const trigger = run.page.getByTestId('direct-scalar-' + group);
    visible[group] = await trigger.isVisible();
    assert.equal(visible[group], true, run.preset + '/' + group + ' editor returns at t=0 after reset');
  }
  return visible;
}
async function runCase(browser, site, variant, scenario, file) {
  const run = await openVariant(browser, site, variant, scenario, file);
  run.scenario = scenario;
  try {
    let initial = await readFrame(run.page, run.canvasId);
    assertCommonInitial(initial, scenario);
    const groupsAtT0 = await assertGroupAnchors(run, scenario);
    const geometry = scenario.geometry ? await dragGeometry(run, scenario.geometry) : null;
    if (geometry) {
      if (scenario.geometry.key === 'x1') {
        assert.equal((await readFrame(run.page, run.canvasId)).q1MicroC, initial.q1MicroC,
          scenario.preset + ' geometry position does not mutate source charge magnitude');
      }
      await capture(run, variant + '-' + scenario.preset + '-geometry.png');
      await selectPreset(run);
      initial = await readFrame(run.page, run.canvasId);
      assertCommonInitial(initial, scenario);
    }
    if (scenario.preset === 'equal-same-sign-charges') assertEqualChargeSymmetry(initial, scenario.preset + ' independent symmetry');
    if (scenario.preset === 'uniform-equal-potential') {
      assertNear(initial.Ex, 0, scenario.preset + ' equal potentials produce zero x field', 1e-12);
      assertNear(initial.Ey, 0, scenario.preset + ' equal potentials produce zero y field', 1e-12);
      assertNear(initial.eMag, 0, scenario.preset + ' equal potentials have zero field magnitude', 1e-12);
    }
    if(scenario.preset==='dipole-opposite-charges'){assertNear(initial.testChargeRatio,.4,'initial positive η');assertNear(initial.q1MicroC,-initial.q2MicroC,'opposite charges');}
    const beforeEdit=initial;
    const rejectedAccepted = [];
    for (const edit of scenario.edits) rejectedAccepted.push(await editScalar(run, edit));
    initial = await readFrame(run.page, run.canvasId);
    assertCommonInitial(initial, scenario);
    if (scenario.preset === 'equal-same-sign-charges') {
      assertEqualChargeSymmetry(initial, scenario.preset + ' post-input Coulomb symmetry');
      const field = assertPointReadout(initial, scenario.preset + ' post-input source field');
      const signedForce = { x: initial.testChargeRatio * field.Ex, y: initial.testChargeRatio * field.Ey };
      assert.ok(Number.isFinite(signedForce.x) && Number.isFinite(signedForce.y), 'input eta yields independently computable signed force');
    }
    if(scenario.preset==='dipole-opposite-charges'){
      assertNear(initial.testChargeRatio,-.4,'opposite signed η after edit');
      for(const f of ['Ex','Ey'])assertNear(initial.testChargeRatio*initial[f],-beforeEdit.testChargeRatio*beforeEdit[f],'signed force '+f);
    }
    const groups = scenario.groups;
    const trace = await traceAndCheck(run, initial);
    const resetVisibility = await resetAndVerify(run);
    const finalFrame = trace.actual;
    report.rows.push({
      variant, preset: scenario.preset, mode: scenario.mode,
      inputClassifications: report.scope.classification,
      visibleSemanticScalarAnchorsAtT0: groupsAtT0,
      directGeometry: geometry,
      scalarEdits: rejectedAccepted,
      invalidEditsLeftModelUntouched: true,
      physicalOracle: scenario.mode === 'dipole-point-charges' ? 'independent softened Coulomb sum plus fine-step RK4 and mirror-symmetry checks'
        : scenario.mode === 'uniform-three-point' ? 'independent non-collinear three-potential gradient plus exact constant-acceleration trace'
        : 'independent ideal plate field, U1 launch speed, signed q/m acceleration, exact entry/contact/exit kinematics and work-energy',
      actualTrace: { t: finalFrame.t, px: finalFrame.px, py: finalFrame.py, vx: finalFrame.vx, vy: finalFrame.vy, terminal: finalFrame.terminal },
      gating: { hiddenWhilePlaying: trace.gating.hiddenWhilePlaying, restoredAfterReset: resetVisibility },
      outputFieldsRemainObservations: ['phi', 'Ex', 'Ey', 'eMag', 'totalEnergy', 'energyResidual', 'tubePhase', 'terminal', 'yExit'],
      screenshotCount: report.images.filter(x => x.filename.startsWith(variant + '-' + scenario.preset)).length,
      status: 'SCOPED_PASS_PENDING_ROOT_RUN'
    });
    return { preset: scenario.preset, variant, initial, final: finalFrame };
  } finally {
    await run.context.close();
  }
}
function compareParity(web, file, preset) {
  for (const key of ['mode', 'testChargeRatio', 'phiA', 'phiB', 'phiC', 'uAccelV', 'uDeflectV', 'px', 'py', 'vx', 'vy', 'phi', 'Ex', 'Ey', 'eMag']) {
    if (typeof web[key] === 'number' && typeof file[key] === 'number') assertNear(web[key], file[key], preset + ' file/web t=0 parity ' + key, 2e-8);
    else if (web[key] !== undefined || file[key] !== undefined) assert.equal(web[key], file[key], preset + ' file/web t=0 parity ' + key);
  }
}
async function buildSinglefile(scenario, filename) {
  const output = path.join(SINGLEFILES, filename);
  fs.copyFileSync(path.resolve('inputs/a01-e01-field-file/'+scenario.preset+'.html'),output);
  const bytes = fs.readFileSync(output);
  return { file: path.relative(ROOT, output), bytes: bytes.length, sha256: hash(bytes) };
}
async function main() {
  let site = null, browser = null;
  try {
    fs.mkdirSync(OUT, { recursive: true });
    if(ACTIVE_VARIANTS.includes('web'))assert.ok(fs.existsSync(path.join(ROOT, 'apps/web/dist/index.html')),
      'apps/web/dist/index.html is required in web mode');
    fs.mkdirSync(SINGLEFILES, { recursive: true });
    const files = new Map();
    for (const scenario of ACTIVE_CASES) {
      const product = await buildSinglefile(scenario, 'e01-' + scenario.preset + '.html');
      report.products[scenario.preset] = product;
      files.set(scenario.preset, path.join(ROOT, product.file));
    }
    if(ACTIVE_VARIANTS.includes('web'))site = await startDistServer();
    browser = await launchBrowser();
    for (const scenario of ACTIVE_CASES) {
      const pair = {};
      for (const variant of ACTIVE_VARIANTS) {
        try {
          pair[variant] = await runCase(browser, site, variant, scenario,
            variant === 'web' ? null : files.get(scenario.preset));
        } catch (error) {
          const failure = {
            variant, preset: scenario.preset, mode: scenario.mode, status: 'HOLD',
            message: String(error.message || error),
            stack: String(error.stack || error),
            diagnostics: error.e01Diagnostics || null
          };
          report.caseFailures.push(failure);
          report.rows.push({
            variant, preset: scenario.preset, mode: scenario.mode,
            status: 'HOLD', failedAt: error.e01Diagnostics?.phase || 'case',
            failure: failure.message,
            actualObservedGeometry: failure.diagnostics?.inferredGeometry || null
          });
          console.error('E01 case HOLD; continuing remaining stock cases: ' +
            variant + '/' + scenario.preset + ': ' + failure.message);
        }
      }
      if (pair.web && pair.file) {
        try {
          compareParity(pair.web.initial, pair.file.initial, scenario.preset);
          report.parity[scenario.preset] = {
            t0InputsAndReadoutsMatch: true,
            liveTraceIndependentlyVerifiedIn: ['web', 'file'],
            parityScope: 'same named stock preset and initial edited input state; trace correctness is checked independently per host, not asserted at identical wall-clock frame'
          };
        } catch (error) {
          const failure = { preset: scenario.preset, status: 'HOLD', message: String(error.message || error), stack: String(error.stack || error) };
          report.parityFailures.push(failure);
          console.error('E01 file/web parity HOLD; continuing remaining stock cases: ' + failure.message);
        }
      } else if (FOCUSED_OFFLINE_REPLAY) {
        report.parity[scenario.preset] = {
          t0InputsAndReadoutsMatch: false, status: 'NOT_RUN',
          reason: 'focused replay intentionally exercised only the standalone file host; R77 web evidence is reused and no new same-run parity claim is made',
          reusedWebRunId: 48032521524
        };
      } else {
        report.parity[scenario.preset] = {
          t0InputsAndReadoutsMatch: false, status: 'NOT_RUN',
          reason: 'both host-specific cases did not produce verified initial results'
        };
      }
    }
    const globalFailures = [];
    if (report.pageErrors.length) globalFailures.push({ check: 'pageErrors', values: report.pageErrors });
    if (report.externalRequests.length) globalFailures.push({ check: 'externalRequests', values: report.externalRequests });
    if (report.failedResponses.length) globalFailures.push({ check: 'failedResponses', values: report.failedResponses });
    report.globalChecks = {
      noPageErrors: report.pageErrors.length === 0,
      noUnexpectedExternalRequests: report.externalRequests.length === 0,
      noFailedResponses: report.failedResponses.length === 0
    };
    report.globalFailures = globalFailures;
    if (report.caseFailures.length || report.parityFailures.length || globalFailures.length) {
      report.status = 'FAIL';
      report.errors = {
        caseFailures: report.caseFailures.length,
        parityFailures: report.parityFailures.length,
        globalFailures: globalFailures.length
      };
      process.exitCode = 1;
    } else report.status = FOCUSED_OFFLINE_REPLAY ? 'FOCUSED_REPLAY_PASS' : 'PASS';
  } catch (error) {
    report.status = 'FAIL';
    report.error = String(error.stack || error);
    throw error;
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    if (browser) await browser.close();
    if (site) await new Promise(resolve => site.server.close(resolve));
  }
}
main().catch(error => {
  if (report.status === 'RUNNING') report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  console.error(error);
  process.exitCode = 1;
});
