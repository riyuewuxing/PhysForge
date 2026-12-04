import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const MODEL = 'mech-constrained-velocity', PRESET = 'wedge-vertical-rod';
const OUT = path.resolve('artifacts/v4-m03-luna-a-wedge-print');
const BEFORE = path.resolve('artifacts/wedge-print-before');
const baselineSvg = {
  15: 'd7aec7ee497f501e41a25c4a50d785b78998c3a070b6b31b11ff641d6b4e1b8e',
  37: 'c443264119bdc7932f6c12c1241612dcc02672dfe2f4b0ae49172664d6900654'
};
const baselineReportSha = '1815fa811175435019ffc24c2edb484080ac8fa6679e1e1136edf2f4fbf4715e';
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
  beforeRun: 47395502817, beforeArtifact: 15872264191, beforeReportSha256: baselineReportSha,
  cases: [], errors: [], externalRequests: []
};
const labels = ['v', 'vₙ', 'vₜ'];
let server, browser, context, page;

try {
  fs.mkdirSync(OUT, { recursive: true });
  const rawReport = fs.readFileSync(path.join(BEFORE, 'report.json'));
  assert.equal(hash(rawReport), baselineReportSha, 'must use the archived actual browser report for both baseline outputs');
  const baseline = JSON.parse(rawReport.toString('utf8'));
  const low = baseline.cases.find((row) => row.angle === 15);
  const oldOverlap = low?.existingNonTargetOverlaps.find((row) => row.slotA === 3 && row.slotB === 4);
  assert.ok(oldOverlap?.overlap > 2, 'the preserved actual 15-degree baseline has the reported lower v/vₙ collision');
  report.oldLowerOverlap = { ...oldOverlap, priorLabelBoxes: low.labelBoxesInSvg.slice(3, 5) };
  const run = await startDistServer();
  server = run.server;
  browser = await launchBrowser();
  report.browser = browser.version();
  for (const [angle, key] of [[15, 'Home'], [37, null]]) {
    const before = fs.readFileSync(path.join(BEFORE, angle + '-wedge-user-export.svg'));
    assert.equal(hash(before), baselineSvg[angle], 'before export must be the actual saved SVG for ' + angle + '°');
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
    const [v, vn, vt, lowerV, lowerN, lowerT] = boxInfo;
    assert.equal(vt.anchor, 'middle', 'separate upper caption is retained');
    const gap = (a, b) => Math.max(a.l - b.r, b.l - a.r, a.t - b.b, b.t - a.b);
    row.upperClearanceSvg = { tangentToResultant: gap(vt, v), tangentToNormal: gap(vt, vn) };
    assert.ok(row.upperClearanceSvg.tangentToResultant > 2 && row.upperClearanceSvg.tangentToNormal > 2,
      'the earlier fixed upper captions stay distinct');
    row.lowerClearanceSvg = { normalToResultant: gap(lowerN, lowerV), normalToTangent: gap(lowerN, lowerT) };
    if (angle === 15) {
      assert.equal(lowerN.anchor, 'middle', 'only the crowded lower normal caption is placed explicitly');
      assert.ok(row.lowerClearanceSvg.normalToResultant > 2 && row.lowerClearanceSvg.normalToTangent > 2,
        'the live 15-degree lower normal label now clears both nearest labels');
    } else assert.equal(lowerN.anchor, 'start', 'stock lower caption stays on its exact pre-change layout');
    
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
    }, { before: before.toString('utf8'), after: saved.toString('utf8') });
    assert.deepEqual(composed.preview, composed.saved, 'actual downloaded geometry/text exactly matches current preview');
    assert.deepEqual(composed.saved.geometry, composed.old.geometry, 'all real vector/structure/definition elements are identical');
    assert.equal(composed.saved.viewBox, composed.old.viewBox);
    if (angle === 37) {
      assert.deepEqual(saved, before, 'stock 37-degree real downloaded bytes must remain fully exact');
      row.beforeComparison = { sha256: hash(before), stockDownloadByteIdentical: true, physicalNodesUnchanged: composed.saved.geometry.length };
    } else {
      const dropLowerNormal = (entries) => {
        const indexes = entries.flatMap((a, i) => a.text === 'vₙ' ? [i] : []);
        assert.equal(indexes.length, 2);
        return entries.filter((_, index) => index !== indexes[1]);
      };
      assert.deepEqual(dropLowerNormal(composed.saved.labels), dropLowerNormal(composed.old.labels),
        'every caption except the crowded lower vₙ remains byte-equivalent in text and coordinates');
      assert.equal(composed.saved.labels.length, composed.old.labels.length);
      row.beforeComparison = {
        sha256: hash(before), lowerOnly: true,
        otherTextsUnchanged: composed.saved.labels.length - 1,
        physicalNodesUnchanged: composed.saved.geometry.length
      };
    }
    assert.deepEqual(await state(), physics, 'export remains a read-only input');
    await context.close();
    context = null;
    page = null;
  }
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.externalRequests, []);
  report.status = 'WEDGE_CUSTOM_15_LOWER_CAPTION_CLEAR_STOCK_SVG_EXACT_PENDING_VISUAL';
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
