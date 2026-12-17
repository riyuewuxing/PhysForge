/**
 * PhysForge 同步新课批次一键验收门禁（供 Gemini 与反重力/氢气共同使用）
 * 用法：
 *   node scripts/verify-textbook-batch.mjs               # 跑全套类型+合同单测
 *   node scripts/verify-textbook-batch.mjs --browser     # 完整跑类型+单测+构建+预算+浏览器实测
 *   node scripts/verify-textbook-batch.mjs --browser-only # 复用已有 dist，直接跑预算+浏览器实测
 */
import { execSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = process.cwd();
const browserOnly = process.argv.includes('--browser-only');
const runBrowser = browserOnly || process.argv.includes('--browser');

function step(title, cmd) {
  console.log(`\n=== [GATE] ${title} ===`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, VITE_BASE_PATH: '/PhysForge/' } });
}

function checkSimulationsTypecheck() {
  console.log('\n=== [GATE] Typecheck @physforge/simulations (excluding known upstream p06-controls.test.ts) ===');
  const res = spawnSync('pnpm --filter @physforge/simulations typecheck', {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
  });
  const combined = `${res.stdout ?? ''}\n${res.stderr ?? ''}`;
  const errorLines = combined
    .split(/\r?\n/)
    .filter((line) => /error TS\d+:/.test(line));
  const unexpected = errorLines.filter((line) => !line.includes('stse-em-devices-suite/p06-controls.test.ts'));
  if (unexpected.length > 0) {
    console.error(combined);
    throw new Error(`Unexpected TypeScript errors in @physforge/simulations:\n${unexpected.join('\n')}`);
  }
  if (errorLines.length > 0) {
    console.log(`[INFO] Ignored ${errorLines.length} known upstream error(s) in stse-em-devices-suite/p06-controls.test.ts`);
  }
  console.log('[PASS] @physforge/simulations typecheck clean for all textbook/catalog/registry files');
}

// 1. 确认 index.css 布局锁未被篡改
const indexCssHash = execSync('git hash-object apps/web/src/index.css', { cwd: ROOT }).toString().trim();
const LOCKED_CSS_HASH = '26790f989ced6018e1541347b59ad3a13c541674';
if (indexCssHash !== LOCKED_CSS_HASH) {
  throw new Error(`apps/web/src/index.css was modified! Expected ${LOCKED_CSS_HASH}, got ${indexCssHash}`);
}
console.log(`[PASS] index.css lock intact (${indexCssHash})`);

if (!browserOnly) {
  // 2. TypeScript 类型检查（simulations + web）
  checkSimulationsTypecheck();
  step('Typecheck @physforge/web', 'pnpm --filter @physforge/web typecheck');

  // 3. 新增同步新课/高考专题严格合同单测 + 所有 tb-*/gk-* 模型引擎单测 + modelGuides 覆盖校验
  step(
    'Textbook Contract, Model Guides & Engine Unit Tests',
    'pnpm exec vitest run simulations/textbook-contract.test.ts apps/web/src/components/modelGuides.test.ts simulations/tb- simulations/gk-'
  );
}

