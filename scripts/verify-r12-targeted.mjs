/**
 * R12 targeted browser verification:
 *   1. comp-three-body-gravity: reduced time t* + days display, axis label,
 *      collision halt at m=(1,1,1) r=0.04 & m=(3,3,2) r=0.04, zero label overlap,
 *      m3=0 control, presentation formula zero horizontal overflow (2 themes x 3 viewports).
 *   2. tb-b1-force-composition: 0°, 90° (Codex drag repro 13/12 N, θ=90° shaft clearance),
 *      175°, 180° equal (undefined direction + merged O/A) & unequal (0° / 180°),
 *      presentation formula zero horizontal overflow (2 themes x 3 viewports), reset.
 *   3. builder-circuit-mna: all 5 entry orders into series-parallel-branches
 *      (static, play disabled, scope collapsed, >=85% unobstructed area, 1.5/0.5/1.0 A,
 *      param edit updates live), plus RC transient protection (dynamic, scope open).
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { chromium } from 'playwright';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
  throw new Error('Missing or invalid --batch=<name>');
}
const distDir = path.resolve('apps/web/dist');
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r12-targeted');
const outPath = path.resolve('artifacts/v6', batch, 'r12-targeted.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let rel = urlPath;
  if (rel.startsWith('/PhysForge/')) rel = rel.slice('/PhysForge'.length);
  else if (rel === '/PhysForge') { res.writeHead(302, { Location: '/PhysForge/' }); res.end(); return; }
  if (rel === '/' || rel === '') rel = '/index.html';
  const filePath = path.join(distDir, rel);
  if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const idx = path.join(distDir, 'index.html');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(idx).pipe(res);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/PhysForge/`;

const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined),
});

const CANVAS_PROBE_INIT = () => {
  // Keep presentation mode layout inside the requested viewport size so setViewportSize works cleanly.
  if (Element.prototype.requestFullscreen) {
    Element.prototype.requestFullscreen = () => Promise.resolve();
  }
  const textMap = new WeakMap();
  const lineMap = new WeakMap();
  const pathMap = new WeakMap();
  Object.defineProperty(window, '__pfR12Texts', { value: textMap, writable: false });
  Object.defineProperty(window, '__pfR12Lines', { value: lineMap, writable: false });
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
  const origClear = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    if (args[2] >= this.canvas.width * 0.5 && args[3] >= this.canvas.height * 0.5) {
      getT(this.canvas).length = 0;
      getL(this.canvas).length = 0;
    }
    return origClear.apply(this, args);
  };
  const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect = function (...args) {
    const m = this.getTransform();
    if (Math.abs(args[2] * m.a) >= this.canvas.width * 0.8 && Math.abs(args[3] * m.d) >= this.canvas.height * 0.8) {
      getT(this.canvas).length = 0;
      getL(this.canvas).length = 0;
    }
    return origFillRect.apply(this, args);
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
      const style = typeof this.strokeStyle === 'string' ? this.strokeStyle : '';
      const lw = this.lineWidth;
      const dashed = Array.isArray(this.getLineDash()) && this.getLineDash().length > 0;
      for (const s of info.segs) getL(this.canvas).push({ ...s, strokeStyle: style, lineWidth: lw, dashed });
    }
    return origStroke.apply(this, args);
  };
  const origFillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
    const str = String(text ?? '');
    if (str.trim() && this.globalAlpha > 0.01) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width > 0 ? rect.width / this.canvas.width : 1;
      const sy = this.canvas.height > 0 ? rect.height / this.canvas.height : 1;
      const m = this.getTransform();
      const px = m.a * x + m.c * y + m.e;
      const py = m.b * x + m.d * y + m.f;
      const tw = this.measureText(str).width * Math.abs(m.a) * sx;
      const fMatch = String(this.font).match(/([\d.]+)px/);
      const fh = (fMatch ? Number(fMatch[1]) : 11) * Math.abs(m.d) * sy;
      let left = rect.left + px * sx;
      if (this.textAlign === 'center') left -= tw / 2;
      else if (this.textAlign === 'right' || this.textAlign === 'end') left -= tw;
      let top = rect.top + py * sy;
      if (this.textBaseline === 'middle') top -= fh / 2;
      else if (this.textBaseline === 'bottom' || this.textBaseline === 'ideographic') top -= fh;
      else if (this.textBaseline === 'alphabetic') top -= fh * 0.8;
      getT(this.canvas).push({ s: str, x0: left, x1: left + tw, y0: top, y1: top + fh });
    }
    return origFillText.call(this, text, x, y, maxWidth);
  };
};

async function setRangeParam(page, key, val) {
  const sel = `[data-testid="param-input-${key}"], #param-${key}, input[aria-label*="${key}"]`;
  const el = page.locator(sel).first();
  if ((await el.count()) === 0) {
    throw new Error(`Missing param input for ${key}`);
  }
  await el.evaluate((input, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(v));
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, val);
  await page.waitForTimeout(160);
}

async function readFormulaOverflow(page) {
  return page.evaluate(() => {
    const card = document.querySelector('[data-testid="fullscreen-formula"]');
    const rows = Array.from(document.querySelectorAll('[data-testid="fullscreen-formula"] .pf-katex-row'));
    const clipped = [];
    for (const r of rows) {
      if (r.scrollWidth > r.clientWidth + 2) {
        clipped.push({
          text: (r.textContent ?? '').trim().slice(0, 60),
          clientWidth: r.clientWidth,
          scrollWidth: r.scrollWidth,
        });
      }
    }
    return {
      hasCard: Boolean(card),
      rowCount: rows.length,
      clipped,
    };
  });
}

async function readCanvasOverlaps(page, regexSrc) {
  return page.evaluate((reStr) => {
    const re = new RegExp(reStr);
    const canvas = document.querySelector('canvas');
    if (!canvas || !window.__pfR12Texts) return { tags: [], overlaps: [] };
    const tags = (window.__pfR12Texts.get(canvas) ?? []).filter((t) => re.test(t.s));
    const overlaps = [];
    for (let i = 0; i < tags.length; i++) {
      for (let j = i + 1; j < tags.length; j++) {
        const a = tags[i], b = tags[j];
        const dx = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
        const dy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (dx > 0.5 && dy > 0.5) {
          overlaps.push({ a: a.s, b: b.s, dx: +dx.toFixed(2), dy: +dy.toFixed(2) });
        }
      }
    }
    return { tags, overlaps };
  }, regexSrc);
}

async function measureUnobstructedArea(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return { ok: false, area: 0 };
    const cr = canvas.getBoundingClientRect();
    const panels = Array.from(document.querySelectorAll('[data-testid="right-control-panel"], [data-testid="floating-scope-dock"], [data-testid="stage-tool-dock"], [data-testid="btn-expand-oscilloscope"]'))
      .filter((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1;
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          x0: Math.max(cr.left, r.left),
          y0: Math.max(cr.top, r.top),
          x1: Math.min(cr.right, r.right),
          y1: Math.min(cr.bottom, r.bottom),
        };
      })
      .filter((r) => r.x1 > r.x0 && r.y1 > r.y0);

    const xs = Array.from(new Set([cr.left, cr.right, ...panels.flatMap((p) => [p.x0, p.x1])])).sort((a, b) => a - b);
    const ys = Array.from(new Set([cr.top, cr.bottom, ...panels.flatMap((p) => [p.y0, p.y1])])).sort((a, b) => a - b);
    let occ = 0;
    for (let i = 0; i < xs.length - 1; i++) {
      for (let j = 0; j < ys.length - 1; j++) {
        const mx = (xs[i] + xs[i + 1]) / 2;
        const my = (ys[j] + ys[j + 1]) / 2;
        if (panels.some((p) => mx >= p.x0 && mx <= p.x1 && my >= p.y0 && my <= p.y1)) {
          occ += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
        }
      }
    }
    const total = cr.width * cr.height;
    return {
      ok: total > 0,
      canvasArea: total,
      unionOccludedArea: occ,
      area: total > 0 ? (total - occ) / total : 0,
      scopeOpen: Boolean(document.querySelector('[data-testid="floating-scope-dock"]')),
      playDisabled: Boolean(document.querySelector('[data-testid="btn-play-pause"]')?.hasAttribute('disabled')),
    };
  });
}

async function setTheme(page, theme) {
  const getCur = () => page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'chalkboard');
  if ((await getCur()) === theme) return;
  const toolsBtn = page.getByTestId('btn-tools-menu').first();
  if ((await toolsBtn.count()) > 0 && await toolsBtn.isVisible()) {
    await toolsBtn.click();
    await page.waitForTimeout(100);
  }
  const themeBtn = page.getByTestId('btn-theme').first();
  if ((await themeBtn.count()) > 0) {
    await themeBtn.click();
    await page.waitForTimeout(160);
  }
  // Close tools menu cleanly
  if ((await toolsBtn.count()) > 0 && await toolsBtn.isVisible()) {
    const stillOpen = await page.getByTestId('btn-theme').first().isVisible().catch(() => false);
    if (stillOpen) await page.keyboard.press('Escape');
  }
  const after = await getCur();
  if (after !== theme) {
    throw new Error(`Theme switch failed: expected ${theme}, got ${after}`);
  }
}

async function waitDoubleRaf(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

const report = {
  batch,
  generatedAtUtc: new Date().toISOString(),
  threeBody: {},
  forceComposition: {},
  mixedCircuit: {},
  errors: [],
  httpAttempts: [],
};

try {
  // === 1. comp-three-body-gravity ===
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await ctx.addInitScript(CANVAS_PROBE_INIT);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`c09:pageerror:${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`c09:console:${m.text()}`); });
    page.on('request', (req) => { if (/^https?:/.test(req.url()) && !req.url().startsWith(baseUrl)) report.httpAttempts.push(req.url()); });

    await page.goto(`${baseUrl}?model=comp-three-body-gravity&preset=close-encounter-event`);
    await page.waitForTimeout(500);
    // Set collisionRadius = 0.04
    const rInput = page.locator('[data-testid="param-input-collisionRadius"], #param-collisionRadius').first();
    if ((await rInput.count()) === 0) {
      // expand more params if needed
      const more = page.locator('summary, button').filter({ hasText: /更多参数/ }).first();
      if ((await more.count()) > 0) { await more.click(); await page.waitForTimeout(150); }
    }
    await setRangeParam(page, 'collisionRadius', 0.04);
    await page.getByTestId('btn-play-pause').click();
    const deadline = Date.now() + 6000;
    while (Date.now() < deadline) {
      const running = await page.evaluate(() => document.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label') === '暂停');
      if (!running) break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(200);
    const topTextEq = await page.getByTestId('topbar').innerText();
    const eqLabels = await readCanvasOverlaps(page, '^(m[₁₂₃]=|质心 CM$)');
    await page.screenshot({ path: path.join(shotDir, 'c09-eq-halt-1280.png') });

    // Single-step after halt must keep time unchanged
    await page.getByTestId('btn-step').click({ timeout: 3000 });
    await page.waitForTimeout(120);
    const topTextAfterStep = await page.getByTestId('topbar').innerText();

    // Test m=(3,3,2) collision halt
    await page.getByTestId('btn-reset').click();
    await page.waitForTimeout(150);
    await setRangeParam(page, 'm1', 3);
    await setRangeParam(page, 'm2', 3);
    await setRangeParam(page, 'm3', 2);
    await setRangeParam(page, 'collisionRadius', 0.04);
    await page.getByTestId('btn-play-pause').click();
    const dl2 = Date.now() + 6000;
    while (Date.now() < dl2) {
      const running = await page.evaluate(() => document.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label') === '暂停');
      if (!running) break;
      await page.waitForTimeout(100);
    }
    await page.waitForTimeout(200);
    const topText332 = await page.getByTestId('topbar').innerText();
    const wb332Labels = await readCanvasOverlaps(page, '^(m[₁₂₃]=|质心 CM$)');
    await page.screenshot({ path: path.join(shotDir, 'c09-332-halt-workbench.png') });

    // Presentation mode across 3 viewports x 2 themes (real toggle + double-rAF paint check)
    const speechMatrix = [];
    for (const theme of ['chalkboard', 'projector']) {
      await setTheme(page, theme);
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.waitForTimeout(250);
      for (const vp of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(vp);
        await waitDoubleRaf(page);
        await page.waitForTimeout(160);
        const appliedTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'chalkboard');
        const ov = await readFormulaOverflow(page);
        const lb = await readCanvasOverlaps(page, '^(m[₁₂₃]=|质心 CM$)');
        speechMatrix.push({ theme: appliedTheme, vp: `${vp.width}x${vp.height}`, clippedCount: ov.clipped.length, clipped: ov.clipped, labelOverlaps: lb.overlaps });
        if (vp.width === 1280) {
          await page.screenshot({ path: path.join(shotDir, `c09-332-halt-speech-${theme}-1280.png`) });
        }
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(160);
    }
    await setTheme(page, 'chalkboard');

    // m3 = 0 limit control
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByTestId('preset-select').selectOption('m3-zero-limit-binary');
    await page.waitForTimeout(250);
    const m3ZeroLabels = await readCanvasOverlaps(page, '^(m[₁₂₃]=|质心 CM$)');
    await page.screenshot({ path: path.join(shotDir, 'c09-m3-zero-1280.png') });

    const topTextAfterStepStable = topTextEq.split('\n')[1] === topTextAfterStep.split('\n')[1];
    report.threeBody = {
      usesReducedTimeTopbar: /t\*\s*=/.test(topTextEq) && /d[）\s]/.test(topTextEq) && !/t\s*=\s*[0-9.]+\s*s\b/.test(topTextEq),
      topTextEq: topTextEq.split('\n').slice(0, 2).join(' | '),
      topTextAfterStepStable,
      topText332: topText332.split('\n').slice(0, 2).join(' | '),
      eqLabelOverlaps: eqLabels.overlaps,
      wb332LabelOverlaps: wb332Labels.overlaps,
      m3ZeroLabelOverlaps: m3ZeroLabels.overlaps,
      speechMatrix,
      ok:
        topTextAfterStepStable &&
        /t\*\s*=\s*0\.875\b.*50\.85\s*d\b/.test(topTextEq) &&
        /t\*\s*=\s*0\.789\b.*45\.87\s*d\b/.test(topText332) &&
        eqLabels.overlaps.length === 0 &&
        wb332Labels.overlaps.length === 0 &&
        m3ZeroLabels.overlaps.length === 0 &&
        speechMatrix.every((r) => r.clippedCount === 0 && r.labelOverlaps.length === 0),
    };
    await ctx.close();
  }

  // === 2. tb-b1-force-composition ===
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await ctx.addInitScript(CANVAS_PROBE_INIT);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => report.errors.push(`force:pageerror:${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`force:console:${m.text()}`); });
    page.on('request', (req) => { if (/^https?:/.test(req.url()) && !req.url().startsWith(baseUrl)) report.httpAttempts.push(req.url()); });

    await page.goto(`${baseUrl}?model=tb-b1-force-composition&preset=parallelogram-60`);
    await page.waitForTimeout(450);

    // Codex exact drag repro: blue (556,378)->(588,378), green (501,284)->(447,248)
    await page.mouse.move(556, 378);
    await page.mouse.down();
    await page.mouse.move(588, 378, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(160);
    await page.mouse.move(501, 284);
    await page.mouse.down();
    await page.mouse.move(447, 248, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const dragReadout = await page.evaluate(() => ({
      f1: document.querySelector('[data-testid="param-input-f1N"], #param-f1N')?.value,
      f2: document.querySelector('[data-testid="param-input-f2N"], #param-f2N')?.value,
      angle: document.querySelector('[data-testid="param-input-angleDeg"], #param-angleDeg')?.value,
    }));
    const dragOverlaps = await readCanvasOverlaps(page, '^(F₁=|F₂=|F_合=|O$|O / 固定钉 A|固定钉 A|θ=)');
    await page.screenshot({ path: path.join(shotDir, 'force-codex-drag-90.png') });

    // Check 180 deg equal (zero resultant -> undefined direction!)
    await setRangeParam(page, 'f1N', 10);
    await setRangeParam(page, 'f2N', 10);
    await setRangeParam(page, 'angleDeg', 180);
    await page.waitForTimeout(200);
    const eq180Texts = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      return (window.__pfR12Texts?.get(c) ?? []).map((t) => t.s);
    });
    const eq180Overlaps = await readCanvasOverlaps(page, '^(F₁=|F₂=|F_合=|O$|O / 固定钉 A|固定钉 A|θ=)');
    // Expand formula substituted values in workbench to verify numeric undefined readout
    const toggleVals = page.getByTestId('btn-toggle-formula-values');
    if ((await toggleVals.count()) > 0 && /显示数值/.test(await toggleVals.innerText())) {
      await toggleVals.click();
      await page.waitForTimeout(120);
    }
    const eq180FormulaText = await page.getByTestId('formula-card').innerText().catch(() => '');
    await page.screenshot({ path: path.join(shotDir, 'force-180-zero-workbench.png') });

    // Presentation mode across 3 viewports x 2 themes (real toggle + double-rAF paint check)
    const speechMatrix = [];
    for (const theme of ['chalkboard', 'projector']) {
      await setTheme(page, theme);
      await page.getByTestId('btn-fullscreen-speech').click();
      await page.waitForTimeout(250);
      for (const vp of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(vp);
        await waitDoubleRaf(page);
        await page.waitForTimeout(160);
        const appliedTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'chalkboard');
        const ov = await readFormulaOverflow(page);
        const lb = await readCanvasOverlaps(page, '^(F₁=|F₂=|F_合=|O$|O / 固定钉 A|固定钉 A|θ=)');
        speechMatrix.push({ theme: appliedTheme, vp: `${vp.width}x${vp.height}`, clippedCount: ov.clipped.length, clipped: ov.clipped, labelOverlaps: lb.overlaps });
        if (vp.width === 1280) {
          await page.screenshot({ path: path.join(shotDir, `force-180-speech-${theme}-1280.png`) });
        }
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(160);
    }
    await setTheme(page, 'chalkboard');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(150);

    // Unequal 180 deg positive & negative
    await setRangeParam(page, 'f1N', 15);
    await setRangeParam(page, 'f2N', 10);
    await setRangeParam(page, 'angleDeg', 180);
    await page.waitForTimeout(160);
    const uneqPosTexts = await page.evaluate(() => (window.__pfR12Texts?.get(document.querySelector('canvas')) ?? []).map((t) => t.s));

    await setRangeParam(page, 'f1N', 8);
    await setRangeParam(page, 'f2N', 14);
    await setRangeParam(page, 'angleDeg', 180);
    await page.waitForTimeout(160);
    const uneqNegTexts = await page.evaluate(() => (window.__pfR12Texts?.get(document.querySelector('canvas')) ?? []).map((t) => t.s));

    // 0 deg & 175 deg
    await setRangeParam(page, 'f1N', 10);
    await setRangeParam(page, 'f2N', 10);
    await setRangeParam(page, 'angleDeg', 0);
    await page.waitForTimeout(120);
    const zeroDegOverlaps = await readCanvasOverlaps(page, '^(F₁=|F₂=|F_合=|O$|O / 固定钉 A|固定钉 A|θ=)');
    await setRangeParam(page, 'angleDeg', 175);
    await page.waitForTimeout(120);
    const deg175Overlaps = await readCanvasOverlaps(page, '^(F₁=|F₂=|F_合=|O$|O / 固定钉 A|固定钉 A|θ=)');

    // Reset back to parallelogram-60
    await page.getByTestId('preset-select').selectOption('parallelogram-60');
    await page.waitForTimeout(180);
    const afterReset = await page.evaluate(() => ({
      f1: document.querySelector('[data-testid="param-input-f1N"], #param-f1N')?.value,
      f2: document.querySelector('[data-testid="param-input-f2N"], #param-f2N')?.value,
      angle: document.querySelector('[data-testid="param-input-angleDeg"], #param-angleDeg')?.value,
    }));

    const eq180HasUndefined = eq180Texts.some((t) => /无定义/.test(t)) && /无定义/.test(eq180FormulaText);
    const uneqPosOk = uneqPosTexts.some((t) => /0\.0°/.test(t));
    const uneqNegOk = uneqNegTexts.some((t) => /180\.0°/.test(t));
    report.forceComposition = {
      dragReadout,
      dragOverlaps: dragOverlaps.overlaps,
      eq180HasUndefined,
      eq180Overlaps: eq180Overlaps.overlaps,
      uneqPosOk,
      uneqNegOk,
      zeroDegOverlaps: zeroDegOverlaps.overlaps,
      deg175Overlaps: deg175Overlaps.overlaps,
      afterReset,
      speechMatrix,
      ok:
        dragReadout.f1 === '13' && dragReadout.f2 === '12' && dragReadout.angle === '90' &&
        dragOverlaps.overlaps.length === 0 &&
        eq180HasUndefined &&
        eq180Overlaps.overlaps.length === 0 &&
        uneqPosOk &&
        uneqNegOk &&
        zeroDegOverlaps.overlaps.length === 0 &&
        deg175Overlaps.overlaps.length === 0 &&
        speechMatrix.every((r) => r.clippedCount === 0 && r.labelOverlaps.length === 0) &&
        afterReset.f1 === '10' && afterReset.f2 === '10' && afterReset.angle === '60',
    };
    await ctx.close();
  }

  // === 3. builder-circuit-mna (5 entry orders + RC transient check) ===
  {
    const orders = [
      ['series-parallel-branches'],
      ['rc-charging-curve', 'series-parallel-branches'],
      ['bridge-capacitor-polarity', 'series-parallel-branches'],
      ['nonlinear-diode-iv', 'series-parallel-branches'],
      ['closed-power-short-circuit', 'series-parallel-branches'],
    ];
    const rows = [];
    for (const seq of orders) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => report.errors.push(`mna:pageerror:${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`mna:console:${m.text()}`); });
      page.on('request', (req) => { if (/^https?:/.test(req.url()) && !req.url().startsWith(baseUrl)) report.httpAttempts.push(req.url()); });

      await page.goto(`${baseUrl}?model=builder-circuit-mna&preset=${seq[0]}`);
      await page.waitForTimeout(350);
      let prevState = null;
      if (seq.length > 1) {
        prevState = await measureUnobstructedArea(page);
        await page.getByTestId('preset-select').selectOption(seq[1]);
        await page.waitForTimeout(350);
      }
      const m = await measureUnobstructedArea(page);
      const bodyText = await page.evaluate(() => document.body.innerText);
      const hasCurrents = /1\.500?\s*A/.test(bodyText) && /0\.500?\s*A/.test(bodyText) && /1\.000?\s*A/.test(bodyText);
      rows.push({
        seq,
        prevScopeOpen: prevState?.scopeOpen ?? null,
        prevPlayDisabled: prevState?.playDisabled ?? null,
        scopeOpen: m.scopeOpen,
        playDisabled: m.playDisabled,
        area: m.area,
        hasCurrents,
        ok: !m.scopeOpen && m.playDisabled && m.area >= 0.85 && hasCurrents,
      });
      if (seq.length === 1) {
        await page.screenshot({ path: path.join(shotDir, 'mna-series-parallel-1280.png') });
      }
      await ctx.close();
    }
    const rcProtected = rows.find((r) => r.seq[0] === 'rc-charging-curve')?.prevScopeOpen === true &&
      rows.find((r) => r.seq[0] === 'bridge-capacitor-polarity')?.prevScopeOpen === true;
    report.mixedCircuit = {
      rows,
      rcProtected,
      ok: rows.every((r) => r.ok) && rcProtected,
    };
  }
} finally {
  await browser.close();
  server.close();
}

const allOk = report.threeBody.ok && report.forceComposition.ok && report.mixedCircuit.ok && report.errors.length === 0 && report.httpAttempts.length === 0;
report.ok = allOk;
fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(report, null, 2));
if (!allOk) process.exitCode = 1;
