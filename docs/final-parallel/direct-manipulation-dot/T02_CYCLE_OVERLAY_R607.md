# T02 paired-cycle compact overlay witness — R607

**Status: candidate prepared, NOT RUN. No visual or formal acceptance claim.** This adds only an isolated read-only Web audit and this note; it does not change product/UI code, workflow, preset, ledger, physics, or other branch.

## Scope and provenance

- Exact product base: R607 `8097fdc301cfd0105d1bfbe354a91656c1965fb4`.
- Isolated candidate branch: `cloud/v4-direct-dot-t02-cycle-overlay-r607`.
- Model: `thermo-cycles-kinetic-md`; only previously paired `carnot-ideal-cycle` (`mode=cycle-carnot`) and `rect-pv-wide` (`mode=cycle-rect-pv`).
- Existing authoritative status reused from `PRESET_DIRECT_PROGRESS.tsv` blob `8cf6106b3b33edc3c2ff6920d4d3d972854dcb33`: both selected presets already have Web and file `SCOPED_PASS` physical/direct evidence. This candidate deliberately does not replay their physics or touch the disconnected file.
- Existing shared Stage source pin read-only: `apps/web/src/components/SimulationStage.tsx` blob `93f8643189ac67289b023a465b6768d25eb6dd9b` exposes the model's actual `thermalRendered` readback. Preset identities/modes were confirmed from `simulations/thermo-cycles-kinetic-md/presets.ts` blob `26f5992a91e2abe583b332399dad478ff8905d57`.
- Parent's existing R543/R546 1024×768 DPR2 `md-fast-sample` evidence is not replayed; this witness covers only the two distinct paired cycle presets.

## Candidate witness

`scripts/audit-dot-direct-t02-cycle-overlay-r607.mjs` loads each authorized preset in the real Web app at 1024×768 CSS px, DPR2, pauses at the actual `outerTime === 0` initial frame, and measures the actual visible right inspector and simulation canvas rectangles. At nine points within their measured CSS intersection it records raw canvas RGBA pixels, the real `elementsFromPoint` ordering, panel paint-chain styles, and the corresponding pixels decoded from the retained original viewport PNG. It hashes the original PNG and raw pixel JSON, and asserts the exact model state remains unchanged after capture.

The report identifies panel-over-canvas foreground from actual DOM hit-stack order. It compares visible panel color to screenshot pixels only when panel/background opacity is unambiguous and there is no alpha/backdrop/filter/blend ambiguity; otherwise it records `UNKNOWN`, not a guessed visual contrast. A missing/zero intersection, no panel-over-canvas stack, or empty raw canvas-under-panel signal leaves the row HOLD.

## Exact candidate state

- Harness blob: `c6586d0698f1c9bd8414a20edde0eb3c3cdf324a`.
- Corrected audit-script commit: `0b1a4205c29fcc5e20a652c77f1cc2d7d5c41534`; the note is committed separately.
- Runtime/browser/PNG/pixel evidence: **NOT RUN**; parent public runner required.
- Syntax check: **NOT RUN** in this subtask.
- Candidate only; no PASS, no formal model signoff, no whole-project count change.
