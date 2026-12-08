# M02 / M03 / M05 direct-manipulation package audit

Baseline: public PhysForge branch `cloud/v4-direct-manipulation-dot` at `5f5794813570600eab652db16c335ef8057e3fe3`. Package branch: `cloud/v4-direct-dot-mechanics`.

This is a scoped implementation receipt, not a claim of full V4 model or browser acceptance. The UI shell, CSS, shared host, formal qualification ledger, and other model paths were untouched.

## M02 — dynamic equilibrium

| Mode | Editable parameter classification | Direct geometry mapping |
|---|---|---|
| `dead-knot-rotate` | `mode` D; `mass` S; fixed-rope `baseAngleDeg` G; pull `sweepAngleDeg` G; `autoSweep` D | `support-angle` follows the fixed support rope; `pull-angle` follows the rotating rope. Both inverse-map actual world coordinates to their own angles. |
| `active-pulley-knot` | `mode` D; `mass` S; `sweepAngleDeg` G; `autoSweep` D | `pull-angle` follows the rope direction. |
| `hemisphere-similar` | `mode` D; `mass` S; normal `sweepAngleDeg` G; `autoSweep` D | `pull-angle` maps the actual normal to `sweepAngleDeg`. |
| `hemisphere-suspension` | `mode` D; `mass` S; contact `sweepAngleDeg` G; sphere `radiusM` and `anchorHeightM` G; `autoSweep` D | `pull-angle` follows the actual contact point; `hemisphere-radius` uses the actual lower circumference point; `anchor-height` follows the vertical anchor segment. Existing physical bounds and tenth-metre steps are retained. |
| `hinged-rod` | `mode` D; `mass` S; rod `baseAngleDeg` and `rodLengthM` G; pull `sweepAngleDeg` G; `autoSweep` D | `rod-axis-angle` drags the actual support pivot along the rod-length arc around the fixed load point; `rod-length` follows an interior point on the rod radius; `pull-angle` follows the rope. |
| `fixed-rod` | Same as hinged rod plus prescribed `pullForceN` S | Same actual-angle and rod-radius maps; `pullForceN` remains an exact scalar field. |

All M02 handles declare `requiredLayer: ropes`, so hiding the actual model-geometry layer removes the affordance with its source geometry. Nonfinite drag coordinates or a nonfinite inverse result (including overflowing radius calculations) produce an empty patch. All M02 controls are available only at `t=0`. A drag sets `autoSweep=false`; after animation begins the controls disappear rather than silently changing an initial condition in a running demonstration. Mass and prescribed force remain scalar entries. Derived tensions, reaction, moment, and residual are output/observation O and are not draggable inputs.

## M03 — constrained velocity

| Mode | Editable parameter classification | Direct geometry/input mapping |
|---|---|---|
| `rope-pull-boat` | `mode` D; pulley height `heightOrLength` G; initial angle G; known rope-reel rate `driveSpeed` G-vector input; payload mass S | Drag the actual fixed-pulley height; angle follows the boat/rope geometry; `prescribed-speed` is explicitly `u收`, along the actual rope toward the pulley, not the derived boat velocity. |
| `ladder-wall` | `mode` D; ladder length G; initial angle G; known upper-end downward rate `driveSpeed` G-vector input | Drag the actual floor endpoint to change length while retaining angle; `prescribed-speed` is the known downward endpoint input on a small offset from the wall path. |
| `wedge-rod` | `mode` D; wedge base length G; slope angle G; prescribed wedge rate `driveSpeed` G-vector input | Drag the actual base corner to change length; angle follows the slope; `prescribed-speed` is attached to the wedge centroid and points in the prescribed translation direction. |
| `dual-rope-pull` | `mode` D; pulley spacing G; initial angle G; left rope-reel rate `driveSpeed` G-vector input; `secondarySpeedRatio` S; payload mass S | Drag the actual right pulley to change spacing; angle follows payload geometry; `prescribed-speed` follows the left rope's constraint unit. The right rope rate remains derived from the explicit ratio. |

All M03 handles require the painted `geometry` layer; nonfinite pointer inputs produce an empty patch. The length handle uses the model's existing min/max and 0.2 m input step; initial angle remains bounded to 15–75° and available only at `t=0`. The speed input is snapped to the existing 0.5 m/s step and 0–5 m/s range, with only its physical constraint-direction component edited. Computed endpoint velocities, projections, and acceleration remain output/observation O; no output vector is repurposed as an input.

## M05 — block/conveyor and block/plank

| Mode | Editable parameter classification | Direct geometry/input mapping |
|---|---|---|
| `conveyor` | `systemMode` D; `massBlock`, `muBlockCarrier` S; `inclineDeg` G; `beltVelocity` and `blockInitialV` G-vector inputs; `carrierLengthM` G | Two distinct handles edit the support's belt velocity and the block's initial velocity. Both align with the actual incline tangent and the displayed velocity-arrow origin/tip. |
| `plank` | `systemMode` D; `massBlock`, `massPlank`, `muBlockCarrier`, `muGround`, `externalForcePlank` S; `plankInitialV` and `blockInitialV` G-vector inputs; `carrierLengthM` G | Two distinct handles edit plank and block initial velocities; both align with their actual rendered arrows on the horizontal support. |

Both M05 velocity handles require the exact `forceAndVelocity` layer that paints their vector shafts; nonfinite world inputs (or nonfinite projected values) produce an empty patch. The two velocity handles are independently mapped to their own parameter and preserve the panel ranges/0.5 m/s step: belt [-6,6], plank [-4,6], block [-6,8] m/s. Their CSS hit segments match the diagram's actual vector shafts. A zero vector remains editable through an explicit idle marker. Controls are hidden once time advances or contact reaches a terminal event. Mass, friction, external force and geometry-size inputs not listed as direct handles remain exact panel inputs; friction/force/energy telemetry is read-only output O.

## Verification / remaining evidence

Added focused model-local tests:
- `simulations/mech-dynamic-equilibrium/direct-manipulation.test.ts`: six-mode angle inversion, initial-state guard, dead-knot support angle, rod orientation/length, sphere radius/anchor height.
- `simulations/mech-constrained-velocity/direct-manipulation.test.ts`: all four mode-specific geometry endpoints and prescribed input-rate axes, inverse mapping, bounds, snap, and post-start lockout.
- `simulations/mech-block-conveyor/direct-manipulation.test.ts`: conveyor/plank × flat/incline vector geometry, exact shaft alignment, independent patch mapping, clamps, zero-speed editability, and run lockout.

**Execution limitation:** the attached execution environment is read-only and no project checkout/test runner is available to this worker. The new Vitest files were not executed here. No browser screenshots, touch-device test, offline-export interaction test, typecheck, or package/build test is claimed. The changes must receive focused Vitest/typecheck and real browser+offline interaction review before any acceptance/sign-off. Any remaining unverified areas stay open; this receipt does not modify formal acceptance status.
