/**
 * Deep offline (file:// + zero HTTP) verification of all 7 newly exported R12 slices
 * and their 45 presets, covering static/dynamic/sweep transitions and key physics readouts.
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
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r12-new7-offline');
const outPath = path.resolve('artifacts/v6', batch, 'r12-new7-offline.json');
fs.mkdirSync(shotDir, { recursive: true });

const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const SPECS = [
  {
    id: 'builder-circuit-mna',
    presets: [
      { id: 'divider-lamp-measurement', expectStatic: true },
      { id: 'rc-charging-curve', expectStatic: false },
      { id: 'rc-discharging-curve', expectStatic: false },
      { id: 'closed-circuit-max-power', expectStatic: true },
      { id: 'bridge-capacitor-polarity', expectStatic: false },
      { id: 'nonlinear-diode-iv', expectStatic: true },
      { id: 'closed-power-short-circuit', expectStatic: true },
      { id: 'series-parallel-branches', expectStatic: true, mustContain: /1\.500?\s*A/ },
      { id: 'nonlinear-lamp-iv', expectStatic: true },
    ],
  },
  {
    id: 'em-transformer-grid',
    presets: [
      { id: 'primary-resistor-parallel-users', expectStatic: true },
      { id: 'high-voltage-10x-vs-20x', expectStatic: true },
      { id: 'multi-tap-dual-secondary', expectStatic: true },
      { id: 'grid-10x-reference', expectStatic: true },
      { id: 'grid-infeasible-request', expectStatic: true },
      { id: 'grid-zero-power', expectStatic: true },
      { id: 'multi-tap-open-load', expectStatic: true },
    ],
  },
  {
    id: 'modern-photoelectric-compton',
    presets: [
      { id: 'photoelectric-sodium-violet', expectStatic: true },
      { id: 'photoelectric-red-below-cutoff', expectStatic: true },
      { id: 'compton-molybdenum-90deg', expectStatic: true },
      { id: 'photoelectric-shutter-closed', expectStatic: true },
      { id: 'photoelectric-same-frequency-bright', expectStatic: true },
      { id: 'photoelectric-high-energy-stopped', expectStatic: true },
      { id: 'compton-forward-zero', expectStatic: true },
      { id: 'compton-backscatter', expectStatic: true },
      { id: 'compton-short-xray', expectStatic: true },
    ],
  },
  {
    id: 'modern-nuclear-recoil-decay',
    presets: [
      { id: 'cloud-chamber-alpha-external', expectStatic: true },
      { id: 'cloud-chamber-beta-internal', expectStatic: true },
      { id: 'half-life-mc-ensemble', expectStatic: false },
      { id: 'chain-fission-control-rod', expectStatic: true },
    ],
  },
  {
    id: 'exp-electrical-error-lab',
    presets: [
      { id: 'emf-voltmeter-across-source', expectStatic: true },
      { id: 'half-bias-rg-bias', expectStatic: true },
      { id: 'bulb-divider-vs-limit', expectStatic: true },
      { id: 'caliper-micrometer-drill', expectStatic: true },
    ],
  },
  {
    id: 'builder-optics-ray',
    presets: [
      { id: 'tir-water-air', expectStatic: false },
      { id: 'parallel-glass-slab', expectStatic: true },
      { id: 'prism-dispersion', expectStatic: true },
      { id: 'optical-fiber', expectStatic: true },
      { id: 'double-slit-interference', expectStatic: true },
      { id: 'thin-lens-real-image', expectStatic: true },
    ],
  },
  {
    id: 'em-induction-double-rod',
    presets: [
      { id: 'double-rod-momentum-conservation', expectStatic: false },
      { id: 'double-rod-constant-force', expectStatic: false },
      { id: 'single-rod-capacitor', expectStatic: false },
      { id: 'single-rod-battery-drive', expectStatic: false },
      { id: 'unequal-double-rod-momentum', expectStatic: false },
      { id: 'single-rod-ideal-cap-constant-force', expectStatic: false },
    ],
  },
];

const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined),
});

const results = [];
try {
  for (const spec of SPECS) {
    const file = path.join(sliceDir, `${spec.id}.html`);
    if (!fs.existsSync(file)) {
      results.push({ id: spec.id, ok: false, reason: 'missing-html', presetRows: [] });
      continue;
    }
    const shaBefore = sha256(file);
    const bytes = fs.statSync(file).size;
    const ctx = await browser.newContext({ offline: true, serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    const httpAttempts = [];
    page.on('pageerror', (e) => errors.push(`pageerror:${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(`console:${m.text()}`); });
    page.on('request', (req) => { if (/^https?:/.test(req.url())) httpAttempts.push(req.url()); });

    await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);

    const presetRows = [];
    const playBtn = page.getByTestId('sf-play-pause');
    const clockEl = page.getByTestId('sf-summary-clock');
    for (const p of spec.presets) {
      const btn = page.locator(`button[data-preset-id="${p.id}"]`).first();
      const sel = page.locator('select[aria-label="课堂预设"], select[data-testid="preset-select"]').first();
      let found = false;
      if ((await btn.count()) > 0) {
        await btn.click();
        found = true;
      } else if ((await sel.count()) > 0) {
        const opts = await sel.locator('option').evaluateAll((list) => list.map((o) => o.value));
        if (opts.includes(p.id)) {
          await sel.selectOption(p.id);
          found = true;
        }
      }
      if (!found) {
        presetRows.push({ pid: p.id, found: false, ok: false, reason: 'missing-preset-btn' });
        continue;
      }
      await page.waitForTimeout(180);
      const playDisabled = await playBtn.isDisabled();
      let advanced = null;
      if (!p.expectStatic && !playDisabled) {
        const t0 = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
        await playBtn.click();
        await page.waitForTimeout(420);
        await playBtn.click();
        await page.waitForTimeout(120);
        const t1 = Number((await clockEl.getAttribute('data-sample-time')) ?? '0');
        advanced = Number.isFinite(t1) && t1 > t0;
      }
      const bodyText = await page.evaluate(() => document.body.innerText);
      const hasNanInf = /\b(NaN|Infinity)\b/.test(bodyText);
      const mustOk = !p.mustContain || p.mustContain.test(bodyText);
      const modeOk = p.expectStatic ? playDisabled : (!playDisabled && advanced === true);
      presetRows.push({
        pid: p.id,
        found: true,
        expectStatic: p.expectStatic,
        playDisabled,
        advanced,
        hasNanInf,
        mustOk,
        ok: modeOk && !hasNanInf && mustOk,
      });
    }

    await page.screenshot({ path: path.join(shotDir, `offline-${spec.id}.png`) });
    await ctx.close();
    const shaAfter = sha256(file);
    const ok =
      errors.length === 0 &&
      httpAttempts.length === 0 &&
      shaBefore === shaAfter &&
      presetRows.length === spec.presets.length &&
      presetRows.every((r) => r.ok);
    results.push({
      id: spec.id,
      bytes,
      sha256: shaBefore,
      shaStable: shaBefore === shaAfter,
      presetTotal: spec.presets.length,
      presetPassed: presetRows.filter((r) => r.ok).length,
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
  failures: results.filter((r) => !r.ok).map((r) => ({ id: r.id, errors: r.errors, httpAttempts: r.httpAttempts, badPresets: r.presetRows.filter((p) => !p.ok) })),
}, null, 2));
if (summary.passedModels !== summary.totalModels) process.exitCode = 1;
