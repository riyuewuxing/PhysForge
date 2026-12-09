import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const SOURCE = process.env.GITHUB_SHA;
assert.match(SOURCE ?? '', /^[a-f0-9]{40}$/, 'exact public checkout SHA required');
const PRODUCT_SOURCE_COMMIT = '6617ee3c42a33b56699223b094175121b4d4ad46';
const MODEL = 'thermo-cycles-kinetic-md';
const PRESET = 'carnot-ideal-cycle';
const VIEWPORT = { width: 390, height: 640, deviceScaleFactor: 1 };
const OUT = path.resolve('artifacts/dot-codex-t02-carnot-compact-keyboard-dual');
const FILE_HTML = process.env.PF_T02_OFFLINE_HTML;
assert.ok(FILE_HTML && fs.existsSync(FILE_HTML), 'exact offline fixture required');

const PINS = {
  'simulations/thermo-cycles-kinetic-md/plugin.ts': '45b7e7f18fde4bdc03a0ad2ee06eaa6369791d4f',
  'simulations/thermo-cycles-kinetic-md/presets.ts': '26f5992a91e2abe583b332399dad478ff8905d57',
  'simulations/thermo-cycles-kinetic-md/engine.ts': '68edea7db30692a3ba3a703141043ddb2ce42839',
  'simulations/thermo-cycles-kinetic-md/sceneGeometry.ts': '8a1467deab1570ea9da1d42c1ddea3d2cac53d2c',
  'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
  'apps/web/src/store/useClassroomStore.ts': '4fd6cc3af64a23ca680c89a3ae60fd7134877d4b',
  'apps/web/src/components/SimulationStage.tsx': '93f8643189ac67289b023a465b6768d25eb6dd9b',
  'apps/web/src/components/DirectScalarControls.tsx': 'd945bda06657007561fe8df7c890d5403dbf86a3',
  'apps/web/src/components/RightControlPanel.tsx': 'c5e93d85ab46b2ac8a8898e209e775639122d23e',
  'apps/web/src/index.css': 'a50d601152c5f906aef2a2725f907eb4f9eb9ac1',
  'apps/singlefile-exporter/src/SingleFileApp.tsx': '3aad5d21327169aa22163fa3553b8f52c4a504d3',
  'apps/singlefile-exporter/export.mjs': '0e8099e5bec793ccf75c72a2d57f983a6eec17bc',
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};

const IDS = {
  web: {
    canvas: 'simulation-canvas', panel: 'right-control-panel',
    readouts: 'f02-readouts', status: 'f02-status', preset: 'preset-select',
    clock: null, panelToggle: 'btn-tools-parameter-panel', toolsToggle: 'btn-tools-menu'
  },
  file: {
    canvas: 'sf-canvas', panel: 'sf-parameter-panel',
    readouts: 'sf-f02-readouts', status: 'sf-f02-status', preset: 'sf-f02-presets',
    clock: 'sf-summary-clock', panelToggle: 'sf-toggle-parameters', toolsToggle: null
  }
};
const OWNER_ID = 'direct-scalar-carnot-cycle-scalars';
const EXPECTED = {
  mode: 'cycle-carnot', outerTime: 0, tHotK: 600, tColdK: 300,
  compressionRatioV2OverV1: 2.5, molesN: 1, cycleValid: 1
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashJson = value => sha(Buffer.from(JSON.stringify(value)));
const canonicalText = value => value == null ? null : value.normalize('NFC').replace(/\s+/g, ' ').trim();
const report = {
  schema: 'physforge.dot-codex.t02.carnot-compact-keyboard-dual.v1',
  status: 'CAPTURE_PENDING',
  sourceCommit: SOURCE,
  productSourceCommit: PRODUCT_SOURCE_COMMIT,
  model: MODEL,
  preset: PRESET,
  viewport: VIEWPORT,
  scope: 'One already-approved valid classical Carnot stock only. Keyboard-only panel and model-native scalar-owner reach, disclosure, Tab to an untouched native field, Escape dismissal, focus recovery, exact static readout retention, compact canvas/inspector intersection and original Web/file screenshots at 390x640 CSS px, DPR1. No value editing, Apply, reset, play, step, time advance, alternate preset, balance recalculation, UI repair or acceptance count.',
  priorCoverage: [
    'R667: Web Carnot keyboard/native fields and Escape at 1024x768; no short viewport or file host.',
    'R384: Web and disconnected file Carnot physical/readout evidence at 1440x900; no keyboard-open/Escape comparison.',
    'R681/R690: Web local editor popup evidence at 1024x768; no 390x640 Web/file pair.'
  ],
  sourcePins: [],
  interactionChannels: { browserPointerActions: 0, actions: [] },
  hosts: [],
  externalRequests: [],
  browserErrors: [],
  interpretation: 'This is a direct-source Web/file differential witness, not a combined Web UI build, a shared-layout pass, or whole-model/formal acceptance.'
};

function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, `unreviewed exact product source: ${file}`);
    report.sourcePins.push({ file, blob: actual });
  }
  const base = execFileSync('git', ['rev-parse', PRODUCT_SOURCE_COMMIT], { encoding: 'utf8' }).trim();
  assert.equal(base, PRODUCT_SOURCE_COMMIT, 'current direct-source checkpoint is missing');
}

