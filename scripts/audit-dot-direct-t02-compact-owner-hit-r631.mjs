import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { launchBrowser, startDistServer, selectPreset } from "./visual-audit.mjs";

const BASE = "20105b3314eedc929dad4715add08cbc6f2d7e3a"; // R631
const MODEL = "thermo-cycles-kinetic-md";
const VIEW = { width: 1024, height: 768, dpr: 2 };
const CASES = [
  { preset: "kinetic-md-300-maxwell", mode: "kinetic-md-box", group: "md-ensemble-inputs", handle: "md-speed-scale" },
  { preset: "carnot-ideal-cycle", mode: "cycle-carnot", group: "carnot-cycle-scalars", handle: "carnot-t-hot" },
  { preset: "carnot-crossed-reservoirs", mode: "cycle-carnot", group: "carnot-cycle-scalars", handle: "carnot-t-hot" },
  { preset: "rect-pv-thermo-cycle", mode: "cycle-rect-pv", group: "rect-cycle-scalars", handle: null },
  { preset: "md-400-pollen", mode: "kinetic-md-box", group: "md-ensemble-inputs", handle: "md-speed-scale" },
  { preset: "md-fast-sample", mode: "kinetic-md-box", group: "md-ensemble-inputs", handle: "md-speed-scale" },
  { preset: "rect-pv-wide", mode: "cycle-rect-pv", group: "rect-cycle-scalars", handle: null }
];
const PINS = [
  ["simulations/thermo-cycles-kinetic-md/plugin.ts", "5764fe664dabf104a7e9e2d504113b683d4699ca"],
  ["simulations/thermo-cycles-kinetic-md/presets.ts", "26f5992a91e2abe583b332399dad478ff8905d57"],
  ["apps/web/src/components/SimulationStage.tsx", "93f8643189ac67289b023a465b6768d25eb6dd9b"],
  ["apps/web/src/components/DirectScalarControls.tsx", "5096e3086fedef91c110a9499805f7a58e0fc63c"],
  ["apps/web/src/components/RightControlPanel.tsx", "c5e93d85ab46b2ac8a8898e209e775639122d23e"],
  ["apps/web/src/App.tsx", "474fb402dd40d8d87cb23c1f59dbfb0173e62480"],
  ["scripts/visual-audit.mjs", "d16be8bfe52288d66dd30804c570b8ebee7d2c45"]
];
const source = process.env.GITHUB_SHA ||
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const report = {
  schema: "physforge.dot-direct.t02.compact-owner-top-hit.r631.v1",
  source,
  base: BASE,
  model: MODEL,
  viewport: VIEW,
  scope: "Web only: the seven already-paired T02 authored stocks at 1024x768 CSS px/DPR2 with the native right inspector open. Read-only topmost DOM hit checks for the existing visible model-local scalar owner and, where the plugin declares one, the canvas owner surface at the exact app-reported direct-handle point. Assert t=0 and paused before/after. No editor opens, no values changed, no layer switches, no play/step/MD dynamics, no raw pixel or screenshot recapture.",
  reusedEvidence: [
    { run: 48197364798, artifact: 16234935687, scope: "R540/R543 existing Web inspector-overlap context for carnot-ideal-cycle and rect-pv-wide; reused, not replayed." },
    { run: 48197364798, artifact: 16234935687, scope: "R540/R546 existing md-fast-sample compact raw-background evidence; reused, not replayed." },
    { receipt: "T02_COMPACT_RAW_FOREGROUND_R612.md", scope: "R612 distinguishes the three reused stocks from its four other already-paired T02 stocks; its task was raw foreground/background, not object-local owner top-hit." },
    { receipt: "R617_SENSOR_BODY_CLEARANCE_AND_T02_SCOPE.md", scope: "R617 records T02 raw-foreground scope completion from R612 plus prior R546 MD evidence; reused without repeating pixel measurements." },
    { script: "scripts/audit-dot-direct-t02-views.mjs", scope: "Its existing audit checks local scalar/handle reachability with the inspector closed, then opens it again; it does not assert topmost owner hits in the open-inspector state." }
  ],
  sourcePins: [],
  rows: [],
  status: "HOLD",
  limits: [
    "This is a read-only DOM/topmost-event-surface witness, not an actual pointer gesture or parameter-edit test.",
    "Rectangular-cycle mode has no draggable output vertex by plugin design; scalar owner only is applicable.",
    "Standalone file-origin, camera, whole-model/A-G, hardware, and formal V4 acceptance are not in scope."
  ]
};

