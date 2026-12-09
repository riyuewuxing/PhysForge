import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer, selectPreset } from './visual-audit.mjs';

// Compact, read-only M04 presentation gate. It loads only the two already
// authorized classroom stocks at their authored t=0 state. It never edits an
// input, drags a handle, starts playback, steps, or evaluates any other stock.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m04-one-compact-web-r600');
const VIEWPORT = { width: 390, height: 844 };
const MODEL = 'mech-projectile-coupling';
const CASES = [
  { preset: 'flat-throw-onto-37deg', kind: 'flat-owner', mode: 'incline-flat',
    ownerId: 'direct-scalar-m04-incline-particle-inputs' }
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function toScreen(world, viewport, rect) {
  assert.ok(viewport && [viewport.width, viewport.height, viewport.scale, viewport.offsetX, viewport.offsetY].every(Number.isFinite));
  assert.ok(viewport.width > 0 && viewport.height > 0 && viewport.scale > 0 && rect.width > 0 && rect.height > 0);
  const ppm = 0.24 * Math.min(viewport.width, viewport.height) * viewport.scale;
  return {
    x: rect.x + (0.45 * viewport.width + viewport.offsetX + world.x * ppm) * rect.width / viewport.width,
    y: rect.y + (0.5 * viewport.height + viewport.offsetY - world.y * ppm) * rect.height / viewport.height
  };
}
function inside(point, rect, margin = 0) {
  return point.x >= rect.left + margin && point.x <= rect.right - margin &&
    point.y >= rect.top + margin && point.y <= rect.bottom - margin;
}
async function attachPageErrors(page, row, webOrigin) {
  page.on('pageerror', error => row.errors.push('pageerror: ' + error.message));
  page.on('console', message => { if (message.type() === 'error') row.errors.push('console: ' + message.text()); });
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    if (!webOrigin || new URL(request.url()).origin !== webOrigin) row.errors.push('unexpected network request: ' + request.url());
  });
}
async function audit(page, host, cfg, row) {
  const canvasId = host === 'file' ? 'sf-canvas' : 'simulation-canvas';
  const canvas = page.getByTestId(canvasId);
  await page.waitForFunction(({ canvasId, preset, mode }) => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    const rendered = JSON.parse(canvas?.dataset.projectileRendered || 'null');
    return rendered?.mode === mode && rendered.t === 0;
  }, { canvasId, preset: cfg.preset, mode: cfg.mode }, { timeout: 20000 });

  const before = await canvas.evaluate((el, host) => ({
    rect: el.getBoundingClientRect().toJSON(),
    rendered: JSON.parse(el.dataset.projectileRendered || 'null'),
    viewport: el.dataset.projectileViewport ? JSON.parse(el.dataset.projectileViewport) : null,
    trough: el.dataset.classroomTrough ? JSON.parse(el.dataset.classroomTrough) : null
  }), host);
  assert.ok(before.rendered, 'missing actual rendered-state readback');
  assert.equal(before.rendered.mode, cfg.mode);
  assert.equal(before.rendered.t, 0, 'no motion is allowed in this audit');
  assert.ok(before.rect.width > 0 && before.rect.height > 0, 'missing compact canvas');

  if (cfg.kind === 'flat-owner') {
    assert.equal(before.rendered.landed, 0);
    assert.equal(before.rendered.terminal, 0);
    assert.equal(before.rendered.x, 0);
    assert.equal(before.rendered.y, 0);
    const owner = page.getByTestId(cfg.ownerId);
    assert.equal(await owner.count(), 1, 'missing the existing local mass/drag owner');
    assert.equal(await owner.isVisible(), true, 'compact local owner is hidden');
    const box = await owner.boundingBox();
    assert.ok(box && box.width > 0 && box.height > 0, 'local owner has no rendered bounds');
    const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    assert.ok(inside(center, before.rect), 'local owner center lies outside the compact scene');
    const hit = await page.evaluate(({ id, x, y }) => {
      const owner = document.querySelector('[data-testid="' + id + '"]');
      const hit = document.elementFromPoint(x, y);
      return { isOwner: !!owner && (hit === owner || owner.contains(hit)),
        hitTag: hit?.tagName ?? null, hitTestId: hit?.getAttribute('data-testid') ?? null };
    }, { id: cfg.ownerId, ...center });
    assert.ok(hit.isOwner, 'owner center is blocked/not a real visible target: ' + JSON.stringify(hit));
    row.scopeReadback = {
      mode: before.rendered.mode, t: before.rendered.t,
      initialPosition: { x: before.rendered.x, y: before.rendered.y },
      landed: before.rendered.landed, terminal: before.rendered.terminal,
      ownerId: cfg.ownerId, ownerBox: box, ownerCenter: center, ownerHit: hit
    };
  } else {
    assert.ok(before.trough, 'missing actual stationary classroom trough telemetry');
    assert.equal(before.trough.t, 0, 'trough must remain at t=0');
    const arc = before.trough.arc;
    assert.ok(arc && [arc.cx, arc.cy, arc.r].every(Number.isFinite));
    assert.equal(arc.cx, 2.5, 'must preserve authored trough center');
    assert.equal(arc.cy, 0, 'must preserve authored trough center height');
    assert.equal(arc.r, 2.5, 'must preserve authored stock radius; do not edit geometry');
    const vp = before.trough.viewport;
    const points = {
      leftRim: toScreen({ x: arc.cx - arc.r, y: arc.cy }, vp, before.rect),
      rightRim: toScreen({ x: arc.cx + arc.r, y: arc.cy }, vp, before.rect),
      bottom: toScreen({ x: arc.cx, y: arc.cy - arc.r }, vp, before.rect)
    };
    for (const [name, point] of Object.entries(points)) {
      assert.ok(inside(point, before.rect, 2), name + ' is clipped at compact viewport: ' + JSON.stringify(point));
    }
    row.scopeReadback = {
      mode: before.rendered.mode, t: before.trough.t, arc, viewport: vp,
      canvasRect: before.rect, mappedOriginalGeometry: points,
      particleAtRest: before.trough.state
    };
  }

  // Passive idle wait only: no play, step, pointer, wheel, or control input.
  await page.waitForTimeout(120);
  const after = await canvas.evaluate((el, host) => ({
    rendered: JSON.parse(el.dataset.projectileRendered || 'null'),
    trough: el.dataset.classroomTrough ? JSON.parse(el.dataset.classroomTrough) : null
  }), host);
  assert.deepEqual(after.rendered, before.rendered, 'static no-input view changed during passive observation');
  if (cfg.kind === 'trough-geometry') assert.deepEqual(after.trough, before.trough, 'stationary trough/cart state changed');
  assert.deepEqual(row.errors, [], 'unexpected page or network errors');

  const image = await page.screenshot({ animations: 'disabled' });
  const file = path.join(OUT, host + '-' + cfg.preset + '-390x844.png');
  fs.writeFileSync(file, image);
  row.screenshot = { file: path.relative(ROOT, file), bytes: image.length, sha256: sha256(image) };
  row.canvasRect = before.rect;
  row.status = 'PASS_SCOPED_READ_ONLY_COMPACT_PRESENTATION';
}

