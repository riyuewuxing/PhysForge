# M01 + M11 direct-input package

## Scope and provenance

- Repository: public riyuewuxing/PhysForge.
- Own branch: cloud/v4-direct-dot-m01-m11.
- Branch starting point (latest Dot branch HEAD observed): ba8c3ee696b9a75f796c7a24300b932f23a45ffe.
- Product implementation and test commit: 5872a3c07c19816f0dd38df0a670343e6a16a7c2.
- Package scope: both model-local plugins, two new directManipulation.test.ts files, this note and its JSON receipt. No shared host, common UI, engine, official qualification ledger, or excluded module is changed.
- Root is responsible for running the approved public scoped test after composition. This worker had no writable local checkout, so local Vitest, browser gestures, offline file://, and touch hardware are **NOT_RUN**.

## M01 — mech-kinematics-chase

### Parameter identities

| Class | Inputs / outputs | Operation |
|---|---|---|
| G | xB0, initial signed-axis separation from A's fixed origin | Grab the visible B-car body hit segment at the initial state; inverse maps pointer world x to the schema's 1 m step, clamped to 5–80 m. |
| S | A: vA0, aA, reactionTime, massA; B: vB0, aB, massB | Two object-local groups anchored to their corresponding car/lane, layer cars. Speeds, acceleration, reaction interval and mass are schema values. Mass is explicitly an assumed input used only for inferred net force F_net=ma; it does not change the kinematic trajectory. |
| D | Legacy scenario field | The engine never branches on this string. It is preset provenance, not a physical degree of freedom. Keep the three lesson situations selectable through the existing presets and exclude this no-op selector from editable parameter fields. |
| O | xA, xB, vA, vB, aA, aB, Δx, d_min, stop/co-velocity/meeting events | Read-only derived state/observations; no trajectory or event output becomes a drag target. |

The initial-gap handle and scalar groups all require the cars layer. Initial controls are available only at t=0; normal host parameter edits reconstruct the initial state, rather than teleporting a running solution. The hit segment is computed from the same screen-sized car glyph dimensions and viewport pixels-per-metre used by the Canvas renderer, so the target is the visible car body rather than an invisible wide range.

### Browser oracle (expected values; NOT_RUN)

Preset catchup-acceleration begins with xB0=16 m, vA0=0, aA=2 m/s² and vB0=8 m/s. In the normal mapped viewport, grab the actual B-car body and move its world coordinate from x=16 to x=24 m. Expect the inspector and gap readout to show xB0=24 m, and after reset the initial B state to be at 24 m. Through B's scalar group set vB0=7 m/s, then A's group set vA0=4 m/s. Run exactly 1 s: xA=5 m, xB=31 m, Δx=26 m. Formula/readout, group values and rendered positions should agree. Stop/reset and confirm the B hit target updates to its new initial car location. Hiding cars must hide both direct groups and the hit target; after starting, no initial-gap handle should remain. Test at 1280×720 and one zoomed viewport, using the live world-to-CSS mapper rather than guessed screen coordinates.

## M11 — mech-shm-resonance

### Parameter identities

| Class | Inputs / outputs | Operation |
|---|---|---|
| G | Initial pendulum bob pose, represented by lengthL and initialAngleDeg | At t=0, grab the actual bob/rod segment. The exact inverse is L=sqrt(x²+y²), θ₀=atan2(x,−y), snapped to the schema's 0.1 m and 1° steps and clamped to 0.4≤L≤3 m, 0≤θ₀≤90°. The one-sided angle domain is honored; a drag to the left clamps at 0°, it does not mirror. |
| S | Compare: gravityG, massM; damped free: also dampingGamma; forced: also driveAccelAmp, driveOmega | One mode-aware object-local scalar group attached on the right of the pendulum pivot, requiring pendulum. Every key exists in the active parameter schema; geometric pose keys are not duplicated. |
| D | mode | Retain the existing discrete mode selector; do not interpolate model identity. |
| O | Actual nonlinear θ, ω, E; dissipated heat Q; external work W; crossing/period events; linear reference-circle values and analytic linear response | Read-only. The displayed forced-response amplitude stays explicitly theoretical; it is not presented as measured nonlinear steady state. |

Both the bob handle and scalar group require the visible pendulum layer. Initial-pose edits are suppressed for t>0; no live state teleport occurs. The reference circle and resonance curve remain output layers, not input handles.

### Browser oracle (expected values; NOT_RUN)

Preset small-angle-pendulum-reference begins at L=1 m, θ₀=2°. Drag the real bob to world point (x,y)=(0.75,−1.299038…) m. Expect the schema-quantized pose L=1.5 m, θ₀=30°, bob position on the rod endpoint, and initial potential energy mgL(1−cos30°)=1.969… J for the default m=1 kg, g=9.8 m/s². After reset, formula, inspector and geometry must agree. At t>0, the geometry handle and scalar group disappear; reset restores them. Test boundaries L=0.4,3 m, θ₀=0,90°, non-finite pointer rejection and disabled-pendulum behavior. For forced mode, the scalar group must expose damping, drive amplitude and frequency only alongside gravity/mass; the analytically computed resonance curve remains a separate read-only layer.

## Tests, evidence and remaining work

- Added focused tests for exact inverse maps, schema quantization/bounds, visible hit segment, finite-coordinate guards, layer identity, parameter classification, direct-group membership, timing suppression and resulting physical state/readout values.
- Test files: simulations/mech-kinematics-chase/directManipulation.test.ts and simulations/mech-shm-resonance/directManipulation.test.ts.
- Parent-controlled public cloud command: pnpm exec vitest run simulations/mech-kinematics-chase/directManipulation.test.ts simulations/mech-shm-resonance/directManipulation.test.ts.
- This package does **not** claim the command passed; no browser screenshot, offline archive, public run ID, device gesture or strict qualification signature is attached. These are explicit outstanding checks for the integrating root.
- Existing model physics engines, historic physical tests/receipts, official ledger, shared UI geometry and all other model packages are unchanged. No private Actions, local MCP, main merge, deployment or release action was performed.