async function settle(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function activeFocus(page) {
  return page.evaluate(() => {
    const e = document.activeElement;
    return {
      tag: e?.tagName ?? null,
      id: e?.id ?? null,
      testId: e?.getAttribute?.('data-testid') ?? e?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? null,
      type: e?.getAttribute?.('type') ?? null,
      ariaLabel: e?.getAttribute?.('aria-label') ?? null
    };
  });
}

async function tabTo(page, testId, maxTabs = 120) {
  const trail = [];
  for (let i = 0; i < maxTabs; i += 1) {
    await page.keyboard.press('Tab');
    const focus = await activeFocus(page);
    trail.push(focus.testId ?? focus.id ?? focus.tag);
    if (focus.testId === testId) return { found: true, steps: i + 1, trail, focus };
  }
  return { found: false, steps: maxTabs, trail, focus: await activeFocus(page) };
}

async function panelAndOwnerState(page, host) {
  const ids = IDS[host];
  return page.evaluate(({ ids, ownerId }) => {
    const byTest = id => id ? document.querySelector(`[data-testid="${id}"]`) : null;
    const bounds = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, right: r.right, bottom: r.bottom };
    };
    const visible = el => {
      if (!el) return false;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0;
    };
    const centerHit = el => {
      const r = el?.getBoundingClientRect();
      if (!r || r.width <= 0 || r.height <= 0) return null;
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const hit = x >= 0 && x < innerWidth && y >= 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
      return {
        inViewport: !!hit,
        isOwnerTopmost: Boolean(hit && (hit === el || el.contains(hit))),
        topTag: hit?.tagName ?? null,
        topTestId: hit?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? null
      };
    };
    const canvas = byTest(ids.canvas), panel = byTest(ids.panel), readouts = byTest(ids.readouts);
    const owner = byTest(ownerId), status = byTest(ids.status);
    const popupId = owner?.getAttribute('aria-controls');
    const popup = popupId ? document.getElementById(popupId) : null;
    const rect = el => bounds(el);
    const canvasRect = rect(canvas), panelRect = rect(panel), readoutRect = rect(readouts), ownerRect = rect(owner);
    let ink = { available: false, reason: 'canvas or inspector missing', sampleCount: 0, brightSamples: 0, thresholdMaxRgb: 27 };
    if (canvas && panel && visible(panel) && canvasRect && panelRect) {
      const overlap = {
        x: Math.max(canvasRect.x, panelRect.x), y: Math.max(canvasRect.y, panelRect.y),
        right: Math.min(canvasRect.right, panelRect.right), bottom: Math.min(canvasRect.bottom, panelRect.bottom)
      };
      overlap.width = Math.max(0, overlap.right - overlap.x);
      overlap.height = Math.max(0, overlap.bottom - overlap.y);
      const ctx = canvas.getContext?.('2d');
      if (ctx && overlap.width > 0 && overlap.height > 0) {
        try {
          const sx = Math.max(0, Math.floor((overlap.x - canvasRect.x) * canvas.width / canvasRect.width));
          const sy = Math.max(0, Math.floor((overlap.y - canvasRect.y) * canvas.height / canvasRect.height));
          const sw = Math.max(1, Math.min(canvas.width - sx, Math.ceil(overlap.width * canvas.width / canvasRect.width)));
          const sh = Math.max(1, Math.min(canvas.height - sy, Math.ceil(overlap.height * canvas.height / canvasRect.height)));
          const data = ctx.getImageData(sx, sy, sw, sh).data;
          const stride = Math.max(1, Math.floor(Math.sqrt((sw * sh) / 5000)));
          let sampleCount = 0, brightSamples = 0;
          for (let y = 0; y < sh; y += stride) for (let x = 0; x < sw; x += stride) {
            const n = (y * sw + x) * 4;
            sampleCount += 1;
            if (Math.max(data[n], data[n + 1], data[n + 2]) > 27 && data[n + 3] > 0) brightSamples += 1;
          }
          ink = { available: true, sampleCount, brightSamples, stride, rawCanvasPixelBounds: { x: sx, y: sy, width: sw, height: sh }, thresholdMaxRgb: 27 };
        } catch (error) {
          ink = { available: false, reason: String(error), sampleCount: 0, brightSamples: 0, thresholdMaxRgb: 27 };
        }
      } else {
        ink = { available: false, reason: !ctx ? '2D context unavailable' : 'canvas/inspector do not intersect', sampleCount: 0, brightSamples: 0, thresholdMaxRgb: 27 };
      }
    }
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, scrollX, scrollY },
      canvas: { visible: visible(canvas), bounds: canvasRect },
      panel: { visible: visible(panel), bounds: panelRect, intersectsCanvas: !!panelRect && !!canvasRect && Math.max(0, Math.min(panelRect.right, canvasRect.right) - Math.max(panelRect.x, canvasRect.x)) * Math.max(0, Math.min(panelRect.bottom, canvasRect.bottom) - Math.max(panelRect.y, canvasRect.y)) > 0 },
      panelCanvasIntersection: canvasRect && panelRect ? {
        x: Math.max(canvasRect.x, panelRect.x), y: Math.max(canvasRect.y, panelRect.y),
        width: Math.max(0, Math.min(canvasRect.right, panelRect.right) - Math.max(canvasRect.x, panelRect.x)),
        height: Math.max(0, Math.min(canvasRect.bottom, panelRect.bottom) - Math.max(canvasRect.y, panelRect.y)),
        areaCssPx2: Math.max(0, Math.min(canvasRect.right, panelRect.right) - Math.max(canvasRect.x, panelRect.x)) * Math.max(0, Math.min(panelRect.bottom, canvasRect.bottom) - Math.max(canvasRect.y, panelRect.y))
      } : null,
      rawCanvasInkUnderPanel: ink,
      readouts: { visible: visible(readouts), bounds: readoutRect, text: readouts ? readouts.innerText.trim() : null, topCenterHit: centerHit(readouts), status: status ? status.innerText.trim() : null },
      owner: {
        visible: visible(owner), bounds: ownerRect,
        inViewport: !!ownerRect && ownerRect.x < innerWidth && ownerRect.y < innerHeight && ownerRect.right > 0 && ownerRect.bottom > 0,
        ariaExpanded: owner?.getAttribute('aria-expanded') ?? null,
        topCenterHit: centerHit(owner),
        popup: popup ? { visible: visible(popup), bounds: bounds(popup), topCenterHit: centerHit(popup), text: popup.innerText.trim() } : null,
        panelOwnerIntersection: panelRect && ownerRect ? {
          width: Math.max(0, Math.min(panelRect.right, ownerRect.right) - Math.max(panelRect.x, ownerRect.x)),
          height: Math.max(0, Math.min(panelRect.bottom, ownerRect.bottom) - Math.max(panelRect.y, ownerRect.y)),
          areaCssPx2: Math.max(0, Math.min(panelRect.right, ownerRect.right) - Math.max(panelRect.x, ownerRect.x)) * Math.max(0, Math.min(panelRect.bottom, ownerRect.bottom) - Math.max(panelRect.y, ownerRect.y))
        } : null
      }
    };
  }, { ids, ownerId: OWNER_ID });
}

