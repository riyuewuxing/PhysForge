// True zero-internet E2E verification for the offline classroom kit packager.
// Usage:
//   node scripts/verify-offline-classroom-kit.mjs [--out-dir=<dir>] [--report=<json>] [--keep-kit] [--skip-build]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const KIT_DIR = path.resolve(ROOT, arg('out-dir') || 'artifacts/offline-classroom-kit');
const REPORT_PATH = arg('report') ? path.resolve(ROOT, arg('report')) : null;
const KEEP_KIT = process.argv.includes('--keep-kit');
const SKIP_BUILD = process.argv.includes('--skip-build');

function measureDir(dir) {
  let files = 0;
  let bytes = 0;
  const walk = (cur) => {
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      const fp = path.join(cur, ent.name);
      if (ent.isDirectory()) walk(fp);
      else if (ent.isFile()) {
        files++;
        bytes += fs.statSync(fp).size;
      }
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return { files, bytes };
}

let serverProc;
let browser;

try {
  // 1. Build the turnkey offline kit (never syncs remote third-party mirrors by default)
  if (!SKIP_BUILD) {
    execFileSync(
      process.execPath,
      [path.resolve(ROOT, 'scripts/build-offline-classroom-kit.mjs'), `--out=${KIT_DIR}`],
      { cwd: ROOT, stdio: 'inherit' }
    );
  }

  const requiredFiles = ['launch-offline.mjs', '启动离线工作台.bat', '离线教室使用说明.txt', 'web/index.html'];
  for (const required of requiredFiles) {
    const fp = path.join(KIT_DIR, required);
    if (!fs.existsSync(fp)) throw new Error(`Offline kit missing required file: ${required}`);
  }

  const kitStats = measureDir(KIT_DIR);

  // 2. Launch zero-dependency offline server on random free port
  serverProc = spawn(
    process.execPath,
    [path.join(KIT_DIR, 'launch-offline.mjs'), '--no-open', '--port=0'],
    { cwd: KIT_DIR, stdio: ['ignore', 'pipe', 'pipe'] }
  );

  const origin = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Offline launcher timed out')), 10000);
    let buf = '';
    serverProc.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const m = buf.match(/LISTENING:\s*(http:\/\/127\.0\.0\.1:\d+\/)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    serverProc.stderr.on('data', (chunk) => {
      process.stderr.write(chunk);
    });
    serverProc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Offline launcher exited prematurely with code ${code}`));
    });
  });
  console.log(`[verify-offline-kit] Launcher listening at ${origin}`);

  // 3. Real Chromium verification with empty profile and ALL non-loopback requests blocked
  browser = await launchBrowser();
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 760 },
    locale: 'zh-CN',
    serviceWorkers: 'block',
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);

  const pageErrors = [];
  const consoleErrors = [];
  const badLocalResponses = [];
  const blockedExternal = [];

  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(origin) || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    blockedExternal.push(url);
    return route.abort('blockedbyclient');
  });

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('response', (res) => {
    if (res.url().startsWith(origin) && res.status() >= 400) {
      badLocalResponses.push(`${res.status()} ${res.url()}`);
    }
  });

  const checks = [];

  // Home page
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('app-shell').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  checks.push({ step: 'home-cold-start', ok: true });
  console.log('PASS | offline-kit / (home)');

  // Select model via catalog, run, adjust param, toggle fullscreen presentation, export SVG
  await page.getByTestId('rail-btn-catalog').click();
  await page.getByTestId('model-card-builder-composite-em-field').click();
  await page.waitForFunction(
    () => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === 'builder-composite-em-field',
    null,
    { timeout: 15000 }
  );
  await page.waitForTimeout(300);
  checks.push({ step: 'catalog-select-model', modelId: 'builder-composite-em-field', ok: true });

  // Run & pause
  await page.getByTestId('btn-play-pause').click();
  await page.waitForTimeout(450);
  await page.getByTestId('btn-play-pause').click();
  checks.push({ step: 'play-pause-advance', ok: true });

  // Adjust first slider
  const firstSlider = page.locator('[data-testid="right-control-panel"] input[type="range"]').first();
  const beforeSliderText = await page.locator('[data-testid="right-control-panel"]').innerText();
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
  await page.waitForTimeout(200);
  const afterSliderText = await page.locator('[data-testid="right-control-panel"]').innerText();
  const paramChanged = afterSliderText !== beforeSliderText;
  if (!paramChanged) throw new Error('Parameter edit did not update panel text in offline kit');
  checks.push({ step: 'param-edit', ok: true });

  // Fullscreen presentation toggle
  await page.getByTestId('btn-fullscreen-speech').click();
  await page.getByTestId('fullscreen-controls').waitFor({ state: 'visible', timeout: 10000 });
  await page.getByTestId('btn-exit-fullscreen-speech').click();
  await page.waitForTimeout(200);
  checks.push({ step: 'fullscreen-speech-roundtrip', ok: true });

  // Export SVG
  await page.getByTestId('btn-export-studio').click();
  await page.getByTestId('export-studio-drawer').waitFor({ state: 'visible', timeout: 10000 });
  await page.getByTestId('tab-export-svg').click();
  const [svgDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 15000 }),
    page.getByTestId('btn-download-svg').click(),
  ]);
  const svgFile = await svgDownload.path();
  const svgText = svgFile ? fs.readFileSync(svgFile, 'utf8') : '';
  const svgOk = svgDownload.suggestedFilename().endsWith('.svg') && svgText.includes('<svg') && svgText.includes('</svg>');
  if (!svgOk) throw new Error(`Offline kit SVG export failed: ${svgDownload.suggestedFilename()}`);
  await page.getByTestId('btn-close-export-studio').click();
  checks.push({ step: 'export-svg', filename: svgDownload.suggestedFilename(), bytes: Buffer.byteLength(svgText, 'utf8'), ok: true });

  // V5 SVG models
  const svgModels = [];
  for (const modelId of ['gk-mech-instant-cut-acceleration', 'mech-block-conveyor']) {
    await page.goto(`${origin}?model=${modelId}`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('declarative-svg-stage').waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    const prims = await page.locator('[data-testid="v5-svg-canvas"] path, [data-testid="v5-svg-canvas"] rect, [data-testid="v5-svg-canvas"] circle, [data-testid="v5-svg-canvas"] line').count();
    if (prims < 8) throw new Error(`${modelId}: expected >=8 SVG primitives offline, got ${prims}`);
    svgModels.push({ modelId, prims, ok: true });
    console.log(`PASS | offline-kit ?model=${modelId} | prims=${prims}`);
  }

  if (badLocalResponses.length) {
    throw new Error(`HTTP >=400 local responses: ${badLocalResponses.join('; ')}`);
  }
  if (pageErrors.length || consoleErrors.length) {
    throw new Error(`Runtime errors: ${[...pageErrors, ...consoleErrors].join('; ')}`);
  }
  if (blockedExternal.length) {
    throw new Error(`Unexpected external requests in offline kit: ${blockedExternal.join('; ')}`);
  }

  const report = {
    ok: true,
    generatedAtUtc: new Date().toISOString(),
    kitDir: path.relative(ROOT, KIT_DIR).replace(/\\/g, '/'),
    kitStats,
    requiredFilesPresent: requiredFiles,
    checks,
    svgModels,
    blockedExternal,
    badLocalResponses,
    pageErrors,
    consoleErrors,
  };
  if (REPORT_PATH) {
    fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  await ctx.close();
  console.log(`\nOffline Classroom Kit Verification: PASS (files=${kitStats.files}, bytes=${kitStats.bytes}, blockedExternal=0, pageErrors=0, consoleErrors=0)`);
} finally {
  if (browser) await browser.close();
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }
  if (!KEEP_KIT) {
    fs.rmSync(KIT_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
