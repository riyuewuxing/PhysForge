# E08 / E10 direct-manipulation package handoff

Date: 2026-12-08 UTC  
Repository: `riyuewuxing/PhysForge` (public)  
Branch: `cloud/v4-direct-dot-e08-e10`  
Base observed: `ef2ee7efb68f4a52a7232e375f440e875a807423`  
Latest code/test checkpoint before this receipt: `e3c189ada3643f121eb40b56abc868d8f8138954`

## Scope and file ownership

Only the assigned E08/E10 simulation directories and this uniquely scoped receipt were changed:

- `simulations/em-transformer-grid/plugin.ts`
- `simulations/em-transformer-grid/directScalarGroups.test.ts`
- `simulations/em-3d-magnetic-fields/plugin.ts`
- `simulations/em-3d-magnetic-fields/direct3dTargets.test.ts`
- `docs/final-parallel/direct-manipulation-dot/pkg-e08-e10.md`

No shared SDK, ThreeStage, CSS, app host, CI/workflow, other model, or ledger files were modified.

## E08 — transformer and high-voltage grid

Added the structural `getDirectScalarGroups(params, viewport?)` callback through the model's existing `Object.assign` extension. The optional viewport selects the exact authored portrait or landscape coordinates; omitted viewport deliberately defaults to the landscape declaration view. Every returned group requires the existing visible `topology` layer.

- Multi-tap transformer groups are anchored to the drawn AC source, primary resistor, winding polylines, secondary load resistors, and the actual branch-3 switch blade endpoint.
- Grid groups are anchored to the generator and the drawn line-resistance element.
- The baseline user-count parameter is comparison metadata, not an apparatus input, so it is not a direct control.
- `stepUpRatioK1` is intentionally not exposed as a geometric winding control: the grid diagram uses a fixed illustrative 2:5 coil icon rather than drawing a turn ratio that changes with the parameter. The explicit parameter-panel value remains available.
- Removed the old generic gold rail/handle and its “drag the rail” text. It was not anchored to the represented apparatus. No winding geometry is resized to imply or derive a numeric ratio.

The targeted unit test checks visible layer identity, editable key coverage, exact component anchors in landscape and portrait, and the open/closed switch tip. It also ensures the fixed step-up icon is not presented as a ratio target.

## E10 — 3D magnetic fields

Removed the old `particle-vperp` 2D handle. It moved along the Canvas z-y projection’s screen x axis even though `vPerp` is physical x velocity (out of that plane); the spatial renderer explicitly labels velocity-vector lengths as direction-only. Keeping it would claim a false physical mapping.

Added `magnetic3dDirectTargetOracle` and exposed it as the model-local `getDirect3DTargetOracle` extension. The oracle returns physical-model XYZ targets, not camera-projected points:

- particle marker: initial-condition inputs `qOverM`, `vPerp`, and `vParallel`; for straight wire, `radiusR` is attached to the particle because it is an initial-position/field-sampling scale, not a wire radius;
- actual conductor-path vertex: `currentI`, plus `radiusR` only for coil/solenoid/parallel-wire geometries where it changes real conductor geometry; `solenoidTurns` is included only for finite solenoid;
- uniform-field `Bz`: only when a nonzero, rendered central field line exists. At `Bz=0`, no invisible field target is emitted.

The oracle declares `t=0` initial-parameter-only editing and `requiresThreeRayPicker: true`. It is not wired into the shared ThreeStage yet. The shared-host source inspected at base has no Raycaster/pointer-hit API (`apps/web/src/stage/ThreeStage.tsx`, blob `8e8ff074b6d8dba96ada5cd633099478d3292269`). A host ray-picker must hit only currently visible target objects, preserve OrbitControls outside a drag, and enforce the t=0 edit gate without forcing a running reset. No generic trajectory-derived handle was added.

The E10 unit tests check conductor anchors against the engine’s exact generated paths, particle anchors against the real initial state, the actual uniform-field center line, zero-field target omission, geometry-appropriate keys, and absence of the invalid 2D handle.

## Commits and evidence

- E08 implementation: `aaddda19a2bcd0175a1a3b5f19df09eabad77196`
- E08 targeted tests: `580f163f5d4f1e9b6eb636bac2654d0042352f06`
- E10 implementation/oracle: `9bbab5cfa9f92dfcc747d3526b3a3f7342580582`
- E10 targeted tests: `e3c189ada3643f121eb40b56abc868d8f8138954`

GitHub read-back verified each changed source/test blob on this branch. Tests were authored but **not run** in this assignment; no CI run, browser session, screenshot, recording, or strict acceptance evidence was produced. Thus E08 direct scalar host rendering and E10 3D manipulation remain **NOT_RUN / integration pending**, not accepted. Root should run the focused public checks after integrating the optional viewport callback and 3D target/ray-picker contract.
