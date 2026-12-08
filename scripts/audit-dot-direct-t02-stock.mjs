#!/usr/bin/env node
/**
 * Focused native-pointer audit for the stock thermo-cycles-kinetic-md Carnot lessons.
 *
 * Scope is deliberately narrower than the full F02 preset ledger. The pinned stock
 * inventory contains only two Carnot IDs: carnot-ideal-cycle (already has accepted
 * representative web/file physics evidence at runs 48019482518 and 48020091359),
 * and carnot-crossed-reservoirs (unverified invalid-parameter case). There are no
 * separate isothermal presets in this model; rect-pv lessons are not isothermal.
 * This script reuses the accepted ideal-cycle baseline, testing only new direct
 * input/scalar/reset paths, and adds the remaining safe invalid-to-valid Carnot case.
 * It does not count parameter variants as separate presets or claim 2-3 distinct
 * unverified presets where the stock inventory does not provide them.
 *
 * Run after a public build, with an offline HTML export from that same build:
 *   node scripts/audit-dot-direct-t02-stock.mjs \
 *     --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
 *     [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t02]
 * If --web-origin is omitted, serves apps/web/dist locally. No Actions are started.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const MODEL = 'thermo-cycles-kinetic-md';
const BASE_SHA = '1657373a3279d982e8b3ca3fd9919b90602e41fd';
const R = 8.31446261815324;
const CV = 1.5 * R;
const GAMMA = 5 / 3;
const V1_M3 = 0.005;
const IDEAL_PRESET = { id: 'carnot-ideal-cycle', mode: 'cycle-carnot', molesN: 1, tHotK: 600, tColdK: 300, compressionRatioV2OverV1: 2.5 };
const CROSSED_PRESET = { id: 'carnot-crossed-reservoirs', mode: 'cycle-carnot', molesN: 1, tHotK: 400, tColdK: 450, compressionRatioV2OverV1: 2.5 };
const DEFAULT_WEB_PORT = 4173;
const mime = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
};
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith('--')).map(x => {
  const k = x.slice(2).split('=', 1)[0];
  return [k, x.includes('=') ? x.slice(x.indexOf('=') + 1) : 'true'];
}));
if (args.help === 'true') {
  console.log('Required: --offline-html=/path/to/thermo-cycles-kinetic-md.html. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t02');
  process.exit(0);
}
if (!args['offline-html']) throw new Error('Required --offline-html is missing; offline-pointer evidence must not be inferred from web behavior.');
const offlineHtml = path.resolve(args['offline-html']);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error('Offline HTML does not exist: ' + offlineHtml);
const OUT_DIR = path.resolve(args.out ?? 'artifacts/direct-t02-stock-audit');
fs.mkdirSync(OUT_DIR, { recursive: true });

const report = {
  mission: 'F02 stock direct manipulation gap audit',
  sourceBase: BASE_SHA,
  model: MODEL,
  eligibleInventory: {
    existingValidatedRepresentative: { preset: IDEAL_PRESET.id, priorWebFileRuns: [48019482518, 48020091359], treatment: 'reuse baseline; verify changed-input direct paths only' },
    remainingUnverifiedSafeCarnotPreset: CROSSED_PRESET.id,
    separateIsothermalPresetCount: 0,
    excludedAsNotIsothermal: ['rect-pv-thermo-cycle', 'rect-pv-wide'],
    limitation: 'Only one previously-unverified safe Carnot preset exists in the stock inventory; do not fabricate additional preset IDs or count parameter variants as separate presets.'
  },
  inputs: {
    offlineHtml: { path: offlineHtml, sha256: hashFile(offlineHtml), bytes: fs.statSync(offlineHtml).size },
    webOrigin: args['web-origin'] ?? 'local apps/web/dist server',
    expectedBuildSha: process.env.PHYSFORGE_BUILD_SHA ?? null,
    sourceHead: gitHead()
  },
  environments: {},
  completedAt: null
};
let server = null;
let browser = null;

function gitHead() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
function hashFile(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function near(actual, expected, tol = 3e-8) {
  return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tol * Math.max(1, Math.abs(expected));
}
function must(ok, message, details) {
  if (!ok) throw new Error(message + (details === undefined ? '' : ': ' + JSON.stringify(details)));
}
function parseCanvas(page, offline) {
  return page.locator(offline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]');
}
async function thermalState(page, offline) {
  const canvas = parseCanvas(page, offline);
  const raw = await canvas.getAttribute('data-thermal-rendered');
  must(Boolean(raw), 'missing model-owned thermal rendered state');
  return JSON.parse(raw);
}
function independentCarnotOracle(s) {
  const n = s.molesN, Th = s.tHotK, Tc = s.tColdK, r = s.compressionRatioV2OverV1;
  const v1 = V1_M3, v2 = v1 * r;
  const adiabat = Math.pow(Th / Tc, 1 / (GAMMA - 1));
  const v3 = v2 * adiabat, v4 = v1 * adiabat;
  const w1 = n * R * Th * Math.log(r);
  const w2 = n * CV * (Th - Tc);
  const w3 = -n * R * Tc * Math.log(r);
  const w4 = -n * CV * (Th - Tc);
  const W = [w1, w2, w3, w4], Q = [w1, 0, w3, 0], dU = [0, -w2, 0, -w4];
  const net = W.reduce((a, b) => a + b, 0), qIn = Q.reduce((a, b) => a + Math.max(0, b), 0);
  return { n, Th, Tc, r, v: [v1, v2, v3, v4, v1], W, Q, dU, net, qIn, eta: net / qIn, carnotEta: 1 - Tc / Th };
}
function checkInvalidCarnot(s) {
  must(s.mode === 'cycle-carnot' && s.tHotK <= s.tColdK, 'crossed-reservoir case silently repaired', { tHotK: s.tHotK, tColdK: s.tColdK });
  must(s.outerTime === 0 && s.t === 0, 'static cycle fabricated elapsed time', { t: s.t, outerTime: s.outerTime });
  must(s.cycleValid === 0 && s.cycle?.valid === false && s.cycle?.segments?.length === 0, 'invalid crossed reservoirs exposed a cycle', s.cycle);
  must(!Object.hasOwn(s, 'efficiencyPct'), 'invalid cycle exposed an efficiency result');
  must(Array.isArray(s.gasSpeeds) && s.gasSpeeds.length === 0 && s.pollenCount === 0 && !Object.hasOwn(s, 'kineticEnergy'), 'invalid static cycle mixed MD values');
  return { valid: false, tHotK: s.tHotK, tColdK: s.tColdK, exposedEfficiency: false, segments: 0 };
}
function checkValidCarnot(s) {
  const o = independentCarnotOracle(s);
  must(s.mode === 'cycle-carnot' && s.outerTime === 0 && s.t === 0, 'wrong mode or nonzero static time', { mode: s.mode, t: s.t, outerTime: s.outerTime });
  must(s.cycleValid === 1 && s.cycle?.valid === true && s.cycle.segments.length === 4, 'valid Carnot cycle not rendered', s.cycle);
  must(s.gasSpeeds?.length === 0 && s.pollenCount === 0 && !Object.hasOwn(s, 'kineticEnergy'), 'cycle fabricated MD outputs');
  const c = s.cycle;
  must(near(c.maxTemperatureK, o.Th) && near(c.minTemperatureK, o.Tc), 'Carnot reservoir extrema disagree with independent inputs', { min: c.minTemperatureK, max: c.maxTemperatureK, expected: [o.Tc, o.Th] });
  const expectedEndVolumes = [[o.v[0], o.v[1]], [o.v[1], o.v[2]], [o.v[2], o.v[3]], [o.v[3], o.v[4]]];
  for (let i = 0; i < 4; i++) {
    const seg = c.segments[i], first = seg.points[0], last = seg.points.at(-1), next = c.segments[(i + 1) % 4].points[0];
    must(near(seg.wJ, o.W[i]) && near(seg.qJ, o.Q[i]) && near(seg.duJ, o.dU[i]), 'segment heat/work/internal-energy differs from independent ideal-gas calculation', { i, got: [seg.wJ, seg.qJ, seg.duJ], expected: [o.W[i], o.Q[i], o.dU[i]] });
    must(near(first.vL / 1000, expectedEndVolumes[i][0]) && near(last.vL / 1000, expectedEndVolumes[i][1]), 'segment endpoints do not follow Carnot volume sequence', { i, got: [first.vL, last.vL], expected: expectedEndVolumes[i].map(v => v * 1000) });
    must(near(last.vL, next.vL) && near(last.pKPa, next.pKPa), 'cycle endpoint pressure-volume closure failed', { i, last, next });
    must(seg.points.length >= 3 && seg.points.every(p => Number.isFinite(p.vL) && Number.isFinite(p.pKPa) && p.vL > 0 && p.pKPa > 0), 'cycle path contains nonphysical point or insufficient resolution', { i, count: seg.points.length });
    let adiabaticConstant = null;
    for (const p of seg.points) {
      // 1 kPa * 1 L = 1 J, so this independently recovers T from pV=nRT.
      const T = p.vL * p.pKPa / (o.n * R);
      must(Number.isFinite(T) && T > 0, 'non-finite ideal-gas state point', { i, p, T });
      if (i === 0) must(near(T, o.Th), 'hot isotherm does not retain T_H', { i, T, Th: o.Th });
      if (i === 2) must(near(T, o.Tc), 'cold isotherm does not retain T_C', { i, T, Tc: o.Tc });
      if (i === 1 || i === 3) {
        const invariant = T * Math.pow(p.vL / 1000, GAMMA - 1);
        if (adiabaticConstant === null) adiabaticConstant = invariant;
        must(near(invariant, adiabaticConstant), 'adiabatic path violates TV^(gamma-1)', { i, p, invariant, adiabaticConstant });
      }
    }
  }
  const qIn = o.qIn, eta = o.eta;
  must(near(c.sumWJ, o.net) && near(c.sumQJ, o.net) && near(c.sumDuJ, 0), 'cycle first-law closure', { W: c.sumWJ, Q: c.sumQJ, dU: c.sumDuJ, oracle: o.net });
  must(near(c.qInJ, qIn) && near(c.qOutJ, -o.W[2]), 'heat exchange ledger', { qIn: c.qInJ, qOut: c.qOutJ, expected: [qIn, -o.W[2]] });
  must(near(c.efficiency, eta) && near(c.carnotEfficiency, o.carnotEta) && eta <= o.carnotEta + 1e-12, 'Carnot efficiency bound', { efficiency: c.efficiency, carnot: c.carnotEfficiency, expected: [eta, o.carnotEta] });
  must(near(s.sumWJ, o.net) && near(s.sumQJ, o.net) && near(s.sumDuJ, 0) && near(s.qInJ, qIn), 'rendered summary and segment ledger disagree', { sumWJ: s.sumWJ, sumQJ: s.sumQJ, sumDuJ: s.sumDuJ, qInJ: s.qInJ });
  must(near(s.efficiencyPct, 100 * eta) && near(s.carnotEfficiencyPct, 100 * o.carnotEta), 'displayed efficiency differs from independent oracle', { efficiencyPct: s.efficiencyPct, carnotEfficiencyPct: s.carnotEfficiencyPct });
  return { valid: true, params: { n: o.n, Th: o.Th, Tc: o.Tc, r: o.r }, expected: { WJ: o.W, QJ: o.Q, dUJ: o.dU, netWJ: o.net, qInJ: o.qIn, eta: o.eta, carnotEta: o.carnotEta } };
}
async function selectPreset(page, offline, id) {
  if (offline) {
    const list = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + id + '"]');
    const select = page.locator('[data-testid="sf-preset-select"]');
    if (await list.count() && await list.isVisible()) await list.click();
    else if (await select.count()) await select.selectOption(id);
    else {
      const toggle = page.getByTestId('sf-toggle-parameters');
      if (await toggle.count() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
      const listAgain = page.locator('[data-preset-id="' + id + '"]');
      if (await listAgain.count() && await listAgain.isVisible()) await listAgain.click();
      else throw new Error('Could not find visible offline preset selector for ' + id);
    }
  } else {
    const selector = page.getByTestId('preset-select');
    must(await selector.count() > 0, 'web preset selector missing');
    await selector.selectOption(id, { force: true });
  }
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  await page.waitForFunction(({ canvasId, id }) => {
    const s = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermal-rendered') || 'null');
    return s?.mode === 'cycle-carnot' && (
      (id === 'carnot-ideal-cycle' && s.tHotK === 600 && s.tColdK === 300 && s.molesN === 1 && s.compressionRatioV2OverV1 === 2.5) ||
      (id === 'carnot-crossed-reservoirs' && s.tHotK === 400 && s.tColdK === 450 && s.molesN === 1 && s.compressionRatioV2OverV1 === 2.5)
    );
  }, { canvasId, id }, { timeout: 15000 });
  return thermalState(page, offline);
}
async function screenshot(page, name, record) {
  const file = path.join(OUT_DIR, name + '.png');
  await page.screenshot({ path: file, fullPage: true });
  record.screenshot = { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size };
}
async function enableDirectGroup(page) {
  const button = page.getByTestId('direct-scalar-carnot-cycle-scalars');
  must(await button.count() === 1 && await button.isVisible(), 'model-local Carnot scalar group is absent/hidden; do not fall back to generic inspector');
  await button.click();
  const nInput = page.getByTestId('direct-scalar-value-molesN');
  must(await nInput.count() === 1 && await nInput.isVisible(), 'model-local amount-of-substance input missing');
  return nInput;
}
async function changeMolesLocally(page, offline) {
  const input = await enableDirectGroup(page);
  await input.fill('1.5');
  const form = input.locator('xpath=ancestor::form');
  await form.getByRole('button', { name: '应用' }).click();
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  await page.waitForFunction(canvasId => JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermal-rendered') || 'null')?.molesN === 1.5, canvasId, { timeout: 10000 });
  return thermalState(page, offline);
}
function canvasPoint(pageBox, vp, world, baseView) {
  const ppm = Math.min(vp.width, vp.height) * 0.24 * vp.scale;
  const originX = vp.width * 0.45 + vp.offsetX;
  const originY = vp.height * 0.5 + vp.offsetY;
  return { x: pageBox.x + originX + world.x * ppm, y: pageBox.y + originY - world.y * ppm };
}
function handleWorld(tHotK, tColdK, validMapping = tHotK > tColdK) {
  if (validMapping) return { x: -1.85 + (tHotK - 400) / 500 * 1.6, y: -1.66 };
  return { x: -1.5 + 3 * tHotK / 1000, y: 0.54 };
}
async function getPointerRoute(page, offline, toHotK, tColdK) {
  const canvas = parseCanvas(page, offline), box = await canvas.boundingBox();
  must(box, 'canvas has no browser bounding box');
  if (offline) {
    const target = await canvas.getAttribute('data-thermo-direct-targets');
    const viewport = await canvas.getAttribute('data-thermo-direct-viewport');
    must(Boolean(target) && Boolean(viewport), 'offline HTML lacks native thermodynamic handle/viewport map; offline pointer acceptance cannot be inferred');
    const d = JSON.parse(target), vp = JSON.parse(viewport), handle = d.handles?.find(h => h.id === 'carnot-t-hot');
    must(handle && d.time === 0 && !d.playing && !d.scrub && !d.masked && d.layers?.includes('mainView'), 'offline native T_H handle is not active in the visible layer at reset state', d);
    const start = { x: box.x + handle.screen.x, y: box.y + handle.screen.y };
    const tHotK = (await thermalState(page, true)).tHotK;
    const validMapping = tHotK > tColdK;
    const worldTarget = handleWorld(toHotK, tColdK, validMapping);
    const end = canvasPoint(box, vp, worldTarget);
    return { start, end, mapping: 'SingleFile thermoDirectTargets + measured thermoDirectViewport', handle: { id: handle.id, world: handle.world, screen: handle.screen }, requested: worldTarget };
  }
  // A fresh web page starts with the plugin's authored default camera. The cursor-hit
  // check below is the required live confirmation of the mapped point, not a claim
  // based only on this source-derived expected coordinate.
  const vp = await canvas.evaluate(el => ({ width: el.clientWidth, height: el.clientHeight, scale: 1.02,
    offsetX: el.clientWidth * -0.03, offsetY: el.clientHeight * -0.04 }));
  must(vp.width > 0 && vp.height > 0, 'web canvas viewport dimensions unavailable');
  const current = await thermalState(page, false);
  const validMapping = current.tHotK > tColdK;
  const startWorld = handleWorld(current.tHotK, tColdK, validMapping);
  const targetWorld = handleWorld(toHotK, tColdK, validMapping);
  const start = canvasPoint(box, vp, startWorld);
  const end = canvasPoint(box, vp, targetWorld);
  // Require a genuine pointer hit on the predicted native handle. A small local search
  // tolerates only raster/rounding differences; if no pointer cursor appears, stop.
  let hit = null;
  for (let radius = 0; radius <= 18 && !hit; radius += 3) {
    const candidates = radius === 0 ? [[0, 0]] : [[radius, 0], [-radius, 0], [0, radius], [0, -radius],
      [Math.round(radius * .707), Math.round(radius * .707)], [-Math.round(radius * .707), Math.round(radius * .707)],
      [Math.round(radius * .707), -Math.round(radius * .707)], [-Math.round(radius * .707), -Math.round(radius * .707)]];
    for (const [dx, dy] of candidates) {
      const candidate = { x: start.x + dx, y: start.y + dy };
      await page.mouse.move(candidate.x, candidate.y);
      await page.waitForTimeout(30);
      const cursor = await canvas.evaluate(el => el.style.cursor);
      if (cursor === 'pointer') { hit = candidate; break; }
    }
  }
  must(Boolean(hit), 'web native pointer could not hit mapped T_H control; refuse slider fallback or inferred evidence', { predicted: start, world: startWorld });
  // Re-read the origin state to detect any unexpected parameter/camera changes during hover.
  return { start: hit, end, mapping: 'source defaultView + rendered canvas viewport + live pointer-cursor hit', handle: { id: 'carnot-t-hot', world: startWorld }, requested: targetWorld, hitOffsetPx: { x: hit.x - start.x, y: hit.y - start.y } };
}
async function dragHot(page, offline, toHotK, fromColdK) {
  const route = await getPointerRoute(page, offline, toHotK, fromColdK);
  must(route.start.x >= 0 && route.start.y >= 0 && route.end.x >= 0 && route.end.y >= 0, 'pointer route outside page');
  await page.mouse.move(route.start.x, route.start.y);
  await page.mouse.down();
  await page.mouse.move(route.end.x, route.end.y, { steps: 1 });
  await page.mouse.up();
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  await page.waitForFunction(({ canvasId, toHotK }) => JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermal-rendered') || 'null')?.tHotK === toHotK, { canvasId, toHotK }, { timeout: 10000 });
  const after = thermalState(page, offline);
  const physical = after.tHotK > after.tColdK ? checkValidCarnot(after) : checkInvalidCarnot(after);
  return { route: { ...route, endpointWorld: route.requested }, physical };
}
async function resetPreset(page, offline, preset) {
  const s = await selectPreset(page, offline, preset.id);
  for (const key of ['molesN', 'tHotK', 'tColdK', 'compressionRatioV2OverV1', 'mode']) must(s[key] === preset[key], 'preset reset failed for ' + key, { got: s[key], expected: preset[key] });
  if (preset === IDEAL_PRESET) checkValidCarnot(s); else checkInvalidCarnot(s);
  return s;
}
async function runEnvironment(browser, kind, url, allowedOrigin) {
  const offline = kind === 'offline';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = { console: [], page: [], failedResponses: [], blockedExternalRequests: [] };
  page.on('console', m => { if (m.type() === 'error') errors.console.push(m.text()); });
  page.on('pageerror', e => errors.page.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errors.failedResponses.push(r.status() + ' ' + r.url()); });
  await ctx.route('**/*', route => {
    const u = new URL(route.request().url());
    if (/^https?:$/.test(u.protocol) && (!allowedOrigin || u.origin !== allowedOrigin)) {
      errors.blockedExternalRequests.push(u.href);
      return route.abort();
    }
    return route.continue();
  });
  if (offline) await ctx.setOffline(true);
  const result = { mode: kind, url, scenarios: {}, errors };
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.waitForFunction(canvasId => Boolean(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermal-rendered')), canvasId, { timeout: 30000 });
    if (!offline) await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === 'thermo-cycles-kinetic-md', null, { timeout: 30000 });
    result.buildIdentity = {
      modelId: offline ? await page.locator('[data-testid="sf-canvas"]').getAttribute('data-model-id') : await page.getByTestId('app-shell').getAttribute('data-model-id'),
      thermalDirectViewport: offline ? await page.locator('[data-testid="sf-canvas"]').getAttribute('data-thermo-direct-viewport') : null,
      canvasSize: await parseCanvas(page, offline).evaluate(el => ({ width: el.clientWidth, height: el.clientHeight, backingWidth: el.width, backingHeight: el.height }))
    };
    if (offline) {
      const toggle = page.getByTestId('sf-toggle-parameters');
      if (await toggle.count() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    }
    // The initial route may land on the kinetic-MD preset, where running is
    // correctly enabled. Verify the exact static Carnot preset/readback first.
    let s = await selectPreset(page, offline, IDEAL_PRESET.id);
    must(s.mode === 'cycle-carnot' && s.tHotK === IDEAL_PRESET.tHotK && s.tColdK === IDEAL_PRESET.tColdK &&
      s.molesN === IDEAL_PRESET.molesN && s.compressionRatioV2OverV1 === IDEAL_PRESET.compressionRatioV2OverV1,
      'expected ideal Carnot preset was not selected/rendered', { mode: s.mode, tHotK: s.tHotK, tColdK: s.tColdK, molesN: s.molesN, r: s.compressionRatioV2OverV1 });
    const idealPhysical = checkValidCarnot(s);
    const play = page.getByTestId(offline ? 'sf-play-pause' : 'btn-play-pause');
    must(await play.isDisabled(), 'selected static Carnot process incorrectly permits fictitious time evolution');
    const f02Status = page.getByTestId(offline ? 'sf-f02-status' : 'f02-status');
    await f02Status.waitFor({ state: 'visible' });
    result.scenarios.idealInitialReusedBaseline = idealPhysical;
    await screenshot(page, kind + '-carnot-ideal-baseline.png', result.scenarios.idealInitialReusedBaseline);
    const edited = await changeMolesLocally(page, offline);
    result.scenarios.idealLocalMolesEdit = checkValidCarnot(edited);
    must(near(edited.efficiencyPct, s.efficiencyPct), 'moles edit should scale heat/work but not Carnot efficiency', { before: s.efficiencyPct, after: edited.efficiencyPct });
    must(near(edited.sumWJ / s.sumWJ, 1.5) && near(edited.qInJ / s.qInJ, 1.5), 'moles direct scalar edit did not scale extensive cycle quantities', { before: [s.sumWJ, s.qInJ], after: [edited.sumWJ, edited.qInJ] });
    result.scenarios.idealLocalMolesEdit.extensiveScaleRatio = { netWork: edited.sumWJ / s.sumWJ, absorbedHeat: edited.qInJ / s.qInJ, efficiencyUnchanged: edited.efficiencyPct === s.efficiencyPct };
    await screenshot(page, kind + '-carnot-ideal-scalar-1p5mol.png', result.scenarios.idealLocalMolesEdit);
    const drag = await dragHot(page, offline, 700, 300);
    result.scenarios.idealNativeHotSourceDrag = drag;
    await screenshot(page, kind + '-carnot-ideal-drag-700K.png', result.scenarios.idealNativeHotSourceDrag);
    s = await resetPreset(page, offline, IDEAL_PRESET);
    result.scenarios.idealActualPresetReset = { params: { mode: s.mode, molesN: s.molesN, tHotK: s.tHotK, tColdK: s.tColdK, compressionRatioV2OverV1: s.compressionRatioV2OverV1 }, physical: checkValidCarnot(s) };
    await screenshot(page, kind + '-carnot-ideal-reset.png', result.scenarios.idealActualPresetReset);
    const crossed = await selectPreset(page, offline, CROSSED_PRESET.id);
    result.scenarios.crossedReservoirsInitial = checkInvalidCarnot(crossed);
    await f02Status.waitFor({ state: 'visible' });
    await screenshot(page, kind + '-carnot-crossed-invalid.png', result.scenarios.crossedReservoirsInitial);
    const recovery = await dragHot(page, offline, 500, 450);
    result.scenarios.crossedReservoirNativeRecovery = recovery;
    await screenshot(page, kind + '-carnot-crossed-recovered-500K.png', result.scenarios.crossedReservoirNativeRecovery);
    const invalidReset = await resetPreset(page, offline, CROSSED_PRESET);
    result.scenarios.crossedActualPresetReset = { params: { mode: invalidReset.mode, molesN: invalidReset.molesN, tHotK: invalidReset.tHotK, tColdK: invalidReset.tColdK, compressionRatioV2OverV1: invalidReset.compressionRatioV2OverV1 }, physical: checkInvalidCarnot(invalidReset) };
    await screenshot(page, kind + '-carnot-crossed-reset-invalid.png', result.scenarios.crossedActualPresetReset);
    must(errors.console.length === 0 && errors.page.length === 0 && errors.failedResponses.length === 0 && errors.blockedExternalRequests.length === 0, 'browser errors, failed requests, or external network attempts', errors);
    result.status = 'PASS';
    return result;
  } catch (error) {
    result.status = 'FAIL';
    result.failure = error instanceof Error ? error.stack ?? error.message : String(error);
    if (error instanceof Error) Object.defineProperty(error, 'auditResult', { value: result, configurable: true });
    throw error;
  } finally {
    await ctx.close();
  }
}
function startDistServer() {
  const dist = path.resolve('apps/web/dist');
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('No apps/web/dist/index.html. Build locally in the approved public workspace, or pass --web-origin.');
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname); }
      catch { res.writeHead(400).end('bad path'); return; }
      if (pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
      const normalized = pathname.startsWith('/PhysForge/') ? pathname.slice('/PhysForge/'.length) : pathname;
      let rel = normalized.replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      let file = path.resolve(dist, rel);
      const within = path.relative(dist, file);
      if (within.startsWith('..') || path.isAbsolute(within)) { res.writeHead(403).end('outside dist'); return; }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': mime[ext] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      fs.createReadStream(file).pipe(res);
    });
    server.once('error', reject);
    server.listen(DEFAULT_WEB_PORT, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + DEFAULT_WEB_PORT }));
  });
}
let runError = null;
try {
  if (!args['web-origin']) {
    server = await startDistServer();
    args['web-origin'] = server.origin;
  }
  const webOriginUrl = new URL(args['web-origin']);
  if (!/^https?:$/.test(webOriginUrl.protocol)) throw new Error('--web-origin must be http(s).');
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const attempts = [executable ? { executablePath: executable } : null, { channel: 'chrome' }, { channel: 'msedge' }, {}].filter(Boolean);
  let lastLaunchError;
  for (const opts of attempts) {
    try { browser = await chromium.launch({ ...opts, headless: true }); break; }
    catch (e) { lastLaunchError = e; }
  }
  if (!browser) throw new Error('Could not launch Chromium/Chrome/Edge: ' + String(lastLaunchError));
  const webUrl = new URL(args['web-origin']);
  webUrl.searchParams.set('model', MODEL);
  webUrl.searchParams.set('audit', 'direct-t02-stock');
  const hostJobs = [
    ['web', webUrl.href, webOriginUrl.origin],
    ['offline', pathToFileURL(offlineHtml).href, null]
  ];
  const hostFailures = [];
  for (const [kind, target, origin] of hostJobs) {
    try {
      report.environments[kind] = await runEnvironment(browser, kind, target, origin);
    } catch (error) {
      const message = error instanceof Error ? error.stack ?? error.message : String(error);
      report.environments[kind] = error instanceof Error && error.auditResult
        ? error.auditResult
        : { mode: kind, url: target, status: 'FAIL', failure: message, scenarios: {} };
      hostFailures.push({ mode: kind, failure: message });
    }
  }
  if (hostFailures.length) {
    report.status = 'FAIL';
    report.failure = 'One or more environment audits failed; results for both hosts are preserved under environments. ' + JSON.stringify(hostFailures);
    runError = new Error(report.failure);
  } else {
    report.status = 'PASS';
  }
} catch (error) {
  runError = error;
  report.status = 'FAIL';
  report.failure = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  report.completedAt = new Date().toISOString();
  const jsonPath = path.join(OUT_DIR, 'direct-t02-stock-audit.json');
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  report.receipt = { path: jsonPath, sha256: hashFile(jsonPath), bytes: fs.statSync(jsonPath).size };
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
}
if (runError) process.exitCode = 1;
