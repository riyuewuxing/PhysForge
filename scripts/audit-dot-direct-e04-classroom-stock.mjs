import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const runMode = process.argv[2] || 'both';
const caseFilter = process.argv[3] || 'all';
if (!['web', 'offline', 'both'].includes(runMode)) {
  throw new Error('Usage: node scripts/audit-dot-direct-e04-classroom-stock.mjs [web|offline|both] [all|capacitor-only]');
}
if (!['all', 'capacitor-only'].includes(caseFilter)) {
  throw new Error('The optional preset filter must be all or capacitor-only');
}

const MODEL = 'em-induction-double-rod';
const BASE_SHA = '208e529af5b60e175a873f0fc2006c8d8c86cec4';
const OUT = process.env.PF_E04_STOCK_AUDIT_OUT || 'artifacts/dot-direct-e04-stock-audit';
const VIEWPORT = { width: 1440, height: 900 };
const CANVAS = offline => offline ? 'sf-canvas' : 'simulation-canvas';
const PARAM = (offline, key) => (offline ? 'sf-param-' : 'param-slider-') + key;
const PLAY = offline => offline ? 'sf-play-pause' : 'btn-play-pause';

const cases = [
  {
    preset: 'single-rod-capacitor',
    load: 'capacitor',
    targetTime: 0.70,
    edit: { mass1: 1.5, capacitance: 0.30, railWidth: 1.2 },
    invalid: { mass1: 6, capacitance: 0.02 }
  },
  {
    preset: 'single-rod-battery-drive',
    load: 'battery',
    targetTime: 3.80,
    edit: { mass1: 3.0, batteryEmf: 8.0, railWidth: 1.2 },
    invalid: { mass1: 6, batteryEmf: 13 }
  }
];
const selectedCases = caseFilter === 'capacitor-only'
  ? cases.filter(c => c.preset === 'single-rod-capacitor')
  : cases;

const report = {
  task: 'E04 classroom single-rod presets; scoped evidence only (not full A–G qualification)',
  model: MODEL,
  pinnedSource: BASE_SHA,
  candidateSource: process.env.GITHUB_SHA || null,
  startedAt: new Date().toISOString(),
  presetFilter: caseFilter,
  presets: selectedCases.map(c => c.preset),
  rows: [],
  images: [],
  errors: [],
  crossHostComparisons: [],
  priorRunEvidence: { runId: 48035950932, artifactId: 16156581543, artifactZipSha256: '064abe4278ad7e5e62b6a2f20e045196bc8acdf2aac1a00d914f8ac5a8156f7f' },
  priorNumericDiagnosticEvidence: { runId: 48038400610, artifactId: 16158175597, artifactZipSha256: '774f68ec3bc08ee001071836231cff42e257ea7fcc995d77c4d091080d5ba2ab', purpose: 'R97 actual rendered samples used to correct this audit oracle and integration endpoint; no product engine changes.' },
  priorQuadratureDiagnosticEvidence: { runId: 48039472395, artifactId: 16157063194, purpose: 'R99 actual traces: battery passed on both hosts; capacitor pointwise current/velocity/KVL passed, but sampled Joule quadrature exceeded the unchanged 0.06 J limit with sparse early samples.' },
  diagnosticContract: 'Each attempted host/preset emits a row before assertions. On HOLD, preserve actual wall-clock and simulation timestamps, native input readbacks, expected/actual sampled states, independent integrals, and first failed expected-vs-actual gate. No oracle or tolerance is relaxed.',
  samplingContract: 'Transient physics samples are only distinct actual simulation states read from the rendered canvas dataset on each requestAnimationFrame callback, plus the actual pre-play and paused terminal readbacks. No synthetic/interpolated points are used. For the 0.1394 s capacitor time constant, the existing Joule quadrature gate needs actual state gaps no larger than 20 ms (50 Hz); slower sampling must HOLD or use a separate real native step capture, never synthetic points. A capacitor-only filter is available for scoped replay.',
  limitations: [
    'This audit covers only single-rod capacitor and battery-drive classroom presets; it is not full model acceptance.',
    'Standalone file-origin E04 does not expose the native canvas handle path. The file run records that unavailable gesture and verifies the equivalent physical rail-width change through the actual inspector range control.',
    'Hardware, touch-device, projector, and all other presets are outside this script.'
  ]
};

const close = (a, b, absTol, relTol = 0) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= absTol + relTol * Math.abs(b);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const finite = (v, label) => {
  assert.ok(Number.isFinite(v), label + ' must be finite; got ' + String(v));
  return v;
};
const readState = async (page, offline) =>
  page.getByTestId(CANVAS(offline)).evaluate(el => JSON.parse(el.dataset.inductionRendered || 'null'));

function recordActualSample(row, state, source) {
  const captured = new Date();
  const item = {
    source,
    capturedAt: captured.toISOString(),
    wallClockUnixMs: captured.getTime(),
    simulationTimeSeconds: Number.isFinite(state?.t) ? state.t : null,
    actual: {
      x1Meters: Number.isFinite(state?.x1) ? state.x1 : null,
      velocity1MPerS: Number.isFinite(state?.v1) ? state.v1 : null,
      currentA: Number.isFinite(state?.current) ? state.current : null,
      railWidthM: Number.isFinite(state?.railWidth) ? state.railWidth : null,
      magneticBT: Number.isFinite(state?.magneticB) ? state.magneticB : null
    }
  };
  row.actualSamples.push(item);
  row.lastActualSample = item;
  return item;
}

function recordFailure(row, error, phase) {
  row.status = 'HOLD';
  row.failedAt = new Date().toISOString();
  const first = row.physicsDiagnostic?.firstFailedAssertion ||
    row.energyReadoutDiagnostics?.firstFailedAssertion ||
    row.firstFailureCandidate || null;
  row.failure = {
    phase: phase || row.currentPhase || null,
    message: String(error?.message || error),
    stack: String(error?.stack || ''),
    firstFailedExpectedActual: first,
    actualParameters: row.inputs || row.parameterReadbacks || null,
    simulationTimestampsSeconds: (row.actualSamples || []).map(s => s.simulationTimeSeconds),
    wallClockTimestamps: (row.actualSamples || []).map(s => ({ capturedAt:s.capturedAt, wallClockUnixMs:s.wallClockUnixMs })),
    actualSampleCount: (row.actualSamples || []).length,
    actualFinalRendered: row.finalRendered || row.lastActualSample || null,
    nativeFrameSampling: row.nativeFrameSampling || null,
    independentIntegrals: row.physicsDiagnostic?.integrals || null,
    energyClosure: row.physicsDiagnostic?.energyClosure || null
  };
}

