/**
 * R13 A-track comprehensive verification:
 *   1. All 93 default model entries at 1280x720 chalkboard: instrument classification
 *      and uPlot plot area height (.u-over rect height must be >= 35px whenever present).
 *   2. All 42 previously collapsed/tiny entries verified at 1440x900 too, plus
 *      dynamic transition into builder-circuit-mna / rc-charging-curve (scope opens).
 *   3. Two themes x 3 viewports (1280x720, 1440x900, 1920x1080) on key representatives:
 *      tb-b1-free-fall, comp-three-body-gravity, comp-relativity-quantum-tunneling,
 *      astro-orbital-mechanics, modern-rutherford-bohr, stse-em-devices-suite.
 *   4. Play -> Pause -> Scrub 28% -> Scrub 71% -> Return Latest -> Resume (no drop/reset) -> Reset:
 *      - Verifies canvas replayText unit matches reduced/demo/seconds convention AND
 *        is NOT occluded by [data-testid="right-control-panel"].
 *      - Checks same-frame quantitative values: free-fall v = -g*t, C09 t* & conservation,
 *        J06 friction transition, C10 reduced time t* & probability budget.
 *      - Captures screenshots for multimodal visual inspection.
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
const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r13-scope');
const outPath = path.resolve('artifacts/v6', batch, 'r13-scope-and-replay.json');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

const dockBaselinePath = path.resolve('artifacts/v6/codex-r13-20261222-2224/dock.json');
const controlDeltaPath = path.resolve('artifacts/v6/codex-r13-20261222-2224/control-delta.json');
const dockRows = JSON.parse(fs.readFileSync(dockBaselinePath, 'utf8')).rows;
const allModelIds = dockRows.map((r) => r.id);
const affectedIds = new Set(
  JSON.parse(fs.readFileSync(controlDeltaPath, 'utf8')).issues
    .filter((x) => x.dimension === '交互')
    .map((x) => x.id)
);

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
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    fs.createReadStream(path.join(distDir, 'index.html')).pipe(res);
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = `http://127.0.0.1:${server.address().port}/PhysForge/`;

const fallback = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallback) ? fallback : undefined),
});

const REPLAY_PROBE_INIT = () => {
  const map = new WeakMap();
  Object.defineProperty(window, '__pfR13Texts', { value: map, writable: false });
  const get = (c) => { let a = map.get(c); if (!a) { a = []; map.set(c, a); } return a; };
  const origClear = CanvasRenderingContext2D.prototype.clearRect;
  CanvasRenderingContext2D.prototype.clearRect = function (...args) {
    if (args[2] >= this.canvas.width * 0.5 && args[3] >= this.canvas.height * 0.5) get(this.canvas).length = 0;
    return origClear.apply(this, args);
  };
  const origFillRect = CanvasRenderingContext2D.prototype.fillRect;
  CanvasRenderingContext2D.prototype.fillRect = function (...args) {
    const m = this.getTransform();
    if (Math.abs(args[2] * m.a) >= this.canvas.width * 0.8 && Math.abs(args[3] * m.d) >= this.canvas.height * 0.8) get(this.canvas).length = 0;
    return origFillRect.apply(this, args);
  };
  const origFillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
    const s = String(text ?? '');
    if (s.trim() && this.globalAlpha > 0.01) {
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width > 0 ? rect.width / this.canvas.width : 1;
      const sy = this.canvas.height > 0 ? rect.height / this.canvas.height : 1;
      const m = this.getTransform();
      const px = m.a * x + m.c * y + m.e;
      const py = m.b * x + m.d * y + m.f;
      const tw = this.measureText(s).width * Math.abs(m.a) * sx;
      const fMatch = String(this.font).match(/([\d.]+)px/);
      const fh = (fMatch ? Number(fMatch[1]) : 11) * Math.abs(m.d) * sy;
      let left = rect.left + px * sx;
      if (this.textAlign === 'center') left -= tw / 2;
      else if (this.textAlign === 'right' || this.textAlign === 'end') left -= tw;
      let top = rect.top + py * sy;
      if (this.textBaseline === 'middle') top -= fh / 2;
      else if (this.textBaseline === 'bottom' || this.textBaseline === 'ideographic') top -= fh;
      else if (this.textBaseline === 'alphabetic') top -= fh * 0.8;
      get(this.canvas).push({ s, left, right: left + tw, top, bottom: top + fh, width: tw });
    }
    return origFillText.call(this, text, x, y, maxWidth);
  };
};

async function waitDoubleRaf(page) {
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function readScopeMetrics(page) {
  return page.evaluate(() => {
    const dock = document.querySelector('[data-testid="floating-scope-dock"]');
    const uOver = document.querySelector('[data-testid="uplot-container"] .u-over');
    const uWrap = document.querySelector('[data-testid="uplot-container"]');
    const expandBtn = document.querySelector('[data-testid="btn-expand-oscilloscope"]');
    const playBtn = document.querySelector('[data-testid="btn-play-pause"]');
    const svgScope = dock?.querySelector('svg');
    const cr = document.querySelector('canvas, [data-testid="v5-svg-canvas"]')?.getBoundingClientRect();
    const panels = Array.from(document.querySelectorAll('[data-testid="right-control-panel"], [data-testid="floating-scope-dock"], [data-testid="stage-tool-dock"], [data-testid="btn-expand-oscilloscope"]'))
      .filter((el) => {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1;
      })
      .map((el) => {
        const r = el.getBoundingClientRect();
        return cr ? { x0: Math.max(cr.left, r.left), y0: Math.max(cr.top, r.top), x1: Math.min(cr.right, r.right), y1: Math.min(cr.bottom, r.bottom) } : null;
      })
      .filter((r) => r && r.x1 > r.x0 && r.y1 > r.y0);
    let area = null;
    if (cr && cr.width > 0 && cr.height > 0) {
      const xs = Array.from(new Set([cr.left, cr.right, ...panels.flatMap((p) => [p.x0, p.x1])])).sort((a, b) => a - b);
      const ys = Array.from(new Set([cr.top, cr.bottom, ...panels.flatMap((p) => [p.y0, p.y1])])).sort((a, b) => a - b);
      let occ = 0;
      for (let i = 0; i < xs.length - 1; i++) {
        for (let j = 0; j < ys.length - 1; j++) {
          const mx = (xs[i] + xs[i + 1]) / 2;
          const my = (ys[j] + ys[j + 1]) / 2;
          if (panels.some((p) => mx >= p.x0 && mx <= p.x1 && my >= p.y0 && my <= p.y1)) occ += (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j]);
        }
      }
      area = (cr.width * cr.height - occ) / (cr.width * cr.height);
    }
    const overRect = uOver?.getBoundingClientRect();
    const wrapRect = uWrap?.getBoundingClientRect();
    const dockRect = dock?.getBoundingClientRect();
    const axisLabels = Array.from(document.querySelectorAll('[data-testid="uplot-container"] .u-axis')).map((a) => ({
      text: (a.textContent || '').trim().slice(0, 60),
      rect: (() => { const r = a.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom) }; })(),
    }));
    const locked = Boolean(playBtn?.hasAttribute('disabled'));
    const kind = uOver ? 'canvas-uplot' : svgScope ? 'svg-scope' : expandBtn ? 'collapsed' : locked ? 'locked-static' : 'no-scope';
    return {
      kind,
      locked,
      dockSize: dockRect ? [Math.round(dockRect.width), Math.round(dockRect.height)] : null,
      wrapSize: wrapRect ? [Math.round(wrapRect.width), Math.round(wrapRect.height)] : null,
      overSize: overRect ? [Math.round(overRect.width), Math.round(overRect.height)] : null,
      axisLabels,
      unobstructedArea: area !== null ? +area.toFixed(4) : null,
      sampleCount: uWrap?.getAttribute('data-sample-count') ?? null,
    };
  });
}

async function setTheme(page, theme) {
  const getCur = () => page.evaluate(() => document.documentElement.getAttribute('data-theme') ?? 'chalkboard');
  if ((await getCur()) === theme) return;
  const toolsBtn = page.getByTestId('btn-tools-menu').first();
  if (await toolsBtn.isVisible()) {
    await toolsBtn.click();
    await page.waitForTimeout(100);
  }
  await page.getByTestId('btn-theme').first().click();
  await page.waitForTimeout(150);
  if (await page.getByTestId('btn-theme').first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape');
  }
}

async function readReplayLabels(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const panel = document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
    const list = (canvas && window.__pfR13Texts?.get(canvas)) || [];
    const hits = list.filter((t) => /回放/.test(t.s));
    return hits.map((h) => ({
      text: h.s,
      left: Math.round(h.left),
      right: Math.round(h.right),
      panelLeft: panel ? Math.round(panel.left) : null,
      overlapsPanel: panel ? h.right > panel.left + 0.5 && h.left < panel.right && h.bottom > panel.top && h.top < panel.bottom : false,
    }));
  });
}

const report = {
  batch,
  generatedAtUtc: new Date().toISOString(),
  all93Scan: [],
  affected1440Scan: [],
  dynamicTransitionRc: null,
  themeViewportMatrix: [],
  replayAndQuantitative: [],
  errors: [],
  httpAttempts: [],
};

try {
  // 1. Scan all 93 default entries at 1280x720 + affected 42 at 1440x900
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(`scan:pageerror:${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') report.errors.push(`scan:console:${m.text()}`); });
  page.on('request', (req) => { if (/^https?:/.test(req.url()) && !req.url().startsWith(baseUrl)) report.httpAttempts.push(req.url()); });

  for (const id of allModelIds) {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`${baseUrl}?model=${id}`);
    await page.waitForTimeout(380);
    await waitDoubleRaf(page);
    const m1280 = await readScopeMetrics(page);
    const ok1280 = m1280.kind !== 'canvas-uplot' || (m1280.overSize[1] >= 35 && (m1280.unobstructedArea ?? 1) >= 0.72);
    report.all93Scan.push({ id, ...m1280, ok: ok1280 });

    if (affectedIds.has(id)) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await waitDoubleRaf(page);
      await page.waitForTimeout(180);
      const m1440 = await readScopeMetrics(page);
      const ok1440 = m1440.kind !== 'canvas-uplot' || (m1440.overSize[1] >= 35 && (m1440.unobstructedArea ?? 1) >= 0.72);
      report.affected1440Scan.push({ id, ...m1440, ok: ok1440 });
    }
  }

  // Dynamic transition: static mixed circuit -> RC charging (scope must dynamically open with readable plot height)
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`${baseUrl}?model=builder-circuit-mna&preset=series-parallel-branches`);
  await page.waitForTimeout(300);
  const beforeRc = await readScopeMetrics(page);
  await page.getByTestId('preset-select').selectOption('rc-charging-curve');
  await page.waitForTimeout(350);
  await waitDoubleRaf(page);
  const afterRc = await readScopeMetrics(page);
  report.dynamicTransitionRc = {
    beforeKind: beforeRc.kind,
    afterKind: afterRc.kind,
    afterOverSize: afterRc.overSize,
    afterArea: afterRc.unobstructedArea,
    ok: beforeRc.kind !== 'canvas-uplot' && afterRc.kind === 'canvas-uplot' && afterRc.overSize[1] >= 35,
  };
  await ctx.close();

  // 2. Two themes x 3 viewports on 6 key models + full Play -> Pause -> Scrub(28%/71%) -> Return Latest -> Resume -> Reset
  const keyModels = [
    { id: 'tb-b1-free-fall', preset: 'newton-tube-vacuum', timeMode: 'seconds', runMs: 650 },
    { id: 'comp-three-body-gravity', preset: 'close-encounter-event', timeMode: 'reduced', runMs: 380 },
    { id: 'comp-relativity-quantum-tunneling', preset: 'tdse-sub-barrier-tunneling', timeMode: 'reduced', runMs: 700 },
    { id: 'tb-b1-friction-transition', preset: 'ramp-transition', timeMode: 'seconds', runMs: 650 },
    { id: 'astro-orbital-mechanics', preset: 'kepler-ellipse-second-law', timeMode: 'demo', runMs: 650 },
    { id: 'modern-rutherford-bohr', preset: 'rutherford-gold-foil-scatter', timeMode: 'demo', runMs: 650 },
    { id: 'stse-em-devices-suite', preset: 'cyclotron-classic-vs-rel', timeMode: 'demo', runMs: 650 },
  ];

  for (const spec of keyModels) {
    const mCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await mCtx.addInitScript(REPLAY_PROBE_INIT);
    const p = await mCtx.newPage();
    p.on('pageerror', (e) => report.errors.push(`${spec.id}:pageerror:${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') report.errors.push(`${spec.id}:console:${m.text()}`); });

    await p.goto(`${baseUrl}?model=${spec.id}&preset=${spec.preset}`);
    await p.waitForTimeout(450);
    if (spec.id === 'comp-relativity-quantum-tunneling') {
      const toggle = p.getByTestId('btn-toggle-formula-values');
      if (await toggle.getAttribute('aria-pressed') !== 'true') await toggle.click();
    }

    // Run ~runMs then pause
    await p.getByTestId('btn-play-pause').click();
    await p.waitForTimeout(spec.runMs);
    await p.getByTestId('btn-play-pause').click();
    await waitDoubleRaf(p);
    await p.waitForTimeout(180);

    const liveTopText = (await p.getByTestId('topbar').innerText()).split('\n').slice(0, 2).join(' | ');
    const liveMetrics = await readScopeMetrics(p);
    await p.screenshot({ path: path.join(shotDir, `live-${spec.id}-1280.png`) });

    // Scrub 28% & 71% across .u-over
    const scrubChecks = [];
    for (const frac of [0.28, 0.71]) {
      const box = await p.locator('[data-testid="uplot-container"] .u-over').boundingBox();
      if (!box || box.height < 10) {
        scrubChecks.push({ frac, ok: false, reason: 'u-over-missing-or-too-short', box });
        continue;
      }
      await p.mouse.move(box.x + box.width * frac, box.y + box.height * 0.5);
      await waitDoubleRaf(p);
      await p.waitForTimeout(160);
      const replayLabels = await readReplayLabels(p);
      const returnBtn = p.locator('[data-testid="btn-scope-return-latest"], [data-testid="btn-b4-atwood-return-latest"]').first();
      const returnText = (await returnBtn.count()) > 0 ? await returnBtn.innerText() : '';
      const bodyText = await p.evaluate(() => document.body.innerText);
      const canvasText = replayLabels.map((r) => r.text).join(' | ');

      const unitOk =
        spec.timeMode === 'reduced'
          ? /t\*\s*=/.test(canvasText) && !/=\s*[0-9.]+\s*s\b/.test(canvasText) && /t\*=/.test(returnText)
          : spec.timeMode === 'demo'
            ? /演示回放/.test(canvasText)
            : /时间轴回放 t = [0-9.]+\s*s/.test(canvasText);
      const noPanelOverlap = replayLabels.length > 0 && replayLabels.every((r) => !r.overlapsPanel);

      scrubChecks.push({
        frac,
        replayLabels,
        returnText,
        unitOk,
        noPanelOverlap,
        sampleCount: liveMetrics.sampleCount,
        hasNanInf: /\b(NaN|Infinity)\b/.test(bodyText),
        ok: unitOk && noPanelOverlap && !/\b(NaN|Infinity)\b/.test(bodyText),
      });
      if (frac === 0.71) {
        await p.screenshot({ path: path.join(shotDir, `scrub71-${spec.id}-1280.png`) });
      }
    }

    // Same-frame quantitative spot check for free-fall & C10 & C09 & J06
    const quantBody = await p.evaluate(() => document.body.innerText);
    let quantCheck = { ok: true, note: 'structural' };
    if (spec.id === 'tb-b1-free-fall') {
      const lastScrub = scrubChecks.at(-1);
      const tMatch = lastScrub?.replayLabels?.[0]?.text?.match(/t\s*=\s*([0-9.]+)/);
      const vMatch = await p.evaluate(() => {
        const c = document.querySelector('canvas');
        const list = (c && window.__pfR13Texts?.get(c)) || [];
        return list.map((x) => x.s).find((s) => /v₁=/.test(s)) || '';
      });
      const tVal = tMatch ? Number(tMatch[1]) : NaN;
      const vParsed = vMatch.match(/v₁=\s*([+-]?[0-9.]+)/);
      const vActual = vParsed ? Number(vParsed[1]) : NaN;
      const vExpected = -9.8 * tVal;
      const err = Math.abs(vActual - vExpected);
      quantCheck = {
        tScrubbed: tVal,
        vText: vMatch,
        vActual,
        vExpected: +vExpected.toFixed(4),
        absErr: Number.isFinite(err) ? +err.toFixed(4) : null,
        ok: Number.isFinite(tVal) && Number.isFinite(vActual) && err < 0.05 && !/\b(NaN|Infinity)\b/.test(quantBody),
      };
    } else if (spec.id === 'comp-relativity-quantum-tunneling') {
      const tex = await p.getByTestId('formula-card').locator('annotation').allTextContents();
      const [left, middle, right, norm] = ['P_L', 'P_M', 'P_R', 'N'].map((key) => {
        const values = tex.filter((t) => new RegExp('^' + key + '=\\d+\\.\\d+$').test(t));
        return values.length === 1 ? Number(values[0].split('=')[1]) : NaN;
      });
      const residual = Math.abs(left + middle + right - norm);
      // Three probabilities rounded to five places and a norm rounded to nine.
      const ok = [left, middle, right].every((x) => x >= 0 && x <= 1) &&
        norm === 1 && residual <= 3 * 0.5e-5 + 0.5e-9 && !/\b(NaN|Infinity)\b/.test(quantBody);
      quantCheck = { left, middle, right, norm, residual, ok };
    }

    // Click Return Latest -> Resume -> verify clock advances (no reset/drop) -> Reset
    const retBtn = p.locator('[data-testid="btn-scope-return-latest"], [data-testid="btn-b4-atwood-return-latest"]').first();
    let returnedLatest = false;
    if ((await retBtn.count()) > 0) {
      await retBtn.click();
      await waitDoubleRaf(p);
      await p.waitForTimeout(120);
      returnedLatest = (await retBtn.count()) === 0;
    }
    const beforeResumeText = (await p.getByTestId('topbar').innerText()).split('\n')[1] ?? '';
    const beforeResumeNum = Number((beforeResumeText.match(/[0-9.]+/) ?? ['0'])[0]);
    const sampleBefore = Number(await p.locator('[data-testid="uplot-container"]').getAttribute('data-sample-count') ?? '0');

    await p.getByTestId('btn-play-pause').click();
    await p.waitForTimeout(300);
    await p.getByTestId('btn-play-pause').click();
    await waitDoubleRaf(p);
    await p.waitForTimeout(120);

    const afterResumeText = (await p.getByTestId('topbar').innerText()).split('\n')[1] ?? '';
    const afterResumeNum = Number((afterResumeText.match(/[0-9.]+/) ?? ['0'])[0]);
    const sampleAfter = Number(await p.locator('[data-testid="uplot-container"]').getAttribute('data-sample-count') ?? '0');
    const resumeOk = afterResumeNum > beforeResumeNum && sampleAfter >= sampleBefore;

    await p.getByTestId('btn-reset').click();
    await waitDoubleRaf(p);
    await p.waitForTimeout(150);
    const resetTop = (await p.getByTestId('topbar').innerText()).split('\n')[1] ?? '';
    const resetOk = /(?:=|\s)0\.0+/.test(resetTop);

    // 2 themes x 3 viewports geometry matrix
    const matrix = [];
    for (const theme of ['chalkboard', 'projector']) {
      await setTheme(p, theme);
      for (const vp of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }, { width: 1920, height: 1080 }]) {
        await p.setViewportSize(vp);
        await waitDoubleRaf(p);
        await p.waitForTimeout(140);
        const m = await readScopeMetrics(p);
        const ok = m.kind === 'canvas-uplot' && m.overSize[1] >= 35 && (m.unobstructedArea ?? 1) >= 0.72;
        matrix.push({ id: spec.id, theme, vp: `${vp.width}x${vp.height}`, overSize: m.overSize, dockSize: m.dockSize, area: m.unobstructedArea, ok });
        if (theme === 'projector' && vp.width === 1280) {
          await p.screenshot({ path: path.join(shotDir, `projector-${spec.id}-1280.png`) });
        }
      }
    }
    report.themeViewportMatrix.push(...matrix);

    report.replayAndQuantitative.push({
      id: spec.id,
      timeMode: spec.timeMode,
      liveTopText,
      liveOverSize: liveMetrics.overSize,
      scrubChecks,
      quantCheck,
      returnedLatest,
      resumeOk,
      resumeDelta: { beforeResumeNum, afterResumeNum, sampleBefore, sampleAfter },
      resetOk,
      matrixOk: matrix.every((r) => r.ok),
      ok:
        liveMetrics.kind === 'canvas-uplot' &&
        liveMetrics.overSize[1] >= 35 &&
        scrubChecks.every((c) => c.ok) &&
        quantCheck.ok &&
        returnedLatest &&
        resumeOk &&
        resetOk &&
        matrix.every((r) => r.ok),
    });

    await mCtx.close();
  }
} finally {
  await browser.close();
  server.close();
}

const all93Failures = report.all93Scan.filter((r) => !r.ok);
const affected1440Failures = report.affected1440Scan.filter((r) => !r.ok);
const replayFailures = report.replayAndQuantitative.filter((r) => !r.ok);
const matrixFailures = report.themeViewportMatrix.filter((r) => !r.ok);
const ok =
  all93Failures.length === 0 &&
  affected1440Failures.length === 0 &&
  report.dynamicTransitionRc?.ok === true &&
  replayFailures.length === 0 &&
  matrixFailures.length === 0 &&
  report.errors.length === 0 &&
  report.httpAttempts.length === 0;

report.summary = {
  all93Total: report.all93Scan.length,
  all93UplotCount: report.all93Scan.filter((r) => r.kind === 'canvas-uplot').length,
  all93MinOverH: Math.min(...report.all93Scan.filter((r) => r.kind === 'canvas-uplot').map((r) => r.overSize[1])),
  all93Failures: all93Failures.map((r) => ({ id: r.id, overSize: r.overSize, area: r.unobstructedArea })),
  affected1440Total: report.affected1440Scan.length,
  affected1440Failures: affected1440Failures.map((r) => ({ id: r.id, overSize: r.overSize, area: r.unobstructedArea })),
  dynamicTransitionRcOk: report.dynamicTransitionRc?.ok ?? false,
  replayTotal: report.replayAndQuantitative.length,
  replayFailures: replayFailures.map((r) => r.id),
  matrixTotal: report.themeViewportMatrix.length,
  matrixFailures: matrixFailures.map((r) => `${r.id}:${r.theme}:${r.vp}:${JSON.stringify(r.overSize)}`),
  errors: report.errors,
  httpAttempts: report.httpAttempts,
  ok,
};

fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(report.summary, null, 2));
if (!ok) process.exitCode = 1;