function exportHtml(cfg) {
  const file = path.join(OUT, cfg.preset + '.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', cfg.preset, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'missing standalone safe classroom fixture: ' + cfg.preset);
  return file;
}
async function openWeb(browser, origin, cfg, row) {
  const context = await browser.newContext({ viewport: {width:1440,height:900}, deviceScaleFactor: 1, locale: 'zh-CN', serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await attachPageErrors(page, row, origin);
  const url = new URL('/PhysForge/', origin);
  url.searchParams.set('model', MODEL);
  await page.goto(url.toString(), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(id => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
    MODEL, { timeout: 20000 });
  await page.locator('[data-testid="preset-select"] option[value="'+cfg.preset+'"]').waitFor({state:'attached'});
  await selectPreset(page,cfg.preset,true);
  await page.setViewportSize(VIEWPORT);
  const close=page.getByTestId('btn-close-parameter-panel');
  if(await close.isVisible())await close.click();
  await close.waitFor({state:'hidden'});
  return { context, page };
}
async function openFile(browser, file, row) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, offline: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await attachPageErrors(page, row, null);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  return { context, page };
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M04 compact static presentation only; two benign authored classroom stocks; no parameter edits, movement, playback, or stepping',
    sourceRevision: sourceRevision(), viewport: VIEWPORT, rows: [], startedAt: new Date().toISOString()
  };
  let browser, serverInfo;
  try {
    browser = await launchBrowser();
    serverInfo = await startDistServer();
    report.webOrigin = serverInfo.origin;
    for (const cfg of CASES) {
      for (const host of ['web']) {
        const row = { preset: cfg.preset, host, kind: cfg.kind, status: 'HOLD', errors: [] };
        report.rows.push(row);
        let context;
        try {
          if (host === 'web') {
            const opened = await openWeb(browser, serverInfo.origin, cfg, row);
            context = opened.context;
            await audit(opened.page, host, cfg, row);
          } else {
            const file = exportHtml(cfg);
            row.fileHtml = { path: path.relative(ROOT, file), bytes: fs.statSync(file).size, sha256: sha256(fs.readFileSync(file)) };
            const opened = await openFile(browser, file, row);
            context = opened.context;
            await audit(opened.page, host, cfg, row);
          }
        } catch (error) {
          row.error = String(error?.stack || error);
        } finally {
          if (context) await context.close();
        }
      }
    }
  } finally {
    if (browser) await browser.close();
    if (serverInfo?.server) await new Promise((resolve, reject) =>
      serverInfo.server.close(error => error ? reject(error) : resolve()));
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  const holds = report.rows.filter(row => row.status !== 'PASS_SCOPED_READ_ONLY_COMPACT_PRESENTATION');
  if (report.rows.length !== 1) holds.push({ id: 'required-rows', status: 'HOLD', actual: report.rows.length });
  console.log(JSON.stringify(report, null, 2));
  if (holds.length) {
    console.error('DOT_DIRECT_M04_STATIC_COMPACT: HOLD (' + holds.length + '/1)');
    process.exitCode = 1;
  } else console.log('DOT_DIRECT_M04_STATIC_COMPACT: PASS (last compact Web row)');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
