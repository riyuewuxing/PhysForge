// V5.1 real-browser multi-resolution, dual-theme visual acceptance screenshot harness.
// Usage:
//   node scripts/capture-v5-1-visual-audit.mjs                       # run all domains -> before/
//   node scripts/capture-v5-1-visual-audit.mjs --tag=after --domain=A,B
//   node scripts/capture-v5-1-visual-audit.mjs --tag=after --only=conveyor,catalog
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const args = process.argv.slice(2);
const tag = args.find((a) => a.startsWith('--tag='))?.slice('--tag='.length) ?? 'before';
const domainArg = args.find((a) => a.startsWith('--domain='))?.slice('--domain='.length) ?? 'A,B,C,D';
const domains = new Set(domainArg.toUpperCase().split(',').map((s) => s.trim()).filter(Boolean));
const onlyArg = args.find((a) => a.startsWith('--only='))?.slice('--only='.length) ?? '';
const onlyFilters = onlyArg ? onlyArg.split(',').map((s) => s.trim()).filter(Boolean) : null;

const OUT_DIR = path.resolve(ROOT, 'artifacts/v5-1-visual-audit', tag);
fs.mkdirSync(OUT_DIR, { recursive: true });

function shouldCapture(key) {
  if (!onlyFilters) return true;
  return onlyFilters.some((f) => key.includes(f));
}

const manifest = {
  tag,
  timestamp: new Date().toISOString(),
  domains: [...domains],
  shots: [],
  pageErrors: [],
  consoleErrors: [],
};

function recordShot(file, domain, meta, metrics = {}) {
  manifest.shots.push({ file: path.join(tag, file).replaceAll('\\', '/'), domain, ...meta, metrics });
  console.log(`[SHOT] ${domain} | ${file} | ${JSON.stringify(metrics)}`);
}

async function setTheme(page, targetTheme) {
  const current = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'chalkboard');
  if (current === targetTheme) return;
  await page.getByTestId('btn-rail-settings').click();
  await page.getByTestId('btn-rail-theme').waitFor({ state: 'visible' });
  await page.getByTestId('btn-rail-theme').click();
  await page.waitForFunction((t) => document.documentElement.getAttribute('data-theme') === t, targetTheme);
  await page.waitForTimeout(180);
}

async function waitForNativeStage(page) {
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector('[data-testid="declarative-svg-stage"]')) ||
      Boolean(document.querySelector('[data-testid="simulation-canvas"]')) ||
      Boolean(document.querySelector('[data-testid="presentation-stage-area"] canvas')),
    { timeout: 25000 }
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.waitForTimeout(260);
}

async function getPlayLabel(page) {
  const btn = page.getByTestId('btn-play-pause').first();
  if ((await btn.count()) === 0) return '';
  return ((await btn.getAttribute('aria-label')) || (await btn.innerText()) || '').trim();
}

async function ensurePlaying(page) {
  const btn = page.getByTestId('btn-play-pause').first();
  if ((await btn.count()) === 0 || (await btn.isDisabled())) return false;
  const label = await getPlayLabel(page);
  if (/运行|播放|Play/i.test(label)) {
    await btn.click();
    return true;
  }
  return /暂停|Pause/i.test(label);
}

async function ensurePaused(page) {
  const btn = page.getByTestId('btn-play-pause').first();
  if ((await btn.count()) === 0 || (await btn.isDisabled())) return;
  const label = await getPlayLabel(page);
  if (/暂停|Pause/i.test(label)) {
    await btn.click();
  }
}

async function readSimTime(page) {
  return page.evaluate(() => {
    const header = document.querySelector('header')?.innerText ?? '';
    const m = header.match(/t\s*=\s*([0-9.]+)\s*s/);
    if (m) return Number(m[1]);
    return null;
  });
}

