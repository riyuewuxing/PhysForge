import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

// Read-only file-origin popup/field-clearance witness for one already-approved
// normalized binary classroom snapshot. It never edits, resets, plays, or steps.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m10-static-file-lane-r670');
const VIEWPORT = { width: 390, height: 844 };
const MODEL = 'astro-orbital-mechanics';
const PRESET = 'binary-lagrange-roche';
const MODE = 'binary-lagrange';
const OWNER_ID = 'direct-scalar-binary-system-inputs';
const EXPECTED_BLOBS = {
  'simulations/astro-orbital-mechanics/plugin.ts': '1a43a1385627f0cd04f4bfee53057b0c50c16501',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '74c22781c93337dca066b22ae2c88192dfdc5e59',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(); }
  catch { return 'UNKNOWN'; }
}
function verifyPinnedBlobs() {
  const actual = {};
  for (const [file, expected] of Object.entries(EXPECTED_BLOBS)) {
    const blob = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(blob, expected, 'stale or changed source blob: ' + file);
    actual[file] = blob;
  }
  return actual;
}
function attachErrors(page, row) {
  page.on('pageerror', e => row.errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') row.errors.push('console: ' + m.text()); });
  page.on('request', req => {
    if (/^https?:/i.test(req.url())) row.errors.push('unexpected network request from offline file fixture: ' + req.url());
  });
}
function exportHtml() {
  const file = path.join(OUT, PRESET + '.html');
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', file
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(file), 'missing exact disconnected classroom export');
  return file;
}
function canvasMetrics(canvas, elementBox = null) {
  return canvas.evaluate((el, box) => {
    if (!(el instanceof HTMLCanvasElement)) throw new Error('fixture canvas is not a native canvas');
    const ctx = el.getContext('2d', { willReadFrequently: true });
    if (!ctx || el.width < 1 || el.height < 1) throw new Error('canvas pixels are not readable');
    const rect = el.getBoundingClientRect();
    const image = ctx.getImageData(0, 0, el.width, el.height);
    const d = image.data, w = el.width, h = el.height;
    const fnv = bytes => {
      let hash = 2166136261;
      for (let i = 0; i < bytes.length; i++) hash = Math.imul(hash ^ bytes[i], 16777619);
      return (hash >>> 0).toString(16).padStart(8, '0');
    };

    // Infer the dominant border color as the canvas background; count stronger
    // differences as actual canvas paint, including science labels/captions.
    const histogram = new Map();
    const sx = Math.max(1, Math.floor(w / 24)), sy = Math.max(1, Math.floor(h / 24));
    const addSample = (x, y) => {
      const i = (y * w + x) * 4;
      const key = [d[i], d[i + 1], d[i + 2]].map(v => Math.round(v / 8) * 8).join(',');
      histogram.set(key, (histogram.get(key) || 0) + 1);
    };
    for (let y = 0; y < h; y += sy) for (let x = 0; x < w; x += sx) {
      if (x < 2 * sx || x >= w - 2 * sx || y < 2 * sy || y >= h - 2 * sy) addSample(x, y);
    }
    const bgKey = [...histogram.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!bgKey) throw new Error('could not infer stable canvas background sample');
    const bg = bgKey.split(',').map(Number);
    let inkCount = 0, minX = w, minY = h, maxX = -1, maxY = -1;
    let inBox = 0;
    let px0 = 0, py0 = 0, px1 = 0, py1 = 0;
    if (box) {
      const fx = w / rect.width, fy = h / rect.height;
      px0 = Math.max(0, Math.min(w, Math.floor((box.x - rect.left) * fx)));
      py0 = Math.max(0, Math.min(h, Math.floor((box.y - rect.top) * fy)));
      px1 = Math.max(0, Math.min(w, Math.ceil((box.x + box.width - rect.left) * fx)));
      py1 = Math.max(0, Math.min(h, Math.ceil((box.y + box.height - rect.top) * fy)));
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const delta = Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
      if (d[i + 3] > 0 && delta >= 48) {
        inkCount++;
        minX = Math.min(minX, x); minY = Math.min(minY, y);
        maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
        if (box && x >= px0 && x < px1 && y >= py0 && y < py1) inBox++;
      }
    }
    const bounds = inkCount ? {
      left: rect.left + minX * rect.width / w, top: rect.top + minY * rect.height / h,
      right: rect.left + (maxX + 1) * rect.width / w, bottom: rect.top + (maxY + 1) * rect.height / h
    } : null;
    return {
      canvasRect: rect.toJSON(), backingSize: { width: w, height: h },
      dominantBorderBackgroundRgb: bg, nonBackgroundPaintPixels: inkCount, nonBackgroundPaintBounds: bounds,
      paintPixelsUnderMeasuredBox: box ? inBox : null,
      rawPixelFNV1a: fnv(d)
    };
  }, elementBox);
}
async function openFile(browser, file, row) {
  const context = await browser.newContext({
    viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN',
    offline: true, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  attachErrors(page, row);
  await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
  assert.ok(page.url().startsWith('file:'), 'the witness must use the true disconnected file origin');
  return { context, page };
}
async function staticState(page, canvas) {
  const clock = await page.getByTestId('sf-summary-clock').getAttribute('data-sample-time');
  const canvasState = await canvas.evaluate(el => ({
    viewport: el.dataset.m10BinaryView ?? null,
    rendered: el.dataset.m10Rendered ?? null
  }));
  return { clock, canvasState };
}
async function centerHit(locator, page) {
  const box = await locator.boundingBox();
  assert.ok(box && box.width > 0 && box.height > 0, 'field has no visible hit box');
  const hit = await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    return { tag: target?.tagName ?? null, label: target?.getAttribute('aria-label') ?? null,
      name: target?.getAttribute('name') ?? null, testId: target?.closest('[data-testid]')?.getAttribute('data-testid') ?? null };
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  const reachable = await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    const target = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return target === el || el.contains(target);
  });
  assert.equal(reachable, true, 'native field center is covered by another element');
  return { box, hit };
}
async function auditFile(browser, file, row) {
  const opened = await openFile(browser, file, row);
  const { page } = opened;
  const canvas = page.getByTestId('sf-canvas');
  await page.waitForFunction(() => {
    const el = document.querySelector('[data-testid="sf-canvas"]');
    const clock = document.querySelector('[data-testid="sf-summary-clock"]');
    const shell = document.querySelector('[data-testid="singlefile-shell"]');
    return !!el&&!!clock&&!!shell&&shell.dataset.modelId==='astro-orbital-mechanics'&&
      Number(clock.getAttribute('data-sample-time'))===0;
  }, undefined, { timeout: 20000 });

  await page.evaluate(async () => { await document.fonts.ready; for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
  const beforeState = await staticState(page, canvas);
  assert.equal(beforeState.clock, '0', 'only the original static t=0 classroom frame is allowed');
  const idlePixels = await canvasMetrics(canvas);
  const owner = page.getByTestId(OWNER_ID);
  await owner.waitFor({ state: 'visible', timeout: 5000 });
  assert.equal(await owner.count(), 1, 'expected exactly the approved binary local owner');
  assert.equal((await owner.textContent())?.trim(), '双星初始参数');
  assert.equal(await owner.getAttribute('aria-expanded'), 'false');
  const ownerBox = await owner.boundingBox();
  const canvasBox = await canvas.boundingBox();
  assert.ok(ownerBox && canvasBox, 'missing visible owner or canvas bounds');
  const center = { x: ownerBox.x + ownerBox.width / 2, y: ownerBox.y + ownerBox.height / 2 };
  const ownerHit = await page.evaluate(({ x, y }) => {
    const target = document.elementFromPoint(x, y);
    return { tag: target?.tagName ?? null, testId: target?.closest('[data-testid]')?.getAttribute('data-testid') ?? null };
  }, center);
  assert.equal(ownerHit.testId, OWNER_ID, 'owner center is not the actual native hit target');
  const ownerPixels = await canvasMetrics(canvas, ownerBox);
  const ownerScreenshot = await page.screenshot({ animations: 'disabled' });
  const ownerPath = path.join(OUT, 'file-binary-lagrange-roche-390x844-owner.png');
  fs.writeFileSync(ownerPath, ownerScreenshot);

  await owner.click();
  assert.equal(await owner.getAttribute('aria-expanded'), 'true', 'actual native owner did not open');
  const editorId = await owner.getAttribute('aria-controls');
  assert.ok(editorId, 'owner has no linked local editor');
  const editor = page.locator('[id="' + editorId + '"]');
  await editor.waitFor({ state: 'visible' });
  const editorBox = await editor.boundingBox();
  assert.ok(editorBox && editorBox.width > 0 && editorBox.height > 0, 'local editor has no actual bounds');
  const fields = editor.locator('input,select');
  const fieldCount = await fields.count();
  assert.equal(fieldCount, 3, 'expected the three existing native static-scene fields');
  const valuesAtOpen = await fields.evaluateAll(els => els.map(el => ({
    tag: el.tagName, name: el.getAttribute('name'), value: el.value, checked: el.checked ?? null
  })));
  const fieldHits = [];
  for (let i = 0; i < fieldCount; i++) {
    const control = fields.nth(i);
    const rowReadability=await control.evaluate(el=>{
      const f=el.closest('form'),label=el.labels?.[0],scroll=f?.parentElement;
      if(!f||!label||!scroll)return null;
      let p=scroll.getBoundingClientRect(),fr=f.getBoundingClientRect();
      scroll.scrollTop+=fr.top-p.top-4;
      p=scroll.getBoundingClientRect();
      const l=label.getBoundingClientRect(),c=el.getBoundingClientRect();
      return {label:label.textContent?.trim(),scrollTop:scroll.scrollTop,
        complete:l.top>=p.top-.5&&l.bottom<=p.bottom+.5&&c.top>=p.top-.5&&c.bottom<=p.bottom+.5};
    });
    assert.ok(rowReadability?.label&&rowReadability.complete,'native form label and field must remain visible together, row '+i+' '+JSON.stringify(rowReadability));
    fieldHits.push({...await centerHit(control, page),rowReadability});
  }
  const editorPixels = await canvasMetrics(canvas, editorBox);
  const openPixels = await canvasMetrics(canvas);
  const openState = await staticState(page, canvas);
  assert.deepEqual(openState, beforeState, 'opening a read-only editor changed static state/camera');
  assert.equal(openPixels.rawPixelFNV1a, idlePixels.rawPixelFNV1a, 'opening the editor changed the underlying canvas pixels');
  const editorScreenshot = await page.screenshot({ animations: 'disabled' });
  const editorPath = path.join(OUT, 'file-binary-lagrange-roche-390x844-editor.png');
  fs.writeFileSync(editorPath, editorScreenshot);

  // Real sequential Tab focus crosses the native Apply buttons without activating
  // them, reaches all fields, then cancels from the final field with Escape.
  assert.equal(await owner.evaluate(el => document.activeElement === el), true, 'trusted owner click did not focus the trigger');
  const tabOrder = [];
  for (let i = 0; i < fieldCount; i++) {
    await page.keyboard.press('Tab');
    let reachedField = false;
    for (let skip = 0; skip < 3; skip++) {
      const focused = await fields.nth(i).evaluate(el => document.activeElement === el || el.contains(document.activeElement));
      if (focused) { reachedField = true; tabOrder.push({ type: 'field', index: i }); break; }
      const onApply = await editor.locator('button[type="submit"]').evaluateAll(buttons =>
        buttons.some(button => document.activeElement === button));
      assert.equal(onApply, true, 'Tab reached an unexpected element before field #' + (i + 1));
      tabOrder.push({ type: 'apply-button-focus-only', index: i });
      await page.keyboard.press('Tab');
    }
    assert.equal(reachedField, true, 'Tab did not reach native field #' + (i + 1));
  }
  const valuesAfterTab = await fields.evaluateAll(els => els.map(el => ({
    tag: el.tagName, name: el.getAttribute('name'), value: el.value, checked: el.checked ?? null
  })));
  assert.deepEqual(valuesAfterTab, valuesAtOpen, 'keyboard navigation changed a native field value');
  await fields.last().press('Escape');
  await editor.waitFor({ state: 'hidden' });
  assert.equal(await owner.getAttribute('aria-expanded'), 'false', 'Escape did not close the local editor');
  assert.equal(await owner.evaluate(el => document.activeElement === el), true, 'Escape did not restore focus to the owner');
  const afterState = await staticState(page, canvas);
  assert.deepEqual(afterState, beforeState, 'Escape/cancel changed initial state or camera');
  const afterPixels = await canvasMetrics(canvas);
  assert.equal(afterPixels.rawPixelFNV1a, idlePixels.rawPixelFNV1a, 'cancel changed the underlying canvas pixels');
  const restoredScreenshot = await page.screenshot({ animations: 'disabled' });
  const restoredPath = path.join(OUT, 'file-binary-lagrange-roche-390x844-restored.png');
  fs.writeFileSync(restoredPath, restoredScreenshot);
  assert.deepEqual(row.errors, [], 'runtime error or network access during the isolated file audit');

  const paintClear = ownerPixels.paintPixelsUnderMeasuredBox === 0 && editorPixels.paintPixelsUnderMeasuredBox === 0;
  row.readback = {
    mode: MODE, preset: PRESET, fileUrl: page.url(), viewport: VIEWPORT,
    ownerText: (await owner.textContent())?.trim(), ownerBox, ownerCenter: center, ownerHit,
    editorId, editorBox, nativeFieldCount: fieldCount, nativeFieldValuesReadOnly: valuesAtOpen,
    nativeFieldCenterHits: fieldHits, keyboardTabOrder: tabOrder, escapeRestoredOwnerFocus: true,
    staticStateBefore: beforeState, staticStateAfter: afterState,
    canvasPixels: {
      idle: idlePixels, owner: ownerPixels, editor: editorPixels, open: openPixels, restored: afterPixels,
      unchangedAcrossOpenAndCancel: idlePixels.rawPixelFNV1a === openPixels.rawPixelFNV1a &&
        idlePixels.rawPixelFNV1a === afterPixels.rawPixelFNV1a,
      paintClearanceOfOwnerAndEditor: paintClear,
      note: 'Paint is measured as canvas pixels differing from the dominant border background; it includes body, caption, grid, and other marks and is not semantically classified.'
    },
    html: row.html,
    screenshots: [ownerPath, editorPath, restoredPath].map(file => {
      const bytes = fs.readFileSync(file);
      return { file: path.relative(ROOT, file), bytes: bytes.length, sha256: sha256(bytes) };
    })
  };
  row.status = paintClear ? 'PASS_SCOPED_READ_ONLY_FILE_POPUP_CLEARANCE' : 'HOLD_SCOPED_FILE_PAINT_OVERLAP';
  return opened.context;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const report = {
    mission: 'M10 file-origin read-only owner/editor clearance; one normalized static binary classroom snapshot only',
    sourceRevision: sourceRevision(), pinnedBlobs: verifyPinnedBlobs(),
    requestedBrowserViewport: VIEWPORT, model: MODEL, preset: PRESET, rows: [],
    priorEvidence: {
      R604: { run: 48207990252, source: 'fcaaeb2e993e422ffadaa627f68c375990e79400', artifact: 16238118255 },
      R619: { run: 48210685791, source: 'b8dddf7e5d952ce036acf558c8e83a56e6c60a92', artifact: 16238574973,
        exercisedHost: 'web-only; file branch was not in the executed host loop' }
    },
    startedAt: new Date().toISOString()
  };
  let browser, context;
  try {
    browser = await launchBrowser();
    const row = { host: 'file', mode: MODE, preset: PRESET, status: 'HOLD', errors: [] };
    report.rows.push(row);
    try {
      const file = exportHtml();
      const html = fs.readFileSync(file);
      row.html = { bytes: html.length, sha256: sha256(html) };
      context = await auditFile(browser, file, row);
    } catch (error) {
      row.error = String(error?.stack || error);
    }
  } finally {
    if (context) await context.close();
    if (browser) await browser.close();
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(report, null, 2));
  }
  console.log(JSON.stringify(report, null, 2));
  if (report.rows.length !== 1 || report.rows[0]?.status !== 'PASS_SCOPED_READ_ONLY_FILE_POPUP_CLEARANCE') {
    console.error('DOT_DIRECT_M10_FILE_POPUP_R652: HOLD');
    process.exitCode = 1;
  } else console.log('DOT_DIRECT_M10_FILE_POPUP_R652: PASS (one scoped static file-origin row)');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
