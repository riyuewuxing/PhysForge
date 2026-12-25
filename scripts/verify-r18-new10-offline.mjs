/**
 * R18/R19 Track A: Offline verification of the final 10 slices (58 presets), bringing total to 93/93 models (457/457 presets).
 * Hardened in R19 (R19-P1-02):
 *   - B4 (builder-mechanics-lab) elastic-equal-mass advances past collision (65 steps, t ~ 1.083 s, before wall rebound at ~1.81 s),
 *     asserts momentum conservation, velocity exchange (v1 ~ 0, v2 ~ 2.6 m/s), and reset to exact initial conditions.
 *   - B4 atwood-udwadia-analytical checks exact Udwadia-Kalaba tension T=2*m1*m2*g/(m1+m2) and pulley-contact halt idempotence.
 *   - B4 ideal-spring-oscillator checks harmonic motion displacement and mechanical energy conservation.
 *   - Static preset parameter edits compare physical formula cards + rendered observable snapshots (never bare body.innerText!).
 *   - Supports --negative-selftest verifying that pre-collision, momentum drift, no-velocity-exchange, continued-advance-after-halt,
 *     spring energy drift, and frozen static observables are all rejected (exit 1 when all negative cases are intercepted).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const MODELS = [
  'wave-vibration-coupling',
  'wave-2d-ripple-fdtd',
  'builder-mechanics-lab',
  'builder-custom-ode-lab',
  'thermo-piston-gas-laws',
  'thermo-cycles-kinetic-md',
  'gk-thermo-pv-cycle-work',
  'modern-rutherford-bohr',
  'stse-gravity-assist-rendezvous',
  'exp-mechanics-error-lab',
];

const STATIC_PRESETS = new Set([
  'thermo-piston-gas-laws::mercury-tube-inverted-spill',
  'thermo-piston-gas-laws::vacuum-pump-boyle-strokes',
  'thermo-piston-gas-laws::mercury-spill-conserved',
  'thermo-piston-gas-laws::mercury-horizontal-reference',
  'thermo-piston-gas-laws::pump-injection-stages',
  'thermo-piston-gas-laws::pump-zero-stroke',
  'thermo-cycles-kinetic-md::carnot-ideal-cycle',
  'thermo-cycles-kinetic-md::rect-pv-thermo-cycle',
  'thermo-cycles-kinetic-md::carnot-crossed-reservoirs',
  'thermo-cycles-kinetic-md::rect-pv-wide',
  'modern-rutherford-bohr::bohr-balmer-ensemble-vs-single',
  'modern-rutherford-bohr::bohr-photon-vs-electron-excitation',
]);

const INVALID_PRESETS = new Set(['wave-2d-ripple-fdtd::fdtd-overlap-invalid']);
const INVALID_STATIC_PRESETS = new Set(['thermo-cycles-kinetic-md::carnot-crossed-reservoirs']);
const RAPIER_PRESETS = new Set([
  'builder-mechanics-lab::elastic-equal-mass',
  'builder-mechanics-lab::inelastic-collision',
  'builder-mechanics-lab::incline-slide-impact',
  'builder-mechanics-lab::newtons-cradle-chain',
]);

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();

/**
 * Validates B4 elastic-equal-mass collision run across t ~ 1.0–1.5 s (after ball collision at ~0.73 s, before wall rebound at ~1.81 s).
 */
export function evaluateB4CollisionRun({ before, after, reset }) {
  const failures = [];
  if (!before || !after || !reset) {
    return { ok: false, failures: ['MISSING_B4_SNAPSHOT'] };
  }
  const t = after.t;
  if (!Number.isFinite(t) || t < 0.95 || t > 1.5) {
    failures.push(`SIM_TIME_OUT_OF_POST_COLLISION_WINDOW:${t}`);
  }
  const p0 = before.totalMomentumX;
  const p1 = after.totalMomentumX;
  const relMomentumErr = Math.abs(p1 - p0) / Math.max(Math.abs(p0), 1e-6);
  if (!Number.isFinite(p0) || !Number.isFinite(p1) || relMomentumErr > 0.02) {
    failures.push(`MOMENTUM_NOT_CONSERVED:p0=${p0},p1=${p1},relErr=${relMomentumErr}`);
  }
  const v1 = after.primaryVx;
  const v2 = after.secondaryVx;
  if (!Number.isFinite(v1) || !Number.isFinite(v2) || Math.abs(v1) > 0.2 || v2 < 2.1 || (v2 - v1) < 2.0) {
    failures.push(`VELOCITY_EXCHANGE_FAILED:v1=${v1},v2=${v2}`);
  }
  if (
    !Number.isFinite(reset.t) ||
    reset.t !== 0 ||
    Math.abs((reset.primaryVx ?? NaN) - (before.primaryVx ?? NaN)) > 1e-6 ||
    Math.abs((reset.secondaryVx ?? NaN) - (before.secondaryVx ?? NaN)) > 1e-6
  ) {
    failures.push(`RESET_MISMATCH:t=${reset.t},v1=${reset.primaryVx},v2=${reset.secondaryVx}`);
  }
  return {
    ok: failures.length === 0,
    simTime: t,
    p0,
    p1,
    relMomentumErr,
    v1After: v1,
    v2After: v2,
    resetTime: reset.t,
    failures,
  };
}

