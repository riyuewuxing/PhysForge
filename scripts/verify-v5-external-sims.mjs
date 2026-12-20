// V5 real-browser E2E acceptance test against apps/web/dist/
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUT_DIR = path.resolve(ROOT, 'artifacts/v5-verify');
fs.mkdirSync(OUT_DIR, { recursive: true });

const report = {
  timestamp: new Date().toISOString(),
  checks: [],
  pageErrors: [],
  consoleErrors: [],
  status: 'PENDING',
};

function record(name, ok, detail = '') {
  report.checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}${detail ? ` — ${detail}` : ''}`);
}

let browser;
let server;

try {
  browser = await launchBrowser();
  const s = await startDistServer();
  server = s.server;
  const baseUrl = `${s.origin}/PhysForge/`;

  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);

  // Track host-page errors (ignore third-party iframe cross-origin noise)
  page.on('pageerror', (err) => {
    report.pageErrors.push(err.message);
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const loc = msg.location()?.url ?? '';
    if (!loc || loc.startsWith(s.origin)) {
      report.consoleErrors.push(`${msg.text()} (${loc})`);
    }
  });

  // 1. Load main workbench
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('app-shell').waitFor({ state: 'visible' });
  await page.getByTestId('right-control-panel').waitFor({ state: 'visible' });
  record('Workbench initial load & right panel visible', true);

  // Check native topbar "模型详解" button visible
  const guideBtnText = await page.getByTestId('btn-model-guide').innerText();
  record('Native topbar model guide button prominent', guideBtnText.includes('模型详解'), guideBtnText);

  // 2. Open catalog and verify default deduplication (48 native + 146 external = 194)
  await page.getByTestId('rail-btn-catalog').click();
  const sidebar = page.getByTestId('left-catalog-sidebar');
  await sidebar.waitFor({ state: 'visible' });

  const summaryText = await page.getByTestId('catalog-summary-count').innerText();
  const match = summaryText.match(/共\s*(\d+)\s*台.*原生独家\s*(\d+).*开源聚合\s*(\d+)/);
  const totalCount = match ? Number(match[1]) : 0;
  const nativeCount = match ? Number(match[2]) : 0;
  const externalCount = match ? Number(match[3]) : 0;
  record(
    'Default catalog deduplication (48 native + >=135 external)',
    nativeCount === 48 && externalCount >= 135 && totalCount === nativeCount + externalCount,
    summaryText
  );

  // Verify overridden legacy model is hidden by default
  const hiddenByDefault = await page.getByTestId('model-card-builder-optics-ray').count();
  record('Overridden legacy model hidden by default (builder-optics-ray)', hiddenByDefault === 0, `count=${hiddenByDefault}`);

  // Verify retained native model is visible
  const retainedVisible = await page.getByTestId('model-card-em-induction-double-rod').count();
  record('Retained native model visible (em-induction-double-rod)', retainedVisible === 1);

  // Verify tb-x1-polarization-fiber is retained
  const polarVisible = await page.getByTestId('model-card-tb-x1-polarization-fiber').count();
  record('Retained native polarization model visible (tb-x1-polarization-fiber)', polarVisible === 1);

  // Toggle "show overridden" checkbox -> count becomes 81 native
  await page.getByTestId('catalog-show-overridden').check();
  const afterToggleText = await page.getByTestId('catalog-summary-count').innerText();
  const overriddenNowVisible = await page.getByTestId('model-card-builder-optics-ray').count();
  record(
    'Show-overridden toggle reveals all 81 native models',
    overriddenNowVisible === 1 && /原生独家\s*81/.test(afterToggleText),
    afterToggleText
  );
  // Turn toggle back OFF
  await page.getByTestId('catalog-show-overridden').uncheck();

  // Screenshot of catalog showing 5-level stage tabs & filters
  await page.screenshot({ path: path.join(OUT_DIR, 'v5-catalog-deduped.png') });

  // 3. Test 5-level stage tabs (junior, textbook, gaokao, university, all)
  for (const track of ['junior', 'textbook', 'gaokao', 'university', 'all']) {
    const tab = page.getByTestId(`catalog-track-${track}`);
    await tab.waitFor({ state: 'visible' });
    await tab.click();
    const selected = await tab.getAttribute('aria-selected');
    if (selected !== 'true') throw new Error(`track tab ${track} not selected`);
  }
  record('5-level education stage tabs interactive', true);

  // 4. Test source filter + domain filter + textbook filter
  await page.getByTestId('catalog-source-filter').selectOption('ray-optics');
  const roText = await page.getByTestId('catalog-summary-count').innerText();
  record('Source filter (ray-optics)', /原生独家\s*0/.test(roText) && /开源聚合\s*1[2-9]/.test(roText), roText);
  await page.getByTestId('catalog-source-filter').selectOption('all');

  await page.getByTestId('catalog-domain-filter').selectOption('optics');
  const optText = await page.getByTestId('catalog-summary-count').innerText();
  record('Domain filter (optics)', !/共\s*0\s*台/.test(optText), optText);
  await page.getByTestId('catalog-domain-filter').selectOption('all');

  await sidebar.getByLabel('按教材分册筛选').selectOption('选择性必修一');
  const bookText = await page.getByTestId('catalog-summary-count').innerText();
  record('Textbook 6-volume联动 filter (选择性必修一)', !/共\s*0\s*台/.test(bookText), bookText);
  await sidebar.getByLabel('按教材分册筛选').selectOption('全部教材');

  // 5. Open 1 sim from EACH of the 4 active sources + verify ?ext= URL sync + hidden right panel
  const samples = [
    { source: 'phet', id: 'ext:phet:faradays-electromagnetic-lab', shot: 'v5-stage-phet.png' },
    { source: 'ray-optics', id: 'ext:ray-optics:sandbox', shot: 'v5-stage-ray-optics.png' },
    { source: 'falstad', id: 'ext:falstad:circuit-rlc', shot: 'v5-stage-falstad.png' },
    { source: 'myphysicslab', id: 'ext:myphysicslab:pendulum-double-pendulum', shot: 'v5-stage-mpl.png' },
  ];

  // Close catalog first before opening via direct card clicks sequentially
  for (const sample of samples) {
    if (!(await sidebar.isVisible())) {
      await page.getByTestId('rail-btn-catalog').click();
      await sidebar.waitFor({ state: 'visible' });
    }
    await page.getByTestId('catalog-source-filter').selectOption(sample.source);
    const card = page.getByTestId(`external-card-${sample.id}`);
    await card.waitFor({ state: 'visible' });
    await card.click();

    await page.getByTestId('external-sim-stage').waitFor({ state: 'visible' });
    const urlNow = new URL(page.url());
    const rightCount = await page.getByTestId('right-control-panel').count();
    const iframe = page.getByTestId('external-sim-iframe');
    await iframe.waitFor({ state: 'visible' });
    const iframeSrc = await iframe.getAttribute('src');

    record(
      `Open external source [${sample.source}] -> ${sample.id}`,
      urlNow.searchParams.get('ext') === sample.id && rightCount === 0 && Boolean(iframeSrc?.startsWith('https://')),
      `url.ext=${urlNow.searchParams.get('ext')}, rightPanel=${rightCount}, src=${iframeSrc?.slice(0, 60)}`
    );

    if (sample.source === 'phet') {
      // Test external guide modal
      await page.getByTestId('btn-external-guide').click();
      await page.getByTestId('external-sim-guide-modal').waitFor({ state: 'visible' });
      const modalText = await page.getByTestId('external-sim-guide-modal').innerText();
      record('External guide modal displays Chinese intro & license', modalText.includes('CC-BY 4.0') && modalText.includes('开源协议'));
      await page.keyboard.press('Escape');
      await page.getByTestId('external-sim-guide-modal').waitFor({ state: 'hidden' });

      // Test Excalidraw whiteboard toggle & iframe pointer-events-none
      await page.getByTestId('btn-external-annotation').click();
      await page.getByTestId('excalidraw-overlay').waitFor({ state: 'visible' });
      const peDuring = await iframe.evaluate((el) => getComputedStyle(el).pointerEvents);
      record('Whiteboard active disables iframe pointer events', peDuring === 'none', `pointer-events=${peDuring}`);
      await page.getByTestId('btn-external-annotation').click();
      await page.getByTestId('excalidraw-overlay').waitFor({ state: 'hidden' });
      const peAfter = await iframe.evaluate((el) => getComputedStyle(el).pointerEvents);
      record('Whiteboard closed restores iframe pointer events', peAfter === 'auto', `pointer-events=${peAfter}`);
    }

    await page.screenshot({ path: path.join(OUT_DIR, sample.shot) });
  }

  // 6. Test Ctrl+K global search deduplication & direct external launch
  await page.keyboard.press('Control+k');
  const palette = page.getByTestId('command-palette-modal');
  await palette.waitFor({ state: 'visible' });
  const input = page.getByTestId('command-palette-input');
  await input.fill('builder-optics-ray');
  const suppressedInPalette = await page.getByTestId('palette-item-model:builder-optics-ray').count();
  record('Ctrl+K hides overridden legacy model (builder-optics-ray)', suppressedInPalette === 0, `count=${suppressedInPalette}`);
  await input.fill('黑体辐射');
  await page.getByTestId('palette-item-model:ext:phet:blackbody-spectrum').waitFor({ state: 'visible' });
  record('Ctrl+K finds external Chinese sim (黑体辐射)', true);
  await page.keyboard.press('Escape');
  await palette.waitFor({ state: 'hidden' });

  // 7. Switch back to native exclusive model & verify right parameter panel restores
  await page.getByTestId('rail-btn-catalog').click();
  await sidebar.waitFor({ state: 'visible' });
  await page.getByTestId('catalog-source-filter').selectOption('native');
  await page.getByTestId('model-card-em-induction-double-rod').click();
  await page.getByTestId('right-control-panel').waitFor({ state: 'visible' });
  const extCountAfterReturn = await page.getByTestId('external-sim-stage').count();
  const urlReturned = new URL(page.url());
  record(
    'Return to native model restores right panel & clears ?ext=',
    extCountAfterReturn === 0 && !urlReturned.searchParams.has('ext') && urlReturned.searchParams.get('model') === 'em-induction-double-rod',
    urlReturned.search
  );

  // 8. Verify direct ?ext= URL load
  const extDirectUrl = `${baseUrl}?ext=${encodeURIComponent('ext:ray-optics:internal-reflection')}`;
  await page.goto(extDirectUrl, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('external-sim-stage').waitFor({ state: 'visible' });
  const directStageId = await page.getByTestId('external-sim-stage').getAttribute('data-external-id');
  record('Direct ?ext= URL opens external stage', directStageId === 'ext:ray-optics:internal-reflection', directStageId ?? '');

  // Host error checks
  record('Zero host pageerrors', report.pageErrors.length === 0, report.pageErrors.join(' | '));
  record('Zero host console errors', report.consoleErrors.length === 0, report.consoleErrors.join(' | '));

  await ctx.close();
} catch (err) {
  record('Unhandled test error', false, err instanceof Error ? err.message : String(err));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((r) => server.close(r));
  const failed = report.checks.some((c) => !c.ok);
  report.status = failed ? 'FAIL' : 'PASS';
  fs.writeFileSync(path.join(OUT_DIR, 'v5-browser-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\nV5 Browser Acceptance: ${report.status} (${report.checks.filter((c) => c.ok).length}/${report.checks.length})`);
  if (failed) process.exitCode = 1;
}
