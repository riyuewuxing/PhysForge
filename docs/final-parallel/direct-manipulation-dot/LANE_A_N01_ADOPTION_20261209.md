# Lane A N01 product adoption receipt — 2026-12-09

## Target-branch adoption

- Authorized target branch: `cloud/v4-direct-manipulation-dot`.
- Precondition head: `7c15d83a0d898798d590fa0aa914c2d84d22672d`.
- Adopted product commit: [`f13fd5fc85ba3b05814017ebd4ea2b5b211477ef`](https://github.com/riyuewuxing/PhysForge/commit/f13fd5fc85ba3b05814017ebd4ea2b5b211477ef).
- Parent read back from GitHub: `7c15d83a0d898798d590fa0aa914c2d84d22672d`.
- Commit message: `fix(physforge): adopt N01 exact-canvas owner lanes [skip ci]`.
- Ref update was a non-force fast-forward with `expected_sha=7c15d83a0d898798d590fa0aa914c2d84d22672d`.
- Final target head read back: `f13fd5fc85ba3b05814017ebd4ea2b5b211477ef`.
- Independent commit readback shows exactly one changed file: `simulations/modern-photoelectric-compton/plugin.ts`. Its blob is the tested final `c8ad892c387c344cfce75f1ab6d541c7d2941da8`.
- No workflow run was created for this commit; validation below was reused because the exact product and host dependencies match. No force update, merge, CI bypass, deployment, or release occurred.

## Compatibility preflight

Immediately before adoption, target head and relevant blobs were checked:

| Path / item | Target pre-adoption value | Validated value |
|---|---|---|
| N01 plugin | `da61c921366bfa33a3d045241fefe33f33000677` | final plugin `c8ad892c387c344cfce75f1ab6d541c7d2941da8` |
| Web `SimulationStage.tsx` | `93f8643189ac67289b023a465b6768d25eb6dd9b` | `93f8643189ac67289b023a465b6768d25eb6dd9b` |
| Offline `SingleFileApp.tsx` | `3aad5d21327169aa22163fa3553b8f52c4a504d3` | `3aad5d21327169aa22163fa3553b8f52c4a504d3` |
| `singlefile-exporter/export.mjs` | `0e8099e5bec793ccf75c72a2d57f983a6eec17bc` | `0e8099e5bec793ccf75c72a2d57f983a6eec17bc` |

The target-old-plugin → tested-plugin unified diff was reviewed before replacement. It changes only the N01 owner-lane function and exact preset/canvas placement; no engine, other model, shared host, exporter, or unrelated plugin path is in the commit. The earlier failed host-context draft `5fe69a69d2ff5cc7f5749bb5bb065c67572e0d0e` was not cherry-picked or included.

## Reused public evidence

The tested product source is commit `fcb6a192de9495a49eca3531aedb49e31b9667c4`, plugin blob `c8ad892c387c344cfce75f1ab6d541c7d2941da8`.

- Exact 390×640 Web and disconnected-host pass: [public run 48293870482](https://github.com/riyuewuxing/PhysForge/actions/runs/48293870482), test SHA `89201b8a0373d0ab9048f25910b71a07f03aad3a`, artifact [16279617499](https://github.com/riyuewuxing/PhysForge/actions/runs/48293870482/artifacts/16279617499). N01 HTML: 2,186,662 bytes; SHA-256 `5823e3557335991a1cc919bc8635ec8bf262b9075a8fe57b00e08607bf5916a8`.
- Negative controls and B4 gate: [public run 48296871618](https://github.com/riyuewuxing/PhysForge/actions/runs/48296871618), test SHA `509f528d6a785ef4e00eef89d581c3491ba228db`, artifact [16280542831](https://github.com/riyuewuxing/PhysForge/actions/runs/48296871618/artifacts/16280542831), archive digest `sha256:928ea0c81c9db655309ab0bbbea7b879dacb7667967b7943ca83745c10038a77`.
- All four real browser rows passed: Web and native `file://`, each at 390×844 and 1440×900. All three controls hit/open/read/close; their positions did not match the 390×640 lane signature. Native file preflight was `NATIVE_FILE_URL_ALLOWED` with default Chromium, no policy changes.
- The exact R678 two-output B4 guard passed at the unchanged 2,500,000-byte ceiling: 2,499,728 / 2,499,729 bytes, with 272 / 271 bytes remaining. Exporter and SingleFileApp blobs match the compatibility preflight above.

The detailed negative-boundary measurements and image hashes remain in the strict-branch [guard receipt](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-codex-strict-closure/docs/final-parallel/direct-manipulation-dot/LANE_A_N01_NEGATIVE_BOUNDARIES_B4_GUARD_20261209.md).

Counts remain 31/42 whole and 225/256 paired. No ledger or formal count promotion, main, Chat UI, deployment, or release was touched.
