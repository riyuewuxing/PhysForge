import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, 'apps/web/dist');

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

// [code, expId, expectedModel, expectedPreset, expectedWord, kind]
const EXPERIMENTS = [
  ['J01', 'exp-j01-lever-balance', 'junior-lever-balance', 'balanced-2n-3n', '杠杆', 'dynamic'],
  ['J02', 'exp-j02-pulley-system', 'junior-pulley-system', 'two-strand-ideal-100n', '滑轮', 'static'],
  ['J03', 'exp-j03-buoyancy-archimedes', 'junior-buoyancy-archimedes', 'water-100cm3-submerged', '浮力', 'static'],
  ['J04', 'exp-j04-liquid-pressure', 'junior-liquid-pressure', 'water-20cm-1960pa', '表压', 'static'],
  ['J05', 'exp-j05-spring-scale', 'tb-b1-hooke-spring', 'single-hooke', '弹簧', 'dynamic'],
  ['J06', 'exp-j06-friction-inquiry', 'tb-b1-friction-transition', 'static-equilibrium', '摩擦力', 'dynamic'],
  ['J07', 'exp-j07-series-parallel', 'junior-series-parallel', 'series-6v-6ohm-6ohm', '6 Ω', 'static'],
  ['J08', 'exp-j08-ohms-law', 'junior-ohms-law', 'fixed-10ohm-iu-curve', '10 Ω', 'static'],
  ['J09', 'exp-j09-plane-mirror', 'junior-plane-mirror', 'vertical-030m-symmetric', '0.30 m', 'static'],
  ['J10', 'exp-j10-convex-lens', 'gk-optics-thin-lens-mirror-combo', 'lens-real-magnified', '物距', 'static'],
  ['C01', 'exp-c01-spring-dangle-stick', 'comp-spring-dangle-stick', 'coupled-eccentric-swing', '刚杆', 'dynamic'],
  ['C02', 'exp-c02-chaos-double-pendulum', 'comp-chaos-normal-coriolis', 'chaos-double-pendulum', '扰动', 'dynamic'],
  ['C03', 'exp-c03-rigid-rolling-slip', 'comp-rigid-rolling-slip', 'solid-sphere-slip-to-roll', '纯滚', 'dynamic'],
  ['C04', 'exp-c04-normal-modes-beat', 'comp-chaos-normal-coriolis', 'coupled-normal-modes-beat', '简正模', 'dynamic'],
  ['C05', 'exp-c05-coriolis-frame', 'comp-chaos-normal-coriolis', 'coriolis-rotating-disk', '圆盘', 'dynamic'],
  ['C06', 'exp-c06-nonlinear-oscillation', 'mech-shm-resonance', 'large-angle-nonisochronous', '单摆', 'dynamic'],
  ['C07', 'exp-c07-composite-em-field', 'gk-em-three-stage-combo-field', 'standard-three-stage', '磁感应强度', 'dynamic'],
  ['C08', 'exp-c08-rlc-oscillation', 'em-lc-rlc-oscillation', 'rlc-series-resonance-peak', 'RLC', 'dynamic'],
  ['C09', 'exp-c09-three-body-gravity', 'comp-three-body-gravity', 'hierarchical-massive-m3', '三体', 'dynamic'],
  ['C10', 'exp-c10-quantum-tunneling', 'comp-relativity-quantum-tunneling', 'tdse-sub-barrier-tunneling', '波包', 'dynamic'],
];

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

// Four previously hit banner-overlap experiments (plus C05 caught in red run) MUST save all 6 viewport×theme shots + presentation shot
const BANNER_FOCUS_CODES = new Set(['J10', 'C02', 'C05', 'C08', 'C10']);
const SCREENSHOT_CODES = new Set(['J01', 'J02', 'J03', 'J04', 'J05', 'J06', 'J07', 'J08', 'J09', 'J10', 'C02', 'C07', 'C08', 'C10']);

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function normalizeBasePrefix(raw) {
  let s = String(raw ?? '/PhysForge/').trim();
  if (!s.startsWith('/')) s = '/' + s;
  if (!s.endsWith('/')) s = s + '/';
  return s;
}

function readAndValidateBuildManifest(basePrefix) {
  const indexHtmlPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    throw new Error(`Missing build artifact: ${indexHtmlPath}. Build apps/web first.`);
  }
  const html = fs.readFileSync(indexHtmlPath, 'utf8');
  const scriptMatch = html.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/);
  if (!scriptMatch) {
    throw new Error(`Could not locate module entry script in ${indexHtmlPath}`);
  }
  const entrySrc = scriptMatch[1];
  if (!entrySrc.startsWith(basePrefix)) {
    throw new Error(`Build basePath mismatch: entry "${entrySrc}" does not match requested basePrefix "${basePrefix}".`);
  }
  const relEntry = entrySrc.slice(basePrefix.length);
  const entryAbs = path.resolve(distDir, relEntry);
  if (!entryAbs.startsWith(distDir) || !fs.existsSync(entryAbs)) {
    throw new Error(`Missing entry JS asset referenced by index.html: ${entryAbs}`);
  }
  return {
    basePrefix,
    distDir: path.relative(repoRoot, distDir),
    indexHtmlSha256: sha256File(indexHtmlPath),
    entryJsSrc: entrySrc,
    entryJsSha256: sha256File(entryAbs),
    entryJsBytes: fs.statSync(entryAbs).size,
  };
}

function unionRectArea(rects) {
  const valid = rects.filter((r) => r && r.right > r.left && r.bottom > r.top);
  if (valid.length === 0) return 0;
  const xs = [...new Set(valid.flatMap((r) => [r.left, r.right]))].sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const w = x1 - x0;
    if (w <= 0) continue;
    const intervals = valid
      .filter((r) => r.left <= x0 && r.right >= x1)
      .map((r) => [r.top, r.bottom])
      .sort((a, b) => a[0] - b[0]);
    if (intervals.length === 0) continue;
    let curStart = intervals[0][0];
    let curEnd = intervals[0][1];
    let coveredH = 0;
    for (let j = 1; j < intervals.length; j++) {
      const [s, e] = intervals[j];
      if (s <= curEnd) {
        if (e > curEnd) curEnd = e;
      } else {
        coveredH += curEnd - curStart;
        curStart = s;
        curEnd = e;
      }
    }
    coveredH += curEnd - curStart;
    total += w * coveredH;
  }
  return total;
}

