#!/usr/bin/env node
/**
 * Narrow R437 T02 MD runtime lock/recovery audit.
 *
 * Scope: one safe authored classroom stock (md-400-pollen), one 1440x900 Chromium
 * view on the current Web host and the matching true file-origin export:
 *   1. verify the initial stock, active native MD speed handle and local scalar entry;
 *   2. advance exactly one real UI step and verify the model's initial-only controls
 *      disappear at t>0 while the physical sample remains valid;
 *   3. click the former handle pixel as a trusted mouse event and prove no parameter,
 *      time or MD readback changes;
 *   4. use the actual reset control and prove t=0 plus native controls return.
 *
 * It does not replay R111 scalar/speed-edit physics, R148 viewport checks, R360 camera,
 * or R384 Carnot work. It does not build, call GitHub Actions, or modify formal ledgers.
 * Requires an approved public build and matching standalone export:
 *   node scripts/audit-dot-direct-t02-md-time-lock.mjs \
 *     --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
 *     --web-origin=http://127.0.0.1:4173 [--out=artifacts/direct-t02-md-time-lock]
 * If web-origin is omitted, serves the caller's existing apps/web/dist.
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const MODEL = "thermo-cycles-kinetic-md";
const BASE_SHA = "4ce172cfb16bc8069defee55ed8a013000e31955";
const PRESET = {
  id: "md-400-pollen",
  params: {
    mode: "kinetic-md-box",
    particleCountN: 400,
    brownianPollen: true,
    seed: 20261122,
    mdSpeedScale: 1
  }
};
const DEFAULT_WEB_PORT = 4173;
const args = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith("--")).map(x => {
  const key = x.slice(2).split("=", 1)[0];
  return [key, x.includes("=") ? x.slice(x.indexOf("=") + 1) : "true"];
}));
if (args.help === "true") {
  console.log("Required: --offline-html=/path/to/thermo-cycles-kinetic-md.html. Optional: --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t02-md-time-lock");
  process.exit(0);
}
if (!args["offline-html"]) throw new Error("Required --offline-html is missing; true file-origin runtime evidence must not be inferred from Web.");
const offlineHtml = path.resolve(args["offline-html"]);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error("Standalone HTML does not exist: " + offlineHtml);
const OUT_DIR = path.resolve(args.out || "artifacts/direct-t02-md-time-lock");
fs.mkdirSync(OUT_DIR, { recursive: true });
const mime = {
  ".css": "text/css; charset=utf-8", ".html": "text/html; charset=utf-8", ".ico": "image/x-icon",
  ".js": "application/javascript; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml",
  ".ttf": "font/ttf", ".wasm": "application/wasm", ".webmanifest": "application/manifest+json",
  ".woff": "font/woff", ".woff2": "font/woff2"
};
const PRODUCT_PINS = {
  "simulations/thermo-cycles-kinetic-md/plugin.ts": "5764fe664dabf104a7e9e2d504113b683d4699ca",
  "simulations/thermo-cycles-kinetic-md/engine.ts": "68edea7db30692a3ba3a703141043ddb2ce42839",
  "simulations/thermo-cycles-kinetic-md/presets.ts": "26f5992a91e2abe583b332399dad478ff8905d57",
  "apps/web/src/App.tsx": "474fb402dd40d8d87cb23c1f59dbfb0173e62480",
  "apps/web/src/components/SimulationStage.tsx": "5c394eba7c545072546f1e785e127a362c3ceee6",
  "apps/web/src/components/DirectScalarControls.tsx": "ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8",
  "apps/singlefile-exporter/src/SingleFileApp.tsx": "aa86241dcc7a2c46fa2d3a5ee7c6dfc217e6bb81"
};
const report = {
  mission: "T02 one-step initial-only MD direct-input lock and recovery",
  scope: "One safe authored stock md-400-pollen, Web + disconnected file, 1440x900 Chromium. Does not close all seven T02 stocks or model-level A-G acceptance.",
  baselineCommit: BASE_SHA,
  model: MODEL,
  preset: PRESET,
  evidenceReusedWithoutReplay: [
    "R111 run 48042204011 / artifact 16158233170: five stock rows including MD scalar/speed editing and reset, cross-host; no post-t>0 lock scenario in report.",
    "R148 run 48052641134 / artifact 16164496108: all seven stocks compact/large offline view evidence.",
    "R360 run 48139863384 file and 48140426337 Web: camera gestures/reset; not repeated.",
    "R384 run 48146617542 Web and 48147169312 file: Carnot native/physics closure; not repeated."
  ],
  productPins: PRODUCT_PINS,
  sourceHead: null,
  sourcePinsVerified: false,
  buildIdentity: { suppliedBuildSha: process.env.PHYSFORGE_BUILD_SHA || null, exactBuildToSource: "UNVERIFIED unless the runner supplies PHYSFORGE_BUILD_SHA equal to its exact source HEAD" },
  offlineHtml: { path: offlineHtml, bytes: fs.statSync(offlineHtml).size, sha256: null },
  environments: {},
  completedAt: null
};
let server = null;
let browser = null;
let runError = null;

function must(ok, message, details) {
  if (!ok) throw new Error(message + (details === undefined ? "" : ": " + JSON.stringify(details)));
}
function hashFile(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}
function near(a, b, tol = 1e-8) {
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}
function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}
function verifySourcePins() {
  const head = git(["rev-parse", "HEAD"]);
  must(/^[a-f0-9]{40}$/.test(head), "could not identify exact source HEAD", head);
  must(git(["merge-base", "--is-ancestor", BASE_SHA, "HEAD"]) === "", "source HEAD is not descended from the assigned R437 baseline");
  const actual = {};
  for (const [file, expected] of Object.entries(PRODUCT_PINS)) {
    const got = git(["rev-parse", "HEAD:" + file]);
    actual[file] = got;
    must(got === expected, "T02 product/host source pin changed; this candidate needs review before running", { file, expected, actual: got });
  }
  report.sourceHead = head;
  report.sourcePinsVerified = true;
  report.productPins = Object.fromEntries(Object.entries(actual).map(([file, sha]) => [file, { sha, matchesR437: sha === PRODUCT_PINS[file] }]));
  if (process.env.PHYSFORGE_BUILD_SHA) {
    must(process.env.PHYSFORGE_BUILD_SHA === head, "supplied Web build SHA does not equal audited source HEAD", { build: process.env.PHYSFORGE_BUILD_SHA, head });
    report.buildIdentity.exactBuildToSource = "VERIFIED by runner-supplied PHYSFORGE_BUILD_SHA";
  }
}
function canvasFor(page, offline) {
  return page.locator(offline ? '[data-testid="sf-canvas"]' : '[data-testid="simulation-canvas"]');
}
async function rendered(page, offline) {
  const raw = await canvasFor(page, offline).getAttribute("data-thermal-rendered");
  must(Boolean(raw), "model-owned data-thermal-rendered missing");
  return JSON.parse(raw);
}
async function targets(page, offline) {
  const raw = await canvasFor(page, offline).getAttribute("data-thermal-direct-targets");
  must(Boolean(raw), "native thermal direct-target readback missing");
  return JSON.parse(raw);
}
async function waitForMdTime(page, offline, predicate, description) {
  const testId = offline ? "sf-canvas" : "simulation-canvas";
  await page.waitForFunction(({ testId, predicate }) => {
    const canvas = document.querySelector('[data-testid="' + testId + '"]');
    const state = JSON.parse(canvas?.getAttribute("data-thermal-rendered") || "null");
    const controls = JSON.parse(canvas?.getAttribute("data-thermal-direct-targets") || "null");
    if (!state || !controls) return false;
    if (predicate === "initial") return state.mode === "kinetic-md-box" && state.t === 0 && state.outerTime === 0 && controls.time === 0;
    return state.mode === "kinetic-md-box" && state.t > 0 && state.outerTime > 0 && controls.time > 0;
  }, { testId, predicate }, { timeout: 15000 });
  const state = await rendered(page, offline);
  const d = await targets(page, offline);
  must(description === "initial" ? state.t === 0 && state.outerTime === 0 : state.t > 0 && state.outerTime > 0,
    "rendered model did not reach requested " + description, { t: state.t, outerTime: state.outerTime });
  must(near(state.t, d.time, 1e-10), "rendered state time and native direct-target time disagree", { stateT: state.t, targetTime: d.time });
  return { state, targets: d };
}
async function chooseStock(page, offline) {
  if (offline) {
    const toggle = page.getByTestId("sf-toggle-parameters");
    if (await toggle.count() && await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
    const row = page.locator('[data-testid="sf-preset-list"] [data-preset-id="' + PRESET.id + '"]');
    const select = page.locator('[data-testid="sf-f02-presets"]');
    if (await row.count() && await row.isVisible()) await row.click();
    else if (await select.count() && await select.isVisible()) await select.selectOption(PRESET.id);
    else throw new Error("Cannot reach the standalone F02 stock selector through the visible parameter panel.");
  } else {
    const select = page.getByTestId("preset-select");
    must(await select.count() === 1 && await select.isVisible(), "Web authored preset selector unavailable");
    await select.selectOption(PRESET.id);
  }
  const { state } = await waitForMdTime(page, offline, "initial", "initial");
  for (const [key, value] of Object.entries(PRESET.params)) {
    must(state[key] === value, "selected stock parameter mismatch for " + key, { actual: state[key], expected: value });
  }
  return state;
}
function checkMdPhysics(s, context) {
  must(s.mode === "kinetic-md-box" && s.t > 0 && s.outerTime > 0, "MD kinetic readback must be post-step", { mode: s.mode, t: s.t, outerTime: s.outerTime, context });
  for (const [key, value] of Object.entries(PRESET.params)) must(s[key] === value, "initial-only edit changed active stock parameter " + key, { actual: s[key], expected: value, context });
  must(Array.isArray(s.gasSpeeds) && s.gasSpeeds.length === 400, "gas speed sample count must exclude the pollen tracer and equal N=400", { count: s.gasSpeeds?.length, context });
  must(s.gasCount === 400 && s.pollenCount === 1 && s.particleCount === 401, "gas/tracer topology does not match the authored stock", { gasCount: s.gasCount, pollenCount: s.pollenCount, particleCount: s.particleCount, context });
  must(Number.isFinite(s.boxSize) && s.boxSize > 0 && Number.isFinite(s.kineticEnergy) && s.kineticEnergy > 0, "invalid MD box/energy", { boxSize: s.boxSize, kineticEnergy: s.kineticEnergy, context });
  const independentGasKE = 0.5 * s.gasSpeeds.reduce((sum, v) => {
    must(Number.isFinite(v) && v >= 0, "non-finite or negative rendered gas speed", { v, context });
    return sum + v * v;
  }, 0);
  must(near(independentGasKE, s.kineticEnergy, 1e-8), "rendered kinetic energy differs from independent gas-particle speed sum", { independentGasKE, kineticEnergy: s.kineticEnergy, context });
  must(Number.isFinite(s.initialKineticEnergy) && s.initialKineticEnergy > 0 && near(s.kineticEnergy, s.initialKineticEnergy, 1e-6),
    "elastic hard-disk MD energy differs from its initial value beyond tolerance", { kineticEnergy: s.kineticEnergy, initialKineticEnergy: s.initialKineticEnergy, context });
  must(Number.isFinite(s.wallGap) && s.wallGap >= -1e-10 && Number.isFinite(s.maxPenetration) && s.maxPenetration <= 1e-8,
    "post-step hard-disk state violates box/nonpenetration bounds", { wallGap: s.wallGap, maxPenetration: s.maxPenetration, context });
  if (s.t > 0) {
    must(Number.isFinite(s.wallImpulseTotal) && Number.isFinite(s.wallPressure), "wall impulse/pressure is not finite", { wallImpulseTotal: s.wallImpulseTotal, wallPressure: s.wallPressure, context });
    must(near(s.wallPressure * 4 * s.boxSize * s.t, s.wallImpulseTotal, 1e-7), "time-averaged wall pressure does not match accumulated impulse / (4 L t)", { wallPressure: s.wallPressure, impulse: s.wallImpulseTotal, boxSize: s.boxSize, t: s.t, context });
  }
  return {
    preset: PRESET.id,
    params: Object.fromEntries(Object.keys(PRESET.params).map(k => [k, s[k]])),
    t: s.t,
    gasCount: s.gasCount,
    pollenCount: s.pollenCount,
    independentGasKineticEnergy: independentGasKE,
    kineticEnergy: s.kineticEnergy,
    energyRelativeError: Math.abs(s.kineticEnergy - s.initialKineticEnergy) / s.initialKineticEnergy,
    collisions: s.collisions,
    maxPenetration: s.maxPenetration,
    wallGap: s.wallGap,
    wallPressure: s.wallPressure,
    pressureImpulseIdentity: s.wallPressure * 4 * s.boxSize * s.t
  };
}
function stableState(s) {
  const keys = ["mode", "particleCountN", "brownianPollen", "seed", "mdSpeedScale", "t", "outerTime", "gasCount", "particleCount", "pollenCount", "kineticEnergy", "initialKineticEnergy", "wallImpulseTotal", "wallPressure", "rmsSpeed", "temperatureProxy", "collisions", "maxPenetration", "substepsLast", "gasSpeeds"];
  return Object.fromEntries(keys.map(k => [k, s[k]]));
}
async function shot(page, name, record) {
  const file = path.join(OUT_DIR, name + ".png");
  await page.screenshot({ path: file, fullPage: true });
  record.screenshots ??= [];
  record.screenshots.push({ stage: name, path: file, bytes: fs.statSync(file).size, sha256: hashFile(file) });
}
async function runHost(browserInstance, kind, url, allowedOrigin) {
  const offline = kind === "offline";
  const context = await browserInstance.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block" });
  const page = await context.newPage();
  const errors = { console: [], page: [], failedResponses: [], blockedExternalRequests: [] };
  page.on("console", m => { if (m.type() === "error") errors.console.push(m.text()); });
  page.on("pageerror", e => errors.page.push(e.message));
  page.on("response", r => { if (r.status() >= 400) errors.failedResponses.push(r.status() + " " + r.url()); });
  await context.route("**/*", route => {
    const u = new URL(route.request().url());
    if (/^https?:$/.test(u.protocol) && (!allowedOrigin || u.origin !== allowedOrigin)) {
      errors.blockedExternalRequests.push(u.href);
      return route.abort();
    }
    return route.continue();
  });
  if (offline) await context.setOffline(true);
  const record = { host: kind, url, viewport: { width: 1440, height: 900, deviceScaleFactor: 1 }, status: "PENDING", errors, stages: {} };
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    const canvasId = offline ? "sf-canvas" : "simulation-canvas";
    await page.waitForFunction(id => Boolean(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-rendered")), canvasId, { timeout: 30000 });
    const actualModel = offline
      ? await page.getByTestId("singlefile-shell").getAttribute("data-model-id")
      : await page.getByTestId("app-shell").getAttribute("data-model-id");
    must(actualModel === MODEL, "wrong runtime model", { actualModel, expected: MODEL });
    const stock = await chooseStock(page, offline);
    const c = canvasFor(page, offline);
    const box = await c.boundingBox();
    must(box && box.width > 0 && box.height > 0, "canvas has no measurable browser box");
    const d0 = await targets(page, offline);
    const handle = d0.handles?.find(h => h.id === "md-speed-scale");
    must(handle && d0.time === 0 && d0.playing === false && d0.scrub === null && d0.masked === false && d0.layers.includes("mainView"),
      "initial MD speed handle is not active on the visible main layer", d0);
    const group = page.getByTestId("direct-scalar-md-ensemble-inputs");
    must(await group.count() === 1 && await group.isVisible(), "initial object-local MD input group is not visible");
    await shot(page, kind + "-md-time-lock-initial", record.stages);
    await group.click();
    const countInput = page.getByTestId("direct-scalar-value-particleCountN");
    const pollenInput = page.getByTestId("direct-scalar-value-brownianPollen");
    await countInput.waitFor({ state: "visible", timeout: 5000 });
    must(await countInput.inputValue() === "400" && await pollenInput.isChecked(), "initial local editor does not reflect selected native stock", { N: await countInput.inputValue(), pollen: await pollenInput.isChecked() });
    await countInput.press("Escape");
    must(await page.getByTestId("direct-scalar-value-particleCountN").count() === 0, "initial local editor failed to close before time advance");
    const step = offline ? page.getByRole("button", { name: "单步", exact: true }) : page.getByTestId("btn-step");
    must(await step.count() === 1 && !await step.isDisabled(), "real one-step transport control is unavailable");
    await step.click();
    const stepped = await waitForMdTime(page, offline, "positive", "post-step");
    const afterStepPhysical = checkMdPhysics(stepped.state, kind + " after one step");
    must(stepped.targets.playing === false && stepped.targets.scrub === null && stepped.targets.masked === false &&
      stepped.targets.layers.includes("mainView") && !stepped.targets.handles.some(h => h.id === "md-speed-scale"),
      "post-step speed handle remained active or layer/state guards disagree", stepped.targets);
    must(await group.count() === 1 && !await group.isVisible(), "model-local scalar group remained visible when the physical state was no longer initial");
    must(await page.getByTestId("direct-scalar-value-particleCountN").count() === 0, "editable MD scalar input remains exposed after a physical step");
    await shot(page, kind + "-md-time-lock-stepped", record.stages);

    const stale = { x: box.x + handle.screen.x, y: box.y + handle.screen.y };
    must(stale.x >= box.x && stale.x <= box.x + box.width && stale.y >= box.y && stale.y <= box.y + box.height,
      "former native handle point falls outside the rendered stage", { stale, box, handle });
    const hit = await page.evaluate(({ x, y, id }) => document.elementFromPoint(x, y)?.getAttribute("data-testid") === id,
      { x: stale.x, y: stale.y, id: offline ? "sf-canvas" : "simulation-canvas" });
    must(hit, "former handle point is not owned by the real canvas hit target", { stale });
    await page.mouse.click(stale.x, stale.y);
    await page.waitForTimeout(100);
    const afterStale = await rendered(page, offline);
    const dStale = await targets(page, offline);
    must(JSON.stringify(stableState(afterStale)) === JSON.stringify(stableState(stepped.state)),
      "trusted click at former initial-only handle changed time, inputs, or MD state after t>0",
      { before: stableState(stepped.state), after: stableState(afterStale) });
    must(!dStale.handles.some(h => h.id === "md-speed-scale") && dStale.time === stepped.targets.time,
      "stale pointer click restored a direct handle or changed direct-target time", dStale);
    const stalePhysical = checkMdPhysics(afterStale, kind + " after stale handle click");
    record.stages.afterTrustedStaleHandleClick = {
      status: "PASS_SCOPED",
      point: stale,
      elementAtPoint: offline ? "sf-canvas" : "simulation-canvas",
      before: afterStepPhysical,
      after: stalePhysical,
      unchangedModelAndTime: true,
      cameraMovementIsOutsideThisAssertion: true
    };
    await shot(page, kind + "-md-time-lock-stale-click", record.stages);

    const reset = offline ? page.getByRole("button", { name: "复位", exact: true }) : page.getByTestId("btn-reset");
    must(await reset.count() === 1 && !await reset.isDisabled(), "actual reset control is unavailable");
    await reset.click();
    const recovered = await waitForMdTime(page, offline, "initial", "initial");
    for (const [key, value] of Object.entries(PRESET.params)) must(recovered.state[key] === value, "reset did not restore authored stock " + key, { actual: recovered.state[key], expected: value });
    const resetTargets = recovered.targets;
    must(resetTargets.playing === false && resetTargets.scrub === null && resetTargets.masked === false &&
      resetTargets.layers.includes("mainView") && resetTargets.handles.some(h => h.id === "md-speed-scale"),
      "initial MD direct handles did not return after real reset", resetTargets);
    must(await group.isVisible(), "model-local scalar controls did not return after reset");
    const resetPhysical = {
      gasCount: recovered.state.gasCount,
      pollenCount: recovered.state.pollenCount,
      particleCount: recovered.state.particleCount,
      kineticEnergy: recovered.state.kineticEnergy,
      initialKineticEnergy: recovered.state.initialKineticEnergy,
      speedChecksum: recovered.state.gasSpeeds.reduce((sum, v) => sum + v * v, 0)
    };
    const initialPhysical = {
      gasCount: stock.gasCount,
      pollenCount: stock.pollenCount,
      particleCount: stock.particleCount,
      kineticEnergy: stock.kineticEnergy,
      initialKineticEnergy: stock.initialKineticEnergy,
      speedChecksum: stock.gasSpeeds.reduce((sum, v) => sum + v * v, 0)
    };
    must(JSON.stringify(resetPhysical) === JSON.stringify(initialPhysical), "actual reset did not reproduce the exact deterministic initial sample", { initialPhysical, resetPhysical });
    record.stages.resetRestoredInitialState = {
      status: "PASS_SCOPED",
      t: recovered.state.t,
      outerTime: recovered.state.outerTime,
      directSpeedHandleRestored: true,
      localScalarGroupRestored: true,
      initialPhysical
    };
    await shot(page, kind + "-md-time-lock-reset", record.stages);
    must(errors.console.length === 0 && errors.page.length === 0 && errors.failedResponses.length === 0 && errors.blockedExternalRequests.length === 0,
      "browser/runtime error or prohibited external request", errors);
    record.errors = errors;
    record.status = "PASS_SCOPED";
    return record;
  } catch (error) {
    record.errors = errors;
    record.status = "FAIL";
    record.failure = error instanceof Error ? error.stack || error.message : String(error);
    if (error instanceof Error) Object.defineProperty(error, "auditRecord", { value: record, configurable: true });
    throw error;
  } finally {
    await context.close();
  }
}
function startDistServer() {
  const dist = path.resolve("apps/web/dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) throw new Error("No apps/web/dist/index.html; use approved public build output or supply --web-origin.");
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
async function main() {
  verifySourcePins();
  report.offlineHtml.sha256 = hashFile(offlineHtml);
  if (!args["web-origin"]) {
    server = await startDistServer();
    args["web-origin"] = server.origin;
  }
  const webOrigin = new URL(args["web-origin"]);
  must(/^https?:$/.test(webOrigin.protocol), "--web-origin must be HTTP(S)");
  const executable = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  const candidates = [executable ? { executablePath: executable } : null, { channel: "chrome" }, { channel: "msedge" }, {}].filter(Boolean);
  let launchError;
  for (const candidate of candidates) {
    try { browser = await chromium.launch({ ...candidate, headless: true }); break; }
    catch (error) { launchError = error; }
  }
  must(browser, "Could not launch an installed Chromium/Chrome/Edge browser: " + String(launchError));
  const webUrl = new URL(args["web-origin"]);
  webUrl.searchParams.set("model", MODEL);
  webUrl.searchParams.set("audit", "direct-t02-md-time-lock");
  const jobs = [
    ["web", webUrl.href, webOrigin.origin],
    ["offline", pathToFileURL(offlineHtml).href, null]
  ];
  const failures = [];
  for (const [kind, url, origin] of jobs) {
    if(args["offline-only"]==="true" && kind!=="offline")continue;
    try {
      report.environments[kind] = await runHost(browser, kind, url, origin);
    } catch (error) {
      report.environments[kind] = error instanceof Error && error.auditRecord
        ? error.auditRecord
        : { host: kind, url, status: "FAIL", failure: error instanceof Error ? error.stack || error.message : String(error), stages: {}, errors: {} };
      failures.push({ host: kind, failure: report.environments[kind].failure });
    }
  }
  if (failures.length) {
    report.status = "FAIL";
    report.failure = "One or more native Web/file host checks failed; preserve all completed per-host evidence. " + JSON.stringify(failures);
    runError = new Error(report.failure);
  } else {
    report.status = "PASS_SCOPED";
    report.limitations = [
      "One authored stock (md-400-pollen), one 1440x900 DPR1 Chromium viewport, and mouse click only.",
      "Other six T02 stock rows, touch/compact/high-DPI/presentation/long-duration statistical behavior, other browsers and hardware remain NOT_RUN or depend on earlier receipts.",
      "This is one incremental runtime gate; T02 remains full-direct-acceptance OPEN and no A-G signoff is claimed.",
      report.buildIdentity.exactBuildToSource
    ];
  }
}
try {
  main().catch(error => {
    runError = error;
    report.status = "FAIL";
    report.failure = error instanceof Error ? error.stack || error.message : String(error);
  }).finally(async () => {
    report.completedAt = new Date().toISOString();
    const outFile = path.join(OUT_DIR, "direct-t02-md-time-lock-audit.json");
    fs.writeFileSync(outFile, JSON.stringify(report, null, 2));
    report.receipt = { path: outFile, bytes: fs.statSync(outFile).size, sha256: hashFile(outFile) };
    console.log(JSON.stringify(report, null, 2));
    if (browser) await browser.close();
    if (server?.server) await new Promise(resolve => server.server.close(resolve));
    if (runError) process.exitCode = 1;
  });
} catch (error) {
  report.status = "FAIL";
  report.failure = error instanceof Error ? error.stack || error.message : String(error);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = 1;
}
