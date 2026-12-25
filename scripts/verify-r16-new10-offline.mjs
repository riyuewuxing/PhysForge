/**
 * R16 Track C verification: 10 newly exported mechanics & orbital slices (62 -> 72, 47 presets)
 * offline file:// cold-open, zero HTTP, static/dynamic check, autoSweep toggle on mech-dynamic-equilibrium,
 * param probe, step + reset, theme toggle, screenshots.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');
const sliceDir = path.resolve('artifacts/v6', batch, 'singlefile');
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r16-new10-offline');
const outPath = path.resolve('artifacts/v6', batch, 'r16-new10-offline.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const SPECS = [
  {
    id: 'mech-kinematics-chase',
    paramProbe: { key: 'vA0', value: 14 },
    presets: ['brake-safe-margin', 'catchup-acceleration', 'both-braking-lock'],
  },
  {
    id: 'mech-dynamic-equilibrium',
    paramProbe: { key: 'mass', value: 4 },
    checkAutoSweepToggle: true,
    presets: ['dead-knot-triangle', 'active-pulley-symmetry', 'similar-triangle-support', 'hemisphere-suspended-rope', 'hinged-rod-compression-tension', 'fixed-rod-support-moment'],
  },
  {
    id: 'mech-constrained-velocity',
    paramProbe: { key: 'driveSpeed', value: 2.5 },
    presets: ['boat-dock-winch', 'ladder-sliding-wall', 'wedge-vertical-rod', 'dual-rope-asymmetric'],
  },
  {
    id: 'mech-projectile-coupling',
    paramProbe: { key: 'v0', value: 8 },
    presets: ['flat-throw-onto-37deg', 'semicircle-trough-hit', 'oblique-safety-envelope', 'oblique-escape-rim'],
  },
  {
    id: 'mech-vertical-circular',
    paramProbe: { key: 'radius', value: 1.5 },
    presets: ['smooth-dome-derail', 'inner-loop-subcritical', 'light-rod-full-loop', 'inner-loop-critical', 'outer-launch-release', 'inner-loop-side-turn'],
  },
  {
    id: 'mech-conical-turntable',
    paramProbe: { key: 'omega', value: 2.5 },
    presets: ['turntable-friction-flip', 'turntable-breakout', 'conical-pendulum-steady', 'turntable-a-dominant', 'turntable-balanced', 'conical-pendulum-rest'],
  },
  {
    id: 'mech-spring-separation',
    paramProbe: { key: 'springK', value: 30 },
    presets: ['horizontal-natural-length-sep', 'incline-spring-sep', 'external-pull-early-sep', 'spring-recontact', 'spring-zero-tangent', 'spring-initial-release'],
  },
  {
    id: 'astro-orbital-mechanics',
    paramProbe: { key: 'speedFactor', value: 1.1 },
    presets: ['kepler-ellipse-second-law', 'hohmann-geo-transfer', 'solar-escape-velocity', 'binary-lagrange-roche'],
  },
  {
    id: 'gk-mech-incline-pulley-system',
    paramProbe: { key: 'massA', value: 3 },
    presets: ['incline-pulley-up', 'incline-pulley-static', 'push-blocks-smooth', 'push-blocks-rough-invariant'],
  },
  {
    id: 'gk-mech-bullet-block-momentum',
    paramProbe: { key: 'vBullet', value: 12 },
    presets: ['embed-common-speed', 'critical-just-not-pierce', 'pierce-through', 'heavy-block-high-heat'],
  },
];

const fallbackChrome = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackChrome) ? fallbackChrome : undefined),
});

const results = [];
let failedCount = 0;
try {
  for (const spec of SPECS) {
    const file = path.join(sliceDir, `${spec.id}.html`);
    if (!fs.existsSync(file)) {
      results.push({ id: spec.id, ok: false, error: 'missing file' });
      failedCount++;
      continue;
    }
    const bytes = fs.statSync(file).size;
    const hash = sha256(file);
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    const httpAttempts = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (/^https?:/i.test(url)) {
        httpAttempts.push(url);
        return route.abort();
      }
      return route.continue();
    });

    await page.goto(pathToFileURL(file).href, { waitUntil: 'load' });
    await page.waitForTimeout(260);

    const selectPreset = async (pid) => {
      const btn = page.locator(`[data-preset-id="${pid}"]`);
      if (await btn.count()) await btn.first().click();
      else {
        const sel = page.locator('select[aria-label="课堂预设"]');
        if (await sel.count()) await sel.first().selectOption(pid);
      }
      await page.waitForTimeout(140);
    };

    const presetReports = [];
    let modelOk = bytes < 2_500_000;
    for (const pid of spec.presets) {
      await selectPreset(pid);
      const snap0 = await page.evaluate(() => {
        const shell = document.querySelector('[data-testid="singlefile-shell"]');
        const rt = window.__pfReadRuntimeSnapshot?.() ?? null;
        const playBtn = document.querySelector('[data-testid="sf-play-pause"]');
        const stepBtn = [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === '单步');
        const scope = document.querySelector('[data-testid="sf-uplot"]')?.closest('div.rounded-xl');
        return {
          activePreset: shell?.getAttribute('data-active-preset') || '',
          rt,
          playDisabled: playBtn ? playBtn.disabled : null,
          stepDisabled: stepBtn ? stepBtn.disabled : null,
          scopeHidden: scope ? scope.hidden : null,
        };
      });
      const finite = snap0.rt?.observables
        ? Object.values(snap0.rt.observables).every((v) => typeof v !== 'number' || Number.isFinite(v))
        : true;
      let playedDeltaT = 0;
      if (snap0.playDisabled === false) {
        const playBtn = page.locator('[data-testid="sf-play-pause"]');
        await playBtn.click();
        await page.waitForTimeout(220);
        await playBtn.click();
        await page.waitForTimeout(60);
        const snap1 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
        playedDeltaT = (snap1?.simTime ?? 0) - (snap0.rt?.simTime ?? 0);
      }
      const ok = snap0.activePreset === pid && finite && snap0.playDisabled === false && snap0.stepDisabled === false && playedDeltaT > 0;
      if (!ok) modelOk = false;
      presetReports.push({
        pid,
        activePreset: snap0.activePreset,
        playDisabled: snap0.playDisabled,
        stepDisabled: snap0.stepDisabled,
        scopeHidden: snap0.scopeHidden,
        playedDeltaT,
        finite,
        ok,
      });
    }

    let autoSweepCheck = null;
    if (spec.checkAutoSweepToggle) {
      await selectPreset('hinged-rod-compression-tension');
      const cb = page.locator('label').filter({ hasText: '连续准静态扫描' }).locator('input[type="checkbox"]');
      if (await cb.count()) {
        await cb.uncheck();
        await page.waitForTimeout(140);
        const manualState = await page.evaluate(() => ({
          playDisabled: document.querySelector('[data-testid="sf-play-pause"]')?.disabled ?? null,
          scopeHidden: document.querySelector('[data-testid="sf-uplot"]')?.closest('div.rounded-xl')?.hidden ?? null,
          autoSweep: window.__pfReadRuntimeSnapshot?.()?.params?.autoSweep ?? null,
        }));
        await selectPreset('hinged-rod-compression-tension');
        const restoredState = await page.evaluate(() => ({
          playDisabled: document.querySelector('[data-testid="sf-play-pause"]')?.disabled ?? null,
          scopeHidden: document.querySelector('[data-testid="sf-uplot"]')?.closest('div.rounded-xl')?.hidden ?? null,
          autoSweep: window.__pfReadRuntimeSnapshot?.()?.params?.autoSweep ?? null,
        }));
        autoSweepCheck = {
          manualState,
          restoredState,
          ok: manualState.autoSweep === false && manualState.playDisabled === true && manualState.scopeHidden === true &&
            restoredState.autoSweep === true && restoredState.playDisabled === false,
        };
        if (!autoSweepCheck.ok) modelOk = false;
      }
    }

    await selectPreset(spec.presets[0]);
    const slider = page.locator(`[data-testid="sf-param-${spec.paramProbe.key}"]`);
    let paramProbe = { key: spec.paramProbe.key, target: spec.paramProbe.value, changed: false, skippedMissing: false };
    if (await slider.count()) {
      const beforeProbe = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
      const valNow = Number(beforeProbe?.params?.[spec.paramProbe.key]);
      const targetVal = Number.isFinite(valNow) && Math.abs(valNow - spec.paramProbe.value) < 1e-6
        ? Number(await slider.getAttribute('max') || spec.paramProbe.value + 1)
        : spec.paramProbe.value;
      await slider.evaluate((el, v) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, String(v));
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      }, targetVal);
      await page.waitForTimeout(120);
      const afterProbe = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
      paramProbe = {
        key: spec.paramProbe.key,
        before: beforeProbe?.params?.[spec.paramProbe.key],
        after: afterProbe?.params?.[spec.paramProbe.key],
        target: targetVal,
        changed: beforeProbe?.params?.[spec.paramProbe.key] !== afterProbe?.params?.[spec.paramProbe.key],
        skippedMissing: false,
      };
    } else {
      paramProbe.skippedMissing = true;
    }

    const stepBtn = page.getByRole('button', { name: '单步', exact: true });
    if (await stepBtn.isEnabled()) {
      await stepBtn.click();
      await page.waitForTimeout(120);
    }
    const beforeResetTime = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.()?.simTime);
    await page.getByRole('button', { name: '复位', exact: true }).click();
    await page.waitForTimeout(120);
    const reset = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.());
    const resetOk = beforeResetTime > 0 && reset?.simTime === 0;

    await page.screenshot({ path: path.join(shotDir, `${spec.id}-chalkboard.png`) });
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    await page.locator('header button').filter({ hasText: /黑板深蓝|投影白底/ }).first().click();
    await page.waitForTimeout(140);
    const themeOk = initialTheme === 'chalkboard' && await page.locator('html').getAttribute('data-theme') === 'projector';
    await page.screenshot({ path: path.join(shotDir, `${spec.id}-projector.png`) });

    const ok = modelOk && (paramProbe.skippedMissing || paramProbe.changed) && resetOk && themeOk && errors.length === 0 && httpAttempts.length === 0;
    if (!ok) failedCount++;
    results.push({ id: spec.id, bytes, sha256: hash, ok, paramProbe, autoSweepCheck, beforeResetTime, resetOk, themeOk, errors, httpAttempts, presets: presetReports });
    await context.close();
  }
} finally {
  await browser.close();
}

const report = {
  batch,
  totalModels: SPECS.length,
  passedModels: results.filter((r) => r.ok).length,
  failedModels: failedCount,
  totalPresets: results.reduce((n, r) => n + (r.presets?.length ?? 0), 0),
  passedPresets: results.reduce((n, r) => n + (r.presets?.filter((p) => p.ok).length ?? 0), 0),
  results,
};
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passedModels: report.passedModels, totalModels: report.totalModels, passedPresets: report.passedPresets, totalPresets: report.totalPresets, failedModels: failedCount, failed: results.filter((r) => !r.ok).map((r) => ({ id: r.id, errors: r.errors, paramProbe: r.paramProbe, autoSweepCheck: r.autoSweepCheck, resetOk: r.resetOk, badPresets: r.presets?.filter((p) => !p.ok) })) }));
if (failedCount > 0) process.exit(1);