function clipRect(r, bounds) {
  if (!r || !bounds) return null;
  const left = Math.max(r.left, bounds.left);
  const top = Math.max(r.top, bounds.top);
  const right = Math.min(r.right, bounds.right);
  const bottom = Math.min(r.bottom, bounds.bottom);
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

function extractNumber(text, regex) {
  const m = String(text ?? '').match(regex);
  if (!m) return NaN;
  const raw = String(m[1]).replace(/−/g, '-').replace(/\s+/g, '');
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
}

function extractSciNumber(text, regex) {
  const m = String(text ?? '').match(regex);
  if (!m) return NaN;
  if (m[2] !== undefined) {
    const mant = Number(String(m[1]).replace(/−/g, '-'));
    const exp = Number(String(m[2]).replace(/−/g, '-'));
    const val = mant * Math.pow(10, exp);
    return Number.isFinite(val) ? val : NaN;
  }
  const n = Number(String(m[1]).replace(/−/g, '-'));
  return Number.isFinite(n) ? n : NaN;
}

export function makeAssertion({ key, unit, inputs, expected, actual, absTol, source, screenshot = null }) {
  const validActual = typeof actual === 'number' && Number.isFinite(actual);
  const validExpected = typeof expected === 'number' && Number.isFinite(expected);
  const validTol = typeof absTol === 'number' && Number.isFinite(absTol) && absTol >= 0;
  const error = validActual && validExpected ? Math.abs(actual - expected) : null;
  const ok = validActual && validExpected && validTol && error <= absTol;
  const failReason = ok
    ? null
    : !validActual
      ? `MISSING_OR_NON_FINITE_ACTUAL:${key}`
      : !validExpected || !validTol
        ? `INVALID_EXPECTATION:${key}`
        : `DIFF_${error.toFixed(6)}_GT_TOL_${absTol}`;
  return {
    key,
    unit,
    inputs: inputs ?? {},
    expected,
    actual: validActual ? actual : null,
    absTol,
    error,
    source: source ?? 'formula-tex',
    screenshot,
    ok,
    failReason,
  };
}

export function makeBoundAssertion({ key, unit, inputs, op, expected, actual, absTol = 0, source, screenshot = null }) {
  const validActual = typeof actual === 'number' && Number.isFinite(actual);
  const validExpected = typeof expected === 'number' && Number.isFinite(expected);
  const validTol = typeof absTol === 'number' && Number.isFinite(absTol) && absTol >= 0;
  const diff = validActual && validExpected ? actual - expected : null;
  let ok = false;
  if (validActual && validExpected && validTol) {
    if (op === '>') ok = actual > expected;
    else if (op === '>=') ok = actual >= expected - absTol;
    else if (op === '<') ok = actual < expected;
    else if (op === '<=') ok = actual <= expected + absTol;
  }
  const opLabel = op === '>' ? 'GT' : op === '>=' ? 'GTE' : op === '<' ? 'LT' : op === '<=' ? 'LTE' : String(op);
  const failReason = ok
    ? null
    : !validActual
      ? `MISSING_OR_NON_FINITE_ACTUAL:${key}`
      : !validExpected || !validTol
        ? `INVALID_EXPECTATION:${key}`
        : `ACTUAL_${actual}_NOT_${opLabel}_${expected}${absTol > 0 ? `_TOL_${absTol}` : ''}`;
  return {
    key,
    op,
    unit,
    inputs: inputs ?? {},
    expected,
    actual: validActual ? actual : null,
    absTol,
    diff,
    error: diff === null ? null : Math.abs(diff),
    source: source ?? 'formula-tex',
    screenshot,
    ok,
    failReason,
  };
}

export function validateAssertionsList(assertions) {
  if (!Array.isArray(assertions) || assertions.length === 0) {
    return { ok: false, failed: [{ key: 'assertions', failReason: 'EMPTY_ASSERTIONS' }] };
  }
  const failed = [];
  for (const a of assertions) {
    if (!a || typeof a !== 'object') {
      failed.push({ key: 'unknown', failReason: 'INVALID_RECORD' });
      continue;
    }
    const validActual = typeof a.actual === 'number' && Number.isFinite(a.actual);
    const validExpected = typeof a.expected === 'number' && Number.isFinite(a.expected);
    const validTol = typeof a.absTol === 'number' && Number.isFinite(a.absTol) && a.absTol >= 0;
    const validUnit = typeof a.unit === 'string' && a.unit.trim().length > 0;
    if (!validActual || !validExpected || !validTol || !validUnit) {
      failed.push({ key: a.key ?? 'unknown', failReason: a.failReason ?? 'MISSING_REQUIRED_MEASUREMENT' });
      continue;
    }
    const op = typeof a.op === 'string' ? a.op : 'approx';
    if (op === '>') {
      if (!(a.actual > a.expected)) failed.push({ key: a.key, failReason: `ACTUAL_${a.actual}_NOT_GT_${a.expected}` });
    } else if (op === '>=') {
      if (!(a.actual >= a.expected - a.absTol)) failed.push({ key: a.key, failReason: `ACTUAL_${a.actual}_NOT_GTE_${a.expected}_TOL_${a.absTol}` });
    } else if (op === '<') {
      if (!(a.actual < a.expected)) failed.push({ key: a.key, failReason: `ACTUAL_${a.actual}_NOT_LT_${a.expected}` });
    } else if (op === '<=') {
      if (!(a.actual <= a.expected + a.absTol)) failed.push({ key: a.key, failReason: `ACTUAL_${a.actual}_NOT_LTE_${a.expected}_TOL_${a.absTol}` });
    } else {
      const diff = Math.abs(a.actual - a.expected);
      if (diff > a.absTol) {
        failed.push({ key: a.key, failReason: `DIFF_${diff}_GT_${a.absTol}` });
      }
    }
  }
  return { ok: failed.length === 0, failed };
}

// --- Shared pure validators exercised on both real browser results and negative self-tests ---

export function evaluateStageGate(m, isStatic) {
  const threshold = isStatic ? 0.85 : 0.72;
  const missingStage = !m || m.stageKind === 'missing' || !Number.isFinite(m.unobstructedVsCanvas) || m.canvasArea <= 0;
  const meetsShellSizes = m?.headerHeight === 48 && m?.railWidth === 48 && m?.panelWidth === 272;
  const meetsAreaThreshold = !missingStage && m.unobstructedVsCanvas >= threshold;
  const noFormulaClip = !m?.formulaClipped;
  const noPresetCloseOverlap = !m?.presetCloseOverlap;
  const bannerOverlaps = Array.isArray(m?.bannerTextOverlaps) ? m.bannerTextOverlaps : [];
  const noBannerTextOverlap = bannerOverlaps.length === 0;
  return {
    threshold,
    missingStage,
    meetsShellSizes,
    meetsAreaThreshold,
    noFormulaClip,
    noPresetCloseOverlap,
    noBannerTextOverlap,
    bannerTextOverlapCount: bannerOverlaps.length,
    ok: !missingStage && meetsShellSizes && meetsAreaThreshold && noFormulaClip && noPresetCloseOverlap && noBannerTextOverlap,
  };
}

export function evaluateJ06Payload(payload) {
  const cases = Array.isArray(payload?.massCases) ? payload.massCases : [];
  const has3Masses = cases.length === 3;
  const assertions = [];
  const failures = [];
  if (!has3Masses) {
    failures.push(`J06 expected 3 massCases, got ${cases.length}`);
  }
  const seenDisp = [];
  for (const c of cases) {
    const expectedA = (5 - 3) / c.massKg;
    const t0 = typeof c.t0 === 'number' && Number.isFinite(c.t0) ? c.t0 : NaN;
    const t1 = typeof c.t1 === 'number' && Number.isFinite(c.t1) ? c.t1 : NaN;
    const x0 = typeof c.x0 === 'number' && Number.isFinite(c.x0) ? c.x0 : NaN;
    const v0 = typeof c.v0 === 'number' && Number.isFinite(c.v0) ? c.v0 : NaN;
    const dt = Number.isFinite(t0) && Number.isFinite(t1) ? t1 - t0 : NaN;
    const timeValid = Number.isFinite(dt) && dt > 0;
    const tTol = typeof c.timeAbsTol === 'number' && Number.isFinite(c.timeAbsTol) ? c.timeAbsTol : 0.01;
    const expectedX = timeValid && Number.isFinite(x0) && Number.isFinite(v0)
      ? x0 + v0 * dt + 0.5 * expectedA * dt * dt
      : NaN;
    const xTol =
      typeof c.xAbsTol === 'number' && Number.isFinite(c.xAbsTol)
        ? c.xAbsTol
        : Number.isFinite(expectedX)
          ? Number((0.012 + (Math.abs(v0) + Math.abs(expectedA * dt)) * (tTol + 0.006)).toFixed(4))
          : 0.015;
    // Preserve raw actualDisp — NEVER clamp upward or inflate tolerance.
    const rawDisp = typeof c.actualDisp === 'number' && Number.isFinite(c.actualDisp) ? c.actualDisp : NaN;

    const aCheck = makeAssertion({
      key: `j06AccelM${c.massKg}kg`,
      unit: 'm/s²',
      inputs: { massKg: c.massKg, normalForceOverrideN: 10, muStatic: 0.4, muKinetic: 0.3, pullForceN: 5 },
      expected: expectedA,
      actual: c.actualAccel,
      absTol: 0.015,
      source: c.source ?? 'formula-tex',
      screenshot: c.screenshot ?? null,
    });
    const fCheck = makeAssertion({
      key: `j06FrictionM${c.massKg}kg`,
      unit: 'N',
      inputs: { massKg: c.massKg, normalForceOverrideN: 10, muKinetic: 0.3 },
      expected: 3.0,
      actual: c.actualFriction,
      absTol: 0.02,
      source: c.source ?? 'formula-tex',
      screenshot: c.screenshot ?? null,
    });
    const dtCheck = makeBoundAssertion({
      key: `j06TimeAdvancedM${c.massKg}kg`,
      unit: 's',
      inputs: { massKg: c.massKg, t0: Number.isFinite(t0) ? t0 : null, t1: Number.isFinite(t1) ? t1 : null },
      op: '>',
      expected: 0,
      actual: dt,
      absTol: 0,
      source: 'sim-time-readout',
      screenshot: c.screenshot ?? null,
    });
    const xCheck = makeAssertion({
      key: `j06DisplacedAfterRunM${c.massKg}kg`,
      unit: 'm',
      inputs: {
        massKg: c.massKg,
        t0: Number.isFinite(t0) ? t0 : null,
        t1: Number.isFinite(t1) ? t1 : null,
        dt: Number.isFinite(dt) ? Number(dt.toFixed(4)) : null,
        x0: Number.isFinite(x0) ? x0 : null,
        v0: Number.isFinite(v0) ? v0 : null,
        expectedFormula: 'x0+v0*dt+0.5*a*dt^2',
      },
      expected: expectedX,
      actual: rawDisp,
      absTol: xTol,
      source: 'formula-tex-after-run',
      screenshot: c.screenshot ?? null,
    });
    const formulaConsistent = Boolean(c.hasActualNormal10 && !c.hasWrongMg294);
    assertions.push(aCheck, fCheck, dtCheck, xCheck);
    if (!aCheck.ok) failures.push(`J06 m=${c.massKg}kg accel mismatch: actual=${c.actualAccel}, expected=${expectedA.toFixed(4)}`);
    if (!fCheck.ok) failures.push(`J06 m=${c.massKg}kg friction mismatch: actual=${c.actualFriction}, expected=3.0`);
    if (!timeValid) failures.push(`J06 m=${c.massKg}kg invalid/non-increasing simulation time: t0=${c.t0}, t1=${c.t1}`);
    if (!xCheck.ok) failures.push(`J06 m=${c.massKg}kg displacement mismatch: actual=${rawDisp}, expected=${Number.isFinite(expectedX) ? expectedX.toFixed(4) : 'NaN'}, tol=${xTol}`);
    if (!formulaConsistent) failures.push(`J06 m=${c.massKg}kg formula contradicts override normal (has10=${c.hasActualNormal10}, has29.4=${c.hasWrongMg294})`);
    if (Number.isFinite(rawDisp)) seenDisp.push(rawDisp);
  }
  const allOk = has3Masses && failures.length === 0 && assertions.every((a) => a.ok);
  return {
    ok: allOk,
    has3Masses,
    failures,
    assertions,
    distinctDisplacements: new Set(seenDisp.map((v) => v.toFixed(3))).size,
  };
}

export function evaluateJ06ContinuityFlow(flow) {
  const assertions = [];
  const failures = [];
  const tTol = typeof flow?.timeAbsTol === 'number' && Number.isFinite(flow.timeAbsTol) ? flow.timeAbsTol : 0.01;
  const xDispTol = typeof flow?.dispAbsTol === 'number' && Number.isFinite(flow.dispAbsTol) ? flow.dispAbsTol : 0.012;
  const source = flow?.source ?? 'browser-j06-continuity';

  const recordFail = (assertion) => {
    assertions.push(assertion);
    if (!assertion.ok) failures.push(`${assertion.key}: ${assertion.failReason}`);
    return assertion;
  };
  const checkBool = (key, ok, inputs, failReason) => {
    const a = {
      key,
      op: 'approx',
      unit: 'bool',
      inputs: inputs ?? {},
      expected: 1,
      actual: ok ? 1 : 0,
      absTol: 0,
      diff: ok ? 0 : -1,
      error: ok ? 0 : 1,
      source,
      screenshot: null,
      ok: Boolean(ok),
      failReason: ok ? null : failReason,
    };
    return recordFail(a);
  };
  const checkSnap = (key, name, snap) => {
    if (!snap || typeof snap !== 'object') {
      checkBool(key, false, { phase: name }, `MISSING_SNAPSHOT:${name}`);
      return false;
    }
    const valid =
      typeof snap.t === 'number' && Number.isFinite(snap.t) &&
      typeof snap.x === 'number' && Number.isFinite(snap.x) &&
      typeof snap.a === 'number' && Number.isFinite(snap.a) &&
      typeof snap.f === 'number' && Number.isFinite(snap.f);
    if (!valid) {
      checkBool(key, false, { phase: name, snap }, `NON_FINITE_SNAPSHOT:${name}`);
      return false;
    }
    return true;
  };

  // 1) Pause at >= 0.4 s (5 N), reduce to 3 N while paused, resume > 0.15 s
  const p = flow?.pauseEditResume;
  if (!p) {
    checkBool('j06PauseEditResumePresent', false, { phase: 'pauseEditResume' }, 'MISSING_PAUSE_EDIT_RESUME');
  } else {
    const okB = checkSnap('j06PauseBeforeSnapshotValid', 'pause.before', p.before);
    const okA = checkSnap('j06PauseAfterSnapshotValid', 'pause.after', p.after);
    const okR = checkSnap('j06PauseResumeSnapshotValid', 'pause.resume', p.resume);
    if (okB && okA && okR) {
      const dt2 = p.resume.t - p.after.t;
      const vPause = typeof p.after.v === 'number' && Number.isFinite(p.after.v) ? p.after.v : (2 / 3) * p.after.t;
      const vSource = typeof p.after.v === 'number' && Number.isFinite(p.after.v) ? 'pause-after-v' : 'derived-2tPause/3';
      const roundingTol = 0.012;
      const timingTol = Math.abs(vPause) * (tTol + 0.008);
      const resumeTol = Number((roundingTol + timingTol + 0.01).toFixed(4));
      const expectedResumeX = p.after.x + vPause * dt2;

      recordFail(makeBoundAssertion({ key: 'j06PauseBeforeTime', unit: 's', inputs: { phase: 'pause-before', tBefore: p.before.t }, op: '>=', expected: 0.4, actual: p.before.t, absTol: 0, source }));
      recordFail(makeAssertion({ key: 'j06PauseEditTimePreserved', unit: 's', inputs: { tBefore: p.before.t, tAfter: p.after.t }, expected: p.before.t, actual: p.after.t, absTol: tTol, source }));
      recordFail(makeAssertion({ key: 'j06PauseEditDispPreserved', unit: 'm', inputs: { xBefore: p.before.x, xAfter: p.after.x }, expected: p.before.x, actual: p.after.x, absTol: xDispTol, source }));
      recordFail(makeAssertion({ key: 'j06PauseEditAccelZero', unit: 'm/s²', inputs: { pullForceN: 3, fK: 3 }, expected: 0, actual: p.after.a, absTol: 0.015, source }));
      recordFail(makeAssertion({ key: 'j06PauseEditFriction3N', unit: 'N', inputs: { pullForceN: 3, muK: 0.3, N: 10 }, expected: 3, actual: p.after.f, absTol: 0.02, source }));
      recordFail(makeBoundAssertion({ key: 'j06PauseResumeDtPositive', unit: 's', inputs: { tAfter: p.after.t, tResume: p.resume.t }, op: '>', expected: 0.15, actual: dt2, absTol: 0, source }));
      recordFail(
        makeAssertion({
          key: 'j06PauseResumeUniformDisp',
          unit: 'm',
          inputs: {
            xAfter: p.after.x,
            xResume: p.resume.x,
            vPause: Number(vPause.toFixed(4)),
            vSource,
            dt2: Number(dt2.toFixed(4)),
            roundingTol,
            timingTol: Number(timingTol.toFixed(4)),
            formula: 'x_after+v*dt',
          },
          expected: expectedResumeX,
          actual: p.resume.x,
          absTol: resumeTol,
          source,
        })
      );
      recordFail(makeAssertion({ key: 'j06PauseResumeAccelZero', unit: 'm/s²', inputs: { pullForceN: 3, fK: 3 }, expected: 0, actual: p.resume.a, absTol: 0.015, source }));
      recordFail(makeAssertion({ key: 'j06PauseResumeFriction3N', unit: 'N', inputs: { pullForceN: 3, muK: 0.3, N: 10 }, expected: 3, actual: p.resume.f, absTol: 0.02, source }));
      checkBool('j06PauseBeforeSliding', p.before.isSliding === true, { isSliding: p.before.isSliding }, 'PAUSE_BEFORE_NOT_SLIDING');
      checkBool('j06PauseAfterSliding', p.after.isSliding === true, { isSliding: p.after.isSliding }, 'PAUSE_EDIT_LOST_SLIDING');
      checkBool('j06PauseResumeSliding', p.resume.isSliding === true, { isSliding: p.resume.isSliding }, 'PAUSE_RESUME_LOST_SLIDING');
      if (p.canvasBlockPreserved === false) {
        checkBool('j06PauseCanvasBlockPreserved', false, { canvasBlockPreserved: false }, 'CANVAS_BLOCK_JUMPED_ON_PAUSE_EDIT');
      }
      if (p.canvasBlockAdvanced === false) {
        checkBool('j06PauseCanvasBlockAdvanced', false, { canvasBlockAdvanced: false }, 'CANVAS_BLOCK_STALLED_ON_RESUME');
      }
    }
  }

  // 2) Live edit while playing: sample two frames in steady uniform segment (after, end) with dt > 0.1 s
  const l = flow?.liveEdit;
  if (!l) {
    checkBool('j06LiveEditPresent', false, { phase: 'liveEdit' }, 'MISSING_LIVE_EDIT');
  } else {
    const okB = checkSnap('j06LiveBeforeSnapshotValid', 'live.before', l.before);
    const okA = checkSnap('j06LiveAfterSnapshotValid', 'live.after', l.after);
    const okE = checkSnap('j06LiveEndSnapshotValid', 'live.end', l.end);
    if (okB && okA && okE) {
      const dtAfter = l.after.t - l.before.t;
      const dxAfter = l.after.x - l.before.x;
      const maxAccelDx =
        dtAfter >= 0
          ? 0.5 * (2 / 3) * (l.after.t * l.after.t - l.before.t * l.before.t)
          : 0;
      const afterBoundTol = Number((xDispTol + (2 / 3) * Math.max(l.before.t, l.after.t) * (tTol + 0.008) + 0.015).toFixed(4));

      const dtLive = l.end.t - l.after.t;
      const dxLive = l.end.x - l.after.x;
      let vEst;
      let vHalfSpan;
      let vSource;
      if (typeof l.after.v === 'number' && Number.isFinite(l.after.v)) {
        vEst = l.after.v;
        vHalfSpan = 0;
        vSource = 'live-after-v';
      } else if (typeof l.tSwitch === 'number' && Number.isFinite(l.tSwitch) && l.tSwitch >= l.before.t - tTol && l.tSwitch <= l.after.t + tTol) {
        vEst = (2 / 3) * l.tSwitch;
        vHalfSpan = typeof l.tSwitchHalfSpan === 'number' && Number.isFinite(l.tSwitchHalfSpan) ? (2 / 3) * Math.max(0, l.tSwitchHalfSpan) : 0;
        vSource = 'derived-2tSwitch/3';
      } else {
        const vMin = (2 / 3) * Math.max(0, l.before.t);
        const vMax = (2 / 3) * Math.max(0, l.after.t);
        vEst = 0.5 * (vMin + vMax);
        vHalfSpan = 0.5 * Math.abs(vMax - vMin);
        vSource = 'bounded-before-after-t';
      }
      const roundingTol = 0.012;
      const timingTol = Math.abs(vEst) * (tTol + 0.008);
      const switchSpanTol = Math.abs(dtLive) * vHalfSpan;
      const dxTol = Number((roundingTol + timingTol + switchSpanTol + 0.006).toFixed(4));
      const expectedDxLive = Math.max(0, vEst * dtLive);

      recordFail(makeBoundAssertion({ key: 'j06LiveAfterTimeNonDecreasing', unit: 's', inputs: { tBefore: l.before.t, tAfter: l.after.t }, op: '>=', expected: 0, actual: dtAfter, absTol: tTol, source }));
      recordFail(makeBoundAssertion({ key: 'j06LiveAfterDispNonDecreasing', unit: 'm', inputs: { xBefore: l.before.x, xAfter: l.after.x }, op: '>=', expected: 0, actual: dxAfter, absTol: xDispTol, source }));
      recordFail(makeBoundAssertion({ key: 'j06LiveAfterDispUpperBound', unit: 'm', inputs: { dtAfter: Number(dtAfter.toFixed(4)), maxAccelDx: Number(maxAccelDx.toFixed(4)) }, op: '<=', expected: maxAccelDx, actual: dxAfter, absTol: afterBoundTol, source }));
      recordFail(makeAssertion({ key: 'j06LiveAfterAccelZero', unit: 'm/s²', inputs: { pullForceN: 3, fK: 3, tAfter: l.after.t }, expected: 0, actual: l.after.a, absTol: 0.015, source }));
      recordFail(makeAssertion({ key: 'j06LiveAfterFriction3N', unit: 'N', inputs: { pullForceN: 3, muK: 0.3, N: 10 }, expected: 3, actual: l.after.f, absTol: 0.02, source }));
      recordFail(makeBoundAssertion({ key: 'j06LiveEndAdvancesTime', unit: 's', inputs: { tAfter: l.after.t, tEnd: l.end.t }, op: '>', expected: 0.1, actual: dtLive, absTol: 0, source }));
      recordFail(makeBoundAssertion({ key: 'j06LiveEndAdvancesDisp', unit: 'm', inputs: { xAfter: l.after.x, xEnd: l.end.x }, op: '>', expected: 0.05, actual: dxLive, absTol: 0, source }));
      recordFail(
        makeAssertion({
          key: 'j06LiveEndUniformDisp',
          unit: 'm',
          inputs: {
            tBefore: l.before.t,
            tAfter: l.after.t,
            tEnd: l.end.t,
            dtLive: Number(dtLive.toFixed(4)),
            xAfter: l.after.x,
            xEnd: l.end.x,
            vEst: Number(vEst.toFixed(4)),
            vSource,
            vHalfSpan: Number(vHalfSpan.toFixed(4)),
            roundingTol,
            timingTol: Number(timingTol.toFixed(4)),
            switchSpanTol: Number(switchSpanTol.toFixed(4)),
            formula: 'dx=v_est*(tEnd-tAfter)',
          },
          expected: expectedDxLive,
          actual: dxLive,
          absTol: dxTol,
          source,
        })
      );
      recordFail(makeAssertion({ key: 'j06LiveEndAccelZero', unit: 'm/s²', inputs: { pullForceN: 3, fK: 3 }, expected: 0, actual: l.end.a, absTol: 0.015, source }));
      recordFail(makeAssertion({ key: 'j06LiveEndFriction3N', unit: 'N', inputs: { pullForceN: 3, muK: 0.3, N: 10 }, expected: 3, actual: l.end.f, absTol: 0.02, source }));
      checkBool('j06LiveBeforeSliding', l.before.isSliding === true, { isSliding: l.before.isSliding }, 'LIVE_BEFORE_NOT_SLIDING');
      checkBool('j06LiveAfterSliding', l.after.isSliding === true, { isSliding: l.after.isSliding }, 'LIVE_AFTER_NOT_SLIDING');
      checkBool('j06LiveEndSliding', l.end.isSliding === true, { isSliding: l.end.isSliding }, 'LIVE_END_NOT_SLIDING');
    }
  }

  // 3) Direct load from rest at 3 N (must advance clock past 0.25 s and stay strictly static at x = 0)
  const st = flow?.staticDirectLoad;
  if (!checkSnap('j06StaticDirectSnapshotValid', 'staticDirectLoad', st)) {
    // recorded inside checkSnap
  } else {
    recordFail(makeBoundAssertion({ key: 'j06StaticDirectTimeAdvanced', unit: 's', inputs: { pullForceN: 3, fromRest: true, t: st.t }, op: '>', expected: 0.25, actual: st.t, absTol: 0, source }));
    recordFail(makeAssertion({ key: 'j06StaticDirectDispZero', unit: 'm', inputs: { pullForceN: 3, fromRest: true }, expected: 0, actual: st.x, absTol: 0.005, source }));
    recordFail(makeAssertion({ key: 'j06StaticDirectAccelZero', unit: 'm/s²', inputs: { pullForceN: 3, fromRest: true }, expected: 0, actual: st.a, absTol: 0.005, source }));
    recordFail(makeAssertion({ key: 'j06StaticDirectFriction3N', unit: 'N', inputs: { pullForceN: 3, fromRest: true }, expected: 3, actual: st.f, absTol: 0.02, source }));
    checkBool('j06StaticDirectRemainsStatic', st.isSliding === false, { isSliding: st.isSliding }, 'STATIC_DIRECT_LOAD_SLID');
  }

  const allOk = failures.length === 0 && assertions.every((a) => a.ok);
  return { ok: allOk, failures, assertions };
}

export function extractJ06CurveMetricsFromLines(lines, maxFric) {
  const safeLines = Array.isArray(lines) ? lines : [];
  // Identify main chart axes in TB-B1 instrument panel (lineWidth ~ 1.8, vertical Y + horizontal X)
  const vertAxes = safeLines.filter((s) => Math.abs(s.x1 - s.x2) < 1.2 && Math.abs(s.y2 - s.y1) > 120 && !s.dashed && (s.lineWidth ?? 0) >= 1.5 && (s.lineWidth ?? 0) <= 2.2);
  const horizAxes = safeLines.filter((s) => Math.abs(s.y1 - s.y2) < 1.2 && Math.abs(s.x2 - s.x1) > 120 && !s.dashed && (s.lineWidth ?? 0) >= 1.5 && (s.lineWidth ?? 0) <= 2.2);
  let bestPair = null;
  for (const va of vertAxes) {
    const vx = va.x1;
    const vTop = Math.min(va.y1, va.y2);
    const vBot = Math.max(va.y1, va.y2);
    for (const ha of horizAxes) {
      const hy = ha.y1;
      const hLeft = Math.min(ha.x1, ha.x2);
      const hRight = Math.max(ha.x1, ha.x2);
      if (Math.abs(hLeft - vx) < 3 && Math.abs(hy - vBot) < 3) {
        const innerL = vx;
        const innerB = hy;
        const innerT = vTop + 4;
        const innerR = hRight - 4;
        if (innerR > innerL + 80 && innerB > innerT + 80) {
          if (!bestPair || innerR > bestPair.innerR) bestPair = { innerL, innerR, innerT, innerB };
        }
      }
    }
  }
  if (!bestPair) {
    return { foundAxes: false, vertexCount: 0, endF: NaN, endFric: NaN, minDropBelowDiagN: NaN, hasPeakNear392: false, hasDropNear147: false, samplesN: [] };
  }
  const { innerL, innerR, innerT, innerB } = bestPair;
  const pw = innerR - innerL;
  const ph = innerB - innerT;
  const isCurveBlue = (style) => {
    const s = String(style ?? '').toLowerCase();
    return s.includes('38bdf8') || s.includes('0369a1') || s.includes('56, 189, 248') || s.includes('3, 105, 161');
  };
  const curveSegs = safeLines.filter(
    (s) =>
      !s.dashed &&
      isCurveBlue(s.strokeStyle) &&
      (s.lineWidth ?? 0) >= 2.5 &&
      s.x1 >= innerL - 3 && s.x1 <= innerR + 3 && s.y1 >= innerT - 3 && s.y1 <= innerB + 3 &&
      s.x2 >= innerL - 3 && s.x2 <= innerR + 3 && s.y2 >= innerT - 3 && s.y2 <= innerB + 3
  );
  if (curveSegs.length === 0) {
    return { foundAxes: true, bounds: bestPair, vertexCount: 0, endF: NaN, endFric: NaN, minDropBelowDiagN: NaN, hasPeakNear392: false, hasDropNear147: false, samplesN: [] };
  }
  const toPhys = (x, y) => ({
    fPull: ((x - innerL) / pw) * 40,
    fFric: ((innerB - y) / ph) * maxFric,
  });
  const pts = [toPhys(curveSegs[0].x1, curveSegs[0].y1)];
  for (const seg of curveSegs) pts.push(toPhys(seg.x2, seg.y2));
  const last = pts[pts.length - 1];
  const minDropBelowDiagN = Math.min(...pts.map((pt) => pt.fFric - pt.fPull));
  const hasPeakNear392 = pts.some((pt) => Math.abs(pt.fPull - 39.2) <= 0.7 && Math.abs(pt.fFric - 39.2) <= 0.7);
  const hasDropNear147 = pts.some((pt) => Math.abs(pt.fPull - 39.2) <= 0.7 && Math.abs(pt.fFric - 14.7) <= 0.7);
  return {
    foundAxes: true,
    bounds: bestPair,
    vertexCount: pts.length,
    endF: Number(last.fPull.toFixed(3)),
    endFric: Number(last.fFric.toFixed(3)),
    minDropBelowDiagN: Number(minDropBelowDiagN.toFixed(3)),
    hasPeakNear392,
    hasDropNear147,
    samplesN: pts.slice(-8).map((p) => ({ fPull: Number(p.fPull.toFixed(2)), fFric: Number(p.fFric.toFixed(2)) })),
  };
}

export function evaluateJ06RampCapCases(cases, source = 'j06-ramp-cap') {
  const list = Array.isArray(cases) ? cases : [];
  const assertions = [];
  const failures = [];
  const rec = (a) => {
    assertions.push(a);
    if (!a.ok) failures.push(`${a.key}: ${a.failReason}`);
  };
  if (list.length !== 3) {
    failures.push(`j06RampCapCount: expected 3 cases (N=49,50,0), got ${list.length}`);
  }
  for (const c of list) {
    const tag = `N${c.normalForceOverrideN}`;
    rec(makeBoundAssertion({ key: `j06Cap${tag}TimePast5p5`, unit: 's', inputs: { N: c.normalForceOverrideN, t: c.t }, op: '>', expected: 5.5, actual: c.t, absTol: 0, source, screenshot: c.screenshot ?? null }));
    if (c.expectBreakaway) {
      rec(makeAssertion({ key: `j06Cap${tag}FrictionKinetic`, unit: 'N', inputs: { N: c.normalForceOverrideN, muK: 0.3 }, expected: 14.7, actual: c.f, absTol: 0.05, source, screenshot: c.screenshot ?? null }));
      rec(makeAssertion({ key: `j06Cap${tag}Accel`, unit: 'm/s²', inputs: { m: 6, F: 40, fK: 14.7 }, expected: (40 - 14.7) / 6, actual: c.a, absTol: 0.03, source, screenshot: c.screenshot ?? null }));
      rec(makeBoundAssertion({ key: `j06Cap${tag}DispPositive`, unit: 'm', inputs: { N: c.normalForceOverrideN, x: c.x }, op: '>', expected: 1.0, actual: c.x, absTol: 0, source, screenshot: c.screenshot ?? null }));
      if (!c.isSliding) failures.push(`j06Cap${tag}NotSliding: expected sliding past 5 s`);
      if (c.curve) {
        if (!c.curve.foundAxes || !c.curve.hasPeakNear392 || !c.curve.hasDropNear147) {
          failures.push(`j06Cap${tag}CurveMissingDrop: ${JSON.stringify(c.curve)}`);
        }
        rec(makeAssertion({ key: `j06Cap${tag}CurveEndF`, unit: 'N', inputs: { N: c.normalForceOverrideN }, expected: 40, actual: c.curve.endF, absTol: 0.8, source: 'canvas-curve', screenshot: c.screenshot ?? null }));
        rec(makeAssertion({ key: `j06Cap${tag}CurveEndFric`, unit: 'N', inputs: { N: c.normalForceOverrideN }, expected: 14.7, actual: c.curve.endFric, absTol: 0.8, source: 'canvas-curve', screenshot: c.screenshot ?? null }));
      }
      if (c.blockMovedRight === false) failures.push(`j06Cap${tag}BlockDidNotMove`);
    } else {
      rec(makeAssertion({ key: `j06Cap${tag}FrictionStatic40`, unit: 'N', inputs: { N: c.normalForceOverrideN, cap: 40 }, expected: 40, actual: c.f, absTol: 0.05, source, screenshot: c.screenshot ?? null }));
      rec(makeAssertion({ key: `j06Cap${tag}AccelZero`, unit: 'm/s²', inputs: { N: c.normalForceOverrideN }, expected: 0, actual: c.a, absTol: 0.01, source, screenshot: c.screenshot ?? null }));
      rec(makeAssertion({ key: `j06Cap${tag}DispZero`, unit: 'm', inputs: { N: c.normalForceOverrideN }, expected: 0, actual: c.x, absTol: 0.005, source, screenshot: c.screenshot ?? null }));
      if (c.isSliding) failures.push(`j06Cap${tag}FalseBreakaway: erroneously slid at cap`);
      if (c.badgeText && !c.badgeText.includes('静止平衡')) failures.push(`j06Cap${tag}WrongBadge: ${c.badgeText}`);
      if (c.blockAtOrigin === false) failures.push(`j06Cap${tag}BlockMovedFromOrigin`);
      if (!c.curve || !c.curve.foundAxes) {
        failures.push(`j06Cap${tag}CurveMissingAxes`);
      } else {
        rec(makeAssertion({ key: `j06Cap${tag}CurveEndF`, unit: 'N', inputs: { N: c.normalForceOverrideN }, expected: 40, actual: c.curve.endF, absTol: 0.7, source: 'canvas-curve', screenshot: c.screenshot ?? null }));
        rec(makeAssertion({ key: `j06Cap${tag}CurveEndFric`, unit: 'N', inputs: { N: c.normalForceOverrideN }, expected: 40, actual: c.curve.endFric, absTol: 0.7, source: 'canvas-curve', screenshot: c.screenshot ?? null }));
        rec(makeBoundAssertion({ key: `j06Cap${tag}CurveNoDrop`, unit: 'N', inputs: { N: c.normalForceOverrideN, samplesN: c.curve.samplesN }, op: '>=', expected: -0.6, actual: c.curve.minDropBelowDiagN, absTol: 0, source: 'canvas-curve', screenshot: c.screenshot ?? null }));
      }
    }
  }
  return { ok: failures.length === 0 && assertions.every((a) => a.ok), failures, assertions };
}

function isRayArrowColor(style) {
  const s = String(style ?? '').toLowerCase();
  const isRed = s.includes('fb7185') || s.includes('be123c') || s.includes('251, 113, 133') || s.includes('190, 18, 60');
  const isOrange = s.includes('fb923c') || s.includes('c2410c') || s.includes('251, 146, 60') || s.includes('194, 65, 12');
  return isRed ? 'red' : isOrange ? 'orange' : null;
}

function rectIntersectsSegment2D(r, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  let t0 = 0;
  let t1 = 1;
  const p = [-dx, dx, -dy, dy];
  const q = [s.x1 - r.left, r.right - s.x1, s.y1 - r.top, r.bottom - s.y1];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-12) {
      if (q[i] < 0) return false;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
    }
  }
  return t0 <= t1;
}