async function advanceToTime(page, targetSec, maxWaitMs = 8000) {
  if (targetSec <= 0) {
    await ensurePaused(page);
    return 0;
  }
  await ensurePlaying(page);
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const t = await readSimTime(page);
    if (t !== null && t >= targetSec - 0.04) {
      await ensurePaused(page);
      await page.waitForTimeout(120);
      return await readSimTime(page);
    }
    await page.waitForTimeout(100);
  }
  await ensurePaused(page);
  await page.waitForTimeout(120);
  return await readSimTime(page);
}

async function resetModel(page) {
  await ensurePaused(page);
  const reset = page.getByTestId('btn-reset').first();
  if ((await reset.count()) > 0 && !(await reset.isDisabled())) {
    await reset.click();
    await page.waitForTimeout(180);
  }
}

async function collectSvgMetrics(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-testid="declarative-svg-stage"]');
    const svg = stage?.querySelector('svg');
    if (!stage || !svg) return { svgPresent: false };
    const sr = stage.getBoundingClientRect();
    const texts = [...svg.querySelectorAll('text')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return { t: (el.textContent || '').trim(), x: r.left, y: r.top, w: r.width, h: r.height };
      })
      .filter((b) => b.t && b.w > 2 && b.h > 2);
    const overlaps = [];
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i];
        const b = texts[j];
        const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
        const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (ox > 3 && oy > 3) {
          overlaps.push(`${a.t}<->${b.t}(${Math.round(ox)}x${Math.round(oy)})`);
        }
      }
    }
    const header = document.querySelector('[data-testid="topbar"]');
    const hRect = header ? header.getBoundingClientRect() : null;
    const bodyEls = [...svg.querySelectorAll('[data-v5-primary-body="true"]')];
    const oobBodies = [];
    for (const el of bodyEls) {
      const b = el.getBoundingClientRect();
      const cx = b.left - sr.left + b.width / 2;
      const cy = b.top - sr.top + b.height / 2;
      if (cx < 40 || cx > sr.width - 260 || cy < 40 || cy > sr.height - 60) {
        oobBodies.push(`${el.getAttribute('data-body-id') ?? 'body'}(${Math.round(cx)},${Math.round(cy)})`);
      }
    }
    return {
      svgPresent: true,
      stageW: Math.round(sr.width),
      stageH: Math.round(sr.height),
      topbarH: hRect ? Math.round(hRect.height) : null,
      textCount: texts.length,
      textOverlapCount: overlaps.length,
      textOverlaps: overlaps.slice(0, 6),
      oobBodies,
      hasBadNum: /\b(NaN|Infinity|-Infinity)\b/.test(document.body.innerText),
      docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      docOverflowY: document.documentElement.scrollHeight > window.innerHeight + 1,
    };
  });
}

