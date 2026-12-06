import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { startDistServer } from './visual-audit.mjs';

const ALL_MODELS = [
  { code: 'W01', id: 'wave-vibration-coupling', file: 'simulations/wave-vibration-coupling/plugin.ts' },
  { code: 'W02', id: 'wave-2d-ripple-fdtd', file: 'simulations/wave-2d-ripple-fdtd/presets.ts' },
  { code: 'E07', id: 'em-ac-generator-rms', file: 'simulations/em-ac-generator-rms/presets.ts' },
  { code: 'E08', id: 'em-transformer-grid', file: 'simulations/em-transformer-grid/presets.ts' }
];
const COMMIT_SUBJECT = execFileSync('git', ['log', '-1', '--format=%s'], { encoding: 'utf8' }).trim();
const selection = process.env.CL2_MODEL ?? COMMIT_SUBJECT.match(/\[CL2:(W01|W02|E07|E08|ALL|BASELINE)\]/)?.[1];
if (!selection) throw new Error('Commit subject must include one [CL2:<model|ALL|BASELINE>] selector.');
const MODELS = selection === 'ALL' || selection === 'BASELINE'
  ? ALL_MODELS
  : ALL_MODELS.filter((model) => model.code === selection);
const ENVS = [
  { tag: '1024x571', width: 1024, height: 571, dpr: 1, theme: 'chalkboard' },
  { tag: '1920x1080', width: 1920, height: 1080, dpr: 1, theme: 'chalkboard' },
  { tag: '3840x2160', width: 3840, height: 2160, dpr: 1, theme: 'chalkboard' },
  { tag: '390x844-dpr2', width: 390, height: 844, dpr: 2, theme: 'chalkboard' },
  { tag: '1920x1080-projector', width: 1920, height: 1080, dpr: 1, theme: 'projector' }
];
const ROOT = process.cwd();
const SHA = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build=JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json'));const walk=d=>fs.readdirSync(d,{withFileTypes:true}).sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:0).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?walk(p):e.name==='t02-build-provenance.json'?[]:[[path.relative('apps/web/dist',p),createHash('sha256').update(fs.readFileSync(p)).digest('hex')]];});assert.equal(build.source,SHA);assert.equal(build.distSha256,createHash('sha256').update(JSON.stringify(walk('apps/web/dist'))).digest('hex'));assert.equal(build.indexSha256,createHash('sha256').update(fs.readFileSync('apps/web/dist/index.html')).digest('hex'));
const TAG = 'run-' + (process.env.GITHUB_RUN_ID ?? 'local') + '-' + SHA.slice(0, 12);
const OUT = path.resolve(ROOT, 'artifacts/luna-cloud-2-audit/' + TAG);
const REPORT = path.join(OUT, 'report.json');
const SUMMARY = path.join(OUT, 'summary.md');
const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath();
if (!fs.existsSync(executable)) throw new Error('The public-runner Chromium binary is missing.');
fs.mkdirSync(OUT, { recursive: true });
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const slug = (value) => value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '');
const frames = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
function extractPresetBlock(source, file) {
  const marker = source.indexOf('presets:');
  const open = marker >= 0 ? source.indexOf('[', marker) : source.indexOf('[', source.indexOf('='));
  if (open < 0) throw new Error('Could not locate a preset array in ' + file);
  let depth = 0, quote = '', escaped = false, lineComment = false, blockComment = false;
  for (let i = open; i < source.length; i += 1) {
    const c = source[i], next = source[i + 1];
    if (lineComment) { if (c === '\n') lineComment = false; continue; }
    if (blockComment) { if (c === '*' && next === '/') { blockComment = false; i += 1; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '/' && next === '/') { lineComment = true; i += 1; continue; }
    if (c === '/' && next === '*') { blockComment = true; i += 1; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '[') depth += 1;
    if (c === ']') {
      depth -= 1;
      if (depth === 0) return source.slice(open, i + 1);
    }
  }
  throw new Error('Unterminated preset array in ' + file);
}
function presetIds(file) {
  const text = extractPresetBlock(fs.readFileSync(path.resolve(ROOT, file), 'utf8'), file);
  const ids = [...text.matchAll(/\bid\s*:\s*(['"])([^'"]+)\1/g)].map((m) => m[2]);
  if (!ids.length || new Set(ids).size !== ids.length) throw new Error('Could not derive unique preset ids from ' + file);
  return ids;
}
function presetLabels(file) {
  const text = extractPresetBlock(fs.readFileSync(path.resolve(ROOT, file), 'utf8'), file);
  const entries = [...text.matchAll(/\bid\s*:\s*(['"])([^'"]+)\1\s*,\s*name\s*:\s*(['"])([^'"]*)\3/gs)]
    .map((match) => [match[2], match[4]]);
  if (!entries.length || new Set(entries.map(([id]) => id)).size !== entries.length) throw new Error('Could not derive unique preset labels from ' + file);
  return new Map(entries);
}
async function fingerprint(page) {
  return page.locator('[data-testid="simulation-canvas"]').evaluate((canvas) => {
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !canvas.width || !canvas.height) return null;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let h = 2166136261;
    for (let i = 0; i < data.length; i += 1) { h ^= data[i] ?? 0; h = Math.imul(h, 16777619); }
    return { width: canvas.width, height: canvas.height, hash: (h >>> 0).toString(16) };
  });
}
async function metrics(page) {
  return page.evaluate(() => {
    const box = (selector) => {
      const node = document.querySelector(selector);
      if (!node) return null;
      const r = node.getBoundingClientRect(), s = getComputedStyle(node);
      if (!r.width || !r.height || s.display === 'none' || s.visibility === 'hidden') return null;
      return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    };
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
    const shell = document.querySelector('[data-testid="app-shell"]');
    const formulaNodes = [...document.querySelectorAll('[data-testid="formula-card"] .pf-right-formula, [data-testid="fullscreen-formula"] .pf-right-formula')];
    const overflowingFormulas = formulaNodes.filter((n) => n.scrollWidth > n.clientWidth + 2).map((n) => ({
      text: (n.textContent ?? '').trim(), scrollWidth: n.scrollWidth, clientWidth: n.clientWidth,
      card: (n.closest('[data-testid="formula-card"]')?.textContent ?? '').trim()
    }));
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      modelId: shell?.dataset.modelId ?? null, appMode: shell?.dataset.appMode ?? null,
      theme: document.documentElement.dataset.theme ?? null,
      canvas: box('[data-testid="simulation-canvas"]'),
      backing: canvas ? { width: canvas.width, height: canvas.height } : null,
      panel: box('[data-testid="right-control-panel"]'), scope: box('[data-testid="floating-scope-dock"]'),
      formulaCount: document.querySelectorAll('[data-testid="formula-card"], [data-testid="fullscreen-formula"]').length,
      katexCount: document.querySelectorAll('.katex').length,
      katexErrorCount: document.querySelectorAll('.katex-error').length,
      katexFontLoaded: document.fonts.check('16px KaTeX_Main'),
      formulaOverflowCount: overflowingFormulas.length, overflowingFormulas,
      zoom: document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent?.trim() ?? null
    };
  });
}
async function screenshot(page, name, cssScale = false) {
  await page.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); });
  const bytes = await page.screenshot({ path: path.join(OUT, name), animations: 'disabled', timeout: 30000, ...(cssScale ? { scale: 'css' } : {}) });
  return { file: name, sha256: sha256(bytes), bytes: bytes.length };
}
async function emitReviewImage(page, label) {
  const bytes = await page.screenshot({ type: 'jpeg', quality: 68, scale: 'css', animations: 'disabled', timeout: 30000 });
  console.log('CL2_REVIEW_IMAGE', JSON.stringify({ label, width: await page.evaluate(() => innerWidth), height: await page.evaluate(() => innerHeight), imageBase64: bytes.toString('base64') }));
}
async function toolsMenu(page) {
  const button = page.getByTestId('btn-tools-menu');
  assert.equal(await button.isVisible(), true, 'Tools button is not visible');
  if (!(await page.getByTestId('tools-menu').isVisible())) await button.click();
}
async function openPanel(page) {
  if (await page.getByTestId('preset-select').isVisible()) return;
  await toolsMenu(page);
  await page.getByTestId('btn-tools-parameter-panel').click();
  await page.getByTestId('preset-select').waitFor({ state: 'visible', timeout: 6000 });
}
async function closePanel(page) {
  if (!(await page.getByTestId('preset-select').isVisible())) return;
  await toolsMenu(page);
  await page.getByTestId('btn-tools-parameter-panel').click();
  await page.getByTestId('preset-select').waitFor({ state: 'hidden', timeout: 6000 });
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('btn-tools-menu').click();
}
async function setProjector(page) {
  const before = await page.evaluate(() => document.documentElement.dataset.theme ?? null);
  assert.equal(before, 'chalkboard', 'isolated browser context did not start in chalkboard theme');
  await toolsMenu(page);
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'projector', undefined, { timeout: 5000 });
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('btn-tools-menu').click();
  return { before, after: await page.evaluate(() => document.documentElement.dataset.theme ?? null), clickedRealToolsButton: true };
}
function addIssue(row, error) { row.issues.push(error instanceof Error ? error.message : String(error)); }

async function auditPreset(page, model, env, id, label, ids, external) {
  const row = { code: model.code, model: model.id, preset: id, presetText: label, viewport: env.tag,
    viewportCss: { width: env.width, height: env.height, dpr: env.dpr }, expectedTheme: env.theme, actualTheme: null,
    optionInventoryMatched: null, state: null, canvas: null, screenshot: null, cssScaleScreenshot: null,
    externalRequests: external.slice(), pageErrors: [], consoleErrors: [], failedResponses: [], issues: [] };
  try {
    await openPanel(page);
    const select = page.getByTestId('preset-select');
    const liveIds = await select.locator('option').evaluateAll((nodes) => nodes.map((n) => n.value).filter(Boolean));
    row.optionInventoryMatched = JSON.stringify(liveIds) === JSON.stringify(ids);
    if (!row.optionInventoryMatched) throw new Error('DOM inventory differs from presets.ts: ' + JSON.stringify({ source: ids, dom: liveIds }));
    await select.selectOption(id);
    await page.waitForFunction((value) => document.querySelector('[data-testid="preset-select"]')?.value === value, id, { timeout: 7000 });
    row.state = await select.inputValue();
    assert.equal(row.state, id, 'actual selection differs from requested preset');
    await frames(page);
    if (env.dpr === 2) await closePanel(page);
    row.actualTheme = await page.evaluate(() => document.documentElement.dataset.theme ?? null);
    assert.equal(row.actualTheme, env.theme, 'html[data-theme] differs from requested theme');
    row.canvas = await metrics(page);
    assert.equal(row.canvas.modelId, model.id, 'wrong model mounted');
    assert.equal(row.canvas.appMode, 'studio', 'workbench mode not active');
    assert.ok(row.canvas.canvas && row.canvas.backing?.width && row.canvas.backing?.height, 'canvas or backing store is empty');
    if (row.canvas.katexCount && !row.canvas.katexFontLoaded) row.issues.push('KaTeX formula font did not load in browser');
    if (row.canvas.katexErrorCount) row.issues.push('KaTeX rendered an invalid formula');
    if (row.canvas.formulaOverflowCount) row.issues.push('formula card horizontal overflow');
    const base = model.code + '_' + slug(id) + '_' + env.tag + '_studio';
    row.screenshot = await screenshot(page, base + '.png');
    if (env.dpr === 2) row.cssScaleScreenshot = await screenshot(page, base + '_css-scale.png', true);
    if (model.code === 'W01' && env.tag === '1024x571' && [
      'transverse-slope-rule', 'standing-wave-nodes', 'interference-in-phase',
      'doppler-moving-source', 'supersonic-mach-cone', 'doppler-sonic-boundary'
    ].includes(id)) {
      await emitReviewImage(page, model.code + ' ' + id + ' formula card ' + env.tag);
    }
    if (model.code === 'W01' && env.tag === '1024x571' &&
      ['doppler-moving-source', 'supersonic-mach-cone', 'doppler-sonic-boundary'].includes(id)) {
      const formulaScroll = page.locator('[data-testid="right-control-panel"] .pf-parameter-scroll');
      await formulaScroll.evaluate((node) => { node.scrollTop = node.scrollHeight; });
      await frames(page);
      await emitReviewImage(page, model.code + ' ' + id + ' formula card lower ' + env.tag);
      await formulaScroll.evaluate((node) => { node.scrollTop = 0; });
      await frames(page);
    }
    if (env.dpr === 2 && (model.code === 'W01' || model.code === 'W02' || model.code === 'E07' || model.code === 'E08')) {
      await emitReviewImage(page, model.code + ' ' + id + ' studio ' + env.tag);
    }
    if (row.issues.length) console.log('CL2_ROW_ISSUES', JSON.stringify({ code: row.code, preset: row.preset, viewport: row.viewport, issues: row.issues, metrics: row.canvas }));
  } catch (error) { addIssue(row, error); }
  return row;
}

async function auditInteractions(page, model, ids) {
  const result = { code: model.code, model: model.id, viewport: '1920x1080', parameterDrag: null, manualPanZoom: null, playback: null, lateScreenshot: null, issues: [] };
  try {
    await openPanel(page);
    const preset = page.getByTestId('preset-select');
    await preset.selectOption(ids[0]);
    await page.waitForFunction((id) => document.querySelector('[data-testid="preset-select"]')?.value === id, ids[0], { timeout: 5000 });
    await frames(page);
    const sliders = await page.locator('[data-testid^="param-slider-"]').evaluateAll((nodes) => nodes
      .filter((n) => n instanceof HTMLInputElement && n.type === 'range' && !n.disabled)
      .map((n) => ({ id: n.dataset.testid ?? '', key: n.id.replace(/^param-/, ''), min: n.min, max: n.max, value: n.value })));
    const preferredSliderKey = model.id === 'wave-2d-ripple-fdtd' ? 'wavelengthCells'
      : model.id === 'wave-vibration-coupling' ? 'amplitude' : null;
    const slider = sliders.find((s) => s.key === preferredSliderKey && Number(s.max) > Number(s.min))
      ?? sliders.find((s) => Number(s.max) > Number(s.min));
    assert.ok(slider, 'no adjustable numeric slider visible');
    const control = page.getByTestId(slider.id);
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    assert.ok(box && box.width > 60 && box.height > 4, 'parameter slider hit area is unusable');
    const beforeValue = await control.inputValue(), label = page.getByTestId('param-value-' + slider.key);
    const beforeLabel = await label.innerText(), beforeCanvas = await fingerprint(page);
    assert.ok(beforeCanvas, 'canvas fingerprint missing before drag');
    const startFraction = Math.max(0.1, Math.min(0.9, (Number(beforeValue) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))));
    const targetFraction = startFraction < 0.5 ? 0.82 : 0.18;
    result.parameterDrag = { slider: slider.id, before: beforeValue, beforeLabel, startFraction, targetFraction, gesture: 'mouse down/move/up on actual range thumb' };
    await page.mouse.move(box.x + box.width * startFraction, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * targetFraction, box.y + box.height / 2, { steps: 10 });
    await page.mouse.up();
    result.parameterDrag.observedImmediately = await control.inputValue();
    await page.waitForFunction(({ id, value }) => {
      const n = document.querySelector('[data-testid="' + id + '"]');
      return n instanceof HTMLInputElement && n.value !== value;
    }, { id: slider.id, value: beforeValue }, { timeout: 7000 });
    await frames(page);
    const afterValue = await control.inputValue(), afterLabel = await label.innerText();
    Object.assign(result.parameterDrag, { after: afterValue, afterLabel, beforeCanvasHash: beforeCanvas.hash });
    assert.notEqual(afterValue, beforeValue, 'real drag did not change parameter');
    assert.notEqual(afterLabel, beforeLabel, 'displayed parameter did not synchronize');
    const readParameterTime = async () => page.getByTestId('topbar').innerText().then((text) => {
      const match = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
      return match ? Number(match[1]) : null;
    });
    // E08 solves steady-state RMS values and the host intentionally blocks
    // transient playback for this model; validate its real parameter response
    // and preserve that restriction instead of requiring a fake time readout.
    const quasiStatic = model.code === 'E08';
    const parameterStartTime = await readParameterTime();
    if (!quasiStatic) assert.ok(Number.isFinite(parameterStartTime), 'simulation time is absent during parameter interaction');
    const playAfterParameter = page.getByTestId('btn-play-pause');
    if (quasiStatic) {
      assert.equal(await playAfterParameter.isDisabled(), true, 'quasistatic RMS model must not imply transient playback');
      result.playback = { mode: 'quasistatic-rms', enabled: false, reason: 'host blocks transient playback for this steady-state model' };
      const afterCanvas = await fingerprint(page);
      Object.assign(result.parameterDrag, { beforeCanvasHash: beforeCanvas.hash, afterCanvasHash: afterCanvas?.hash ?? null,
        canvasChangedAfterParameter: Boolean(afterCanvas && afterCanvas.hash !== beforeCanvas.hash), parameterStartTime: null, parameterDynamicTime: null });
      assert.ok(afterCanvas && afterCanvas.hash !== beforeCanvas.hash, 'parameter change did not alter the steady-state canvas');
      result.parameterDrag.screenshot = await screenshot(page, model.code + '_' + slug(ids[0]) + '_1920x1080_studio-after-drag.png');
    } else {
      assert.equal(await playAfterParameter.isDisabled(), false, 'valid preset unexpectedly disabled playback');
      await playAfterParameter.click();
      await page.waitForFunction(() => document.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label') === '暂停', undefined, { timeout: 5000 });
      await page.waitForFunction((before) => {
        const text = document.querySelector('[data-testid="topbar"]')?.textContent ?? '';
        const match = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
        return match && Number(match[1]) > before + 0.75;
      }, parameterStartTime, { timeout: 7000 });
      const parameterDynamicTime = await readParameterTime(), afterCanvas = await fingerprint(page);
      await playAfterParameter.click();
      await page.waitForFunction(() => document.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label') === '运行', undefined, { timeout: 5000 });
      Object.assign(result.parameterDrag, {
        beforeCanvasHash: beforeCanvas.hash, afterCanvasHash: afterCanvas?.hash ?? null,
        canvasChangedAfterPlayback: Boolean(afterCanvas && afterCanvas.hash !== beforeCanvas.hash),
        parameterStartTime, parameterDynamicTime
      });
      assert.ok(afterCanvas && afterCanvas.hash !== beforeCanvas.hash, 'parameter change did not produce a different evolving canvas');
      result.parameterDrag.screenshot = await screenshot(page, model.code + '_' + slug(ids[0]) + '_1920x1080_studio-after-drag.png');
      await page.getByTestId('btn-reset').click();
      await page.waitForFunction(() => {
        const text = document.querySelector('[data-testid="topbar"]')?.textContent ?? '';
        const match = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
        return match && Number(match[1]) <= 0.001;
      }, undefined, { timeout: 5000 });
    }

    await preset.selectOption(ids[1] ?? ids[0]);
    await frames(page);
    await preset.selectOption(ids[0]);
    await frames(page);
    const reset = page.getByTestId('btn-reset-view');
    assert.equal(await reset.isVisible(), true, 'reset-view control is missing');
    await reset.click();
    await frames(page);
    const canvas = page.getByTestId('simulation-canvas'), rect = await canvas.boundingBox();
    assert.ok(rect && rect.width > 200 && rect.height > 150, 'canvas too small for manual pan');
    const beforePan = await fingerprint(page), x = rect.x + Math.max(10, rect.width * 0.06), y = rect.y + rect.height * 0.86;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + 64, y - 36, { steps: 8 }); await page.mouse.up();
    await frames(page);
    const afterPan = await fingerprint(page);
    assert.ok(beforePan && afterPan && beforePan.hash !== afterPan.hash, 'manual drag did not change rendered view');
    const zoom = page.getByTestId('viewport-zoom-badge'), zoomBefore = (await zoom.innerText()).trim();
    await page.mouse.move(rect.x + rect.width * 0.48, rect.y + rect.height * 0.5);
    await page.mouse.wheel(0, -180);
    await page.waitForFunction((before) => document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent?.trim() !== before, zoomBefore, { timeout: 5000 });
    const zoomAfter = (await zoom.innerText()).trim(), afterZoom = await fingerprint(page);
    assert.notEqual(zoomAfter, zoomBefore, 'manual zoom badge did not change');
    assert.ok(afterZoom && afterPan && afterZoom.hash !== afterPan.hash, 'wheel zoom did not repaint canvas');
    await reset.click();
    result.manualPanZoom = { beforePanHash: beforePan.hash, afterPanHash: afterPan.hash, zoomBefore, zoomAfter, resetAvailable: true };

    const play = page.getByTestId('btn-play-pause');
    assert.equal(await play.isVisible(), true, 'play/pause control missing');
    if (await play.isDisabled()) {
      result.playback = { outcome: model.id === 'em-transformer-grid' ? 'NOT_APPLICABLE' : 'DISABLED', reason: 'Actual UI disables playback for this model.' };
      assert.equal(model.id, 'em-transformer-grid', 'play unexpectedly disabled for a time-evolving model');
    } else {
      const readTime = async () => page.getByTestId('topbar').innerText().then((text) => {
        const m = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
        return m ? Number(m[1]) : null;
      });
      const start = await readTime();
      const beforePlayback = await fingerprint(page);
      assert.ok(Number.isFinite(start), 'displayed simulation time is absent');
      assert.ok(beforePlayback, 'canvas fingerprint missing before playback');
      await play.click();
      await page.waitForFunction(() => document.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label') === '暂停', undefined, { timeout: 5000 });
      await page.waitForFunction((before) => {
        const text = document.querySelector('[data-testid="topbar"]')?.textContent ?? '';
        const m = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
        return m && Number(m[1]) > before + 0.005;
      }, start, { timeout: 7000 });
      const running = await readTime();
      const duringPlayback = await fingerprint(page);
      assert.ok(duringPlayback && duringPlayback.hash !== beforePlayback.hash, 'real playback did not change the rendered canvas');
      await play.click();
      await page.waitForFunction(() => document.querySelector('[data-testid="btn-play-pause"]')?.getAttribute('aria-label') === '运行', undefined, { timeout: 5000 });
      const paused = await readTime();
      await page.waitForTimeout(450);
      const settled = await readTime();
      assert.ok(Math.abs(settled - paused) <= 0.011, 'time continued advancing after pause');
      assert.ok(running > start + 0.005, 'simulation clock did not advance');
      result.lateScreenshot = await screenshot(page, model.code + '_' + slug(ids[0]) + '_1920x1080_studio-late-paused.png');
      await page.getByTestId('btn-reset').click();
      await page.waitForFunction(() => {
        const text = document.querySelector('[data-testid="topbar"]')?.textContent ?? '';
        const m = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
        return m && Number(m[1]) <= 0.001;
      }, undefined, { timeout: 5000 });
      result.playback = { outcome: 'PASS', start, running, paused, settled, resetToInitialTime: true, renderedMotion: true };
    }
  } catch (error) { addIssue(result, error); }
  return result;
}

async function auditW02InvalidConfiguration(page) {
  const result = { code: 'W02', model: 'wave-2d-ripple-fdtd', viewport: '390x844-dpr2', preset: 'fdtd-overlap-invalid', requested: null, timeBefore: null, timeAfter: null, playbackControl: null, screenshot: null, issues: [] };
  try {
    await openPanel(page);
    const select = page.getByTestId('preset-select');
    await select.selectOption('fdtd-overlap-invalid');
    await page.waitForFunction(() => document.querySelector('[data-testid="preset-select"]')?.value === 'fdtd-overlap-invalid', undefined, { timeout: 5000 });
    const width = page.getByTestId('param-slider-slitWidthCells'), separation = page.getByTestId('param-slider-slitSepCells');
    result.requested = { slitWidthCells: await width.inputValue(), slitSeparationCells: await separation.inputValue() };
    assert.deepEqual(result.requested, { slitWidthCells: '20', slitSeparationCells: '14' }, 'the invalid request boundary was changed in the actual controls');
    const readTime = async () => page.getByTestId('topbar').innerText().then((text) => {
      const m = text.match(/\bt\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*s/i);
      return m ? Number(m[1]) : null;
    });
    result.timeBefore = await readTime();
    assert.equal(result.timeBefore, 0, 'invalid request did not start at the initial physical time');
    const play = page.getByTestId('btn-play-pause');
    result.playbackControl = { visible: await play.isVisible(), disabled: await play.isDisabled() };
    assert.equal(result.playbackControl.visible, true, 'actual playback control is missing for the invalid request');
    if (!result.playbackControl.disabled) {
      await play.click();
      await page.waitForTimeout(800);
      result.timeAfter = await readTime();
      if (await play.getAttribute('aria-label') === '暂停') await play.click();
    } else result.timeAfter = await readTime();
    assert.equal(result.timeAfter, 0, 'invalid physical configuration advanced the simulation clock');
    await closePanel(page);
    result.screenshot = await screenshot(page, 'W02_fdtd-overlap-invalid_390x844-dpr2_interaction.png', true);
    await emitReviewImage(page, 'W02 fdtd-overlap-invalid post-fix mobile interaction');
  } catch (error) { addIssue(result, error); }
  return result;
}

async function auditStory(page, model, ids, labels) {
  const rows = [];
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model.id, { timeout: 12000 });
    await page.keyboard.press('Shift+F5');
    await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'story', undefined, { timeout: 7000 });
    await page.getByTestId('story-hud').waitFor({ state: 'visible', timeout: 7000 });
    const first = await page.getByTestId('story-progress').innerText();
    assert.equal(first.split('/')[1], String(ids.length), 'Story deck omits source presets');
    for (let i = 0; i < ids.length; i += 1) {
      const expected = (i + 1) + '/' + ids.length, row = { code: model.code, model: model.id, preset: ids[i], mode: 'generated-story', progress: expected, screenshot: null, issues: [] };
      try {
        await page.waitForFunction((p) => document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === p, expected, { timeout: 8000 });
        await frames(page);
        row.caption = await page.getByTestId('story-caption').innerText();
        const captionWithoutStepNumber = row.caption.replace(/^[0-9]+[.][ ]*/, '');
        const sourceLabelWithoutStepNumber = (labels.get(ids[i]) ?? '').replace(/^[0-9]+[.][ ]*/, '');
        assert.equal(captionWithoutStepNumber, sourceLabelWithoutStepNumber, 'Story caption differs from source preset label');
        row.canvas = await metrics(page);
        assert.equal(row.canvas.appMode, 'story', 'Story mode not active');
        assert.ok(row.canvas.canvas, 'Story canvas missing');
        row.screenshot = await screenshot(page, model.code + '_' + slug(ids[i]) + '_1920x1080_story.png');
        if (i === 0) await emitReviewImage(page, model.code + ' ' + ids[i] + ' Story 1920x1080');
        if (i + 1 < ids.length) await page.getByTestId('btn-story-next').click();
      } catch (error) { addIssue(row, error); }
      rows.push(row);
    }
  } catch (error) {
    rows.push({ code: model.code, model: model.id, mode: 'generated-story', fatal: true, issues: [error instanceof Error ? error.message : String(error)] });
  }
  return rows;
}

const report = {
  schemaVersion: 2, tag: TAG, selection, commitSubject: COMMIT_SUBJECT, sourceSha: SHA,
  branch: execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim(),
  capturedAt: new Date().toISOString(),
  browser: { executablePath: executable, version: null, profile: 'isolated Playwright temporary profile; no user browser profile; service workers blocked' },
  build: { basePath: '/PhysForge/', origin: null },
  modelInventory: [], environments: ENVS, studioRows: [], directSpeechRows: [], storyRows: [], interactionRows: [], invalidConfigurationRows: [], errors: []
};
let browser, server;
try {
  const served = await startDistServer();
  server = served.server; report.build.origin = served.origin;
  browser = await chromium.launch({ executablePath: executable, headless: true, args: ['--disable-background-networking', '--disable-sync', '--no-first-run', '--no-default-browser-check'] });
  report.browser.version = browser.version();
  for (const model of MODELS) {
    const ids = presetIds(model.file), inventory = { code: model.code, id: model.id, file: model.file, ids, count: ids.length, environments: [] };
    report.modelInventory.push(inventory);
    const labels = presetLabels(model.file);
    for (const env of ENVS) {
      const context = await browser.newContext({ viewport: { width: env.width, height: env.height }, deviceScaleFactor: env.dpr, serviceWorkers: 'block', locale: 'zh-CN', colorScheme: env.theme === 'projector' ? 'light' : 'dark' });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const pageErrors = [], consoleErrors = [], failedResponses = [], external = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
      page.on('response', (r) => { if (r.status() >= 400) failedResponses.push({ status: r.status(), url: r.url() }); });
      page.on('request', (r) => { const u = r.url(); if (/^https?:/i.test(u) && !u.startsWith(served.origin + '/')) external.push(u); });
      await context.route('**/*', async (route) => {
        const u = route.request().url();
        if (/^https?:/i.test(u) && !u.startsWith(served.origin + '/')) {
          if (!external.includes(u)) external.push(u);
          await route.abort();
        } else await route.continue();
      });
      try {
        const url = new URL('/PhysForge/', served.origin); url.searchParams.set('model', model.id);
        await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model.id, { timeout: 15000 });
        await page.waitForFunction(() => {
          const canvas = document.querySelector('[data-testid="simulation-canvas"]'), rect = canvas?.getBoundingClientRect();
          return canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0 && rect && rect.width > 0 && rect.height > 0;
        }, undefined, { timeout: 15000 });
        await frames(page);
        if (env.theme === 'projector') inventory.projectorThemeAction = await setProjector(page);
        if (!(await page.getByTestId('preset-select').isVisible().catch(() => false))) await openPanel(page);
        const options = await page.getByTestId('preset-select').locator('option').evaluateAll((nodes) => nodes.map((n) => ({ id: n.value, text: (n.textContent ?? '').trim() })));
        const domIds = options.map((o) => o.id).filter(Boolean), matched = JSON.stringify(domIds) === JSON.stringify(ids);
        inventory.environments.push({ viewport: env.tag, actualIds: domIds, matched, sourceMissing: ids.filter((id) => !domIds.includes(id)), domOnly: domIds.filter((id) => !ids.includes(id)) });
        if (!matched) report.errors.push(model.code + ' ' + env.tag + ' source/DOM preset mismatch');
        for (const id of ids) {
          const row = await auditPreset(page, model, env, id, labels.get(id) ?? '', ids, external);
          row.pageErrors = pageErrors.slice(); row.consoleErrors = consoleErrors.slice(); row.failedResponses = failedResponses.slice();
          report.studioRows.push(row);
          fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
          console.log('C_STUDIO', row.code, row.preset, row.viewport, row.issues.length ? 'ISSUE' : 'CAPTURED');
          if (env.tag === '1920x1080') {
            const stage = { code: model.code, model: model.id, preset: id, mode: 'direct-stage', screenshot: null, issues: [] };
            try {
              await page.getByTestId('btn-fullscreen-speech').click();
              await page.waitForFunction((modelId) => {
                const shell = document.querySelector('[data-testid="app-shell"]');
                return shell?.dataset.modelId === modelId && shell.dataset.appMode === 'stage';
              }, model.id, { timeout: 7000 });
              await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible', timeout: 7000 });
              stage.canvas = await metrics(page);
              assert.ok(stage.canvas.canvas, 'direct speech canvas missing');
              const play = page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
              stage.playControlVisible = await play.isVisible();
              assert.equal(stage.playControlVisible, true, 'direct speech play/pause control missing');
              stage.screenshot = await screenshot(page, model.code + '_' + slug(id) + '_1920x1080_direct-stage.png');
              if (id === ids[0]) await emitReviewImage(page, model.code + ' ' + id + ' direct speech 1920x1080');
              await page.getByTestId('btn-exit-fullscreen-speech').click();
              await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'studio', undefined, { timeout: 7000 });
            } catch (error) { addIssue(stage, error); }
            stage.pageErrors = pageErrors.slice(); stage.consoleErrors = consoleErrors.slice(); stage.failedResponses = failedResponses.slice(); stage.externalRequests = external.slice();
            report.directSpeechRows.push(stage);
          }
        }
        if (env.tag === '1920x1080') {
          report.interactionRows.push(await auditInteractions(page, model, ids));
          fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
          report.storyRows.push(...await auditStory(page, model, ids, labels));
        }
        if (model.code === 'W02' && env.tag === '390x844-dpr2') {
          const invalid = await auditW02InvalidConfiguration(page);
          invalid.pageErrors = pageErrors.slice(); invalid.consoleErrors = consoleErrors.slice(); invalid.failedResponses = failedResponses.slice(); invalid.externalRequests = external.slice();
          report.invalidConfigurationRows.push(invalid);
          fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
        }
      } catch (error) {
        report.errors.push(model.code + ' ' + env.tag + ': ' + (error instanceof Error ? error.stack ?? error.message : String(error)));
      } finally {
        for (const row of report.studioRows.filter((r) => r.code === model.code && r.viewport === env.tag)) {
          row.pageErrors = pageErrors.slice(); row.consoleErrors = consoleErrors.slice(); row.failedResponses = failedResponses.slice(); row.externalRequests = external.slice();
        }
        await context.close(); fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
      }
    }
  }
} catch (error) { report.errors.push(error instanceof Error ? error.stack ?? error.message : String(error)); }
finally {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
  const failed = {
    studio: report.studioRows.filter((r) => r.issues.length).length,
    stage: report.directSpeechRows.filter((r) => r.issues.length).length,
    story: report.storyRows.filter((r) => r.issues.length).length,
    interaction: report.interactionRows.filter((r) => r.issues.length).length
  };
  const failedRows = {
    studio: report.studioRows.filter((r) => r.issues.length).map(({ code, preset, viewport, issues, canvas }) => ({ code, preset, viewport, issues, canvas })),
    directSpeech: report.directSpeechRows.filter((r) => r.issues.length).map(({ code, preset, issues }) => ({ code, preset, issues })),
    story: report.storyRows.filter((r) => r.issues.length).map(({ code, preset, issues }) => ({ code, preset, issues })),
    interaction: report.interactionRows.filter((r) => r.issues.length).map(({ code, parameterDrag, manualPanZoom, playback, issues }) => ({ code, parameterDrag, manualPanZoom, playback, issues })),
    invalidConfiguration: report.invalidConfigurationRows.filter((r) => r.issues.length).map(({ code, requested, timeBefore, timeAfter, issues }) => ({ code, requested, timeBefore, timeAfter, issues }))
  };
  console.log('CL2_FAILED_ROWS', JSON.stringify(failedRows));
  const total = report.modelInventory.reduce((n, m) => n + m.count, 0);
  const browserIssues = report.studioRows.reduce((n, r) => n + r.externalRequests.length + r.pageErrors.length + r.consoleErrors.length + r.failedResponses.length, 0);
  const summary = [
    '# Luna Cloud 2 Browser Audit', '',
    '- Source SHA: ' + SHA,
    '- Commit selection: ' + selection + ' (' + COMMIT_SUBJECT + ')',
    '- Models in this run: ' + MODELS.map((m) => m.code + ' ' + m.id).join(', '),
    '- Browser: Chromium ' + (report.browser.version ?? 'NOT_STARTED') + ' at ' + executable + '; isolated Playwright temporary profile; service workers blocked.',
    '- Built base path: /PhysForge/.',
    '- Source-derived inventory: ' + report.modelInventory.map((m) => m.code + ' ' + m.count).join(', ') + ' (' + total + ' presets).',
    '- Studio rows: ' + report.studioRows.length + ' (failed ' + failed.studio + '); direct speech rows: ' + report.directSpeechRows.length + ' (failed ' + failed.stage + '); generated Story rows: ' + report.storyRows.length + ' (failed ' + failed.story + '); interaction rows: ' + report.interactionRows.length + ' (failed ' + failed.interaction + '); W02 invalid-configuration rows: ' + report.invalidConfigurationRows.length + '.',
    '- Browser/network/HTTP issues in studio rows: ' + browserIssues + '.',
    '- Script errors: ' + report.errors.length + '.',
    '',
    'report.json records actual DOM inventory, viewport/mode/theme/DPR, screenshot SHA-256, formula metrics, console/network failures and live interactions.'
  ].join('\n') + '\n';
  fs.writeFileSync(SUMMARY, summary);
  console.log('CL2_AUDIT_SUMMARY', JSON.stringify({ sourceSha: SHA, selection, browser: report.browser.version, inventory: report.modelInventory.map(({ code, count }) => ({ code, count })), studioRows: report.studioRows.length, directSpeechRows: report.directSpeechRows.length, storyRows: report.storyRows.length, interactionRows: report.interactionRows.length, invalidConfigurationRows: report.invalidConfigurationRows.length, failed, browserIssues, errors: report.errors.length }));
  if (failed.studio || failed.stage || failed.story || failed.interaction || report.invalidConfigurationRows.some((r) => r.issues.length) || browserIssues || report.errors.length ||
      report.directSpeechRows.some((r) => (r.pageErrors?.length ?? 0) || (r.consoleErrors?.length ?? 0) || (r.failedResponses?.length ?? 0) || (r.externalRequests?.length ?? 0))) process.exitCode = 1;
}