const FRAME_TRACE_KEY = '__PF_E04_NATIVE_FRAME_TRACE__';

async function startNativeFrameSampling(page, offline) {
  const armed = await page.evaluate(async ({ testId, traceKey }) => {
    const canvas = document.querySelector('[data-testid="' + testId + '"]');
    if (!canvas) throw new Error('Cannot start native frame sampling; rendered canvas is missing: ' + testId);
    const trace = {
      active: true,
      startedAt: new Date().toISOString(),
      startedWallClockUnixMs: Date.now(),
      frameCallbackCount: 0,
      samples: [],
      lastSimulationTimeSeconds: null
    };
    window[traceKey] = trace;
    const tick = () => {
      if (!trace.active) return;
      trace.frameCallbackCount += 1;
      let state = null;
      try { state = JSON.parse(canvas.dataset.inductionRendered || 'null'); }
      catch (error) { trace.parseErrors = (trace.parseErrors || []).concat(String(error)); }
      if (state && Number.isFinite(state.t) &&
          (trace.lastSimulationTimeSeconds === null || state.t > trace.lastSimulationTimeSeconds + 1e-9)) {
        const now = new Date();
        trace.samples.push({
          source: 'requestAnimationFrame snapshot of actual rendered canvas dataset',
          capturedAt: now.toISOString(),
          wallClockUnixMs: now.getTime(),
          frameCallbackTimeMs: performance.now(),
          simulationTimeSeconds: state.t,
          actual: {
            x1Meters: Number.isFinite(state.x1) ? state.x1 : null,
            velocity1MPerS: Number.isFinite(state.v1) ? state.v1 : null,
            currentA: Number.isFinite(state.current) ? state.current : null,
            railWidthM: Number.isFinite(state.railWidth) ? state.railWidth : null,
            magneticBT: Number.isFinite(state.magneticB) ? state.magneticB : null
          }
        });
        trace.lastSimulationTimeSeconds = state.t;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await new Promise(resolve => requestAnimationFrame(() => resolve(true)));
    return {
      armed: true,
      canvasTestId: testId,
      firstActualSimulationTimeSeconds: trace.samples[0]?.simulationTimeSeconds ?? null,
      firstFrameCapturedAt: trace.samples[0]?.capturedAt ?? null,
      frameCallbackCountAtArm: trace.frameCallbackCount
    };
  }, { testId: CANVAS(offline), traceKey: FRAME_TRACE_KEY });
  assert.ok(armed.armed && armed.frameCallbackCountAtArm >= 1,
    'native requestAnimationFrame sampler must be armed before Play');
  return armed;
}

async function stopNativeFrameSampling(page) {
  return page.evaluate(traceKey => {
    const trace = window[traceKey];
    if (!trace) throw new Error('Native frame sampler disappeared before Pause');
    trace.active = false;
    const stopped = new Date();
    return {
      startedAt: trace.startedAt,
      startedWallClockUnixMs: trace.startedWallClockUnixMs,
      stoppedAt: stopped.toISOString(),
      stoppedWallClockUnixMs: stopped.getTime(),
      frameCallbackCount: trace.frameCallbackCount,
      parseErrors: trace.parseErrors || [],
      samples: trace.samples
    };
  }, FRAME_TRACE_KEY);
}

function summarizeNativeFrameSampling(frameTrace, offline) {
  const frameGaps = frameTrace.samples.slice(1).map((sample, i) =>
    sample.simulationTimeSeconds - frameTrace.samples[i].simulationTimeSeconds);
  const frameWallGaps = frameTrace.samples.slice(1).map((sample, i) =>
    sample.wallClockUnixMs - frameTrace.samples[i].wallClockUnixMs);
  return {
    method: 'requestAnimationFrame snapshot of existing rendered canvas data; distinct actual simulation timestamps only',
    canvasTestId: CANVAS(offline),
    startedAt: frameTrace.startedAt,
    startedWallClockUnixMs: frameTrace.startedWallClockUnixMs,
    stoppedAt: frameTrace.stoppedAt,
    stoppedWallClockUnixMs: frameTrace.stoppedWallClockUnixMs,
    frameCallbackCount: frameTrace.frameCallbackCount,
    distinctActualStateCount: frameTrace.samples.length,
    maxDistinctStateGapSeconds: frameGaps.length ? Math.max(...frameGaps) : null,
    maxWallClockSampleGapMs: frameWallGaps.length ? Math.max(...frameWallGaps) : null,
    parseErrors: frameTrace.parseErrors,
    samples: frameTrace.samples
  };
}

function mapNativeFrameSamples(frameTrace, initialTime, finalTime) {
  return frameTrace.samples
    .filter(sample => sample.simulationTimeSeconds > initialTime + 1e-9 &&
      sample.simulationTimeSeconds <= finalTime + 1e-9)
    .map(sample => ({
      t: sample.simulationTimeSeconds,
      current: sample.actual.currentA,
      v1: sample.actual.velocity1MPerS,
      x1: sample.actual.x1Meters
    }));
}

async function screenshot(page, host, preset, tag) {
  const file = path.join(OUT, 'images', host + '-' + preset + '-' + tag + '.png');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const bytes = await page.screenshot({ path: file });
  report.images.push({
    host,
    preset,
    tag,
    file,
    sha256: createHash('sha256').update(bytes).digest('hex')
  });
}

function parseImageNumber(text) {
  const match = String(text).match(/-?\d+(?:\.\d+)?/);
  assert.ok(match, 'Expected a rendered numeric energy value, got: ' + text);
  return Number(match[0]);
}

async function readParam(page, offline, key) {
  const field = page.getByTestId(PARAM(offline, key));
  await field.waitFor({ state: 'attached' });
  return Number(await field.inputValue());
}

async function editDirectScalar(page, offline, group, key, invalid, valid) {
  const trigger = page.getByTestId('direct-scalar-' + group);
  await trigger.waitFor({ state: 'visible' });
  const box = await trigger.boundingBox();
  assert.ok(box && box.width >= 24 && box.height >= 28, group + ' scalar group must be visibly reachable');
  await trigger.click();

  const field = page.getByTestId('direct-scalar-value-' + key);
  await field.waitFor({ state: 'visible' });
  await field.fill(String(invalid));
  const invalidRange = await field.evaluate(el => ({
    underflow: el.validity.rangeUnderflow,
    overflow: el.validity.rangeOverflow,
    valid: el.validity.valid,
    min: el.min,
    max: el.max
  }));
  assert.ok(invalidRange.underflow || invalidRange.overflow,
    key + ' must reject an out-of-range direct edit: ' + JSON.stringify(invalidRange));

  await field.fill(String(valid));
  assert.equal(await field.evaluate(el => el.validity.valid), true, key + ' valid direct edit must satisfy HTML constraints');
  await field.locator('xpath=..').getByRole('button', { name: '应用' }).click();
  await page.waitForFunction(({ id, value }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Number(input.value) === value;
  }, { id: PARAM(offline, key), value: valid });
  assert.equal(await readParam(page, offline, key), valid, key + ' inspector must reflect the direct object-local edit');
}

async function setRailWidthByNativeRange(page, key, value) {
  const field = page.getByTestId(key);
  const from = Number(await field.inputValue());
  const diff = value - from;
  const step = 0.1;
  const count = Math.round(Math.abs(diff) / step);
  assert.ok(Math.abs(Math.abs(diff) - count * step) < 1e-7,
    'rail-width fallback must lie on the actual range step');
  await field.focus();
  for (let i = 0; i < count; i++) await field.press(diff > 0 ? 'ArrowRight' : 'ArrowLeft');
  await page.waitForFunction(({ id, expected }) => {
    const input = document.querySelector('[data-testid="' + id + '"]');
    return input && Math.abs(Number(input.value) - expected) < 1e-7;
  }, { id: key, expected: value });
  assert.equal(Number(await field.inputValue()), value, 'native inspector range must apply the physical rail-width value');
}

async function dragWebRodWidth(page, expectedWidth) {
  const canvas = page.getByTestId(CANVAS(false));
  const canvasBox = await canvas.boundingBox();
  assert.ok(canvasBox && canvasBox.width > 0 && canvasBox.height > 0, 'web stage canvas must be visible');
  const view = JSON.parse(await canvas.getAttribute('data-induction-view') || 'null');
  assert.ok(view && [view.width, view.height, view.scale, view.offsetX, view.offsetY].every(Number.isFinite),
    'web induction viewport must provide the actual canvas transform');
  const initial = await readState(page, false);
  assert.equal(initial.rodMode, 'single', 'only the actual single-rod stock lesson is in scope');
  assert.equal(initial.t, 0, 'rod-width drag is initial-state only');
  assert.ok(close(initial.railWidth, 1.0, 1e-7), 'stock rod starts at L=1.0 m');

  // The actual endpoint is the rod-1 radius grip from getControlHandles:
  // x=rodDisplayX(1,1)=-0.2 m; y=L/2=+0.5 m.
  const ppm = Math.max(1e-6, Math.min(view.width, view.height) * 0.24 * view.scale);
  const originX = view.width * 0.45 + view.offsetX;
  const originY = view.height * 0.5 + view.offsetY;
  const worldX = initial.x1 - 1.2 - Math.max(0, initial.x1 - 1.6);
  const toClient = (x, y) => ({
    x: canvasBox.x + (originX + x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (originY - y * ppm) * canvasBox.height / view.height
  });
  const start = toClient(worldX, initial.railWidth / 2);
  const end = toClient(worldX, expectedWidth / 2);
  await page.mouse.move(start.x, start.y);
  await sleep(120);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(({ id, expected }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const d = JSON.parse(canvas?.dataset.inductionRendered || 'null');
    const field = document.querySelector('[data-testid="param-slider-railWidth"]');
    return d && d.t === 0 && Math.abs(d.railWidth - expected) < 1e-7 &&
      field && Math.abs(Number(field.value) - expected) < 1e-7;
  }, { id: CANVAS(false), expected: expectedWidth }, { timeout: 5000 });
  const after = await readState(page, false);
  assert.equal(after.t, 0, 'geometry gesture must not rewrite or advance the simulation history');
  assert.ok(close(after.railWidth, expectedWidth, 1e-7), 'actual painted rod geometry must follow the pointer grip');
  return {
    gesture: 'native pointer drag on the painted rod-1 endpoint',
    worldStart: { x: worldX, y: 0.5 },
    worldEnd: { x: worldX, y: expectedWidth / 2 },
    renderedRailWidth: after.railWidth,
    initialOnly: after.t === 0
  };
}

function inputsFrom(read) {
  return {
    // Preserve the actual stock load discriminator: capacitor and battery use different analytic states and energy terms.
    load: read.load,
    magneticB: read.magneticB,
    railWidth: read.railWidth,
    mass1: read.mass1,
    resistorR: read.resistorR,
    rodResistance1: read.rodResistance1,
    v1Initial: read.v1Initial,
    externalForce: read.externalForce,
    frictionMu: read.frictionMu,
    inclineDeg: read.inclineDeg,
    ...(read.load === 'capacitor' ? { capacitance: read.capacitance } : { batteryEmf: read.batteryEmf })
  };
}

function capacitorOracle(p, t) {
  const b = p.magneticB * p.railWidth;
  const R = p.resistorR + p.rodResistance1;
  const m = p.mass1;
  const C = p.capacitance;
  const v0 = p.v1Initial;
  const tau = m * C * R / (m + b * b * C);
  const i0 = b * v0 / R;
  const e = Math.exp(-t / tau);
  const q = i0 * tau * (1 - e);
  const v = v0 - b * q / m;
  const x = 1 + v0 * t - (b / m) * i0 * tau * (t - tau * (1 - e));
  const kinetic = 0.5 * m * v * v;
  const capacitor = q * q / (2 * C);
  const joule = 0.5 * i0 * i0 * R * tau * (1 - Math.exp(-2 * t / tau));
  return { b, R, tau, i0, q, v, x, current: i0 * e, kinetic, capacitor, joule };
}

function batteryOracle(p, t) {
  const b = p.magneticB * p.railWidth;
  const R = p.resistorR + p.rodResistance1;
  const m = p.mass1;
  const E = p.batteryEmf;
  const tau = m * R / (b * b);
  const vInf = E / b;
  const e = Math.exp(-t / tau);
  const v = vInf * (1 - e);
  const current = E / R * e;
  const x = 1 + vInf * (t - tau * (1 - e));
  const kinetic = 0.5 * m * v * v;
  const sourceWork = E * (E / R) * tau * (1 - e);
  const joule = (E * E / R) * tau / 2 * (1 - Math.exp(-2 * t / tau));
  return { b, R, tau, vInf, v, current, x, kinetic, sourceWork, joule };
}

function integrateSamples(samples, R, E = 0) {
  let joule = 0;
  let work = 0;
  let charge = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const dt = b.t - a.t;
    if (!(dt > 0)) continue;
    joule += 0.5 * (a.current * a.current + b.current * b.current) * R * dt;
    work += 0.5 * E * (a.current + b.current) * dt;
    charge += 0.5 * (a.current + b.current) * dt;
  }
  return { joule, work, charge };
}

function validateSeries(row, p, samples, final) {
  const gaps = [];
  let maxCurrentErr = 0, maxSpeedErr = 0, maxPositionErr = 0, maxKvlErr = 0;
  const checked = samples.filter((_, i) => i === 0 || i === samples.length - 1 || i % Math.max(1, Math.floor(samples.length / 12)) === 0);
  for (const s of checked) {
    const oracle = p.load === 'capacitor' ? capacitorOracle(p, s.t) : batteryOracle(p, s.t);
    maxCurrentErr = Math.max(maxCurrentErr, Math.abs(s.current - oracle.current));
    maxSpeedErr = Math.max(maxSpeedErr, Math.abs(s.v1 - oracle.v));
    maxPositionErr = Math.max(maxPositionErr, Math.abs(s.x1 - oracle.x));
    if (p.load === 'capacitor') {
      const q = oracle.q;
      maxKvlErr = Math.max(maxKvlErr, Math.abs(oracle.b * s.v1 - s.current * oracle.R - q / p.capacitance));
    } else {
      maxKvlErr = Math.max(maxKvlErr, Math.abs(p.batteryEmf - s.current * oracle.R - oracle.b * s.v1));
    }
  }
  for (let i = 1; i < samples.length; i++) gaps.push(samples[i].t - samples[i - 1].t);
  const earlyWindowSeconds = Math.min(0.20, final.t);
  const earlyGaps = [];
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].t <= earlyWindowSeconds + 1e-9) earlyGaps.push(samples[i].t - samples[i - 1].t);
  }
  const maxEarlySampleGapSeconds = earlyGaps.length ? Math.max(...earlyGaps) : null;
  const maxSampleGapSeconds = gaps.length ? Math.max(...gaps) : null;
  const quadrature = integrateSamples(samples, p.resistorR + p.rodResistance1,
    p.load === 'battery' ? p.batteryEmf : 0);
  const endOracle = p.load === 'capacitor'
    ? capacitorOracle(p, final.t)
    : batteryOracle(p, final.t);
  const kineticActual = 0.5 * p.mass1 * final.v1 * final.v1;
  const initialKinetic = 0.5 * p.mass1 * p.v1Initial * p.v1Initial;
  const qFromKvl = p.load === 'capacitor'
    ? p.capacitance * (endOracle.b * final.v1 - final.current * endOracle.R)
    : null;
  const capacitorEnergyFromCurrentIntegral = p.load === 'capacitor'
    ? quadrature.charge * quadrature.charge / (2 * p.capacitance)
    : null;
  const capacitorEnergyFromKvl = p.load === 'capacitor'
    ? qFromKvl * qFromKvl / (2 * p.capacitance)
    : null;
  const energyResidual = p.load === 'capacitor'
    ? kineticActual + endOracle.capacitor + quadrature.joule - initialKinetic
    : kineticActual + quadrature.joule - quadrature.work;

  const checkedSamples = checked.map(s => {
    const expected = p.load === 'capacitor' ? capacitorOracle(p, s.t) : batteryOracle(p, s.t);
    const actual = { timeSeconds:s.t, currentA:s.current, velocityMPerS:s.v1, positionM:s.x1 };
    const predicted = {
      currentA:expected.current,
      velocityMPerS:expected.v,
      positionM:expected.x
    };
    const loopResidualV = p.load === 'capacitor'
      ? expected.b * s.v1 - s.current * expected.R - expected.q / p.capacitance
      : p.batteryEmf - s.current * expected.R - expected.b * s.v1;
    return {
      timeSeconds:s.t,
      actual,
      expected:predicted,
      residuals:{ currentA:s.current-expected.current, velocityMPerS:s.v1-expected.v,
        positionM:s.x1-expected.x, signedLoopEquationV:loopResidualV }
    };
  });
  const maxExpectedCurrent = checked.length
    ? Math.max(...checked.map(s => Math.abs((p.load === 'capacitor'
      ? capacitorOracle(p, s.t) : batteryOracle(p, s.t)).current)))
    : null;
  const currentTolerance = maxExpectedCurrent===null ? null : 0.04 + 0.025 * maxExpectedCurrent;
  const endActual = {
    timeSeconds:final.t,
    x1Meters:final.x1,
    velocityMPerS:final.v1,
    currentA:final.current,
    kineticEnergyJ:kineticActual
  };
  const energyClosure = p.load === 'capacitor'
    ? {
        model:'passive rod + capacitor + resistor; no source',
        initialKineticJ:initialKinetic,
        finalKineticJ:kineticActual,
        capacitorEnergyFromIndependentAnalyticQJ:endOracle.capacitor,
        capacitorEnergyFromSampledCurrentIntegralJ:capacitorEnergyFromCurrentIntegral,
        capacitorEnergyFromActualSignedKvlJ:capacitorEnergyFromKvl,
        qFromSampledCurrentIntegralC:quadrature.charge,
        qFromActualSignedKvlC:qFromKvl,
        qFromIndependentAnalyticTransientC:endOracle.q,
        jouleHeatFromSampledCurrentIntegralJ:quadrature.joule,
        sourceWorkJ:0,
        closureResidualUsingAnalyticCapacitorEnergyJ:energyResidual,
        closureResidualUsingSampledCurrentChargeJ:kineticActual+capacitorEnergyFromCurrentIntegral+quadrature.joule-initialKinetic,
        closureResidualUsingSignedKvlChargeJ:kineticActual+capacitorEnergyFromKvl+quadrature.joule-initialKinetic
      }
    : {
        model:'battery-driven rod + resistor; source work partitions to kinetic energy and Joule heat',
        initialKineticJ:initialKinetic,
        finalKineticJ:kineticActual,
        sourceWorkFromSampledEIdtJ:quadrature.work,
        jouleHeatFromSampledI2RdtJ:quadrature.joule,
        sourceWorkFromIndependentAnalyticTransientJ:endOracle.sourceWork,
        jouleHeatFromIndependentAnalyticTransientJ:endOracle.joule,
        closureResidualUsingSampledIntegralsJ:energyResidual,
        closureResidualUsingIndependentAnalyticIntegralsJ:kineticActual+endOracle.joule-endOracle.sourceWork
      };
  row.physicsDiagnostic = {
    preset:row.preset,
    parameters:p,
    sampleCount:samples.length,
    sampleTimesSeconds:samples.map(s=>s.t),
    samplingCadence:{ source:'actual rendered canvas dataset snapshots', earlyWindowSeconds, maxEarlySampleGapSeconds, maxSampleGapSeconds, maximumAllowedGapSeconds:0.020001 },
    actualSampleTrace:row.nativeFrameSampling?.samples || row.actualSamples,
    maxSampleGapSeconds:gaps.length?Math.max(...gaps):null,
    checkedSampleReadbacks:checkedSamples,
    maximumAbsoluteError:{currentA:maxCurrentErr,velocityMPerS:maxSpeedErr,positionM:maxPositionErr,signedKvlV:maxKvlErr},
    tolerances:{currentA:currentTolerance,velocityMPerS:0.015,positionM:0.025,signedKvlV:0.06,
      energyClosureJ:p.load==='capacitor'?0.06:0.18},
    finalActual:endActual,
    finalIndependentAnalytic:endOracle,
    integrals:{...quadrature,
      integrationMethod:'trapezoid over actual rendered samples; no interpolation or synthetic samples',
      sampleTimesSeconds:samples.map(s=>s.t)},
    energyClosure,
    firstFailedAssertion:null
  };
  const failGate=(name,pass,expected,actual,message)=>{
    const gate={name,expected,actual,passed:Boolean(pass)};
    row.physicsDiagnostic.gates ||= [];
    row.physicsDiagnostic.gates.push(gate);
    if(!pass&&!row.physicsDiagnostic.firstFailedAssertion)row.physicsDiagnostic.firstFailedAssertion=gate;
    assert.ok(pass,message);
  };

  const maxCurrentDetail=maxExpectedCurrent===null?null:{errorA:maxCurrentErr,toleranceA:currentTolerance};
  const invalidActualSample = samples.find(s => ![s.t,s.current,s.v1,s.x1].every(Number.isFinite)) || null;
  failGate('actual rendered time/current/velocity/position samples are finite',
    invalidActualSample === null,
    {everySampleHasFinite:['timeSeconds','currentA','velocityMPerS','positionM']},
    {invalidSample:invalidActualSample,sampleCount:samples.length},
    row.preset+' native rendered samples must contain finite actual state readbacks');
  failGate('native canvas frame trace contains no dataset parse errors',
    (row.nativeFrameSampling?.parseErrors || []).length === 0,
    {parseErrors:0},
    {parseErrors:row.nativeFrameSampling?.parseErrors || []},
    row.preset+' rendered canvas state must remain readable on each captured frame');
  failGate('actual rendered samples resolve the initial transient at at least 50 frames/s (20 ms maximum gap)',
    Number.isFinite(maxEarlySampleGapSeconds) && maxEarlySampleGapSeconds <= 0.020001,
    {maxEarlySampleGapSecondsAtMost:0.020001,earlyWindowSeconds},
    {maxEarlySampleGapSeconds,earlyWindowSeconds,sampleTimesSeconds:samples.filter(s=>s.t<=earlyWindowSeconds+1e-9).map(s=>s.t)},
    row.preset+' actual rendered states must sample the rapidly changing initial transient at native-frame cadence');
  failGate('actual rendered transient samples contain no gap beyond one 20 ms update',
    Number.isFinite(maxSampleGapSeconds) && maxSampleGapSeconds <= 0.020001,
    {maxSampleGapSecondsAtMost:0.020001},
    {maxSampleGapSeconds,sampleCount:samples.length},
    row.preset+' actual render samples must not skip more than one 20 ms interval');
  failGate('rendered current vs independent transient',
    samples.length>=12&&maxCurrentErr<=currentTolerance,
    {sampleCountAtLeast:12,absoluteErrorAtMostA:currentTolerance},
    {sampleCount:samples.length,maximumAbsoluteErrorA:maxCurrentErr},
    row.preset+' rendered current must match the independently derived transient');
  failGate('rendered velocity vs independent ODE solution',maxSpeedErr<=0.015,
    {absoluteErrorAtMostMPerS:0.015},{maximumAbsoluteErrorMPerS:maxSpeedErr},
    row.preset+' rendered velocity must match the independent ODE solution');
  failGate('rendered displacement vs independent velocity integral',maxPositionErr<=0.025,
    {absoluteErrorAtMostM:0.025},{maximumAbsoluteErrorM:maxPositionErr},
    row.preset+' rendered displacement must match the independent integral of velocity');
  failGate('signed Faraday/Kirchhoff loop equation',maxKvlErr<=0.06,
    {absoluteResidualAtMostV:0.06},{maximumAbsoluteResidualV:maxKvlErr},
    row.preset+' must preserve the signed Faraday/Kirchhoff loop equation');
  failGate('sampled electrical/mechanical energy closure',
    Math.abs(energyResidual)<=(p.load==='capacitor'?0.06:0.18),
    {absoluteResidualAtMostJ:p.load==='capacitor'?0.06:0.18},
    {residualJ:energyResidual,...energyClosure},
    row.preset+' sampled electrical work and mechanical/storage energy must close');

  if (p.load === 'capacitor') {
    const qIntegrated=quadrature.charge;
    const chargePass=close(qIntegrated,endOracle.q,0.025,0.02);
    failGate('sampled current integral vs capacitor charge',
      chargePass,{qC:endOracle.q,absToleranceC:0.025,relativeTolerance:0.02},
      {integratedChargeC:qIntegrated,integralDetails:quadrature},
      'measured current integral must agree with capacitor charge from the independent transient');
    failGate('passive motional emf charges in stock direction',final.current>0,
      {finalCurrentA:'> 0'},{finalCurrentA:final.current},
      'passive motional emf must charge the capacitor in the stock direction');
    failGate('Lenz back-reaction reduces initial speed',final.v1<p.v1Initial,
      {finalVelocityMPerS:'< '+p.v1Initial},{finalVelocityMPerS:final.v1},
      'the Lenz-law back-reaction must reduce the initial rod speed');
  } else {
    failGate('battery-drive current is positive',final.current>0,
      {finalCurrentA:'> 0'},{finalCurrentA:final.current},
      'battery-drive current must initially supply positive work');
    failGate('battery back-emf reduces current',final.current<p.batteryEmf/(p.resistorR+p.rodResistance1),
      {finalCurrentA:'< '+(p.batteryEmf/(p.resistorR+p.rodResistance1))},
      {finalCurrentA:final.current},
      'back-emf must reduce current below its zero-speed source value');
    failGate('driven rod approaches but does not overshoot terminal speed',
      final.v1>0&&final.v1<p.batteryEmf/endOracle.b,
      {velocityMPerS:'between 0 and '+(p.batteryEmf/endOracle.b)},
      {velocityMPerS:final.v1},
      'the driven rod must accelerate toward, without overshooting, the motional-emf terminal speed');
    failGate('battery source work and Joule dissipation are positive',
      quadrature.work>0&&quadrature.joule>0,
      {sourceWorkJ:'> 0',jouleHeatJ:'> 0'},
      {sourceWorkJ:quadrature.work,jouleHeatJ:quadrature.joule},
      'battery work and Joule dissipation must be positive in this powered case');
  }

  return {
    samples:samples.length,
    maxSampleGapSeconds:gaps.length?Math.max(...gaps):null,
    checkedSamples:checked.length,
    maximumAbsoluteError:row.physicsDiagnostic.maximumAbsoluteError,
    finalRendered:final,
    finalAnalytic:endOracle,
    sampledIntegrals:quadrature,
    energyClosureResidualJ:energyResidual,
    diagnostic:row.physicsDiagnostic
  };
}

