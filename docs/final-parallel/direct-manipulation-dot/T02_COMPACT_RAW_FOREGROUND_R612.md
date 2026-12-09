# T02 compact raw-foreground witness candidate — R612

## Reconciliation and scope

At exact base R612 `456c0fb1e32d1320b7e0330eee65ed4b4863bb70`, the T02 preset ledger has seven paired Web/file scoped rows and the model remains `OPEN`. The compact 1024×768 CSS / DPR2 foreground/raw-canvas gate is already evidenced for three different stocks and those are deliberately excluded from this candidate:

- `carnot-ideal-cycle` and `rect-pv-wide`: R540/R543 exact Web overlap measurement, run 48197364798, source `64044a16fecc7342af0888acbe0713ba05d83d83`, artifact 16234935687.
- `md-fast-sample`: R540/R546 exact Web raw-pixel reading at the inspector intersection; the reported region had no raw pixel over RGB 27 in that particular frame. This sample is not rerun.
- `rect-pv-thermo-cycle` has R167 raw canvas-vs-composited evidence for a separate layer-hide/restore/cursor-compositor gate. That evidence does not measure the requested inspector foreground and is reused only as the distinct layer result, not substituted for this scope.

The following four already-paired stocks therefore remain the nonduplicative read-only candidates: `kinetic-md-300-maxwell` (kinetic-md-box), `rect-pv-thermo-cycle` (cycle-rect-pv), `md-400-pollen` (kinetic-md-box), and `carnot-crossed-reservoirs` (cycle-carnot). Their identities/modes were verified from the exact R612 preset source. No other T02 stock is selected by the candidate.

## Isolated candidate

- Branch: `cloud/v4-direct-dot-t02-raw-foreground-r612`
- Exact base: R612 `456c0fb1e32d1320b7e0330eee65ed4b4863bb70`
- Script: `scripts/audit-dot-direct-t02-raw-foreground-r612.mjs`
- Script-only commit: `43b78c9ab6fa8def8c0d97c25c4b837f6f7a8501`
- Script blob: `85fc0c772ff866ac7091fccc3e0e3d991362b4fc`

For each of the four named stocks, the script records a Web-only exact 1024×768 CSS / DPR2 t=0 frame and the real visible inspector/canvas intersection. It measures the DOM paint/hit stack at nine in-overlap locations, raw canvas backing RGBA counts over independent max-channel thresholds 27/55/85 plus chromatic difference >25, and corresponding pixels from the captured original screenshot. It records the exact raw-canvas PNG, screenshot, CSS rectangles, paint chain, pixel JSON and SHA-256 hashes. It asserts the same full model readback before/after this read-only capture. If opaque panel/background attribution is ambiguous, it records `UNKNOWN`, not a visual claim.

## Verification and limits

- **PASS**: exact R612 T02/preset/host source pins are embedded in the candidate.
- **PASS**: exact GitHub-read-back script passed `node --input-type=module --check` (exit 0; 255 lines).
- **NOT_RUN**: Web build/browser run, screenshots, raw pixel capture, public runner/Actions.
- **NOT_RUN**: disconnected file host; this task is deliberately Web-only.
- This candidate does not edit product, UI, workflow, ledger, or physics; does not modify any inputs, advance time, play, or run dynamics; and does not claim T02 or full direct-specialty acceptance. Root must execute and inspect the actual evidence.
