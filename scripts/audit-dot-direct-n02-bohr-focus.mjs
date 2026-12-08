import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

// N02 only: safe Bohr n=6 ensemble editor focus behavior. This is a
// keyboard-only, no-parameter-change gate on the native model-local button.
// It does not select, inspect, or exercise Rutherford/scattering behavior.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = '4c6297c66c349d4e6bb6eb878c04e7ce4487e817';
const MODEL = 'modern-rutherford-bohr';
const PRESET = 'bohr-balmer-ensemble-vs-single';
const GROUP = 'n02-bohr-emission';
const GROUP_TESTID = 'direct-scalar-' + GROUP;
const VIEWPORT = { width: 1440, height: 900 };
const OUT = path.resolve(ROOT, 'artifacts/dot-direct-n02-bohr-focus');
const HTML = path.join(OUT, PRESET + '.html');
const SOURCE = (process.env.GITHUB_SHA || execFileSync('git', ['rev-parse', 'HEAD'], {
  cwd: ROOT, encoding: 'utf8'
})).trim();
const SHA = bytes => createHash('sha256').update(bytes).digest('hex');
const PINS = [
  ['simulations/modern-rutherford-bohr/plugin.ts', '9c063b4cd70a85c05cd2304b9302d892252445cf'],
  ['simulations/modern-rutherford-bohr/presets.ts', '04170d8ab5952e7c70d4f5a4ca67b8c21fea7025'],
  ['apps/web/src/components/DirectScalarControls.tsx', 'ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8'],
  ['apps/web/src/components/SimulationStage.tsx', '8033019db7d1ec72382979e3f83303f9e10b43b1'],
  ['apps/singlefile-exporter/src/SingleFileApp.tsx', '6a57e30d39c3a3ce112d10bd626aa77cea665e34'],
  ['apps/singlefile-exporter/export.mjs', '95ebdc93b3b0e132f4d81fb29feed30c2842331a'],
  ['scripts/visual-audit.mjs', 'd16be8bfe52288d66dd30804c570b8ebee7d2c45']
];
const report = {
  schema: 'physforge.dot-direct.n02.bohr-keyboard-focus.v1',
  base: BASE, source: SOURCE, model: MODEL, preset: PRESET, group: GROUP, viewport: VIEWPORT,
  gate: 'Tab to the visible native model-local emission button; trusted Enter opens its panel; Tab focuses the first local field; trusted Escape closes it and restores focus to the same trigger. No value is committed and static Bohr readback/canvas pixels remain unchanged.',
  reusedEvidence: {
    r362: { run: 48141753912, artifact: 16204581996,
      scope: 'trusted ArrowUp/Tab/Enter changed electron to photon at 12.5 eV on both hosts; not replayed' },
    r386: { run: 48154305153, artifact: 16211958272,
      scope: 'main-layer hide/restore on Web and disconnected file; not replayed' },
    r367: 'docs/final-parallel/direct-manipulation-dot/RECEIPT_R367_O01_M01_N02_SCOPED.md',
    r387: 'docs/final-parallel/direct-manipulation-dot/RECEIPT_R387_X01_WEB_AND_N02_BOHR_LAYER.md'
  },
  pins: [], sourceGuards: null, standalone: null, hosts: [], externalRequests: [],
  pageErrors: [], completedAt: null, overall: 'HOLD'
};
fs.mkdirSync(OUT, { recursive: true });

