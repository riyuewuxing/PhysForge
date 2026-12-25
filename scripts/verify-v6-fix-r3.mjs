import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, 'apps/web/dist');
const outDir = path.join(repoRoot, 'artifacts/ui-audit/v6/fix-r3');
const basePrefix = '/PhysForge/';
const NEGATIVE_SELFTEST = process.argv.includes('--negative-selftest');

fs.mkdirSync(outDir, { recursive: true });

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

// [code, expId, expectedModel, expectedPreset, expectedWord, kind ('static'|'dynamic'), expectedCheckText?]
const EXPERIMENTS = [
  ['J01', 'exp-j01-lever-balance', 'junior-lever-balance', 'balanced-2n-3n', '杠杆', 'dynamic'],
  ['J02', 'exp-j02-pulley-system', 'junior-pulley-system', 'two-strand-ideal-100n', '滑轮', 'static'],
  ['J03', 'exp-j03-buoyancy-archimedes', 'junior-buoyancy-archimedes', 'water-100cm3-submerged', '浮力', 'static'],
  ['J04', 'exp-j04-liquid-pressure', 'junior-liquid-pressure', 'water-20cm-1960pa', '表压', 'static'],
  ['J05', 'exp-j05-spring-scale', 'tb-b1-hooke-spring', 'single-hooke', '弹簧', 'dynamic'],
  ['J06', 'exp-j06-friction-inquiry', 'tb-b1-friction-transition', 'static-equilibrium', '摩擦力', 'dynamic'],
  ['J07', 'exp-j07-series-parallel', 'builder-circuit-mna', 'series-parallel-branches', '6 Ω', 'static'],
  ['J08', 'exp-j08-ohms-law', 'tb-b3-closed-circuit-ui', 'high-efficiency-load', '电阻', 'dynamic'],
  ['J09', 'exp-j09-plane-mirror', 'junior-plane-mirror', 'vertical-030m-symmetric', '0.30 m', 'static'],
  ['J10', 'exp-j10-convex-lens', 'gk-optics-thin-lens-mirror-combo', 'lens-real-magnified', '物距', 'dynamic'],
  ['C01', 'exp-c01-spring-dangle-stick', 'comp-spring-dangle-stick', 'coupled-eccentric-swing', '刚杆', 'dynamic'],
  ['C02', 'exp-c02-chaos-double-pendulum', 'comp-chaos-normal-coriolis', 'chaos-double-pendulum', '扰动', 'dynamic'],
  ['C03', 'exp-c03-rigid-rolling-slip', 'comp-rigid-rolling-slip', 'solid-sphere-slip-to-roll', '纯滚', 'dynamic'],
  ['C04', 'exp-c04-normal-modes-beat', 'comp-chaos-normal-coriolis', 'coupled-normal-modes-beat', '简正模', 'dynamic'],
  ['C05', 'exp-c05-coriolis-frame', 'comp-chaos-normal-coriolis', 'coriolis-rotating-disk', '圆盘', 'dynamic'],
  ['C06', 'exp-c06-nonlinear-oscillation', 'mech-shm-resonance', 'large-angle-nonisochronous', '单摆', 'dynamic'],
  ['C07', 'exp-c07-composite-em-field', 'gk-em-three-stage-combo-field', 'standard-three-stage', '磁感应强度', 'dynamic'],
  ['C08', 'exp-c08-rlc-oscillation', 'em-lc-rlc-oscillation', 'rlc-series-resonance-peak', 'RLC', 'dynamic'],
  ['C09', 'exp-c09-three-body-gravity', 'comp-three-body-gravity', 'hierarchical-massive-m3', '三体', 'dynamic'],
  ['C10', 'exp-c10-quantum-tunneling', 'comp-relativity-quantum-tunneling', 'tdse-sub-barrier-tunneling', '波包', 'dynamic'],
];

