import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser, selectPreset } from './visual-audit.mjs';

const install = () => {
  const proto = CanvasRenderingContext2D.prototype;
  const frames = new WeakMap();
  const isCanvas = (c) => c?.dataset?.testid === 'simulation-canvas';
  for (const op of ['fillRect', 'clearRect', 'stroke', 'fill', 'fillText']) {
    const orig = proto[op];
    proto[op] = function (...a) {
      if (isCanvas(this.canvas)) {
        const c = this.canvas;
        const m = this.getTransform();
        const b = c.getBoundingClientRect();
        const sx = b.width / c.width;
        const sy = b.height / c.height;
        const pt = (x, y) => [(m.a * x + m.c * y + m.e) * sx, (m.b * x + m.d * y + m.f) * sy];
        if ((op === 'fillRect' || op === 'clearRect') && a[0] === 0 && a[1] === 0 && Math.abs(a[2] * m.a - c.width) < 2 && Math.abs(a[3] * m.d - c.height) < 2) {
          frames.set(c, { texts: [], strokes: 0, fills: 0 });
        }
        const f = frames.get(c);
        if (f) {
          if (op === 'stroke') f.strokes += 1;
          if (op === 'fill') f.fills += 1;
          if (op === 'fillText') {
            const [t, x, y] = a;
            const mt = this.measureText(t);
            const leftOff = this.textAlign === 'center' ? mt.actualBoundingBoxLeft || mt.width / 2 : this.textAlign === 'right' ? mt.width : mt.actualBoundingBoxLeft;
            const rightOff = this.textAlign === 'center' ? mt.actualBoundingBoxRight || mt.width / 2 : this.textAlign === 'right' ? 0 : mt.actualBoundingBoxRight || mt.width;
            const asc = mt.actualBoundingBoxAscent || 10;
            const desc = mt.actualBoundingBoxDescent || 4;
            const ps = [pt(x - leftOff, y - asc), pt(x + rightOff, y - asc), pt(x - leftOff, y + desc), pt(x + rightOff, y + desc)];
            f.texts.push({
              t: String(t),
              font: this.font,
              color: String(this.fillStyle),
              l: Math.min(...ps.map((p) => p[0])),
              r: Math.max(...ps.map((p) => p[0])),
              u: Math.min(...ps.map((p) => p[1])),
              b: Math.max(...ps.map((p) => p[1]))
            });
          }
        }
      }
      return orig.apply(this, a);
    };
  }
  window.pfM04Peek = () => {
    const c = document.querySelector('[data-testid=simulation-canvas]');
    if (!c?.dataset.projectileRendered || !frames.has(c)) return null;
    const b = c.getBoundingClientRect();
    const f = frames.get(c);
    const overlays = Array.from(document.querySelectorAll('[data-testid=fullscreen-title],[data-testid=fullscreen-formula],[data-testid=fullscreen-controls],[data-testid=right-control-panel],[data-testid=floating-scope-dock]'))
      .filter((n) => n.getClientRects().length)
      .map((n) => {
        const q = n.getBoundingClientRect();
        return { id: n.dataset.testid, l: q.left - b.left, r: q.right - b.left, u: q.top - b.top, b: q.bottom - b.top };
      });
    const scopeEl = document.querySelector('[data-testid=floating-scope-dock] [data-sample-count], [data-sample-count]');
    const visBtn = (id) => Array.from(document.querySelectorAll(`[data-testid=${id}]`)).find((e) => e.getClientRects().length > 0) ?? null;
    const playBtn = visBtn('btn-play-pause');
    const stepBtn = visBtn('btn-step');
    return {
      state: JSON.parse(c.dataset.projectileRendered),
      view: JSON.parse(c.dataset.projectileViewport),
      auto: c.dataset.projectileAutoFit,
      paint: f,
      overlays,
      css: [b.width, b.height],
      theme: document.documentElement.dataset.theme,
      sampleCount: scopeEl?.dataset?.sampleCount ?? null,
      lastSampleT: scopeEl?.dataset?.lastSampleT ?? null,
      rulerText: document.querySelector('[data-testid=ruler-measurement]')?.textContent ?? null,
      protractorText: document.querySelector('[data-testid=protractor-measurement]')?.textContent ?? null,
      playAria: playBtn?.getAttribute('aria-label') ?? null,
      playDisabled: playBtn?.disabled ?? null,
      stepDisabled: stepBtn?.disabled ?? null
    };
  };
};