function blobSha(file) {
  return execFileSync('git', ['rev-parse', 'HEAD:' + file], { cwd: ROOT, encoding: 'utf8' }).trim();
}
function readSource(file) {
  return execFileSync('git', ['show', 'HEAD:' + file], {
    cwd: ROOT, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024
  });
}
function check(row, name, pass, detail) {
  row.checks.push({ name, pass: Boolean(pass), detail });
  assert.ok(pass, name + ': ' + JSON.stringify(detail));
}
async function getState(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => {
    try { return el.dataset.atomicRendered ? JSON.parse(el.dataset.atomicRendered) : null; }
    catch { return null; }
  });
}
async function getCanvasPixels(page, canvasId) {
  return page.getByTestId(canvasId).evaluate(el => {
    const canvas = el instanceof HTMLCanvasElement ? el : el.querySelector('canvas');
    return canvas ? canvas.toDataURL('image/png') : null;
  });
}
async function capture(page, host, label, row) {
  const bytes = await page.screenshot({ animations: 'disabled' });
  const file = host + '-' + label + '.png';
  fs.writeFileSync(path.join(OUT, file), bytes);
  const item = { file, bytes: bytes.length, sha256: SHA(bytes), viewport: page.viewportSize() };
  row.images.push(item);
  return item;
}
async function runHost(host, origin, fileUrl, contexts) {
  const row = {
    host, status: 'HOLD', checks: [], images: [], keys: [], beforeState: null, afterState: null,
    canvasPixelsBefore: null, canvasPixelsAfter: null, trigger: null, tabCount: 0, error: null
  };
  report.hosts.push(row);
  let page = null;
  const canvasId = host === 'web' ? 'simulation-canvas' : 'sf-canvas';
  try {
    const context = host === 'web' ? contexts.web : contexts.file;
    page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.addInitScript(() => {
      window.__n02KeyboardFocusTrace = [];
      const snapshot = (type, event) => {
        const target = event.target instanceof Element ? event.target : null;
        const active = document.activeElement instanceof Element ? document.activeElement : null;
        window.__n02KeyboardFocusTrace.push({
          type, key: event.key ?? null, trusted: event.isTrusted,
          targetTag: target?.tagName ?? null,
          targetTestId: target?.getAttribute('data-testid') ?? null,
          activeTag: active?.tagName ?? null,
          activeTestId: active?.getAttribute('data-testid') ?? null
        });
      };
      document.addEventListener('keydown', event => snapshot('keydown', event), true);
      document.addEventListener('click', event => {
        const target = event.target instanceof Element ? event.target.closest('[data-testid="direct-scalar-n02-bohr-emission"]') : null;
        if (target) snapshot('group-click', event);
      }, true);
    });
    page.on('pageerror', error => report.pageErrors.push(host + ': ' + error.message));
    page.on('console', message => {
      if (message.type() === 'error') report.pageErrors.push(host + ': ' + message.text());
    });

    if (host === 'web') {
      await page.goto(origin + '/PhysForge/?model=' + encodeURIComponent(MODEL), {
        waitUntil: 'networkidle', timeout: 30000
      });
      await page.waitForFunction(id =>
        document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id,
      MODEL, { timeout: 20000 });
      await page.getByTestId('preset-select').selectOption(PRESET);
    } else {
      await page.goto(fileUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
      const shell = page.getByTestId('singlefile-shell');
      await shell.waitFor({ state: 'visible', timeout: 15000 });
      assert.equal(await shell.getAttribute('data-model-id'), MODEL, 'standalone N02 model identity');
      await page.getByTestId('sf-f04-presets').selectOption(PRESET);
    }

    const canvas = page.getByTestId(canvasId);
    await canvas.waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForFunction(({ id, preset }) => {
      const c = document.querySelector('[data-testid="' + id + '"]');
      if (!c?.dataset.atomicRendered) return false;
      try {
        const q = JSON.parse(c.dataset.atomicRendered);
        return q?.mode === 'bohr' && q?.outerTime === 0 &&
          q?.excitedLevelN === 6 && q?.populationMode === 'ensemble' &&
          q?.probeKind === 'photon' && q?.probeEnergyEv === 12.09 &&
          q?.bohrLinesCount === 15 && preset === 'bohr-balmer-ensemble-vs-single';
      } catch { return false; }
    }, { id: canvasId, preset: PRESET }, { timeout: 15000 });

    const before = await getState(page, canvasId);
    row.beforeState = before;
    check(row, 'exact authored safe Bohr ensemble baseline', before?.mode === 'bohr' &&
      before?.outerTime === 0 && before?.excitedLevelN === 6 && before?.populationMode === 'ensemble' &&
      before?.probeKind === 'photon' && before?.probeEnergyEv === 12.09 && before?.bohrLinesCount === 15,
    { preset: PRESET, state: before });
    row.canvasPixelsBefore = await getCanvasPixels(page, canvasId);
    check(row, 'native canvas pixel readback exists before keyboard interaction',
      typeof row.canvasPixelsBefore === 'string' && row.canvasPixelsBefore.startsWith('data:image/png;base64,'),
      { exists: Boolean(row.canvasPixelsBefore) });
    await capture(page, host, 'before', row);

    const trigger = page.getByTestId(GROUP_TESTID);
    await trigger.waitFor({ state: 'visible', timeout: 12000 });
    const triggerInfo = await trigger.evaluate(el => ({
      tag: el.tagName, type: el.getAttribute('type'), text: el.textContent?.trim(),
      expanded: el.getAttribute('aria-expanded'), controls: el.getAttribute('aria-controls'),
      tabIndex: el.tabIndex, rect: el.getBoundingClientRect().toJSON()
    }));
    row.trigger = triggerInfo;
    check(row, 'model-owned target is a visible native button with a nonempty tab stop',
      triggerInfo.tag === 'BUTTON' && triggerInfo.type === 'button' &&
      triggerInfo.text === '发光原子' && triggerInfo.expanded === 'false' &&
      triggerInfo.tabIndex >= 0 && triggerInfo.rect.width > 0 && triggerInfo.rect.height >= 24,
      triggerInfo);

    // Reach the actual control using trusted browser Tab events; no locator.focus(),
    // DOM event dispatch, click(), or direct React state injection is used.
    let reached = false;
    const startingFocus = await page.evaluate(() => ({
      tag: document.activeElement?.tagName ?? null,
      testId: document.activeElement?.getAttribute?.('data-testid') ?? null
    }));
    row.startingFocus = startingFocus;
    for (let index = 0; index < 160; index += 1) {
      if (await trigger.evaluate(el => document.activeElement === el)) {
        reached = true;
        break;
      }
      await page.keyboard.press('Tab');
      row.tabCount += 1;
      if (await trigger.evaluate(el => document.activeElement === el)) {
        reached = true;
        break;
      }
    }
    check(row, 'visible emission button is reachable in actual sequential keyboard focus order',
      reached, { start: startingFocus, tabCount: row.tabCount, target: GROUP_TESTID });
    if (!reached) throw new Error('trusted Tab traversal did not reach the actual model-local emission button');

    await page.keyboard.press('Enter');
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="' + id + '"]')?.getAttribute('aria-expanded') === 'true',
    GROUP_TESTID, { timeout: 5000 });
    const controlsId = await trigger.getAttribute('aria-controls');
    assert.ok(controlsId, 'native trigger has aria-controls');
    const panel = page.locator('[id="' + controlsId.replace(/"/g, '\\"') + '"]');
    await panel.waitFor({ state: 'visible', timeout: 5000 });
    const opened = await trigger.evaluate(el => ({
      expanded: el.getAttribute('aria-expanded'),
      tag: el.tagName, active: document.activeElement === el,
      target: el.getAttribute('aria-controls')
    }));
    check(row, 'trusted Enter natively expands the linked Bohr local editor',
      opened.expanded === 'true' && opened.tag === 'BUTTON' && opened.target === controlsId,
      opened);
    const fieldKeys = await panel.locator('[data-testid^="direct-scalar-value-"]').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('name')).filter(Boolean).sort());
    check(row, 'opened editor remains restricted to the authored Bohr emission inputs',
      JSON.stringify(fieldKeys) === JSON.stringify(['excitedLevelN', 'populationMode']), fieldKeys);

    const firstField = page.getByTestId('direct-scalar-value-excitedLevelN');
    const firstFieldInfo = await firstField.evaluate(el => ({
      tag: el.tagName, type: el.getAttribute('type'), value: el.value,
      min: el.getAttribute('min'), max: el.getAttribute('max'), step: el.getAttribute('step')
    }));
    await page.keyboard.press('Tab');
    const firstFocused = await firstField.evaluate(el => document.activeElement === el);
    check(row, 'native Tab from the trigger moves into the first actual model-local field',
      firstFocused && firstFieldInfo.value === '6', { firstFieldInfo, firstFocused });
    if (!firstFocused) throw new Error('Tab did not reach the real first local field');

    await capture(page, host, 'editor-focused', row);
    await page.keyboard.press('Escape');
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="' + id + '"]')?.getAttribute('aria-expanded') === 'false',
    GROUP_TESTID, { timeout: 5000 });
    const returnedFocus = await trigger.evaluate(el => ({
      focused: document.activeElement === el,
      expanded: el.getAttribute('aria-expanded'),
      text: el.textContent?.trim()
    }));
    const hiddenPanel = await page.locator('[data-scalar-group="' + GROUP + '"]')
      .locator('[id="' + controlsId.replace(/"/g, '\\"') + '"]').count();
    check(row, 'trusted Escape dismisses the editor and returns focus to its native trigger',
      returnedFocus.focused && returnedFocus.expanded === 'false' && hiddenPanel === 0,
      { returnedFocus, linkedPanelNodes: hiddenPanel });
    await capture(page, host, 'focus-restored', row);

    const trace = await page.evaluate(() => window.__n02KeyboardFocusTrace || []);
    row.keys = trace.filter(event =>
      event.type === 'keydown' && ['Tab', 'Enter', 'Escape'].includes(event.key));
    row.trustedGroupActivation = trace.some(event => event.type === 'group-click' &&
      event.trusted && event.targetTestId === GROUP_TESTID);
    row.trustedEscapeFromField = trace.some(event => event.type === 'keydown' &&
      event.key === 'Escape' && event.trusted &&
      event.targetTestId === 'direct-scalar-value-excitedLevelN');
    check(row, 'Enter activation and Escape dismissal are genuine trusted browser keyboard events',
      row.trustedGroupActivation && row.trustedEscapeFromField,
      { trustedGroupActivation: row.trustedGroupActivation,
        trustedEscapeFromField: row.trustedEscapeFromField, keys: row.keys });

    await page.waitForTimeout(100);
    const after = await getState(page, canvasId);
    row.afterState = after;
    row.canvasPixelsAfter = await getCanvasPixels(page, canvasId);
    check(row, 'open/close focus recovery does not mutate any Bohr model readback',
      JSON.stringify(after) === JSON.stringify(before), { before, after });
    check(row, 'keyboard-only no-commit interaction preserves exact rendered canvas pixels',
      row.canvasPixelsAfter === row.canvasPixelsBefore,
      { beforeSha256: SHA(Buffer.from(row.canvasPixelsBefore.split(',')[1], 'base64')),
        afterSha256: SHA(Buffer.from(row.canvasPixelsAfter.split(',')[1], 'base64')) });

    const traceEnd = await page.evaluate(() => window.__n02KeyboardFocusTrace || []);
    row.keys = traceEnd.filter(event =>
      event.type === 'keydown' && ['Tab', 'Enter', 'Escape'].includes(event.key));
    check(row, 'trusted Tab / Enter / Escape sequence is fully retained in the evidence trace',
      row.keys.some(event => event.key === 'Tab' && event.trusted) &&
      row.keys.some(event => event.key === 'Enter' && event.trusted &&
        event.activeTestId === GROUP_TESTID) &&
      row.keys.some(event => event.key === 'Escape' && event.trusted &&
        event.targetTestId === 'direct-scalar-value-excitedLevelN'),
      row.keys);
    row.status = row.checks.every(item => item.pass) ? 'SCOPED_PASS' : 'HOLD';
  } catch (error) {
    row.status = 'HOLD';
    row.error = String(error?.stack || error);
    if (page) await capture(page, host, 'hold', row).catch(() => {});
  } finally {
    if (page) await page.close().catch(() => {});
  }
}

