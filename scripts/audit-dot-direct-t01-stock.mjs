#!/usr/bin/env node
/**
 * T01 scoped native direct-control audit for ideal classroom thermodynamics.
 *
 * Ledger reuse: cylinder-pin-detach already has accepted web/file evidence
 * (48018838265, 48019482518, 48022186760); this audit does not repeat it.
 * New unverified preset IDs covered here are cylinder-cooling-hit-pin,
 * vacuum-pump-boyle-strokes and pump-injection-stages. Mercury-tube presets
 * are deliberately excluded. The pump is only the authored idealized
 * fixed-volume, ideal-isothermal textbook sequence; this never interacts with
 * any real apparatus.
 *
 * The script verifies actual browser pointer drags and model-local scalar
 * editors in both web and standalone file origins; independent equations,
 * static-vs-time distinctions, browser errors and hash-indexed screenshots.
 * It does not run Actions or build the app. The already-passed R93 file-host
 * cylinder path is recorded as reused; web pin geometry uses the measured
 * thermoDirectTargets/thermoDirectViewport host contract (no guessed camera).
 *
 * Run after an approved public build and create a SingleFile export from the
 * same build:
 *   node scripts/audit-dot-direct-t01-stock.mjs --offline-html=/abs/path/T01.html
 *   [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t01]
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const MODEL = 'thermo-piston-gas-laws';
const SOURCE_BASE = '56fcef68430751362d376e50774698a0c2e94937';
const R = 8.31446261815324;
const P0 = 101325;
const G = 9.8;
const DEFAULT_PORT = 4173;
const REUSED_FILE_CYLINDER = { runId: 48037274564, artifactId: 16157696037, artifactSha256: 'af60a6df5f105253f0a1e2ef8f5c3253c6a52f671b951ca731591c2c8162e4f3' };
const PRESETS = {
  cylinder: {
    id: 'cylinder-cooling-hit-pin',
    params: { mode: 'stop-pin-cylinder', initialTempK: 420, targetTempK: 220, heatingRateKPerS: 60,
      molesN: 0.25, pistonAreaCm2: 50, pistonMassKg: 10, pinVolumeL: 5 }
  },
  extract: {
    id: 'vacuum-pump-boyle-strokes',
    params: { mode: 'multi-stroke-pump', pumpDirection: 'extract', pumpStrokesK: 5, tankVolumeL: 10,
      pumpDeltaVL: 2.5, targetTempK: 300 }
  },
  inject: {
    id: 'pump-injection-stages',
    params: { mode: 'multi-stroke-pump', pumpDirection: 'inject', pumpStrokesK: 5, tankVolumeL: 10,
      pumpDeltaVL: 2.5, targetTempK: 300 }
  }
};
const mime = {
  '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2'
};
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith('--')).map(x => {
  const key = x.slice(2).split('=', 1)[0];
  return [key, x.includes('=') ? x.slice(x.indexOf('=') + 1) : 'true'];
}));
if (args.help === 'true') {
  console.log('Required: --offline-html=/path/to/thermo-piston-gas-laws.html. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t01');
  process.exit(0);
}
if (!args['offline-html']) throw new Error('Required --offline-html is missing; standalone file-origin behavior cannot be inferred.');
const offlineHtml = path.resolve(args['offline-html']);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error('Offline HTML not found: ' + offlineHtml);
const OUT_DIR = path.resolve(args.out ?? 'artifacts/direct-t01-stock-audit');
fs.mkdirSync(OUT_DIR, { recursive: true });
const report = {
  mission: 'T01 stock direct-control audit',
  sourceBase: SOURCE_BASE,
  model: MODEL,
  scriptVersion: 2,
  reusedProofs: [
    { preset: 'cylinder-pin-detach', webFileRunIds: [48018838265, 48019482518, 48022186760], treatment: 'reuse existing forward heating/detach baseline; no redundant replay' },
    { preset: 'cylinder-cooling-hit-pin', runId: 48037274564, artifactId: 16157696037, artifactSha256: 'af60a6df5f105253f0a1e2ef8f5c3253c6a52f671b951ca731591c2c8162e4f3', sourceSha: '27d7d9b6ead4e56df473926c6e1c3aa3ff8eeb17', host: 'file', treatment: 'reuse passed standalone cooling/reset/native scalar/time proof; current audit rechecks web only' }
  ],
  selectedUnverifiedPresets: Object.values(PRESETS).map(p => p.id),
  excludedPresets: ['mercury-tube-inverted-spill', 'mercury-spill-conserved', 'mercury-horizontal-reference'],
  scopeNote: 'Ideal educational equations and software-only diagrams; no physical apparatus, mercury, local device, or real experiment is operated.',
  input: {
    offlineHtml: { path: offlineHtml, sha256: hashFile(offlineHtml), bytes: fs.statSync(offlineHtml).size },
    webOrigin: args['web-origin'] ?? 'local apps/web/dist server',
    expectedBuildSha: process.env.PHYSFORGE_BUILD_SHA ?? null,
    sourceHead: gitHead()
  },
  environments: {},
  completedAt: null
};
let server = null, browser = null, runError = null;

function gitHead() {
  try { return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
function hashFile(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function near(a, b, tol = 3e-8) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
}
function must(ok, label, actual) {
  if (!ok) throw new Error(label + (actual === undefined ? '' : ': ' + JSON.stringify(actual)));
}
function canvas(page, offline) {
  return page.locator(offline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]');
}
async function state(page, offline) {
  const raw = await canvas(page, offline).getAttribute('data-thermo-rendered');
  must(Boolean(raw), 'T01 model-owned thermoRendered state missing');
  return JSON.parse(raw);
}
function pressureBalance(p) {
  return P0 + p.pistonMassKg * G / (p.pistonAreaCm2 * 1e-4);
}
function checkPvnrt(s) {
  const measured = (s.pressureKPa * 1000) * (s.volumeL / 1000);
  const expected = s.molesN * R * s.temperatureK;
  must(Number.isFinite(measured) && near(measured, expected, 2e-9), 'independent ideal-gas pV=nRT oracle failed', { measured, expected, ratio: measured / expected });
  must(near(s.pvOverNrt, 1, 2e-9), 'model-reported PV/nRT diagnostic disagrees');
}
function checkCylinder(s, expectEvent = false) {
  checkPvnrt(s);
  const p = s, area = p.pistonAreaCm2 * 1e-4, Peq = pressureBalance(p), Vpin = p.pinVolumeL * 1e-3;
  const tc = Peq * Vpin / (p.molesN * R), T0 = p.initialTempK, target = p.targetTempK;
  const duration = Math.abs(target - T0) / p.heatingRateKPerS;
  const Tpred = T0 + Math.sign(target - T0) * Math.min(Math.abs(target - T0), p.heatingRateKPerS * s.t);
  const Vpred = Math.max(Vpin, p.molesN * R * Tpred / Peq);
  const Ppred = p.molesN * R * Tpred / Vpred;
  const firstVolumeL = s.pvHistory?.[0]?.vL;
  must(s.mode === 'stop-pin-cylinder', 'not cylinder preset');
  must(near(s.t, s.outerTime, 1e-10), 'cylinder physical/rendered times diverged', { t: s.t, outerTime: s.outerTime });
  must(near(s.temperatureK, Tpred) && near(s.volumeL, 1000 * Vpred) && near(s.pressureKPa * 1000, Ppred), 'cylinder thermal branch disagrees with independent quasi-static oracle', { Tpred, Vpred, Ppred, state: [s.temperatureK, s.volumeL, s.pressureKPa * 1000] });
  must(near(s.criticalTempK, tc) && near(s.equilibriumPressureKPa * 1000, Peq), 'cylinder critical/pressure thresholds disagree', { tc, Peq, got: [s.criticalTempK, s.equilibriumPressureKPa] });
  must(Number.isFinite(firstVolumeL) && near(s.workByGasJ, Peq * ((s.volumeL - firstVolumeL) / 1000)), 'signed boundary work is not Peq ΔV', { work: s.workByGasJ, firstVolumeL, currentVolumeL: s.volumeL });
  const reaction = Math.max(0, (Peq - Ppred) * area);
  must(near(s.pinReactionN, reaction), 'pin reaction is not the force-balance residual', { expected: reaction, actual: s.pinReactionN });
  must(near(Ppred * area + reaction, P0 * area + p.pistonMassKg * G), 'piston pressure/weight/pin force balance', { upward: Ppred * area + reaction, downward: P0 * area + p.pistonMassKg * G });
  const shouldFloat = Tpred > tc;
  must(s.floating === Number(shouldFloat), 'float/pin state does not follow Tcrit', { temperatureK: Tpred, tc, floating: s.floating });
  must(Array.isArray(s.events), 'cylinder event list missing');
  if (expectEvent) {
    must(s.events.length === 1, 'cooling run did not produce exactly one pin event', s.events);
    const ev = s.events[0], expectedTime = Math.abs(T0 - tc) / p.heatingRateKPerS;
    must(String(ev.id).startsWith('hit-pin-') && near(ev.time, expectedTime, 1e-8) &&
      near(ev.metrics.hitTempK, tc) && ev.metrics.bracketWidth <= 1e-7 &&
      near(ev.metrics.volumeL, p.pinVolumeL) && near(ev.metrics.pressureKPa, Peq / 1000),
      'cooling event was not resolved at the independent stop boundary', { ev, expectedTime, tc, pinVolumeL: p.pinVolumeL });
    must(s.pvHistory.some(q => near(q.vL, p.pinVolumeL) && near(q.pKPa * 1000, Peq)), 'P-V history omitted the exact pin-corner state');
    must(s.temperatureK === target && s.t >= duration - 1e-8 && s.t <= duration + 0.3 && s.workByGasJ < 0 && s.pinReactionN > 0, 'cooling terminal state/sign/time contract (final observed time may include a short fixed-step/pause overshoot; event time is checked exactly)', { t: s.t, duration, temperatureK: s.temperatureK, target, workByGasJ: s.workByGasJ, pinReactionN: s.pinReactionN });
  } else {
    must(s.t === 0 && s.outerTime === 0 && s.events.length === 0 && near(s.workByGasJ, 0), 'new cylinder input did not reset to static initial state');
  }
  return { mode: s.mode, t: s.t, outerTime: s.outerTime, temperatureK: s.temperatureK, pressureKPa: s.pressureKPa,
    volumeL: s.volumeL, n: s.molesN, tc, Peq, workByGasJ: s.workByGasJ, pinReactionN: s.pinReactionN,
    pvSamples: s.pvHistory.length, eventCount: s.events.length, independentPVnRT: (s.pressureKPa * 1000) * (s.volumeL / 1000) / (s.molesN * R * s.temperatureK) };
}
function checkPump(s) {
  checkPvnrt(s);
  must(s.mode === 'multi-stroke-pump' && s.t === 0 && s.outerTime === 0, 'pump is a static idealized operation sequence, not a time animation', { mode: s.mode, t: s.t, outerTime: s.outerTime });
  const k = Math.round(s.pumpStrokesK), V = s.tankVolumeL * 1e-3, dV = s.pumpDeltaVL * 1e-3, T = s.targetTempK;
  must(Array.isArray(s.pumpStages) && s.pumpStages.length === k + 1 && s.completedStrokes === k, 'discrete pump stage count mismatch', { k, count: s.pumpStages?.length, completed: s.completedStrokes });
  must(Array.isArray(s.pvHistory) && s.pvHistory.length === k + 1, 'static stage chart/P-V history did not preserve each discrete operation', { k, pv: s.pvHistory?.length });
  let previousN = P0 * V / (R * T);
  for (let j = 0; j <= k; j++) {
    const row = s.pumpStages[j], ratio = V / (V + dV);
    const expectedP = s.pumpDirection === 'extract' ? P0 * ratio ** j : P0 * (1 + j * dV / V);
    const expectedN = expectedP * V / (R * T);
    must(row.k === j && near(row.pressurePa, expectedP) && near(row.volumeM3, V) &&
      near(row.molesN, expectedN) && near(row.deltaMolesN, expectedN - previousN),
      'pump stage violates independent textbook recurrence', { j, row, expected: { pressurePa: expectedP, volumeM3: V, molesN: expectedN, deltaMolesN: expectedN - previousN } });
    const pv = s.pvHistory[j];
    must(near(pv.vL, s.tankVolumeL) && near(pv.pKPa * 1000, expectedP), 'stage chart differs from physical sequence', { j, pv, expectedP });
    previousN = expectedN;
  }
  const last = s.pumpStages.at(-1);
  must(near(s.pressureKPa * 1000, last.pressurePa) && near(s.volumeL, s.tankVolumeL) &&
    near(s.molesN, last.molesN) && !Object.hasOwn(s, 'workByGasJ') && !Object.hasOwn(s, 'criticalTempK'),
    'pump final state fabricated cylinder-only quantities', { pressureKPa: s.pressureKPa, volumeL: s.volumeL, molesN: s.molesN, last });
  must(Array.isArray(s.events) && s.events.length === 0, 'static operation sequence fabricated physical-time events', s.events);
  if (k === 0) must(near(last.pressurePa, P0) && near(last.deltaMolesN, 0) && near(s.transferredMolesN, 0), 'zero strokes produced false transfer', { last, transferredMolesN: s.transferredMolesN });
  return { mode: s.mode, direction: s.pumpDirection, k, tankVolumeL: s.tankVolumeL, deltaVL: s.pumpDeltaVL,
    targetTempK: T, pressureKPa: s.pressureKPa, molesN: s.molesN, stages: s.pumpStages.length,
    transferredMolesN: s.transferredMolesN, staticTime: s.t, recurrence: s.pumpDirection === 'extract' ? 'Pj=P0(V/(V+ΔV))^j' : 'Pj=P0(1+jΔV/V)' };
}
async function readout(page, offline, key, expected) {
  const locator = page.getByTestId((offline ? 'sf-f01-' : 'f01-') + key);
  await locator.waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForFunction(({ id, expected }) => {
    const value = parseFloat(document.querySelector('[data-testid="' + id + '"]')?.textContent || 'NaN');
    return Number.isFinite(value) && Math.abs(value - expected) < 0.000012;
  }, { id: (offline ? 'sf-f01-' : 'f01-') + key, expected }, { timeout: 8000 });
}
async function selectPreset(page, offline, preset) {
  if (offline) {
    const toggle = page.getByTestId('sf-toggle-parameters');
    if (await toggle.count() && await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    const button = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + preset.id + '"]');
    const select = page.locator('[data-testid="sf-f01-presets"]');
    if (await button.count() && await button.isVisible()) await button.click();
    else if (await select.count()) await select.selectOption(preset.id);
    else throw new Error('Standalone preset selector is missing for ' + preset.id);
  } else {
    const select = page.getByTestId('preset-select');
    must(await select.count() === 1, 'web preset selector missing');
    await select.selectOption(preset.id, { force: true });
  }
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  await page.waitForFunction(({ canvasId, params }) => {
    const s = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermo-rendered') || 'null');
    return s && Object.entries(params).every(([key, value]) => s[key] === value);
  }, { canvasId, params: preset.params }, { timeout: 15000 });
  const s = await state(page, offline);
  for (const [key, value] of Object.entries(preset.params)) must(s[key] === value, 'selected preset parameter mismatch ' + preset.id + '/' + key, { got: s[key], expected: value });
  return s;
}
async function screenshot(page, label, record) {
  const file = path.join(OUT_DIR, label + '.png');
  await page.screenshot({ path: file, fullPage: true });
  record.screenshot = { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size };
}
async function editLocalScalar(page, offline, groupId, key, value) {
  const button = page.getByTestId('direct-scalar-' + groupId);
  await button.waitFor({ state: 'visible', timeout: 8000 });
  must(await button.isVisible(), 'model-local scalar group hidden; generic inspector fallback is not accepted', { groupId });
  await button.click();
  const input = page.getByTestId('direct-scalar-value-' + key);
  await input.waitFor({ state: 'visible', timeout: 5000 });
  await input.fill(String(value));
  const form = input.locator('xpath=ancestor::form');
  await form.getByRole('button', { name: '应用' }).click();
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  await page.waitForFunction(({ canvasId, key, value }) => JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermo-rendered') || 'null')?.[key] === value,
    { canvasId, key, value }, { timeout: 10000 });
  return state(page, offline);
}
function pinWorldPosition(s, pinVolumeL) {
  const Peq = pressureBalance(s);
  const maxVolumeL = Math.max(10, s.molesN * R * Math.max(s.initialTempK, s.targetTempK) * 1000 / Peq) * 1.08;
  const scale = 1.74 / maxVolumeL;
  return { x: -0.65, y: -0.96 + pinVolumeL * scale };
}
function screenPoint(box, vp, world) {
  const ppm = Math.min(vp.width, vp.height) * 0.24 * vp.scale;
  const sx = box.width / vp.width, sy = box.height / vp.height;
  return {
    x: box.x + (vp.width * 0.45 + vp.offsetX + world.x * ppm) * sx,
    y: box.y + (vp.height * 0.5 + vp.offsetY - world.y * ppm) * sy
  };
}
async function dragPinVolume(page, offline, desiredPinVolumeL) {
  const canvasEl = canvas(page, offline), box = await canvasEl.boundingBox();
  must(box, 'canvas bounding box missing');
  const s = await state(page, offline);
  must(s.mode === 'stop-pin-cylinder' && s.t === 0, 'pin handle is initial-geometry-only and requires reset time', { mode: s.mode, t: s.t });
  // Never guess screen coordinates from plugin defaultView: ask each host for
  // the actual mapped model control and viewport (the same measured contract
  // on web and file-origin hosts).
  const targetRaw = await canvasEl.getAttribute('data-thermo-direct-targets');
  const vpRaw = await canvasEl.getAttribute('data-thermo-direct-viewport');
  must(targetRaw && vpRaw, 'native thermo handle target/viewport contract missing; inferred camera coordinates are not accepted', { offline });
  const d = JSON.parse(targetRaw), vp = JSON.parse(vpRaw);
  const h = d.handles?.find(h => h.id === 'pin-volume');
  must(h && d.time === 0 && !d.playing && !d.scrub && !d.masked && d.layers?.includes('apparatus'),
    'pin-volume handle not active at initial time in visible apparatus layer', d);
  must(Number.isFinite(h.screen?.x) && Number.isFinite(h.screen?.y) &&
    [vp.width, vp.height, vp.scale].every(Number.isFinite) && vp.width > 0 && vp.height > 0 && vp.scale > 0,
    'invalid native control screen/viewport measurement', { h, vp });
  const cssRatio = { x: box.width / vp.width, y: box.height / vp.height };
  const startWorld = pinWorldPosition(s, s.pinVolumeL);
  must(h.world && near(h.world.x, startWorld.x) && near(h.world.y, startWorld.y),
    'measured native target world anchor differs from current cylinder geometry', { actual: h.world, expected: startWorld });
  const start = { x: box.x + h.screen.x * cssRatio.x, y: box.y + h.screen.y * cssRatio.y };
  const endWorld = pinWorldPosition(s, desiredPinVolumeL);
  const end = screenPoint(box, vp, endWorld);
  await page.mouse.move(start.x, start.y);
  await page.waitForTimeout(25);
  must(await canvasEl.evaluate(el => el.style.cursor) === 'pointer',
    'measured native pin-volume pointer did not hit the model-owned handle', { start, offline, host: d });
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 1 });
  await page.mouse.up();
  const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
  await page.waitForFunction(({ canvasId, desired }) => JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermo-rendered') || 'null')?.pinVolumeL === desired,
    { canvasId, desired: desiredPinVolumeL }, { timeout: 10000 });
  const after = await state(page, offline);
  checkCylinder(after, false);
  must(after.pinVolumeL === desiredPinVolumeL, 'native geometry drag did not set the requested pin volume', { actual: after.pinVolumeL, desiredPinVolumeL });
  return { pointer: { start, end, worldStart: h.world, worldEnd: endWorld, viewport: vp, canvasCssRect: { x: box.x, y: box.y, width: box.width, height: box.height }, cssRatio, mapping: 'measured thermoDirectTargets + thermoDirectViewport with CSS rect scaling' }, pinVolumeL: after.pinVolumeL,
    criticalTempK: after.criticalTempK, state: checkCylinder(after, false) };
}

async function runCylinder(page, offline, out) {
  let s = await selectPreset(page, offline, PRESETS.cylinder);
  const prefix = offline ? 'sf-' : '';
  const status = page.getByTestId(prefix + 'f01-status');
  await status.waitFor({ state: 'visible' });
  must(s.t === 0 && s.outerTime === 0 && s.events.length === 0, 'cooling cylinder should start from a reset static initial state', s);
  out.initialCoolingPreset = checkCylinder(s, false);
  await screenshot(page, (offline ? 'file' : 'web') + '-t01-cooling-initial', out.initialCoolingPreset);
  await readout(page, offline, 'pressureKPa', s.pressureKPa);
  await readout(page, offline, 'criticalTempK', s.criticalTempK);
  const play = page.locator(offline ? '[data-testid="sf-play-pause"]' : '[data-testid="topbar"] [data-testid="btn-play-pause"]');
  must(await play.count() === 1 && !await play.isDisabled(), 'dynamic cooling cylinder should expose actual run control');
  const local = await editLocalScalar(page, offline, 'cylinder-gas-load', 'molesN', 0.30);
  out.cylinderMolesLocalEdit = checkCylinder(local, false);
  await readout(page, offline, 'molesN', local.molesN);
  await screenshot(page, (offline ? 'file' : 'web') + '-t01-cooling-local-0p30mol', out.cylinderMolesLocalEdit);
  const drag = await dragPinVolume(page, offline, 6);
  out.nativePinVolumeDrag = drag;
  await screenshot(page, (offline ? 'file' : 'web') + '-t01-cooling-pin-volume-6L', out.nativePinVolumeDrag);
  // Capture actual state readbacks through the complete heating/cooling path.
  await page.evaluate(canvasId => {
    window.__t01DirectSamples = [];
    window.__t01DirectSampler = window.setInterval(() => {
      const s = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermo-rendered') || 'null');
      if (s && (window.__t01DirectSamples.length === 0 || window.__t01DirectSamples.at(-1).t !== s.t)) {
        window.__t01DirectSamples.push({ t: s.t, outerTime: s.outerTime, temperatureK: s.temperatureK,
          pressureKPa: s.pressureKPa, volumeL: s.volumeL, workByGasJ: s.workByGasJ, events: s.events });
        if (window.__t01DirectSamples.length > 600) window.__t01DirectSamples.shift();
      }
    }, 25);
  }, offline ? 'sf-canvas' : 'simulation-canvas');
  await play.click();
  try {
    await page.waitForFunction(({ canvasId, target }) => {
      const s = JSON.parse(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute('data-thermo-rendered') || 'null');
      return s && s.temperatureK === target && s.events?.length === 1;
    }, { canvasId: offline ? 'sf-canvas' : 'simulation-canvas', target: local.targetTempK }, { timeout: 25000 });
  } finally {
    if (!await play.isDisabled()) await play.click();
    await page.waitForTimeout(150);
    await page.evaluate(() => { if (window.__t01DirectSampler) clearInterval(window.__t01DirectSampler); });
  }
  const final = await state(page, offline);
  out.cylinderCoolingActualTime = checkCylinder(final, true);
  await readout(page, offline, 'temperatureK', final.temperatureK);
  await readout(page, offline, 'workByGasJ', final.workByGasJ);
  await readout(page, offline, 'pinReactionN', final.pinReactionN);
  await readout(page, offline, 'lastEventTime', final.lastEventTime);
  const samples = await page.evaluate(() => window.__t01DirectSamples ?? []);
  const uniqueTemps = [...new Set(samples.map(x => x.temperatureK))];
  must(samples.length >= 6 && uniqueTemps.length >= 6 && samples.at(-1).t > samples[0].t,
    'continuous cooling did not yield enough actual state samples', { count: samples.length, uniqueTemperatures: uniqueTemps.length });
  must(samples.every((x, i) => i === 0 || x.temperatureK <= samples[i - 1].temperatureK + 1e-10),
    'cooling path temperature samples are not monotonic', samples.slice(0, 10));
  out.continuousSamples = { count: samples.length, distinctTemperatures: uniqueTemps.length, first: samples[0], last: samples.at(-1) };
  await screenshot(page, (offline ? 'file' : 'web') + '-t01-cooling-terminal-hit', out.cylinderCoolingActualTime);
  const reset = await selectPreset(page, offline, PRESETS.cylinder);
  must(reset.t === 0 && reset.outerTime === 0 && reset.events.length === 0 &&
    reset.molesN === PRESETS.cylinder.params.molesN && reset.pinVolumeL === PRESETS.cylinder.params.pinVolumeL,
    'actual cylinder preset reset did not restore author defaults', { params: reset });
  out.cylinderPresetReset = checkCylinder(reset, false);
  await screenshot(page, (offline ? 'file' : 'web') + '-t01-cooling-reset', out.cylinderPresetReset);
}
async function runPumpMode(page, offline, preset, out, label) {
  const s = await selectPreset(page, offline, preset);
  const prefix = offline ? 'sf-' : '';
  await page.getByTestId(prefix + 'f01-status').waitFor({ state: 'visible' });
  const play = page.locator(offline ? '[data-testid="sf-play-pause"]' : '[data-testid="topbar"] [data-testid="btn-play-pause"]');
  must(await play.count() === 1 && await play.isDisabled(), 'pump stage chart is static and must not masquerade as a time animation');
  must((await page.getByTestId(prefix + 'f01-status').textContent())?.includes('离散操作级次'), 'pump UI must label the chart as discrete operation stages');
  const physical = checkPump(s);
  out[label + 'Initial'] = physical;
  await readout(page, offline, 'pressureKPa', s.pressureKPa);
  await readout(page, offline, 'molesN', s.molesN);
  await screenshot(page, (offline ? 'file' : 'web') + '-t01-' + label + '-initial', physical);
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
  const result = { mode: kind, url, status: 'RUNNING', errors, scenarios: {} };
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const canvasId = offline ? 'sf-canvas' : 'simulation-canvas';
    await page.waitForFunction(id => Boolean(document.querySelector('[data-testid="' + id + '"]')?.getAttribute('data-thermo-rendered')),
      canvasId, { timeout: 30000 });
    if (!offline) await page.waitForFunction(modelId => document.querySelector('[data-testid="app-shell"]')?.getAttribute('data-model-id') === modelId, MODEL, { timeout: 30000 });
    result.identity = {
      modelId: offline ? MODEL : await page.getByTestId('app-shell').getAttribute('data-model-id'),
      canvas: await canvas(page, offline).evaluate(el => ({ width: el.clientWidth, height: el.clientHeight, backingWidth: el.width, backingHeight: el.height })),
      offlineDirectViewport: offline ? await canvas(page, true).getAttribute('data-thermo-direct-viewport') : null,
      webDirectViewport: !offline ? await canvas(page, false).getAttribute('data-thermo-direct-viewport') : null,
      pointerContract: 'data-thermo-direct-targets {time,playing,scrub,masked,layers,handles:[{id,world,screen}]} + data-thermo-direct-viewport {width,height,scale,offsetX,offsetY}',
      directTargetsAvailable: Boolean(await canvas(page, offline).getAttribute('data-thermo-direct-targets'))
    };
    const failures = [];
    const runCase = async (name, fn) => {
      const partial = {};
      try {
        await fn(partial);
        result.scenarios[name] = { status: 'PASS', ...partial };
      } catch (error) {
        const failure = error instanceof Error ? error.stack ?? error.message : String(error);
        result.scenarios[name] = { status: 'FAIL', partial, failure };
        failures.push({ case: name, failure });
      }
    };
    if (offline) {
      result.scenarios.cylinderCooling = {
        status: 'REUSED_PRIOR_SCOPED_PASS',
        preset: 'cylinder-cooling-hit-pin',
        runId: REUSED_FILE_CYLINDER.runId,
        artifactId: REUSED_FILE_CYLINDER.artifactId,
        artifactSha256: REUSED_FILE_CYLINDER.artifactSha256,
        note: 'R93 already exercised standalone cooling, reset, native scalar and actual time; not replayed.'
      };
    } else {
      await runCase('cylinderCooling', out => runCylinder(page, false, out));
    }
    // Isolate each physical preset. A failure selecting or reading one case is
    // captured without preventing the other independent preset from running.
    await runCase('pumpInjection', async out => {
      const preset = PRESETS.inject;
      await runPumpMode(page, offline, preset, out, 'pumpInjection');
      const injected = await editLocalScalar(page, offline, 'pump-operation-inputs', 'pumpDeltaVL', 3.0);
      out.deltaVEdit = checkPump(injected);
      must(injected.pumpDirection === 'inject' && injected.pumpDeltaVL === 3.0, 'pump local scalar did not change requested injection volume');
      await readout(page, offline, 'pressureKPa', injected.pressureKPa);
      await screenshot(page, (offline ? 'file' : 'web') + '-t01-pump-injection-deltaV-3L', out.deltaVEdit);
      const zero = await editLocalScalar(page, offline, 'pump-operation-inputs', 'pumpStrokesK', 0);
      out.zeroStrokeEdit = checkPump(zero);
      must(zero.completedStrokes === 0 && zero.pumpDirection === 'inject', 'direct stroke-count edit did not reach valid zero-stage state');
      await screenshot(page, (offline ? 'file' : 'web') + '-t01-pump-injection-zero-stroke', out.zeroStrokeEdit);
      const reset = await selectPreset(page, offline, preset);
      out.presetReset = checkPump(reset);
      must(reset.pumpStrokesK === preset.params.pumpStrokesK && reset.pumpDeltaVL === preset.params.pumpDeltaVL,
        'pump preset reset did not restore authored injection defaults');
      await screenshot(page, (offline ? 'file' : 'web') + '-t01-pump-injection-reset', out.presetReset);
    });
    await runCase('vacuumBoyleExtract', async out => {
      await runPumpMode(page, offline, PRESETS.extract, out, 'vacuumBoyleExtract');
    });
    const browserDiagnosticsOk = errors.console.length === 0 && errors.page.length === 0 &&
      errors.failedResponses.length === 0 && errors.blockedExternalRequests.length === 0;
    result.scenarios.browserDiagnostics = {
      status: browserDiagnosticsOk ? 'PASS' : 'FAIL',
      consoleErrors: errors.console.length,
      pageErrors: errors.page.length,
      failedResponses: errors.failedResponses.length,
      blockedExternalRequests: errors.blockedExternalRequests.length
    };
    if (!browserDiagnosticsOk) failures.push({ case: 'browserDiagnostics', failure: errors });
    if (failures.length) {
      result.status = 'FAIL';
      result.failure = 'One or more isolated audit cases failed; later cases were still attempted. ' + JSON.stringify(failures);
      const error = new Error(result.failure);
      Object.defineProperty(error, 'auditResult', { value: result, configurable: true });
      throw error;
    }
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
  if (!fs.existsSync(path.join(dist, 'index.html'))) throw new Error('apps/web/dist/index.html missing. Build the approved public branch or pass --web-origin.');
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
      const relative = path.relative(dist, file);
      if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end('outside dist'); return; }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, 'index.html');
      res.writeHead(200, { 'Content-Type': mime[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
      fs.createReadStream(file).pipe(res);
    });
    server.once('error', reject);
    server.listen(DEFAULT_PORT, '127.0.0.1', () => resolve({ server, origin: 'http://127.0.0.1:' + DEFAULT_PORT }));
  });
}
try {
  if (!args['web-origin']) {
    server = await startDistServer();
    args['web-origin'] = server.origin;
  }
  const webOrigin = new URL(args['web-origin']);
  if (!/^https?:$/.test(webOrigin.protocol)) throw new Error('--web-origin must be http(s).');
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const launch = [executable ? { executablePath: executable } : null, { channel: 'chrome' }, { channel: 'msedge' }, {}].filter(Boolean);
  let lastError;
  for (const options of launch) {
    try { browser = await chromium.launch({ ...options, headless: true }); break; }
    catch (e) { lastError = e; }
  }
  if (!browser) throw new Error('Could not launch Chromium/Chrome/Edge: ' + String(lastError));
  const webUrl = new URL(args['web-origin']);
  webUrl.searchParams.set('model', MODEL);
  webUrl.searchParams.set('audit', 'direct-t01-stock');
  const hosts = [
    ['web', webUrl.href, webOrigin.origin],
    ['offline', pathToFileURL(offlineHtml).href, null]
  ];
  const failures = [];
  for (const [kind, target, origin] of hosts) {
    try { report.environments[kind] = await runEnvironment(browser, kind, target, origin); }
    catch (error) {
      const failure = error instanceof Error ? error.stack ?? error.message : String(error);
      report.environments[kind] = error instanceof Error && error.auditResult
        ? error.auditResult : { mode: kind, url: target, status: 'FAIL', failure, scenarios: {} };
      failures.push({ mode: kind, failure });
    }
  }
  if (failures.length) {
    report.status = 'FAIL';
    report.failure = 'Per-host result capture complete; one or more audits failed. ' + JSON.stringify(failures);
    runError = new Error(report.failure);
  } else report.status = 'PASS';
} catch (error) {
  runError = error;
  report.status = 'FAIL';
  report.failure = error instanceof Error ? error.stack ?? error.message : String(error);
} finally {
  report.completedAt = new Date().toISOString();
  const file = path.join(OUT_DIR, 't01-stock-direct-audit.json');
  fs.writeFileSync(file, JSON.stringify(report, null, 2));
  report.receipt = { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size };
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
}
if (runError) process.exitCode = 1;