async function readWebEnergyReadouts(page, p, final, physics, row) {
  const keys = p.load === 'capacitor'
    ? ['kineticEnergy', 'jouleHeat', 'capacitorEnergy']
    : ['kineticEnergy', 'jouleHeat', 'sourceWork'];
  const actual = {};
  for (const key of keys) {
    const field = page.getByTestId('e04-energy-' + key);
    await field.waitFor({ state: 'visible' });
    actual[key] = parseImageNumber(await field.innerText());
    row.webEnergyReadouts = { ...(row.webEnergyReadouts||{}), ...actual };
  }
  const kinetic = 0.5 * p.mass1 * final.v1 * final.v1;
  row.energyReadoutDiagnostics = { checks:[], firstFailedAssertion:null };
  const check=(name,actualValue,expectedValue,tolerance,message)=>{
    const passed=close(actualValue,expectedValue,tolerance);
    const item={name,actual:actualValue,expected:expectedValue,absoluteTolerance:tolerance,passed};
    row.energyReadoutDiagnostics.checks.push(item);
    if(!passed&&!row.energyReadoutDiagnostics.firstFailedAssertion)row.energyReadoutDiagnostics.firstFailedAssertion=item;
    assert.ok(passed,message);
  };
  check('rendered kinetic energy vs actual final state',
    actual.kineticEnergy,kinetic,0.0016,
    'web K readout must reflect the actual rendered state');
  check('rendered Joule heat vs independent I2R integration',
    actual.jouleHeat,physics.sampledIntegrals.joule,p.load==='capacitor'?0.035:0.08,
    'web Joule-heat readout must agree with independent integration of real I(t)^2 R samples');
  if (p.load === 'capacitor') {
    const qFromKvl = p.capacitance * (physics.finalAnalytic.b * final.v1 - final.current * physics.finalAnalytic.R);
    const capEnergy = qFromKvl * qFromKvl / (2 * p.capacitance);
    check('rendered capacitor energy vs charge recovered from signed KVL',
      actual.capacitorEnergy,capEnergy,0.003,
      'web capacitor-energy readout must match charge recovered from signed KVL');
  } else {
    check('rendered source work vs independent EI integration',
      actual.sourceWork,physics.sampledIntegrals.work,0.1,
      'web source-work readout must match independent integration of E I(t)');
  }
  return actual;
}
async function openCase(browser, site, offline, preset, fixturePath) {
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    locale: 'zh-CN',
    offline,
    serviceWorkers: 'block'
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  const pageErrors = [];
  const network = [];
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') pageErrors.push(m.text()); });
  page.on('request', r => {
    if (/^https?:/.test(r.url()) && (offline || !r.url().startsWith(site.origin + '/'))) {
      network.push(r.url());
    }
  });
  try {
    const url = offline
      ? pathToFileURL(path.resolve(fixturePath)).href
      : site.origin + '/PhysForge/?model=' + encodeURIComponent(MODEL);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    if (offline) await page.locator('[data-preset-id="' + preset + '"]').click();
    else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.waitForFunction(({ id, presetId }) => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const d = JSON.parse(canvas?.dataset.inductionRendered || 'null');
      return d && d.rodMode === 'single' && d.t === 0 && Number.isFinite(d.current) &&
        Number.isFinite(d.v1) && Number.isFinite(d.railWidth) &&
        (presetId === 'single-rod-capacitor' || presetId === 'single-rod-battery-drive');
    }, { id: CANVAS(offline), presetId: preset }, { timeout: 12000 });
    return { ctx, page, pageErrors, network };
  } catch (e) {
    await ctx.close();
    throw e;
  }
}