async function main() {
  assert.match(SOURCE, /^[0-9a-f]{40}$/i, 'source commit must be an exact Git SHA');
  report.pins = PINS.map(([file, expected]) => ({ path: file, expected, actual: blobSha(file) }));
  for (const pin of report.pins) assert.equal(pin.actual, pin.expected,
    'Integrated candidate source pin changed: ' + pin.path);

  const direct = readSource('apps/web/src/components/DirectScalarControls.tsx');
  const plugin = readSource('simulations/modern-rutherford-bohr/plugin.ts');
  const presets = readSource('simulations/modern-rutherford-bohr/presets.ts');
  report.sourceGuards = {
    escapeClosesAndReturnsFocus: direct.includes(
      "if(e.key==='Escape'){e.preventDefault();setExpanded(null);trigger.current?.focus();}"),
    nativeTriggerRetainsExpandedAndControls: direct.includes(
      'data-testid={\'direct-scalar-\'+group.id} aria-expanded={expanded===group.id} aria-controls={prefix+group.id}') &&
      direct.includes('setExpanded(expanded===group.id?null:group.id);'),
    safeBohrEmissionGroupContract: plugin.includes(
      "{id:'n02-bohr-emission',label:'发光原子',keys:['excitedLevelN','populationMode'],"),
    emissionGroupRequiresVisibleMainLayer: plugin.includes(
      "position:{x:-2.35,y:2.62},requiredLayer:'main'"),
    exactSafeEnsembleStock: presets.includes(
      "id: 'bohr-balmer-ensemble-vs-single'") && presets.includes(
      "excitedLevelN: 6") && presets.includes("populationMode: 'ensemble'")
  };
  for (const [name, passed] of Object.entries(report.sourceGuards))
    assert.ok(passed, 'source behavior/fixture contract changed: ' + name);

  const exportStdout = execFileSync(process.execPath, [
    path.join(ROOT, 'apps/singlefile-exporter/export.mjs'),
    '--model', MODEL, '--preset', PRESET, '--out', HTML
  ], { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 8 * 1024 * 1024 });
  const html = fs.readFileSync(HTML);
  report.standalone = {
    path: path.relative(ROOT, HTML), bytes: html.length, sha256: SHA(html),
    source: SOURCE, model: MODEL, preset: PRESET,
    status: 'BUILT_FROM_EXACT_CANDIDATE', stdout: exportStdout.trim().slice(-1000)
  };

  let browser = null, server = null, web = null, file = null;
  try {
    browser = await launchBrowser();
    server = await startDistServer();
    web = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN',
      serviceWorkers: 'block' });
    await web.route('**/*', route => {
      let url;
      try { url = new URL(route.request().url()); } catch { return route.continue(); }
      if ((url.protocol === 'http:' || url.protocol === 'https:') && url.origin !== server.origin) {
        report.externalRequests.push({ host: 'web', url: url.href });
        return route.abort();
      }
      return route.continue();
    });
    file = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1, locale: 'zh-CN',
      serviceWorkers: 'block', offline: true });
    await file.route('**/*', route => {
      let url;
      try { url = new URL(route.request().url()); } catch { return route.continue(); }
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        report.externalRequests.push({ host: 'file', url: url.href });
        return route.abort();
      }
      return route.continue();
    });
    await runHost('web', server.origin, null, { web, file });
    await runHost('file', server.origin, pathToFileURL(HTML).href, { web, file });
    if (report.externalRequests.length) report.overall = 'HOLD_EXTERNAL_NETWORK';
    else if (report.pageErrors.length) report.overall = 'HOLD_BROWSER_ERRORS';
    else report.overall = report.hosts.length === 2 &&
      report.hosts.every(row => row.status === 'SCOPED_PASS')
      ? 'PASS_SCOPED_N02_BOHR_KEYBOARD_FOCUS_RECOVERY_BOTH_HOSTS'
      : 'HOLD_N02_BOHR_KEYBOARD_FOCUS_RECOVERY';
  } finally {
    if (file) await file.close().catch(() => {});
    if (web) await web.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    if (server?.server) await new Promise(resolve => server.server.close(resolve));
  }
}

try {
  main().catch(error => {
    report.overall = 'HOLD';
    report.fatal = String(error?.stack || error);
  }).finally(() => {
    report.completedAt = new Date().toISOString();
    const reportPath = path.join(OUT, 'report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(OUT, 'report.sha256'),
      SHA(fs.readFileSync(reportPath)) + '  report.json\n');
    process.stdout.write(JSON.stringify(report, null, 2) + '\n');
    if (report.overall !== 'PASS_SCOPED_N02_BOHR_KEYBOARD_FOCUS_RECOVERY_BOTH_HOSTS')
      process.exitCode = 1;
  });
} catch (error) {
  report.overall = 'HOLD';
  report.fatal = String(error?.stack || error);
}