async function collectTopbarMetrics(page, selector = '[data-testid="topbar"]') {
  return page.evaluate((sel) => {
    const bar = document.querySelector(sel);
    if (!bar) return { present: false };
    const br = bar.getBoundingClientRect();
    const btns = [...bar.querySelectorAll('button, a')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    const clippedBtns = btns
      .filter((el) => el.getBoundingClientRect().right > br.right + 2 || el.getBoundingClientRect().bottom > br.bottom + 2)
      .map((el) => (el.textContent || el.getAttribute('aria-label') || '').trim());
    const wrappedBtns = btns
      .filter((el) => el.getBoundingClientRect().height > 44)
      .map((el) => (el.textContent || el.getAttribute('aria-label') || '').trim());
    const h1 = bar.querySelector('h1, h2, [data-testid="external-sim-title"], .truncate');
    const titleW = h1 ? Math.round(h1.getBoundingClientRect().width) : null;
    const titleText = h1 ? (h1.textContent || '').trim().slice(0, 30) : '';
    return {
      present: true,
      barW: Math.round(br.width),
      barH: Math.round(br.height),
      scrollOverflowX: bar.scrollWidth > bar.clientWidth + 2,
      clippedBtns,
      wrappedBtns,
      titleW,
      titleText,
    };
  }, selector);
}

async function collectCatalogMetrics(page) {
  return page.evaluate(() => {
    const sidebar = document.querySelector('[data-testid="left-catalog-sidebar"]');
    if (!sidebar) return { present: false };
    const sr = sidebar.getBoundingClientRect();
    const cards = [...sidebar.querySelectorAll('[data-testid^="model-card-"], [data-testid^="external-card-"]')];
    const scrollParent = cards[0]?.parentElement;
    let listContainer = scrollParent;
    while (listContainer && listContainer !== sidebar) {
      const ov = getComputedStyle(listContainer).overflowY;
      if (ov === 'auto' || ov === 'scroll') break;
      listContainer = listContainer.parentElement;
    }
    const lr = listContainer && listContainer !== sidebar ? listContainer.getBoundingClientRect() : null;
    const visibleCards = lr
      ? cards.filter((c) => {
          const r = c.getBoundingClientRect();
          return r.bottom > lr.top + 8 && r.top < lr.bottom - 8;
        }).length
      : 0;
    return {
      present: true,
      drawerW: Math.round(sr.width),
      drawerH: Math.round(sr.height),
      listH: lr ? Math.round(lr.height) : null,
      listRatio: lr ? Number((lr.height / Math.max(1, sr.height)).toFixed(3)) : null,
      totalCardsInDom: cards.length,
      visibleCards,
    };
  });
}

async function collectExternalScrollMetrics(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-testid="external-sim-stage"]');
    const iframe = document.querySelector('[data-testid="external-sim-iframe"]');
    const mainParent = iframe?.parentElement;
    const sr = stage?.getBoundingClientRect();
    const ir = iframe?.getBoundingClientRect();
    return {
      docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
      docOverflowY: document.documentElement.scrollHeight > window.innerHeight + 1,
      stageOverflowY: stage ? stage.scrollHeight > stage.clientHeight + 2 : false,
      parentOverflowY: mainParent ? mainParent.scrollHeight > mainParent.clientHeight + 2 : false,
      stageH: sr ? Math.round(sr.height) : null,
      iframeW: ir ? Math.round(ir.width) : null,
      iframeH: ir ? Math.round(ir.height) : null,
      iframeSrc: iframe?.getAttribute('src') ?? '',
    };
  });
}

