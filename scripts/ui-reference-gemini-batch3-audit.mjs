import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const auditRuntimePath = process.env.PHYSFORGE_VISUAL_AUDIT_MODULE_PATH?.trim();
const { startDistServer } = await import(auditRuntimePath
  ? pathToFileURL(auditRuntimePath).href
  : new URL('./visual-audit.mjs', import.meta.url).href);

const PACKAGES = {
  A: [
    { id: 'mech-kinematics-chase', code: 'M01', evolving: true },
    { id: 'astro-orbital-mechanics', code: 'M10', evolving: true },
    { id: 'mech-shm-resonance', code: 'M11', evolving: true },
    { id: 'em-capacitor-millikan', code: 'E02', evolving: true },
    { id: 'em-lc-rlc-oscillation', code: 'E09', evolving: true },
    { id: 'stse-em-devices-suite', code: 'S02', evolving: true },
    { id: 'stse-gravity-assist-rendezvous', code: 'S04', evolving: true },
    { id: 'modern-nuclear-recoil-decay', code: 'N03', evolving: true }
  ],
  B: [
    { id: 'modern-photoelectric-compton', code: 'N01', evolving: false },
    { id: 'modern-rutherford-bohr', code: 'N02', evolving: true },
    { id: 'optics-wave-interference', code: 'O01', evolving: false },
    { id: 'stse-tokamak-magnetic-mirror', code: 'S01', evolving: true },
    { id: 'wave-vibration-coupling', code: 'W01', evolving: true },
    { id: 'wave-2d-ripple-fdtd', code: 'W02', evolving: true }
  ],
  C: [
    { id: 'mech-dynamic-equilibrium', code: 'M02', evolving: false },
    { id: 'mech-constrained-velocity', code: 'M03', evolving: true },
    { id: 'mech-conical-turntable', code: 'M07', evolving: true },
    { id: 'em-ac-generator-rms', code: 'E07', evolving: true },
    { id: 'em-transformer-grid', code: 'E08', evolving: false }
  ]
};

const ALL_MODELS = [...PACKAGES.A, ...PACKAGES.B, ...PACKAGES.C];

const VIEWPORTS = [
  { tag: '1024x571', width: 1024, height: 571, dpr: 1, theme: 'chalkboard' },
  { tag: '1920x1080', width: 1920, height: 1080, dpr: 1, theme: 'chalkboard' },
  { tag: '3840x2160', width: 3840, height: 2160, dpr: 1, theme: 'chalkboard' },
  { tag: '390x844', width: 390, height: 844, dpr: 2, theme: 'chalkboard' },
  { tag: '1920x1080-projector', width: 1920, height: 1080, dpr: 1, theme: 'projector' }
];

const tagArg = process.argv.find((a) => a.startsWith('--tag='))?.split('=')[1] ?? 'audit';
const pkgArg = process.argv.find((a) => a.startsWith('--pkg='))?.split('=')[1]?.toUpperCase() ?? null;
const modelFilter = process.argv.find((a) => a.startsWith('--models='))?.split('=')[1]?.split(',').filter(Boolean) ?? null;
const vpFilter = process.argv.find((a) => a.startsWith('--vp='))?.split('=')[1]?.split(',').filter(Boolean) ?? null;
const defaultOnly = process.argv.includes('--default-only');
const outDirArg = process.argv.find((a) => a.startsWith('--out-dir='))?.slice('--out-dir='.length);

const lunaOutRoot = path.resolve('artifacts/ui-reference-luna-batch3-audit');
const outDir = outDirArg ? path.resolve(outDirArg) : path.resolve('artifacts/ui-reference-gemini-batch3-audit', tagArg);
if (outDirArg) {
  const relative = path.relative(lunaOutRoot, outDir);
  if (relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(`--out-dir must be a child of ${lunaOutRoot}`);
  }
}
fs.mkdirSync(outDir, { recursive: true });

const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const hash = (buf) => createHash('sha256').update(buf).digest('hex');

