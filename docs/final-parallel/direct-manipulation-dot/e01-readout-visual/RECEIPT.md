# E01 · compact Web electric field readout clearance

**Verified for the 390×844 and 375×812 compact Web classroom stage only.** The complete blue `E = 4.45 V/m` stays on the reserved upper Canvas rail at the original **13 px**, both when the real q/m editor is open and closed. The other label positions, field geometry, actual q/m editor, camera, viewport and t=0 model readbacks match the baseline. The user-visible particle touch picker remains a separate [HOLD](../e01-touch-boundary/RECEIPT.md).

## What changed

The only product file is `simulations/em-electrostatic-field/plugin.ts`, blob `7260e4220855b7e937791301abf4429ff1280f2a`. Only a compact Web workbench uniform-mode initial frame can use the readout rail. The guard checks actual Web host/charge-editor bounds and legacy science-label geometry; when blocked it keeps the old label path rather than hiding or shrinking text. It retains the legacy positions of all other drawn labels. No desktop/file behavior, scalar ownership, shared Stage/picker/exporter code, physics path, other mode, main, private build, release or ledger entry was changed.

## Measured before and after

| Compact Web case | Before: changed glyph pixels under actual chip / editor | After |
|---|---:|---:|
| 390×844 closed (stock and short) | 138 of 281 | **0 of 275** |
| 390×844 open (stock and short) | 161 of 281 | **0 of 275** |
| 375×812 resized, open (short) | 160 of 282 | **0 of 279** |
| 375×812 resized, closed (short) | 119 of 282 | **0 of 279** |
| Restore/reset at 390×844 (stock and short) | 138 of 281 | **0 of 275** |

Same Chromium UA and actual renderer in all cases. The baseline proposed rail measured zero strong pre-existing ink, no other label and no actual host rectangle overlap in all 10 compact phases. The pass uses actual observed fillText pixel delta and composed host control rectangles, not a guessed font box or state-only test. Original picture review confirms full units visible, including while the editor covers part of the main stage. This does not certify the editor is clear of *all* other scientific marks.

All 14 audited 1440×900 Web and 390×844 / 375×812 disconnected-file states preserved the exact measured E label position/ink/occlusion, other scientific labels, camera, q/m control bounds and initial model readbacks. The default desktop and all ten file PNGs are byte-identical. Thirteen of the 14 full screenshots are byte-identical; Web desktop `restored` is the one unmatched full-PNG hash, with the measured view/control/canvas readouts identical. Existing E-label overlap in these legacy views intentionally remains; no clearance claim for desktop/file. The regenerated file HTML is 2,205,712 bytes, SHA-256 `d81b59410274e0ce65212aeed99cd5def9df9eb40cc23096e6b7785cf08f6590` (baseline 2,204,225 bytes; template code changed but legacy output checks are separately established).

## Exact provenance

- Baseline source `0dda32bcff75f06d7749693c90bf0855ea400035`, [public run 48299455141](https://github.com/riyuewuxing/PhysForge/actions/runs/48299455141) / artifact [16282681192](https://github.com/riyuewuxing/PhysForge/actions/runs/48299455141/artifacts/16282681192), ZIP SHA-256 reported by GitHub `b6637b2d16690f2f5cb60ecddeaf946e5cfb49166a93f730935852ac48d1803c`. [Baseline report](./0dda32bcff75f06d7749693c90bf0855ea400035/report.json) SHA-256 `ac2457e86f97408d461f0ed12d3cf0163b359f046b0870bdfbc68405fb6e2b0f`. Earlier run 48299083603 failed its pixel oracle and did not support clearance.
- Candidate source `2d861fe4bac527b2b08fc9a5faab41bcbfda224e` (same exact model blob as product commit `9511ba757f2630242cc1d980606e661fb4570781`), [public run 48300301706](https://github.com/riyuewuxing/PhysForge/actions/runs/48300301706) / artifact [16283195982](https://github.com/riyuewuxing/PhysForge/actions/runs/48300301706/artifacts/16283195982), ZIP SHA-256 reported by GitHub `2faad5889a4dbb442da8b5949f51e42590d6d2d52dd8d36aee94b55f3261acf0`. [Candidate report](./2d861fe4bac527b2b08fc9a5faab41bcbfda224e/report.json) SHA-256 `528dc8575b3a69da31a19e7089abfb1d08276004a9f53fc31002f295899568f2`. Standard Ubuntu public runner job 148290511217: Web and standalone typechecks, Web build, standalone export, Node syntax and actual browser visual step succeeded; **workflow headline red** for the inherited unit gate, not visual failure.
- [Unit comparison](./2d861fe4bac527b2b08fc9a5faab41bcbfda224e/unit-parity.json) SHA-256 `2eaf1ae521fbb857e315a689801d7dcfe5963952bedd4fd9719b80816ff27b49`: both files actually discovered (11 assertions). `direct-manipulation.test.ts` 5/5 passed and `oppositeDipolePresentation.test.ts` 3/6 passed on **both** exact baseline and candidate, with the same 3 failing assertions that expect only two handles where the now-existing initial-particle handles make four. Kept the unit job red and did not change or skip those assertions. No new unit failure was observed; no all-unit-green claim.
- Four exact 390×844 originals were directly checksum-verified against each report and visually reviewed through the normal GitHub connector; the full 24 PNGs per run are retained in the artifacts. ZIP CRC was not independently checked.

| Short classroom screenshot | Before | After |
|---|---|---|
| Closed q/m | [PNG](./0dda32bcff75f06d7749693c90bf0855ea400035/web-compact-short-closed.png) `4680d3a93a59bd536aa8fb2c6ea637ba553a132bc4c9f1a73a26cb172495294a` | [PNG](./2d861fe4bac527b2b08fc9a5faab41bcbfda224e/web-compact-short-closed.png) `45560b1d61b39940ffe002055bb1c97c36bf03ded8a95b653c70bb1aaf931a0e` |
| Open q/m | [PNG](./0dda32bcff75f06d7749693c90bf0855ea400035/web-compact-short-open.png) `be9cb0c5f9cbc41672fe321d8bd4feae01a8dc94089a1ff9f2c9b5dc1c47e4d3` | [PNG](./2d861fe4bac527b2b08fc9a5faab41bcbfda224e/web-compact-short-open.png) `489504a188e4aa20748e8f252f4b8ac927a62b732ae6447b657ea78cce67027f` |

The excluded model was absent from the sparse checkout and runner-only registry/catalog exclusion preceded dependency/build use. No physical tablet, other viewport, fullscreen, integrated Chat UI, full-model acceptance or release claim.
