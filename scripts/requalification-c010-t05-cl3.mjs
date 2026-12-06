import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { launchBrowser, selectPreset, startDistServer } from './visual-audit.mjs';

const DIST = 'apps/web/dist';
const OUT = 'artifacts/requalification-luna-cloud-3-matrix';
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(path.join(DIST, 't02-build-provenance.json'), 'utf8'));
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  .flatMap((entry) => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(file) : entry.name === 't02-build-provenance.json'
      ? [] : [[path.relative(DIST, file).replace(/\\/g, '/'), hash(fs.readFileSync(file))]];
  });

assert.equal(build.source, source, 'browser audit is not using the checked-out product source');
assert.equal(build.distSha256, hash(JSON.stringify(walk(DIST))), 'browser audit dist differs from stamped build');
assert.equal(build.indexSha256, hash(fs.readFileSync(path.join(DIST, 'index.html'))), 'browser audit index differs from stamped build');
if (process.env.GITHUB_RUN_ID) assert.equal(build.run, process.env.GITHUB_RUN_ID, 'browser audit run does not match stamped build');
if (process.env.PHYSFORGE_PRODUCT_SHA) assert.equal(source, process.env.PHYSFORGE_PRODUCT_SHA);

const ALL_MODELS = [
  {
    code: 'M02', id: 'mech-dynamic-equilibrium', key: 'equilibrium',
    presets: ['dead-knot-triangle', 'active-pulley-symmetry', 'similar-triangle-support',
      'hemisphere-suspended-rope', 'hinged-rod-compression-tension', 'fixed-rod-support-moment']
  },
  {
    code: 'M03', id: 'mech-constrained-velocity', key: 'constrained',
    presets: ['boat-dock-winch', 'ladder-sliding-wall', 'wedge-vertical-rod', 'dual-rope-asymmetric']
  },
  {
    code: 'M07', id: 'mech-conical-turntable', key: 'turntable',
    presets: ['turntable-friction-flip', 'turntable-breakout', 'conical-pendulum-steady',
      'turntable-a-dominant', 'turntable-balanced', 'conical-pendulum-rest']
  }
];

const MODELS=ALL_MODELS.filter(m=>['M02','M07'].includes(m.code));
const VIEWPORTS = [
  { tag: '1024x571-dpr1-chalkboard', width: 1024, height: 571, dpr: 1, theme: 'chalkboard' },
  { tag: '1920x1080-dpr1-chalkboard', width: 1920, height: 1080, dpr: 1, theme: 'chalkboard' },
  { tag: '3840x2160-dpr1-chalkboard', width: 3840, height: 2160, dpr: 1, theme: 'chalkboard' },
  { tag: '390x844-dpr2-chalkboard', width: 390, height: 844, dpr: 2, theme: 'chalkboard' },
  { tag: '1920x1080-dpr1-projector', width: 1920, height: 1080, dpr: 1, theme: 'projector' }
];

fs.mkdirSync(OUT, { recursive: true });
const report = {
  status: 'CAPTURED_FOR_MANUAL_REVIEW',
  source,
  build,
  browser: null,
  viewportMatrix: VIEWPORTS,
  modeCoverage: { workbench: [], directSpeech: [], story: [] },
  cameraInvariance: [],
  screenshots: [],
  errors: [],
  externalRequests: [],
  note: 'Screenshots and assertions are evidence inputs. A person must still review the actual images before visual acceptance.'
};

const settle = (page) => page.evaluate(async () => {
  await document.fonts.ready;
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
});

const setTheme = async (page, theme) => {
  if (await page.locator('html').getAttribute('data-theme') === theme) return;
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-theme').click();
  await page.waitForFunction((target) => document.documentElement.dataset.theme === target, theme);
  if (await page.getByTestId('tools-menu').isVisible()) await page.getByTestId('btn-tools-menu').click();
  await settle(page);
};

const readState = async (page, key) => page.getByTestId('simulation-canvas').evaluate((canvas, name) => {
  const value = canvas.dataset[`${name}Rendered`];
  return value ? JSON.parse(value) : null;
}, key);

const readView = async (page, key) => page.getByTestId('simulation-canvas').evaluate((canvas, name) => {
  const value = canvas.dataset[`${name}Viewport`];
  return value ? JSON.parse(value) : null;
}, key);

