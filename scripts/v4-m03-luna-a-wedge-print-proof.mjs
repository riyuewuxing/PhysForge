import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity', PRESET = 'wedge-vertical-rod';
const OUT = path.resolve('artifacts/v4-m03-luna-a-wedge-print');
const BEFORE = path.resolve('artifacts/wedge-print-before/wedge-user-export.svg');
const DIST = path.resolve('apps/web/dist');
const hash = (data) => createHash('sha256').update(data).digest('hex');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap((entry) => {
    const name = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(name) : [[path.relative(DIST, name), hash(fs.readFileSync(name))]];
  });
const report = {
  model: MODEL, preset: PRESET, status: 'NOT_RUN',
  sourceSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  distSha256: hash(JSON.stringify(walk(DIST))),
  indexSha256: hash(fs.readFileSync(path.join(DIST, 'index.html'))),
  beforeRun: 47394395244, beforeArtifact: 15872701954, beforeSvgSha256: null,
  cases: [], errors: [], externalRequests: []
};
const labels = ['v', 'vₙ', 'vₜ'];
let server, browser, context, page;

try {
  fs.mkdirSync(OUT, { recursive: true });
  const before = fs.readFileSync(BEFORE);
  report.beforeSvgSha256 = hash(before);
  assert.equal(report.beforeSvgSha256, '52c2dc95e32b4671d2f18d590194096b7b432198cc4df2b68e6e5b7d4454c190',
    'negative control must be the actual previously downloaded stock SVG');
  const run = await startDistServer();
  server = run.server;
  browser = await launchBrowser();
  report.browser = browser.version();
  for (const [angle, key] of [[37, null], [15, 'Home'], [75, 'End']]) {
    context = await browser.newContext({
      viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, locale: 'zh-CN',
      serviceWorkers: 'block', acceptDownloads: true
    });
    context.setDefaultTimeout(12000);
    page = await context.newPage();
    page.on('pageerror', (e) => report.errors.push(e.message));
    page.on('request', (req) => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith(run.origin + '/')) report.externalRequests.push(req.url());
    });
    const state = () => page.getByTestId('simulation-canvas').evaluate((c) => JSON.parse(c.dataset.constrainedRendered || 'null'));
    const waitState = (expected) => page.waitForFunction((target) => {
      const data = document.querySelector('[data-testid="simulation-canvas"]')?.dataset.constrainedRendered;
      const s = JSON.parse(data || 'null');
      return s?.mode === 'wedge-rod' && s.t === 0 && s.angleDeg === target && s.speedA === 2;
    }, expected);
    await page.goto(run.origin + '/PhysForge/?model=' + MODEL);
    await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    await selectPreset(page, PRESET, true);
    await waitState(37);
    if (key) {
      const slider = page.getByTestId('param-slider-initialAngleDeg');
      assert.equal(await slider.inputValue(), '37');
      await slider.focus();
      await slider.press(key);
      assert.equal(await slider.inputValue(), String(angle));
    }
    await waitState(angle);
    const physics = await state();
    assert.ok(Math.abs(physics.projection1 - physics.projection2) < 1e-10);
    await page.getByTestId('btn-export-studio').click();
    const preview = page.getByTestId('svg-preview-box').locator('svg');
    await preview.waitFor({ state: 'visible' });
    await page.evaluate(() => document.fonts.ready);
    const boxInfo = await preview.evaluate((svg, labels) => {
      const entries = [...svg.querySelectorAll('text')].filter((t) => labels.includes(t.textContent.trim()));
      return entries.map((node) => {
        const b = node.getBBox();
        return {
          label: node.textContent.trim(), x: +node.getAttribute('x'), y: +node.getAttribute('y'),
          anchor: node.getAttribute('text-anchor'), l: b.x, r: b.x + b.width, t: b.y, b: b.y + b.height
        };
      });
    }, labels);
    const svgPng = angle + '-wedge-svg-preview.png';
    const photo = await preview.screenshot({ path: path.join(OUT, svgPng) });
    const row = { angle, actualInputKey: key, physics, labelBoxesInSvg: boxInfo, photo: { file: svgPng, sha256: hash(photo) } };
    report.cases.push(row);
    assert.deepEqual(boxInfo.map((n) => n.label), ['v', 'vₙ', 'vₜ', 'v', 'vₙ', 'vₜ']);
    const [v, vn, vt] = boxInfo;
    assert.equal(vt.anchor, 'middle', 'upper tangential label is explicitly placed');
    const gap = (a, b) => Math.max(a.l - b.r, b.l - a.r, a.t - b.b, b.t - a.b);
    row.upperClearanceSvg = { tangentToResultant: gap(vt, v), tangentToNormal: gap(vt, vn) };
    assert.ok(row.upperClearanceSvg.tangentToResultant > 2 && row.upperClearanceSvg.tangentToNormal > 2,
      'the actual upper tangent caption must clear both neighboring labels by >2 SVG px');
    row.existingNonTargetOverlaps = [];
    for (const [a, b] of [[0, 1], [3, 4], [3, 5], [4, 5]]) {
      if (gap(boxInfo[a], boxInfo[b]) < 0) row.existingNonTargetOverlaps.push({
        slotA: a, slotB: b, labels: [boxInfo[a].label, boxInfo[b].label], overlap: -gap(boxInfo[a], boxInfo[b])
      });
    }

    const promise = page.waitForEvent('download');
    await page.getByTestId('btn-download-svg').click();
    const output = await promise;
    assert.equal(output.suggestedFilename(), MODEL + '-diagram.svg');
    const svgFile = angle + '-wedge-user-export.svg';
    await output.saveAs(path.join(OUT, svgFile));
    const saved = fs.readFileSync(path.join(OUT, svgFile));
    row.saved = { file: svgFile, bytes: saved.length, sha256: hash(saved) };
    const composed = await preview.evaluate((svg, input) => {
      const clean = (root, sel) => [...root.querySelectorAll(sel)].map((node) => ({
        kind: node.localName, attrs: Object.fromEntries([...node.attributes].map((a) => [a.name, a.value]).sort()), text: node.textContent.trim()
      }));
      const parse = (xml) => new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement;
      const next = parse(input.after);
      const prior = input.before && parse(input.before);
      const geo = 'rect,line,circle,path,polygon,polyline,marker,pattern';
      return {
        preview: { geometry: clean(svg, geo), labels: clean(svg, 'text'), viewBox: svg.getAttribute('viewBox') },
        saved: { geometry: clean(next, geo), labels: clean(next, 'text'), viewBox: next.getAttribute('viewBox') },
        old: prior ? { geometry: clean(prior, geo), labels: clean(prior, 'text'), viewBox: prior.getAttribute('viewBox') } : null
      };
    }, { before: angle === 37 ? before.toString('utf8') : null, after: saved.toString('utf8') });
    assert.deepEqual(composed.preview, composed.saved, 'actual downloaded geometry/text exactly matches current preview');
    if (angle === 37) {
      assert.deepEqual(composed.saved.geometry, composed.old.geometry, 'no change to any stock vector/structure/defs');
      assert.equal(composed.saved.viewBox, composed.old.viewBox);
      const dropFirstTangent = (x) => {
        const i = x.findIndex((a) => a.text === 'vₜ');
        assert.ok(i >= 0);
        return x.filter((_, index) => index !== i);
      };
      assert.deepEqual(dropFirstTangent(composed.saved.labels), dropFirstTangent(composed.old.labels),
        'only the upper wedge tangent caption changes; all other text bytes and geometry are preserved');
      const a = composed.old.labels.find((n) => n.text === 'v'), b = composed.old.labels.find((n) => n.text === 'vₜ');
      assert.equal(a.attrs.x, b.attrs.x);
      assert.equal(a.attrs.y, b.attrs.y);
      assert.equal(a.attrs['text-anchor'], b.attrs['text-anchor']);
      row.stockBefore = {
        actualCoincidentX: Number(a.attrs.x), actualCoincidentY: Number(a.attrs.y),
        otherTextsUnchanged: composed.saved.labels.length - 1,
        physicalSvgNodesUnchanged: composed.saved.geometry.length, viewBox: composed.saved.viewBox
      };
    }
    assert.deepEqual(await state(), physics, 'export remains a read-only input');
    await context.close();
    context = null;
    page = null;
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.externalRequests, []);
  report.status = 'WEDGE_STOCK_PRINT_COLLISION_REMOVED_NATIVE_PENDING_INDEPENDENT_REVIEW';
} catch (error) {
  report.failure = String(error?.stack || error);
  if (page && !page.isClosed()) try { await page.screenshot({ path: path.join(OUT, 'failure.png'), timeout: 5000 }); } catch {}
  throw error;
} finally {
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  await context?.close();
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
}