function git(args) {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
}
function pinSources() {
  for (const [file, expected] of PINS) {
    const actual = git(["rev-parse", "HEAD:" + file]);
    assert.equal(actual, expected, "unreviewed T02/host source: " + file);
    report.sourcePins.push({ file, expected, actual });
  }
}
function inside(box, width, height) {
  return Boolean(box && box.x >= 0 && box.y >= 0 &&
    box.x + box.width <= width + 1 && box.y + box.height <= height + 1);
}
async function topHit(page, x, y, kind, expectedTestId) {
  return page.evaluate(({ x, y, kind, expectedTestId }) => {
    const stack = document.elementsFromPoint(x, y);
    const top = stack[0] || null;
    const nearest = element => element?.closest("[data-testid]")?.getAttribute("data-testid") || null;
    if (kind === "button") {
      const expected = document.querySelector('[data-testid="' + expectedTestId + '"]');
      return {
        topTag: top?.tagName || null,
        topTestId: nearest(top),
        expectedTestId,
        expectedContainsTop: Boolean(expected && (top === expected || expected.contains(top))),
        stackTestIds: stack.slice(0, 6).map(nearest)
      };
    }
    const canvas = document.querySelector('[data-testid="simulation-canvas"]');
    return {
      topTag: top?.tagName || null,
      topTestId: nearest(top),
      expectedTestId: "simulation-canvas",
      topIsCanvas: Boolean(canvas && (top === canvas || canvas.contains(top))),
      stackTestIds: stack.slice(0, 6).map(nearest)
    };
  }, { x, y, kind, expectedTestId });
}
async function ensurePanelOpen(page) {
  const panel = page.getByTestId("right-control-panel");
  if (!(await panel.isVisible().catch(() => false))) {
    const rail = page.getByTestId("rail-btn-parameters");
    await rail.waitFor({ state: "visible", timeout: 10000 });
    await rail.click();
  }
  await panel.waitFor({ state: "visible", timeout: 10000 });
  const select = page.getByTestId("preset-select");
  await select.waitFor({ state: "visible", timeout: 10000 });
  return { panel, select };
}
async function readT0(page) {
  const canvas = page.getByTestId("simulation-canvas");
  const raw = await canvas.getAttribute("data-thermal-rendered");
  assert.ok(raw, "missing model-owned thermal rendered-state readback");
  const state = JSON.parse(raw);
  const targetRaw = await canvas.getAttribute("data-thermal-direct-targets");
  assert.ok(targetRaw, "missing model-owned thermal direct-target readback");
  const targets = JSON.parse(targetRaw);
  return {
    state: { mode: state.mode, outerTime: state.outerTime },
    targets: {
      time: targets.time,
      playing: targets.playing,
      scrub: targets.scrub,
      masked: targets.masked
    }
  };
}
async function inspectCase(page, row) {
  const result = {
    preset: row.preset,
    expectedMode: row.mode,
    scalarGroup: row.group,
    applicableHandle: row.handle,
    status: "HOLD"
  };
  try {
    const selected = await selectPreset(page, row.preset, true);
    assert.equal(selected, row.preset, "must select the exact authored stock");
    await page.waitForFunction(({ mode }) => {
      const canvas = document.querySelector('[data-testid="simulation-canvas"]');
      const state = JSON.parse(canvas?.getAttribute("data-thermal-rendered") || "null");
      const targets = JSON.parse(canvas?.getAttribute("data-thermal-direct-targets") || "null");
      return state?.mode === mode && state.outerTime === 0 &&
        targets?.time === 0 && targets.playing === false &&
        targets.scrub === null && targets.masked === false;
    }, { mode: row.mode }, { timeout: 10000 });

    const { panel } = await ensurePanelOpen(page);
    const panelBox = await panel.boundingBox();
    assert.ok(panelBox && panelBox.width > 0 && panelBox.height > 0, "native inspector must be actually open");
    result.inspector = { visible: await panel.isVisible(), bounds: panelBox };

    const before = await readT0(page);
    assert.deepEqual(before.state, { mode: row.mode, outerTime: 0 }, "actual rendered state must be at t=0");
    assert.deepEqual(before.targets, { time: 0, playing: false, scrub: null, masked: false },
      "direct target map must be active only on the unmasked paused initial frame");
    result.initial = before;

    const canvas = page.getByTestId("simulation-canvas");
    const canvasBox = await canvas.boundingBox();
    assert.ok(canvasBox, "actual canvas bounds missing");
    result.canvas = canvasBox;

    const buttonId = "direct-scalar-" + row.group;
    const button = page.getByTestId(buttonId);
    assert.equal(await button.count(), 1, "actual model-local scalar owner must exist exactly once");
    assert.ok(await button.isVisible(), "actual model-local owner must be visible with inspector open");
    assert.equal(await button.getAttribute("aria-expanded"), "false", "do not open the editor");
    const buttonBox = await button.boundingBox();
    assert.ok(inside(buttonBox, VIEW.width, VIEW.height), "owner button must be inside the 1024x768 CSS viewport");
    const buttonHit = await topHit(page, buttonBox.x + buttonBox.width / 2, buttonBox.y + buttonBox.height / 2, "button", buttonId);
    result.scalarOwner = { testId: buttonId, bounds: buttonBox, hit: buttonHit };
    assert.ok(buttonHit.expectedContainsTop, "scalar owner center must be the actual topmost hit target");

    if (row.handle) {
      const vpRaw = await canvas.getAttribute("data-thermal-direct-viewport");
      const directRaw = await canvas.getAttribute("data-thermal-direct-targets");
      assert.ok(vpRaw && directRaw, "actual direct viewport/handle map missing");
      const vp = JSON.parse(vpRaw);
      const targets = JSON.parse(directRaw);
      const handle = targets.handles?.find(item => item.id === row.handle);
      assert.ok(handle?.screen && Number.isFinite(handle.screen.x) && Number.isFinite(handle.screen.y),
        "the authored mode-local handle must be present in the rendered t=0 target map");
      const point = {
        x: canvasBox.x + handle.screen.x * canvasBox.width / vp.width,
        y: canvasBox.y + handle.screen.y * canvasBox.height / vp.height
      };
      assert.ok(point.x >= 0 && point.y >= 0 && point.x < VIEW.width && point.y < VIEW.height,
        "handle's exact app-reported screen point must be inside the real browser viewport");
      const handleHit = await topHit(page, point.x, point.y, "canvas", null);
      result.handleSurface = {
        id: row.handle,
        canvasLocalScreen: handle.screen,
        pagePoint: point,
        hit: handleHit,
        gesture: "NOT_RUN"
      };
      assert.ok(handleHit.topIsCanvas,
        "the canvas must be the topmost event recipient at the live handle point");
    } else {
      result.handleSurface = { status: "NOT_APPLICABLE", reason: "rect-cycle mode has no draggable output vertex by plugin contract." };
    }

    const after = await readT0(page);
    assert.deepEqual(after, before, "opening/reading the actual controls must not change mode or time");
    assert.equal(await button.getAttribute("aria-expanded"), "false", "editor remained closed throughout");
    result.after = after;
    result.layerControls = "NOT_TOUCHED";
    result.status = "PASS_SCOPED_TOPMOST_OWNER_SURFACE_NO_GESTURE";
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  return result;
}
async function main() {
  pinSources();
  const site = await startDistServer();
  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: VIEW.width, height: VIEW.height },
      deviceScaleFactor: VIEW.dpr,
      locale: "zh-CN",
      serviceWorkers: "block"
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push("pageerror: " + error.message));
    page.on("console", message => {
      if (message.type() === "error") errors.push("console: " + message.text());
    });
    page.on("request", request => {
      const url = request.url();
      if (/^https?:/i.test(url) && !url.startsWith(site.origin + "/")) errors.push("external request: " + url);
    });
    await page.route("**/*", route => {
      const url = route.request().url();
      return /^https?:/i.test(url) && !url.startsWith(site.origin + "/") ? route.abort() : route.continue();
    });
    await page.goto(site.origin + "/PhysForge/?model=" + MODEL, { waitUntil: "networkidle" });
    await page.waitForFunction(id =>
      document.querySelector('[data-testid="app-shell"]')?.dataset.modelId === id, MODEL);
    const { panel } = await ensurePanelOpen(page);
    report.rows = [];
    for (const row of CASES) {
      const item = await inspectCase(page, row);
      report.rows.push(item);
    }
    report.errors = errors;
    report.status = report.rows.length === CASES.length &&
      report.rows.every(row => row.status === "PASS_SCOPED_TOPMOST_OWNER_SURFACE_NO_GESTURE") &&
      errors.length === 0
      ? "PASS_SCOPED_OWNER_TOP_HIT_NO_GESTURE"
      : "HOLD";
    await context.close();
  } finally {
    await browser.close();
    await new Promise(resolve => site.server.close(resolve));
  }
  console.log(JSON.stringify(report, null, 2));
  if (report.status === "HOLD") process.exitCode = 1;
}
main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
