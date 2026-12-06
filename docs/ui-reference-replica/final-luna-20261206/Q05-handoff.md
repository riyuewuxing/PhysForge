# Q05 fixed final-batch handoff (RUNNING)
Task ID: Q05  
Branch: `assist/v4-final-20261206-q05`  
Product base: `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`  
Frozen evidence/docs baseline: `848ab0c1949b7070136aa2d3128ef063e465d0c1`  
Assignment: `docs/ui-reference-replica/DOT_FIXED_LUNA_FINAL_BATCH_02_20261206.md@bd892637dd08478aad3342d5dda9a44a50481a45`

## Scope
Only the fixed 13 stock rows: four in `exp-electrical-error-lab` and nine in `modern-photoelectric-compton`. No other model or package is authorized.

## Preflight and reuse
The branch was rechecked at the exact product base. P03 N01 source blobs match its tested product `2807be05d3e0e0cbfe80ff84b6ff1c663a5616fc` (run 47608695767/artifact 15970840797). P04 X02 local model/presentation/test sources and SingleFile/ExportStudio sources match its tested product `d38b749f2752716ff4f7436027cff2d82fd240e5` (run 47607108079/artifact 15969701773). Reuse prior proven X02 physics/control/layer/camera/SVG/print/file:// evidence and P03 N01 renderer/geometry evidence, but do not treat focused receipts as strict A–G signoff. The shared SimulationStage has changed since P04, so Q05 refreshes the four X02 phone rows on current source.

## Current state
Q05-specific direct independent oracles, one exact-source public Actions workflow and branch-local audit script are being added. The scoped runner is intended to capture N01 both themes, workbench/direct-speech anchors, static controls, all nine real Export Studio SVGs, representative print PDFs and all-nine offline `file://` single-file views; it also captures all four X02 current-host phone rows and rechecks actual caliper/micrometer pointer drag plus calibrated-vs-stock restore.

## Required final boundaries
- Preserve exact source/test/run/artifact/member hashes and every original PNG/SVG/PDF/file output.
- A–G is reported per assigned row; N01 D is static-analytic (real parameters and return to stock, not fabricated time); hardware/native device/Windows-specific fonts stay NOT_RUN.
- A/B/C can remain HOLD for manual visual inspection or a real measured layout defect. Preserve original screenshots, do not soften thresholds or claim pass.
- Keep product model files unchanged unless a Q05-local rendering defect is demonstrated; any fix must stay inside the two assigned model directories and remain in scope.
- STOPPED/all_assigned_tasks_done=true only after all 13 rows have evidence disposition and final report/hash ledger. Overall strict acceptance remains NOT_CLAIMED. No merge, main update, release or deployment.

## Preserved red attempt
Public Actions run **47613707898**, source `227ce491c56429ebf5dacc221223635d74bbd557`, failed in the scoped Vitest step before typecheck, exact-source builds, or browser evidence. The JSON reporter was generated in the runner temp directory but the first workflow exited before copying it to the artifact, so no Q05 artifact exists for that attempt; the GitHub job log preserves it. No product model code changed. Review found that my new half-bias oracle used the wrong denominator. The correct circuit relation is `R2=Rg*R1/(Rg+R1)`; both the direct test and browser oracle now use that formula. The workflow was also changed to emit default test failures and preserve per-file JSON before a failing exit.


## Preserved red attempt 2
Public Actions run **47613898868**, source `1b50d13ce79513b739b6f29ae5873033fd2f8169`, failed in the targeted-test step; typecheck, web/standalone builds, and browser checks were NOT_RUN. Six of seven test files passed (48 assertions) including the existing X02 and N01 tests; only the new N01 direct oracle failed. Artifact **15972582058** (24,869 bytes; SHA256 `29a8a8e69f823adcdb5b7a1b87fb514d6be67a547407db29e787429b747b0371`) preserves the per-file result. The test passed sparse preset parameters directly to `createInitialState`; unlike normal app startup it had not resolved plugin schema defaults, leaving the Compton wavelength undefined. The product engine correctly rejected invalid input; this is a Q05 harness defect, not product regression. I corrected only the Q05 direct test to resolve every preset with `resolvePluginParams` before use and tightened the tiny momentum-vector tolerances using incident momentum scale. No product model code changed; rerun is required.

## Preserved red attempt 3
Public Actions run **47614045741**, source `e59f762752ba8cfecfc33de08a0b36d4a986da9b`, passed all seven targeted test files (53 assertions), web typecheck, exact public web build, and N01 standalone build. The browser audit then stopped before any visual capture: it waited for `btn-theme` outside the tools menu, but the real theme button is rendered only inside the menu. This is an audit-script interaction defect, not a product regression. The public artifact **15972956378** (2,187,773 bytes; SHA256 `4a8241ccef6554a61a90406ab6ca1c42fe3048d39bc2352c01955a90be854e1a`) preserves the partial test/build artifacts. I updated only the Q05 script to open the real tools menu, change theme, verify the document theme, and close the overlay before screenshots. All 13 rows remain browser-evidence pending until a fresh full run finishes.


