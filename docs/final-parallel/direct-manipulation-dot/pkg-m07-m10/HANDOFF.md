# M07 / M10 direct-manipulation package handoff

Branch: `cloud/v4-direct-dot-m07-m10`  
Base: `2be3b9bed1afb2f13ea4d8ba275caa8d4d9b9db7`  
Scope: `simulations/mech-conical-turntable/**`, `simulations/astro-orbital-mechanics/**`, and this package-local handoff only.

## Product changes

### M07 — `mech-conical-turntable`

- Added mode-specific initial scalar groups:
  - Dual disk: `omega`, `massA`, `massB`, `mu`; anchored on the visible disk, gated by the `turntable` layer.
  - Cone: `omega`, `massA`; anchored at the actual pivot, gated by `turntable`.
  - `radiusA`, `radiusB`, and `pendulumLength` are intentionally absent from scalar groups because they are controlled by true apparatus geometry.
- Retained radius handles, but now they carry the visible physical segment and correct required layer:
  - Dual disk A/B use the actual pivot-to-block radial construction segments and require `construction`.
  - Cone length uses the actual pivot-to-bob rope and requires `turntable`.
- Handles are available only for a finite exact initial time `t === 0`; non-finite pointer coordinates are no-ops. Existing mode schema bounds and 0.1 m increments are preserved.
- No M07 engine equations, initial-state derivation, friction/tension model, event handling, diagram, presets, historical receipts, or exports were changed.

### M10 — `astro-orbital-mechanics`

- Added scale/mass scalar groups at the actual visible primary:
  - Kepler/Hohmann: `scaleRegime`, `r1Ratio`.
  - Restricted binary: `massRatioQ`, `scaleRegime`, `r1Ratio`, anchored at the primary's t=0 location `(-q,0)`.
  - Playback-only `simSpeed`, velocity handle `v0Ratio`, and Hohmann target-boundary `r2OverR1` are not duplicated in scalar groups.
- Kepler speed handle is placed on the actual initial velocity arrow, derived from the current state position and velocity. Drag projects onto the initialized tangent only, so radial pointer deviation cannot add a fictitious radial velocity/burn. Bounds 0.70–1.45 and 0.01 increments remain unchanged.
- Hohmann handle is placed on the actual target-radius guide circle at `(-r₂,0)`; it measures radius about the primary and preserves `1.2≤r₂/r₁≤3.5` at 0.1 increments. It is available only while the engine is still at `tNorm===0` and the initial transfer phase exists.
- Both handle types require visible `orbit` layer; hit segments match the current arrow or target-ring intersection. Nonfinite pointer/state values suppress the handle or return a no-op.
- No orbital engine, Yoshida/RK45 integrator, scale context, force law, event, preset, trail/history, analytical guide, or prior orbital evidence was changed. No handle edits a computed trajectory/history state.

## Focused automated tests added

- `simulations/mech-conical-turntable/direct-manipulation.test.ts`
  - Actual radial geometry and layer requirements; bounds/step/no-op nonfinite input; recalculated rope geometry and invariants; moving-time lockout; distinct scalar groups for disk and cone.
- `simulations/astro-orbital-mechanics/direct-manipulation.test.ts`
  - Initial velocity-arrow/tangent projection and Kepler energy oracle; Hohmann target-ring radius and transfer-phase lockout; finite input guards; mode-specific scalar classification; physical SI-scale change without false change to normalized initial radius.

**Execution status:** tests have been authored but are not yet run by this worker. No GitHub Actions, browser session, screenshots, or device run were launched here. Do not count these as tested or visually accepted; root was asked to run the approved public scoped tests/typecheck.

## Concrete real-browser oracles for root's scoped runner

Use the model's current `createWorldMapper(viewport)` for world-to-screen conversion rather than hard-coded CSS pixels; this preserves correct coordinates across stage sizes and cameras.