/**
 * Validates B4 analytical constraints: Atwood Udwadia-Kalaba tension & pulley halt idempotence, plus spring energy conservation.
 */
export function evaluateB4AtwoodSpring({ atwood, spring }) {
  const failures = [];
  if (!atwood) {
    failures.push('MISSING_ATWOOD_DATA');
  } else {
    const expectedTension = (2 * 1 * 2 * 9.8) / (1 + 2);
    const tensionErr = Math.abs((atwood.constraintTensionN ?? NaN) - expectedTension);
    if (!Number.isFinite(tensionErr) || tensionErr > 1e-5) {
      failures.push(`ATWOOD_TENSION_MISMATCH:${atwood.constraintTensionN}!=${expectedTension}`);
    }
    if (atwood.atwoodAtLimit !== 1) {
      failures.push(`ATWOOD_DID_NOT_HALT_AT_PULLEY:${atwood.atwoodAtLimit}`);
    }
    if (!Number.isFinite(atwood.tAfterHalt) || !Number.isFinite(atwood.tAfterExtraStep) || atwood.tAfterExtraStep !== atwood.tAfterHalt) {
      failures.push(`ATWOOD_ADVANCED_AFTER_HALT:${atwood.tAfterHalt}->${atwood.tAfterExtraStep}`);
    }
  }
  if (!spring) {
    failures.push('MISSING_SPRING_DATA');
  } else {
    const e0 = spring.e0;
    const e1 = spring.e1;
    const relErr = Math.abs(e1 - e0) / Math.max(Math.abs(e0), 1e-9);
    if (!Number.isFinite(e0) || !Number.isFinite(e1) || e0 <= 0 || relErr > 1e-4) {
      failures.push(`SPRING_ENERGY_DRIFT:e0=${e0},e1=${e1},relErr=${relErr}`);
    }
    if (!Number.isFinite(spring.x0) || !Number.isFinite(spring.x1) || Math.abs(spring.x1 - spring.x0) < 0.05) {
      failures.push(`SPRING_NO_MOTION:x0=${spring.x0},x1=${spring.x1}`);
    }
  }
  return { ok: failures.length === 0, failures };
}

/**
 * Validates that editing a parameter on a static preset changes actual physical observables or formula cards,
 * rather than merely updating the slider label text inside body.innerText.
 */
export function evaluateStaticParamEdit({ before, after, editedKey }) {
  if (!before || !after) return { changed: false, changedBy: [], reason: 'MISSING_OBS_SNAPSHOT' };
  const changedBy = [];
  const beforeFormulas = JSON.stringify(before.formulas ?? []);
  const afterFormulas = JSON.stringify(after.formulas ?? []);
  if (before.formulas?.length > 0 && afterFormulas !== beforeFormulas) {
    changedBy.push('formulas');
  }
  // Compare numeric observable/rendered dataset entries, explicitly excluding the edited parameter key itself and clock metadata.
  const ignoreKeys = new Set([editedKey, 'outerTime', 't', 'seq', 'perfMs', 'pvHistory', 'pumpStages', 'events', 'mode', 'scenario']);
  const keys = new Set([...Object.keys(before.rendered ?? {}), ...Object.keys(after.rendered ?? {})]);
  for (const k of keys) {
    if (ignoreKeys.has(k)) continue;
    if (JSON.stringify(before.rendered?.[k]) !== JSON.stringify(after.rendered?.[k])) {
      changedBy.push(`rendered.${k}`);
    }
  }
  return {
    changed: changedBy.length > 0,
    changedBy,
    reason: changedBy.length > 0 ? 'PHYSICAL_OBSERVABLE_CHANGED' : 'NO_PHYSICAL_OBSERVABLE_OR_FORMULA_CHANGE',
  };
}

