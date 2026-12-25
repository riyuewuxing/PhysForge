import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, 'apps/web/dist');
const outDir = path.join(repoRoot, 'artifacts/ui-audit/v6/fix-r2');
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
  '.svg': 'application/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const EXPERIMENTS = [
  ['J01', 'exp-j01-lever-balance', 'junior-lever-balance', 'balanced-2n-3n', '杠杆'],
  ['J02', 'exp-j02-pulley-system', 'junior-pulley-system', 'two-strand-ideal-100n', '滑轮'],
  ['J03', 'exp-j03-buoyancy-archimedes', 'junior-buoyancy-archimedes', 'water-100cm3-submerged', '浮力'],
  ['J04', 'exp-j04-liquid-pressure', 'junior-liquid-pressure', 'water-20cm-1960pa', '表压'],
  ['J05', 'exp-j05-spring-scale', 'tb-b1-hooke-spring', 'single-hooke', '弹簧'],
  ['J06', 'exp-j06-friction-inquiry', 'tb-b1-friction-transition', 'static-equilibrium', '摩擦力'],
  ['J07', 'exp-j07-series-parallel', 'builder-circuit-mna', 'series-parallel-branches', '6 Ω'],
  ['J08', 'exp-j08-ohms-law', 'tb-b3-closed-circuit-ui', 'high-efficiency-load', '电阻'],
  ['J09', 'exp-j09-plane-mirror', 'junior-plane-mirror', 'vertical-030m-symmetric', '0.30 m'],
  ['J10', 'exp-j10-convex-lens', 'gk-optics-thin-lens-mirror-combo', 'lens-real-magnified', '物距'],
  ['C01', 'exp-c01-spring-dangle-stick', 'comp-spring-dangle-stick', 'coupled-eccentric-swing', '刚杆'],
  ['C02', 'exp-c02-chaos-double-pendulum', 'comp-chaos-normal-coriolis', 'chaos-double-pendulum', '扰动'],
  ['C03', 'exp-c03-rigid-rolling-slip', 'comp-rigid-rolling-slip', 'solid-sphere-slip-to-roll', '纯滚'],
  ['C04', 'exp-c04-normal-modes-beat', 'comp-chaos-normal-coriolis', 'coupled-normal-modes-beat', '简正模'],
  ['C05', 'exp-c05-coriolis-frame', 'comp-chaos-normal-coriolis', 'coriolis-rotating-disk', '圆盘'],
  ['C06', 'exp-c06-nonlinear-oscillation', 'mech-shm-resonance', 'large-angle-nonisochronous', '单摆'],
  ['C07', 'exp-c07-composite-em-field', 'gk-em-three-stage-combo-field', 'standard-three-stage', '磁感应强度'],
  ['C08', 'exp-c08-rlc-oscillation', 'em-lc-rlc-oscillation', 'rlc-series-resonance-peak', 'RLC'],
  ['C09', 'exp-c09-three-body-gravity', 'comp-three-body-gravity', 'hierarchical-massive-m3', '三体'],
  ['C10', 'exp-c10-quantum-tunneling', 'comp-relativity-quantum-tunneling', 'tdse-sub-barrier-tunneling', '波包'],
];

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

