/**
 * R20/R21 Track C: Real-hardware GPU 60 fps collector aligned with docs/v6/ACCEPTANCE_AND_HANDOFF.md §5.
 *
 * R21-P1-01 fixes:
 *   - Reads unthrottled WebGL draw-submission frame counters (`data-pf-gl-frame-count`,
 *     `data-pf-render-count`) and raw simulation time (`data-pf-sim-time-raw`) exposed directly
 *     by ThreeStage inside `renderLoop` (zero React useState / zero 10 Hz topbar UI throttle).
 *   - Also records `uiTickDelta` strictly as diagnostic evidence so reviewers can verify
 *     that 10 Hz React telemetry throttling never falsely undercounts real 60 fps rendering.
 *   - Rejects idle rAF spins (`glFramesDelta === 0`) and frozen-physics redraws (`simTimeDeltaS <= 0`).
 *   - Uses full Chromium (`chromium-1228/chrome-win64/chrome.exe` or Playwright full browser)
 *     in `--headed` / `--gpu-mode=hardware` mode — never `chromium_headless_shell`.
 *   - Keeps isolated temporary browser context (zero user Chrome profile / zero credential prompts).
 *   - NEVER emits hardware PASS from software rendering (SwiftShader / llvmpipe / lavapipe).
 *
 * Usage:
 *   node scripts/verify-hardware-gpu-60fps.mjs --batch=<name> [--dist=<dir>] [--base-path=/PhysForge/]
 *     [--gpu-mode=auto|hardware|software] [--headed] [--warmup-ms=3000] [--round-ms=10000] [--models=id1,id2]
 *   node scripts/verify-hardware-gpu-60fps.mjs --negative-selftest
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const SOFTWARE_RE = /swiftshader|llvmpipe|software|mesa offscreen|lavapipe/i;
const DEFAULT_MODELS = [
  'em-3d-magnetic-fields',
  'em-induction-double-rod',
  'builder-composite-em-field',
  'stse-em-devices-suite',
  'stse-tokamak-magnetic-mirror',
  'astro-orbital-mechanics',
];

const FULL_CHROME_CANDIDATES = [
  'D:/DevCache/ms-playwright/chromium-1228/chrome-win64/chrome.exe',
  'D:/DevCache/ms-playwright/chromium-1208/chrome-win64/chrome.exe',
  'D:/DevCache/ms-playwright/chromium-1124/chrome-win/chrome.exe',
];
const HEADLESS_SHELL_CANDIDATE = 'D:/DevCache/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-win64/chrome-headless-shell.exe';

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
};

export function resolveBrowserExecutable({ headed = false, gpuMode = 'auto', envPath = process.env.PF_CHROMIUM_PATH, existsSync = fs.existsSync } = {}) {
  if (envPath) return envPath;
  if (headed || gpuMode === 'hardware') {
    for (const cand of FULL_CHROME_CANDIDATES) {
      if (existsSync(cand)) return cand;
    }
    // Let Playwright resolve its full Chromium binary rather than falling back to headless_shell.
    return undefined;
  }
  for (const cand of FULL_CHROME_CANDIDATES) {
    if (existsSync(cand)) return cand;
  }
  return existsSync(HEADLESS_SHELL_CANDIDATE) ? HEADLESS_SHELL_CANDIDATE : undefined;
}

export function resolveEffectiveFrames({
  trackTime = true,
  hasGlCounter = false,
  glFramesDelta = 0,
  renderFramesDelta = 0,
  simTimeDeltaS = null,
  rafCount = 0,
  uiTickDelta = 0,
} = {}) {
  if (!trackTime) {
    return {
      effectiveFrames: Math.max(0, Number.isFinite(rafCount) ? rafCount : 0),
      effectiveSource: 'baseline-raf',
      simTimeFrozen: false,
    };
  }
  const simFrozen = typeof simTimeDeltaS === 'number' && Number.isFinite(simTimeDeltaS) && simTimeDeltaS <= 0;
  if (hasGlCounter) {
    if (simFrozen) {
      return { effectiveFrames: 0, effectiveSource: 'gl-counter-frozen-sim', simTimeFrozen: true };
    }
    return {
      effectiveFrames: Math.max(0, Number.isFinite(glFramesDelta) ? glFramesDelta : 0),
      effectiveSource: 'webgl-submitted-frames',
      simTimeFrozen: false,
    };
  }
  if (renderFramesDelta > 0) {
    if (simFrozen) {
      return { effectiveFrames: 0, effectiveSource: 'render-counter-frozen-sim', simTimeFrozen: true };
    }
    return {
      effectiveFrames: Math.max(0, renderFramesDelta),
      effectiveSource: 'stage-render-frames',
      simTimeFrozen: false,
    };
  }
  // Legacy fallback only when no stage counter exists; never treats idle rAF spins as presented frames.
  if (simFrozen) {
    return { effectiveFrames: 0, effectiveSource: 'ui-tick-frozen-sim', simTimeFrozen: true };
  }
  return {
    effectiveFrames: Math.max(0, Number.isFinite(uiTickDelta) ? uiTickDelta : 0),
    effectiveSource: 'ui-tick-fallback',
    simTimeFrozen: false,
  };
}

export function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

export function evaluateGpuRound(round, { isSoftwareRenderer, minRoundMs = 10000, requireHardware = true }) {
  const failures = [];
  if (!round || typeof round !== 'object') return { ok: false, failures: ['MISSING_ROUND'] };
  if (requireHardware && isSoftwareRenderer) failures.push('SOFTWARE_ONLY_NOT_HARDWARE');
  if (round.simTimeFrozen === true) failures.push('SIM_TIME_FROZEN');
  if (round.effectiveSource === 'raf-idle') failures.push('IDLE_RAF_SPIN_REJECTED');
  const spanMs = Number.isFinite(round.alignedSpanMs) ? round.alignedSpanMs : (round.wallClockMs ?? 0);
  if (spanMs < minRoundMs * 0.98) failures.push(`SHORT_ROUND_MS:${spanMs}`);
  const minFps = 60;
  if ((round.effectiveFps ?? 0) < minFps) failures.push(`LOW_FPS:${round.effectiveFps}`);
  // Strictly evaluate WebGL submission intervals when present; never let 210 Hz rAF intervals mask GL stalls.
  const p95 = Number.isFinite(round.glP95Ms) ? round.glP95Ms : (round.p95Ms ?? Infinity);
  const pctOver33 = Number.isFinite(round.glPctOver33_33ms) ? round.glPctOver33_33ms : (round.pctOver33_33ms ?? Infinity);
  if (p95 > 20) failures.push(`HIGH_P95_MS:${p95}`);
  if (pctOver33 > 1) failures.push(`HIGH_STALL_PCT:${pctOver33}`);
  if (round.checkRealtimeRate === true && Math.abs((round.realtimeRate ?? 0) - 1) > 0.05) {
    failures.push(`REALTIME_DRIFT:${round.realtimeRate}`);
  }
  return { ok: failures.length === 0, failures };
}

export function computeAlignedGlMetrics({
  firstGlTs = null,
  lastGlTs = null,
  firstGlCount = 0,
  lastGlCount = 0,
  firstRenderCount = 0,
  lastRenderCount = 0,
  firstSimTime = null,
  lastSimTime = null,
  glIntervals = [],
  rafIntervals = [],
  rafCount = 0,
  totalWallClockMs = 0,
  hasGlCounter = true,
  uiTickDelta = 0,
} = {}) {
  const glSorted = [...glIntervals].sort((a, b) => a - b);
  const rafSorted = [...rafIntervals].sort((a, b) => a - b);
  const glOver33 = glSorted.filter((d) => d > 33.33).length;
  const rafOver33 = rafSorted.filter((d) => d > 33.33).length;
  const hasAlignedWindow = firstGlTs !== null && lastGlTs !== null && lastGlTs > firstGlTs;
  const alignedSpanMs = hasAlignedWindow ? lastGlTs - firstGlTs : totalWallClockMs;
  const alignedSpanSec = alignedSpanMs / 1000;
  const glFramesDelta = Math.max(0, lastGlCount - firstGlCount);
  const renderFramesDelta = Math.max(0, lastRenderCount - firstRenderCount);
  const simTimeDeltaS =
    typeof firstSimTime === 'number' && typeof lastSimTime === 'number' && Number.isFinite(firstSimTime) && Number.isFinite(lastSimTime)
      ? lastSimTime - firstSimTime
      : null;
  const eff = resolveEffectiveFrames({
    trackTime: true,
    hasGlCounter,
    glFramesDelta,
    renderFramesDelta,
    simTimeDeltaS,
    rafCount,
    uiTickDelta,
  });
  const totalSec = totalWallClockMs / 1000;
  const effectiveFps = alignedSpanSec > 0 ? Number((eff.effectiveFrames / alignedSpanSec).toFixed(2)) : 0;
  const glP50Ms = Number(percentile(glSorted, 50).toFixed(2));
  const glP95Ms = Number(percentile(glSorted, 95).toFixed(2));
  const glP99Ms = Number(percentile(glSorted, 99).toFixed(2));
  const glMaxStallMs = Number((glSorted[glSorted.length - 1] ?? 0).toFixed(2));
  const glPctOver33_33ms = Number((glSorted.length ? (glOver33 / glSorted.length) * 100 : 0).toFixed(2));
  const rafP50Ms = Number(percentile(rafSorted, 50).toFixed(2));
  const rafP95Ms = Number(percentile(rafSorted, 95).toFixed(2));
  const rafP99Ms = Number(percentile(rafSorted, 99).toFixed(2));
  const rafMaxStallMs = Number((rafSorted[rafSorted.length - 1] ?? 0).toFixed(2));
  const rafPctOver33_33ms = Number((rafSorted.length ? (rafOver33 / rafSorted.length) * 100 : 0).toFixed(2));
  return {
    alignedSpanMs: Number(alignedSpanMs.toFixed(2)),
    wallClockMs: Number(alignedSpanMs.toFixed(2)),
    totalWallClockMs: Number(totalWallClockMs.toFixed(2)),
    rafCount,
    glFramesDelta,
    renderFramesDelta,
    uiTickDelta,
    effectivePresentedFrames: eff.effectiveFrames,
    effectiveSource: eff.effectiveSource,
    clockLocked60Hz: false,
    simTimeFrozen: eff.simTimeFrozen,
    effectiveFps,
    rafFps: totalSec > 0 ? Number((rafCount / totalSec).toFixed(2)) : 0,
    glP50Ms,
    glP95Ms,
    glP99Ms,
    glMaxStallMs,
    glPctOver33_33ms,
    rafP50Ms,
    rafP95Ms,
    rafP99Ms,
    rafMaxStallMs,
    rafPctOver33_33ms,
    // Primary latency fields mirror WebGL submitted intervals (never 210 Hz rAF callback intervals).
    p50Ms: glP50Ms,
    p95Ms: glP95Ms,
    p99Ms: glP99Ms,
    maxStallMs: glMaxStallMs,
    pctOver33_33ms: glPctOver33_33ms,
    simTimeDeltaS: simTimeDeltaS !== null ? Number(simTimeDeltaS.toFixed(4)) : null,
    realtimeRate: simTimeDeltaS !== null && alignedSpanSec > 0 ? Number((simTimeDeltaS / alignedSpanSec).toFixed(4)) : null,
    checkRealtimeRate: Boolean(simTimeDeltaS !== null && simTimeDeltaS > 0.05),
  };
}

export function evaluateGpuSummary({ rendererBackend, claimedHardwarePass, rounds, minRoundMs = 10000 }) {
  const isSoftwareRenderer = SOFTWARE_RE.test(String(rendererBackend ?? ''));
  if (isSoftwareRenderer) {
    return {
      isSoftwareRenderer: true,
      hardwareGpuVerified: false,
      status: claimedHardwarePass ? 'FAIL_SOFTWARE_SPOOFED_AS_HARDWARE' : 'SOFTWARE_ONLY_NOT_HARDWARE',
      failures: claimedHardwarePass ? ['SOFTWARE_RENDERER_CANNOT_CLAIM_HARDWARE_PASS'] : [],
    };
  }
  if (!Array.isArray(rounds) || rounds.length < 3) {
    return { isSoftwareRenderer: false, hardwareGpuVerified: false, status: 'NOT_RUN', failures: ['REQUIRE_3_ROUNDS'] };
  }
  const roundResults = rounds.map((r) => evaluateGpuRound(r, { isSoftwareRenderer: false, minRoundMs, requireHardware: true }));
  const allOk = roundResults.every((r) => r.ok);
  return {
    isSoftwareRenderer: false,
    hardwareGpuVerified: allOk,
    status: allOk ? 'PASS' : 'FAIL',
    failures: roundResults.flatMap((r, i) => r.failures.map((f) => `round${i + 1}:${f}`)),
  };
}

function runNegativeSelftest() {
  const goodRound = {
    wallClockMs: 10004,
    alignedSpanMs: 10004,
    effectiveFps: 60.0,
    p95Ms: 17.1,
    glP95Ms: 17.1,
    pctOver33_33ms: 0.2,
    glPctOver33_33ms: 0.2,
    rafP95Ms: 4.9,
    rafPctOver33_33ms: 0,
    checkRealtimeRate: true,
    realtimeRate: 1.0,
    effectiveSource: 'webgl-submitted-frames',
    clockLocked60Hz: false,
    simTimeFrozen: false,
  };
  const alignedBoundary = computeAlignedGlMetrics({
    firstGlTs: 1000,
    lastGlTs: 11004,
    firstGlCount: 180,
    lastGlCount: 780,
    firstRenderCount: 180,
    lastRenderCount: 780,
    firstSimTime: 3.0,
    lastSimTime: 13.0,
    glIntervals: Array.from({ length: 600 }, () => 16.67),
    rafIntervals: Array.from({ length: 2100 }, () => 4.76),
    rafCount: 2100,
    totalWallClockMs: 10008,
    hasGlCounter: true,
    uiTickDelta: 110,
  });
  const highRefresh144 = computeAlignedGlMetrics({
    firstGlTs: 1000,
    lastGlTs: 11004,
    firstGlCount: 200,
    lastGlCount: 1641,
    firstRenderCount: 200,
    lastRenderCount: 1641,
    firstSimTime: 2.0,
    lastSimTime: 12.004,
    glIntervals: Array.from({ length: 1441 }, () => 6.94),
    rafIntervals: Array.from({ length: 1441 }, () => 6.94),
    rafCount: 1441,
    totalWallClockMs: 10008,
    hasGlCounter: true,
    uiTickDelta: 110,
  });
  const throttledUiFrames = resolveEffectiveFrames({
    trackTime: true,
    hasGlCounter: true,
    glFramesDelta: 602,
    renderFramesDelta: 602,
    simTimeDeltaS: 10.02,
    rafCount: 602,
    uiTickDelta: 100,
  });
  const throttledRound = {
    ...goodRound,
    effectivePresentedFrames: throttledUiFrames.effectiveFrames,
    effectiveFps: Number((throttledUiFrames.effectiveFrames / 10).toFixed(2)),
    effectiveSource: throttledUiFrames.effectiveSource,
    simTimeFrozen: throttledUiFrames.simTimeFrozen,
  };
  const idleRafFrames = resolveEffectiveFrames({
    trackTime: true,
    hasGlCounter: true,
    glFramesDelta: 0,
    renderFramesDelta: 0,
    simTimeDeltaS: 0,
    rafCount: 600,
    uiTickDelta: 0,
  });
  const frozenRedrawFrames = resolveEffectiveFrames({
    trackTime: true,
    hasGlCounter: true,
    glFramesDelta: 600,
    renderFramesDelta: 600,
    simTimeDeltaS: 0,
    rafCount: 600,
    uiTickDelta: 0,
  });
  const headedExe = resolveBrowserExecutable({
    headed: true,
    gpuMode: 'hardware',
    envPath: undefined,
    existsSync: (p) => p.includes('chromium-1228/chrome-win64/chrome.exe') || p.includes('headless_shell'),
  });
  const checks = {
    realHardware3RoundsPass: evaluateGpuSummary({ rendererBackend: 'ANGLE (NVIDIA GeForce RTX 4060 Direct3D11)', claimedHardwarePass: false, rounds: [goodRound, goodRound, goodRound] }).status === 'PASS',
    softwareSpoofRejected: evaluateGpuSummary({ rendererBackend: 'ANGLE (Google SwiftShader)', claimedHardwarePass: true, rounds: [goodRound, goodRound, goodRound] }).status === 'FAIL_SOFTWARE_SPOOFED_AS_HARDWARE',
    softwareMarkedNotHardware: evaluateGpuSummary({ rendererBackend: 'llvmpipe', claimedHardwarePass: false, rounds: [goodRound, goodRound, goodRound] }).hardwareGpuVerified === false,
    lowFpsRejected: evaluateGpuRound({ ...goodRound, effectiveFps: 52.4 }, { isSoftwareRenderer: false }).ok === false,
    highP95Rejected: evaluateGpuRound({ ...goodRound, glP95Ms: 24.5, p95Ms: 24.5 }, { isSoftwareRenderer: false }).ok === false,
    highStallPctRejected: evaluateGpuRound({ ...goodRound, glPctOver33_33ms: 2.3, pctOver33_33ms: 2.3 }, { isSoftwareRenderer: false }).ok === false,
    shortRoundRejected: evaluateGpuRound({ ...goodRound, alignedSpanMs: 2000, wallClockMs: 2000 }, { isSoftwareRenderer: false }).ok === false,
    realtimeDriftRejected: evaluateGpuRound({ ...goodRound, realtimeRate: 0.72 }, { isSoftwareRenderer: false }).ok === false,
    uiThrottleDoesNotKillReal60Fps:
      throttledUiFrames.effectiveFrames === 602 &&
      throttledUiFrames.effectiveSource === 'webgl-submitted-frames' &&
      evaluateGpuRound(throttledRound, { isSoftwareRenderer: false }).ok === true,
    idleFakeRafRejected:
      idleRafFrames.effectiveFrames === 0 &&
      evaluateGpuRound({ ...goodRound, effectiveFps: 0, simTimeFrozen: idleRafFrames.simTimeFrozen }, { isSoftwareRenderer: false }).ok === false,
    frozenPhysicsEmptyRedrawRejected:
      frozenRedrawFrames.simTimeFrozen === true &&
      frozenRedrawFrames.effectiveFrames === 0 &&
      evaluateGpuRound({ ...goodRound, effectiveFps: 0, simTimeFrozen: true }, { isSoftwareRenderer: false }).ok === false,
    headedSelectsFullChromeNotShell:
      typeof headedExe === 'string' && headedExe.includes('chrome-win64/chrome.exe') && !headedExe.includes('headless_shell'),
    rafCannotMaskGlP95Stall:
      evaluateGpuRound({ ...goodRound, rafP95Ms: 4.9, p95Ms: 4.9, glP95Ms: 28, glPctOver33_33ms: 0.2 }, { isSoftwareRenderer: false }).ok === false,
    rafCannotMaskGlOver33Pct:
      evaluateGpuRound({ ...goodRound, rafP95Ms: 4.9, rafPctOver33_33ms: 0, pctOver33_33ms: 0, glP95Ms: 17.1, glPctOver33_33ms: 1.5 }, { isSoftwareRenderer: false }).ok === false,
    realDrop59_68Rejected:
      evaluateGpuRound({ ...goodRound, effectiveFps: 59.68, glP95Ms: 16.9, glPctOver33_33ms: 0.3 }, { isSoftwareRenderer: false }).ok === false,
    edge59_95StrictlyRejected:
      evaluateGpuRound({ ...goodRound, effectiveFps: 59.95, glP95Ms: 16.67, glPctOver33_33ms: 0, clockLocked60Hz: true }, { isSoftwareRenderer: false }).ok === false,
    aligned600In10004StrictlyRejected:
      alignedBoundary.glFramesDelta === 600 &&
      alignedBoundary.alignedSpanMs === 10004 &&
      alignedBoundary.effectiveFps < 60 &&
      alignedBoundary.clockLocked60Hz === false &&
      alignedBoundary.glP95Ms === 16.67 &&
      alignedBoundary.rafP95Ms === 4.76 &&
      evaluateGpuRound(alignedBoundary, { isSoftwareRenderer: false }).ok === false,
    strict60_0Passes:
      evaluateGpuRound({ ...goodRound, effectiveFps: 60.0, glP95Ms: 16.67, glPctOver33_33ms: 0 }, { isSoftwareRenderer: false }).ok === true,
    highRefresh144Passes:
      highRefresh144.glFramesDelta === 1441 &&
      highRefresh144.effectiveFps >= 140 &&
      highRefresh144.clockLocked60Hz === false &&
      evaluateGpuRound(highRefresh144, { isSoftwareRenderer: false }).ok === true,
  };
  const allOk = Object.values(checks).every(Boolean);
  console.log(JSON.stringify({ mode: 'negative-selftest', allOk, checks }, null, 2));
  process.exit(allOk ? 1 : 0);
}

function startStaticServer(distDir, basePrefix) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (basePrefix !== '/' && !pathname.startsWith(basePrefix)) { res.writeHead(404); res.end('Cross-base rejected'); return; }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
      res.setHeader('Content-Type', MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function waitForGlSettle(page, maxWaitMs = 2000) {
  await page.evaluate(
    async ({ capMs }) => {
      const readGl = () => {
        const el = document.querySelector('[data-testid="three-stage-container"]');
        const raw = el?.getAttribute('data-pf-gl-frame-count');
        return raw !== null && raw !== undefined && raw !== '' ? Number(raw) : null;
      };
      const start = performance.now();
      let prevGl = readGl();
      let prevTs = null;
      let stableRun = 0;
      await new Promise((resolve) => {
        const tick = (ts) => {
          const curGl = readGl();
          if (curGl === null || ts - start >= capMs) {
            resolve();
            return;
          }
          if (prevGl !== null && curGl > prevGl) {
            if (prevTs !== null) {
              const dt = ts - prevTs;
              stableRun = dt <= 22 ? stableRun + 1 : 0;
            }
            prevTs = ts;
            prevGl = curGl;
            if (stableRun >= 5) {
              resolve();
              return;
            }
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    },
    { capMs: maxWaitMs }
  );
}

async function sampleFrames(page, durationMs, checkSimTime = true) {
  const raw = await page.evaluate(
    async ({ ms, trackGl }) => {
      const readSnapshot = () => {
        const three = document.querySelector('[data-testid="three-stage-container"]');
        const glAttr = three?.getAttribute('data-pf-gl-frame-count');
        const renderAttr = three?.getAttribute('data-pf-render-count');
        const rawTimeAttr = three?.getAttribute('data-pf-sim-time-raw');
        const top = document.querySelector('[data-testid="topbar"]')?.textContent || '';
        const m = top.match(/(?:t\s*=|τ\s*=|物理)\s*([0-9]+(?:\.[0-9]+)?)/);
        const uiTime = m ? Number(m[1]) : NaN;
        const simTime = rawTimeAttr !== null && rawTimeAttr !== undefined && rawTimeAttr !== ''
          ? Number(rawTimeAttr)
          : Number.isFinite(uiTime)
            ? uiTime
            : three?.getAttribute('data-sim-time')
              ? Number(three.getAttribute('data-sim-time'))
              : three?.getAttribute('data-b1-time')
                ? Number(three.getAttribute('data-b1-time'))
                : NaN;
        return {
          hasGlCounter: glAttr !== null && glAttr !== undefined && glAttr !== '',
          glCount: glAttr ? Number(glAttr) : 0,
          renderCount: renderAttr ? Number(renderAttr) : 0,
          simTime,
          uiTime,
        };
      };

      const rafIntervals = [];
      const glIntervals = [];
      let rafCount = 0;
      let uiTickDelta = 0;
      let prevRafTs = null;
      let prevGlCount = null;
      let prevGlTs = null;
      let firstGlTs = null;
      let lastGlTs = null;
      let firstGlCount = 0;
      let lastGlCount = 0;
      let firstRenderCount = 0;
      let lastRenderCount = 0;
      let firstSimTime = null;
      let lastSimTime = null;
      let hasGlCounter = false;

      const startSnap = readSnapshot();
      hasGlCounter = startSnap.hasGlCounter;
      let prevUiTime = startSnap.uiTime;
      prevGlCount = startSnap.glCount;
      const tStart = performance.now();

      await new Promise((resolve) => {
        const tick = (ts) => {
          rafCount++;
          const cur = readSnapshot();
          if (cur.hasGlCounter) hasGlCounter = true;
          if (Number.isFinite(cur.uiTime) && Number.isFinite(prevUiTime) && cur.uiTime !== prevUiTime) {
            uiTickDelta++;
          }
          prevUiTime = cur.uiTime;
          if (prevRafTs !== null) rafIntervals.push(ts - prevRafTs);
          prevRafTs = ts;

          if (trackGl && cur.hasGlCounter) {
            if (prevGlCount !== null && cur.glCount > prevGlCount) {
              if (firstGlTs === null) {
                firstGlTs = ts;
                firstGlCount = cur.glCount;
                firstRenderCount = cur.renderCount;
                firstSimTime = cur.simTime;
                prevGlTs = ts;
                lastGlTs = ts;
                lastGlCount = cur.glCount;
                lastRenderCount = cur.renderCount;
                lastSimTime = cur.simTime;
              } else {
                const countDelta = cur.glCount - prevGlCount;
                const intervalMs = (ts - prevGlTs) / countDelta;
                for (let k = 0; k < countDelta; k++) glIntervals.push(intervalMs);
                prevGlTs = ts;
                lastGlTs = ts;
                lastGlCount = cur.glCount;
                lastRenderCount = cur.renderCount;
                lastSimTime = cur.simTime;
              }
              prevGlCount = cur.glCount;
              if (firstGlTs !== null && lastGlTs - firstGlTs >= ms) {
                resolve();
                return;
              }
            }
            if (firstGlTs === null && ts - tStart >= ms) {
              resolve();
              return;
            }
            if (firstGlTs !== null && ts - firstGlTs >= ms + 500) {
              resolve();
              return;
            }
          } else if (ts - tStart >= ms) {
            resolve();
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      const totalWallClockMs = performance.now() - tStart;
      const endSnap = readSnapshot();
      const sortedRaf = [...rafIntervals].sort((a, b) => a - b);
      const pctAt = (sorted, p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))] : 0;
      const rafOver33 = sortedRaf.filter((d) => d > 33.33).length;
      return {
        trackGl,
        hasGlCounter,
        totalWallClockMs,
        rafCount,
        rafIntervals,
        glIntervals,
        firstGlTs,
        lastGlTs,
        firstGlCount,
        lastGlCount,
        firstRenderCount,
        lastRenderCount,
        firstSimTime: Number.isFinite(firstSimTime) ? firstSimTime : null,
        lastSimTime: Number.isFinite(lastSimTime) ? lastSimTime : null,
        fallbackGlDelta: Math.max(0, endSnap.glCount - startSnap.glCount),
        fallbackRenderDelta: Math.max(0, endSnap.renderCount - startSnap.renderCount),
        fallbackSimDelta: Number.isFinite(startSnap.simTime) && Number.isFinite(endSnap.simTime) ? endSnap.simTime - startSnap.simTime : null,
        uiTickDelta,
        rafP50Ms: Number(pctAt(sortedRaf, 50).toFixed(2)),
        rafP95Ms: Number(pctAt(sortedRaf, 95).toFixed(2)),
        rafP99Ms: Number(pctAt(sortedRaf, 99).toFixed(2)),
        rafMaxStallMs: Number((sortedRaf[sortedRaf.length - 1] ?? 0).toFixed(2)),
        rafPctOver33_33ms: Number((sortedRaf.length ? (rafOver33 / sortedRaf.length) * 100 : 0).toFixed(2)),
      };
    },
    { ms: durationMs, trackGl: checkSimTime }
  );

  if (!checkSimTime) {
    const wallSec = raw.totalWallClockMs / 1000;
    return {
      wallClockMs: Number(raw.totalWallClockMs.toFixed(2)),
      alignedSpanMs: Number(raw.totalWallClockMs.toFixed(2)),
      totalWallClockMs: Number(raw.totalWallClockMs.toFixed(2)),
      rafCount: raw.rafCount,
      glFramesDelta: 0,
      renderFramesDelta: 0,
      uiTickDelta: 0,
      effectivePresentedFrames: raw.rafCount,
      effectiveSource: 'baseline-raf',
      clockLocked60Hz: false,
      simTimeFrozen: false,
      effectiveFps: wallSec > 0 ? Number((raw.rafCount / wallSec).toFixed(2)) : 0,
      rafFps: wallSec > 0 ? Number((raw.rafCount / wallSec).toFixed(2)) : 0,
      glP50Ms: null,
      glP95Ms: null,
      glP99Ms: null,
      glMaxStallMs: null,
      glPctOver33_33ms: null,
      rafP50Ms: raw.rafP50Ms,
      rafP95Ms: raw.rafP95Ms,
      rafP99Ms: raw.rafP99Ms,
      rafMaxStallMs: raw.rafMaxStallMs,
      rafPctOver33_33ms: raw.rafPctOver33_33ms,
      p50Ms: raw.rafP50Ms,
      p95Ms: raw.rafP95Ms,
      p99Ms: raw.rafP99Ms,
      maxStallMs: raw.rafMaxStallMs,
      pctOver33_33ms: raw.rafPctOver33_33ms,
      simTimeDeltaS: null,
      realtimeRate: null,
      checkRealtimeRate: false,
    };
  }

  return computeAlignedGlMetrics({
    firstGlTs: raw.firstGlTs,
    lastGlTs: raw.lastGlTs,
    firstGlCount: raw.firstGlTs !== null ? raw.firstGlCount : 0,
    lastGlCount: raw.firstGlTs !== null ? raw.lastGlCount : raw.fallbackGlDelta,
    firstRenderCount: raw.firstGlTs !== null ? raw.firstRenderCount : 0,
    lastRenderCount: raw.firstGlTs !== null ? raw.lastRenderCount : raw.fallbackRenderDelta,
    firstSimTime: raw.firstGlTs !== null ? raw.firstSimTime : 0,
    lastSimTime: raw.firstGlTs !== null ? raw.lastSimTime : raw.fallbackSimDelta,
    glIntervals: raw.glIntervals,
    rafIntervals: raw.rafIntervals,
    rafCount: raw.rafCount,
    totalWallClockMs: raw.totalWallClockMs,
    hasGlCounter: raw.hasGlCounter,
    uiTickDelta: raw.uiTickDelta,
  });
}

async function main() {
  if (process.argv.includes('--negative-selftest')) {
    runNegativeSelftest();
    return;
  }
  const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const batch = arg('batch');
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) throw new Error('Missing --batch=<name>');
  const distDir = path.resolve(arg('dist') || 'apps/web/dist');
  const basePrefix = arg('base-path') || '/PhysForge/';
  const gpuMode = arg('gpu-mode') || 'auto';
  const headed = process.argv.includes('--headed');
  const warmupMs = Number(arg('warmup-ms') || 3000);
  const roundMs = Number(arg('round-ms') || 10000);
  const models = arg('models') ? arg('models').split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_MODELS;
  const outPath = path.resolve('artifacts/v6', batch, 'hardware-gpu-60fps.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const isolatedFlags = [
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--disable-extensions',
    '--password-store=basic',
    '--use-mock-keychain',
  ];
  const launchArgs =
    gpuMode === 'software'
      ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...isolatedFlags]
      : ['--ignore-gpu-blocklist', '--enable-webgl', ...isolatedFlags];
  const executablePath = resolveBrowserExecutable({ headed, gpuMode });
  const { server, origin } = await startStaticServer(distDir, basePrefix);
  const browser = await chromium.launch({
    headless: !headed,
    executablePath,
    args: launchArgs,
  });

  let rendererBackend = 'unknown';
  let vendor = 'unknown';
  let measuredRefreshHz = 0;
  let baseline = null;
  const modelResults = {};

  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      return route.abort('blockedbyclient');
    });

    await page.goto('about:blank');
    const probe = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      let r = 'no-webgl';
      let v = 'unknown';
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        r = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
        v = dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL)) : String(gl.getParameter(gl.VENDOR));
      }
      let frames = 0;
      const t0 = performance.now();
      await new Promise((resolve) => {
        const step = (ts) => {
          frames++;
          if (ts - t0 >= 1000) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      const hz = Math.round(frames / ((performance.now() - t0) / 1000));
      return { rendererBackend: r, vendor: v, measuredRefreshHz: hz };
    });
    rendererBackend = probe.rendererBackend;
    vendor = probe.vendor;
    measuredRefreshHz = probe.measuredRefreshHz;

    const isSoftware = SOFTWARE_RE.test(rendererBackend);
    await page.waitForTimeout(Math.min(1000, warmupMs));
    baseline = await sampleFrames(page, Math.min(3000, roundMs), false);

    const effectiveRoundMs = isSoftware && gpuMode === 'auto' ? Math.min(roundMs, 2000) : roundMs;
    const effectiveRounds = isSoftware && gpuMode === 'auto' ? 1 : 3;

    // One-time browser/driver shader-cache & GPU power-state prewarm so the first model in the
    // list is not penalized by cold D3D11 pipeline compilation right after about:blank.
    if (!isSoftware && gpuMode === 'hardware' && models.length > 0) {
      const primeId = models[0];
      await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(primeId)}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(
        (id) => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
        primeId,
        { timeout: 15000 }
      );
      const primeBtn3d = page.getByTestId('btn-view-3d');
      if (!(await page.locator('[data-testid="three-stage-container"]').isVisible().catch(() => false))) {
        if (!(await primeBtn3d.isVisible().catch(() => false))) {
          await page.getByTestId('btn-tools-menu').click();
          await primeBtn3d.waitFor({ state: 'visible', timeout: 8000 });
        }
        await primeBtn3d.click();
        await page.keyboard.press('Escape');
        await page.locator('[data-testid="three-stage-container"]').waitFor({ state: 'visible', timeout: 20000 });
      }
      const primePlay = page.getByTestId('btn-play-pause');
      if (await primePlay.isVisible().catch(() => false) && !(await primePlay.isDisabled().catch(() => true))) {
        await primePlay.click();
      }
      await page.waitForTimeout(3000);
    }

    for (const modelId of models) {
      await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(modelId)}`, { waitUntil: 'networkidle' });
      await page.waitForFunction(
        (id) => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === id,
        modelId,
        { timeout: 15000 }
      );
      const btn3d = page.getByTestId('btn-view-3d');
      const threeVisible = await page.locator('[data-testid="three-stage-container"]').isVisible().catch(() => false);
      if (!threeVisible) {
        if (!(await btn3d.isVisible().catch(() => false))) {
          await page.getByTestId('btn-tools-menu').click();
          await btn3d.waitFor({ state: 'visible', timeout: 8000 });
        }
        await btn3d.click();
        await page.keyboard.press('Escape');
        await page.locator('[data-testid="three-stage-container"]').waitFor({ state: 'visible', timeout: 20000 });
      }
      const playBtn = page.getByTestId('btn-play-pause');
      if (await playBtn.isVisible().catch(() => false) && !(await playBtn.isDisabled().catch(() => true))) {
        await playBtn.click();
      }
      await page.waitForTimeout(isSoftware && gpuMode === 'auto' ? Math.min(warmupMs, 1000) : warmupMs);
      if (!isSoftware || gpuMode !== 'auto') {
        await waitForGlSettle(page, 2500);
      }
      const rounds = [];
      for (let ri = 0; ri < effectiveRounds; ri++) {
        rounds.push(await sampleFrames(page, effectiveRoundMs, true));
      }
      const evalSummary = evaluateGpuSummary({ rendererBackend, claimedHardwarePass: false, rounds, minRoundMs: roundMs });
      modelResults[modelId] = {
        rounds,
        status: evalSummary.status,
        hardwareGpuVerified: evalSummary.hardwareGpuVerified,
        failures: evalSummary.failures,
      };
    }
    await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }

  const isSoftwareRenderer = SOFTWARE_RE.test(rendererBackend);
  const allHwPass = !isSoftwareRenderer && Object.values(modelResults).every((m) => m.status === 'PASS');
  const recommendedCmd = `node scripts/verify-hardware-gpu-60fps.mjs --batch=<new-batch> --gpu-mode=hardware --headed --warmup-ms=3000 --round-ms=10000`;
  const report = {
    batch,
    basePrefix,
    distDir,
    generatedAtUtc: new Date().toISOString(),
    gpuMode,
    headed,
    executablePath: executablePath ?? 'playwright-default',
    rendererBackend,
    vendor,
    measuredRefreshHz,
    isSoftwareRenderer,
    hardwareGpuVerified: allHwPass,
    status: isSoftwareRenderer ? 'SOFTWARE_ONLY_NOT_HARDWARE' : allHwPass ? 'PASS' : 'FAIL',
    warmupMs,
    requestedRoundMs: roundMs,
    baseline,
    models: modelResults,
    recommendedHardwareCommand: recommendedCmd,
  };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    status: report.status,
    executablePath: report.executablePath,
    rendererBackend,
    vendor,
    measuredRefreshHz,
    isSoftwareRenderer,
    hardwareGpuVerified: report.hardwareGpuVerified,
    modelSummary: Object.fromEntries(Object.entries(modelResults).map(([k, v]) => [k, { status: v.status, r0Fps: v.rounds[0]?.effectiveFps, r0Gl: v.rounds[0]?.glFramesDelta, r0SpanMs: v.rounds[0]?.alignedSpanMs, r0GlP95: v.rounds[0]?.glP95Ms, r0GlOver33: v.rounds[0]?.glPctOver33_33ms, r0RafFps: v.rounds[0]?.rafFps, r0RafP95: v.rounds[0]?.rafP95Ms, r0UiTick: v.rounds[0]?.uiTickDelta }])),
    recommendedHardwareCommand: isSoftwareRenderer ? recommendedCmd : null,
  }, null, 2));
  if (gpuMode === 'hardware' && !allHwPass) process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().catch((err) => { console.error(err); process.exit(1); });