const report = {
  tag: tagArg,
  pkg: pkgArg ?? 'CUSTOM',
  sourceSha,
  capturedAt: new Date().toISOString(),
  note: 'Headless stateless Chromium desktop browser verification against built /PhysForge/ bundle (zero user browser profile, zero external network requests, full DOM option inventory, explicit html[data-theme] assertion, DPR-normalized CSS bounding boxes, and genuine state progression checks).',
  rows: [],
  errors: []
};

async function launchIsolatedChrome() {
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  assert.ok(executablePath && fs.existsSync(executablePath), 'Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH to an installed Chrome/Chromium executable; this audit does not launch Edge or use a user profile.');
  const playwrightModulePath = process.env.PHYSFORGE_PLAYWRIGHT_MODULE_PATH?.trim();
  const { chromium } = await import(playwrightModulePath
    ? pathToFileURL(playwrightModulePath).href
    : 'playwright');
  return chromium.launch({ executablePath, headless: true });
}

const writeReport = () => fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

async function ensureRightPanelOpen(page, wantOpen) {
  const panel = page.getByTestId('right-control-panel');
  const isVisible = await panel.isVisible();
  if (isVisible === wantOpen) return;
  const toolsBtn = page.getByTestId('btn-tools-menu');
  await toolsBtn.click();
  const toggleBtn = page.getByTestId('btn-tools-parameter-panel');
  await toggleBtn.waitFor({ state: 'visible' });
  await toggleBtn.click();
  // Close tools menu if still open
  const menu = page.getByTestId('tools-menu');
  if (await menu.isVisible()) {
    await toolsBtn.click();
  }
  if (wantOpen) {
    await panel.waitFor({ state: 'visible' });
  } else {
    await panel.waitFor({ state: 'hidden' });
  }
}

async function applyTheme(page, targetTheme) {
  const current = await page.evaluate(() => document.documentElement.dataset.theme ?? 'chalkboard');
  if (current !== targetTheme) {
    const toolsBtn = page.getByTestId('btn-tools-menu');
    await toolsBtn.click();
    const themeBtn = page.getByTestId('btn-theme');
    await themeBtn.waitFor({ state: 'visible' });
    await themeBtn.click();
    const menu = page.getByTestId('tools-menu');
    if (await menu.isVisible()) {
      await toolsBtn.click();
    }
  }
  const actualTheme = await page.evaluate(() => document.documentElement.dataset.theme ?? null);
  assert.equal(actualTheme, targetTheme, `Expected html[data-theme]="${targetTheme}", got "${actualTheme}"`);
  return actualTheme;
}