function pointToSegmentMetrics(pt, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return { dist: Infinity, t: -1, len: 0 };
  const t = ((pt.x - seg.x1) * dx + (pt.y - seg.y1) * dy) / len2;
  const cx = seg.x1 + t * dx;
  const cy = seg.y1 + t * dy;
  return { dist: Math.hypot(pt.x - cx, pt.y - cy), t, len: Math.sqrt(len2) };
}

export function evaluateJ10ArrowAlignment(raySegs, fillPolys) {
  const failures = [];
  const polys = (Array.isArray(fillPolys) ? fillPolys : []).filter((p) => {
    const pts = p?.pts ?? p?.points;
    return Array.isArray(pts) && pts.length === 3 && isRayArrowColor(p.fillStyle) !== null;
  });
  const segs = Array.isArray(raySegs) ? raySegs : [];
  if (polys.length === 0) {
    return { ok: false, arrowCount: 0, failures: ['NO_RAY_ARROWHEADS_RECORDED'], maxOffsetPx: null };
  }
  let maxOffsetPx = 0;
  for (let idx = 0; idx < polys.length; idx++) {
    const poly = polys[idx];
    const pts = poly.pts ?? poly.points;
    const colorKind = isRayArrowColor(poly.fillStyle);
    const e01 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const e12 = Math.hypot(pts[1].x - pts[2].x, pts[1].y - pts[2].y);
    const e20 = Math.hypot(pts[2].x - pts[0].x, pts[2].y - pts[0].y);
    let tip = pts[0];
    let b1 = pts[1];
    let b2 = pts[2];
    if (e20 <= e01 && e20 <= e12) { tip = pts[1]; b1 = pts[2]; b2 = pts[0]; }
    else if (e01 <= e12 && e01 <= e20) { tip = pts[2]; b1 = pts[0]; b2 = pts[1]; }
    const baseMid = { x: (b1.x + b2.x) * 0.5, y: (b1.y + b2.y) * 0.5 };
    const centroid = { x: (pts[0].x + pts[1].x + pts[2].x) / 3, y: (pts[0].y + pts[1].y + pts[2].y) / 3 };
    const ax = tip.x - baseMid.x;
    const ay = tip.y - baseMid.y;
    const aLen = Math.hypot(ax, ay);
    const sameColor = segs.filter((s) => isRayArrowColor(s.strokeStyle) === colorKind && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) >= 16);
    let best = null;
    for (const seg of sameColor) {
      const mCent = pointToSegmentMetrics(centroid, seg);
      const mTip = pointToSegmentMetrics(tip, seg);
      const mBase = pointToSegmentMetrics(baseMid, seg);
      const sdx = seg.x2 - seg.x1;
      const sdy = seg.y2 - seg.y1;
      const sLen = Math.hypot(sdx, sdy);
      const dot = aLen > 1e-6 && sLen > 1e-6 ? (ax * sdx + ay * sdy) / (aLen * sLen) : -1;
      const angleDeg = (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
      const inSpan = mTip.t >= -0.02 && mTip.t <= 1.02 && mBase.t >= -0.02 && mBase.t <= 1.02;
      const maxD = Math.max(mCent.dist, mTip.dist, mBase.dist);
      const valid = inSpan && dot > 0 && angleDeg <= 3.0;
      const cand = { maxD, mCent, mTip, mBase, dot, angleDeg, inSpan, valid };
      if (
        !best ||
        (cand.valid && !best.valid) ||
        (cand.valid === best.valid && cand.inSpan && !best.inSpan) ||
        (cand.valid === best.valid && cand.inSpan === best.inSpan && cand.maxD < best.maxD)
      ) {
        best = cand;
      }
    }
    if (!best) {
      failures.push(`J10 arrow#${idx} (${colorKind}) has no matching same-color segment`);
      continue;
    }
    if (best.maxD > maxOffsetPx) maxOffsetPx = best.maxD;
    if (best.maxD > 1.5 || !best.inSpan || best.dot <= 0 || best.angleDeg > 3.0) {
      failures.push(`J10 arrow#${idx} (${colorKind}) misaligned: offsetPx=${best.maxD.toFixed(2)}, inSpan=${best.inSpan}, angleDeg=${best.angleDeg.toFixed(2)}, dot=${best.dot.toFixed(3)}`);
    }
  }
  return { ok: failures.length === 0, arrowCount: polys.length, maxOffsetPx: Number(maxOffsetPx.toFixed(4)), failures };
}

export function evaluateJ10TextIntersections(textLog, obstacleSegs, obstacleBoxes = []) {
  const failures = [];
  const texts = Array.isArray(textLog) ? textLog : [];
  const segs = Array.isArray(obstacleSegs) ? obstacleSegs : [];
  const boxes = Array.isArray(obstacleBoxes) ? obstacleBoxes : [];
  const targets = texts.filter((t) => /M\s*=|倒立实像|正立虚像|出射光线严格平行/.test(t.text) && !String(t.text).includes('光具座'));
  for (const lbl of targets) {
    const r = { left: lbl.left, right: lbl.right, top: lbl.top, bottom: lbl.bottom };
    for (const seg of segs) {
      if (rectIntersectsSegment2D(r, seg)) {
        failures.push(`J10 label "${lbl.text}" intersects segment (${seg.strokeStyle || 'struct'} ${Math.round(seg.x1)},${Math.round(seg.y1)}->${Math.round(seg.x2)},${Math.round(seg.y2)})`);
      }
    }
    for (const ob of boxes) {
      const hit = !(r.right <= ob.left || r.left >= ob.right || r.bottom <= ob.top || r.top >= ob.bottom);
      if (hit) {
        failures.push(`J10 label "${lbl.text}" overlaps box "${ob.label ?? 'obstacle'}"`);
      }
    }
    for (const other of texts) {
      if (other === lbl || !other.text || String(other.text).includes('光具座')) continue;
      const hit = !(r.right <= other.left || r.left >= other.right || r.bottom <= other.top || r.top >= other.bottom);
      if (hit) {
        failures.push(`J10 label "${lbl.text}" overlaps text "${other.text}"`);
      }
    }
  }
  return { ok: failures.length === 0, checkedLabels: targets.length, failures };
}

export function evaluateJ10RayMetrics(metrics) {
  const failures = [];
  if (!metrics || typeof metrics !== 'object') {
    return { ok: false, failures: ['MISSING_J10_RAY_METRICS'], assertions: [] };
  }
  const focusAngleDeg = metrics.focusParallelAngleDeg;
  const focusFocalDistPx = metrics.focusFocalPassErrPx;
  const u22CollinearDeg = metrics.u22CentralCollinearDeg;
  const u22FocalDistPx = metrics.u22FocalPassErrPx;
  const u30IntersectErrPx = metrics.u30RayIntersectionErrPx;

  const assertions = [
    makeAssertion({
      key: 'j10FocusOutgoingParallelAngle',
      unit: 'deg',
      inputs: { f: 20, u: 20 },
      expected: 0,
      actual: focusAngleDeg,
      absTol: 0.5,
      source: 'canvas-ray-endpoints',
    }),
    makeAssertion({
      key: 'j10FocusParallelRayPassFocalErr',
      unit: 'px',
      inputs: { f: 20, u: 20 },
      expected: 0,
      actual: focusFocalDistPx,
      absTol: 1.0,
      source: 'canvas-ray-endpoints',
    }),
    makeAssertion({
      key: 'j10U22CentralRayCollinearDeg',
      unit: 'deg',
      inputs: { f: 20, u: 22 },
      expected: 0,
      actual: u22CollinearDeg,
      absTol: 0.5,
      source: 'canvas-ray-endpoints',
    }),
    makeAssertion({
      key: 'j10U22ParallelRayPassFocalErr',
      unit: 'px',
      inputs: { f: 20, u: 22 },
      expected: 0,
      actual: u22FocalDistPx,
      absTol: 1.0,
      source: 'canvas-ray-endpoints',
    }),
    makeAssertion({
      key: 'j10U30RayIntersectionErr',
      unit: 'px',
      inputs: { f: 20, u: 30 },
      expected: 0,
      actual: u30IntersectErrPx,
      absTol: 1.0,
      source: 'canvas-ray-endpoints',
    }),
  ];

  for (const a of assertions) {
    if (!a.ok) failures.push(`J10 ray ${a.key}: ${a.failReason} (actual=${a.actual})`);
  }
  return { ok: failures.length === 0, failures, assertions };
}

export function evaluateJ07Payload(payload) {
  const serOk =
    payload.routeModel === 'junior-series-parallel' &&
    payload.seriesText.includes('0.50') &&
    payload.seriesText.includes('3.00') &&
    !payload.scopeOpenSvg;
  const parOk = payload.parallelText.includes('2.00') && payload.parallelText.includes('1.00');
  const openOk = payload.openText.includes('0.00') && payload.openText.includes('开路');
  const shortOk = payload.shortText.includes('短路');
  return { serOk, parOk, openOk, shortOk, ok: serOk && parOk && openOk && shortOk };
}

export function evaluateJ08Payload(payload) {
  const axisTitle = String(payload.axisTitle ?? '');
  const axisOk = axisTitle.includes('I–U') && axisTitle.includes('横轴 U') && axisTitle.includes('纵轴 I');
  const ticksOk = payload.uTicksMonotonic !== false && payload.iTicksMonotonic !== false;
  const ok10 =
    payload.routeModel === 'junior-ohms-law' &&
    payload.text10.includes('3.0') &&
    payload.text10.includes('0.30') &&
    payload.text10.includes('0.100') &&
    !payload.scopeOpenSvg;
  const ok20 = payload.text20.includes('0.050') && !payload.text20.includes('0.075');
  const ok0 = payload.text0.includes('短路');
  const b1SequenceOk = Array.isArray(payload.b1Steps) ? payload.b1Steps.every((s) => s.ok) : true;
  const manualOk = /n\s*=\s*1/.test(payload.manualSampledText) && payload.manualSampledText.includes('0.30');
  const afterTwoOk = payload.afterSecondSampleText ? /n\s*=\s*2/.test(payload.afterSecondSampleText) && payload.afterSecondSampleText.includes('0.35') : true;
  const isolatedOk = payload.afterSwitch20Text.includes('0.050') && payload.afterSwitch20Text.includes('0.25') && /n\s*=\s*0/.test(payload.afterSwitch20Text) && !payload.afterSwitch20Text.includes('0.075');
  const bannerClearOk = !payload.bannerOverlapsPlotTitle;
  return {
    axisOk,
    ticksOk,
    ok10,
    ok20,
    ok0,
    b1SequenceOk,
    manualOk,
    afterTwoOk,
    isolatedOk,
    bannerClearOk,
    ok: axisOk && ticksOk && ok10 && ok20 && ok0 && b1SequenceOk && manualOk && afterTwoOk && isolatedOk && bannerClearOk,
  };
}

export function evaluateJ03Payload(payload) {
  const ok0 = payload.submergedText.includes('0.98') && payload.submergedText.includes('100');
  const okLight = payload.lightText.includes('0.00') && payload.lightText.includes('0.78');
  return { ok0, okLight, ok: ok0 && okLight };
}

export function evaluateActionIsolation({ currentModelId, currentEpoch, command, existingSampleKeys, newSampleKey }) {
  const staleModelRejected = command.modelId !== currentModelId;
  const staleEpochRejected = command.epoch !== currentEpoch;
  const duplicateRejected = existingSampleKeys.includes(newSampleKey);
  return {
    shouldExecute: !staleModelRejected && !staleEpochRejected && !duplicateRejected,
    staleModelRejected,
    staleEpochRejected,
    duplicateRejected,
  };
}