const readInputs = (page) => page.evaluate(() => [...document.querySelectorAll('[data-testid^="param-slider-"]')]
  .map((input) => [input.dataset.testid, input.value]).sort(([a], [b]) => a.localeCompare(b)));

const inspectFormula = async (page, hostTestId) => page.evaluate((testId) => {
  const host = document.querySelector(`[data-testid="${testId}"]`);
  if (!host || !host.getClientRects().length) return { visible: false, rows: [] };
  const hostBox = host.getBoundingClientRect();
  const rows = [...host.querySelectorAll('.pf-katex-row, .pf-live-formula-markup')]
    .filter((row) => row.getClientRects().length)
    .map((row) => {
      const ink = row.querySelector('.katex-html');
      const range = document.createRange();
      if (ink) range.selectNodeContents(ink);
      const box = row.getBoundingClientRect();
      const rects = ink ? [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0) : [];
      return {
        text: ink?.textContent ?? row.textContent?.trim() ?? '',
        error: !!row.querySelector('.katex-error'),
        fontSize: parseFloat(getComputedStyle(row).fontSize),
        clientWidth: row.clientWidth,
        scrollWidth: row.scrollWidth,
        inkLeft: rects.length ? Math.min(...rects.map((rect) => rect.left)) : null,
        inkRight: rects.length ? Math.max(...rects.map((rect) => rect.right)) : null,
        inkTop: rects.length ? Math.min(...rects.map((rect) => rect.top)) : null,
        inkBottom: rects.length ? Math.max(...rects.map((rect) => rect.bottom)) : null,
        top: box.top,
        bottom: box.bottom
      };
    });
  return { visible: true, host: { left: hostBox.left, top: hostBox.top, right: hostBox.right, bottom: hostBox.bottom,
    clientWidth: host.clientWidth, scrollWidth: host.scrollWidth, clientHeight: host.clientHeight,
    scrollHeight: host.scrollHeight, scrollTop: host.scrollTop }, rows };
}, hostTestId);

const checkFormula = async (page, hostTestId, required) => {
  const result = await inspectFormula(page, hostTestId);
  if (!result.visible) {
    assert.equal(required, false, `${hostTestId} is missing`);
    return result;
  }
  assert.ok(result.rows.length > 0, `${hostTestId} rendered no readable formula rows`);
  for (const row of result.rows) {
    assert.ok(row.text && !row.error, `${hostTestId} contains an empty or failed formula row`);
    assert.ok(row.scrollWidth <= row.clientWidth + 1, `${hostTestId} formula clips horizontally: ${JSON.stringify(row)}`);
    assert.ok(row.inkLeft !== null && row.inkLeft >= -1, `${hostTestId} formula ink is missing or clipped left: ${JSON.stringify(row)}`);
    assert.ok(row.inkLeft >= result.host.left - 1, `${hostTestId} formula ink clips left: ${JSON.stringify(row)}`);
    assert.ok(row.inkRight <= result.host.right + 1, `${hostTestId} formula ink clips right: ${JSON.stringify(row)}`);
  }
  return result;
};

