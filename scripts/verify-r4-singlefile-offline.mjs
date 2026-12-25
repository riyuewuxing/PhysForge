import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import {
  evaluateJ06ContinuityFlow,
  evaluateJ06Payload,
  evaluateJ06RampCapCases,
  extractJ06CurveMetricsFromLines,
  makeAssertion,
  validateAssertionsList,
} from './verify-v6-fix-r4.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const batchArg = process.argv.find((arg) => arg.startsWith('--batch='));
const batch = batchArg ? batchArg.slice('--batch='.length).trim() : '';
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  throw new Error(`Missing or invalid --batch=<name> value: "${batch}"`);
}
const batchDir = path.join(repoRoot, 'artifacts/v6', batch);
const sliceDir = path.join(batchDir, 'singlefile');
const outPath = path.join(batchDir, 'singlefile-offline-check.json');
const allowOverwrite = process.argv.includes('--allow-overwrite');
const isNegativeSelftest = process.argv.includes('--negative-selftest');
const j06Only = process.argv.includes('--j06-only');
const outArg = process.argv.find((arg) => arg.startsWith('--out='));
const shotDirArg = process.argv.find((arg) => arg.startsWith('--shot-dir='));
const delayReadArg = process.argv.find((arg) => arg.startsWith('--delay-read-ms='));
const delayReadMs = delayReadArg ? Math.max(0, Number(delayReadArg.slice('--delay-read-ms='.length)) || 0) : 0;
const effectiveOutPath = outArg ? path.resolve(repoRoot, outArg.slice('--out='.length)) : outPath;
if (!isNegativeSelftest && fs.existsSync(effectiveOutPath) && !allowOverwrite) {
  throw new Error(`Refusing to overwrite existing offline report ${path.relative(repoRoot, effectiveOutPath)}. Use a new --batch or pass --allow-overwrite explicitly.`);
}

// Static classroom-locked slices on default preset (play/step intentionally disabled; verify parameter edit changes physics readout).
const STATIC_SLICE_MODELS = new Set([
  'junior-ohms-law',
  'junior-series-parallel',
  'junior-pulley-system',
  'tb-b1-force-composition',
  'junior-liquid-pressure',
  'junior-plane-mirror',
  'gk-optics-thin-lens-mirror-combo',
  'optics-wave-interference',
  'builder-circuit-mna',
  'em-transformer-grid',
  'modern-photoelectric-compton',
  'modern-nuclear-recoil-decay',
  'exp-electrical-error-lab',
  'tb-b3-electrostatic-induction',
  'tb-b3-meter-conversion',
  'tb-b3-oersted-flux',
  'tb-x2-sensors-lab',
  'tb-x3-blackbody-debroglie',
  'tb-x3-nuclear-fission-fusion',
  'tb-x3-oil-film-molecular-force',
  'gk-em-dynamic-circuit-bridge',
]);

function evaluateOfflineSliceVerdict({ modelId, isStatic, playDisabled, stepDisabled, played, o01Ok, j08Ok }) {
  if (modelId === 'junior-ohms-law') return Boolean(j08Ok) && playDisabled;
  if (modelId === 'optics-wave-interference') return Boolean(o01Ok) && playDisabled && stepDisabled;
  if (isStatic) return Boolean(played) && playDisabled && stepDisabled;
  // Dynamic slices MUST have active play control and advance physical state/time.
  return !playDisabled && Boolean(played);
}

export function evaluateJ06ExactSwitchSnapshot(exactEdit, liveEnd, minSeq = 0) {
  if (!exactEdit || typeof exactEdit !== 'object') {
    return { ok: false, exactEdit: null, assertions: [], failures: ['j06ExactSwitchSnapshotMissing'] };
  }
  const failures = [];
  if (typeof exactEdit.seq !== 'number' || !Number.isFinite(exactEdit.seq) || exactEdit.seq <= minSeq) {
    failures.push('j06ExactSwitchSeqStaleOrInvalid');
  }
  if (exactEdit.mode !== 'reuse') {
    failures.push(`j06ExactSwitchModeNotReuse:${String(exactEdit.mode)}`);
  }
  const keys = Array.isArray(exactEdit.changedKeys) ? exactEdit.changedKeys : [];
  if (keys.length !== 1 || keys[0] !== 'pullForceN') {
    failures.push(`j06ExactSwitchChangedKeysInvalid:${keys.join(',') || 'empty'}`);
  }
  const b = exactEdit.before;
  const a = exactEdit.after;
  if (!b || !a) {
    failures.push('j06ExactSwitchStatesMissing');
    return { ok: false, exactEdit, assertions: [], failures };
  }
  if (
    !Number.isFinite(b.t) || !Number.isFinite(a.t) ||
    !Number.isFinite(b.x) || !Number.isFinite(a.x) ||
    !Number.isFinite(b.v) || !Number.isFinite(a.v) ||
    !Number.isFinite(b.a) || !Number.isFinite(a.a) ||
    !Number.isFinite(b.fPull) || !Number.isFinite(a.fPull) ||
    !Number.isFinite(liveEnd?.t) || !Number.isFinite(liveEnd?.x)
  ) {
    failures.push('j06ExactSwitchNonFiniteValue');
    return { ok: false, exactEdit, assertions: [], failures };
  }
  if (Math.abs(b.fPull - 5) > 1e-6 || Math.abs(a.fPull - 3) > 1e-6) {
    failures.push(`j06ExactSwitchForceMismatch:${b.fPull}->${a.fPull}`);
  }
  const expectedVAtSwitch = (2 / 3) * a.t;
  const expectedXAtSwitch = (a.t * a.t) / 3;
  const expectedDxFromSwitchToEnd = expectedVAtSwitch * (liveEnd.t - a.t);
  const actualDxFromSwitchToEnd = liveEnd.x - a.x;
  const assertions = [
    makeAssertion({ key: 'j06ExactSwitchTimeContinuous', unit: 's', inputs: { tBefore: b.t, tAfter: a.t }, expected: b.t, actual: a.t, absTol: 1e-9, source: 'runtime-param-edit-hook' }),
    makeAssertion({ key: 'j06ExactSwitchPosContinuous', unit: 'm', inputs: { xBefore: b.x, xAfter: a.x }, expected: b.x, actual: a.x, absTol: 1e-9, source: 'runtime-param-edit-hook' }),
    makeAssertion({ key: 'j06ExactSwitchVelContinuous', unit: 'm/s', inputs: { vBefore: b.v, vAfter: a.v }, expected: b.v, actual: a.v, absTol: 1e-9, source: 'runtime-param-edit-hook' }),
    makeAssertion({ key: 'j06ExactSwitchVelMatchesKinematics', unit: 'm/s', inputs: { tSwitch: a.t, formula: '2*tSwitch/3' }, expected: expectedVAtSwitch, actual: a.v, absTol: 0.005, source: 'runtime-param-edit-hook' }),
    makeAssertion({ key: 'j06ExactSwitchPosMatchesKinematics', unit: 'm', inputs: { tSwitch: a.t, formula: 'tSwitch^2/3' }, expected: expectedXAtSwitch, actual: a.x, absTol: 0.005, source: 'runtime-param-edit-hook' }),
    makeAssertion({ key: 'j06ExactSwitchToEndUniformDisp', unit: 'm', inputs: { tSwitch: a.t, tEnd: liveEnd.t, xSwitch: a.x, xEnd: liveEnd.x, vSwitch: Number(expectedVAtSwitch.toFixed(5)) }, expected: expectedDxFromSwitchToEnd, actual: actualDxFromSwitchToEnd, absTol: 0.018, source: 'runtime-param-edit-hook' }),
    makeAssertion({ key: 'j06ExactSwitchAfterAccelZero', unit: 'm/s²', inputs: { pullForceN: a.fPull, fK: 3 }, expected: 0, actual: a.a, absTol: 1e-6, source: 'runtime-param-edit-hook' }),
  ];
  const checked = validateAssertionsList(assertions);
  if (!checked.ok || assertions.length === 0) {
    failures.push(...(checked.failed.length > 0 ? checked.failed.map((x) => `${x.key}: ${x.failReason}`) : ['j06ExactSwitchEmptyAssertions']));
  }
  return { ok: failures.length === 0, exactEdit, assertions, failures };
}