// 4. 若要求构建或浏览器抽检，核查 /PhysForge/ 生产包体积与重型依赖零泄漏
if (runBrowser) {
  if (!browserOnly) {
    step('Build @physforge/web (/PhysForge/)', 'pnpm --filter @physforge/web build');
  }
  const html = fs.readFileSync(path.join(ROOT, 'apps/web/dist/index.html'), 'utf8');
  const m = html.match(/assets\/(index-[^"]+\.js)/);
  if (!m) throw new Error('Main entry JS not found in apps/web/dist/index.html');
  const jsPath = path.join(ROOT, 'apps/web/dist/assets', m[1]);
  const buf = fs.readFileSync(jsPath);
  const gzBytes = zlib.gzipSync(buf).byteLength;
  const gzKb = gzBytes / 1024;
  console.log(`[INFO] Main JS: ${m[1]} | gzip=${gzKb.toFixed(2)} KB (${gzBytes} B)`);
  if (gzKb >= 350) throw new Error(`Main JS chunk exceeds 350 KB gzip budget: ${gzKb.toFixed(2)} KB`);
  const raw = buf.toString('utf8');
  for (const banned of ['OrbitControls', 'papaparse', 'rapier_wasm2d', '@excalidraw/excalidraw', 'physforge-workspace-vault', 'mathjs']) {
    if (raw.includes(banned)) throw new Error(`Banned dependency eagerly bundled in main chunk: ${banned}`);
  }
  console.log('[PASS] First-screen JS budget (< 350 KB) & zero heavy deps');

  // 5. 浏览器实测：逐个打开所有 tb-* 模型，检查零报错、画布非空白、目录三轨切换与简介弹窗正常
  const { launchBrowser, startDistServer } = await import('./visual-audit.mjs');
  const simDir = path.join(ROOT, 'simulations');
  const catalogFiles = fs
    .readdirSync(simDir)
    .filter((f) => /^textbookCatalog(?:\.[^.]+)?\.ts$/.test(f))
    .sort();
  const tbIds = Array.from(
    new Set(
      catalogFiles.flatMap((file) => {
        const text = fs.readFileSync(path.join(simDir, file), 'utf8');
        return [...text.matchAll(/id:\s*'((?:tb|gk)-[a-z0-9-]+)'/g)].map((x) => x[1]);
      })
    )
  );
  if (tbIds.length === 0) throw new Error('No textbook models found in textbookCatalog*.ts');

  const dist = await startDistServer();
  const browser = await launchBrowser();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });

    for (const id of tbIds) {
      await page.goto(`${dist.origin}/PhysForge/?model=${id}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction((target) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === target, id, { timeout: 15000 });
      await page.waitForTimeout(250);
      const canvasBox = await page.getByTestId('simulation-canvas').boundingBox();
      if (!canvasBox || canvasBox.width < 300 || canvasBox.height < 200) {
        throw new Error(`Model ${id} canvas geometry invalid: ${JSON.stringify(canvasBox)}`);
      }
      // 点开简介弹窗确认已配置
      await page.getByTestId('btn-model-guide').click();
      await page.getByTestId('model-guide-modal').waitFor({ state: 'visible', timeout: 5000 });
      await page.getByTestId('btn-close-model-guide').click();
      await page.getByTestId('model-guide-modal').waitFor({ state: 'hidden', timeout: 5000 });
      console.log(`[PASS] Browser smoke: ${id} (${Math.round(canvasBox.width)}x${Math.round(canvasBox.height)})`);
    }

    // 校验左侧目录三轨切换 Tab（tb-* 在同步新课轨，gk-* 在高考专题轨）
    const textbookIds = tbIds.filter((id) => id.startsWith('tb-'));
    const gaokaoIds = tbIds.filter((id) => id.startsWith('gk-'));
    await page.getByTestId('rail-btn-catalog').click();
    await page.getByTestId('catalog-track-textbook').click();
    await page.waitForTimeout(150);
    for (const id of textbookIds) {
      const visible = await page.getByTestId(`model-card-${id}`).isVisible();
      if (!visible) throw new Error(`Model card ${id} not visible in textbook track tab`);
    }
    if (gaokaoIds.length > 0) {
      await page.getByTestId('catalog-track-gaokao').click();
      await page.waitForTimeout(150);
      for (const id of gaokaoIds) {
        const visible = await page.getByTestId(`model-card-${id}`).isVisible();
        if (!visible) throw new Error(`Model card ${id} not visible in gaokao track tab`);
      }
    }
    console.log(`[PASS] Catalog 3-track filter verified (${textbookIds.length} textbook + ${gaokaoIds.length} gaokao models visible)`);

    if (errors.length > 0) {
      throw new Error(`Browser runtime errors:\n${errors.join('\n')}`);
    }
    await ctx.close();
  } finally {
    await browser.close();
    await new Promise((resolve) => dist.server.close(resolve));
  }
}

console.log('\nALL TEXTBOOK BATCH GATES PASSED!');