const formulaTailScrollCandidate = (page, hostTestId) => page.evaluate((testId) => {
  const host = document.querySelector(`[data-testid="${testId}"]`);
  if (!host) return null;
  const rows = [...host.querySelectorAll('.pf-katex-row, .pf-live-formula-markup')]
    .filter((row) => row.getClientRects().length);
  const row = rows.at(-1);
  const ink = row?.querySelector('.katex-html');
  if (!row || !ink) return null;
  const range = document.createRange();
  range.selectNodeContents(ink);
  const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
  if (!rects.length) return null;
  const inkTop = Math.min(...rects.map((rect) => rect.top));
  const inkBottom = Math.max(...rects.map((rect) => rect.bottom));
  let element = row.parentElement;
  while (element && element !== document.documentElement) {
    const style = getComputedStyle(element);
    if (element.scrollHeight > element.clientHeight + 2 && /auto|scroll/.test(style.overflowY)) {
      const rect = element.getBoundingClientRect();
      const clippedTop = inkTop < rect.top - 2;
      const clippedBottom = inkBottom > rect.bottom + 2;
      if (clippedTop || clippedBottom) {
        const direction = clippedBottom ? 1 : -1;
        const maxScroll = element.scrollHeight - element.clientHeight;
        const canScroll = direction > 0 ? element.scrollTop < maxScroll - .5 : element.scrollTop > .5;
        // A nested scrollport can itself sit below the visible edge of the
        // presentation panel. A wheel gesture cannot reach that element yet;
        // scroll the first visible outer panel, then re-evaluate the inner one.
        let visibleTop = Math.max(0, rect.top), visibleBottom = Math.min(innerHeight, rect.bottom);
        let visibleLeft = Math.max(0, rect.left), visibleRight = Math.min(innerWidth, rect.right);
        let clipper = element.parentElement;
        while (clipper && clipper !== document.documentElement) {
          const clipStyle = getComputedStyle(clipper);
          const clipRect = clipper.getBoundingClientRect();
          if (/auto|scroll|hidden|clip/.test(clipStyle.overflowY)) {
            visibleTop = Math.max(visibleTop, clipRect.top);
            visibleBottom = Math.min(visibleBottom, clipRect.bottom);
          }
          if (/auto|scroll|hidden|clip/.test(clipStyle.overflowX)) {
            visibleLeft = Math.max(visibleLeft, clipRect.left);
            visibleRight = Math.min(visibleRight, clipRect.right);
          }
          clipper = clipper.parentElement;
        }
        const pointerX = (visibleLeft + visibleRight) / 2;
        const pointerY = (visibleTop + visibleBottom) / 2;
        const hit = visibleBottom > visibleTop && visibleRight > visibleLeft
          ? document.elementFromPoint(pointerX, pointerY) : null;
        const canReceiveWheel = Boolean(hit && (hit === element || element.contains(hit)));
        if (canScroll && canReceiveWheel && !element.dataset.luna3ScrollRef) {
          const ordinal = document.querySelectorAll('[data-luna3-scroll-ref]').length;
          element.dataset.luna3ScrollRef = `${testId}-scroll-${ordinal}`;
        }
        const candidate = {
          elementTestId: element.dataset.testid ?? null, scrollRef: canScroll ? element.dataset.luna3ScrollRef : null,
          initialScrollTop: element.scrollTop, scrollHeight: element.scrollHeight, clientHeight: element.clientHeight,
          left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
          pointerX, pointerY, canReceiveWheel,
          inkTop, inkBottom, rowText: ink.textContent ?? row.textContent?.trim() ?? '',
          direction, wheelDelta: clippedBottom ? inkBottom - rect.bottom + 4 : inkTop - rect.top - 4
        };
        if (canScroll && canReceiveWheel) return candidate;
        if (canScroll) { element = element.parentElement; continue; }
        return { ...candidate, blocked: true };
      }
    }
    element = element.parentElement;
  }
  return null;
}, hostTestId);

const formulaHasScrollableOverflow = async (page, hostTestId) => Boolean(await formulaTailScrollCandidate(page, hostTestId));

