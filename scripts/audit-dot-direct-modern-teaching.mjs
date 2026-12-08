import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const root = process.cwd();
const dist = path.join(root, 'apps/web/dist');
const out = path.join(root, 'artifacts/dot-direct-modern-teaching');
const exportsDir = path.join(out, 'singlefile');
const preset = 'half-life-mc-ensemble';
const model = 'modern-nuclear-recoil-decay';
// The schema lattice starts at 16; 1216 is a lawful sample count.
const targetN0 = 1216;
const fixedSeed = 20261122;
const halfLifeS = 2;
const stepS = 1 / 60;
const stepsToOneHalfLife = halfLifeS / stepS;
const viewport = { width: 1440, height: 900 };
const report = {
  source: process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  createdAt: new Date().toISOString(),
  scope: 'One synthetic classroom half-life ensemble preset only; no material/source use or design',
  preset,
  model,
  target: { nucleiCountN0: targetN0, seed: fixedSeed, halfLifeS },
  variants: {},
  parity: {},
  screenshots: [],
  errors: [],
  externalRequests: [],
  failedResponses: [],
  status: 'RUNNING'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
function close(actual, expected, tolerance, label) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    label + ': expected ' + expected + ', got ' + actual + ' (tol ' + tolerance + ')');
}
function seededUniforms(seed) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
  };
}
function independentCount(n0, seed, T, t) {
  const rng = seededUniforms(seed);
  let remaining = 0;
  for (let i = 0; i < n0; i++) {
    const u = Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, rng.next()));
    const lifeS = -T * Math.log1p(-u) / Math.LN2;
    if (lifeS > t) remaining++;
  }
  return remaining;
}
function safeFrameFromElement(canvas) {
  const raw = canvas?.dataset.nuclearRendered;
  if (!raw) return null;
  const r = JSON.parse(raw);
  if (r.mode !== 'half-life-mc') return null;
  const { mode, outerTime, t, nucleiCountN0, halfLifeS: T, seed, remainingCount,
    remainingFraction, expectedRemainingCount } = r;
  return { mode, outerTime, t, nucleiCountN0, halfLifeS: T, seed,
    remainingCount, remainingFraction, expectedRemainingCount };
}
function assertFrame(frame, previous = null) {
  assert.ok(frame && frame.mode === 'half-life-mc', 'Only the allowlisted half-life ensemble frame may be read.');
  assert.equal(frame.nucleiCountN0, targetN0);
  assert.equal(frame.halfLifeS, halfLifeS);
  assert.equal(frame.seed, fixedSeed);
  assert.ok(Number.isFinite(frame.t) && frame.t >= 0);
  close(frame.outerTime, frame.t, 1e-10, 'painted canvas time agrees with engine time');
  assert.ok(Number.isInteger(frame.remainingCount) && frame.remainingCount >= 0 && frame.remainingCount <= targetN0);
  close(frame.remainingFraction, frame.remainingCount / targetN0, 1e-12, 'sample fraction is derived from integer sample count');
  close(frame.expectedRemainingCount, targetN0 * 2 ** (-frame.t / halfLifeS), 1e-8,
    'theoretical mean is independently calculated at actual painted time');
  assert.equal(frame.remainingCount, independentCount(targetN0, fixedSeed, halfLifeS, frame.t),
    'sample count matches independently replayed fixed-seed lifetime draws');
  if (previous) {
    assert.ok(frame.t > previous.t, 'each native step advances elapsed time');
    assert.ok(frame.remainingCount <= previous.remainingCount, 'sample staircase cannot increase');
    assert.ok(frame.expectedRemainingCount <= previous.expectedRemainingCount, 'theoretical mean cannot increase');
  }
}
function viewportPoint(canvasBox, view, world) {
  const ppm = Math.min(view.width, view.height) * 0.24 * view.scale;
  return {
    x: canvasBox.x + (0.45 * view.width + view.offsetX + world.x * ppm) * canvasBox.width / view.width,
    y: canvasBox.y + (0.50 * view.height + view.offsetY - world.y * ppm) * canvasBox.height / view.height
  };
}
async function checkInitialSampleAnchor(page, canvasId, variant) {
  const canvas = page.getByTestId(canvasId);
  const view = await canvas.evaluate(el => JSON.parse(el.dataset.nuclearFraming || 'null'));
  const canvasBox = await canvas.boundingBox();
  const chip = page.getByTestId('direct-scalar-n03-half-life-initial-sample');
  await chip.waitFor({ state: 'visible' });
  const chipBox = await chip.boundingBox();
  assert.ok(view && Number.isFinite(view.scale) && canvasBox && chipBox,
    variant + ': half-life graph frame and local control bounds are available');
  // The declared direct group anchors the N₀ scalar to the graph's t=0 endpoint.
  const anchor = viewportPoint(canvasBox, view, { x: 0.15, y: 0.9 });
  const center = { x: chipBox.x + chipBox.width / 2, y: chipBox.y + chipBox.height / 2 };
  const distancePx = Math.hypot(center.x - anchor.x, center.y - anchor.y);
  assert.ok(distancePx <= 150, variant + ': N₀ control is near the plotted initial ensemble point: ' +
    JSON.stringify({ anchor, center, distancePx }));
  return { logicalWorldAnchor: { x: 0.15, y: 0.9 }, targetPagePx: anchor, chipPagePx: chipBox, distancePx };
}
async function openVariant(browser, site, variant, file) {
  const offline = variant === 'file';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const context = await browser.newContext({
    viewport, locale: 'zh-CN', hasTouch: false, offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => report.errors.push(variant + ': ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') report.errors.push(variant + ': ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) &&
      (offline || !request.url().startsWith(site.origin + '/'))) {
      report.externalRequests.push(variant + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) report.failedResponses.push(variant + ': ' + response.status() + ' ' + response.url());
  });
  try {
    await page.goto(offline ? pathToFileURL(file).href : site.origin + '/PhysForge/?model=' + encodeURIComponent(model),
      { waitUntil: 'domcontentloaded' });
    if (offline) {
      await page.getByTestId('singlefile-shell').waitFor();
      assert.equal(await page.getByTestId('singlefile-shell').getAttribute('data-model-id'), model);
      await page.getByTestId('sf-f05-presets').selectOption(preset);
    } else {
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
      await page.getByTestId('preset-select').selectOption(preset);
    }
    await page.evaluate(() => {
      window.__pfN03HalfLifeRead = canvasId => {
        const node = document.querySelector('[data-testid="' + canvasId + '"]');
        const raw = node?.dataset.nuclearRendered;
        if (!raw) return null;
        const r = JSON.parse(raw);
        if (r.mode !== 'half-life-mc') return null;
        const { mode, outerTime, t, nucleiCountN0, halfLifeS, seed, remainingCount,
          remainingFraction, expectedRemainingCount } = r;
        return { mode, outerTime, t, nucleiCountN0, halfLifeS, seed,
          remainingCount, remainingFraction, expectedRemainingCount };
      };
    });
    await page.waitForFunction(({ canvas, initialN0, T, seed }) => {
      const r = window.__pfN03HalfLifeRead?.(canvas);
      return r && r.t === 0 && r.nucleiCountN0 === initialN0 && r.halfLifeS === T && r.seed === seed;
    }, { canvas: canvasId, initialN0: 1600, T: 2, seed: fixedSeed });
    return { context, page, canvasId, offline, variant };
  } catch (error) {
    await context.close();
    throw error;
  }
}
async function readSafeFrame(page, canvasId) {
  return page.evaluate(id => window.__pfN03HalfLifeRead?.(id) ?? null, canvasId);
}
async function editInitialCount(run) {
  const trigger = run.page.getByTestId('direct-scalar-n03-half-life-initial-sample');
  await trigger.waitFor({ state: 'visible' });
  await trigger.click();
  const input = run.page.getByTestId('direct-scalar-value-nucleiCountN0');
  await input.waitFor({ state: 'visible' });
  await input.fill('4100');
  assert.equal(await input.evaluate(el => el.validity.valid), false, 'N₀ direct editor rejects out-of-schema sample sizes');
  await input.fill(String(targetN0));
  assert.equal(await input.evaluate(el => el.validity.valid), true, 'N₀ direct editor accepts a 16 + 100k count on its declared lattice');
  await input.press('Enter');
  await run.page.waitForFunction(({ canvas, N0, T, seed }) => {
    const r = window.__pfN03HalfLifeRead?.(canvas);
    return r && r.t === 0 && r.nucleiCountN0 === N0 && r.halfLifeS === T && r.seed === seed;
  }, { canvas: run.canvasId, N0: targetN0, T: halfLifeS, seed: fixedSeed });
}
async function verifyReadouts(run, frame) {
  const panel = run.page.getByTestId(run.offline ? 'sf-f05-readouts' : 'f05-readouts');
  assert.ok(await panel.isVisible(), 'half-life sample and expectation readout panel is visible');
  await run.page.waitForFunction(({ id, t }) => {
    const node = document.querySelector('[data-testid="' + id + '"]');
    return node && Math.abs(Number(node.getAttribute('data-sample-time')) - t) <= 1e-10;
  }, { id: run.offline ? 'sf-f05-readouts' : 'f05-readouts', t: frame.t });
  const sample = run.page.getByTestId(run.offline ? 'sf-f05-remainingCount' : 'f05-remainingCount');
  const mean = run.page.getByTestId(run.offline ? 'sf-f05-expectedRemainingCount' : 'f05-expectedRemainingCount');
  const countText = (await sample.innerText()).trim();
  const meanText = (await mean.innerText()).trim();
  const numeric = /^(\d+(?:\.\d+)?)\s+个$/u;
  const countMatch = numeric.exec(countText), meanMatch = numeric.exec(meanText);
  assert.ok(countMatch && meanMatch, 'sample and mean are distinct visible count readouts in 个');
  assert.equal(Number(countMatch[1]), frame.remainingCount);
  close(Number(meanMatch[1]), frame.expectedRemainingCount, 0.00051, 'visible theoretical mean rounded to three decimals');
  const panelText = await panel.innerText();
  assert.match(panelText, /样本未衰变核数/u);
  assert.match(panelText, /理论期望核数/u);
  return { sampleText: countText, meanText, dataSampleTimeS: Number(await panel.getAttribute('data-sample-time')) };
}
async function capture(run, name, frame) {
  await run.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.deepEqual(await readSafeFrame(run.page, run.canvasId), frame, 'screenshot must reflect its paused painted sample');
  const pageBytes = await run.page.screenshot({ path: path.join(out, name + '.png'), animations: 'disabled' });
  const canvasBytes = await run.page.getByTestId(run.canvasId).screenshot({
    path: path.join(out, name + '-canvas.png'), animations: 'disabled'
  });
  assert.deepEqual(await readSafeFrame(run.page, run.canvasId), frame, 'screenshot capture cannot advance or resample the ensemble');
  report.screenshots.push(
    { file: name + '.png', sha256: sha256(pageBytes), bytes: pageBytes.length },
    { file: name + '-canvas.png', sha256: sha256(canvasBytes), bytes: canvasBytes.length }
  );
}
async function stepToOneHalfLife(run, trace) {
  const states = await run.page.evaluate(async ({ canvasId, presetId, offline, steps }) => {
    const node = document.querySelector('[data-testid="' + canvasId + '"]');
    const step = offline
      ? Array.from(document.querySelectorAll('button')).find(button => button.textContent.trim() === '单步')
      : document.querySelector('[data-testid="topbar"] [data-testid="btn-step"]');
    if (!node || !step || step.disabled) {
      throw new Error('The already-selected synthetic half-life case and native single-step control are not available.');
    }
    const read = () => {
      const raw = node.dataset.nuclearRendered;
      if (!raw) return null;
      const r = JSON.parse(raw);
      if (r.mode !== 'half-life-mc') return null;
      const { mode, outerTime, t, nucleiCountN0, halfLifeS, seed, remainingCount,
        remainingFraction, expectedRemainingCount } = r;
      return { mode, outerTime, t, nucleiCountN0, halfLifeS, seed,
        remainingCount, remainingFraction, expectedRemainingCount };
    };
    const frames = [];
    for (let i = 0; i < steps; i++) {
      const before = read();
      if (!before || Math.abs(before.t - i / 60) > 1e-9) {
        throw new Error('Unexpected pre-step time or mode at step ' + i + ': ' + JSON.stringify(before));
      }
      const after = await new Promise((resolve, reject) => {
        let timer;
        const observer = new MutationObserver(() => {
          try {
            const next = read();
            if (!next) return finish(new Error('Allowlisted half-life frame disappeared during a UI step.'));
            if (next.t !== before.t) finish(null, next);
          } catch (error) { finish(error); }
        });
        const finish = (error, state) => {
          clearTimeout(timer);
          observer.disconnect();
          if (error) reject(error);
          else resolve(state);
        };
        observer.observe(node, { attributes: true, attributeFilter: ['data-nuclear-rendered'] });
        timer = setTimeout(() => finish(new Error('No rendered time advance after native step ' + (i + 1))), 5000);
        step.click();
      });
      frames.push(after);
    }
    return frames;
  }, { canvasId: run.canvasId, presetId: preset, offline: run.offline, steps: stepsToOneHalfLife });
  for (const frame of states) {
    assertFrame(frame, trace.at(-1));
    close(frame.t - trace.at(-1).t, stepS, 1e-10, 'native UI step is four solver ticks (1/60 s)');
    trace.push(frame);
  }
  close(trace.at(-1).t, halfLifeS, 1e-9, 'native UI reaches one exact physical half-life');
  return trace.at(-1);
}
async function runVariant(browser, site, variant, file) {
  const run = await openVariant(browser, site, variant, file);
  try {
    const anchor = await checkInitialSampleAnchor(run.page, run.canvasId, variant);
    await editInitialCount(run);
    const initial = await readSafeFrame(run.page, run.canvasId);
    assertFrame(initial);
    assert.equal(initial.t, 0);
    assert.equal(initial.remainingCount, targetN0);
    assert.equal(initial.expectedRemainingCount, targetN0);
    const initialReadouts=await verifyReadouts(run,initial);
    await capture(run, variant + '-half-life-initial-sample', initial);
    const trace = [initial];
    const checkpoint = await stepToOneHalfLife(run, trace);
    await run.page.getByTestId('direct-scalar-n03-half-life-initial-sample').waitFor({ state: 'hidden' });
    const visible = await verifyReadouts(run, checkpoint);
    assert.equal(checkpoint.remainingCount, independentCount(targetN0, fixedSeed, halfLifeS, halfLifeS));
    assert.notEqual(checkpoint.remainingCount,targetN0/2,'this fixed-seed sample should differ from the theoretical half-life mean');
    close(checkpoint.expectedRemainingCount,targetN0/2,1e-8,'the theoretical mean is half of the exact edited initial ensemble');
    await capture(run, variant + '-one-half-life', checkpoint);
    // The paused UI holds both the integer sample and theory at the same true time.
    await run.page.waitForTimeout(120);
    assert.deepEqual(await readSafeFrame(run.page, run.canvasId), checkpoint);
    // Real reset restores the authorized initial sample; it never changes the seed.
    const resetControl=run.offline?run.page.getByRole('button',{name:'复位',exact:true}):run.page.getByTestId('btn-reset').first();
    await resetControl.click();
    await run.page.waitForFunction(({ canvas, N0, seed }) => {
      const r = window.__pfN03HalfLifeRead?.(canvas);
      return r && r.t === 0 && r.nucleiCountN0 === N0 && r.seed === seed;
    }, { canvas: run.canvasId, N0: targetN0, seed: fixedSeed });
    const reset = await readSafeFrame(run.page, run.canvasId);
    assertFrame(reset);
    assert.equal(reset.remainingCount, targetN0);
    await run.page.getByTestId('direct-scalar-n03-half-life-initial-sample').waitFor({ state: 'visible' });
    report.variants[variant] = {
      initial, checkpoint, independentSeededSampleCountAtOneHalfLife: independentCount(targetN0,fixedSeed,halfLifeS,halfLifeS),
      visibleReadouts: visible, initialReadouts, initialSampleAnchor: anchor,
      timeTraceSamples: trace.length, resetRestoredInitialState: true,
      status: 'PASS_SCOPED'
    };
    return { frame: checkpoint, trace };
  } finally {
    await run.context.close();
  }
}
async function exportSinglefile(file) {
  const result = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs',
    '--model', model,
    '--preset', preset,
    '--out', file
  ], { cwd: root, encoding: 'utf8', timeout: 240000, maxBuffer: 8 * 1024 * 1024 });
  if (result.error || result.status !== 0) {
    throw new Error('singlefile export failed: ' +
      String(result.stderr || result.stdout || result.error || 'unknown exporter failure').slice(-3000));
  }
  const bytes = fs.readFileSync(file);
  return { file: path.relative(root, file), bytes: bytes.length, sha256: sha256(bytes) };
}
async function main() {
  assert.ok(fs.existsSync(path.join(dist, 'index.html')),
    'apps/web/dist/index.html is required; run the public web build before this browser audit');
  assert.equal(stepsToOneHalfLife, 120);
  fs.mkdirSync(out, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });
  const file = path.join(exportsDir, preset + '.html');
  report.singlefile = await exportSinglefile(file);
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    const web = await runVariant(browser, site, 'web', file);
    const offline = await runVariant(browser, site, 'file', file);
    assert.deepEqual(web.frame, offline.frame, 'same-seed one-half-life readback must match web/file.');
    report.parity = {
      nativePreset: preset,
      exactElapsedTimeS: halfLifeS,
      sampleCount: web.frame.remainingCount,
      theoreticalMeanCount: web.frame.expectedRemainingCount,
      matchingFields: ['t', 'mode', 'nucleiCountN0', 'halfLifeS', 'seed', 'remainingCount',
        'remainingFraction', 'expectedRemainingCount', 'outerTime']
    };
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.externalRequests, []);
    assert.deepEqual(report.failedResponses, []);
    report.status = 'PASS_SCOPED';
  } catch (error) {
    report.status = 'FAIL';
    report.error = String(error.stack || error);
    throw error;
  } finally {
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
}
function safeRead(canvas) {
  if (!canvas) return null;
  const raw = canvas.dataset.nuclearRendered;
  if (!raw) return null;
  const r = JSON.parse(raw);
  if (r.mode !== 'half-life-mc') return null;
  const { mode, outerTime, t, nucleiCountN0, halfLifeS, seed, remainingCount,
    remainingFraction, expectedRemainingCount } = r;
  return { mode, outerTime, t, nucleiCountN0, halfLifeS, seed,
    remainingCount, remainingFraction, expectedRemainingCount };
}
main().catch(error => {
  if (report.status === 'RUNNING') report.status = 'FAIL';
  report.error = String(error.stack || error);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error(error);
  process.exitCode = 1;
});
