# N01 validated product adoption receipt — 2026-12-09

## Adoption

The validated N01-only plugin change is now on `cloud/v4-direct-manipulation-dot` at `b967c00748ff5d50ee9fe7f7327e4a253940eadf`. Its sole parent is `e7a1eac7fdf16d193843922c3cc1b49e1558b22f`; its sole changed path is `simulations/modern-photoelectric-compton/plugin.ts` (6 additions, 3 deletions). The adopted blob is exactly `d1a05278b26f4d1b16961db457568936e1659f2b`, previously validated in product commit `b2092ab3ffca7b121e717a61390cc1e642cb99fd`. That source commit changed only this plugin from the target’s prior `c8ad892c387c344cfce75f1ab6d541c7d2941da8` blob. The target branch head was checked as `e7a1...` immediately before the guarded, non-force update; independent post-update read-back confirms `b967...` and the adopted blob.

## Prior evidence reused

Public exact/adjacent browser replay remains run `48304772710`, test head `731ff0a0841331536c21f021907d3084a1baecaf`, artifact `16285063447`, ZIP SHA-256 `c55e5f516752694cb178699a5f5020c1926568a3027824ad0d79f18a6d7f4582`. The test head pins product commit `b2092ab3ffca7b121e717a61390cc1e642cb99fd` and product blob `d1a05278b26f4d1b16961db457568936e1659f2b`. Exact/adjacent report SHA-256 `b59e24bf9ada84b4a55a2485bdc806d042152d9a0c059341001cd0c8ac7a0a88`; negative-size report SHA-256 `b2c9a3a5a6a2717a5d958298e66e1e695107be0095a67c586140f2cad9e7df1e`. The replay passed 389×640, 390×640, 391×640, and 390×641 on Web and disconnected HTML, with full title/labels, all three real owner controls, unchanged authored state, and zero bright/colored raw-canvas pixels beneath closed owners or open editors. It also passed 390×844 and 1440×900 negative controls on both hosts. The R678 B4 outputs were 2,499,728 and 2,499,729 bytes, each within the 2,500,000-byte hard cap. No rerun was needed because the compared runtime dependencies below byte-match.

## Compatibility proof

GitHub compare reports `f13fd5fc85ba3b05814017ebd4ea2b5b211477ef` → `e7a1eac7fdf16d193843922c3cc1b49e1558b22f` as exactly five commits ahead and zero behind. Their complete changed-file set is confined to these other model/test paths: capacitor-Millikan local shelf/layout/plugin; error-lab compact graph helper/test/plugin; LC-RLC plugin; kinematics-chase plugin; electrostatic-field presentation test/plugin. None changes N01, shared stage/direct-control renderers, Web entry/CSS, packages/lockfile, registry/catalog, or exporter.

Blob SHAs below were independently fetched at both the exact R24 test baseline `731ff0a...` and direct target `e7a1eac...`; each pair matched:

- N01 input/catalog: engine `c2924d592167ef34a0301fdd9315ac32c9169b5f`, registry `00f64f7a0fd62fdb4bcd63bc49049765ae568b23`, catalog `58e6085946fc267ab07559ff6f7de0a23daf90e4`.
- Direct/browser rendering: `DirectScalarControls.tsx` `d945bda06657007561fe8df7c890d5403dbf86a3`; `SimulationStage.tsx` `93f8643189ac67289b023a465b6768d25eb6dd9b`; `DirectSpatialInputs.tsx` `75fd8ef7cfef8b1ce07933057b77d306129c657d`; `ThreeStage.tsx` `cdfa1489a99598aef0944d9c22c0537cb26382f7`; `ViewportController.ts` `caa92a4ebc74fe4be45a8c5e109e1f876a27c17b`; sim-SDK `controlHandles.ts` `27fb029fe8df212b028ec4f9c239353bfa63d46b`; `RightControlPanel.tsx` `c5e93d85ab46b2ac8a8898e209e775639122d23e`; `directObservation.ts` `cda14e1ca7ac813ab59b9b37b2cb5391b3877dec`.
- Web entry/render assets: `index.html` `7b3baffe7a9627fb1306b9d4cc3b36715e4b061e`; `main.tsx` `2ced7084077594f0f6b0d9e4fe53c34b221efc79`; `App.tsx` `474fb402dd40d8d87cb23c1f59dbfb0173e62480`; `index.css` `a50d601152c5f906aef2a2725f907eb4f9eb9ac1`; `secondary-reference.css` `ebe73158612a3585867ba4cdc9eaaf87552b9310`; font CSS `351a1b1b6e8e85773ec64f196cfaee8f591aa2f1`; Vite config `3c3ab83a94654fc67c346c4bc98f13e2d11beae7`.
- Build/runtime manifests: root package `5a081f64af07ef1e07b9082db3aae743daece39e`; pnpm lock `6dddf59a57557fb66e040ae4a11099a5794f7b9b`; Web package `d8daa8ee7c97f9e3d3ff27389105b0dc4be76912`; sim-SDK package `3b079546f0cad19e5f538fddb4b0c3ae8120108e`; single-file package `fbd199d834391e0b58b32aa9d12ba30bb269bad9`.
- Exporter dependencies: `SingleFileApp.tsx` `3aad5d21327169aa22163fa3553b8f52c4a504d3`; `export.mjs` `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`. These match the tested exporter and R678 cap gate.

The product patch is limited to the existing compact N01 Web owner-lane top coordinate for the approved same-frequency bright preset. The preset, physical parameters, time-zero state, other N01 modes, file layout, shared UI, and exporter remain unchanged.

## Scope

Adoption was one ordinary fast-forward commit with `[skip ci]`; no additional public build was run because the exact relevant dependency blobs and test inputs matched. No main/deploy/release, formal ledger, or count promotion occurred. The prior 31/42 and 225/256 totals remain historical and unchanged. The strict-closure branch remains the evidence home; the direct branch contains only the single validated product commit above.