async function readStaticState(page, host) {
  const ids = IDS[host];
  const canvas = page.getByTestId(ids.canvas);
  const readouts = page.getByTestId(ids.readouts);
  const preset = page.getByTestId(ids.preset);
  let data;
  if (host === 'web') {
    data = await canvas.evaluate(el => JSON.parse(el.getAttribute('data-thermal-rendered') || 'null'));
    assert.ok(data, 'Web source readback is absent');
    const selected = Object.fromEntries(Object.keys(EXPECTED).filter(k => Object.hasOwn(data, k)).map(k => [k, data[k]]));
    const presetValue = await preset.count() ? await preset.inputValue() : null;
    const readoutText = await readouts.count() ? canonicalText(await readouts.textContent()) : null;
    const canvasPng = Buffer.from((await canvas.evaluate(el => el.toDataURL('image/png'))).split(',')[1], 'base64');
    return {
      preset: presetValue, model: data.mode === 'cycle-carnot' ? MODEL : 'unexpected',
      selected, readoutText, readoutsSha256: readoutText === null ? null : sha(Buffer.from(readoutText)), canvasPngSha256: sha(canvasPng)
    };
  }
  data = await canvas.evaluate(el => JSON.parse(el.getAttribute('data-thermal-rendered') || 'null'));
  assert.ok(data, 'offline scene data-thermal-rendered readback is absent');
  const selected = Object.fromEntries(Object.keys(EXPECTED).filter(k => Object.hasOwn(data, k)).map(k => [k, data[k]]));
  const clock = page.getByTestId(ids.clock);
  const summaryTime = Number(await clock.getAttribute('data-sample-time'));
  const readoutText = canonicalText(await readouts.textContent());
  const status = canonicalText(await page.getByTestId(ids.status).textContent());
  const canvasPng = Buffer.from((await canvas.evaluate(el => el.toDataURL('image/png'))).split(',')[1], 'base64');
  return {
    preset: await preset.inputValue(), model: MODEL, selected,
    summaryTime, status, summaryClockText: canonicalText(await clock.textContent()),
    readoutText, readoutsSha256: sha(Buffer.from(readoutText)), canvasPngSha256: sha(canvasPng)
  };
}

