// End-to-end verification for V5 declarative SVG singlefile offline HTML exports.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUT_DIR = path.resolve(ROOT, 'artifacts/v5-singlefile-verify');
const MAX_BYTES = 1_800_000;

const MODELS = [
  { id: 'gk-mech-instant-cut-acceleration', testCut: true },
  { id: 'mech-block-conveyor', testCut: false },
];

fs.mkdirSync(OUT_DIR, { recursive: true });

const results = [];
let browser;

try {
  // 1. Export each V5 SVG model into standalone HTML
  for (const spec of MODELS) {
    const outFile = path.join(OUT_DIR, `${spec.id}.html`);
    execFileSync(
      process.execPath,
      [path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'), `--model=${spec.id}`, `--out=${outFile}`],
      { cwd: ROOT, stdio: 'inherit' }
    );

    if (!fs.existsSync(outFile)) throw new Error(`Missing exported HTML: ${outFile}`);
    const html = fs.readFileSync(outFile, 'utf8');
    const bytes = Buffer.byteLength(html, 'utf8');
    if (bytes >= MAX_BYTES) {
      throw new Error(`${spec.id} exceeds 1.8 MB budget: ${bytes} bytes`);
    }
    if (/(https?:\/\/(?:unpkg\.com|cdn\.jsdelivr\.net|esm\.sh|fonts\.googleapis\.com))/i.test(html)) {
      throw new Error(`${spec.id} contains external CDN reference!`);
    }
    spec.outFile = outFile;
    spec.bytes = bytes;
  }

  // 2. Open directly via file:// in real Chromium with ALL external requests aborted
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
  const blockedExternal = [];

  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith('file://') || url.startsWith('data:') || url.startsWith('blob:')) {
      return route.continue();
    }
    blockedExternal.push(url);
    return route.abort();
  });

  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  for (const spec of MODELS) {
    const errStart = pageErrors.length;
    const conStart = consoleErrors.length;
    await page.goto(pathToFileURL(spec.outFile).href, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-testid="declarative-svg-stage"]', { timeout: 15000 });
    await page.waitForTimeout(300);

    const primCount = await page.locator('[data-testid="v5-svg-canvas"] path, [data-testid="v5-svg-canvas"] rect, [data-testid="v5-svg-canvas"] circle, [data-testid="v5-svg-canvas"] line, [data-testid="v5-svg-canvas"] polygon, [data-testid="v5-svg-canvas"] polyline, [data-testid="v5-svg-canvas"] text').count();
    if (primCount < 6) {
      throw new Error(`${spec.id}: expected >=6 SVG primitives, got ${primCount}`);
    }

    const t0Text = await page.getByTestId('sf-sim-time').innerText();
    await page.getByTestId('btn-play-pause').click();
    await page.waitForTimeout(700);
    await page.getByTestId('btn-play-pause').click();
    const t1Text = await page.getByTestId('sf-sim-time').innerText();
    const t0 = Number((t0Text.match(/([0-9.]+)/) ?? [])[1] ?? '0');
    const t1 = Number((t1Text.match(/([0-9.]+)/) ?? [])[1] ?? '0');
    if (!(t1 > t0)) {
      throw new Error(`${spec.id}: simulation time did not advance (${t0Text} -> ${t1Text})`);
    }

    let cutVerified = null;
    if (spec.testCut) {
      const cutBtn = page.getByTestId('sf-btn-cut');
      const before = await cutBtn.innerText();
      await cutBtn.click();
      await page.waitForTimeout(200);
      const after = await cutBtn.innerText();
      cutVerified = before !== after;
      if (!cutVerified) {
        throw new Error(`${spec.id}: cut button did not toggle (${before} -> ${after})`);
      }
    }

    // Toggle theme to verify both chalkboard & projector modes
    await page.getByTestId('sf-btn-theme').click();
    await page.waitForTimeout(150);

    const newPageErr = pageErrors.slice(errStart);
    const newConErr = consoleErrors.slice(conStart);
    if (newPageErr.length || newConErr.length) {
      throw new Error(`${spec.id} runtime errors: ${[...newPageErr, ...newConErr].join('; ')}`);
    }

    results.push({
      id: spec.id,
      sizeKB: Number((spec.bytes / 1024).toFixed(1)),
      svgPrimitives: primCount,
      t0,
      t1,
      cutVerified,
      ok: true,
    });
    console.log(`PASS | ${spec.id} | ${(spec.bytes / 1024).toFixed(1)} KB | prims=${primCount} | t=${t0.toFixed(2)}->${t1.toFixed(2)}s${cutVerified !== null ? ` | cut=${cutVerified}` : ''}`);
  }

  if (blockedExternal.length > 0) {
    throw new Error(`External requests attempted: ${blockedExternal.join(', ')}`);
  }

  await ctx.close();
  console.log(`\nV5 Singlefile Export Verification: PASS (${results.length}/${MODELS.length})`);
} finally {
  if (browser) await browser.close();
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
}
