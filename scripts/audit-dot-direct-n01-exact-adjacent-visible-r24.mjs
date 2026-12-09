import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {launchBrowser, startDistServer} from './visual-audit.mjs';

const model = 'modern-photoelectric-compton';
const preset = 'photoelectric-same-frequency-bright';
const groups = {
  'n01-photo-source': 'intensityRel',
  'n01-photo-cathode': 'cathodeMetal',
  'n01-photo-reference': 'refIntensityRel'
};
const expectedPresetParams = {
  mode: 'photoelectric', cathodeMetal: 'Na', wavelengthNm: 405, intensityRel: 3,
  anodeVoltageV: 2, freezeRefEnabled: true, refWavelengthNm: 405, refIntensityRel: 1
};
const viewports = [
  {width: 389, height: 640},
  {width: 390, height: 640},
  {width: 391, height: 640},
  {width: 390, height: 641}
];
const expectedTitle = '光电效应与康普顿散射 (N01)';
const viewportKey = viewport => `${viewport.width}x${viewport.height}`;
const testCommit = process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).trim();
const productCommit = process.env.DOT_N01_PRODUCT_COMMIT || testCommit;
const productBlob = process.env.DOT_N01_PRODUCT_BLOB || 'd1a05278b26f4d1b16961db457568936e1659f2b';
assert.match(testCommit, /^[a-f0-9]{40}$/);
assert.match(productCommit, /^[a-f0-9]{40}$/);
assert.equal(execFileSync('git', ['rev-parse', `${productCommit}:simulations/modern-photoelectric-compton/plugin.ts`],
  {encoding: 'utf8'}).trim(), productBlob, 'the approved N01 product plugin blob must stay exact');
const filePreflightPath = process.env.DOT_N01_FILE_PREFLIGHT_PATH;
const filePreflight = filePreflightPath && fs.existsSync(filePreflightPath)
  ? JSON.parse(fs.readFileSync(filePreflightPath, 'utf8')) : null;
const fileAllowed = process.env.DOT_N01_TEST_FILE === '1';
if (fileAllowed) assert.equal(filePreflight?.status, 'NATIVE_FILE_URL_ALLOWED',
  'the exact singlefile candidate may only be opened after native file:// preflight succeeds');
const out = path.resolve(process.env.DOT_N01_OUTPUT_DIR || 'artifacts/dot-direct-n01-exact-adjacent-visible-r24');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sparsePatterns = execFileSync('git', ['sparse-checkout', 'list'], {encoding: 'utf8'}).trim().split(/\r?\n/);
assert.deepEqual(sparsePatterns, ['/*', '!/simulations/stse-em-launch-regen-brake/'],
  'N01 audit requires the existing strict sparse checkout that excludes S03');
assert.equal(execFileSync('git', ['config', '--get', 'core.sparseCheckoutCone'], {encoding: 'utf8'}).trim(), 'false',
  'N01 audit requires non-cone strict sparse checkout');
assert.equal(fs.existsSync('simulations/stse-em-launch-regen-brake'), false,
  'S03 module must not be present in the checkout');
assert.doesNotMatch(fs.readFileSync('simulations/registry.ts', 'utf8'), /stseEmLaunchRegenBrakePlugin/,
  'temporary strict-build registry removal is required');
assert.doesNotMatch(fs.readFileSync('simulations/catalog.ts', 'utf8'), /stse-em-launch-regen-brake/,
  'temporary strict-build catalog removal is required');
