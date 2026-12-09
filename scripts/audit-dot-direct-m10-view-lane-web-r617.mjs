import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// Read-only static owner/presentation witness for the single approved normalized
// classroom binary sketch. It never opens the local editor or advances time.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m10-view-lane-web-r617');
const VIEWPORT = { width: 390, height: 844 };
const MODEL = 'astro-orbital-mechanics';
const PRESET = 'binary-lagrange-roche';
const MODE = 'binary-lagrange';
const OWNER_ID = 'direct-scalar-binary-system-inputs';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
async function attachErrors(page, row, allowedOrigin) {
  page.on('pageerror', e => row.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') row.errors.push('console: ' + m.text()); });
  page.on('request', req => {
    if (!/^https?:/.test(req.url())) return;
    const origin = new URL(req.url()).origin;
    if (!allowedOrigin || origin !== allowedOrigin)
      row.errors.push('unexpected external request: ' + req.url());
  });
}
async function readAtRest(page, host, row) {
  const canvasId = host === 'file' ? 'sf-canvas' : 'simulation-canvas';
  const canvas = page.getByTestId(canvasId);
  await page.waitForFunction(({ canvasId, mode }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    if (!el) return false;
    if (canvasId === 'simulation-canvas') {
      const m = JSON.parse(el.dataset.m10Rendered || 'null');
      return m?.mode === mode && m.tNorm === 0 && m.tSim === 0 && m.historyCount === 1;
    }
    const clock = document.querySelector('[data-testid="sf-summary-clock"]');
    return !!clock && Number(clock.getAttribute('data-sample-time')) === 0;
  }, { canvasId, mode: MODE }, { timeout: 20000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  const before = await canvas.evaluate(el => ({
    rect: el.getBoundingClientRect().toJSON(),
    rendered: el.dataset.m10Rendered ? JSON.parse(el.dataset.m10Rendered) : null,
    binaryView: el.dataset.m10BinaryView ? JSON.parse(el.dataset.m10BinaryView) : null
  }));
  assert.ok(before.rect.width > 0 && before.rect.height > 0, 'static canvas has no visible box');
  if (host === 'web') {
    assert.ok(before.rendered, 'Web must expose the actual renderer snapshot');
    assert.equal(before.rendered.mode, MODE);
    assert.equal(before.rendered.tNorm, 0, 'static initial state only');
    assert.equal(before.rendered.tSim, 0, 'static initial state only');
    assert.equal(before.rendered.historyCount, 1, 'no accumulated trajectory/history');
    assert.ok(before.binaryView, 'missing actual binary-view framing readback');
  }

  const owner = page.getByTestId(OWNER_ID);
  await owner.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await owner.count(), 1, 'missing the actual local binary-owner control');
  assert.equal(await owner.getAttribute('aria-expanded'), 'false',
    'the read-only audit must not open/edit the owner');
  const text = (await owner.textContent())?.trim() ?? '';
  assert.equal(text, '双星初始参数');
  const box = await owner.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'local owner has no actual rendered bounds');
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const canvasRect = await canvas.boundingBox();
  assert.ok(canvasRect && center.x >= canvasRect.x && center.x <= canvasRect.x + canvasRect.width &&
    center.y >= canvasRect.y && center.y <= canvasRect.y + canvasRect.height,
    'owner target is outside the visible scene');
  const hit = await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    const tagged = target?.closest('[data-testid]');
    return { tag: target?.tagName ?? null, testId: tagged?.getAttribute('data-testid') ?? null };
  }, center);
  assert.equal(hit.testId, OWNER_ID, 'owner center is occluded / not the actual hit target');

  let beforeClock = null;
  if (host === 'file') beforeClock = await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time');
  await page.waitForTimeout(180);
  const after = await canvas.evaluate(el => ({
    rendered: el.dataset.m10Rendered ? JSON.parse(el.dataset.m10Rendered) : null,
    binaryView: el.dataset.m10BinaryView ? JSON.parse(el.dataset.m10BinaryView) : null
  }));
  if (host === 'web') {
    assert.deepEqual(after.rendered, before.rendered, 'M10 rendered state changed during passive observation');
    assert.deepEqual(after.binaryView, before.binaryView, 'M10 framing changed during passive observation');
  } else {
    const afterClock = await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time');
    assert.equal(afterClock, beforeClock, 'standalone sample time changed during passive observation');
  }
  assert.deepEqual(row.errors, [], 'unexpected runtime or network errors');
  const png = await page.screenshot({ animations: 'disabled' });
  const file = path.join(OUT, host + '-binary-lagrange-roche-390x844.png');
  fs.writeFileSync(file, png);
  if(host==='web'){
    const c=page.getByTestId('simulation-canvas');
    const bounds=await c.evaluate(canvas=>{
      const v=JSON.parse(canvas.dataset.astroBinaryView||canvas.dataset.binaryRocheView||'null');
      if(!v)return null;
      const r=canvas.getBoundingClientRect(),ppm=.24*Math.min(r.width,r.height)*v.scale;
      const origin={x:.45*r.width+v.offsetX+r.left,y:.5*r.height+v.offsetY+r.top};
      const pad=(v.radius+.35)*ppm;
      return {top:origin.y-pad,bottom:origin.y+pad,left:origin.x-pad,right:origin.x+pad};
    });
    assert.ok(bounds,'actual binary scene bounds from its current rendered viewport');
    const clear=o=>o.y+o.height<=bounds.top-8||o.y>=bounds.bottom+8||o.x+o.width<=bounds.left-8||o.x>=bounds.right+8;
    assert.ok(clear(box),'actual compact owner still obscures the science drawing '+JSON.stringify({box,bounds}));
    await owner.click();
    const editorId=await owner.getAttribute('aria-controls');
    const editor=page.locator('[id="'+editorId+'"]');
    await editor.waitFor({state:'visible'});
    const eb=await editor.boundingBox();
    assert.ok(eb&&eb.height>=110&&clear(eb),'opening the reachable editor must not cover scientific drawing');
    const inputs=editor.locator('input,select');
    assert.equal(await inputs.count(),3);
    for(let i=0;i<3;i++){
      const item=inputs.nth(i);
      await item.scrollIntoViewIfNeeded();
      assert.ok(await item.evaluate(e=>{const r=e.getBoundingClientRect(),actual=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return actual===e||e.contains(actual);}));
    }
    await inputs.last().press('Escape');
    await editor.waitFor({state:'hidden'});
    row.geometryForClearance={bounds,idle:box,active:eb};
  }
  row.readback = {
    preset: PRESET, mode: MODE, ownerText: text, ownerBox: box, ownerCenter: center, hit,
    canvasRect, webInitialState: host === 'web' ? before.rendered : undefined,
    webBinaryView: host === 'web' ? before.binaryView : undefined,
    standaloneSampleTime: host === 'file' ? beforeClock : undefined,
    screenshot: { file: path.relative(ROOT, file), bytes: png.length, sha256: sha256(png) }
  };
  row.status = 'PASS_SCOPED_READ_ONLY_COMPACT_OWNER';
}
function exportHtml() {
  const file = path.join(OUT, PRESET + '.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'missing exact standalone binary classroom export');
  return file;
}
async function openWeb(browser, origin, row) {
  const context = await browser.newContext({
    viewport: {width:1440,height:900}, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const allowedOrigin = new URL(origin).origin;
  await attachErrors(page, row, allowedOrigin);
  await page.route('**/*', route => {
    const url = route.request().url();
    if (/^https?:/.test(url) && new URL(url).origin !== allowedOrigin) {
      row.errors.push('blocked external request: ' + url);
      return route.abort();
    }
    return route.continue();
  });
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  url.searchParams.set('preset', PRESET);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(model => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model,
    MODEL, { timeout: 20000 });
  await page.locator('[data-testid="preset-select"] option[value="'+PRESET+'"]').waitFor({state:'attached'});
  await selectPreset(page,PRESET,true);
  await page.setViewportSize(VIEWPORT);
  const close=page.getByTestId('btn-close-parameter-panel');
  if(await close.isVisible())await close.click();
  await close.waitFor({state:'hidden'});
  return { context, page };
}
async function openFile(browser, file, row) {
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN',
    offline: true, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await attachErrors(page, row, null);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  return { context, page };
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M10 read-only static presentation/owner witness; one normalized classroom binary sketch only',
    sourceRevision: sourceRevision(), requestedBrowserViewport: VIEWPORT, preset: PRESET,
    rows: [], startedAt: new Date().toISOString()
  };
  let browser, serverInfo;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    for (const host of ['web']) {
      const row = { host, preset: PRESET, status: 'HOLD', errors: [] };
      report.rows.push(row);
      let context;
      try {
        if (host === 'web') {
          const opened = await openWeb(browser, serverInfo.origin, row);
          context = opened.context;
          await readAtRest(opened.page, host, row);
        } else {
          const file = exportHtml();
          row.html = { bytes: fs.statSync(file).size, sha256: sha256(fs.readFileSync(file)) };
          const opened = await openFile(browser, file, row);
          context = opened.context;
          await readAtRest(opened.page, host, row);
        }
      } catch (error) {
        row.error = String(error?.stack || error);
      } finally {
        if (context) await context.close();
      }
    }
  } finally {
    if (browser) await browser.close();
    if (serverInfo?.server) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  const holds = report.rows.filter(row => row.status !== 'PASS_SCOPED_READ_ONLY_COMPACT_OWNER');
  if (report.rows.length !== 1) holds.push({ id: 'required-rows', status: 'HOLD', actual: report.rows.length });
  console.log(JSON.stringify(report, null, 2));
  if (holds.length) {
    console.error('DOT_DIRECT_M10_STATIC_COMPACT: HOLD (' + holds.length + '/2)');
    process.exitCode = 1;
  } else console.log('DOT_DIRECT_M10_STATIC_COMPACT: PASS (2/2 scoped rows)');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
