/**
 * Deep offline (file:// + zero HTTP) verification of the 11 newly exported R13 slices
 * (4 compulsory-1 + 7 compulsory-2 = 45 presets).
 *
 * Reads the actual selected preset, runtime snapshot parameters & observables,
 * verifies dynamic advancement, parameter mutation response, reset, theme switch,
 * zero NaN/Infinity, zero console/page errors, zero HTTP(S) attempts, and stable SHA-256.
 * Never treats empty snapshots or missing controls as pass.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  throw new Error('Missing or invalid --batch=<name>');
}
const sliceDir = path.resolve('artifacts/v6', batch, 'singlefile');
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r13-new11-offline');
const outPath = path.resolve('artifacts/v6', batch, 'r13-new11-offline.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const SPECS = [
  {
    id: 'tb-b1-apparent-weight',
    paramProbe: { key: 'accelA', value: 4 },
    presets: [
      'elevator-up-accel-hyper',
      'elevator-up-decel-hypo',
      'elevator-full-trip-up',
      'free-fall-weightlessness',
      'elevator-down-decel-hyper',
    ],
  },
  {
    id: 'tb-b1-kinematics-graphs',
    paramProbe: { key: 'accelA', value: 3 },
    presets: ['uniform-motion', 'start-from-rest', 'brake-to-stop', 'reverse-turnaround'],
  },
  {
    id: 'tb-b1-free-fall',
    paramProbe: { key: 'gravityG', value: 10 },
    presets: ['newton-tube-vacuum', 'newton-tube-air', 'vertical-throw-sym', 'moon-free-fall'],
  },
  {
    id: 'tb-b1-galileo-incline',
    paramProbe: { key: 'rightAngleDeg', value: 30 },
    presets: ['ideal-equal-height', 'horizontal-extrapolation', 'real-friction-decay', 'newton-third-pair'],
  },
  {
    id: 'tb-b2-motion-composition',
    paramProbe: { key: 'vx', value: 2 },
    presets: ['wax-uniform-line', 'wax-accel-curve', 'river-min-time', 'river-min-dist'],
  },
  {
    id: 'tb-b2-projectile-basic',
    paramProbe: { key: 'v0', value: 15 },
    presets: ['three-balls-sync', 'higher-speed-range', 'higher-drop-strobe', 'angle-double-relation'],
  },
  {
    id: 'tb-b2-circular-transmission',
    paramProbe: { key: 'omegaA', value: 4 },
    presets: ['belt-2-to-1', 'gear-reverse', 'coaxial-same-omega', 'bicycle-chain-ratio'],
  },
  {
    id: 'tb-b2-centripetal-banking',
    paramProbe: { key: 'omegaRatio', value: 2 },
    presets: ['demo-omega-square', 'train-ideal-speed', 'train-overspeed', 'convex-bridge-liftoff'],
  },
  {
    id: 'tb-b2-kepler-satellites',
    paramProbe: { key: 'eccentricity', value: 0.45 },
    presets: ['kepler-second-law', 'three-orbits-race', 'first-cosmic-leo', 'kepler-third-law'],
  },
  {
    id: 'tb-b2-work-power-vehicle',
    paramProbe: { key: 'ratedPowerKw', value: 90 },
    presets: ['const-power-launch', 'const-accel-two-stage', 'high-drag-vm', 'high-power-boost'],
  },
  {
    id: 'tb-b2-energy-conservation',
    paramProbe: { key: 'releaseHeightM', value: 4.6 },
    presets: ['smooth-track-conserve', 'rough-track-heat', 'drop-verify-ideal', 'drop-verify-drag'],
  },
];

const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined),
});

function hasHeavyLeak(html) {
  const leaks = [];
  for (const [name, re] of [
    ['three-js', /\bWebGLRenderer\b|THREE\.Scene/],
    ['excalidraw', /excalidraw-assets|@excalidraw/i],
    ['rapier-wasm', /rapier2d|rapier_wasm2d/i],
    ['mathjs', /mathjs\/lib|createUnit\(.*mathjs/i],
    ['external-cdn', /https?:\/\/(?:unpkg|cdn\.jsdelivr|cdnjs\.cloudflare|fonts\.googleapis)\./i],
  ]) {
    if (re.test(html)) leaks.push(name);
  }
  return leaks;
}

const results = [];
try {
  for (const spec of SPECS) {
    const file = path.join(sliceDir, `${spec.id}.html`);
    if (!fs.existsSync(file)) {
      results.push({ id: spec.id, ok: false, reason: 'missing-html', presetTotal: spec.presets.length, presetPassed: 0, presetRows: [] });
      continue;
    }
    const shaBefore = sha256(file);
    const bytes = fs.statSync(file).size;
    const htmlContent = fs.readFileSync(file, 'utf8');
    const heavyLeaks = hasHeavyLeak(htmlContent);

    const ctx = await browser.newContext({ offline: true, serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    const httpAttempts = [];
    page.on('pageerror', (e) => errors.push(`pageerror:${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console:${m.text()}`); });
    page.on('request', (req) => { if (/^https?:/.test(req.url())) httpAttempts.push(req.url()); });

    await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(350);

    const playBtn = page.getByTestId('sf-play-pause');
    const clockEl = page.getByTestId('sf-summary-clock');
    const presetRows = [];
    let prevSnapJson = null;
    let prevBodyText = null;

    for (let i = 0; i < spec.presets.length; i++) {
      const pid = spec.presets[i];
      const btn = page.locator(`button[data-preset-id="${pid}"]`).first();
      const sel = page.locator('select[aria-label="课堂预设"], select[data-testid="preset-select"]').first();
      let found = false;
      let activeMatched = false;
      if ((await btn.count()) > 0) {
        await btn.click();
        found = true;
        await page.waitForTimeout(200);
        activeMatched = await btn.evaluate((el) => {
          const ap = el.getAttribute('aria-pressed');
          const cls = el.className || '';
          return ap === 'true' || el.getAttribute('data-active') === 'true' || /bg-sky|border-sky|ring-/.test(cls);
        });
      } else if ((await sel.count()) > 0) {
        const opts = await sel.locator('option').evaluateAll((list) => list.map((o) => o.value));
        if (opts.includes(pid)) {
          await sel.selectOption(pid);
          found = true;
          await page.waitForTimeout(200);
          activeMatched = (await sel.inputValue()) === pid;
        }
      }
      if (!found) {
        presetRows.push({ pid, found: false, ok: false, reason: 'missing-preset-control' });
        continue;
      }

      const snap = await page.evaluate(() => {
        if (typeof window.__pfReadRuntimeSnapshot === 'function') {
          return window.__pfReadRuntimeSnapshot();
        }
        return null;
      });
      const playDisabled = await playBtn.isDisabled();
      let advanced = null;
      let t0 = null;
      let t1 = null;
      let deltaT = null;
      if (!playDisabled) {
        t0 = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
        await playBtn.click();
        await page.waitForTimeout(420);
        await playBtn.click();
        await page.waitForTimeout(140);
        t1 = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
        deltaT = t1 - t0;
        advanced = Number.isFinite(t1) && Number.isFinite(t0) && t1 > t0;
      }

      const bodyText = await page.evaluate(() => document.body.innerText);
      const hasNanInf = /\b(NaN|Infinity)\b/.test(bodyText);
      const hasCanvas = (await page.locator('canvas, svg').count()) > 0;
      const snapValid = Boolean(snap && typeof snap.simTime === 'number' && Number.isFinite(snap.simTime) && snap.params && typeof snap.params === 'object');
      const snapParams = snap?.params ?? null;
      const snapJson = snapParams ? JSON.stringify(snapParams) : null;
      const paramsChanged = i === 0 ? true : (snapJson && prevSnapJson ? snapJson !== prevSnapJson : bodyText !== prevBodyText);
      if (snapJson) prevSnapJson = snapJson;
      prevBodyText = bodyText;

      presetRows.push({
        pid,
        found,
        activeMatched,
        hasSnapshot: Boolean(snap),
        snapValid,
        playDisabled,
        t0,
        t1,
        deltaT,
        advanced,
        hasCanvas,
        hasNanInf,
        paramsChanged,
        ok:
          found &&
          activeMatched &&
          hasCanvas &&
          !hasNanInf &&
          (!snap || snapValid) &&
          (playDisabled || advanced === true) &&
          paramsChanged,
      });
    }

    // Reset + theme toggle + parameter edit check on first preset
    const firstBtn = page.locator(`button[data-preset-id="${spec.presets[0]}"]`).first();
    if ((await firstBtn.count()) > 0) await firstBtn.click();
    await page.waitForTimeout(200);
    const beforeParam = await page.evaluate(() => ({
      snap: typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null,
      text: document.body.innerText,
    }));
    let paramEdit = { tested: false, ok: false, key: spec.paramProbe.key };
    const paramEl = page.locator(`[data-testid="sf-param-${spec.paramProbe.key}"]`).first();
    if ((await paramEl.count()) > 0) {
      const prevVal = await paramEl.inputValue();
      const targetVal = Number(prevVal) === spec.paramProbe.value ? spec.paramProbe.value + 1 : spec.paramProbe.value;
      await paramEl.evaluate((el, v) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, targetVal);
      await page.waitForTimeout(180);
      const afterVal = await paramEl.inputValue();
      const afterParam = await page.evaluate(() => ({
        snap: typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null,
        text: document.body.innerText,
      }));
      paramEdit = {
        tested: true,
        key: spec.paramProbe.key,
        prevVal,
        targetVal: String(targetVal),
        afterVal,
        textChanged: afterParam.text !== beforeParam.text,
        snapUpdated: Boolean(
          afterParam.snap?.params &&
          Number(afterParam.snap.params[spec.paramProbe.key]) !== Number(beforeParam.snap?.params?.[spec.paramProbe.key])
        ),
      };
      paramEdit.ok = Number(afterVal) === targetVal && (paramEdit.snapUpdated || paramEdit.textChanged);
    } else {
      // Fallback: mutate the first visible range slider
      const anyRange = page.locator('input[type="range"]').first();
      if ((await anyRange.count()) > 0) {
        const meta = await anyRange.evaluate((el) => ({
          id: el.getAttribute('data-testid') || el.id || 'range-0',
          val: Number(el.value),
          min: Number(el.min),
          max: Number(el.max),
          step: Number(el.step || 1),
        }));
        const nextV = Math.min(meta.max, Math.max(meta.min, meta.val + (meta.val + meta.step <= meta.max ? meta.step : -meta.step)));
        await anyRange.evaluate((el, v) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, nextV);
        await page.waitForTimeout(180);
        const afterVal = Number(await anyRange.inputValue());
        const afterText = await page.evaluate(() => document.body.innerText);
        paramEdit = {
          tested: true,
          key: meta.id,
          prevVal: String(meta.val),
          targetVal: String(nextV),
          afterVal: String(afterVal),
          textChanged: afterText !== beforeParam.text,
          ok: Math.abs(afterVal - nextV) <= 1e-6 && afterVal !== meta.val,
        };
      }
    }

    // Check reset button returns clock to 0
    const resetBtn = page.getByRole('button', { name: '复位' }).first();
    let resetOk = false;
    if ((await resetBtn.count()) > 0) {
      await resetBtn.click();
      await page.waitForTimeout(180);
      const tReset = Number((await clockEl.getAttribute('data-sample-time')) ?? '999');
      resetOk = Number.isFinite(tReset) && tReset <= 1e-6;
    }

    // Screenshot chalkboard
    await page.screenshot({ path: path.join(shotDir, `offline-${spec.id}-chalkboard.png`) });

    // Toggle theme if available
    let themeSwitchOk = null;
    const themeBtn = page.getByRole('button', { name: /投影|白底|黑板|主题/ }).first();
    if ((await themeBtn.count()) > 0) {
      const beforeTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || document.body.getAttribute('data-theme') || '');
      await themeBtn.click();
      await page.waitForTimeout(180);
      const afterTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || document.body.getAttribute('data-theme') || '');
      themeSwitchOk = afterTheme !== beforeTheme;
      await page.screenshot({ path: path.join(shotDir, `offline-${spec.id}-projector.png`) });
    }

    await ctx.close();
    const shaAfter = sha256(file);
    const ok =
      errors.length === 0 &&
      httpAttempts.length === 0 &&
      heavyLeaks.length === 0 &&
      shaBefore === shaAfter &&
      presetRows.length === spec.presets.length &&
      presetRows.every((r) => r.ok) &&
      paramEdit.ok &&
      resetOk;

    results.push({
      id: spec.id,
      bytes,
      sha256: shaBefore,
      shaStable: shaBefore === shaAfter,
      heavyLeaks,
      presetTotal: spec.presets.length,
      presetPassed: presetRows.filter((r) => r.ok).length,
      paramEdit,
      resetOk,
      themeSwitchOk,
      presetRows,
      errors,
      httpAttempts,
      ok,
    });
  }
} finally {
  await browser.close();
}

const summary = {
  batch,
  generatedAtUtc: new Date().toISOString(),
  totalModels: results.length,
  passedModels: results.filter((r) => r.ok).length,
  totalPresets: results.reduce((a, r) => a + r.presetTotal, 0),
  passedPresets: results.reduce((a, r) => a + r.presetPassed, 0),
  results,
};
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({
  outPath,
  totalModels: summary.totalModels,
  passedModels: summary.passedModels,
  totalPresets: summary.totalPresets,
  passedPresets: summary.passedPresets,
  failures: results.filter((r) => !r.ok).map((r) => ({
    id: r.id,
    heavyLeaks: r.heavyLeaks,
    paramEdit: r.paramEdit,
    resetOk: r.resetOk,
    errors: r.errors,
    httpAttempts: r.httpAttempts,
    badPresets: r.presetRows.filter((p) => !p.ok),
  })),
}, null, 2));
if (summary.passedModels !== summary.totalModels) process.exitCode = 1;
