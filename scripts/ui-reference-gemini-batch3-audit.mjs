import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser } from './visual-audit.mjs';

const PACKAGES = {
  A: [
    { id: 'mech-kinematics-chase', code: 'M01', presets: ['brake-safe-margin', 'catchup-acceleration', 'both-braking-lock'], evolving: true },
    { id: 'astro-orbital-mechanics', code: 'M10', presets: ['kepler-ellipse-second-law', 'hohmann-geo-transfer', 'solar-escape-velocity', 'binary-lagrange-roche'], evolving: true, hasStory: true },
    { id: 'mech-shm-resonance', code: 'M11', presets: ['small-angle-pendulum-reference', 'large-angle-nonisochronous', 'damped-phase-spiral', 'forced-resonance-peak', 'zero-angle-equilibrium', 'undamped-resonance'], evolving: true },
    { id: 'em-capacitor-millikan', code: 'E02', presets: ['open-switch-distance-invariant', 'closed-switch-const-u', 'millikan-oil-drop-balance', 'top-plate-grounded-potential', 'millikan-free-fall', 'millikan-rise-contact', 'capacitor-reversed-polarity', 'capacitor-reference-double-gap'], evolving: true },
    { id: 'em-lc-rlc-oscillation', code: 'E09', presets: ['lc-free-energy-exchange', 'rlc-series-resonance-peak', 'rlc-damped-decay', 'rlc-critical-decay', 'rlc-overdamped-decay', 'rlc-detuned-driven', 'lc-lossless-resonance', 'lc-lossless-detuned', 'lc-zero-excitation'], evolving: true },
    { id: 'stse-em-devices-suite', code: 'S02', presets: ['cyclotron-classic-vs-rel', 'hall-electron-vs-hole', 'mhd-peak-power', 'velocity-selector-spectrometer', 'cyclotron-gap-classroom', 'flowmeter-open-circuit'], evolving: true, hasStory: true },
    { id: 'stse-gravity-assist-rendezvous', code: 'S04', presets: ['slingshot-trailing-speedup', 'slingshot-leading-braking', 'rendezvous-prograde-paradox'], evolving: true },
    { id: 'modern-nuclear-recoil-decay', code: 'N03', presets: ['cloud-chamber-alpha-external', 'cloud-chamber-beta-internal', 'half-life-mc-ensemble', 'chain-fission-control-rod'], evolving: true }
  ],
  B: [
    { id: 'modern-photoelectric-compton', code: 'N01', presets: ['photoelectric-stopping-potential', 'photoelectric-saturation-intensity', 'compton-angle-shift'], evolving: false },
    { id: 'modern-rutherford-bohr', code: 'N02', presets: ['rutherford-impact-parameter', 'bohr-balmer-halpha', 'bohr-lyman-uv-limit'], evolving: true },
    { id: 'optics-wave-interference', code: 'O01', presets: ['air-wedge-equal-thickness', 'newton-rings-planoconvex', 'grating-missing-order'], evolving: false },
    { id: 'stse-tokamak-magnetic-mirror', code: 'S01', presets: ['tokamak-helical-confinement', 'magnetic-mirror-trapping', 'magnetic-bottle-loss-cone'], evolving: true, hasStory: true },
    { id: 'wave-vibration-coupling', code: 'W01', presets: ['transverse-causal-front', 'interference-two-sources', 'standing-wave-nodes', 'doppler-moving-source'], evolving: true },
    { id: 'wave-2d-ripple-fdtd', code: 'W02', presets: ['single-slit-diffraction', 'double-slit-interference', 'thin-lens-refraction-focus'], evolving: true }
  ],
  C: [
    { id: 'mech-dynamic-equilibrium', code: 'M02', presets: ['live-pulley-knot', 'dead-knot-split', 'sliding-rod-wall-floor', 'sphere-hemisphere-normal', 'similar-triangle-three-forces'], evolving: false },
    { id: 'mech-constrained-velocity', code: 'M03', presets: ['boat-dock-winch', 'ladder-wall-floor', 'wedge-block-contact', 'dual-pulley-mass-ratio'], evolving: true },
    { id: 'mech-conical-turntable', code: 'M07', presets: ['conical-pendulum-steady', 'turntable-two-blocks-slip', 'conical-pendulum-rest', 'turntable-breakout-trajectory'], evolving: true },
    { id: 'em-ac-generator-rms', code: 'E07', presets: ['sine-ac-neutral-plane', 'half-wave-rectified-rms', 'full-wave-rectified-rms', 'duty-square-wave-rms', 'dc-ac-superposition'], evolving: true },
    { id: 'em-transformer-grid', code: 'E08', presets: ['ideal-transformer-load', 'long-distance-hv-transmission', 'multi-secondary-turns'], evolving: false }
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

const outDir = path.resolve('artifacts/ui-reference-gemini-batch3-audit', tagArg);
fs.mkdirSync(outDir, { recursive: true });

const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const hash = (buf) => createHash('sha256').update(buf).digest('hex');

const report = {
  tag: tagArg,
  pkg: pkgArg ?? 'CUSTOM',
  sourceSha,
  capturedAt: new Date().toISOString(),
  note: 'Headless stateless Chromium desktop browser verification against built /PhysForge/ bundle (zero user browser profile, zero external network requests).',
  rows: [],
  errors: []
};

const writeReport = () => fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));

