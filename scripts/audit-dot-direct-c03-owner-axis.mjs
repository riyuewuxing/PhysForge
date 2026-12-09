import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// Read-only presentation subgate: verify only the visible C03 Minkowski beta
// owner chip's placement against the actually painted ct' axis. This does not
// edit controls, drag geometry, advance time, or open the TDSE mode.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-c03-owner-axis');
const VIEWPORT = { width: 1440, height: 900 };
const MODEL = 'comp-relativity-quantum-tunneling';
const PRESET = 'minkowski-lorentz-twins';
const CANVAS = { rendered: 'relativityQuantumRendered', viewport: 'relativityQuantumViewport' };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch { return 'UNKNOWN'; }
}
function distanceToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const den = dx * dx + dy * dy;
  const u = den ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / den)) : 0;
  return Math.hypot(p.x - (a.x + u * dx), p.y - (a.y + u * dy));
}
function worldToPage(world, viewport, rect) {
  assert.ok(viewport && [viewport.width, viewport.height, viewport.scale, viewport.offsetX, viewport.offsetY].every(Number.isFinite));
  assert.ok(viewport.width > 0 && viewport.height > 0 && viewport.scale > 0 && rect.width > 0 && rect.height > 0);
  const ppm = 0.24 * Math.min(viewport.width, viewport.height) * viewport.scale;
  return {
    x: rect.x + (0.45 * viewport.width + viewport.offsetX + world.x * ppm) * rect.width / viewport.width,
    y: rect.y + (0.5 * viewport.height + viewport.offsetY - world.y * ppm) * rect.height / viewport.height
  };
}
function spacetimePoint(x, ct) { return { x: -2.1 + 0.225 * x, y: 0.225 * ct }; }

async function auditOne(page, transport, report) {
  const row = {
    model: MODEL, preset: PRESET, transport,
    status: 'HOLD',
    scope: 'read-only visible C03 beta-owner placement relative to the painted ct-prime axis; no parameter edits or dynamics'
  };
  const canvasId = transport === 'file' ? 'sf-canvas' : 'simulation-canvas';
  const canvas = page.getByTestId(canvasId);
  try {
    if (transport === 'web') await selectPreset(page, PRESET, true);
    await page.waitForFunction(({ canvasId, rendered }) => {
      const c = document.querySelector('[data-testid="' + canvasId + '"]');
      if (!c?.dataset[rendered]) return false;
      const r = JSON.parse(c.dataset[rendered]);
      return r.mode === 'minkowski-relativity' && r.t === 0;
    }, { canvasId, rendered: CANVAS.rendered }, { timeout: 20000 });

    const initial = await canvas.evaluate((el, names) => ({
      rect: el.getBoundingClientRect().toJSON(),
      rendered: JSON.parse(el.dataset[names.rendered]),
      viewport: JSON.parse(el.dataset[names.viewport])
    }), CANVAS);
    const r = initial.rendered;
    assert.equal(r.mode, 'minkowski-relativity', 'must remain in the static analytic Minkowski mode');
    assert.equal(r.t, 0, 'Minkowski event comparison must remain static');
    assert.equal(r.params.lorentzBeta, 0.6, 'stock beta changed unexpectedly');
    assert.equal(r.params.eventX, 3, 'stock event x changed unexpectedly');
    assert.equal(r.params.eventCt, 5, 'stock event ct changed unexpectedly');
    assert.ok(initial.viewport, 'canvas omitted measured source viewport');

    const owner = page.getByTestId('direct-scalar-minkowski-boost-speed');
    assert.equal(await owner.count(), 1, 'missing unique model-local beta owner');
    assert.equal(await owner.isVisible(), true, 'model-local beta owner is not visible');
    const box = await owner.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0, 'owner has no rendered box');
    const label = (await owner.innerText()).trim();
    assert.ok(label.includes('β'), 'visible owner label does not identify beta: ' + label);
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const hit = await page.evaluate(({ x, y, id }) => {
      const el = document.elementFromPoint(x, y);
      const owner = document.querySelector('[data-testid="' + id + '"]');
      return { isOwner: !!owner && (el === owner || owner.contains(el)),
        hitTag: el?.tagName ?? null, hitTestId: el?.getAttribute('data-testid') ?? null };
    }, { ...center, id: 'direct-scalar-minkowski-boost-speed' });
    assert.ok(hit.isOwner, 'owner center is obstructed or not an actual hit target: ' + JSON.stringify(hit));

    const beta = r.params.lorentzBeta, L = 8.7;
    // Painted ct' axis is sx(-beta*L,-L) -> sx(beta*L,L).
    const rect = initial.rect, vp = initial.viewport;
    const axisA = worldToPage(spacetimePoint(-beta * L, -L), vp, rect);
    const axisB = worldToPage(spacetimePoint(beta * L, L), vp, rect);
    const anchorWorld = { x: -2.1 + 2 * beta, y: 2 };
    const anchor = worldToPage(anchorWorld, vp, rect);
    const anchorGap = distanceToSegment(anchor, axisA, axisB);
    const ownerGap = distanceToSegment(center, axisA, axisB);

    // The native group anchor is on the axis extension at ct=2; the painted
    // axis terminates at ct=8.7*0.225=1.9575. Permit only the small endpoint
    // gap plus the documented local-chip offsets, not an arbitrary panel lane.
    assert.ok(anchorGap <= 16, 'declared owner anchor is not near painted ct-prime axis: ' + anchorGap.toFixed(2) + 'px');
    assert.ok(ownerGap <= 85, 'visible owner chip is too far from painted ct-prime axis: ' + ownerGap.toFixed(2) + 'px');

    const final = await canvas.evaluate((el, name) => JSON.parse(el.dataset[name]), CANVAS.rendered);
    assert.equal(final.mode, r.mode);
    assert.equal(final.t, r.t);
    assert.equal(final.params.lorentzBeta, r.params.lorentzBeta);
    assert.equal(final.params.eventX, r.params.eventX);
    assert.equal(final.params.eventCt, r.params.eventCt);
    row.measurements = {
      viewport: vp, canvasRect: rect, beta, event: { x: r.params.eventX, ct: r.params.eventCt },
      ownerLabel: label, ownerBox: box, ownerCenter: center, centerHit: hit,
      anchorWorld, anchorPage: anchor, ctPrimeAxisPage: { a: axisA, b: axisB },
      declaredAnchorToAxisPx: anchorGap, visibleChipCenterToAxisPx: ownerGap,
      noEditReadback: { t: final.t, beta: final.params.lorentzBeta, eventX: final.params.eventX, eventCt: final.params.eventCt }
    };
    const image = await page.screenshot({ animations: 'disabled' });
    const file = path.join(OUT, 'c03-' + transport + '-owner-axis.png');
    fs.writeFileSync(file, image);
    row.screenshot = { file: path.relative(ROOT, file), sha256: sha256(image) };
    row.status = 'PASS_SCOPED_READ_ONLY_OWNER_AXIS_PLACEMENT';
  } catch (error) {
    row.error = String(error?.stack || error);
    try {
      const image = await page.screenshot({ animations: 'disabled' });
      const file = path.join(OUT, 'c03-' + transport + '-owner-axis-HOLD.png');
      fs.writeFileSync(file, image);
      row.failureScreenshot = { file: path.relative(ROOT, file), sha256: sha256(image) };
    } catch {}
  }
  report.rows.push(row);
}