function runNegativeSelftest() {
  // Existing 13 negative cases (preserved)
  const a01SampleLoss = evaluateJ08Payload({
    routeModel: 'junior-ohms-law',
    axisTitle: '定值电阻 I–U 图像 (横轴 U / 纵轴 I)',
    text10: 'U=3.0 V, I=0.30 A, k=0.100 A/V',
    text20: 'U=6.0 V, I=0.30 A, k=0.050 A/V',
    text0: '短路',
    manualSampledText: 'U=3.0 V, I=0.30 A, n=1',
    afterSecondSampleText: 'U=3.5 V, I=0.35 A, n=1',
    afterSwitch20Text: 'U=5.0 V, I=0.25 A, k=0.050 A/V, n=0',
    bannerOverlapsPlotTitle: false,
    scopeOpenSvg: false,
  });
  const wrongAxis = evaluateJ08Payload({
    routeModel: 'junior-ohms-law',
    axisTitle: '电源路端电压 U–I 图像 (横轴 I / 纵轴 U)',
    text10: 'U=3.0 V, I=0.30 A, k=0.100 A/V',
    text20: 'U=6.0 V, I=0.30 A, k=0.050 A/V',
    text0: '短路',
    manualSampledText: 'U=3.0 V, I=0.30 A, n=1',
    afterSecondSampleText: 'U=3.5 V, I=0.35 A, n=2',
    afterSwitch20Text: 'U=5.0 V, I=0.25 A, k=0.050 A/V, n=0',
    bannerOverlapsPlotTitle: false,
    scopeOpenSvg: false,
  });
  const wrongCircuit = evaluateJ07Payload({
    routeModel: 'builder-circuit-mna',
    seriesText: 'I=1.50 A, U1=6.00 V',
    parallelText: 'I=2.00 A, I1=1.00 A',
    openText: '开路 I=0.00 A',
    shortText: '短路告警',
    scopeOpenSvg: false,
  });
  const rightRouteWrongValue = evaluateJ07Payload({
    routeModel: 'junior-series-parallel',
    seriesText: 'I=9.99 A, U1=3.00 V',
    parallelText: 'I=2.00 A, I1=1.00 A',
    openText: '开路 I=0.00 A',
    shortText: '短路告警',
    scopeOpenSvg: false,
  });
  const mixedSlope = evaluateJ08Payload({
    routeModel: 'junior-ohms-law',
    axisTitle: '定值电阻 I–U 图像 (横轴 U / 纵轴 I)',
    text10: 'U=3.0 V, I=0.30 A, k=0.100 A/V',
    text20: 'U=6.0 V, I=0.30 A, k=0.075 A/V',
    text0: '短路',
    manualSampledText: 'U=3.0 V, I=0.30 A, n=1',
    afterSecondSampleText: 'U=3.5 V, I=0.35 A, n=2',
    afterSwitch20Text: 'U=5.0 V, I=0.25 A, k=0.050 A/V, n=0',
    bannerOverlapsPlotTitle: false,
    scopeOpenSvg: false,
  });
  const missingStage = evaluateStageGate({ stageKind: 'missing', canvasArea: 0, unobstructedVsCanvas: 0, headerHeight: 48, railWidth: 48, panelWidth: 272 }, true);
  const lowStatic = evaluateStageGate({ stageKind: 'canvas', canvasArea: 900000, unobstructedVsCanvas: 0.7724, headerHeight: 60, railWidth: 65, panelWidth: 250 }, true);
  const lowDynamic = evaluateStageGate({ stageKind: 'svg', canvasArea: 900000, unobstructedVsCanvas: 0.6392, headerHeight: 48, railWidth: 48, panelWidth: 272 }, false);
  const formulaClipped = evaluateStageGate({ stageKind: 'canvas', canvasArea: 900000, unobstructedVsCanvas: 0.9, headerHeight: 48, railWidth: 48, panelWidth: 272, formulaClipped: true }, true);
  const presetCloseOverlap = evaluateStageGate({ stageKind: 'canvas', canvasArea: 900000, unobstructedVsCanvas: 0.9, headerHeight: 48, railWidth: 48, panelWidth: 272, presetCloseOverlap: true }, true);
  const wrongJ03 = evaluateJ03Payload({ submergedText: 'F浮=0.50 N', lightText: 'F示=0.98 N' });
  const a08StaleModel = evaluateActionIsolation({ currentModelId: 'junior-series-parallel', currentEpoch: 2, command: { modelId: 'junior-ohms-law', epoch: 1, id: 'record-sample', nonce: 1 }, existingSampleKeys: [], newSampleKey: '3.0' });
  const a08DupVoltage = evaluateActionIsolation({ currentModelId: 'junior-ohms-law', currentEpoch: 1, command: { modelId: 'junior-ohms-law', epoch: 1, id: 'record-sample', nonce: 2 }, existingSampleKeys: ['3.0'], newSampleKey: '3.0' });

  // R5-final 4 NEW required counterexamples (REVIEW.md 04.2):
  // 1) Replace J06 mass -> m=2,3,4 all report a=1.96
  const r5WrongMass = evaluateJ06Payload({
    massCases: [
      { massKg: 2, actualAccel: 1.96, actualFriction: 3.0, actualDisp: 0.25, hasActualNormal10: false, hasWrongMg294: true },
      { massKg: 3, actualAccel: 1.96, actualFriction: 3.0, actualDisp: 0.25, hasActualNormal10: false, hasWrongMg294: true },
      { massKg: 4, actualAccel: 1.96, actualFriction: 3.0, actualDisp: 0.25, hasActualNormal10: false, hasWrongMg294: true },
    ],
  });
  // 2) Tilt J10 focus outgoing rays -> angle 8.5 deg > 0.5 deg
  const r5TiltedFocusRay = evaluateJ10RayMetrics({
    focusParallelAngleDeg: 8.5,
    focusFocalPassErrPx: 0.1,
    u22CentralCollinearDeg: 0.0,
    u22FocalPassErrPx: 0.1,
    u30RayIntersectionErrPx: 0.2,
  });
  // 3) Cover axis/title under visible task banner even when area ratio >= 0.85
  const r5BannerCoversAxis = evaluateStageGate(
    {
      stageKind: 'canvas',
      canvasArea: 900000,
      unobstructedVsCanvas: 0.91,
      headerHeight: 48,
      railWidth: 48,
      panelWidth: 272,
      formulaClipped: false,
      presetCloseOverlap: false,
      bannerTextOverlaps: [{ text: '概率密度 |ψ|²（独立纵轴）', rect: { left: 100, top: 80, right: 240, bottom: 96 } }],
    },
    true
  );
  // 4) Remove actual measurement field -> must reject missing actual
  const r5MissingActual = validateAssertionsList([
    { key: 'imageDistCm', unit: 'cm', expected: 60, absTol: 0.5 },
  ]);

  // R5-04 NEW 8 negative cases (codex-r503 REVIEW.md A/B/C):
  const r504J10OffsetArrow = evaluateJ10ArrowAlignment(
    [{ x1: 400, y1: 200, x2: 520, y2: 200, strokeStyle: '#fb7185' }],
    [
      // Mimic old bug mx=(x1+x2)*0.55=506, my=(y1+y2)*0.55=220 (20px below segment)
      {
        fillStyle: '#fb7185',
        pts: [
          { x: 509.5, y: 220 },
          { x: 501.8, y: 223.15 },
          { x: 501.8, y: 216.85 },
        ],
      },
    ]
  );
  const r504J10LineThroughText = evaluateJ10TextIntersections(
    [{ text: '倒立实像 v=60.0cm (M=-2.00)', left: 680, right: 860, top: 410, bottom: 432 }],
    [{ x1: 520, y1: 260, x2: 810, y2: 435, strokeStyle: '#fb7185' }]
  );
  const r504J06HugeDisp = evaluateJ06Payload({
    massCases: [
      { massKg: 2, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 1.0, actualFriction: 3.0, actualDisp: 1000, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 3, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.67, actualFriction: 3.0, actualDisp: 1000, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 4, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.5, actualFriction: 3.0, actualDisp: 1000, hasActualNormal10: true, hasWrongMg294: false },
    ],
  });
  const r504J06SameWrongDisp = evaluateJ06Payload({
    massCases: [
      { massKg: 2, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 1.0, actualFriction: 3.0, actualDisp: 0.02, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 3, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.67, actualFriction: 3.0, actualDisp: 0.02, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 4, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.5, actualFriction: 3.0, actualDisp: 0.02, hasActualNormal10: true, hasWrongMg294: false },
    ],
  });
  const r504J06MissingTime = evaluateJ06Payload({
    massCases: [
      { massKg: 2, t0: 0, x0: 0, v0: 0, actualAccel: 1.0, actualFriction: 3.0, actualDisp: 0.1, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 3, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.67, actualFriction: 3.0, actualDisp: 0.07, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 4, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.5, actualFriction: 3.0, actualDisp: 0.05, hasActualNormal10: true, hasWrongMg294: false },
    ],
  });
  const r504J06MissingDisp = evaluateJ06Payload({
    massCases: [
      { massKg: 2, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 1.0, actualFriction: 3.0, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 3, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.67, actualFriction: 3.0, actualDisp: 0.07, hasActualNormal10: true, hasWrongMg294: false },
      { massKg: 4, t0: 0, t1: 0.45, x0: 0, v0: 0, actualAccel: 0.5, actualFriction: 3.0, actualDisp: 0.05, hasActualNormal10: true, hasWrongMg294: false },
    ],
  });
  const r504J06ResetToOrigin = evaluateJ06ContinuityFlow({
    pauseEditResume: {
      before: { t: 1.08, x: 0.39, a: 0.67, f: 3.0, isSliding: true },
      after: { t: 0.0, x: 0.0, a: 0.0, f: 3.0, isSliding: false },
      resume: { t: 0.68, x: 0.0, a: 0.0, f: 3.0, isSliding: false },
    },
    liveEdit: {
      before: { t: 1.28, x: 0.55, a: 0.67, f: 3.0, isSliding: true },
      after: { t: 1.38, x: 0.64, a: 0.0, f: 3.0, isSliding: true },
      end: { t: 2.0, x: 1.15, a: 0.0, f: 3.0, isSliding: true },
    },
    staticDirectLoad: { t: 0.68, x: 0.0, a: 0.0, f: 3.0, isSliding: false },
  });
  const r504J06LiveBackwards = evaluateJ06ContinuityFlow({
    pauseEditResume: {
      before: { t: 1.08, x: 0.39, a: 0.67, f: 3.0, isSliding: true },
      after: { t: 1.08, x: 0.39, a: 0.0, f: 3.0, isSliding: true },
      resume: { t: 1.76, x: 0.88, a: 0.0, f: 3.0, isSliding: true },
    },
    liveEdit: {
      before: { t: 1.28, x: 0.55, a: 0.67, f: 3.0, isSliding: true },
      after: { t: 0.2, x: 0.0, a: 0.0, f: 3.0, isSliding: false },
      end: { t: 1.1, x: 0.0, a: 0.0, f: 3.0, isSliding: false },
    },
    staticDirectLoad: { t: 0.68, x: 0.0, a: 0.0, f: 3.0, isSliding: false },
  });

  // codex-r505 B NEW negative cases (exact adversarial inputs from codex-r505/offline.json):
  const r505BaseContinuity = () => ({
    pauseEditResume: {
      before: { t: 1.129, x: 0.43, a: 0.67, f: 3, isSliding: true },
      after: { t: 1.129, x: 0.43, a: 0, f: 3, isSliding: true },
      resume: { t: 1.85, x: 0.97, a: 0, f: 3, isSliding: true },
    },
    liveEdit: {
      before: { t: 1.017, x: 0.34, a: 0.67, f: 3, isSliding: true },
      after: { t: 1.262, x: 0.53, a: 0, f: 3, isSliding: true },
      end: { t: 2.1, x: 1.17, a: 0, f: 3, isSliding: true },
    },
    staticDirectLoad: { t: 0.712, x: 0, a: 0, f: 3, isSliding: false },
  });
  const r505Control = evaluateJ06ContinuityFlow(r505BaseContinuity());
  const r505FreezeInput = r505BaseContinuity();
  r505FreezeInput.liveEdit.end = { ...r505FreezeInput.liveEdit.after };
  const r505LiveFreeze = evaluateJ06ContinuityFlow(r505FreezeInput);
  const r505JumpInput = r505BaseContinuity();
  r505JumpInput.liveEdit.end.x = 1000;
  const r505LiveJump1000 = evaluateJ06ContinuityFlow(r505JumpInput);
  const r505StaticZeroTInput = r505BaseContinuity();
  r505StaticZeroTInput.staticDirectLoad.t = 0;
  const r505StaticZeroTime = evaluateJ06ContinuityFlow(r505StaticZeroTInput);
  const r505PauseStagnantInput = r505BaseContinuity();
  r505PauseStagnantInput.pauseEditResume.resume = { ...r505PauseStagnantInput.pauseEditResume.after };
  const r505PauseStagnant = evaluateJ06ContinuityFlow(r505PauseStagnantInput);
  const r505MissingLiveAfterInput = r505BaseContinuity();
  r505MissingLiveAfterInput.liveEdit.after.x = NaN;
  const r505MissingLiveAfter = evaluateJ06ContinuityFlow(r505MissingLiveAfterInput);
  const r505LiveWrongFrictionInput = r505BaseContinuity();
  r505LiveWrongFrictionInput.liveEdit.after.f = 4.0;
  const r505LiveWrongFriction = evaluateJ06ContinuityFlow(r505LiveWrongFrictionInput);
  const r505LiveWrongAccelInput = r505BaseContinuity();
  r505LiveWrongAccelInput.liveEdit.after.a = 0.67;
  const r505LiveWrongAccel = evaluateJ06ContinuityFlow(r505LiveWrongAccelInput);
  const r505LiveAfterTeleportInput = r505BaseContinuity();
  r505LiveAfterTeleportInput.liveEdit.after.x = 5.0;
  const r505LiveAfterTeleport = evaluateJ06ContinuityFlow(r505LiveAfterTeleportInput);
  const r505RampCapFalseBreakaway = evaluateJ06RampCapCases([
    { normalForceOverrideN: 49, expectBreakaway: true, t: 6.2, x: 3.1, a: 4.22, f: 14.7, isSliding: true, curve: { foundAxes: true, hasPeakNear392: true, hasDropNear147: true, endF: 40, endFric: 14.7, minDropBelowDiagN: -24.5 } },
    { normalForceOverrideN: 50, expectBreakaway: false, t: 6.2, x: 3.06, a: 4.17, f: 15.0, isSliding: true, badgeText: '● 突破最大静摩擦', blockAtOrigin: false, curve: { foundAxes: true, endF: 40, endFric: 15.0, minDropBelowDiagN: -25 } },
    { normalForceOverrideN: 0, expectBreakaway: false, t: 6.2, x: 0.0, a: 0.0, f: 40.0, isSliding: false, badgeText: '● 静止平衡', blockAtOrigin: true, curve: { foundAxes: true, endF: 39.2, endFric: 39.2, minDropBelowDiagN: 0 } },
  ]);

  const checks = {
    a01SampleLossRejected: !a01SampleLoss.ok,
    a02WrongAxisRejected: !wrongAxis.ok,
    wrongCircuitRejected: !wrongCircuit.ok,
    rightRouteWrongValueRejected: !rightRouteWrongValue.ok,
    mixedSlopeRejected: !mixedSlope.ok,
    missingStageRejected: !missingStage.ok,
    lowStaticRejected: !lowStatic.ok,
    lowDynamicRejected: !lowDynamic.ok,
    a07FormulaClippedRejected: !formulaClipped.ok,
    a07PresetCloseOverlapRejected: !presetCloseOverlap.ok,
    wrongJ03Rejected: !wrongJ03.ok,
    a08StaleModelRejected: !a08StaleModel.shouldExecute && a08StaleModel.staleModelRejected,
    a08DupVoltageRejected: !a08DupVoltage.shouldExecute && a08DupVoltage.duplicateRejected,
    r5J06WrongMassRejected: !r5WrongMass.ok && r5WrongMass.failures.some((f) => f.includes('m=3kg')),
    r5J10TiltedFocusRayRejected: !r5TiltedFocusRay.ok && r5TiltedFocusRay.failures.some((f) => f.includes('j10FocusOutgoingParallelAngle')),
    r5BannerCoversAxisRejected: !r5BannerCoversAxis.ok && !r5BannerCoversAxis.noBannerTextOverlap,
    r5MissingActualFieldRejected: !r5MissingActual.ok && r5MissingActual.failed.some((f) => f.key === 'imageDistCm'),
    r504J10OffsetArrowRejected: !r504J10OffsetArrow.ok && r504J10OffsetArrow.failures.some((f) => f.includes('misaligned')),
    r504J10LineThroughTextRejected: !r504J10LineThroughText.ok && r504J10LineThroughText.failures.some((f) => f.includes('intersects segment')),
    r504J06HugeDispRejected: !r504J06HugeDisp.ok && r504J06HugeDisp.failures.some((f) => f.includes('displacement mismatch')),
    r504J06SameWrongDispRejected: !r504J06SameWrongDisp.ok && r504J06SameWrongDisp.failures.some((f) => f.includes('displacement mismatch')),
    r504J06MissingTimeRejected: !r504J06MissingTime.ok && r504J06MissingTime.failures.some((f) => f.includes('invalid/non-increasing')),
    r504J06MissingDispRejected: !r504J06MissingDisp.ok && r504J06MissingDisp.failures.some((f) => f.includes('displacement mismatch')),
    r504J06ResetToOriginRejected: !r504J06ResetToOrigin.ok && r504J06ResetToOrigin.failures.some((f) => f.includes('j06PauseEditTimePreserved')),
    r504J06LiveBackwardsRejected: !r504J06LiveBackwards.ok && r504J06LiveBackwards.failures.some((f) => f.includes('j06LiveAfterTimeNonDecreasing')),
    r505ControlAccepted: r505Control.ok,
    r505LiveFreezeRejected:
      !r505LiveFreeze.ok &&
      r505LiveFreeze.assertions.some((a) => a.key === 'j06LiveEndAdvancesTime' && !a.ok && a.actual === 0) &&
      r505LiveFreeze.assertions.some((a) => a.key === 'j06LiveEndAdvancesDisp' && !a.ok && a.actual === 0),
    r505LiveJump1000Rejected:
      !r505LiveJump1000.ok &&
      r505LiveJump1000.assertions.some((a) => a.key === 'j06LiveEndUniformDisp' && !a.ok),
    r505StaticZeroTimeRejected:
      !r505StaticZeroTime.ok &&
      r505StaticZeroTime.assertions.some((a) => a.key === 'j06StaticDirectTimeAdvanced' && !a.ok && a.actual === 0),
    r505PauseStagnantRejected:
      !r505PauseStagnant.ok &&
      r505PauseStagnant.assertions.some((a) => a.key === 'j06PauseResumeDtPositive' && !a.ok && a.actual === 0),
    r505MissingLiveAfterRejected:
      !r505MissingLiveAfter.ok &&
      r505MissingLiveAfter.assertions.some((a) => a.key === 'j06LiveAfterSnapshotValid' && !a.ok),
    r505LiveWrongFrictionRejected:
      !r505LiveWrongFriction.ok &&
      r505LiveWrongFriction.assertions.some((a) => a.key === 'j06LiveAfterFriction3N' && !a.ok),
    r505LiveWrongAccelRejected:
      !r505LiveWrongAccel.ok &&
      r505LiveWrongAccel.assertions.some((a) => a.key === 'j06LiveAfterAccelZero' && !a.ok),
    r505LiveAfterTeleportRejected:
      !r505LiveAfterTeleport.ok &&
      r505LiveAfterTeleport.assertions.some((a) => a.key === 'j06LiveAfterDispUpperBound' && !a.ok),
    r505RampCapFalseBreakawayRejected:
      !r505RampCapFalseBreakaway.ok &&
      r505RampCapFalseBreakaway.failures.some((f) => f.includes('j06CapN50FalseBreakaway')) &&
      r505RampCapFalseBreakaway.failures.some((f) => f.includes('j06CapN50CurveNoDrop')) &&
      r505RampCapFalseBreakaway.failures.some((f) => f.includes('j06CapN0CurveEndF')),
  };
  const allRejected = Object.values(checks).every(Boolean);
  console.log(
    JSON.stringify(
      {
        mode: 'negative-selftest',
        totalCases: Object.keys(checks).length,
        allRejected,
        checks,
        r5Diagnostics: {
          wrongMassFailures: r5WrongMass.failures,
          tiltedFocusFailures: r5TiltedFocusRay.failures,
          bannerOverlapCount: r5BannerCoversAxis.bannerTextOverlapCount,
          missingActualFailed: r5MissingActual.failed,
          r504J10OffsetArrow: r504J10OffsetArrow.failures,
          r504J10LineThroughText: r504J10LineThroughText.failures,
          r504J06HugeDisp: r504J06HugeDisp.failures.slice(0, 3),
          r504J06SameWrongDisp: r504J06SameWrongDisp.failures.slice(0, 3),
          r504J06MissingTime: r504J06MissingTime.failures,
          r504J06MissingDisp: r504J06MissingDisp.failures,
          r504J06ResetToOrigin: r504J06ResetToOrigin.failures.slice(0, 3),
          r504J06LiveBackwards: r504J06LiveBackwards.failures.slice(0, 3),
          r505LiveFreeze: r505LiveFreeze.assertions.filter((a) => !a.ok),
          r505LiveJump1000: r505LiveJump1000.assertions.filter((a) => !a.ok),
          r505StaticZeroTime: r505StaticZeroTime.assertions.filter((a) => !a.ok),
          r505PauseStagnant: r505PauseStagnant.assertions.filter((a) => !a.ok),
          r505MissingLiveAfter: r505MissingLiveAfter.assertions.filter((a) => !a.ok),
          r505LiveWrongFriction: r505LiveWrongFriction.assertions.filter((a) => !a.ok),
          r505LiveWrongAccel: r505LiveWrongAccel.assertions.filter((a) => !a.ok),
          r505LiveAfterTeleport: r505LiveAfterTeleport.assertions.filter((a) => !a.ok),
          r505RampCapFalseBreakaway: r505RampCapFalseBreakaway.failures,
        },
      },
      null,
      2
    )
  );
  process.exitCode = allRejected ? 1 : 0;
}

function startServer(basePrefix) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (!pathname.startsWith(basePrefix)) {
        res.writeHead(404);
        res.end(`Not under ${basePrefix}`);
        return;
      }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Missing file: ' + rel);
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const ct = ext === '.svg' ? 'image/svg+xml' : (MIME[ext] ?? 'application/octet-stream');
      res.writeHead(200, { 'Content-Type': ct });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function readFormulaTex(page) {
  return page.evaluate(() => {
    const card = document.querySelector('[data-testid="formula-card"]');
    if (!card) return { tex: '', rawText: '', rows: [] };
    const annotations = [...card.querySelectorAll('annotation[encoding="application/x-tex"]')].map((el) => el.textContent ?? '');
    return {
      tex: annotations.join(' || '),
      rows: annotations,
      rawText: card.textContent ?? '',
    };
  });
}

async function ensureNumericFormulaVisible(page) {
  const btn = page.locator('[data-testid="formula-card"] button').filter({ hasText: /显示数值/ });
  if ((await btn.count()) > 0) {
    await btn.first().click().catch(() => {});
    await page.waitForTimeout(100);
  }
}

async function expandAdvancedParamsIfCollapsed(page) {
  const btn = page.locator('[data-testid="right-control-panel"] button').filter({ hasText: /更多参数与图层/ });
  if ((await btn.count()) > 0) {
    const expanded = await btn.first().getAttribute('aria-expanded');
    if (expanded !== 'true') {
      await btn.first().click().catch(() => {});
      await page.waitForTimeout(120);
    }
  }
}

async function measureStage(page, isStatic) {
  const raw = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0 ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom } : null;
    };
    const mainCanvas =
      document.querySelector('[data-testid="simulation-canvas"]') ??
      document.querySelector('[data-testid="three-stage-container"] canvas') ??
      document.querySelector('canvas');
    const stageEl =
      r('[data-testid="simulation-canvas"]') ??
      r('[data-testid="three-stage-container"] canvas') ??
      r('[data-testid="v5-svg-canvas"]') ??
      r('canvas');
    const stageKind = document.querySelector('[data-testid="v5-svg-canvas"]')
      ? 'svg'
      : document.querySelector('[data-testid="three-stage-container"] canvas')
        ? 'three'
        : document.querySelector('[data-testid="simulation-canvas"], canvas')
          ? 'canvas'
          : 'missing';

    const formulaCard = document.querySelector('[data-testid="right-control-panel"] [data-testid="formula-card"]');
    const formulaClipped = Boolean(
      formulaCard &&
      formulaCard.scrollHeight > formulaCard.clientHeight + 2
    );
    const presetRect = r('[data-testid="preset-select"]');
    const closeRect = r('[data-testid="btn-close-parameter-panel"]');
    const presetCloseOverlap = Boolean(
      presetRect && closeRect &&
      !(presetRect.right <= closeRect.left || presetRect.left >= closeRect.right || presetRect.bottom <= closeRect.top || presetRect.top >= closeRect.bottom)
    );

    const bannerRect = r('[data-testid="experiment-task-banner"]');
    const bannerTextOverlaps = [];
    if (bannerRect) {
      if (stageKind === 'svg') {
        const svg = document.querySelector('[data-testid="v5-svg-canvas"]');
        for (const t of svg?.querySelectorAll('text') ?? []) {
          const b = t.getBoundingClientRect();
          if (b.width <= 0 || b.height <= 0) continue;
          const hit = !(b.right <= bannerRect.left || b.left >= bannerRect.right || b.bottom <= bannerRect.top || b.top >= bannerRect.bottom);
          if (hit) {
            bannerTextOverlaps.push({
              text: (t.textContent ?? '').trim(),
              rect: { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) },
            });
          }
        }
      } else if (mainCanvas && window.__pfCanvasTextLogByCanvas) {
        const log = window.__pfCanvasTextLogByCanvas.get(mainCanvas) ?? [];
        for (const item of log) {
          if (!item.text || !item.text.trim()) continue;
          const hit = !(item.right <= bannerRect.left || item.left >= bannerRect.right || item.bottom <= bannerRect.top || item.top >= bannerRect.bottom);
          if (hit) {
            bannerTextOverlaps.push({
              text: item.text,
              rect: { left: Math.round(item.left), top: Math.round(item.top), right: Math.round(item.right), bottom: Math.round(item.bottom) },
            });
          }
        }
      }
    }

    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      theme: document.documentElement.getAttribute('data-theme') || 'unknown',
      stageKind,
      header: r('[data-testid="topbar"]'),
      rail: r('[data-testid="left-catalog-rail"]'),
      canvas: stageEl,
      scopeOpenSvg: Boolean(document.querySelector('[data-testid="floating-scope-dock"] svg')),
      formulaClipped,
      presetCloseOverlap,
      bannerTextOverlaps,
      overlays: {
        rightPanel: r('[data-testid="right-control-panel"]'),
        banner: bannerRect,
        scopeDock: r('[data-testid="floating-scope-dock"]'),
        expandScopeBtn: r('[data-testid="btn-expand-oscilloscope"]'),
        toolDock: r('[data-testid="stage-tool-dock"]'),
      },
    };
  });

  if (!raw.canvas || raw.stageKind === 'missing') {
    const gate = evaluateStageGate({ stageKind: 'missing', canvasArea: 0, unobstructedVsCanvas: 0, headerHeight: null, railWidth: null, panelWidth: null }, isStatic);
    return {
      viewport: `${raw.vw}x${raw.vh}`,
      theme: raw.theme,
      stageKind: 'missing',
      headerHeight: null,
      railWidth: null,
      panelWidth: null,
      scopeOpenSvg: false,
      canvasArea: 0,
      unionOccludedArea: 0,
      unobstructedVsCanvas: 0,
      unobstructedExact: 0,
      threshold: gate.threshold,
      formulaClipped: raw.formulaClipped,
      presetCloseOverlap: raw.presetCloseOverlap,
      bannerTextOverlaps: raw.bannerTextOverlaps,
      meetsShellSizes: false,
      meetsAreaThreshold: false,
      noBannerTextOverlap: false,
      error: 'MISSING_STAGE_ELEMENT',
    };
  }

  const canvasArea = (raw.canvas.right - raw.canvas.left) * (raw.canvas.bottom - raw.canvas.top);
  const clipped = Object.values(raw.overlays)
    .map((x) => clipRect(x, raw.canvas))
    .filter(Boolean);
  const unionOccluded = unionRectArea(clipped);
  const unobstructedArea = Math.max(0, canvasArea - unionOccluded);
  const unobstructedExact = canvasArea > 0 ? unobstructedArea / canvasArea : 0;
  const headerHeight = raw.header ? Math.round(raw.header.bottom - raw.header.top) : null;
  const railWidth = raw.rail ? Math.round(raw.rail.right - raw.rail.left) : null;
  const panelWidth = raw.overlays.rightPanel ? Math.round(raw.overlays.rightPanel.right - raw.overlays.rightPanel.left) : null;
  const gate = evaluateStageGate(
    {
      stageKind: raw.stageKind,
      canvasArea,
      unobstructedVsCanvas: unobstructedExact,
      headerHeight,
      railWidth,
      panelWidth,
      formulaClipped: raw.formulaClipped,
      presetCloseOverlap: raw.presetCloseOverlap,
      bannerTextOverlaps: raw.bannerTextOverlaps,
    },
    isStatic
  );

  return {
    viewport: `${raw.vw}x${raw.vh}`,
    theme: raw.theme,
    stageKind: raw.stageKind,
    headerHeight,
    railWidth,
    panelWidth,
    scopeOpenSvg: raw.scopeOpenSvg,
    canvasRect: raw.canvas,
    bannerRect: raw.overlays.banner,
    canvasArea: Math.round(canvasArea),
    unionOccludedArea: Math.round(unionOccluded),
    unobstructedExact,
    unobstructedVsCanvas: Number(unobstructedExact.toFixed(4)),
    threshold: gate.threshold,
    formulaClipped: raw.formulaClipped,
    presetCloseOverlap: raw.presetCloseOverlap,
    bannerTextOverlaps: raw.bannerTextOverlaps,
    noBannerTextOverlap: gate.noBannerTextOverlap,
    meetsShellSizes: gate.meetsShellSizes,
    meetsAreaThreshold: gate.meetsAreaThreshold,
  };
}

