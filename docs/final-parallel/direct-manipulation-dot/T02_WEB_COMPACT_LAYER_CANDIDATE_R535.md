# T02 compact Web inspector/layer restore audit candidate (R535)

## Status
Isolated, fail-closed browser candidate only. No UI or model change is proposed here, and no T02 row or formal ledger was promoted.

- Repository: `riyuewuxing/PhysForge`
- Canonical source branch observed: `cloud/v4-direct-manipulation-dot`
- Exact candidate base: R535 `f544d6a2c31f44fbaba237c34b07409399d2b689`
- Isolated candidate branch: `cloud/v4-direct-dot-t02-compact-layer-r535`
- Script commit after first write: `dc848d5276b8ebb557fef829deb47dcbd17242b6`
- Final script cleanup commit: `f37fa8c3776c6e45a30dcbee13a10925f6f79a57`
- Final script: `scripts/audit-dot-direct-t02-web-compact-layer-r535.mjs`
- Final script blob: `09937973c56949187a4f13eb2add1afd718bbe01`
- The script pins the R535 T02 plugin/presets/engine, Web app/Stage/direct-controls, existing T02 view audit and audit helper.
- Only this script and this receipt are authored for the candidate. No product/shared host/CSS, other-lane UI, workflow, Actions, ledger, main or offline material is changed.

## Exact scope
One actual Web-only compact viewport, 1024×768 CSS pixels at DPR 2, and one existing deterministic classroom stock, `thermo-cycles-kinetic-md / md-fast-sample` (200-particle abstract box, fixed seed, initial speed scale 2). It measures the open Web parameter/readout inspector against the stage, then performs the native `histogramOrTrail` checkbox operation with a real trusted browser pointer.

At the same pre-established scroll position, panel/disclosure geometry, canvas rectangle and model-owned viewport readback, the runner must capture two matching settled samples for each of: visible layer, hidden layer, restored layer. It requires:
- real model state and t=0 remain byte-for-byte stable;
- the native target list changes only for the requested view layer;
- the raw canvas drawing buffer changes while hidden and returns byte-identically after restore;
- the input point is inside the viewport and truly hit-tests to its expected non-canvas layer label;
- actual trusted change events for both off/on;
- inspector/stage rectangle intersections are recorded as evidence, not dismissed as screenshot noise.

A measured compact inspector overlap is reported as `HOLD_COMPACT_INSPECTOR_OVERLAPS_STAGE` even if the layer hide/restore subgate passes. The runner will not claim a UI pass or attempt to fix the shared layout. It excludes offline/file, the immersive presentation, all other six T02 stocks, camera gestures, and all physics edits.

## Reused prior evidence; no duplicate immersive/offline work
- R146/R148, run `48052641134`, artifact `16164496108` (archive SHA-256 `e9cc015f312ee47f97fa000b9355b4693267037ba091cca45e35d167ddb20baf`): actual compact Web inspector/readout intersections were reported for all seven stocks; the compact overlap remained HOLD. This candidate refreshes only one row against the exact R535 host pins, not all seven.
- R153 run `48055791390`, artifact `16165152856`, and R157 run `48058289193`, artifact `16166398365`: earlier immersive same-camera candidates; these exposed harness/settling and composited-pixel issues, not proof of a product physics defect.
- R167 run `48061535529`, artifact `16167378545` (ZIP SHA-256 `742ab35dfdd9df6bd56f78967079ab6193be98fee0edd2419b6c758aaa464c79`, report SHA-256 `28480a09c5202b51017a0ea7e477edc2c3fe2cc49711eb47009e4fdbd6787e4b`): the immersive-Web raw drawing-buffer hide/restore gate passed for the two prior remaining rows, including `md-fast-sample`; its raw canvas before/restored SHA is `475db55e4961536cb151bd6c3139851ee834bb51d66e359887f258edd5a374d0`, hidden SHA `2f7c2628cf643d3074155fa621b6ac9a6263d5d7884ebe01b3269bf7fd4a7008`. It explicitly did not re-run the compact viewport and retained compact inspector overlap as HOLD. Those immersive results are reused, not repeated.

## Product-defect vs harness distinction
R146 already recorded an actual compact overlap; this candidate does not assume the old screenshot still describes the current UI. It remeasures current pinned DOM rectangles, hit target, scroll/canvas geometry, viewport and model readback. If rectangles still intersect, it reports the measured region as a current compact UI HOLD and retains the screenshots/raw hashes so the UI-owning lane can evaluate the actual layout. If an assertion fails before that, the report preserves which selector, hit, stable frame or canvas invariant failed; it does not relabel a stale selector or failed screenshot as a product physics defect.

## Checks here
- **PASS**: candidate branch/source readback and exact R535 source pins in the script.
- **PASS**: Node v24.22.3 `node --check --input-type=module -` on the exact GitHub-read-back script blob.
- **NOT_RUN**: browser, public runner, build, actual compact UI state, screenshots/artifact inspection, offline host, immersive rerun, and any hardware/device test.
- **HOLD**: no runtime result exists yet. Root owns integration and authorized public-runner execution; no A–G or whole-T02 signoff is claimed.

R540 integrates the verified isolated script for actual Compact Web-only execution. Existing file and immersive cases are not replayed.
