/**
 * R17/R18 Track C2: R5 Table-F cross-host quantitative, perturbation & real browser SVG download verification for C02 & C09.
 * - C02 (comp-chaos-normal-coriolis): twin replay determinism + fine-step agreement + 0.1 deg divergence + 30s drift + Web/offline parity + disk SVG download comparison
 * - C09 (comp-three-body-gravity): equal-mass r=0.14 contact vs independent 30720 Hz RK4 reference (0.6860963958795461) + 2-3 first hit & post-halt idempotence + reduced time display + Web/offline parity + disk SVG download comparison
 * - Supports --negative-bad-primitive to verify tampered SVG circle coordinates fail explicitly.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const batch = arg('batch');
const negativeBadPrimitive = process.argv.includes('--negative-bad-primitive');
if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');

const repoRoot = process.cwd();
const sliceDir = path.resolve('artifacts/v6', batch, 'singlefile');
const dlDir = path.resolve('artifacts/v6', batch, 'downloads');
const distDir = path.resolve('apps/web/dist');
const outPath = path.resolve('artifacts/v6', batch, negativeBadPrimitive ? 'r17-c02-c09-bad-primitive-negative.json' : 'r17-c02-c09.json');
fs.mkdirSync(dlDir, { recursive: true });
fs.mkdirSync(path.dirname(outPath), { recursive: true });

function parseSvgCircles(svgText) {
  const circles = [];
  const re = /<circle\b([^>]*?)\/>/g;
  let m;
  while ((m = re.exec(svgText)) !== null) {
    const attrs = m[1];
    const get = (k) => {
      const am = attrs.match(new RegExp(`\\b${k}="([^"]+)"`));
      return am ? Number(am[1]) : NaN;
    };
    circles.push([get('cx'), get('cy'), get('r')]);
  }
  return circles;
}

function expectedSvgCirclesFromIr(ir) {
  const v = ir.viewBox;
  const scale = Math.min((ir.width - 56) / (v.maxX - v.minX), (ir.height - 56) / (v.maxY - v.minY));
  return ir.primitives
    .filter((x) => x.kind === 'circle')
    .map((x) => [
      ir.width / 2 + (x.cx - (v.maxX + v.minX) / 2) * scale,
      ir.height / 2 - (x.cy - (v.maxY + v.minY) / 2) * scale,
      x.r * scale,
    ]);
}

function compareCircles(expected, actual, tol = 0.005) {
  if (expected.length === 0 || expected.length !== actual.length) {
    return { ok: false, maxDiff: Infinity, expectedCount: expected.length, actualCount: actual.length, reason: 'circle-count-mismatch' };
  }
  let maxDiff = 0;
  for (let i = 0; i < expected.length; i++) {
    for (let j = 0; j < 3; j++) {
      const d = Math.abs(expected[i][j] - actual[i][j]);
      if (!Number.isFinite(d)) return { ok: false, maxDiff: Infinity, expectedCount: expected.length, actualCount: actual.length, reason: 'non-finite-coordinate' };
      if (d > maxDiff) maxDiff = d;
    }
  }
  return { ok: maxDiff <= tol, maxDiff, expectedCount: expected.length, actualCount: actual.length, reason: maxDiff <= tol ? null : `max-diff-${maxDiff.toFixed(4)}-exceeds-${tol}` };
}

const require = createRequire(path.join(repoRoot, 'apps/web/package.json'));
const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
const viteSrv = await createServer({
  root: repoRoot,
  configFile: false,
  cacheDir: path.join(dlDir, '.vite-cache'),
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  ssr: { optimizeDeps: { noDiscovery: true, include: [] } },
  appType: 'custom',
  logLevel: 'warn',
});

let server;
let browser;
const report = { batch, negativeBadPrimitive, c02: null, c09: null, quantitative: null, svgDownloads: [], errors: [], ok: false };

try {
  // 1. Quantitative checks directly against engine SSR modules
  const { loadSimulationById } = await viteSrv.ssrLoadModule('/simulations/catalog.ts');
  const { resolvePluginParams } = await viteSrv.ssrLoadModule('/packages/sim-sdk/src/index.ts');

  const c02Plugin = await loadSimulationById('comp-chaos-normal-coriolis');
  const c02Params = resolvePluginParams(c02Plugin.paramSchema, c02Plugin.presets[0].params);
  const runC02 = (p, hz, secs) => {
    let s = c02Plugin.engine.createInitialState(p);
    for (let i = 0; i < hz * secs; i++) s = c02Plugin.engine.step(s, p, 1 / hz).nextState;
    return s;
  };
  const c02A = runC02(c02Params, 240, 1);
  const c02Rep = runC02(c02Params, 240, 1);
  const c02Fine = runC02(c02Params, 960, 1);
  const c02Twin = runC02({ ...c02Params, theta1Deg: c02Params.theta1Deg + 0.1 }, 240, 1);
  const c02Dist = (s) => Math.hypot(...s.dpState.map((x, i) => x - c02A.dpState[i]));
  const c02Long = runC02(c02Params, 240, 30);

  const c09Plugin = await loadSimulationById('comp-three-body-gravity');
  const c09RefTime = 0.6860963958795461;
  const c09Params = { scenario: 'close-encounter', m1: 1, m2: 1, m3: 1, collisionRadius: 0.14 };
  let c09S = c09Plugin.engine.createInitialState(c09Params);
  for (let i = 0; i < 240 * 2; i++) {
    const r = c09Plugin.engine.step(c09S, c09Params, 1 / 240);
    c09S = r.nextState;
    if (r.halt) break;
  }
  const [cu, cv] = c09S.collidedPair.split('-').map((idx) => c09S.bodies[Number(idx) - 1]);
  const c09Gap = Math.hypot(cu.x - cv.x, cu.y - cv.y);

  // Symmetric 2-3 first contact + post-halt idempotence
  const bodies23 = [
    { x: -10, y: 0, vx: 0, vy: 0 },
    { x: 0, y: -0.1, vx: 0, vy: 0.5 },
    { x: 0, y: 0.1, vx: 0, vy: -0.5 },
  ];
  let pairOk = true;
  const pairRows = [];
  for (const hz of [240, 960]) {
    let ps = {
      ...c09Plugin.engine.createInitialState(c09Params),
      bodies: bodies23,
      trails: bodies23.map(({ x, y }) => [{ x, y }]),
      comX: -10 / 3,
      comY: 0,
      px: 0,
      py: 0,
    };
    let row = null;
    for (let i = 0; i < hz; i++) {
      const st = c09Plugin.engine.step(ps, c09Params, 1 / hz);
      ps = st.nextState;
      if (st.halt) {
        const again = c09Plugin.engine.step(ps, c09Params, 1 / hz);
        const gap = Math.hypot(ps.bodies[1].x - ps.bodies[2].x, ps.bodies[1].y - ps.bodies[2].y);
        row = { hz, t: ps.t, pair: ps.collidedPair, gap, advanceAfterHalt: again.advancedTime, eventsAfterHalt: again.events.length };
        if (ps.collidedPair !== '2-3' || Math.abs(gap - 0.14) > 1e-9 || again.advancedTime !== 0 || again.events.length !== 0) pairOk = false;
        break;
      }
    }
    if (!row) pairOk = false;
    pairRows.push(row);
  }

  report.quantitative = {
    c02: {
      repeatDiff: c02Dist(c02Rep),
      fineDiff: c02Dist(c02Fine),
      twinDivergence: c02Dist(c02Twin),
      drift30s: c02Long.dpMaxRelDrift,
      ok: c02Dist(c02Rep) === 0 && c02Dist(c02Fine) < 1e-7 && c02Dist(c02Twin) > 0.01 && c02Long.dpMaxRelDrift < 1e-8,
    },
    c09: {
      rk4RefTime: c09RefTime,
      actualTime: c09S.t,
      timeErr: Math.abs(c09S.t - c09RefTime),
      pair: c09S.collidedPair,
      gap: c09Gap,
      pair23Rows: pairRows,
      ok: Math.abs(c09S.t - c09RefTime) < 1e-6 && Math.abs(c09Gap - 0.14) < 1e-9 && pairOk,
    },
  };

  // 2. Web + Offline parity + Real SVG download to disk
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
    '.json': 'application/json', '.wasm': 'application/wasm',
  };
  server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    let rel = urlPath.startsWith('/PhysForge/') ? urlPath.slice('/PhysForge/'.length) : urlPath.slice(1);
    if (!rel || rel.endsWith('/')) rel = 'index.html';
    let filePath = path.join(distDir, rel);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(distDir, 'index.html');
    res.setHeader('Content-Type', MIME[path.extname(filePath)] || 'application/octet-stream');
    res.end(fs.readFileSync(filePath));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}/PhysForge/`;

  const fallbackChrome = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackChrome) ? fallbackChrome : undefined),
  });

  const downloadAndCompareSvg = async (page, label, plugin, presetParams, stepsCount) => {
    await page.locator('[data-testid="btn-export-studio"]').click();
    await page.waitForSelector('[data-testid="btn-download-svg"]', { timeout: 5000 });
    const dlPromise = page.waitForEvent('download', { timeout: 10000 });
    await page.locator('[data-testid="btn-download-svg"]').click();
    const download = await dlPromise;
    const targetFile = path.join(dlDir, `${label}${negativeBadPrimitive ? '-tampered' : ''}.svg`);
    await download.saveAs(targetFile);
    await page.locator('[data-testid="btn-close-export-studio"]').click();
    await page.waitForTimeout(80);

    let svgText = fs.readFileSync(targetFile, 'utf8');
    if (negativeBadPrimitive && label === 'c02-step6') {
      // Deliberately corrupt first circle cx by +1.5 px to verify rejection
      svgText = svgText.replace(/(<circle\b[^>]*\bcx=")([0-9.-]+)(")/, (_, pre, val, post) => `${pre}${Number(val) + 1.5}${post}`);
      fs.writeFileSync(targetFile, svgText, 'utf8');
    }
    const diskSha256 = crypto.createHash('sha256').update(fs.readFileSync(targetFile)).digest('hex').toUpperCase();
    const actualCircles = parseSvgCircles(svgText);

    let s = plugin.engine.createInitialState(presetParams);
    for (let i = 0; i < stepsCount * 4; i++) s = plugin.engine.step(s, presetParams, 1 / 240).nextState;
    const ir = plugin.exportDiagramIR(s, presetParams);
    const expectedCircles = expectedSvgCirclesFromIr(ir);
    const cmp = compareCircles(expectedCircles, actualCircles, 0.005);

    const row = {
      label,
      modelId: plugin.meta.id,
      steps: stepsCount,
      simTime: s.t,
      filePath: path.relative(repoRoot, targetFile).replace(/\\/g, '/'),
      bytes: fs.statSync(targetFile).size,
      sha256: diskSha256,
      ...cmp,
    };
    report.svgDownloads.push(row);
    return row;
  };

  // C02
  {
    const webCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true, serviceWorkers: 'block' });
    const webPage = await webCtx.newPage();
    webPage.on('pageerror', (e) => report.errors.push(`c02-web:${e.message}`));
    await webPage.goto(`${baseUrl}?experiment=exp-c02-chaos-double-pendulum`, { waitUntil: 'load' });
    await webPage.waitForTimeout(350);
    const svg0 = await downloadAndCompareSvg(webPage, 'c02-step0', c02Plugin, c02Params, 0);
    const stepBtn = webPage.locator('[data-testid="btn-step"]');
    for (let i = 0; i < 6; i++) {
      await stepBtn.click();
      await webPage.waitForTimeout(60);
    }
    const svg6 = await downloadAndCompareSvg(webPage, 'c02-step6', c02Plugin, c02Params, 6);
    const webText = await webPage.evaluate(() => document.body.innerText);
    const hasModelC02 = webText.includes('双摆') || webText.includes('混沌');
    await webCtx.close();

    const offCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const offPage = await offCtx.newPage();
    offPage.on('pageerror', (e) => report.errors.push(`c02-off:${e.message}`));
    await offPage.goto(pathToFileURL(path.join(sliceDir, 'comp-chaos-normal-coriolis.html')).href, { waitUntil: 'load' });
    await offPage.waitForTimeout(260);
    const offStep = offPage.locator('[data-testid="btn-step"], [data-testid="sf-step"]').or(offPage.locator('button').filter({ hasText: /^单步$/ })).first();
    for (let i = 0; i < 6; i++) {
      await offStep.click();
      await offPage.waitForTimeout(60);
    }
    const offSnap = await offPage.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
    const offText = await offPage.evaluate(() => document.body.innerText);
    await offCtx.close();

    report.c02 = {
      webHasTopic: hasModelC02,
      webTimeFound: /t\s*=\s*0\.10/.test(webText),
      offSimTime: offSnap?.simTime ?? null,
      offHasEnergyOrTwin: offText.includes('E') || offText.includes('双摆') || offText.includes('Δ'),
      svgDownloadOk: svg0.ok && svg6.ok,
      ok: hasModelC02 && /t\s*=\s*0\.10/.test(webText) && Math.abs((offSnap?.simTime ?? 0) - 0.1) < 1e-3 && svg0.ok && svg6.ok,
    };
  }

  // C09
  {
    const c09PresetParams = resolvePluginParams(c09Plugin.paramSchema, c09Plugin.presets[0].params);
    const webCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true, serviceWorkers: 'block' });
    const webPage = await webCtx.newPage();
    webPage.on('pageerror', (e) => report.errors.push(`c09-web:${e.message}`));
    await webPage.goto(`${baseUrl}?experiment=exp-c09-three-body-gravity`, { waitUntil: 'load' });
    await webPage.waitForTimeout(350);
    const svg0 = await downloadAndCompareSvg(webPage, 'c09-step0', c09Plugin, c09PresetParams, 0);
    const stepBtn = webPage.locator('[data-testid="btn-step"]');
    for (let i = 0; i < 6; i++) {
      await stepBtn.click();
      await webPage.waitForTimeout(60);
    }
    const svg6 = await downloadAndCompareSvg(webPage, 'c09-step6', c09Plugin, c09PresetParams, 6);
    const webText = await webPage.evaluate(() => document.body.innerText);
    await webCtx.close();

    const offCtx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    const offPage = await offCtx.newPage();
    offPage.on('pageerror', (e) => report.errors.push(`c09-off:${e.message}`));
    await offPage.goto(pathToFileURL(path.join(sliceDir, 'comp-three-body-gravity.html')).href, { waitUntil: 'load' });
    await offPage.waitForTimeout(260);
    const offStep = offPage.locator('[data-testid="btn-step"], [data-testid="sf-step"]').or(offPage.locator('button').filter({ hasText: /^单步$/ })).first();
    for (let i = 0; i < 6; i++) {
      await offStep.click();
      await offPage.waitForTimeout(60);
    }
    const offSnap = await offPage.evaluate(() => window.__pfReadRuntimeSnapshot?.() ?? null);
    const offText = await offPage.evaluate(() => document.body.innerText);
    await offCtx.close();

    report.c09 = {
      webHasReducedTime: webText.includes('t*') || webText.includes('约化'),
      offHasReducedTime: offText.includes('t*') || offText.includes('约化'),
      offSimTime: offSnap?.simTime ?? null,
      timeParityOk: Math.abs((offSnap?.simTime ?? 0) - 0.1) < 1e-3,
      svgDownloadOk: svg0.ok && svg6.ok,
      ok: (webText.includes('t*') || webText.includes('约化')) && (offText.includes('t*') || offText.includes('约化')) && Math.abs((offSnap?.simTime ?? 0) - 0.1) < 1e-3 && svg0.ok && svg6.ok,
    };
  }
} finally {
  if (browser) await browser.close();
  if (server) server.close();
  await viteSrv.close();
  fs.rmSync(path.join(dlDir, '.vite-cache'), { recursive: true, force: true });
}

report.ok =
  Boolean(report.quantitative?.c02?.ok) &&
  Boolean(report.quantitative?.c09?.ok) &&
  Boolean(report.c02?.ok) &&
  Boolean(report.c09?.ok) &&
  report.errors.length === 0;
fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  ok: report.ok,
  negativeBadPrimitive,
  quantC02: report.quantitative?.c02?.ok,
  quantC09: report.quantitative?.c09?.ok,
  c02Ok: report.c02?.ok,
  c09Ok: report.c09?.ok,
  svgDownloads: report.svgDownloads.map((d) => ({ label: d.label, ok: d.ok, maxDiff: d.maxDiff, bytes: d.bytes, reason: d.reason })),
  errors: report.errors,
}));
if (!report.ok) process.exit(1);
