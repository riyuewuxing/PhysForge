# M03 Luna-A scoped evidence-closure draft

**State: DRAFT / NONCANONICAL / NOT STRICT-SIGNED.** This receipt is a model-scoped review packet, not the qualification ledger. It neither changes global accepted counts nor authorizes merge/release. Root/Sol makes the strict-sign decision.

## Scope and exact source/dependency identity

- Isolated branch: `cloud/v4-dot-luna-a`, based exactly on `adb1ad57f5a423e85fc38feef480fe4bb23b4250`; do not force-push or merge.
- Sol product checkpoint: `469fa4f582645681fb6b7d9efd1b95d36a3ba206`. The five model-local M03 blobs are byte-identical at the assigned base, Sol checkpoint, and historic visual candidate `b1066fd47d52a9bbc2356aff076e863ccd801ee3`:
  - PHYSICS_SPEC `e6e008f229ace9a28953ff9e7370d0e0b3690b88`
  - engine `20e8eef859f115240463e6d6be6fe4d42e39ce60`
  - engine tests `f0435e56cc0640f7683da1b484b492280281312a`
  - plugin `cf0e26eecb8347cd4f260417c1bd847fa8b4afa6`
  - presets `fbedec9fef150cffd3a2c106604d3d8099ea6dad`
- The only additions on this isolated line are this receipt, a model-local DiagramIR test, a boat-only browser proof script, and its dedicated workflow. **No production M03 file or shared/global component was changed.** Diff from Sol source is therefore test/evidence-only. The 47380131439 workflow built the exact branch Pages-subpath candidate at script commit `b9b7abf31b7569be29bd1e9b692b18138d123d6e`; workflow report stores its full dist/index digests. This run is not a full-repository L3 gate.
- Base `adb1ad5` is two commits after Sol `469fa4f`, and the dependency review found those intervening commits only changed handoff/progress/mission documents, not the M03 plugin, sim-sdk, host renderer, exporter, or app. For the new browser proof, dependencies were built from the exact isolated branch, not borrowed from an old `dist`.

## Exact A–G evidence map

