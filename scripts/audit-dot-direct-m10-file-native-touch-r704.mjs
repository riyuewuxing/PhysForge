import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from './visual-audit.mjs';

// One approved, normalized static M10 classroom stock; file-origin disclosure only.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MODEL = 'astro-orbital-mechanics';
const PRESET = 'binary-lagrange-roche';
const MODE = 'binary-lagrange';
const OWNER_ID = 'binary-system-inputs';
const OWNER_TEST_ID = 'direct-scalar-' + OWNER_ID;
const DIRECT_GROUP_KEYS = new Set(['massRatioQ', 'scaleRegime', 'r1Ratio']);
const WIDTH = 390, HEIGHT = 844, DPR = 1;
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-m10-file-native-touch-r704');
const HTML = path.join(OUT, PRESET + '.html');
const REPORT_PATH = path.resolve(ROOT, 'artifacts/premerge/m10-file-native-touch-r704.json');
const EXPECTED_BLOBS = {
  'simulations/astro-orbital-mechanics/plugin.ts': '1a43a1385627f0cd04f4bfee53057b0c50c16501',
  'simulations/astro-orbital-mechanics/engine.ts': '1f97772b7ec172775f8606f0318a27069abfd284',
  'simulations/astro-orbital-mechanics/presets.ts': 'ce0270ea03c9c58549261fdb96695ab4a23cb7d5',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '74c22781c93337dca066b22ae2c88192dfdc5e59',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

function sourceRevision() {
  for (const value of [process.env.GITHUB_SHA, process.env.PHYSFORGE_AUDIT_SOURCE_SHA]) {
    if (value && /^[0-9a-f]{40}$/i.test(value.trim())) return value.trim();
  }
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function verifyPinnedBlobs() {
  const actual = {};
  for (const [file, expected] of Object.entries(EXPECTED_BLOBS)) {
    const blob = execFileSync('git', ['rev-parse', 'HEAD:' + file], {
      cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit']
    }).trim();
    assert.equal(blob, expected, 'stale or changed source blob: ' + file);
    actual[file] = blob;
  }
  return actual;
}
function exportHtml() {
  execFileSync(process.execPath, [
    path.resolve(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', HTML
  ], { cwd: ROOT, encoding: 'utf8', timeout: 240000, stdio: 'inherit' });
  assert.ok(fs.existsSync(HTML), 'exact disconnected one-model fixture was not exported');
  return HTML;
}
function installAudit(page, row) {
  page.on('pageerror', error => row.errors.push('pageerror: ' + error.message));
  page.on('console', message => {
    if (message.type() === 'error') row.errors.push('console: ' + message.text());
  });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()))
      row.errors.push('unexpected network request in disconnected file context: ' + request.url());
  });
}
async function capture(page, row, label) {
  const name = 'm10-binary-lagrange-roche-file-390x844-' + label + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, name), animations: 'disabled' });
  row.screenshots.push({ file: name, bytes: bytes.length, sha256: sha256(bytes) });
}
async function auditFile(browser, file, row) {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: DPR,
    hasTouch: true,
    locale: 'zh-CN',
    offline: true,
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  installAudit(page, row);
  await page.addInitScript(() => {
    window.__m10NativeTouchDisclosure = { pointers: [], clicks: [], edits: [], submits: 0 };
    const testId = target => {
      const element = target instanceof Element ? target.closest('[data-testid]') : null;
      return element?.getAttribute('data-testid') ?? null;
    };
    document.addEventListener('pointerdown', event => {
      window.__m10NativeTouchDisclosure.pointers.push({
        isTrusted: event.isTrusted, pointerType: event.pointerType,
        targetTestId: testId(event.target), clientX: event.clientX, clientY: event.clientY
      });
    }, true);
    document.addEventListener('click', event => {
      window.__m10NativeTouchDisclosure.clicks.push({
        isTrusted: event.isTrusted, targetTestId: testId(event.target)
      });
    }, true);
    for (const type of ['input', 'change']) document.addEventListener(type, event => {
      window.__m10NativeTouchDisclosure.edits.push({
        type, targetTestId: testId(event.target)
      });
    }, true);
    document.addEventListener('submit', event => {
      window.__m10NativeTouchDisclosure.submits++;
      event.preventDefault();
    }, true);
  });

  try {
    await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
    assert.ok(page.url().startsWith('file:'), 'must use a true file-origin fixture');
    const canvas = page.getByTestId('sf-canvas');
    const clock = page.getByTestId('sf-summary-clock');
    await page.waitForFunction(model => {
      const shell = document.querySelector('[data-testid="singlefile-shell"]');
      const canvas = document.querySelector('[data-testid="sf-canvas"]');
      const clock = document.querySelector('[data-testid="sf-summary-clock"]');
      return shell?.dataset.modelId === model && !!canvas && !!clock &&
        Number(clock.getAttribute('data-sample-time')) === 0;
    }, MODEL, { timeout: 20000 });
    await page.evaluate(async () => {
      await document.fonts.ready;
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    });

    const initialClock = await clock.getAttribute('data-sample-time');
    assert.equal(initialClock, '0', 'only the unchanged static t=0 classroom frame is in scope');
    const touchPoints = await page.evaluate(() => navigator.maxTouchPoints);
    assert.ok(touchPoints > 0, 'browser context must expose native-touch capability');
    const canvasStateBefore = await canvas.evaluate(element => {
      const rendered = element.dataset.m10Rendered ? JSON.parse(element.dataset.m10Rendered) : null;
      return rendered ? {
        mode: rendered.mode, tSim: rendered.tSim, tNorm: rendered.tNorm,
        historyCount: rendered.historyCount
      } : null;
    });
    if (canvasStateBefore) {
      assert.equal(canvasStateBefore.mode, MODE);
      assert.equal(canvasStateBefore.tSim, 0);
      assert.equal(canvasStateBefore.tNorm, 0);
      assert.equal(canvasStateBefore.historyCount, 1);
    }

    const owner = page.getByTestId(OWNER_TEST_ID);
    await owner.waitFor({ state: 'visible' });
    assert.equal(await owner.count(), 1, 'exactly one approved local binary owner must exist');
    assert.equal((await owner.textContent())?.trim(), '双星初始参数');
    assert.equal(await owner.getAttribute('aria-expanded'), 'false');
    const ownerBox = await owner.boundingBox();
    assert.ok(ownerBox && ownerBox.width > 0 && ownerBox.height > 0, 'local owner has no rendered hit box');
    assert.ok(ownerBox.x >= 0 && ownerBox.y >= 0 &&
      ownerBox.x + ownerBox.width <= WIDTH + 1 && ownerBox.y + ownerBox.height <= HEIGHT + 1,
      'local owner must fit inside the requested compact file viewport');
    const center = { x: ownerBox.x + ownerBox.width / 2, y: ownerBox.y + ownerBox.height / 2 };
    const ownerHit = await page.evaluate(({ x, y }) =>
      document.elementFromPoint(x, y)?.closest('[data-testid]')?.getAttribute('data-testid') ?? null, center);
    assert.equal(ownerHit, OWNER_TEST_ID, 'measured owner center must receive the real hit');

    await page.evaluate(() => {
      window.__m10NativeTouchDisclosure.pointers.length = 0;
      window.__m10NativeTouchDisclosure.clicks.length = 0;
      window.__m10NativeTouchDisclosure.edits.length = 0;
      window.__m10NativeTouchDisclosure.submits = 0;
    });
    await capture(page, row, 'closed');

    await page.touchscreen.tap(center.x, center.y);
    const tap = await page.evaluate(ownerTestId =>
      window.__m10NativeTouchDisclosure.pointers.find(event =>
        event.pointerType === 'touch' && event.isTrusted && event.targetTestId === ownerTestId) ?? null,
      OWNER_TEST_ID);
    assert.ok(tap, 'trusted native pointerdown with pointerType=touch must hit the closed local owner');
    assert.ok(Math.abs(tap.clientX - center.x) <= 1 && Math.abs(tap.clientY - center.y) <= 1,
      'trusted touch coordinates must match the independently measured owner center');
    const ownerClicks = await page.evaluate(ownerTestId =>
      window.__m10NativeTouchDisclosure.clicks.filter(event =>
        event.isTrusted && event.targetTestId === ownerTestId).length, OWNER_TEST_ID);
    assert.equal(ownerClicks, 1, 'the touch must produce exactly one trusted owner click');
    assert.equal(await owner.getAttribute('aria-expanded'), 'true', 'real tap must open the owner');
    const popupId = await owner.getAttribute('aria-controls');
    assert.ok(popupId, 'opened owner must link to its actual local native editor');
    const popup = page.locator('[id=' + JSON.stringify(popupId) + ']');
    await popup.waitFor({ state: 'visible' });
    const nativeFields = popup.locator('input,select');
    const nativeFieldCount = await nativeFields.count();
    assert.equal(nativeFieldCount, 3, 'expected the three existing native fields for this owner');
    const firstField = nativeFields.first();
    await firstField.waitFor({ state: 'visible' });
    const firstFieldName = await firstField.getAttribute('name');
    assert.ok(DIRECT_GROUP_KEYS.has(firstFieldName),
      'actual first native field must belong to this existing direct group');
    const firstFieldTestId = 'direct-scalar-value-' + firstFieldName;
    assert.equal(await firstField.getAttribute('data-testid'), firstFieldTestId,
      'recorded first field test id must be the actual first DOM field');
    const firstFieldTag = await firstField.evaluate(element => element.tagName);
    assert.ok(firstFieldTag === 'SELECT' || firstFieldTag === 'INPUT',
      'actual first field must remain a native browser control');
    await firstField.scrollIntoViewIfNeeded();
    const fieldBox = await firstField.boundingBox();
    assert.ok(fieldBox && fieldBox.width > 0 && fieldBox.height > 0 &&
      fieldBox.x >= 0 && fieldBox.y >= 0 &&
      fieldBox.x + fieldBox.width <= WIDTH + 1 && fieldBox.y + fieldBox.height <= HEIGHT + 1,
      'first native field must be fully reachable in the compact viewport');
    const fieldHit = await firstField.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
      return hit === element || element.contains(hit);
    });
    assert.ok(fieldHit, 'first native field center must be the actual native hit');
    const valueAtOpen = await firstField.inputValue();
    const firstFieldId = await firstField.getAttribute('id');
    const fieldLabel = firstFieldId
      ? await popup.locator('label[for=' + JSON.stringify(firstFieldId) + ']').textContent().catch(() => null)
      : null;
    await capture(page, row, 'opened');

    // Focus only; never open the native select menu, type, change values, or Apply.
    await firstField.focus();
    await firstField.press('Escape');
    await popup.waitFor({ state: 'hidden' });
    assert.equal(await owner.getAttribute('aria-expanded'), 'false');
    assert.equal(await owner.evaluate(element => document.activeElement === element), true,
      'Escape must restore focus to the closed local owner');
    assert.equal(await clock.getAttribute('data-sample-time'), initialClock,
      'disclosure/cancel must preserve the actual file-origin sample time');
    const canvasStateAfter = await canvas.evaluate(element => {
      const rendered = element.dataset.m10Rendered ? JSON.parse(element.dataset.m10Rendered) : null;
      return rendered ? {
        mode: rendered.mode, tSim: rendered.tSim, tNorm: rendered.tNorm,
        historyCount: rendered.historyCount
      } : null;
    });
    assert.deepEqual(canvasStateAfter, canvasStateBefore,
      'disclosure/cancel must preserve the available actual renderer time/state');
    const valueAfterCancel = await firstField.inputValue().catch(() => null);
    assert.equal(valueAfterCancel, valueAtOpen, 'native field value changed during focus-only Escape cancel');
    const events = await page.evaluate(() => window.__m10NativeTouchDisclosure);
    assert.equal(events.edits.length, 0, 'disclosure-only path must emit no input/change');
    assert.equal(events.submits, 0, 'disclosure-only path must never submit / Apply');
    assert.deepEqual(row.errors, [], 'unexpected runtime error or external request in file-only audit');
    await capture(page, row, 'restored');

    row.readback = {
      host: 'true disconnected file origin', fileUrl: page.url(),
      model: MODEL, preset: PRESET, mode: MODE,
      viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR, hasTouch: true },
      maxTouchPoints: touchPoints,
      owner: {
        testId: OWNER_TEST_ID, text: (await owner.textContent())?.trim(),
        closedBox: ownerBox, center, actualCenterHit: ownerHit,
        actualTap: tap, trustedOwnerClickCount: ownerClicks
      },
      popup: {
        id: popupId, opened: true, firstNativeField: {
          testId: firstFieldTestId, name: firstFieldName,
          type: firstFieldTag.toLowerCase(), label: fieldLabel?.trim() ?? null, countInEditor: nativeFieldCount,
          box: fieldBox, centerHit: fieldHit, valueReadOnly: valueAtOpen
        },
        escapeClosedAndRestoredOwnerFocus: true, valueUnchanged: valueAfterCancel === valueAtOpen
      },
      clockAtStartAndEnd: { before: initialClock, after: await clock.getAttribute('data-sample-time') },
      rendererReadbackBeforeAndAfter: { before: canvasStateBefore, after: canvasStateAfter },
      forbiddenActionCounts: { inputOrChange: events.edits.length, submit: events.submits },
      screenshots: row.screenshots,
      note: 'No raw pixel analysis, input edit, Apply, layer change, playback, step, motion, transfer, route alternatives, or other mode.'
    };
    row.status = 'PASS_SCOPED_FILE_TRUSTED_TOUCH_DISCLOSURE_ONLY';
  } finally {
    await context.close();
  }
}
async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  const report = {
    mission: 'M10 one approved normalized static binary classroom file-origin touch-disclosure gate only',
    sourceRevision: sourceRevision(),
    pins: verifyPinnedBlobs(),
    fixture: { model: MODEL, preset: PRESET, mode: MODE },
    viewport: { width: WIDTH, height: HEIGHT, deviceScaleFactor: DPR, hasTouch: true },
    scopeBoundary: 'No edits, Apply, layer changes, playback, step, dynamics replay, trajectory, transfer, routing, hardware, alternate modes, or S03.',
    priorEvidenceReused: {
      R677: { run: 48219161737, artifact: 16245031558, proved: 'file-origin compact editor reachability and keyboard Escape cancel; no touch evidence' }
    },
    rows: [], errors: [],
    startedAt: new Date().toISOString()
  };
  let browser;
  try {
    const file = exportHtml();
    const html = fs.readFileSync(file);
    report.export = { file: path.relative(ROOT, file), bytes: html.length, sha256: sha256(html) };
    browser = await launchBrowser();
    const row = { host: 'file', status: 'HOLD', errors: [], screenshots: [] };
    report.rows.push(row);
    try {
      await auditFile(browser, file, row);
    } catch (error) {
      row.error = String(error?.stack || error);
      report.errors.push(String(error?.message || error));
    }
  } catch (error) {
    report.errors.push(String(error?.stack || error));
  } finally {
    if (browser) await browser.close();
    report.finishedAt = new Date().toISOString();
    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2) + '\n');
  }
  console.log(JSON.stringify({ report: path.relative(ROOT, REPORT_PATH), ...report }, null, 2));
  if (report.rows.length !== 1 ||
      report.rows[0]?.status !== 'PASS_SCOPED_FILE_TRUSTED_TOUCH_DISCLOSURE_ONLY' ||
      report.errors.length) {
    console.error('DOT_DIRECT_M10_FILE_NATIVE_TOUCH_R704: HOLD');
    process.exitCode = 1;
  } else console.log('DOT_DIRECT_M10_FILE_NATIVE_TOUCH_R704: PASS (one scoped file-origin disclosure-only row)');
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url)
  main().catch(error => { console.error(error); process.exitCode = 1; });