async function run() {
  const { server, origin } = await startServer();
  const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
  const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
  const browser = await chromium.launch({ headless: true, executablePath });
  const errors = [];
  const blockedExternal = [];
  const experimentResults = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      serviceWorkers: 'block',
    });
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

    // 1. Verify ALL 20 experiments (?experiment=<id>), true preset ID, full reload, and quantitative actions
    const shotSet = new Set(['J01', 'J02', 'J03', 'J04', 'J09', 'C01', 'C09']);
    const listToCheck = NEGATIVE_SELFTEST
      ? [['J03', 'exp-j03-buoyancy-archimedes', 'junior-buoyancy-archimedes', 'deliberately-wrong-preset', '浮力']]
      : EXPERIMENTS;

    let j03FreeCheck = null;
    let j09StageMetrics = null;

    for (const [code, expId, expectedModel, expectedPreset, expectedWord] of listToCheck) {
      await page.goto(`${origin}${basePrefix}?experiment=${expId}`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="experiment-task-banner"]', { timeout: 15000 });
      await page.waitForTimeout(350);

      const qText = (await page.locator('[data-testid="experiment-task-question"]').innerText()).trim();
      const bannerId = await page.locator('[data-testid="experiment-task-banner"]').getAttribute('data-experiment-id');
      const currentUrl = new URL(page.url());
      const presetVal = await page.locator('[data-testid="preset-select"]').inputValue().catch(() => '');
      const okQuestion = qText.includes(expectedWord) && qText.length > 8;
      const okBanner = bannerId === expId;
      const okUrl = currentUrl.searchParams.get('experiment') === expId;
      const okPreset = presetVal === expectedPreset;

      // Full reload verification on EVERY SINGLE experiment (no default true!)
      let reloadOk = false;
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-testid="experiment-task-banner"]', { timeout: 15000 });
      await page.waitForTimeout(350);
      const reloadBanner = await page.locator('[data-testid="experiment-task-banner"]').getAttribute('data-experiment-id');
      const reloadPreset = await page.locator('[data-testid="preset-select"]').inputValue().catch(() => '');
      const reloadUrl = new URL(page.url()).searchParams.get('experiment');
      reloadOk = reloadBanner === expId && reloadPreset === expectedPreset && reloadUrl === expId;

      // Independent quantitative assertions
      let extraCheck = 'ok';
      let extraOk = true;
      if (code === 'J03') {
        await page.getByText('显示数值').click().catch(() => {});
        await page.waitForTimeout(150);
        const panel = await page.locator('body').innerText();
        const has098 = panel.includes('0.98') && panel.includes('100');
        // Mutate liquid density 1000 -> 1050 via slider and confirm F浮 updates to 1.03 N
        const rhoInput = page.locator('input[type="range"]').first();
        await rhoInput.evaluate((el) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(el, '1050');
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        await page.waitForTimeout(180);
        const panelAfter = await page.locator('body').innerText();
        const has103 = panelAfter.includes('1.03');
        extraOk = has098 && has103;
        extraCheck = extraOk ? '0.98N->1.03N-verified' : `FAIL-J03(has098=${has098},has103=${has103})`;

        if (shotSet.has(code) && !NEGATIVE_SELFTEST) {
          // Restore 1000 for clean screenshot
          await rhoInput.evaluate((el) => {
            const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            setter.call(el, '1000');
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          });
          await page.waitForTimeout(150);
          await page.screenshot({ path: path.join(outDir, 'J03-measured.png') });

          // Switch to free mode (inside 更多参数与图层) and run to bottom rest to verify F支=1.47 N, ΣF=0, no spring scale
          const moreBtn = page.getByText('更多参数与图层').first();
          if (await moreBtn.isVisible().catch(() => false)) {
            await moreBtn.click();
            await page.waitForTimeout(120);
          }
          await page.locator('#param-mode').selectOption('free');
          await page.waitForTimeout(150);
          // Collapse drawer again so screenshot shows primary canvas + formula cleanly
          await page.locator('[data-testid="btn-play-pause"]').first().click();
          await page.waitForTimeout(2100);
          await page.locator('[data-testid="btn-play-pause"]').first().click();
          await page.waitForTimeout(200);
          const freeText = await page.locator('body').innerText();
          const hasNormal147 = freeText.includes('1.47');
          const hasZeroNet = freeText.includes('0.00');
          const noScaleFormula = !freeText.includes('F示 =') && !freeText.includes('F_{示}');
          j03FreeCheck = { hasNormal147, hasZeroNet, noScaleFormula, ok: hasNormal147 && hasZeroNet && noScaleFormula };
          await page.screenshot({ path: path.join(outDir, 'J03-free-bottom.png') });
          if (!j03FreeCheck.ok) {
            extraOk = false;
            extraCheck += ';FAIL-FREE-BOTTOM';
          }
        }
      } else if (code === 'J09') {
        const panel = await page.locator('body').innerText();
        extraOk = panel.includes('0.30') && panel.includes('0.60');
        extraCheck = extraOk ? '0.30m/0.60m-visible' : 'FAIL-J09-MISSING-0.30m/0.60m';
        // Check static optics oscilloscope collapsed by default & stage unobstructed area
        j09StageMetrics = await page.evaluate(() => {
          const vw = window.innerWidth;
          const vh = window.innerHeight;
          const total = vw * vh;
          const scopeCollapsedToggle = document.querySelector('[data-testid="floating-scope-dock"]')?.textContent ?? '';
          const scopeOpenSvg = Boolean(document.querySelector('[data-testid="floating-scope-dock"] svg'));
          const canvas = document.querySelector('canvas');
          const cRect = canvas?.getBoundingClientRect();
          const canvasArea = cRect ? cRect.width * cRect.height : 0;
          const banner = document.querySelector('[data-testid="experiment-task-banner"]')?.getBoundingClientRect();
          const rightPanel = document.querySelector('[data-testid="right-control-panel"]')?.getBoundingClientRect();
          const topBar = document.querySelector('header')?.getBoundingClientRect();
          const leftRail = document.querySelector('[data-testid="left-icon-rail"]')?.getBoundingClientRect();
          const scopeDock = document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
          const occluded =
            (rightPanel ? rightPanel.width * rightPanel.height : 0) +
            (scopeDock ? scopeDock.width * scopeDock.height : 0);
          return {
            scopeOpenSvg,
            scopeDockText: scopeCollapsedToggle.trim().slice(0, 60),
            canvasRatio: Number((canvasArea / total).toFixed(4)),
            stageUnobstructedVsCanvas: canvasArea > 0 ? Number(((canvasArea - occluded) / canvasArea).toFixed(4)) : 0,
            hasBanner: Boolean(banner),
            topBarHeight: topBar ? Math.round(topBar.height) : null,
            leftRailWidth: leftRail ? Math.round(leftRail.width) : null,
          };
        });
        if (!NEGATIVE_SELFTEST && j09StageMetrics.scopeOpenSvg) {
          extraOk = false;
          extraCheck += ';FAIL-J09-SCOPE-EXPANDED';
        }
      } else if (code === 'C01') {
        const stepBtn = page.locator('[data-testid="btn-step"]').first();
        await stepBtn.click();
        await stepBtn.click();
        await page.waitForTimeout(150);
        const body = await page.locator('body').innerText();
        // Right panel DOM displays "1.0 m" while canvas bitmap draws "L = 1.000 m"
        extraOk = body.includes('t = 0.03') && body.includes('1.0 m');
        extraCheck = extraOk ? 'step-and-stick-verified' : 'FAIL-C01-STEP-OR-LENGTH';
      } else if (code === 'C09') {
        const stepBtn = page.locator('[data-testid="btn-step"]').first();
        await stepBtn.click();
        await page.waitForTimeout(150);
        const body = await page.locator('body').innerText();
        extraOk = body.includes('t = 0.02') || body.includes('t = 0.01');
        extraCheck = extraOk ? 'mutual-3body-step-verified' : 'FAIL-C09-STEP';
      }

      if (shotSet.has(code) && code !== 'J03' && !NEGATIVE_SELFTEST) {
        await page.screenshot({ path: path.join(outDir, `${code}.png`) });
      }

      experimentResults.push({
        code,
        expId,
        expectedModel,
        expectedPreset,
        presetVal,
        okBanner,
        okUrl,
        okQuestion,
        okPreset,
        reloadOk,
        extraOk,
        extraCheck,
        questionSnippet: qText.slice(0, 48),
      });
    }

    if (NEGATIVE_SELFTEST) {
      const failed = experimentResults.filter((r) => !r.okBanner || !r.okUrl || !r.okQuestion || !r.okPreset || !r.reloadOk || !r.extraOk);
      console.log(JSON.stringify({ mode: 'negative-selftest', failedCount: failed.length, failed }, null, 2));
      process.exitCode = failed.length > 0 ? 1 : 0;
      return;
    }

    // 2. Catalog click AND REAL Ctrl+K command palette search test
    await page.locator('[data-testid="rail-btn-catalog"]').click();
    await page.waitForSelector('[data-testid="experiment-card-exp-j03-buoyancy-archimedes"]', { timeout: 10000 });
    const catJ03Visible = await page.locator('[data-testid="experiment-card-exp-j03-buoyancy-archimedes"]').isVisible();
    await page.locator('[data-testid="experiment-card-exp-j03-buoyancy-archimedes"]').click();
    await page.waitForSelector('[data-experiment-id="exp-j03-buoyancy-archimedes"]', { timeout: 10000 });
    const catOpenedUrl = page.url();

    // Real Ctrl+K search: search "阿基米德" -> select J03
    await page.keyboard.press('Control+k');
    await page.waitForSelector('[data-testid="command-palette-input"]', { timeout: 8000 });
    await page.locator('[data-testid="command-palette-input"]').fill('阿基米德');
    await page.waitForSelector('[data-testid="palette-item-experiment:exp-j03-buoyancy-archimedes"]', { timeout: 5000 });
    const ctrlKItemVisible = await page.locator('[data-testid="palette-item-experiment:exp-j03-buoyancy-archimedes"]').isVisible();
    await page.locator('[data-testid="palette-item-experiment:exp-j03-buoyancy-archimedes"]').click();
    await page.waitForSelector('[data-experiment-id="exp-j03-buoyancy-archimedes"]', { timeout: 10000 });
    const ctrlKOpenedUrl = page.url();

    // 3. Conveyor oscilloscope dual-axis guard, paused sync, and fullscreen check
    await page.goto(`${origin}${basePrefix}?model=mech-block-conveyor`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="floating-scope-dock"]', { timeout: 15000 });
    await page.waitForTimeout(350);

    const hasPicker = await page.locator('[data-testid="scope-channel-picker"]').isVisible().catch(() => false);
    if (!hasPicker) {
      await page.locator('[data-testid="floating-scope-dock"] button').first().click();
      await page.waitForSelector('[data-testid="scope-channel-picker"]', { timeout: 5000 });
    }

    await page.locator('[data-testid="btn-play-pause"]').first().click();
    await page.waitForTimeout(1300);
    await page.locator('[data-testid="btn-play-pause"]').first().click();
    await page.waitForTimeout(200);

    const svgText = await page.locator('[data-testid="v5-svg-canvas"]').textContent();
    const scopeHeaderText = await page.locator('[data-testid="floating-scope-dock"] button').first().innerText();

    await page.locator('[data-testid="scope-ch-frictionHeat"]').click();
    await page.waitForTimeout(150);
    const heatPressedWhenBlocked = await page.locator('[data-testid="scope-ch-frictionHeat"]').getAttribute('aria-pressed');
    const noticeText = await page.locator('[data-testid="scope-axis-notice"]').innerText().catch(() => '');

    await page.locator('[data-testid="scope-ch-relativeScratch"]').click();
    await page.waitForTimeout(100);
    await page.locator('[data-testid="scope-ch-frictionHeat"]').click();
    await page.waitForTimeout(150);
    const heatPressedAfterSwap = await page.locator('[data-testid="scope-ch-frictionHeat"]').getAttribute('aria-pressed');
    const heatLineAxis = await page.locator('[data-testid="floating-scope-dock"] polyline[data-unit="J"]').getAttribute('data-axis');
    const scopeSvgText = await page.locator('[data-testid="floating-scope-dock"] svg').textContent();

    const layoutMetrics = await page.evaluate(() => {
      const dock = document.querySelector('[data-testid="floating-scope-dock"]')?.getBoundingClientRect();
      const svg = document.querySelector('[data-testid="v5-svg-canvas"]');
      const texts = [...(svg?.querySelectorAll('text') ?? [])];
      const overlaps = [];
      if (dock) {
        for (const t of texts) {
          const r = t.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const hit = !(r.right < dock.left || r.left > dock.right || r.bottom < dock.top || r.top > dock.bottom);
          if (hit) overlaps.push({ text: t.textContent?.trim(), top: Math.round(r.top), bottom: Math.round(r.bottom) });
        }
      }
      return {
        dockRect: dock ? { left: Math.round(dock.left), top: Math.round(dock.top), width: Math.round(dock.width), height: Math.round(dock.height) } : null,
        overlaps,
      };
    });

    await page.locator('[data-testid="btn-fullscreen-speech"]').first().click();
    await page.waitForTimeout(350);
    const fullscreenMetrics = await page.evaluate(() => {
      const f = document.querySelector('[data-testid="fullscreen-formula"]')?.getBoundingClientRect();
      const t = document.querySelector('[data-testid="fullscreen-title"]')?.getBoundingClientRect();
      const rows = [...document.querySelectorAll('[data-testid="stage-formula-values"] .pf-katex-row')];
      const clippedRows = rows
        .filter((el) => el.scrollWidth > el.clientWidth + 2)
        .map((el) => ({ id: el.getAttribute('data-readout-id'), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
      const svgTexts = [...(document.querySelector('[data-testid="v5-svg-canvas"]')?.querySelectorAll('text') ?? [])];
      const titleOverlaps = [];
      if (t) {
        for (const el of svgTexts) {
          const r = el.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue;
          const hit = !(r.right < t.left || r.left > t.right || r.bottom < t.top || r.top > t.bottom);
          if (hit) titleOverlaps.push(el.textContent?.trim());
        }
      }
      return {
        formulaRect: f ? { left: Math.round(f.left), top: Math.round(f.top), right: Math.round(f.right), bottom: Math.round(f.bottom) } : null,
        clippedRows,
        titleOverlaps,
      };
    });
    await page.screenshot({ path: path.join(outDir, 'scope-fullscreen.png') });

    const report = {
      generatedAtUtc: new Date().toISOString(),
      origin,
      errors,
      blockedExternal,
      catalogClick: { catJ03Visible, catOpenedUrl },
      ctrlKSearch: { ctrlKItemVisible, ctrlKOpenedUrl },
      j03FreeCheck,
      j09StageMetrics,
      experimentResults,
      scope: {
        svgTextSnippet: (svgText ?? '').replace(/\s+/g, ' ').slice(0, 320),
        scopeHeaderText: scopeHeaderText.replace(/\s+/g, ' '),
        heatPressedWhenBlocked,
        noticeText,
        heatPressedAfterSwap,
        heatLineAxis,
        hasRightAxisJ: (scopeSvgText ?? '').includes('右轴: J'),
        layoutMetrics,
        fullscreenMetrics,
      },
    };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify(report, null, 2));

    const badExp = experimentResults.filter((r) => !r.okBanner || !r.okUrl || !r.okQuestion || !r.okPreset || !r.reloadOk || !r.extraOk);
    const badFormulaClip = fullscreenMetrics.formulaRect && (fullscreenMetrics.formulaRect.left < 0 || fullscreenMetrics.formulaRect.right > 1280);
    if (
      errors.length > 0 ||
      blockedExternal.length > 0 ||
      badExp.length > 0 ||
      !catJ03Visible ||
      !ctrlKItemVisible ||
      !ctrlKOpenedUrl.includes('exp-j03-buoyancy-archimedes') ||
      (j03FreeCheck && !j03FreeCheck.ok) ||
      (j09StageMetrics && j09StageMetrics.scopeOpenSvg) ||
      heatPressedWhenBlocked !== 'false' ||
      heatPressedAfterSwap !== 'true' ||
      heatLineAxis !== 'right' ||
      !report.scope.hasRightAxisJ ||
      badFormulaClip ||
      fullscreenMetrics.clippedRows.length > 0 ||
      fullscreenMetrics.titleOverlaps.length > 0 ||
      layoutMetrics.overlaps.length > 0
    ) {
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
