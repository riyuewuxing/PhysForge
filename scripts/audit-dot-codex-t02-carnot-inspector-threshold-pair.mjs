import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const SOURCE = process.env.GITHUB_SHA;
assert.match(SOURCE ?? '', /^[a-f0-9]{40}$/, 'exact public checkout SHA required');
const PRODUCT_SOURCE_COMMIT = '6617ee3c42a33b56699223b094175121b4d4ad46';
const MODEL = 'thermo-cycles-kinetic-md';
const PRESET = 'carnot-ideal-cycle';
const OWNER_ID = 'direct-scalar-carnot-cycle-scalars';
const EXPECTED = {
  mode: 'cycle-carnot', outerTime: 0, tHotK: 600, tColdK: 300,
  compressionRatioV2OverV1: 2.5, molesN: 1, cycleValid: 1
};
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
  'scripts/visual-audit.mjs': 'd16be8bfe52288d66dd30804c570b8ebee7d2c45'
};
const VIEWPORTS = [
  { id: 'compact-390x640', browser: { width: 390, height: 640, deviceScaleFactor: 1 }, expectedStage: null },
  { id: 'known-safe-stage-971x705', browser: { width: 1023, height: 767, deviceScaleFactor: 1 }, expectedStage: { width: 971, height: 705 } }
];
const OUT = path.resolve('artifacts/dot-codex-t02-carnot-threshold-pair');
const IDS = {
  canvas: 'simulation-canvas', panel: 'right-control-panel',
  readouts: 'f02-readouts', preset: 'preset-select',
  panelToggle: 'btn-tools-parameter-panel'
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const normalize = value => value == null ? null : value.normalize('NFC').replace(/\s+/g, ' ').trim();
const report = {
  schema: 'physforge.dot-codex.t02.carnot-inspector-threshold-pair.v1',
  status: 'CAPTURE_PENDING_NO_ACCEPTANCE_COUNT',
  sourceCommit: SOURCE,
  productSourceCommit: PRODUCT_SOURCE_COMMIT,
  model: MODEL,
  preset: PRESET,
  expectedStock: EXPECTED,
  scope: 'Paired Web inspector dismissed/open/dismissed geometry, model-local owner visibility, native Tab reach, topmost hit and canvas paint at one compact viewport and the nearest documented safe compact reference. No pointer clicks, edits, Apply, reset, play, step, time advance, alternate preset, UI repair, Chat branch build, or acceptance count.',
  referenceBasis: 'The exact direct-source Carnot lane is enabled only for a 971x705 stage canvas, documented in the pinned plugin. Current stage layout measures 342x552 at browser 390x640; the matching reference browser viewport is 1023x767. Chat UI branch mobile CSS changes at max-width:760px.',
  chatUiReadOnly: {
    branch: 'cloud/v4-ui-reference-chat',
    head: '2f9830cf0fa6963386cfe1b9930fcfc652461d93',
    blobs: {
      'apps/web/src/App.tsx': '474fb402dd40d8d87cb23c1f59dbfb0173e62480',
      'apps/web/src/components/SimulationStage.tsx': '81d04dd50986d2232ccc046a8d580f902300f497',
      'apps/web/src/components/RightControlPanel.tsx': 'efac3d0d7d139e90e03513148dd24e8ec9439a62',
      'apps/web/src/index.css': 'ed0918ba43bf08cd9e50144509c4211e04fb7e20'
    },
    note: 'Read-only inspection only. Chat Stage keeps thermalView but lacks DirectScalarControls, thermalDirectViewport and thermalDirectTargets.'
  },
  sourcePins: [],
  viewportResults: [],
  externalRequests: [],
  browserErrors: [],
  pointerActions: 0,
  actualClickActions: 0,
  interpretation: 'Direct-source diagnostic only; it does not test a combined Chat UI build, repair shared layout, pass a formal gate, or increment acceptance counts.'
};

function pinSources() {
  for (const [file, expected] of Object.entries(PINS)) {
    const actual = execFileSync('git', ['rev-parse', 'HEAD:' + file], { encoding: 'utf8' }).trim();
    assert.equal(actual, expected, 'unreviewed exact product source: ' + file);
    report.sourcePins.push({ file, blob: actual });
  }
  assert.equal(execFileSync('git', ['rev-parse', PRODUCT_SOURCE_COMMIT], { encoding: 'utf8' }).trim(), PRODUCT_SOURCE_COMMIT);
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
      ariaExpanded: e?.getAttribute?.('aria-expanded') ?? null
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

async function staticState(page) {
  return page.evaluate(({ ids, expected, model, preset }) => {
    const byTest = id => document.querySelector('[data-testid="' + id + '"]');
    const canvas = byTest(ids.canvas), select = byTest(ids.preset), readouts = byTest(ids.readouts);
    const rendered = JSON.parse(canvas?.getAttribute('data-thermal-rendered') || 'null');
    const selected = {};
    for (const key of Object.keys(expected)) selected[key] = rendered?.[key] ?? null;
    const text = readouts ? readouts.innerText.normalize('NFC').replace(/\s+/g, ' ').trim() : null;
    const png = canvas ? canvas.toDataURL('image/png').split(',')[1] : '';
    return {
      modelId: byTest('app-shell')?.dataset.modelId ?? null,
      selectedPreset: select?.value || new URLSearchParams(location.search).get('preset') || null,
      presetSelectionSource: select?.value ? 'preset-select' : 'url-query-plus-rendered-state',
      expectedPreset: preset,
      selected,
      readoutsText: text,
      renderedReadoutsSha256: text === null ? null : null,
      canvasPngSha256: png,
      time: rendered?.outerTime ?? null
    };
  }, { ids: IDS, expected: EXPECTED, model: MODEL, preset: PRESET }).then(value => {
    if (value.canvasPngSha256) value.canvasPngSha256 = sha(Buffer.from(value.canvasPngSha256, 'base64'));
    if (value.readoutsText !== null) value.renderedReadoutsSha256 = sha(Buffer.from(value.readoutsText));
    return value;
  });
}

function assertStock(state, label) {
  assert.equal(state.modelId, MODEL, label + ': model changed');
  assert.equal(state.selectedPreset, PRESET, label + ': preset changed');
  assert.equal(state.time, 0, label + ': t=0 changed');
  for (const [key, value] of Object.entries(EXPECTED)) assert.equal(state.selected[key], value, label + ': ' + key + ' changed');
}

function assertUnchanged(before, after, label) {
  assertStock(after, label);
  assert.deepEqual(after.selected, before.selected, label + ': selected stock values changed');
  if (before.readoutsText !== null && after.readoutsText !== null) {
    assert.equal(after.readoutsText, before.readoutsText, label + ': physical readouts changed');
    assert.equal(after.renderedReadoutsSha256, before.renderedReadoutsSha256, label + ': physical readout digest changed');
  }
}

async function layoutState(page) {
  return page.evaluate(({ ids, ownerId }) => {
    const byTest = id => id ? document.querySelector('[data-testid="' + id + '"]') : null;
    const rect = el => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    };
    const visible = el => {
      if (!el) return false;
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0 || r.width <= 0 || r.height <= 0) return false;
      for (let n = el; n && n !== document.body; n = n.parentElement) if (n.hidden) return false;
      return true;
    };
    const hit = el => {
      const r = el?.getBoundingClientRect();
      if (!r || r.width <= 0 || r.height <= 0) return null;
      const x = r.x + r.width / 2, y = r.y + r.height / 2;
      const top = x >= 0 && x < innerWidth && y >= 0 && y < innerHeight ? document.elementFromPoint(x, y) : null;
      return {
        x, y, inViewport: !!top,
        targetIsOwner: !!top && (top === el || el.contains(top)),
        topTag: top?.tagName ?? null,
        topTestId: top?.closest?.('[data-testid]')?.getAttribute('data-testid') ?? null,
        topId: top?.id ?? null
      };
    };
    const app = byTest('app-shell'), canvas = byTest(ids.canvas), panel = byTest(ids.panel);
    const owner = byTest(ownerId), group = owner?.closest('[data-scalar-group]') ?? null;
    const directRoot = owner?.closest('[aria-label="模型局部参数"]') ?? null;
    const cr = rect(canvas), pr = rect(panel), or = rect(owner);
    const ix = cr && pr ? Math.max(0, Math.min(cr.right, pr.right) - Math.max(cr.left, pr.left)) : 0;
    const iy = cr && pr ? Math.max(0, Math.min(cr.bottom, pr.bottom) - Math.max(cr.top, pr.top)) : 0;
    let paintUnderPanel = { available: false, reason: 'no visible panel/canvas overlap', sampleCount: 0, brightSamples: 0, thresholdMaxRgb: 27 };
    if (canvas && panel && visible(panel) && cr && pr && ix > 0 && iy > 0) {
      const ctx = canvas.getContext?.('2d');
      if (!ctx) paintUnderPanel = { available: false, reason: '2D context unavailable', sampleCount: 0, brightSamples: 0, thresholdMaxRgb: 27 };
      else {
        try {
          const sx = Math.max(0, Math.floor((Math.max(cr.left, pr.left) - cr.left) * canvas.width / cr.width));
          const sy = Math.max(0, Math.floor((Math.max(cr.top, pr.top) - cr.top) * canvas.height / cr.height));
          const sw = Math.max(1, Math.min(canvas.width - sx, Math.ceil(ix * canvas.width / cr.width)));
          const sh = Math.max(1, Math.min(canvas.height - sy, Math.ceil(iy * canvas.height / cr.height)));
          const data = ctx.getImageData(sx, sy, sw, sh).data;
          const stride = Math.max(1, Math.floor(Math.sqrt((sw * sh) / 5000)));
          let sampleCount = 0, brightSamples = 0;
          for (let y = 0; y < sh; y += stride) for (let x = 0; x < sw; x += stride) {
            const n = (y * sw + x) * 4;
            sampleCount += 1;
            if (Math.max(data[n], data[n + 1], data[n + 2]) > 27 && data[n + 3] > 0) brightSamples += 1;
          }
          paintUnderPanel = { available: true, sampleCount, brightSamples, stride, thresholdMaxRgb: 27, rawCanvasPixelBounds: { x: sx, y: sy, width: sw, height: sh } };
        } catch (error) {
          paintUnderPanel = { available: false, reason: String(error), sampleCount: 0, brightSamples: 0, thresholdMaxRgb: 27 };
        }
      }
    }
    const popupId = owner?.getAttribute('aria-controls');
    const popup = popupId ? document.getElementById(popupId) : null;
    const canvasData = canvas?.getAttribute('data-thermal-rendered') ?? null;
    return {
      viewport: { browserWidth: innerWidth, browserHeight: innerHeight, dpr: devicePixelRatio },
      appModelId: app?.dataset.modelId ?? null,
      canvas: {
        present: !!canvas, connected: !!canvas?.isConnected, bounds: cr,
        thermalView: canvas?.dataset.thermalView ?? null,
        thermalDirectViewport: canvas?.dataset.thermalDirectViewport ?? null,
        thermalDirectTargets: canvas?.dataset.thermalDirectTargets ?? null,
        renderedSha256: canvasData ? null : null
      },
      panel: {
        present: !!panel, visible: visible(panel), bounds: pr,
        position: panel ? getComputedStyle(panel).position : null,
        zIndex: panel ? getComputedStyle(panel).zIndex : null,
        intersectsCanvas: ix > 0 && iy > 0,
        canvasIntersection: { width: ix, height: iy, areaCssPx2: ix * iy },
        availableStageRight: cr && pr ? pr.left - cr.left : null
      },
      directOwnerRootPresent: !!directRoot,
      owner: {
        present: !!owner, connected: !!owner?.isConnected, visible: visible(owner),
        groupHiddenAttribute: group?.hidden ?? null,
        bounds: or, ariaExpanded: owner?.getAttribute('aria-expanded') ?? null,
        zIndex: owner ? getComputedStyle(owner).zIndex : null,
        centerHit: hit(owner),
        panelIntersection: or && pr ? {
          width: Math.max(0, Math.min(or.right, pr.right) - Math.max(or.left, pr.left)),
          height: Math.max(0, Math.min(or.bottom, pr.bottom) - Math.max(or.top, pr.top))
        } : null,
        popup: popup ? { visible: visible(popup), bounds: rect(popup), centerHit: hit(popup) } : null
      },
      paintUnderPanel
    };
  }, { ids: IDS, ownerId: OWNER_ID });
}

