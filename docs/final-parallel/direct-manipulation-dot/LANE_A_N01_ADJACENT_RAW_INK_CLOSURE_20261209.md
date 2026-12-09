# Lane A N01 adjacent raw-ink closure — 2026-12-09

## Result

The approved stock N01 visible-light same-frequency case now clears its raw-canvas ink gate at the exact 390×640 viewport and the tested adjacent sizes 389×640, 391×640, and 390×641 on both Web and disconnected HTML. The previously measured one-pixel Web overlap was fixed locally in the N01 plugin and rechecked with the existing negative-size boundaries and B4 cap gate. This is scoped evidence, not a full-model signoff or ledger/count promotion.

## Measured issue and scoped change

The earlier R23 diagnostic found science ink under the top edge of the Web editor at page y=384 (canvas-local y=275; DPR-2 backing row 550). At 391×640, source/cathode/reference editors overlapped respectively 6/6, 16/19, and 19/22 bright/colored pixels. At 390×641 the counts were 6/8, 16/18, and 19/22. The Web 389×640 control and all disconnected-file rows had zero. These pixels were on the editor’s top border, not clipped title text.

The model-local product commit `b2092ab3ffca7b121e717a61390cc1e642cb99fd` changes only `simulations/modern-photoelectric-compton/plugin.ts` (blob `d1a05278b26f4d1b16961db457568936e1659f2b`). For the existing approved 405 nm sodium same-frequency-bright preset, the compact Web owner editor starts at local y=276 instead of y=275; its bottom remains y=350. Other stocks retain y=275 and the disconnected-file layout remains at y=320..395. No physical parameter, preset, shared UI, canvas, or simulation-timing value changed. Open/close and presentation-exit assertions preserve the authored preset state and do not apply a parameter.

## Exact public-runner replay

- Evidence/test commit: `731ff0a0841331536c21f021907d3084a1baecaf`, parent `b2092ab3ffca7b121e717a61390cc1e642cb99fd`. It adds only the R24 workflow and audit script.
- Public GitHub Actions run: [48304772710](https://github.com/riyuewuxing/PhysForge/actions/runs/48304772710), head SHA `731ff0a0841331536c21f021907d3084a1baecaf`, job `148306155363`; conclusion `success`. The sparse-exclusion/temporary registry and catalog-removal assertion, frozen install, native file preflight, both typechecks, Web build, exact/adjacent replay, negative controls, B4 gate, and artifact upload all completed successfully.
- Artifact `16285063447`, `dot-direct-n01-exact-adjacent-negative-b4-r24`, 31,362,113 bytes; SHA-256 `c55e5f516752694cb178699a5f5020c1926568a3027824ad0d79f18a6d7f4582`.
- Browser: Chromium 158.0.8127.88. The same default browser natively loaded the offline `file://` fixture; no browser flags or policy changes were used.
- Exact/adjacent report SHA-256: `b59e24bf9ada84b4a55a2485bdc806d042152d9a0c059341001cd0c8ac7a0a88`. All eight Web/file viewport rows passed. Every row reported the full N01 title visible, all three owner groups operable, all five native labels and controls visible by scrolling, and zero bright/colored pixels in both the closed-owner and open-editor raw-canvas samples. The stock values and pre-run time-zero state remained unchanged after each owner interaction.
- Web canvas boxes were x=1,y=109 with widths 389/390/391 and heights 350 (390×641: 351). File boxes were x=11,y=236 with widths 369/370/371 and heights 395 (390×641: 396).
- HTML export: 2,186,668 bytes; SHA-256 `2c7a2407d45374122dd00e0b17581680ef4a55179d39f6159140522c85abd11c`.
- The runner archived per-owner/opened and stage-owner PNGs; their filenames and SHA-256 values are in the report and artifact. The raw-canvas pixel sampler was inspected through the emitted measurements. I did not independently open the PNG files in an image viewer.

## Negative-size and B4 guards

The original placement negative controls passed at 390×844 and 1440×900 on Web and file. All four rows had `matchesExact390x640CanvasBox=false`, `matches390x640SpecialPlacement=false`, and all three owners reported `targetPlacementCoordinateMatches=false`. Negative-report SHA-256: `b2c9a3a5a6a2717a5d958298e66e1e695107be0095a67c586140f2cad9e7df1e`.

The exact R678 two-output B4 gate passed against the unchanged exporter blobs (`SingleFileApp.tsx` `3aad5d21327169aa22163fa3553b8f52c4a504d3`; `export.mjs` `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`). Both outputs remained below the hard 2,500,000-byte cap:
- `builder-mechanics-lab / elastic-equal-mass`: 2,499,728 bytes; SHA-256 `76f6ffad54a0775b0fa4fcb8095eec6ca9387f76162b1efe36d8789ffbf2468c`.
- `builder-mechanics-lab / inelastic-collision`: 2,499,729 bytes; SHA-256 `1909941aa959f6143cabdd12459a59a0f701090302b5ef15f537c25dfc249257`.

## Earlier diagnostic receipts

- R22: run `48301829964`, artifact `16283881272`, ZIP SHA-256 `1c35da2a894c81c56d7f73bd43989e03bbb1ed0a1c7b809ed447d152a72f1c2b`.
- R23: run `48303414796`, artifact `16283348515`, report SHA-256 `e4e2957687e70d298a3ce180bfee71770361c13e1dfadf7ae3faa07d14627a8f`, ZIP SHA-256 `861227a6f3b16d309fa356b71139069f76fc4fb64cd2ba3416920a8813183ce3`.

## Branch boundary

This receipt is committed only on `cloud/v4-direct-codex-strict-closure`. At verification, its product/test head was `731ff0a0841331536c21f021907d3084a1baecaf`. The authorized direct target branch was read-only at `e7a1eac7fdf16d193843922c3cc1b49e1558b22f`; it had advanced five commits beyond `f13fd5fc85ba3b05814017ebd4ea2b5b211477ef`. Its N01 plugin blob was still `c8ad892c387c344cfce75f1ab6d541c7d2941da8`, while the pinned exporter dependencies above were unchanged. No write/adoption was made to the direct target because the active instruction forbids another target-branch write without review.

The workflow kept the strict sparse patterns `/*` and `!/simulations/stse-em-launch-regen-brake/`, `core.sparseCheckoutCone=false), confirmed S03 was absent, and temporarily removed only the registry/catalog entry for the public build. No S03 content was opened or built. No formal ledger or count was changed; the historical 31/42 and 225/256 remain untouched.