async function captureFrame(page, prefix, theme) {
  const isS01 = await page.evaluate(() => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === 'stse-tokamak-magnetic-mirror');
  if (isS01) {
    await page.waitForFunction(() => {
      const stage = document.querySelector('[data-testid="three-stage-container"]');
      const rendered = stage?.dataset.s01Rendered;
      const camera = stage?.dataset.s01CameraPose;
      // ThreeStage only applies its exact geometry fit once the 2D→3D camera
      // tween has finished and morphT is exactly zero.
      return !!rendered && !!camera && Number(stage?.dataset.morphT) === 0;
    }, undefined, { timeout: 15000 });
  }
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="simulation-canvas"]');
    const three = document.querySelector('[data-testid="three-stage-container"] canvas');
    const surface = c ?? three;
    return !!surface && surface.width > 0 && surface.height > 0 && surface.getBoundingClientRect().width > 0;
  }, undefined, { timeout: 15000 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const geom = await page.evaluate(() => {
    const rect = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      if (r.width <= 0 || r.height <= 0 || s.display === 'none' || s.visibility === 'hidden') return null;
      return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    const canvas = document.querySelector('[data-testid="simulation-canvas"]')
      ?? document.querySelector('[data-testid="three-stage-container"] canvas');
    const threeStage = document.querySelector('[data-testid="three-stage-container"]');
    const maskIds = [
      'topbar',
      'left-catalog-rail',
      'right-control-panel',
      'floating-scope-dock',
      'stage-tool-dock',
      'fullscreen-title',
      'fullscreen-formula',
      'fullscreen-controls'
    ];
    const masks = maskIds
      .map((id) => ({ id, ...rect(document.querySelector(`[data-testid="${id}"]`)) }))
      .filter((r) => r.w > 0);
    return {
      htmlTheme: document.documentElement.dataset.theme ?? null,
      modelId: document.querySelector('[data-testid="app-shell"]')?.dataset.modelId ?? null,
      presetId: document.querySelector('[data-testid="preset-select"]')?.value ?? null,
      canvas: rect(canvas),
      backing: canvas ? { width: canvas.width, height: canvas.height } : null,
      renderer: canvas?.closest('[data-testid="three-stage-container"]') ? 'three3d' : 'canvas2d',
      threeStage: threeStage ? {
        rendered: threeStage.dataset.s01Rendered ? JSON.parse(threeStage.dataset.s01Rendered) : null,
        cameraPose: threeStage.dataset.s01CameraPose ? JSON.parse(threeStage.dataset.s01CameraPose) : null,
        autoFit: threeStage.dataset.s01AutoFit ?? null,
        orbitPhase: threeStage.dataset.s01OrbitPhase ?? null,
        morphT: threeStage.dataset.morphT ?? null,
        screenBounds: threeStage.dataset.s01ScreenBounds ? JSON.parse(threeStage.dataset.s01ScreenBounds) : null
      } : null,
      dpr: window.devicePixelRatio,
      zoom: document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null,
      masks,
      dataset: canvas ? { ...canvas.dataset } : {}
    };
  });
  assert.ok(geom.canvas, 'simulation-canvas missing');
  const fileName = `${prefix}.png`;
  const filePath = path.join(outDir, fileName);
  const bytes = await page.screenshot({ path: filePath, animations: 'disabled', timeout: 20000 });

  const metrics = await page.evaluate(async ({ pngBase64, geom, isProjector }) => {
    const raw = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
    const blob = new Blob([raw], { type: 'image/png' });
    const im = await createImageBitmap(blob);
    const dpr = Math.max(1, geom.dpr || 1);
    const cssWidth = im.width / dpr;
    const scale = Math.min(1, 1280 / im.width);
    const c = document.createElement('canvas');
    c.width = Math.round(im.width * scale);
    c.height = Math.round(im.height * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, c.width, c.height);
    im.close();
    const cssScale = c.width / cssWidth;
    const pix = ctx.getImageData(0, 0, c.width, c.height).data;
    const histX = new Uint32Array(c.width);
    const histY = new Uint32Array(c.height);
    let fg = 0;
    let avail = 0;
    let minAvailX = c.width, maxAvailX = 0, minAvailY = c.height, maxAvailY = 0;
    const contains = (r, px, py, margin = 0) =>
      px >= r.x - margin && px < r.x + r.w + margin && py >= r.y - margin && py < r.y + r.h + margin;

    for (let y = 0; y < c.height; y++) {
      for (let x = 0; x < c.width; x++) {
        const px = (x + 0.5) / cssScale;
        const py = (y + 0.5) / cssScale;
        if (!contains(geom.canvas, px, py) || geom.masks.some((m) => contains(m, px, py, 2))) continue;
        avail++;
        if (x < minAvailX) minAvailX = x;
        if (x > maxAvailX) maxAvailX = x;
        if (y < minAvailY) minAvailY = y;
        if (y > maxAvailY) maxAvailY = y;
        const k = 4 * (y * c.width + x);
        const r = pix[k], g = pix[k + 1], b = pix[k + 2];
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        const isFg = isProjector
          ? (lum < 215 || sat >= 36)
          : (lum >= 66 || (sat >= 36 && Math.max(r, g, b) >= 65));
        if (!isFg) continue;
        fg++;
        histX[x]++;
        histY[y]++;
      }
    }
    if (!fg || !avail) return { fg, avail, empty: true };
    const quantile = (hist, f) => {
      let acc = 0;
      for (let i = 0; i < hist.length; i++) {
        acc += hist[i];
        if (acc >= fg * f) return i;
      }
      return hist.length - 1;
    };
    const x0 = quantile(histX, 0.02);
    const x1 = quantile(histX, 0.98);
    const y0 = quantile(histY, 0.02);
    const y1 = quantile(histY, 0.98);
    const availW = Math.max(1, maxAvailX - minAvailX + 1);
    const availH = Math.max(1, maxAvailY - minAvailY + 1);
    return {
      fg,
      avail,
      density: Number((fg / avail).toFixed(4)),
      availCss: {
        left: Number((minAvailX / cssScale).toFixed(1)),
        top: Number((minAvailY / cssScale).toFixed(1)),
        right: Number((maxAvailX / cssScale).toFixed(1)),
        bottom: Number((maxAvailY / cssScale).toFixed(1)),
        width: Number((availW / cssScale).toFixed(1)),
        height: Number((availH / cssScale).toFixed(1))
      },
      fgBboxCss: {
        left: Number((x0 / cssScale).toFixed(1)),
        top: Number((y0 / cssScale).toFixed(1)),
        right: Number((x1 / cssScale).toFixed(1)),
        bottom: Number((y1 / cssScale).toFixed(1)),
        width: Number(((x1 - x0 + 1) / cssScale).toFixed(1)),
        height: Number(((y1 - y0 + 1) / cssScale).toFixed(1))
      },
      occupancyX: Number(((x1 - x0 + 1) / availW).toFixed(4)),
      occupancyY: Number(((y1 - y0 + 1) / availH).toFixed(4)),
      occupancyArea: Number((((x1 - x0 + 1) * (y1 - y0 + 1)) / (availW * availH)).toFixed(4))
    };
  }, { pngBase64: bytes.toString('base64'), geom, isProjector: theme === 'projector' });

  return { file: fileName, sha256: hash(bytes), geom, metrics };
}

