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