const exerciseFormulaScroll = async (page, model, preset, viewport, mode, hostTestId, physicalState, captureTailPhoto) => {
  const target = page.getByTestId(hostTestId);
  const visibleInputsBefore = await readInputs(page);
  const candidate = await formulaTailScrollCandidate(page, hostTestId);
  assert.ok(candidate,
    `${model.code}/${preset}/${mode} final formula ink is clipped without a scrollable host: ${JSON.stringify(await inspectFormula(page, hostTestId))}`);
  assert.equal(candidate.blocked, undefined,
    `${model.code}/${preset}/${mode} final formula row cannot be exposed by its nearest scrollport: ${JSON.stringify(candidate)}`);

  const hostBox = await target.boundingBox();
  assert.ok(hostBox, `${model.code}/${preset} ${hostTestId} formula host is not on screen`);
  const originalScrollTops = new Map();
  const scrollSteps = [];
  let current = candidate, lastScrollerTestId = candidate.elementTestId, scrollInfo = null;
  for (let attempt = 0; current && attempt < 4; attempt++) {
    assert.equal(current.blocked, undefined,
      `${model.code}/${preset}/${mode} final formula row cannot be exposed by its nearest scrollport: ${JSON.stringify(current)}`);
    const pointerX = Math.max(8, Math.min(current.pointerX, viewport.width - 8));
    const pointerY = Math.max(8, Math.min(current.pointerY, viewport.height - 8));
    await page.mouse.move(pointerX, pointerY);
    await page.mouse.wheel(0, current.direction * Math.max(4, Math.ceil(Math.abs(current.wheelDelta))));
    await settle(page);
    const moved = await page.evaluate((scrollRef) => {
      const element = document.querySelector(`[data-luna3-scroll-ref="${scrollRef}"]`);
      return element ? { scrollTop: element.scrollTop, scrollHeight: element.scrollHeight, clientHeight: element.clientHeight } : null;
    }, current.scrollRef);
    assert.ok(moved && (current.direction > 0 ? moved.scrollTop > current.initialScrollTop + .5 : moved.scrollTop < current.initialScrollTop - .5),
      `${model.code}/${preset}/${mode} formula did not respond to a real wheel gesture: ${JSON.stringify({ current, moved })}`);
    if (!originalScrollTops.has(current.scrollRef)) originalScrollTops.set(current.scrollRef, current.initialScrollTop);
    scrollSteps.push({ scrollerTestId: current.elementTestId, scrollerRef: current.scrollRef, direction: current.direction,
      delta: current.wheelDelta, scrollTop: moved.scrollTop });
    lastScrollerTestId = current.scrollRef;
    current = await formulaTailScrollCandidate(page, hostTestId);
  }
  assert.equal(current, null,
    `${model.code}/${preset}/${mode} scrolling did not expose every clipped tail formula row: ${JSON.stringify(current)}`);
  scrollInfo = await target.evaluate((host, scrollerRef) => {
    const element = scrollerRef ? document.querySelector(`[data-luna3-scroll-ref="${scrollerRef}"]`) : host.closest('[data-testid="right-control-panel"],[data-testid="fullscreen-formula"],[data-testid="stage-formula-values"]');
    const rect = element?.getBoundingClientRect();
    const rows = [...host.querySelectorAll('.pf-katex-row, .pf-live-formula-markup')].filter(row => row.getClientRects().length);
    const row = rows.at(-1), ink = row?.querySelector('.katex-html'), range = document.createRange();
    if (ink) range.selectNodeContents(ink);
    const rects = ink ? [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0) : [];
    return { scrollTop: element?.scrollTop ?? null, scrollHeight: element?.scrollHeight ?? null,
      clientHeight: element?.clientHeight ?? null, scrollerTop: rect?.top ?? null, scrollerBottom: rect?.bottom ?? null,
      lastText: ink?.textContent ?? row?.textContent?.trim() ?? '',
      lastInkTop: rects.length ? Math.min(...rects.map(rect => rect.top)) : null,
      lastInkBottom: rects.length ? Math.max(...rects.map(rect => rect.bottom)) : null };
  }, lastScrollerTestId);
  assert.ok(scrollInfo.scrollTop !== null,
    `${model.code}/${preset}/${mode} final formula scrollport disappeared: ${JSON.stringify({ candidate, scrollInfo })}`);
  assert.ok(scrollInfo.lastText && scrollInfo.lastInkTop !== null && scrollInfo.lastInkBottom !== null,
    `${model.code}/${preset}/${mode} final formula row has no rendered ink: ${JSON.stringify(scrollInfo)}`);
  assert.ok(scrollInfo.lastInkTop >= scrollInfo.scrollerTop - 2 && scrollInfo.lastInkBottom <= scrollInfo.scrollerBottom + 2,
    `${model.code}/${preset}/${mode} scrolling cannot expose the final formula row: ${JSON.stringify({ candidate, scrollInfo })}`);
  assert.deepEqual(await readState(page, model.key), physicalState,
    `${model.code}/${preset}/${mode} formula scrolling mutated physical state`);
  assert.deepEqual(await readInputs(page), visibleInputsBefore,
    `${model.code}/${preset}/${mode} formula scrolling mutated physical parameters`);
  const photo = captureTailPhoto ? await takePhoto(page, model, preset, viewport, `${mode}-formula-scroll-end`) : null;
  await target.evaluate((host, priorScrollTops) => {
    for (const [scrollRef, prior] of priorScrollTops) {
      const element = document.querySelector(`[data-luna3-scroll-ref="${scrollRef}"]`);
      if (element) { element.scrollTop = prior; delete element.dataset.luna3ScrollRef; }
    }
  }, [...originalScrollTops]);
  await settle(page);
  return { overflow: true, mode, hostTestId, scrollerTestId: candidate.elementTestId, scrollerRef: candidate.scrollRef,
    initialScrollTop: candidate.initialScrollTop, wheelSteps: scrollSteps,
    finalScrollTop: scrollInfo.scrollTop,
    clientHeight: candidate.clientHeight, scrollHeight: candidate.scrollHeight,
    finalFormulaText: scrollInfo.lastText, finalFormulaVisible: true, stateUnchanged: true, paramsUnchanged: true, photo };
};