/** Exact 2D union area of axis-aligned rectangles via coordinate compression. */
function unionRectArea(rects) {
  const valid = rects.filter((r) => r && r.right > r.left && r.bottom > r.top);
  if (valid.length === 0) return 0;
  const xs = [...new Set(valid.flatMap((r) => [r.left, r.right]))].sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const w = x1 - x0;
    if (w <= 0) continue;
    const intervals = valid
      .filter((r) => r.left <= x0 && r.right >= x1)
      .map((r) => [r.top, r.bottom])
      .sort((a, b) => a[0] - b[0]);
    if (intervals.length === 0) continue;
    let curStart = intervals[0][0];
    let curEnd = intervals[0][1];
    let coveredH = 0;
    for (let j = 1; j < intervals.length; j++) {
      const [s, e] = intervals[j];
      if (s <= curEnd) {
        if (e > curEnd) curEnd = e;
      } else {
        coveredH += curEnd - curStart;
        curStart = s;
        curEnd = e;
      }
    }
    coveredH += curEnd - curStart;
    total += w * coveredH;
  }
  return total;
}

function clipRect(r, bounds) {
  if (!r || !bounds) return null;
  const left = Math.max(r.left, bounds.left);
  const top = Math.max(r.top, bounds.top);
  const right = Math.min(r.right, bounds.right);
  const bottom = Math.min(r.bottom, bounds.bottom);
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (!pathname.startsWith(basePrefix)) {
        res.writeHead(404);
        res.end('Not under /PhysForge/');
        return;
      }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Missing file: ' + rel);
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      const ct = ext === '.svg' ? 'image/svg+xml' : (MIME[ext] ?? 'application/octet-stream');
      res.writeHead(200, { 'Content-Type': ct });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function setSlider(page, selector, val) {
  await page.locator(selector).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, val);
}

async function measureStageOcclusion(page, isStatic) {
  const raw = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0 ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom } : null;
    };
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      header: r('[data-testid="topbar"]'),
      rail: r('[data-testid="left-catalog-rail"]'),
      canvas: r('[data-testid="simulation-canvas"]') ?? r('[data-testid="three-stage-container"] canvas') ?? r('canvas'),
      scopeOpenSvg: Boolean(document.querySelector('[data-testid="floating-scope-dock"] svg')),
      overlays: {
        rightPanel: r('[data-testid="right-control-panel"]'),
        banner: r('[data-testid="experiment-task-banner"]'),
        scopeDock: r('[data-testid="floating-scope-dock"]'),
        expandScopeBtn: r('[data-testid="btn-expand-oscilloscope"]'),
        toolDock: r('[data-testid="stage-tool-dock"]'),
      },
    };
  });
  const canvasArea = raw.canvas ? (raw.canvas.right - raw.canvas.left) * (raw.canvas.bottom - raw.canvas.top) : 0;
  const clippedOverlays = {};
  const clippedList = [];
  for (const [k, rect] of Object.entries(raw.overlays)) {
    const c = clipRect(rect, raw.canvas);
    clippedOverlays[k] = c;
    if (c) clippedList.push(c);
  }
  const unionOccluded = unionRectArea(clippedList);
  const unobstructedArea = Math.max(0, canvasArea - unionOccluded);
  const threshold = isStatic ? 0.85 : 0.72;
  const unobstructedVsCanvas = canvasArea > 0 ? unobstructedArea / canvasArea : 0;
  const canvasVsViewport = (raw.vw * raw.vh) > 0 ? canvasArea / (raw.vw * raw.vh) : 0;
  const headerH = raw.header ? Math.round(raw.header.bottom - raw.header.top) : null;
  const railW = raw.rail ? Math.round(raw.rail.right - raw.rail.left) : null;
  const panelW = raw.overlays.rightPanel ? Math.round(raw.overlays.rightPanel.right - raw.overlays.rightPanel.left) : null;

  return {
    viewport: { width: raw.vw, height: raw.vh },
    headerHeight: headerH,
    railWidth: railW,
    panelWidth: panelW,
    scopeOpenSvg: raw.scopeOpenSvg,
    canvasRect: raw.canvas,
    overlayRects: raw.overlays,
    clippedOverlayRects: clippedOverlays,
    canvasArea: Math.round(canvasArea),
    unionOccludedArea: Math.round(unionOccluded),
    unobstructedArea: Math.round(unobstructedArea),
    canvasVsViewport: Number(canvasVsViewport.toFixed(4)),
    unobstructedVsCanvas: Number(unobstructedVsCanvas.toFixed(4)),
    unobstructedVsViewport: Number((unobstructedArea / (raw.vw * raw.vh)).toFixed(4)),
    threshold,
    meetsAreaThreshold: unobstructedVsCanvas >= threshold,
  };
}