const rad = (d) => (d * Math.PI) / 180;
const near = (a, b, tol, msg) => assert.ok(Number.isFinite(a) && Math.abs(a - b) <= tol, `${msg}: ${JSON.stringify({ a, b, tol })}`);
const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.u, b.u) > 2;

const specs = {
  'flat-throw-onto-37deg': {
    type: 'incline',
    mode: 'incline-flat',
    T: (2 * 6 * Math.tan(rad(37))) / 9.8,
    midT: 0.48,
    layerText: { surface: '斜面', trajectory: null, construction: '中点' }
  },
  'semicircle-trough-hit': {
    type: 'lower-trough',
    mode: 'semicircle-trough',
    T: 0.7108892396092402,
    midT: 0.38,
    layerText: { surface: 'R=2.5 m', trajectory: null, construction: '中点' }
  },
  'oblique-safety-envelope': {
    type: 'floor',
    mode: 'safety-envelope',
    T: 1.207840819656846,
    midT: 0.62,
    layerText: { surface: '真空安全包络', trajectory: '同刻真空对照', construction: 'v₀' }
  },
  'oblique-escape-rim': {
    type: 'rim',
    mode: 'semicircle-trough',
    T: 0.5,
    midT: 0.26,
    layerText: { surface: 'R=1.0 m', trajectory: null, construction: 'v₀' }
  }
};

const id = process.argv[2];
const spec = specs[id];
assert.ok(spec, `Unknown M04 preset: ${id}`);

const dist = 'apps/web/dist';
const out = `artifacts/chat-hydrogen-m04/${id}`;
fs.mkdirSync(out, { recursive: true });

