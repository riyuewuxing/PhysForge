# M06 / M08 direct-manipulation package

Status: model-local implementation and focused regression tests added; **not yet test-run or browser-accepted by this worker**. This is not a formal A–G/L3 sign-off.

Base: `cloud/v4-direct-manipulation-dot@2be3b9bed1afb2f13ea4d8ba275caa8d4d9b9db7` (which fast-forwards the shared Dot head `ef2ee7efb68f4a52a7232e375f440e875a807423`). This package owns only M06 and M08 plugins, new focused tests, and this receipt.

## Changes

### M06 — `mech-vertical-circular`
- The radius handle is placed on the actual track circumference at `(R, 0)` in outer-dome, inner-loop, and light-rod modes. It inversely sets only `radius`, with the existing 0.8–2.5 m bounds and 0.2 m grid. Its `requiredLayer: 'track'` follows the arc/circle’s real `track` layer.
- In outer-dome mode only, the initial-angle handle is at the actual initial mass-point center `(s.x,s.y)`. The ball is painted on the `always` layer, so the handle deliberately has no `requiredLayer`; it remains available when the separately drawn track layer is hidden. Its inverse uses `atan2(x,y)`, bounded 0–30°, 0.5° increments, and rejects nonfinite or center-of-circle pointers.
- Direct geometry controls appear only at `t=0`; they do not manipulate trajectory, velocity, contact force, or release outcome. Non-finite pointer coordinates and an overflowing radius norm preserve parameters by returning an empty patch.

### M08 — `mech-spring-separation`
- The initial-compression control is anchored to the real spring-facing vertical face of block 1, including that face as a hit segment. Block polygons are painted on `always`, so this handle has no `requiredLayer`; hiding the spring/surface layer does not hide the still-visible block or its face handle. It inversely maps projection along the incline to `initialComp`, with 0–1.8 m bounds and 0.1 m increments.
- The incline-angle control is at the actual right endpoint of the rendered surface segment and has `requiredLayer: 'spring'`, matching that surface’s layer. It maps the endpoint direction back to `inclineDeg` in 5° increments, bounded 0–45°.
- Both controls are initial-state only and reject non-finite/infinite inverse results. The displayed contact force/acceleration/trajectory remain computed outputs; they are never directly dragged. `externalForce` remains a scalar parameter because its force glyph has adaptive scale and disappears at zero, so glyph-length inversion would be ambiguous.

## Focused regression coverage added

- `simulations/mech-vertical-circular/direct-manipulation.test.ts`: track-radius inversion in all three modes; real-layer gating; actual outer-dome mass-point angle inverse; physical normal-force oracle; mode bound, NaN/overflow rejection, and post-start lockout.
- `simulations/mech-spring-separation/direct-manipulation.test.ts`: real block-face position/hit segment and always-painted visibility; compression inverse and both clamps; independent normal-force and common-acceleration checks; surface endpoint angle inverse and bounds; NaN/overflow rejection and post-start lockout.

These are tests written, not tests reported as passing: this worker had no local test runner attached and did not invoke CI. The parent should run these focused suites and package typecheck on the integration candidate.

## Reproducible key gestures and independent physics oracles

World coordinates are the authoritative replay values. CSS coordinates below are **calculated examples** for an isolated 900×560 model canvas using the source’s initial-fit transform, not observed browser clicks or screenshots. The actual browser viewport may differ and must be checked before claiming visual acceptance.

1. **M06, `smooth-dome-derail`** (`m=1 kg, R=1.6 m, v₀=0.01 m/s, θ₀=0.5°`). Drag the initial ball-center handle from world `(0.0139624568, 1.5999390769)` to `(0.2778370843, 1.5756924048)`; this should set `startAngleDeg=10`. Example 900×560 canvas: `(451.97,168.31)` → `(489.14,171.73)` CSS px. Rebuild the initial state: `N=m(g cos 10°−v₀²/R)=9.65105348 N`; the ball remains in contact. Do not count the displayed coordinate calculation as a real pointer/browser test.
2. **M06 radius cross-check, `inner-loop-subcritical`** (`R=1.4 m, v₀=6.8 m/s`). Drag the track-rim handle from `(1.4,0)` to `(1.8,0)`; expect `radius=1.8` while preserving speed. The bottom reaction recomputes as `m(v₀²/R+g)=35.4888889 N`, not a force reconstructed from its displayed glyph.
3. **M08, `incline-spring-sep`** (`m₁=1 kg, m₂=2 kg, k=40 N/m, θ=30°, x₀=1.2 m, F=0`). Drag the actual spring-facing face of block 1 from world `(-1.2464548032,-0.5810769515)` to `(-0.9000446417,-0.3810769515)`; expect `initialComp=0.8 m`. Example 900×560 canvas: `(376.43,347.25)` → `(421.93,320.99)` CSS px. At rebuilt `t=0`, `N=(m₂kx₀−m₁F)/(m₁+m₂)=21.3333333 N`; `a₁=a₂=kx₀/(m₁+m₂)−g sin30°=5.7666667 m/s²`.
4. **M08 surface-angle cross-check** on the same stock preset: the surface line endpoint is `(0.9959292144,0.575)`; drag it to `(1.0806465139,0.3933231648)` (same radius, 20° direction), expecting `inclineDeg=20`. With `x₀=1.2 m`, initial contact remains `32 N`, while both constrained accelerations recompute to `16−g sin20°≈12.64820 m/s²`.

## Deliberate non-claims / remaining checks

- No browser was launched; no pointer event, screenshot, recording, Story playback, export, layer-toggle UI, or real viewport coordinate was observed.
- No test command, typecheck, or workflow was run here. Written regression tests need execution by the parent’s authorized focused gate.
- No preset or formal qualification ledger, host/shared renderer, shared component, UI/CSS, workflow, exclusion, or model physics engine was changed.
- A correct direct parameter inverse is not proof of a signed acceptance item. Verify real browser handle picking, rendering/labels, reset, and parameter-to-physical readouts before accepting.
