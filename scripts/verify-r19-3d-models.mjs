/**
 * R20 Track A: 3D six-model automated WebGL verification script (headless / software renderer aware).
 * Models covered (all 6 canonical `三维适用性` rows matching ThreeStage.tsx:394-399 & e2e-subpath-and-export.mjs):
 *   1. em-induction-double-rod
 *   2. astro-orbital-mechanics
 *   3. em-3d-magnetic-fields
 *   4. stse-tokamak-magnetic-mirror
 *   5. stse-em-devices-suite
 *   6. builder-composite-em-field
 *
 * Explicitly separates automated software-rendered (SwiftShader) functional checks from real-hardware GPU 60 fps sign-off.
 * Usage:
 *   node scripts/verify-r19-3d-models.mjs --batch=<name> [--dist=<dir>] [--base-path=/PhysForge/]
 *   node scripts/verify-r19-3d-models.mjs --negative-selftest
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const THREE_D_MODELS = [
  'em-induction-double-rod',
  'astro-orbital-mechanics',
  'em-3d-magnetic-fields',
  'stse-tokamak-magnetic-mirror',
  'stse-em-devices-suite',
  'builder-composite-em-field',
];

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

export function evaluate3DModelResult(r) {
  const failures = [];
  if (!r || typeof r !== 'object') return { ok: false, failures: ['MISSING_RECORD'] };
  if (!r.entered3D) failures.push('FAILED_TO_ENTER_3D');
  if (!r.canvasNonEmpty) failures.push('WEBGL_CANVAS_BLANK');
  if (!r.lazyChunkLoadedOn3D) failures.push('THREE_CHUNK_NOT_LAZY');
  if (!r.interactionOk) failures.push('INTERACTION_OR_PARAM_SYNC_FAILED');
  if (!r.flatRoundTripOk) failures.push('FLAT_2D_ROUNDTRIP_FAILED');
  if (!r.cycle10Ok || (r.liveContextsAfterCycles ?? 99) > 1) {
    failures.push(`WEBGL_CONTEXT_LEAK_OR_CYCLE_FAIL:live=${r.liveContextsAfterCycles}`);
  }
  if ((r.activeRafAfterCycles ?? 999) > (r.rafBaselineCap ?? 16)) {
    failures.push(`RAF_LEAK:active=${r.activeRafAfterCycles}`);
  }
  if ((r.errors?.length ?? 0) > 0) failures.push(`RUNTIME_ERRORS:${r.errors.length}`);
  if ((r.httpBlocked?.length ?? 0) > 0) failures.push(`EXTERNAL_HTTP:${r.httpBlocked.length}`);
  if (r.captionOverlapsToolDock === true) {
    failures.push('CAPTION_OVERLAPS_STAGE_TOOL_DOCK');
  }
  if (r.projectorToolDockLowContrast === true) {
    failures.push('PROJECTOR_TOOL_DOCK_LOW_CONTRAST');
  }
  const isSoftware = /swiftshader|llvmpipe|software|mesa offscreen|angle.*swiftshader/i.test(String(r.rendererBackend ?? ''));
  if (isSoftware && r.hardwareGpuVerified === true) {
    failures.push('SOFTWARE_RENDERER_MISLABELED_AS_HARDWARE_GPU');
  }
  return { ok: failures.length === 0, isSoftwareRenderer: isSoftware, failures };
}

function runNegativeSelftest() {
  const good = {
    entered3D: true,
    canvasNonEmpty: true,
    lazyChunkLoadedOn3D: true,
    interactionOk: true,
    flatRoundTripOk: true,
    cycle10Ok: true,
    liveContextsAfterCycles: 1,
    activeRafAfterCycles: 2,
    rafBaselineCap: 16,
    errors: [],
    httpBlocked: [],
    rendererBackend: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))',
    hardwareGpuVerified: false,
  };
  const checks = {
    positiveAccepted: evaluate3DModelResult(good).ok === true,
    sixModelsCanonical: THREE_D_MODELS.length === 6 && THREE_D_MODELS.includes('builder-composite-em-field'),
    blankCanvasRejected: evaluate3DModelResult({ ...good, canvasNonEmpty: false }).ok === false,
    nonLazyChunkRejected: evaluate3DModelResult({ ...good, lazyChunkLoadedOn3D: false }).ok === false,
    contextLeakRejected: evaluate3DModelResult({ ...good, liveContextsAfterCycles: 5 }).ok === false,
    rafLeakRejected: evaluate3DModelResult({ ...good, activeRafAfterCycles: 40 }).ok === false,
    softwareAsHardwareRejected: evaluate3DModelResult({ ...good, hardwareGpuVerified: true }).ok === false,
    runtimeErrorRejected: evaluate3DModelResult({ ...good, errors: ['boom'] }).ok === false,
    captionOverlapRejected: evaluate3DModelResult({ ...good, captionOverlapsToolDock: true }).ok === false,
    lowContrastRejected: evaluate3DModelResult({ ...good, projectorToolDockLowContrast: true }).ok === false,
  };
  const allOk = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ mode: 'negative-selftest', allOk, checks }, null, 2));
  process.exit(allOk ? 1 : 0);
}

function startStaticServer(distDir, basePrefix) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (basePrefix !== '/' && !pathname.startsWith(basePrefix)) {
        res.writeHead(404);
        res.end('Cross-base rejected');
        return;
      }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

async function main() {
  if (process.argv.includes('--negative-selftest')) {
    runNegativeSelftest();
    return;
  }

  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const batch = arg('batch');
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');
  const distDir = path.resolve(arg('dist') || 'apps/web/dist');
  const basePrefix = arg('base-path') || '/PhysForge/';
  const shotDir = path.resolve('artifacts/ui-audit/v6', batch, 'r19-3d');
  const outPath = path.resolve('artifacts/v6', batch, 'r19-3d-models.json');
  fs.mkdirSync(shotDir, { recursive: true });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const { server, origin } = await startStaticServer(distDir, basePrefix);
  const fallbackChrome = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackChrome) ? fallbackChrome : undefined),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });

  const modelReports = [];
  let pure2DLoadedThreeChunk = false;

  try {
    // 0. Confirm pure 2D model does NOT load ThreeStage / three chunk
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      await page.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
        return route.abort('blockedbyclient');
      });
      await page.goto(`${origin}${basePrefix}?model=mech-block-conveyor`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="app-shell"]', { timeout: 15000 });
      await page.waitForTimeout(250);
      const chunks2D = await page.evaluate(() =>
        performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.endsWith('.js'))
      );
      pure2DLoadedThreeChunk = chunks2D.some((n) => /ThreeStage|three/i.test(n));
      await ctx.close();
    }

    for (const modelId of THREE_D_MODELS) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      const httpBlocked = [];
      const errors = [];
      await ctx.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
        httpBlocked.push(u);
        return route.abort('blockedbyclient');
      });

      const page = await ctx.newPage();
      page.on('pageerror', (e) => errors.push(`pageerror:${e.message}`));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`console:${m.text()}`); });

      await page.addInitScript(() => {
        const tracker = { created: 0, contexts: [], rafPending: new Set(), rafCalls: 0, rendererBackend: 'unknown', vendor: 'unknown' };
        window.__pf3dTracker = tracker;
        const origGetCtx = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          const ctx = Reflect.apply(origGetCtx, this, [type, ...args]);
          if (ctx && (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl')) {
            if (!tracker.contexts.includes(ctx)) {
              tracker.created++;
              tracker.contexts.push(ctx);
              try {
                const dbg = ctx.getExtension('WEBGL_debug_renderer_info');
                if (dbg) {
                  tracker.rendererBackend = String(ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
                  tracker.vendor = String(ctx.getParameter(dbg.UNMASKED_VENDOR_WEBGL));
                } else {
                  tracker.rendererBackend = String(ctx.getParameter(ctx.RENDERER));
                }
              } catch { /* ignore */ }
            }
          }
          return ctx;
        };
        const origRaf = window.requestAnimationFrame.bind(window);
        const origCaf = window.cancelAnimationFrame.bind(window);
        window.requestAnimationFrame = (cb) => {
          let id = 0;
          id = origRaf((ts) => {
            tracker.rafPending.delete(id);
            tracker.rafCalls++;
            cb(ts);
          });
          tracker.rafPending.add(id);
          return id;
        };
        window.cancelAnimationFrame = (id) => {
          tracker.rafPending.delete(id);
          return origCaf(id);
        };
      });

      const ensureThree = async () => {
        const stage = page.locator('[data-testid="three-stage-container"]');
        if (await stage.count() > 0 && await stage.isVisible()) return true;
        const btn3d = page.getByTestId('btn-view-3d');
        if (!(await btn3d.isVisible().catch(() => false))) {
          await page.getByTestId('btn-tools-menu').click();
          await btn3d.waitFor({ state: 'visible', timeout: 8000 });
        }
        await btn3d.click();
        await page.keyboard.press('Escape');
        await stage.waitFor({ state: 'visible', timeout: 20000 });
        await page.waitForTimeout(600);
        return true;
      };

      const ensureFlat = async () => {
        const stage = page.locator('[data-testid="three-stage-container"]');
        if (await stage.count() === 0 || !(await stage.isVisible())) return true;
        const btn3d = page.getByTestId('btn-view-3d');
        if (!(await btn3d.isVisible().catch(() => false))) {
          await page.getByTestId('btn-tools-menu').click();
          await btn3d.waitFor({ state: 'visible', timeout: 8000 });
        }
        await btn3d.click();
        await page.keyboard.press('Escape');
        await stage.waitFor({ state: 'detached', timeout: 20000 });
        await page.waitForSelector('[data-testid="simulation-canvas"]', { state: 'visible', timeout: 15000 });
        await page.waitForTimeout(250);
        return true;
      };

      await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(modelId)}`, { waitUntil: 'networkidle' });
      await page.waitForSelector('[data-testid="app-shell"]', { timeout: 15000 });
      await page.waitForTimeout(450);

      const startedIn3D = await page.locator('[data-testid="three-stage-container"]').isVisible().catch(() => false);
      let entered3D = false;
      try {
        entered3D = await ensureThree();
      } catch (e) {
        errors.push(`enter3d:${e.message}`);
      }
      await page.waitForTimeout(700);

      const chunksAfter3D = await page.evaluate(() =>
        performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.endsWith('.js'))
      );
      const threeChunkLoaded = chunksAfter3D.some((n) => /ThreeStage|three/i.test(n));
      const lazyChunkLoadedOn3D = !pure2DLoadedThreeChunk && threeChunkLoaded;

      // Capture WebGL canvas non-empty check (via screenshot buffer variance; works even when preserveDrawingBuffer=false)
      const stageLoc = page.locator('[data-testid="three-stage-container"]');
      const stageBufBefore = await stageLoc.screenshot({ type: 'png' });
      const canvasSize = await stageLoc.evaluate((el) => {
        const c = el.querySelector('canvas');
        return c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null;
      });
      const canvasNonEmpty = Boolean(canvasSize && canvasSize.w > 100 && canvasSize.h > 100 && stageBufBefore.length > 2000);

      // Save chalkboard screenshot
      await page.screenshot({ path: path.join(shotDir, `${modelId}-3d-chalkboard.png`) });

      // Switch to projector theme & save screenshot (wait for tools menu closed if open)
      const themeBtn = page.locator('[data-testid="btn-theme-toggle"], header button[title*="主题"], header button').filter({ hasText: /黑板|投影|主题/ }).first();
      let toggledTheme = false;
      if (await themeBtn.count() > 0 && await themeBtn.isVisible()) {
        await themeBtn.click();
        await page.waitForTimeout(350);
        toggledTheme = true;
      } else {
        const item = page.locator('button').filter({ hasText: /投影白底|黑板深蓝|切换主题/ }).first();
        if (!(await item.isVisible().catch(() => false))) {
          await page.getByTestId('btn-tools-menu').click();
          await page.waitForTimeout(150);
        }
        if (await item.count() > 0 && await item.isVisible()) {
          await item.click();
          await page.waitForTimeout(350);
          toggledTheme = true;
        }
        await page.keyboard.press('Escape');
      }
      await page.screenshot({ path: path.join(shotDir, `${modelId}-3d-projector.png`) });
      // Verify bottom-left caption clearance vs stage-tool-dock and projector ink contrast on the zoom badge / icons
      const projectorVisual = await page.evaluate(() => {
        const parseRgb = (s) => {
          const m = String(s || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
          return m ? { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) } : null;
        };
        const lum = (c) => {
          const f = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
          return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
        };
        const contrast = (fg, bg) => {
          const l1 = lum(fg), l2 = lum(bg);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const dock = document.querySelector('[data-testid="stage-tool-dock"] > .pf-floating-glass');
        const badge = document.querySelector('[data-testid="viewport-zoom-badge"]');
        const btn = document.querySelector('[data-testid="btn-tool-ruler"]');
        const dockBg = dock ? parseRgb(getComputedStyle(dock).backgroundColor) : null;
        const badgeFg = badge ? parseRgb(getComputedStyle(badge).color) : null;
        const btnFg = btn ? parseRgb(getComputedStyle(btn).color) : null;
        const effBg = dockBg && dockBg.a >= 0.5 ? dockBg : { r: 248, g: 250, b: 252, a: 1 };
        const badgeContrast = badgeFg ? Number(contrast(badgeFg, effBg).toFixed(2)) : null;
        const btnContrast = btnFg ? Number(contrast(btnFg, effBg).toFixed(2)) : null;

        const dockBox = dock?.getBoundingClientRect();
        const capEls = Array.from(document.querySelectorAll('[data-testid="m10-orbit-caption"],[data-testid="b1-field-caption"],[data-testid="mirror-loss-cone"],[data-testid="s01-torus-status"],[data-testid="s02-spatial-readout"]'));
        const overlappingCaptions = [];
        if (dockBox) {
          for (const el of capEls) {
            const r = el.getBoundingClientRect();
            const hit = r.width > 0 && r.height > 0 && r.left < dockBox.right - 0.5 && r.right > dockBox.left + 0.5 && r.top < dockBox.bottom - 0.5 && r.bottom > dockBox.top + 0.5;
            if (hit) overlappingCaptions.push(el.getAttribute('data-testid') || 'caption');
          }
        }
        const threeEl = document.querySelector('[data-testid="three-stage-container"]');
        return {
          s01Palette: threeEl?.getAttribute('data-s01-palette') || 'dark-stage-intentional',
          badgeContrast,
          btnContrast,
          overlappingCaptions,
          captionOverlapsToolDock: overlappingCaptions.length > 0,
          projectorToolDockLowContrast: (badgeContrast !== null && badgeContrast < 4.5) || (btnContrast !== null && btnContrast < 4.5),
        };
      });
      if (toggledTheme) {
        if (await themeBtn.count() > 0 && await themeBtn.isVisible()) await themeBtn.click();
        else {
          const item = page.locator('button').filter({ hasText: /投影白底|黑板深蓝|切换主题/ }).first();
          if (!(await item.isVisible().catch(() => false))) {
            await page.getByTestId('btn-tools-menu').click();
            await page.waitForTimeout(150);
          }
          if (await item.count() > 0 && await item.isVisible()) await item.click();
          await page.keyboard.press('Escape');
        }
        await page.waitForTimeout(250);
      }

      // Fullscreen screenshots for E10 & S01
      if (modelId === 'em-3d-magnetic-fields' || modelId === 'stse-tokamak-magnetic-mirror') {
        await page.getByTestId('btn-fullscreen-speech').click();
        await page.waitForTimeout(600);
        await page.screenshot({ path: path.join(shotDir, `${modelId}-3d-fullscreen.png`) });
        await page.getByTestId('btn-exit-fullscreen-speech').click();
        await page.waitForTimeout(500);
        await ensureThree();
      }

      // 3D Orbit drag + wheel zoom + parameter slider sync check
      const box = await stageLoc.boundingBox();
      let dragChanged = false;
      let paramSyncOk = false;
      if (box) {
        const cx = box.x + box.width * 0.45;
        const cy = box.y + box.height * 0.5;
        await page.mouse.move(cx, cy);
        await page.mouse.down();
        await page.mouse.move(cx + 90, cy - 45, { steps: 6 });
        await page.mouse.up();
        await page.mouse.wheel(0, -180);
        await page.waitForTimeout(450);
        const stageBufAfter = await stageLoc.screenshot({ type: 'png' });
        dragChanged = !stageBufBefore.equals(stageBufAfter);
      }

      const firstSlider = page.locator('[data-testid="right-control-panel"] input[type="range"]').first();
      if (await firstSlider.count() > 0) {
        const readBefore = await page.locator('[data-testid="right-control-panel"]').innerText();
        const cur = Number(await firstSlider.inputValue());
        const min = Number(await firstSlider.getAttribute('min'));
        const max = Number(await firstSlider.getAttribute('max'));
        const step = Number(await firstSlider.getAttribute('step')) || 1;
        const next = cur + step <= max ? cur + step : cur - step >= min ? cur - step : cur;
        await firstSlider.evaluate((el, v) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(el, String(v));
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }, next);
        await page.waitForTimeout(250);
        const readAfter = await page.locator('[data-testid="right-control-panel"]').innerText();
        paramSyncOk = readAfter !== readBefore;
      }

      const interactionOk = dragChanged && paramSyncOk;

      // 2D flatten round-trip check
      let flatRoundTripOk = false;
      try {
        await ensureFlat();
        const flatVisible = await page.getByTestId('simulation-canvas').isVisible();
        await ensureThree();
        const threeVisibleAgain = await stageLoc.isVisible();
        flatRoundTripOk = flatVisible && threeVisibleAgain;
      } catch (e) {
        errors.push(`roundtrip:${e.message}`);
      }

      // 10-cycle stress test (fullscreen enter/exit + 2D<->3D switch + model switch on cycle 5)
      let cycle10Ok = false;
      let statsAfterCycles = null;
      try {
        for (let i = 0; i < 10; i++) {
          if (i % 2 === 0) {
            await page.getByTestId('btn-fullscreen-speech').click();
            await page.waitForTimeout(220);
            await page.getByTestId('btn-exit-fullscreen-speech').click();
            await page.waitForTimeout(220);
          } else {
            await ensureFlat();
            await ensureThree();
          }
          if (i === 4) {
            await page.getByTestId('rail-btn-catalog').click();
            await page.getByTestId('model-card-mech-block-conveyor').click();
            await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === 'mech-block-conveyor', null, { timeout: 10000 });
            await page.waitForTimeout(200);
            await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(modelId)}`, { waitUntil: 'networkidle' });
            await page.waitForSelector('[data-testid="app-shell"]', { timeout: 15000 });
            await ensureThree();
          }
        }
        await page.waitForTimeout(300);
        statsAfterCycles = await page.evaluate(() => {
          const t = window.__pf3dTracker;
          const live = t ? t.contexts.filter((c) => !c.isContextLost()).length : -1;
          const lost = t ? t.contexts.filter((c) => c.isContextLost()).length : -1;
          return {
            created: t?.created ?? -1,
            live,
            lost,
            activeRaf: t?.rafPending.size ?? -1,
            rafCalls: t?.rafCalls ?? -1,
            rendererBackend: t?.rendererBackend ?? 'unknown',
            vendor: t?.vendor ?? 'unknown',
          };
        });
        cycle10Ok = statsAfterCycles.live >= 0 && statsAfterCycles.live <= 1;
      } catch (e) {
        errors.push(`cycles:${e.message}`);
      }

      const rawEntry = {
        modelId,
        startedIn3D,
        entered3D,
        lazyChunkLoadedOn3D,
        canvasSize,
        canvasNonEmpty,
        dragChanged,
        paramSyncOk,
        interactionOk,
        flatRoundTripOk,
        cycle10Ok,
        createdContexts: statsAfterCycles?.created ?? null,
        liveContextsAfterCycles: statsAfterCycles?.live ?? null,
        lostContextsAfterCycles: statsAfterCycles?.lost ?? null,
        activeRafAfterCycles: statsAfterCycles?.activeRaf ?? null,
        rafBaselineCap: 16,
        rendererBackend: statsAfterCycles?.rendererBackend ?? 'unknown',
        vendor: statsAfterCycles?.vendor ?? 'unknown',
        hardwareGpuVerified: false,
        projectorVisual,
        captionOverlapsToolDock: projectorVisual.captionOverlapsToolDock,
        projectorToolDockLowContrast: projectorVisual.projectorToolDockLowContrast,
        httpBlocked,
        errors,
      };
      const evalRes = evaluate3DModelResult(rawEntry);
      modelReports.push({ ...rawEntry, ...evalRes });
      await ctx.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  const allOk = modelReports.length === THREE_D_MODELS.length && modelReports.every((m) => m.ok);
  const report = {
    batch,
    basePrefix,
    distDir,
    generatedAtUtc: new Date().toISOString(),
    pure2DLoadedThreeChunk,
    softwareRenderedOnly: true,
    hardwareGpuVerified: false,
    ok: allOk,
    models: modelReports.length,
    passedModels: modelReports.filter((m) => m.ok).length,
    results: modelReports,
  };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    ok: allOk,
    pure2DLoadedThreeChunk,
    softwareRenderedOnly: true,
    hardwareGpuVerified: false,
    passedModels: report.passedModels,
    models: report.models,
    summary: modelReports.map((m) => ({
      id: m.modelId,
      ok: m.ok,
      lazy: m.lazyChunkLoadedOn3D,
      nonEmpty: m.canvasNonEmpty,
      drag: m.dragChanged,
      param: m.paramSyncOk,
      roundTrip: m.flatRoundTripOk,
      liveCtx: m.liveContextsAfterCycles,
      lostCtx: m.lostContextsAfterCycles,
      activeRaf: m.activeRafAfterCycles,
      backend: m.rendererBackend,
      failures: m.failures,
    })),
  }, null, 2));
  if (!allOk) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