const hash = (b) => createHash('sha256').update(b).digest('hex');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const build = JSON.parse(fs.readFileSync(`${dist}/t02-build-provenance.json`, 'utf8'));
assert.equal(build.source, source, 'dist provenance source SHA mismatch');
const walk = (p) =>
  fs.readdirSync(p, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .flatMap((e) => {
      const f = path.join(p, e.name);
      return e.isDirectory() ? walk(f) : e.name === 't02-build-provenance.json' ? [] : [[path.relative(dist, f).replace(/\\/g, '/'), hash(fs.readFileSync(f))]];
    });
assert.equal(build.distSha256, hash(JSON.stringify(walk(dist))), 'distSha256 mismatch');
assert.equal(build.indexSha256, hash(fs.readFileSync(`${dist}/index.html`)), 'indexSha256 mismatch');

const skipVideo = process.env.PHYSFORGE_M04_NO_VIDEO === '1';
const report = {
  id,
  spec,
  source,
  build,
  photos: {},
  frames: [],
  matrix: [],
  interactions: {},
  errors: [],
  outside: [],
  status: 'IN_PROGRESS'
};

const { server, origin } = await startDistServer();
let browser, context, page;

try {
  browser = await launchBrowser();
  report.browser = browser.version();

  // === 1. Full playback, event bracketing, terminal lock, optional WebM ===
  context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    locale: 'zh-CN',
    serviceWorkers: 'block',
    ...(skipVideo ? {} : { recordVideo: { dir: `${out}/video`, size: { width: 1280, height: 720 } } })
  });
  await context.addInitScript(install);
  page = await context.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(`${origin}/`)) report.outside.push(req.url());
  });

  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const peek = () => page.evaluate(() => window.pfM04Peek());
  const visible = (testId) => page.locator(`[data-testid="${testId}"]:visible`);
  const enter = async () => { await page.getByTestId('btn-fullscreen-speech').click(); await settle(); };
  const exit = async () => { await page.getByTestId('btn-exit-fullscreen-speech').click(); await settle(); };
  const setTheme = async (target) => {
    if ((await page.locator('html').getAttribute('data-theme')) === target) return;
    const menu = page.getByTestId('btn-tools-menu');
    if (!(await page.getByTestId('tools-menu').isVisible())) await menu.click();
    await page.getByTestId('btn-theme').click();
    await page.waitForFunction((t) => document.documentElement.dataset.theme === t, target);
    if (await page.getByTestId('tools-menu').isVisible()) await menu.click();
    await settle();
  };
  const setSlider = async (key, value) => {
    await page.locator(`[data-testid="param-slider-${key}"]`).evaluate((el, v) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(v));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    await settle();
  };
  const snap = async (tag, opts = {}) => {
    const p = await peek();
    assert.ok(p && p.paint.strokes > 0 && p.paint.texts.length >= 2, `${tag} missing actual canvas paint`);
    const f = `${tag}.png`;
    report.photos[f] = hash(await page.screenshot({ path: `${out}/${f}` }));
    const issues = [];
    for (const q of p.paint.texts) {
      if (q.l < -0.5 || q.u < -0.5 || q.r > p.css[0] + 0.5 || q.b > p.css[1] + 0.5) issues.push(['CLIP', q.t, q]);
      for (const o of p.overlays) if (overlap(q, o)) issues.push(['OVERLAY', q.t, o.id]);
    }
    for (let i = 0; i < p.paint.texts.length; i++) {
      for (let j = i + 1; j < p.paint.texts.length; j++) {
        if (overlap(p.paint.texts[i], p.paint.texts[j])) issues.push(['TEXT', p.paint.texts[i].t, p.paint.texts[j].t]);
      }
    }
    if (!opts.allowIssues) assert.equal(issues.length, 0, `${tag} obstruction: ${JSON.stringify(issues)}`);
    return { ...p, issues, file: f };
  };

  await page.goto(`${origin}/PhysForge/?model=mech-projectile-coupling`);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page, id, true);
  await page.waitForFunction((m) => {
    const s = window.pfM04Peek()?.state;
    return s && s.t === 0 && s.mode === m && s.terminal === 0;
  }, spec.mode);
  await settle();

  report.initialWorkbench = await snap('compact-start-workbench');
  assert.equal(report.initialWorkbench.state.x, 0);
  assert.equal(report.initialWorkbench.state.y, 0);

  await enter();
  report.initialFullscreen = await snap('compact-start-fullscreen');

  await page.evaluate(() => {
    window.pfM04Frames = [];
    const tick = () => {
      const p = window.pfM04Peek();
      const a = window.pfM04Frames;
      if (p && (!a.length || a.at(-1).state.t !== p.state.t || a.at(-1).state.terminal !== p.state.terminal)) {
        a.push({ state: p.state, view: p.view });
      }
      if (!p?.state.terminal) window.pfM04RAF = requestAnimationFrame(tick);
    };
    tick();
  });

  await visible('btn-play-pause').click();
  await page.waitForFunction(() => window.pfM04Peek()?.state.terminal === 1, null, { timeout: 25000 });
  await settle();
  report.terminalFullscreen = await snap('compact-terminal-fullscreen');
  report.frames = await page.evaluate(() => {
    cancelAnimationFrame(window.pfM04RAF);
    return window.pfM04Frames;
  });

  const first = report.initialFullscreen.state;
  const event = report.terminalFullscreen.state;
  const before = report.frames.findLast((f) => f.state.terminal === 0 && f.state.t < event.t - 1e-9)?.state;
  assert.ok(report.frames.length >= 12 && before && before.t < event.t && event.t - before.t < 0.15, `missing pre-terminal frame: ${JSON.stringify({ len: report.frames.length, before, event })}`);
  assert.equal(event.landed, spec.type === 'rim' ? 0 : 1);

  if (spec.type === 'incline') {
    const tan = Math.tan(rad(37));
    assert.ok(before.y + tan * before.x > 0);
    near(event.y + tan * event.x, 0, 1e-6, 'incline y+xtan');
    near(event.t, spec.T, 1e-7, 'incline impact time');
    near(event.impactTime, event.t, 1e-7, 'impactTime');
  } else if (spec.type === 'lower-trough') {
    const R = 2.5;
    const wall = (s) => (s.x - R) ** 2 + s.y * s.y - R * R;
    assert.ok(before.y < 0 && wall(before) < 0 && event.y < 0);
    near(wall(event), 0, 1e-6, 'trough wall');
    near(event.t, spec.T, 1e-7, 'trough impact time');
    near(event.impactTime, event.t, 1e-7, 'impactTime');
  } else if (spec.type === 'floor') {
    assert.ok(before.y > 0);
    near(event.y, 0, 1e-6, 'floor impact y');
    for (const f of report.frames) {
      const s = f.state;
      assert.ok(s.y <= (first.speed ** 2) / (2 * 9.8) - (9.8 * s.x * s.x) / (2 * first.speed ** 2) + 1e-6, 'exceeded vacuum envelope');
    }
    assert.ok(event.kineticEnergy < first.kineticEnergy);
    near(event.impactTime, event.t, 1e-7, 'impactTime');
  } else {
    assert.ok(before.x < 2 && before.y > 0 && event.y > 0);
    near(event.x, 2, 1e-6, 'rim exit x=2R');
    near(event.t, 0.5, 1e-7, 'rim exit t');
    assert.ok(!('impactTime' in event));
  }

  // Camera stability during playback
  const jumps = report.frames.slice(1).map((f, i) => {
    const prev = report.frames[i];
    return {
      px: Math.hypot(f.view.offsetX - prev.view.offsetX, f.view.offsetY - prev.view.offsetY),
      scaleDiff: Math.abs(f.view.scale / prev.view.scale - 1)
    };
  });
  assert.equal(jumps.filter((j) => j.px > 12).length, 0, 'unexpected camera pan jump during playback');
  assert.ok(Math.max(...jumps.map((j) => j.scaleDiff), 0) < 1e-9, 'unexpected scale drift during playback');

  await exit();
  assert.deepEqual((await peek()).state, event);
  report.terminalWorkbench = await snap('compact-terminal-workbench');

  // Terminal lock check: step & play must not advance state or time
  assert.equal(report.terminalFullscreen.playDisabled, true, 'fullscreen terminal play remains enabled');
  assert.equal(report.terminalWorkbench.playDisabled, true, 'workbench terminal play remains enabled');
  assert.equal(report.terminalWorkbench.stepDisabled, true, 'workbench terminal step remains enabled');
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press('s');
  await page.keyboard.press('Space');
  await page.waitForTimeout(160);
  await settle();
  assert.deepEqual((await peek()).state, event, 'terminal lock violated after post-terminal step/play');

  await page.getByTestId('btn-reset').click();
  await page.waitForFunction(() => window.pfM04Peek()?.state.t === 0 && window.pfM04Peek()?.state.terminal === 0 && window.pfM04Peek()?.playDisabled === false && window.pfM04Peek()?.stepDisabled === false);
  report.terminalResetUnlocked = true;

  if (!skipVideo) {
    const video = page.video();
    await page.close();
    await context.close();
    context = null;
    const videoPath = await video.path();
    report.video = { file: path.relative(out, videoPath), sha256: hash(fs.readFileSync(videoPath)), size: fs.statSync(videoPath).size };
  } else {
    await page.close();
    await context.close();
    context = null;
  }

  // === 2. Mid-motion 4x2x2 matrix + interactions ===
  context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN', serviceWorkers: 'block' });
  await context.addInitScript(install);
  page = await context.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(`${origin}/`)) report.outside.push(req.url());
  });

  await page.goto(`${origin}/PhysForge/?model=mech-projectile-coupling`);
  await page.getByTestId('preset-select').waitFor();
  await selectPreset(page, id, true);
  await settle();

  await visible('btn-play-pause').click();
  await page.waitForFunction((t) => window.pfM04Peek()?.state.t >= t, spec.midT, { timeout: 20000 });
  await visible('btn-play-pause').click();
  await settle();
  const frozen = (await peek()).state;
  assert.ok(frozen.t > 0 && frozen.terminal === 0, `expected mid-motion state, got ${JSON.stringify(frozen)}`);

  for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160]]) {
    await page.setViewportSize({ width: w, height: h });
    await settle();
    for (const theme of ['chalkboard', 'projector']) {
      await setTheme(theme);
      assert.deepEqual((await peek()).state, frozen);
      const a = await snap(`${w}-${theme}-workbench`);
      report.matrix.push({ file: a.file, viewport: [w, h], theme, mode: 'workbench', issues: a.issues.length, texts: a.paint.texts.length });
      if (w === 3840) {
        const sizes = a.paint.texts.map((t) => parseFloat(t.font.match(/([0-9.]+)px/)?.[1] ?? '0'));
        assert.ok(Math.min(...sizes) >= 36, `4K font too small: ${JSON.stringify(sizes)}`);
      }
      await enter();
      assert.deepEqual((await peek()).state, frozen);
      const b = await snap(`${w}-${theme}-fullscreen`);
      report.matrix.push({ file: b.file, viewport: [w, h], theme, mode: 'fullscreen', issues: b.issues.length, texts: b.paint.texts.length });
      await exit();
      assert.deepEqual((await peek()).state, frozen);
    }
  }
  assert.equal(report.matrix.length, 16);

  // Interactions at 1280x720
  await page.setViewportSize({ width: 1280, height: 720 });
  await setTheme('chalkboard');
  await settle();

  // Zoom, pan, reset view
  const cam0 = await peek();
  const canvas = page.getByTestId('simulation-canvas');
  const box = await canvas.boundingBox();
  const mx = box.x + box.width * 0.35, my = box.y + box.height * 0.4;
  await page.mouse.move(mx, my);
  await page.mouse.wheel(0, -280);
  await settle();
  const zoomed = await peek();
  assert.ok(zoomed.view.scale > cam0.view.scale);
  await page.mouse.down();
  await page.mouse.move(mx + 45, my + 30, { steps: 6 });
  await page.mouse.up();
  await settle();
  const panned = await peek();
  assert.ok(Math.hypot(panned.view.offsetX - zoomed.view.offsetX, panned.view.offsetY - zoomed.view.offsetY) > 25);
  assert.equal(panned.auto, 'false');
  await page.getByTestId('btn-reset-view').click();
  await settle();
  assert.equal((await peek()).auto, 'true');
  assert.deepEqual((await peek()).state, frozen);

  // Layer toggles
  const details = page.locator('[data-testid=right-control-panel] details');
  if (!(await details.evaluate((el) => el.open))) await details.locator('summary').click();
  await settle();
  for (const [layerLabel, checkText] of [
    ['斜面/半圆槽与安全包络', spec.layerText.surface],
    ['抛体轨迹与真空对照', spec.layerText.trajectory],
    ['速度与真空几何构造', spec.layerText.construction]
  ]) {
    const cb = page.getByRole('checkbox', { name: layerLabel, exact: true });
    await cb.uncheck();
    await settle();
    if (checkText) assert.ok(!(await peek()).paint.texts.some((q) => q.t.includes(checkText)), `layer ${layerLabel} failed to hide ${checkText}`);
    await cb.check();
    await settle();
    if (checkText) assert.ok((await peek()).paint.texts.some((q) => q.t.includes(checkText)), `layer ${layerLabel} failed to restore ${checkText}`);
  }

  // FBD on both themes in fullscreen
  await enter();
  const fbdBtn = page.getByTestId('btn-stage-fbd');
  await fbdBtn.click();
  await settle();
  const fbdDark = await snap('compact-fbd-chalkboard');
  await exit();
  await setTheme('projector');
  await enter();
  const fbdLight = await snap('compact-fbd-projector');
  await fbdBtn.click();
  await exit();
  await setTheme('chalkboard');
  assert.ok(fbdDark.paint.texts.some((q) => q.t.includes('mg =')), 'missing FBD gravity label');

  assert.equal(fbdLight.paint.texts.find(q => q.t.includes('mg ='))?.color, '#92400e', 'projector gravity contrast');
  if (spec.type === 'floor') assert.equal(fbdLight.paint.texts.find(q => q.t.includes('f_空 ='))?.color, '#9d174d', 'projector drag contrast');

  // Comoving reference frame + ruler/protractor tools
  const ground = await peek();
  const toolsMenu = page.getByTestId('btn-tools-menu');
  const frameSel = page.getByTestId('select-reference-frame');
  await toolsMenu.click();
  await frameSel.selectOption('projectile-comoving');
  assert.equal(await frameSel.inputValue(), 'projectile-comoving');
  await toolsMenu.click(); await settle();
  const follow = await peek();
  assert.deepEqual(follow.state, ground.state, 'reference selection changed physical state');
  assert.ok(follow.paint.texts.some(t=>t.t.includes('随动参考系锁定:')), 'missing actual follow badge');
  near(follow.view.scale, ground.view.scale, 1e-9, 'follow entry scale');
  near(follow.view.offsetX, ground.view.offsetX, .01, 'follow entry x');
  near(follow.view.offsetY, ground.view.offsetY, .01, 'follow entry y');
  const followPpm = .24 * Math.min(follow.view.width, follow.view.height) * follow.view.scale;
  report.reference = { ground, follow };
  await snap('follow-entry', {allowIssues:true});
  await page.getByTestId('btn-step').click(); await settle();
  const followStep = await peek();
  near(followStep.state.t - ground.state.t, 1/60, 1e-6, 'follow step time');
  near(followStep.view.scale, follow.view.scale, 1e-9, 'follow step scale');
  near(followStep.view.offsetX + followPpm*followStep.state.x, follow.view.offsetX + followPpm*ground.state.x, .02, 'follow screen x');
  near(followStep.view.offsetY - followPpm*followStep.state.y, follow.view.offsetY - followPpm*ground.state.y, .02, 'follow screen y');
  report.reference.step = followStep;
  await snap('follow-step', {allowIssues:true});
  await toolsMenu.click(); await frameSel.selectOption('ground');
  assert.equal(await frameSel.inputValue(), 'ground');
  await toolsMenu.click(); await settle();
  const restored = await peek();
  assert.deepEqual(restored.state, followStep.state, 'ground restore changed physical state');
  assert.ok(!restored.paint.texts.some(t=>t.t.includes('随动参考系锁定:')));
  report.reference.restored = restored;
  await page.getByTestId('btn-tool-ruler').click();
  await settle();
  const rulerPeek = await peek();
  assert.ok(rulerPeek.rulerText && rulerPeek.rulerText.includes('m'), `unexpected ruler unit: ${rulerPeek.rulerText}`);
  await page.getByTestId('btn-tool-ruler').click();
  await page.getByTestId('btn-tool-protractor').click();
  await settle();
  const protPeek = await peek();
  assert.ok(protPeek.protractorText && protPeek.protractorText.includes('°'), `unexpected protractor unit: ${protPeek.protractorText}`);
  await page.getByTestId('btn-tool-protractor').click();
  await settle();

  // Speed selector + single step + oscilloscope sample sync + reset
  await selectPreset(page, id, true);
  await page.waitForFunction(() => window.pfM04Peek()?.state.t === 0);
  await settle();
  await page.getByLabel('播放倍速').selectOption('2');
  await page.getByTestId('btn-step').click();
  await settle();
  const afterStep = await peek();
  assert.ok(afterStep.state.t > 0);
  assert.ok(Number(afterStep.sampleCount) >= 2 && Math.abs(Number(afterStep.lastSampleT) - afterStep.state.t) < 1e-6);

  await page.getByTestId('btn-reset').click();
  await page.waitForFunction(() => window.pfM04Peek()?.state.t === 0);
  await settle();

  // Actual mouse hit, parameter commit and independent initial-state oracle.
  const initPeek = await peek();
  const box0 = await canvas.boundingBox();
  const ppm = .24 * Math.min(initPeek.view.width, initPeek.view.height) * initPeek.view.scale;
  const angle0 = Math.atan2(initPeek.state.vy, initPeek.state.vx);
  const v0Val = initPeek.state.speed;
  const range = v0Val*v0Val/9.8;
  const R = id==='oblique-escape-rim'?1:2.5;
  const maxX = spec.mode==='incline-flat'?2*range*Math.tan(rad(37)):spec.mode==='semicircle-trough'?2*R:range;
  const minY = spec.mode==='incline-flat'?-maxX*Math.tan(rad(37)):spec.mode==='semicircle-trough'?-R:0;
  const maxY = spec.mode==='incline-flat'?0:spec.mode==='semicircle-trough'?range*Math.sin(angle0)**2/2:range/2;
  const rawSpan = Math.max(maxX,maxY-minY);
  const span = Math.max(.05,(maxX+.32*rawSpan)/1.30,(maxY-minY+.34*rawSpan)/1.33);
  const k = .13*span/v0Val;
  const ox = box0.x+.45*initPeek.view.width+initPeek.view.offsetX;
  const oy = box0.y+.5*initPeek.view.height+initPeek.view.offsetY;
  const sx=ox+k*initPeek.state.vx*ppm,sy=oy-k*initPeek.state.vy*ppm;
  const vTarget=v0Val+1.5;
  const aTarget=spec.mode==='incline-flat'?0:Math.round(angle0*180/Math.PI)+5;
  const tx=ox+k*vTarget*Math.cos(rad(aTarget))*ppm,ty=oy-k*vTarget*Math.sin(rad(aTarget))*ppm;
  await page.mouse.move(sx,sy);await settle();
  assert.equal(await canvas.evaluate(el=>el.style.cursor),'pointer','launch handle not hit');
  const hover=await peek();
  assert.ok(hover.paint.texts.some(t=>t.t===`v₀=${v0Val.toFixed(1)} m/s`),'actual handle hover text missing');
  await snap('launch-handle-hover',{allowIssues:true});
  await page.mouse.down();
  await page.mouse.move(tx,ty);
  await page.mouse.up();await settle();
  const dragged=await peek();
  near(Number(await page.getByTestId('param-slider-v0').inputValue()),vTarget,1e-9,'dragged slider v0');
  near(dragged.state.speed,vTarget,1e-8,'dragged actual initial speed');
  near(dragged.state.vx,vTarget*Math.cos(rad(aTarget)),1e-8,'dragged vx');
  near(dragged.state.vy,vTarget*Math.sin(rad(aTarget)),1e-8,'dragged vy');
  assert.equal(dragged.state.t,0);
  if(spec.mode!=='incline-flat')near(Number(await page.getByTestId('param-slider-launchAngleDeg').inputValue()),aTarget,1e-9,'dragged angle slider');
  report.handle={initial:initPeek.state,hover: [sx,sy],target:[tx,ty],vTarget,aTarget,dragged:dragged.state};
  await page.mouse.move(1,1);await settle();
  await snap('launch-handle-result');
  // Non-default parameter boundary
  await setSlider('v0', 10);
  await setSlider('dragCoeff', 0.16);
  const paramPeek = await peek();
  assert.ok(paramPeek.state.t === 0);
  near(paramPeek.state.speed,10,1e-8,'actual nondefault initial speed');
  near(Number(await page.getByTestId('param-slider-dragCoeff').inputValue()),.16,1e-9,'actual drag slider');
  report.nondefault={state:paramPeek.state,dragCoeff:Number(await page.getByTestId('param-slider-dragCoeff').inputValue())};
  if (spec.mode === 'safety-envelope') {
    await setSlider('launchAngleDeg', 0);
    await visible('btn-play-pause').click();
    await page.waitForFunction(() => window.pfM04Peek()?.state.terminal === 1, null, { timeout: 5000 });
    assert.equal((await peek()).state.t, 0, 'horizontal launch from ground must have zero free flight');
  }

  report.interactions = {
    zoomPanReset: true,
    layersToggled: 3,
    fbdChalkboardIssues: fbdDark.issues,
    fbdProjectorIssues: fbdLight.issues,
    rulerText: rulerPeek.rulerText,
    protractorText: protPeek.protractorText,
    singleStepSync: true,
    handleAndParamChecked: true,
    actualReferenceStepChecked: true
  };

  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.outside, []);
  report.status = 'M04_LOCAL_OR_CLOUD_MATRIX_VERIFIED';
} finally {
  fs.writeFileSync(`${out}/report.json`, `${JSON.stringify(report, null, 2)}\n`);
  await context?.close();
  await browser?.close();
  await new Promise((r) => server.close(r));
}
