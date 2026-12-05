import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { startDistServer, launchBrowser } from './visual-audit.mjs';

const TARGET_MODELS = [
  {
    "id": "mech-projectile-coupling",
    "code": "M04",
    "presets": [
      "flat-throw-onto-37deg",
      "semicircle-trough-hit",
      "oblique-safety-envelope",
      "oblique-escape-rim"
    ]
  },
  {
    "id": "comp-rigid-rolling-slip",
    "code": "C01",
    "presets": [
      "solid-sphere-slip-to-roll",
      "bowling-backspin-return",
      "four-rigid-bodies-incline-race"
    ]
  },
  {
    "id": "mech-collision-recoil",
    "code": "M09",
    "presets": [
      "oblique-equal-mass-elastic",
      "elastic-1d-heavy-hits-light",
      "bullet-hits-block",
      "boat-person-recoil",
      "oblique-miss",
      "oblique-grazing",
      "bullet-exit",
      "block-force-pair",
      "boat-zero-speed"
    ]
  },
  {
    "id": "mech-vertical-circular",
    "code": "M06",
    "presets": [
      "smooth-dome-derail",
      "inner-loop-subcritical",
      "light-rod-full-loop",
      "inner-loop-critical",
      "outer-launch-release",
      "inner-loop-side-turn"
    ]
  }
];

const VIEWPORTS = [
  { tag: '1024x571', width: 1024, height: 571, dpr: 1, theme: 'chalkboard' },
  { tag: '1920x1080', width: 1920, height: 1080, dpr: 1, theme: 'chalkboard' },
  { tag: '3840x2160', width: 3840, height: 2160, dpr: 1, theme: 'chalkboard' },
  { tag: '390x844', width: 390, height: 844, dpr: 2, theme: 'chalkboard' },
  { tag: '1920x1080-projector', width: 1920, height: 1080, dpr: 1, theme: 'projector' }
];

const tagArg = process.argv.find((a) => a.startsWith('--tag='))?.split('=')[1] ?? 'baseline';
const modelFilter = process.argv.find((a) => a.startsWith('--models='))?.split('=')[1]?.split(',').filter(Boolean) ?? null;
const vpFilter = process.argv.find((a) => a.startsWith('--vp='))?.split('=')[1]?.split(',').filter(Boolean) ?? null;
const fullPresets = process.argv.includes('--all-presets');

const outDir = path.resolve('artifacts/ui-reference-measured-mechanics', tagArg);
fs.mkdirSync(outDir, { recursive: true });

const sourceSha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if(process.env.GITHUB_ACTIONS==='true')assert.equal(JSON.parse(fs.readFileSync('apps/web/dist/t02-build-provenance.json','utf8')).source,sourceSha);
const hash = (buf) => createHash('sha256').update(buf).digest('hex');

