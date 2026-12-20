// Real-browser runtime audit for all retained native PhysForge models (48 before V5-C, 51 after).
// Supports:
//   node scripts/verify-retained-native-48.mjs                # audit all retained native models + conveyor 4 presets 6s
//   node scripts/verify-retained-native-48.mjs --only-conveyor
//   node scripts/verify-retained-native-48.mjs --ids=mech-kinematics-chase,mech-projectile-coupling
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, startDistServer } from './visual-audit.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const OUT_DIR = path.resolve(ROOT, 'artifacts/retained-native-audit');
fs.mkdirSync(OUT_DIR, { recursive: true });

const args = process.argv.slice(2);
const onlyConveyor = args.includes('--only-conveyor');
const idsArg = args.find((a) => a.startsWith('--ids='))?.slice('--ids='.length);
const explicitIds = idsArg ? idsArg.split(',').map((s) => s.trim()).filter(Boolean) : null;
const playMs = Number(args.find((a) => a.startsWith('--play-ms='))?.slice('--play-ms='.length) ?? '1800');
const takeShots = args.includes('--screenshots');

async function sampleStageStats(page) {
  return page.evaluate(() => {
    const svgStage = document.querySelector('[data-testid="declarative-svg-stage"]');
    if (svgStage) {
      const svg = svgStage.querySelector('svg');
      const rect = svgStage.getBoundingClientRect();
      const bodies = [...svgStage.querySelectorAll('[data-v5-primary-body="true"]')];
      const safeRight = rect.width - 300;
      const safeBottom = rect.height - 160;
      const outOfBounds = [];
      const bodyBoxes = bodies.map((el) => {
        const b = el.getBoundingClientRect();
        const cx = b.left - rect.left + b.width / 2;
        const cy = b.top - rect.top + b.height / 2;
        const inside = cx >= 20 && cx <= safeRight + 60 && cy >= 20 && cy <= safeBottom + 100;
        if (!inside) outOfBounds.push({ id: el.getAttribute('data-body-id') ?? 'body', cx, cy });
        return { id: el.getAttribute('data-body-id') ?? 'body', cx: Math.round(cx), cy: Math.round(cy), w: Math.round(b.width), h: Math.round(b.height) };
      });
      const contentLen = svg ? svg.outerHTML.length : 0;
      const text = document.body.innerText;
      const hasBadNum = /\b(NaN|Infinity|-Infinity)\b/.test(text);
      return {
        kind: 'svg',
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        svgPrimitives: svg ? svg.querySelectorAll('path,rect,circle,line,polygon,polyline,ellipse,text').length : 0,
        bodyCount: bodies.length,
        bodyBoxes,
        outOfBounds,
        signature: `${contentLen}:${bodyBoxes.map((b) => `${b.cx},${b.cy}`).join('|')}`,
        hasBadNum,
        simTimeText: document.querySelector('[data-testid="topbar-transport"], [data-testid="btn-play-pause"]')?.parentElement?.innerText ?? '',
      };
    }

    const canvas =
      document.querySelector('[data-testid="simulation-canvas"]') ||
      document.querySelector('[data-testid="presentation-stage-area"] canvas');
    if (!(canvas instanceof HTMLCanvasElement) || canvas.width === 0 || canvas.height === 0) {
      return { kind: 'missing', hasBadNum: false };
    }
    const cssRect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const text = document.body.innerText;
      return {
        kind: 'webgl',
        width: Math.round(cssRect.width),
        height: Math.round(cssRect.height),
        hasBadNum: /\b(NaN|Infinity|-Infinity)\b/.test(text),
        signature: 'webgl',
      };
    }

    const sampleW = 160;
    const sampleH = 100;
    const off = document.createElement('canvas');
    off.width = sampleW;
    off.height = sampleH;
    const octx = off.getContext('2d', { willReadFrequently: true });
    if (!octx) return { kind: 'missing', hasBadNum: false };
    octx.drawImage(canvas, 0, 0, sampleW, sampleH);
    const data = octx.getImageData(0, 0, sampleW, sampleH).data;

    // Estimate background color from 4 corners
    const corners = [
      0,
      (sampleW - 1) * 4,
      (sampleH - 1) * sampleW * 4,
      ((sampleH - 1) * sampleW + sampleW - 1) * 4,
    ];
    let bgR = 0, bgG = 0, bgB = 0;
    for (const i of corners) {
      bgR += data[i];
      bgG += data[i + 1];
      bgB += data[i + 2];
    }
    bgR /= 4; bgG /= 4; bgB /= 4;

    let fgSafe = 0;
    let fgTotal = 0;
    let blueSumX = 0, blueSumY = 0, blueCount = 0;
    const safeMinX = Math.floor((60 / Math.max(1, cssRect.width)) * sampleW);
    const safeMaxX = Math.floor(((cssRect.width - 300) / Math.max(1, cssRect.width)) * sampleW);
    const safeMinY = Math.floor((50 / Math.max(1, cssRect.height)) * sampleH);
    const safeMaxY = Math.floor(((cssRect.height - 170) / Math.max(1, cssRect.height)) * sampleH);

    // Compact grayscale buffer for diffing frames
    const thumb = new Array(sampleW * sampleH);
    for (let y = 0; y < sampleH; y++) {
      for (let x = 0; x < sampleW; x++) {
        const idx = (y * sampleW + x) * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
        thumb[y * sampleW + x] = (r + g + b) >> 2;
        if (dist > 36) {
          fgTotal++;
          if (x >= safeMinX && x <= safeMaxX && y >= safeMinY && y <= safeMaxY) fgSafe++;
        }
        // Detect block material color (sky/cyan gradient used in mech-block-conveyor)
        if (b > 110 && g > 75 && b - r > 45 && r < 110 && y >= 5 && y <= sampleH - 15) {
          blueSumX += (x / sampleW) * cssRect.width;
          blueSumY += (y / sampleH) * cssRect.height;
          blueCount++;
        }
      }
    }

    const text = document.body.innerText;
    const hasBadNum = /\b(NaN|Infinity|-Infinity)\b/.test(text);
    const timeMatch = document.querySelector('header')?.innerText.match(/t\s*=\s*([0-9.]+)\s*s/);
    return {
      kind: '2d',
      width: Math.round(cssRect.width),
      height: Math.round(cssRect.height),
      fgTotal,
      fgSafe,
      fgSafeRatio: fgSafe / Math.max(1, sampleW * sampleH),
      blueCentroid: blueCount >= 2 ? { x: Math.round(blueSumX / blueCount), y: Math.round(blueSumY / blueCount), count: blueCount } : null,
      simTime: timeMatch ? Number(timeMatch[1]) : null,
      hasBadNum,
      thumb,
    };
  });
}