const inspectOverlayBoxes = (page, requireStory) => page.evaluate((story) => {
  const names = ['fullscreen-title', 'fullscreen-formula', 'fullscreen-controls', ...(story ? ['story-hud'] : [])];
  const boxes = names.flatMap((name) => {
    const element = document.querySelector(`[data-testid="${name}"]`);
    if (!element || !element.getClientRects().length || getComputedStyle(element).visibility === 'hidden') return [];
    const rect = element.getBoundingClientRect();
    return [{ name, left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom,
      clientWidth: element.clientWidth, scrollWidth: element.scrollWidth,
      clientHeight: element.clientHeight, scrollHeight: element.scrollHeight }];
  });
  return { viewport: { width: innerWidth, height: innerHeight }, boxes };
}, requireStory);

const checkOverlayBoxes = (layout, story) => {
  const { width, height } = layout.viewport;
  const overlaps = (a, b) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  for (const box of layout.boxes) {
    assert.ok(box.left >= -1 && box.top >= -1 && box.right <= width + 1 && box.bottom <= height + 1,
      `presentation box is outside viewport: ${JSON.stringify(box)}`);
    assert.ok(box.scrollWidth <= box.clientWidth + 2,
      `presentation text overflows horizontally: ${JSON.stringify(box)}`);
  }
  for (let i = 0; i < layout.boxes.length; i++) {
    for (let j = i + 1; j < layout.boxes.length; j++) {
      assert.ok(!overlaps(layout.boxes[i], layout.boxes[j]), `presentation boxes overlap: ${JSON.stringify(layout.boxes)}`);
    }
  }
  if (story) assert.ok(layout.boxes.some((box) => box.name === 'story-hud'), 'Story HUD did not render');
  return layout;
};

const takePhoto = async (page, model, preset, viewport, mode) => {
  const file = `${model.code}-${preset}-${viewport.tag}-${mode}.jpg`;
  const bytes = await page.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 84, animations: 'disabled', timeout: 20000 });
  const entry = { model: model.code, modelId: model.id, preset, viewport: viewport.tag, width: viewport.width,
    height: viewport.height, dpr: viewport.dpr, theme: viewport.theme, mode, file, sha256: hash(bytes), bytes: bytes.length };
  report.screenshots.push(entry);
  if (model.code === 'M07' && preset === 'turntable-breakout' && mode === 'story'
      && ['1024x571-dpr1-chalkboard', '1920x1080-dpr1-projector',
        '3840x2160-dpr1-chalkboard', '390x844-dpr2-chalkboard'].includes(viewport.tag)) {
    const preview = await page.screenshot({ type: 'jpeg', quality: viewport.width === 3840 ? 34 : 42, animations: 'disabled' });
    const encoded = preview.toString('base64');
    console.log(`LUNA3_PREVIEW_BEGIN ${viewport.tag}`);
    for (let offset = 0, part = 0; offset < encoded.length; offset += 36000, part++) {
      console.log(`LUNA3_PREVIEW_CHUNK ${viewport.tag} ${part} ${encoded.slice(offset, offset + 36000)}`);
    }
    console.log(`LUNA3_PREVIEW_END ${viewport.tag}`);
  }
  return entry;
};

const ensurePresetSelect = async (page) => {
  const select = page.getByTestId('preset-select');
  if (!await select.isVisible()) {
    await page.getByTestId('btn-tools-menu').click();
    await page.getByTestId('btn-tools-parameter-panel').click();
  }
  await select.waitFor({ state: 'visible' });
  return select;
};