function runOfflineNegativeSelftest() {
  const validEdit = {
    seq: 5,
    mode: 'reuse',
    changedKeys: ['pullForceN'],
    before: { t: 1.2, x: 0.48, v: 0.8, a: 2 / 3, fPull: 5, frictionN: 3, isSliding: true },
    after: { t: 1.2, x: 0.48, v: 0.8, a: 0, fPull: 3, frictionN: 3, isSliding: true },
  };
  const validLiveEnd = { t: 1.8, x: 0.96 };
  const checks = {
    dynamicDisabledRejected: !evaluateOfflineSliceVerdict({
      modelId: 'tb-b1-friction-transition',
      isStatic: false,
      playDisabled: true,
      stepDisabled: true,
      played: false,
    }),
    dynamicEnabledWithoutPlayRejected: !evaluateOfflineSliceVerdict({
      modelId: 'tb-b1-friction-transition',
      isStatic: false,
      playDisabled: false,
      stepDisabled: false,
      played: false,
    }),
    staticO01UnlockedPlayRejected: !evaluateOfflineSliceVerdict({
      modelId: 'optics-wave-interference',
      isStatic: true,
      playDisabled: false,
      stepDisabled: true,
      o01Ok: true,
    }),
    staticO01UnlockedStepRejected: !evaluateOfflineSliceVerdict({
      modelId: 'optics-wave-interference',
      isStatic: true,
      playDisabled: true,
      stepDisabled: false,
      o01Ok: true,
    }),
    staticO01BadPhysicsRejected: !evaluateOfflineSliceVerdict({
      modelId: 'optics-wave-interference',
      isStatic: true,
      playDisabled: true,
      stepDisabled: true,
      o01Ok: false,
    }),
    staticO01ValidAccepted: evaluateOfflineSliceVerdict({
      modelId: 'optics-wave-interference',
      isStatic: true,
      playDisabled: true,
      stepDisabled: true,
      o01Ok: true,
    }),
    j06SnapshotMissingRejected: !evaluateJ06ExactSwitchSnapshot(null, validLiveEnd, 2).ok,
    j06SnapshotStaleSeqRejected: !evaluateJ06ExactSwitchSnapshot(validEdit, validLiveEnd, 5).ok,
    j06SnapshotWrongKeysRejected: !evaluateJ06ExactSwitchSnapshot({ ...validEdit, changedKeys: ['massKg'] }, validLiveEnd, 2).ok,
    j06SnapshotWrongForceRejected: !evaluateJ06ExactSwitchSnapshot({ ...validEdit, after: { ...validEdit.after, fPull: 2 } }, validLiveEnd, 2).ok,
    j06SnapshotNonFiniteRejected: !evaluateJ06ExactSwitchSnapshot({ ...validEdit, after: { ...validEdit.after, x: NaN } }, validLiveEnd, 2).ok,
    j06SnapshotNonReuseRejected: !evaluateJ06ExactSwitchSnapshot({ ...validEdit, mode: 'reset' }, validLiveEnd, 2).ok,
    j06SnapshotValidAccepted: evaluateJ06ExactSwitchSnapshot(validEdit, validLiveEnd, 2).ok,
  };
  const allRejected = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ allRejected, checks }, null, 2));
  process.exitCode = allRejected ? 1 : 0;
}