async function saveScreenshot(page, row, phase) {
  const file = row.id + '-' + phase + '.png';
  const bytes = await page.screenshot({ path: path.join(OUT, file), animations: 'disabled' });
  const record = { file, bytes: bytes.length, sha256: sha(bytes), browserViewport: row.browserViewport };
  row.screenshots.push(record);
  return record;
}

async function toggleInspectorFromTools(page, targetVisible) {
  const toolsMenu = await tabTo(page, 'btn-tools-menu', 180);
  if (!toolsMenu.found) return { completed: false, reason: 'Tools menu not reachable by native Tab', toolsMenu };
  await page.keyboard.press('Enter');
  await page.waitForFunction(id => !!document.querySelector('[data-testid="' + id + '"]'), IDS.panelToggle);
  const toggleNav = await tabTo(page, IDS.panelToggle, 180);
  if (!toggleNav.found) return { completed: false, reason: 'Inspector toggle not reachable after opening Tools menu', toolsMenu, toggleNav };
  const toggle = page.getByTestId(IDS.panelToggle);
  const ariaExpandedBefore = await toggle.getAttribute('aria-expanded');
  await page.keyboard.press('Enter');
  await page.waitForFunction(({ id, visible }) => {
    const el = document.querySelector('[data-testid="' + id + '"]');
    const currentlyVisible = !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0;
    return currentlyVisible === visible;
  }, { id: IDS.panel, visible: targetVisible });
  await settle(page);
  return {
    completed: true, targetVisible, toolsMenu, toggleNav, ariaExpandedBefore,
    focusAfterToggle: await activeFocus(page),
    panelVisibleAfterToggle: await page.getByTestId(IDS.panel).isVisible().catch(() => false)
  };
}

