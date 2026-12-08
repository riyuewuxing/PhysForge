#!/usr/bin/env node
/**
 * Narrow T02 model-local camera-gap audit.
 * It exercises only the existing exact Carnot classroom stock at t=0. It does
 * not repeat the R111 physical/source controls, R171 visible-layer gate, any
 * T02 input edit, time advance, presentation/POE, compact/large layout, build,
 * or Actions. Requires a pinned public Web dist and its matching standalone
 * file-origin export:
 *   node scripts/audit-dot-direct-t02-native-camera.mjs \
 *     --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
 *     [--web-origin=http://127.0.0.1:4173] [--out=artifacts/direct-t02-camera]
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { launchBrowser, startDistServer } from "./visual-audit.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE_SHA = "5f9ad6184f68789951592f34b7e42d2af64b3690";
const MODEL = "thermo-cycles-kinetic-md";
const WEB_ONLY=process.argv.includes('--web-only');
const PRESET = "carnot-ideal-cycle";
const VIEWPORT = { width: 1440, height: 900, dpr: 1 };
const EXPECTED = {
  mode: "cycle-carnot",
  molesN: 1,
  tHotK: 600,
  tColdK: 300,
  compressionRatioV2OverV1: 2.5
};
const R = 8.31446261815324;
const EXPECTED_PRODUCT_BLOBS = [
  ["simulations/thermo-cycles-kinetic-md/plugin.ts", "5764fe664dabf104a7e9e2d504113b683d4699ca"],
  ["simulations/thermo-cycles-kinetic-md/engine.ts", "68edea7db30692a3ba3a703141043ddb2ce42839"],
  ["simulations/thermo-cycles-kinetic-md/presets.ts", "26f5992a91e2abe583b332399dad478ff8905d57"],
  ["simulations/thermo-cycles-kinetic-md/sceneGeometry.ts", "8a1467deab1570ea9da1d42c1ddea3d2cac53d2c"],
  ["apps/web/src/components/SimulationStage.tsx", "f1f7df16aabd1a8d5e8d9f0312f275704ad9a815"],
  ["apps/singlefile-exporter/src/SingleFileApp.tsx", "db285747697520d3d21ec90b6667101d9b6640c1"],
  ["packages/sim-sdk/src/controlHandles.ts", "27fb029fe8df212b028ec4f9c239353bfa63d46b"]
];

const argv = Object.fromEntries(process.argv.slice(2).filter(x => x.startsWith("--")).map(x => {
  const key = x.slice(2).split("=", 1)[0];
  return [key, x.includes("=") ? x.slice(x.indexOf("=") + 1) : "true"];
}));
if (argv.help === "true") {
  console.log("Required --offline-html=/path/to/thermo-cycles-kinetic-md.html; optional --web-origin=http://127.0.0.1:4173 --out=artifacts/direct-t02-camera");
  process.exit(0);
}
if (!argv["offline-html"]) throw new Error("Standalone proof requires --offline-html; Web behavior cannot substitute for file://.");
const offlineHtml = path.resolve(argv["offline-html"]);
if (!fs.existsSync(offlineHtml) || !fs.statSync(offlineHtml).isFile()) throw new Error("Standalone HTML is missing: " + offlineHtml);
const outDir = path.resolve(argv.out || path.join(ROOT, "artifacts/direct-t02-camera"));
fs.mkdirSync(outDir, { recursive: true });

const sha = value => createHash("sha256").update(value).digest("hex");
const hashFile = file => sha(fs.readFileSync(file));
const near = (a, b, tolerance, label) => assert.ok(
  Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Math.abs(Number(a) - Number(b)) <= tolerance,
  label + ": " + JSON.stringify({ actual: a, expected: b, tolerance })
);
const parse = (value, label) => {
  assert.ok(value, label + " telemetry missing");
  try { return JSON.parse(value); } catch (e) { throw new Error(label + " invalid JSON: " + String(e)); }
};
const canvasId = file => file ? "sf-canvas" : "simulation-canvas";

const report = {
  schema: "physforge.dot-direct.t02-native-camera.v1",
  status: "HOLD",
  scope: "One exact, safe analytic Carnot classroom stock (carnot-ideal-cycle), both public Web and disconnected file://, 1440x900 CSS px / DPR1. Actual blank-canvas pan, cursor-anchored wheel zoom, two-contact touch pinch, camera-only double-click reset. Physics/readout/time must remain byte-equivalent throughout.",
  model: MODEL,
  preset: PRESET,
  expectedParams: EXPECTED,
  sourceBaseSha: BASE_SHA,
  sourceHead: null,
  sourceScriptSha256: null,
  sourceBlobPins: [],
  hosts: [],
  offlineHtml: { path: offlineHtml, bytes: fs.statSync(offlineHtml).size, sha256: hashFile(offlineHtml) },
  webOrigin: argv["web-origin"] || "local apps/web/dist server",
  buildDist: null,
  limitations: [
    "This is a T02-specific camera/physics-isolation gate only, not all-model or formal A-G acceptance.",
    "It does not repeat T02's already-passed R111 seven-stock Web/file physical/direct-control evidence or R171 seven-row immersive layer restoration.",
    "It does not test the known Web compact inspector/stage overlap; that is a separate Chat-owned UI issue.",
    "No physical touch device, monitor/projector, browser/OS fullscreen, or hardware DPR claim."
  ],
  completedAt: null
};

function verifySource() {
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  execFileSync("git", ["merge-base", "--is-ancestor", BASE_SHA, "HEAD"], { cwd: ROOT, stdio: "ignore" });
  report.sourceHead = head;
  const scriptPath = fileURLToPath(import.meta.url);
  report.sourceScriptSha256 = hashFile(scriptPath);
  report.sourceBlobPins = EXPECTED_PRODUCT_BLOBS.map(([file, expected]) => {
    const actual = execFileSync("git", ["rev-parse", "HEAD:" + file], { cwd: ROOT, encoding: "utf8" }).trim();
    return { path: file, expected, actual, status: actual === expected ? "PIN_MATCH" : "MISMATCH" };
  });
  assert.ok(report.sourceBlobPins.every(pin => pin.status === "PIN_MATCH"),
    "T02 model/shared-host source differs from the exact R337 baseline; stop and re-review before calling this gate.");
}

function canvasFor(page, file) {
  return page.getByTestId(canvasId(file));
}
async function readFrame(page, file) {
  const id = canvasId(file);
  return canvasFor(page, file).evaluate((el, id) => {
    const attr = (name) => el.getAttribute(name);
    const box = el.getBoundingClientRect();
    return {
      rendered: JSON.parse(attr("data-thermal-rendered") || "null"),
      view: JSON.parse(attr("data-thermal-direct-viewport") || "null"),
      targets: JSON.parse(attr("data-thermal-direct-targets") || "null"),
      box: { x: box.x, y: box.y, width: box.width, height: box.height },
      backing: { width: el.width, height: el.height },
      browser: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio, online: navigator.onLine },
      canvasId: id
    };
  }, id);
}
function verifyStock(frame, label) {
  const s = frame.rendered;
  assert.ok(s, label + " model-owned thermal rendered state exists");
  assert.equal(s.mode, EXPECTED.mode, label + " exact analytic Carnot mode");
  for (const [key, expected] of Object.entries(EXPECTED)) assert.equal(s[key], expected, label + " authored " + key);
  assert.equal(s.outerTime, 0, label + " initial physical time remains exactly zero");
  assert.equal(s.cycleValid, 1, label + " exact stock has a valid Carnot cycle");
  near(s.efficiencyPct, 50, 1e-10, label + " Carnot efficiency 1-Tc/Th");
  near(s.carnotEfficiencyPct, 50, 1e-10, label + " Carnot limit 1-Tmin/Tmax");
  near(s.sumWJ, EXPECTED.molesN * R * (EXPECTED.tHotK - EXPECTED.tColdK) * Math.log(EXPECTED.compressionRatioV2OverV1),
    1e-7, label + " independent Carnot net-work oracle");
  assert.ok(frame.view && ["width", "height", "scale", "offsetX", "offsetY"].every(k => Number.isFinite(frame.view[k])),
    label + " actual model camera telemetry is finite");
  assert.ok(frame.view.width > 0 && frame.view.height > 0 && frame.view.scale > 0,
    label + " camera viewport is positive");
  assert.ok(frame.targets && frame.targets.time === 0 && frame.targets.playing === false && frame.targets.masked === false,
    label + " direct-target gate is active, visible and reset-time");
  assert.ok(frame.targets.layers.includes("mainView"), label + " actual main model layer is visible");
  const handle = frame.targets.handles.find(h => h.id === "carnot-t-hot");
  assert.ok(handle && Number.isFinite(handle.screen?.x) && Number.isFinite(handle.screen?.y) &&
    Number.isFinite(handle.world?.x) && Number.isFinite(handle.world?.y), label + " actual model-local T_H handle is rendered as a landmark");
  return handle;
}
function assertCameraView(v, label) {
  assert.ok(v && ["width", "height", "scale", "offsetX", "offsetY"].every(k => Number.isFinite(v[k])),
    label + " camera telemetry is finite");
  assert.ok(v.width > 0 && v.height > 0 && v.scale > 0, label + " camera viewport is positive");
}
function worldAt(v, box, pagePoint) {
  const x = pagePoint.x - box.x, y = pagePoint.y - box.y;
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  return { x: (x - 0.45 * v.width - v.offsetX) / ppm, y: (0.5 * v.height + v.offsetY - y) / ppm };
}
function expectedScreen(v, world) {
  const ppm = 0.24 * Math.min(v.width, v.height) * v.scale;
  return { x: 0.45 * v.width + v.offsetX + world.x * ppm, y: 0.5 * v.height + v.offsetY - world.y * ppm };
}
async function hitInfo(page, file, point) {
  return page.evaluate(({ id, x, y }) => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    const hit = document.elementFromPoint(x, y);
    const style = hit ? getComputedStyle(hit) : null;
    return {
      exactCanvas: hit === canvas,
      withinCanvas: !!canvas && !!hit && canvas.contains(hit),
      testId: hit instanceof HTMLElement ? hit.dataset.testid || null : null,
      cursor: style?.cursor || null,
      x, y
    };
  }, { id: canvasId(file), x: point.x, y: point.y });
}
function pageHandlePoints(frame, handles) {
  return handles.map(h => ({
    id: h.id,
    x: frame.box.x + h.screen.x * frame.box.width / frame.view.width,
    y: frame.box.y + h.screen.y * frame.box.height / frame.view.height
  }));
}
async function safePoint(page, file, frame, label, excluded = []) {
  const fractions = [
    [0.82, 0.16], [0.87, 0.25], [0.79, 0.31], [0.18, 0.18],
    [0.22, 0.78], [0.82, 0.82], [0.74, 0.73], [0.25, 0.27],
    [0.70, 0.22], [0.30, 0.80], [0.90, 0.72], [0.12, 0.48]
  ];
  const handlePoints = pageHandlePoints(frame, frame.targets.handles || []);
  const tried = [];
  for (const [fx, fy] of fractions) {
    const p = { x: frame.box.x + fx * frame.box.width, y: frame.box.y + fy * frame.box.height };
    const nearHandle = handlePoints.some(h => Math.hypot(p.x - h.x, p.y - h.y) < 58);
    const nearExcluded = excluded.some(q => Math.hypot(p.x - q.x, p.y - q.y) < 55);
    const hit = await hitInfo(page, file, p);
    tried.push({ ...hit, nearHandle, nearExcluded });
    if (hit.exactCanvas && hit.cursor !== "pointer" && !nearHandle && !nearExcluded) return { ...p, hit, tried };
  }
  throw new Error(label + " has no verified blank canvas point away from the actual T_H handle: " + JSON.stringify(tried));
}
async function assertPhysicsUnchanged(page, file, baseline, label) {
  const after = await readFrame(page, file);
  assert.deepEqual(after.rendered, baseline.rendered, label + " must not alter any authored parameter, thermal result, or model time");
  assert.equal(after.targets.time, baseline.targets.time, label + " direct-handle clock unchanged");
  assert.equal(after.targets.playing, baseline.targets.playing, label + " playback state unchanged");
  assert.equal(after.targets.masked, baseline.targets.masked, label + " POE mask state unchanged");
  assert.deepEqual(after.targets.layers, baseline.targets.layers, label + " model-layer visibility unchanged");
  return after;
}
async function installTrace(page, file) {
  await page.evaluate(id => {
    const canvas = document.querySelector('[data-testid="' + id + '"]');
    window.__pfT02CameraTrace = [];
    const types = ["pointerdown", "pointermove", "pointerup", "pointercancel", "gotpointercapture", "lostpointercapture", "wheel", "dblclick"];
    for (const type of types) document.addEventListener(type, e => {
      const target = e.target instanceof Element ? e.target : null;
      window.__pfT02CameraTrace.push({
        type, trusted: e.isTrusted, pointerType: e.pointerType || null, pointerId: Number.isFinite(e.pointerId) ? e.pointerId : null,
        button: Number.isFinite(e.button) ? e.button : null, buttons: Number.isFinite(e.buttons) ? e.buttons : null,
        clientX: Number.isFinite(e.clientX) ? e.clientX : null, clientY: Number.isFinite(e.clientY) ? e.clientY : null,
        targetCanvas: !!canvas && (target === canvas || canvas.contains(target)),
        captured: Number.isFinite(e.pointerId) && !!canvas?.hasPointerCapture?.(e.pointerId)
      });
      if (window.__pfT02CameraTrace.length > 1500) window.__pfT02CameraTrace.splice(0, 300);
    }, true);
  }, canvasId(file));
}
async function trace(page) {
  return page.evaluate(() => JSON.parse(JSON.stringify(window.__pfT02CameraTrace || [])));
}
async function waitView(page, file, test) {
  await page.waitForFunction(({ id, test }) => {
    let v = null;
    try { v = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-direct-viewport") || "null"); } catch {}
    return !!v && test(v);
  }, { id: canvasId(file), test }, { timeout: 7000 }).catch(() => {});
  return readFrame(page, file);
}
async function moveCapturePoint(page, start, end, steps = 6) {
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps });
  await page.mouse.up();
}
async function dispatchTouch(cdp, type, points = []) {
  await cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id,
      radiusX: 4, radiusY: 4, force: 0.72, rotationAngle: 0 }))
  });
}
async function runHost(browser, file, origin) {
  const host = file ? "disconnected file://" : "public Web";
  const row = { host, status: "HOLD", selectedStock: null, camera: {}, screenshots: [], errors: [], blockedExternalRequests: [] };
  let context = null;
  try {
    context = await browser.newContext({
      viewport: { width: VIEWPORT.width, height: VIEWPORT.height },
      deviceScaleFactor: VIEWPORT.dpr,
      hasTouch: true,
      locale: "zh-CN",
      offline: file,
      serviceWorkers: "block"
    });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 2 });
    if(file){await context.setOffline(true);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});}
    page.setDefaultTimeout(14000);
    page.on("pageerror", e => row.errors.push("pageerror: " + e.message));
    page.on("console", m => { if (m.type() === "error") row.errors.push("console: " + m.text()); });
    page.on("response", r => { if (r.status() >= 400) row.errors.push(r.status() + " " + r.url()); });
    page.on("request", req => {
      if (!/^https?:\/\//.test(req.url())) return;
      let same = false;
      try { same = !file && new URL(req.url()).origin === new URL(origin).origin; } catch {}
      if (!same) row.blockedExternalRequests.push(req.url());
    });
    await context.route("**/*", route => {
      let u;
      try { u = new URL(route.request().url()); } catch { return route.continue(); }
      if (u.protocol === "http:" || u.protocol === "https:") {
        const same = !file && u.origin === new URL(origin).origin;
        if (!same) return route.abort();
      }
      return route.continue();
    });
    const url = file ? pathToFileURL(offlineHtml).href : (() => {
      const u = new URL(origin);
      if (!u.pathname.endsWith("/PhysForge/")) u.pathname = u.pathname.replace(/\/+$/, "") + "/PhysForge/";
      u.searchParams.set("model", MODEL);
      u.searchParams.set("audit", "direct-t02-native-camera");
      return u.href;
    })();
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    const shell = file ? page.getByTestId("singlefile-shell") : page.getByTestId("app-shell");
    await shell.waitFor({ state: "visible", timeout: 20000 });
    assert.equal(await shell.getAttribute("data-model-id"), MODEL, host + " exact T02 model shell");
    const canvas = canvasFor(page, file);
    await canvas.waitFor({ state: "visible", timeout: 16000 });
    const initialBrowser = await page.evaluate(() => ({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio, online: navigator.onLine }));
    assert.deepEqual(initialBrowser, { width: VIEWPORT.width, height: VIEWPORT.height, dpr: VIEWPORT.dpr, online: !file }, host + " actual viewport and connectivity");
    row.initialBrowser = initialBrowser;

    const panel = page.getByTestId(file ? "sf-parameter-panel" : "right-control-panel");
    if (!(await panel.isVisible().catch(() => false))) {
      if (file) {
        const toggle = page.getByTestId("sf-toggle-parameters");
        assert.equal(await toggle.count(), 1, host + " actual parameter-panel toggle exists");
        if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
      } else {
        const toggle = page.getByTestId("rail-btn-parameters");
        assert.equal(await toggle.count(), 1, host + " actual parameter-rail toggle exists");
        if (await toggle.getAttribute("aria-expanded") !== "true") await toggle.click();
      }
    }
    await panel.waitFor({ state: "visible", timeout: 10000 });
    const presetSelect = page.getByTestId(file ? "sf-f02-presets" : "preset-select");
    let selectedVia = "exact authored stock already present in pinned fixture";
    if (await presetSelect.count() === 1 && await presetSelect.isVisible().catch(() => false)) {
      await presetSelect.selectOption(PRESET);
      selectedVia = "actual native model preset selector";
    } else {
      const frame = await readFrame(page, file);
      for (const [key, expected] of Object.entries(EXPECTED)) assert.equal(frame.rendered?.[key], expected, host + " exact offline stock if no selector is exposed");
    }
    await page.waitForFunction(({ id }) => {
      try {
        const s = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-rendered") || "null");
        return s?.mode === "cycle-carnot" && s?.outerTime === 0 && s?.tHotK === 600 && s?.tColdK === 300 &&
          s?.molesN === 1 && s?.compressionRatioV2OverV1 === 2.5;
      } catch { return false; }
    }, { id: canvasId(file) }, { timeout: 16000 });
    row.selectedStock = { preset: PRESET, path: selectedVia };
    const openedState = await readFrame(page, file);
    verifyStock(openedState, host + " selected stock");
    if (await panel.isVisible().catch(() => false)) {
      if (file) {
        const toggle = page.getByTestId("sf-toggle-parameters");
        if (await toggle.getAttribute("aria-expanded") === "true") await toggle.click();
      } else {
        const close = page.getByTestId("btn-close-parameter-panel");
        assert.equal(await close.count(), 1, host + " actual close parameter-panel control exists");
        await close.click();
      }
    }
    await panel.waitFor({ state: "hidden", timeout: 10000 });
    await page.waitForTimeout(60);
    const baseline = await readFrame(page, file);
    const baselineHandle = verifyStock(baseline, host + " camera baseline");
    assert.deepEqual(baseline.rendered, openedState.rendered, host + " closing parameter panel preserves the physical stock");
    assertCameraView(baseline.view, host + " camera baseline");
    row.baseline = {
      params: EXPECTED,
      physics: baseline.rendered,
      camera: baseline.view,
      canvas: baseline.box,
      backing: baseline.backing,
      handle: baselineHandle,
      targetState: baseline.targets
    };
    await installTrace(page, file);
    row.screenshots.push(await (async () => {
      const bytes = await page.screenshot({ animations: "disabled" });
      const name = (file ? "file" : "web") + "-t02-camera-baseline.png";
      fs.writeFileSync(path.join(outDir, name), bytes);
      return { file: name, bytes: bytes.length, sha256: sha(bytes) };
    })());

    const initialSafe = await safePoint(page, file, baseline, host + " actual background pan");
    const panEnd = { x: initialSafe.x + 33, y: initialSafe.y + 24 };
    const panEndHit = await hitInfo(page, file, panEnd);
    assert.ok(panEndHit.exactCanvas && panEndHit.cursor !== "pointer", host + " actual pan endpoint remains on blank canvas");
    await moveCapturePoint(page, initialSafe, panEnd);
    await page.waitForTimeout(50);
    const afterPan = await readFrame(page, file);
    assertCameraView(afterPan.view, host + " pan");
    near(afterPan.view.offsetX - baseline.view.offsetX, 33, 1.5, host + " true blank mouse-pan x translation");
    near(afterPan.view.offsetY - baseline.view.offsetY, 24, 1.5, host + " true blank mouse-pan y translation");
    near(afterPan.view.scale, baseline.view.scale, 1e-10, host + " pan does not change zoom");
    assert.deepEqual(afterPan.rendered, baseline.rendered, host + " pan leaves exact T02 physical outputs unchanged");
    const panEvents = await trace(page);
    assert.ok(panEvents.some(e => e.type === "pointerdown" && e.trusted && e.pointerType === "mouse" && e.targetCanvas),
      host + " real trusted mouse-down targeted actual canvas");
    assert.ok(panEvents.some(e => e.type === "pointermove" && e.trusted && e.pointerType === "mouse" && e.targetCanvas),
      host + " real trusted mouse-move targeted actual canvas");
    assert.ok(panEvents.some(e => e.type === "pointerup" && e.trusted && e.pointerType === "mouse" && e.targetCanvas),
      host + " real trusted mouse-up targeted actual canvas");
    const panHandle = verifyStock(afterPan, host + " post-pan T_H handle");
    near(panHandle.screen.x - baselineHandle.screen.x, 33, 1.5, host + " actual T_H marker follows the pan x displacement");
    near(panHandle.screen.y - baselineHandle.screen.y, 24, 1.5, host + " actual T_H marker follows the pan y displacement");
    row.camera.pan = { status: "PASS_SCOPED", start: initialSafe, end: panEnd, cameraBefore: baseline.view, cameraAfter: afterPan.view, trustedEvents: panEvents.filter(e => ["pointerdown", "pointermove", "pointerup"].includes(e.type)) };

    const wheelPoint = await safePoint(page, file, afterPan, host + " cursor-anchored wheel zoom", [initialSafe, panEnd]);
    const beforeWheel = await readFrame(page, file);

    await page.evaluate(id => {
      const canvas = document.querySelector('[data-testid="' + id + '"]');
      canvas.addEventListener("wheel", e => {
        window.__pfT02Wheel = { trusted: e.isTrusted, targetCanvas: e.target === canvas, x: e.clientX, y: e.clientY, deltaY: e.deltaY };
      }, { once: true, capture: true });
    }, canvasId(file));
    await page.mouse.move(wheelPoint.x, wheelPoint.y);
    await page.mouse.wheel(0, -160);
    await page.waitForFunction(({ id, oldScale }) => {
      try { return JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-direct-viewport") || "null")?.scale > oldScale; }
      catch { return false; }
    }, { id: canvasId(file), oldScale: beforeWheel.view.scale }, { timeout: 7000 });
    const afterWheel = await readFrame(page, file);
    const wheelEvent = await page.evaluate(() => window.__pfT02Wheel || null);
    assert.ok(wheelEvent?.trusted && wheelEvent.targetCanvas && wheelEvent.deltaY < 0, host + " trusted wheel event hit the actual canvas");
    assert.ok(afterWheel.view.scale > beforeWheel.view.scale, host + " true wheel zoom changed model camera scale");
    const actualWheelPoint={x:wheelEvent.x,y:wheelEvent.y};
    near(actualWheelPoint.x,wheelPoint.x,1,'actual rounded native event hits the requested cursor point');near(actualWheelPoint.y,wheelPoint.y,1,'actual rounded wheel y');
    const box= file ? beforeWheel.box : await page.getByTestId('stage-canvas-box').evaluate(el=>{const s=el.getBoundingClientRect();return {x:s.x,y:s.y};});
    const afterBox=file ? afterWheel.box : box;
    const worldBefore=worldAt(beforeWheel.view,box,actualWheelPoint);
    const wheelWorld=worldAt(afterWheel.view,afterBox,actualWheelPoint);
    near(wheelWorld.x, worldBefore.x, 1e-8, host + " cursor-anchored wheel preserves world x at actual event point");
    near(wheelWorld.y, worldBefore.y, 1e-8, host + " cursor-anchored wheel preserves world y at actual event point");
    assert.deepEqual(afterWheel.rendered, baseline.rendered, host + " wheel zoom leaves exact T02 physical outputs unchanged");
    const wheelHandle = verifyStock(afterWheel, host + " post-wheel T_H handle");
    const expectedWheelHandle = expectedScreen(afterWheel.view, baselineHandle.world);
    near(wheelHandle.screen.x, expectedWheelHandle.x, 1.5, host + " model T_H target remains aligned after wheel zoom");
    near(wheelHandle.screen.y, expectedWheelHandle.y, 1.5, host + " model T_H target remains aligned after wheel zoom");
    row.camera.wheel = { status: "PASS_SCOPED", point: wheelPoint, event: wheelEvent, worldAnchorBefore: worldBefore, worldAnchorAfter: wheelWorld, cameraBefore: beforeWheel.view, cameraAfter: afterWheel.view };

    const pinchCenter = await safePoint(page, file, afterWheel, host + " native two-contact pinch", [initialSafe, panEnd, wheelPoint]);
    const initialRadius = 22, finalRadius = 31;
    const pairAt = radius => [
      { x: pinchCenter.x - radius, y: pinchCenter.y, id: 11 },
      { x: pinchCenter.x + radius, y: pinchCenter.y, id: 22 }
    ];
    const initialPair = pairAt(initialRadius), finalPair = pairAt(finalRadius);
    const pinchPathPoints = [];
    for (let i = 0; i <= 8; i++) {
      const radius = initialRadius + (finalRadius - initialRadius) * i / 8;
      pinchPathPoints.push(...pairAt(radius));
    }
    for (let i = 0; i < pinchPathPoints.length; i++) {
      const point = pinchPathPoints[i];
      const hit = await hitInfo(page, file, point);
      assert.ok(hit.exactCanvas && hit.cursor !== "pointer", host + " actual pinch path avoids controls and remains on canvas: " + JSON.stringify({ step: i, hit }));
    }
    const beforePinch = await readFrame(page, file);
    const physicsBeforePinch = beforePinch.rendered;
    const pinchScaleBefore = beforePinch.view.scale;
    await dispatchTouch(cdp, "touchStart", initialPair);
    await page.waitForTimeout(40);
    for (let i = 1; i <= 8; i++) {
      const radius = initialRadius + (finalRadius - initialRadius) * i / 8;
      await dispatchTouch(cdp, "touchMove", pairAt(radius));
      await page.waitForTimeout(20);
    }
    await dispatchTouch(cdp, "touchEnd", []);
    await page.waitForTimeout(70);
    const afterPinch = await readFrame(page, file);
    const touchEvents = (await trace(page)).filter(e => e.pointerType === "touch");
    const touchDowns = touchEvents.filter(e => e.type === "pointerdown" && e.trusted && e.targetCanvas);
    const touchUps = touchEvents.filter(e => e.type === "pointerup" && e.trusted && e.targetCanvas);
    assert.equal(new Set(touchDowns.map(e => e.pointerId)).size, 2, host + " two distinct trusted DOM touch pointer IDs begin on actual canvas");
    assert.ok(touchUps.length >= 2, host + " both true touch pointers ended on actual canvas");
    assert.ok(afterPinch.view.scale > pinchScaleBefore, host + " real two-contact pinch changes camera scale");
    near(afterPinch.view.scale / pinchScaleBefore, finalRadius / initialRadius, 0.055, host + " pinch scale tracks actual contact-separation ratio");
    assert.deepEqual(afterPinch.rendered, physicsBeforePinch, host + " true camera pinch leaves exact T02 physics/output/time unchanged");
    const pinchHandle = verifyStock(afterPinch, host + " post-pinch T_H handle");
    const expectedPinchHandle = expectedScreen(afterPinch.view, baselineHandle.world);
    near(pinchHandle.screen.x, expectedPinchHandle.x, 1.5, host + " model T_H target remains aligned after pinch");
    near(pinchHandle.screen.y, expectedPinchHandle.y, 1.5, host + " model T_H target remains aligned after pinch");
    row.camera.pinch = { status: "PASS_SCOPED", center: pinchCenter, initialPair, finalPair, domPointerIds: [...new Set(touchDowns.map(e => e.pointerId))], events: touchEvents, scaleRatio: afterPinch.view.scale / pinchScaleBefore, expectedRatio: finalRadius / initialRadius, cameraBefore: beforePinch.view, cameraAfter: afterPinch.view };

    const transformedBytes = await page.screenshot({ animations: "disabled" });
    const transformedName = (file ? "file" : "web") + "-t02-camera-transformed.png";
    fs.writeFileSync(path.join(outDir, transformedName), transformedBytes);
    row.screenshots.push({ file: transformedName, bytes: transformedBytes.length, sha256: sha(transformedBytes) });

    const resetPoint = await safePoint(page, file, afterPinch, host + " camera-only double-click reset", [initialSafe, panEnd, wheelPoint, pinchCenter]);
    const beforeReset = await readFrame(page, file);
    await page.mouse.move(resetPoint.x, resetPoint.y);
    await page.mouse.dblclick(resetPoint.x, resetPoint.y, { delay: 45 });
    await page.waitForFunction(({ id, baseline }) => {
      try {
        const v = JSON.parse(document.querySelector('[data-testid="' + id + '"]')?.getAttribute("data-thermal-direct-viewport") || "null");
        return !!v && Math.abs(v.scale - baseline.scale) < 1e-8 && Math.abs(v.offsetX - baseline.offsetX) < 1e-5 && Math.abs(v.offsetY - baseline.offsetY) < 1e-5;
      } catch { return false; }
    }, { id: canvasId(file), baseline: baseline.view }, { timeout: 7000 });
    const afterReset = await readFrame(page, file);
    assert.deepEqual(afterReset.rendered, baseline.rendered, host + " camera reset leaves exact T02 physical outputs unchanged");
    near(afterReset.view.scale, baseline.view.scale, 1e-8, host + " camera-only double click restores exact initial zoom");
    near(afterReset.view.offsetX, baseline.view.offsetX, 1e-5, host + " camera-only double click restores exact initial x offset");
    near(afterReset.view.offsetY, baseline.view.offsetY, 1e-5, host + " camera-only double click restores exact initial y offset");
    const dbl = (await trace(page)).find(e => e.type === "dblclick" && e.trusted && e.targetCanvas);
    assert.ok(dbl, host + " real trusted double-click targets actual canvas");
    const resetHandle = verifyStock(afterReset, host + " reset T_H handle");
    near(resetHandle.screen.x, baselineHandle.screen.x, 1e-6, host + " T_H handle returns to baseline camera location");
    near(resetHandle.screen.y, baselineHandle.screen.y, 1e-6, host + " T_H handle returns to baseline camera location");
    row.camera.reset = { status: "PASS_SCOPED", point: resetPoint, before: beforeReset.view, after: afterReset.view, trustedDoubleClick: dbl };
    const finalTrace = await trace(page);
    assert.deepEqual(row.errors, [], host + " no browser/console errors");
    assert.deepEqual(row.blockedExternalRequests, [], host + " no external network attempts");
    const resetBytes = await page.screenshot({ animations: "disabled" });
    const resetName = (file ? "file" : "web") + "-t02-camera-reset.png";
    fs.writeFileSync(path.join(outDir, resetName), resetBytes);
    row.screenshots.push({ file: resetName, bytes: resetBytes.length, sha256: sha(resetBytes) });
    row.camera.finalTraceCount = finalTrace.length;
    row.status = "PASS_SCOPED_T02_CAMERA_AND_PHYSICS_INVARIANCE";
    return row;
  } catch (error) {
    row.status = "HOLD";
    row.failure = error instanceof Error ? error.stack || error.message : String(error);
    return row;
  } finally {
    if (context) await context.close().catch(() => {});
  }
}