function sha256Of(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

async function setRangeValue(locator, value) {
  await locator.evaluate((el, v) => {
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}

function extractNum(text, regex) {
  const m = String(text ?? '').match(regex);
  if (!m) return NaN;
  const n = Number(String(m[1]).replace(/−/g, '-').trim());
  return Number.isFinite(n) ? n : NaN;
}

async function readOfflineFormulaTex(page) {
  return page.evaluate(() => {
    const anns = [...document.querySelectorAll('annotation[encoding="application/x-tex"]')].map((e) => e.textContent ?? '');
    return { tex: anns.join(' || '), body: (document.body.innerText || '').replace(/\s+/g, ' ') };
  });
}

async function runJ06OfflineOverride(page, shotDir, { delayReadMs: extraDelayMs = 0 } = {}) {
  const readSimTime = async () =>
    page.evaluate(() => {
      const txt = document.body.innerText || '';
      const m = txt.match(/t\s*=\s*(-?\d+(?:\.\d+)?)\s*s/);
      return m ? Number(m[1]) : NaN;
    });
  // Legacy two-evaluate sampler retained solely for parallel reproduction comparison.
  const readJ06SnapLegacy = async () => {
    const ft = await readOfflineFormulaTex(page);
    if (extraDelayMs > 0) await page.waitForTimeout(extraDelayMs);
    const t = await readSimTime();
    const a = extractNum(ft.tex, /a\s*=\s*(-?\d+\.\d+)/);
    const x = extractNum(ft.tex, /x\s*=\s*(-?\d+\.\d+)/);
    const fSlide = extractNum(ft.tex, /f_\{\\text\{滑\}\}\s*=\s*[\d.]+\s*\\times\s*[\d.]+\s*=\s*(\d+\.\d+)/);
    const fStatic = extractNum(ft.tex, /f_\{\\text\{静\}\}\s*=\s*(\d+\.\d+)/);
    const isSliding = Number.isFinite(fSlide);
    return { t, x, a, f: isSliding ? fSlide : fStatic, isSliding, tex: ft.tex, sampler: 'legacy-two-eval' };
  };
  let sampleSeq = 0;
  // Atomic single-evaluate sampler: extracts body, time, KaTeX tex, seq, and perf clock from one JS turn.
  const readJ06Snap = async () => {
    sampleSeq += 1;
    const raw = await page.evaluate(() => {
      const perfMs = performance.now();
      const body = (document.body.innerText || '').replace(/\s+/g, ' ');
      const anns = [...document.querySelectorAll('annotation[encoding="application/x-tex"]')].map((e) => e.textContent ?? '');
      const clockText = document.querySelector('[data-testid="sf-summary-clock"]')?.textContent ?? '';
      const runtime = typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null;
      return { perfMs, body, clockText, tex: anns.join(' || '), runtime };
    });
    const tMatch = raw.clockText.match(/t\s*=\s*(-?\d+(?:\.\d+)?)\s*s/) ?? raw.body.match(/t\s*=\s*(-?\d+(?:\.\d+)?)\s*s/);
    const t = tMatch ? Number(tMatch[1]) : NaN;
    const a = extractNum(raw.tex, /a\s*=\s*(-?\d+\.\d+)/);
    const x = extractNum(raw.tex, /x\s*=\s*(-?\d+\.\d+)/);
    const fSlide = extractNum(raw.tex, /f_\{\\text\{滑\}\}\s*=\s*[\d.]+\s*\\times\s*[\d.]+\s*=\s*(\d+\.\d+)/);
    const fStatic = extractNum(raw.tex, /f_\{\\text\{静\}\}\s*=\s*(\d+\.\d+)/);
    const isSliding = Number.isFinite(fSlide);
    return {
      sampleSeq,
      uiSeq: raw.runtime?.seq ?? null,
      perfMs: raw.perfMs,
      t,
      x,
      a,
      f: isSliding ? fSlide : fStatic,
      isSliding,
      tex: raw.tex,
      simTime: raw.runtime?.simTime ?? null,
      state: raw.runtime?.state ?? null,
      lastParamEdit: raw.runtime?.lastParamEdit ?? null,
      sampler: 'atomic-single-eval',
    };
  };
  const readRuntimeOnly = async () =>
    page.evaluate(() => (typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null));

  // Select static-equilibrium preset (pull-block, manual), set N=10, mu_s=0.4, mu_k=0.3, F_pull=5
  const presetBtn = page.locator('[data-preset-id="static-equilibrium"]');
  if ((await presetBtn.count()) > 0) await presetBtn.click();
  await page.waitForTimeout(140);
  await setRangeValue(page.locator('[data-testid="sf-param-normalForceOverrideN"]'), 10);
  await setRangeValue(page.locator('[data-testid="sf-param-muStatic"]'), 0.4);
  await setRangeValue(page.locator('[data-testid="sf-param-muKinetic"]'), 0.3);
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 5);
  await page.waitForTimeout(140);

  const playBtn = page.locator('[data-testid="btn-play-pause"], [data-testid="sf-play-pause"]').first();
  const resetBtn = page.locator('[data-testid="btn-reset"], [data-testid="sf-reset"]').or(page.locator('button').filter({ hasText: /^复位$|^重置$/ })).first();
  const massCases = [];
  for (const massKg of [2, 3, 4]) {
    if ((await resetBtn.count()) > 0) await resetBtn.click();
    await setRangeValue(page.locator('[data-testid="sf-param-massKg"]'), massKg);
    await page.waitForTimeout(150);
    const t0 = await readSimTime();
    const f0 = await readOfflineFormulaTex(page);
    const x0 = extractNum(f0.tex, /x\s*=\s*(-?\d+\.\d+)/);
    const actualAccel = extractNum(f0.tex, /a\s*=\s*(-?\d+\.\d+)/);
    const actualFriction = extractNum(f0.tex, /f_\{\\text\{滑\}\}\s*=\s*[\d.]+\s*\\times\s*[\d.]+\s*=\s*(\d+\.\d+)/);
    const hasActualNormal10 = /0\.30\s*\\times\s*10\.0\s*=\s*3\.00/.test(f0.tex);
    const hasWrongMg294 = f0.tex.includes('29.4') || f0.tex.includes('\\mu_k m g');

    await playBtn.click();
    await page.waitForTimeout(450);
    await playBtn.click();
    await page.waitForTimeout(140);
    const t1 = await readSimTime();
    const f1 = await readOfflineFormulaTex(page);
    const actualDisp = extractNum(f1.tex, /x\s*=\s*(-?\d+\.\d+)/);
    const shotPath = path.join(shotDir, `offline-J06-m${massKg}kg.png`);
    await page.screenshot({ path: shotPath });
    massCases.push({
      massKg,
      t0,
      t1,
      x0,
      v0: 0,
      timeAbsTol: 0.002,
      actualAccel,
      actualFriction,
      actualDisp,
      hasActualNormal10,
      hasWrongMg294,
      source: 'offline-formula-tex',
      screenshot: path.relative(repoRoot, shotPath),
    });
  }
  const massEval = evaluateJ06Payload({ massCases });

  // Continuity Path 1: pause at ~1.1 s (5 N) -> reduce pullForceN to 3 N -> resume ~0.7 s
  await resetBtn.click();
  await setRangeValue(page.locator('[data-testid="sf-param-massKg"]'), 3);
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 5);
  await page.waitForTimeout(140);
  await playBtn.click();
  await page.waitForTimeout(1100);
  await playBtn.click();
  await page.waitForTimeout(150);
  const pauseBefore = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-pause-before.png') });

  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 3);
  await page.waitForTimeout(160);
  const pauseAfter = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-pause-after.png') });

  await playBtn.click();
  await page.waitForTimeout(700);
  await playBtn.click();
  await page.waitForTimeout(150);
  const pauseResume = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-pause-resume.png') });

  // Continuity Path 2: live edit while playing (no pause between 5 N and 3 N)
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 5);
  await resetBtn.click();
  await page.waitForTimeout(140);
  await playBtn.click();
  await page.waitForTimeout(1100);
  const liveBeforeLegacy = await readJ06SnapLegacy();
  const liveBefore = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-live-before.png') });
  const rtSw0 = await readRuntimeOnly();
  const tSw0 = rtSw0?.simTime ?? (await readSimTime());
  const prevEditSeq = rtSw0?.lastParamEdit?.seq ?? null;
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 3);
  const rtSw1 = await readRuntimeOnly();
  const exactEdit = rtSw1?.lastParamEdit && rtSw1.lastParamEdit.seq !== prevEditSeq ? rtSw1.lastParamEdit : null;
  const tSw1 = rtSw1?.simTime ?? (await readSimTime());
  const tSwitchExact = exactEdit?.after?.t ?? (exactEdit?.before?.t ?? null);
  const tSwitch = Number.isFinite(tSwitchExact)
    ? tSwitchExact
    : Number.isFinite(tSw0) && Number.isFinite(tSw1)
      ? 0.5 * (tSw0 + tSw1)
      : liveBefore.t;
  const tSwitchHalfSpan = Number.isFinite(tSwitchExact)
    ? 0.002
    : Number.isFinite(tSw0) && Number.isFinite(tSw1)
      ? 0.5 * Math.abs(tSw1 - tSw0)
      : 0.03;
  await page.waitForTimeout(180);
  const liveAfterLegacy = await readJ06SnapLegacy();
  const liveAfter = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-live-after.png') });
  await page.waitForTimeout(680);
  await playBtn.click();
  await page.waitForTimeout(150);
  const liveEnd = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-live-end.png') });

  // Engine continuity check at the exact instant of live parameter edit (from runtime audit hook).
  const switchContinuityEval = evaluateJ06ExactSwitchSnapshot(exactEdit, liveEnd, prevEditSeq ?? 0);

  // Continuity Path 3: direct load from rest at 3 N (must stay static at origin)
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 3);
  await resetBtn.click();
  await page.waitForTimeout(140);
  await playBtn.click();
  await page.waitForTimeout(680);
  await playBtn.click();
  await page.waitForTimeout(150);
  const staticDirectLoad = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-static-direct.png') });

  // Continuity Path 4: 5 -> 2 N deceleration-to-stop regression
  const speedSel = page.locator('select[aria-label="播放倍速"]');
  const hasSpeed2 = (await speedSel.locator('option[value="2"]').count()) > 0;
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 5);
  await resetBtn.click();
  await page.waitForTimeout(140);
  await playBtn.click();
  await page.waitForTimeout(900);
  await playBtn.click();
  await page.waitForTimeout(140);
  await setRangeValue(page.locator('[data-testid="sf-param-pullForceN"]'), 2);
  await page.waitForTimeout(140);
  const decelMid = await readJ06Snap();
  if (hasSpeed2) await speedSel.selectOption('2');
  await playBtn.click();
  await page.waitForTimeout(hasSpeed2 ? 1500 : 2800);
  await playBtn.click();
  await page.waitForTimeout(140);
  const decelStop = await readJ06Snap();
  await page.screenshot({ path: path.join(shotDir, 'offline-J06-decel-2N-stop.png') });
  if (hasSpeed2) await speedSel.selectOption('1');
  const decelAssertions = [
    makeAssertion({ key: 'j06Decel2NMidAccel', unit: 'm/s²', inputs: { pullForceN: 2, fK: 3, m: 3 }, expected: -1 / 3, actual: decelMid.a, absTol: 0.02, source: 'offline-j06-decel' }),
    makeAssertion({ key: 'j06Decel2NMidFriction', unit: 'N', inputs: { pullForceN: 2, fK: 3 }, expected: 3, actual: decelMid.f, absTol: 0.02, source: 'offline-j06-decel' }),
    makeAssertion({ key: 'j06Decel2NStopAccel', unit: 'm/s²', inputs: { pullForceN: 2 }, expected: 0, actual: decelStop.a, absTol: 0.01, source: 'offline-j06-decel' }),
    makeAssertion({ key: 'j06Decel2NStopFriction', unit: 'N', inputs: { pullForceN: 2 }, expected: 2, actual: decelStop.f, absTol: 0.02, source: 'offline-j06-decel' }),
  ];
  const decelVal = validateAssertionsList(decelAssertions);
  const decel2NEval = { ok: decelVal.ok && decelMid.isSliding && !decelStop.isSliding, mid: decelMid, stop: decelStop, assertions: decelAssertions, failures: decelVal.failed.map((x) => x.key) };

  // codex-r505 A: 3 ramp-cap cases past 5 s to ~6.2 s (m=6, mu_s=0.8, mu_k=0.3, r=8, cap=40 N)
  const readCanvas6 = async () =>
    page.evaluate(() => {
      const c = document.querySelector('canvas');
      const texts = c && window.__pfCanvasTextLogByCanvas ? (window.__pfCanvasTextLogByCanvas.get(c) ?? []) : [];
      const lines = c && window.__pfCanvasLineLogByCanvas ? (window.__pfCanvasLineLogByCanvas.get(c) ?? []) : [];
      const massText = texts.find((e) => /m\s*=\s*6\.0\s*kg/.test(e.text));
      const badgeText = texts.find((e) => e.text.startsWith('●'));
      return { blockX: massText ? massText.x : null, badge: badgeText ? badgeText.text : '', lines };
    });
  const rampPresetBtn = page.locator('[data-preset-id="ramp-transition"]');
  if ((await rampPresetBtn.count()) > 0) await rampPresetBtn.click();
  await page.waitForTimeout(160);
  await setRangeValue(page.locator('[data-testid="sf-param-massKg"]'), 6);
  await setRangeValue(page.locator('[data-testid="sf-param-muStatic"]'), 0.8);
  await setRangeValue(page.locator('[data-testid="sf-param-muKinetic"]'), 0.3);
  await setRangeValue(page.locator('[data-testid="sf-param-rampRateNS"]'), 8);
  if (hasSpeed2) await speedSel.selectOption('2');
  const rampCapCases = [];
  for (const [overrideN, expectBreakaway, maxFric] of [
    [49, true, 50],
    [50, false, 50],
    [0, false, 60],
  ]) {
    await setRangeValue(page.locator('[data-testid="sf-param-normalForceOverrideN"]'), overrideN);
    await resetBtn.click();
    await page.waitForTimeout(160);
    const initPos = await readCanvas6();
    await playBtn.click();
    const deadline = Date.now() + 12000;
    while (Date.now() < deadline) {
      const tNow = await readSimTime();
      if (Number.isFinite(tNow) && tNow >= 6.1) break;
      await page.waitForTimeout(200);
    }
    await playBtn.click();
    await page.waitForTimeout(160);
    const snap = await readJ06Snap();
    const endInfo = await readCanvas6();
    const curve = extractJ06CurveMetricsFromLines(endInfo.lines, maxFric);
    const shotPath = path.join(shotDir, `offline-J06-ramp-cap-N${overrideN}.png`);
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
  const rampCapEval = evaluateJ06RampCapCases(rampCapCases, 'offline-j06-ramp-cap');

  const flowEval = evaluateJ06ContinuityFlow({
    timeAbsTol: 0.002,
    dispAbsTol: 0.01,
    source: 'offline-j06-continuity',
    pauseEditResume: { before: pauseBefore, after: pauseAfter, resume: pauseResume },
    liveEdit: { before: liveBefore, after: liveAfter, end: liveEnd, tSwitch, tSwitchHalfSpan },
    staticDirectLoad,
  });

  const legacyFlowEval = evaluateJ06ContinuityFlow({
    timeAbsTol: 0.002,
    dispAbsTol: 0.01,
    source: 'offline-j06-continuity-legacy-two-eval',
    pauseEditResume: { before: pauseBefore, after: pauseAfter, resume: pauseResume },
    liveEdit: { before: liveBeforeLegacy, after: liveAfterLegacy, end: liveEnd, tSwitch, tSwitchHalfSpan },
    staticDirectLoad,
  });

  const stripRuntime = (s) => {
    if (!s || typeof s !== 'object') return s;
    const { lastParamEdit: _lp, ...rest } = s;
    return rest;
  };

  return {
    ok: massEval.ok && flowEval.ok && switchContinuityEval.ok && decel2NEval.ok && rampCapEval.ok,
    delayReadMs: extraDelayMs,
    cases: massCases,
    massEval,
    continuity: {
      pauseEditResume: { before: stripRuntime(pauseBefore), after: stripRuntime(pauseAfter), resume: stripRuntime(pauseResume) },
      liveEdit: { before: stripRuntime(liveBefore), after: stripRuntime(liveAfter), end: stripRuntime(liveEnd), tSwitch, tSwitchExact, tSwitchHalfSpan },
      liveEditLegacyComparison: {
        ok: legacyFlowEval.ok,
        failures: legacyFlowEval.failures,
        before: { t: liveBeforeLegacy.t, x: liveBeforeLegacy.x, a: liveBeforeLegacy.a, sampler: liveBeforeLegacy.sampler },
        after: { t: liveAfterLegacy.t, x: liveAfterLegacy.x, a: liveAfterLegacy.a, sampler: liveAfterLegacy.sampler },
      },
      staticDirectLoad: stripRuntime(staticDirectLoad),
    },
    switchContinuityEval,
    flowEval,
    decel2NEval,
    rampCapCases: rampCapCases.map(({ curve, ...rest }) => ({ ...rest, curveSummary: { foundAxes: curve.foundAxes, endF: curve.endF, endFric: curve.endFric, minDropBelowDiagN: curve.minDropBelowDiagN, hasPeakNear392: curve.hasPeakNear392, hasDropNear147: curve.hasDropNear147 } })),
    rampCapEval,
  };
}