async function openWeb(browser, origin, errors) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('request', req => {
    if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== origin) errors.push('unexpected origin: ' + req.url());
  });
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  url.searchParams.set('preset', PRESET);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
    MODEL, { timeout: 20000 });
  return { context, page };
}
function exportHtml() {
  const file = path.join(OUT, 'standalone-c03-minkowski-owner-axis.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'single-file exporter did not produce the C03 fixture');
  return file;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const arg = process.argv.find(value => value.startsWith('--phase='));
  const phase = arg ? arg.slice('--phase='.length) : 'all';
  assert.ok(['all', 'web', 'file'].includes(phase), 'use --phase=all|web|file');
  const report = {
    mission: 'C03 static Minkowski model-local beta-owner placement only; no edits, clock dynamics, or quantum mode',
    sourceRevision: sourceRevision(), phase, viewport: VIEWPORT,
    rows: [], browserErrors: [], startedAt: new Date().toISOString()
  };
  let browser, serverInfo, context;
  try {
    browser = await launchBrowser();
    if (phase === 'web' || phase === 'all') {
      serverInfo = await startDistServer();
      report.webOrigin = serverInfo.origin;
      const opened = await openWeb(browser, serverInfo.origin, report.browserErrors);
      context = opened.context;
      await auditOne(opened.page, 'web', report);
      await context.close(); context = null;
    }
    if (phase === 'file' || phase === 'all') {
      const html = exportHtml();
      report.fileHtml = { path: path.relative(ROOT, html), sha256: sha256(fs.readFileSync(html)) };
      context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, offline: true, serviceWorkers: 'block' });
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', e => report.browserErrors.push('file pageerror: ' + e.message));
      page.on('console', m => { if (m.type() === 'error') report.browserErrors.push('file console: ' + m.text()); });
      page.on('request', req => { if (/^https?:/.test(req.url())) report.browserErrors.push('network from file export: ' + req.url()); });
      await page.goto(pathToFileURL(html).href, { waitUntil: 'domcontentloaded' });
      await auditOne(page, 'file', report);
      await context.close(); context = null;
    }
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    if (serverInfo?.server) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  const holds = report.rows.filter(row => !row.status.startsWith('PASS'));
  if (report.browserErrors.length) holds.push({ id: 'browser-runtime', status: 'HOLD', errors: report.browserErrors });
  const expected = phase === 'all' ? 2 : 1;
  if (report.rows.length !== expected) holds.push({ id: 'required-rows', status: 'HOLD', expected, actual: report.rows.length });
  console.log(JSON.stringify(report, null, 2));
  if (holds.length) {
    console.error('DOT_DIRECT_C03_OWNER_AXIS: HOLD (' + holds.length + '/' + report.rows.length + ')');
    process.exitCode = 1;
  } else console.log('DOT_DIRECT_C03_OWNER_AXIS: PASS (' + report.rows.length + '/' + report.rows.length + ')');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