async function captureFrame(page, prefix, theme) {
  await page.waitForFunction(() => {
    const c = document.querySelector('[data-testid="simulation-canvas"]');
    return !!c && c.width > 0 && c.height > 0 && c.getBoundingClientRect().width > 0;
  }, { timeout: 15000 });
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
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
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
      canvas: rect(canvas),
      backing: canvas ? { width: canvas.width, height: canvas.height } : null,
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
    const scale = Math.min(1, 1280 / im.width);
    const c = document.createElement('canvas');
    c.width = Math.round(im.width * scale);
    c.height = Math.round(im.height * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, c.width, c.height);
    im.close();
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
        const px = (x + 0.5) / scale;
        const py = (y + 0.5) / scale;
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
        left: Number((minAvailX / scale).toFixed(1)),
        top: Number((minAvailY / scale).toFixed(1)),
        right: Number((maxAvailX / scale).toFixed(1)),
        bottom: Number((maxAvailY / scale).toFixed(1)),
        width: Number((availW / scale).toFixed(1)),
        height: Number((availH / scale).toFixed(1))
      },
      fgBboxCss: {
        left: Number((x0 / scale).toFixed(1)),
        top: Number((y0 / scale).toFixed(1)),
        right: Number((x1 / scale).toFixed(1)),
        bottom: Number((y1 / scale).toFixed(1)),
        width: Number(((x1 - x0 + 1) / scale).toFixed(1)),
        height: Number(((y1 - y0 + 1) / scale).toFixed(1))
      },
      occupancyX: Number(((x1 - x0 + 1) / availW).toFixed(4)),
      occupancyY: Number(((y1 - y0 + 1) / availH).toFixed(4)),
      occupancyArea: Number((((x1 - x0 + 1) * (y1 - y0 + 1)) / (availW * availH)).toFixed(4))
    };
  }, { pngBase64: bytes.toString('base64'), geom, isProjector: theme === 'projector' });

  return { file: fileName, sha256: hash(bytes), geom, metrics };
}

let browser, server;
try {
  const served = await startDistServer();
  server = served.server;
  browser = await launchBrowser();
  const baseModels = pkgArg && PACKAGES[pkgArg] ? PACKAGES[pkgArg] : ALL_MODELS;
  const models = modelFilter
    ? baseModels.filter((m) => modelFilter.includes(m.code) || modelFilter.includes(m.id))
    : baseModels;

  const activeViewports = vpFilter ? VIEWPORTS.filter((v) => vpFilter.includes(v.tag)) : VIEWPORTS;
  for (const mod of models) {
    const presetList = defaultOnly ? [mod.presets[0]] : mod.presets;
    for (const presetId of presetList) {
      for (const vp of activeViewports) {
        const row = { code: mod.code, model: mod.id, preset: presetId, viewport: vp.tag, theme: vp.theme, frames: {}, issues: [] };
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
          if (vp.theme === 'projector') {
            const themeBtn = page.getByTestId('btn-toggle-theme');
            if (await themeBtn.isVisible()) await themeBtn.click();
          }
          const select = page.getByTestId('preset-select');
          if (await select.isVisible()) {
            const curVal = await select.inputValue();
            if (curVal !== presetId) await select.selectOption(presetId);
          }
          const basePrefix = `${mod.code}_${presetId}_${vp.tag}`;
          row.frames.studio = await captureFrame(page, `${basePrefix}__studio`, vp.theme);

          if (vp.tag === '1920x1080' && presetId === mod.presets[0]) {
            const canvasBox = row.frames.studio.geom.canvas;
            const cx = canvasBox.x + canvasBox.w * 0.45;
            const cy = canvasBox.y + canvasBox.h * 0.45;
            await page.mouse.move(cx, cy);
            await page.mouse.down();
            await page.mouse.move(cx + 42, cy - 28, { steps: 4 });
            await page.mouse.up();
            await page.mouse.wheel(0, -180);
            await page.waitForTimeout(120);
            const zoomAfter = await page.evaluate(() => document.querySelector('[data-testid="viewport-zoom-badge"]')?.textContent ?? null);
            assert.ok(zoomAfter && zoomAfter !== '100%', `${mod.code} camera zoom was overridden or ignored: ${zoomAfter}`);
            row.interactive = { zoomAfterManualWheel: zoomAfter };
            const resetViewBtn = page.getByTestId('btn-reset-view');
            if (await resetViewBtn.isVisible()) {
              await resetViewBtn.click();
              await page.waitForTimeout(80);
            }
          }

          if (vp.width >= 900 && vp.theme === 'chalkboard') {
            const fsBtn = page.getByTestId('btn-fullscreen-speech');
            if (await fsBtn.isVisible()) {
              await fsBtn.click();
              await page.getByTestId('btn-exit-fullscreen-speech').waitFor({ state: 'visible' });
              row.frames.fullscreen = await captureFrame(page, `${basePrefix}__fullscreen`, vp.theme);
              if (mod.evolving && vp.tag === '1920x1080') {
                const playBtn = page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
                if ((await playBtn.isVisible()) && (await playBtn.isEnabled())) {
                  await playBtn.click();
                  await page.waitForTimeout(900);
                  await playBtn.click();
                  row.frames.fullscreenLate = await captureFrame(page, `${basePrefix}__fullscreen_late`, vp.theme);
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