async function runCase(browser, site, offline, config) {
  const host = offline ? 'file' : 'web';
  const row = {
    host, model:MODEL, preset:config.preset, status:'RUNNING',
    startedAt:new Date().toISOString(), currentPhase:'fixture',
    checkpoints:[], actualSamples:[], webEnergyReadouts:null,
    pageErrors:null, externalNetworkRequests:null
  };
  report.rows.push(row);
  let ctx = null;
  let activePage = null;
  const checkpoint=(name, details={})=>{
    const now=new Date();
    row.currentPhase=name;
    row.checkpoints.push({name,capturedAt:now.toISOString(),wallClockUnixMs:now.getTime(),...details});
  };
  let phase='fixture';
  try {
    const fixture = path.join(OUT, 'fixtures', config.preset + '.html');
    if (offline) {
      fs.mkdirSync(path.dirname(fixture), { recursive: true });
      execFileSync(process.execPath, [
        path.resolve('apps/singlefile-exporter/export.mjs'),
        '--model', MODEL, '--preset', config.preset, '--out', fixture
      ], { stdio: 'inherit' });
    }
    phase='open-case';
    checkpoint(phase,{host,preset:config.preset});
    const opened = await openCase(browser, site, offline, config.preset, fixture);
    ctx=opened.ctx;
    const {page,pageErrors,network}=opened;
    activePage = page;
    phase='stock-state';
    const start = await readState(page, offline);
    row.stockRendered=start;
    checkpoint(phase,{rendered:start});
    assert.equal(start.rodMode, 'single');
    assert.equal(start.t, 0);
    assert.ok(close(start.railWidth, 1.0, 1e-7), 'stock preset must begin with its authored one-metre rod');

    phase='direct-input-edit';
    await editDirectScalar(page, offline, 'rod1-inputs', 'mass1', config.invalid.mass1, config.edit.mass1);
    checkpoint('mass-edit-applied',{key:'mass1',value:config.edit.mass1,invalidCandidate:config.invalid.mass1});
    const loadKey = config.load === 'capacitor' ? 'capacitance' : 'batteryEmf';
    await editDirectScalar(page, offline, 'single-load-input', loadKey,
      config.invalid[loadKey], config.edit[loadKey]);
    checkpoint('load-edit-applied',{key:loadKey,value:config.edit[loadKey],invalidCandidate:config.invalid[loadKey]});

    let geometry;
    if (offline) {
      geometry = {
        canvasHandle: 'NOT_RUN in this transient quadrature script; standalone native geometry is a separate gate',
        inspectorFallback: 'native keyboard interaction on the actual rail-width range input'
      };
      await setRailWidthByNativeRange(page, PARAM(true, 'railWidth'), config.edit.railWidth);
    } else {
      geometry = await dragWebRodWidth(page, config.edit.railWidth);
    }
    row.geometryInteraction=geometry;
    checkpoint('rod-geometry-applied',{geometry});

    const keys = [
      'magneticB', 'railWidth', 'mass1', 'resistorR', 'rodResistance1',
      'externalForce', 'frictionMu', 'inclineDeg', 'v1Initial'
    ];
    if (config.load === 'capacitor') keys.push('capacitance');
    else keys.push('batteryEmf');
    const read = {};
    for (const key of keys) read[key] = await readParam(page, offline, key);
    read.load = config.load;
    row.parameterReadbacks=read;

    assert.equal(read.mass1, config.edit.mass1);
    assert.equal(read.railWidth, config.edit.railWidth);
    assert.equal(read[loadKey], config.edit[loadKey]);
    assert.equal(read.externalForce, 0);
    assert.equal(read.frictionMu, 0);
    assert.equal(read.inclineDeg, 0);
    assert.equal(read.rodResistance1, 0);
    const p = inputsFrom(read);
    row.inputs=p;
    assert.ok(p.magneticB > 0 && p.resistorR > 0 && p.mass1 > 0,
      'all independent physical inputs must be finite and physically in the classroom range');
    checkpoint('actual-parameter-readbacks',{inputs:p,readbacks:read});

    const afterEdits = await readState(page, offline);
    row.afterEditsRendered=afterEdits;
    assert.equal(afterEdits.t, 0, 'direct edits are allowed only before simulation history begins');
    assert.ok(close(afterEdits.railWidth, p.railWidth, 1e-7));
    assert.ok(close(afterEdits.magneticB, p.magneticB, 1e-7));
    recordActualSample(row,afterEdits,'post-edit initial rendered state');
    await screenshot(page, host, config.preset, 'direct-inputs-initial');

    const initialExpectedCurrent = config.load === 'capacitor'
      ? (p.magneticB * p.railWidth * p.v1Initial) / (p.resistorR + p.rodResistance1)
      : (read.batteryEmf - p.magneticB * p.railWidth * p.v1Initial) / (p.resistorR + p.rodResistance1);
    const initialCurrentPass=close(afterEdits.current,initialExpectedCurrent,1e-6);
    row.initialCurrentComparison={
      timestamp:row.lastActualSample.capturedAt,
      simulationTimeSeconds:afterEdits.t,
      expectedCurrentA:initialExpectedCurrent,
      actualCurrentA:afterEdits.current,
      residualA:afterEdits.current-initialExpectedCurrent,
      absoluteToleranceA:1e-6,
      passed:initialCurrentPass
    };
    if(!initialCurrentPass)row.firstFailureCandidate={
      name:'actual initial rendered current vs signed Faraday/source current',
      expected:initialExpectedCurrent,actual:afterEdits.current,
      timestamp:row.lastActualSample.capturedAt,simulationTimeSeconds:afterEdits.t,
      toleranceA:1e-6
    };
    assert.ok(initialCurrentPass,
      'actual initial rendered current must have the correct signed Faraday/source circuit value');

    const pollSamples = [afterEdits];
    phase='transient-sampling';
    checkpoint(phase,{targetTimeSeconds:config.targetTime,initialSample:row.lastActualSample});
    if (config.load === 'capacitor') {
      // This is the real UI playback option. Reduce simulated time per
      // visible frame, not physics step accuracy or the sampling threshold.
      const playback = page.locator('select[aria-label="播放倍速"]:visible');
      await playback.selectOption('0.25');
      assert.equal(await playback.inputValue(), '0.25', 'native quarter-speed selected for dense capacitor frame coverage');
      row.nativeUiPlaybackRate = { value: 0.25, source: 'actual 播放倍速 select; preserves physical-time independent oracle' };
    }
    row.nativeFrameSamplerStartAttempted = true;
    row.nativeFrameSamplerArmed = await startNativeFrameSampling(page, offline);
    await page.getByTestId(PLAY(offline)).click();
    const deadline = Date.now() + 24000;
    let lastT = afterEdits.t;
    while (Date.now() < deadline) {
      await page.waitForTimeout(20);
      const state = await readState(page, offline);
      if (state && Number.isFinite(state.t) && state.t > lastT + 1e-7) {
        pollSamples.push(state);
        recordActualSample(row,state,'real rendered browser poll');
        lastT = state.t;
      }
      if (state && state.t >= config.targetTime) break;
    }
    const lastSeen = await readState(page, offline);
    row.lastSeenBeforePause=lastSeen;
    assert.ok(lastSeen && lastSeen.t >= config.targetTime,
      config.preset + ' must render a continuous transient through t=' + config.targetTime + 's, reached ' + (lastSeen?.t ?? 'none'));
    phase='pause-and-final-readback';
    await page.getByTestId(PLAY(offline)).click();
    await page.waitForTimeout(140);
    const final = await readState(page, offline);
    row.finalRendered=final;
    row.finalCapturedAt=new Date().toISOString();
    recordActualSample(row,final,'paused final rendered state');
    assert.ok(final && final.t >= config.targetTime, 'pause must preserve the sampled physical state');
    const frameTrace = await stopNativeFrameSampling(page);
    row.nativeFrameSampling = summarizeNativeFrameSampling(frameTrace, offline);
    const samples = [afterEdits, ...mapNativeFrameSamples(frameTrace, afterEdits.t, final.t)];
    const previousSample=samples[samples.length-1];
    assert.ok(!previousSample || final.t >= previousSample.t - 1e-9,
      'paused terminal state must not precede the latest actual transient sample');
    if (!previousSample || final.t > previousSample.t + 1e-9) {
      // Energy readouts describe final.t; integrate through that same actual rendered endpoint.
      samples.push(final);
    } else {
      // Same simulation timestamp: use the paused readback as the authoritative rendered terminal state.
      samples[samples.length-1]=final;
    }
    row.playback={
      requestedTargetTimeSeconds:config.targetTime,
      reachedTargetTimeSeconds:lastSeen?.t??null,
      finalPausedTimeSeconds:final?.t??null,
      sampleCount:samples.length,
      nativeFrameSampleCount:row.nativeFrameSampling.distinctActualStateCount,
      nativeFrameMaxGapSeconds:row.nativeFrameSampling.maxDistinctStateGapSeconds,
      pollSampleCount:pollSamples.length,
      sampleTimesSeconds:samples.map(s=>s.t)
    };
    checkpoint('final-rendered-state',{final,playback:row.playback});
    await screenshot(page, host, config.preset, 'played-analytic-readback');

    phase='independent-physics-oracles';
    row.physics = validateSeries(row,p,samples,final);
    if (!offline) row.webEnergyReadouts = await readWebEnergyReadouts(page,p,final,row.physics,row);
    phase='page-error-and-network-check';
    row.pageErrors=pageErrors;
    row.externalNetworkRequests=network;
    if (pageErrors.length || network.length) {
      throw new Error(host + ' ' + config.preset + ' page errors/network requests: ' +
        JSON.stringify({ pageErrors, network }));
    }
    row.status='PASS_SCOPED';
    row.completedAt=new Date().toISOString();
    checkpoint('case-complete',{status:row.status});
  } catch (error) {
    if (activePage && row.nativeFrameSamplerStartAttempted && !row.nativeFrameSampling) {
      try {
        row.nativeFrameSampling = summarizeNativeFrameSampling(
          await stopNativeFrameSampling(activePage), offline);
      } catch (captureError) {
        row.nativeFrameSamplingCaptureError = String(captureError?.stack || captureError);
      }
    }
    recordFailure(row,error,phase);
    throw error;
  } finally {
    if(ctx)await ctx.close();
  }
}

