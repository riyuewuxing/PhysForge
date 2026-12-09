# M10 R652 file-origin popup / native-field candidate — NOT RUN

## Scope

One existing approved **static normalized binary classroom snapshot** only: model `astro-orbital-mechanics`, preset `binary-lagrange-roche`, actual offline `file://` host at 390×844. This candidate checks opening and Escape-canceling the existing local owner without editing any field, activating Apply, changing parameters, playing, stepping, or testing dynamics. It does not touch other presets/modes or the product, UI, workflow, ledger, or formal acceptance state.

Candidate harness: `scripts/audit-dot-direct-m10-file-popup-r652.mjs`.

## Why this is distinct from prior evidence

- **R604** was the exact one-preset compact static M10 run [48207990252](https://github.com/riyuewuxing/PhysForge/actions/runs/48207990252), source `fcaaeb2e993e422ffadaa627f68c375990e79400`, artifact 16238118255. Its scoped receipt records 390×844 Web/File idle originals, an at-rest read-only owner, and unchanged initial scene/camera. The pinned R604 harness `scripts/audit-dot-direct-m10-static-compact-r8.mjs` blob was `fd04f9a154fb3dc4b8c2b16308889e4c6003c337`; its comment and assertions explicitly do not open the local editor. R607 records the archived ZIP SHA-256 `757c2e4ec6c043534c5012aa57d8635470a71be8c0572dae4205f832aad5d0fd`, scoped report SHA-256 `a7f36caadabb13a73e9dbe3cef04b6ae18a92b3c45586717a87f59bf657c3817`, and exact disconnected HTML SHA-256 `b17a69a30ecf033aa793e96228d6e59a2520eb173f35824a4e3e1124e51b0102` (2,199,302 bytes). Thus the at-rest idle owner view is reused, not repeated.
- **R619** was the compact Web-only owner/editor proof [48210685791](https://github.com/riyuewuxing/PhysForge/actions/runs/48210685791), source `b8dddf7e5d952ce036acf558c8e83a56e6c60a92`, artifact 16238574973 (`dot-direct-m10-view-lane-web-r619`, still listed and `expired=false` when queried on 2026-12-09). R621 records archive SHA-256 `096a1f926c0e77b1625b26a53911a30884fc0bf138db8af73ce192accd87ce3e` and report SHA-256 `647a4c890ef744b9eb67f4e63882ec6f4214c3c20789f3ab993b57b1201e3673`. The executed host loop in exact harness blob `90041f123125f2d0840baa0462ad26f15b922bf7` is `['web']`; although helper code has a File branch, that run did not exercise it. R621 explicitly says File remained unchanged.
- Therefore the remaining scope is specifically **current File-origin open-editor clearance and keyboard field reach**; neither prior receipt opens the File editor. It is not another Web, idle-owner, or physical run.

## Candidate behavior and readbacks

The harness pins the current R652 M10 product sources and exact exporter/browser helper blobs, exports only the named preset, and loads it offline as a true `file://` document. It records the actual owner/editor/field rectangles and center-hit targets; compares underlying canvas pixels before/open/after Escape; measures non-background canvas paint under the idle owner and open editor (including figure, captions, grid, or other marks); checks the existing three native fields are reachable by trusted Tab navigation without activating their Apply buttons; and checks Escape returns focus to the owner while the static sample-time, available canvas-state payload, and canvas pixel checksum remain unchanged. It captures the owner, open-editor, and restored originals with hashes for review.

The pixel metric uses the dominant border color as a conservative background estimate. It reports all non-background canvas paint under a measured box, not a semantic classifier that can distinguish a figure label from a grid mark. A nonzero result should remain a visual HOLD for root review, not be generalized to whole-M10 signoff.

## Exact pins

- Review/base source: R652 `6b5402500fd60fa5b7bf77359c82bd1c392f0ef0`.
- M10 plugin at R652: `simulations/astro-orbital-mechanics/plugin.ts`, blob `77c3ad43170d8e576f9777330d7acf66bcb67b1a` (same exact plugin blob as R619).
- Standalone host at R652: `apps/singlefile-exporter/src/SingleFileApp.tsx`, blob `1491b3c5ae0c6b81035507f8af222eb009866602` (same at R604, R619 and R652).
- Exact single-file exporter: `apps/singlefile-exporter/export.mjs`, blob `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`.
- Browser launch helper: `scripts/visual-audit.mjs`, blob `d16be8bfe52288d66dd30804c570b8ebee7d2c45`.
- R604 M10 plugin blob was `9cd24785f5c2f01500a4f6b3cf9827fbb76a3090`; the M10 plugin changed by R619 but is unchanged between R619 and this R652 base. The proposed runner therefore verifies the exact current R652 File fixture, rather than assuming R604's rendering still applies.

## Execution status

**Prepared only; browser/runtime NOT RUN.** The exact candidate script passed Node syntax checking via `node --check --input-type=module` on 2026-12-09; no exporter/build, browser, Actions workflow, parameter edit, step, or playback was executed. No screenshot, report artifact, or acceptance claim has been generated. Root owns integration and any actual public-runner verification.
