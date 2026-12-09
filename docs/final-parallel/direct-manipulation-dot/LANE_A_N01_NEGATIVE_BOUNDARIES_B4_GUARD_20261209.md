# Lane A N01 negative-size boundaries and B4 cap guard — 2026-12-09

## Public runner and exact source

- Isolated branch: `cloud/v4-direct-codex-strict-closure`; runner checkout / test SHA: `509f528d6a785ef4e00eef89d581c3491ba228db`.
- [Public run 48296871618](https://github.com/riyuewuxing/PhysForge/actions/runs/48296871618), run 1, completed **success**. Every job step passed.
- Artifact [16280542831](https://github.com/riyuewuxing/PhysForge/actions/runs/48296871618/artifacts/16280542831), 21,843,789 bytes; GitHub digest `sha256:928ea0c81c9db655309ab0bbbea7b879dacb7667967b7943ca83745c10038a77`.
- Tested product commit/blob: `fcb6a192de9495a49eca3531aedb49e31b9667c4` / `c8ad892c387c344cfce75f1ab6d541c7d2941da8`. N01 negative-control report SHA-256: `6ace8a524156a9abf35102f62b6b315b475f1790e7a8dd2911476c3b5516890a`.
- Runner: public GitHub-hosted Ubuntu, Chromium `158.0.8127.88`. Strict non-cone sparse rules `/*`, `!/simulations/stse-em-launch-regen-brake/` and temporary registry/catalog removal passed before install/build; S03 remained absent. No browser policy or launch flags were changed.
- The already-green 390×640 case was not replayed. This run only measured 390×844 and desktop at each real origin.

## Genuine Web and disconnected-HTML negative controls

All four rows used the one approved `photoelectric-same-frequency-bright` preset: 405 nm, Na, source intensity 3, anode voltage 2, reference enabled at 405 nm and intensity 1. Each group’s real center hit resolved to that owner; the editor opened, exposed the original value, and Escape closed it. Presentation exit preserved the authored state at `t=0`; no value was applied. In each row the canvas dimensions and all three measured chip origins differ from the pinned 390×640 lane signature.

| Host and size | Measured canvas box | Source chip relative to canvas | Cathode chip | Reference chip | Owner checks | Screenshot SHA-256 |
|---|---|---:|---:|---:|---|---|
| Web 390×844 | x=1, y=109, 390×518 | 18,217 (value 3) | 18,56 (Na) | 271,83 (value 1) | 3/3 true center hits; all 3 target-lane matches false | `def6e75499c0134aba44ecf06f6644cd94452bea10d5c8afd602b4538c499bbc` |
| Web 1440×900 | x=1, y=78.94, 1089×741 | 182,307 (value 3) | 287,138 (Na) | 948,272 (value 1) | 3/3 true center hits; all 3 target-lane matches false | `e2677de9811a3abd7d85d8d5cd91b9d2c14a4e2e704633c8c6d742a620c82402` |
| Disconnected file 390×844 | x=11, y=236, 370×599 | 18,251 (value 3) | 17,38 (Na) | 251,95 (value 1) | 3/3 true center hits; all 3 target-lane matches false | `88d66ba1d902856537156d40c890e474beed04fad6ba0d7f1e0ecef002166b21` |
| Disconnected file 1440×900 | x=11, y=72, 1100×819 | 154,341 (value 3) | 268,157 (Na) | 981,303 (value 1) | 3/3 true center hits; all 3 target-lane matches false | `145357b0e107c0cb1c2014e461b3e471de6b82e9345ace14ffaae195e506be70` |

The same default Chromium passed native `file://` preflight with `NATIVE_FILE_URL_ALLOWED`; the offline page loaded locally. Generated N01 standalone HTML was 2,186,662 bytes, SHA-256 `5823e3557335991a1cc919bc8635ec8bf262b9075a8fe57b00e08607bf5916a8`.

## Exact two-output B4 hard-cap regression

The runner reused the exact R678 size-only script (blob `0567eb054b2555b47d5c09461c6770d6e0e0b1fb`), two approved `builder-mechanics-lab` presets, unchanged 2,500,000-byte hard cap, current SingleFileApp adapter blob `3aad5d21327169aa22163fa3553b8f52c4a504d3`, and exporter blob `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`. Both exact outputs matched the previously observed byte sizes and passed:

- `elastic-equal-mass`: 2,499,728 bytes, 272 bytes below cap; SHA-256 `76f6ffad54a0775b0fa4fcb8095eec6ca9387f76162b1efe36d8789ffbf2468c`.
- `inelastic-collision`: 2,499,729 bytes, 271 bytes below cap; SHA-256 `1909941aa959f6143cabdd12459a59a0f701090302b5ef15f537c25dfc249257`.

No threshold, exporter, shared UI, or B4 source was changed.

## Product-only integration list

The N01 source history has two commits, each changing only `simulations/modern-photoelectric-compton/plugin.ts`:

1. [`5fe69a69d2ff5cc7f5749bb5bb065c67572e0d0e`](https://github.com/riyuewuxing/PhysForge/commit/5fe69a69d2ff5cc7f5749bb5bb065c67572e0d0e) — initial file-host draft. It depended on host `file-origin` layout context that N01 does not pass; public run 48293373912 remained HOLD. Do not adopt this draft by itself.
2. [`fcb6a192de9495a49eca3531aedb49e31b9667c4`](https://github.com/riyuewuxing/PhysForge/commit/fcb6a192de9495a49eca3531aedb49e31b9667c4) — corrected exact measured canvas-size placement, scoped to the approved stock; the tested final plugin blob is `c8ad892c387c344cfce75f1ab6d541c7d2941da8`. This is the validated product result.

The final product-only change relies on the existing host viewport plumbing; no new runtime, exporter, engine, or UI dependency was added. The existing host baselines checked on this branch are Web `SimulationStage.tsx` blob `93f8643189ac67289b023a465b6768d25eb6dd9b`, disconnected `SingleFileApp.tsx` blob `3aad5d21327169aa22163fa3553b8f52c4a504d3`, and single-file exporter blob `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`. For a clean product integration, carry only the two reviewed N01 plugin diffs or materialize the final plugin blob as one product-only change; leave this branch’s runner, B4 test copy, artifact receipts, and docs out of the product adoption.

Counts remain 31/42 whole and 225/256 paired. No formal ledger promotion, direct target branch update, main merge, deployment, or release was made.
