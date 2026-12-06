import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = path.resolve(root, 'artifacts/q06');
mkdirSync(output, { recursive: true });
const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const config = path.join(root, 'scripts/v4-final-20261206-q06-vite.config.mjs');
const server = spawn(command, ['--filter', '@physforge/web', 'exec', 'vite', '--config', config], {
  cwd: root,
  env: { ...process.env, VITE_Q06_ONLY: '1' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let serverOutput = '';
server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
const baseUrl = 'http://127.0.0.1:4173';
let ready = false;
try {
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null) throw new Error('Vite exited before serving: ' + serverOutput);
    try {
      const response = await fetch(baseUrl + '/scripts/v4-final-20261206-q06-capture.html');
      if (response.ok) { ready = true; break; }
    } catch {}
    await delay(250);
  }
  if (!ready) throw new Error('Timed out waiting for scoped Vite canvas harness: ' + serverOutput);
  const browser = await chromium.launch({ headless: true });
  const allowed = [
    ['comp-relativity-quantum-tunneling', 'tdse-sub-barrier-tunneling'],
    ['comp-relativity-quantum-tunneling', 'tdse-double-barrier-resonance'],
    ['comp-relativity-quantum-tunneling', 'minkowski-lorentz-twins'],
    ['comp-rigid-rolling-slip', 'solid-sphere-slip-to-roll'],
    ['comp-rigid-rolling-slip', 'bowling-backspin-return'],
    ['comp-rigid-rolling-slip', 'four-rigid-bodies-incline-race'],
    ['modern-rutherford-bohr', 'rutherford-gold-foil-scatter'],
    ['modern-rutherford-bohr', 'bohr-balmer-ensemble-vs-single'],
    ['modern-rutherford-bohr', 'bohr-photon-vs-electron-excitation']
  ];
  const viewports = [
    { width: 390, height: 844, dpr: 2, id: '390x844-dpr2' },
    { width: 1280, height: 720, dpr: 1, id: '1280x720' },
    { width: 1920, height: 1080, dpr: 1, id: '1920x1080' },
    { width: 3840, height: 2160, dpr: 1, id: '3840x2160' }
  ];
  const themes = ['chalkboard', 'projector'];
  const evidence = [];
  const consoleErrors = [];
  const externalRequests = [];
  for (const viewport of viewports) {
    const context = await browser.newContext({
      viewport: { width: viewport.width, height: viewport.height },
      deviceScaleFactor: viewport.dpr
    });
    const page = await context.newPage();
    page.on('pageerror', error => consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
        externalRequests.push(url.href);
        return route.abort();
      }
      return route.continue();
    });
    await page.goto(baseUrl + '/scripts/v4-final-20261206-q06-capture.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.q06Ready === true);
    for (const [modelId, presetId] of allowed) {
      for (const theme of themes) {
        const metrics = await page.evaluate(args => window.q06Render(
          args.modelId, args.presetId, args.width, args.height, args.dpr, args.theme
        ), { modelId, presetId, width: viewport.width, height: viewport.height, dpr: viewport.dpr, theme });
        if (metrics.sampled_non_background_pixels < 10 || metrics.primitive_count < 1) {
          throw new Error('Blank/empty real Canvas render: ' + JSON.stringify(metrics));
        }
        const relative = path.join('artifacts/q06', `${modelId}--${presetId}--${viewport.id}--${theme}.png`);
        const absolute = path.resolve(root, relative);
        const bytes = await page.screenshot({ path: absolute, animations: 'disabled' });
        evidence.push({
          ...metrics,
          screenshot: relative.replaceAll('\\\\', '/'),
          screenshot_sha256: createHash('sha256').update(bytes).digest('hex')
        });
      }
    }
    await context.close();
  }
  await browser.close();
  if (consoleErrors.length || externalRequests.length) {
    throw new Error('Q06 browser errors or external requests: ' + JSON.stringify({ consoleErrors, externalRequests }));
  }
  const summary = {
    task_id: 'PF-Q06-LUNA-20261206',
    source_sha: sourceSha,
    repository_visibility: 'public',
    runner: 'GitHub Actions ubuntu-latest',
    scope: 'Canvas-only model renderer, exact nine whitelisted C03/C01/N02 presets; no Workbench host, Story, mixed EV mode, magnetic demo, or other model was loaded.',
    browser: 'Playwright Chromium headless',
    dimensions: viewports.map(({ width, height, dpr, id }) => ({ id, width, height, dpr })),
    themes,
    unique_presets: allowed.length,
    screenshot_count: evidence.length,
    external_request_count: externalRequests.length,
    console_error_count: consoleErrors.length,
    evidence
  };
  writeFileSync(path.join(output, 'Q06-browser.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify({ sourceSha, screenshotCount: evidence.length, externalRequests, consoleErrors }));
} finally {
  if (server.exitCode === null) server.kill('SIGTERM');
}