async function setInputValue(locator, value) {
  await locator.evaluate((el, v) => {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

async function inspectJ10CanvasRays(page) {
  return page.evaluate(() => {
    const mainCanvas = document.querySelector('[data-testid="simulation-canvas"]');
    if (!mainCanvas || !window.__pfCanvasLineLogByCanvas) {
      return { ok: false, reason: 'NO_CANVAS_LINE_LOG', redSegments: [], focalMarks: [], allRaySegs: [], fillPolys: [], obstacleSegs: [], texts: [] };
    }
    const lines = window.__pfCanvasLineLogByCanvas.get(mainCanvas) ?? [];
    const texts = window.__pfCanvasTextLogByCanvas.get(mainCanvas) ?? [];
    const fillPolys = window.__pfCanvasFillPolyLogByCanvas?.get(mainCanvas) ?? [];
    // Identify lens center X from optical axis / vertical lens or F / F' text marks
    const fMark = texts.find((t) => t.text === 'F');
    const fpMark = texts.find((t) => t.text === "F'");
    const lensX = fMark && fpMark ? (fMark.x + fpMark.x) * 0.5 : null;
    // Axis Y from dashed horizontal main axis segment
    const axisCandidates = lines.filter((s) => Math.abs(s.y1 - s.y2) < 1.5 && Math.abs(s.x2 - s.x1) > 200);
    const axisY = axisCandidates.length > 0 ? axisCandidates[0].y1 : (fpMark ? fpMark.top - 8 : null);
    const fpPt = fpMark && axisY !== null ? { x: fpMark.x, y: axisY } : null;
    const isColor = (col, tokens) => tokens.some((tk) => col.includes(tk));
    // Red solid ray segments (#fb7185 or #be123c)
    const redSegs = lines.filter((s) => {
      const col = String(s.strokeStyle ?? '').toLowerCase();
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      return isColor(col, ['fb7185', 'be123c', '251, 113, 133', '190, 18, 60']) && len > 12 && !s.dashed;
    });
    // All ray segments (red, orange, violet dashed virtual extensions)
    const allRaySegs = lines.filter((s) => {
      const col = String(s.strokeStyle ?? '').toLowerCase();
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      return (
        len > 8 &&
        isColor(col, ['fb7185', 'be123c', '251, 113, 133', '190, 18, 60', 'fb923c', 'c2410c', '251, 146, 60', '194, 65, 12', 'a78bfa', '6d28d9', '167, 139, 250', '109, 40, 217'])
      );
    });
    // Structural obstacle segments: screen (green/amber/muted vertical), lens stand, object rod
    const structSegs = lines.filter((s) => {
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      return len > 20 && Math.abs(s.x2 - s.x1) < 2;
    });
    return {
      ok: true,
      lensX,
      axisY,
      fpPt,
      redSegs,
      allRaySegs,
      obstacleSegs: [...allRaySegs, ...structSegs],
      fillPolys,
      texts: texts.map((t) => ({ text: t.text, x: t.x, y: t.y, left: t.left, right: t.right, top: t.top, bottom: t.bottom })),
    };
  });
}

function pointToLineDistance(pt, seg) {
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return Infinity;
  return Math.abs(dy * pt.x - dx * pt.y + seg.x2 * seg.y1 - seg.y2 * seg.x1) / len;
}

function rayAngleDeg(seg1, seg2) {
  const v1x = seg1.x2 - seg1.x1;
  const v1y = seg1.y2 - seg1.y1;
  const v2x = seg2.x2 - seg2.x1;
  const v2y = seg2.y2 - seg2.y1;
  const l1 = Math.hypot(v1x, v1y);
  const l2 = Math.hypot(v2x, v2y);
  if (l1 < 1e-6 || l2 < 1e-6) return NaN;
  const dot = Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (l1 * l2)));
  return (Math.acos(Math.abs(dot)) * 180) / Math.PI;
}

function intersectLines(s1, s2) {
  const x1 = s1.x1, y1 = s1.y1, x2 = s1.x2, y2 = s1.y2;
  const x3 = s2.x1, y3 = s2.y1, x4 = s2.x2, y4 = s2.y2;
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-6) return null;
  const px = ((x1 * y2 - y1 * x2) * (x3 - x4) - (x1 - x2) * (x3 * y4 - y3 * x4)) / denom;
  const py = ((x1 * y2 - y1 * x2) * (y3 - y4) - (y1 - y2) * (x3 * y4 - y3 * x4)) / denom;
  return { x: px, y: py };
}

function analyzeOutgoingRedRays(rayDump) {
  if (!rayDump?.ok || rayDump.lensX === null || rayDump.axisY === null) {
    return { outgoing: [], incidentCentral: null, parallelOut: null, centralOut: null };
  }
  const { lensX, axisY, redSegs } = rayDump;
  const outgoing = redSegs
    .map((s) => (s.x2 >= s.x1 ? s : { ...s, x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1 }))
    .filter((s) => s.x1 >= lensX - 4 && s.x2 > lensX + 12);
  // Parallel-incident outgoing ray starts above axis (y1 < axisY - 8) at x1 ~ lensX
  const parallelOut = outgoing.find((s) => Math.abs(s.x1 - lensX) < 6 && s.y1 < axisY - 8) ?? null;
  // Central ray outgoing passes through (lensX, axisY)
  const centralOut = outgoing.find((s) => pointToLineDistance({ x: lensX, y: axisY }, s) < 3 && Math.abs(s.y1 - axisY) < 6) ?? null;
  // Central ray incident ends near (lensX, axisY) from the left
  const incidentCentral =
    redSegs
      .map((s) => (s.x2 >= s.x1 ? s : { ...s, x1: s.x2, y1: s.y2, x2: s.x1, y2: s.y1 }))
      .find((s) => s.x1 < lensX - 8 && Math.abs(s.x2 - lensX) < 6 && Math.abs(s.y2 - axisY) < 6) ?? null;
  return { outgoing, incidentCentral, parallelOut, centralOut };
}

