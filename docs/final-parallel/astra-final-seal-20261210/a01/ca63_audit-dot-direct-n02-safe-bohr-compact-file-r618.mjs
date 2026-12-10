import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from '../../../../scripts/visual-audit.mjs';

const ROOT = process.cwd();
const BASE = 'ca6370551c4171672be8956e91d7a2a6b929ff28'; // Actual A01 runtime candidate. Original R608 pins retained in its historical source; preflight verifies current pins without reading excluded material.
const OUT = path.join(ROOT, 'artifacts/dot-direct-n02-safe-bohr-compact-file-r618');
const MODEL = 'modern-rutherford-bohr';
const VIEWPORT = { width: 390, height: 844, name: '390x844-portrait' };
const CASES = [
  {
    preset: 'bohr-balmer-ensemble-vs-single',
    expected: { mode: 'bohr', outerTime: 0, excitedLevelN: 6, populationMode: 'ensemble',
      probeKind: 'photon', probeEnergyEv: 12.09 },
    label: 'E=12.09 eV'
  },
  {
    preset: 'bohr-photon-vs-electron-excitation',
    expected: { mode: 'bohr', outerTime: 0, excitedLevelN: 4, populationMode: 'single-atom',
      probeKind: 'electron', probeEnergyEv: 12.5 },
    label: 'E=12.50 eV'
  }
];
const GROUPS = ['n02-bohr-emission', 'n02-bohr-probe-kind'];
const PINS = [
  ['simulations/modern-rutherford-bohr/plugin.ts', '4c871a90186cc5cae6facdd17a817022a43e8723'],
  ['simulations/modern-rutherford-bohr/engine.ts', 'aa2c016ab74e964281b4caf1081c1df26076fe26'],
  ['simulations/modern-rutherford-bohr/presets.ts', '04170d8ab5952e7c70d4f5a4ca67b8c21fea7025'],
  ['simulations/modern-rutherford-bohr/sceneGeometry.ts', 'c8ce65915553539ea1f5c938cb3b5ddb8274bef5'],
  ['packages/sim-sdk/src/controlHandles.ts', '27fb029fe8df212b028ec4f9c239353bfa63d46b'],
  ['apps/web/src/components/DirectScalarControls.tsx', 'd79ea1dfd67a1b8e9b4aceb3c1e66b715a48b433'],
  ['apps/web/src/components/SimulationStage.tsx', 'b0179cf72dc6381f0424fa7209ec74849fd54d65'],
  ['apps/web/src/components/RightControlPanel.tsx', 'd524f55e23e97e8b0c8d89e1e53003efa361d535'],
  ['apps/web/src/App.tsx', '53ff479264c610e1f94747cceb271b72fed7f9f6'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', '84bea6359053ef0e4ecf8905c7230b3e5c7866ad'],
  ['apps/singlefile-exporter/export.mjs', '78e2b7acdfa281a611e3fafd844715ea9d43e7c6'],
  ['scripts/visual-audit.mjs', 'd16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report = {
  schema: 'physforge.dot-direct.n02.safe-bohr-compact-owner.r608.v1',
  baseCommit: BASE,
  sourceCommit: null,
  model: MODEL,
  scope: 'Read-only 390x844 portrait presentation/owner-readability audit of exactly two already-approved safe Bohr classroom presets. Web and disconnected file hosts. No parameter edit, drag, playback, step, reset, Rutherford/scattering, radiation source, apparatus, or other model/mode/preset. This is not full N02 acceptance.',
  status: 'HOLD',
  sourcePins: [],
  exports: [],
  rows: [],
  pageErrors: [],
  consoleErrors: [],
  externalRequests: [],
  failedResponses: [],
  NOT_RUN: ['authoring-time browser/build/Actions/screenshots; public runner must execute this candidate',
    'full N02 or formal V4 acceptance', 'physical device/touchscreen hardware']
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const stateKeys = ['mode', 'outerTime', 'excitedLevelN', 'populationMode', 'probeKind', 'probeEnergyEv',
  'bohrLinesCount', 'totalCombinationLines', 'maxSingleAtomLines', 'hAlphaNm',
  'excitationAccepted', 'reachedLevel', 'ionized', 'absorbedEnergyEv', 'resonanceMismatchEv'];

function pinSources() {
  for (const [file, expected] of PINS) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed N02 dependency; stop and review before using this audit: ' + file);
    report.sourcePins.push({ file, expected, actual });
  }
  report.sourceCommit = process.env.GITHUB_SHA ||
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  assert.match(report.sourceCommit, /^[0-9a-f]{40}$/i, 'runner must identify the exact checkout SHA');
}

function readSnapshot(canvas) {
  return canvas.evaluate(el => {
    const rendered = JSON.parse(el.dataset.atomicRendered || 'null');
    return {
      rendered,
      state: rendered && Object.fromEntries(
        ['mode', 'outerTime', 'excitedLevelN', 'populationMode', 'probeKind', 'probeEnergyEv',
          'bohrLinesCount', 'totalCombinationLines', 'maxSingleAtomLines', 'hAlphaNm',
          'excitationAccepted', 'reachedLevel', 'ionized', 'absorbedEnergyEv', 'resonanceMismatchEv']
          .filter(key => Object.hasOwn(rendered, key)).map(key => [key, rendered[key]])),
      view: JSON.parse(el.dataset.atomicDirectViewport || el.dataset.atomicView || 'null'),
      handles: JSON.parse(el.dataset.atomicHandles || '[]'),
      rect: el.getBoundingClientRect().toJSON()
    };
  });
}

function pagePoint(snapshot, world) {
  const v = snapshot.view, r = snapshot.rect;
  assert.ok(v && [v.width, v.height, v.scale, v.offsetX, v.offsetY].every(Number.isFinite) && v.scale > 0,
    'actual N02 model viewport is absent or nonfinite');
  assert.ok(r && r.width > 0 && r.height > 0, 'N02 canvas has no visible rectangle');
  const ppm = Math.min(v.width, v.height) * 0.24 * v.scale;
  return {
    x: r.left + (0.45 * v.width + v.offsetX + world.x * ppm) * r.width / v.width,
    y: r.top + (0.50 * v.height + v.offsetY - world.y * ppm) * r.height / v.height
  };
}

async function waitFrames(page) {
  await page.evaluate(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
}

async function enterPresentation(page, offline) {
  if (offline) {
    await page.getByRole('button', { name: '大屏模式', exact: true }).click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
  } else {
    await page.getByTestId('btn-fullscreen-speech').click();
    await page.waitForFunction(() =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'stage');
  }
  await waitFrames(page);
  assert.equal(await page.evaluate(() => [innerWidth, innerHeight].join('x')),
    VIEWPORT.width + 'x' + VIEWPORT.height, 'compact portrait CSS viewport changed during presentation');
}

async function runCase(browser, site, offline, item, html) {
  const host = offline ? 'file' : 'web';
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  const key = host + '-' + item.preset + '-' + VIEWPORT.name;
  const row = { host, preset: item.preset, width: VIEWPORT.width, height: VIEWPORT.height,
    status: 'HOLD', screenshots: [], errors: [], externalRequests: [], failedResponses: [] };
  report.rows.push(row);
  const context = await browser.newContext({
    viewport: offline?{width:VIEWPORT.width,height:VIEWPORT.height}:{width:1440,height:900},
    deviceScaleFactor: 1, locale: 'zh-CN', hasTouch: true,
    offline, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', error => { const value = key + ': ' + error.message; row.errors.push(value); report.pageErrors.push(value); });
  page.on('console', message => {
    if (message.type() === 'error') {
      const value = key + ': ' + message.text(); row.errors.push(value); report.consoleErrors.push(value);
    }
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && (offline || !request.url().startsWith(site.origin + '/'))) {
      row.externalRequests.push(request.url()); report.externalRequests.push(key + ': ' + request.url());
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) {
      const value = response.status() + ' ' + response.url();
      row.failedResponses.push(value); report.failedResponses.push(key + ': ' + value);
    }
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && (offline || !url.startsWith(site.origin + '/'))
      ? route.abort() : route.continue();
  });

  try {
    await page.addInitScript(expectedLabel => {
      window.__pfN02CompactPaintedLabels = [];
      const original = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, x, y, maxWidth) {
        const result = maxWidth === undefined
          ? original.call(this, text, x, y)
          : original.call(this, text, x, y, maxWidth);
        if (this.canvas instanceof HTMLCanvasElement &&
            (this.canvas.dataset.testid === 'simulation-canvas' || this.canvas.dataset.testid === 'sf-canvas') &&
            String(text) === expectedLabel) {
          const metrics = this.measureText(String(text)), transform = this.getTransform();
          const canvas = this.canvas, rect = canvas.getBoundingClientRect();
          const sx = canvas.width ? rect.width / canvas.width : 0;
          const sy = canvas.height ? rect.height / canvas.height : 0;
          const corners = [
            [x - metrics.actualBoundingBoxLeft, y - metrics.actualBoundingBoxAscent],
            [x + metrics.actualBoundingBoxRight, y - metrics.actualBoundingBoxAscent],
            [x - metrics.actualBoundingBoxLeft, y + metrics.actualBoundingBoxDescent],
            [x + metrics.actualBoundingBoxRight, y + metrics.actualBoundingBoxDescent]
          ].map(point => ({
            x: rect.left + (transform.a * point[0] + transform.c * point[1] + transform.e) * sx,
            y: rect.top + (transform.b * point[0] + transform.d * point[1] + transform.f) * sy
          }));
          const match = /([0-9]+(?:\.[0-9]+)?)px/.exec(this.font);
          const localFont = match ? Number(match[1]) : null;
          window.__pfN02CompactPaintedLabels.push({
            text: String(text), font: this.font, localFontPx: localFont,
            fontCssPx: localFont === null ? null : localFont * Math.sqrt(Math.max(0,
              Math.hypot(transform.a, transform.b) * sx * Math.hypot(transform.c, transform.d) * sy)),
            inkWidthCssPx: (metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight) * sx,
            inkHeightCssPx: (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent) * sy,
            bounds: {
              left: Math.min(...corners.map(p => p.x)), right: Math.max(...corners.map(p => p.x)),
              top: Math.min(...corners.map(p => p.y)), bottom: Math.max(...corners.map(p => p.y))
            }
          });
        }
        return result;
      };
    }, item.label);

    const canvas = page.getByTestId(canvasId);
    if (offline) {
      await page.goto(pathToFileURL(html).href);
    } else {
      await page.goto(site.origin + '/PhysForge/?model=' + MODEL + '&preset=' + item.preset,
        { waitUntil: 'domcontentloaded' });
      const selected=page.getByTestId('preset-select');
      await selected.waitFor({state:'attached'});
      assert.equal(await selected.inputValue(),item.preset,'native correct Bohr teaching preset from URL without mode switch');
      await page.setViewportSize({width:VIEWPORT.width,height:VIEWPORT.height});
      const close=page.getByTestId('btn-close-parameter-panel');
      if(await close.isVisible())await close.click();
    }
    await page.waitForFunction(({ id, preset, expected, off }) => {
      const shell = off ? document.querySelector('[data-testid="singlefile-shell"]')
        : document.querySelector('[data-testid="app-shell"]');
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      const state = JSON.parse(canvas?.dataset.atomicRendered || 'null');
      const choice=off?preset:new URL(location.href).searchParams.get('preset');
      return shell && (off || shell.dataset.modelId === 'modern-rutherford-bohr') &&
        choice === preset && state?.mode === 'bohr' && state?.populationMode === expected.populationMode &&
        state?.probeKind === expected.probeKind && state?.excitedLevelN === expected.excitedLevelN &&
        Math.abs(state?.probeEnergyEv - expected.probeEnergyEv) < 1e-8 &&
        Math.abs(state?.outerTime) < 1e-12;
    }, { id: canvasId, preset: item.preset, expected: item.expected, off: offline });

    const initial = await readSnapshot(canvas);
    const authored = Object.fromEntries(Object.keys(item.expected).map(field => [field, initial.state?.[field]]));
    assert.deepEqual(authored, item.expected, key + ' exact authored static safe Bohr state');
    row.initial = { state: initial.state, viewport: initial.view, canvas: initial.rect };
    assert.equal(await page.evaluate(() => [innerWidth, innerHeight].join('x')),
      VIEWPORT.width + 'x' + VIEWPORT.height, 'actual portrait viewport did not settle at 390x844');

    await enterPresentation(page, offline);
    const shown = await readSnapshot(canvas);
    assert.deepEqual(shown.state, initial.state, key + ' presentation changed Bohr readback');
    assert.ok(shown.rect.left >= 0 && shown.rect.top >= 0 &&
      shown.rect.right <= VIEWPORT.width + 1 && shown.rect.bottom <= VIEWPORT.height + 1,
      key + ' actual model canvas is clipped or outside the portrait viewport: ' + JSON.stringify(shown.rect));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      key + ' document has horizontal overflow in compact portrait mode');

    const groups = [];
    for (const groupId of GROUPS) {
      const triggerId = 'direct-scalar-' + groupId, trigger = page.getByTestId(triggerId);
      await trigger.waitFor({ state: 'visible' });
      const box = await trigger.boundingBox();
      assert.ok(box && box.x >= 0 && box.y >= 0 &&
        box.x + box.width <= VIEWPORT.width + 1 && box.y + box.height <= VIEWPORT.height + 1,
        key + ' model-owned parameter control is clipped: ' + triggerId + ' ' + JSON.stringify(box));
      const metrics = await trigger.evaluate(el => ({
        tag: el.tagName, text: (el.innerText || '').trim(), ariaLabel: el.getAttribute('aria-label'),
        fontSizePx: parseFloat(getComputedStyle(el).fontSize), height: el.getBoundingClientRect().height,
        scrollWidth: el.scrollWidth, clientWidth: el.clientWidth
      }));
      assert.equal(metrics.tag, 'BUTTON', key + ' model owner is not a native button: ' + triggerId);
      assert.ok((metrics.text || metrics.ariaLabel) && metrics.fontSizePx >= 12 && metrics.height >= 30,
        key + ' owner label/control fails its actual 12px/30px CSS contract: ' + JSON.stringify(metrics));
      assert.ok(metrics.scrollWidth <= metrics.clientWidth + 1,
        key + ' native owner label is truncated: ' + JSON.stringify(metrics));
      const hit = await page.evaluate(({ x, y }) =>
        document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid') || null,
        { x: box.x + box.width / 2, y: box.y + box.height / 2 });
      assert.equal(hit, triggerId, key + ' owner is occluded at its measured center');
      groups.push({ id: triggerId, box, metrics, hit });
    }

    const handle = shown.handles.find(entry => entry.id === 'probe-energy');
    assert.ok(handle?.position && Number.isFinite(handle.position.x) && Number.isFinite(handle.position.y),
      key + ' actual Bohr probe-energy handle is not exposed');
    const point = pagePoint(shown, handle.position);
    assert.ok(point.x >= shown.rect.left && point.x <= shown.rect.right &&
      point.y >= shown.rect.top && point.y <= shown.rect.bottom,
      key + ' probe-energy handle projects outside the canvas: ' + JSON.stringify(point));
    const hit = await page.evaluate(({ x, y, id }) => {
      const top = document.elementFromPoint(x, y);
      return { exactCanvas: top === document.querySelector('[data-testid="' + id + '"]'),
        topTag: top?.tagName || null, owner: top?.closest('[data-testid]')?.getAttribute('data-testid') || null };
    }, { x: point.x, y: point.y, id: canvasId });
    assert.ok(hit.exactCanvas, key + ' actual painted handle is not unobstructed and canvas-owned');

    // The file's existing default canvas paints handle text only on
    // actual native mouse hover. Do not add an invented idle witness.
    if(offline){
      await page.mouse.move(point.x,point.y);
      await page.waitForFunction(({label,id})=>document.querySelector('[data-testid="'+id+'"]')?.style.cursor==='pointer'&&
        window.__pfN02CompactPaintedLabels?.some(x=>x.text===label),{label:item.label,id:canvasId});
    }
    const labels = await page.evaluate(() => window.__pfN02CompactPaintedLabels || []);
    const label = [...labels].reverse().find(entry => entry.text === item.label);
    assert.ok(label, key + ' actual safe-Bohr canvas label was not painted');
    assert.ok(label.fontCssPx >= 10 && label.inkWidthCssPx >= 28 && label.inkHeightCssPx >= 8,
      key + ' actual probe label is below its measurable readability floor: ' + JSON.stringify(label));
    assert.ok(label.bounds.left >= shown.rect.left && label.bounds.right <= shown.rect.right &&
      label.bounds.top >= shown.rect.top && label.bounds.bottom <= shown.rect.bottom,
      key + ' actual painted label is clipped by the model canvas');
    const labelSamples = await page.evaluate(({ bounds, id }) => [
      { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 },
      { x: bounds.left + 1, y: bounds.top + 1 },
      { x: bounds.right - 1, y: bounds.bottom - 1 }
    ].map(point => {
      const el = document.elementFromPoint(point.x, point.y);
      return { x: point.x, y: point.y, exactCanvas: el === document.querySelector('[data-testid="' + id + '"]'),
        owner: el?.closest('[data-testid]')?.getAttribute('data-testid') || null };
    }), { bounds: label.bounds, id: canvasId });
    assert.ok(labelSamples.every(sample => sample.exactCanvas),
      key + ' visible label is obscured by UI: ' + JSON.stringify(labelSamples));

    const imageName = key + '.png';
    const image = await page.screenshot({ path: path.join(OUT, imageName), animations: 'disabled' });
    row.screenshot = { file: imageName, bytes: image.length, sha256: sha256(image) };
    row.presentation = { width: VIEWPORT.width, height: VIEWPORT.height, groups, handlePoint: point,
      handleHit: hit, label, labelSamples, stateAfter: shown.state };
    row.status = 'PASS_SCOPED_SAFE_BOHR_COMPACT_OWNER_READABILITY';
  } catch (error) {
    row.error = String(error?.stack || error);
    const imageName = key + '-HOLD.png';
    try {
      const image = await page.screenshot({ path: path.join(OUT, imageName), animations: 'disabled' });
      row.screenshot = { file: imageName, bytes: image.length, sha256: sha256(image) };
    } catch {}
  } finally {
    await context.close();
  }
}

async function main() {
  assert.ok(fs.existsSync(path.join(ROOT, 'apps/web/dist/index.html')),
    'exact approved public Web dist is required; this script never builds or dispatches workflows');
  pinSources();
  fs.mkdirSync(OUT, { recursive: true });
  const files = new Map();
  for (const item of CASES) {
    const output = path.join(OUT, item.preset + '.html');
    const result = spawnSync(process.execPath,
      ['apps/singlefile-exporter/export.mjs', '--model', MODEL, '--preset', item.preset, '--out', output],
      { cwd: ROOT, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
    assert.ok(!result.error && result.status === 0,
      String(result.error || result.stderr || result.stdout).slice(-1800));
    const bytes = fs.readFileSync(output);
    assert.ok(bytes.length <= 2500000, item.preset + ' exact standalone raw HTML cap exceeded');
    report.exports.push({ preset: item.preset, file: path.basename(output), bytes: bytes.length,
      sha256: sha256(bytes), status: 'BUILT' });
    files.set(item.preset, output);
  }
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const item of CASES) {
      for (const offline of [false, true]) await runCase(browser, site, offline, item, files.get(item.preset));
    }
    report.summary = {
      expectedRows: CASES.length * 2,
      passedRows: report.rows.filter(row => row.status === 'PASS_SCOPED_SAFE_BOHR_COMPACT_OWNER_READABILITY').length,
      fullDirectAcceptanceClaimed: false,
      priorDesktopEvidenceReused: {
        secondBohrResponsive: 'R539/run 48196805334 at 1024x768,1280x720,1920x1080,3840x2160 on Web and file; not repeated',
        firstBohrPresentation: 'R495/R590 desktop widths 1024x768,1280x720,1920x1080,3840x2160; not repeated',
        secondBohr1280Retest: 'R608 one affected-scope 1280x720 Web-only screenshot; not repeated'
      }
    };
    report.status = report.rows.length === CASES.length * 2 &&
      report.rows.every(row => row.status === 'PASS_SCOPED_SAFE_BOHR_COMPACT_OWNER_READABILITY') &&
      !report.pageErrors.length && !report.consoleErrors.length &&
      !report.externalRequests.length && !report.failedResponses.length
      ? 'PASS_SCOPED_SAFE_BOHR_COMPACT_OWNER_READABILITY' : 'HOLD';
  } finally {
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(OUT, 'report.sha256'),
      sha256(fs.readFileSync(path.join(OUT, 'report.json'))) + '  report.json\n');
    await browser.close();
    await new Promise((resolve, reject) => site.server.close(error => error ? reject(error) : resolve()));
  }
}

try {
  await main();
  console.log(JSON.stringify({
    status: report.status, sourceCommit: report.sourceCommit,
    rows: report.rows.map(row => [row.host, row.preset, row.status, row.error || null])
  }));
  if (report.status !== 'PASS_SCOPED_SAFE_BOHR_COMPACT_OWNER_READABILITY') process.exitCode = 1;
} catch (error) {
  report.status = 'FAIL';
  report.error = String(error?.stack || error);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.error(error);
  process.exitCode = 1;
}