function diffThumbs(a, b) {
  if (!a?.thumb || !b?.thumb || a.thumb.length !== b.thumb.length) return 0;
  let changed = 0;
  for (let i = 0; i < a.thumb.length; i++) {
    if (Math.abs(a.thumb[i] - b.thumb[i]) > 3) changed++;
  }
  return changed;
}

async function waitForStage(page) {
  await page.waitForFunction(
    () =>
      Boolean(document.querySelector('[data-testid="declarative-svg-stage"]')) ||
      Boolean(document.querySelector('[data-testid="simulation-canvas"]')) ||
      Boolean(document.querySelector('[data-testid="presentation-stage-area"] canvas')),
    { timeout: 20000 }
  );
  await page.waitForTimeout(350);
}

async function getPlayButtonState(page) {
  const btn = page.getByTestId('btn-play-pause').first();
  if ((await btn.count()) === 0) return { exists: false, disabled: true, label: '' };
  const disabled = await btn.isDisabled();
  const label = (await btn.getAttribute('aria-label')) ?? (await btn.innerText());
  return { exists: true, disabled, label: label.trim() };
}

async function ensurePlaying(page) {
  const st = await getPlayButtonState(page);
  if (!st.exists || st.disabled) return false;
  if (/运行|播放|Play/i.test(st.label)) {
    await page.getByTestId('btn-play-pause').first().click();
    return true;
  }
  return /暂停|Pause/i.test(st.label);
}

async function ensurePaused(page) {
  const st = await getPlayButtonState(page);
  if (st.exists && !st.disabled && /暂停|Pause/i.test(st.label)) {
    await page.getByTestId('btn-play-pause').first().click();
  }
}

async function readSimTimeFromHud(page) {
  return page.evaluate(() => {
    const header = document.querySelector('header')?.innerText ?? '';
    const m = header.match(/t\s*=\s*([0-9.]+)\s*s/);
    if (m) return Number(m[1]);
    const body = document.body.innerText;
    const m2 = body.match(/t\s*=\s*([0-9.]+)\s*s/);
    return m2 ? Number(m2[1]) : null;
  });
}