const exerciseCameraWithoutChangingInitialState = async (page, model, preset, viewport) => {
  const canvas = page.getByTestId('simulation-canvas');
  const stateBefore = await readState(page, model.key);
  const viewBefore = await readView(page, model.key);
  const inputsBefore = await readInputs(page);
  assert.ok(stateBefore && stateBefore.t === 0, `${model.code}/${preset} is not at its paused initial state`);
  assert.ok(viewBefore && Number.isFinite(viewBefore.scale) && viewBefore.scale > 0, `${model.code}/${preset} has no camera snapshot`);
  const box = await canvas.boundingBox();
  assert.ok(box && box.width > 100 && box.height > 100);
  const x = box.x + box.width * 0.52;
  const y = box.y + box.height * 0.48;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -120);
  await settle(page);
  const zoomed = await readView(page, model.key);
  assert.ok(Math.abs(zoomed.scale - viewBefore.scale) > 1e-8, `${model.code}/${preset} zoom gesture did not change camera`);
  assert.deepEqual(await readState(page, model.key), stateBefore, `${model.code}/${preset} zoom changed initial physics`);
  assert.deepEqual(await readInputs(page), inputsBefore, `${model.code}/${preset} zoom changed parameter controls`);
  await page.mouse.move(x, y);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(x + 28, y - 18, { steps: 4 });
  await page.mouse.up({ button: 'middle' });
  await settle(page);
  const panned = await readView(page, model.key);
  assert.ok(Math.abs(panned.offsetX - zoomed.offsetX) > 4 || Math.abs(panned.offsetY - zoomed.offsetY) > 4,
    `${model.code}/${preset} middle drag did not change camera`);
  assert.deepEqual(await readState(page, model.key), stateBefore, `${model.code}/${preset} pan changed initial physics`);
  assert.deepEqual(await readInputs(page), inputsBefore, `${model.code}/${preset} pan changed parameter controls`);
  await page.getByTestId('btn-reset-view').click();
  await settle(page);
  const restored = await readView(page, model.key);
  assert.ok(Math.abs(restored.scale - viewBefore.scale) <= 1e-6
    && Math.abs(restored.offsetX - viewBefore.offsetX) <= 1e-5
    && Math.abs(restored.offsetY - viewBefore.offsetY) <= 1e-5,
  `${model.code}/${preset} reset did not restore original camera: ${JSON.stringify({ viewBefore, restored })}`);
  assert.deepEqual(await readState(page, model.key), stateBefore, `${model.code}/${preset} reset changed initial physics`);
  assert.deepEqual(await readInputs(page), inputsBefore, `${model.code}/${preset} reset changed parameter controls`);
  report.cameraInvariance.push({ model: model.code, preset, viewport: viewport.tag, stateUnchanged: true,
    paramsUnchanged: true, viewBefore, zoomed, panned, restored });
};

const storyIndex = async (page) => page.getByTestId('story-progress').evaluate((node) => {
  const match = (node.textContent ?? '').match(/^(\d+)\/(\d+)$/);
  return match ? { current: Number(match[1]) - 1, total: Number(match[2]) } : null;
});

