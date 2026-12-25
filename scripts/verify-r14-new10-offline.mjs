/**
 * Deep offline (file:// + zero HTTP) verification of the 10 newly exported R14 slices
 * (5 compulsory-3 + 5 selective-compulsory-2 = 40 presets), verifying static vs dynamic
 * locking, preset selection, parameter mutation response, reset, theme switch,
 * zero NaN/Infinity, zero console/page errors, zero HTTP(S) attempts, and SHA-256.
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
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r14-new10-offline');
const outPath = path.resolve('artifacts/v6', batch, 'r14-new10-offline.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const SPECS = [
  {
    id: 'tb-b3-electrostatic-induction',
    staticPresets: ['conductor-near-far', 'conductor-grounded', 'electroscope-foil', 'faraday-shielding'],
    paramProbe: { key: 'rodChargeMicroC', value: 10 },
    presets: ['conductor-near-far', 'conductor-grounded', 'electroscope-foil', 'faraday-shielding'],
  },
  {
    id: 'tb-b3-potential-work',
    staticPresets: [],
    paramProbe: { key: 'fieldStrength', value: 700 },
    presets: ['uniform-curved-path', 'uniform-equipotential', 'negative-charge-ep', 'point-charge-equipotential'],
  },
  {
    id: 'tb-b3-meter-conversion',
    staticPresets: ['ammeter-10ma', 'voltmeter-3v', 'ohmmeter-midscale', 'ohmmeter-nonlinear'],
    paramProbe: { key: 'measuredInput', value: 4 },
    presets: ['ammeter-10ma', 'voltmeter-3v', 'ohmmeter-midscale', 'ohmmeter-nonlinear'],
  },
  {
    id: 'tb-b3-closed-circuit-ui',
    staticPresets: [],
    paramProbe: { key: 'loadROhm', value: 6 },
    presets: ['max-output-power', 'high-efficiency-load', 'short-circuit-limit', 'auto-sweep-ui-curve'],
  },
  {
    id: 'tb-b3-oersted-flux',
    staticPresets: ['oersted-north-current', 'oersted-reverse-current', 'flux-180-flip'],
    paramProbe: { key: 'currentA', value: 9 },
    presets: ['oersted-north-current', 'oersted-reverse-current', 'flux-rotation', 'flux-180-flip'],
  },
  {
    id: 'tb-x2-ampere-force',
    staticPresets: ['galvanometer-radial-b'],
    paramProbe: { key: 'bFieldT', value: 1.0 },
    presets: ['rail-perpendicular-right', 'rail-reverse-current', 'rail-parallel-zero', 'galvanometer-radial-b'],
  },
  {
    id: 'tb-x2-lenz-law',
    staticPresets: [],
    paramProbe: { key: 'coilTurns', value: 200 },
    presets: ['n-pole-approach', 'n-pole-recede', 's-pole-approach', 'auto-oscillate-lenz'],
  },
  {
    id: 'tb-x2-self-inductance',
    staticPresets: [],
    paramProbe: { key: 'inductanceH', value: 4.0 },
    presets: ['power-on-lag', 'power-off-flash', 'power-off-no-flash', 'large-inductance-slow-decay'],
  },
  {
    id: 'tb-x2-inductor-capacitor-ac',
    staticPresets: [],
    paramProbe: { key: 'freqHz', value: 100 },
    presets: ['dc-pass-block', 'ac-low-freq', 'ac-high-freq', 'ac-crossover-match'],
  },
  {
    id: 'tb-x2-sensors-lab',
    staticPresets: ['photo-streetlamp-night', 'photo-streetlamp-day', 'thermistor-fire-alarm', 'hall-magnetic-switch'],
    paramProbe: { key: 'stimulus', value: 60 },
    presets: ['photo-streetlamp-night', 'photo-streetlamp-day', 'thermistor-fire-alarm', 'hall-magnetic-switch'],
  },
];

const results = [];
let failedCount = 0;

const fallbackChrome = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackChrome) ? fallbackChrome : undefined),
});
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
    await page.waitForTimeout(350);

    const presetReports = [];
    let modelOk = bytes < 2_500_000;
    const selectPreset = async (pid) => {
      const btn = page.locator(`[data-preset-id="${pid}"]`);
      if (await btn.count()) {
        await btn.first().click();
      } else {
        const sel = page.locator('select[aria-label="课堂预设"]');
        if (await sel.count()) await sel.first().selectOption(pid);
      }
      await page.waitForTimeout(160);
    };

    for (const pid of spec.presets) {
      await selectPreset(pid);
      const snap0 = await page.evaluate(() => {
        const shell = document.querySelector('[data-testid="singlefile-shell"]');
        const rt = typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null;
        const playBtn = Array.from(document.querySelectorAll('button')).find((b) => /运行|暂停/.test(b.textContent || ''));
        return {
          activePreset: shell?.getAttribute('data-active-preset') || '',
          rt,
          playDisabled: playBtn ? playBtn.disabled : null,
        };
      });
      const finite = snap0.rt?.observables
        ? Object.values(snap0.rt.observables).every((v) => typeof v !== 'number' || Number.isFinite(v))
        : true;
      const expectStatic = spec.staticPresets.includes(pid);
      let playedDeltaT = 0;
      if (!expectStatic) {
        const playBtn = page.locator('header button').filter({ hasText: /运行|暂停/ }).first();
        if (await playBtn.count() && !(await playBtn.isDisabled())) {
          await playBtn.click();
          await page.waitForTimeout(260);
          await playBtn.click();
          await page.waitForTimeout(80);
          const snap1 = await page.evaluate(() =>
            typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null
          );
          playedDeltaT = (snap1?.simTime ?? 0) - (snap0.rt?.simTime ?? 0);
        }
      }
      const presetMatch = snap0.activePreset === pid;
      const staticOk = !expectStatic || snap0.playDisabled === true;
      const ok = presetMatch && finite && staticOk && (expectStatic || playedDeltaT > 0);
      if (!ok) modelOk = false;
      presetReports.push({
        pid,
        activePreset: snap0.activePreset,
        expectStatic,
        playDisabled: snap0.playDisabled,
        playedDeltaT,
        finite,
        ok,
      });
    }

    // Parameter probe + reset + theme toggle
    await selectPreset(spec.presets[0]);
    const beforeProbe = await page.evaluate(() =>
      typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null
    );
    const slider = page.locator(`[data-testid="sf-param-${spec.paramProbe.key}"]`);
    let paramChanged = false;
    if (await slider.count()) {
      await slider.fill(String(spec.paramProbe.value));
      await slider.dispatchEvent('input');
      await slider.dispatchEvent('change');
      await page.waitForTimeout(120);
      const afterProbe = await page.evaluate(() =>
        typeof window.__pfReadRuntimeSnapshot === 'function' ? window.__pfReadRuntimeSnapshot() : null
      );
      const beforeValue = beforeProbe?.params?.[spec.paramProbe.key];
      const afterValue = afterProbe?.params?.[spec.paramProbe.key];
      paramChanged = Number.isFinite(beforeValue) && beforeValue !== afterValue && afterValue === spec.paramProbe.value;
    }

    const step = page.getByRole('button', { name: '单步', exact: true });
    const isStatic = spec.staticPresets.includes(spec.presets[0]);
    if (!isStatic && await step.isEnabled()) {
      await step.click();
      await page.waitForTimeout(160);
    }
    const beforeResetTime = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.()?.simTime);
    await page.getByRole('button', { name: '复位', exact: true }).click();
    await page.waitForTimeout(160);
    const reset = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.());
    const resetOk = (isStatic ? beforeResetTime === 0 : beforeResetTime > 0)
      && reset?.simTime === 0 && reset.params?.[spec.paramProbe.key] === spec.paramProbe.value;
    await page.screenshot({ path: path.join(shotDir, `${spec.id}-chalkboard.png`) });
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    const themeBtn = page.locator('header button').filter({ hasText: /黑板深蓝|投影白底/ }).first();
    if (await themeBtn.count()) {
      await themeBtn.click();
      await page.waitForTimeout(180);
      await page.screenshot({ path: path.join(shotDir, `${spec.id}-projector.png`) });
    }

    const themeOk = initialTheme === 'chalkboard' && await page.locator('html').getAttribute('data-theme') === 'projector';
    const ok = modelOk && paramChanged && resetOk && themeOk && errors.length === 0 && httpAttempts.length === 0;
    if (!ok) failedCount++;
    results.push({
      id: spec.id,
      bytes,
      sha256: hash,
      ok,
      paramChanged,
      beforeResetTime,
      resetOk,
      themeOk,
      errors,
      httpAttempts,
      presets: presetReports,
    });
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