| Gate | Exact evidence and boundary | Draft status |
|---|---|---|
| **A. Preset execution** | Four real-browser M03 modes were exercised by run [47327300470](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470); that run reports 324 M03 physics samples and discovered/passed 14 M03 engine test cases (31 combined M03/M07 tests). Run [47380131439](https://github.com/riyuewuxing/PhysForge/actions/runs/47380131439) on `b9b7abf` adds the actual boat UI/export case only. Do not infer fresh full preset matrix from the one-preset workflow. | EVIDENCED for four historic modes on byte-identical model source; fresh boat browser proof. |
| **B. Layout/viewport** | Run 47327300470 reports 16 captures per preset: 1280×720, 1920×1080, 2560×1440, 3840×2160 × chalkboard/projector × workbench/fullscreen; 64 total captures, with automated label/host-overlay/arrow/structure checks. It is automated geometry/layout telemetry, not a human visual pass. | AUTOMATED MATRIX EVIDENCE; human review is separate. |
| **C. Events / independent oracle** | Run 47327300470's per-mode browser oracles check analytic position/velocity, independently computed geometry residual, constraint projection, legal terminal boundary, and frozen post-event state. Model tests add finite-difference/analytic acceleration, asymmetric two-rope checks, legal-side bisection, and post-terminal no-advance. The PHYSICS_SPEC requires both geometry/projection residuals <1e−10 and boat acceleration error <1e−5. | EVIDENCED on identical M03 source; retain independent-vs-render distinction. |
| **D. Continuous motion** | Run [47329679183](https://github.com/riyuewuxing/PhysForge/actions/runs/47329679183) produced timestamped genuine fullscreen frames and WebM for all four M03 presets. This is real browser motion evidence, not a screenshot-only claim. | EVIDENCED; original motion ZIPs listed below. |
| **E. Human visual review** | Parent/root reports inspecting authentic 4K projector-fullscreen and 1280 dark-workbench samples from all four ZIPs, and a native-1:1 boat crop. For the boat crop, the pulley, rope, θ tag, velocity, and boat were reported crisp/resolved, with ~20px local caption readable and no apparatus misidentification. This is a parent-provided review note; I did not personally open those PNGs in this read-only workspace. Review scope is these selected contexts, not all 64 PNGs/all combinations. Root explicitly said other three presets are not strict from a montage alone. | **Boat samples reviewed by root; remaining full E scope/strict signoff is root-owned and OPEN.** No visual PASS inferred from CI. |
| **F. Interaction and print** | Existing runs: [47334412219](https://github.com/riyuewuxing/PhysForge/actions/runs/47334412219) covers two actual 1/60 s steps, uPlot sample/time sync, 0.5×/1×, pause/reset, reference badge, compact DPR2; [47335991742](https://github.com/riyuewuxing/PhysForge/actions/runs/47335991742) follow-entry camera/projection; [47337797534](https://github.com/riyuewuxing/PhysForge/actions/runs/47337797534) paused chart flush. The new exact-source [47380131439](https://github.com/riyuewuxing/PhysForge/actions/runs/47380131439) opens the actual M03 boat, drags the generic teacher ruler onto boat and fixed pulley and compares metric readout against physical rope length; drags actual protractor rays onto rope and horizontal baseline and compares against actual initial angle; confirms no physics-state change; opens user-facing Export Studio, inspects SVG preview, downloads the actual user SVG, validates its M03 labels/geometry and content/hash, and asserts no page errors/external requests. | TARGETED BOAT INTERACTION + DiagramIR/export path asserted by browser. Raw browser ZIP still needs parent visual/raw JSON review. No physical printer tested. |
| **G. Physics integrity** | No physics repair was indicated because source is correct and unchanged. Run 47380131439 discovers/passes all 14 M03 engine test cases plus the new boat DiagramIR test (1); web typecheck and Pages-subpath build pass. | EVIDENCED for existing model physics plus one export resolver test; not a substitute for other A–G gates. |

### New boat proof: exact workflow provenance and asset digest

- Exact branch/script commit: `b9b7abf31b7569be29bd1e9b692b18138d123d6e`.
- Run [47380131439](https://github.com/riyuewuxing/PhysForge/actions/runs/47380131439), one job `boat-export`, all steps completed/success. Checked: 14 engine cases and 1 DiagramIR test discovered/passed, web typecheck, Pages-subpath build, cross-run font artifact download and SHA verification, installed runner font, Chrome **158.0.8127.88**, and Playwright browser action.
- Browser conditions authored in the proof script: viewport 1280×720 CSS, DPR1, zh-CN, service workers blocked, accepted downloads. Exact physical measurements and the downloaded SVG SHA-256 are in `report.json` inside the evidence ZIP; the browser workflow success alone does not reveal their values in its log. The script uses the report to record them and asserts ruler length within 0.00051 m and protractor within 0.11°. Parent should inspect/download the raw report and screenshot files before relying on those values.
- Raw uploaded artifact: [15862827787](https://github.com/riyuewuxing/PhysForge/actions/runs/47380131439/artifacts/15862827787), ZIP size 1,357,493 bytes, SHA-256 `c724d0cf2bbbc50b987feb939a5d13df25c44da81c2f2a8cf2f4e4e6e92ba6e5`. It contains the report, before-tools frame, ruler cable frame, protractor angle frame, Export Studio screen, native SVG preview crop, and the downloaded user-facing SVG. **The file could not be locally materialized in this restricted/read-only agent workspace; do not claim those raw pixels or values were personally inspected here.** Parent review can use the GitHub artifact link and the ZIP digest above.
- Font source artifact: run 47230312704 / artifact 15785562503; downloaded ZIP SHA-256 `733c9bfd5a33f2de819501d80cfa597baf5ca3d2e46ec0a31cfb6bc34c245254`; `NotoSansCJK-Regular.ttc: OK` in the verified run.
- Workflow recovery record, to prevent treating old failures as product faults:
  - 47378148434 / 47378579325: test harness initially failed; exact logs showed export-studio package import path not resolvable from simulation package context. Fixed only the local test import to the workspace source.
  - 47378716784: M03 tests, typecheck, and exact candidate build passed, but font download failed with “Bad credentials”; local workflow file had a literal escape before `${{ github.token }}`. Fixed token interpolation only.
  - 47379174262: token download/font verification/browser setup passed; script navigated to boat and saved a pre-tools frame, then failed because `constrainedRendered` exposes flat `xA/yA/xB/yB`, not nested `posA/posB`. Fixed only the script to consume the source summary schema.
  - 47379700280: actual ruler tool path got past its assertions; the browser then timed out looking for nonexistent `protractor-handle-1` test ID. Source confirms protractor circles have no test IDs. Fixed the script to assert/use the existing SVG ring plus three authored-order circles; no UI change.
  - These test/harness failures are preserved and are not M03 product defects. Final run 47380131439 completed all the browser script assertions and artifact upload.

### Historic exact artifact index (four M03 modes)

- Visual/layout run 47327300470:
  - Boat [15837577268](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15837577268)
  - Ladder [15837876880](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15837876880)
  - Wedge/rod [15836889592](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15836889592)
  - Dual rope [15837832076](https://github.com/riyuewuxing/PhysForge/actions/runs/47327300470/artifacts/15837832076)
- Native motion run 47329679183: boat 15839800580; ladder 15839326828; wedge/rod 15838442161; dual rope 15838202525.
- Existing user-controls run 47334412219 M03 artifact 15841166815; follow-camera/tools-projection run 47335991742 M03 artifact 15841952134; paused chart-flush run 47337797534 M03 artifact 15842089391.
- Historic artifact source predates this branch, but the five model-local source blobs are identical. Root's separate pixel review of historic originals is described under E. The successful new boat UI/export proof is bound to exact branch `b9b7abf`.

## Applicability boundaries

- **Authored stock Story:** model-level N/A. The M03 plugin/preset set has no `storyDecks` or M03-authored Story content, so there is no M03 Story beat/camera to grade. This does not certify the global presentation shell.
- **3D renderer/morph:** model-level N/A. M03 uses its 2D analytic `renderCanvas`, not a model-specific Three scene.
- **DiagramIR/print:** Applicable because PHYSICS_SPEC explicitly requires online Canvas and print DiagramIR to share real scene/vector data. No production hook was missing: existing `exportDiagramIR` calls shared `constrainedGeometry` and already feeds the normal Export Studio resolver. The new boat-only test exercises `resolvePluginDiagramIR` + SVG rendering; browser run 47380131439 exercises the actual preview/download route. Physical printer hardware remains NOT_RUN.
- **Generic ruler/protractor:** Applicable host tools. Run 47380131439 tests actual boat measurement interactions rather than only reusing generic formatting tests. It does not evaluate the tools across the other three M03 modes.
- **Global hardware / native user iPad, projector, GPU, no-system-CJK environment, full L3:** NOT_RUN here. No printer, user PC, or production user session was used.

## Per-preset image-review gates

Use original PNGs, not montage pixels. A strict review packet should index the key frames per preset; inspect 4K fullscreen + workbench in both themes and a 1280×720 projector workbench/fullscreen pair, extending review where a finding or alternate geometry demands. Check rendered Canvas glyph/marker sizes, principal-object occupancy within actual safe area, host overlay collisions, bounds, velocity arrow origins/directions, and semantic distinction of equal/normal/tangential components. A root reviewer must record findings per preset; no single aggregate “looks good” closes all four.

| Preset | Required physical scene | Per-preset visual gate |
|---|---|---|
| `boat-dock-winch` | Fixed pulley, taut rope, boat on horizontal waterline; boat speed differs from constant rope speed and grows toward the 80° teaching boundary; finite pre-boundary speed/acceleration. | Distinguish fixed pulley (not a moving rope endpoint), boat vs rope speed, true rope direction, acceleration/readout and optional payload weight; no invented net force. Check initial-angle handle only at t=0 and mass/weight controls are conditional. Root has reviewed selected 4K projector-fullscreen / 1280 dark-workbench originals plus a native crop, with no reported misidentification or readability fault. Remaining themes/modes and full key-frame record remain root review. |
| `ladder-sliding-wall` | One rigid fixed-length rod; upper endpoint descends, lower endpoint moves horizontally; both endpoint projections agree; stop at upper endpoint reaching floor. | Keep wall/floor/rod connected; arrows originate at endpoints; no rope or unsupported force labels; inspect near-floor terminal geometry. Human strict E remains open. |
| `wedge-vertical-rod` | Translating incline carries vertical-rod contact point; constraint is incline-normal projection, not position connector; terminate at left-edge contact boundary. | Distinguish ramp, contact point, rod, `vₙ/vₜ`; do not imply rod velocity is along the normal or that contact is another body. Human strict E remains open. |
| `dual-rope-asymmetric` | Two fixed pulleys, two taut ropes with distinct take-up rates; two projections; terminate before collinearity with 0.02D margin. | Match ropes/arrows/projections to pulleys and `u₁/u₂`; keep headings clear; object below pulley baseline; no inferred tension. Human strict E remains open. |

## Strict-review decision boundary / next action

- Current branch now closes the identified **boat-local** missing F path and records selected root visual review. Root can use artifact 15862827787 to inspect the saved report/screenshots and decide whether the evidence is sufficient to score one exact boat preset.
- This draft does **not** mark strict PASS or promote any global ledger entry. Remaining explicit strict boundary: E scope and human decision; other three presets still need original-resolution per-preset review if root seeks to score them. Four-mode A–D/G evidence and the exact boat-only F artifact do not erase these differences.
- No new engine/render/host changes are warranted unless raw artifact review finds a genuine defect. Do not repeat the four historic runs or alter known-good M03 physics merely to make a status greener.
