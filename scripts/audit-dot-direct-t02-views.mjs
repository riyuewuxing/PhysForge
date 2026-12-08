#!/usr/bin/env node
/**
 * View-only T02 presentation and viewport audit. It deliberately performs no
 * physical parameter edits, time advancement, dynamics replay, build, or CI.
 * Run against a pinned public web build and the matching standalone export:
 *   node scripts/audit-dot-direct-t02-views.mjs \
 *     --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
 *     [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t02-views]
 *
 * Prior scoped dynamics/input evidence is reused, not repeated:
 * R111 run 48042204011 artifact 16158233170 (five new safe stock rows,
 * 5/5 dual-host, 26 PNG SHA); prior two Carnot stock rows remain reused.
 * This runner is for native in-app views, visible readouts/layers/POE, and
 * viewport invariance only. It cannot establish physical monitor/projector,
 * OS-level browser fullscreen, hardware, or whole-model acceptance.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { chromium } from "playwright";

const MODEL = "thermo-cycles-kinetic-md";
const SOURCE_BASE_SHA = "a5366e019497470d6dce63227646aa8a8a2a1f45";
const DEFAULT_WEB_PORT = 4173;
const PRESETS = [
  { id: "kinetic-md-300-maxwell", class: "md", params: { mode: "kinetic-md-box", particleCountN: 300, brownianPollen: true, seed: 20261122, mdSpeedScale: 1 }, layer: "histogramOrTrail", layerLabel: "统计 / 逐段热功账本", readouts: ["gasCount", "kineticEnergy", "rmsSpeed"] },
  { id: "carnot-ideal-cycle", class: "valid-cycle", params: { mode: "cycle-carnot", molesN: 1, tHotK: 600, tColdK: 300, compressionRatioV2OverV1: 2.5 }, layer: "mainView", layerLabel: "真实分子盒 / 循环路径", readouts: ["sumWJ", "efficiencyPct", "minTemperatureK", "maxTemperatureK"] },
  { id: "carnot-crossed-reservoirs", class: "invalid-cycle", params: { mode: "cycle-carnot", molesN: 1, tHotK: 400, tColdK: 450, compressionRatioV2OverV1: 2.5 }, layer: "mainView", layerLabel: "真实分子盒 / 循环路径", readouts: [] },
  { id: "rect-pv-thermo-cycle", class: "valid-cycle", params: { mode: "cycle-rect-pv", molesN: 1, tColdK: 300, compressionRatioV2OverV1: 2.2, rectPressureRatio: 2 }, layer: "histogramOrTrail", layerLabel: "统计 / 逐段热功账本", readouts: ["sumWJ", "efficiencyPct", "minTemperatureK", "maxTemperatureK"] },
  { id: "md-400-pollen", class: "md", params: { mode: "kinetic-md-box", particleCountN: 400, brownianPollen: true, seed: 20261122, mdSpeedScale: 1 }, layer: "mainView", layerLabel: "真实分子盒 / 循环路径", readouts: ["gasCount", "particleCount", "kineticEnergy"] },
  { id: "md-fast-sample", class: "md", params: { mode: "kinetic-md-box", particleCountN: 200, brownianPollen: false, seed: 20261122, mdSpeedScale: 2 }, layer: "histogramOrTrail", layerLabel: "统计 / 逐段热功账本", readouts: ["gasCount", "particleCount", "rmsSpeed"] },
  { id: "rect-pv-wide", class: "valid-cycle", params: { mode: "cycle-rect-pv", molesN: 1, tColdK: 300, compressionRatioV2OverV1: 4, rectPressureRatio: 3 }, layer: "mainView", layerLabel: "真实分子盒 / 循环路径", readouts: ["sumWJ", "efficiencyPct", "minTemperatureK", "maxTemperatureK"] }
];

const argv = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith("--")).map(x => {
  const key = x.slice(2).split("=", 1)[0];
  return [key, x.includes("=") ? x.slice(x.indexOf("=") + 1) : "true"];
}));
if (argv.help === "true") {
  console.log("Required --offline-html=/path/to/thermo-cycles-kinetic-md.html for --scope=full; optional --scope=web-immersive-layer-only (all web 1920x1080 layer rows) or --scope=web-immersive-layer-pending-only (only the two R157 HOLD rows, raw canvas buffer; no other rows/offline/compact/POE/presentation rerun) --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t02-views");
  process.exit(0);
}
const requestedScope = argv.scope || "full";
const WEB_LAYER_SCOPE = "web-immersive-layer-only";
const PENDING_LAYER_SCOPE = "web-immersive-layer-pending-only";
const PENDING_LAYER_ROW_IDS = new Set(["rect-pv-thermo-cycle", "md-fast-sample"]);
const isWebLayerScope = requestedScope === WEB_LAYER_SCOPE || requestedScope === PENDING_LAYER_SCOPE;
if (!["full", WEB_LAYER_SCOPE, PENDING_LAYER_SCOPE].includes(requestedScope)) throw new Error("Unsupported --scope: " + requestedScope);
if (!argv["offline-html"] && !isWebLayerScope) throw new Error("Required --offline-html is missing; standalone behavior must not be inferred from web.");
const offlineHtml = argv["offline-html"] ? path.resolve(argv["offline-html"]) : null;
if (offlineHtml && (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile())) throw new Error("Standalone HTML does not exist: " + offlineHtml);
const outDir = path.resolve(argv.out || "artifacts/direct-t02-views");
fs.mkdirSync(outDir, { recursive: true });

const mime = {
  ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
  ".ttf": "font/ttf", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json",
  ".woff": "font/woff", ".woff2": "font/woff2"
};
const report = {
  mission: requestedScope === PENDING_LAYER_SCOPE ? "T02 two previously-HOLD web immersive layer rows, raw drawing-buffer restore audit"
    : requestedScope === WEB_LAYER_SCOPE ? "T02 web immersive view-layer exact-restore qualification" : "T02 view-only native presentation, large-display and compact/DPR2 gap",
  scope: isWebLayerScope
    ? (requestedScope === PENDING_LAYER_SCOPE
      ? "Only the two R157 web-immersive HOLD rows (rect-pv-thermo-cycle, md-fast-sample) at 1920x1080. Uses exact HTMLCanvasElement RGBA readback; reuses the five R157 web PASS rows and all offline evidence. No compact, standalone/offline, POE, presentation, physics replay, build, Actions, or formal ledger write."
      : "Only web 1920x1080 application immersive-view layer toggle/restore; no compact, standalone/offline, POE, presentation, physics replay, build, Actions, or formal ledger write.")
    : "No parameter edits, simulation-time advancement, dynamics reruns, builds, Actions, or formal ledger writes.",
  auditScope: requestedScope,
  sourceBaseSha: SOURCE_BASE_SHA,
  model: MODEL,
  reusedPhysicsEvidence: {
    r111: { run: 48042204011, artifact: 16158233170, note: "Five newly covered safe stock rows passed 5/5 on both hosts with 26 PNG hashes; all seven scoped rows now have dual-host evidence." },
    idealCarnot: { runs: [48019482518, 48020091359], note: "Reuse previous dual-host evidence." },
    crossedCarnot: { run: 48037274320, artifact: 16157327468, note: "Reuse previous 500/450 K validity/recovery evidence; no physical rerun." },
    r157WebImmersive: { run: 48058289193, artifact: 16166398365, note: "Reuse the five exact stable web immersive PASS rows and all 14 offline PASS rows. The pending-only scope reruns only rect-pv-thermo-cycle and md-fast-sample." }
  },
  inputs: {
    standaloneHtml: offlineHtml ? { path: offlineHtml, sha256: hashFile(offlineHtml), bytes: fs.statSync(offlineHtml).size } : { status: "NOT_USED", reason: "Single-scope web immersive layer audit; no standalone/offline mode was opened." },
    webOrigin: argv["web-origin"] || "local apps/web/dist server",
    expectedBuildSha: process.env.PHYSFORGE_BUILD_SHA || null,
    sourceHead: gitHead(),
    sourceScript: (() => { const file = fileURLToPath(import.meta.url); return { path: file, sha256: hashFile(file), bytes: fs.statSync(file).size }; })()
  },
  viewports: {},
  crossViewportState: {},
  limitations: [
    "The web '全屏演说' and standalone '大屏模式' are application presentation modes, not OS-level/browser fullscreen or physical display/projector measurements.",
    "DPR2 is a browser device-scale emulation at the named CSS viewport, not a physical monitor/hardware acceptance.",
    "A compact inspector/readout overlap with the stage remains an explicit HOLD; the script records inspector-open and inspector-closed screenshots and tests recovery/input reachability, but recovery does not waive the no-overlap gate.",
    "This runner provides view-only evidence and does not close model-level A–G or full PhysForge acceptance."
  ],
  completedAt: null
};
let server = null;
let browser = null;
let runError = null;

function gitHead() {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
  catch { return null; }
}
function hashBuffer(buffer) { return createHash("sha256").update(buffer).digest("hex"); }
function hashFile(file) { return hashBuffer(fs.readFileSync(file)); }
function stableJson(value) {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + stableJson(value[key])).join(",") + "}";
  return JSON.stringify(value);
}
function stateFingerprint(value) { return hashBuffer(Buffer.from(stableJson(value))); }
function must(condition, message, details) {
  if (!condition) throw new Error(message + (details === undefined ? "" : ": " + JSON.stringify(details)));
}
function canvasFor(page, offline) { return page.locator(offline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]'); }
async function thermalState(page, offline) {
  const raw = await canvasFor(page, offline).getAttribute("data-thermal-rendered");
  must(Boolean(raw), "model-owned thermal rendered-state readback missing");
  return JSON.parse(raw);
}
async function targetState(page, offline) {
  const raw = await canvasFor(page, offline).getAttribute("data-thermal-direct-targets");
  must(Boolean(raw), "thermal direct-target readback missing");
  return JSON.parse(raw);
}
async function waitForPreset(page, offline, row) {
  const id = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(({ id, params }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const raw = canvas?.getAttribute("data-thermal-rendered");
    if (!raw) return false;
    const s = JSON.parse(raw);
    return Object.entries(params).every(([key, value]) => s[key] === value);
  }, { id, params: row.params }, { timeout: 15000 });
  const s = await thermalState(page, offline);
  for (const [key, value] of Object.entries(row.params)) must(s[key] === value, "stock parameters differ from authored preset", { preset: row.id, key, actual: s[key], expected: value });
  must(s.outerTime === 0, "view audit must begin from the stock initial state", { preset: row.id, t: s.t, outerTime: s.outerTime });
  return s;
}
async function selectPreset(page, offline, row) {
  // The preset select is inside the actual parameter panel on both hosts.
  // Drive it through its real open state, not a nested readout's visibility.
  await setReadoutPanelOpen(page, offline, true);
  if (offline) {
    const select = page.getByTestId("sf-f02-presets");
    must(await select.count() === 1 && await select.isVisible(), "standalone F02 stock selector missing in the open parameter panel");
    await select.selectOption(row.id);
  } else {
    const select = page.getByTestId("preset-select");
    must(await select.count() === 1 && await select.isVisible(), "web stock selector missing in the open parameter panel");
    await select.selectOption(row.id);
  }
  return waitForPreset(page, offline, row);
}
async function openReadoutPanel(page, offline) {
  // f02-readouts is a child of the parameter panel; inspect the actual root.
  await setReadoutPanelOpen(page, offline, true);
  const section = page.getByTestId(offline ? "sf-f02-readouts" : "f02-readouts");
  await section.waitFor({ state: "visible", timeout: 10000 });
  return section;
}
function expectedVisibleValue(s, key) {
  const countKeys = new Set(["gasCount", "particleCount", "collisions"]);
  const smallExp = new Set(["energyRelativeError", "maxPenetration"]);
  const units = { sumWJ: "J", qInJ: "J", qOutJ: "J", sumDuJ: "J", efficiencyPct: "%", carnotEfficiencyPct: "%", minTemperatureK: "K", maxTemperatureK: "K" };
  const value = s[key];
  if (!Number.isFinite(value)) return null;
  const formatted = countKeys.has(key) ? Number(value).toFixed(0) : smallExp.has(key) ? Number(value).toExponential(3) : Number(value).toFixed(5);
  return units[key] ? formatted + " " + units[key] : formatted;
}
async function verifyWrittenReadouts(page, offline, row, s) {
  const section = await openReadoutPanel(page, offline);
  await section.scrollIntoViewIfNeeded();
  const status = (await page.getByTestId(offline ? "sf-f02-status" : "f02-status").innerText()).trim();
  const result = { statusText: status, checks: [], bounds: await boxSummary(section, page) };
  if (row.class === "invalid-cycle") {
    must(status.includes("无有效热机循环") && status.includes("保留输入"), "invalid crossed-reservoir stock must be visibly identified without false efficiency", { preset: row.id, status });
    const invalidEta = page.getByTestId(offline ? "sf-f02-efficiencyPct" : "f02-efficiencyPct");
    must(await invalidEta.count() === 0 || !(await invalidEta.isVisible()), "invalid cycle must not expose a fabricated efficiency value");
    result.checks.push({ field: "cycleValid", status: "PASS", meaning: "invalid cycle is written as invalid; no efficiency claim" });
    return result;
  }
  for (const key of row.readouts) {
    const testId = (offline ? "sf-f02-" : "f02-") + key;
    const loc = page.getByTestId(testId);
    must(await loc.count() === 1 && await loc.isVisible(), "expected visible numeric readout missing", { preset: row.id, testId });
    const text = (await loc.innerText()).trim();
    const expected = expectedVisibleValue(s, key);
    must(expected !== null && text === expected, "visible written readout differs from model-owned state readback", { preset: row.id, key, text, expected, value: s[key] });
    result.checks.push({ key, text, expected, status: "PASS" });
  }
  return result;
}
async function boxSummary(locator, page) {
  const box = await locator.boundingBox();
  if (!box) return null;
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  return { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height), viewport };
}
function round(v) { return Math.round(v * 100) / 100; }
function within(box, width, height, margin = 2) {
  return Boolean(box && box.width > 0 && box.height > 0 && box.x >= -margin && box.y >= -margin && box.x + box.width <= width + margin && box.y + box.height <= height + margin);
}
function intersectionMetrics(a, b) {
  if (!a || !b) return { overlaps: false, areaPx2: 0, rect: null };
  const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
  const width = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x);
  const height = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y);
  return { overlaps: width * height > 1, areaPx2: round(width * height), rect: width > 0 && height > 0 ? { x: round(x), y: round(y), width: round(width), height: round(height) } : null };
}
function overlap(a, b) {
  if (!a || !b) return false;
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)) > 1;
}
async function requiredBounds(page, loc, name) {
  await loc.scrollIntoViewIfNeeded();
  must(await loc.isVisible(), name + " is not visible");
  const box = await loc.boundingBox();
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  must(within(box, viewport.width, viewport.height), name + " is clipped or off-screen", { box, viewport });
  return { name, box: { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) }, viewport };
}
async function screenshot(page, name, reportNode, target = page) {
  const filename = name + ".png";
  const pathName = path.join(outDir, filename);
  const buffer = await target.screenshot({ path: pathName, animations: "disabled" });
  reportNode.screenshot = { path: pathName, sha256: hashBuffer(buffer), bytes: buffer.length };
  return buffer;
}
async function imageHash(locator) {
  return hashBuffer(await locator.screenshot({ animations: "disabled" }));
}
function saveScreenshotBuffer(name, buffer, reportNode) {
  const filename = name + ".png";
  const pathName = path.join(outDir, filename);
  fs.writeFileSync(pathName, buffer);
  reportNode.screenshot = { path: pathName, sha256: hashBuffer(buffer), bytes: buffer.length };
  return buffer;
}
async function waitFrame(page, count = 2) {
  await page.evaluate(async n => { for (let i = 0; i < n; i++) await new Promise(resolve => requestAnimationFrame(() => resolve())); }, count);
}
async function waitLayer(page, offline, layerId, visible) {
  const canvasId = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(({ canvasId, layerId, visible }) => {
    const canvas = document.querySelector('[data-testid="' + canvasId + '"]');
    try {
      const data = JSON.parse(canvas?.getAttribute("data-thermal-direct-targets") || "null");
      return Boolean(data?.layers) && (data.layers.includes(layerId) === visible);
    } catch { return false; }
  }, { canvasId, layerId, visible }, { timeout: 8000 });
}
function rectRecord(box) {
  return box ? { x: box.x, y: box.y, width: box.width, height: box.height } : null;
}
async function webLayerGeometry(page, row) {
  const canvas = page.getByTestId("simulation-canvas");
  const panel = page.getByTestId("right-control-panel");
  const details = page.locator("details").filter({ hasText: "更多参数与图层" });
  const checkbox = page.locator("label").filter({ hasText: row.layerLabel }).locator('input[type="checkbox"]');
  const [canvasBox, panelBox, detailsBox, checkboxBox, viewport, backing, detailsOpen, scroll, scrollAncestors] = await Promise.all([
    canvas.boundingBox(), panel.boundingBox(), details.boundingBox(), checkbox.boundingBox(),
    page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio })),
    canvas.evaluate(el => ({ width: el.width, height: el.height, transform: getComputedStyle(el).transform })),
    details.evaluate(el => el.open),
    page.evaluate(() => ({ x: scrollX, y: scrollY })),
    checkbox.evaluate(el => {
      const ancestors = [];
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const overflowX = style.overflowX, overflowY = style.overflowY;
        const scrollableX = /(auto|scroll)/.test(overflowX) && parent.scrollWidth > parent.clientWidth;
        const scrollableY = /(auto|scroll)/.test(overflowY) && parent.scrollHeight > parent.clientHeight;
        if (scrollableX || scrollableY) ancestors.push({
          tag: parent.tagName, id: parent.id || null, testId: parent.getAttribute("data-testid"),
          overflowX, overflowY, scrollLeft: parent.scrollLeft, scrollTop: parent.scrollTop,
          clientWidth: parent.clientWidth, clientHeight: parent.clientHeight,
          scrollWidth: parent.scrollWidth, scrollHeight: parent.scrollHeight
        });
      }
      return ancestors;
    })
  ]);
  return {
    viewport, scroll, scrollAncestors,
    canvas: { rect: rectRecord(canvasBox), backing },
    panel: rectRecord(panelBox),
    disclosure: { rect: rectRecord(detailsBox), open: detailsOpen },
    layerControl: rectRecord(checkboxBox)
  };
}
async function webLayerPointerHit(page, point, row) {
  return page.evaluate(({ x, y, labelText }) => {
    const element = document.elementFromPoint(x, y);
    const label = element?.closest("label");
    return {
      point: { x, y },
      hit: element ? { tag: element.tagName, id: element.id || null, testId: element.getAttribute("data-testid"), role: element.getAttribute("role") } : null,
      expectedLayerLabel: Boolean(label?.textContent?.includes(labelText)),
      insideCanvas: Boolean(element?.closest('[data-testid="simulation-canvas"]'))
    };
  }, { x: point.x, y: point.y, labelText: row.layerLabel });
}
async function webLayerPointer(page, checkbox, row) {
  const beforeBox = await checkbox.boundingBox();
  const scrollBefore = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  // The actual checkbox may be below the viewport after opening the disclosure.
  // Scroll it into view exactly once, before the baseline; no comparator scrolls.
  await checkbox.scrollIntoViewIfNeeded();
  await waitFrame(page, 2);
  const box = await checkbox.boundingBox();
  must(Boolean(box && box.width > 0 && box.height > 0), "web layer checkbox has no measurable input bounds", { preset: row.id, layer: row.layer });
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  must(within(box, viewport.width, viewport.height), "web layer checkbox remained outside the viewport after the single pre-baseline scroll", { preset: row.id, layer: row.layer, box, viewport });
  const scrollAtBaseline = await page.evaluate(() => ({ x: scrollX, y: scrollY }));
  const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(point.x, point.y);
  await waitFrame(page, 2);
  const hit = await webLayerPointerHit(page, point, row);
  must(hit.expectedLayerLabel && !hit.insideCanvas, "normalized audit pointer did not land on the same non-canvas layer control", { preset: row.id, layer: row.layer, hit });
  return { point, hit, scrolledIntoViewOnceBeforeBaseline: true, originalBounds: rectRecord(beforeBox), visibleBounds: rectRecord(box), scrollBefore, scrollAtBaseline };
}
async function rawCanvasFrame(page) {
  const raw = await canvasFor(page, false).evaluate(async el => {
    if (!(el instanceof HTMLCanvasElement)) throw new Error("Expected an HTMLCanvasElement for raw drawing-buffer audit.");
    const context = el.getContext("2d");
    if (!context) throw new Error("T02 canvas has no readable 2D drawing context.");
    const image = context.getImageData(0, 0, el.width, el.height);
    const digest = await crypto.subtle.digest("SHA-256", image.data);
    const rgbaSha256 = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
    const rawCanvas = document.createElement("canvas");
    rawCanvas.width = el.width;
    rawCanvas.height = el.height;
    const rawContext = rawCanvas.getContext("2d");
    if (!rawContext) throw new Error("Could not make a raw canvas PNG from the captured RGBA frame.");
    rawContext.putImageData(image, 0, 0);
    return { width: el.width, height: el.height, rgbaSha256, pngDataUrl: rawCanvas.toDataURL("image/png") };
  });
  const prefix = "data:image/png;base64,";
  must(typeof raw.pngDataUrl === "string" && raw.pngDataUrl.startsWith(prefix), "raw T02 canvas PNG readback is missing");
  const pngBuffer = Buffer.from(raw.pngDataUrl.slice(prefix.length), "base64");
  return { width: raw.width, height: raw.height, rgbaSha256: raw.rgbaSha256, pngBuffer, pngSha256: hashBuffer(pngBuffer) };
}
async function stableWebLayerFrame(page, row, pointer) {
  let previousStableKey = null;
  let last = null;
  let lastCompositeBuffer = null;
  let lastRawCanvasBuffer = null;
  for (let attempt = 1; attempt <= 12; attempt++) {
    // Keep hover context identical and let any layout/resize-driven canvas repaint settle.
    await page.mouse.move(pointer.point.x, pointer.point.y);
    await waitFrame(page, 2);
    const layout = await webLayerGeometry(page, row);
    const pointerHit = await webLayerPointerHit(page, pointer.point, row);
    const state = await thermalState(page, false);
    const targets = await targetState(page, false);
    const rawCanvas = await rawCanvasFrame(page);
    const compositeBuffer = await canvasFor(page, false).screenshot({ animations: "disabled" });
    const stableKey = {
      layout,
      pointerHit,
      renderedStateSha256: stateFingerprint(state),
      targetsSha256: stateFingerprint(targets),
      layerVisible: Array.isArray(targets.layers) && targets.layers.includes(row.layer),
      pixelSha256: rawCanvas.rgbaSha256,
      rawCanvasWidth: rawCanvas.width,
      rawCanvasHeight: rawCanvas.height
    };
    const sample = {
      ...stableKey,
      rawCanvasPngSha256: rawCanvas.pngSha256,
      compositeScreenshotSha256: hashBuffer(compositeBuffer)
    };
    if (previousStableKey && isDeepStrictEqual(stableKey, previousStableKey)) {
      return { stable: true, sample, compositeBuffer, rawCanvasBuffer: rawCanvas.pngBuffer, matchingSamples: 2, attempts: attempt };
    }
    previousStableKey = stableKey;
    last = sample;
    lastCompositeBuffer = compositeBuffer;
    lastRawCanvasBuffer = rawCanvas.pngBuffer;
  }
  return { stable: false, sample: last, compositeBuffer: lastCompositeBuffer, rawCanvasBuffer: lastRawCanvasBuffer, matchingSamples: 1, attempts: 12,
    reason: "Raw drawing-buffer pixels, viewport/panel geometry, pointer hit target, or app-owned render readback did not match across two settled captures." };
}
async function toggleWebImmersiveLayerProof(page, row, beforeState, namePrefix, checkbox, pointer) {
  const initialTargets = await targetState(page, false);
  must(Array.isArray(initialTargets.layers) && initialTargets.layers.includes(row.layer), "native web layer state is not readable");
  const beforeFrame = await stableWebLayerFrame(page, row, pointer);
  if (!beforeFrame.stable) return {
    status: "HOLD", layerId: row.layer, label: row.layerLabel,
    sampling: { before: beforeFrame.sample, beforeStable: false, attempts: beforeFrame.attempts, reason: beforeFrame.reason },
    limitation: "Baseline was not stable; layer was not toggled and no restore claim is made."
  };
  must(beforeFrame.sample.layerVisible, "authored web layer not visible in stable baseline", { preset: row.id, layer: row.layer });
  must(isDeepStrictEqual(beforeState, await thermalState(page, false)), "stable baseline is not the stock physical state", { preset: row.id });
  const beforeReceipt = {};
  saveScreenshotBuffer(namePrefix + "-" + row.id + "-layer-" + row.layer + "-before-stable", beforeFrame.compositeBuffer, beforeReceipt);
  const beforeRawCanvasReceipt = {};
  saveScreenshotBuffer(namePrefix + "-" + row.id + "-layer-" + row.layer + "-raw-canvas-before", beforeFrame.rawCanvasBuffer, beforeRawCanvasReceipt);

  await checkbox.uncheck();
  await waitLayer(page, false, row.layer, false);
  const hiddenFrame = await stableWebLayerFrame(page, row, pointer);
  const hiddenState = await thermalState(page, false);
  must(isDeepStrictEqual(beforeState, hiddenState), "turning off a view layer changed model physics/readouts", { preset: row.id });
  const hiddenReceipt = {};
  if (hiddenFrame.compositeBuffer) saveScreenshotBuffer(namePrefix + "-" + row.id + "-layer-" + row.layer + "-off-stable", hiddenFrame.compositeBuffer, hiddenReceipt);
  const hiddenRawCanvasReceipt = {};
  if (hiddenFrame.rawCanvasBuffer) saveScreenshotBuffer(namePrefix + "-" + row.id + "-layer-" + row.layer + "-raw-canvas-off", hiddenFrame.rawCanvasBuffer, hiddenRawCanvasReceipt);
  await checkbox.check();
  await waitLayer(page, false, row.layer, true);
  const restoredFrame = await stableWebLayerFrame(page, row, pointer);
  const restoredState = await thermalState(page, false);
  must(isDeepStrictEqual(beforeState, restoredState), "restoring layer changed model physics/readouts", { preset: row.id });
  const restoredReceipt = {};
  if (restoredFrame.compositeBuffer) saveScreenshotBuffer(namePrefix + "-" + row.id + "-layer-" + row.layer + "-restored-stable", restoredFrame.compositeBuffer, restoredReceipt);
  const restoredRawCanvasReceipt = {};
  if (restoredFrame.rawCanvasBuffer) saveScreenshotBuffer(namePrefix + "-" + row.id + "-layer-" + row.layer + "-raw-canvas-restored", restoredFrame.rawCanvasBuffer, restoredRawCanvasReceipt);

  const beforeHash = beforeFrame.sample.pixelSha256;
  const hiddenHash = hiddenFrame.sample?.pixelSha256 ?? null;
  const restoredHash = restoredFrame.sample?.pixelSha256 ?? null;
  const compositeBeforeHash = beforeFrame.sample.compositeScreenshotSha256;
  const compositeHiddenHash = hiddenFrame.sample?.compositeScreenshotSha256 ?? null;
  const compositeRestoredHash = restoredFrame.sample?.compositeScreenshotSha256 ?? null;
  const compositeScreenshotExactRestore = Boolean(compositeRestoredHash && compositeRestoredHash === compositeBeforeHash);
  const layoutUnchanged = Boolean(hiddenFrame.sample && restoredFrame.sample &&
    isDeepStrictEqual(beforeFrame.sample.layout, hiddenFrame.sample.layout) &&
    isDeepStrictEqual(beforeFrame.sample.layout, restoredFrame.sample.layout));
  const pointerTargetUnchanged = Boolean(hiddenFrame.sample && restoredFrame.sample &&
    isDeepStrictEqual(beforeFrame.sample.pointerHit, hiddenFrame.sample.pointerHit) &&
    isDeepStrictEqual(beforeFrame.sample.pointerHit, restoredFrame.sample.pointerHit) &&
    beforeFrame.sample.pointerHit.expectedLayerLabel && !beforeFrame.sample.pointerHit.insideCanvas);
  const stableAll = beforeFrame.stable && hiddenFrame.stable && restoredFrame.stable;
  const layerStatesCorrect = beforeFrame.sample.layerVisible === true &&
    hiddenFrame.sample?.layerVisible === false && restoredFrame.sample?.layerVisible === true;
  const changed = Boolean(hiddenHash && hiddenHash !== beforeHash);
  const exactRestore = Boolean(restoredHash && restoredHash === beforeHash);
  const status = stableAll && layerStatesCorrect && layoutUnchanged && pointerTargetUnchanged && changed && exactRestore ? "PASS" : "HOLD";
  let limitation = null;
  if (!stableAll) limitation = "At least one comparator did not settle to two identical pixel/state/geometry samples.";
  else if (!layerStatesCorrect) limitation = "The stable app-owned layer visibility readback did not match on/off/on.";
  else if (!layoutUnchanged) limitation = "Canvas viewport/backing size, panel/disclosure, or layer-control geometry changed between exact pixel comparators.";
  else if (!pointerTargetUnchanged) limitation = "Pointer target/hover context was not identical across baseline, hidden, and restored captures.";
  else if (!changed) limitation = "Layer toggle produced no stable canvas pixel delta; visual concealment is not established.";
  else if (!exactRestore) limitation = "Stable hidden view changed, but restored canvas pixels are not byte-identical to the stable baseline.";
  return {
    status, layerId: row.layer, label: row.layerLabel,
    captureMethod: "Exact HTMLCanvasElement 2D RGBA buffer SHA-256; composite DOM screenshot retained separately and does not enter the drawing-buffer equality gate.",
    rawCanvasDimensions: { width: beforeFrame.sample.rawCanvasWidth, height: beforeFrame.sample.rawCanvasHeight },
    beforePixelSha256: beforeHash, hiddenPixelSha256: hiddenHash, restoredPixelSha256: restoredHash,
    viewChanged: changed, exactViewRestore: exactRestore,
    compositeScreenshotHashes: { before: compositeBeforeHash, hidden: compositeHiddenHash, restored: compositeRestoredHash },
    compositeScreenshotExactRestore,
    stableSampling: {
      before: { stable: beforeFrame.stable, attempts: beforeFrame.attempts, matchingSamples: beforeFrame.matchingSamples },
      hidden: { stable: hiddenFrame.stable, attempts: hiddenFrame.attempts, matchingSamples: hiddenFrame.matchingSamples },
      restored: { stable: restoredFrame.stable, attempts: restoredFrame.attempts, matchingSamples: restoredFrame.matchingSamples }
    },
    appLayerVisibilityCorrectOnOffOn: layerStatesCorrect,
    viewportPanelAndControlGeometryUnchanged: layoutUnchanged,
    pointerTargetAndHoverContextUnchanged: pointerTargetUnchanged,
    normalizedPointer: pointer.point,
    pointerHit: beforeFrame.sample.pointerHit,
    physicalStateInvariant: true,
    screenshots: [beforeReceipt.screenshot, hiddenReceipt.screenshot, restoredReceipt.screenshot].filter(Boolean),
    rawCanvasScreenshots: [beforeRawCanvasReceipt.screenshot, hiddenRawCanvasReceipt.screenshot, restoredRawCanvasReceipt.screenshot].filter(Boolean),
    compositeScreenshotNote: compositeScreenshotExactRestore ? null : "The composite screenshot includes DOM-composited controls; its pixels are retained diagnostically but do not enter the model drawing-buffer restore gate.",
    limitation
  };
}
async function toggleLayerProof(page, offline, row, beforeState, namePrefix) {
  const details = !offline ? page.locator("details").filter({ hasText: "更多参数与图层" }) : null;
  if (details) {
    must(await details.count() === 1, "web layer disclosure missing");
    if (!(await details.evaluate(element => element.open))) await details.locator("summary").click();
  }
  let checkbox;
  if (offline) checkbox = page.getByTestId("sf-layer-" + row.layer);
  else checkbox = page.locator("label").filter({ hasText: row.layerLabel }).locator('input[type="checkbox"]');
  must(await checkbox.count() === 1 && await checkbox.isVisible(), "app-native T02 layer checkbox missing", { preset: row.id, layer: row.layer });
  const isChecked = await checkbox.isChecked();
  must(isChecked, "authored visible T02 layer was not initially checked", { preset: row.id, layer: row.layer });
  if (!offline && isWebLayerScope) {
    const pointer = await webLayerPointer(page, checkbox, row);
    return toggleWebImmersiveLayerProof(page, row, beforeState, namePrefix, checkbox, pointer);
  }
  const canvas = canvasFor(page, offline);
  const beforeHash = await imageHash(canvas);
  const beforeTargets = await targetState(page, offline);
  must(Array.isArray(beforeTargets.layers) && beforeTargets.layers.includes(row.layer), "native layer state is not readable");
  await checkbox.uncheck();
  await waitLayer(page, offline, row.layer, false);
  await waitFrame(page);
  const hiddenState = await thermalState(page, offline);
  must(isDeepStrictEqual(beforeState, hiddenState), "turning off a view layer changed model physics/readouts", { preset: row.id });
  const hiddenHash = await imageHash(canvas);
  const changed = hiddenHash !== beforeHash;
  const hiddenReceipt = {};
  const hiddenShot = await screenshot(page, namePrefix + "-" + row.id + "-layer-" + row.layer + "-off", hiddenReceipt, canvas);
  await checkbox.check();
  await waitLayer(page, offline, row.layer, true);
  await waitFrame(page);
  const restoredState = await thermalState(page, offline);
  must(isDeepStrictEqual(beforeState, restoredState), "restoring layer changed model physics/readouts", { preset: row.id });
  const restoredHash = await imageHash(canvas);
  const restoredReceipt = {};
  const restoredShot = await screenshot(page, namePrefix + "-" + row.id + "-layer-" + row.layer + "-restored", restoredReceipt, canvas);
  return {
    status: changed && restoredHash === beforeHash ? "PASS" : "HOLD",
    layerId: row.layer,
    label: row.layerLabel,
    hiddenPixelSha256: hiddenHash,
    beforePixelSha256: beforeHash,
    restoredPixelSha256: restoredHash,
    viewChanged: changed,
    exactViewRestore: restoredHash === beforeHash,
    physicalStateInvariant: true,
    screenshots: [hiddenReceipt.screenshot, restoredReceipt.screenshot],
    limitation: changed ? null : "Layer toggle changed app state but no canvas pixel delta was observed at this stock/time; do not claim visual concealment."
  };
}
async function togglePoeProof(page, offline, row, beforeState, namePrefix) {
  const beforeTarget = await targetState(page, offline);
  if (!Object.hasOwn(beforeTarget, "masked")) return { status: "HOLD", reason: "T02 direct-target model does not expose mask state; no assumption made." };
  if (offline) {
    const toggle = page.getByRole("button", { name: "POE 遮罩", exact: false });
    must(await toggle.count() === 1 && await toggle.isVisible(), "standalone native POE toggle missing");
    await toggle.click();
  } else {
    const tools = page.getByTestId("btn-tools-menu");
    if (!(await page.getByTestId("tools-menu").isVisible().catch(() => false))) await tools.click();
    const toggle = page.getByTestId("btn-poe-mask");
    must(await toggle.count() === 1 && await toggle.isVisible(), "web native POE toggle missing");
    await toggle.click();
  }
  const canvasId = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(({ canvasId }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    try { return JSON.parse(el?.getAttribute("data-thermal-direct-targets") || "null")?.masked === true; }
    catch { return false; }
  }, { canvasId }, { timeout: 8000 });
  const maskedState = await thermalState(page, offline);
  must(isDeepStrictEqual(beforeState, maskedState), "POE masking changed physical parameters/observables", { preset: row.id });
  const overlay = offline ? page.getByRole("button", { name: "POE 预测阶段 · 点击揭晓观察", exact: true }) : page.getByTestId("poe-mask-overlay");
  must(await overlay.count() === 1 && await overlay.isVisible(), "native POE prediction overlay is not visible");
  const maskedReceipt = {};
  const maskedBuffer = await screenshot(page, namePrefix + "-" + row.id + "-poe-masked", maskedReceipt, page);
  const maskedHash = hashBuffer(maskedBuffer);
  if (offline) {
    await overlay.click();
  } else {
    const reveal = overlay.getByRole("button", { name: /揭晓观察/ });
    must(await reveal.count() === 1 && await reveal.isVisible(), "web POE reveal control missing");
    await reveal.click();
  }
  await page.waitForFunction(({ canvasId }) => {
    const el = document.querySelector('[data-testid="' + canvasId + '"]');
    try { return JSON.parse(el?.getAttribute("data-thermal-direct-targets") || "null")?.masked === false; }
    catch { return false; }
  }, { canvasId }, { timeout: 8000 });
  const revealedState = await thermalState(page, offline);
  must(isDeepStrictEqual(beforeState, revealedState), "revealing POE changed physical parameters/observables", { preset: row.id });
  const revealedReceipt = {};
  const revealedBuffer = await screenshot(page, namePrefix + "-" + row.id + "-poe-revealed", revealedReceipt, page);
  const revealedHash = hashBuffer(revealedBuffer);
  return { status: "PASS", overlayVisible: true, maskedPageSha256: maskedHash, revealedPageSha256: revealedHash, screenshots: [maskedReceipt.screenshot, revealedReceipt.screenshot], physicalStateInvariant: true, restoredUnmasked: true };
}
async function viewportInfo(page, offline) {
  const canvas = canvasFor(page, offline);
  return await page.evaluate(el => {
    const r = el.getBoundingClientRect();
    return {
      viewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      canvas: { x: r.x, y: r.y, width: r.width, height: r.height, backingWidth: el.width, backingHeight: el.height },
      layout: document.querySelector("[data-layout]")?.getAttribute("data-layout") || null,
      viewportReadback: el.getAttribute("data-thermal-direct-viewport")
    };
  }, await canvas.elementHandle());
}
async function setReadoutPanelOpen(page, offline, shouldOpen) {
  const panel = page.getByTestId(offline ? "sf-parameter-panel" : "right-control-panel");
  const isOpen = await panel.isVisible().catch(() => false);
  if (isOpen !== shouldOpen) {
    if (offline) {
      const toggle = page.getByTestId("sf-toggle-parameters");
      must(await toggle.count() === 1 && await toggle.isVisible(), "standalone parameter-panel toggle missing");
      const expanded = await toggle.getAttribute("aria-expanded");
      if ((expanded === "true") !== shouldOpen) await toggle.click();
    } else if (shouldOpen) {
      // Persistent rail control is available at compact width.
      const toggle = page.getByTestId("rail-btn-parameters");
      must(await toggle.count() === 1 && await toggle.isVisible(), "web parameter rail control missing");
      if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
    } else {
      const close = page.getByTestId("btn-close-parameter-panel");
      must(await close.count() === 1 && await close.isVisible(), "web parameter-panel close control missing");
      await close.click();
    }
  }
  await panel.waitFor({ state: shouldOpen ? "visible" : "hidden", timeout: 10000 });
  const readout = page.getByTestId(offline ? "sf-f02-readouts" : "f02-readouts");
  if (shouldOpen) await readout.waitFor({ state: "visible", timeout: 10000 });
  else await readout.waitFor({ state: "hidden", timeout: 10000 });
  return readout;
}
function scalarGroupFor(row) {
  if (row.class === "md") return { id: "md-ensemble-inputs", fields: ["particleCountN", "brownianPollen"] };
  if (row.params.mode === "cycle-carnot") return { id: "carnot-cycle-scalars", fields: ["compressionRatioV2OverV1", "molesN"] };
  return { id: "rect-cycle-scalars", fields: ["tColdK", "compressionRatioV2OverV1", "rectPressureRatio", "molesN"] };
}
async function auditLocalControls(page, offline, row, state, hostPrefix) {
  const group = scalarGroupFor(row);
  const button = page.getByTestId("direct-scalar-" + group.id);
  const canvas = canvasFor(page, offline);
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  const targets = await targetState(page, offline);
  const expectedHandle = row.params.mode === "kinetic-md-box" ? "md-speed-scale" : row.params.mode === "cycle-carnot" ? "carnot-t-hot" : null;
  let handleAccess = { status: "N/A", reason: "This P–V path intentionally has no draggable output vertex; scalar inputs are the edit path." };
  if (expectedHandle) {
    const handle = targets.handles?.find(item => item.id === expectedHandle);
    const rect = await canvas.boundingBox();
    const point = handle?.screen;
    const reachable = Boolean(point && rect && Number.isFinite(point.x) && Number.isFinite(point.y) &&
      point.x >= 0 && point.y >= 0 && point.x <= rect.width && point.y <= rect.height);
    handleAccess = { status: reachable ? "PASS" : "HOLD", handleId: expectedHandle, screen: point ?? null,
      canvas: rect ? { x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) } : null,
      reason: reachable ? null : "Expected model-local handle is not present in the closed-inspector canvas readback." };
  }
  const evidence = { groupId: group.id, expectedFields: group.fields, handleAccess, buttonPresent: await button.count() === 1, buttonVisible: false, buttonBounds: null, inputs: [], screenshot: null, status: "HOLD" };
  try {
    if (await button.count() !== 1 || !(await button.isVisible())) {
      evidence.reason = "The model-local scalar group is not visible/reachable with the inspector closed.";
      return evidence;
    }
    evidence.buttonVisible = true;
    const box = await button.boundingBox();
    evidence.buttonBounds = box ? { x: round(box.x), y: round(box.y), width: round(box.width), height: round(box.height) } : null;
    if (!box || !within(box, viewport.width, viewport.height)) {
      evidence.reason = "Model-local scalar group button is clipped or outside the viewport.";
      return evidence;
    }
    await button.click();
    await page.waitForFunction(({ testId }) => document.querySelector('[data-testid="' + testId + '"]')?.getAttribute("aria-expanded") === "true",
      { testId: "direct-scalar-" + group.id }, { timeout: 8000 });
    let allReachable = true;
    for (const key of group.fields) {
      const input = page.getByTestId("direct-scalar-value-" + key);
      const count = await input.count();
      const visible = count === 1 && await input.isVisible();
      let value = null;
      let matchesStock = false;
      let bounds = null;
      if (visible) {
        const rawBox = await input.boundingBox();
        bounds = rawBox ? { x: round(rawBox.x), y: round(rawBox.y), width: round(rawBox.width), height: round(rawBox.height) } : null;
        const fieldType = await input.getAttribute("type");
        if (fieldType === "checkbox") {
          value = await input.isChecked();
          matchesStock = value === state[key];
        } else {
          value = await input.inputValue();
          matchesStock = Number(value) === Number(state[key]);
        }
      }
      const inBounds = Boolean(bounds && within(bounds, viewport.width, viewport.height));
      const itemStatus = visible && inBounds && matchesStock ? "PASS" : "HOLD";
      evidence.inputs.push({ key, count, visible, value, expectedStockValue: state[key], matchesStock, bounds, status: itemStatus });
      allReachable &&= itemStatus === "PASS";
    }
    const editorReceipt = {};
    const shot = await screenshot(page, hostPrefix + "-compact-" + row.id + "-local-inputs-open", editorReceipt);
    evidence.screenshot = editorReceipt.screenshot;
    evidence.screenshotBytes = shot.length;
    must(isDeepStrictEqual(state, await thermalState(page, offline)), "opening model-local input editor changed physics/readouts", { preset: row.id });
    // Escape is handled only while focus is inside this editor. The audit
    // reads controls without focusing one; use the real trigger to close it.
    await button.click();
    await page.waitForFunction(({ testId }) => document.querySelector('[data-testid="' + testId + '"]')?.getAttribute("aria-expanded") === "false",
      { testId: "direct-scalar-" + group.id }, { timeout: 8000 });
    evidence.editorCloseAction = "clicked the same object-local group trigger; no field was applied";
    evidence.status = allReachable && handleAccess.status !== "HOLD" ? "PASS" : "HOLD";
    if (evidence.status === "HOLD") evidence.reason = "One or more model-local geometry/scalar controls were not fully reachable in this view.";
    evidence.physicsStateInvariant = isDeepStrictEqual(state, await thermalState(page, offline));
    return evidence;
  } catch (error) {
    evidence.status = "HOLD";
    evidence.reason = error instanceof Error ? error.message : String(error);
    return evidence;
  } finally {
    const expandedButton = page.getByTestId("direct-scalar-" + group.id);
    if (await expandedButton.count() === 1 && await expandedButton.getAttribute("aria-expanded") === "true") await expandedButton.click().catch(() => {});
  }
}
async function assertCompactControls(page, offline, row, state, hostPrefix) {
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  must(viewport.width === 1024 && viewport.height === 768 && viewport.dpr === 2, "compact/DPR2 browser viewport was not actually established", viewport);

  // Record the actual panel root state before applying the non-overlap gate.
  const panel = page.getByTestId(offline ? "sf-parameter-panel" : "right-control-panel");
  const inspectorInitiallyOpen = await panel.isVisible().catch(() => false);
  const readouts = await setReadoutPanelOpen(page, offline, true);
  await readouts.scrollIntoViewIfNeeded();
  const canvas = canvasFor(page, offline);
  const openCanvasBox = await canvas.boundingBox();
  const openReadoutBox = await readouts.boundingBox();
  const openReadoutWithin = Boolean(openReadoutBox && within(openReadoutBox, viewport.width, viewport.height));
  const intersection = intersectionMetrics(openCanvasBox, openReadoutBox);
  const openShot = {};
  await screenshot(page, hostPrefix + "-compact-" + row.id + "-inspector-open", openShot);
  must(openCanvasBox && openCanvasBox.width >= 240 && openCanvasBox.height >= 160 && within(openCanvasBox, viewport.width, viewport.height, 2),
    "compact/DPR2 T02 stage is clipped or unusably small", { canvasBox: openCanvasBox, viewport });
  must(openReadoutWithin, "written readout is not fully in viewport while inspector is open", { readoutBox: openReadoutBox, viewport });
  const openState = await thermalState(page, offline);
  must(isDeepStrictEqual(state, openState), "opening inspector changed model physics/readout state", { preset: row.id });

  // A visible inspector may be a deliberate overlay; measure it, then close it
  // explicitly to distinguish recoverable overlay from a blocked stage/input path.
  await setReadoutPanelOpen(page, offline, false);
  const inspectorCloseConfirmed = !(await panel.isVisible().catch(() => false));
  await waitFrame(page);
  const closedCanvasBox = await canvas.boundingBox();
  const closedState = await thermalState(page, offline);
  const closedShot = {};
  await screenshot(page, hostPrefix + "-compact-" + row.id + "-inspector-closed", closedShot);
  must(isDeepStrictEqual(state, closedState), "closing inspector changed model physics/readout state", { preset: row.id });
  must(closedCanvasBox && closedCanvasBox.width >= 240 && closedCanvasBox.height >= 160 && within(closedCanvasBox, viewport.width, viewport.height, 2),
    "compact/DPR2 stage is unusable after closing inspector", { canvasBox: closedCanvasBox, viewport });
  const localInputs = await auditLocalControls(page, offline, row, state, hostPrefix);

  if (!offline) {
    // The local-input audit deliberately closed the inspector. Reopen it
    // before measuring the preset dropdown, which is a child of that panel.
    await setReadoutPanelOpen(page, offline, true);
    await requiredBounds(page, page.getByTestId("right-control-panel"), "web parameter panel");
    const topMenu = page.getByTestId("btn-tools-menu");
    await requiredBounds(page, topMenu, "web tools menu");
    await requiredBounds(page, page.getByTestId("preset-select"), "web preset selector in open panel");
    await topMenu.click();
    const playInMenu = page.getByTestId("menu-btn-play-pause");
    await requiredBounds(page, playInMenu, "web play/pause control in tools menu");
    await topMenu.click();
  } else {
    await requiredBounds(page, page.getByTestId("sf-toggle-parameters"), "standalone parameter toggle");
    await requiredBounds(page, page.getByTestId("sf-play-pause"), "standalone play/pause control");
    await requiredBounds(page, page.getByRole("button", { name: /复位/ }), "standalone reset control");
  }

  // Leave the stock selector/readouts available for the next isolated preset.
  await setReadoutPanelOpen(page, offline, true);
  const inspectorReopenConfirmed = await panel.isVisible().catch(() => false);
  const finalState = await thermalState(page, offline);
  must(isDeepStrictEqual(state, finalState), "inspector close/reopen changed physics/readouts", { preset: row.id });
  const overlapFound = overlap(openCanvasBox, openReadoutBox);
  const noOverlapGate = overlapFound ? "HOLD_OPEN_INSPECTOR_OVERLAYS_STAGE" : "PASS";
  return {
    status: overlapFound || localInputs.status !== "PASS" ? "HOLD" : "PASS",
    strictNonOverlapGate: noOverlapGate,
    inspectorTransition: { initiallyOpen: inspectorInitiallyOpen, explicitCloseConfirmed: inspectorCloseConfirmed, explicitReopenConfirmed: inspectorReopenConfirmed },
    overlayClassification: overlapFound
      ? "INSPECTOR_OVERLAYS_STAGE_WHILE_OPEN; explicit close recovered a full-stage state. This is not evidence that the overlay is visually harmless; keep compact visual signoff on HOLD pending review."
      : "No canvas/readout overlap observed.",
    inspectorOpen: { readoutInViewport: openReadoutWithin, canvas: openCanvasBox && { x: round(openCanvasBox.x), y: round(openCanvasBox.y), width: round(openCanvasBox.width), height: round(openCanvasBox.height) }, readout: openReadoutBox && { x: round(openReadoutBox.x), y: round(openReadoutBox.y), width: round(openReadoutBox.width), height: round(openReadoutBox.height) }, overlap: intersection, screenshot: openShot.screenshot },
    inspectorClosed: { canvas: closedCanvasBox && { x: round(closedCanvasBox.x), y: round(closedCanvasBox.y), width: round(closedCanvasBox.width), height: round(closedCanvasBox.height) }, screenshot: closedShot.screenshot, physicalStateInvariant: true },
    localInputs,
    nativeControls: offline ? ["sf-toggle-parameters", "sf-play-pause", "reset"] : ["btn-tools-menu", "preset-select", "menu-btn-play-pause"],
    viewport,
    physicalReadbackStable: isDeepStrictEqual(state, finalState)
  };
}

async function assertImmersivePresentation(page, row, beforeState) {
  const entry = page.getByTestId("btn-fullscreen-speech");
  must(await entry.count() === 1 && await entry.isVisible(), "native web presentation entry missing");
  await entry.click();
  const controls = page.getByTestId("fullscreen-controls");
  await controls.waitFor({ state: "visible", timeout: 10000 });
  const title = page.getByTestId("fullscreen-title");
  must(await title.isVisible(), "immersive presentation title missing");
  const exit = page.getByTestId("btn-exit-fullscreen-speech");
  must(await exit.isVisible(), "native presentation exit control missing");
  const pageSize = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  const canvas = page.getByTestId("simulation-canvas");
  const canvasBox = await canvas.boundingBox();
  const titleBox = await title.boundingBox();
  const controlBox = await controls.boundingBox();
  must(canvasBox && canvasBox.width >= pageSize.width * 0.5 && canvasBox.height >= pageSize.height * 0.5 && within(canvasBox, pageSize.width, pageSize.height, 2), "immersive stage does not occupy a usable in-viewport area", { canvasBox, pageSize });
  must(within(titleBox, pageSize.width, pageSize.height) && within(controlBox, pageSize.width, pageSize.height), "presentation title/control strip clipped by viewport", { titleBox, controlBox, pageSize });
  must(!overlap(titleBox, controlBox), "presentation title overlaps the primary control strip", { titleBox, controlBox });
  const formula = page.getByTestId("fullscreen-formula");
  const hasFormula = await formula.count() === 1 && await formula.isVisible();
  let formulaBox = null;
  if (hasFormula) {
    formulaBox = await formula.boundingBox();
    must(within(formulaBox, pageSize.width, pageSize.height), "presentation formula/readout card clipped by viewport", { formulaBox, pageSize });
    must(!overlap(formulaBox, controlBox), "presentation formula overlaps primary play/reset controls", { formulaBox, controlBox });
  }
  const state = await thermalState(page, false);
  must(isDeepStrictEqual(beforeState, state), "entering immersive presentation changed physics/state", { preset: row.id });
  const filename = "web-immersive-" + row.id;
  const presentationScreenshot = {};
  await screenshot(page, filename, presentationScreenshot);
  await page.getByTestId("btn-exit-fullscreen-speech").click();
  await page.getByTestId("btn-fullscreen-speech").waitFor({ state: "visible", timeout: 10000 });
  must(isDeepStrictEqual(beforeState, await thermalState(page, false)), "exiting immersive presentation changed physics/state", { preset: row.id });
  return {
    status: "PASS",
    kind: "in-app immersive presentation, not browser/OS fullscreen",
    pageSize,
    canvas: { x: round(canvasBox.x), y: round(canvasBox.y), width: round(canvasBox.width), height: round(canvasBox.height) },
    title: { x: round(titleBox.x), y: round(titleBox.y), width: round(titleBox.width), height: round(titleBox.height) },
    controls: { x: round(controlBox.x), y: round(controlBox.y), width: round(controlBox.width), height: round(controlBox.height) },
    formula: hasFormula ? { visible: true, box: { x: round(formulaBox.x), y: round(formulaBox.y), width: round(formulaBox.width), height: round(formulaBox.height) } } : { visible: false, status: "N/A on this stock render" },
    screenshot: presentationScreenshot.screenshot,
    physicsInvariantEnteringAndExiting: true
  };
}
async function assertStandaloneLargeDisplay(page, row, beforeState) {
  const shell = page.getByTestId("singlefile-shell");
  must(await shell.count() === 1 && await shell.isVisible(), "standalone shell missing");
  const toggle = page.getByRole("button", { name: "大屏模式", exact: true });
  must(await toggle.count() === 1 && await toggle.isVisible(), "standalone in-app large-display mode button missing");
  const initialClass = await shell.evaluate(node => node.classList.contains("big-screen-mode"));
  const before = await viewportInfo(page, true);
  await toggle.click();
  await page.waitForFunction(expected => {
    const root = document.querySelector('[data-testid="singlefile-shell"]');
    return Boolean(root) && root.classList.contains("big-screen-mode") !== expected;
  }, initialClass, { timeout: 8000 });
  const activeClass = await shell.evaluate(node => node.classList.contains("big-screen-mode"));
  must(activeClass !== initialClass, "clicking standalone large-display button did not toggle its authored big-screen-mode class", { initialClass, activeClass });
  const canvasBox = await canvasFor(page, true).boundingBox();
  const pageSize = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
  must(canvasBox && canvasBox.width >= pageSize.width * 0.5 && canvasBox.height >= pageSize.height * 0.35 && within(canvasBox, pageSize.width, pageSize.height, 2), "standalone large-display canvas is clipped/unusable", { canvasBox, pageSize });
  const afterState = await thermalState(page, true);
  must(isDeepStrictEqual(beforeState, afterState), "standalone large-display mode changed physical state", { preset: row.id });
  const toggleBox = await requiredBounds(page, toggle, "standalone large-display mode toggle");
  const playBox = await requiredBounds(page, page.getByTestId("sf-play-pause"), "standalone play/pause control in large-display mode");
  const resetBox = await requiredBounds(page, page.getByRole("button", { name: /复位/ }), "standalone reset control in large-display mode");
  const readout = page.getByTestId("sf-f02-readouts");
  must(await readout.count() === 1 && await readout.isVisible(), "standalone written readouts disappeared in large-display mode");
  await readout.scrollIntoViewIfNeeded();
  const readoutBox = await requiredBounds(page, readout, "standalone written readouts in large-display mode");
  const after = await viewportInfo(page, true);
  const large = {};
  await screenshot(page, "offline-large-display-" + row.id, large);
  // The actual authored button keeps the same label in both states. Restore
  // through the same control and verify the shell class returns to baseline.
  await toggle.click();
  await page.waitForFunction(expected => {
    const root = document.querySelector('[data-testid="singlefile-shell"]');
    return Boolean(root) && root.classList.contains("big-screen-mode") === expected;
  }, initialClass, { timeout: 8000 });
  must(await shell.evaluate(node => node.classList.contains("big-screen-mode")) === initialClass, "standalone large-display class did not restore to its original state");
  must(isDeepStrictEqual(beforeState, await thermalState(page, true)), "leaving standalone large-display mode changed physical state", { preset: row.id });
  return {
    status: "PASS",
    kind: "standalone app big-screen text mode (big-screen-mode class), not browser/OS fullscreen or physical display",
    initialClass,
    activeClass,
    before,
    after,
    pageSize,
    canvas: { x: round(canvasBox.x), y: round(canvasBox.y), width: round(canvasBox.width), height: round(canvasBox.height) },
    controlsInBounds: [toggleBox, playBox, resetBox, readoutBox],
    screenshot: large.screenshot,
    physicalInvariantEnteringAndExiting: true,
    viewModeRestored: true
  };
}
async function openContext(browserInstance, kind, width, height, dpr, offlineUrl, webOrigin) {
  const offline = kind === "offline";
  const context = await browserInstance.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = { console: [], page: [], failedResponses: [], blockedExternalRequests: [] };
  page.on("console", message => { if (message.type() === "error") errors.console.push(message.text()); });
  page.on("pageerror", error => errors.page.push(error.message));
  page.on("response", response => { if (response.status() >= 400) errors.failedResponses.push(response.status() + " " + response.url()); });
  await context.route("**/*", route => {
    let url;
    try { url = new URL(route.request().url()); } catch { return route.continue(); }
    if (/^https?:$/.test(url.protocol) && (!webOrigin || url.origin !== webOrigin.origin)) {
      errors.blockedExternalRequests.push(url.href);
      return route.abort();
    }
    return route.continue();
  });
  if (offline) await context.setOffline(true);
  const url = offline ? offlineUrl : (() => { const u = new URL(webOrigin.href); u.searchParams.set("model", MODEL); u.searchParams.set("audit", "direct-t02-views"); return u.href; })();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  const canvasId = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(id => Boolean(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-rendered")), canvasId, { timeout: 30000 });
  if (!offline) await page.waitForFunction(({ shellTestId, modelId }) => document.querySelector('[data-testid="' + shellTestId + '"]')?.getAttribute("data-model-id") === modelId, { shellTestId: "app-shell", modelId: MODEL }, { timeout: 30000 });
  return { context, page, errors, url };
}
async function reloadViewContext(page, url, offline) {
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  const canvasId = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(({ canvasId }) => Boolean(document.querySelector('[data-testid="' + canvasId + '"]')?.getAttribute("data-thermal-rendered")),
    { canvasId }, { timeout: 30000 });
  if (!offline) await page.waitForFunction(({ shellTestId, modelId }) =>
    document.querySelector('[data-testid="' + shellTestId + '"]')?.getAttribute("data-model-id") === modelId,
    { shellTestId: "app-shell", modelId: MODEL }, { timeout: 30000 });
}
async function runViewport(browserInstance, host, width, height, dpr, webOrigin, offlineUrl, mode) {
  const offline = host === "offline";
  const opened = await openContext(browserInstance, host, width, height, dpr, offlineUrl, webOrigin);
  const { context, page, errors, url } = opened;
  const result = { host, mode, url, viewport: { width, height, dpr }, scenarios: {}, errors, contextRecoveries: [] };
  try {
    const activePresets = requestedScope === PENDING_LAYER_SCOPE
      ? PRESETS.filter(row => PENDING_LAYER_ROW_IDS.has(row.id))
      : PRESETS;
    for (const row of activePresets) {
      const rowResult = { preset: row.id, viewOnly: true, status: "FAIL", stockState: null, readouts: {}, layer: null, poe: null, presentation: null };
      try {
        const s = await selectPreset(page, offline, row);
        rowResult.stockState = {
          params: Object.fromEntries(Object.keys(row.params).map(key => [key, s[key]])),
          t: s.t, outerTime: s.outerTime, renderedPhysicsSha256: stateFingerprint(s)
        };
        rowResult.viewport = await viewportInfo(page, offline);
        if (isWebLayerScope) {
          rowResult.layer = await toggleLayerProof(page, false, row, s, "web-immersive-stable");
          rowResult.viewport = await viewportInfo(page, false);
          must(isDeepStrictEqual(s, await thermalState(page, false)), "single-scope layer audit changed physics/state", { preset: row.id });
          rowResult.physicalStateInvariant = true;
          rowResult.status = rowResult.layer.status;
        } else {
          rowResult.readouts = await verifyWrittenReadouts(page, offline, row, s);
        if (mode === "compact") {
          rowResult.compactControls = await assertCompactControls(page, offline, row, s, host);
          await screenshot(page, host + "-compact-dpr2-" + row.id, rowResult);
        } else if (offline) {
          rowResult.layer = await toggleLayerProof(page, true, row, s, "offline-large");
          rowResult.poe = await togglePoeProof(page, true, row, s, "offline-large");
          rowResult.largeDisplay = await assertStandaloneLargeDisplay(page, row, s);
        } else {
          rowResult.layer = await toggleLayerProof(page, false, row, s, "web-large");
          rowResult.poe = await togglePoeProof(page, false, row, s, "web-large");
          if (await page.getByTestId("tools-menu").isVisible().catch(() => false)) await page.getByTestId("btn-tools-menu").click();
          rowResult.presentation = await assertImmersivePresentation(page, row, s);
        }
        must(isDeepStrictEqual(s, await thermalState(page, offline)), "view-only scenario ended with changed physical state", { host, mode, preset: row.id });
        rowResult.physicalStateInvariant = true;
        const substatuses = [rowResult.compactControls?.status, rowResult.layer?.status, rowResult.poe?.status, rowResult.presentation?.status, rowResult.largeDisplay?.status];
        rowResult.status = substatuses.includes("HOLD") ? "HOLD" : "PASS";
        }
      } catch (error) {
        rowResult.status = "FAIL";
        rowResult.failure = error instanceof Error ? error.stack || error.message : String(error);
        try {
          await reloadViewContext(page, url, offline);
          result.contextRecoveries.push({ afterPreset: row.id, status: "PASS", action: "reloaded same pinned app/file URL; no model inputs or time advanced" });
        } catch (recoveryError) {
          result.contextRecoveries.push({ afterPreset: row.id, status: "FAIL", action: "reload failed", failure: recoveryError instanceof Error ? recoveryError.stack || recoveryError.message : String(recoveryError) });
        }
      }
      result.scenarios[row.id] = rowResult;
    }
    const errorsPresent = errors.console.length || errors.page.length || errors.failedResponses.length || errors.blockedExternalRequests.length;
    const rowStatuses = Object.values(result.scenarios).map(scenario => scenario.status);
    result.status = errorsPresent || rowStatuses.includes("FAIL") ? "FAIL" : rowStatuses.includes("HOLD") ? "HOLD" : "PASS";
    if (errorsPresent) result.failure = "Browser errors or unexpected external requests recorded; all individual rows were still attempted where context recovery allowed.";
  } finally {
    await context.close();
  }
  return result;
}

function startDistServer() {
  const dist = path.resolve("apps/web/dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) throw new Error("No apps/web/dist/index.html; supply --web-origin from the approved public build. This script never builds or starts Actions.");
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
      const extension = path.extname(file).toLowerCase();
      response.writeHead(200, { "Content-Type": mime[extension] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
      fs.createReadStream(file).pipe(response);
    });
    webServer.once("error", reject);
    webServer.listen(DEFAULT_WEB_PORT, "127.0.0.1", () => resolve({ server: webServer, origin: "http://127.0.0.1:" + DEFAULT_WEB_PORT }));
  });
}