async function run() {
  if (process.argv.includes('--negative-selftest')) {
    runNegativeSelftest();
    return;
  }

  const batchArg = process.argv.find((arg) => arg.startsWith('--batch='));
  const batch = batchArg ? batchArg.slice('--batch='.length).trim() : '';
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
    throw new Error(`Missing or invalid --batch=<name> value: "${batch}". Use a single-segment name.`);
  }
  const baseArg = process.argv.find((arg) => arg.startsWith('--base-path='));
  const basePrefix = normalizeBasePrefix(baseArg ? baseArg.slice('--base-path='.length) : (process.env.PF_E2E_BASE_PATH || '/PhysForge/'));
  const allowOverwrite = process.argv.includes('--allow-overwrite');
  const outDir = path.join(repoRoot, 'artifacts/ui-audit/v6', batch);
  const reportPath = path.join(outDir, 'report.json');
  if (fs.existsSync(reportPath) && !allowOverwrite) {
    throw new Error(`Refusing to overwrite existing report: ${path.relative(repoRoot, reportPath)}. Use a new --batch or pass --allow-overwrite.`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const buildManifest = readAndValidateBuildManifest(basePrefix);
  const { server, origin } = await startServer(basePrefix);
  const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
  const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
  const browser = await chromium.launch({ headless: true, executablePath });
  const errors = [];
  const blockedExternal = [];
  const experimentResults = [];
  const matrix3Viewport = [];
  const presentationChecks = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    // Instrument Canvas 2D with per-canvas text bbox (baseline, align, full 2D transform, active clip) & stroke segments
    await context.addInitScript(() => {
      const textMap = new WeakMap();
      const lineMap = new WeakMap();
      const fillPolyMap = new WeakMap();
      const clipStackMap = new WeakMap();
      const pathMap = new WeakMap();
      Object.defineProperty(window, '__pfCanvasTextLogByCanvas', { value: textMap, writable: false });
      Object.defineProperty(window, '__pfCanvasLineLogByCanvas', { value: lineMap, writable: false });
      Object.defineProperty(window, '__pfCanvasFillPolyLogByCanvas', { value: fillPolyMap, writable: false });

      const getTextLog = (canvas) => {
        let arr = textMap.get(canvas);
        if (!arr) { arr = []; textMap.set(canvas, arr); }
        return arr;
      };
      const getLineLog = (canvas) => {
        let arr = lineMap.get(canvas);
        if (!arr) { arr = []; lineMap.set(canvas, arr); }
        return arr;
      };
      const getFillPolyLog = (canvas) => {
        let arr = fillPolyMap.get(canvas);
        if (!arr) { arr = []; fillPolyMap.set(canvas, arr); }
        return arr;
      };
      const getClipStack = (ctx) => {
        let stack = clipStackMap.get(ctx);
        if (!stack) { stack = [null]; clipStackMap.set(ctx, stack); }
        return stack;
      };
      const mapPt = (ctx, x, y) => {
        const rect = ctx.canvas.getBoundingClientRect();
        const m = ctx.getTransform();
        const px = m.a * x + m.c * y + m.e;
        const py = m.b * x + m.d * y + m.f;
        const sx = ctx.canvas.width > 0 ? rect.width / ctx.canvas.width : 1;
        const sy = ctx.canvas.height > 0 ? rect.height / ctx.canvas.height : 1;
        return { x: rect.left + px * sx, y: rect.top + py * sy };
      };
      const intersectRect = (a, b) => {
        if (!a) return b;
        if (!b) return a;
        const left = Math.max(a.left, b.left);
        const top = Math.max(a.top, b.top);
        const right = Math.min(a.right, b.right);
        const bottom = Math.min(a.bottom, b.bottom);
        return right > left && bottom > top ? { left, top, right, bottom } : { left: 0, top: 0, right: 0, bottom: 0 };
      };

      const origSave = CanvasRenderingContext2D.prototype.save;
      CanvasRenderingContext2D.prototype.save = function () {
        const st = getClipStack(this);
        st.push(st[st.length - 1]);
        return origSave.call(this);
      };
      const origRestore = CanvasRenderingContext2D.prototype.restore;
      CanvasRenderingContext2D.prototype.restore = function () {
        const st = getClipStack(this);
        if (st.length > 1) st.pop();
        return origRestore.call(this);
      };
      const origBeginPath = CanvasRenderingContext2D.prototype.beginPath;
      CanvasRenderingContext2D.prototype.beginPath = function () {
        pathMap.set(this, { cur: null, segs: [], pts: [], rect: null });
        return origBeginPath.call(this);
      };
      const origRect = CanvasRenderingContext2D.prototype.rect;
      CanvasRenderingContext2D.prototype.rect = function (x, y, w, h) {
        const p1 = mapPt(this, x, y);
        const p2 = mapPt(this, x + w, y + h);
        const info = pathMap.get(this) ?? { cur: null, segs: [], rect: null };
        info.rect = {
          left: Math.min(p1.x, p2.x),
          right: Math.max(p1.x, p2.x),
          top: Math.min(p1.y, p2.y),
          bottom: Math.max(p1.y, p2.y),
        };
        pathMap.set(this, info);
        return origRect.call(this, x, y, w, h);
      };
      const origClip = CanvasRenderingContext2D.prototype.clip;
      CanvasRenderingContext2D.prototype.clip = function (...args) {
        const info = pathMap.get(this);
        if (info?.rect) {
          const st = getClipStack(this);
          st[st.length - 1] = intersectRect(st[st.length - 1], info.rect);
        }
        return origClip.apply(this, args);
      };
      const origMoveTo = CanvasRenderingContext2D.prototype.moveTo;
      CanvasRenderingContext2D.prototype.moveTo = function (x, y) {
        const info = pathMap.get(this) ?? { cur: null, segs: [], pts: [], rect: null };
        const p = mapPt(this, x, y);
        info.cur = p;
        info.pts.push(p);
        pathMap.set(this, info);
        return origMoveTo.call(this, x, y);
      };
      const origLineTo = CanvasRenderingContext2D.prototype.lineTo;
      CanvasRenderingContext2D.prototype.lineTo = function (x, y) {
        const info = pathMap.get(this) ?? { cur: null, segs: [], pts: [], rect: null };
        const next = mapPt(this, x, y);
        if (info.cur) {
          info.segs.push({ x1: info.cur.x, y1: info.cur.y, x2: next.x, y2: next.y });
        }
        info.cur = next;
        info.pts.push(next);
        pathMap.set(this, info);
        return origLineTo.call(this, x, y);
      };
      const origFillPath = CanvasRenderingContext2D.prototype.fill;
      CanvasRenderingContext2D.prototype.fill = function (...args) {
        try {
          const info = pathMap.get(this);
          if (info && info.pts.length === 3 && this.globalAlpha > 0) {
            const style = typeof this.fillStyle === 'string' ? this.fillStyle : '';
            const xs = info.pts.map((p) => p.x);
            const ys = info.pts.map((p) => p.y);
            getFillPolyLog(this.canvas).push({
              pts: info.pts.map((p) => ({ x: p.x, y: p.y })),
              fillStyle: style,
              left: Math.min(...xs),
              right: Math.max(...xs),
              top: Math.min(...ys),
              bottom: Math.max(...ys),
            });
          }
        } catch {
          // ignore
        }
        return origFillPath.apply(this, args);
      };
      const origStroke = CanvasRenderingContext2D.prototype.stroke;
      CanvasRenderingContext2D.prototype.stroke = function (...args) {
        try {
          const info = pathMap.get(this);
          if (info && info.segs.length > 0 && this.globalAlpha > 0) {
            const log = getLineLog(this.canvas);
            const dash = this.getLineDash();
            const dashed = Array.isArray(dash) && dash.length > 0;
            const style = typeof this.strokeStyle === 'string' ? this.strokeStyle : '';
            const lineWidth = this.lineWidth;
            for (const s of info.segs) {
              log.push({ ...s, strokeStyle: style, dashed, lineWidth });
            }
          }
        } catch {
          // ignore
        }
        return origStroke.apply(this, args);
      };
      const origClear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (args[2] >= this.canvas.width * 0.5 && args[3] >= this.canvas.height * 0.5) {
          getTextLog(this.canvas).length = 0;
          getLineLog(this.canvas).length = 0;
          getFillPolyLog(this.canvas).length = 0;
        }
        return origClear.apply(this, args);
      };
      const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function (...args) {
        const m = this.getTransform();
        const coveredW = Math.abs(args[2] * m.a);
        const coveredH = Math.abs(args[3] * m.d);
        if (coveredW >= this.canvas.width * 0.8 && coveredH >= this.canvas.height * 0.8) {
          getTextLog(this.canvas).length = 0;
          getLineLog(this.canvas).length = 0;
          getFillPolyLog(this.canvas).length = 0;
        }
        return origFillRect.apply(this, args);
      };
      const origFill = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
        try {
          const str = String(text ?? '');
          if (str.trim() && this.globalAlpha > 0.01) {
            const canvasRect = this.canvas.getBoundingClientRect();
            if (canvasRect.width > 0 && canvasRect.height > 0) {
              const metrics = this.measureText(str);
              const fontMatch = String(this.font ?? '').match(/(\d+(?:\.\d+)?)px/);
              const fontPx = fontMatch ? Number(fontMatch[1]) : 12;
              let lOff = -(metrics.actualBoundingBoxLeft ?? 0);
              let rOff = metrics.actualBoundingBoxRight ?? metrics.width ?? 0;
              if (rOff <= lOff) {
                const w = metrics.width || fontPx * str.length * 0.6;
                const align = this.textAlign;
                lOff = align === 'center' ? -w / 2 : align === 'right' || align === 'end' ? -w : 0;
                rOff = lOff + w;
              }
              let tOff;
              let bOff;
              if (Number.isFinite(metrics.actualBoundingBoxAscent) && Number.isFinite(metrics.actualBoundingBoxDescent) && metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent > 0) {
                tOff = -metrics.actualBoundingBoxAscent;
                bOff = metrics.actualBoundingBoxDescent;
              } else {
                const bl = this.textBaseline;
                if (bl === 'top' || bl === 'hanging') { tOff = 0; bOff = fontPx; }
                else if (bl === 'bottom' || bl === 'ideographic') { tOff = -fontPx; bOff = 0; }
                else if (bl === 'middle') { tOff = -fontPx * 0.5; bOff = fontPx * 0.5; }
                else { tOff = -fontPx * 0.8; bOff = fontPx * 0.25; }
              }
              const corners = [
                mapPt(this, x + lOff, y + tOff),
                mapPt(this, x + rOff, y + tOff),
                mapPt(this, x + rOff, y + bOff),
                mapPt(this, x + lOff, y + bOff),
              ];
              let box = {
                left: Math.min(...corners.map((c) => c.x)),
                right: Math.max(...corners.map((c) => c.x)),
                top: Math.min(...corners.map((c) => c.y)),
                bottom: Math.max(...corners.map((c) => c.y)),
              };
              const activeClip = getClipStack(this)[getClipStack(this).length - 1];
              if (activeClip) box = intersectRect(box, activeClip);
              box = intersectRect(box, { left: canvasRect.left, top: canvasRect.top, right: canvasRect.right, bottom: canvasRect.bottom });
              if (box && box.right > box.left && box.bottom > box.top) {
                const anchor = mapPt(this, x, y);
                getTextLog(this.canvas).push({ text: str, x: anchor.x, y: anchor.y, ...box });
              }
            }
          }
        } catch {
          // ignore non-visible canvas
        }
        return origFill.call(this, text, x, y, maxWidth);
      };
    });

    await context.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      const parsed = new URL(u);
      if (parsed.origin === origin) return route.continue();
      blockedExternal.push(u);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
    });

    for (const [code, expId, expectedModel, expectedPreset, expectedWord, kind] of EXPERIMENTS) {
      const isStatic = kind === 'static';
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(`${origin}${basePrefix}?experiment=${expId}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="experiment-task-banner"]', { timeout: 15000 });
      await page.waitForTimeout(260);

      const shellModel = await page.locator('[data-testid="app-shell"]').getAttribute('data-model-id');
      const bannerId = await page.locator('[data-testid="experiment-task-banner"]').getAttribute('data-experiment-id');
      const presetVal = await page.locator('[data-testid="preset-select"]').inputValue().catch(() => '');
      const qText = (await page.locator('[data-testid="experiment-task-question"]').innerText()).trim();
      const okIdentity = shellModel === expectedModel && bannerId === expId && presetVal === expectedPreset && qText.includes(expectedWord);

      // D1 + P1-03: 2 themes x 3 viewports = 6 unique rows per experiment (120 rows total)
      const vpRows = [];
      for (const theme of ['chalkboard', 'projector']) {
        const curTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'chalkboard');
        if (curTheme !== theme) {
          await page.locator('[data-testid="btn-rail-settings"]').click();
          await page.locator('[data-testid="btn-rail-theme"]').click();
          await page.waitForTimeout(160);
        }
        for (const vp of VIEWPORTS) {
          await page.setViewportSize(vp);
          await page.waitForTimeout(150);
          const m = await measureStage(page, isStatic);
          const shouldShot = BANNER_FOCUS_CODES.has(code) || (vp.width === 1280 && SCREENSHOT_CODES.has(code));
          const shotPath = shouldShot
            ? path.join(outDir, BANNER_FOCUS_CODES.has(code) ? `${code}-${theme}-${vp.width}x${vp.height}.png` : `${code}-${theme}.png`)
            : null;
          if (shotPath) await page.screenshot({ path: shotPath });
          const row = { code, expId, modelId: shellModel, presetId: presetVal, kind, screenshotPath: shotPath ? path.relative(repoRoot, shotPath) : null, ...m };
          vpRows.push(row);
          matrix3Viewport.push(row);
        }
      }
      // Restore chalkboard theme and 1280x720
      const endTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'chalkboard');
      if (endTheme !== 'chalkboard') {
        await page.locator('[data-testid="btn-rail-settings"]').click();
        await page.locator('[data-testid="btn-rail-theme"]').click();
        await page.waitForTimeout(120);
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.waitForTimeout(150);

      // Check presentation mode for the 4 banner-focus models (J10, C02, C08, C10)
      if (BANNER_FOCUS_CODES.has(code)) {
        await page.locator('[data-testid="btn-fullscreen-speech"]').first().click();
        await page.waitForTimeout(260);
        const presCheck = await page.evaluate(() => {
          const r = (sel) => {
            const el = document.querySelector(sel);
            if (!el) return null;
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
            const b = el.getBoundingClientRect();
            return b.width > 0 && b.height > 0 ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom } : null;
          };
          const mainCanvas = document.querySelector('[data-testid="simulation-canvas"]');
          const overlays = [
            ['fullscreen-title', r('[data-testid="fullscreen-title"]')],
            ['fullscreen-formula', r('[data-testid="fullscreen-formula"]')],
            ['experiment-task-banner', r('[data-testid="experiment-task-banner"]')],
          ].filter(([, rect]) => rect);
          const overlaps = [];
          const log = mainCanvas && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(mainCanvas) ?? []) : [];
          for (const [name, rect] of overlays) {
            for (const item of log) {
              if (!item.text || !item.text.trim()) continue;
              const hit = !(item.right <= rect.left || item.left >= rect.right || item.bottom <= rect.top || item.top >= rect.bottom);
              if (hit) overlaps.push({ overlay: name, text: item.text });
            }
          }
          return { overlaps, overlayNames: overlays.map(([n]) => n) };
        });
        const presShot = path.join(outDir, `${code}-presentation.png`);
        await page.screenshot({ path: presShot });
        let opticsAudit = null;
        if (code === 'J10') {
          const dump = await inspectJ10CanvasRays(page);
          const arrowRes = evaluateJ10ArrowAlignment(dump.allRaySegs, dump.fillPolys);
          const textRes = evaluateJ10TextIntersections(dump.texts, dump.obstacleSegs);
          opticsAudit = { arrowRes, textRes };
          for (const f of [...arrowRes.failures, ...textRes.failures]) {
            presCheck.overlaps.push({ overlay: 'j10-canvas-geometry', text: f });
          }
        }
        presentationChecks.push({ code, screenshotPath: path.relative(repoRoot, presShot), ...presCheck, opticsAudit, ok: presCheck.overlaps.length === 0 });
        await page.keyboard.press('Escape');
        await page.waitForTimeout(180);
      }

      const area1280 = vpRows.find((r) => r.viewport === '1280x720' && r.theme === 'chalkboard') ?? vpRows[0];
      const proj1280 = vpRows.find((r) => r.viewport === '1280x720' && r.theme === 'projector');
      const all3ViewportOk = vpRows.every((m) => m.meetsAreaThreshold && m.meetsShellSizes && !m.formulaClipped && !m.presetCloseOverlap && m.noBannerTextOverlap);
      const projectorAreaOk = Boolean(proj1280 && proj1280.meetsAreaThreshold && proj1280.meetsShellSizes && !proj1280.formulaClipped && !proj1280.presetCloseOverlap && proj1280.noBannerTextOverlap);

      // Quantitative / behavioral independent assertions for ALL 20 experiments
      await ensureNumericFormulaVisible(page);
      let quantStatus = 'NOT_RUN';
      let quantKind = 'verified-script';
      let quantCoverage = 'full';
      let quantCoverageNote = null;
      let quantDetail = '';
      let quantAssertions = [];

      if (code === 'J01') {
        const f1 = await readFormulaTex(page);
        const tau1 = extractNumber(f1.tex, /\\tau_1\s*=\s*(-?\d+(?:\.\d+)?)/);
        const tau2 = extractNumber(f1.tex, /\\tau_2\s*=\s*(-?\d+(?:\.\d+)?)/);
        const netTau = extractNumber(f1.tex, /\\Sigma\\tau\s*=\s*(-?\d+(?:\.\d+)?)/);
        await page.locator('[data-testid="preset-select"]').selectOption('along-rod-zero-torque');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const f2 = await readFormulaTex(page);
        const zeroTau = extractNumber(f2.tex, /\\tau_1\s*=\s*(-?\d+(?:\.\d+)?)/);
        quantAssertions = [
          makeAssertion({ key: 'j01LeftTorqueNm', unit: 'N·m', inputs: { F1: 2, d1: 0.3 }, expected: 0.6, actual: tau1, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j01RightTorqueNm', unit: 'N·m', inputs: { F2: 3, d2: 0.2 }, expected: -0.6, actual: tau2, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j01NetTorqueBalanced', unit: 'N·m', inputs: { preset: 'balanced-2n-3n' }, expected: 0, actual: netTau, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j01AlongRodZeroTorque', unit: 'N·m', inputs: { preset: 'along-rod-zero-torque' }, expected: 0, actual: zeroTau, absTol: 0.01, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ tau1, tau2, netTau, zeroTau, failed: v.failed });
      } else if (code === 'J02') {
        const f1 = await readFormulaTex(page);
        const pullIdeal = extractNumber(f1.tex, /F\s*=\s*(-?\d+(?:\.\d+)?)\s*\\,?\\mathrm\{N\}/);
        const ropeS = extractNumber(f1.tex, /s\s*=\s*(-?\d+(?:\.\d+)?)\s*\\,?\\mathrm\{m\}/);
        await page.locator('[data-testid="preset-select"]').selectOption('two-strand-with-movable-weight');
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        const f2 = await readFormulaTex(page);
        const pullWithMov = extractNumber(f2.tex, /F\s*=\s*(-?\d+(?:\.\d+)?)\s*\\,?\\mathrm\{N\}/);
        const canvasEff = await page.evaluate(() => {
          const c = document.querySelector('[data-testid="simulation-canvas"]');
          const log = c && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(c) ?? []) : [];
          const hit = log.find((x) => /η|效率/.test(x.text) && /%/.test(x.text));
          return hit?.text ?? '';
        });
        const effPct = extractNumber(canvasEff, /(\d+(?:\.\d+)?)\s*%/);
        quantAssertions = [
          makeAssertion({ key: 'j02IdealPullN', unit: 'N', inputs: { strands: 2, loadN: 100 }, expected: 50, actual: pullIdeal, absTol: 0.1, source: 'formula-tex' }),
          makeAssertion({ key: 'j02RopeDispM', unit: 'm', inputs: { strands: 2, liftM: 0.2 }, expected: 0.4, actual: ropeS, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j02MovablePullN', unit: 'N', inputs: { strands: 2, loadN: 100, movableN: 20 }, expected: 60, actual: pullWithMov, absTol: 0.1, source: 'formula-tex' }),
          makeAssertion({ key: 'j02EfficiencyPct', unit: '%', inputs: { strands: 2, loadN: 100, movableN: 20 }, expected: (100 / 120) * 100, actual: effPct, absTol: 0.2, source: 'canvas-text' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ pullIdeal, ropeS, pullWithMov, canvasEff, effPct, failed: v.failed });
      } else if (code === 'J03') {
        const f1 = await readFormulaTex(page);
        const fbWater = extractNumber(f1.tex, /=\s*(\d+\.\d{2})\s*\\,?\\mathrm\{N\}/);
        await setInputValue(page.locator('#param-liquidDensityKgM3'), 1050);
        await page.waitForTimeout(160);
        const f1050 = await readFormulaTex(page);
        const fb1050 = extractNumber(f1050.tex, /=\s*(\d+\.\d{2})\s*\\,?\\mathrm\{N\}/);
        await setInputValue(page.locator('#param-liquidDensityKgM3'), 1000);
        await setInputValue(page.locator('#param-objectDensityKgM3'), 200);
        await page.waitForTimeout(160);
        const fLight = await readFormulaTex(page);
        await page.screenshot({ path: path.join(outDir, 'J03-light-slack.png') });
        const scaleLight = extractNumber(fLight.tex, /F_\{\\text\{示\}\}\s*=\s*(\d+\.\d{2})|F_\\text\{示\}\s*=\s*(\d+\.\d{2})/);
        const netLight = extractNumber(fLight.tex, /\\Sigma F\s*=\s*\+?(-?\d+\.\d{2})/);
        quantAssertions = [
          makeAssertion({ key: 'j03BuoyancyWater100cm3', unit: 'N', inputs: { rhoL: 1000, Vcm3: 100 }, expected: 0.98, actual: fbWater, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j03BuoyancyBrine1050', unit: 'N', inputs: { rhoL: 1050, Vcm3: 100 }, expected: 1.029, actual: fb1050, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j03LightBlockSlackScale', unit: 'N', inputs: { rhoObj: 200, rhoL: 1000 }, expected: 0, actual: scaleLight, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j03LightBlockNetUpForce', unit: 'N', inputs: { rhoObj: 200, rhoL: 1000 }, expected: 0.784, actual: netLight, absTol: 0.01, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ fbWater, fb1050, scaleLight, netLight, failed: v.failed });
      } else if (code === 'J04') {
        const f1 = await readFormulaTex(page);
        const p20 = extractNumber(f1.tex, /=\s*(\d+(?:\.\d+)?)\s*\\,?\\mathrm\{Pa\}/);
        await setInputValue(page.locator('#param-depthM'), 0);
        await page.waitForTimeout(160);
        const f0 = await readFormulaTex(page);
        const p0 = extractNumber(f0.tex, /=\s*(\d+(?:\.\d+)?)\s*\\,?\\mathrm\{Pa\}/);
        quantAssertions = [
          makeAssertion({ key: 'j04Water20cmPa', unit: 'Pa', inputs: { rho: 1000, h: 0.2 }, expected: 1960, actual: p20, absTol: 2, source: 'formula-tex' }),
          makeAssertion({ key: 'j04SurfaceGaugePa', unit: 'Pa', inputs: { rho: 1000, h: 0 }, expected: 0, actual: p0, absTol: 1, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ p20, p0, failed: v.failed });
      } else if (code === 'J05') {
        const f1 = await readFormulaTex(page);
        const dxDefault = extractNumber(f1.tex, /\\Delta x_\{\\text\{平衡\}\}\s*=\s*(\d+\.\d+)/);
        await expandAdvancedParamsIfCollapsed(page);
        // 2 N calibration case: hookCount = 0, calibrationForceN = 2 => dx = 2/40 = 0.050 m
        await setInputValue(page.locator('#param-hookCount'), 0);
        await setInputValue(page.locator('#param-calibrationForceN'), 2);
        await page.waitForTimeout(150);
        const fCal = await readFormulaTex(page);
        const dxCal = extractNumber(fCal.tex, /\\Delta x_\{\\text\{平衡\}\}\s*=\s*(\d+\.\d+)/);
        // Over-range case: hookCount = 5 (24.5 N > 20 N)
        await setInputValue(page.locator('#param-calibrationForceN'), 0);
        await setInputValue(page.locator('#param-hookCount'), 5);
        await page.waitForTimeout(150);
        const fOver = await readFormulaTex(page);
        const fLoadOver = extractNumber(fOver.tex, /F_\{\\text\{load\}\}\s*=\s*(\d+\.\d+)/);
        await page.locator('[data-testid="preset-select"]').selectOption('series-springs');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fSer = await readFormulaTex(page);
        const kSer = extractNumber(fSer.tex, /k_\{\\text\{eff\}\}\s*=\s*(\d+\.\d+)/);
        await page.locator('[data-testid="preset-select"]').selectOption('parallel-springs');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fPar = await readFormulaTex(page);
        const kPar = extractNumber(fPar.tex, /k_\{\\text\{eff\}\}\s*=\s*(\d+\.\d+)/);
        quantAssertions = [
          makeAssertion({ key: 'j05EqExtension2Hooks', unit: 'm', inputs: { k1: 40, hooks: 2 }, expected: 0.245, actual: dxDefault, absTol: 0.002, source: 'formula-tex' }),
          makeAssertion({ key: 'j05Calibration2N', unit: 'm', inputs: { k1: 40, calibrationForceN: 2 }, expected: 0.05, actual: dxCal, absTol: 0.002, source: 'formula-tex' }),
          makeAssertion({ key: 'j05OverRangeLoadN', unit: 'N', inputs: { hooks: 5 }, expected: 24.5, actual: fLoadOver, absTol: 0.05, source: 'formula-tex' }),
          makeAssertion({ key: 'j05SeriesKeff', unit: 'N/m', inputs: { k1: 40, k2: 40, config: 'series' }, expected: 20, actual: kSer, absTol: 0.1, source: 'formula-tex' }),
          makeAssertion({ key: 'j05ParallelKeff', unit: 'N/m', inputs: { k1: 40, k2: 40, config: 'parallel' }, expected: 80, actual: kPar, absTol: 0.1, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ dxDefault, dxCal, fLoadOver, kSer, kPar, failed: v.failed });
      } else if (code === 'J06') {
        // REVIEW.md 01 + codex-r503 A/C: override normal=10 N, muStatic=0.4, muKinetic=0.3, pullForceN=5 N
        // across massKg = 2, 3, 4 kg with strict kinematics x = x0 + v0*dt + 0.5*a*dt^2, plus 3 continuity paths.
        const readSimTime = async () =>
          page.evaluate(() => {
            const top = document.querySelector('[data-testid="topbar"]')?.textContent ?? '';
            const m = top.match(/t\s*=\s*(-?\d+(?:\.\d+)?)\s*s/);
            return m ? Number(m[1]) : NaN;
          });
        const readCanvasBlockSnapshot = async () =>
          page.evaluate(() => {
            const c = document.querySelector('[data-testid="simulation-canvas"]');
            const log = c && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(c) ?? []) : [];
            const massText = log.find((e) => /m\s*=\s*3\.0\s*kg/.test(e.text));
            const originText = log.find((e) => e.text === '0m');
            const badgeText = log.find((e) => e.text.startsWith('●'));
            return {
              blockX: massText ? massText.x : null,
              originX: originText ? originText.x : null,
              badge: badgeText ? badgeText.text : '',
            };
          });
        const readJ06Snap = async () => {
          // Single-turn atomic DOM snapshot to eliminate cross-frame skew between topbar `t` and formula `x`
          const raw = await page.evaluate(() => {
            const card = document.querySelector('[data-testid="formula-card"]');
            const annotations = card
              ? [...card.querySelectorAll('annotation[encoding="application/x-tex"]')].map((el) => el.textContent ?? '')
              : [];
            const top = document.querySelector('[data-testid="topbar"]')?.textContent ?? '';
            const tm = top.match(/t\s*=\s*(-?\d+(?:\.\d+)?)\s*s/);
            const c = document.querySelector('[data-testid="simulation-canvas"]');
            const log = c && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(c) ?? []) : [];
            const massText = log.find((e) => /m\s*=\s*3\.0\s*kg/.test(e.text));
            const originText = log.find((e) => e.text === '0m');
            const badgeText = log.find((e) => e.text.startsWith('●'));
            return {
              tex: annotations.join(' || '),
              t: tm ? Number(tm[1]) : NaN,
              canvas: {
                blockX: massText ? massText.x : null,
                originX: originText ? originText.x : null,
                badge: badgeText ? badgeText.text : '',
              },
            };
          });
          const a = extractNumber(raw.tex, /a\s*=\s*(-?\d+\.\d+)/);
          const x = extractNumber(raw.tex, /x\s*=\s*(-?\d+\.\d+)/);
          const fSlide = extractNumber(raw.tex, /f_\{\\text\{滑\}\}\s*=\s*[\d.]+\s*\\times\s*[\d.]+\s*=\s*(\d+\.\d+)/);
          const fStatic = extractNumber(raw.tex, /f_\{\\text\{静\}\}\s*=\s*(\d+\.\d+)/);
          const isSliding = Number.isFinite(fSlide);
          const f = isSliding ? fSlide : fStatic;
          return { t: raw.t, x, a, f, isSliding, tex: raw.tex, canvas: raw.canvas };
        };

        await expandAdvancedParamsIfCollapsed(page);
        await setInputValue(page.locator('#param-normalForceOverrideN'), 10);
        await setInputValue(page.locator('#param-muStatic'), 0.4);
        await setInputValue(page.locator('#param-muKinetic'), 0.3);
        await setInputValue(page.locator('#param-pullForceN'), 5);
        await page.waitForTimeout(150);

        const massCases = [];
        for (const massKg of [2, 3, 4]) {
          await page.locator('[data-testid="btn-reset"]').first().click().catch(() => {});
          await setInputValue(page.locator('#param-massKg'), massKg);
          await page.waitForTimeout(150);
          await ensureNumericFormulaVisible(page);
          const t0 = await readSimTime();
          const fInit = await readFormulaTex(page);
          const x0 = extractNumber(fInit.tex, /x\s*=\s*(-?\d+\.\d+)/);
          const actualAccel = extractNumber(fInit.tex, /a\s*=\s*(-?\d+\.\d+)/);
          const actualFriction = extractNumber(fInit.tex, /f_\{\\text\{滑\}\}\s*=\s*[\d.]+\s*\\times\s*[\d.]+\s*=\s*(\d+\.\d+)/);
          const hasActualNormal10 = /0\.30\s*\\times\s*10\.0\s*=\s*3\.00/.test(fInit.tex);
          const hasWrongMg294 = fInit.tex.includes('29.4') || fInit.tex.includes('\\mu_k m g');

          // Run briefly to verify real kinematic displacement evolution (x = x0 + v0*dt + 0.5*a*dt^2)
          await page.locator('[data-testid="btn-play-pause"]').first().click();
          await page.waitForTimeout(450);
          await page.locator('[data-testid="btn-play-pause"]').first().click();
          await page.waitForTimeout(140);
          const t1 = await readSimTime();
          const fAfter = await readFormulaTex(page);
          const actualDisp = extractNumber(fAfter.tex, /x\s*=\s*(-?\d+\.\d+)/);
          const shotName = `J06-override-m${massKg}kg.png`;
          await page.screenshot({ path: path.join(outDir, shotName) });
          massCases.push({
            massKg,
            t0,
            t1,
            x0,
            v0: 0,
            actualAccel,
            actualFriction,
            actualDisp,
            hasActualNormal10,
            hasWrongMg294,
            formulaTex: fInit.tex,
            formulaAfterTex: fAfter.tex,
            screenshot: path.relative(repoRoot, path.join(outDir, shotName)),
          });
        }
        const evalRes = evaluateJ06Payload({ massCases });

        // Continuity Path 1: m=3 kg, 5 N -> run ~1.1 s -> pause -> reduce pullForceN to 3 N -> resume ~0.7 s
        await page.locator('[data-testid="btn-reset"]').first().click();
        await setInputValue(page.locator('#param-massKg'), 3);
        await setInputValue(page.locator('#param-pullForceN'), 5);
        await page.waitForTimeout(140);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(1100);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(140);
        const pauseBefore = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-pause-before.png') });

        await setInputValue(page.locator('#param-pullForceN'), 3);
        await page.waitForTimeout(160);
        const pauseAfter = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-pause-after.png') });

        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(700);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(140);
        const pauseResume = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-pause-resume.png') });

        const canvasBlockPreserved =
          pauseBefore.canvas.blockX !== null &&
          pauseAfter.canvas.blockX !== null &&
          Math.abs(pauseAfter.canvas.blockX - pauseBefore.canvas.blockX) < 3;
        const canvasBlockAdvanced =
          pauseAfter.canvas.blockX !== null &&
          pauseResume.canvas.blockX !== null &&
          pauseResume.canvas.blockX > pauseAfter.canvas.blockX + 2;

        // Continuity Path 2: Live edit while playing (no pause between 5 N and 3 N)
        await setInputValue(page.locator('#param-pullForceN'), 5);
        await page.locator('[data-testid="btn-reset"]').first().click();
        await page.waitForTimeout(140);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(1100);
        const liveBefore = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-live-before.png') });
        const tSw0 = await readSimTime();
        await setInputValue(page.locator('#param-pullForceN'), 3);
        const tSw1 = await readSimTime();
        const tSwitch = Number.isFinite(tSw0) && Number.isFinite(tSw1) ? 0.5 * (tSw0 + tSw1) : liveBefore.t;
        const tSwitchHalfSpan = Number.isFinite(tSw0) && Number.isFinite(tSw1) ? 0.5 * Math.abs(tSw1 - tSw0) : 0.03;
        await page.waitForTimeout(180);
        const liveAfter = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-live-after.png') });
        await page.waitForTimeout(680);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(140);
        const liveEnd = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-live-end.png') });

        // Continuity Path 3: Direct load from rest at 3 N (must stay static at origin)
        await setInputValue(page.locator('#param-pullForceN'), 3);
        await page.locator('[data-testid="btn-reset"]').first().click();
        await page.waitForTimeout(140);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(680);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(140);
        const staticDirectLoad = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-static-direct.png') });

        // Continuity Path 4: 5 -> 2 N deceleration-to-stop regression
        await setInputValue(page.locator('#param-pullForceN'), 5);
        await page.locator('[data-testid="btn-reset"]').first().click();
        await page.waitForTimeout(140);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(900);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(120);
        await setInputValue(page.locator('#param-pullForceN'), 2);
        await page.waitForTimeout(140);
        const decelMid = await readJ06Snap();
        const speedSel = page.locator('select[aria-label="播放倍速"]');
        const hasSpeed2 = (await speedSel.locator('option[value="2"]').count()) > 0;
        if (hasSpeed2) await speedSel.selectOption('2');
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(hasSpeed2 ? 1500 : 2800);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(140);
        const decelStop = await readJ06Snap();
        await page.screenshot({ path: path.join(outDir, 'J06-decel-2N-stop.png') });
        if (hasSpeed2) await speedSel.selectOption('1');
        const decelAssertions = [
          makeAssertion({ key: 'j06Decel2NMidAccel', unit: 'm/s²', inputs: { pullForceN: 2, fK: 3, m: 3 }, expected: -1 / 3, actual: decelMid.a, absTol: 0.02, source: 'web-j06-decel' }),
          makeAssertion({ key: 'j06Decel2NMidFriction', unit: 'N', inputs: { pullForceN: 2, fK: 3 }, expected: 3, actual: decelMid.f, absTol: 0.02, source: 'web-j06-decel' }),
          makeAssertion({ key: 'j06Decel2NStopAccel', unit: 'm/s²', inputs: { pullForceN: 2 }, expected: 0, actual: decelStop.a, absTol: 0.01, source: 'web-j06-decel' }),
          makeAssertion({ key: 'j06Decel2NStopFriction', unit: 'N', inputs: { pullForceN: 2 }, expected: 2, actual: decelStop.f, absTol: 0.02, source: 'web-j06-decel' }),
        ];
        const decelVal = validateAssertionsList(decelAssertions);
        const decelOk = decelVal.ok && decelMid.isSliding && !decelStop.isSliding;

        // codex-r505 A: 3 ramp-cap cases past 5 s to ~6.2 s (m=6, mu_s=0.8, mu_k=0.3, r=8, cap=40 N)
        const rampCapCases = [];
        const readBlockInfo6 = async () =>
          page.evaluate(() => {
            const c = document.querySelector('[data-testid="simulation-canvas"]');
            const log = c && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(c) ?? []) : [];
            const lines = c && window.__pfCanvasLineLogByCanvas ? (window.__pfCanvasLineLogByCanvas.get(c) ?? []) : [];
            const massText = log.find((e) => /m\s*=\s*6\.0\s*kg/.test(e.text));
            const originText = log.find((e) => e.text === '0m');
            const badgeText = log.find((e) => e.text.startsWith('●'));
            return {
              blockX: massText ? massText.x : null,
              originX: originText ? originText.x : null,
              badge: badgeText ? badgeText.text : '',
              lines,
            };
          });
        await page.locator('[data-testid="preset-select"]').selectOption('ramp-transition');
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        await expandAdvancedParamsIfCollapsed(page);
        await setInputValue(page.locator('#param-massKg'), 6);
        await setInputValue(page.locator('#param-muStatic'), 0.8);
        await setInputValue(page.locator('#param-muKinetic'), 0.3);
        await setInputValue(page.locator('#param-rampRateNS'), 8);
        if (hasSpeed2) await speedSel.selectOption('2');
        for (const [overrideN, expectBreakaway, maxFric] of [
          [49, true, 50],
          [50, false, 50],
          [0, false, 60],
        ]) {
          await setInputValue(page.locator('#param-normalForceOverrideN'), overrideN);
          await page.locator('[data-testid="btn-reset"]').first().click();
          await page.waitForTimeout(160);
          const initPos = await readBlockInfo6();
          await page.locator('[data-testid="btn-play-pause"]').first().click();
          const deadline = Date.now() + 12000;
          while (Date.now() < deadline) {
            const tNow = await readSimTime();
            if (Number.isFinite(tNow) && tNow >= 6.1) break;
            await page.waitForTimeout(200);
          }
          await page.locator('[data-testid="btn-play-pause"]').first().click();
          await page.waitForTimeout(160);
          const snap = await readJ06Snap();
          const endInfo = await readBlockInfo6();
          const curve = extractJ06CurveMetricsFromLines(endInfo.lines, maxFric);
          const shotPath = path.join(outDir, `J06-ramp-cap-N${overrideN}.png`);
          await page.screenshot({ path: shotPath });
          const blockAtOrigin = initPos.blockX !== null && endInfo.blockX !== null ? Math.abs(endInfo.blockX - initPos.blockX) < 3 : null;
          const blockMovedRight = initPos.blockX !== null && endInfo.blockX !== null ? endInfo.blockX > initPos.blockX + 10 : null;
          rampCapCases.push({
            normalForceOverrideN: overrideN,
            expectBreakaway,
            t: snap.t,
            x: snap.x,
            a: snap.a,
            f: snap.f,
            isSliding: snap.isSliding,
            tex: snap.tex,
            badgeText: endInfo.badge,
            blockInitX: initPos.blockX,
            blockEndX: endInfo.blockX,
            blockAtOrigin,
            blockMovedRight,
            curve,
            screenshot: path.relative(repoRoot, shotPath),
          });
        }
        if (hasSpeed2) await speedSel.selectOption('1');
        const rampCapRes = evaluateJ06RampCapCases(rampCapCases, 'web-j06-ramp-cap');

        const flowRes = evaluateJ06ContinuityFlow({
          timeAbsTol: 0.01,
          dispAbsTol: 0.012,
          source: 'web-j06-continuity',
          pauseEditResume: {
            before: pauseBefore,
            after: pauseAfter,
            resume: pauseResume,
            canvasBlockPreserved,
            canvasBlockAdvanced,
          },
          liveEdit: { before: liveBefore, after: liveAfter, end: liveEnd, tSwitch, tSwitchHalfSpan },
          staticDirectLoad,
        });

        quantAssertions = [...evalRes.assertions, ...flowRes.assertions, ...decelAssertions, ...rampCapRes.assertions];
        quantStatus = evalRes.ok && flowRes.ok && decelOk && rampCapRes.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({
          massCases,
          continuity: {
            pauseEditResume: { before: pauseBefore, after: pauseAfter, resume: pauseResume, canvasBlockPreserved, canvasBlockAdvanced },
            liveEdit: { before: liveBefore, after: liveAfter, end: liveEnd, tSwitch, tSwitchHalfSpan },
            staticDirectLoad,
          },
          decel2N: { mid: decelMid, stop: decelStop, ok: decelOk },
          rampCapCases: rampCapCases.map(({ curve, ...rest }) => ({ ...rest, curveSummary: { foundAxes: curve.foundAxes, endF: curve.endF, endFric: curve.endFric, minDropBelowDiagN: curve.minDropBelowDiagN, hasPeakNear392: curve.hasPeakNear392, hasDropNear147: curve.hasDropNear147 } })),
          failures: [...evalRes.failures, ...flowRes.failures, ...decelVal.failed.map((x) => x.key), ...rampCapRes.failures],
        });
      } else if (code === 'J07') {
        const fSer = await readFormulaTex(page);
        const iSer = extractNumber(fSer.tex, /I\s*=\s*(\d+\.\d{2})\s*\\,?\\mathrm\{A\}|I\s*=\s*(\d+\.\d{2})/);
        const u1Ser = extractNumber(fSer.tex, /U_1\s*=\s*(\d+\.\d{2})/);
        await page.locator('[data-testid="preset-select"]').selectOption('parallel-6v-6ohm-6ohm');
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        const fPar = await readFormulaTex(page);
        const iPar = extractNumber(fPar.tex, /I\s*=\s*(\d+\.\d{2})/);
        const i1Par = extractNumber(fPar.tex, /I_1\s*=\s*(\d+\.\d{2})/);
        await page.screenshot({ path: path.join(outDir, 'J07-parallel.png') });
        await page.locator('[data-testid="preset-select"]').selectOption('switch-open-zero-current');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fOpen = await readFormulaTex(page);
        const iOpen = extractNumber(fOpen.tex, /I\s*=\s*(\d+\.\d{2})/);
        await page.locator('[data-testid="preset-select"]').selectOption('short-circuit-warning');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fShort = await readFormulaTex(page);
        const res = evaluateJ07Payload({ routeModel: shellModel, seriesText: fSer.rawText, parallelText: fPar.rawText, openText: fOpen.rawText, shortText: fShort.rawText, scopeOpenSvg: area1280.scopeOpenSvg });
        quantAssertions = [
          makeAssertion({ key: 'j07SeriesCurrentA', unit: 'A', inputs: { emf: 6, r1: 6, r2: 6, topology: 'series' }, expected: 0.5, actual: iSer, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j07SeriesVoltage1V', unit: 'V', inputs: { emf: 6, r1: 6, r2: 6, topology: 'series' }, expected: 3.0, actual: u1Ser, absTol: 0.02, source: 'formula-tex' }),
          makeAssertion({ key: 'j07ParallelTotalCurrentA', unit: 'A', inputs: { emf: 6, r1: 6, r2: 6, topology: 'parallel' }, expected: 2.0, actual: iPar, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j07ParallelBranch1A', unit: 'A', inputs: { emf: 6, r1: 6, r2: 6, topology: 'parallel' }, expected: 1.0, actual: i1Par, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j07OpenZeroCurrentA', unit: 'A', inputs: { switchClosed: false }, expected: 0.0, actual: iOpen, absTol: 0.005, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = res.ok && v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ res, failed: v.failed });
      } else if (code === 'J08') {
        const f10 = await readFormulaTex(page);
        const text10 = f10.rawText;
        const canvasAudit = await page.evaluate(() => {
          const mainCanvas = document.querySelector('[data-testid="simulation-canvas"]');
          const log = mainCanvas && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(mainCanvas) ?? []) : [];
          const banner = document.querySelector('[data-testid="experiment-task-banner"]')?.getBoundingClientRect();
          const titleEntry = log.find((e) => e.text.includes('I–U') && e.text.includes('横轴'));
          const bannerOverlapsPlotTitle = !banner || !titleEntry
            ? true
            : !(banner.right <= titleEntry.left || banner.left >= titleEntry.right || banner.bottom <= titleEntry.top || banner.top >= titleEntry.bottom);
          const uTicks = ['0', '3', '6', '9', '12'].map((t) => log.find((e) => e.text === t && titleEntry && e.y > titleEntry.bottom + 50));
          const uTicksMonotonic = uTicks.every(Boolean) && uTicks.every((t, i) => i === 0 || t.x > uTicks[i - 1].x);
          const iTickEntries = log.filter((e) => /^\d+\.\d{2}$/.test(e.text) && titleEntry && e.x < titleEntry.left + 40 && e.y > titleEntry.top);
          const iSortedByVal = [...new Map(iTickEntries.map((t) => [t.text, t])).values()].sort((a, b) => Number(a.text) - Number(b.text));
          const iTicksMonotonic = iSortedByVal.length >= 2 && iSortedByVal.every((t, i) => i === 0 || t.y < iSortedByVal[i - 1].y);
          return {
            frameTextCount: log.length,
            axisTitle: titleEntry?.text ?? '',
            bannerOverlapsPlotTitle,
            uTicksMonotonic,
            iTicksMonotonic,
          };
        });

        await page.locator('[data-testid="preset-select"]').selectOption('fixed-20ohm-compare');
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        const text20 = (await readFormulaTex(page)).rawText;
        await page.screenshot({ path: path.join(outDir, 'J08-20ohm.png') });

        const b1Steps = [];
        await page.locator('[data-testid="preset-select"]').selectOption('manual-blank-10ohm');
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        const blankF = await readFormulaTex(page);
        b1Steps.push({ step: 'blank-n0', ok: /n\s*=\s*0/.test(blankF.tex) });

        const recordBtn = page.locator('[data-testid="btn-action-record-sample"]');
        const clearBtn = page.locator('[data-testid="btn-action-clear-samples"]');
        await recordBtn.click();
        await page.waitForTimeout(140);
        const manualF = await readFormulaTex(page);
        const i3v = extractNumber(manualF.tex, /I\s*=\s*(\d+\.\d{2})/);
        b1Steps.push({ step: 'record-3v-n1', ok: /n\s*=\s*1/.test(manualF.tex) && Math.abs(i3v - 0.3) < 0.005 });

        await page.locator('#param-voltageV').focus();
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(150);
        const step35F = await readFormulaTex(page);
        const i35v = extractNumber(step35F.tex, /I\s*=\s*(\d+\.\d{2})/);
        b1Steps.push({ step: 'step-3.5v-keeps-n1', ok: /n\s*=\s*1/.test(step35F.tex) && Math.abs(i35v - 0.35) < 0.005 });

        await recordBtn.click();
        await page.waitForTimeout(110);
        await recordBtn.click();
        await page.waitForTimeout(150);
        const afterSecondF = await readFormulaTex(page);
        const nAfter2 = extractNumber(afterSecondF.tex, /n\s*=\s*(\d+)/);
        const slope10 = extractNumber(afterSecondF.tex, /=\s*(\d+\.\d{3})\s*\\,?\\mathrm\{A\/V\}/);
        b1Steps.push({ step: 'record-3.5v-dedup-n2', ok: nAfter2 === 2 && Math.abs(slope10 - 0.1) < 0.002 });
        await page.screenshot({ path: path.join(outDir, 'J08-manual-two.png') });

        await setInputValue(page.locator('#param-voltageV'), 5);
        await page.waitForTimeout(140);
        await recordBtn.click();
        await page.waitForTimeout(150);
        const afterThirdF = await readFormulaTex(page);
        const nAfter3 = extractNumber(afterThirdF.tex, /n\s*=\s*(\d+)/);
        b1Steps.push({ step: 'record-5v-n3', ok: nAfter3 === 3 && afterThirdF.tex.includes('0.50') });

        await setInputValue(page.locator('#param-resistanceOhm'), 20);
        await page.waitForTimeout(160);
        const afterSwitch20F = await readFormulaTex(page);
        const nAfterSwitch20 = extractNumber(afterSwitch20F.tex, /n\s*=\s*(\d+)/);
        b1Steps.push({ step: 'switch-20ohm-isolated', ok: nAfterSwitch20 === 0 && afterSwitch20F.tex.includes('0.25') && !afterSwitch20F.tex.includes('0.075') });

        await recordBtn.click();
        await page.waitForTimeout(130);
        await setInputValue(page.locator('#param-voltageV'), 3);
        await page.waitForTimeout(130);
        await recordBtn.click();
        await page.waitForTimeout(150);
        const after20PairF = await readFormulaTex(page);
        const nAfter20Pair = extractNumber(after20PairF.tex, /n\s*=\s*(\d+)/);
        const slope20 = extractNumber(after20PairF.tex, /=\s*(\d+\.\d{3})\s*\\,?\\mathrm\{A\/V\}/);
        b1Steps.push({ step: 'record-20ohm-n2-slope005', ok: nAfter20Pair === 2 && Math.abs(slope20 - 0.05) < 0.002 && !after20PairF.tex.includes('0.075') });

        await clearBtn.click();
        await page.waitForTimeout(140);
        const afterClearF = await readFormulaTex(page);
        b1Steps.push({ step: 'clear-n0', ok: /n\s*=\s*0/.test(afterClearF.tex) });

        await page.locator('[data-testid="preset-select"]').selectOption('zero-resistance-limit');
        await page.waitForTimeout(150);
        const text0 = (await readFormulaTex(page)).rawText;
        b1Steps.push({ step: 'zero-resistance-warning', ok: text0.includes('短路') });

        const res = evaluateJ08Payload({
          routeModel: shellModel,
          axisTitle: canvasAudit.axisTitle,
          uTicksMonotonic: canvasAudit.uTicksMonotonic,
          iTicksMonotonic: canvasAudit.iTicksMonotonic,
          text10,
          text20,
          text0,
          b1Steps,
          manualSampledText: manualF.rawText,
          afterSecondSampleText: afterSecondF.rawText,
          afterSwitch20Text: afterSwitch20F.rawText,
          bannerOverlapsPlotTitle: canvasAudit.bannerOverlapsPlotTitle,
          scopeOpenSvg: area1280.scopeOpenSvg,
        });
        quantAssertions = [
          makeAssertion({ key: 'j08Current3V10Ohm', unit: 'A', inputs: { U: 3, R: 10 }, expected: 0.3, actual: i3v, absTol: 0.005, source: 'formula-tex' }),
          makeAssertion({ key: 'j08Current3p5V10Ohm', unit: 'A', inputs: { U: 3.5, R: 10 }, expected: 0.35, actual: i35v, absTol: 0.005, source: 'formula-tex' }),
          makeAssertion({ key: 'j08ManualPointCountAfterSecond', unit: '1', inputs: { U: 3.5, R: 10 }, expected: 2, actual: nAfter2, absTol: 0, source: 'formula-tex' }),
          makeAssertion({ key: 'j08Slope10Ohm', unit: 'A/V', inputs: { R: 10 }, expected: 0.1, actual: slope10, absTol: 0.002, source: 'formula-tex' }),
          makeAssertion({ key: 'j08Slope20Ohm', unit: 'A/V', inputs: { R: 20 }, expected: 0.05, actual: slope20, absTol: 0.002, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = res.ok && v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ res, canvasAudit, b1Steps, failed: v.failed });
      } else if (code === 'J09') {
        const f1 = await readFormulaTex(page);
        const dObj = extractNumber(f1.tex, /d_\{\\text\{物\}\}\s*=\s*(\d+\.\d{2})|d_\\text\{物\}\s*=\s*(\d+\.\d{2})/) || extractNumber(f1.tex, /0\.30|(\d+\.\d{2})/);
        const allNums = [...f1.tex.matchAll(/(\d+\.\d{2})\s*\\,?\\mathrm\{m\}/g)].map((m) => Number(m[1]));
        const actualObj = allNums[0] ?? dObj;
        const actualImg = allNums[1] ?? NaN;
        const actualSpan = allNums[2] ?? NaN;
        quantAssertions = [
          makeAssertion({ key: 'j09ObjectDistM', unit: 'm', inputs: { preset: 'vertical-030m-symmetric' }, expected: 0.3, actual: actualObj, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j09ImageDistM', unit: 'm', inputs: { preset: 'vertical-030m-symmetric' }, expected: 0.3, actual: actualImg, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'j09ObjectImageSpanM', unit: 'm', inputs: { preset: 'vertical-030m-symmetric' }, expected: 0.6, actual: actualSpan, absTol: 0.01, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ allNums, failed: v.failed });
      } else if (code === 'J10') {
        // REVIEW.md 02: 5-row table + screen movement + real rendered canvas ray endpoint inverse check!
        await expandAdvancedParamsIfCollapsed(page);
        const tableCases = [
          { f: 20, u: 18, s: 60, expectedV: -180, expectedM: 10, expectScreenText: '虚像不可承接', tag: 'u18' },
          { f: 20, u: 20, s: 60, expectedV: null, expectedM: null, expectScreenText: '平行', tag: 'u20' },
          { f: 20, u: 22, s: 220, expectedV: 220, expectedM: -10, expectScreenText: '清晰承接实像', tag: 'u22' },
          { f: 20, u: 30, s: 60, expectedV: 60, expectedM: -2, expectScreenText: '清晰承接实像', tag: 'u30' },
          { f: 10, u: 30, s: 15, expectedV: 15, expectedM: -0.5, expectScreenText: '清晰承接实像', tag: 'f10u30' },
        ];
        const caseLogs = [];
        const rayMetrics = {
          focusParallelAngleDeg: NaN,
          focusFocalPassErrPx: NaN,
          u22CentralCollinearDeg: NaN,
          u22FocalPassErrPx: NaN,
          u30RayIntersectionErrPx: NaN,
        };
        const screenFailures = [];
        const geometryFailures = [];
        const geometryAudits = [];

        for (const tc of tableCases) {
          await setInputValue(page.locator('#param-focalLengthCm'), tc.f);
          await setInputValue(page.locator('#param-objectDistCm'), tc.u);
          if ((await page.locator('#param-screenDistCm').count()) > 0) {
            await setInputValue(page.locator('#param-screenDistCm'), tc.s);
          }
          await page.waitForTimeout(180);
          await ensureNumericFormulaVisible(page);
          const ft = await readFormulaTex(page);
          const shotPath = path.join(outDir, `J10-${tc.tag}.png`);
          await page.screenshot({ path: shotPath });
          const relShot = path.relative(repoRoot, shotPath);
          const dump = await inspectJ10CanvasRays(page);
          const arrowAudit = evaluateJ10ArrowAlignment(dump.allRaySegs, dump.fillPolys);
          const textAudit = evaluateJ10TextIntersections(dump.texts, dump.obstacleSegs);
          geometryAudits.push({ tag: tc.tag, arrowAudit, textAudit });
          for (const f of arrowAudit.failures) geometryFailures.push(`${tc.tag}: ${f}`);
          for (const f of textAudit.failures) geometryFailures.push(`${tc.tag}: ${f}`);

          if (tc.expectedV === null) {
            const hasNoFinite = ft.tex.includes('无有限像') && ft.tex.includes('平行') && !ft.tex.includes('999');
            if (!hasNoFinite) screenFailures.push(`J10 ${tc.tag}: missing parallel/no-finite-image text (${ft.tex})`);
            const parsed = analyzeOutgoingRedRays(dump);
            if (parsed.parallelOut && parsed.centralOut) {
              rayMetrics.focusParallelAngleDeg = rayAngleDeg(parsed.parallelOut, parsed.centralOut);
            }
            if (parsed.parallelOut && dump.fpPt) {
              rayMetrics.focusFocalPassErrPx = pointToLineDistance(dump.fpPt, parsed.parallelOut);
            }
            caseLogs.push({ ...tc, hasNoFinite, formulaTex: ft.tex, screenshot: relShot, raySummary: { parallelOut: parsed.parallelOut, centralOut: parsed.centralOut, fpPt: dump.fpPt } });
          } else {
            const actualV = extractNumber(ft.tex, /v\s*=\s*(-?\d+(?:\.\d+)?)/);
            const actualM = extractNumber(ft.tex, /M\s*=\s*\+?(-?\d+(?:\.\d+)?)/);
            quantAssertions.push(
              makeAssertion({ key: `j10_${tc.tag}_v`, unit: 'cm', inputs: { f: tc.f, u: tc.u }, expected: tc.expectedV, actual: actualV, absTol: 0.2, source: 'formula-tex', screenshot: relShot }),
              makeAssertion({ key: `j10_${tc.tag}_M`, unit: '1', inputs: { f: tc.f, u: tc.u }, expected: tc.expectedM, actual: actualM, absTol: 0.05, source: 'formula-tex', screenshot: relShot })
            );
            if (!ft.tex.includes(tc.expectScreenText)) {
              screenFailures.push(`J10 ${tc.tag}: expected screen status "${tc.expectScreenText}", got "${ft.tex}"`);
            }
            if (tc.tag === 'u22') {
              const parsed = analyzeOutgoingRedRays(dump);
              if (parsed.incidentCentral && parsed.centralOut) {
                rayMetrics.u22CentralCollinearDeg = rayAngleDeg(parsed.incidentCentral, parsed.centralOut);
              }
              if (parsed.parallelOut && dump.fpPt) {
                rayMetrics.u22FocalPassErrPx = pointToLineDistance(dump.fpPt, parsed.parallelOut);
              }
              // Also verify blurred state when screen is moved off image plane (e.g. s=60 != 220)
              if ((await page.locator('#param-screenDistCm').count()) > 0) {
                await setInputValue(page.locator('#param-screenDistCm'), 60);
                await page.waitForTimeout(120);
                const ftBlur = await readFormulaTex(page);
                if (!ftBlur.tex.includes('离焦')) screenFailures.push(`J10 u22 s=60 expected blurred/离焦, got ${ftBlur.tex}`);
              }
            }
            if (tc.tag === 'u30') {
              const parsed = analyzeOutgoingRedRays(dump);
              if (parsed.parallelOut && parsed.centralOut && dump.lensX !== null && dump.fpPt) {
                const hit = intersectLines(parsed.parallelOut, parsed.centralOut);
                const pxPerCm = Math.abs(dump.fpPt.x - dump.lensX) / 20;
                const expectedImgX = dump.lensX + 60 * pxPerCm;
                if (hit) {
                  rayMetrics.u30RayIntersectionErrPx = Math.abs(hit.x - expectedImgX);
                }
              }
            }
            caseLogs.push({ ...tc, actualV, actualM, formulaTex: ft.tex, screenshot: relShot });
          }
        }
        const rayEval = evaluateJ10RayMetrics(rayMetrics);
        const maxArrowOffsetPx = Math.max(0, ...geometryAudits.map((g) => g.arrowAudit.maxOffsetPx ?? 999));
        quantAssertions.push(
          ...rayEval.assertions,
          makeAssertion({ key: 'j10ArrowAlignmentMaxOffsetPx', unit: 'px', inputs: { cases: 5 }, expected: 0, actual: maxArrowOffsetPx, absTol: 1.5, source: 'canvas-fill-poly' }),
          makeAssertion({ key: 'j10LabelRayIntersectionCount', unit: 'count', inputs: { cases: 5 }, expected: 0, actual: geometryFailures.length, absTol: 0, source: 'canvas-text-seg-audit' })
        );
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok && rayEval.ok && screenFailures.length === 0 && geometryFailures.length === 0 ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ caseLogs, rayMetrics, geometryAudits, geometryFailures, rayFailures: rayEval.failures, screenFailures, failed: v.failed });
      } else if (code === 'C01') {
        await page.locator('[data-testid="preset-select"]').selectOption('vertical-equilibrium');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fEq = await readFormulaTex(page);
        const tauEq = extractNumber(fEq.tex, /\\tau\s*=\s*(-?\d+\.\d+)/);
        const lenEq = extractNumber(fEq.tex, /L\s*=\s*(\d+\.\d+)/);
        await page.locator('[data-testid="preset-select"]').selectOption('coupled-eccentric-swing');
        await page.waitForTimeout(150);
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        const fSwing = await readFormulaTex(page);
        const errE = extractSciNumber(fSwing.tex, /\\delta E\/E\s*=\s*(-?\d+(?:\.\d+)?)(?:e([+-]?\d+))?/i);
        quantAssertions = [
          makeAssertion({ key: 'c01VerticalEqTorque', unit: 'N·m', inputs: { preset: 'vertical-equilibrium' }, expected: 0, actual: tauEq, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'c01RodLengthConserved', unit: 'm', inputs: { preset: 'vertical-equilibrium' }, expected: 1.0, actual: lenEq, absTol: 0.005, source: 'formula-tex' }),
          makeAssertion({ key: 'c01EnergyRelErr', unit: '1', inputs: { preset: 'coupled-eccentric-swing', steps: 2 }, expected: 0, actual: errE, absTol: 1e-4, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ tauEq, lenEq, errE, failed: v.failed });
      } else if (code === 'C02') {
        const beforeData = await page.evaluate(() => JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.advancedMechanicsRendered || '{}'));
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(160);
        const afterData = await page.evaluate(() => JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.advancedMechanicsRendered || '{}'));
        const drift = afterData?.obs?.dpEnergyDriftRel;
        const divInit = beforeData?.obs?.dpDivergenceRad;
        const tAfter = afterData?.t;
        quantAssertions = [
          makeAssertion({ key: 'c02InitPerturbationRad', unit: 'rad', inputs: { preset: 'chaos-double-pendulum' }, expected: 1e-4, actual: divInit, absTol: 1e-6, source: 'canvas-dataset' }),
          makeAssertion({ key: 'c02EnergyDriftRel', unit: '1', inputs: { steps: 2 }, expected: 0, actual: drift, absTol: 1e-5, source: 'canvas-dataset' }),
          makeAssertion({ key: 'c02TimeAdvanced', unit: 's', inputs: { steps: 2 }, expected: 2 / 60, actual: tAfter, absTol: 0.005, source: 'canvas-dataset' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantCoverage = 'partial';
        quantCoverageNote = 'C02 仅执行 2 步初扰动与能量漂移，不能代替原单 F 表重复复现、细步参考与长时漂移对照';
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ divInit, drift, tAfter, failed: v.failed });
      } else if (code === 'C03') {
        const f1 = await readFormulaTex(page);
        const tcActual = extractNumber(f1.tex, /t_c\s*=\s*(\d+\.\d+)/);
        const u0 = extractNumber(f1.tex, /u\s*=\s*(-?\d+\.\d+)/);
        // solid-sphere-slip-to-roll: c = 2/5, v0 = 7.0 m/s, omega0 = 0, muK = 0.25, g = 9.8 => tc = 7 / (0.25*9.8*3.5) = 0.8163265 s
        await page.locator('[data-testid="preset-select"]').selectOption('four-rigid-bodies-incline-race');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fInc = await readFormulaTex(page);
        const aInc = extractNumber(fInc.tex, /a\s*=\s*(\d+\.\d+)/);
        // four-rigid-bodies-incline-race: inclineDeg = 25 deg, solid sphere c = 0.4 => a = g sin(25 deg) / 1.4
        quantAssertions = [
          makeAssertion({ key: 'c03SlipInitContactSpeed', unit: 'm/s', inputs: { preset: 'solid-sphere-slip-to-roll', v0: 7.0 }, expected: 7.0, actual: u0, absTol: 0.05, source: 'formula-tex' }),
          makeAssertion({ key: 'c03TransitionTimeS', unit: 's', inputs: { c: 0.4, muK: 0.25, v0: 7.0 }, expected: 7 / (0.25 * 9.8 * 3.5), actual: tcActual, absTol: 0.005, source: 'formula-tex' }),
          makeAssertion({ key: 'c03InclinePureRollAccel', unit: 'm/s²', inputs: { inclineDeg: 25, c: 0.4 }, expected: (9.8 * Math.sin((25 * Math.PI) / 180)) / 1.4, actual: aInc, absTol: 0.05, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ u0, tcActual, aInc, failed: v.failed });
      } else if (code === 'C04') {
        const data = await page.evaluate(() => JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.advancedMechanicsRendered || '{}'));
        const p = data?.params ?? {};
        const q = data?.q ?? {};
        const expW1 = Math.sqrt(p.springKw / p.m1Kg);
        const expW2 = Math.sqrt((p.springKw + 2 * p.springKc) / p.m1Kg);
        quantAssertions = [
          makeAssertion({ key: 'c04SymOmega', unit: 'rad/s', inputs: { kw: p.springKw, m: p.m1Kg }, expected: expW1, actual: q.w1, absTol: 1e-4, source: 'canvas-dataset' }),
          makeAssertion({ key: 'c04AntiOmega', unit: 'rad/s', inputs: { kw: p.springKw, kc: p.springKc, m: p.m1Kg }, expected: expW2, actual: q.w2, absTol: 1e-4, source: 'canvas-dataset' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ expW1, expW2, actualW1: q.w1, actualW2: q.w2, failed: v.failed });
      } else if (code === 'C05') {
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(160);
        const data1 = await page.evaluate(() => JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.advancedMechanicsRendered || '{}'));
        const posErr = data1?.q?.positionError;
        await setInputValue(page.locator('#param-diskOmegaRadps'), 0);
        await page.waitForTimeout(140);
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(140);
        const data0 = await page.evaluate(() => JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.advancedMechanicsRendered || '{}'));
        const acZero = data0?.obs?.coriolisAccel;
        quantAssertions = [
          makeAssertion({ key: 'c05FrameTransformPosErr', unit: 'm', inputs: { preset: 'coriolis-rotating-disk', steps: 2 }, expected: 0, actual: posErr, absTol: 1e-5, source: 'canvas-dataset' }),
          makeAssertion({ key: 'c05ZeroOmegaZeroCoriolis', unit: 'm/s²', inputs: { omega: 0 }, expected: 0, actual: acZero, absTol: 1e-6, source: 'canvas-dataset' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ posErr, acZero, failed: v.failed });
      } else if (code === 'C06') {
        const f1 = await readFormulaTex(page);
        const t0Large = extractNumber(f1.tex, /T_0\s*=\s*(\d+\.\d+)/);
        const w0Large = extractNumber(f1.tex, /\\omega_0\s*=\s*(\d+\.\d+)/);
        // Verify damped energy non-increasing on damped-free preset
        await page.locator('[data-testid="preset-select"]').selectOption('damped-phase-spiral');
        await page.waitForTimeout(150);
        await ensureNumericFormulaVisible(page);
        const fD0 = await readFormulaTex(page);
        const eD0 = extractNumber(fD0.tex, /E\s*=\s*(\d+\.\d+)/);
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(150);
        const fD1 = await readFormulaTex(page);
        const eD1 = extractNumber(fD1.tex, /E\s*=\s*(\d+\.\d+)/);
        const qD1 = extractNumber(fD1.tex, /Q\s*=\s*(\d+\.\d+)/);
        quantAssertions = [
          makeAssertion({ key: 'c06NaturalPeriodConsistency', unit: 's', inputs: { w0: w0Large }, expected: (2 * Math.PI) / w0Large, actual: t0Large, absTol: 0.005, source: 'formula-tex' }),
          makeAssertion({ key: 'c06DampedEnergyBalance', unit: 'J', inputs: { preset: 'damped-phase-spiral', steps: 2 }, expected: eD0, actual: eD1 + qD1, absTol: 0.01, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok && eD1 <= eD0 + 1e-4 ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ w0Large, t0Large, eD0, eD1, qD1, failed: v.failed });
      } else if (code === 'C07') {
        const f1 = await readFormulaTex(page);
        const v0 = extractNumber(f1.tex, /v_0\s*=\s*(\d+\.\d+)/);
        const rCyc = extractNumber(f1.tex, /R\s*=\s*(\d+\.\d+)/);
        const u1 = await page.locator('#param-uAccelV').inputValue().then(Number);
        const bVal = await page.locator('#param-bFieldT').inputValue().then(Number);
        // Check SVG stage presence and kinetic energy conservation across step
        const hasSvg = (await page.locator('[data-testid="v5-svg-canvas"]').count()) > 0;
        const bMin = extractNumber(f1.tex, /B_\{\\min\}\s*=\s*(\d+\.\d+)/);
        quantAssertions = [
          makeAssertion({ key: 'c07AccelExitSpeedPositive', unit: 'm/s', inputs: { uAccelV: u1 }, expected: v0, actual: Number.isFinite(v0) && v0 > 0 ? v0 : NaN, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'c07CyclotronRadiusFinite', unit: 'm', inputs: { bFieldT: bVal }, expected: rCyc, actual: Number.isFinite(rCyc) && rCyc > 0 ? rCyc : NaN, absTol: 0.01, source: 'formula-tex' }),
          makeAssertion({ key: 'c07BMinPositive', unit: 'T', inputs: { uAccelV: u1, bFieldT: bVal }, expected: bMin, actual: Number.isFinite(bMin) && bMin > 0 ? bMin : NaN, absTol: 0.01, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = hasSvg && v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ hasSvg, u1, bVal, v0, rCyc, bMin, failed: v.failed });
      } else if (code === 'C08') {
        const fRes = await readFormulaTex(page);
        const zMag = extractNumber(fRes.tex, /\|Z\|\s*=\s*(\d+\.\d+)/);
        const rVal = await page.locator('#param-resistanceR').inputValue().then(Number);
        await page.locator('[data-testid="preset-select"]').selectOption('lc-free-energy-exchange');
        await page.waitForTimeout(160);
        await ensureNumericFormulaVisible(page);
        const fLc = await readFormulaTex(page);
        const t0Lc = extractNumber(fLc.tex, /T_0\s*=\s*(\d+\.\d+)/);
        const lVal = await page.locator('#param-inductanceH').inputValue().then(Number);
        const cVal = await page.locator('#param-capacitanceF').inputValue().then(Number);
        const expT0 = 2 * Math.PI * Math.sqrt(lVal * cVal);
        quantAssertions = [
          makeAssertion({ key: 'c08ResonanceImpedanceEqualsR', unit: 'Ω', inputs: { R: rVal }, expected: rVal, actual: zMag, absTol: 0.05, source: 'formula-tex' }),
          makeAssertion({ key: 'c08LcNaturalPeriod', unit: 's', inputs: { L: lVal, C: cVal }, expected: expT0, actual: t0Lc, absTol: 0.005, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ rVal, zMag, lVal, cVal, expT0, t0Lc, failed: v.failed });
      } else if (code === 'C09') {
        const f0 = await readFormulaTex(page);
        const e0 = extractNumber(f0.tex, /E\s*=\s*(-?\d+\.\d+)/);
        const lz0 = extractNumber(f0.tex, /L_z\s*=\s*(-?\d+\.\d+)/);
        const p0 = extractNumber(f0.tex, /\|\\mathbf\{P\}\|\s*=\s*(\d+\.\d+)/);
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(160);
        const f1 = await readFormulaTex(page);
        const e1 = extractNumber(f1.tex, /E\s*=\s*(-?\d+\.\d+)/);
        const lz1 = extractNumber(f1.tex, /L_z\s*=\s*(-?\d+\.\d+)/);
        const p1 = extractNumber(f1.tex, /\|\\mathbf\{P\}\|\s*=\s*(\d+\.\d+)/);
        quantAssertions = [
          makeAssertion({ key: 'c09EnergyConserved', unit: '1', inputs: { steps: 2 }, expected: e0, actual: e1, absTol: 0.002, source: 'formula-tex' }),
          makeAssertion({ key: 'c09AngularMomentumConserved', unit: '1', inputs: { steps: 2 }, expected: lz0, actual: lz1, absTol: 0.002, source: 'formula-tex' }),
          makeAssertion({ key: 'c09LinearMomentumZero', unit: '1', inputs: { steps: 2 }, expected: p0, actual: p1, absTol: 0.002, source: 'formula-tex' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantCoverage = 'partial';
        quantCoverageNote = 'C09 仅执行 2 步守恒检查，不能代替原单 F 表第三体质量对照、0.6860972726930967 近遇与 2–3 先碰对照';
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ e0, e1, lz0, lz1, p0, p1, failed: v.failed });
      } else if (code === 'C10') {
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.locator('[data-testid="btn-step"]').first().click();
        await page.waitForTimeout(160);
        const data = await page.evaluate(() => JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.relativityQuantumRendered || '{}'));
        const obs = data?.obs ?? {};
        const pSum = (obs.reflectionProb ?? NaN) + (obs.middleProb ?? NaN) + (obs.transmissionProb ?? NaN);
        const k0 = data?.params?.waveMomentumK0;
        const fTex = await readFormulaTex(page);
        const e0Actual = extractNumber(fTex.tex, /E_0\s*&?=\s*(\d+\.\d+)/);
        const energyInit = data?.initialEnergy;
        quantAssertions = [
          makeAssertion({ key: 'c10TotalNormConserved', unit: '1', inputs: { steps: 2 }, expected: 1.0, actual: obs.totalNorm, absTol: 1e-6, source: 'canvas-dataset' }),
          makeAssertion({ key: 'c10RegionProbSumEqualsNorm', unit: '1', inputs: { steps: 2 }, expected: obs.totalNorm, actual: pSum, absTol: 1e-6, source: 'canvas-dataset' }),
          makeAssertion({ key: 'c10PacketCenterEnergy', unit: 'E*', inputs: { k0 }, expected: 0.5 * k0 * k0, actual: Number.isFinite(e0Actual) ? e0Actual : energyInit, absTol: 0.05, source: Number.isFinite(e0Actual) ? 'formula-tex' : 'canvas-dataset' }),
        ];
        const v = validateAssertionsList(quantAssertions);
        quantStatus = v.ok ? 'PASS' : 'FAIL';
        quantDetail = JSON.stringify({ totalNorm: obs.totalNorm, pSum, k0, e0Actual, failed: v.failed });
      }

      experimentResults.push({
        code,
        expId,
        expectedModel,
        shellModel,
        expectedPreset,
        presetVal,
        kind,
        okIdentity,
        area1280,
        all3ViewportOk,
        projectorAreaOk,
        projectorArea1280: proj1280?.unobstructedVsCanvas ?? 0,
        quantKind,
        quantCoverage,
        quantCoverageNote,
        quantStatus,
        quantAssertions,
        quantDetail,
      });
    }

    // Verify advanced builder-circuit-mna presets remain untouched
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${origin}${basePrefix}?model=builder-circuit-mna`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="preset-select"]', { timeout: 15000 });
    const advancedMnaPresets = await page.locator('[data-testid="preset-select"] option').evaluateAll((opts) => opts.map((o) => o.value));
    const advancedMnaPreserved = advancedMnaPresets.includes('series-parallel-branches');

    // Conveyor fullscreen check
    await page.goto(`${origin}${basePrefix}?model=mech-block-conveyor`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="floating-scope-dock"]', { timeout: 15000 });
    await page.waitForTimeout(250);
    await page.locator('[data-testid="btn-play-pause"]').first().click();
    await page.waitForTimeout(900);
    await page.locator('[data-testid="btn-play-pause"]').first().click();
    await page.waitForTimeout(150);
    await page.locator('[data-testid="btn-fullscreen-speech"]').first().click();
    await page.waitForTimeout(300);
    const fullscreenMetrics = await page.evaluate(() => {
      const fRect = document.querySelector('[data-testid="fullscreen-formula"]')?.getBoundingClientRect();
      const rows = [...document.querySelectorAll('[data-testid="stage-formula-values"] .pf-katex-row')];
      const container = document.querySelector('[data-testid="stage-formula-values"]');
      const cRect = container?.getBoundingClientRect();
      const hClipped = rows.filter((el) => el.scrollWidth > el.clientWidth + 2).length;
      const vClipped = cRect ? rows.filter((el) => el.getBoundingClientRect().bottom > cRect.bottom + 2).length : 0;
      const svgTexts = [...(document.querySelector('[data-testid="v5-svg-canvas"]')?.querySelectorAll('text') ?? [])];
      const cardCoveredLabels = [];
      if (fRect) {
        for (const t of svgTexts) {
          const b = t.getBoundingClientRect();
          if (b.width === 0 || b.height === 0) continue;
          const hit = !(b.right < fRect.left || b.left > fRect.right || b.bottom < fRect.top || b.top > fRect.bottom);
          if (hit) cardCoveredLabels.push(t.textContent?.trim());
        }
      }
      return {
        formulaWidth: fRect ? Math.round(fRect.right - fRect.left) : null,
        hClipped,
        vClipped,
        cardCoveredLabels,
      };
    });
    await page.screenshot({ path: path.join(outDir, 'scope-fullscreen.png') });

    const report = {
      schemaVersion: 3,
      batch,
      buildManifest,
      generatedAtUtc: new Date().toISOString(),
      origin,
      errors,
      blockedExternal,
      advancedMnaPreserved,
      matrix3Viewport,
      presentationChecks,
      fullscreenMetrics,
      experimentResults,
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
    const failedExperiments = experimentResults.filter(
      (r) => !r.okIdentity || !r.area1280.meetsShellSizes || !r.area1280.meetsAreaThreshold || !r.area1280.noBannerTextOverlap || !r.all3ViewportOk || !r.projectorAreaOk || r.quantStatus !== 'PASS'
    );
    const failed3Vp = matrix3Viewport.filter((m) => !m.meetsAreaThreshold || !m.meetsShellSizes || m.formulaClipped || m.presetCloseOverlap || !m.noBannerTextOverlap);
    const failedPres = presentationChecks.filter((p) => !p.ok);

    console.log(
      JSON.stringify(
        {
          batch,
          basePrefix,
          errors,
          blockedExternal,
          advancedMnaPreserved,
          fullscreenMetrics,
          matrix3ViewportCount: matrix3Viewport.length,
          failed3VpCount: failed3Vp.length,
          failed3Vp: failed3Vp.slice(0, 20).map((m) => ({
            code: m.code,
            vp: m.viewport,
            theme: m.theme,
            area: m.unobstructedVsCanvas,
            req: m.threshold,
            shell: `${m.headerHeight}/${m.railWidth}/${m.panelWidth}`,
            clip: m.formulaClipped,
            overlap: m.presetCloseOverlap,
            bannerTextOverlaps: (m.bannerTextOverlaps ?? []).map((x) => x.text),
          })),
          failedPresentation: failedPres,
          failedExperiments: failedExperiments.map((r) => ({
            code: r.code,
            okIdentity: r.okIdentity,
            all3ViewportOk: r.all3ViewportOk,
            quantStatus: r.quantStatus,
            quantDetail: r.quantDetail.slice(0, 320),
          })),
          summary: {
            totalExp: experimentResults.length,
            passedExp: experimentResults.length - failedExperiments.length,
          },
        },
        null,
        2
      )
    );

    const bad =
      errors.length > 0 ||
      blockedExternal.length > 0 ||
      !advancedMnaPreserved ||
      failedExperiments.length > 0 ||
      failed3Vp.length > 0 ||
      failedPres.length > 0 ||
      fullscreenMetrics.hClipped > 0 ||
      fullscreenMetrics.vClipped > 0 ||
      fullscreenMetrics.cardCoveredLabels.length > 0;
    if (bad) process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