async function auditConveyorAllPresets(page, baseUrl) {
  const results = [];
  await page.goto(`${baseUrl}?model=mech-block-conveyor`, { waitUntil: 'domcontentloaded' });
  await waitForStage(page);
  const presetSelect = page.getByTestId('preset-select');
  await presetSelect.waitFor({ state: 'visible' });
  const options = await presetSelect.locator('option').evaluateAll((els) =>
    els.map((el) => ({ value: el.value, text: el.textContent?.trim() ?? '' }))
  );
  console.log(`\n=== mech-block-conveyor 4-preset 6s safe-area audit (${options.length} presets) ===`);

  for (const opt of options) {
    await presetSelect.selectOption(opt.value);
    await ensurePaused(page);
    const resetBtn = page.getByTestId('btn-reset').first();
    if ((await resetBtn.count()) > 0 && !(await resetBtn.isDisabled())) {
      await resetBtn.click();
    }
    await page.waitForTimeout(300);

    const t0 = await sampleStageStats(page);
    if (takeShots) {
      await page.screenshot({ path: path.join(OUT_DIR, `conveyor-${opt.value}-t0.png`) });
    }
    await ensurePlaying(page);
    await page.waitForTimeout(2100);
    const t2 = await sampleStageStats(page);
    if (takeShots) {
      await page.screenshot({ path: path.join(OUT_DIR, `conveyor-${opt.value}-t2.png`) });
    }
    await page.waitForTimeout(4100);
    const t6 = await sampleStageStats(page);
    if (takeShots) {
      await page.screenshot({ path: path.join(OUT_DIR, `conveyor-${opt.value}-t6.png`) });
    }
    await ensurePaused(page);

    const safeCheck = (s) => {
      if (!s) return { ok: false, reason: 'missing stage' };
      if (s.kind === 'svg') {
        const ok = s.svgPrimitives >= 6 && s.bodyCount >= 1 && s.outOfBounds.length === 0;
        const primary = s.bodyBoxes[0] ?? { cx: 0, cy: 0 };
        return {
          ok,
          reason: `svg prims=${s.svgPrimitives} bodies=${s.bodyCount} m1=(${primary.cx},${primary.cy}) oob=${s.outOfBounds.length}`,
        };
      }
      if (s.kind !== '2d') return { ok: false, reason: 'missing canvas' };
      const maxX = s.width - 320;
      const maxY = s.height - 180;
      if (s.fgSafe < 25) return { ok: false, reason: `fgSafe dropped to ${s.fgSafe}` };
      if (!s.blueCentroid) return { ok: false, reason: `block disappeared (fgSafe=${s.fgSafe})` };
      const { x, y } = s.blueCentroid;
      const inBox = x >= 60 && x <= maxX && y >= 60 && y <= maxY;
      return { ok: inBox, reason: `block=(${x},${y}) safe=[60..${maxX},60..${maxY}] fgSafe=${s.fgSafe}` };
    };

    const c0 = safeCheck(t0);
    const c2 = safeCheck(t2);
    const c6 = safeCheck(t6);
    const moved = t0.kind === 'svg'
      ? t0.signature !== t2.signature || t2.signature !== t6.signature
      : diffThumbs(t0, t2) > 5 || diffThumbs(t2, t6) > 5;
    const noBadNum = !t0.hasBadNum && !t2.hasBadNum && !t6.hasBadNum;
    const ok = c0.ok && c2.ok && c6.ok && moved && noBadNum;
    const detail = `t0:${c0.reason} | t2:${c2.reason} | t6:${c6.reason} | moved=${moved} | badNum=${!noBadNum}`;
    console.log(`${ok ? 'PASS' : 'FAIL'} | conveyor/${opt.value} | ${detail}`);
    results.push({ preset: opt.value, ok, detail, t0: { fgSafe: t0.fgSafe ?? t0.svgPrimitives, blue: t0.blueCentroid ?? t0.bodyBoxes?.[0] }, t2: { fgSafe: t2.fgSafe ?? t2.svgPrimitives, blue: t2.blueCentroid ?? t2.bodyBoxes?.[0] }, t6: { fgSafe: t6.fgSafe ?? t6.svgPrimitives, blue: t6.blueCentroid ?? t6.bodyBoxes?.[0] }, moved, noBadNum });
  }
  return results;
}

const report = {
  timestamp: new Date().toISOString(),
  conveyorPresets: [],
  models: [],
  pageErrors: [],
  consoleErrors: [],
  status: 'PENDING',
};

