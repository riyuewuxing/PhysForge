/**
 * V6 all-model Playwright matrix audit:
 * Visits canonical native models from `matrix-91x8-and-449.json` in fresh isolated batch output,
 * executes every preset in `[data-testid="preset-select"]` (recording exact `coveredPresetIds`),
 * checks 2 themes x 3 viewports using `evaluateStageGate` (48/48/272, area threshold, formula clipping,
 * preset/close button overlap), and captures console/page/external-HTTP errors.
 *
 * Does NOT overwrite historical reports or pretend to replace experiment-level quantitative checks.
 * Usage:
 *   node scripts/v6-audit-all-models-browser.mjs --batch=<name> --audit-batch=<srcBatch> [--models=id1,id2] [--limit=20] [--offset=0] [--base-path=/PhysForge/]
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { evaluateStageGate } from './verify-v6-fix-r4.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, 'apps/web/dist');

const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};

const VIEWPORTS = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
];

const STATIC_MODELS = new Set([
  'junior-pulley-system',
  'junior-liquid-pressure',
  'junior-series-parallel',
  'junior-ohms-law',
  'junior-plane-mirror',
  'gk-optics-thin-lens-mirror-combo',
  'optics-wave-interference',
  'tb-b1-force-composition',
  'tb-b3-meter-conversion',
  'tb-b3-closed-circuit-ui',
  'tb-x2-inductor-capacitor-ac',
  'tb-x3-oil-film-molecular-force',
  'tb-x3-nuclear-fission-fusion',
  'gk-em-dynamic-circuit-bridge',
]);

const MIXED_SEMANTIC_MODELS = new Set([
  'thermo-piston-gas-laws',
  'thermo-cycles-kinetic-md',
  'comp-relativity-quantum-tunneling',
  'modern-rutherford-bohr',
  'modern-nuclear-recoil-decay',
  'exp-mechanics-error-lab',
  'builder-circuit-mna',
  'junior-buoyancy-archimedes',
  'tb-b3-oersted-flux',
  'tb-x1-polarization-fiber',
  'tb-x2-ampere-force',
  'tb-x2-sensors-lab',
  'tb-x3-blackbody-debroglie',
  'tb-x3-nuclear-fission-fusion',
]);

// Models whose Web clockPolicy guarantees lock on static presets per matrix metadata.
const STRICT_CLOCK_LOCK_MODELS = new Set([
  'thermo-piston-gas-laws',
  'thermo-cycles-kinetic-md',
  'comp-relativity-quantum-tunneling',
  'modern-rutherford-bohr',
  'modern-nuclear-recoil-decay',
  'exp-mechanics-error-lab',
  'optics-wave-interference',
  'em-transformer-grid',
  'modern-photoelectric-compton',
  'gk-em-dynamic-circuit-bridge',
  'tb-b1-force-composition',
  'junior-pulley-system',
  'junior-liquid-pressure',
  'junior-series-parallel',
  'junior-ohms-law',
  'junior-plane-mirror',
  'gk-optics-thin-lens-mirror-combo',
]);

// Independent expected formula specifications for optics-wave-interference (O01).
// Presets may legitimately share formula IDs; content is validated against
// required symbols, units, forbidden tokens, and numeric expectations.
export const EXPECTED_O01_FORMULAS = {
  'air-wedge-flat-fringes': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\cos^2', '2\\pi nh/\\lambda', '\\delta/2'],
    symbolicForbidden: ['r_1=', 'h_1=', '\\sin\\beta/\\beta'],
    numericRequired: ['\\Delta x=', '\\mathrm{mm}', '\\delta=\\pi'],
    numericCheck: { regex: /\\Delta x\s*=\s*([0-9.]+)/, expected: 1.4061, absTol: 0.005, unit: 'mm' },
  },
  'air-wedge-concave-defect': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\cos^2', '2\\pi nh/\\lambda', '\\delta/2'],
    symbolicForbidden: ['r_1=', 'h_1=', '\\sin\\beta/\\beta'],
    numericRequired: ['\\Delta x=', '\\mathrm{mm}', '\\delta=\\pi'],
    numericCheck: { regex: /\\Delta x\s*=\s*([0-9.]+)/, expected: 1.2701, absTol: 0.005, unit: 'mm' },
  },
  'wedge-convex-defect': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\cos^2', '2\\pi nh/\\lambda', '\\delta/2'],
    symbolicForbidden: ['r_1=', 'h_1=', '\\sin\\beta/\\beta'],
    numericRequired: ['\\Delta x=', '\\mathrm{mm}', '\\delta=\\pi'],
    numericCheck: { regex: /\\Delta x\s*=\s*([0-9.]+)/, expected: 1.4061, absTol: 0.005, unit: 'mm' },
  },
  'wedge-zero-angle': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['h(x)\\equiv0', 'I/I_0', '\\cos^2(\\delta/2)'],
    symbolicForbidden: ['r_1=', '\\Delta x=', '\\sin\\beta/\\beta'],
    numericRequired: ['\\alpha=0', '\\delta=\\pi', 'I/I_0=', '无有限条纹间距'],
    numericCheck: { regex: /I\/I_0\s*=\s*([0-9.]+)/, expected: 0.0, absTol: 0.01, unit: '' },
  },
  'newtons-rings-standard': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['r_1=', '\\sqrt{2Rh_1-h_1^2}', 'h_1=', '\\frac{\\lambda}{2n}'],
    symbolicForbidden: ['\\cos^2', '\\sin\\beta/\\beta'],
    numericRequired: ['r_1=', '\\mathrm{mm}', '\\delta=\\pi'],
    numericCheck: { regex: /r_1\s*=\s*([0-9.]+)/, expected: 1.08536, absTol: 0.002, unit: 'mm' },
  },
  'newton-bright-center': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['r_1=', '\\sqrt{2Rh_1-h_1^2}', 'h_1=', '\\frac{\\lambda}{4n}'],
    symbolicForbidden: ['\\cos^2', '\\sin\\beta/\\beta'],
    numericRequired: ['r_1=', '\\mathrm{mm}', '\\delta=0'],
    numericCheck: { regex: /r_1\s*=\s*([0-9.]+)/, expected: 0.76746, absTol: 0.002, unit: 'mm' },
  },
  'newton-dense-outer-rings': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['r_1=', '\\sqrt{2Rh_1-h_1^2}', 'h_1=', '\\frac{\\lambda}{2n}'],
    symbolicForbidden: ['\\cos^2', '\\sin\\beta/\\beta'],
    numericRequired: ['r_1=', '\\mathrm{mm}', '\\delta=\\pi'],
    numericCheck: { regex: /r_1\s*=\s*([0-9.]+)/, expected: 0.33333, absTol: 0.002, unit: 'mm' },
  },
  'grating-missing-order-3': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\sin\\beta/\\beta', '\\sin N\\gamma'],
    symbolicForbidden: ['r_1=', '\\cos^2'],
    numericRequired: ['d/a=', 'k_{\\max}='],
    numericCheck: { regex: /d\/a\s*=\s*([0-9.]+)/, expected: 3.0, absTol: 0.005, unit: '' },
    numericChecks: [
      { regex: /d\/a\s*=\s*([0-9.]+)/, expected: 3.0, absTol: 0.005, unit: '' },
      { regex: /k_\{\\max\}\s*=\s*([0-9]+)/, expected: 18, absTol: 0, unit: '' },
    ],
  },
  'grating-rational-missing': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\sin\\beta/\\beta', '\\sin N\\gamma'],
    symbolicForbidden: ['r_1=', '\\cos^2'],
    numericRequired: ['d/a=', 'k_{\\max}='],
    numericCheck: { regex: /d\/a\s*=\s*([0-9.]+)/, expected: 2.5, absTol: 0.005, unit: '' },
    numericChecks: [
      { regex: /d\/a\s*=\s*([0-9.]+)/, expected: 2.5, absTol: 0.005, unit: '' },
      { regex: /k_\{\\max\}\s*=\s*([0-9]+)/, expected: 10, absTol: 0, unit: '' },
    ],
  },
  'grating-single-slit': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\sin\\beta/\\beta'],
    symbolicForbidden: ['\\sin N\\gamma', 'r_1=', '\\cos^2'],
    numericRequired: ['N=1'],
    numericCheck: { regex: /(?:^|[^0-9])N\s*=\s*([0-9]+)(?![0-9.])/, expected: 1, absTol: 0, unit: '' },
  },
  'grating-overlap-invalid': {
    formulaIds: ['wave-optics-eq'],
    symbolicRequired: ['I/I_0', '\\sin\\beta/\\beta'],
    symbolicForbidden: ['r_1=', '\\cos^2'],
    numericRequired: ['d<a'],
    numericCheck: null,
  },
};

const normTex = (s) => String(s ?? '').replace(/\s+/g, '');

export function verifyO01FormulaContent(pid, { formulaIds = [], symbolicAnnotations = [], numericAnnotations = null }) {
  const spec = EXPECTED_O01_FORMULAS[pid];
  if (!spec) {
    return { status: 'NOT_RUN', ok: true, missingTokens: [], forbiddenTokens: [], idMismatch: false, numericMismatch: null, reasons: ['no-spec-for-preset'] };
  }
  const rawIds = formulaIds.filter(Boolean);
  const actualIds = [...new Set(rawIds)];
  const hasDuplicateIds = rawIds.length !== actualIds.length;
  const idMismatch = hasDuplicateIds || actualIds.length !== spec.formulaIds.length || !spec.formulaIds.every((id) => actualIds.includes(id));
  const symJoined = symbolicAnnotations.map(normTex).join('||');
  const missingSymbolic = spec.symbolicRequired.filter((tok) => !symJoined.includes(normTex(tok)));
  const forbiddenFound = (spec.symbolicForbidden ?? []).filter((tok) => symJoined.includes(normTex(tok)));
  const reasons = [];
  if (hasDuplicateIds) reasons.push(`formula-id-duplicate: got [${rawIds.join(',')}]`);
  if (idMismatch) reasons.push(`formula-id-mismatch: expected [${spec.formulaIds.join(',')}], got [${actualIds.join(',')}]`);
  if (missingSymbolic.length > 0) reasons.push(`missing-symbolic-tokens: ${missingSymbolic.join(', ')}`);
  if (forbiddenFound.length > 0) reasons.push(`forbidden-symbolic-tokens: ${forbiddenFound.join(', ')}`);

  let missingNumeric = [];
  let numericMismatch = null;
  if (!Array.isArray(numericAnnotations) || numericAnnotations.length === 0) {
    reasons.push('missing-numeric-snapshot');
  } else {
    const numJoined = numericAnnotations.map(normTex).join('||');
    missingNumeric = spec.numericRequired.filter((tok) => !numJoined.includes(normTex(tok)));
    if (missingNumeric.length > 0) reasons.push(`missing-numeric-tokens: ${missingNumeric.join(', ')}`);
    const checks = Array.isArray(spec.numericChecks)
      ? spec.numericChecks
      : spec.numericCheck
        ? [spec.numericCheck]
        : [];
    const joinedRaw = numericAnnotations.join(' || ');
    for (const nc of checks) {
      const m = joinedRaw.match(nc.regex);
      const val = m ? Number(m[1]) : NaN;
      if (!Number.isFinite(val) || Math.abs(val - nc.expected) > nc.absTol) {
        numericMismatch = { expected: nc.expected, actual: Number.isFinite(val) ? val : null, absTol: nc.absTol, unit: nc.unit };
        reasons.push(`numeric-value-mismatch: expected ${nc.expected}±${nc.absTol}${nc.unit}, got ${Number.isFinite(val) ? val : 'missing'}`);
      }
    }
  }
  const ok = reasons.length === 0;
  return {
    status: ok ? 'PASS' : 'FAIL',
    ok,
    expectedFormulaIds: spec.formulaIds,
    actualFormulaIds: actualIds,
    missingTokens: [...missingSymbolic, ...missingNumeric],
    forbiddenTokens: forbiddenFound,
    idMismatch,
    numericMismatch,
    reasons,
  };
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function normalizeBasePrefix(raw) {
  let s = String(raw ?? '/PhysForge/').trim();
  if (!s.startsWith('/')) s = '/' + s;
  if (!s.endsWith('/')) s = s + '/';
  return s;
}

function clipRect(r, bounds) {
  if (!r || !bounds) return null;
  const left = Math.max(r.left, bounds.left);
  const top = Math.max(r.top, bounds.top);
  const right = Math.min(r.right, bounds.right);
  const bottom = Math.min(r.bottom, bounds.bottom);
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

function unionRectArea(rects) {
  const valid = rects.filter((r) => r && r.right > r.left && r.bottom > r.top);
  if (valid.length === 0) return 0;
  const xs = [...new Set(valid.flatMap((r) => [r.left, r.right]))].sort((a, b) => a - b);
  let total = 0;
  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const w = x1 - x0;
    if (w <= 0) continue;
    const intervals = valid
      .filter((r) => r.left <= x0 && r.right >= x1)
      .map((r) => [r.top, r.bottom])
      .sort((a, b) => a[0] - b[0]);
    if (intervals.length === 0) continue;
    let [curS, curE] = intervals[0];
    let h = 0;
    for (let j = 1; j < intervals.length; j++) {
      const [s, e] = intervals[j];
      if (s <= curE) {
        if (e > curE) curE = e;
      } else {
        h += curE - curS;
        curS = s;
        curE = e;
      }
    }
    h += curE - curS;
    total += w * h;
  }
  return total;
}

function startServer(basePrefix) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(reqUrl.pathname);
      if (!pathname.startsWith(basePrefix)) {
        res.writeHead(404);
        res.end(`Not under ${basePrefix}`);
        return;
      }
      let rel = pathname.slice(basePrefix.length);
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.resolve(distDir, rel);
      if (!filePath.startsWith(distDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Missing file: ' + rel);
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': ext === '.svg' ? 'image/svg+xml' : (MIME[ext] ?? 'application/octet-stream') });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, origin: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function measureModelStage(page, isStatic) {
  const raw = await page.evaluate(() => {
    const r = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
      const b = el.getBoundingClientRect();
      return b.width > 0 && b.height > 0 ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom } : null;
    };
    const stageEl =
      r('[data-testid="simulation-canvas"]') ??
      r('[data-testid="three-stage-container"] canvas') ??
      r('[data-testid="v5-svg-canvas"]') ??
      r('canvas');
    const stageKind = document.querySelector('[data-testid="v5-svg-canvas"]')
      ? 'svg'
      : document.querySelector('[data-testid="three-stage-container"] canvas')
        ? 'three'
        : document.querySelector('[data-testid="simulation-canvas"], canvas')
          ? 'canvas'
          : 'missing';
    const formulaCard = document.querySelector('[data-testid="right-control-panel"] [data-testid="formula-card"]');
    const formulaClipped = Boolean(formulaCard && formulaCard.scrollHeight > formulaCard.clientHeight + 2);
    const presetRect = r('[data-testid="preset-select"]');
    const closeRect = r('[data-testid="btn-close-parameter-panel"]');
    const presetCloseOverlap = Boolean(
      presetRect && closeRect &&
      !(presetRect.right <= closeRect.left || presetRect.left >= closeRect.right || presetRect.bottom <= closeRect.top || presetRect.top >= closeRect.bottom)
    );
    const bannerRect = r('[data-testid="experiment-task-banner"]');
    const bannerTextOverlaps = [];
    let bannerCheckStatus = 'not-applicable';
    if (bannerRect) {
      if (stageKind === 'svg') {
        bannerCheckStatus = 'measured';
        const svg = document.querySelector('[data-testid="v5-svg-canvas"]');
        for (const t of svg?.querySelectorAll('text') ?? []) {
          const b = t.getBoundingClientRect();
          if (b.width <= 0 || b.height <= 0) continue;
          const hit = !(b.right <= bannerRect.left || b.left >= bannerRect.right || b.bottom <= bannerRect.top || b.top >= bannerRect.bottom);
          if (hit) {
            bannerTextOverlaps.push({
              text: (t.textContent ?? '').trim(),
              rect: { left: Math.round(b.left), top: Math.round(b.top), right: Math.round(b.right), bottom: Math.round(b.bottom) },
            });
          }
        }
      } else {
        const mainCanvas =
          document.querySelector('[data-testid="simulation-canvas"]') ??
          document.querySelector('[data-testid="three-stage-container"] canvas') ??
          document.querySelector('canvas');
        const logMap = window.__pfCanvasTextLogByCanvas;
        if (mainCanvas && logMap && typeof logMap.get === 'function') {
          bannerCheckStatus = 'measured';
          const log = logMap.get(mainCanvas) ?? [];
          for (const item of log) {
            if (!item.text || !item.text.trim()) continue;
            const hit = !(item.right <= bannerRect.left || item.left >= bannerRect.right || item.bottom <= bannerRect.top || item.top >= bannerRect.bottom);
            if (hit) {
              bannerTextOverlaps.push({
                text: item.text,
                rect: { left: Math.round(item.left), top: Math.round(item.top), right: Math.round(item.right), bottom: Math.round(item.bottom) },
              });
            }
          }
        } else {
          bannerCheckStatus = 'unverified';
        }
      }
    }
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      theme: document.documentElement.getAttribute('data-theme') || 'unknown',
      stageKind,
      header: r('[data-testid="topbar"]'),
      rail: r('[data-testid="left-catalog-rail"]'),
      canvas: stageEl,
      scopeOpenSvg: Boolean(document.querySelector('[data-testid="floating-scope-dock"] svg')),
      formulaClipped,
      presetCloseOverlap,
      bannerCheckStatus,
      bannerTextOverlaps,
      overlays: {
        rightPanel: r('[data-testid="right-control-panel"]'),
        banner: bannerRect,
        scopeDock: r('[data-testid="floating-scope-dock"]'),
        expandScopeBtn: r('[data-testid="btn-expand-oscilloscope"]'),
        toolDock: r('[data-testid="stage-tool-dock"]'),
      },
    };
  });

  if (!raw.canvas || raw.stageKind === 'missing') {
    const gate = evaluateStageGate({ stageKind: 'missing', canvasArea: 0, unobstructedVsCanvas: 0, headerHeight: null, railWidth: null, panelWidth: null }, isStatic);
    return {
      viewport: `${raw.vw}x${raw.vh}`,
      theme: raw.theme,
      stageKind: 'missing',
      headerHeight: null,
      railWidth: null,
      panelWidth: null,
      scopeOpenSvg: false,
      canvasArea: 0,
      unionOccludedArea: 0,
      unobstructedVsCanvas: 0,
      threshold: gate.threshold,
      formulaClipped: raw.formulaClipped,
      presetCloseOverlap: raw.presetCloseOverlap,
      meetsShellSizes: false,
      meetsAreaThreshold: false,
      bannerCheckStatus: 'missing-stage',
      noBannerTextOverlap: null,
      bannerTextOverlaps: [],
      error: 'MISSING_STAGE_ELEMENT',
    };
  }
  const canvasArea = (raw.canvas.right - raw.canvas.left) * (raw.canvas.bottom - raw.canvas.top);
  const clipped = Object.values(raw.overlays).map((x) => clipRect(x, raw.canvas)).filter(Boolean);
  const unionOccludedArea = unionRectArea(clipped);
  const unobstructedExact = canvasArea > 0 ? Math.max(0, canvasArea - unionOccludedArea) / canvasArea : 0;
  const headerHeight = raw.header ? Math.round(raw.header.bottom - raw.header.top) : null;
  const railWidth = raw.rail ? Math.round(raw.rail.right - raw.rail.left) : null;
  const panelWidth = raw.overlays.rightPanel ? Math.round(raw.overlays.rightPanel.right - raw.overlays.rightPanel.left) : null;
  const effectiveStatic = isStatic && !raw.scopeOpenSvg;
  const gate = evaluateStageGate(
    {
      stageKind: raw.stageKind,
      canvasArea,
      unobstructedVsCanvas: unobstructedExact,
      headerHeight,
      railWidth,
      panelWidth,
      formulaClipped: raw.formulaClipped,
      presetCloseOverlap: raw.presetCloseOverlap,
      bannerTextOverlaps: raw.bannerTextOverlaps,
    },
    effectiveStatic
  );
  const noBannerTextOverlap =
    raw.bannerCheckStatus === 'measured' ? raw.bannerTextOverlaps.length === 0 : null;
  return {
    viewport: `${raw.vw}x${raw.vh}`,
    theme: raw.theme,
    stageKind: raw.stageKind,
    headerHeight,
    railWidth,
    panelWidth,
    scopeOpenSvg: raw.scopeOpenSvg,
    canvasArea: Math.round(canvasArea),
    unionOccludedArea: Math.round(unionOccludedArea),
    unobstructedVsCanvas: Number(unobstructedExact.toFixed(4)),
    threshold: gate.threshold,
    formulaClipped: raw.formulaClipped,
    presetCloseOverlap: raw.presetCloseOverlap,
    meetsShellSizes: gate.meetsShellSizes,
    meetsAreaThreshold: gate.meetsAreaThreshold,
    bannerCheckStatus: raw.bannerCheckStatus,
    noBannerTextOverlap,
    bannerTextOverlaps: raw.bannerTextOverlaps,
  };
}

function getArg(name, fallback = '') {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3).trim() : fallback;
}

export { startServer, measureModelStage };

async function run() {
  const batch = getArg('batch');
  const injectMismatch = process.argv.includes('--inject-preset-mismatch');
  const injectMissing = process.argv.includes('--inject-preset-missing');
  const injectEmpty = process.argv.includes('--inject-preset-empty');
  const injectStale = process.argv.includes('--inject-preset-stale');
  const injectFormulaStale = process.argv.includes('--inject-formula-stale');
  const injectFlags = [
    injectMismatch ? 'preset-mismatch' : null,
    injectMissing ? 'preset-missing' : null,
    injectEmpty ? 'preset-empty' : null,
    injectStale ? 'preset-stale' : null,
    injectFormulaStale ? 'formula-stale' : null,
  ].filter(Boolean);
  if (injectFlags.length > 1) {
    throw new Error(`Only one fault injection flag may be used at a time: ${injectFlags.join(', ')}`);
  }
  const injectedFault = injectFlags[0] ?? null;
  if (injectedFault && (!batch?.endsWith('-negative') || getArg('models') !== 'optics-wave-interference')) {
    throw new Error('Fault injection requires a separate *-negative batch and --models=optics-wave-interference');
  }
  const auditBatch = getArg('audit-batch', batch);
  if (!batch || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(batch)) {
    throw new Error(`Missing or invalid --batch=<name>: "${batch}"`);
  }
  const basePrefix = normalizeBasePrefix(getArg('base-path', '/PhysForge/'));
  const modelsFilterRaw = getArg('models');
  const limit = Number(getArg('limit', '0'));
  const offset = Number(getArg('offset', '0'));
  const allowOverwrite = process.argv.includes('--allow-overwrite');
  const saveShots = process.argv.includes('--shots');

  const auditPath = path.join(repoRoot, 'artifacts/v6', auditBatch, 'matrix-91x8-and-449.json');
  if (!fs.existsSync(auditPath)) {
    throw new Error(`Missing audit source: ${path.relative(repoRoot, auditPath)}`);
  }
  const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
  const expectedPresets = new Map();
  const expectedPresetMeta = new Map();
  for (const p of audit.presets ?? []) {
    if (!expectedPresets.has(p.id)) expectedPresets.set(p.id, []);
    expectedPresets.get(p.id).push(p.preset);
    expectedPresetMeta.set(`${p.id}::${p.preset}`, {
      isStatic: Boolean(p.isStatic),
      classification: String(p.classification ?? ''),
    });
  }

  let targetModels = (audit.matrix ?? []).map((m) => m.id);
  if (modelsFilterRaw) {
    const wanted = new Set(modelsFilterRaw.split(',').map((x) => x.trim()).filter(Boolean));
    targetModels = targetModels.filter((id) => wanted.has(id));
  }
  if (offset > 0) targetModels = targetModels.slice(offset);
  if (limit > 0) targetModels = targetModels.slice(0, limit);

  const outDir = path.join(repoRoot, 'artifacts/ui-audit/v6', batch);
  const outPath = path.join(outDir, 'all-models-report.json');
  if (fs.existsSync(outPath) && !allowOverwrite) {
    throw new Error(`Refusing to overwrite ${path.relative(repoRoot, outPath)}`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const indexHtmlPath = path.join(distDir, 'index.html');
  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  const scriptMatch = indexHtml.match(/<script[^>]+type="module"[^>]+src="([^"]+)"/);
  if (!scriptMatch || !scriptMatch[1].startsWith(basePrefix)) {
    throw new Error(`dist basePath mismatch for ${basePrefix}`);
  }
  const entryAbs = path.resolve(distDir, scriptMatch[1].slice(basePrefix.length));

  const { server, origin } = await startServer(basePrefix);
  const fallbackExe = 'D:\\DevCache\\ms-playwright\\chromium_headless_shell-1228\\chrome-headless-shell-win64\\chrome-headless-shell.exe';
  const executablePath = process.env.PF_CHROMIUM_PATH || (fs.existsSync(fallbackExe) ? fallbackExe : undefined);
  const browser = await chromium.launch({ headless: true, executablePath });

  const modelReports = [];
  const allViewportRows = [];
  const presetCoverage = {};
  const globalErrors = [];
  const blockedExternal = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await context.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
      const parsed = new URL(u);
      if (parsed.origin === origin) return route.continue();
      blockedExternal.push(u);
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => globalErrors.push({ type: 'pageerror', msg: e.message }));
    page.on('console', (m) => {
      if (m.type() === 'error') globalErrors.push({ type: 'console.error', msg: m.text() });
    });

    for (const modelId of targetModels) {
      const errStart = globalErrors.length;
      const extStart = blockedExternal.length;
      const isStatic = STATIC_MODELS.has(modelId);
      const expectedPresetIds = expectedPresets.get(modelId) ?? [];
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.goto(`${origin}${basePrefix}?model=${encodeURIComponent(modelId)}`, { waitUntil: 'domcontentloaded' });
      let loaded = false;
      try {
        await page.waitForSelector('[data-testid="app-shell"]', { timeout: 12000 });
        await page.waitForTimeout(260);
        loaded = true;
      } catch {
        loaded = false;
      }
      const shellModel = loaded ? await page.locator('[data-testid="app-shell"]').getAttribute('data-model-id') : null;
      const idOk = shellModel === modelId;

      const vpRows = [];
      const coveredPresetIds = [];
      const presetErrors = [];
      const presetFormulas = {};
      const presetSemantics = {
        checkedCount: 0,
        staticLockedCount: 0,
        dynamicUnlockedCount: 0,
        areaMeasuredCount: 0,
        areaFailPresets: [],
        buttonMismatchPresets: [],
        expectedMismatchPresets: [],
        rows: {},
      };
      const formulaSummary = {
        hasFormulaCard: false,
        rowCount: 0,
        allFiniteText: null,
        checkedPresetCount: 0,
        validPresetCount: 0,
        nonFinitePresetCount: 0,
        emptyCardPresetCount: 0,
        unverifiedPresetCount: 0,
        notApplicablePresetCount: 0,
      };

      if (loaded) {
        for (const theme of ['chalkboard', 'projector']) {
          const curTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'chalkboard');
          if (curTheme !== theme) {
            await page.locator('[data-testid="btn-rail-settings"]').click().catch(() => {});
            await page.locator('[data-testid="btn-rail-theme"]').click().catch(() => {});
            await page.waitForTimeout(140);
          }
          for (const vp of VIEWPORTS) {
            await page.setViewportSize(vp);
            await page.waitForTimeout(120);
            const m = await measureModelStage(page, isStatic);
            const row = { modelId, theme: m.theme, ...m };
            vpRows.push(row);
            allViewportRows.push(row);
            if (saveShots && vp.width === 1280 && theme === 'chalkboard') {
              const shotPath = path.join(outDir, `model-${modelId}-chalkboard.png`);
              await page.screenshot({ path: shotPath });
              row.screenshotPath = path.relative(repoRoot, shotPath);
            }
          }
        }
        // Restore chalkboard 1280x720
        const endTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme') || 'chalkboard');
        if (endTheme !== 'chalkboard') {
          await page.locator('[data-testid="btn-rail-settings"]').click().catch(() => {});
          await page.locator('[data-testid="btn-rail-theme"]').click().catch(() => {});
          await page.waitForTimeout(100);
        }
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.waitForTimeout(100);

        // Execute every preset ID exposed in preset-select and verify formula state inside the loop.
        const presetSel = page.locator('[data-testid="preset-select"]');
        const hasSelect = (await presetSel.count()) > 0;
        const readPresetFormula = async () =>
          page.evaluate(() => {
            const shell = document.querySelector('[data-testid="app-shell"]');
            const sel = document.querySelector('[data-testid="preset-select"]');
            const card = document.querySelector('[data-testid="formula-card"]');
            const stage =
              document.querySelector('[data-testid="simulation-canvas"]') ??
              document.querySelector('[data-testid="three-stage-container"] canvas') ??
              document.querySelector('[data-testid="v5-svg-canvas"]') ??
              document.querySelector('canvas');
            const sr = stage ? stage.getBoundingClientRect() : null;
            const renderReady = Boolean(sr && sr.width > 100 && sr.height > 100);
            const activeModelAttr = shell?.getAttribute('data-model-id') ?? null;
            const activePresetAttr = shell?.hasAttribute('data-active-preset')
              ? shell.getAttribute('data-active-preset')
              : null;
            const selectedValue = sel instanceof HTMLSelectElement ? sel.value : null;
            if (!card) {
              return {
                activeModelAttr,
                selectedValue,
                activePresetAttr,
                renderReady,
                hasFormulaCard: false,
                rowCount: 0,
                formulaIds: [],
                annotations: [],
                allFiniteText: null,
                formulaStatus: 'unverified',
                missingReason: 'formula-card-absent',
              };
            }
            const formulaIds = [...card.querySelectorAll('[data-formula-id]')].map((el) => el.getAttribute('data-formula-id') ?? '');
            const anns = [...card.querySelectorAll('annotation[encoding="application/x-tex"]')].map((el) => el.textContent ?? '');
            const bad = anns.some((t) => /\bNaN\b|\bInfinity\b/.test(t));
            if (anns.length === 0) {
              return {
                activeModelAttr,
                selectedValue,
                activePresetAttr,
                renderReady,
                hasFormulaCard: true,
                rowCount: 0,
                formulaIds,
                annotations: [],
                allFiniteText: null,
                formulaStatus: 'empty-card',
                missingReason: 'no-katex-annotations',
              };
            }
            return {
              activeModelAttr,
              selectedValue,
              activePresetAttr,
              renderReady,
              hasFormulaCard: true,
              rowCount: anns.length,
              formulaIds,
              annotations: anns,
              allFiniteText: !bad,
              formulaStatus: bad ? 'non-finite' : 'valid',
              missingReason: bad ? 'non-finite-token-in-formula' : null,
            };
          });

        if (hasSelect) {
          const optionVals = await presetSel.locator('option').evaluateAll((opts) => opts.map((o) => o.value).filter(Boolean));
          let previousPid = null;
          let cachedStaleFormulaHtml = null;
          for (const pid of optionVals) {
            const pErrStart = globalErrors.length;
            try {
              await presetSel.selectOption(pid);
              if (injectedFault && injectedFault !== 'formula-stale' && pid === 'air-wedge-flat-fringes') {
                await page.locator('[data-testid="app-shell"]').evaluate(
                  (shell, { fault, prev }) => {
                    if (fault === 'preset-mismatch') {
                      shell.setAttribute('data-active-preset', 'injected-mismatch');
                    } else if (fault === 'preset-missing') {
                      shell.removeAttribute('data-active-preset');
                    } else if (fault === 'preset-empty') {
                      shell.setAttribute('data-active-preset', '');
                    } else if (fault === 'preset-stale') {
                      shell.setAttribute('data-active-preset', prev || 'stale-previous-preset');
                    }
                  },
                  { fault: injectedFault, prev: previousPid }
                );
              }
              // Wait strictly for model id, select value, and non-empty host active preset to agree.
              let waitTimedOut = false;
              let waitError = null;
              try {
                await page.waitForFunction(
                  ({ expectedModelId, expectedPid }) => {
                    const shell = document.querySelector('[data-testid="app-shell"]');
                    if (!shell || shell.getAttribute('data-model-id') !== expectedModelId) return false;
                    const sel = document.querySelector('[data-testid="preset-select"]');
                    if (!(sel instanceof HTMLSelectElement) || sel.value !== expectedPid) return false;
                    const active = shell.getAttribute('data-active-preset');
                    return typeof active === 'string' && active.length > 0 && active === expectedPid;
                  },
                  { expectedModelId: modelId, expectedPid: pid },
                  { timeout: injectedFault && injectedFault !== 'formula-stale' && pid === 'air-wedge-flat-fringes' ? 600 : 4000 }
                );
              } catch (waitErr) {
                waitTimedOut = true;
                waitError = String(waitErr?.message ?? waitErr);
              }
              await page.evaluate(
                () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
              );
              await page.waitForTimeout(80);
              if (injectedFault === 'formula-stale' && pid === 'air-wedge-flat-fringes') {
                cachedStaleFormulaHtml = await page.evaluate(() => {
                  const card = document.querySelector('[data-testid="formula-card"]');
                  return card ? card.innerHTML : null;
                });
              }
              let fInfo;
              let numericAnnotations = null;
              let restoredFormulaDom = false;
              const didInjectFormulaSwap = Boolean(
                injectedFault === 'formula-stale' && pid === 'newtons-rings-standard' && cachedStaleFormulaHtml
              );
              if (didInjectFormulaSwap) {
                await page.evaluate((html) => {
                  const card = document.querySelector('[data-testid="formula-card"]');
                  if (!card) return;
                  window.__pfSavedFormulaCardChildren = [...card.childNodes];
                  const holder = document.createElement('div');
                  holder.innerHTML = html;
                  card.replaceChildren(...holder.childNodes);
                }, cachedStaleFormulaHtml);
              }
              try {
                fInfo = await readPresetFormula();
                if (modelId === 'optics-wave-interference' && !didInjectFormulaSwap) {
                  const toggleBtn = page.locator('[data-testid="btn-toggle-formula-values"]');
                  if ((await toggleBtn.count()) > 0) {
                    const wasPressed = (await toggleBtn.getAttribute('aria-pressed')) === 'true';
                    if (!wasPressed) {
                      await toggleBtn.click();
                      await page.waitForTimeout(80);
                      const nowPressed = (await toggleBtn.getAttribute('aria-pressed')) === 'true';
                      const numSnap = await readPresetFormula();
                      if (
                        nowPressed &&
                        numSnap.activeModelAttr === modelId &&
                        numSnap.selectedValue === pid &&
                        numSnap.activePresetAttr === pid
                      ) {
                        numericAnnotations = numSnap.annotations;
                      }
                      await toggleBtn.click();
                      await page.waitForTimeout(60);
                    } else {
                      numericAnnotations = fInfo.annotations;
                    }
                  }
                } else if (didInjectFormulaSwap) {
                  numericAnnotations = fInfo.annotations;
                }
              } finally {
                if (didInjectFormulaSwap) {
                  restoredFormulaDom = await page.evaluate(() => {
                    const card = document.querySelector('[data-testid="formula-card"]');
                    const saved = window.__pfSavedFormulaCardChildren;
                    if (!card || !Array.isArray(saved)) return false;
                    card.replaceChildren(...saved);
                    delete window.__pfSavedFormulaCardChildren;
                    return true;
                  });
                }
              }
              const contentCheck = modelId === 'optics-wave-interference'
                ? verifyO01FormulaContent(pid, {
                    formulaIds: fInfo.formulaIds ?? [],
                    symbolicAnnotations: fInfo.annotations ?? [],
                    numericAnnotations,
                  })
                : { status: 'NOT_RUN', ok: true, missingTokens: [], forbiddenTokens: [], idMismatch: false, numericMismatch: null, reasons: ['semantic-check-not-implemented-for-model'] };
              const pErrs = globalErrors.slice(pErrStart).map((e) => `${e.type}: ${e.msg}`);
              const mismatchReasons = [];
              if (waitTimedOut) mismatchReasons.push(`wait-timeout: ${waitError}`);
              if (fInfo.activeModelAttr !== modelId) {
                mismatchReasons.push(`model-id-mismatch: expected ${modelId}, got ${String(fInfo.activeModelAttr)}`);
              }
              if (fInfo.selectedValue !== pid) {
                mismatchReasons.push(`select-mismatch: expected ${pid}, got ${String(fInfo.selectedValue)}`);
              }
              if (fInfo.activePresetAttr === null) {
                mismatchReasons.push(`active-preset-missing: expected ${pid}`);
              } else if (fInfo.activePresetAttr === '') {
                mismatchReasons.push(`active-preset-empty: expected ${pid}`);
              } else if (fInfo.activePresetAttr !== pid) {
                mismatchReasons.push(`active-preset-mismatch: expected ${pid}, got ${fInfo.activePresetAttr}`);
              }
              if (!fInfo.renderReady) {
                mismatchReasons.push('stage-not-render-ready');
              }
              if (contentCheck.status === 'FAIL') {
                for (const r of contentCheck.reasons) mismatchReasons.push(`formula-content-${r}`);
              }
              let semanticInfo = null;
              if (!injectedFault) {
                const btnState = await page.evaluate(() => {
                  const play = document.querySelector('[data-testid="btn-play-pause"]');
                  const step = document.querySelector('[data-testid="btn-step"]');
                  const scopeOpenSvg = Boolean(document.querySelector('[data-testid="floating-scope-dock"] svg'));
                  return {
                    playDisabled: play instanceof HTMLButtonElement ? play.disabled : null,
                    stepDisabled: step instanceof HTMLButtonElement ? step.disabled : null,
                    scopeOpenSvg,
                  };
                });
                const clockLockedObserved = btnState.playDisabled === true && btnState.stepDisabled === true;
                const buttonParityOk = btnState.playDisabled === btnState.stepDisabled;
                const meta = expectedPresetMeta.get(`${modelId}::${pid}`) ?? null;
                presetSemantics.checkedCount++;
                if (clockLockedObserved) presetSemantics.staticLockedCount++;
                else presetSemantics.dynamicUnlockedCount++;
                if (!buttonParityOk) {
                  presetSemantics.buttonMismatchPresets.push(pid);
                  mismatchReasons.push(`play-step-lock-mismatch: play=${String(btnState.playDisabled)} step=${String(btnState.stepDisabled)}`);
                }
                if (STRICT_CLOCK_LOCK_MODELS.has(modelId) && meta && meta.isStatic !== clockLockedObserved) {
                  presetSemantics.expectedMismatchPresets.push(pid);
                  mismatchReasons.push(`semantic-lock-mismatch: expectedStatic=${String(meta.isStatic)} observedLocked=${String(clockLockedObserved)}`);
                }
                let presetArea = null;
                if (MIXED_SEMANTIC_MODELS.has(modelId) || (meta && meta.isStatic !== isStatic)) {
                  const pm = await measureModelStage(page, clockLockedObserved);
                  presetSemantics.areaMeasuredCount++;
                  presetArea = {
                    area: pm.unobstructedVsCanvas,
                    threshold: pm.threshold,
                    scopeOpenSvg: pm.scopeOpenSvg,
                    meetsAreaThreshold: pm.meetsAreaThreshold,
                  };
                  if (!pm.meetsAreaThreshold) {
                    presetSemantics.areaFailPresets.push(`${pid}:${pm.unobstructedVsCanvas}<${pm.threshold}`);
                    mismatchReasons.push(`preset-area-below-threshold: ${pm.unobstructedVsCanvas} < ${pm.threshold}`);
                  }
                }
                semanticInfo = {
                  ...btnState,
                  clockLockedObserved,
                  expectedStatic: meta ? meta.isStatic : null,
                  expectedClassification: meta ? meta.classification : null,
                  presetArea,
                };
                presetSemantics.rows[pid] = semanticInfo;
              }
              presetFormulas[pid] = {
                expectedModelId: modelId,
                expectedPid: pid,
                waitTimedOut,
                waitError,
                mismatchReasons,
                ...fInfo,
                numericAnnotations,
                formulaContentCheck: contentCheck,
                ...(semanticInfo ? { semantic: semanticInfo } : {}),
                ...(didInjectFormulaSwap ? { injectedFormulaStaleFrom: 'air-wedge-flat-fringes', restoredFormulaDom } : {}),
                errors: pErrs,
              };
              if (mismatchReasons.length === 0) {
                coveredPresetIds.push(pid);
              } else {
                presetErrors.push(`preset verification failed for ${pid}: ${mismatchReasons.join('; ')}`);
              }
              if (fInfo.formulaStatus === 'non-finite') {
                presetErrors.push(`non-finite formula for ${pid}`);
              }
              previousPid = pid;
            } catch (e) {
              const msg = String(e);
              presetErrors.push(`select error for ${pid}: ${msg}`);
              presetFormulas[pid] = {
                expectedModelId: modelId,
                expectedPid: pid,
                waitTimedOut: false,
                waitError: null,
                mismatchReasons: [`exception: ${msg}`],
                activeModelAttr: null,
                selectedValue: null,
                activePresetAttr: null,
                renderReady: false,
                hasFormulaCard: false,
                rowCount: 0,
                annotations: [],
                allFiniteText: null,
                formulaStatus: 'unverified',
                missingReason: 'preset-select-exception',
                errors: [msg],
              };
            }
          }
          const entries = Object.values(presetFormulas);
          formulaSummary.checkedPresetCount = entries.length;
          formulaSummary.hasFormulaCard = entries.some((e) => e.hasFormulaCard);
          formulaSummary.rowCount = entries.reduce((sum, e) => sum + e.rowCount, 0);
          formulaSummary.validPresetCount = entries.filter((e) => e.formulaStatus === 'valid').length;
          formulaSummary.nonFinitePresetCount = entries.filter((e) => e.formulaStatus === 'non-finite').length;
          formulaSummary.emptyCardPresetCount = entries.filter((e) => e.formulaStatus === 'empty-card').length;
          formulaSummary.unverifiedPresetCount = entries.filter((e) => e.formulaStatus === 'unverified').length;
          formulaSummary.notApplicablePresetCount = entries.filter((e) => e.formulaStatus === 'not-applicable').length;
          formulaSummary.allFiniteText =
            formulaSummary.nonFinitePresetCount > 0
              ? false
              : entries.length > 0 &&
                  formulaSummary.validPresetCount === entries.length &&
                  formulaSummary.emptyCardPresetCount === 0 &&
                  formulaSummary.unverifiedPresetCount === 0
                ? true
                : null;
        } else {
          const fInfo = await readPresetFormula();
          formulaSummary.hasFormulaCard = fInfo.hasFormulaCard;
          formulaSummary.rowCount = fInfo.rowCount;
          formulaSummary.allFiniteText = fInfo.allFiniteText;
          if (fInfo.formulaStatus === 'valid') formulaSummary.validPresetCount = 1;
          else if (fInfo.formulaStatus === 'non-finite') formulaSummary.nonFinitePresetCount = 1;
          else if (fInfo.formulaStatus === 'empty-card') formulaSummary.emptyCardPresetCount = 1;
          else formulaSummary.unverifiedPresetCount = 1;
        }
      }

      const modelErrors = globalErrors.slice(errStart);
      const modelExt = blockedExternal.slice(extStart);
      const uniqueCovered = [...new Set(coveredPresetIds)];
      const presetsComplete =
        expectedPresetIds.length > 0 &&
        uniqueCovered.length === expectedPresetIds.length &&
        expectedPresetIds.every((id) => uniqueCovered.includes(id)) &&
        presetErrors.length === 0;
      const allVpOk =
        vpRows.length === 6 &&
        vpRows.every((r) => r.meetsShellSizes && r.meetsAreaThreshold && !r.formulaClipped && !r.presetCloseOverlap && r.noBannerTextOverlap !== false && r.stageKind !== 'missing');

      presetCoverage[modelId] = {
        expectedPresetIds,
        coveredPresetIds: uniqueCovered,
        presetErrors,
        presetFormulas,
        presetSemantics,
        complete: presetsComplete,
      };

      modelReports.push({
        modelId,
        loaded,
        shellModel,
        idOk,
        allVpOk,
        presetsComplete,
        formulaSummary,
        errors: modelErrors,
        blockedExternal: modelExt,
        vpFailures: vpRows.filter((r) => !r.meetsShellSizes || !r.meetsAreaThreshold || r.formulaClipped || r.presetCloseOverlap || r.noBannerTextOverlap === false || r.stageKind === 'missing'),
        vpRows,
      });
    }
  } finally {
    await browser.close();
    server.close();
  }

  const report = {
    schemaVersion: 1,
    ...(injectedFault ? { injectedFault } : {}),
    generatedAtUtc: new Date().toISOString(),
    batch,
    auditBatch,
    basePrefix,
    buildManifest: {
      indexHtmlSha256: sha256File(indexHtmlPath),
      entryJsSrc: scriptMatch[1],
      entryJsSha256: sha256File(entryAbs),
    },
    summary: {
      totalModels: modelReports.length,
      passedModels: modelReports.filter((m) => m.idOk && m.allVpOk && m.presetsComplete && m.formulaSummary.allFiniteText === true && m.errors.length === 0 && m.blockedExternal.length === 0).length,
      idFail: modelReports.filter((m) => !m.idOk).length,
      vpFailModels: modelReports.filter((m) => !m.allVpOk).length,
      presetFailModels: modelReports.filter((m) => !m.presetsComplete).length,
      formulaNonFiniteModels: modelReports.filter((m) => m.formulaSummary.allFiniteText === false).length,
      formulaUnverifiedModels: modelReports.filter((m) => m.formulaSummary.allFiniteText === null).length,
      errorModels: modelReports.filter((m) => m.errors.length > 0 || m.blockedExternal.length > 0).length,
    },
    globalErrors,
    blockedExternal,
    presetCoverage,
    modelReports,
  };
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify({
    batch,
    outPath: path.relative(repoRoot, outPath),
    summary: report.summary,
    vpFailDetails: modelReports
      .filter((m) => !m.allVpOk || !m.presetsComplete || !m.idOk || m.errors.length > 0 || !m.formulaSummary.allFiniteText)
      .map((m) => ({
        modelId: m.modelId,
        idOk: m.idOk,
        presetsComplete: m.presetsComplete,
        formulaAllFinite: m.formulaSummary.allFiniteText,
        missingPresets: presetCoverage[m.modelId]?.expectedPresetIds.filter((p) => !presetCoverage[m.modelId]?.coveredPresetIds.includes(p)) ?? [],
        errors: m.errors.map((e) => e.msg),
        vpFails: m.vpFailures.map((v) => ({
          vp: v.viewport,
          theme: v.theme,
          area: v.unobstructedVsCanvas,
          req: v.threshold,
          shell: `${v.headerHeight}/${v.railWidth}/${v.panelWidth}`,
          clip: v.formulaClipped,
          overlap: v.presetCloseOverlap,
          stage: v.stageKind,
        })),
      })),
  }, null, 2));
  if (report.summary.passedModels !== report.summary.totalModels) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run().catch((err) => {
  console.error(err);
  process.exit(1);
});
