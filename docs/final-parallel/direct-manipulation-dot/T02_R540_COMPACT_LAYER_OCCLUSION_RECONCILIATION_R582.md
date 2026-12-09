# T02 R540/R543 compact overlap evidence reconciliation

**Review base:** exact R582 `ad3a9c00bbf7de4c2702cea04866ef2bb25c9da5`.  
**Scope:** read-only evidence reconciliation for `thermo-cycles-kinetic-md`; no runtime, product, UI, ledger, workflow, or formal-acceptance changes.

## Exact case, viewport, and provenance

R543 points to public R540, run [48197364798](https://github.com/riyuewuxing/PhysForge/actions/runs/48197364798), source `64044a16fecc7342af0888acbe0713ba05d83d83`, artifact `16234935687`. GitHub artifact metadata gives `created_at=2026-12-09T00:36:37Z`, ZIP SHA-256 `978dff5f6ffe7230a8c771fb81fff09fc01bf90a2500c16b1c2dbace91a89bd4`; the R543 receipt records report SHA-256 `f37d945ed205895bfdf497b23def9851feac75a8042e50eb6243e334d588be3d`. The workflow log emitted the compact HOLD result at `2026-12-09T00:36:35.4840591Z`; upload finalized at `2026-12-09T00:36:37.5111712Z`.

The pinned test source is `scripts/audit-dot-direct-t02-web-compact-layer-r535.mjs` (blob `09937973c56949187a4f13eb2add1afd718bbe01`). It selects only `md-fast-sample` in `kinetic-md-box`, with authored `particleCountN=200`, `brownianPollen=false`, `seed=20261122`, `mdSpeedScale=2`; it opens the `histogramOrTrail` layer/readout. The captured case is **Web, 1024×768 CSS, DPR 2**.

At the result timestamp above, the report’s measured rectangles were:
- Canvas: `(x=53,y=63,w=972,h=706)` CSS px.
- Open panel: `(808,71,200,684)`; readouts: `(821,390.328125,174,363.84375)`.
- Geometric intersections: panel/canvas `136800` CSS px²; readouts/canvas `63308.8125` CSS px². The script labels any positive rectangle intersection `HOLD_OPEN_INSPECTOR_OVERLAPS_STAGE`; this is a **geometry rule**, not a physical-foreground detector.

The R543 receipt records seven matched screenshot files and names `web-compact-inspector-open.png` as the measured view. It records the stable pre/restore drawing-buffer RGBA digest `a007c7da078b2a78f67bcb3e75d1b2c9871ea7c59db33397b5753d6da05ce83b`, with distinct hidden-layer digest `e486735c65c7c163eda8ff94c431aae6d62bfde24f5fa8b42032be60e1b402b8`; the layer operation preserved the camera and model state. R543’s final R546 section reports a prior region inspection of this same `md-fast-sample` screenshot: no pixel exceeded RGB 27 in the inspector footprint (device-pixel bounds x=1510–1910, y=16–1384), and the brightest foreground was left of that footprint.

## Interpretation and limits

For **this one historical `md-fast-sample`, 1024×768/DPR2 Web frame**, R546’s recorded pixel threshold supports “the measured DOM intersection covered dark background, not detected bright foreground.” It does **not** turn the R540 geometry HOLD into a pass, prove the absence of every low-intensity/dark particle pixel, or establish other states/viewports.

I did not extract/open the artifact ZIP in this read-only review. Accordingly, I have **not freshly inspected** `web-compact-inspector-open.png`; the exact per-PNG SHA and the screenshot’s individual capture timestamp are not stated in the accessible R543 note/log. The exact independent evidence available here is the committed receipt, R540 test source, workflow log timestamp, artifact metadata/ZIP digest, report digest, and reported raw-buffer digests above. No new image/runtime evidence is claimed.

## Current-source and completion check

At R582 the T02 model ledger row is `thermo-cycles-kinetic-md 7 7 7 0 OPEN`; its seven authored rows are paired Web/file `SCOPED_PASS`, but whole-model acceptance remains `OPEN`.

Read-only comparison of R540 pins with R582:
- T02 plugin `5764fe664dabf104a7e9e2d504113b683d4699ca`, engine `68edea7db30692a3ba3a703141043ddb2ce42839`, presets `26f5992a91e2abe583b332399dad478ff8905d57`, and App `474fb402dd40d8d87cb23c1f59dbfb0173e62480` are unchanged.
- The shared Stage changed from R540 `43f77395234a3bdb571c3477398b4ff2d3c4c285` to R582 `43c34a5b73562a10deafb287bf4f6117ae073691`; shared scalar-controls changed from `ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8` to `b40263d01934b2bb817f322bb8284c83c569ff0f`. Therefore R540’s composite layout evidence is historical for its pinned shared UI, not a requalification of current R582 layout.

The R543 receipt also says R146 had already measured the compact geometric overlap across all seven T02 stocks, and cites R167 immersive raw-layer evidence only for `rect-pv-thermo-cycle` and `md-fast-sample`. I found no independently evidenced model-local defect outside the shared panel/Stage overlap. I do not recommend another pre-fix viewport run in this package: it would repeat the shared geometric issue, while T02’s seven physical/direct rows are already paired. If the shared UI owner changes placement, that changed host needs its own current-source visual requalification; this note grants no credit for it.

No new test or screenshot was run. No formal ledger, shared UI, model/plugin, workflow, or main-branch files were changed.