let browser;
let server;
try {
  browser = await launchBrowser();
  const s = await startDistServer();
  server = s.server;
  const baseUrl = `${s.origin}/PhysForge/`;

  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    serviceWorkers: 'block',
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);

  let currentModel = 'init';
  page.on('pageerror', (err) => {
    report.pageErrors.push({ model: currentModel, message: err.message });
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const loc = msg.location()?.url ?? '';
    if (!loc || loc.startsWith(s.origin)) {
      report.consoleErrors.push({ model: currentModel, text: msg.text(), loc });
    }
  });

  // 1. Audit mech-block-conveyor all 4 presets for 6 seconds
  currentModel = 'mech-block-conveyor';
  report.conveyorPresets = await auditConveyorAllPresets(page, baseUrl);

  if (!onlyConveyor) {
    let targetIds = explicitIds;
    if (!targetIds) {
      await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
      await page.getByTestId('rail-btn-catalog').click();
      await page.getByTestId('left-catalog-sidebar').waitFor({ state: 'visible' });
      await page.getByTestId('catalog-source-filter').selectOption('native');
      await page.waitForTimeout(200);
      targetIds = await page.locator('[data-testid^="model-card-"]').evaluateAll((els) =>
        els.map((el) => el.getAttribute('data-testid').replace(/^model-card-/, ''))
      );
      console.log(`\n=== Auditing ${targetIds.length} retained native models (play ${playMs}ms each) ===`);
    }

    for (const id of targetIds) {
      currentModel = id;
      const errStart = report.pageErrors.length;
      const conStart = report.consoleErrors.length;
      try {
        await page.goto(`${baseUrl}?model=${encodeURIComponent(id)}`, { waitUntil: 'domcontentloaded' });
        await waitForStage(page);
        const before = await sampleStageStats(page);
        const playState = await getPlayButtonState(page);
        const tBefore = await readSimTimeFromHud(page);
        const started = await ensurePlaying(page);
        await page.waitForTimeout(playMs);
        const after = await sampleStageStats(page);
        const tAfter = await readSimTimeFromHud(page);
        await ensurePaused(page);

        const newPageErrors = report.pageErrors.slice(errStart).map((e) => e.message);
        const newConsoleErrors = report.consoleErrors.slice(conStart).map((e) => e.text);
        const noErrors = newPageErrors.length === 0 && newConsoleErrors.length === 0;
        const noBadNum = !before.hasBadNum && !after.hasBadNum;

        let visualOk = true;
        let detail = '';
        if (after.kind === 'svg') {
          const moved = before.signature !== after.signature || (tAfter !== null && tBefore !== null && tAfter > tBefore);
          visualOk = after.svgPrimitives >= 4 && after.outOfBounds.length === 0;
          detail = `svg prims=${after.svgPrimitives} bodies=${after.bodyCount} oob=${after.outOfBounds.length} moved=${moved}`;
        } else if (after.kind === '2d') {
          const changed = diffThumbs(before, after);
          const droppedEmpty = before.fgSafe >= 20 && after.fgSafe < 10;
          const timeAdvanced = tBefore !== null && tAfter !== null && tAfter > tBefore + 0.05;
          visualOk = after.fgSafe >= 10 && !droppedEmpty;
          detail = `fgSafe=${before.fgSafe}->${after.fgSafe} diff=${changed} t=${tBefore ?? '-'}->${tAfter ?? '-'} play=${started ? 'on' : playState.disabled ? 'locked' : 'off'}`;
          if (droppedEmpty) detail += ' [EMPTY_AFTER_PLAY]';
          if (after.fgTotal > 20 && after.fgSafe < 10) detail += ' [OUT_OF_SAFE_AREA]';
          if (started && !timeAdvanced && changed === 0) detail += ' [STALLED]';
        } else if (after.kind === 'webgl') {
          visualOk = true;
          detail = `webgl ${after.width}x${after.height}`;
        } else {
          visualOk = false;
          detail = 'MISSING_STAGE';
        }

        const ok = noErrors && noBadNum && visualOk;
        const flag = ok ? 'PASS' : 'FAIL';
        console.log(`${flag} | ${id} | ${detail}${noErrors ? '' : ` | ERR:${[...newPageErrors, ...newConsoleErrors].join('; ')}`}`);
        if (!ok && takeShots) {
          await page.screenshot({ path: path.join(OUT_DIR, `fail-${id}.png`) });
        }
        report.models.push({
          id,
          kind: after.kind,
          ok,
          detail,
          errors: [...newPageErrors, ...newConsoleErrors],
          badNum: !noBadNum,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.log(`FAIL | ${id} | EXCEPTION: ${msg}`);
        report.models.push({ id, kind: 'error', ok: false, detail: msg, errors: [msg], badNum: false });
      }
    }
  }

  await ctx.close();
} finally {
  if (browser) await browser.close();
  if (server) await new Promise((r) => server.close(r));
  const convFails = report.conveyorPresets.filter((x) => !x.ok).length;
  const modelFails = report.models.filter((x) => !x.ok).length;
  report.status = convFails === 0 && modelFails === 0 && report.pageErrors.length === 0 ? 'PASS' : 'FAIL';
  fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`\nRetained Native Audit: ${report.status} | conveyor=${report.conveyorPresets.length - convFails}/${report.conveyorPresets.length} | models=${report.models.length - modelFails}/${report.models.length} | pageErrors=${report.pageErrors.length}`);
  if (report.status !== 'PASS') process.exitCode = 1;
}