execFileSync('git', ['diff', '--quiet', 'HEAD', '--', 'simulations/modern-photoelectric-compton/plugin.ts']);
const report = {
  source: productCommit,
  productCommit,
  productBlob,
  testCommit,
  model,
  preset,
  viewports: viewports.map(viewport => ({...viewport, deviceScaleFactor: 2})),
  scope: 'Requalification of the approved 405 nm visible-light photoelectric preset at exact 390x640 and adjacent 389x640, 391x640 and 390x641 viewport sizes, retaining every original zero-science-ink pass criterion while recording exact source-pixel locations when any overlay fails. Each actual Web viewport runs; disconnected file:// is opened only after native preflight on the same public-runner Chromium with no policy or launch changes. Measure complete visible title, actual canvas and raw science ink beneath all three owners/editors; open and close native controls without applying values. No mode change, play, step, time advance, Compton, non-visible preset, hardware claim, or count promotion.',
  fileHostBoundary: {
    status: filePreflight?.status ?? 'NATIVE_PREFLIGHT_NOT_RUN',
    evidence: filePreflight?.evidence ?? 'No native file:// preflight record was supplied; no candidate file host was attempted.',
    preflight: filePreflight,
    observedBlockedBaseline: {
      bytes: 2185770,
      sha256: '7d43e4856f51b49bba36cc38aba01464c335fde01bfa147557a4244d38f67ee9'
    }
  },
  status: 'HOLD',
  browser: null,
  export: null,
  rows: [],
  errors: []
};
fs.mkdirSync(out, {recursive: true});

const invariants = state => Object.fromEntries([
  'outerTime', 'mode', 'wavelengthNm', 'currentMa', 'cathodeMetal', 'intensityRel',
  'photonEnergyEv', 'maxKineticEv', 'stoppingVoltageV', 'refWavelengthNm', 'refIntensityRel'
].map(key => [key, state[key]]));