1. **M07 dual disk**, preset `turntable-friction-flip`, at time zero:
   - Initial A block is on the negative x radial (`|a|=0.6 m`); with `construction` enabled, drag the handle from `m.toScreen(-0.6,0)` to `m.toScreen(-0.9,0)`. Readback must become `rA=0.9 m`, not move the derived rope endpoint independently. The reconstructed start state must have `rA=0.9` and rope length `0.9 + rB`.
   - Hide `construction`: the A/B handles must no longer be drawn or hit-testable. Restore it and start playback: all direct handles must disappear after the first positive-time step.
   - Attempt one pointer outside the schema bounds; result must clamp to A [0.2,1.2] m, B [0.8,2.4] m in 0.1 m steps, while the model's same initial-time parameter action recomputes static feasibility and the real rope geometry.
2. **M07 cone**, preset `conical-pendulum-steady`, at time zero:
   - Drag the pivot-to-bob rope handle to `m.toScreen(1.8,1.1)` (world distance 1.8 m from pivot). Readback must be `L=1.8 m`; the next initial state must preserve `r=L sinθ`, `T cosθ=mg`, and `T sinθ=mω²r`. The branch condition is `ω>√(g/L)`; below/equal threshold remains a vertical static string with no invented orbit.
   - Hide `turntable` or advance time: the associated control group/handle must be absent.
3. **M10 Kepler ellipse**, preset `kepler-ellipse-second-law`, at `tNorm=0`:
   - The actual initial body is at `(1,0)`; drag the arrow tip from `m.toScreen(1,0.35×1.20)` to `m.toScreen(1,0.35×1.31)` through the layer-gated handle. Readback `v₀/v_环=1.31`; normalized two-body specific energy must be `ε=0.5(1.31²)-1=-0.14195` and eccentricity `e=1.31²-1=0.7161` for this tangential unit-radius initial condition.
   - Add a large radial pointer offset while retaining the same tangent projection; it must not change speed. Hide `orbit` or advance to any `tNorm>0`: no handle remains. The path/history itself is never draggable.
4. **M10 Hohmann**, preset `hohmann-geo-transfer`, before the first positive-time step:
   - The dotted target orbit has radius 2.4. Drag its left-hand ring point from `m.toScreen(-2.4,0)` to `m.toScreen(-2.8,0)`; readback `r₂/r₁=2.8`, new initial transfer ellipse has `a/r₁=(1+2.8)/2=1.9`, and the engine's actual first-burn event remains at initialization. Do not invent a later burn or move the simulated spacecraft.
   - Range probes at 0.5 and 5 world units must resolve to schema minima/maxima 1.2/3.5. A positive-time state must expose no handle.
5. **M10 binary**, preset `binary-lagrange-roche`:
   - Scalar group appears at actual primary `(-q,0)`; changing q must move the mass locations and recompute the restricted-three-body dynamics/Roche contours. Changing `r1Ratio`/scale regime changes the SI scale context, not normalized star separation or the computed particle trail. No test should drag the integrated particle path.

## Commits / provenance

The branch's initial model/test delivery consists of four commits, followed by a focused M07 test correction, the original handoff commit, two compiler-fix commits, and this handoff addendum:
- M07 plugin: `e43bc98a1b4184d9433b2370f80807f6980d058c`
- M10 plugin: `bf2b8256757f161c8383f6d53aee06f607ba5e76`
- M07 focused tests (initial): `ee4b387c632b2be340683fb15e21c146bc8b25f1`
- M10 focused tests: `047bd46f4623eaffe8359307d8099427052ff100`
- M07 feasible-oracle correction: `19aafda737e5e0e161782e85ae90d9788020e48c`
- Original handoff: `96659075a57639da73c8c84bc5ff7a971ae96130`

Follow-up compiler correction: M07 `03348f3e3cabd71945972741dafc6b2df36f6dc8` and M10 `68dfb0d8562a8d618afac6d912703ee6eccc250b` explicitly type all direct-drag callbacks as `Record<string,number>` so empty nonfinite-input no-op patches do not infer optional `undefined` values. This addresses the isolated R13 TS2322 report; the rerun remains with root.

Final branch head should be verified from GitHub after this handoff commit. Formal acceptance, browser visuals, offline exports, physical-device testing, and full L3 were not performed here.