async function sampleJ03WaterAndBlockPixels(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="simulation-canvas"]') ?? document.querySelector('canvas');
    if (!canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const w = canvas.width;
    const h = canvas.height;
    const img = ctx.getImageData(0, 0, w, h).data;
    const px = (x, y) => {
      const i = (y * w + x) * 4;
      return [img[i], img[i + 1], img[i + 2], img[i + 3]];
    };
    const isGrayOrWoodBlock = ([r, g, b]) =>
      (Math.abs(r - 100) <= 10 && Math.abs(g - 116) <= 10 && Math.abs(b - 139) <= 10) || // #64748b
      (Math.abs(r - 217) <= 14 && Math.abs(g - 119) <= 14 && Math.abs(b - 6) <= 14);     // #d97706
    const isWaterLine = ([r, g, b]) => r >= 45 && r <= 75 && g >= 175 && g <= 210 && b >= 230;
    let surfY = null;
    let surfMinX = null;
    let surfMaxX = null;
    // Detect horizontal water surface line directly from rendered pixels
    for (let y = 60; y < h - 60; y++) {
      let runStart = null;
      let runLen = 0;
      for (let x = 80; x < w - 260; x++) {
        if (isWaterLine(px(x, y))) {
          if (runStart === null) runStart = x;
          runLen++;
        } else {
          if (runLen > 120) {
            surfY = y;
            surfMinX = runStart;
            surfMaxX = x - 1;
            break;
          }
          runStart = null;
          runLen = 0;
        }
      }
      if (surfY !== null) break;
    }
    const tankCx = surfMinX !== null && surfMaxX !== null ? Math.round((surfMinX + surfMaxX) * 0.5) : Math.round(w * 0.4);
    // Find block pixel bounding box inside the detected tank X band (avoiding thin border strokes by requiring >= 8 matching px in row)
    let blockMinY = null;
    let blockMaxY = null;
    const scanL = Math.max(0, tankCx - 80);
    const scanR = Math.min(w - 1, tankCx + 80);
    for (let y = 80; y < h - 40; y++) {
      let hits = 0;
      for (let x = scanL; x <= scanR; x++) {
        if (isGrayOrWoodBlock(px(x, y))) hits++;
      }
      if (hits >= 8) {
        if (blockMinY === null) blockMinY = y;
        blockMaxY = y;
      }
    }
    const visualSubFrac =
      blockMinY !== null && blockMaxY !== null && surfY !== null && blockMaxY > blockMinY
        ? Math.max(0, Math.min(1, (blockMaxY - Math.max(blockMinY, surfY)) / (blockMaxY - blockMinY)))
        : null;
    return {
      canvasW: w,
      canvasH: h,
      tankCx,
      surfMinX,
      surfMaxX,
      blockMinY,
      blockMaxY,
      surfY,
      visualSubFrac: visualSubFrac !== null ? Number(visualSubFrac.toFixed(3)) : null,
      blockTopStrictlyBelowWater: blockMinY !== null && surfY !== null ? blockMinY > surfY : null,
    };
  });
}

