# E10 single-loop offline scalar/readback audit (R495 candidate)

Status: **isolated audit candidate only; runtime NOT_RUN; no ledger or whole-model promotion.**

## Why this is useful and nonduplicative

At canonical R495 `50d44d629384f2d3c0dfc64e53092daf2b6bc3a6`, the direct preset ledger lists E10 as 1/9 scoped rows, with only `uniform-3d-helical-pitch` having a Web scoped pass; its file run is still NOT_RUN. `single-loop-biot-savart` and `finite-solenoid-3d` are NOT_RUN on both hosts. The prior E08/E10 handoff explicitly says the E10 3D ray-picker is not wired into ThreeStage and the authored 3D target oracle is not a completed browser gesture. This package does not claim or repeat that ray-picking work.

The missing standalone witness is a simple, safe, ordinary `single-loop-biot-savart` `file://` scalar/readback check. E10 already exposes the authored `currentI` parameter (A) and visible `|B|` output in the disconnected worksheet, and the offline canvas publishes the t=0 modeled vector state. The proposed test uses the real native keyboard range control to change current from +2.5 A to −2.5 A without starting time, then compares signed B and Lorentz acceleration to an independent 32,768-panel continuous circular Biot–Savart integral and $q/m(\mathbf v\times\mathbf B)$. It checks that reversing current reverses B and force while preserving |B|, speed, specific kinetic energy, and the initial state. The oracle intentionally differs from the product's 128-node loop sum.

## Candidate and ownership

- Isolated branch: `cloud/v4-direct-dot-e10-singleloop-file-r495`
- Exact product baseline: R495 `50d44d629384f2d3c0dfc64e53092daf2b6bc3a6`
- New file only: [scripts/audit-dot-direct-e10-singleloop-offline-readback.mjs](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-dot-e10-singleloop-file-r495/scripts/audit-dot-direct-e10-singleloop-offline-readback.mjs)
- Script commit: `9ec78bf5d70d6bf0efc5156286b3ad7f05b520ff`
- Script blob: `93355f0d373c61a807b052b361abc75a97ee17d6`
- Scope: exact one safe classroom stock, WebGL-independent standalone `file://` only; 1440×900; browser routes block external HTTP(S); the run preserves the offline HTML hash, canvas/page screenshots, native event trail, independent vector residuals and machine-readable report.

No model/product code, shared UI, workflow, ledger, or other model was changed. Exact GitHub script read-back passed `node --input-type=module --check`; the five exact-R495 source guards also pass in the read-only comparison. The audit additionally requires the final visible current label to show `−2.5 A` and the actual Lorentz-acceleration vector to reverse sign, not just the magnetic field. The offline export/build, browser runtime, screenshots, and artifact verification are **NOT_RUN** by this worker and must be run by the root's public workflow. Hardware, 3D ray picking, all nine E10 rows and formal A–G acceptance remain out of scope.