async function getRenderedProgress(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('[data-testid="three-stage-container"]');
    if (stage?.dataset.s01Rendered) {
      const rendered = JSON.parse(stage.dataset.s01Rendered);
      return { renderer: 'three3d', t: rendered.t, position: rendered.position, trailLength: rendered.trailLength };
    }
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const modelId = document.querySelector('[data-testid="app-shell"]')?.dataset.modelId;
    if (modelId === 'wave-vibration-coupling' && canvas.dataset.waveRendered) {
      const rendered = JSON.parse(canvas.dataset.waveRendered);
      return { renderer: 'canvas2d', modelId, t: rendered.t, probeY: rendered.probeY, historyLast: rendered.historyLast };
    }
    if (modelId === 'wave-2d-ripple-fdtd' && canvas.dataset.rippleRendered) {
      const rendered = JSON.parse(canvas.dataset.rippleRendered);
      return { renderer: 'canvas2d', modelId, t: rendered.t, fieldTime: rendered.fieldTime,
        stepsRun: rendered.stepsRun, geometryValid: rendered.geometryValid };
    }
    return { renderer: 'canvas2d', modelId, pixels: canvas.toDataURL('image/png') };
  });
}

async function exercisePhysicsParameter(page, modelCode) {
  const spec = modelCode === 'W01'
    ? { key: 'amplitude', dataKey: 'waveRendered', stateKey: 'amplitude' }
    : modelCode === 'W02'
      ? { key: 'wavelengthCells', dataKey: 'rippleRendered', stateKey: 'wavelengthCells' }
      : null;
  if (!spec) return null;
  const slider = page.getByTestId(`param-slider-${spec.key}`);
  await slider.waitFor({ state: 'visible' });
  const before = Number(await slider.inputValue());
  await slider.focus();
  await slider.press('ArrowRight');
  await page.waitForFunction(({ key, original }) => {
    const el = document.querySelector(`[data-testid="param-slider-${key}"]`);
    return el instanceof HTMLInputElement && Number(el.value) !== original;
  }, { key: spec.key, original: before });
  const changed = Number(await slider.inputValue());
  const readRendered = async () => page.evaluate((dataKey) => {
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
    if (!(canvas instanceof HTMLCanvasElement)) return null;
    const raw = canvas.dataset[dataKey];
    return raw ? JSON.parse(raw) : null;
  }, spec.dataKey);
  const renderedAfter = await readRendered();
  assert.equal(renderedAfter?.[spec.stateKey], changed, `${modelCode} slider did not update the actual rendered parameters`);
  await slider.press('ArrowLeft');
  await page.waitForFunction(({ key, original }) => {
    const el = document.querySelector(`[data-testid="param-slider-${key}"]`);
    return el instanceof HTMLInputElement && Number(el.value) === original;
  }, { key: spec.key, original: before });
  const renderedRestored = await readRendered();
  assert.equal(renderedRestored?.[spec.stateKey], before, `${modelCode} slider restore did not restore rendered parameters`);
  return { parameter: spec.key, before, changed, restored: before, renderedAfter: renderedAfter?.[spec.stateKey] };
}

