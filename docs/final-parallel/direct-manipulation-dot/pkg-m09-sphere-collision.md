# M09 benign sphere-collision direct-manipulation package

Status: model-local direct inputs and focused regression tests are added. **No local test runner, typecheck, browser, screenshot, or workflow was run by this worker.** This package is a candidate for parent validation, not a formal A–G/L3 sign-off.

Base pin: `cloud/v4-direct-manipulation-dot@9cdeb34080fa3968d6df4925a7606b1d613ae189`.

## Scope and safety boundary

Only the generic classroom `collision-2d-oblique` and `collision-1d` sphere modes receive new handles. The non-sphere/recoil-only and detached mixed preset paths were not exercised or changed. The collision engine, presets, existing locked models, shared stage, host, UI and qualification ledger are unchanged. All controls are initial-state-only; collision outcomes, momentum, energy loss, impulse, post-impact velocities, and contact records stay read-only.

## Direct controls

- **Initial velocity vector:** A separate, always-horizontal input-vector lane is drawn below the actual moving sphere; it is intentionally distinct from the adaptive output `v₁` arrow. Its displayed conversion is fixed at `1 m/s = 0.08 world m`. Dragging its vector tip changes only `v10` (0–10 m/s, 0.5 m/s increments). In 1D mode, a signed `v20` lane maps −5…+5 m/s in 0.5 increments. Direction is constrained to the existing textbook x-axis setup; no y-velocity or computed post-impact velocity is editable.
- **Impact geometry:** In 2D mode, the green point is anchored to the actual initial center of sphere 1 on the rendered path. Its signed world-y position is the actual offset `b` from the fixed target-center line `y=0`, bounded −1.2…+1.2 m in 0.02 m increments. Its `requiredLayer: 'bodies'` matches the painted sphere source.
- **Restitution scalar:** A separate, labeled `e=0…1` rail is drawn on the `construction` layer. Dragging its marker changes only `restitutionE`, bounded 0…1 in 0.05 increments. It is not inferred from a collision result.
- Velocity and restitution handles use `requiredLayer: 'construction'`, matching their actual painted input rails. The rail, input vector and controls disappear together when that layer is hidden. No output vectors or readouts are control targets.
- Nonfinite pointers, arithmetic overflow in the inverse scale, and post-start interactions return an empty patch / no handles. Bounds and snapping are applied before the parameter patch is returned.

## Focused test source added

`simulations/mech-collision-recoil/direct-manipulation.test.ts`

It covers the safe 2D/1D inputs only: actual lane origins/positions and source-layer visibility; finite and overflow rejection; snap/clamp bounds; signed `b` path geometry and exact tangent/miss; 1D signed `v20`; the `e` rail; initial-state lockout; and independent momentum/energy/impulse outputs after a real 1D collision. Tests were authored, not run by this worker.

## Independent replay oracles

World-space points are authoritative. These are source-derived model coordinates, **not observed browser pointer events**.

1. **2D oblique, equal-mass elastic textbook sphere preset** (`m₁=m₂=2 kg, v₁₀=4 m/s, e=1, b=0.36 m, R₁=R₂=0.30 m`). Initial sphere-1 center is `(-2.6, 0.36)`; its separate input-vector lane begins at `(-2.6,-0.39)` and the current tip is `(-2.28,-0.39)`. Drag the velocity tip to `(-2.08,-0.39)` to set `v₁₀=6.5 m/s`; a rebuilt t=0 state must have `v₁=(6.5,0)` and `pₓ=13 kg·m/s`, with no change to `b). Drag the actual sphere center from `(-2.6,0.36)` to `(-2.6,0.52)` for `b=0.52 m`. With the original `v₁₀=4` fixture, exact first contact is `[2.6−√((0.6−0.52)(0.6+0.52))]/4 = 0.57516685 s`. At `b=0.60 m` (tangent) and `b=0.66 m` (miss), no impact time/impulse is produced.
2. **1D heavy-cart/light-cart collision** (`m₁=4 kg, m₂=1 kg, v₁₀=3 m/s, v₂₀=0, e=1, R₁=.35 m, R₂=.25 m`). The signed `v₂₀) input lane is centered at world `(0,-.70)`; dragging its tip to `(-.20,-.70)` sets `v₂₀=-2.5 m/s` before Start. For the independent restitution oracle, reset `v₂₀=0`; the e rail spans `(-.03,.79)` to `(.77,.79)`, so dragging the `e=1` marker from `(.77,.79)` to `(.37,.79)` sets `e=.5`. Initial separation gives impact at `t=2/3 s`; the exact one-dimensional impulse result is `J=3.6 N·s`, `v₁'=2.1 m/s`, `v₂'=3.6 m/s`, `Q=2.7 J`, with total momentum 12 kg·m/s and `K+Q=K₀=18 J`.

## Remaining acceptance

Run the new focused suite and M09 package typecheck on the pinned branch, then exercise the displayed initial-only handles in a real public browser at the actual viewport. Verify input-lane contrast/picking and layer hiding, before/after readouts, reset, export, and that no post-impact output handle can be dragged. No such browser evidence or strict acceptance was produced here.