async function tabToAnyPanelToggle(page, host) {
  const ids = IDS[host];
  const panel = page.getByTestId(ids.panel);
  const initialPanelVisible = await panel.isVisible().catch(() => false);
  const result = { initiallyVisible: initialPanelVisible, visibleAfter: initialPanelVisible, keyboard: [] };
  if (initialPanelVisible) return result;
  if (host === 'web') {
    const parameterButton = page.getByTestId(ids.panelToggle);
    if (!(await parameterButton.isVisible().catch(() => false))) {
      const menu = page.getByTestId(ids.toolsToggle);
      const menuVisible = await menu.isVisible().catch(() => false);
      result.toolsMenuPresent = await menu.count();
      if (menuVisible) {
        const nav = await tabTo(page, ids.toolsToggle);
        result.keyboard.push({ action: 'Tab to Web tools menu', ...nav });
        if (nav.found) {
          await page.keyboard.press('Enter');
          result.keyboard.push({ action: 'Enter Web tools menu' });
          await page.waitForTimeout(120);
        }
      }
    }
  }
  const toggle = page.getByTestId(ids.panelToggle);
  if (await toggle.isVisible().catch(() => false)) {
    const nav = await tabTo(page, ids.panelToggle);
    result.keyboard.push({ action: 'Tab to parameter panel toggle', ...nav });
    if (nav.found) {
      await page.keyboard.press('Enter');
      result.keyboard.push({ action: 'Enter parameter panel toggle' });
      await page.waitForTimeout(120);
    }
  }
  result.visibleAfter = await panel.isVisible().catch(() => false);
  return result;
}