async function discoverDomPresets(browser, origin, modelId) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', locale: 'zh-CN' });
  const page = await ctx.newPage();
  try {
    const url = new URL('/PhysForge/', origin);
    url.searchParams.set('model', modelId);
    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 18000 });
    await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, modelId);
    await ensureRightPanelOpen(page, true);
    const select = page.getByTestId('preset-select');
    await select.waitFor({ state: 'visible' });
    const options = await select.evaluate((el) =>
      Array.from(el.options).map((o) => ({ value: o.value, label: (o.textContent ?? '').trim() }))
    );
    assert.ok(options.length > 0, `${modelId} has no preset options in DOM`);
    return options;
  } finally {
    await ctx.close();
  }
}

let browser, server;
try {
  const served = await startDistServer();
  server = served.server;
  browser = await launchIsolatedChrome();
  const baseModels = pkgArg && PACKAGES[pkgArg] ? PACKAGES[pkgArg] : ALL_MODELS;
  const models = modelFilter
    ? baseModels.filter((m) => modelFilter.includes(m.code) || modelFilter.includes(m.id))
    : baseModels;

  const activeViewports = vpFilter ? VIEWPORTS.filter((v) => vpFilter.includes(v.tag)) : VIEWPORTS;
  for (const mod of models) {
    const domPresets = await discoverDomPresets(browser, served.origin, mod.id);
    const presetList = defaultOnly ? [domPresets[0]] : domPresets;
    for (let pIdx = 0; pIdx < presetList.length; pIdx++) {
      const preset = presetList[pIdx];
      const presetId = preset.value;
      for (const vp of activeViewports) {
        const row = {
          code: mod.code,
          model: mod.id,
          preset: presetId,
          presetLabel: preset.label,
          domPresetCount: domPresets.length,
          viewport: vp.tag,
          theme: vp.theme,
          frames: {},
          issues: []
        };
        report.rows.push(row);
        const ctx = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.dpr,
          serviceWorkers: 'block',
          locale: 'zh-CN'
        });
        const page = await ctx.newPage();
        page.setDefaultTimeout(12000);
        page.on('pageerror', (e) => row.issues.push('pageerror:' + e.message));
        page.on('request', (r) => {
          if (/^https?:/.test(r.url()) && !r.url().startsWith(served.origin + '/')) {
            row.issues.push('external:' + r.url());
          }
        });
        try {
          const url = new URL('/PhysForge/', served.origin);
          url.searchParams.set('model', mod.id);
          await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 18000 });
          await page.waitForFunction((id) => document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, mod.id);

          const actualTheme = await applyTheme(page, vp.theme);
          row.verifiedHtmlTheme = actualTheme;

          const isNarrow = vp.width < 768;
          await ensureRightPanelOpen(page, true);
          const select = page.getByTestId('preset-select');
          await select.waitFor({ state: 'visible' });
          const curVal = await select.inputValue();
          if (curVal !== presetId) {
            await select.selectOption(presetId);
          }
          const verifiedPreset = await select.inputValue();
          assert.equal(verifiedPreset, presetId, `${mod.code} failed to select preset ${presetId}, got ${verifiedPreset}`);
          if (isNarrow) {
            await ensureRightPanelOpen(page, false);
          }

          const basePrefix = `${mod.code}_${presetId}_${vp.tag}`;
          row.frames.studio = await captureFrame(page, `${basePrefix}__studio`, vp.theme);

          if (vp.tag === '1920x1080' && pIdx === 0) {
            row.parameterInteraction = await exercisePhysicsParameter(page, mod.code);
            const canvasBox = row.frames.studio.geom.canvas;
            const cx = canvasBox.x + canvasBox.w * 0.45;
            const cy = canvasBox.y + canvasBox.h * 0.45;
            const isS01 = mod.code === 'S01';
            if (isS01) {
              const cameraBefore = row.frames.studio.geom.threeStage?.cameraPose;
              assert.ok(cameraBefore, 'S01 has no rendered Three.js camera pose before manual interaction');
              assert.equal(row.frames.studio.geom.threeStage?.autoFit, 'true', 'S01 should begin in automatic framing');
              row.interactive = { renderer: 'three3d', cameraBefore };
              await page.evaluate(() => {
                const stage = document.querySelector('[data-testid="three-stage-container"]');
                const events = [];
                const orbitPhases = [stage?.dataset.s01OrbitPhase ?? null];
                window.__physforgeS01InputEvents = events;
                window.__physforgeS01OrbitPhases = orbitPhases;
                const observer = new MutationObserver(() => orbitPhases.push(stage?.dataset.s01OrbitPhase ?? null));
                if (stage) observer.observe(stage, { attributes: true, attributeFilter: ['data-s01-orbit-phase'] });
                window.__physforgeS01OrbitObserver = observer;
                for (const type of ['pointerdown', 'pointermove', 'pointerup', 'wheel']) {
                  window.addEventListener(type, (event) => events.push({
                    type,
                    x: Math.round(event.clientX),
                    y: Math.round(event.clientY),
                    button: 'button' in event ? event.button : null,
                    target: event.target instanceof Element ? event.target.closest('[data-testid]')?.getAttribute('data-testid') ?? event.target.tagName : null
                  }), true);
                }
              });
              await page.mouse.move(cx, cy);
              await page.mouse.down();
              await page.mouse.move(cx + 42, cy - 28, { steps: 4 });
              await page.mouse.up();
              await page.mouse.wheel(0, -180);
              try {
                await page.waitForFunction((before) => {
                  const stage = document.querySelector('[data-testid="three-stage-container"]');
                  if (!stage?.dataset.s01CameraPose) return false;
                  const phases = window.__physforgeS01OrbitPhases ?? [];
                  return stage.dataset.s01AutoFit === 'false'
                    && phases.some((phase) => phase && phase !== 'idle')
                    && stage.dataset.s01OrbitPhase === 'idle'
                    && stage.dataset.s01CameraPose !== JSON.stringify(before);
                }, cameraBefore, { timeout: 8000 });
              } catch (err) {
                const diagnostic = await page.evaluate(() => {
                  const stage = document.querySelector('[data-testid="three-stage-container"]');
                  return {
                    autoFit: stage?.dataset.s01AutoFit ?? null,
                    orbitPhase: stage?.dataset.s01OrbitPhase ?? null,
                    cameraPose: stage?.dataset.s01CameraPose ? JSON.parse(stage.dataset.s01CameraPose) : null,
                    inputEvents: window.__physforgeS01InputEvents ?? [],
                    orbitPhases: window.__physforgeS01OrbitPhases ?? []
                  };
                });
                throw new Error(`S01 manual camera input did not change the rendered pose: ${JSON.stringify(diagnostic)}; ${String(err)}`);
              }
              const cameraAfter = await page.evaluate(() => {
                const stage = document.querySelector('[data-testid="three-stage-container"]');
                return stage?.dataset.s01CameraPose ? JSON.parse(stage.dataset.s01CameraPose) : null;
              });
              const inputEvidence = await page.evaluate(() => {
                window.__physforgeS01OrbitObserver?.disconnect();
                return {
                  inputEvents: window.__physforgeS01InputEvents ?? [],
                  orbitPhases: window.__physforgeS01OrbitPhases ?? []
                };
              });
              row.interactive.inputEvents = inputEvidence.inputEvents;
              row.interactive.orbitPhases = inputEvidence.orbitPhases;
              row.interactive.cameraAfterManual = cameraAfter;
              assert.ok(cameraAfter, 'S01 did not publish the manually rendered camera pose');
              assert.notDeepEqual(cameraAfter, cameraBefore, 'S01 ignored manual orbit/zoom input');
              try {
                await page.waitForFunction(() => document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01OrbitPhase === 'idle', undefined, { timeout: 8000 });
              } catch (err) {
                const diagnostic = await page.evaluate(() => {
                  const stage = document.querySelector('[data-testid="three-stage-container"]');
                  return { autoFit: stage?.dataset.s01AutoFit ?? null, orbitPhase: stage?.dataset.s01OrbitPhase ?? null };
                });
                throw new Error(`S01 camera damping did not settle: ${JSON.stringify(diagnostic)}; ${String(err)}`);
              }
              await page.waitForTimeout(250);
              const cameraHeld = await page.evaluate(() => {
                const stage = document.querySelector('[data-testid="three-stage-container"]');
                return stage?.dataset.s01CameraPose ? JSON.parse(stage.dataset.s01CameraPose) : null;
              });
              assert.deepEqual(cameraHeld, cameraAfter, 'S01 manual camera pose drifted after controls settled');
              assert.equal(await page.evaluate(() => document.querySelector('[data-testid="three-stage-container"]')?.dataset.s01AutoFit), 'false');
              const resetViewBtn = page.getByTestId('btn-reset-view');
              let cameraAfterReset = null;
              if (await resetViewBtn.isVisible()) {
                await resetViewBtn.click();
                try {
                  await page.waitForFunction(() => {
                    const stage = document.querySelector('[data-testid="three-stage-container"]');
                    return stage?.dataset.s01OrbitPhase === 'idle' && stage.dataset.s01AutoFit === 'true';
                  }, undefined, { timeout: 8000 });
                } catch (err) {
                  const diagnostic = await page.evaluate(() => {
                    const stage = document.querySelector('[data-testid="three-stage-container"]');
                    return { autoFit: stage?.dataset.s01AutoFit ?? null, orbitPhase: stage?.dataset.s01OrbitPhase ?? null };
                  });
                  throw new Error(`S01 reset view did not restore automatic camera ownership: ${JSON.stringify(diagnostic)}; ${String(err)}`);
                }
                cameraAfterReset = await page.evaluate(() => {
                  const stage = document.querySelector('[data-testid="three-stage-container"]');
                  return stage?.dataset.s01CameraPose ? JSON.parse(stage.dataset.s01CameraPose) : null;
                });
                assert.ok(cameraAfterReset && JSON.stringify(cameraAfterReset) !== JSON.stringify(cameraAfter), 'S01 reset did not restore automatic camera ownership');
              }
              row.interactive = { renderer: 'three3d', cameraBefore, cameraAfterManual: cameraAfter, cameraHeld, cameraAfterReset, autoFitAfterManual: false, autoFitAfterReset: cameraAfterReset ? true : null, ...inputEvidence };
            } else {
              const zoomBefore = await page.evaluate(() => document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null);
              await page.mouse.move(cx, cy);
              await page.mouse.down();
              await page.mouse.move(cx + 42, cy - 28, { steps: 4 });
              await page.mouse.up();
              await page.mouse.wheel(0, -180);
              await page.waitForTimeout(160);
              const zoomAfter = await page.evaluate(() => document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null);
              assert.ok(zoomAfter && zoomAfter !== zoomBefore, `${mod.code} camera zoom was overridden or ignored: before=${zoomBefore}, after=${zoomAfter}`);
              const resetViewBtn = page.getByTestId('btn-reset-view');
              let zoomAfterReset = null;
              if (await resetViewBtn.isVisible()) {
                await resetViewBtn.click();
                await page.waitForTimeout(100);
                zoomAfterReset = await page.evaluate(() => document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null);
              }
              row.interactive = { zoomBefore, zoomAfterManualWheel: zoomAfter, zoomAfterReset };
            }
          }

          if (vp.width >= 900 && vp.theme === 'chalkboard') {
            const fsBtn = page.getByTestId('btn-fullscreen-speech');
            if (await fsBtn.isVisible()) {
              await fsBtn.click();
              await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible' });
              row.frames.fullscreen = await captureFrame(page, `${basePrefix}__fullscreen`, vp.theme);
              if (vp.tag === '1920x1080') {
                const playBtn = page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
                if ((await playBtn.isVisible()) && (await playBtn.isEnabled())) {
                  const beforeProgress = await getRenderedProgress(page);
                  await playBtn.click();
                  await page.waitForTimeout(900);
                  await playBtn.click();
                  const afterProgress = await getRenderedProgress(page);
                  row.frames.fullscreenLate = await captureFrame(page, `${basePrefix}__fullscreen_late`, vp.theme);
                  const expectedHalt = mod.code === 'W02' && Number(beforeProgress?.geometryValid) === 0;
                  const progressed = beforeProgress?.renderer === 'three3d'
                    ? afterProgress?.renderer === 'three3d' && Number(afterProgress.t) > Number(beforeProgress.t)
                    : mod.code === 'W01'
                      ? afterProgress?.modelId === 'wave-vibration-coupling' && Number(afterProgress.t) > Number(beforeProgress.t)
                      : mod.code === 'W02' && !expectedHalt
                        ? afterProgress?.modelId === 'wave-2d-ripple-fdtd' && Number(afterProgress.fieldTime) > Number(beforeProgress.fieldTime)
                        : beforeProgress?.pixels !== afterProgress?.pixels;
                  const frozenAsExpected = expectedHalt && afterProgress?.modelId === 'wave-2d-ripple-fdtd'
                    && Number(afterProgress.geometryValid) === 0 && afterProgress.fieldTime === beforeProgress.fieldTime
                    && afterProgress.stepsRun === beforeProgress.stepsRun && afterProgress.t === beforeProgress.t;
                  const verifiedProgress = expectedHalt ? frozenAsExpected : progressed;
                  row.frames.fullscreenLate.dynamicEvidence = {
                    before: beforeProgress,
                    after: afterProgress,
                    progressed,
                    expectedHalt,
                    verified: verifiedProgress
                  };
                  row.frames.fullscreenLate.pixelStateChanged = beforeProgress?.renderer === 'canvas2d' ? progressed : null;
                  if (['S01', 'W01', 'W02'].includes(mod.code)) {
                    assert.ok(verifiedProgress, `${mod.code} fullscreen state did not meet its expected progression: before=${JSON.stringify(beforeProgress)}, after=${JSON.stringify(afterProgress)}`);
                  }
                }
              }
              await page.getByTestId('btn-exit-fullscreen-speech').click();
            }
          }
        } catch (err) {
          row.issues.push(String(err));
        } finally {
          await ctx.close();
          writeReport();
          console.log('AUDIT_ROW', JSON.stringify({
            code: row.code,
            preset: row.preset,
            vp: row.viewport,
            theme: row.verifiedHtmlTheme,
            studioOcc: row.frames.studio?.metrics ? { x: row.frames.studio.metrics.occupancyX, y: row.frames.studio.metrics.occupancyY, area: row.frames.studio.metrics.occupancyArea } : null,
            fsOcc: row.frames.fullscreen?.metrics ? { x: row.frames.fullscreen.metrics.occupancyX, y: row.frames.fullscreen.metrics.occupancyY, area: row.frames.fullscreen.metrics.occupancyArea } : null,
            issues: row.issues
          }));
        }
      }
    }
  }
} catch (err) {
  report.errors.push(String(err));
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((r) => server.close(r));
  writeReport();
}
if (report.errors.length || report.rows.some((r) => r.issues.length > 0)) {
  process.exitCode = 1;
}