async function runViewport(browser, origin, viewport) {
  const row = {
    id: viewport.id,
    browserViewport: viewport.browser,
    expectedStageViewport: viewport.expectedStage,
    outcome: 'CAPTURE_PENDING',
    screenshots: [],
    keyboard: { panelToggleOpen: null, panelToggleDismiss: null, closedOwnerTab: null, openOwnerTab: null, editor: null },
    falseClick: { attempted: false, pointerActions: 0, basis: 'Recorded real elementFromPoint center targets; no click was issued.' },
    errors: [],
    externalRequests: []
  };
  const context = await browser.newContext({
    viewport: { width: viewport.browser.width, height: viewport.browser.height },
    deviceScaleFactor: viewport.browser.deviceScaleFactor,
    locale: 'zh-CN',
    serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => { row.errors.push(error.message); report.browserErrors.push(viewport.id + ': ' + error.message); });
  page.on('request', request => {
    if (/^https?:/i.test(request.url()) && !request.url().startsWith(origin + '/')) {
      row.externalRequests.push(request.url());
      report.externalRequests.push(viewport.id + ': ' + request.url());
    }
  });
  await page.route('**/*', route => {
    const url = route.request().url();
    return /^https?:/i.test(url) && !url.startsWith(origin + '/') ? route.abort() : route.continue();
  });

  try {
    await page.goto(origin + '/PhysForge/?model=' + MODEL + '&preset=' + PRESET, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(({ model, preset }) => {
      const app = document.querySelector('[data-testid="app-shell"]');
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      const select = document.querySelector('[data-testid="preset-select"]');
      const state = JSON.parse(canvas?.getAttribute('data-thermal-rendered') || 'null');
      const requestedPreset = new URLSearchParams(location.search).get('preset');
      return app?.dataset.modelId === model && (select?.value === preset || requestedPreset === preset) && state?.mode === 'cycle-carnot' && state.outerTime === 0;
    }, { model: MODEL, preset: PRESET });
    await page.evaluate(() => document.fonts?.ready.then(() => true));
    await settle(page);
    await page.evaluate(() => {
      window.__t02ThresholdInitial = {
        canvas: document.querySelector('[data-testid="simulation-canvas"]'),
        owner: document.querySelector('[data-testid="direct-scalar-carnot-cycle-scalars"]')
      };
    });

    const initialPanelVisible = await page.getByTestId(IDS.panel).isVisible().catch(() => false);
    row.initialPanelVisible = initialPanelVisible;
    if (initialPanelVisible) {
      row.keyboard.initialPanelDismiss = await toggleInspectorFromTools(page, false);
      assert.ok(row.keyboard.initialPanelDismiss.completed, viewport.id + ': keyboard could not dismiss initially open inspector via Tools menu');
    }
    row.initial = await staticState(page);
    assertStock(row.initial, viewport.id + ' initial dismissed');
    row.initialLayout = await layoutState(page);
    if (viewport.expectedStage) {
      const measured = JSON.parse(row.initialLayout.canvas.thermalDirectViewport || 'null');
      row.measuredStageViewport = measured ? { width: measured.width, height: measured.height } : null;
      assert.equal(row.measuredStageViewport?.width, viewport.expectedStage.width, viewport.id + ': reference stage width mismatch');
      assert.equal(row.measuredStageViewport?.height, viewport.expectedStage.height, viewport.id + ': reference stage height mismatch');
    } else {
      try {
        const measured = JSON.parse(row.initialLayout.canvas.thermalDirectViewport || 'null');
        row.measuredStageViewport = measured ? { width: measured.width, height: measured.height } : null;
      } catch { row.measuredStageViewport = null; }
    }
    await saveScreenshot(page, row, 'initial');
    row.keyboard.closedOwnerTab = await tabTo(page, OWNER_ID);
    row.closedFocusedState = await layoutState(page);
    row.closedStateAfterTab = await staticState(page);
    assertStock(row.closedStateAfterTab, viewport.id + ' closed Tab');
    await saveScreenshot(page, row, 'inspector-dismissed');

    row.keyboard.panelToggleOpen = await toggleInspectorFromTools(page, true);
    assert.ok(row.keyboard.panelToggleOpen.completed, viewport.id + ': keyboard could not open inspector via Tools menu');
    await page.waitForTimeout(100);
    await settle(page);
    row.openLayout = await layoutState(page);
    row.openState = await staticState(page);
    assertUnchanged(row.initial, row.openState, viewport.id + ' inspector open');
    await saveScreenshot(page, row, 'inspector-open');

    row.keyboard.openOwnerTab = await tabTo(page, OWNER_ID);
    row.openOwnerFocusedLayout = await layoutState(page);
    if (row.keyboard.openOwnerTab.found && row.openOwnerFocusedLayout.owner.visible) {
      const focusBeforeActivation = await activeFocus(page);
      await page.keyboard.press('Space');
      await page.waitForTimeout(100);
      const owner = page.getByTestId(OWNER_ID);
      let expanded = await owner.getAttribute('aria-expanded');
      let activationKey = 'Space';
      if (expanded !== 'true') {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(100);
        expanded = await owner.getAttribute('aria-expanded');
        activationKey = 'Enter';
      }
      const field = page.getByTestId('direct-scalar-value-compressionRatioV2OverV1');
      const fieldCount = await field.count();
      const editor = { focusBeforeActivation, activationKey, expanded, fieldPresent: fieldCount > 0, fieldValueBefore: fieldCount ? await field.first().inputValue() : null, fieldTab: null, escapeDismissed: false, focusRestoredToOwner: false };
      if (expanded === 'true' && fieldCount > 0) {
        editor.fieldTab = await tabTo(page, 'direct-scalar-value-compressionRatioV2OverV1', 30);
        if (editor.fieldTab.found) {
          await page.keyboard.press('Escape');
          await page.waitForTimeout(100);
          editor.escapeDismissed = (await owner.getAttribute('aria-expanded')) === 'false';
          editor.focusAfterEscape = await activeFocus(page);
          editor.focusRestoredToOwner = editor.focusAfterEscape.testId === OWNER_ID;
          editor.fieldValueAfter = await field.first().inputValue().catch(() => null);
          if (editor.fieldValueBefore !== null) assert.equal(editor.fieldValueAfter, editor.fieldValueBefore, viewport.id + ': Escape changed direct field value');
        }
      }
      row.keyboard.editor = editor;
      row.afterOwnerEscapeLayout = await layoutState(page);
      row.afterOwnerEscapeState = await staticState(page);
      assertUnchanged(row.initial, row.afterOwnerEscapeState, viewport.id + ' owner Escape');
      assertUnchanged(row.openState, row.afterOwnerEscapeState, viewport.id + ' owner Escape readouts');
    }

    row.keyboard.panelToggleDismiss = await toggleInspectorFromTools(page, false);
    assert.ok(row.keyboard.panelToggleDismiss.completed, viewport.id + ': keyboard could not dismiss inspector via Tools menu');
    await page.waitForTimeout(100);
    await settle(page);
    row.dismissedLayout = await layoutState(page);
    row.dismissedState = await staticState(page);
    assertUnchanged(row.initial, row.dismissedState, viewport.id + ' inspector dismissed');
    await saveScreenshot(page, row, 'inspector-dismissed-final');

    row.nodeContinuity = {
      canvasStable: await page.evaluate(() => window.__t02ThresholdInitial?.canvas === document.querySelector('[data-testid="simulation-canvas"]')),
      ownerStable: await page.evaluate(() => window.__t02ThresholdInitial?.owner === document.querySelector('[data-testid="direct-scalar-carnot-cycle-scalars"]')),
      appModelStayedT02: [row.initialLayout.appModelId, row.openLayout.appModelId, row.dismissedLayout.appModelId].every(value => value === MODEL)
    };
    row.causeClassification = layout => {
      if (!layout.owner.present) return 'OWNER_NODE_ABSENT';
      if (!layout.owner.visible) return 'MODEL_OR_LAYER_HID_OWNER';
      if (!layout.owner.centerHit?.targetIsOwner) return 'VISIBLE_OWNER_INTERCEPTED_BY_OVERLAY';
      return 'VISIBLE_OWNER_TOPMOST';
    };
    row.classification = {
      dismissed: row.causeClassification(row.dismissedLayout),
      inspectorOpen: row.causeClassification(row.openLayout),
      closedOwnerTabFound: row.keyboard.closedOwnerTab.found,
      openOwnerTabFound: row.keyboard.openOwnerTab.found,
      canvasNodeStable: row.nodeContinuity.canvasStable,
      ownerNodeStable: row.nodeContinuity.ownerStable
    };
    row.outcome = 'THRESHOLD_PAIR_CAPTURED_NO_ACCEPTANCE_COUNT';
  } catch (error) {
    row.outcome = 'HOLD_CAPTURE_EXCEPTION_NO_ACCEPTANCE_COUNT';
    row.error = String(error.stack || error);
    row.pageDiagnostics = await page.evaluate(() => {
      const ids = ['app-shell', 'simulation-canvas', 'preset-select', 'btn-tools-menu', 'btn-tools-parameter-panel', 'right-control-panel'];
      const landmark = id => {
        const el = document.querySelector('[data-testid="' + id + '"]');
        if (!el) return { present: false };
        const r = el.getBoundingClientRect(), s = getComputedStyle(el);
        return { present: true, tag: el.tagName, visible: s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0, bounds: { x: r.x, y: r.y, width: r.width, height: r.height }, ariaExpanded: el.getAttribute('aria-expanded'), value: el.value ?? null };
      };
      return { url: location.href, readyState: document.readyState, title: document.title, bodyText: document.body?.innerText?.slice(0, 600) ?? null, landmarks: Object.fromEntries(ids.map(id => [id, landmark(id)])), focused: document.activeElement?.outerHTML?.slice(0, 300) ?? null };
    }).catch(diagnosticError => ({ error: String(diagnosticError) }));
    if (!row.screenshots.length) await saveScreenshot(page, row, 'capture-error').catch(() => {});
    console.error('T02_CARNOT_VIEWPORT_CAPTURE_ERROR ' + JSON.stringify({ id: viewport.id, error: row.error, pageDiagnostics: row.pageDiagnostics }));
  } finally {
    await context.close().catch(() => {});
    report.viewportResults.push(row);
    writeReport();
  }
  return row;
}

function writeReport() {
  fs.mkdirSync(OUT, { recursive: true });
  const body = JSON.stringify(report, null, 2) + '\n';
  fs.writeFileSync(path.join(OUT, 'report.json'), body);
  fs.writeFileSync(path.join(OUT, 'report.sha256'), sha(Buffer.from(body)) + '  report.json\n');
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  pinSources();
  const { server, origin } = await startDistServer();
  const browser = await launchBrowser();
  try {
    for (const viewport of VIEWPORTS) await runViewport(browser, origin, viewport);
    const failed = report.viewportResults.some(row => row.outcome !== 'THRESHOLD_PAIR_CAPTURED_NO_ACCEPTANCE_COUNT');
    report.status = failed ? 'HOLD_CAPTURE_EXCEPTION_NO_ACCEPTANCE_COUNT' : 'THRESHOLD_PAIR_CAPTURED_NO_ACCEPTANCE_COUNT';
    writeReport();
    console.log('T02_CARNOT_THRESHOLD_PAIR ' + JSON.stringify({
      status: report.status,
      sourceCommit: SOURCE,
      reportSha256: fs.readFileSync(path.join(OUT, 'report.sha256'), 'utf8').trim().split(/\s+/)[0],
      results: report.viewportResults.map(row => ({
        id: row.id, outcome: row.outcome,
        error: row.error ?? null,
        measuredStageViewport: row.measuredStageViewport ?? null,
        initialPanelVisible: row.initialPanelVisible ?? null,
        classification: row.classification ?? null,
        nodeContinuity: row.nodeContinuity ?? null,
        keyboard: row.keyboard,
        layouts: {
          initial: row.initialLayout ?? null,
          dismissed: row.dismissedLayout ?? null,
          open: row.openLayout ?? null,
          dismissedFinal: row.dismissedLayout ?? null
        },
        states: {
          initial: row.initial ? { selected: row.initial.selected, readoutsText: row.initial.readoutsText, readoutsSha256: row.initial.renderedReadoutsSha256, time: row.initial.time } : null,
          open: row.openState ? { selected: row.openState.selected, readoutsText: row.openState.readoutsText, readoutsSha256: row.openState.renderedReadoutsSha256, time: row.openState.time } : null,
          dismissed: row.dismissedState ? { selected: row.dismissedState.selected, readoutsText: row.dismissedState.readoutsText, readoutsSha256: row.dismissedState.renderedReadoutsSha256, time: row.dismissedState.time } : null,
          afterOwnerEscape: row.afterOwnerEscapeState ? { selected: row.afterOwnerEscapeState.selected, readoutsText: row.afterOwnerEscapeState.readoutsText, readoutsSha256: row.afterOwnerEscapeState.renderedReadoutsSha256, time: row.afterOwnerEscapeState.time } : null
        },
        screenshots: row.screenshots
      })),
      externalRequestAttempts: report.externalRequests
    }));
    if (failed) process.exitCode = 1;
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

main().catch(error => {
  report.status = 'HOLD_SETUP_FAILED_NO_ACCEPTANCE_COUNT';
  report.error = String(error.stack || error);
  writeReport();
  console.error('T02_CARNOT_THRESHOLD_PAIR_SETUP_ERROR ' + (error?.stack || error));
  process.exitCode = 1;
});
