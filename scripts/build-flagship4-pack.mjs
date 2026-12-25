/**
 * R20 Track C: Generates the 4-flagship side-by-side comparison pack against docs/ui-benchmark/01..04.png.
 * Outputs:
 *   artifacts/ui-audit/v6/<batch>/flagship-4/01_workbench_em.png
 *   artifacts/ui-audit/v6/<batch>/flagship-4/02_optics_clean.png
 *   artifacts/ui-audit/v6/<batch>/flagship-4/03_circuit_mna.png
 *   artifacts/ui-audit/v6/<batch>/flagship-4/04_fullscreen_3d.png
 *   artifacts/ui-audit/v6/<batch>/flagship-4/compare-flagship-4.png
 *   artifacts/ui-audit/v6/<batch>/flagship-4/manifest.json
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';
import { resolveBrowserExecutable } from './verify-hardware-gpu-60fps.mjs';

const SOFTWARE_RE = /swiftshader|llvmpipe|software|mesa offscreen|lavapipe/i;

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

const FLAGSHIPS_DEFAULT = [
  { key: '01_workbench_em', modelId: 'builder-composite-em-field', preset: null, fullscreen3D: false, ref: 'docs/ui-benchmark/01_workbench_em.png' },
  { key: '02_optics_clean', modelId: 'builder-optics-ray', preset: null, fullscreen3D: false, ref: 'docs/ui-benchmark/02_optics_clean.png' },
  { key: '03_circuit_mna', modelId: 'builder-circuit-mna', preset: null, fullscreen3D: false, ref: 'docs/ui-benchmark/03_circuit_mna.png' },
  { key: '04_fullscreen_3d', modelId: 'em-3d-magnetic-fields', preset: null, fullscreen3D: true, ref: 'docs/ui-benchmark/04_fullscreen_3d.png' },
];

const FLAGSHIPS_SAME_CONDITION = [
  { key: '01_workbench_em', modelId: 'em-induction-double-rod', preset: 'double-rod-constant-force', fullscreen3D: false, ref: 'docs/ui-benchmark/01_workbench_em.png' },
  { key: '02_optics_clean', modelId: 'builder-optics-ray', preset: null, fullscreen3D: false, ref: 'docs/ui-benchmark/02_optics_clean.png' },
  { key: '03_circuit_mna', modelId: 'builder-circuit-mna', preset: null, fullscreen3D: false, ref: 'docs/ui-benchmark/03_circuit_mna.png' },
  { key: '04_fullscreen_3d', modelId: 'em-3d-magnetic-fields', preset: 'finite-solenoid-3d', fullscreen3D: true, ref: 'docs/ui-benchmark/04_fullscreen_3d.png' },
];

function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function startStaticServer(distDir, basePrefix) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (basePrefix !== '/' && !pathname.startsWith(basePrefix)) { res.writeHead(404); res.end('Cross-base rejected'); return; }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
      res.setHeader('Content-Type', MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function main() {
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const batch = arg('batch');
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');
  const distDir = path.resolve(arg('dist') || 'apps/web/dist');
  const basePrefix = arg('base-path') || '/PhysForge/';
  const gpuMode = arg('gpu-mode') || 'auto';
  const headed = process.argv.includes('--headed');
  const outSubdir = arg('out-subdir') || 'flagship-4';
  const outDir = path.resolve('artifacts/ui-audit/v6', batch, outSubdir);
  fs.mkdirSync(outDir, { recursive: true });

  const isolatedFlags = [
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-extensions',
    '--password-store=basic',
    '--use-mock-keychain',
  ];
  const launchArgs =
    gpuMode === 'software'
      ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...isolatedFlags]
      : ['--ignore-gpu-blocklist', '--enable-webgl', ...isolatedFlags];
  const executablePath = resolveBrowserExecutable({ headed, gpuMode });
  const { server, origin } = await startStaticServer(distDir, basePrefix);
  const browser = await chromium.launch({
    headless: !headed,
    executablePath,
    args: launchArgs,
  });

  let rendererBackend = 'unknown';
  let isSoftwareRenderer = true;
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('blockedbyclient');
    });
    await page.goto('about:blank');
    rendererBackend = await page.evaluate(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return 'no-webgl';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    });
    isSoftwareRenderer = SOFTWARE_RE.test(rendererBackend);

    async function captureSuite(suiteName, items, filePrefix = '') {
      const captured = [];
      for (const f of items) {
        const qPreset = f.preset ? `&preset=${encodeURIComponent(f.preset)}` : '';
        await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(f.modelId)}${qPreset}`, { waitUntil: 'networkidle' });
        await page.waitForFunction(
          (id) => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
          f.modelId,
          { timeout: 15000 }
        );
        await page.waitForTimeout(550);
        if (f.fullscreen3D) {
          await page.getByTestId('btn-fullscreen-speech').click();
          await page.waitForTimeout(450);
          const btn3d = page.getByTestId('btn-view-3d-fullscreen');
          if (await btn3d.isVisible().catch(() => false)) {
            const label = await btn3d.textContent();
            if (label && label.includes('3D')) await btn3d.click();
          }
          await page.locator('[data-testid="three-stage-container"]').waitFor({ state: 'visible', timeout: 20000 });
          await page.waitForTimeout(900);
        } else if (f.key === '01_workbench_em' || f.key === '03_circuit_mna') {
          const play = page.getByTestId('btn-play-pause');
          if (await play.isVisible().catch(() => false) && !(await play.isDisabled().catch(() => true))) {
            await play.click();
            await page.waitForTimeout(600);
            await play.click();
            await page.waitForTimeout(250);
          }
        }
        const actualPath = path.join(outDir, `${filePrefix}${f.key}.png`);
        await page.screenshot({ path: actualPath });
        captured.push({
          suite: suiteName,
          key: f.key,
          modelId: f.modelId,
          preset: f.preset ?? null,
          fullscreen3D: f.fullscreen3D,
          refPath: f.ref,
          refSha256: sha256(path.resolve(f.ref)),
          actualPath: path.relative(process.cwd(), actualPath).replace(/\\/g, '/'),
          actualSha256: sha256(actualPath),
          actualBytes: fs.statSync(actualPath).size,
        });
        if (f.fullscreen3D) {
          await page.getByTestId('btn-exit-fullscreen-speech').click().catch(() => {});
          await page.waitForTimeout(250);
        }
      }
      return captured;
    }

    async function renderBoard(title, captured, outFile) {
      const pairs = captured.map((c) => ({
        key: c.preset ? `${c.key} (${c.modelId}/${c.preset})` : `${c.key} (${c.modelId})`,
        refDataUrl: `data:image/png;base64,${fs.readFileSync(path.resolve(c.refPath)).toString('base64')}`,
        actDataUrl: `data:image/png;base64,${fs.readFileSync(path.resolve(c.actualPath)).toString('base64')}`,
      }));
      const boardCtx = await browser.newContext({ viewport: { width: 1600, height: 1840 }, serviceWorkers: 'block' });
      const boardPage = await boardCtx.newPage();
      await boardPage.setContent(`
        <html><body style="margin:0;background:#0f172a;color:#e2e8f0;font-family:sans-serif;padding:16px">
        <div style="font-size:18px;font-weight:700;margin-bottom:10px">${title}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        ${pairs.map((p) => `
          <div><div style="font-size:12px;margin-bottom:4px;color:#94a3b8">REF · ${p.key}</div><img src="${p.refDataUrl}" style="width:100%;border:1px solid #334155;border-radius:6px;display:block"/></div>
          <div><div style="font-size:12px;margin-bottom:4px;color:#7dd3fc">LIVE (${batch}) · ${p.key}</div><img src="${p.actDataUrl}" style="width:100%;border:1px solid #334155;border-radius:6px;display:block"/></div>
        `).join('')}
        </div></body></html>
      `);
      await boardPage.waitForTimeout(300);
      const boardPath = path.join(outDir, outFile);
      await boardPage.screenshot({ path: boardPath, fullPage: true });
      await boardCtx.close();
      return boardPath;
    }

    const captured = await captureSuite('default', FLAGSHIPS_DEFAULT, '');
    const boardPath = await renderBoard(
      `PhysForge R22 Flagship 4 Comparison — Default (${batch}, ${isSoftwareRenderer ? 'Software' : 'Hardware GPU'}) — Left: Golden Benchmark · Right: Live Build`,
      captured,
      'compare-flagship-4.png'
    );
    const sameCaptured = await captureSuite('same-condition', FLAGSHIPS_SAME_CONDITION, 'same-condition-');
    const sameBoardPath = await renderBoard(
      `PhysForge R22 Flagship 4 Same-Condition Comparison (${batch}, ${isSoftwareRenderer ? 'Software' : 'Hardware GPU'}) — Double-Rod & Finite-Solenoid`,
      sameCaptured,
      'compare-flagship-4-same-condition.png'
    );
    const manifest = {
      batch,
      basePrefix,
      distDir,
      gpuMode,
      headed,
      executablePath: executablePath ?? 'playwright-default',
      rendererBackend,
      isSoftwareRenderer,
      generatedAtUtc: new Date().toISOString(),
      boardPath: path.relative(process.cwd(), boardPath).replace(/\\/g, '/'),
      boardSha256: sha256(boardPath),
      sameConditionBoardPath: path.relative(process.cwd(), sameBoardPath).replace(/\\/g, '/'),
      sameConditionBoardSha256: sha256(sameBoardPath),
      note: 'Captured for manual/multimodal side-by-side sign-off; does NOT mark 课堂展示 PASS without final human review.',
      items: captured,
      sameConditionItems: sameCaptured,
    };
    fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({ ok: true, gpuMode, headed, rendererBackend, isSoftwareRenderer, count: captured.length, sameCount: sameCaptured.length, boardPath: manifest.boardPath, sameConditionBoardPath: manifest.sameConditionBoardPath, sameBoardBytes: fs.statSync(sameBoardPath).size }, null, 2));
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => { console.error(err); process.exit(1); });
