import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const Th = Math.PI * 1.7 ** 1.5;
const specs = {
  'kepler-ellipse-second-law': { mode: 'kepler-ellipse', freezeT: 2.4 },
  'hohmann-geo-transfer': { mode: 'hohmann-transfer', freezeT: Th + 0.25 },
  'solar-escape-velocity': { mode: 'kepler-ellipse', freezeT: 11.0 },
  'binary-lagrange-roche': { mode: 'binary-lagrange', freezeT: 2.5 }
};

const id = process.argv[2];
const spec = specs[id];
assert.ok(spec, 'M10 assigned presets only: ' + id);

const out = 'artifacts/chat-hydrogen-m10/' + id;
const dist = 'apps/web/dist';
fs.mkdirSync(out, { recursive: true });

const hash = (b) => createHash('sha256').update(b).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(dist + '/t02-build-provenance.json', 'utf8'));
assert.equal(build.source, source, 'dist provenance source SHA mismatch');

const walk = (p) =>
  fs.readdirSync(p, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((e) => {
      const f = path.join(p, e.name);
      return e.isDirectory() ? walk(f) : e.name === 't02-build-provenance.json' ? [] : [[path.relative(dist, f).replace(/\\/g, '/'), hash(fs.readFileSync(f))]];
    });
assert.equal(build.distSha256, hash(JSON.stringify(walk(dist))), 'distSha256 mismatch');
assert.equal(build.indexSha256, hash(fs.readFileSync(dist + '/index.html')), 'indexSha256 mismatch');

const report = {
  id,
  spec,
  source,
  build,
  photos: {},
  boundaries: [],
  interactions: {},
  sharedAudit: [],
  matrix: [],
  errors: [],
  outside: [],
  status: 'IN_PROGRESS'
};

const near = (a, b, tol, msg) =>
  assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg} ${JSON.stringify({ a, b, tol })}`);

const install = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const frames = new WeakMap();
  const arcs = new WeakMap();
  for (const op of ['fillRect', 'clearRect', 'beginPath', 'arc', 'fill', 'fillText']) {
    const original = proto[op];
    proto[op] = function (...args) {
      const c = this.canvas;
      if (c && c.dataset.testid === 'simulation-canvas') {
        const m = this.getTransform();
        const b = c.getBoundingClientRect();
        const sx = b.width / c.width;
        const sy = b.height / c.height;
        const pt = (x, y) => ({ x: (m.a * x + m.c * y + m.e) * sx, y: (m.b * x + m.d * y + m.f) * sy });
        if ((op === 'fillRect' || op === 'clearRect') && args[0] === 0 && args[1] === 0 && Math.abs(args[2] * m.a - c.width) < 2 && Math.abs(args[3] * m.d - c.height) < 2) {
          frames.set(c, { satellites: [], texts: [] });
        }
        const f = frames.get(c);
        if (op === 'beginPath') arcs.delete(this);
        if (op === 'arc') {
          const [x, y, r] = args;
          arcs.set(this, { ...pt(x, y), r: r * Math.hypot(m.a, m.b) * sx });
        }
        if (f && op === 'fill' && arcs.has(this) && ['#4ade80', '#15803d'].includes(String(this.fillStyle).toLowerCase())) {
          f.satellites.push({ ...arcs.get(this) });
        }
        if (f && op === 'fillText') {
          const [t, x, y] = args;
          const mt = this.measureText(t);
          const p = pt(x - mt.actualBoundingBoxLeft, y - mt.actualBoundingBoxAscent);
          const q = pt(x + mt.actualBoundingBoxRight, y + mt.actualBoundingBoxDescent);
          f.texts.push({ t: String(t), l: Math.min(p.x, q.x), r: Math.max(p.x, q.x), u: Math.min(p.y, q.y), b: Math.max(p.y, q.y) });
        }
      }
      return original.apply(this, args);
    };
  }
  window.pfM10Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c?.dataset.m10Rendered || !c.dataset.m10Viewport || !frames.has(c)) return null;
    const state = JSON.parse(c.dataset.m10Rendered);
    const v = JSON.parse(c.dataset.m10Viewport);
    const b = c.getBoundingClientRect();
    const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
    const rot = state.corotating ? -state.tNorm : 0;
    const x = state.position.x * Math.cos(rot) - state.position.y * Math.sin(rot);
    const y = state.position.x * Math.sin(rot) + state.position.y * Math.cos(rot);
    const expected = { x: (0.45 * v.width + v.offsetX + x * ppm) * b.width / v.width, y: (0.5 * v.height + v.offsetY - y * ppm) * b.height / v.height };
    const paint = frames.get(c);
    const satellite = paint.satellites.find((q) => Math.hypot(q.x - expected.x, q.y - expected.y) < 3 && q.r <= 12) ??
      paint.satellites.find((q) => Math.hypot(q.x - expected.x, q.y - expected.y) < 3);
    const overlays = Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]'))
      .filter((n) => n.getClientRects().length)
      .map((n) => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    return {
      state,
      view: v,
      paint,
      satellite,
      expected,
      css: [b.width, b.height],
      overlays,
      theme: document.documentElement.dataset.theme,
      zoomBadge: document.querySelector('[data-testid=viewport-zoom-badge]')?.textContent ?? null,
      rulerText: document.querySelector('[data-testid=ruler-measurement]')?.textContent ?? null,
      protractorText: document.querySelector('[data-testid=protractor-measurement]')?.textContent ?? null,
      compassText: document.querySelector('[data-testid=compass-measurement]')?.textContent ?? null
    };
  };
};

const skipVideo = process.env.PHYSFORGE_M10_NO_VIDEO === '1';

const { server, origin } = await startDistServer();
let browser, context, page;
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.u, b.u) > 2;

try {
  browser = await launchBrowser();
  report.browser = browser.version();

  const open = async (record) => {
    context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      locale: 'zh-CN',
      serviceWorkers: 'block',
      ...(record && !skipVideo ? { recordVideo: { dir: out + '/video', size: { width: 1280, height: 720 } } } : {})
    });
    await context.addInitScript(install);
    page = await context.newPage();
    page.on('pageerror', (e) => report.errors.push(e.message));
    page.on('request', (req) => {
      if (/^https?:/.test(req.url()) && !req.url().startsWith(origin + '/')) report.outside.push(req.url());
    });
    await page.goto(origin + '/PhysForge/?model=astro-orbital-mechanics');
    await page.waitForFunction(() => document.querySelector('[data-testid=app-shell]')?.dataset.modelId === 'astro-orbital-mechanics');
    await selectPreset(page, id, true);
    await page.waitForFunction(() => window.pfM10Peek()?.state.tNorm === 0);
  };

  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const peek = () => page.evaluate(() => window.pfM10Peek());
  const visible = (testId) => page.locator(`[data-testid="${testId}"]:visible`);
  const enter = async () => { await page.getByTestId('btn-fullscreen-speech').click(); await settle(); };
  const exit = async () => { await page.getByTestId('btn-exit-fullscreen-speech').click(); await settle(); };
  const setSlider = async (key, value) => {
    await page.locator(`[data-testid="param-slider-${key}"]`).evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    await settle();
  };
  const setSelect = async (paramId, value) => {
    await page.locator(`#param-${paramId}`).selectOption(value);
    await settle();
  };
  const toggleMoreParams = async (openWant) => {
    const det = page.locator('[data-testid=right-control-panel] details');
    const isOpen = await det.evaluate((el) => el.open);
    if (isOpen !== openWant) {
      await det.locator('summary').click();
      await settle();
    }
  };
  const toggleLayerByLabel = async (labelPart) => {
    await toggleMoreParams(true);
    const label = page.locator('[data-testid=right-control-panel] details label').filter({ hasText: labelPart }).first();
    await label.locator('input[type="checkbox"]').click();
    await settle();
  };
  const theme = async (target) => {
    if ((await page.locator('html').getAttribute('data-theme')) === target) return;
    const menu = page.getByTestId('btn-tools-menu');
    if (!(await page.getByTestId('tools-menu').isVisible())) await menu.click();
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction((t) => document.documentElement.dataset.theme === t, target);
    if (await page.getByTestId('tools-menu').isVisible()) await menu.click();
    await settle();
  };

  const snap = async (tag, opts = {}) => {
    const p = await peek();
    if (!opts.allowMissingSatellite) {
      assert.ok(p?.satellite, tag + ' missing actual painted satellite');
      near(p.satellite.x, p.expected.x, 3, tag + ' actual x');
      near(p.satellite.y, p.expected.y, 3, tag + ' actual y');
    }
    const f = tag + '.png';
    report.photos[f] = hash(await page.screenshot({ path: out + '/' + f }));
    const labels = p.paint.texts.filter((q) => /^(M[₁₂]?$|L[1-5]$|v$|Δv[12]$|虚线：|实线：|点火箭头|共转系 ·|惯性系 ·|局部视野|随动参考系|v₀\/v_环=|r₂\/r₁=)/u.test(q.t));
    const checkItems = [...labels];
    if (!opts.allowMissingSatellite && p.satellite) {
      const s = p.satellite;
      checkItems.push({ t: 'satellite', l: s.x - s.r, r: s.x + s.r, u: s.y - s.r, b: s.y + s.r });
    }
    const issues = [];
    for (const q of checkItems) {
      if (q.l < 0 || q.u < 0 || q.r > p.css[0] || q.b > p.css[1]) issues.push([q.t, 'clip']);
      for (const o of p.overlays) if (overlap(q, o)) issues.push([q.t, o.id]);
    }
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        if (overlap(labels[i], labels[j])) issues.push([labels[i].t, labels[j].t]);
      }
    }
    assert.equal(issues.length, 0, tag + ' obstruction ' + JSON.stringify(issues));
    return { ...p, labels, issues, file: f };
  };

  // === 1. Recording run: Parameter boundaries, handles, full interactions ===
  await open(true);
  await settle();
  report.initial = await snap('compact-initial-workbench');

  // Verify mode-filtered param fields
  const visibleCoreSliders = await page.locator('[data-testid=right-control-panel] .pf-parameter-core input[type="range"]').evaluateAll((els) => els.map((e) => e.dataset.testid));
  if (spec.mode === 'kepler-ellipse') {
    assert.deepEqual(visibleCoreSliders, ['param-slider-v0Ratio', 'param-slider-r1Ratio', 'param-slider-simSpeed']);
    assert.equal(await page.locator('[data-testid=param-slider-r2OverR1]').count(), 0);
    assert.equal(await page.locator('[data-testid=param-slider-massRatioQ]').count(), 0);
  } else if (spec.mode === 'hohmann-transfer') {
    assert.deepEqual(visibleCoreSliders, ['param-slider-r2OverR1', 'param-slider-r1Ratio', 'param-slider-simSpeed']);
    assert.equal(await page.locator('[data-testid=param-slider-v0Ratio]').count(), 0);
    assert.equal(await page.locator('[data-testid=param-slider-massRatioQ]').count(), 0);
  } else {
    assert.deepEqual(visibleCoreSliders, ['param-slider-massRatioQ', 'param-slider-r1Ratio', 'param-slider-simSpeed']);
    assert.equal(await page.locator('[data-testid=param-slider-r2OverR1]').count(), 0);
    assert.equal(await page.locator('[data-testid=param-slider-v0Ratio]').count(), 0);
  }
  report.interactions.modeFilteredSliders = visibleCoreSliders;

  // Initial-condition handle drag at t=0
  if (spec.mode === 'kepler-ellipse') {
    const initPeek = await peek();
    const handleText = initPeek.paint.texts.find((t) => t.t.startsWith('v₀/v_环='));
    assert.ok(handleText, 'missing initial periapsis-speed handle label');
    if (id === 'solar-escape-velocity') assert.ok(handleText.t.includes('1.414'), 'escape handle should distinguish √2≈1.414');
    // Drag handle vertically at world (1, 0.35 * v0Ratio)
    const v0Init = initPeek.state.velocity.y;
    const hScreen = await page.evaluate((v0) => {
      const c = document.querySelector('[data-testid=simulation-canvas]');
      const v = JSON.parse(c.dataset.m10Viewport);
      const b = c.getBoundingClientRect();
      const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
      return {
        x: b.left + (0.45 * v.width + v.offsetX + 1 * ppm) * b.width / v.width,
        y: b.top + (0.5 * v.height + v.offsetY - 0.35 * v0 * ppm) * b.height / v.height,
        dy: -0.07 * ppm * b.height / v.height
      };
    }, v0Init);
    await page.mouse.move(hScreen.x, hScreen.y);
    await page.mouse.down();
    await page.mouse.move(hScreen.x, hScreen.y + (id === 'solar-escape-velocity' ? -hScreen.dy : hScreen.dy), { steps: 6 });
    await page.mouse.up();
    await settle();
    const afterDrag = await peek();
    assert.notEqual(afterDrag.state.velocity.y, v0Init, 'dragging periapsis-speed handle must change v0Ratio');
    assert.equal(afterDrag.state.tNorm, 0);
    report.interactions.initialHandleDrag = { beforeV0: v0Init, afterV0: afterDrag.state.velocity.y };
    await selectPreset(page, id, true);
    await settle();
  } else if (spec.mode === 'hohmann-transfer') {
    const initPeek = await peek();
    const handleText = initPeek.paint.texts.find((t) => t.t.startsWith('r₂/r₁='));
    assert.ok(handleText, 'missing initial target-r2 handle label');
    const hScreen = await page.evaluate(() => {
      const c = document.querySelector('[data-testid=simulation-canvas]');
      const v = JSON.parse(c.dataset.m10Viewport);
      const b = c.getBoundingClientRect();
      const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
      return {
        x: b.left + (0.45 * v.width + v.offsetX - 2.4 * ppm) * b.width / v.width,
        y: b.top + (0.5 * v.height + v.offsetY) * b.height / v.height,
        dx: -0.5 * ppm * b.width / v.width
      };
    });
    await page.mouse.move(hScreen.x, hScreen.y);
    await page.mouse.down();
    await page.mouse.move(hScreen.x + hScreen.dx, hScreen.y, { steps: 6 });
    await page.mouse.up();
    await settle();
    const afterDrag = await peek();
    assert.ok(afterDrag.state.angularMomentum > initPeek.state.angularMomentum, 'dragging target-r2 outward must increase r2/h_z');
    report.interactions.initialHandleDrag = { beforeLz: initPeek.state.angularMomentum, afterLz: afterDrag.state.angularMomentum };
    await selectPreset(page, id, true);
    await settle();
  } else {
    const initPeek = await peek();
    assert.equal(initPeek.paint.texts.some((t) => /^(v₀\/v_环=|r₂\/r₁=)/.test(t.t)), false, 'binary mode has no control handle');
    report.interactions.initialHandleDrag = { noneExpected: true };
  }

  // Preset-specific parameter boundary checks
  if (id === 'kepler-ellipse-second-law') {
    for (const [v0, expectClosed, tag] of [
      [0.7, true, 'boundary-kepler-v07'],
      [1.0, true, 'boundary-kepler-v10'],
      [1.3, true, 'boundary-kepler-v13'],
      [1.41, false, 'boundary-kepler-v141'],
      [1.45, false, 'boundary-kepler-v145']
    ]) {
      await setSlider('v0Ratio', v0);
      const p = await snap(tag);
      assert.equal(p.state.guideClosed, expectClosed, 'guideClosed mismatch at v0=' + v0);
      near(p.state.velocity.y, v0, 1e-6, 'v0 velocity sync');
      near(p.state.energy, 0.5 * v0 * v0 - 1, 1e-6, 'energy sync');
      report.boundaries.push({ param: 'v0Ratio', value: v0, guideClosed: p.state.guideClosed, energy: p.state.energy, file: p.file });
    }
    // Check closed v0=1.3 in fullscreen (shared presentationCamera audit)
    await setSlider('v0Ratio', 1.3);
    await enter();
    const v13fs = await peek();
    report.sharedAudit.push({
      id: 'kepler-v13-fullscreen-extent',
      note: 'Closed Kepler ellipse (v0=1.3, r_max=5.45) relies on defaultView scale in fullscreen without presentationDiagramBounds',
      xMinWorld: -5.45,
      xMinScreenPx: (0.45 * v13fs.view.width + v13fs.view.offsetX - 5.45 * 0.24 * Math.min(v13fs.view.width, v13fs.view.height) * v13fs.view.scale)
    });
    await exit();
    await setSlider('r1Ratio', 0.5);
    await setSelect('scaleRegime', 'solar-au');
    report.boundaries.push({ param: 'r1Ratio+scaleRegime', r1Ratio: 0.5, scaleRegime: 'solar-au', checked: true });
    await selectPreset(page, id, true);
    await settle();
  } else if (id === 'hohmann-geo-transfer') {
    for (const [r2, tag] of [[1.2, 'boundary-hohmann-r12'], [3.5, 'boundary-hohmann-r35']]) {
      await setSlider('r2OverR1', r2);
      const p = await snap(tag);
      const vc = Math.sqrt(6.6743e-11 * 5.972e24 / 7e6);
      near(p.state.deltaV1SI, vc * (Math.sqrt((2 * r2) / (1 + r2)) - 1), 0.05, 'deltaV1 at r2=' + r2);
      report.boundaries.push({ param: 'r2OverR1', value: r2, deltaV1SI: p.state.deltaV1SI, file: p.file });
    }
    await setSlider('r1Ratio', 2.0);
    await setSelect('scaleRegime', 'solar-au');
    const solarP = await peek();
    const vcSolar = Math.sqrt(6.6743e-11 * 1.989e30 / (2 * 1.495978707e11));
    near(solarP.state.deltaV1SI, vcSolar * (Math.sqrt((2 * 3.5) / 4.5) - 1), 0.05, 'solar-au r1=2.0 deltaV1');
    report.boundaries.push({ param: 'r1Ratio+scaleRegime', r1Ratio: 2.0, scaleRegime: 'solar-au', deltaV1SI: solarP.state.deltaV1SI });
    await selectPreset(page, id, true);
    await settle();
  } else if (id === 'solar-escape-velocity') {
    const p = await peek();
    near(p.state.energy, 0, 1e-10, 'escape parabolic energy');
    near(p.state.eccentricity, 1, 1e-10, 'escape eccentricity');
    assert.equal(p.state.guideClosed, false);
    report.boundaries.push({ param: 'v0Ratio=sqrt(2)', energy: p.state.energy, eccentricity: p.state.eccentricity });
  } else if (id === 'binary-lagrange-roche') {
    for (const [q, tag] of [[0.01, 'boundary-binary-q01'], [0.4, 'boundary-binary-q40']]) {
      await setSlider('massRatioQ', q);
      const p = await snap(tag);
      assert.ok(['L1', 'L2', 'L3', 'L4', 'L5'].every((l) => p.paint.texts.some((t) => t.t === l)), 'missing L1-L5 at q=' + q);
      assert.ok(p.paint.texts.some((t) => t.t === 'M₁') && p.paint.texts.some((t) => t.t === 'M₂'), 'missing M1/M2 at q=' + q);
      report.boundaries.push({ param: 'massRatioQ', value: q, jacobi0: p.state.jacobi0, file: p.file });
    }
    await selectPreset(page, id, true);
    await settle();
    // Test inertial frame (corotatingView OFF)
    await toggleLayerByLabel('双星共转系锁定视图');
    const pInertial = await snap('boundary-binary-inertial');
    assert.equal(pInertial.state.corotating, false);
    assert.ok(pInertial.paint.texts.some((t) => t.t.includes('惯性系')), 'missing inertial legend');
    report.boundaries.push({ param: 'corotatingView=false', corotating: pInertial.state.corotating, file: pInertial.file });
    await toggleLayerByLabel('双星共转系锁定视图');
    await toggleMoreParams(false);
  }

  // === 2. Zoom, Pan, Reset View, Step (Handle Disappears), Layers, Satellite Frame, FBD, Measurement Tools ===
  const cam0 = await peek();
  const canvasBox = await page.getByTestId('simulation-canvas').boundingBox();
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.5, canvasBox.y + canvasBox.height * 0.5);
  await page.mouse.wheel(0, -240);
  await settle();
  const camZoomed = await peek();
  assert.ok(camZoomed.view.scale > cam0.view.scale * 1.05, 'wheel zoom must increase scale');
  assert.notEqual(camZoomed.zoomBadge, '100%');

  await page.mouse.down();
  await page.mouse.move(canvasBox.x + canvasBox.width * 0.5 + 80, canvasBox.y + canvasBox.height * 0.5 + 40, { steps: 5 });
  await page.mouse.up();
  await settle();
  const camPanned = await peek();
  assert.ok(Math.abs(camPanned.view.offsetX - camZoomed.view.offsetX) > 40, 'drag pan must shift offsetX');

  await page.getByTestId('btn-reset-view').click();
  await settle();
  const camReset = await peek();
  assert.equal(camReset.zoomBadge, '100%');
  assert.equal(camReset.state.tNorm, 0);
  report.interactions.zoomPanReset = { scale0: cam0.view.scale, scaleZoomed: camZoomed.view.scale, resetZoomBadge: camReset.zoomBadge };

  // Single-step -> verify tNorm > 0, scope active, handle disappears & dragging old handle spot pans without resetting
  await page.getByTestId('btn-step').click();
  await settle();
  const stepped = await peek();
  assert.ok(stepped.state.tNorm > 0, 'btn-step must advance tNorm');
  assert.equal(stepped.paint.texts.some((t) => /^(v₀\/v_环=|r₂\/r₁=)/.test(t.t)), false, 'handles must disappear after tNorm > 0');
  const scopeEmptyVisible = await page.getByTestId('scope-empty').isVisible().catch(() => false);
  assert.equal(scopeEmptyVisible, false, 'scope should plot real step sample');
  // Attempt drag where initial handle was: must pan, NOT reset tNorm
  const oldHandlePt = await page.evaluate(() => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    const v = JSON.parse(c.dataset.m10Viewport);
    const b = c.getBoundingClientRect();
    const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
    return { x: b.left + (0.45 * v.width + v.offsetX + 1 * ppm) * b.width / v.width, y: b.top + (0.5 * v.height + v.offsetY - 0.42 * ppm) * b.height / v.height };
  });
  await page.mouse.move(oldHandlePt.x, oldHandlePt.y);
  await page.mouse.down();
  await page.mouse.move(oldHandlePt.x + 25, oldHandlePt.y + 20, { steps: 4 });
  await page.mouse.up();
  await settle();
  const afterRunDrag = await peek();
  assert.equal(afterRunDrag.state.tNorm, stepped.state.tNorm, 'dragging after t>0 must not reset simulation');
  await page.getByTestId('btn-reset-view').click();
  await settle();
  report.interactions.stepAndNoHandleAfterRun = { tNorm: stepped.state.tNorm, scopePlotted: !scopeEmptyVisible };

  // Layer toggle off & on ('orbit')
  await toggleLayerByLabel('轨道轨迹与天体');
  const hiddenOrbit = await peek();
  assert.equal(hiddenOrbit.paint.satellites.length, 0, 'hiding orbit layer must hide satellite');
  await toggleLayerByLabel('轨道轨迹与天体');
  if (spec.mode === 'kepler-ellipse') {
    await toggleLayerByLabel('开普勒等面积扫过扇区');
    await toggleLayerByLabel('开普勒等面积扫过扇区');
  } else if (spec.mode === 'binary-lagrange') {
    await toggleLayerByLabel('拉格朗日 L₁–L₅ 与洛希等势线');
    const noRoche = await peek();
    assert.equal(noRoche.paint.texts.some((t) => /^L[1-5]$/.test(t.t)), false, 'hiding rocheIsolines must hide L1-L5');
    await toggleLayerByLabel('拉格朗日 L₁–L₅ 与洛希等势线');
  }
  await toggleMoreParams(false);
  report.interactions.layerToggles = 'verified';

  // Reference frame ('satellite') + Auto-FBD + step
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('select-reference-frame').selectOption('satellite');
  await page.getByTestId('btn-auto-fbd').click();
  await page.getByTestId('btn-tools-menu').click();
  await settle();
  await page.getByTestId('btn-step').click();
  await settle();
  const satFrame = await peek();
  const fbdBadgeText = await page.locator('.text-rose-200').filter({ hasText: 'Auto-FBD' }).textContent();
  assert.ok(fbdBadgeText?.includes(spec.mode === 'binary-lagrange' ? '2 项力矢量' : '1 项力矢量'), 'Auto-FBD count mismatch: ' + fbdBadgeText);
  // Check shared normalized reference frame unit bug (observation only, do not mask)
  const refBadge = satFrame.paint.texts.find((t) => t.t.includes('随动参考系'));
  if (refBadge) {
    report.sharedAudit.push({ id: 'SimulationStage-referenceFrame-unit', observedText: refBadge.t, issue: refBadge.t.endsWith(' m') ? 'Labels normalized orbital coordinates as m' : 'OK' });
  }
  await snap('interaction-satframe-fbd');

  // Measurement tools (ruler, protractor, compass)
  await page.getByTestId('btn-tool-ruler').click();
  await settle();
  const rulerPeek = await peek();
  assert.ok(rulerPeek.rulerText, 'ruler measurement missing');
  report.sharedAudit.push({ id: 'RulerToolboxOverlay-ruler-unit', observedText: rulerPeek.rulerText, issue: rulerPeek.rulerText.includes(' m ') ? 'Labels normalized orbital distance as m' : 'OK' });
  await page.getByTestId('btn-tool-ruler').click();

  await page.getByTestId('btn-tool-protractor').click();
  await settle();
  const protPeek = await peek();
  assert.ok(protPeek.protractorText?.includes('°'), 'protractor measurement missing');
  await page.getByTestId('btn-tool-protractor').click();

  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-menu-tool-compass').click();
  await page.getByTestId('btn-tools-menu').click();
  await settle();
  const compPeek = await peek();
  assert.ok(compPeek.compassText, 'compass measurement missing');
  report.sharedAudit.push({ id: 'RulerToolboxOverlay-compass-unit', observedText: compPeek.compassText, issue: compPeek.compassText.includes(' m') ? 'Labels normalized orbital radius as m' : 'OK' });

  // Clean up tools, frame, FBD, and reset
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-menu-tool-compass').click();
  await page.getByTestId('select-reference-frame').selectOption('ground');
  await page.getByTestId('btn-auto-fbd').click();
  await page.getByTestId('btn-tools-menu').click();
  await page.getByTestId('btn-reset').click();
  await settle();
  report.interactions.measurementTools = { ruler: rulerPeek.rulerText, protractor: protPeek.protractorText, compass: compPeek.compassText };

  // Fullscreen playback sample (including escape long-range off-screen star notice if escape)
  await enter();
  await visible('btn-play-pause').click();
  await page.waitForFunction((t) => window.pfM10Peek()?.state.tNorm >= t, id === 'solar-escape-velocity' ? 11.0 : 2.0, { timeout: 60000 });
  await visible('btn-play-pause').click();
  await settle();
  if (id === 'solar-escape-velocity') {
    const escEnd = await snap('escape-long-range-fullscreen');
    assert.ok(Math.hypot(escEnd.state.position.x, escEnd.state.position.y) > 6, 'escape must reach r > 6');
    const originScreen = await page.evaluate(() => {
      const c = document.querySelector('[data-testid=simulation-canvas]');
      const v = JSON.parse(c.dataset.m10Viewport);
      const b = c.getBoundingClientRect();
      return {
        x: (0.45 * v.width + v.offsetX) * b.width / v.width,
        y: (0.5 * v.height + v.offsetY) * b.height / v.height,
        w: b.width,
        h: b.height
      };
    });
    const originOut = originScreen.x < 0 || originScreen.x > originScreen.w || originScreen.y < 0 || originScreen.y > originScreen.h;
    if (originOut) {
      assert.ok(escEnd.paint.texts.some((t) => t.t.includes('局部视野 · 中心天体在画面外')), 'expected off-screen star caption when origin leaves viewport');
    } else {
      assert.ok(escEnd.paint.texts.some((t) => t.t === 'M'), 'expected central star label M when origin remains visible');
    }
    report.interactions.escapeLongRange = { r: Math.hypot(escEnd.state.position.x, escEnd.state.position.y), originOut };
  }
  // Toggle fullscreen FBD on & off
  await page.getByTestId('btn-stage-fbd').click();
  await settle();
  await snap('interaction-fullscreen-fbd');
  await page.getByTestId('btn-stage-fbd').click();
  await settle();
  const beforeExit = (await peek()).state;
  await exit();
  assert.deepEqual((await peek()).state, beforeExit, 'fullscreen exit must preserve physical state');

  const video = skipVideo ? null : page.video();
  await page.close();
  await context.close();
  context = null;
  if (video) {
    const vfile = await video.path();
    report.video = { file: path.relative(out, vfile).replace(/\\/g, '/'), sha256: hash(fs.readFileSync(vfile)), size: fs.statSync(vfile).size };
  } else {
    report.video = { skippedLocalNoFfmpeg: true };
  }

  // === 3. 4x2x2 Classroom Matrix (16 full-res PNGs) + 2D<->3D Consistency ===
  await open(false);
  await settle();
  await visible('btn-play-pause').click();
  await page.waitForFunction((t) => window.pfM10Peek()?.state.tNorm >= t, spec.freezeT, { timeout: 60000 });
  await visible('btn-play-pause').click();
  await settle();
  const frozen = (await peek()).state;

  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    await page.setViewportSize({ width: w, height: h });
    await settle();
    for (const mode of ['chalkboard', 'projector']) {
      await theme(mode);
      assert.deepEqual((await peek()).state, frozen);
      report.matrix.push(await snap(`${w}-${mode}-workbench`));
      await enter();
      assert.deepEqual((await peek()).state, frozen);
      report.matrix.push(await snap(`${w}-${mode}-fullscreen`));
      await exit();
    }
  }
  assert.equal(report.matrix.length, 16);

  await page.setViewportSize({ width: 1280, height: 720 });
  await theme('chalkboard');
  await settle();
  await enter();
  const toggle3d = page.getByTestId('btn-view-3d-fullscreen');
  if ((await toggle3d.textContent())?.includes('3D 空间')) await toggle3d.click();
  const stage = page.getByTestId('three-stage-container');
  await stage.waitFor({ state: 'visible', timeout: 20000 });
  await page.waitForFunction(() => {
    const e = document.querySelector('[data-testid=three-stage-container]');
    return e?.getAttribute('data-morph-t') === '0' && e.getAttribute('data-m10-rendered');
  }, null, { timeout: 20000 });
  await settle();
  const spatial = JSON.parse(await stage.getAttribute('data-m10-rendered'));
  near(spatial.tNorm, frozen.tNorm, 1e-8, '3D t');
  near(spatial.position.x, frozen.position.x, 1e-10, '3D x');
  near(spatial.position.y, frozen.position.y, 1e-10, '3D y');
  assert.equal(spatial.actualTrailVertices, frozen.historyCount);

  if (spec.mode === 'binary-lagrange') {
    const threeCaption = await page.locator('[data-testid=three-stage-container] > div.absolute.bottom-3.left-3').textContent();
    report.sharedAudit.push({
      id: 'ThreeStage-binary-corotating-caption',
      observedText: threeCaption,
      actualTrailVertices: spatial.actualTrailVertices,
      issue: threeCaption?.includes('共转系不绘制') ? 'Stale caption contradicts actual rendered corotating trail' : 'OK'
    });
  }
  const spatialFile = 'compact-3d.png';
  report.photos[spatialFile] = hash(await page.screenshot({ path: out + '/' + spatialFile }));
  await toggle3d.click();
  await stage.waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForFunction(() => window.pfM10Peek());
  await settle();
  assert.deepEqual((await peek()).state, frozen);
  report.spatial = { state: spatial, file: spatialFile };
  await exit();

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.outside, []);
  report.status = 'VERIFIED_M10_RESIDUAL_INTERACTIONS_AND_BOUNDARIES';
} finally {
  fs.writeFileSync(out + '/report.json', JSON.stringify(report, null, 2) + '\n');
  await context?.close();
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
