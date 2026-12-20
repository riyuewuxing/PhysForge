// True zero-internet E2E verification for the offline classroom kit packager.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const KIT_DIR = path.resolve(ROOT, 'artifacts/offline-classroom-kit');

let serverProc;
let browser;

try {
  // 1. Build the turnkey offline kit
  execFileSync(
    process.execPath,
    [path.resolve(ROOT, 'scripts/build-offline-classroom-kit.mjs'), `--out=${KIT_DIR}`],
    { cwd: ROOT, stdio: 'inherit' }
  );

  for (const required of ['launch-offline.mjs', '启动离线工作台.bat', '离线教室使用说明.txt', 'web/index.html']) {
    const fp = path.join(KIT_DIR, required);
    if (!fs.existsSync(fp)) throw new Error(`Offline kit missing required file: ${required}`);
  }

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

  // 3. Real Chromium verification with ALL non-loopback requests blocked
  browser = await launchBrowser();
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 760 },
    locale: 'zh-CN',
    serviceWorkers: 'block',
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
    return route.abort();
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

  // Home page
  await page.goto(origin, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('app-shell').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  console.log('PASS | offline-kit / (home)');

  // V5 SVG models
  for (const modelId of ['gk-mech-instant-cut-acceleration', 'mech-block-conveyor']) {
    await page.goto(`${origin}?model=${modelId}`, { waitUntil: 'domcontentloaded' });
    await page.getByTestId('declarative-svg-stage').waitFor({ state: 'visible' });
    await page.waitForTimeout(300);
    const prims = await page.locator('[data-testid="v5-svg-canvas"] path, [data-testid="v5-svg-canvas"] rect, [data-testid="v5-svg-canvas"] circle, [data-testid="v5-svg-canvas"] line').count();
    if (prims < 8) throw new Error(`${modelId}: expected >=8 SVG primitives offline, got ${prims}`);
    console.log(`PASS | offline-kit ?model=${modelId} | prims=${prims}`);
  }

  if (badLocalResponses.length) {
    throw new Error(`HTTP >=400 local responses: ${badLocalResponses.join('; ')}`);
  }
  if (pageErrors.length || consoleErrors.length) {
    throw new Error(`Runtime errors: ${[...pageErrors, ...consoleErrors].join('; ')}`);
  }

  await ctx.close();
  console.log(`\nOffline Classroom Kit Verification: PASS (blockedExternal=${blockedExternal.length}, pageErrors=0, consoleErrors=0)`);
} finally {
  if (browser) await browser.close();
  if (serverProc && !serverProc.killed) {
    serverProc.kill('SIGTERM');
    await new Promise((r) => setTimeout(r, 300));
  }
  fs.rmSync(KIT_DIR, { recursive: true, force: true });
}
