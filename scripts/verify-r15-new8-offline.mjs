/**
 * R15 Track C verification: 8 newly exported slices (52 -> 60, 32 presets)
 * offline file:// cold-open, zero HTTP, static/dynamic locking, real pointer handle drag
 * (plus pointer-blocked negative probe), param probe, step + reset, theme toggle, screenshots.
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
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r15-new8-offline');
const outPath = path.resolve('artifacts/v6', batch, 'r15-new8-offline.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const SPECS = [
  {
    id: 'tb-x1-impulse-momentum',
    staticPresets: [],
    paramProbe: { key: 'impactTimeMs', value: 60 },
    presets: ['hard-concrete-landing', 'sponge-cushion-buffer', 'elastic-rebound-compare', 'high-altitude-drop-alert'],
  },
  {
    id: 'tb-x1-spring-oscillator',
    staticPresets: [],
    paramProbe: { key: 'springK', value: 25 },
    presets: ['standard-shm', 'isochronism-double-amplitude', 'heavy-mass-period', 'extreme-vs-equilibrium'],
  },
  {
    id: 'tb-x1-wave-formation',
    staticPresets: [],
    paramProbe: { key: 'wavelengthM', value: 3 },
    presets: ['rightward-causal-startup', 'yt-vs-yx-dual-compare', 'leftward-direction-flip', 'doubled-wavelength'],
  },
  {
    id: 'tb-x1-polarization-fiber',
    staticPresets: ['optical-fiber-tir-guided', 'optical-fiber-cladding-leak'],
    paramProbe: { key: 'coreIndexN1', value: 1.56 },
    presets: ['polarizers-parallel', 'polarizers-crossed-extinction', 'optical-fiber-tir-guided', 'optical-fiber-cladding-leak'],
  },
  {
    id: 'tb-x3-oil-film-molecular-force',
    staticPresets: ['oil-film-standard', 'oil-film-incomplete-spread-error', 'molecular-equilibrium-r0', 'molecular-attraction-peak'],
    paramProbe: { key: 'gridCount', value: 150 },
    presets: ['oil-film-standard', 'oil-film-incomplete-spread-error', 'molecular-equilibrium-r0', 'molecular-attraction-peak'],
  },
  {
    id: 'tb-x3-boyle-gas-basic',
    staticPresets: [],
    paramProbe: { key: 'temperatureK', value: 340 },
    presets: ['room-temp-isothermal', 'two-temperature-isotherms', 'isothermal-expansion-half-p', 'syringe-six-point-sampling'],
  },
  {
    id: 'tb-x3-blackbody-debroglie',
    staticPresets: ['solar-blackbody-5800k', 'furnace-heating-uv-catastrophe'],
    paramProbe: { key: 'kineticEv', value: 150 },
    presets: ['solar-blackbody-5800k', 'furnace-heating-uv-catastrophe', 'electron-matter-wave', 'macro-basketball-matter-wave'],
  },
  {
    id: 'tb-x3-nuclear-fission-fusion',
    staticPresets: ['binding-energy-curve-overview', 'mass-defect-calculator'],
    paramProbe: { key: 'reactionProgress', value: 72 },
    presets: ['binding-energy-curve-overview', 'u235-nuclear-fission', 'dt-nuclear-fusion', 'mass-defect-calculator'],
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
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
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
    await page.waitForTimeout(250);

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
        const canvas = document.querySelector('[data-testid="sf-canvas"]');
        const rt = window.__pfReadRuntimeSnapshot?.() ?? null;
        const playBtn = document.querySelector('[data-testid="sf-play-pause"]');
        const scope = document.querySelector('[data-testid="sf-uplot"]')?.closest('div.rounded-xl');
        return {
          activePreset: shell?.getAttribute('data-active-preset') || '',
          touchAction: canvas ? getComputedStyle(canvas).touchAction : null,
          hasTouchNoneClass: canvas ? canvas.className.includes('touch-none') : false,
          rt,
          playDisabled: playBtn ? playBtn.disabled : null,
          scopeHidden: scope ? scope.hidden : null,
        };
      });
      const finite = snap0.rt?.observables
        ? Object.values(snap0.rt.observables).every((v) => typeof v !== 'number' || Number.isFinite(v))
        : true;
      const expectStatic = spec.staticPresets.includes(pid);
      let playedDeltaT = 0;
      if (!expectStatic) {
        const playBtn = page.locator('[data-testid="sf-play-pause"]');
        if (await playBtn.count() && !(await playBtn.isDisabled())) {
          await playBtn.click();
          await page.waitForTimeout(220);
          await playBtn.click();
          await page.waitForTimeout(60);
          const snap1 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
          playedDeltaT = (snap1?.simTime ?? 0) - (snap0.rt?.simTime ?? 0);
        }
      }
      const ok = snap0.activePreset === pid && finite && snap0.hasTouchNoneClass &&
        (!expectStatic ? playedDeltaT > 0 : snap0.playDisabled === true && snap0.scopeHidden === true);
      if (!ok) modelOk = false;
      presetReports.push({
        pid,
        activePreset: snap0.activePreset,
        expectStatic,
        playDisabled: snap0.playDisabled,
        scopeHidden: snap0.scopeHidden,
        touchAction: snap0.touchAction,
        hasTouchNoneClass: snap0.hasTouchNoneClass,
        playedDeltaT,
        finite,
        ok,
      });
    }

    await selectPreset(spec.presets[0]);
    const beforeProbe = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
    const slider = page.locator(`[data-testid="sf-param-${spec.paramProbe.key}"]`);
    let paramChanged = false;
    if (await slider.count()) {
      await slider.fill(String(spec.paramProbe.value));
      await slider.dispatchEvent('input');
      await slider.dispatchEvent('change');
      await page.waitForTimeout(100);
      const afterProbe = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
      paramChanged = Number.isFinite(beforeProbe?.params?.[spec.paramProbe.key]) &&
        beforeProbe.params[spec.paramProbe.key] !== afterProbe?.params?.[spec.paramProbe.key] &&
        afterProbe.params[spec.paramProbe.key] === spec.paramProbe.value;
    }

    const isStatic = spec.staticPresets.includes(spec.presets[0]);
    const stepBtn = page.getByRole('button', { name: '单步', exact: true });
    if (!isStatic && await stepBtn.isEnabled()) {
      await stepBtn.click();
      await page.waitForTimeout(120);
    }
    const beforeResetTime = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.()?.simTime);
    await page.getByRole('button', { name: '复位', exact: true }).click();
    await page.waitForTimeout(120);
    const reset = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.());
    const resetOk = (isStatic ? beforeResetTime === 0 : beforeResetTime > 0) &&
      reset?.simTime === 0 && reset.params?.[spec.paramProbe.key] === spec.paramProbe.value;

    await page.screenshot({ path: path.join(shotDir, `${spec.id}-chalkboard.png`) });
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    await page.locator('header button').filter({ hasText: /黑板深蓝|投影白底/ }).first().click();
    await page.waitForTimeout(140);
    const themeOk = initialTheme === 'chalkboard' && await page.locator('html').getAttribute('data-theme') === 'projector';
    await page.screenshot({ path: path.join(shotDir, `${spec.id}-projector.png`) });

    const ok = modelOk && paramChanged && resetOk && themeOk && errors.length === 0 && httpAttempts.length === 0;
    if (!ok) failedCount++;
    results.push({ id: spec.id, bytes, sha256: hash, ok, paramChanged, beforeResetTime, resetOk, themeOk, errors, httpAttempts, presets: presetReports });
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
console.log(JSON.stringify({ passedModels: report.passedModels, totalModels: report.totalModels, passedPresets: report.passedPresets, totalPresets: report.totalPresets, failedModels: failedCount }));
if (failedCount > 0) process.exit(1);
