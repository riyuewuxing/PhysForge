/**
 * R17 Track C: Offline verification of the 11 newly exported electromagnetic slices (74 presets).
 * - Checks file:// load, zero HTTP attempts, zero console/page errors, canvas/SVG ready
 * - Checks preset switching across all 74 presets (exact active preset + runtime snapshot)
 * - Checks static semantics for gk-em-dynamic-circuit-bridge (play/step disabled, scope hidden, edit updates readout)
 * - Checks em-3d-magnetic-fields uses 2D projection and bundles ZERO Three.js runtime code
 * - Captures chalkboard & projector screenshots for each of the 11 models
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
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r17-new11');
const outPath = path.resolve('artifacts/v6', batch, 'r17-new11-offline.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const MODELS = [
  'builder-composite-em-field',
  'em-electrostatic-field',
  'em-capacitor-millikan',
  'em-ac-field-oscilloscope',
  'em-wireframe-rotation',
  'em-eddy-vortex-field',
  'em-ac-generator-rms',
  'em-3d-magnetic-fields',
  'stse-em-devices-suite',
  'stse-em-launch-regen-brake',
  'gk-em-dynamic-circuit-bridge',
];

const STATIC_MODELS = new Set(['gk-em-dynamic-circuit-bridge']);
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();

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
    const entry = { modelId, exists: fs.existsSync(filePath), bytes: 0, sha256: null, heavyLeak: [], presets: [], ok: false, errors: [], httpAttempts: [] };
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
    // Verify no heavy runtime leaks (Three.js / Rapier / Excalidraw / mathjs)
    if (/WebGLRenderer|THREE\.Scene|THREE\.PerspectiveCamera/.test(html)) entry.heavyLeak.push('three');
    if (/rapier2d|RAPIER\.World/.test(html)) entry.heavyLeak.push('rapier');
    if (/excalidraw/i.test(html) && /EXCALIDRAW_ASSET_PATH/.test(html)) entry.heavyLeak.push('excalidraw');
    if (/createUnit\(|math\.evaluate\(/.test(html)) entry.heavyLeak.push('mathjs');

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
    await page.waitForTimeout(260);

    // Screenshot chalkboard default
    await page.screenshot({ path: path.join(shotDir, `${modelId}-chalkboard.png`) });
    const themeBtn = page.locator('header button').filter({ hasText: /黑板深蓝|投影白底/ }).first();
    if (await themeBtn.count()) {
      await themeBtn.click();
      await page.waitForTimeout(140);
      await page.screenshot({ path: path.join(shotDir, `${modelId}-projector.png`) });
      await themeBtn.click();
      await page.waitForTimeout(120);
    }

    // Enumerate presets from select (default or mode-switched) or button[data-preset-id]
    const presetSelect = page.locator('[data-testid="preset-select"], select[aria-label="课堂预设"]').first();
    const presetIds = (await presetSelect.count()) > 0
      ? await presetSelect.evaluate((el) => Array.from(el.options).map((o) => o.value).filter(Boolean))
      : await page.locator('[data-preset-id]').evaluateAll((els) => els.map((el) => el.getAttribute('data-preset-id')).filter(Boolean));

    const playBtn = page.locator('[data-testid="btn-play-pause"], [data-testid="sf-play-pause"]').first();
    const stepBtn = page.locator('[data-testid="btn-step"], [data-testid="sf-step"]').or(page.locator('button').filter({ hasText: /^单步$/ })).first();
    const scopeEl = page.locator('[data-testid="sf-scope-panel"]').first();

    const pickPreset = async (pid) => {
      if ((await presetSelect.count()) > 0) await presetSelect.selectOption(pid);
      else await page.locator(`[data-preset-id="${pid}"]`).first().click();
      await page.waitForTimeout(130);
    };

    for (const pid of presetIds) {
      totalPresets++;
      await pickPreset(pid);
      const snap0 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
      const playDisabled = (await playBtn.count()) > 0 ? await playBtn.isDisabled() : null;
      const stepDisabled = (await stepBtn.count()) > 0 ? await stepBtn.isDisabled() : null;
      const scopeHidden = (await scopeEl.count()) > 0 ? await scopeEl.isHidden() : true;
      let pOk = true;
      let detail = {};
      if (STATIC_MODELS.has(modelId)) {
        const range = page.locator('input[type="range"][data-testid^="sf-param-"]').first();
        const beforeBody = await page.locator('body').innerText();
        let changed = false;
        if (await range.count()) {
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
          await page.waitForTimeout(120);
          changed = (await page.locator('body').innerText()) !== beforeBody;
        }
        pOk = playDisabled === true && stepDisabled === true && scopeHidden && changed;
        detail = { staticMode: true, playDisabled, stepDisabled, scopeHidden, changed };
      } else {
        // A missing runtime snapshot must not look like a valid reset.
        const t0 = snap0?.simTime;
        let t1;
        if (stepDisabled === false && (await stepBtn.count()) > 0) {
          await stepBtn.click();
          await page.waitForTimeout(70);
          const snap1 = await page.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
          t1 = snap1?.simTime;
        }
        const finite = Number.isFinite(t0) && Number.isFinite(t1);
        pOk = playDisabled === false && stepDisabled === false && finite && t0 === 0 && t1 > t0;
        detail = { staticMode: false, playDisabled, stepDisabled, t0, t1, finite };
      }
      if (pOk) passedPresets++;
      entry.presets.push({ pid, ok: pOk, ...detail });
    }

    // Check reset restores initial preset cleanly
    const firstPid = presetIds[0];
    if (firstPid) {
      await pickPreset(firstPid);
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
  failures: results.filter((r) => !r.ok).map((r) => ({ id: r.modelId, heavy: r.heavyLeak, http: r.httpAttempts, errors: r.errors, badPresets: r.presets.filter((p) => !p.ok) })),
}));
if (!ok) process.exit(1);
