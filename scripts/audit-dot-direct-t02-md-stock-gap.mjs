#!/usr/bin/env node
/**
 * Focused web + standalone-file audit for the stock, previously unproven T02 rows.
 *
 * Coverage is selected from PRESET_DIRECT_PROGRESS.tsv at R103:
 *   - kinetic-md-300-maxwell
 *   - md-400-pollen
 *   - md-fast-sample
 *   - rect-pv-thermo-cycle
 *   - rect-pv-wide
 *
 * The two Carnot stock rows are deliberately not rerendered: the ideal row has
 * prior native web/file evidence (runs 48019482518 and 48020091359), and the
 * crossed-reservoir row has R93 native web/file recovery/reset evidence
 * (run 48037274320, artifact 16157327468).
 *
 * This is a focused source/build audit runner, not a 42-model acceptance claim.
 * Run against one public build and its matching standalone export:
 *   node scripts/audit-dot-direct-t02-md-stock-gap.mjs \
 *     --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
 *     [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t02-md]
 * If web-origin is omitted, serves apps/web/dist. This script does not build or
 * start GitHub Actions. The caller must build/export only in the approved public
 * workspace and provide the exact matching file.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { chromium } from "playwright";

const MODEL = "thermo-cycles-kinetic-md";
const BASE_SHA = "8fe0f14074538c4f552a6aacb42a57ccb1fc1745";
const R = 8.31446261815324;
const CV = 1.5 * R;
const V1_M3 = 0.005;
const DEFAULT_WEB_PORT = 4173;
const MD_PRESETS = [
  {
    id: "kinetic-md-300-maxwell",
    params: { mode: "kinetic-md-box", particleCountN: 300, brownianPollen: true, seed: 20261122, mdSpeedScale: 1 },
    scalarEdit: { particleCountN: 350, brownianPollen: false },
    targetSpeed: 2,
    role: "stock Maxwell ensemble; checks discrete N/pollen controls and 1x-to-2x native rail"
  },
  {
    id: "md-400-pollen",
    params: { mode: "kinetic-md-box", particleCountN: 400, brownianPollen: true, seed: 20261122, mdSpeedScale: 1 },
    scalarEdit: { brownianPollen: false },
    targetSpeed: 1.5,
    role: "stock dense ensemble; checks tracer topology and native speed rail"
  },
  {
    id: "md-fast-sample",
    params: { mode: "kinetic-md-box", particleCountN: 200, brownianPollen: false, seed: 20261122, mdSpeedScale: 2 },
    scalarEdit: { particleCountN: 250 },
    targetSpeed: 1.5,
    role: "stock 2x sample; checks N control and native rail in the downward direction"
  }
];
const RECT_PRESETS = [
  {
    id: "rect-pv-thermo-cycle",
    params: { mode: "cycle-rect-pv", molesN: 1, tColdK: 300, compressionRatioV2OverV1: 2.2, rectPressureRatio: 2 },
    edit: { key: "compressionRatioV2OverV1", value: 2.6 },
    role: "stock rectangle baseline; alter independent volume ratio through its object-local scalar group"
  },
  {
    id: "rect-pv-wide",
    params: { mode: "cycle-rect-pv", molesN: 1, tColdK: 300, compressionRatioV2OverV1: 4, rectPressureRatio: 3 },
    edit: { key: "tColdK", value: 325 },
    role: "wide stock rectangle; alter cold-side temperature through its object-local scalar group"
  }
];
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith("--")).map(x => {
  const key = x.slice(2).split("=", 1)[0];
  return [key, x.includes("=") ? x.slice(x.indexOf("=") + 1) : "true"];
}));
if (args.help === "true") {
  console.log("Required: --offline-html=/path/to/thermo-cycles-kinetic-md.html. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t02-md");
  process.exit(0);
}
if (!args["offline-html"]) throw new Error("Required --offline-html is missing; standalone-file evidence must not be inferred from web behavior.");
const offlineHtml = path.resolve(args["offline-html"]);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error("Standalone HTML does not exist: " + offlineHtml);
const OUT_DIR = path.resolve(args.out || "artifacts/direct-t02-md-stock-gap");
fs.mkdirSync(OUT_DIR, { recursive: true });
const mime = {
  ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
  ".ttf": "font/ttf", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json",
  ".woff": "font/woff", ".woff2": "font/woff2"
};
const report = {
  mission: "T02 previously-unproven safe stock direct-input coverage",
  scope: "five rows marked NOT_RUN on both hosts in PRESET_DIRECT_PROGRESS.tsv at R103; no Carnot rerender; no formal ledger update",
  sourceBase: BASE_SHA,
  model: MODEL,
  selectedRows: [...MD_PRESETS, ...RECT_PRESETS].map(x => ({ id: x.id, role: x.role })),
  reusedEvidence: [
    { preset: "carnot-ideal-cycle", runs: [48019482518, 48020091359], treatment: "reuse; do not rerender" },
    { preset: "carnot-crossed-reservoirs", run: 48037274320, artifact: 16157327468, treatment: "reuse R93 native web/file 500/450 K recovery, eta 0.1, W about 380.923 J, and invalid reset; do not rerender" }
  ],
  inputs: {
    standaloneHtml: { path: offlineHtml, sha256: hashFile(offlineHtml), bytes: fs.statSync(offlineHtml).size },
    webOrigin: args["web-origin"] || "local apps/web/dist server",
    expectedBuildSha: process.env.PHYSFORGE_BUILD_SHA || null,
    sourceHead: gitHead(),
    sourceScript: (() => { const file = fileURLToPath(import.meta.url); return { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size }; })()
  },
  environments: {},
  crossHostParity: {},
  completedAt: null
};
let server = null;
let browser = null;

function gitHead() {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return null; }
}
function hashFile(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
function near(actual, expected, tolerance = 3e-8) {
  return Number.isFinite(actual) && Number.isFinite(expected) && Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected));
}
function must(ok, message, details) {
  if (!ok) throw new Error(message + (details === undefined ? "" : ": " + JSON.stringify(details)));
}
function canvasFor(page, offline) {
  return page.locator(offline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]');
}
async function thermalState(page, offline) {
  const raw = await canvasFor(page, offline).getAttribute("data-thermal-rendered");
  must(Boolean(raw), "model-owned data-thermal-rendered is missing");
  return JSON.parse(raw);
}
async function targets(page, offline) {
  const raw = await canvasFor(page, offline).getAttribute("data-thermal-direct-targets");
  must(Boolean(raw), "native thermal direct-target readback is missing");
  return JSON.parse(raw);
}
async function waitState(page, offline, expected) {
  const canvasId = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(({ canvasId, expected }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    const s = JSON.parse(el && el.getAttribute("data-thermal-rendered") || "null");
    return Boolean(s) && Object.entries(expected).every(([key, value]) => s[key] === value);
  }, { canvasId, expected }, { timeout: 15000 });
  return thermalState(page, offline);
}
async function selectPreset(page, offline, preset) {
  if (offline) {
    const row = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + preset.id + '"]');
    const select = page.locator('[data-testid="sf-f02-presets"]');
    if (await row.count() && await row.isVisible()) await row.click();
    else if (await select.count()) await select.selectOption(preset.id);
    else {
      const toggle = page.getByTestId("sf-toggle-parameters");
      if (await toggle.count() && await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
      const visibleRow = page.locator('[data-preset-id="' + preset.id + '"]');
      if (await visibleRow.count() && await visibleRow.isVisible()) await visibleRow.click();
      else throw new Error("Could not find visible standalone preset selector for " + preset.id);
    }
  } else {
    const selector = page.getByTestId("preset-select");
    must(await selector.count() > 0, "web preset selector missing");
    await selector.selectOption(preset.id, { force: true });
  }
  const state = await waitState(page, offline, preset.params);
  must(state.outerTime === 0, "selected stock preset did not reset to t=0", { id: preset.id, outerTime: state.outerTime });
  return state;
}
async function screenshot(page, name, record) {
  const file = path.join(OUT_DIR, name + ".png");
  await page.screenshot({ path: file, fullPage: true });
  record.screenshot = { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size };
}
function mdOracle(s, expected) {
  must(s.mode === "kinetic-md-box" && s.t === 0 && s.outerTime === 0, "MD oracle requires the initial ensemble", { mode: s.mode, t: s.t, outerTime: s.outerTime });
  must(Array.isArray(s.gasSpeeds) && s.gasSpeeds.length === expected.particleCountN, "rendered gas sample count disagrees with the active N parameter", { gasSpeeds: s.gasSpeeds && s.gasSpeeds.length, expected: expected.particleCountN });
  must(s.gasCount === expected.particleCountN, "gasCount must exclude the pollen tracer and match N", { gasCount: s.gasCount, N: expected.particleCountN });
  const pollen = expected.brownianPollen ? 1 : 0;
  must(s.pollenCount === pollen && s.particleCount === expected.particleCountN + pollen, "tracer topology and gas histogram count are inconsistent", { pollenCount: s.pollenCount, particleCount: s.particleCount, gasCount: s.gasCount });
  must(s.seed === expected.seed && s.mdSpeedScale === expected.mdSpeedScale, "rendered deterministic seed/speed input differs from the expected readback", { seed: s.seed, speed: s.mdSpeedScale });
  must(Number.isFinite(s.wallGap) && s.wallGap >= 0, "initial particles cross the reflecting wall boundary", { wallGap: s.wallGap });
  const sumSquares = s.gasSpeeds.reduce((sum, speed) => {
    must(Number.isFinite(speed) && speed >= 0, "speed sample is non-finite or negative", { speed });
    return sum + speed * speed;
  }, 0);
  const energyFromGasReadback = 0.5 * sumSquares;
  const rmsFromGasReadback = Math.sqrt(sumSquares / s.gasSpeeds.length);
  const temperatureProxyFromGasReadback = sumSquares / (2 * s.gasSpeeds.length);
  const ordered = [...s.gasSpeeds].sort((a, b) => a - b);
  const meanSquare = sumSquares / ordered.length;
  let fittedCdfDistance = 0;
  if (meanSquare > 0) {
    for (let i = 0; i < ordered.length; i++) {
      const F = 1 - Math.exp(-(ordered[i] * ordered[i]) / meanSquare);
      fittedCdfDistance = Math.max(fittedCdfDistance, Math.abs((i + 1) / ordered.length - F), Math.abs(i / ordered.length - F));
    }
  }
  must(near(s.kineticEnergy, energyFromGasReadback) && near(s.initialKineticEnergy, energyFromGasReadback), "t=0 energy differs from independent sum of gas-particle speed readbacks", { stateKE: s.kineticEnergy, initialKE: s.initialKineticEnergy, gasKE: energyFromGasReadback });
  must(near(s.rmsSpeed, rmsFromGasReadback), "RMS speed differs from independent sample calculation", { state: s.rmsSpeed, expected: rmsFromGasReadback });
  must(near(s.temperatureProxy, temperatureProxyFromGasReadback), "temperature proxy differs from mean-square speed / 2", { state: s.temperatureProxy, expected: temperatureProxyFromGasReadback });
  must(near(s.maxwellKs, fittedCdfDistance), "reported fitted-CDF distance differs from independent sample calculation", { state: s.maxwellKs, expected: fittedCdfDistance });
  return {
    parameters: { N: s.particleCountN, pollen: s.brownianPollen, seed: s.seed, speedScale: s.mdSpeedScale },
    counts: { gas: s.gasCount, total: s.particleCount, pollen: s.pollenCount, histogramCount: s.gasSpeeds.length },
    independent: { gasKineticEnergy: energyFromGasReadback, rmsSpeed: rmsFromGasReadback, temperatureProxy: temperatureProxyFromGasReadback, fittedCdfDistance: fittedCdfDistance, wallGap: s.wallGap }
  };
}
async function ensureGroupOpen(page, groupId) {
  const button = page.getByTestId("direct-scalar-" + groupId);
  must(await button.count() === 1 && await button.isVisible(), "required model-local scalar group missing/hidden: " + groupId);
  if (await button.getAttribute("aria-expanded") !== "true") await button.click();
}
async function applyScalar(page, offline, key, value, expected) {
  const input = page.getByTestId("direct-scalar-value-" + key);
  must(await input.count() === 1 && await input.isVisible(), "object-local scalar input missing: " + key);
  if (typeof value === "boolean") {
    if (value) await input.check(); else await input.uncheck();
  } else {
    await input.fill(String(value));
  }
  const form = input.locator("xpath=ancestor::form");
  await form.getByRole("button", { name: "应用" }).click();
  return waitState(page, offline, expected);
}
async function applyMdScalarEdits(page, offline, row) {
  const groupId = "md-ensemble-inputs";
  await ensureGroupOpen(page, groupId);
  let current = await thermalState(page, offline);
  const expected = { ...row.params };
  const result = [];
  for (const [key, value] of Object.entries(row.scalarEdit)) {
    await ensureGroupOpen(page, groupId);
    expected[key] = value;
    current = await applyScalar(page, offline, key, value, expected);
    result.push({ key: key, value: value, output: mdOracle(current, expected) });
  }
  return { groupId: groupId, edits: result, status: "SCOPED_PASS" };
}
function mdRailY(speed) {
  return -0.83 + ((speed - 0.5) / 1.5) * (0.72 + 0.83);
}
function canvasPoint(box, viewport, world) {
  const ppm = Math.min(viewport.width, viewport.height) * 0.24 * viewport.scale;
  const originX = viewport.width * 0.45 + viewport.offsetX;
  const originY = viewport.height * 0.5 + viewport.offsetY;
  return { x: box.x + originX + world.x * ppm, y: box.y + originY - world.y * ppm };
}
async function dragMdSpeed(page, offline, targetSpeed, expected) {
  const canvas = canvasFor(page, offline), box = await canvas.boundingBox();
  must(box, "canvas has no native browser bounding box");
  const d = await targets(page, offline);
  const viewportRaw = await canvas.getAttribute("data-thermal-direct-viewport");
  must(Boolean(viewportRaw), "exact host is missing thermal viewport readback");
  const viewport = JSON.parse(viewportRaw);
  const handle = d.handles && d.handles.find(h => h.id === "md-speed-scale");
  must(handle && d.time === 0 && d.playing === false && d.scrub === null && d.masked === false && d.layers.includes("mainView"), "initial speed handle is not live in the visible physical layer", d);
  const start = { x: box.x + handle.screen.x, y: box.y + handle.screen.y };
  const end = canvasPoint(box, viewport, { x: -2.34, y: mdRailY(targetSpeed) });
  must(start.x >= 0 && start.y >= 0 && end.x >= 0 && end.y >= 0 && end.x <= box.x + box.width && end.y <= box.y + box.height, "native pointer route falls outside the canvas", { start, end, box });
  const canvasId = offline ? "sf-canvas" : "simulation-canvas";
  const hit = await page.evaluate(({ x, y, id }) => document.elementFromPoint(x, y)?.dataset.testid === id, { ...start, id: canvasId });
  must(hit, "visible canvas does not own the model handle locus", { start, handle });
  await page.mouse.move(start.x, start.y);
  await page.waitForFunction(id => document.querySelector('[data-testid="' + id + '"]')?.style.cursor === "pointer", canvasId);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 1 });
  await page.mouse.up();
  const after = await waitState(page, offline, { ...expected, mdSpeedScale: targetSpeed });
  return { mapping: "native rendered handle start + exact host viewport and the model's MD_SPEED_RAIL endpoint", start: start, end: end, handle: { id: handle.id, world: handle.world, screen: handle.screen }, physical: mdOracle(after, { ...expected, mdSpeedScale: targetSpeed }) };
}
function rectOracle(s, expected) {
  must(s.mode === "cycle-rect-pv" && s.outerTime === 0 && s.t === 0, "rectangular-cycle oracle requires a static initial analytic state", { mode: s.mode, t: s.t, outerTime: s.outerTime });
  for (const [key, value] of Object.entries(expected)) must(s[key] === value, "rectangular-cycle parameter readback differs for " + key, { actual: s[key], expected: value });
  const n = expected.molesN;
  const tc = expected.tColdK;
  const rV = expected.compressionRatioV2OverV1;
  const rP = expected.rectPressureRatio;
  const v1L = V1_M3 * 1000;
  const v2L = v1L * rV;
  const pLow = n * R * tc / V1_M3 / 1000;
  const pHigh = pLow * rP;
  const t2 = tc * rP;
  const t3 = tc * rP * rV;
  const t4 = tc * rV;
  const w = [0, n * R * tc * rP * (rV - 1), 0, -n * R * tc * (rV - 1)];
  const du = [n * CV * (t2 - tc), n * CV * (t3 - t2), n * CV * (t4 - t3), n * CV * (tc - t4)];
  const q = [du[0], du[1] + w[1], du[2], du[3] + w[3]];
  const net = w.reduce((a, b) => a + b, 0);
  const qIn = q.reduce((sum, value) => sum + Math.max(0, value), 0);
  const qOut = q.reduce((sum, value) => sum + Math.max(0, -value), 0);
  const eta = net / qIn;
  const carnot = 1 - tc / t3;
  const cycle = s.cycle;
  must(s.cycleValid === 1 && cycle && cycle.valid === true && cycle.segments.length === 4, "valid four-leg P-V cycle was not returned", { cycleValid: s.cycleValid, cycle: cycle });
  const points = [
    [[v1L, pLow], [v1L, pHigh]],
    [[v1L, pHigh], [v2L, pHigh]],
    [[v2L, pHigh], [v2L, pLow]],
    [[v2L, pLow], [v1L, pLow]]
  ];
  for (let i = 0; i < 4; i++) {
    const seg = cycle.segments[i];
    must(seg.points.length === 2, "rectangular segment should have two exact corners, not a sampled interpolated path", { index: i, count: seg.points.length });
    must(near(seg.wJ, w[i]) && near(seg.qJ, q[i]) && near(seg.duJ, du[i]), "segment heat/work/internal-energy differs from independent ideal-gas oracle", { index: i, actual: [seg.wJ, seg.qJ, seg.duJ], expected: [w[i], q[i], du[i]] });
    must(near(seg.points[0].vL, points[i][0][0]) && near(seg.points[0].pKPa, points[i][0][1]) && near(seg.points[1].vL, points[i][1][0]) && near(seg.points[1].pKPa, points[i][1][1]), "P-V segment endpoints differ from independent four-corner path", { index: i, actual: seg.points, expected: points[i] });
  }
  must(near(cycle.sumWJ, net) && near(cycle.sumQJ, net) && near(cycle.sumDuJ, 0), "cycle first-law closure failed", { W: cycle.sumWJ, Q: cycle.sumQJ, dU: cycle.sumDuJ, expectedW: net });
  must(near(cycle.qInJ, qIn) && near(cycle.qOutJ, qOut) && near(cycle.efficiency, eta), "cycle heat ledger or efficiency differs from independent calculation", { qIn: cycle.qInJ, qOut: cycle.qOutJ, efficiency: cycle.efficiency, expected: [qIn, qOut, eta] });
  must(near(cycle.minTemperatureK, tc) && near(cycle.maxTemperatureK, t3) && near(cycle.carnotEfficiency, carnot), "cycle actual temperature range/Carnot bound differs from its corners", { min: cycle.minTemperatureK, max: cycle.maxTemperatureK, etaCarnot: cycle.carnotEfficiency, expected: [tc, t3, carnot] });
  must(near(s.sumWJ, net) && near(s.sumQJ, net) && near(s.sumDuJ, 0) && near(s.qInJ, qIn) && near(s.qOutJ, qOut), "rendered summary disagrees with cycle object", { sumWJ: s.sumWJ, sumQJ: s.sumQJ, sumDuJ: s.sumDuJ, qInJ: s.qInJ, qOutJ: s.qOutJ });
  must(near(s.efficiencyPct, eta * 100) && near(s.carnotEfficiencyPct, carnot * 100), "displayed efficiencies differ from independent calculation", { eta: s.efficiencyPct, carnot: s.carnotEfficiencyPct });
  return { parameters: { n: n, tColdK: tc, volumeRatio: rV, pressureRatio: rP }, independent: { corners: points, segmentQ: q, segmentW: w, segmentDeltaU: du, netWorkJ: net, qInJ: qIn, qOutJ: qOut, efficiency: eta, carnotUpperBound: carnot } };
}
async function runMdRow(page, offline, row) {
  const stock = await selectPreset(page, offline, row);
  const stockPhysical = mdOracle(stock, row.params);
  await screenshot(page, (offline ? "offline-" : "web-") + row.id + "-stock.png", stockPhysical);
  const scalar = await applyMdScalarEdits(page, offline, row);
  const scalarCurrent = await thermalState(page, offline);
  const scalarPhysical = mdOracle(scalarCurrent, Object.assign({}, row.params, row.scalarEdit));
  scalar.physical = scalarPhysical;
  await screenshot(page, (offline ? "offline-" : "web-") + row.id + "-scalar-edit.png", scalar);
  const reset = await selectPreset(page, offline, row);
  const resetPhysical = mdOracle(reset, row.params);
  const speed = await dragMdSpeed(page, offline, row.targetSpeed, row.params);
  const speedSquaredRatio = Math.pow(row.targetSpeed / row.params.mdSpeedScale, 2);
  const actualEnergyRatio = speed.physical.independent.gasKineticEnergy / resetPhysical.independent.gasKineticEnergy;
  must(near(actualEnergyRatio, speedSquaredRatio), "native speed multiplier did not yield the expected square-law initial kinetic-energy ratio", { preset: row.id, from: row.params.mdSpeedScale, to: row.targetSpeed, actualEnergyRatio: actualEnergyRatio, expected: speedSquaredRatio });
  const beforeSpeeds = reset.gasSpeeds, afterSpeeds = (await thermalState(page, offline)).gasSpeeds;
  must(beforeSpeeds.length === afterSpeeds.length, "gas sample count changed during speed-only drag");
  for (let i = 0; i < beforeSpeeds.length; i++) must(near(afterSpeeds[i], beforeSpeeds[i] * row.targetSpeed / row.params.mdSpeedScale), "same-seed particle speed did not scale uniformly", { index: i, before: beforeSpeeds[i], after: afterSpeeds[i] });
  speed.physical.expectedEnergyRatio = speedSquaredRatio;
  speed.physical.actualEnergyRatio = actualEnergyRatio;
  speed.physical.sameSeedVelocityScaling = "verified by per-index speed ratio on model-owned readback";
  await screenshot(page, (offline ? "offline-" : "web-") + row.id + "-native-speed-" + String(row.targetSpeed).replace(".", "p") + "x.png", speed);
  const result = { status: "SCOPED_PASS", selectedPreset: row.id, stock: stockPhysical, objectLocalScalarEdit: scalar, actualPresetReset: resetPhysical, nativeSpeedDrag: speed };
  return result;
}
async function runRectRow(page, offline, row) {
  const stock = await selectPreset(page, offline, row);
  const stockPhysical = rectOracle(stock, row.params);
  const play = page.getByTestId(offline ? "sf-play-pause" : "btn-play-pause");
  must(await play.isDisabled(), "static analytic P-V cycle incorrectly enables elapsed time");
  await ensureGroupOpen(page, "rect-cycle-scalars");
  const input = page.getByTestId("direct-scalar-value-" + row.edit.key);
  must(await input.count() === 1 && await input.isVisible(), "rectangle object-local scalar field missing: " + row.edit.key);
  await screenshot(page, (offline ? "offline-" : "web-") + row.id + "-stock.png", stockPhysical);
  const updatedParams = Object.assign({}, row.params, { [row.edit.key]: row.edit.value });
  const changed = await applyScalar(page, offline, row.edit.key, row.edit.value, updatedParams);
  const changedPhysical = rectOracle(changed, updatedParams);
  await screenshot(page, (offline ? "offline-" : "web-") + row.id + "-scalar-" + row.edit.key + ".png", changedPhysical);
  const reset = await selectPreset(page, offline, row);
  const resetPhysical = rectOracle(reset, row.params);
  return { status: "SCOPED_PASS", selectedPreset: row.id, stock: stockPhysical, objectLocalScalarEdit: { key: row.edit.key, value: row.edit.value, physical: changedPhysical }, actualPresetReset: resetPhysical };
}
async function runEnvironment(browserInstance, kind, url, allowedOrigin) {
  const offline = kind === "offline";
  const context = await browserInstance.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = { console: [], page: [], failedResponses: [], blockedExternalRequests: [] };
  page.on("console", message => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("pageerror", error => errors.page.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.failedResponses.push(response.status() + " " + response.url()); });
  await context.route("**/*", route => {
    const urlValue = new URL(route.request().url());
    if (/^https?:$/.test(urlValue.protocol) && (!allowedOrigin || urlValue.origin !== allowedOrigin)) {
      errors.blockedExternalRequests.push(urlValue.href);
      return route.abort();
    }
    return route.continue();
  });
  if (offline) await context.setOffline(true);
  const result = { mode: kind, url: url, scenarios: {}, errors: {} };
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    const canvasId = offline ? "sf-canvas" : "simulation-canvas";
    await page.waitForFunction(id => Boolean(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-rendered")), canvasId, { timeout: 30000 });
    if (!offline) await page.waitForFunction(() => document.querySelector('[data-testid="app-shell"]')?.getAttribute("data-model-id") === "thermo-cycles-kinetic-md", null, { timeout: 30000 });
    result.buildIdentity = {
      modelId: offline ? await page.locator('[data-testid="sf-canvas"]').getAttribute("data-model-id") : await page.getByTestId("app-shell").getAttribute("data-model-id"),
      canvas: await canvasFor(page, offline).evaluate(element => ({ width: element.clientWidth, height: element.clientHeight, backingWidth: element.width, backingHeight: element.height })),
      thermalDirectViewport: await canvasFor(page, offline).getAttribute("data-thermal-direct-viewport")
    };
    if (offline) {
      const toggle = page.getByTestId("sf-toggle-parameters");
      if (await toggle.count() && await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
    }
    for (const row of MD_PRESETS) result.scenarios[row.id] = await runMdRow(page, offline, row);
    for (const row of RECT_PRESETS) result.scenarios[row.id] = await runRectRow(page, offline, row);
    must(errors.console.length === 0 && errors.page.length === 0 && errors.failedResponses.length === 0 && errors.blockedExternalRequests.length === 0, "browser errors, failed resources, or attempted external requests", errors);
    result.errors = errors;
    result.status = "PASS";
    return result;
  } catch (error) {
    result.errors = errors;
    result.status = "FAIL";
    result.failure = error instanceof Error ? error.stack || error.message : String(error);
    if (error instanceof Error) Object.defineProperty(error, "auditResult", { value: result, configurable: true });
    throw error;
  } finally {
    await context.close();
  }
}
function startDistServer() {
  const dist = path.resolve("apps/web/dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) throw new Error("No apps/web/dist/index.html; provide --web-origin or build only in the approved public workspace.");
  return new Promise((resolve, reject) => {
    const webServer = http.createServer((request, response) => {
      let pathname;
      try { pathname = decodeURIComponent(new URL(request.url || "/", "http://127.0.0.1").pathname); }
      catch { response.writeHead(400).end("bad path"); return; }
      if (pathname === "/favicon.ico") { response.writeHead(204).end(); return; }
      const normalized = pathname.startsWith("/PhysForge/") ? pathname.slice("/PhysForge/".length) : pathname;
      let relative = normalized.replace(/^\/+/, "");
      if (!relative || relative.endsWith("/")) relative += "index.html";
      let file = path.resolve(dist, relative);
      const within = path.relative(dist, file);
      if (within.startsWith("..") || path.isAbsolute(within)) { response.writeHead(403).end("outside dist"); return; }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, "index.html");
      const ext = path.extname(file).toLowerCase();
      response.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
      fs.createReadStream(file).pipe(response);
    });
    webServer.once("error", reject);
    webServer.listen(DEFAULT_WEB_PORT, "127.0.0.1", () => resolve({ server: webServer, origin: "http://127.0.0.1:" + DEFAULT_WEB_PORT }));
  });
}
function paritySnapshot(scenario) {
  if (scenario.nativeSpeedDrag) {
    return {
      preset: scenario.selectedPreset,
      stock: scenario.stock.independent,
      scalarEdits: scenario.objectLocalScalarEdit.edits.map(edit => ({ key: edit.key, value: edit.value, output: edit.output.independent })),
      reset: scenario.actualPresetReset.independent,
      speed: scenario.nativeSpeedDrag.physical.independent,
      speedRatio: { expected: scenario.nativeSpeedDrag.physical.expectedEnergyRatio, actual: scenario.nativeSpeedDrag.physical.actualEnergyRatio }
    };
  }
  return {
    preset: scenario.selectedPreset,
    stock: scenario.stock.independent,
    scalarEdit: { key: scenario.objectLocalScalarEdit.key, value: scenario.objectLocalScalarEdit.value, output: scenario.objectLocalScalarEdit.physical.independent },
    reset: scenario.actualPresetReset.independent
  };
}
function compareMetricValues(a, b, pathName, differences) {
  if (typeof a === "number" && typeof b === "number") {
    if (!near(a, b, 1e-10)) differences.push({ path: pathName, web: a, offline: b });
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) differences.push({ path: pathName + ".length", web: a.length, offline: b.length });
    const count = Math.min(a.length, b.length);
    for (let i = 0; i < count; i++) compareMetricValues(a[i], b[i], pathName + "[" + i + "]", differences);
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (!Object.hasOwn(a, key) || !Object.hasOwn(b, key)) differences.push({ path: pathName + "." + key, webPresent: Object.hasOwn(a, key), offlinePresent: Object.hasOwn(b, key) });
      else compareMetricValues(a[key], b[key], pathName + "." + key, differences);
    }
    return;
  }
  if (a !== b) differences.push({ path: pathName, web: a, offline: b });
}
let runError = null;
try {
  if (!args["web-origin"]) {
    server = await startDistServer();
    args["web-origin"] = server.origin;
  }
  const webOrigin = new URL(args["web-origin"]);
  if (!/^https?:$/.test(webOrigin.protocol)) throw new Error("--web-origin must be HTTP(S).");
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const launchCandidates = [executable ? { executablePath: executable } : null, { channel: "chrome" }, { channel: "msedge" }, {}].filter(Boolean);
  let launchError;
  for (const candidate of launchCandidates) {
    try { browser = await chromium.launch(Object.assign({}, candidate, { headless: true })); break; }
    catch (error) { launchError = error; }
  }
  if (!browser) throw new Error("Could not launch Chromium/Chrome/Edge: " + String(launchError));
  const webUrl = new URL(args["web-origin"]);
  webUrl.searchParams.set("model", MODEL);
  webUrl.searchParams.set("audit", "direct-t02-md-stock-gap");
  const hostJobs = [
    ["web", webUrl.href, webOrigin.origin],
    ["offline", pathToFileURL(offlineHtml).href, null]
  ];
  const failures = [];
  for (const [kind, url, origin] of hostJobs) {
    try {
      report.environments[kind] = await runEnvironment(browser, kind, url, origin);
    } catch (error) {
      const message = error instanceof Error ? error.stack || error.message : String(error);
      report.environments[kind] = error instanceof Error && error.auditResult ? error.auditResult : { mode: kind, url: url, status: "FAIL", failure: message, scenarios: {}, errors: {} };
      failures.push({ mode: kind, failure: message });
    }
  }
  for (const row of [...MD_PRESETS, ...RECT_PRESETS]) {
    const webScenario = report.environments.web?.scenarios?.[row.id];
    const offlineScenario = report.environments.offline?.scenarios?.[row.id];
    if (webScenario && offlineScenario) {
      const webSnapshot = paritySnapshot(webScenario);
      const offlineSnapshot = paritySnapshot(offlineScenario);
      const differences = [];
      compareMetricValues(webSnapshot, offlineSnapshot, row.id, differences);
      report.crossHostParity[row.id] = {
        status: differences.length ? "FAIL" : "PASS",
        web: webSnapshot,
        offline: offlineSnapshot,
        differences: differences,
        comparison: "Independent web/file readbacks compared for stock parameters, direct-input outputs, reset, and model-derived physical quantities."
      };
    } else {
      report.crossHostParity[row.id] = { status: "HOLD", reason: "At least one host did not complete this stock scenario." };
    }
  }
  const parityFailures = Object.entries(report.crossHostParity).filter(([, value]) => value.status !== "PASS");
  if (failures.length) {
    report.status = "FAIL";
    report.failure = "One or more host runs failed; inspect preserved environment records. " + JSON.stringify(failures);
    runError = new Error(report.failure);
  } else if (parityFailures.length) {
    report.status = "HOLD";
    report.failure = "Web/file physical-output parity is not fully demonstrated for every selected stock row.";
    runError = new Error(report.failure);
  } else {
    report.status = "SCOPED_PASS";
    report.limitations = [
      "One 1440x900 Chromium viewport only; compact, high-DPI, touch, fullscreen, other browser engines, and long-duration wall-pressure convergence are NOT_RUN.",
      "The initial Maxwell speed sample is checked against independent sums and ratios; it is not a formal statistical goodness-of-fit study.",
      "If PHYSFORGE_BUILD_SHA is absent, exact build-to-source identity remains UNVERIFIED despite recording the running Git HEAD, offline HTML SHA-256 and script SHA-256.",
      "This scoped result does not close the full T02 model or formal direct-manipulation acceptance ledger."
    ];
  }
} catch (error) {
  runError = error;
  report.status = "FAIL";
  report.failure = error instanceof Error ? error.stack || error.message : String(error);
} finally {
  report.completedAt = new Date().toISOString();
  const reportPath = path.join(OUT_DIR, "direct-t02-md-stock-gap-audit.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  report.receipt = { path: reportPath, sha256: hashFile(reportPath), bytes: fs.statSync(reportPath).size };
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (server && server.server) await new Promise(resolve => server.server.close(resolve));
}
if (runError) process.exitCode = 1;
