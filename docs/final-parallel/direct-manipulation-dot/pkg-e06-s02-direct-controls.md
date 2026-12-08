# E06 / S02 direct-manipulation package

Branch: `cloud/v4-direct-dot-e06-s02`  
Starting shared checkpoint: `9cdeb34080fa3968d6df4925a7606b1d613ae189`  
Scope: E06 `em-eddy-vortex-field` and S02 `stse-em-devices-suite` only.

## Safety and implementation boundary

- E06 remains the classroom induction-field / equivalent pendulum-damping model. No physics engine or preset content was changed.
- S02 remains the six-module classroom device suite. The direct inputs are ordinary bounded educational parameters; no instrument design optimization, weapon use, S03, or weapon-specific functionality was added.
- No app host, shared UI, renderer, workflow, acceptance ledger, or CI file was changed. No Actions were triggered.
- No camera or viewport metadata was added because the package did not alter the paint geometry.

## E06 controls

`getControlHandles` now returns initial-input controls only while `t === 0` and the event history is empty. Every pointer component is finite-checked; invalid samples are no-ops. All numeric results use the model schema ranges and increments.

| Mode | Control anchor | Input / inverse | Layer |
|---|---|---|---|
| Betatron / vortex | Top point of the actual magnetic-cylinder boundary `(0,R)` | Radius `hypot(x,y)`, snap 0.1 m, clamp 0.4–1.8 m → `cylinderRadiusR` | `vortexRings` |
| Betatron / vortex | Actual initial particle marker `(r₀,0)` | Radius `hypot(x,y)`, snap 0.1 m, clamp 0.3–1.8 m → `particleInitRadius` | `particle` |
| Damping comparison | Midpoint of the left pendulum rod | The displayed comparison layout is linear in L; project the pointer onto the exact midpoint ray from the fixed diagram origin, then snap/clamp 0.1 m, 0.5–1.6 m → `pendulumLengthL` | `particle` |
| Damping comparison | Left pendulum bob | `atan2(dx, pivotY−y)`, snap 5°, clamp −60°…+60° → `initialAngleDeg` (shared by both plates) | `particle` |

The field scalar group attaches to an actual field mark at `(0,0.42R)` when initial `B₀ ≠ 0`; for `B₀ = 0` with nonzero `dB/dt`, it attaches to the first painted induced-E ring. It is omitted when both field inputs are zero or the initial particle already causes the renderer to follow it outside the cylinder (where the cylinder/field is not painted). Keys are `bField0` and `bDotRate`, required layer `vortexRings`.

Damping-rate groups are attached within each rendered copper plate, not to a generic slider lane. They expose `solidDampingGamma` and `slottedDampingGamma` separately and require `particle`. Labels call them *equivalent damping rates*; they do not claim a full induced-current solution. Scalar groups follow the SDK's initial-condition-only contract.

## S02 controls

The existing painted B/E rails and calibrations are preserved:

- B rail: world x = 1.28, y = −0.6…+0.6. It maps to `bFieldT` = 0.2…4.0 T in 0.1 T steps, except mass spectrometer where it edits `bDeflectT` = 0.2…2.0 T in 0.1 T steps.
- E rail: world x = −1.65, only for velocity selector. It maps to `eFieldVPerM` = 10,000…500,000 V/m in 10,000 V/m steps.
- B/E controls require the visible `main` layer, are available only at `t === 0`, and return an empty patch for non-finite pointer positions. This avoids rewriting particle, cyclotron, or sensor history after integration.

Device-local scalar groups use actual apparatus anchors returned by the existing schematic or the displayed initial particle position. The groups do not infer physical values from normalized sketch dimensions.

| Module | Anchor | Independent schema inputs |
|---|---|---|
| Velocity selector / mass spectrometer | Actual initial beam marker in the rendered diagram | `particleSpeedMps`, `chargeC`, `massKg` |
| Cyclotron (classroom model) | Painted RF arrow above the D-gap | `cyclotronVoltageV`, `relativisticDetune` |
| Hall sensor | Hall semiconductor body | `hallCurrentA`, `hallDensityPerM3`, `hallThicknessM`, `carrierType` |
| MHD generator | Conductive-fluid duct | `particleSpeedMps`, `mhdDuctWidthM`, `mhdDuctAreaM2`, `mhdPlasmaResOhmM` |
| MHD generator | Actual external load symbol | `mhdLoadOhm` |
| Electromagnetic flowmeter | Pipe/tube body | `particleSpeedMps`, `flowDiameterM` |

The existing B rail remains the only direct B control; no duplicate scalar B field group was added. All device-local groups require the visible `main` layer and follow the SDK's initial-input-only policy.

## Added focused tests

- `simulations/em-eddy-vortex-field/direct-manipulation.test.ts`: actual anchors, schema snapping/clamping, non-finite no-ops, post-step hiding, field-group paint conditions, and mode-specific damping groups.
- `simulations/stse-em-devices-suite/direct-manipulation.test.ts`: unchanged B/E rail calibration, mass-spectrometer range/key separation, post-step hiding, and mode-specific scalar-group anchors and input keys.

## Verification status

These focused tests were authored but **not run in this environment**. Typecheck, build, browser/CDP interaction, screenshots, offline/file-origin checks, and formal model acceptance are **NOT_RUN**. No physics-engine formula or animation retest is claimed; this package only adds bounded initial-input controls and metadata. Root integration/CI may validate compilation and these new tests independently.