async function capture(page, host, row, step) {
  await settle(page);
  const ids = IDS[host];
  const geometry = await panelAndOwnerState(page, host);
  const screenName = `${host}-${step}.png`;
  const screenBytes = await page.screenshot({ path: path.join(OUT, screenName), animations: 'disabled' });
  row.screenshots.push({ file: screenName, kind: 'original-viewport', bytes: screenBytes.length, sha256: sha(screenBytes), viewport: geometry.viewport });
  let canvasShot = null;
  try {
    const dataUrl = await page.getByTestId(ids.canvas).evaluate(el => el.toDataURL('image/png'));
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    const file = `${host}-${step}-raw-canvas.png`;
    fs.writeFileSync(path.join(OUT, file), bytes);
    canvasShot = { file, kind: 'raw-canvas', bytes: bytes.length, sha256: sha(bytes) };
    row.screenshots.push(canvasShot);
  } catch (error) {
    canvasShot = { kind: 'raw-canvas', available: false, error: String(error) };
  }
  return { geometry, canvasShot, focus: await activeFocus(page), state: await readStaticState(page, host) };
}

async function runHost(browser, origin, host) {
  const ids = IDS[host];
  const row = {
    host, origin: host === 'web' ? 'http' : 'file://',
    viewport: VIEWPORT, panel: null, stages: {}, screenshots: [],
    keyboard: { actions: [], panelOpened: false, ownerFocused: false, openedBySpace: false, firstFieldFocusedByTab: false, escapeDismissed: false, focusReturnedToOwner: false },
    errors: [], network: [], outcome: 'HOLD_NOT_YET_CAPTURED'
  };
  report.hosts.push(row);
  const context = await browser.newContext({
    viewport: { width: VIEWPORT.width, height: VIEWPORT.height },
    deviceScaleFactor: VIEWPORT.deviceScaleFactor,
    locale: 'zh-CN', serviceWorkers: 'block', offline: host === 'file'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => { row.errors.push(error.message); report.browserErrors.push(`${host}: ${error.message}`); });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && !request.url().startsWith(origin + '/')) {
      row.network.push(request.url()); report.externalRequests.push(`${host}: ${request.url()}`);
    }
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && !url.startsWith(origin + '/') ? route.abort() : route.continue();
  });
  try {
    const target = host === 'web'
      ? `${origin}/PhysForge/?model=${MODEL}&preset=${PRESET}`
      : pathToFileURL(FILE_HTML).href;
    await page.goto(target, { waitUntil: host === 'web' ? 'domcontentloaded' : 'load' });
    if (host === 'web') await page.waitForFunction(model => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === model, MODEL);
    await page.waitForFunction(({ canvasId, readoutId, host, presetId, preset }) => {
      const canvas = document.querySelector(`[data-testid="${canvasId}"]`);
      const readout = document.querySelector(`[data-testid="${readoutId}"]`);
      const selected = document.querySelector(`[data-testid="${presetId}"]`);
      if (!canvas) return false;
      if (host === 'web') {
        const state = JSON.parse(canvas.getAttribute('data-thermal-rendered') || 'null');
        return state?.mode === 'cycle-carnot' && state.outerTime === 0 &&
          Object.entries({ tHotK: 600, tColdK: 300, compressionRatioV2OverV1: 2.5, molesN: 1, cycleValid: 1 }).every(([key, value]) => state[key] === value) &&
          (!selected || selected.value === preset);
      }
      if (!readout || !selected || selected.value !== preset) return false;
      const clock = document.querySelector('[data-testid="sf-summary-clock"]');
      return Number(clock?.getAttribute('data-sample-time')) === 0;
    }, { canvasId: ids.canvas, readoutId: ids.readouts, host, presetId: ids.preset, preset: PRESET });
    await page.evaluate(() => document.fonts?.ready.then(() => true));
    await settle(page);
    row.initial = await readStaticState(page, host);
    if (host === 'web') {
      row.initialStockValid = Object.entries(EXPECTED).every(([key, value]) => row.initial.selected[key] === value);
    } else {
      row.initialStockValid = Object.entries(EXPECTED).every(([key, value]) => row.initial.selected[key] === value) &&
        row.initial.preset === PRESET && row.initial.summaryTime === 0 && row.initial.status.includes('静态解析路径');
    }
    row.stages.beforePanel = await capture(page, host, row, 'before-panel');
    row.panel = await tabToAnyPanelToggle(page, host);
    row.keyboard.panelOpened = row.panel.visibleAfter;
    row.stages.panelOpenOwnerClosed = await capture(page, host, row, 'panel-open-owner-closed');
    row.selectedPresetFromOpenPanel = row.stages.panelOpenOwnerClosed.state.preset;
    row.selectedPresetVerified = host !== 'web' || row.selectedPresetFromOpenPanel === PRESET;

    const owner = page.getByTestId(OWNER_ID);
    row.ownerPresent = (await owner.count()) === 1;
    if (row.ownerPresent) {
      row.stages.ownerBeforeOpening = await panelAndOwnerState(page, host);
      const ownerNav = await tabTo(page, OWNER_ID);
      row.keyboard.ownerTab = ownerNav;
      row.keyboard.actions.push({ action: 'Tab to scene-native owner', steps: ownerNav.steps, found: ownerNav.found, trail: ownerNav.trail });
      row.keyboard.ownerFocused = ownerNav.found;
      if (ownerNav.found) {
        await page.keyboard.press('Space');
        row.keyboard.actions.push({ action: 'Space opens scene-native owner' });
        await page.waitForTimeout(120);
        row.keyboard.openedBySpace = (await owner.getAttribute('aria-expanded')) === 'true';
      }
    }
    row.stages.ownerDuringOpening = await capture(page, host, row, 'owner-open');

    if (row.keyboard.openedBySpace) {
      const firstFieldTestId = await owner.evaluate(el => {
        const id = el.getAttribute('aria-controls');
        const popup = id ? document.getElementById(id) : null;
        return popup?.querySelector('input,select')?.getAttribute('data-testid') ?? null;
      });
      row.keyboard.firstFieldTestId = firstFieldTestId;
      if (firstFieldTestId) {
        row.keyboard.firstFieldValueBeforeEscape = await page.getByTestId(firstFieldTestId).inputValue();
        row.keyboard.firstFieldValueMatchesStock = row.keyboard.firstFieldValueBeforeEscape === String(EXPECTED.compressionRatioV2OverV1);
        const firstFieldNav = await tabTo(page, firstFieldTestId, 30);
        row.keyboard.firstFieldTab = firstFieldNav;
        row.keyboard.actions.push({ action: 'Tab to first native field', steps: firstFieldNav.steps, found: firstFieldNav.found, trail: firstFieldNav.trail });
        row.keyboard.firstFieldFocusedByTab = firstFieldNav.found;
      }
      await page.keyboard.press('Escape');
      row.keyboard.actions.push({ action: 'Escape dismisses editor' });
      await page.waitForTimeout(120);
      row.keyboard.escapeDismissed = (await owner.getAttribute('aria-expanded')) === 'false';
      row.keyboard.focusAfterEscape = await activeFocus(page);
      row.keyboard.focusReturnedToOwner = row.keyboard.focusAfterEscape.testId === OWNER_ID;
      if (firstFieldTestId) {
        row.keyboard.firstFieldPresentAfterEscape = (await page.getByTestId(firstFieldTestId).count()) > 0;
      row.keyboard.firstFieldValueAfterEscape = row.keyboard.firstFieldPresentAfterEscape
          ? await page.getByTestId(firstFieldTestId).inputValue()
          : null;
      }
    }
    row.stages.afterEscape = await capture(page, host, row, 'after-escape');
    row.final = row.stages.afterEscape.state;
    const imageHash = step => row.screenshots.find(item => item.file === `${host}-${step}.png`)?.sha256 ?? null;
    row.keyboard.ownerOpenScreenshotSha256 = imageHash('owner-open');
    row.keyboard.afterEscapeScreenshotSha256 = imageHash('after-escape');
    row.keyboard.escapeChangedViewportPixels = row.keyboard.escapeDismissed
      ? row.keyboard.ownerOpenScreenshotSha256 !== row.keyboard.afterEscapeScreenshotSha256
      : null;
    row.visualFindings = [];
    if (row.stages.ownerDuringOpening.geometry.owner.topCenterHit?.isOwnerTopmost === false) row.visualFindings.push('scene-native owner center is visually obscured by another topmost control while the inspector is open');
    if (row.stages.ownerDuringOpening.geometry.owner.popup?.visible && row.stages.ownerDuringOpening.geometry.owner.popup.topCenterHit?.isOwnerTopmost === false) row.visualFindings.push('expanded editor popup center is not topmost during keyboard opening');
    if (row.keyboard.escapeDismissed && !row.keyboard.escapeChangedViewportPixels) row.visualFindings.push('Escape changed expanded state and returned focus, but the original viewport screenshot hash was unchanged');
    if ((row.stages.panelOpenOwnerClosed.geometry.panelCanvasIntersection?.areaCssPx2 ?? 0) > 0) row.visualFindings.push('open inspector intersects the scene canvas at the compact viewport');
    const comparisonKeys = ['selected', 'summaryTime', 'status'];
    if (row.initial.readoutText !== null && row.final.readoutText !== null) comparisonKeys.push('readoutText');
    row.stateDifferences = Object.fromEntries(
      comparisonKeys.filter(key => !isDeepStrictEqual(row.initial?.[key], row.final?.[key]))
        .map(key => [key, { before: row.initial?.[key] ?? null, after: row.final?.[key] ?? null }])
    );
    row.stateUnchangedThroughKeyboard = Object.keys(row.stateDifferences).length === 0;
    row.panelStillOpenAfterEscape = row.stages.afterEscape.geometry.panel.visible === row.panel.visibleAfter;
    row.keyboardOnly = true;
    row.outcome = row.initialStockValid && row.selectedPresetVerified && row.panel.visibleAfter && row.ownerPresent && row.keyboard.ownerFocused &&
      row.keyboard.openedBySpace && row.keyboard.firstFieldFocusedByTab && row.keyboard.escapeDismissed &&
      row.keyboard.firstFieldValueMatchesStock && row.keyboard.focusReturnedToOwner && row.stateUnchangedThroughKeyboard && row.panelStillOpenAfterEscape && row.network.length === 0
      ? (row.visualFindings.length ? 'PASS_SCOPED_KEYBOARD_STATIC_READBACK_WITH_VISUAL_FINDINGS' : 'PASS_SCOPED_KEYBOARD_STATIC_READBACK')
      : 'HOLD_SCOPED_KEYBOARD_OR_VISUAL_FINDING';
  } catch (error) {
    row.outcome = 'HOLD_CAPTURE_EXCEPTION';
    row.error = String(error.stack || error);
    row.errors.push(error.message || String(error));
    try {
      if (!row.screenshots.some(item => item.file === `${host}-capture-exception.png`)) {
        const file = `${host}-capture-exception.png`;
        const bytes = await page.screenshot({ path: path.join(OUT, file), animations: 'disabled' });
        row.screenshots.push({ file, kind: 'original-viewport', bytes: bytes.length, sha256: sha(bytes), viewport: VIEWPORT });
      }
    } catch {}
  } finally {
    await context.close();
  }
  return row;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  pinSources();
  const { server, origin } = await startDistServer();
  const browser = await launchBrowser();
  try {
    const web = await runHost(browser, origin, 'web');
    const file = await runHost(browser, origin, 'file');
    report.interactionChannels.actions = report.hosts.flatMap(row => [
      ...(row.panel?.keyboard ?? []).map(action => ({ host: row.host, ...action })),
      ...(row.keyboard?.actions ?? []).map(action => ({ host: row.host, ...action }))
    ]);
    report.differential = {
      webOutcome: web.outcome,
      fileOutcome: file.outcome,
      webPanelCanvasIntersection: web.stages.panelOpenOwnerClosed?.geometry.panelCanvasIntersection ?? null,
      filePanelCanvasIntersection: file.stages.panelOpenOwnerClosed?.geometry.panelCanvasIntersection ?? null,
      webOwnerBeforePanel: web.stages.beforePanel?.geometry.owner ?? null,
      fileOwnerBeforePanel: file.stages.beforePanel?.geometry.owner ?? null,
      webEscapeChangedViewportPixels: web.keyboard.escapeChangedViewportPixels ?? null,
      fileEscapeChangedViewportPixels: file.keyboard.escapeChangedViewportPixels ?? null,
      webCanvasInkUnderPanel: web.stages.panelOpenOwnerClosed?.geometry.rawCanvasInkUnderPanel ?? null,
      fileCanvasInkUnderPanel: file.stages.panelOpenOwnerClosed?.geometry.rawCanvasInkUnderPanel ?? null,
      webOwnerCenterTopmost: web.stages.panelOpenOwnerClosed?.geometry.owner.topCenterHit ?? null,
      fileOwnerCenterTopmost: file.stages.panelOpenOwnerClosed?.geometry.owner.topCenterHit ?? null
    };
    const allHostsCaptured = report.hosts.every(row => row.screenshots.some(image => image.kind === 'original-viewport'));
    const anyHostException = report.hosts.some(row => row.outcome === 'HOLD_CAPTURE_EXCEPTION');
    report.status = !allHostsCaptured ? 'HOLD_CAPTURE_INCOMPLETE_NO_ACCEPTANCE_COUNT'
      : anyHostException ? 'HOLD_HOST_CAPTURE_EXCEPTION_NO_ACCEPTANCE_COUNT'
      : 'SCOPED_WEB_FILE_EVIDENCE_CAPTURED_NO_ACCEPTANCE_COUNT';
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(OUT, 'report.sha256'), sha(Buffer.from(JSON.stringify(report, null, 2) + '\n')) + '  report.json\n');
    console.log('T02_CARNOT_COMPACT_KEYBOARD_REPORT ' + JSON.stringify({
      status: report.status, source: SOURCE, hosts: report.hosts.map(row => ({host:row.host,outcome:row.outcome,
        keyboard:row.keyboard,stateUnchangedThroughKeyboard:row.stateUnchangedThroughKeyboard,
        selectedPresetFromOpenPanel:row.selectedPresetFromOpenPanel ?? null,
        externalRequestAttempts:row.network,
        visualFindings:row.visualFindings ?? [],stateDifferences:row.stateDifferences ?? null,error:row.error ?? null,
        panelCanvasIntersection:row.stages.panelOpenOwnerClosed?.geometry.panelCanvasIntersection,
        ownerBeforePanel:row.stages.beforePanel?.geometry?.owner ?? null,
        ownerBeforeOpening:row.stages.ownerBeforeOpening?.owner ?? null,
        ownerDuringOpening:row.stages.ownerDuringOpening?.geometry?.owner ?? null,
        ownerAfterEscape:row.stages.afterEscape?.geometry?.owner ?? null,
        rawCanvasInkUnderPanel:row.stages.panelOpenOwnerClosed?.geometry.rawCanvasInkUnderPanel,
        screenshots:row.screenshots.map(x=>({file:x.file,sha256:x.sha256}))}))
    }));
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  report.status = 'HOLD_CAPTURE_SETUP_FAILED';
  report.error = String(error.stack || error);
  try {
    fs.mkdirSync(OUT, { recursive: true });
    fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  } catch {}
  console.error('T02_CARNOT_COMPACT_KEYBOARD_SETUP_ERROR ' + (error?.stack || error));
  process.exitCode = 1;
});