let browser;
let server;
try {
  const started = await startDistServer();
  server = started.server;
  browser = await launchBrowser();
  report.browser = browser.version();
  for (const model of MODELS) {
    for (const viewport of VIEWPORTS) {
      const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: viewport.dpr, serviceWorkers: 'block', locale: 'zh-CN' });
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      const rowErrors = [];
      page.on('pageerror', (error) => { rowErrors.push(error.message); report.errors.push(`${model.code}/${viewport.tag}: ${error.message}`); });
      page.on('request', (request) => {
        if (/^https?:/.test(request.url()) && !request.url().startsWith(`${started.origin}/`)) {
          report.externalRequests.push({ model: model.code, viewport: viewport.tag, url: request.url() });
        }
      });
      try {
        await page.goto(`${started.origin}/PhysForge/?model=${model.id}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, model.id);
        await page.waitForFunction(({ key }) => {
          const canvas = document.querySelector('[data-testid="simulation-canvas"]');
          return !!canvas?.dataset[`${key}Rendered`] && !!canvas?.dataset[`${key}Viewport`];
        }, { key: model.key });
        await setTheme(page, viewport.theme);
        const select = await ensurePresetSelect(page);
        const actualOptions = await select.locator('option[value]:not([value=""])').evaluateAll((nodes) => nodes.map((node) => node.value));
        assert.deepEqual([...actualOptions].sort(), [...model.presets].sort(), `${model.code} stock preset inventory changed`);

        for (const [presetIndex, preset] of model.presets.entries()) {
          await selectPreset(page, preset, true);
          await page.waitForFunction(({ key }) => {
            const canvas = document.querySelector('[data-testid="simulation-canvas"]');
            const state = canvas?.dataset[`${key}Rendered`];
            return state ? JSON.parse(state).t === 0 : false;
          }, { key: model.key });
          await settle(page);
          const optionName = (await select.locator(`option[value="${preset}"]`).textContent())?.trim() ?? preset;
          const initial = await readState(page, model.key);
          const currentView = await readView(page, model.key);
          assert.ok(initial && currentView && initial.t === 0);
          const formulaWorkbench = await checkFormula(page, 'formula-card', true);
          if (viewport.tag === '1024x571-dpr1-chalkboard') await exerciseCameraWithoutChangingInitialState(page, model, preset, viewport);
          const workbenchLayout = await inspectOverlayBoxes(page, false);
          await takePhoto(page, model, preset, viewport, 'workbench');
          const workbenchFormulaScroll = await formulaHasScrollableOverflow(page, 'formula-card')
            ? await exerciseFormulaScroll(page, model, preset, viewport, 'workbench', 'formula-card', initial, viewport.width <= 390) : null;
          report.modeCoverage.workbench.push({ model: model.code, preset, viewport: viewport.tag,
            initialState: initial, cameraRestored: viewport.tag === '1024x571-dpr1-chalkboard', formula: formulaWorkbench,
            layout: workbenchLayout, formulaScroll: workbenchFormulaScroll });

          await page.getByTestId('btn-fullscreen-speech').click();
          await page.getByTestId('fullscreen-title').waitFor({ state: 'visible' });
          await settle(page);
          assert.deepEqual(await readState(page, model.key), initial, `${model.code}/${preset} entering direct speech mutated physical state`);
          const directFormula = await checkFormula(page, 'fullscreen-formula', true);
          const directLayout = checkOverlayBoxes(await inspectOverlayBoxes(page, false), false);
          await takePhoto(page, model, preset, viewport, 'direct-speech');
          const directFormulaScroll = await formulaHasScrollableOverflow(page, 'fullscreen-formula')
            ? await exerciseFormulaScroll(page, model, preset, viewport, 'direct-speech', 'fullscreen-formula', initial, viewport.width <= 390) : null;
          report.modeCoverage.directSpeech.push({ model: model.code, preset, viewport: viewport.tag,
            stateUnchanged: true, formula: directFormula, layout: directLayout, formulaScroll: directFormulaScroll });

          const storyToggle = page.getByTestId('btn-toggle-story');
          assert.ok(await storyToggle.isEnabled(), `${model.code} has no applicable Story deck`);
          await storyToggle.click();
          await page.getByTestId('story-hud').waitFor({ state: 'visible' });
          const next = page.getByTestId('btn-story-next');
          for (let beat = 0; beat < presetIndex; beat++) {
            await next.click();
            await page.waitForFunction(({ current, total }) =>
              document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === `${current + 1}/${total}`,
            { current: beat + 1, total: model.presets.length });
            await settle(page);
          }
          await page.waitForFunction(({ target, total }) =>
            document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === `${target + 1}/${total}`,
          { target: presetIndex, total: model.presets.length });
          const targetProgress = await storyIndex(page);
          assert.ok(targetProgress && targetProgress.current === presetIndex && targetProgress.total === model.presets.length,
            `${model.code}/${preset} wrong Story beat: ${JSON.stringify(targetProgress)}`);
          const caption = (await page.getByTestId('story-caption').innerText()).trim();
          assert.ok(caption.includes(optionName), `${model.code}/${preset} Story caption mismatch: ${caption}`);
          await page.waitForFunction(({ key }) => {
            const canvas = document.querySelector('[data-testid="simulation-canvas"]');
            const state = canvas?.dataset[`${key}Rendered`];
            return state ? JSON.parse(state).t === 0 : false;
          }, { key: model.key });
          await settle(page);
          const storyState = await readState(page, model.key);
          assert.deepEqual(storyState, initial,
            `${model.code}/${preset} Story beat did not reproduce the actual selected preset state`);
          const storyFormula = await checkFormula(page, 'fullscreen-formula', true);
          const storyLayout = checkOverlayBoxes(await inspectOverlayBoxes(page, true), true);
          await takePhoto(page, model, preset, viewport, 'story');
          const storyFormulaScroll = await formulaHasScrollableOverflow(page, 'fullscreen-formula')
            ? await exerciseFormulaScroll(page, model, preset, viewport, 'story', 'fullscreen-formula', initial, viewport.width <= 390) : null;
          report.modeCoverage.story.push({ model: model.code, preset, viewport: viewport.tag, progress: targetProgress,
            caption, initialTime: storyState.t, formula: storyFormula, layout: storyLayout, formulaScroll: storyFormulaScroll });

          const neighbor = presetIndex < model.presets.length - 1 ? presetIndex + 1 : presetIndex - 1;
          const moved = presetIndex < model.presets.length - 1 ? next : page.getByTestId('btn-story-prev');
          const returned = presetIndex < model.presets.length - 1 ? page.getByTestId('btn-story-prev') : next;
          await moved.click();
          await page.waitForFunction(({ target, total }) =>
            document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === `${target + 1}/${total}`,
          { target: neighbor, total: model.presets.length });
          await settle(page);
          await returned.click();
          await page.waitForFunction(({ target, total }) =>
            document.querySelector('[data-testid="story-progress"]')?.textContent?.trim() === `${target + 1}/${total}`,
          { target: presetIndex, total: model.presets.length });
          await settle(page);
          assert.deepEqual(await readState(page, model.key), storyState,
            `${model.code}/${preset} Story next/back did not restore the exact beat state`);
          assert.equal((await page.getByTestId('story-caption').innerText()).trim(), caption,
            `${model.code}/${preset} Story next/back did not restore the target caption`);
          const afterStory = await readState(page, model.key);
          report.modeCoverage.story.at(-1).navigation = { neighbor, returnedStateExact: true,
            returnedCaptionExact: true, returnedState: afterStory };

          await page.getByTestId('btn-toggle-story').click();
          await page.waitForFunction(() => !document.querySelector('[data-testid="story-hud"]')
            || !document.querySelector('[data-testid="story-hud"]').getClientRects().length);
          await page.getByTestId('btn-exit-fullscreen-speech').click();
          await page.getByTestId('preset-select').waitFor({ state: 'visible' });
          await settle(page);
          assert.deepEqual(await readState(page, model.key), storyState,
            `${model.code}/${preset} exiting Story changed the paused beat state`);
        }
        assert.deepEqual(rowErrors, [], `${model.code}/${viewport.tag} browser errors`);
      } catch (error) {
        report.errors.push(`${model.code}/${viewport.tag}: ${error.stack ?? String(error)}`);
        const failed = path.join(OUT, `${model.code}-${viewport.tag}-failure.jpg`);
        try { await page.screenshot({ path: failed, type: 'jpeg', quality: 84 }); } catch {}
      } finally {
        await context.close();
        fs.writeFileSync(path.join(OUT, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
      }
    }
  }
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  fs.writeFileSync(path.join(OUT, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
}

console.log('LUNA3_FINAL_REPORT '+JSON.stringify({
  screenshots: report.screenshots.length,
  modeCoverage: Object.fromEntries(Object.entries(report.modeCoverage).map(([key, rows]) => [key, rows.length])),
  formulaScrolls: Object.fromEntries(Object.entries(report.modeCoverage).map(([key, rows]) =>
    [key, rows.filter((row) => row.formulaScroll).length])),
  cameraInvariance: report.cameraInvariance.length,
  externalRequests: report.externalRequests.length,
  errors: report.errors.length
}));

assert.deepEqual(report.errors, [], 'matrix or Story checks failed');
assert.deepEqual(report.externalRequests, [], 'unexpected external network request');
assert.equal(report.modeCoverage.workbench.length, 60, 'missing workbench screenshots for the exact viewport × preset matrix');
assert.equal(report.modeCoverage.directSpeech.length, 60, 'missing direct-speech screenshots for the exact viewport × preset matrix');
assert.equal(report.modeCoverage.story.length, 60, 'missing Story screenshots for exact viewport × preset matrix');