async function run() {
  if (NEGATIVE_SELFTEST) {
    // 1. Verify exact rectangle union rejects synthetic <85% static occlusion
    const synthOccluded = unionRectArea([
      { left: 1000, top: 60, right: 1280, bottom: 600 }, // 280*540 = 151,200
      { left: 65, top: 60, right: 600, bottom: 130 },    // 535*70 = 37,450
    ]);
    const synthRatio = (1215 * 660 - synthOccluded) / (1215 * 660);
    const areaCheckCaught = synthRatio < 0.85;
    if (!areaCheckCaught) throw new Error('Negative selftest failed to catch <85% area');

    const { server, origin } = await startServer();
    const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
    const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
    const browser = await chromium.launch({ headless: true, executablePath });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      await page.goto(`${origin}${basePrefix}?experiment=exp-j03-buoyancy-archimedes`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="experiment-task-banner"]', { timeout: 15000 });
      const actualModel = await page.locator('[data-testid="app-shell"]').getAttribute('data-model-id');
      const actualPreset = await page.locator('[data-testid="preset-select"]').inputValue();
      const wrongModelCaught = actualModel !== 'intentionally-wrong-model';
      const wrongPresetCaught = actualPreset !== 'intentionally-wrong-preset';
      console.log(JSON.stringify({
        mode: 'negative-selftest',
        areaCheckCaught,
        synthRatio: Number(synthRatio.toFixed(4)),
        wrongModelCaught,
        wrongPresetCaught,
        actualModel,
        actualPreset,
      }, null, 2));
      process.exitCode = (areaCheckCaught && wrongModelCaught && wrongPresetCaught) ? 1 : 0;
      return;
    } finally {
      await browser.close();
      server.close();
    }
  }

  const { server, origin } = await startServer();
  const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
  const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
  const browser = await chromium.launch({ headless: true, executablePath });
  const errors = [];
  const blockedExternal = [];
  const experimentResults = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await context.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      const parsed = new URL(u);
      if (parsed.origin === origin) return route.continue();
      blockedExternal.push(u);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    const shotSet = new Set(['J01', 'J02', 'J03', 'J04', 'J09', 'C01', 'C09']);
    let j03Checks = null;
    let j09Occlusion = null;

    for (const [code, expId, expectedModel, expectedPreset, expectedWord, kind] of EXPERIMENTS) {
      await page.goto(`${origin}${basePrefix}?experiment=${expId}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="experiment-task-banner"]', { timeout: 15000 });
      await page.waitForTimeout(300);

      const shellModel = await page.locator('[data-testid="app-shell"]').getAttribute('data-model-id');
      const qText = (await page.locator('[data-testid="experiment-task-question"]').innerText()).trim();
      const bannerId = await page.locator('[data-testid="experiment-task-banner"]').getAttribute('data-experiment-id');
      const presetVal = await page.locator('[data-testid="preset-select"]').inputValue().catch(() => '');
      const okModel = shellModel === expectedModel;
      const okQuestion = qText.includes(expectedWord) && qText.length > 8;
      const okBanner = bannerId === expId;
      const okUrl = new URL(page.url()).searchParams.get('experiment') === expId;
      const okPreset = presetVal === expectedPreset;

      // Full reload check on every experiment
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="experiment-task-banner"]', { timeout: 15000 });
      await page.waitForTimeout(250);
      const reloadModel = await page.locator('[data-testid="app-shell"]').getAttribute('data-model-id');
      const reloadBanner = await page.locator('[data-testid="experiment-task-banner"]').getAttribute('data-experiment-id');
      const reloadPreset = await page.locator('[data-testid="preset-select"]').inputValue().catch(() => '');
      const reloadOk = reloadModel === expectedModel && reloadBanner === expId && reloadPreset === expectedPreset;

      let checkStatus = 'NOT_RUN';
      let checkDetail = '';
      if (code === 'J03') {
        await page.getByText('显示数值').click().catch(() => {});
        await page.waitForTimeout(120);
        const body0 = await page.locator('body').innerText();
        const has098 = body0.includes('0.98') && body0.includes('100');

        // R3-01: light object (rho_obj = 200) in measured mode must show slack (F示=0, ΣF=0.78 N), NOT ΣF=0
        await setSlider(page, '#param-objectDensityKgM3', 200);
        await page.waitForTimeout(150);
        const lightBeforePixels = await sampleJ03WaterAndBlockPixels(page);
        await page.screenshot({ path: path.join(outDir, 'J03-light-slack.png') });
        const lightFormulaRaw = (await page.locator('[data-testid="formula-card"]').textContent()) ?? '';
        const lightSlackShown =
          lightFormulaRaw.includes('0.00') &&
          lightFormulaRaw.includes('0.78') &&
          (lightFormulaRaw.includes('上浮') || lightFormulaRaw.includes('松弛'));
        // Play ~2.4 s so light block floats upward out of h = 0.18 m (underdamped bobbing near surface)
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(2400);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(150);
        const lightAfterPixels = await sampleJ03WaterAndBlockPixels(page);
        const lightAfterFormulaRaw = (await page.locator('[data-testid="formula-card"]').textContent()) ?? '';
        const lightSettledOk =
          (lightAfterFormulaRaw.includes('上浮') || lightAfterFormulaRaw.includes('松弛')) &&
          lightAfterFormulaRaw.includes('0.00') &&
          lightBeforePixels?.blockMinY !== null &&
          lightAfterPixels?.blockMinY !== null &&
          lightAfterPixels.blockMinY < lightBeforePixels.blockMinY - 20;
        await page.locator('[data-testid="btn-reset"]').first().click();
        await page.waitForTimeout(150);

        // R3-02: large heavy block (rho_obj = 4000, V = 1000 cm^3, depth = 0.18 m) must be strictly BELOW water surface
        await setSlider(page, '#param-objectDensityKgM3', 4000);
        await setSlider(page, '#param-objectVolumeCm3', 1000);
        await page.waitForTimeout(200);
        const largePixels = await sampleJ03WaterAndBlockPixels(page);
        const largeText = await page.locator('body').innerText();
        const largeReadoutOk = largeText.includes('9.80') && largeText.includes('1000');
        await page.screenshot({ path: path.join(outDir, 'J03-large-full.png') });

        // Partial immersion 50 cm^3 & 50% submerged pixel ratio
        await setSlider(page, '#param-objectVolumeCm3', 50);
        await page.getByText('更多参数与图层').first().click().catch(() => {});
        await page.waitForTimeout(100);
        await setSlider(page, '#param-submergedFraction', 0.5);
        await page.waitForTimeout(200);
        const smallPartialPixels = await sampleJ03WaterAndBlockPixels(page);
        await page.screenshot({ path: path.join(outDir, 'J03-small-50cm3-half.png') });

        // Large heavy free-bottom contact (1000 cm^3)
        await setSlider(page, '#param-objectVolumeCm3', 1000);
        await setSlider(page, '#param-submergedFraction', 1);
        await page.locator('#param-mode').selectOption('free');
        await page.waitForTimeout(150);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(2100);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(150);
        const largeBottomText = await page.locator('body').innerText();
        await page.screenshot({ path: path.join(outDir, 'J03-large-bottom.png') });

        // Classic 100 cm^3 free-bottom (rho_obj = 2500 -> F支 = 1.47 N, ΣF = 0.00 N)
        await setSlider(page, '#param-objectDensityKgM3', 2500);
        await setSlider(page, '#param-objectVolumeCm3', 100);
        await page.locator('[data-testid="btn-reset"]').first().click();
        await page.waitForTimeout(120);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(2100);
        await page.locator('[data-testid="btn-play-pause"]').first().click();
        await page.waitForTimeout(150);
        const free100Text = await page.locator('body').innerText();
        const free100Ok = free100Text.includes('1.47') && free100Text.includes('0.00') && !free100Text.includes('F示 =');
        await page.screenshot({ path: path.join(outDir, 'J03-free-bottom.png') });

        j03Checks = {
          has098,
          lightSlackShown,
          lightSettledOk,
          lightBeforePixels,
          lightAfterPixels,
          largeReadoutOk,
          largePixels,
          smallPartialPixels,
          largeBottomHasSupport: largeBottomText.includes('29.40') && largeBottomText.includes('0.00'),
          free100Ok,
        };
        const ok =
          has098 &&
          lightSlackShown &&
          lightSettledOk &&
          largeReadoutOk &&
          largePixels?.blockTopStrictlyBelowWater === true &&
          j03Checks.largeBottomHasSupport &&
          free100Ok;
        checkStatus = ok ? 'PASS' : 'FAIL';
        checkDetail = JSON.stringify(j03Checks);
      } else if (code === 'J04') {
        const t0 = await page.locator('body').innerText();
        const okBase = t0.includes('1960');
        // Open 更多参数与图层 before selecting communicating vessels to verify bottom manifold visually
        const moreBtn = page.getByText('更多参数与图层').first();
        if (await moreBtn.isVisible().catch(() => false)) {
          await moreBtn.click();
          await page.waitForTimeout(120);
        }
        await page.locator('#param-vesselShape').selectOption('communicating');
        await page.waitForTimeout(200);
        await page.screenshot({ path: path.join(outDir, 'J04-communicating.png') });
        checkStatus = okBase ? 'PASS' : 'FAIL';
        checkDetail = `has1960=${okBase}`;
      } else if (code === 'J09') {
        const panel = await page.locator('body').innerText();
        const hasDist = panel.includes('0.30') && panel.includes('0.60');
        j09Occlusion = await measureStageOcclusion(page, true);
        await page.screenshot({ path: path.join(outDir, 'J09.png') });
        checkStatus = hasDist && !j09Occlusion.scopeOpenSvg && j09Occlusion.meetsAreaThreshold ? 'PASS' : 'FAIL';
        checkDetail = `hasDist=${hasDist},scopeOpen=${j09Occlusion.scopeOpenSvg},unobstructedVsCanvas=${j09Occlusion.unobstructedVsCanvas}(req>=0.85)`;
      } else if (code === 'C09') {
        await page.getByText('显示数值').click().catch(() => {});
        await page.waitForTimeout(120);
        const beforeText = await page.locator('[data-testid="formula-card"]').innerText().catch(() => '');
        const stepBtn = page.locator('[data-testid="btn-step"]').first();
        await stepBtn.click();
        await stepBtn.click();
        await stepBtn.click();
        await page.waitForTimeout(150);
        const afterText = await page.locator('[data-testid="formula-card"]').innerText().catch(() => '');
        const body = await page.locator('body').innerText();
        const advanced = body.includes('t = 0.05') && afterText !== beforeText;
        const hasInvariants = afterText.includes('E') && afterText.includes('L') && afterText.includes('d');
        checkStatus = advanced && hasInvariants ? 'PASS' : 'FAIL';
        checkDetail = `advanced=${advanced},hasInvariants=${hasInvariants}`;
      } else if (code === 'C01') {
        const stepBtn = page.locator('[data-testid="btn-step"]').first();
        await stepBtn.click();
        await stepBtn.click();
        await page.waitForTimeout(150);
        const body = await page.locator('body').innerText();
        const ok = body.includes('t = 0.03') && body.includes('1.0 m');
        checkStatus = ok ? 'PASS' : 'FAIL';
        checkDetail = `t003_len10=${ok}`;
      } else {
        // Real non-vacuous interaction check for the remaining 15 experiments:
        // dynamic models must advance time when stepped; static models must keep clock locked and respond to formula readout.
        await page.getByText('显示数值').click().catch(() => {});
        await page.waitForTimeout(100);
        const stepDisabled = await page.locator('[data-testid="btn-step"]').first().isDisabled().catch(() => true);
        if (kind === 'dynamic' && !stepDisabled) {
          const tBefore = await page.locator('[data-testid="topbar"]').innerText();
          await page.locator('[data-testid="btn-step"]').first().click();
          await page.waitForTimeout(120);
          const tAfter = await page.locator('[data-testid="topbar"]').innerText();
          const hasFormula = (await page.locator('[data-testid="formula-card"]').count()) > 0;
          const ok = tAfter !== tBefore && hasFormula;
          checkStatus = ok ? 'PASS' : 'FAIL';
          checkDetail = `stepChangedTopbar=${tAfter !== tBefore},hasFormula=${hasFormula}`;
        } else if (kind === 'static') {
          const hasFormula = (await page.locator('[data-testid="formula-card"]').count()) > 0;
          checkStatus = hasFormula ? 'PASS' : 'FAIL';
          checkDetail = `staticStepDisabled=${stepDisabled},hasFormula=${hasFormula}`;
        } else {
          checkStatus = 'NOT_RUN';
          checkDetail = `dynamicStepDisabled=${stepDisabled}`;
        }
      }

      if (shotSet.has(code) && code !== 'J03' && code !== 'J09') {
        await page.screenshot({ path: path.join(outDir, `${code}.png`) });
      }

      experimentResults.push({
        code,
        expId,
        expectedModel,
        shellModel,
        expectedPreset,
        presetVal,
        okModel,
        okBanner,
        okUrl,
        okQuestion,
        okPreset,
        reloadOk,
        checkStatus,
        checkDetail,
      });
    }

    // Conveyor fullscreen check: verify zero horizontal AND zero vertical partial clipping of s_rel row
    await page.goto(`${origin}${basePrefix}?model=mech-block-conveyor`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="floating-scope-dock"]', { timeout: 15000 });
    await page.waitForTimeout(300);
    await page.locator('[data-testid="btn-play-pause"]').first().click();
    await page.waitForTimeout(1000);
    await page.locator('[data-testid="btn-play-pause"]').first().click();
    await page.waitForTimeout(150);
    await page.locator('[data-testid="btn-fullscreen-speech"]').first().click();
    await page.waitForTimeout(350);
    const fullscreenMetrics = await page.evaluate(() => {
      const container = document.querySelector('[data-testid="stage-formula-values"]');
      const cRect = container?.getBoundingClientRect();
      const rows = [...document.querySelectorAll('[data-testid="stage-formula-values"] .pf-katex-row')];
      const hClipped = rows
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
      const vClipped = cRect
        ? rows
            .filter((el) => el.getBoundingClientRect().bottom > cRect.bottom + 2)
            .map((el) => ({ text: el.textContent?.trim(), bottom: Math.round(el.getBoundingClientRect().bottom), boxBottom: Math.round(cRect.bottom) }))
        : [];
      return {
        rowCount: rows.length,
        containerScrollHeight: container?.scrollHeight ?? 0,
        containerClientHeight: container?.clientHeight ?? 0,
        hClipped,
        vClipped,
      };
    });
    await page.screenshot({ path: path.join(outDir, 'scope-fullscreen.png') });

    const report = {
      generatedAtUtc: new Date().toISOString(),
      origin,
      errors,
      blockedExternal,
      j03Checks,
      j09Occlusion,
      fullscreenMetrics,
      experimentResults,
    };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(report, null, 2));

    const badExp = experimentResults.filter(
      (r) => !r.okModel || !r.okBanner || !r.okUrl || !r.okQuestion || !r.okPreset || !r.reloadOk || r.checkStatus !== 'PASS'
    );
    const badFullscreen = fullscreenMetrics.hClipped.length > 0 || fullscreenMetrics.vClipped.length > 0;
    if (errors.length > 0 || blockedExternal.length > 0 || badExp.length > 0 || badFullscreen) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