async function main() {
  const html = path.join(out, `${preset}.html`);
  const generated = spawnSync(process.execPath, [
    'apps/singlefile-exporter/export.mjs', '--model', model, '--preset', preset, '--out', html
  ], {encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024});
  assert.ok(!generated.error && generated.status === 0,
    String(generated.error || generated.stderr || generated.stdout).slice(-2400));
  const htmlBytes = fs.readFileSync(html);
  assert.ok(htmlBytes.length <= 2_500_000, `N01 singlefile export exceeded the existing 2,500,000-byte cap: ${htmlBytes.length}`);
  report.export = {file: path.basename(html), bytes: htmlBytes.length, sha256: sha256(htmlBytes)};
  report.fileHostBoundary.currentCandidateExport = report.export;

  const site = await startDistServer();
  let browser;
  try {
    browser = await launchBrowser();
    report.browser = {engine: 'Chromium', version: browser.version()};
    for (const viewport of viewports) {
    for (const offline of (fileAllowed ? [false, true] : [false])) {
      const host = offline ? 'file' : 'web';
      const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
      const row = {host, preset, viewport, status: 'HOLD', title: null, inkOverlaps: [], groups: {}, errors: [], screenshots: []};
      report.rows.push(row);
      const context = await browser.newContext({
        viewport, deviceScaleFactor: 2, locale: 'zh-CN', offline, serviceWorkers: 'block'
      });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.on('pageerror', error => row.errors.push(error.message));
      page.on('request', request => {
        if (/^https?:/.test(request.url()) && (offline || !request.url().startsWith(site.origin + '/')))
          row.errors.push(`unexpected external request: ${request.url()}`);
      });
      const capture = async tag => {
        const file = `${preset}-${host}-${viewportKey(viewport)}-${tag}.png`;
        const bytes = await page.screenshot({path: path.join(out, file)});
        row.screenshots.push({file, bytes: bytes.length, sha256: sha256(bytes)});
      };
      try {
        await page.goto(offline
          ? pathToFileURL(html).href
          : `${site.origin}/PhysForge/?model=${model}&preset=${preset}`);
        if (offline) {
          await page.waitForFunction(id =>
            document.querySelector('[data-testid="singlefile-shell"]')?.dataset.modelId === id, model);
          row.presetSelection = 'Single-file exporter embedded the exact --preset selection; runtime state is checked against every approved 405 nm preset parameter.';
        } else {
          await page.waitForFunction(id =>
            document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model);
          const closePanel = page.getByTestId('btn-close-parameter-panel');
          if (await closePanel.isVisible()) await closePanel.click();
          await closePanel.waitFor({state: 'hidden'});
        }

        const canvas = page.getByTestId(canvasId);
        const read = () => canvas.evaluate(element => JSON.parse(element.dataset.quantumRendered || 'null'));
        await page.waitForFunction(({id}) => {
          const state = JSON.parse(document.querySelector(`[data-testid="${id}"]`)?.dataset.quantumRendered || 'null');
          return state?.mode === 'photoelectric' && state.outerTime === 0 &&
            state.wavelengthNm >= 380 && state.wavelengthNm <= 780;
        }, {id: canvasId});
        const before = await read();
        for (const [key, value] of Object.entries(expectedPresetParams)) {
          assert.equal(before[key], value, `URL-selected classroom preset must retain ${key}`);
        }
        assert.ok(before.wavelengthNm >= 380 && before.wavelengthNm <= 780, 'visible-light preset only');
        assert.equal(await page.getByTestId('direct-scalar-n01-compton-input').count(), 0,
          'Compton owner must not be mounted for the visible-light case');

        if (offline) {
          await page.getByRole('button', {name: '大屏模式', exact: true}).click();
          await page.waitForFunction(() =>
            document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
        } else {
          await page.getByTestId('btn-fullscreen-speech').click();
          await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state: 'visible'});
          await page.waitForFunction(() =>
            document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'stage');
        }

        await page.evaluate(async () => {
          await document.fonts.ready;
          await new Promise(requestAnimationFrame);
          await new Promise(requestAnimationFrame);
        });
        const titleElement = offline
          ? page.locator('[data-testid="singlefile-shell"] header').getByText(expectedTitle, {exact: true}).first()
          : page.getByTestId('fullscreen-title').getByText(expectedTitle, {exact: true}).first();
        try {
          await titleElement.waitFor({state: 'visible', timeout: 5000});
          row.title = await titleElement.evaluate((element, expected) => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            const range = document.createRange();
            range.selectNodeContents(element);
            const textRects = [...range.getClientRects()].map(r => ({
              left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height
            })).filter(r => r.width > 0 && r.height > 0);
            const parent = element.parentElement;
            const parentRect = parent?.getBoundingClientRect();
            const inViewport = rect.left >= -0.5 && rect.top >= -0.5 &&
              rect.right <= innerWidth + 0.5 && rect.bottom <= innerHeight + 0.5;
            const allTextInBounds = textRects.length > 0 && textRects.every(r =>
              r.left >= rect.left - 1 && r.right <= rect.right + 1 &&
              r.top >= rect.top - 1 && r.bottom <= rect.bottom + 1 &&
              r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 &&
              r.bottom <= innerHeight + 0.5 &&
              (!parentRect || (r.left >= parentRect.left - 1 && r.right <= parentRect.right + 1 &&
                r.top >= parentRect.top - 1 && r.bottom <= parentRect.bottom + 1)));
            const clipped = (style.textOverflow === 'ellipsis' || style.whiteSpace === 'nowrap') &&
              element.scrollWidth > element.clientWidth + 1;
            const text = element.textContent?.trim() ?? '';
            return {
              expected, text, matches: text === expected, visible: rect.width > 0 && rect.height > 0 &&
                getComputedStyle(element).visibility !== 'hidden' && Number(getComputedStyle(element).opacity) > 0,
              inViewport, allTextInBounds, clipped, fullTextVisible: text === expected &&
                rect.width > 0 && rect.height > 0 && inViewport && allTextInBounds && !clipped,
              rect: {left:rect.left, top:rect.top, right:rect.right, bottom:rect.bottom, width:rect.width, height:rect.height},
              style: {whiteSpace:style.whiteSpace, overflowX:style.overflowX, textOverflow:style.textOverflow,
                scrollWidth:element.scrollWidth, clientWidth:element.clientWidth},
              textRects
            };
          }, expectedTitle);
        } catch (error) {
          row.title = {expected: expectedTitle, fullTextVisible: false, error: String(error)};
        }
        const canvasBox = await canvas.boundingBox();
        assert.ok(canvasBox && canvasBox.width > 200 && canvasBox.height > 250,
          `compact presentation must contain a genuinely visible canvas: ${JSON.stringify(canvasBox)}`);
        assert.ok(canvasBox.x >= 0 && canvasBox.y >= 0 &&
          canvasBox.x + canvasBox.width <= viewport.width + 1 &&
          canvasBox.y + canvasBox.height <= viewport.height + 1,
        `canvas must fit the exact viewport: ${JSON.stringify(canvasBox)}`);
        row.canvasBox = canvasBox;

        const rawCanvasInk = async box => canvas.evaluate((element, bounds) => {
          if (!bounds) return null;
          const context = element.getContext('2d');
          const rect = element.getBoundingClientRect();
          if (!context || rect.width <= 0 || rect.height <= 0) return null;
          const sx = element.width / rect.width, sy = element.height / rect.height;
          const left = Math.max(0, Math.ceil((bounds.x - rect.x) * sx));
          const top = Math.max(0, Math.ceil((bounds.y - rect.y) * sy));
          const right = Math.min(element.width, Math.floor((bounds.x + bounds.width - rect.x) * sx));
          const bottom = Math.min(element.height, Math.floor((bounds.y + bounds.height - rect.y) * sy));
          if (right <= left || bottom <= top) return null;
          const data = context.getImageData(left, top, right - left, bottom - top).data;
          const width = right - left;
          let bright = 0, colored = 0;
          const brightSamples = [], coloredSamples = [];
          for (let i = 0; i < data.length; i += 4) {
            if (data[i + 3] < 32) continue;
            const high = Math.max(data[i], data[i + 1], data[i + 2]);
            const low = Math.min(data[i], data[i + 1], data[i + 2]);
            const pixel = i / 4;
            const x = left + pixel % width;
            const y = top + Math.floor(pixel / width);
            const sample = {x, y, pageX: rect.x + x / sx, pageY: rect.y + y / sy,
              rgba: [data[i], data[i + 1], data[i + 2], data[i + 3]]};
            if (high >= 70) {
              bright++;
              if (brightSamples.length < 64) brightSamples.push(sample);
            }
            if (high >= 46 && high - low >= 26) {
              colored++;
              if (coloredSamples.length < 64) coloredSamples.push(sample);
            }
          }
          return {bright, colored, bounds: {left, top, right, bottom}, brightSamples, coloredSamples};
        }, box);

        for (const [groupId, inputKey] of Object.entries(groups)) {
          const testId = `direct-scalar-${groupId}`;
          const group = page.getByTestId(testId);
          await group.waitFor({state: 'visible'});
          const box = await group.boundingBox();
          assert.ok(box && box.x >= 0 && box.y >= 0 &&
            box.x + box.width <= viewport.width + 1 && box.y + box.height <= viewport.height + 1,
          `${testId} must remain on-screen at ${viewportKey(viewport)}: ${JSON.stringify(box)}`);
          const hit = await page.evaluate(({x, y}) =>
            document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid'),
          {x: box.x + box.width / 2, y: box.y + box.height / 2});
          assert.equal(hit, testId, `${testId} actual center hit must reach its owner`);
          const rawClosed = await rawCanvasInk(box);

          await group.click();
          const field = page.getByTestId(`direct-scalar-value-${inputKey}`);
          await field.waitFor({state: 'visible'});
          const value = await field.inputValue();
          assert.ok(value.trim() !== '', `${inputKey} native value must be readable`);
          if (inputKey === 'cathodeMetal') assert.equal(value, before.cathodeMetal);
          else assert.ok(Number.isFinite(Number(value)), `${inputKey} native value must be finite`);
          await field.scrollIntoViewIfNeeded();
          const fieldBox = await field.boundingBox();
          assert.ok(fieldBox && fieldBox.x >= 0 && fieldBox.y >= 0 &&
            fieldBox.x + fieldBox.width <= viewport.width + 1 &&
            fieldBox.y + fieldBox.height <= viewport.height + 1,
          `${inputKey} field must fit the viewport: ${JSON.stringify(fieldBox)}`);

          const controlledId = await group.getAttribute('aria-controls');
          assert.ok(controlledId, `${groupId} must identify its owner-local editor`);
          const popup = page.locator(`[id=${JSON.stringify(controlledId)}]`);
          const popupBox = await popup.boundingBox();
          assert.ok(popupBox && popupBox.x >= 0 && popupBox.y >= 0 &&
            popupBox.x + popupBox.width <= viewport.width + 1 &&
            popupBox.y + popupBox.height <= viewport.height + 1,
          `${groupId} owner editor must fit the viewport: ${JSON.stringify(popupBox)}`);
          const rawEditor = await rawCanvasInk(popupBox);
          const fields = popup.locator('input,select');
          const fieldCount = await fields.count();
          const nativeLabels = [];
          for (let index = 0; index < fieldCount; index++) {
            const metric = await fields.nth(index).evaluate(element => {
              const form = element.closest('form');
              const label = element.labels?.[0];
              const scroll = form?.parentElement;
              if (!form || !label || !scroll) return null;
              const before = scroll.getBoundingClientRect();
              const field = form.getBoundingClientRect();
              scroll.scrollTop += field.top - before.top - 4;
              const viewportBox = scroll.getBoundingClientRect();
              const controlBox = element.getBoundingClientRect();
              const labelBox = label.getBoundingClientRect();
              const hit = document.elementFromPoint(
                controlBox.x + controlBox.width / 2, controlBox.y + controlBox.height / 2) === element;
              return {
                key: element.dataset.testid,
                label: label.textContent?.trim(),
                scrollTop: scroll.scrollTop,
                scrollHeight: scroll.scrollHeight,
                scrollBox: {top: viewportBox.top, bottom: viewportBox.bottom, height: viewportBox.height},
                labelBox: {top: labelBox.top, bottom: labelBox.bottom, height: labelBox.height},
                controlBox: {left: controlBox.left, right: controlBox.right, top: controlBox.top, bottom: controlBox.bottom, height: controlBox.height},
                hitTarget: document.elementFromPoint(controlBox.x + controlBox.width / 2,
                  controlBox.y + controlBox.height / 2)?.outerHTML?.slice(0,180),
                visible: Boolean(hit && labelBox.top >= viewportBox.top - 0.5 &&
                  labelBox.bottom <= viewportBox.bottom + 0.5 && controlBox.top >= viewportBox.top - 0.5 &&
                  controlBox.bottom <= viewportBox.bottom + 0.5)
              };
            });
            assert.ok(metric?.visible && metric.label,
              `${groupId} full native label and field must be visible by scrolling: ${JSON.stringify(metric)}`);
            nativeLabels.push(metric);
          }
          if (!rawClosed || rawClosed.bright !== 0 || rawClosed.colored !== 0)
            row.inkOverlaps.push({groupId, region: 'closed-owner', raw: rawClosed});
          if (!rawEditor || rawEditor.bright !== 0 || rawEditor.colored !== 0)
            row.inkOverlaps.push({groupId, region: 'open-editor', raw: rawEditor});
          row.groups[groupId] = {box, value, inputKey, fieldBox, popupBox, rawClosed, rawEditor, nativeLabels};
          await capture(`${groupId}-opened`);
          await field.press('Escape');
          await field.waitFor({state: 'hidden'});
          assert.deepEqual(invariants(await read()), invariants(before),
            `${groupId} open/close must preserve the authored physical state`);
        }

        await capture('stage-owner');
        if (offline) {
          await page.getByRole('button', {name: '大屏模式', exact: true}).click();
          await page.waitForFunction(() =>
            !document.querySelector('[data-testid="singlefile-shell"]')?.classList.contains('big-screen-mode'));
        } else {
          await page.getByTestId('btn-exit-fullscreen-speech').click();
          await page.waitForFunction(() =>
            document.querySelector('[data-testid="app-shell"]')?.dataset.appMode === 'studio');
        }
        assert.deepEqual(invariants(await read()), invariants(before), 'presentation exit preserves authored state');
        assert.deepEqual(row.errors, []);
        row.status = !row.title?.fullTextVisible
          ? `HOLD_TITLE_VISIBILITY_${viewportKey(viewport)}`
          : row.inkOverlaps.length
            ? `HOLD_RAW_SCIENCE_OVERLAP_${viewportKey(viewport)}`
            : `PASS_SCOPED_N01_VISIBLE_OWNER_${viewportKey(viewport)}`;
      } catch (error) {
        row.error = String(error.stack ?? error);
        await capture('HOLD').catch(() => {});
      } finally {
        await context.close();
        report.errors.push(...row.errors.map(message => ({host, preset, message})));
        fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
      }
    }
    }
    const allExpectedRows = viewports.flatMap(viewport =>
      (fileAllowed ? ['web', 'file'] : ['web']).map(host => ({viewport: viewportKey(viewport), host})));
    const allRowsPass = allExpectedRows.length === report.rows.length && allExpectedRows.every(expected =>
      report.rows.some(row => row.host === expected.host && viewportKey(row.viewport) === expected.viewport &&
        row.status === `PASS_SCOPED_N01_VISIBLE_OWNER_${expected.viewport}`));
    if (!fileAllowed && filePreflight?.status !== 'NATIVE_FILE_URL_ALLOWED' && allRowsPass)
      report.status = 'HOLD_FILE_HOST_NATIVE_POLICY';
    else if (allRowsPass && report.errors.length === 0)
      report.status = fileAllowed
        ? 'PASS_SCOPED_N01_VISIBLE_OWNER_EXACT_AND_ADJACENT_BOTH_HOSTS'
        : 'PASS_SCOPED_N01_VISIBLE_OWNER_EXACT_AND_ADJACENT_WEB_ONLY';
    else if (report.rows.some(row => row.inkOverlaps?.length))
      report.status = 'HOLD_ADJACENT_RAW_SCIENCE_OVERLAP';
    else if (report.rows.some(row => String(row.status).startsWith('HOLD_TITLE_VISIBILITY_')))
      report.status = 'HOLD_ADJACENT_TITLE_VISIBILITY';
    else if (report.rows.some(row => row.host === 'file' && !row.status.startsWith('PASS_')))
      report.status = 'HOLD_ADJACENT_FILE_RUNTIME';
    else
      report.status = 'HOLD_ADJACENT_WEB_RUNTIME';
    if (fileAllowed) report.fileHostBoundary.status = report.rows.filter(row => row.host === 'file')
      .every(row => row.status.startsWith('PASS_')) ? 'NATIVE_FILE_RUNTIME_SCOPED_PASS' : 'NATIVE_FILE_RUNTIME_HOLD';
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }
  const reportBytes = fs.readFileSync(path.join(out, 'report.json'));
  console.log(JSON.stringify({status: report.status, productCommit, productBlob, testCommit,
    filePreflight: report.fileHostBoundary.preflight, browser: report.browser, export: report.export,
    reportSha256: sha256(reportBytes),
    rows: report.rows.map(row => ({
      host: row.host, viewport: row.viewport, status: row.status, presetSelection: row.presetSelection, canvasBox: row.canvasBox,
      groups: Object.fromEntries(Object.entries(row.groups).map(([id, group]) => [id, {
        box: group.box, value: group.value, fieldBox: group.fieldBox, popupBox: group.popupBox,
        rawClosed: group.rawClosed && {bright: group.rawClosed.bright, colored: group.rawClosed.colored,
          brightSamples: group.rawClosed.brightSamples, coloredSamples: group.rawClosed.coloredSamples},
        rawEditor: group.rawEditor && {bright: group.rawEditor.bright, colored: group.rawEditor.colored,
          brightSamples: group.rawEditor.brightSamples, coloredSamples: group.rawEditor.coloredSamples},
        nativeLabels: group.nativeLabels?.map(({key, label, visible, controlBox, labelBox}) => ({key, label, visible, controlBox, labelBox}))
      }])),
      title: row.title, inkOverlaps: row.inkOverlaps, screenshots: row.screenshots, error: row.error
    }))}));
  if (!report.status.startsWith('PASS_SCOPED_N01_VISIBLE_OWNER_EXACT_AND_ADJACENT_') ||
      report.rows.length !== viewports.length * (fileAllowed ? 2 : 1) ||
      report.rows.some(row => !row.title?.fullTextVisible || !row.status.startsWith('PASS_') || row.error) || report.errors.length > 0)
    process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