## Preserved red attempt 4 (duplicate)
Public Actions run **47614074873**, source `89262e2708735a9fa4ef3ca640001f6520bd4f2c`, repeated the old tools-menu theme timeout already seen in run 47614045741. Tests/builds passed; it failed before any browser captures. Artifact **15972073866** (2,187,775 bytes; SHA256 `4d9480d1d03d557bff0b0626d985f4432eadd06f7733ff844f5545affed1f168`). The later Q05 script fix opens the actual tools menu before theme selection.

## Preserved red attempt 5
Public Actions run **47614297943**, source `5cf2640106050c46c758d3e359541cfc54cad3a9`, passed all 7 targeted test files (53 assertions), web typecheck, exact public web build and N01 standalone build. The N01 sodium row progressed through workbench/speech captures for both themes, actual Export Studio SVG, print PDFs, layer toggle and camera pan/zoom/restore. The audit then aborted at the red-below-cutoff intensity slider because its single `document.elementFromPoint` precheck missed `param-slider-intensityRel` before attempting the drag. This is not yet evidence of a product defect. Artifact **15972961839** (4,540,399 bytes; SHA256 `01e83d116182295ddd2b78186f3f78d429f08bf7fb5d1e2eb62bfbcaea090c3d`) preserves the partial capture. I changed only the Q05 harness to scan actual range-input hit points, preserve a full-page diagnostic/explicit F hold if none are reachable, and continue the fixed batch rather than stopping on the first non-hit.


## Preserved red attempt 6
Public Actions run **47614708972**, source `5377be571c14761dffb793020ed501a477c10bf8`, passed all seven test files (53 assertions), web typecheck, exact public web build, and N01 standalone build. The audit script failed to parse before Chromium launch because of a missing closing parenthesis in the newly added X02 hit-test diagnostic helper at line 413. Artifact **15972548749** (2,180,298 bytes; SHA256 `10b17652eedffc702b0a815e071c8439283c1c988b2c77f22e5d5c31da7fd734`) preserves the test/build outputs. This is a Q05 harness syntax error, not product code. I corrected the expression; browser audit must be rerun.


## Preserved red attempt 7
Public Actions run **47614897015**, source `89e9c118cb2707ae617dcf8c37f7638c413dbf5b`, failed at the public-runner preflight before dependency installation, test, or browser steps. The anonymous REST request to `GET /repos/riyuewuxing/PhysForge` returned HTTP 403; there is no workflow artifact for this run. The connected GitHub app independently confirms the repo remains public (`private=false`). This was a rate-limit/network dependency of the preflight, not a privacy change. I replaced the external request with checks against the push event payload (`repository.full_name`, `repository.private`) and the runner/ref environment; the job's public-only condition remains. Fresh public run required.


## Preserved red attempt 8
Public Actions run **47614988377**, source `453328216e025f6664638ae8ceb3c61eea13bb8b`, passed all seven scoped test files, affected web typecheck, exact-source web build, and N01 standalone build. Browser capture then failed at the first X02 phone shot because the shared Q05 `renderData()` helper read only `data-quantum-rendered`, even though X02 correctly emits `data-electrical-error-rendered`; `runX02Phone()` had already read and checked the actual X02 state. This was a Q05 harness state-selector defect, not a product failure. Artifact **15972554478** (29,903,300 bytes; SHA256 `05ecee5b8f21242a2ac58b5453dd193a219d78ef3db5d2bdbbb470f81906b1c2`) preserves the partial captures. Fixed only the Q05 harness to accept either live model-state attribute in `b465914c6aff2cf27c5e2569ec0daae31753bf72`; no product/model code changed.

## Final stopped state
The fresh exact-source public standard-runner audit **47615303221** succeeded at source **b465914c6aff2cf27c5e2569ec0daae31753bf72** on `ubuntu-latest`. Seven scoped Vitest files passed (49 tests), as did affected web typecheck, web build, N01 standalone build, and full Chromium audit. The audit disposition is **COMPLETE_WITH_HOLDS**, exactly 13 assigned rows with one expected B/manual-image-review hold per row and no other automated holds. It reported 9/9 N01 real Export Studio SVGs, 9/9 standalone `file://` rows, 9/9 real N01 control roundtrips, all 4 X02 current-host phone rows, and a verified caliper/micrometer phone pointer roundtrip plus calibrated/stock restore. Browser issues: zero. External network requests: zero.

Full public Actions artifact **15972598454** is 64,345,327 bytes (SHA256 `f8098c3a351bd417a74149e7de1226fe266d22fbeeb3eb1e445a3c65467fae78`). Its inner `Q05-evidence.zip` is 30,508,142 bytes (SHA256 `a9f54abebc30ff618df6c177a67784c4d50f13b5e9f59129c9a680e88686697e`) and preserves the original captures, SVG/PDF/HTML, row report and bundle manifest. Per-row A–G dispositions are in `Q05-ag-matrix.tsv`; final structured status/holds/run receipt is in `Q05-state.json`.

All assigned Q05 engineering/evidence work is done: `status=STOPPED_WITH_HOLDS`, `all_assigned_tasks_done=true`. The only remaining step is parent manual visual review of original images to discharge each B hold. The machine geometry/glyph checks are supplementary. Strict acceptance remains **NOT_CLAIMED**; no merge, main update, release, publication, or deployment was performed.