function runNegativeSelftest() {
  const goodBefore = { t: 0, totalMomentumX: 2.6, primaryVx: 2.6, secondaryVx: 0 };
  const goodAfter = { t: 1.083333, totalMomentumX: 2.599, primaryVx: 0.001, secondaryVx: 2.598 };
  const goodReset = { t: 0, totalMomentumX: 2.6, primaryVx: 2.6, secondaryVx: 0 };
  const expectedT = (2 * 1 * 2 * 9.8) / 3;
  const goodAtwood = { constraintTensionN: expectedT, atwoodAtLimit: 1, tAfterHalt: 0.69, tAfterExtraStep: 0.69 };
  const goodSpring = { e0: 15.625, e1: 15.625, x0: 0.8, x1: -1.1 };

  const checks = {
    positiveCollisionAccepted: evaluateB4CollisionRun({ before: goodBefore, after: goodAfter, reset: goodReset }).ok === true,
    preCollisionRejected: evaluateB4CollisionRun({ before: goodBefore, after: { t: 0.1, totalMomentumX: 2.6, primaryVx: 2.6, secondaryVx: 0 }, reset: goodReset }).ok === false,
    momentumDriftRejected: evaluateB4CollisionRun({ before: goodBefore, after: { t: 1.083, totalMomentumX: 1.4, primaryVx: 0, secondaryVx: 1.4 }, reset: goodReset }).ok === false,
    noVelocityExchangeRejected: evaluateB4CollisionRun({ before: goodBefore, after: { t: 1.083, totalMomentumX: 2.6, primaryVx: 2.6, secondaryVx: 0 }, reset: goodReset }).ok === false,
    resetMismatchRejected: evaluateB4CollisionRun({ before: goodBefore, after: goodAfter, reset: { t: 0.05, primaryVx: 2.6, secondaryVx: 0 } }).ok === false,
    positiveAtwoodSpringAccepted: evaluateB4AtwoodSpring({ atwood: goodAtwood, spring: goodSpring }).ok === true,
    atwoodAdvanceAfterHaltRejected: evaluateB4AtwoodSpring({ atwood: { ...goodAtwood, tAfterExtraStep: 0.71 }, spring: goodSpring }).ok === false,
    springDriftRejected: evaluateB4AtwoodSpring({ atwood: goodAtwood, spring: { ...goodSpring, e1: 14.0 } }).ok === false,
    staticSliderOnlyChangeRejected: evaluateStaticParamEdit({
      editedKey: 'p1',
      before: { formulas: ['PV=nRT=100'], rendered: { p1: 1.0, pressureKpa: 100 } },
      after: { formulas: ['PV=nRT=100'], rendered: { p1: 2.0, pressureKpa: 100 } },
    }).changed === false,
    staticObservableChangeAccepted: evaluateStaticParamEdit({
      editedKey: 'p1',
      before: { formulas: ['PV=nRT=100'], rendered: { p1: 1.0, pressureKpa: 100 } },
      after: { formulas: ['PV=nRT=200'], rendered: { p1: 2.0, pressureKpa: 200 } },
    }).changed === true,
  };
  const allOk = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ mode: 'negative-selftest', allOk, checks }, null, 2));
  process.exit(allOk ? 1 : 0);
}

async function readStaticObservables(page) {
  return page.evaluate(() => {
    const formulas = Array.from(document.querySelectorAll('[data-formula-id]')).map((el) =>
      `${el.getAttribute('data-formula-id')}:${(el.textContent || '').replace(/\s+/g, ' ').trim()}`
    );
    const canvas = document.querySelector('canvas[data-testid="sf-canvas"], canvas');
    let rendered = {};
    if (canvas) {
      for (const [k, v] of Object.entries(canvas.dataset)) {
        if (k.endsWith('Rendered') && typeof v === 'string') {
          try {
            rendered = { ...rendered, ...JSON.parse(v) };
          } catch {
            rendered[k] = v;
          }
        }
      }
    }
    return { formulas, rendered };
  });
}

