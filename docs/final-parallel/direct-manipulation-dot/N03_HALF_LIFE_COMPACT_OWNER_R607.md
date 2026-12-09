# N03 half-life 390×844 portrait owner witness — R607

## Reconciliation and scope

R607 records an actual 6/6 Web/File read-only presentation run for the approved `half-life-mc-ensemble` stock (R603 run `48207945616`, source `a198cae9c4f19ea860b9f9f9b9d91d232e7ec602`, artifact `16239409232`). Its six PNG hashes and the disconnected HTML hash are retained in `R607_SAFE_HALF_LIFE_AND_BINARY_VIEWS.md`. The R603/R607 viewport matrix is the already verified **1280×720, 1920×1080 and 3840×2160** pair on Web and File. This package does not replay any of those six cases.

The separate R607 note also reuses prior half-life physics/timing/lock evidence. No simulation steps, direct edits, reset, preset changes, or physics re-computation are needed for this candidate. The N03 model ledger remains `OPEN`; this compact owner subgate cannot promote the model.

The compact portrait owner/readability case at **390×844** is absent from the half-life 6/6 matrix, so it is a genuine remaining view-specific gap. This package adds one isolated browser candidate that tests only that missing viewport on Web and disconnected File, using only the exact authored `half-life-mc-ensemble` preset. No decay chains, recoil/isotope, source/material/apparatus, or other N03 mode is selected or exercised.

## Candidate and test contract

Added `scripts/audit-dot-direct-n03-half-life-compact-owner.mjs`, adapted from the approved R603 read-only audit and restricted to a single 390×844 viewport. It uses Chromium mobile emulation (`isMobile=true`, touch enabled, DPR 1) and verifies the actual inner/visual viewport dimensions.

For each host, it:
- initializes only `half-life-mc-ensemble`; confirms exact static `t=0`, N₀=1600, T½=2 s and seed 20261122;
- confirms actual rendered sample and theoretical-mean readouts equal the unchanged initial frame, their labels and numbers remain within the compact screen without internal clipping, and the sample-time witness is zero;
- confirms the real native `t=0 初始样本` button is in the declared visible N₀ scalar group, has the pinned 12px/30px CSS contract, fits the portrait viewport, and its center hit-tests to itself or a child;
- confirms the button remains anchored near the plotted initial sample and the rendered parameters/time do not change during a 120 ms read-only idle interval; saves per-host screenshot SHA-256 in the generated report.

The script pins exact R607 model, app/store, stage, scalar-control, readout, style, exporter and browser-helper blobs; changed dependencies fail closed. The script itself performs no input action. Its Web URL and File export target the safe preset directly.

## Provenance and validation

- Base: R607 `8097fdc301cfd0105d1bfbe354a91656c1965fb4`
- Isolated branch: `cloud/v4-direct-dot-n03-compact-static-r607`
- Script commit: `7b6de685df7ef40e77c86448482ee761da666b54`
- Exact R607 source pins: confirmed against the branch's existing approved audit script; all referenced source blob SHAs match.
- **NOT_RUN:** This worker did not build, run Actions, launch a browser, or capture screenshots. The two new 390×844 host cases must be run and checked by the root public runner; syntax/source verification is not a browser PASS.
- Whole N03 status remains **OPEN**; the six verified desktop host/viewport cases and all prior physics/timing proof are reused, not repeated.