try {
  if (!argv["web-origin"]) {
    server = await startDistServer();
    argv["web-origin"] = server.origin;
  }
  const webOrigin = new URL(argv["web-origin"]);
  if (!/^https?:$/.test(webOrigin.protocol)) throw new Error("--web-origin must use HTTP(S).");
  const offlineUrl = offlineHtml ? pathToFileURL(offlineHtml).href : null;
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const candidates = [executable ? { executablePath: executable } : null, { channel: "chrome" }, { channel: "msedge" }, {}].filter(Boolean);
  let launchFailure;
  for (const candidate of candidates) {
    try { browser = await chromium.launch({ ...candidate, headless: true }); break; }
    catch (error) { launchFailure = error; }
  }
  if (!browser) throw new Error("Could not start Chromium/Chrome/Edge: " + String(launchFailure));
  const jobs = [
    ["web", 1024, 768, 2, "compact"],
    ["web", 1920, 1080, 1, "immersive"],
    ["offline", 1024, 768, 2, "compact"],
    ["offline", 1920, 1080, 2, "large-display"]
  ];
  const selectedJobs = isWebLayerScope
    ? jobs.filter(([host, , , , mode]) => host === "web" && mode === "immersive")
    : jobs;
  for (const [host, width, height, dpr, mode] of selectedJobs) {
    const key = host + "-" + mode;
    try {
      report.viewports[key] = await runViewport(browser, host, width, height, dpr, webOrigin, offlineUrl, mode);
    } catch (error) {
      const failure = error instanceof Error ? error.stack || error.message : String(error);
      report.viewports[key] = {
        host, mode, url: host === "offline" ? offlineUrl : webOrigin.href,
        viewport: { width, height, dpr }, status: "FAIL",
        failure: "View context failed before or during startup; every stock row is explicitly blocked, not silently skipped.",
        contextFailure: failure,
        scenarios: Object.fromEntries(PRESETS.map(row => [row.id, { preset: row.id, status: "BLOCKED_CONTEXT_SETUP", reason: failure }])),
        errors: {}
      };
    }
  }
  for (const row of PRESETS) {
    if (isWebLayerScope) {
      report.crossViewportState[row.id] = { status: "N/A", note: requestedScope === PENDING_LAYER_SCOPE
        ? "Pending-only web immersive scope deliberately reuses R157 PASS rows and does not rerun or compare compact/offline viewports."
        : "Single web-immersive layer scope deliberately does not rerun or compare compact/offline viewports." };
      continue;
    }
    const entries = Object.entries(report.viewports).map(([key, result]) => [key, result.scenarios?.[row.id]?.stockState]);
    const present = entries.filter(([, state]) => state);
    const mismatches = [];
    for (let i = 1; i < present.length; i++) if (!isDeepStrictEqual(present[0][1], present[i][1])) mismatches.push({ first: present[0][0], other: present[i][0] });
    report.crossViewportState[row.id] = { status: mismatches.length === 0 && present.length === 4 ? "PASS" : "HOLD", viewportCount: present.length, comparisons: present.length > 1 ? present.length - 1 : 0, compared: "full canonical model-owned rendered-state SHA-256 plus authored stock parameters/time", mismatches };
  }
  const allViewportStatuses = Object.values(report.viewports).map(view => view.status);
  const allRowStatuses = Object.values(report.viewports).flatMap(view => Object.values(view.scenarios || {}).map(scenario => scenario.status));
  const hasFailure = allViewportStatuses.includes("FAIL") || allRowStatuses.includes("FAIL") || allRowStatuses.some(status => String(status).startsWith("BLOCKED_"));
  const hasHold = allViewportStatuses.includes("HOLD") || allRowStatuses.includes("HOLD") || Object.values(report.crossViewportState).some(entry => entry.status === "HOLD");
  if (hasFailure) {
    report.status = "FAIL";
    report.failure = "One or more isolated stock/view scopes failed or were blocked; see the per-view and per-preset records. Other contexts were still attempted.";
    runError = new Error(report.failure);
  } else if (hasHold) {
    report.status = "HOLD";
    report.failure = "At least one view-quality gate remains on HOLD; all isolated contexts and stock rows were attempted where launch allowed.";
    runError = new Error(report.failure);
  } else {
    report.status = "SCOPED_PASS";
  }
} catch (error) {
  runError = error;
  report.status = "FAIL";
  report.failure = error instanceof Error ? error.stack || error.message : String(error);
} finally {
  report.completedAt = new Date().toISOString();
  const reportPath = path.join(outDir, "direct-t02-views-audit.json");
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  report.receipt = { path: reportPath, sha256: hashFile(reportPath), bytes: fs.statSync(reportPath).size };
  console.log(JSON.stringify(report, null, 2));
  if (browser) await browser.close();
  if (server?.server) await new Promise(resolve => server.server.close(resolve));
}
if (runError) process.exitCode = 1;