async function runJ10OfflineFiveCases(page, shotDir) {
  const presetBtn = page.locator('[data-preset-id="lens-real-magnified"]');
  if ((await presetBtn.count()) > 0) await presetBtn.click();
  await page.waitForTimeout(160);

  const table = [
    { f: 20, u: 18, s: 60, expectedV: -180, expectedM: 10, expectScreen: '虚像不可承接', tag: 'u18' },
    { f: 20, u: 20, s: 60, expectedV: null, expectedM: null, expectScreen: '平行', tag: 'u20' },
    { f: 20, u: 22, s: 220, expectedV: 220, expectedM: -10, expectScreen: '清晰承接实像', tag: 'u22' },
    { f: 20, u: 30, s: 60, expectedV: 60, expectedM: -2, expectScreen: '清晰承接实像', tag: 'u30' },
    { f: 10, u: 30, s: 15, expectedV: 15, expectedM: -0.5, expectScreen: '清晰承接实像', tag: 'f10u30' },
  ];
  const rows = [];
  for (const tc of table) {
    await setRangeValue(page.locator('[data-testid="sf-param-focalLengthCm"]'), tc.f);
    await setRangeValue(page.locator('[data-testid="sf-param-objectDistCm"]'), tc.u);
    await setRangeValue(page.locator('[data-testid="sf-param-screenDistCm"]'), tc.s);
    await page.waitForTimeout(160);
    const ft = await readOfflineFormulaTex(page);
    const shotPath = path.join(shotDir, `offline-J10-${tc.tag}.png`);
    await page.screenshot({ path: shotPath });
    let ok = false;
    let actualV = null;
    let actualM = null;
    if (tc.expectedV === null) {
      ok = ft.tex.includes('无有限像') && ft.tex.includes('平行') && !ft.tex.includes('999');
    } else {
      actualV = extractNum(ft.tex, /v\s*=\s*(-?\d+(?:\.\d+)?)/);
      actualM = extractNum(ft.tex, /M\s*=\s*\+?(-?\d+(?:\.\d+)?)/);
      ok =
        Number.isFinite(actualV) &&
        Math.abs(actualV - tc.expectedV) <= 0.2 &&
        Number.isFinite(actualM) &&
        Math.abs(actualM - tc.expectedM) <= 0.05 &&
        ft.tex.includes(tc.expectScreen);
    }
    rows.push({ ...tc, actualV, actualM, screenshot: path.relative(repoRoot, shotPath), ok });
  }
  return { ok: rows.length === 5 && rows.every((r) => r.ok), rows };
}