const report = {
  tag: tagArg,
  sourceSha,
  capturedAt: new Date().toISOString(),
  note: 'Measured mechanics: actual preset, theme, state, pause, manual camera and mode round trip.',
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
    const cssScale=scale*geom.dpr;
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

let browser, server;
try {
  const served = await startDistServer();
  server = served.server;
  browser = await launchBrowser();
  const models = modelFilter
    ? TARGET_MODELS.filter((m) => modelFilter.includes(m.code) || modelFilter.includes(m.id))
    : TARGET_MODELS;

  const activeViewports = vpFilter ? VIEWPORTS.filter((v) => vpFilter.includes(v.tag)) : VIEWPORTS;
  for (const mod of models) {
    const presetList = fullPresets ? mod.presets : [mod.presets[0]];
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
          if(await page.locator('html').getAttribute('data-theme')!==vp.theme){
            await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-theme').click();
            await page.waitForFunction(t=>document.documentElement.dataset.theme===t,vp.theme);
            if(await page.getByTestId('tools-menu').isVisible())await page.getByTestId('btn-tools-menu').click();
          }
          assert.equal(await page.locator('html').getAttribute('data-theme'),vp.theme);
          const select=page.getByTestId('preset-select');
          if(!await select.isVisible()){
            await page.getByTestId('btn-tools-menu').click();await page.getByTestId('btn-tools-parameter-panel').click();
          }
          await select.waitFor({state:'visible'});
          await select.selectOption(presetId);
          assert.equal(await select.inputValue(),presetId);
          const actualOptions=await select.locator('option[value]:not([value=""])').evaluateAll(es=>es.map(e=>e.value));
          assert.deepEqual([...actualOptions].sort(),[...mod.presets].sort(),'stock preset inventory mismatch '+mod.code);
          row.selectedPreset=await select.inputValue();row.actualTheme=await page.locator('html').getAttribute('data-theme');
          if(vp.width<900)await page.getByTestId('btn-close-parameter-panel').click();
          const basePrefix = `${mod.code}_${presetId}_${vp.tag}`;
          const canvas=page.getByTestId('simulation-canvas');
          const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
          const read=()=>canvas.evaluate(c=>JSON.parse(c.dataset.measuredMechanics||'null'));
          await page.waitForFunction(id=>{const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.measuredMechanics||'null');return v?.model===id&&v.t===0;},mod.id);
          await settle();const initial=await read();
          const verifyView=v=>{
            assert.equal(v.model,mod.id);assert.ok(Number.isFinite(v.scale)&&v.scale>0);
            assert.ok([v.offsetX,v.offsetY,v.width,v.height,v.t].every(Number.isFinite));assert.equal(v.dpr,vp.dpr);
            assert.ok(v.lane.left>=0&&v.lane.right<=v.width&&v.lane.top>=0&&v.lane.bottom<=v.height);
            assert.ok(v.lane.right>v.lane.left&&v.lane.bottom>v.lane.top,JSON.stringify(v.lane));
          };
          verifyView(initial);row.initial=initial;row.frames.studio=await captureFrame(page,basePrefix+'__studio',vp.theme);
          if(vp.tag==='1920x1080'){
            const b=await canvas.boundingBox();assert.ok(b);
            const before=await read(),cx=b.x+Math.max(36,before.lane.left+20),cy=b.y+Math.max(40,before.lane.top+20);
            await page.mouse.move(cx,cy);await page.mouse.wheel(0,-180);await settle();
            const zoom=await read();assert.ok(zoom.scale>before.scale,'wheel must modify real camera scale');
            await page.mouse.down({button:'middle'});await page.mouse.move(cx+35,cy+24,{steps:5});await page.mouse.up({button:'middle'});await settle();
            const pan=await read();assert.ok(Math.abs(pan.offsetX-zoom.offsetX)>20,'pan must move actual camera');
            assert.equal(pan.automatic,false);assert.deepEqual(pan.physics,initial.physics);assert.equal(pan.t,0);
            row.manual={before,zoom,pan};await page.getByTestId('btn-reset-view').click();await settle();
          }
          await page.getByTestId('btn-fullscreen-speech').click();
          await page.getByTestId('btn-exit-fullscreen-speech').waitFor({state:'visible'});
          await settle();const full=await read();verifyView(full);assert.equal(full.t,initial.t);assert.deepEqual(full.physics,initial.physics);
          row.full=full;row.frames.fullscreen=await captureFrame(page,basePrefix+'__fullscreen',vp.theme);
          if(vp.tag==='1920x1080'||vp.tag==='1024x571'){
            const play=page.getByTestId('fullscreen-controls').getByTestId('btn-play-pause');
            await play.waitFor({state:'visible'});assert.ok(await play.isEnabled());await play.click();
            await page.waitForFunction(()=>{const v=JSON.parse(document.querySelector('[data-testid="simulation-canvas"]')?.dataset.measuredMechanics||'null');return v&&v.t>=.18;},null,{timeout:15000});
            if(await play.getAttribute('aria-label')==='暂停')await play.click();
            await settle();const late=await read();verifyView(late);assert.ok(late.t>=.18&&late.t>initial.t);
            row.late=late;row.frames.fullscreenLate=await captureFrame(page,basePrefix+'__fullscreen_late',vp.theme);
            await page.waitForTimeout(180);assert.deepEqual((await read()).physics,late.physics);assert.equal((await read()).t,late.t);
            await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
            const back=await read();verifyView(back);assert.equal(back.t,late.t);assert.deepEqual(back.physics,late.physics);row.back=back;
          }else{
            await page.getByTestId('btn-exit-fullscreen-speech').click();await settle();
            assert.equal((await read()).t,initial.t);assert.deepEqual((await read()).physics,initial.physics);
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
