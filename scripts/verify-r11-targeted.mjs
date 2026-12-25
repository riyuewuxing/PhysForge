/**
 * R11 targeted real-browser verification (run after building /PhysForge/).
 * Verifies:
 *   1. 5 static models x 2 themes x 3 viewports x {symbolic, numeric} = 60 rows (>= 0.85)
 *   2. O01 optics-wave-interference 11 presets x 2 themes x 1280x720 x numeric = 22 rows (>= 0.85)
 *   3. tb-b1-force-composition 4 presets x 2 themes x 3 viewports = 24 rows (>= 0.85, static lock, zero F1/F2/F_sum label overlap)
 *   4. comp-three-body-gravity close-encounter radius 0.14 -> 0.04 runs to halt with finite energy
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { measureModelStage, startServer } from './v6-audit-all-models-browser.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  throw new Error('Missing or invalid --batch=<name>');
}
const base = '/PhysForge/';
const outDir = path.join('artifacts/v6', batch);
const shotDir = path.join('artifacts/ui-audit/v6', batch, 'r11-targeted');
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(shotDir, { recursive: true });

const STATIC_MODELS = [
  'builder-circuit-mna',
  'em-transformer-grid',
  'modern-photoelectric-compton',
  'modern-nuclear-recoil-decay',
  'exp-electrical-error-lab',
];
const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];
const THEMES = ['chalkboard', 'projector'];
const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';

const report = {
  batch,
  lockedRows: [],
  o01NumericRows: [],
  forceRows: [],
  c09Browser: null,
  failures: [],
  errors: [],
};

async function setTheme(page, expected) {
  if ((await page.locator('html').getAttribute('data-theme')) !== expected) {
    await page.getByTestId('btn-rail-settings').click();
    await page.getByTestId('btn-rail-theme').click();
  }
  await page.waitForFunction((t) => document.documentElement.dataset.theme === t, expected);
}

async function setNumeric(page, wantNumeric) {
  const btn = page.getByTestId('btn-toggle-formula-values');
  await btn.waitFor();
  const isPressed = (await btn.getAttribute('aria-pressed')) === 'true';
  if (isPressed !== wantNumeric) {
    await btn.click();
    await page.waitForFunction(
      (want) => document.querySelector('[data-testid="btn-toggle-formula-values"]')?.getAttribute('aria-pressed') === String(want),
      wantNumeric
    );
    await page.waitForTimeout(160);
  }
  return (await btn.getAttribute('aria-pressed')) === 'true';
}

async function installCanvasTextProbe(page) {
  await page.addInitScript(() => {
    const origFillText = CanvasRenderingContext2D.prototype.fillText;
    window.__pfR11Texts = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      try {
        const s = String(text ?? '');
        if (/^(F₁=|F₂=|F_合=|G =|G₁ =|G₂ =)/.test(s)) {
          const m = this.measureText(s);
          const fontMatch = String(this.font ?? '').match(/([\d.]+)px/);
          const fpx = fontMatch ? Number(fontMatch[1]) : 11.5;
          const tr = this.getTransform();
          const sx = tr.a * x + tr.c * y + tr.e;
          const sy = tr.b * x + tr.d * y + tr.f;
          const w = m.width;
          const h = Math.round(fpx * 1.1);
          const x0 = this.textAlign === 'center' ? sx - w / 2 : this.textAlign === 'right' ? sx - w : sx;
          const y0 = this.textBaseline === 'middle' ? sy - h / 2 : this.textBaseline === 'bottom' ? sy - h : sy;
          window.__pfR11Texts.push({ t: s, x0, x1: x0 + w, y0, y1: y0 + h });
        }
      } catch {
        // ignore probe error
      }
      return origFillText.call(this, text, x, y, maxWidth);
    };
    const origClearRect = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas?.getAttribute?.('data-testid') === 'simulation-canvas') {
        window.__pfR11Texts = [];
      }
      return origClearRect.apply(this, args);
    };
    const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      if (this.canvas?.getAttribute?.('data-testid') === 'simulation-canvas' && x <= 1 && y <= 1 && w >= this.canvas.width * 0.5 && h >= this.canvas.height * 0.5) {
        window.__pfR11Texts = [];
      }
      return origFillRect.call(this, x, y, w, h);
    };
  });
}

function checkPairwiseOverlap(tags) {
  const overlaps = [];
  for (let i = 0; i < tags.length; i++) {
    for (let j = i + 1; j < tags.length; j++) {
      const a = tags[i];
      const b = tags[j];
      const dx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const dy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (dx > 0 && dy > 0) {
        overlaps.push({ a: a.t, b: b.t, dx, dy });
      }
    }
  }
  return overlaps;
}

const { server, origin } = await startServer(base);
let browser;
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined),
  });
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 720 } });
  await ctx.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin === origin || ['data:', 'blob:'].includes(u.protocol)) return route.continue();
    report.errors.push(`External request blocked: ${u.origin}`);
    return route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  await installCanvasTextProbe(page);
  page.on('pageerror', (e) => report.errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') report.errors.push(`console: ${m.text()}`);
  });

  // 1. Five locked static models x 2 themes x 3 viewports x {symbolic, numeric} = 60 rows
  for (const id of STATIC_MODELS) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${origin}${base}?model=${id}`);
    await page.waitForFunction((m) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === m, id);
    await page.waitForTimeout(350);
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(160);
      for (const theme of THEMES) {
        await setTheme(page, theme);
        for (const wantNum of [false, true]) {
          const pressed = await setNumeric(page, wantNum);
          await page.waitForTimeout(160);
          const row = await measureModelStage(page, true);
          const playDisabled = await page.getByTestId('btn-play-pause').isDisabled();
          const ok =
            pressed === wantNum &&
            playDisabled &&
            row.meetsShellSizes &&
            row.meetsAreaThreshold &&
            row.unobstructedVsCanvas >= 0.85 &&
            !row.formulaClipped &&
            !row.presetCloseOverlap;
          const entry = { id, theme, viewport: `${vp.width}x${vp.height}`, numeric: wantNum, pressed, playDisabled, ...row, ok };
          report.lockedRows.push(entry);
          if (!ok) {
            report.failures.push(`locked:${id}:${vp.width}x${vp.height}:${theme}:num=${wantNum}:area=${row.unobstructedVsCanvas}:playDis=${playDisabled}`);
            await page.screenshot({ path: path.join(shotDir, `fail-locked-${id}-${vp.width}-${theme}-${wantNum ? 'num' : 'sym'}.png`) });
          } else if (vp.width === 1280 && theme === 'chalkboard' && wantNum) {
            await page.screenshot({ path: path.join(shotDir, `locked-${id}-1280-num.png`) });
          }
        }
      }
    }
  }

  // 2. O01 numeric mode: 11 presets x 2 themes x 1280x720 = 22 rows
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${origin}${base}?model=optics-wave-interference`);
  await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'optics-wave-interference');
  const o01Select = page.getByTestId('preset-select');
  await o01Select.waitFor();
  const o01Ids = await o01Select.locator('option').evaluateAll((list) => list.map((o) => o.value).filter(Boolean));
  for (const theme of THEMES) {
    await setTheme(page, theme);
    for (const pid of o01Ids) {
      await o01Select.selectOption(pid);
      await page.waitForTimeout(220);
      const pressed = await setNumeric(page, true);
      const row = await measureModelStage(page, true);
      const ok = pressed && row.meetsShellSizes && row.meetsAreaThreshold && row.unobstructedVsCanvas >= 0.85 && !row.formulaClipped && !row.presetCloseOverlap;
      report.o01NumericRows.push({ id: 'optics-wave-interference', pid, theme, numeric: true, pressed, ...row, ok });
      if (!ok) {
        report.failures.push(`o01-num:${pid}:${theme}:area=${row.unobstructedVsCanvas}`);
        await page.screenshot({ path: path.join(shotDir, `fail-o01-num-${pid}-${theme}.png`) });
      } else if (pid.includes('grating-missing') && theme === 'chalkboard') {
        await page.screenshot({ path: path.join(shotDir, `o01-num-${pid}-1280.png`) });
      }
    }
  }

  // 3. Force composition: 4 presets x 2 themes x 3 viewports = 24 rows + static lock + label overlap
  await page.goto(`${origin}${base}?model=tb-b1-force-composition`);
  await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'tb-b1-force-composition');
  const fcSelect = page.getByTestId('preset-select');
  await fcSelect.waitFor();
  const fcIds = await fcSelect.locator('option').evaluateAll((list) => list.map((o) => o.value).filter(Boolean));
  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.waitForTimeout(160);
    for (const theme of THEMES) {
      await setTheme(page, theme);
      for (const pid of fcIds) {
        await page.evaluate(() => { window.__pfR11Texts = []; });
        await fcSelect.selectOption(pid);
        await page.waitForTimeout(260);
        const row = await measureModelStage(page, true);
        const playDisabled = await page.getByTestId('btn-play-pause').isDisabled();
        const tags = await page.evaluate(() => window.__pfR11Texts || []);
        const overlaps = checkPairwiseOverlap(tags);
        const ok =
          playDisabled &&
          !row.scopeOpenSvg &&
          row.meetsShellSizes &&
          row.meetsAreaThreshold &&
          row.unobstructedVsCanvas >= 0.85 &&
          !row.formulaClipped &&
          !row.presetCloseOverlap &&
          overlaps.length === 0;
        report.forceRows.push({ pid, theme, viewport: `${vp.width}x${vp.height}`, playDisabled, tags, overlaps, ...row, ok });
        if (!ok) {
          report.failures.push(`force:${pid}:${vp.width}x${vp.height}:${theme}:playDis=${playDisabled}:scope=${row.scopeOpenSvg}:area=${row.unobstructedVsCanvas}:ov=${overlaps.length}`);
          await page.screenshot({ path: path.join(shotDir, `fail-force-${pid}-${vp.width}-${theme}.png`) });
        } else if (vp.width === 1280 && (pid === 'parallelogram-60' || pid === 'obtuse-angle-150')) {
          await page.screenshot({ path: path.join(shotDir, `force-${pid}-${vp.width}-${theme}.png`) });
        }
      }
    }
  }

  // 4. C09 three-body close-encounter radius 0.14 -> 0.04 browser check
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${origin}${base}?model=comp-three-body-gravity`);
  await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'comp-three-body-gravity');
  const c09Select = page.getByTestId('preset-select');
  await c09Select.waitFor();
  await c09Select.selectOption('close-encounter-event');
  await page.waitForTimeout(200);
  const rSlider = page.locator('#param-collisionRadius');
  await rSlider.evaluate((el) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, '0.04');
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.waitForTimeout(150);
  await page.getByTestId('btn-play-pause').click();
  await page.waitForTimeout(1600);
  const c09Text = await page.evaluate(() => document.body.innerText);
  const hasNanInf = /\b(NaN|Infinity)\b/.test(c09Text);
  await page.screenshot({ path: path.join(shotDir, 'c09-close-encounter-r004.png') });
  report.c09Browser = {
    radiusSet: await rSlider.inputValue(),
    hasNanInf,
    ok: !hasNanInf && Number(await rSlider.inputValue()) === 0.04,
  };
  if (!report.c09Browser.ok) report.failures.push('c09Browser');
} catch (err) {
  report.failures.push(String(err));
} finally {
  await browser?.close();
  server.close();
  const outPath = path.join(outDir, 'r11-targeted.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    outPath,
    locked: `${report.lockedRows.filter((r) => r.ok).length}/${report.lockedRows.length}`,
    o01Num: `${report.o01NumericRows.filter((r) => r.ok).length}/${report.o01NumericRows.length}`,
    force: `${report.forceRows.filter((r) => r.ok).length}/${report.forceRows.length}`,
    c09Browser: report.c09Browser,
    errors: report.errors.length,
    failures: report.failures,
  }, null, 2));
  if (report.failures.length > 0 || report.errors.length > 0) process.exitCode = 1;
}
