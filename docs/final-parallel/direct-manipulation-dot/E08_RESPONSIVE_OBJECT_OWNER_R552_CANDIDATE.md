# E08 R552 responsive object-owner presentation audit candidate

Date: 2026-12-09 UTC  
Repository: `riyuewuxing/PhysForge`  
Candidate branch: `cloud/v4-direct-dot-e08-responsive-owner-r548` (branch was fast-forwarded before authoring to current canonical R552)  
Canonical baseline: `052e14c44397289dba96f104629982a251c5a77d` (R552)  
Candidate script commit: `c1445d0bdc8cb60af38a296fbc2b9d6f516fc851`  
Script blob: `b563d99c4aaa4527e13bc3d20e97d506852691c1`

## Why this is a separate gate

The exact R552 handoff says E08 is 7/7 paired while native responsive presentation/owner evidence remains outstanding. Current E08 rows in `PRESET_DIRECT_PROGRESS.tsv` all retain `OPEN_PRESERVE_EXISTING_EVIDENCE`; the paired native/input evidence is not a whole-model acceptance.

Reconciled and preserved:
- R447 run 48178846900 / artifact 16225382341 already proves the benign `multi-tap-dual-secondary` stock, trusted native turns edit, rejection of the off-grid attempt, and independent ideal RMS balance on Web and disconnected file. This candidate does not repeat that physics or edit.
- R541 run 48196977249 / artifact 16233802805 covers the then-tested zero-power, infeasible-request, and open-secondary scopes.
- R548 receipt blob `ba7ad70ae50297d962ce33bda14f52f78fca1933` records R546 run 48198484765 / artifact 16234163891 and completes the last two ideal line-input cases on both hosts. Those cases remain owned by the parent; this candidate never selects grid mode.
- Existing E08 object-local groups are the source, resistor, coils, loads, and switch, all owned by the `topology` layer. The model unit test checks actual diagram anchors in landscape and portrait. R552/R548 do not supply E08 normal/compact/4K presentation evidence.

## Narrow new audit

`scripts/audit-dot-direct-e08-responsive-owner-r552.mjs` selects only the already-paired ideal classroom preset `multi-tap-dual-secondary`, and captures normal 1440×900, compact 390×844 portrait, and 3840×2160 CSS viewports on both public Web and an independently exported `file://` fixture.

For each host/size it:
1. verifies the exact authored preset and unchanged (t=0);
2. measures the real canvas, responsive camera, and projected model bounds against the Web Stage safe rectangle or standalone canvas;
3. verifies all eight current native owner chips, readable labels, hit-tested centres, non-overlap, unclipped dimensions, and proximity to the exact model-authored source/resistor/coil/load/switch world anchors using the pinned `worldToScreen` transform;
4. opens (but does not edit) the actual native numeric (n_2) editor and verifies the authored value 2 and schema min/max/step/validity, then closes it with Escape;
5. on the normal viewport, toggles the actual `topology` owner layer off and on and verifies all eight chips hide/restore while the entire rendered parameter/readout/time frame stays identical.

Screenshots are SHA-256 recorded before assertions for all six viewports and the layer-off state. Web panel/file drawer closure in compact mode uses each host’s actual close/toggle control. File-origin browsing is network-disabled. No model, engine, UI, CSS, preset, tests, ledger, workflow, Actions, or shared files are edited by this candidate.

## Exact source pins

- E08 plugin: `470fe4b2e9050ad4ed29146d41372658c88b1bed`
- E08 engine: `bbc7a082c64e241e9f6af63e47b51323abbf34ff`
- E08 presets: `757c491ad6af99a9d036cd39951ed88ebc363ba8`
- E08 anchor tests: `2c3eb9942df183b7ec0ade953b0432450b5acabd`
- Web Stage: `43f77395234a3bdb571c3477398b4ff2d3c4c285`
- direct scalar owner component: `ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8`
- Web right inspector: `c5e93d85ab46b2ac8a8898e209e775639122d23e`
- shared stylesheet: `a50d601152c5f906aef2a2725f907eb4f9eb9ac1`
- SingleFileApp: `17ba8478d8d4fa1bd1b91c08e1475a0bc3332cbf`
- standalone exporter: `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`
- `worldToScreen` implementation: `fd2964fd757e77b2473f167a4df79a81a3540832`
- visual audit browser/server helper: `d16be8bfe52288d66dd30804c570b8ebee7d2c45`

R551 changed SingleFileApp only in E06-specific standalone pointer/camera code. The E08 transformer slice, rendered datasets, and direct scalar setup compared identical with R548; the candidate pins the R551 blob. R552 changed no E08 product paths.

## Status and limits

- Remote script read-back SHA matches the committed blob; Node ESM syntax check: **PASS** (exit 0).
- Actual Web/file browser run, screenshots, exported fixture, TypeScript build, tests, and Actions: **NOT_RUN** by this worker; no workflow was created or dispatched. Parent will integrate and run the candidate. Do not report a presentation pass until actual reports/artifacts are checked.
- The script checks responsive initial fit/owner layout, not pan, wheel zoom, pinch, or reset. No E08-specific camera-gesture evidence was found in the reviewed E08 R447/R541/R548 receipts. Record E08 camera gesture/reset as a separate **NOT_RUN** gate; do not infer it from initial fit.
- No physical transformer, electrical circuit, grid, high-voltage apparatus, hardware, or real device is exercised. Full E08 direct-specialty/model acceptance remains **OPEN** pending the parent’s strict review.

