import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sliceDir = path.join(repoRoot, 'artifacts/v6/fix-r3/singlefile');
const outPath = path.join(repoRoot, 'artifacts/v6/fix-r3/singlefile-offline-check.json');

const FILES = [
  'junior-buoyancy-archimedes.html',
  'junior-pulley-system.html',
  'junior-liquid-pressure.html',
  'junior-lever-balance.html',
  'mech-block-conveyor.html',
];

async function run() {
  const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
  const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
  const browser = await chromium.launch({ headless: true, executablePath });
  const results = [];

  try {
    for (const file of FILES) {
      const fullPath = path.join(sliceDir, file);
      const bytes = fs.statSync(fullPath).size;
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
      const httpAttempts = [];
      const errors = [];
      await context.route('**/*', (route) => {
        const u = route.request().url();
        if (u.startsWith('http://') || u.startsWith('https://')) {
          httpAttempts.push(u);
          return route.abort('blockedbyclient');
        }
        return route.continue();
      });
      const page = await context.newPage();
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      });

      await page.goto(pathToFileURL(fullPath).href, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(450);

      const hasStage = await page.evaluate(() => Boolean(document.querySelector('canvas') || document.querySelector('svg')));
      const tBefore = await page.locator('body').innerText();
      const playBtn = page.locator('[data-testid="btn-play-pause"], [data-testid="sf-play-pause"]').first();
      const canPlay = (await playBtn.count()) > 0 && !(await playBtn.isDisabled().catch(() => true));
      let played = false;
      if (canPlay) {
        await playBtn.click();
        await page.waitForTimeout(500);
        await playBtn.click();
        await page.waitForTimeout(150);
        const tAfter = await page.locator('body').innerText();
        played = tAfter !== tBefore;
      }

      const ok = hasStage && errors.length === 0 && httpAttempts.length === 0 && canPlay && played;
      results.push({ file, bytes, hasStage, canPlay, played, httpAttempts, errors, ok });
      await context.close();
    }
  } finally {
    await browser.close();
  }

  const report = { generatedAtUtc: new Date().toISOString(), total: results.length, passed: results.filter((r) => r.ok).length, results };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(report, null, 2));
  if (results.some((r) => !r.ok)) process.exitCode = 1;
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