async function runDomainA(browser, baseUrl) {
  console.log('\n=== DOMAIN A: 5 V5 Declarative SVG Flagships ===');
  const plans = [
    {
      model: 'mech-block-conveyor',
      short: 'conveyor',
      shots: [
        { key: 'h_t0', w: 1440, h: 900, theme: 'chalkboard', preset: 'conveyor-horizontal-startup', t: 0 },
        { key: 'h_t2.5', w: 1440, h: 900, theme: 'chalkboard', preset: 'conveyor-horizontal-startup', t: 2.5 },
        { key: 'inc37_t2.5', w: 1440, h: 900, theme: 'chalkboard', preset: 'conveyor-inclined-downward-break', t: 2.5 },
        { key: 'plank_t2.0', w: 1440, h: 900, theme: 'chalkboard', preset: 'plank-smooth-ground-momentum', t: 2.0 },
        { key: 'proj_t1.5', w: 1440, h: 900, theme: 'projector', preset: 'conveyor-horizontal-startup', t: 1.5 },
        { key: '1280_t1.5', w: 1280, h: 720, theme: 'chalkboard', preset: 'conveyor-horizontal-startup', t: 1.5 },
        { key: '1920_t1.5', w: 1920, h: 1080, theme: 'chalkboard', preset: 'conveyor-horizontal-startup', t: 1.5 },
      ],
    },
    {
      model: 'gk-em-particle-magnetic-boundary',
      short: 'mag-boundary',
      shots: [
        { key: 'scale_t1.5', w: 1440, h: 900, theme: 'chalkboard', preset: 'scaling-critical-tangent', t: 1.5 },
        { key: 'rotate_t1.5', w: 1440, h: 900, theme: 'chalkboard', preset: 'rotating-circle-envelope', t: 1.5 },
        { key: 'focus_t1.5', w: 1440, h: 900, theme: 'chalkboard', preset: 'magnetic-focusing-exact', t: 1.5 },
        { key: 'proj_t1.5', w: 1440, h: 900, theme: 'projector', preset: 'scaling-critical-tangent', t: 1.5 },
        { key: '1280_t1.5', w: 1280, h: 720, theme: 'chalkboard', preset: 'scaling-critical-tangent', t: 1.5 },
        { key: '1920_t1.5', w: 1920, h: 1080, theme: 'chalkboard', preset: 'scaling-critical-tangent', t: 1.5 },
      ],
    },
    {
      model: 'gk-mech-instant-cut-acceleration',
      short: 'instant-cut',
      shots: [
        { key: 'before_cut', w: 1440, h: 900, theme: 'chalkboard', preset: 'spring-top-rope-bottom', t: 0, action: 'none' },
        { key: 'after_cut_0p', w: 1440, h: 900, theme: 'chalkboard', preset: 'spring-top-rope-bottom', t: 0, action: 'cut' },
        { key: 'after_cut_t0.8', w: 1440, h: 900, theme: 'chalkboard', preset: 'spring-top-rope-bottom', t: 0.8, action: 'cut-play' },
        { key: 'proj_0p', w: 1440, h: 900, theme: 'projector', preset: 'spring-top-rope-bottom', t: 0, action: 'cut' },
        { key: '1280_0p', w: 1280, h: 720, theme: 'chalkboard', preset: 'spring-top-rope-bottom', t: 0, action: 'cut' },
        { key: '1920_0p', w: 1920, h: 1080, theme: 'chalkboard', preset: 'spring-top-rope-bottom', t: 0, action: 'cut' },
      ],
    },
    {
      model: 'gk-em-three-stage-combo-field',
      short: 'three-stage',
      shots: [
        { key: 'std_t0', w: 1440, h: 900, theme: 'chalkboard', preset: 'standard-three-stage', t: 0 },
        { key: 'std_t1.2', w: 1440, h: 900, theme: 'chalkboard', preset: 'standard-three-stage', t: 1.2 },
        { key: 'crit_t1.2', w: 1440, h: 900, theme: 'chalkboard', preset: 'critical-tangent-bmin', t: 1.2 },
        { key: 'proj_t1.2', w: 1440, h: 900, theme: 'projector', preset: 'standard-three-stage', t: 1.2 },
        { key: '1280_t1.2', w: 1280, h: 720, theme: 'chalkboard', preset: 'standard-three-stage', t: 1.2 },
        { key: '1920_t1.2', w: 1920, h: 1080, theme: 'chalkboard', preset: 'standard-three-stage', t: 1.2 },
      ],
    },
    {
      model: 'gk-mech-collision-spring-energy',
      short: 'col-spring',
      shots: [
        { key: 'pre_t0.15', w: 1440, h: 900, theme: 'chalkboard', preset: 'elastic-free-epmax', t: 0.15 },
        { key: 'epmax_t0.38', w: 1440, h: 900, theme: 'chalkboard', preset: 'elastic-free-epmax', t: 0.38 },
        { key: 'epmax_t1.1', w: 1440, h: 900, theme: 'chalkboard', preset: 'elastic-free-epmax', t: 1.1 },
        { key: 'wall_t1.2', w: 1440, h: 900, theme: 'chalkboard', preset: 'wall-spring-rebound', t: 1.2 },
        { key: 'proj_t1.0', w: 1440, h: 900, theme: 'projector', preset: 'elastic-free-epmax', t: 1.0 },
        { key: '1280_t1.0', w: 1280, h: 720, theme: 'chalkboard', preset: 'elastic-free-epmax', t: 1.0 },
        { key: '1920_t1.0', w: 1920, h: 1080, theme: 'chalkboard', preset: 'elastic-free-epmax', t: 1.0 },
      ],
    },
  ];

  for (const plan of plans) {
    for (const s of plan.shots) {
      const file = `A_${plan.short}_${s.key}.png`;
      if (!shouldCapture(file) && !shouldCapture(plan.short) && !shouldCapture(plan.model)) continue;
      const ctx = await browser.newContext({
        viewport: { width: s.w, height: s.h },
        locale: 'zh-CN',
        deviceScaleFactor: 1,
        serviceWorkers: 'block',
      });
      const page = await ctx.newPage();
      page.setDefaultTimeout(20000);
      page.on('pageerror', (e) => manifest.pageErrors.push(`${file}: ${e.message}`));
      page.on('console', (m) => {
        if (m.type() === 'error') manifest.consoleErrors.push(`${file}: ${m.text()}`);
      });
      try {
        await page.goto(`${baseUrl}?model=${encodeURIComponent(plan.model)}`, { waitUntil: 'domcontentloaded' });
        await waitForNativeStage(page);
        if (s.preset) {
          const sel = page.getByTestId('preset-select');
          await sel.waitFor({ state: 'visible' });
          await sel.selectOption(s.preset);
          await page.waitForTimeout(180);
        }
        await setTheme(page, s.theme);
        await resetModel(page);
        let simT = 0;
        if (s.action === 'cut') {
          await page.getByTestId('v5-btn-cut-toggle').click();
          await page.waitForTimeout(220);
          simT = await readSimTime(page);
        } else if (s.action === 'cut-play') {
          await page.getByTestId('v5-btn-cut-toggle').click();
          await page.waitForTimeout(100);
          simT = await advanceToTime(page, s.t, 6000);
        } else if (s.t > 0) {
          simT = await advanceToTime(page, s.t, 8000);
        }
        const metrics = await collectSvgMetrics(page);
        metrics.simT = simT;
        metrics.topbar = await collectTopbarMetrics(page);
        await page.screenshot({ path: path.join(OUT_DIR, file) });
        recordShot(file, 'A', { model: plan.model, viewport: `${s.w}x${s.h}`, theme: s.theme, preset: s.preset, targetT: s.t }, metrics);
      } catch (err) {
        console.error(`[ERR] ${file}: ${err.message}`);
        recordShot(file, 'A', { model: plan.model, error: err.message });
      } finally {
        await ctx.close();
      }
    }
  }
}

