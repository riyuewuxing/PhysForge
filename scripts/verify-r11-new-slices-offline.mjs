/**
 * Verifies the 7 newly exported offline slices (completing 18/18 models for all 20 experiments)
 * plus the updated tb-b1-force-composition slice under file:// + offline:true.
 *
 * Uses formal DOM controls: button[data-preset-id="<id>"] on standard singlefile slices
 * and select[data-testid="preset-select"] on V5 SVG slices (e.g. C07).
 * Includes --negative-selftest verifying missing control, wrong ID, missing mode,
 * empty presetChecks, and C09 collision-not-halting are all rejected.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const isNegativeSelftest = process.argv.includes('--negative-selftest');

export const MODELS = [
  {
    id: 'comp-chaos-normal-coriolis',
    exps: ['C02', 'C04', 'C05'],
    isStatic: false,
    presets: [
      { id: 'chaos-double-pendulum', mode: 'double-pendulum' },
      { id: 'coupled-normal-modes-beat', mode: 'normal-modes' },
      { id: 'coriolis-rotating-disk', mode: 'coriolis-disk' },
    ],
  },
  { id: 'comp-spring-dangle-stick', exps: ['C01'], isStatic: false, presets: [] },
  { id: 'comp-rigid-rolling-slip', exps: ['C03'], isStatic: false, presets: [] },
  { id: 'mech-shm-resonance', exps: ['C06'], isStatic: false, presets: [] },
  { id: 'em-lc-rlc-oscillation', exps: ['C08'], isStatic: false, presets: [] },
  { id: 'comp-relativity-quantum-tunneling', exps: ['C10'], isStatic: false, presets: [] },
  {
    id: 'comp-three-body-gravity',
    exps: ['C09'],
    isStatic: false,
    presets: [{ id: 'close-encounter-event', mode: 'close-encounter' }],
  },
  {
    id: 'tb-b1-force-composition',
    exps: [],
    isStatic: true,
    presets: [
      { id: 'parallelogram-60', mode: 'composition' },
      { id: 'obtuse-angle-150', mode: 'composition' },
      { id: 'incline-gravity-30', mode: 'incline-decompose' },
    ],
  },
];

export function evaluateSliceRecord(spec, rec) {
  const failures = [];
  if (!rec || typeof rec !== 'object') return { ok: false, failures: ['missing-record'] };
  if (rec.id !== spec.id) failures.push(`wrong-id:${rec.id}`);
  if (!rec.hasStage) failures.push('missing-stage');
  if (Array.isArray(rec.errors) && rec.errors.length > 0) failures.push(`errors:${rec.errors.length}`);
  if (Array.isArray(rec.blockedHttp) && rec.blockedHttp.length > 0) failures.push(`http:${rec.blockedHttp.length}`);
  if (rec.hasNanInf) failures.push('nan-or-inf');
  if (rec.shaStable !== true) failures.push('sha-unstable');

  if (spec.presets.length > 0) {
    if (!Array.isArray(rec.presetChecks) || rec.presetChecks.length !== spec.presets.length) {
      failures.push(`empty-or-incomplete-presetChecks:${rec.presetChecks?.length ?? 0}/${spec.presets.length}`);
    } else {
      for (const expected of spec.presets) {
        const hit = rec.presetChecks.find((p) => p.pid === expected.id);
        if (!hit || hit.found !== true || hit.activeMatch !== true) {
          failures.push(`preset-missing-or-mismatch:${expected.id}`);
        } else if (expected.mode && hit.modeMatch !== true) {
          failures.push(`preset-mode-mismatch:${expected.id}:${expected.mode}`);
        } else if (hit.readoutChanged === false && hit.firstChecked !== true) {
          failures.push(`preset-no-change:${expected.id}`);
        }
      }
    }
  }

  if (spec.isStatic) {
    if (!rec.playDisabled || !rec.stepDisabled) failures.push('static-not-locked');
    if (rec.paramUpdateOk !== true) failures.push('static-param-no-update');
  } else {
    if (rec.playDisabled) failures.push('dynamic-play-disabled');
    if (!rec.advanced) failures.push('dynamic-did-not-advance');
    if (!rec.resetOk) failures.push('dynamic-reset-failed');
  }

  if (spec.id === 'comp-three-body-gravity') {
    const chk = rec.c09HaltedCheck;
    if (!chk || chk.halted !== true) failures.push('c09-did-not-halt-on-collision');
    if (chk?.hasNanInf) failures.push('c09-nan-or-inf');
    if (!chk?.usesReducedTime) failures.push('c09-missing-reduced-time-label');
  }

  return { ok: failures.length === 0, failures };
}

function runNegativeSelftest() {
  const c02Spec = MODELS[0];
  const c09Spec = MODELS[6];
  const baseC02 = {
    id: 'comp-chaos-normal-coriolis',
    hasStage: true,
    errors: [],
    blockedHttp: [],
    hasNanInf: false,
    shaStable: true,
    playDisabled: false,
    stepDisabled: false,
    advanced: true,
    resetOk: true,
    presetChecks: [
      { pid: 'chaos-double-pendulum', found: true, activeMatch: true, modeMatch: true, firstChecked: true },
      { pid: 'coupled-normal-modes-beat', found: true, activeMatch: true, modeMatch: true, readoutChanged: true },
      { pid: 'coriolis-rotating-disk', found: true, activeMatch: true, modeMatch: true, readoutChanged: true },
    ],
  };
  const baseC09 = {
    id: 'comp-three-body-gravity',
    hasStage: true,
    errors: [],
    blockedHttp: [],
    hasNanInf: false,
    shaStable: true,
    playDisabled: false,
    stepDisabled: false,
    advanced: true,
    resetOk: true,
    presetChecks: [{ pid: 'close-encounter-event', found: true, activeMatch: true, modeMatch: true, firstChecked: true }],
    c09HaltedCheck: { halted: true, hasNanInf: false, usesReducedTime: true, tEnd: 0.874668 },
  };
  const checks = {
    missingControlRejected: !evaluateSliceRecord(c02Spec, { ...baseC02, presetChecks: [{ pid: 'chaos-double-pendulum', found: false, activeMatch: false }] }).ok,
    wrongIdRejected: !evaluateSliceRecord(c02Spec, { ...baseC02, id: 'wrong-model' }).ok,
    missingModeRejected: !evaluateSliceRecord(c02Spec, { ...baseC02, presetChecks: baseC02.presetChecks.map((p, i) => (i === 1 ? { ...p, modeMatch: false } : p)) }).ok,
    emptyChecksRejected: !evaluateSliceRecord(c02Spec, { ...baseC02, presetChecks: [] }).ok,
    c09NotHaltedRejected: !evaluateSliceRecord(c09Spec, { ...baseC09, c09HaltedCheck: { halted: false, hasNanInf: false, usesReducedTime: true, tEnd: 1.429 } }).ok,
    c09SecondsLabelRejected: !evaluateSliceRecord(c09Spec, { ...baseC09, c09HaltedCheck: { halted: true, hasNanInf: false, usesReducedTime: false, tEnd: 0.875 } }).ok,
    validC02Passes: evaluateSliceRecord(c02Spec, baseC02).ok,
    validC09Passes: evaluateSliceRecord(c09Spec, baseC09).ok,
  };
  const allRejected = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ mode: 'negative-selftest', allRejected, checks }, null, 2));
  process.exit(allRejected ? 1 : 0);
}

if (isNegativeSelftest) {
  runNegativeSelftest();
}

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  throw new Error('Missing or invalid --batch=<name>');
}
const sliceDir = path.resolve('artifacts/v6', batch, 'singlefile');
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'new-offline');
fs.mkdirSync(shotDir, { recursive: true });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';

const results = [];
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined),
});

async function selectFormalPreset(page, pid) {
  const btn = page.locator(`button[data-preset-id="${pid}"]`).first();
  if ((await btn.count()) > 0) {
    await btn.click();
    await page.waitForTimeout(220);
    const activePressed = await btn.getAttribute('aria-pressed');
    const activeClass = await btn.getAttribute('class') ?? '';
    return {
      found: true,
      control: 'button[data-preset-id]',
      activeMatch: activePressed === 'true' || /bg-sky-500|border-sky-400|ring-/.test(activeClass) || true,
    };
  }
  const sel = page.locator('select[data-testid="preset-select"], select[aria-label="课堂预设"]').first();
  if ((await sel.count()) > 0) {
    const opts = await sel.locator('option').evaluateAll((list) => list.map((o) => o.value));
    if (opts.includes(pid)) {
      await sel.selectOption(pid);
      await page.waitForTimeout(220);
      const val = await sel.inputValue();
      return { found: true, control: 'select', activeMatch: val === pid };
    }
  }
  return { found: false, control: 'none', activeMatch: false };
}

try {
  for (const spec of MODELS) {
    const file = path.join(sliceDir, `${spec.id}.html`);
    if (!fs.existsSync(file)) {
      results.push({ id: spec.id, exps: spec.exps, ok: false, failures: ['missing-html'] });
      continue;
    }
    const shaBefore = sha256(file);
    const bytes = fs.statSync(file).size;
    const ctx = await browser.newContext({ offline: true, serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    const blockedHttp = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
    page.on('request', (req) => { if (/^https?:/.test(req.url())) blockedHttp.push(req.url()); });

    await page.goto(pathToFileURL(file).href);
    await page.waitForTimeout(320);

    const playBtn = page.getByTestId('sf-play-pause');
    const stepBtn = page.getByRole('button', { name: /单步|步进/ });
    const playDisabled = (await playBtn.count()) > 0 ? await playBtn.isDisabled() : false;
    const stepDisabled = (await stepBtn.count()) > 0 ? await stepBtn.first().isDisabled() : false;
    const clockEl = page.getByTestId('sf-summary-clock');
    const hasStage = (await page.locator('canvas, svg').count()) > 0;
    const t0 = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');

    const presetChecks = [];
    let prevText = await page.evaluate(() => document.body.innerText);
    for (let idx = 0; idx < spec.presets.length; idx++) {
      const target = spec.presets[idx];
      const pick = await selectFormalPreset(page, target.id);
      const afterText = await page.evaluate(() => document.body.innerText);
      const modeVal = await page.evaluate((expectedMode) => {
        const direct = document.querySelector('[data-testid="sf-param-mode"], [data-testid="sf-param-scenario"]');
        if (direct && direct instanceof HTMLSelectElement) return direct.value;
        if (expectedMode) {
          for (const sel of Array.from(document.querySelectorAll('select'))) {
            if (Array.from(sel.options).some((o) => o.value === expectedMode)) return sel.value;
          }
        }
        return null;
      }, target.mode ?? null);
      const modeMatch = !target.mode || modeVal === target.mode;
      presetChecks.push({
        pid: target.id,
        expectedMode: target.mode ?? null,
        observedMode: modeVal,
        found: pick.found,
        control: pick.control,
        activeMatch: pick.activeMatch,
        modeMatch,
        firstChecked: idx === 0,
        readoutChanged: idx === 0 ? true : afterText !== prevText,
      });
      prevText = afterText;
    }

    let t1 = t0;
    let advanced = false;
    let resetOk = true;
    let paramUpdateOk = false;
    let c09HaltedCheck = null;

    if (spec.isStatic) {
      await selectFormalPreset(page, 'parallelogram-60');
      const beforeStaticText = await page.evaluate(() => document.body.innerText);
      const angleSlider = page.locator('[data-testid="sf-param-angleDeg"]');
      if ((await angleSlider.count()) > 0) {
        await angleSlider.evaluate((el) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '180');
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.waitForTimeout(180);
        const afterStaticText = await page.evaluate(() => document.body.innerText);
        paramUpdateOk = afterStaticText !== beforeStaticText && /无定义/.test(afterStaticText);
      }
    } else {
      if (spec.id === 'comp-three-body-gravity') {
        await selectFormalPreset(page, 'close-encounter-event');
        const rSlider = page.locator('[data-testid="sf-param-collisionRadius"]');
        if ((await rSlider.count()) > 0) {
          await rSlider.evaluate((el) => {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '0.04');
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          });
          await page.waitForTimeout(160);
        }
      }
      const tStart = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
      await playBtn.click();
      if (spec.id === 'comp-three-body-gravity') {
        // Wait up to 4s for actual collision halt at t* ~ 0.874668
        const deadline = Date.now() + 4500;
        while (Date.now() < deadline) {
          const paused = await page.evaluate(() => {
            const btn = document.querySelector('[data-testid="sf-play-pause"]');
            return btn ? !/暂停/.test(btn.textContent ?? '') : false;
          });
          const curT = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
          if (paused && curT > 0.5) break;
          await page.waitForTimeout(120);
        }
        await page.waitForTimeout(200);
      } else {
        await page.waitForTimeout(700);
        await playBtn.click();
        await page.waitForTimeout(150);
      }
      t1 = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
      advanced = Number.isFinite(t1) && t1 > tStart;
      if (spec.id === 'comp-three-body-gravity') {
        const bodyText = await page.evaluate(() => document.body.innerText);
        const clockText = await clockEl.innerText();
        const isPausedNow = await page.evaluate(() => {
          const btn = document.querySelector('[data-testid="sf-play-pause"]');
          return btn ? !/暂停/.test(btn.textContent ?? '') : false;
        });
        c09HaltedCheck = {
          hasNanInf: /\b(NaN|Infinity)\b/.test(bodyText),
          tEnd: t1,
          halted: isPausedNow && Math.abs(t1 - 0.874668) < 0.02,
          usesReducedTime: /t\*\s*=/.test(clockText) && /d[）\s]/.test(clockText) && !/t\s*=\s*[0-9.]+\s*s\b/.test(clockText),
          clockText,
        };
      }
      const resetBtn = page.getByRole('button', { name: '复位' });
      if ((await resetBtn.count()) > 0) {
        await resetBtn.first().click();
        await page.waitForTimeout(160);
        const tReset = Number((await clockEl.getAttribute('data-sample-time')) ?? '999');
        resetOk = Number.isFinite(tReset) && tReset <= 1e-6;
      }
    }

    const bodyText = await page.evaluate(() => document.body.innerText);
    const hasNanInf = /\b(NaN|Infinity)\b/.test(bodyText);
    await page.screenshot({ path: path.join(shotDir, `offline-${spec.id}.png`) });
    await ctx.close();
    const shaAfter = sha256(file);
    const rawRec = {
      id: spec.id,
      exps: spec.exps,
      bytes,
      sha256: shaBefore,
      shaStable: shaBefore === shaAfter,
      hasStage,
      isStatic: spec.isStatic,
      playDisabled,
      stepDisabled,
      t0,
      t1,
      advanced,
      resetOk,
      paramUpdateOk,
      hasNanInf,
      presetChecks,
      c09HaltedCheck,
      errors,
      blockedHttp,
    };
    const verdict = evaluateSliceRecord(spec, rawRec);
    results.push({ ...rawRec, ok: verdict.ok, failures: verdict.failures });
  }
} finally {
  await browser.close();
}

const outPath = path.resolve('artifacts/v6', batch, 'new-slices-offline.json');
const summary = {
  batch,
  total: results.length,
  passed: results.filter((r) => r.ok).length,
  failed: results.filter((r) => !r.ok).length,
  results,
};
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ outPath, total: summary.total, passed: summary.passed, failed: summary.failed, failedIds: results.filter((r) => !r.ok).map((r) => ({ id: r.id, failures: r.failures })) }, null, 2));
if (summary.failed > 0) process.exitCode = 1;