async function main() {
  if (process.argv.includes('--negative-selftest')) {
    runNegativeSelftest();
    return;
  }

  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const batch = arg('batch');
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');

  const sliceDir = path.resolve('artifacts/v6', batch, 'singlefile');
  const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r18-new10');
  const outPath = path.resolve('artifacts/v6', batch, 'r18-new10-offline.json');
  fs.mkdirSync(shotDir, { recursive: true });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const fallbackChrome = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackChrome) ? fallbackChrome : undefined),
  });

  const results = [];
  let totalPresets = 0;
  let passedPresets = 0;

  try {
    for (const modelId of MODELS) {
      const filePath = path.join(sliceDir, `${modelId}.html`);
      const entry = {
        modelId,
        exists: fs.existsSync(filePath),
        bytes: 0,
        sha256: null,
        heavyLeak: [],
        dedicatedDeps: [],
        presets: [],
        specialChecks: {},
        ok: false,
        errors: [],
        httpAttempts: [],
      };
      if (!entry.exists) {
        entry.errors.push('MISSING_HTML');
        results.push(entry);
        continue;
      }

      const raw = fs.readFileSync(filePath);
      const html = raw.toString('utf8');
      entry.bytes = raw.length;
      entry.sha256 = sha256(filePath);
      if (entry.bytes >= 2_500_000) entry.errors.push(`OVERSIZE_${entry.bytes}`);

      if (/WebGLRenderer|THREE\.Scene|THREE\.PerspectiveCamera/.test(html)) entry.heavyLeak.push('three');
      if (/EXCALIDRAW_ASSET_PATH/.test(html)) entry.heavyLeak.push('excalidraw');
      if (/papaparse|PapaParse/.test(html)) entry.heavyLeak.push('papaparse');
      if (/rapier_wasm2d|RAPIER\.World/.test(html)) {
        if (modelId === 'builder-mechanics-lab') entry.dedicatedDeps.push('rapier2d-wasm');
        else entry.heavyLeak.push('rapier');
      }
      if (/createUnit\(|math\.evaluate\(/.test(html)) {
        if (modelId === 'builder-custom-ode-lab') entry.dedicatedDeps.push('mathjs');
        else entry.heavyLeak.push('mathjs');
      }

      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      await ctx.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith('http://') || u.startsWith('https://')) {
          entry.httpAttempts.push(u);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => entry.errors.push(`pageerror:${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') entry.errors.push(`console:${m.text()}`); });

      await page.goto(pathToFileURL(filePath).href, { waitUntil: 'load' });
      await page.waitForTimeout(350);

      const headerHeight = await page.evaluate(() => Math.round(document.querySelector('header')?.getBoundingClientRect().height ?? 0));
      entry.specialChecks.headerHeight1280 = headerHeight;
      if (headerHeight > 72) entry.errors.push(`HEADER_WRAPPED_${headerHeight}`);

      await page.screenshot({ path: path.join(shotDir, `${modelId}-chalkboard.png`) });
      const themeBtn = page.locator('header button').filter({ hasText: /黑板深蓝|投影白底/ }).first();
      if (await themeBtn.count()) {
        await themeBtn.click();
        await page.waitForTimeout(160);
        await page.screenshot({ path: path.join(shotDir, `${modelId}-projector.png`) });
        await themeBtn.click();
        await page.waitForTimeout(120);
      }

      const presetSelect = page.locator('[data-testid="preset-select"], select[aria-label="课堂预设"]').first();
      const presetIds = (await presetSelect.count()) > 0
        ? await presetSelect.evaluate((el) => Array.from(el.options).map((o) => o.value).filter(Boolean))
        : await page.locator('[data-preset-id]').evaluateAll((els) => els.map((el) => el.getAttribute('data-preset-id')).filter(Boolean));

      const playBtn = page.locator('[data-testid="btn-play-pause"], [data-testid="sf-play-pause"]').first();
      const stepBtn = page.locator('[data-testid="btn-step"], [data-testid="sf-step"]').or(page.locator('button').filter({ hasText: /^单步$/ })).first();
      const resetBtn = page.locator('header button').filter({ hasText: /^复位$/ }).first();
      const scopePanel = page.locator('[data-testid="sf-scope-panel"]').first();

      const pickPreset = async (pid) => {
        if ((await presetSelect.count()) > 0) await presetSelect.selectOption(pid);
        else await page.locator(`[data-preset-id="${pid}"]`).first().click();
        await page.waitForTimeout(180);
      };

      const waitRapierIfNeeded = async (key) => {
        if (!RAPIER_PRESETS.has(key)) return true;
        try {
          await page.waitForFunction(() => {
            const text = document.body.innerText;
            return !text.includes('准备中') && !text.includes('加载失败');
          }, { timeout: 8000 });
          await page.waitForTimeout(120);
          return true;
        } catch {
          return false;
        }
      };

      const readB4 = () =>
        page.evaluate(() => {
          const canvas = document.querySelector('canvas[data-testid="sf-canvas"], canvas');
          const rawData = canvas?.dataset?.b4Rendered;
          return rawData ? JSON.parse(rawData) : null;
        });

      for (const pid of presetIds) {
        totalPresets++;
        const key = `${modelId}::${pid}`;
        await pickPreset(pid);
        const rapierReady = await waitRapierIfNeeded(key);

        const snap0 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
        const playDisabled = (await playBtn.count()) > 0 ? await playBtn.isDisabled() : null;
        const stepDisabled = (await stepBtn.count()) > 0 ? await stepBtn.isDisabled() : null;
        const scopeHidden = (await scopePanel.count()) > 0 ? await scopePanel.isHidden() : true;
        const isStatic = STATIC_PRESETS.has(key);
        const isInvalid = INVALID_PRESETS.has(key);
        const isInvalidStatic = INVALID_STATIC_PRESETS.has(key);

        let pOk = false;
        let detail = {};

        if (isInvalid) {
          const beforeText = await page.locator('body').innerText();
          const explainsInvalid = beforeText.includes('无效') || beforeText.includes('重叠') || beforeText.includes('拒绝');
          if (stepDisabled === false && (await stepBtn.count()) > 0) {
            await stepBtn.click();
            await page.waitForTimeout(90);
          }
          const snap1 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
          const t0 = snap0?.simTime;
          const t1 = snap1?.simTime;
          const validPid = presetIds.find((x) => !INVALID_PRESETS.has(`${modelId}::${x}`));
          let recovered = false;
          if (validPid) {
            await pickPreset(validPid);
            await stepBtn.click();
            await page.waitForTimeout(90);
            const snapR = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
            recovered = Number.isFinite(snapR?.simTime) && snapR.simTime > 0;
          }
          pOk = explainsInvalid && Number.isFinite(t0) && t0 === 0 && Number.isFinite(t1) && t1 === 0 && recovered;
          detail = { invalidMode: true, explainsInvalid, t0, t1, recovered };
        } else if (isInvalidStatic) {
          const beforeText = await page.locator('body').innerText();
          const explainsInvalid = /T_H|≤|<=|无效|非法|保留请求温度|不输出/.test(beforeText);
          const beforeObs = await readStaticObservables(page);
          // Raise tHotK above tColdK (450 K) to verify recovery into a valid thermodynamic cycle with real formula changes.
          const hotSlider = page.locator('[data-testid="sf-param-tHotK"]').first();
          let recoveredValid = false;
          let changedBy = [];
          if (await hotSlider.count()) {
            const curHot = Number(await hotSlider.inputValue());
            const maxHot = Number(await hotSlider.getAttribute('max'));
            const validHot = Math.min(maxHot, Math.max(curHot, 550));
            await hotSlider.evaluate((el, v) => {
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setter.call(el, String(v));
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }, validHot);
            await page.waitForTimeout(180);
            const afterObs = await readStaticObservables(page);
            const evalRes = evaluateStaticParamEdit({ before: beforeObs, after: afterObs, editedKey: 'tHotK' });
            recoveredValid = evalRes.changed;
            changedBy = evalRes.changedBy;
          }
          pOk = explainsInvalid && playDisabled === true && stepDisabled === true && scopeHidden && recoveredValid;
          detail = { invalidStaticMode: true, explainsInvalid, playDisabled, stepDisabled, scopeHidden, recoveredValid, changedBy };
        } else if (isStatic) {
          const range = page.locator('input[type="range"][data-testid^="sf-param-"], input[type="range"]').first();
          let editCheck = { changed: false, changedBy: [], reason: 'NO_RANGE_FOUND' };
          if (await range.count()) {
            const testId = (await range.getAttribute('data-testid')) || '';
            const editedKey = testId.startsWith('sf-param-') ? testId.slice('sf-param-'.length) : '';
            const beforeObs = await readStaticObservables(page);
            const cur = Number(await range.inputValue());
            const min = Number(await range.getAttribute('min'));
            const max = Number(await range.getAttribute('max'));
            const step = Number(await range.getAttribute('step')) || 1;
            const next = cur + step <= max ? cur + step : cur - step >= min ? cur - step : cur;
            await range.evaluate((el, v) => {
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setter.call(el, String(v));
              el.dispatchEvent(new Event('input', { bubbles: true }));
              el.dispatchEvent(new Event('change', { bubbles: true }));
            }, next);
            await page.waitForTimeout(160);
            const afterObs = await readStaticObservables(page);
            editCheck = evaluateStaticParamEdit({ before: beforeObs, after: afterObs, editedKey });
          }
          pOk = playDisabled === true && stepDisabled === true && scopeHidden && editCheck.changed;
          detail = { staticMode: true, playDisabled, stepDisabled, scopeHidden, changed: editCheck.changed, changedBy: editCheck.changedBy, reason: editCheck.reason };
        } else {
          const t0 = snap0?.simTime;
          let t1;
          let tReset;
          if (stepDisabled === false && (await stepBtn.count()) > 0) {
            await stepBtn.click();
            await page.waitForTimeout(90);
            const snap1 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
            t1 = snap1?.simTime;
            if (RAPIER_PRESETS.has(key) && (await resetBtn.count()) > 0) {
              await resetBtn.click();
              await page.waitForTimeout(90);
              tReset = (await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null))?.simTime;
            }
          }
          const finite = Number.isFinite(t0) && Number.isFinite(t1);
          const resetOk = !RAPIER_PRESETS.has(key) || (Number.isFinite(tReset) && tReset === 0);
          pOk = rapierReady && playDisabled === false && stepDisabled === false && finite && t0 === 0 && t1 > t0 && resetOk;
          detail = { staticMode: false, rapierReady, playDisabled, stepDisabled, t0, t1, ...(RAPIER_PRESETS.has(key) ? { tReset } : {}) };
        }

        if (pOk) passedPresets++;
        entry.presets.push({ pid, ok: pOk, ...detail });
      }

      if (modelId === 'wave-vibration-coupling' || modelId === 'wave-2d-ripple-fdtd') {
        await pickPreset(presetIds[0]);
        const bigBtn = page.locator('[data-testid="sf-presentation"]').first();
        const panelEl = page.locator('[data-testid="sf-parameter-panel"]').first();
        const beforeOpen = await panelEl.isVisible();
        await bigBtn.click();
        await page.waitForTimeout(160);
        const collapsedInBig = await panelEl.isHidden();
        await bigBtn.click();
        await page.waitForTimeout(160);
        const restoredAfterBig = await panelEl.isVisible();
        const waveToggleOk = beforeOpen && collapsedInBig && restoredAfterBig;
        entry.specialChecks.waveProjectionToggle = { beforeOpen, collapsedInBig, restoredAfterBig, ok: waveToggleOk };
        if (!waveToggleOk) entry.errors.push('WAVE_PROJECTION_TOGGLE_FAIL');
      }

      if (modelId === 'builder-custom-ode-lab') {
        await pickPreset('nonlinear-duffing-expr');
        const exprInput = page.locator('[data-testid="sf-ode-expression-input"]').first();
        const applyBtn = page.locator('[data-testid="sf-ode-expression-apply"]').first();
        if ((await exprInput.count()) > 0 && (await applyBtn.count()) > 0) {
          await exprInput.fill('import("fs") + window.alert(1)');
          await applyBtn.click();
          await page.waitForTimeout(140);
          const text = await page.locator('body').innerText();
          const rejected = text.includes('未定义') || text.includes('失败') || text.includes('拒绝') || text.includes('停止') || text.includes('语法');
          await stepBtn.click();
          await page.waitForTimeout(90);
          const snapBad = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
          const haltedBad = (snapBad?.simTime ?? 1) === 0;
          entry.specialChecks.invalidExpressionGuard = { rejected, haltedBad, t: snapBad?.simTime ?? null, ok: rejected && haltedBad };
          if (!(rejected && haltedBad)) entry.errors.push('ODE_INVALID_EXPR_NOT_REJECTED');
          await pickPreset('harmonic-undamped');
        } else {
          entry.specialChecks.invalidExpressionGuard = { ok: false, reason: 'missing-input-elements' };
          entry.errors.push('ODE_EXPR_CONTROLS_MISSING');
        }
      }

      if (modelId === 'stse-gravity-assist-rendezvous') {
        await pickPreset('slingshot-trailing-speedup');
        const frameSel = page.locator('[data-testid="sf-orbit-frame"]').first();
        const exists = (await frameSel.count()) > 0;
        let switched = false;
        if (exists) {
          await frameSel.selectOption('planet-frame');
          await page.waitForTimeout(100);
          switched = (await frameSel.inputValue()) === 'planet-frame';
          await frameSel.selectOption('ground');
        }
        entry.specialChecks.orbitFrameSwitch = { exists, switched, ok: exists && switched };
        if (!(exists && switched)) entry.errors.push('ORBIT_FRAME_SWITCH_FAIL');
      }

      if (modelId === 'builder-mechanics-lab') {
        // 1. Equal-mass elastic collision: advance 65 single steps (~1.083 s, after collision at ~0.73 s and before right wall at ~1.81 s)
        await pickPreset('elastic-equal-mass');
        await waitRapierIfNeeded('builder-mechanics-lab::elastic-equal-mass');
        const beforeCol = await readB4();
        for (let i = 0; i < 65; i++) {
          await stepBtn.click();
        }
        await page.waitForTimeout(120);
        const afterCol = await readB4();
        await resetBtn.click();
        await page.waitForTimeout(120);
        const resetCol = await readB4();
        const colEval = evaluateB4CollisionRun({ before: beforeCol, after: afterCol, reset: resetCol });
        entry.specialChecks.rapierCollisionRun = colEval;
        if (!colEval.ok) entry.errors.push(`RAPIER_COLLISION_RUN_FAIL:${colEval.failures.join(',')}`);

        // 2. Atwood Udwadia-Kalaba exact analytical constraint & pulley-contact halt idempotence
        await pickPreset('atwood-udwadia-analytical');
        await page.waitForTimeout(100);
        let atwoodCur = await readB4();
        for (let i = 0; i < 120 && atwoodCur?.atwoodAtLimit !== 1; i++) {
          await stepBtn.click();
          atwoodCur = await readB4();
        }
        const tAfterHalt = atwoodCur?.t ?? NaN;
        await stepBtn.click();
        await page.waitForTimeout(80);
        const atwoodExtra = await readB4();
        const atwoodData = {
          constraintTensionN: atwoodCur?.constraintTensionN,
          atwoodAtLimit: atwoodCur?.atwoodAtLimit,
          tAfterHalt,
          tAfterExtraStep: atwoodExtra?.t ?? NaN,
        };

        // 3. Ideal spring oscillator mechanical energy conservation
        await pickPreset('ideal-spring-oscillator');
        await page.waitForTimeout(100);
        const spring0 = await readB4();
        for (let i = 0; i < 60; i++) {
          await stepBtn.click();
        }
        await page.waitForTimeout(100);
        const spring1 = await readB4();
        const springData = {
          e0: spring0?.springMechanicalEnergy,
          e1: spring1?.springMechanicalEnergy,
          x0: spring0?.primaryX,
          x1: spring1?.primaryX,
          simTime: spring1?.t,
        };
        const analyticEval = evaluateB4AtwoodSpring({ atwood: atwoodData, spring: springData });
        entry.specialChecks.atwoodAndSpring = { ...analyticEval, atwood: atwoodData, spring: springData };
        if (!analyticEval.ok) entry.errors.push(`B4_ANALYTIC_FAIL:${analyticEval.failures.join(',')}`);
      }

      entry.ok =
        entry.exists &&
        entry.bytes < 2_500_000 &&
        entry.heavyLeak.length === 0 &&
        entry.httpAttempts.length === 0 &&
        entry.errors.length === 0 &&
        entry.presets.length > 0 &&
        entry.presets.every((p) => p.ok);
      results.push(entry);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  const ok = results.every((r) => r.ok) && results.length === MODELS.length;
  const report = { batch, ok, models: results.length, totalPresets, passedPresets, results };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    ok,
    models: results.length,
    passedModels: results.filter((r) => r.ok).length,
    totalPresets,
    passedPresets,
    failures: results.filter((r) => !r.ok).map((r) => ({
      id: r.modelId,
      heavy: r.heavyLeak,
      http: r.httpAttempts,
      errors: r.errors,
      special: r.specialChecks,
      badPresets: r.presets.filter((p) => !p.ok),
    })),
  }));
  if (!ok) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