async function runJ08OfflineB1(page) {
  const steps = [];
  const readText = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
  const readFormula = async () => {
    const formula = page.locator('[data-testid="formula-card"], .katex').first();
    return (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  };

  // Switch to blank 10 ohm preset
  const blankBtn = page.locator('[data-preset-id="manual-blank-10ohm"]');
  if ((await blankBtn.count()) > 0) {
    await blankBtn.click();
  } else {
    const sel = page.locator('select').first();
    await sel.selectOption('manual-blank-10ohm');
  }
  await page.waitForTimeout(160);
  const t0 = await readFormula();
  steps.push({ step: 'blank-10ohm', ok: t0.includes('n=0') || t0.includes('n = 0') || t0.includes('未拟合') });

  // Record 3 V
  const recordBtn = page.locator('[data-testid="btn-action-record-sample"]');
  const clearBtn = page.locator('[data-testid="btn-action-clear-samples"]');
  const hasActions = (await recordBtn.count()) > 0 && (await clearBtn.count()) > 0;
  if (!hasActions) {
    return { ok: false, reason: 'MISSING_J08_ACTION_BUTTONS', steps };
  }

  await recordBtn.click();
  await page.waitForTimeout(160);
  const t1 = await readText();
  steps.push({ step: 'record-3v', ok: /n\s*=\s*1/.test(t1) && /0\.30/.test(t1) });

  // Adjust voltage to 3.5 V -> must retain first sample (n=1, I=0.35)
  const uSlider = page.locator('[data-testid="sf-param-voltageV"]');
  const rSlider = page.locator('[data-testid="sf-param-resistanceOhm"]');
  await setRangeValue(uSlider, 3.5);
  await page.waitForTimeout(160);
  const t2 = await readText();
  steps.push({ step: 'adjust-3.5v-keeps-n1', ok: /n\s*=\s*1/.test(t2) && /0\.35/.test(t2) });

  // Record twice at 3.5 V -> deduplicated n=2, slope=0.100
  await recordBtn.click();
  await page.waitForTimeout(120);
  await recordBtn.click();
  await page.waitForTimeout(160);
  const t3 = await readText();
  steps.push({ step: 'record-3.5v-dedup-n2', ok: /n\s*=\s*2/.test(t3) && /0\.100/.test(t3) });

  // Adjust to 5 V and record -> n=3
  await setRangeValue(uSlider, 5);
  await page.waitForTimeout(140);
  await recordBtn.click();
  await page.waitForTimeout(160);
  const t4 = await readText();
  steps.push({ step: 'record-5v-n3', ok: /n\s*=\s*3/.test(t4) && /0\.50/.test(t4) });

  // Switch R to 20 ohm -> archived old group, active n=0, I=0.25, no fake 0.075
  await setRangeValue(rSlider, 20);
  await page.waitForTimeout(160);
  const t5 = await readText();
  steps.push({ step: 'switch-20ohm-isolated', ok: /n\s*=\s*0/.test(t5) && /0\.25/.test(t5) && !/0\.075/.test(t5) });

  // Record at 5 V and 3 V -> n=2, slope=0.050
  await recordBtn.click();
  await page.waitForTimeout(140);
  await setRangeValue(uSlider, 3);
  await page.waitForTimeout(140);
  await recordBtn.click();
  await page.waitForTimeout(160);
  const t6 = await readText();
  steps.push({ step: 'record-20ohm-n2-slope005', ok: /n\s*=\s*2/.test(t6) && /0\.050/.test(t6) && !/0\.075/.test(t6) });

  // Clear -> n=0
  await clearBtn.click();
  await page.waitForTimeout(160);
  const t7 = await readText();
  steps.push({ step: 'clear-n0', ok: /n\s*=\s*0/.test(t7) });

  // Zero-resistance limit -> explicit short warning, blocks recording
  const zeroBtn = page.locator('[data-preset-id="zero-resistance-limit"]');
  if ((await zeroBtn.count()) > 0) await zeroBtn.click();
  await page.waitForTimeout(160);
  const t8 = await readText();
  steps.push({ step: 'zero-resistance-warning', ok: /短路/.test(t8) });

  return { ok: steps.every((s) => s.ok), steps };
}

async function runO01OfflineChecks(page, shotDir, { playDisabled, stepDisabled }) {
  const clockText = await page.locator('[data-testid="sf-summary-clock"]').innerText().catch(() => '');
  const isDeclaredStatic = /静态/.test(clockText);
  const presetSelect = page.locator('select[aria-label="课堂预设"]');
  const presetBtn = page.locator('[data-preset-id="air-wedge-flat-fringes"]');
  if ((await presetBtn.count()) > 0) await presetBtn.click();
  else if ((await presetSelect.count()) > 0) await presetSelect.selectOption('air-wedge-flat-fringes');
  await page.waitForTimeout(160);
  const slider = page.locator('[data-testid="sf-param-wedgeAngleDeg"]');
  const initialVal = Number(await slider.inputValue());
  const rows = [];
  for (let i = 0; i <= 15; i++) {
    const deg = i / 500;
    await setRangeValue(slider, deg);
    await page.waitForTimeout(150);
    const snap = await slider.evaluate((el) => {
      const spacingEl = document.querySelector('[data-testid="sf-o01-wedgeFringeSpacingMm"]');
      const spacingText = spacingEl ? (spacingEl.textContent ?? '').trim() : '';
      const finiteMm = (document.body.innerText || '')
        .split('\n')
        .filter((s) => /^\s*[\d.]+\s*mm\s*$/.test(s));
      return {
        input: el.value,
        label: el.parentElement ? el.parentElement.innerText : '',
        spacingText,
        finiteMm,
      };
    });
    const expected = i > 0 ? 0.000589 / (2 * Math.tan((deg * Math.PI) / 180)) : null;
    const actual = snap.finiteMm.length === 1 ? parseFloat(snap.finiteMm[0]) : null;
    const labelMatch = snap.label.match(/([\d.]+)\s*°/);
    const ok =
      snap.input !== '' &&
      Number(snap.input) === deg &&
      Number(labelMatch?.[1]) === deg &&
      (i === 0
        ? snap.finiteMm.length === 0 && (snap.spacingText === '—' || snap.spacingText === '' || /undefined|无/.test(snap.spacingText))
        : Number.isFinite(actual) && Math.abs(actual - expected) <= 0.0000051);
    rows.push({ deg, ...snap, expected, actual, ok });
    if (i <= 2 || !ok) {
      await page.screenshot({ path: path.join(shotDir, `offline-O01-angle-${i}.png`) });
    }
  }
  // Restore initial preset (select a sibling first when using <select> so onChange always fires).
  if ((await presetBtn.count()) > 0) {
    const otherBtn = page.locator('[data-preset-id="newtons-rings-standard"]');
    if ((await otherBtn.count()) > 0) {
      await otherBtn.click();
      await page.waitForTimeout(100);
    }
    await presetBtn.click();
  } else if ((await presetSelect.count()) > 0) {
    await presetSelect.selectOption('newtons-rings-standard');
    await page.waitForTimeout(100);
    await presetSelect.selectOption('air-wedge-flat-fringes');
  }
  await page.waitForTimeout(180);
  const restoredVal = Number(await slider.inputValue());
  const restoredSpacingText = (await page.locator('[data-testid="sf-o01-wedgeFringeSpacingMm"]').innerText().catch(() => '')).trim();
  const restoredExpected = initialVal > 0 ? 0.000589 / (2 * Math.tan((initialVal * Math.PI) / 180)) : null;
  const restoredActual = parseFloat(restoredSpacingText);
  const restoredOk =
    Number.isFinite(restoredVal) &&
    Math.abs(restoredVal - initialVal) <= 1e-6 &&
    (restoredExpected === null || (Number.isFinite(restoredActual) && Math.abs(restoredActual - restoredExpected) <= 0.0000051));

  return {
    ok: playDisabled && stepDisabled && isDeclaredStatic && rows.length === 16 && rows.every((r) => r.ok) && restoredOk,
    playLocked: playDisabled,
    stepLocked: stepDisabled,
    isDeclaredStatic,
    clockText,
    initialVal,
    restoredVal,
    restoredSpacingText,
    restoredOk,
    rows,
  };
}

async function run() {
  if (process.argv.includes('--negative-selftest')) {
    runOfflineNegativeSelftest();
    return;
  }
  if (!fs.existsSync(sliceDir)) {
    throw new Error(`Missing singlefile directory: ${path.relative(repoRoot, sliceDir)}`);
  }
  const files = fs.readdirSync(sliceDir)
    .filter((file) => file.toLowerCase().endsWith('.html'))
    .filter((file) => !j06Only || file === 'tb-b1-friction-transition.html')
    .sort();
  if (files.length === 0) {
    throw new Error(`No HTML slices found in ${path.relative(repoRoot, sliceDir)}`);
  }

  const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
  const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
  const shotDir = shotDirArg
    ? path.resolve(repoRoot, shotDirArg.slice('--shot-dir='.length))
    : path.join(repoRoot, 'artifacts/ui-audit/v6', batch, 'offline');
  fs.mkdirSync(shotDir, { recursive: true });
  fs.mkdirSync(path.dirname(effectiveOutPath), { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath });
  const results = [];

  try {
    for (const file of files) {
      const modelId = file.replace(/\.html$/i, '');
      const isStatic = STATIC_SLICE_MODELS.has(modelId);
      const fullPath = path.join(sliceDir, file);
      const bytes = fs.statSync(fullPath).size;
      const sha256Before = sha256Of(fullPath);
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      const httpAttempts = [];
      const errors = [];
      await context.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith('http://') || u.startsWith('https://')) {
          httpAttempts.push(u);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      const page = await context.newPage();
      if (modelId === 'tb-b1-friction-transition') {
        await page.addInitScript(() => {
          const textMap = new WeakMap();
          const lineMap = new WeakMap();
          const pathMap = new WeakMap();
          Object.defineProperty(window, '__pfCanvasTextLogByCanvas', { value: textMap, writable: false });
          Object.defineProperty(window, '__pfCanvasLineLogByCanvas', { value: lineMap, writable: false });
          const getT = (c) => { let a = textMap.get(c); if (!a) { a = []; textMap.set(c, a); } return a; };
          const getL = (c) => { let a = lineMap.get(c); if (!a) { a = []; lineMap.set(c, a); } return a; };
          const mapPt = (ctx, x, y) => {
            const rect = ctx.canvas.getBoundingClientRect();
            const m = ctx.getTransform();
            const px = m.a * x + m.c * y + m.e;
            const py = m.b * x + m.d * y + m.f;
            const sx = ctx.canvas.width > 0 ? rect.width / ctx.canvas.width : 1;
            const sy = ctx.canvas.height > 0 ? rect.height / ctx.canvas.height : 1;
            return { x: rect.left + px * sx, y: rect.top + py * sy };
          };
          const origBegin = CanvasRenderingContext2D.prototype.beginPath;
          CanvasRenderingContext2D.prototype.beginPath = function () { pathMap.set(this, { cur: null, segs: [] }); return origBegin.call(this); };
          const origMove = CanvasRenderingContext2D.prototype.moveTo;
          CanvasRenderingContext2D.prototype.moveTo = function (x, y) { const info = pathMap.get(this) ?? { cur: null, segs: [] }; info.cur = mapPt(this, x, y); pathMap.set(this, info); return origMove.call(this, x, y); };
          const origLine = CanvasRenderingContext2D.prototype.lineTo;
          CanvasRenderingContext2D.prototype.lineTo = function (x, y) { const info = pathMap.get(this) ?? { cur: null, segs: [] }; const n = mapPt(this, x, y); if (info.cur) info.segs.push({ x1: info.cur.x, y1: info.cur.y, x2: n.x, y2: n.y }); info.cur = n; pathMap.set(this, info); return origLine.call(this, x, y); };
          const origStroke = CanvasRenderingContext2D.prototype.stroke;
          CanvasRenderingContext2D.prototype.stroke = function (...args) {
            const info = pathMap.get(this);
            if (info && info.segs.length > 0 && this.globalAlpha > 0) {
              const dashed = Array.isArray(this.getLineDash()) && this.getLineDash().length > 0;
              const style = typeof this.strokeStyle === 'string' ? this.strokeStyle : '';
              const lineWidth = this.lineWidth;
              for (const s of info.segs) getL(this.canvas).push({ ...s, strokeStyle: style, dashed, lineWidth });
            }
            return origStroke.apply(this, args);
          };
          const origClear = CanvasRenderingContext2D.prototype.clearRect;
          CanvasRenderingContext2D.prototype.clearRect = function (...args) {
            if (args[2] >= this.canvas.width * 0.5 && args[3] >= this.canvas.height * 0.5) { getT(this.canvas).length = 0; getL(this.canvas).length = 0; }
            return origClear.apply(this, args);
          };
          const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
          CanvasRenderingContext2D.prototype.fillRect = function (...args) {
            const m = this.getTransform();
            if (Math.abs(args[2] * m.a) >= this.canvas.width * 0.8 && Math.abs(args[3] * m.d) >= this.canvas.height * 0.8) { getT(this.canvas).length = 0; getL(this.canvas).length = 0; }
            return origFillRect.apply(this, args);
          };
          const origFillText = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
            const str = String(text ?? '');
            if (str.trim() && this.globalAlpha > 0.01) { const p = mapPt(this, x, y); getT(this.canvas).push({ text: str, x: p.x, y: p.y }); }
            return origFillText.call(this, text, x, y, maxWidth);
          };
        });
      }
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      });

      await page.goto(pathToFileURL(fullPath).href, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(450);

      const stageInfo = await page.evaluate(() => {
        const canvas = document.querySelector('canvas');
        const svgStage = document.querySelector('[data-testid="v5-svg-canvas"]');
        if (canvas) {
          const r = canvas.getBoundingClientRect();
          return { hasStage: r.width > 100 && r.height > 100, stageKind: 'canvas' };
        }
        if (svgStage) {
          const r = svgStage.getBoundingClientRect();
          return { hasStage: r.width > 100 && r.height > 100, stageKind: 'svg' };
        }
        return { hasStage: false, stageKind: 'missing' };
      });

      const playBtn = page.locator('[data-testid="btn-play-pause"], [data-testid="sf-play-pause"]').first();
      const hasPlayBtn = (await playBtn.count()) > 0;
      const playDisabled = hasPlayBtn ? await playBtn.isDisabled().catch(() => true) : true;
      const stepBtn = page.locator('button').filter({ hasText: /^单步$/ }).first();
      const hasStepBtn = (await stepBtn.count()) > 0;
      const stepDisabled = hasStepBtn ? await stepBtn.isDisabled().catch(() => true) : true;

      let canPlay = false;
      let played = false;
      let staticParamCheck = null;
      let j08B1 = null;
      let j06Override = null;
      let j10FiveCases = null;
      let o01StaticCheck = null;

      if (modelId === 'junior-ohms-law') {
        canPlay = !playDisabled;
        j08B1 = await runJ08OfflineB1(page);
        played = j08B1.ok;
      } else if (modelId === 'optics-wave-interference') {
        canPlay = !playDisabled;
        o01StaticCheck = await runO01OfflineChecks(page, shotDir, { playDisabled, stepDisabled });
        staticParamCheck = {
          playLocked: playDisabled,
          stepLocked: stepDisabled,
          paramChangedReadout: o01StaticCheck.ok,
        };
        played = o01StaticCheck.ok;
      } else if (modelId === 'gk-optics-thin-lens-mirror-combo') {
        canPlay = !playDisabled;
        j10FiveCases = await runJ10OfflineFiveCases(page, shotDir);
        staticParamCheck = { playLocked: playDisabled, stepLocked: stepDisabled, paramChangedReadout: j10FiveCases.ok };
        played = playDisabled && stepDisabled && j10FiveCases.ok;
      } else if (modelId === 'tb-b1-friction-transition') {
        canPlay = hasPlayBtn && !playDisabled;
        if (canPlay) {
          j06Override = await runJ06OfflineOverride(page, shotDir, { delayReadMs });
          played = j06Override.ok;
        }
      } else if (isStatic) {
        canPlay = !playDisabled;
        const textBefore = await page.locator('body').innerText();
        const sliders = page.locator('input[type="range"][data-testid^="sf-param-"]');
        const sliderCount = await sliders.count();
        let paramChangedReadout = false;
        if (sliderCount > 0) {
          const first = sliders.first();
          const curVal = Number(await first.inputValue());
          const maxVal = Number(await first.getAttribute('max'));
          const minVal = Number(await first.getAttribute('min'));
          const stepVal = Number(await first.getAttribute('step')) || 1;
          const nextVal = curVal + stepVal <= maxVal ? curVal + stepVal : Math.max(minVal, curVal - stepVal);
          await setRangeValue(first, nextVal);
          await page.waitForTimeout(180);
          const textAfter = await page.locator('body').innerText();
          paramChangedReadout = textAfter !== textBefore;
          // Restore initial preset
          const presetBtn = page.locator('[data-preset-id]').first();
          if ((await presetBtn.count()) > 0) {
            await presetBtn.click();
            await page.waitForTimeout(120);
          }
        } else {
          // Some static models (e.g., transformer/photoelectric/electrical-error/optics-ray) use select/button controls or range sliders
          const anyRange = page.locator('input[type="range"]').first();
          if ((await anyRange.count()) > 0) {
            const curVal = Number(await anyRange.inputValue());
            const maxVal = Number(await anyRange.getAttribute('max'));
            const minVal = Number(await anyRange.getAttribute('min'));
            const stepVal = Number(await anyRange.getAttribute('step')) || 1;
            const nextVal = curVal + stepVal <= maxVal ? curVal + stepVal : Math.max(minVal, curVal - stepVal);
            await setRangeValue(anyRange, nextVal);
            await page.waitForTimeout(180);
            paramChangedReadout = (await page.locator('body').innerText()) !== textBefore;
          } else {
            const presets = page.locator('[data-preset-id]');
            if ((await presets.count()) > 1) {
              await presets.nth(1).click();
              await page.waitForTimeout(180);
              paramChangedReadout = (await page.locator('body').innerText()) !== textBefore;
              await presets.first().click();
              await page.waitForTimeout(120);
            }
          }
        }
        staticParamCheck = { playLocked: playDisabled, stepLocked: stepDisabled, paramChangedReadout };
        played = playDisabled && stepDisabled && paramChangedReadout;
      } else {
        canPlay = hasPlayBtn && !playDisabled;
        if (canPlay) {
          const beforeText = await page.locator('body').innerText();
          const beforeTime = beforeText.match(/t\*?\s*=\s*([0-9.]+)/)?.[1] ?? null;
          await playBtn.click();
          await page.waitForTimeout(550);
          await playBtn.click();
          await page.waitForTimeout(150);
          const afterText = await page.locator('body').innerText();
          const afterTime = afterText.match(/t\*?\s*=\s*([0-9.]+)/)?.[1] ?? null;
          played =
            beforeTime !== null && afterTime !== null
              ? Number(afterTime) > Number(beforeTime)
              : afterText !== beforeText;
        }
      }

      await context.close();
      const sha256After = sha256Of(fullPath);
      const sha256Stable = sha256Before === sha256After;
      const ok =
        stageInfo.hasStage &&
        errors.length === 0 &&
        httpAttempts.length === 0 &&
        sha256Stable &&
        evaluateOfflineSliceVerdict({
          modelId,
          isStatic,
          playDisabled,
          stepDisabled,
          played,
          o01Ok: o01StaticCheck?.ok,
          j08Ok: j08B1?.ok,
        });

      results.push({
        file,
        modelId,
        kind: isStatic ? 'static' : 'dynamic',
        exists: true,
        bytes,
        sha256: sha256Before,
        sha256Before,
        sha256After,
        sha256Stable,
        hasStage: stageInfo.hasStage,
        stageKind: stageInfo.stageKind,
        canPlay,
        playDisabled,
        stepDisabled,
        played,
        staticParamCheck,
        o01StaticCheck,
        j08B1,
        j06Override,
        j10FiveCases,
        httpAttempts,
        errors,
        ok,
      });
    }
  } finally {
    await browser.close();
  }

  const report = {
    schemaVersion: 2,
    generatedAtUtc: new Date().toISOString(),
    batch,
    sliceDir: `artifacts/v6/${batch}/singlefile`,
    total: results.length,
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results,
  };
  fs.mkdirSync(path.dirname(effectiveOutPath), { recursive: true });
  fs.writeFileSync(effectiveOutPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(report, null, 2));
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