async function runDomainB(browser, baseUrl) {
  console.log('\n=== DOMAIN B: V5 Shell UI Components ===');
  const configs = [
    { w: 1280, h: 720, theme: 'chalkboard', label: '1280_dark' },
    { w: 1280, h: 720, theme: 'projector', label: '1280_proj' },
    { w: 1440, h: 900, theme: 'chalkboard', label: '1440_dark' },
    { w: 1440, h: 900, theme: 'projector', label: '1440_proj' },
  ];

  for (const cfg of configs) {
    const ctx = await browser.newContext({
      viewport: { width: cfg.w, height: cfg.h },
      locale: 'zh-CN',
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror', (e) => manifest.pageErrors.push(`B_${cfg.label}: ${e.message}`));
    try {
      await page.goto(`${baseUrl}?model=mech-block-conveyor`, { waitUntil: 'domcontentloaded' });
      await waitForNativeStage(page);
      await setTheme(page, cfg.theme);

      // B1: Catalog drawer
      const fCat = `B_catalog_${cfg.label}.png`;
      if (shouldCapture(fCat) || shouldCapture('catalog')) {
        await page.getByTestId('rail-btn-catalog').click();
        await page.getByTestId('left-catalog-sidebar').waitFor({ state: 'visible' });
        await page.waitForTimeout(300);
        const catMetrics = await collectCatalogMetrics(page);
        await page.screenshot({ path: path.join(OUT_DIR, fCat) });
        recordShot(fCat, 'B', { component: 'CatalogPage', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme }, catMetrics);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(180);
        if (await page.getByTestId('left-catalog-sidebar').isVisible().catch(() => false)) {
          await page.getByTestId('rail-btn-catalog').click();
          await page.waitForTimeout(180);
        }
      }

      // B2: Native topbar + ModelGuideDrawer (all 4 tabs on 1440_dark & 1440_proj, 'all' & 'formulas' on 1280)
      const fGuideAll = `B_guide_all_${cfg.label}.png`;
      const needGuide = shouldCapture('guide') || shouldCapture(fGuideAll);
      if (needGuide) {
        const topMetrics = await collectTopbarMetrics(page, '[data-testid="topbar"]');
        await page.getByTestId('btn-model-guide').click();
        await page.getByTestId('model-guide-modal').waitFor({ state: 'visible' });
        await page.waitForTimeout(350);
        await page.screenshot({ path: path.join(OUT_DIR, fGuideAll) });
        recordShot(fGuideAll, 'B', { component: 'ModelGuideDrawer:all', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme }, { topbar: topMetrics });

        const tabs = cfg.w === 1440 ? ['formulas', 'derivation', 'classroom'] : ['formulas'];
        for (const tabId of tabs) {
          const ft = `B_guide_${tabId}_${cfg.label}.png`;
          await page.getByTestId(`guide-tab-${tabId}`).click();
          await page.waitForTimeout(250);
          await page.screenshot({ path: path.join(OUT_DIR, ft) });
          recordShot(ft, 'B', { component: `ModelGuideDrawer:${tabId}`, viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme });
        }
        await page.keyboard.press('Escape');
        await page.getByTestId('model-guide-modal').waitFor({ state: 'hidden' });
      }

      // B3: Custom import modal (capture on 1280_dark and 1440_proj and 1440_dark)
      const fImp = `B_import_modal_${cfg.label}.png`;
      if (shouldCapture(fImp) || shouldCapture('import')) {
        if (cfg.w === 1280 || cfg.theme === 'projector' || cfg.w === 1440) {
          await page.getByTestId('rail-btn-catalog').click();
          await page.getByTestId('left-catalog-sidebar').waitFor({ state: 'visible' });
          await page.getByTestId('btn-open-custom-import').click();
          await page.getByTestId('custom-sim-import-modal').waitFor({ state: 'visible' });
          await page.waitForTimeout(250);
          await page.screenshot({ path: path.join(OUT_DIR, fImp) });
          recordShot(fImp, 'B', { component: 'CustomSimImportModal', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme });
          await page.keyboard.press('Escape');
          await page.waitForTimeout(180);
          if (await page.getByTestId('custom-sim-import-modal').isVisible().catch(() => false)) {
            await page.getByRole('button', { name: '关闭导入弹窗' }).click();
            await page.waitForTimeout(150);
          }
          if (await page.getByTestId('left-catalog-sidebar').isVisible().catch(() => false)) {
            await page.getByTestId('rail-btn-catalog').click();
            await page.waitForTimeout(150);
          }
        }
      }

      // B4: External sim topbar + glossary popover + guide modal
      const fExtBar = `B_ext_topbar_${cfg.label}.png`;
      const fExtGloss = `B_ext_glossary_${cfg.label}.png`;
      const fExtGuide = `B_ext_guide_${cfg.label}.png`;
      if (shouldCapture('ext_') || shouldCapture('topbar') || shouldCapture('glossary') || shouldCapture(fExtBar)) {
        await page.goto(`${baseUrl}?ext=${encodeURIComponent('ext:falstad:circuit-rlc')}`, { waitUntil: 'domcontentloaded' });
        await page.getByTestId('external-sim-stage').waitFor({ state: 'visible' });
        await setTheme(page, cfg.theme);
        await page.waitForTimeout(1200);
        const extTop = await collectTopbarMetrics(page, '[data-testid="external-sim-topbar"]');
        const scrollM = await collectExternalScrollMetrics(page);
        await page.screenshot({ path: path.join(OUT_DIR, fExtBar) });
        recordShot(fExtBar, 'B', { component: 'ExternalSimTopbar', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme }, { topbar: extTop, scroll: scrollM });

        await page.getByTestId('btn-external-glossary').click();
        await page.getByTestId('external-glossary-popover').waitFor({ state: 'visible' });
        await page.waitForTimeout(220);
        await page.screenshot({ path: path.join(OUT_DIR, fExtGloss) });
        recordShot(fExtGloss, 'B', { component: 'ExternalGlossaryPopover', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme });
        await page.keyboard.press('Escape');
        await page.getByTestId('external-glossary-popover').waitFor({ state: 'hidden' });

        await page.getByTestId('btn-external-guide').click();
        await page.getByTestId('external-sim-guide-modal').waitFor({ state: 'visible' });
        await page.waitForTimeout(250);
        await page.screenshot({ path: path.join(OUT_DIR, fExtGuide) });
        recordShot(fExtGuide, 'B', { component: 'ExternalGuideModal', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme });
        await page.keyboard.press('Escape');
        await page.getByTestId('external-sim-guide-modal').waitFor({ state: 'hidden' });
      }

      // B5: Excalidraw whiteboard overlay over external sim (capture on 1440_dark & 1280_dark)
      const fWb = `B_ext_whiteboard_${cfg.label}.png`;
      if ((cfg.theme === 'chalkboard') && (shouldCapture('whiteboard') || shouldCapture(fWb))) {
        await page.goto(`${baseUrl}?ext=${encodeURIComponent('ext:phet:faradays-electromagnetic-lab')}`, { waitUntil: 'domcontentloaded' });
        await page.getByTestId('external-sim-stage').waitFor({ state: 'visible' });
        await setTheme(page, cfg.theme);
        await page.waitForTimeout(800);
        await page.getByTestId('btn-external-annotation').click();
        await page.getByTestId('excalidraw-overlay').waitFor({ state: 'visible' });
        await page.waitForTimeout(1600);
        await page.screenshot({ path: path.join(OUT_DIR, fWb) });
        recordShot(fWb, 'B', { component: 'ExcalidrawOverlay', viewport: `${cfg.w}x${cfg.h}`, theme: cfg.theme });
      }
    } catch (err) {
      console.error(`[ERR] Domain B ${cfg.label}: ${err.message}`);
    } finally {
      await ctx.close();
    }
  }
}

async function runDomainC(browser, baseUrl) {
  console.log('\n=== DOMAIN C: 4 Open-Source External iframe Sims ===');
  const items = [
    { id: 'ext:phet:faradays-electromagnetic-lab', short: 'phet_faraday', waitMs: 14000 },
    { id: 'ext:phet:forces-and-motion-basics', short: 'phet_forces', waitMs: 12000 },
    { id: 'ext:ray-optics:sandbox', short: 'rayoptics_sandbox', waitMs: 10000 },
    { id: 'ext:ray-optics:internal-reflection', short: 'rayoptics_tir', waitMs: 10000 },
    { id: 'ext:falstad:circuit-rlc', short: 'falstad_rlc', waitMs: 10000 },
    { id: 'ext:falstad:ripple', short: 'falstad_ripple', waitMs: 12000 },
    { id: 'ext:falstad:interference', short: 'falstad_interference', waitMs: 14000 },
    { id: 'ext:myphysicslab:pendulum-double-pendulum', short: 'mpl_double_pendulum', waitMs: 9000 },
    { id: 'ext:myphysicslab:springs-single-spring', short: 'mpl_single_spring', waitMs: 9000 },
  ];

  for (const it of items) {
    const file = `C_${it.short}.png`;
    if (!shouldCapture(file) && !shouldCapture(it.short) && !shouldCapture(it.id)) continue;
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(30000);
    page.on('pageerror', (e) => manifest.pageErrors.push(`${file}: ${e.message}`));
    try {
      await page.goto(`${baseUrl}?ext=${encodeURIComponent(it.id)}`, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('external-sim-stage').waitFor({ state: 'visible' });
      // Wait for loading overlay to disappear (or timeout gracefully)
      await page.getByTestId('external-sim-loading').waitFor({ state: 'hidden', timeout: 22000 }).catch(() => {});
      await page.waitForTimeout(it.waitMs);
      const metrics = await collectExternalScrollMetrics(page);
      metrics.topbar = await collectTopbarMetrics(page, '[data-testid="external-sim-topbar"]');
      await page.screenshot({ path: path.join(OUT_DIR, file) });
      recordShot(file, 'C', { extId: it.id, viewport: '1440x900', theme: 'chalkboard' }, metrics);
    } catch (err) {
      console.error(`[ERR] ${file}: ${err.message}`);
      recordShot(file, 'C', { extId: it.id, error: err.message });
    } finally {
      await ctx.close();
    }
  }
}

async function runDomainD(browser, baseUrl) {
  console.log('\n=== DOMAIN D: 12 High-Frequency Native Exclusive Models ===');
  const models = [
    'em-induction-double-rod',
    'builder-composite-em-field',
    'wave-vibration-coupling',
    'em-3d-magnetic-fields',
    'mech-kinematics-chase',
    'mech-dynamic-equilibrium',
    'mech-vertical-circular',
    'mech-spring-separation',
    'thermo-piston-gas-laws',
    'tb-b1-apparent-weight',
    'tb-b1-kinematics-graphs',
    'tb-b2-work-power-vehicle',
  ];

  for (const model of models) {
    const file = `D_${model}.png`;
    if (!shouldCapture(file) && !shouldCapture(model)) continue;
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'zh-CN',
      deviceScaleFactor: 1,
      serviceWorkers: 'block',
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(25000);
    page.on('pageerror', (e) => manifest.pageErrors.push(`${file}: ${e.message}`));
    try {
      await page.goto(`${baseUrl}?model=${encodeURIComponent(model)}`, { waitUntil: 'domcontentloaded' });
      await waitForNativeStage(page);
      const simT = await advanceToTime(page, 1.5, 4500);
      await page.waitForTimeout(180);
      const metrics = await page.evaluate(() => ({
        hasBadNum: /\b(NaN|Infinity|-Infinity)\b/.test(document.body.innerText),
        docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
        docOverflowY: document.documentElement.scrollHeight > window.innerHeight + 1,
      }));
      metrics.simT = simT;
      metrics.topbar = await collectTopbarMetrics(page, '[data-testid="topbar"]');
      await page.screenshot({ path: path.join(OUT_DIR, file) });
      recordShot(file, 'D', { model, viewport: '1440x900', theme: 'chalkboard' }, metrics);
    } catch (err) {
      console.error(`[ERR] ${file}: ${err.message}`);
      recordShot(file, 'D', { model, error: err.message });
    } finally {
      await ctx.close();
    }
  }
}

let browser;
let server;
try {
  browser = await launchBrowser();
  const s = await startDistServer();
  server = s.server;
  const baseUrl = `${s.origin}/PhysForge/`;
  if (domains.has('A')) await runDomainA(browser, baseUrl);
  if (domains.has('B')) await runDomainB(browser, baseUrl);
  if (domains.has('C')) await runDomainC(browser, baseUrl);
  if (domains.has('D')) await runDomainD(browser, baseUrl);
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((r) => server.close(r));
  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const byFile = new Map((prev.shots ?? []).map((s) => [s.file, s]));
      for (const s of manifest.shots) byFile.set(s.file, s);
      manifest.shots = [...byFile.values()];
      manifest.domains = [...new Set([...(prev.domains ?? []), ...manifest.domains])];
      manifest.pageErrors = [...new Set([...(prev.pageErrors ?? []), ...manifest.pageErrors])];
      manifest.consoleErrors = [...new Set([...(prev.consoleErrors ?? []), ...manifest.consoleErrors])];
    } catch {}
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\nDone (${tag}): ${manifest.shots.length} screenshots in manifest, pageErrors=${manifest.pageErrors.length}, consoleErrors=${manifest.consoleErrors.length}`);
  console.log(`Manifest: ${manifestPath}`);
}