let browser = null;
let serverInfo = null;
let runError = null;
try {
  verifySource();
  if (!argv["web-origin"]) serverInfo = await startDistServer();
  const origin = argv["web-origin"] || serverInfo.origin;
  const u = new URL(origin);
  assert.ok(u.protocol === "http:" || u.protocol === "https:", "Web origin must be HTTP(S)");
  report.webOrigin = origin;
  const distIndex = path.join(ROOT, "apps/web/dist/index.html");
  if (fs.existsSync(distIndex)) {
    const entries = [];
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(entry => {
      const full = path.join(dir, entry.name), rel = path.relative(path.join(ROOT, "apps/web/dist"), full);
      return entry.isDirectory() ? walk(full) : [[rel, hashFile(full)]];
    });
    entries.push(...walk(path.join(ROOT, "apps/web/dist")));
    report.buildDist = { status: "PRESENT_NOT_REBUILT", indexSha256: hashFile(distIndex), treeSha256: sha(Buffer.from(JSON.stringify(entries))), files: entries.length };
  } else report.buildDist = { status: "NOT_PRESENT", reason: "Runner must provide the exact public Web build; this audit does not build." };
  browser = await launchBrowser();
  report.browserVersion = browser.version();
  const results = [];
  for (const file of (WEB_ONLY?[false]:[false,true])) results.push(await runHost(browser, file, origin));
  report.hosts = results;
  if (results.length === (WEB_ONLY?1:2) && results.every(x => x.status === "PASS_SCOPED_T02_CAMERA_AND_PHYSICS_INVARIANCE")) {
    report.status = WEB_ONLY?"PASS_SCOPED_T02_WEB_CAMERA_ONLY":"PASS_SCOPED_T02_CAMERA_AND_PHYSICS_INVARIANCE";
  } else {
    report.status = "HOLD";
    runError = new Error("At least one actual host did not close the isolated T02 camera gate.");
  }
} catch (error) {
  report.status = "HOLD";
  report.failure = error instanceof Error ? error.stack || error.message : String(error);
  runError = error;
} finally {
  report.completedAt = new Date().toISOString();
  const reportFile = path.join(outDir, "report.json");
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2) + "\n");
  const reportSha = hashFile(reportFile);
  fs.writeFileSync(path.join(outDir, "report.sha256"), reportSha + "  report.json\n");
  process.stdout.write(JSON.stringify({ status: report.status, source: report.sourceHead, sourceBaseSha: BASE_SHA,
    webOrigin: report.webOrigin, buildDist: report.buildDist, hosts: report.hosts.map(h => ({
      host: h.host, status: h.status, failure: h.failure, camera: h.camera, screenshots: h.screenshots,
      errors: h.errors, blockedExternalRequests: h.blockedExternalRequests
    })), report: reportFile, reportSha256: reportSha, failure: report.failure }, null, 2) + "\n");
  if (browser) await browser.close().catch(() => {});
  if (serverInfo?.server) await new Promise(resolve => serverInfo.server.close(resolve));
}
if (runError) process.exitCode = 1;