async function main() {
  fs.mkdirSync(path.join(OUT, 'images'), { recursive: true });
  const browser = await launchBrowser();
  let site = null;
  try {
    if (runMode === 'web' || runMode === 'both') site = await startDistServer();
    for (const config of selectedCases) {
      if (runMode === 'web' || runMode === 'both') {
        try { await runCase(browser, site, false, config); }
        catch (e) { report.errors.push({ host: 'web', preset: config.preset, error: String(e.stack || e) }); }
      }
      if (runMode === 'offline' || runMode === 'both') {
        try { await runCase(browser, null, true, config); }
        catch (e) { report.errors.push({ host: 'file', preset: config.preset, error: String(e.stack || e) }); }
      }
    }
    if (runMode === 'both') {
      for (const config of selectedCases) {
        const web=report.rows.find(row=>row.host==='web'&&row.preset===config.preset);
        const file=report.rows.find(row=>row.host==='file'&&row.preset===config.preset);
        if(!web||!file){
          report.crossHostComparisons.push({preset:config.preset,status:'HOLD_MISSING_HOST_ROW',
            webStatus:web?.status??'MISSING',fileStatus:file?.status??'MISSING'});
          report.errors.push({host:'pair',preset:config.preset,phase:'cross-host-comparison',
            error:'One or both actual host rows are missing; no formula or result comparison was inferred.'});
          continue;
        }
        if(web.status!=='PASS_SCOPED'||file.status!=='PASS_SCOPED'){
          report.crossHostComparisons.push({preset:config.preset,status:'BLOCKED_BY_HOST_FAILURE',
            webStatus:web.status,fileStatus:file.status,
            webFirstFailure:web.failure?.firstFailedExpectedActual??null,
            fileFirstFailure:file.failure?.firstFailedExpectedActual??null});
          continue;
        }
        const inputsMatch=JSON.stringify(web.inputs)===JSON.stringify(file.inputs);
        const initialCurrentMatch=close(web.initialCurrentComparison?.actualCurrentA,
          file.initialCurrentComparison?.actualCurrentA,1e-8);
        const compare={preset:config.preset,status:'PASS',inputsMatch,initialCurrentMatch,
          webInputs:web.inputs,fileInputs:file.inputs,
          webInitialCurrentA:web.initialCurrentComparison?.actualCurrentA,
          fileInitialCurrentA:file.initialCurrentComparison?.actualCurrentA};
        report.crossHostComparisons.push(compare);
        if(!inputsMatch||!initialCurrentMatch){
          compare.status='HOLD_CROSS_HOST_MISMATCH';
          report.errors.push({host:'pair',preset:config.preset,phase:'cross-host-comparison',
            error:'Actual web/file inputs or initial currents differ.',comparison:compare});
        }
      }
    }
    if (report.errors.length) { report.status='HOLD'; throw new Error('E04 scoped audit failures: ' + report.errors.length); }
    const expectedRows = selectedCases.length * (runMode === 'both' ? 2 : 1);
    if (report.rows.length !== expectedRows) throw new Error('Expected ' + expectedRows + ' scoped rows, got ' + report.rows.length);
    report.status = runMode === 'both' ? 'PASS_SCOPED_WEB_FILE' : 'PASS_SCOPED_' + runMode.toUpperCase();
    report.finishedAt = new Date().toISOString();
    console.log('E04 SCOPED DIRECT CLASSROOM AUDIT: ' + report.status);
  } finally {
    report.finishedAt ||= new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
    await browser.close();
    if (site) await new Promise((resolve, reject) =>
      site.server.close(error => error ? reject(error) : resolve()));
  }
}

main().catch(error => {
  report.status='HOLD';
  report.failureMessage=String(error?.stack||error);
  console.error(error);
  process.exitCode = 1;
});
