# E01 / E02 direct-manipulation package matrix

Status snapshot: 2026-12-08. Scope is only E01 `simulations/em-electrostatic-field/**`, E02 `simulations/em-capacitor-millikan/**`, and this uniquely owned receipt/matrix. Source base: `5f5794813570600eab652db16c335ef8057e3fe3`; candidate branch: `cloud/v4-direct-dot-e01-e02`. No host, shared CSS/token, formal qualification ledger, Chat UI, or S03 changes.

This is a model-local design/implementation matrix, not a completed browser/offline or overall-model signoff. A qualifying drag still needs actual pointer/touch evidence, browser↔inspector synchronization, theme/viewport review, and file:// verification from the scoped cloud runner.

## E01 — electrostatic field and charged-particle deflection

### Mode and preset coverage

| Mode | Presets | Live input domain |
|---|---|---|
| `dipole-point-charges` | `dipole-opposite-charges`, `equal-same-sign-charges` | q₁/q₂ on the fixed x-axis and their x positions, test q/m ratio η, particle v₀x/v₀y and y₀ |
| `uniform-three-point` | `uniform-three-point-trisection`, `uniform-reordered-potential`, `uniform-equal-potential` | φA/φB/φC at fixed A/B/C vertices, q/m, particle v₀x/v₀y and y₀ |
| `deflection-tube` | `deflection-capacitor-tube`, `deflection-plate-contact`, `deflection-negative-charge`, `deflection-neutral` | U₁, U₂, q/m and initial tube entry y₀; vx₀ is derived from U₁ and |q/m|, not an independent input |

### Every parameter classification

| Param key | Class / where applicable | Exact operation or reason |
|---|---|---|
| `mode` | D, all | Discrete apparatus/topology choice. Keep as the exact inspector select; no false interpolation between field models. |
| `q1MicroC`, `q2MicroC` | S, dipole only | Signed source values, range [-5,5] μC, step 0.5. Keep in inspector: the always-rendered source symbols have no dedicated registered layer ID, so this plugin does not attach scalar chips to an unrelated layer. |
| `x1`, `x2` | G, dipole only | Point-handle on each visible signed source at `(x1,0)` / `(x2,0)`; clamp to [-2.2,-0.3]m / [0.3,2.2]m, snap exactly to 0.1m. Initial-only: moving sources changes the field under a path and cannot silently rewrite its energy history. Source glyphs render independently of the optional field overlays, so no layer dependency. |
| `testChargeRatio` | S, all modes | Signed η in normalized dipole mode, q/m in C/kg in SI modes; range [-2,2], step 0.2. Local scalar group at the mode's actual initial particle position, requires `particle`; host pilot limits edits to t=0. |
| `v0x`, `v0y` | G, dipole + uniform only | Actual initial velocity arrow, endpoint displacement is explicitly scaled by 0.18s; inverse maps v₀x to [-4,5] m/s and v₀y to [-3,3] m/s, both step 0.2 m/s. `requiredLayer: particle`, initial-only. For arrow length <0.18 world units, overlapping touch targets are suppressed; exact inspector fields remain the safe entry. Tube-mode vx₀ is a computed result of U₁ and |q/m| (O), not draggable. |
| `startY` | G, dipole + uniform only | Range [-1.6,1.6] m, step 0.1. Drag the actual t=0 particle vertically at x=-2.2 m / -1.2 m; requires `particle`, initial-only. Not exposed in tube mode, where y₀=0 is a fixed boundary: the piecewise no-fringe-field potential is energy-consistent only on the centerline. |
| `uAccelV` | S, tube only | U₁∈[4,32] V, step 2. In the `particle`-layer `入射参数` group with `testChargeRatio` at the actual entry point `(-1.4,0)`; host pilot is t=0 only. U₁ sets derived entrance speed, not a post-launch control. |
| `uDeflectV` | S, tube only | Signed U₂∈[-16,16] V, step 1. Local scalar group at upper plate center `(0,1 m)`, requires `fieldLines`; host pilot is t=0 only. During motion it changes work/deflection; no live-source transient is modeled. |
| `phiA`, `phiB`, `phiC` | S, uniform only | φA∈[-10,10] V, φB∈[-10,12] V, φC∈[-10,20] V; step 1 V each. Separate local groups attach to the actual vertices A=(-1.4,-0.9), B=(0.2,1.1), C=(1.5,-0.7), require `fieldLines`; host pilot is t=0 only. They determine E; never drag computed E. |
| `phi`, `Ex`/`Ey`, `eMag`, `ek`, `totalEnergy`, `tubeWork`, `yExit`, force, trail/trajectory, tube phase/events | O, all | Computed output / observation; read-only. Keep force arrows, E, work and trajectories out of input dragging. |

### Geometry behavior added

- All E01 geometry controls exist only while `state.t ≤ 1e-12`; after any positive evolution, `getControlHandles` returns no handles. This prevents source-field changes or particle teleports from invalidating a recorded trajectory.
- Dipole source controls are anchored to the charge centers and retain the asymmetric legal domains. Particle start-y and v₀ controls are layer-bound to the visible particle layer.
- The initial velocity arrow is labeled “v₀ (0.18 s scale)” to distinguish a scaled direction/vector control from a literal 0.25-second trajectory prediction.
- Tube mode retains a fixed centerline entry y₀=0: its ideal piecewise no-fringe-field potential is energy-consistent at that boundary only. The global non-tube `startY` field is hidden in this mode and is not misrepresented as an editable tube parameter. The ideal tube exit formula remains unchanged.
- Scalar groups are declared locally: q/m at the mode's actual t=0 particle point with `particle`; φA/B/C at named vertices with `fieldLines`; tube U₁ grouped with q/m at the entry particle and U₂ at the upper plate with `fieldLines`. q₁/q₂ remain inspector-only because their glyphs have no dedicated source layer. `v0x/v0y` are vector geometry handles, not scalar chips; host pilot limits groups to t=0.

## E02 — capacitor, Millikan droplet and potential probe

### Mode and preset coverage

| Mode / scenario | Presets |
|---|---|
| Open switch / reference Q constant | `open-switch-distance-invariant`, `top-plate-grounded-potential`, `capacitor-reference-double-gap` |
| Closed switch / U constant | `closed-switch-const-u`, `millikan-oil-drop-balance`, `millikan-free-fall`, `millikan-rise-contact`, `capacitor-reversed-polarity` |

### Every parameter classification

| Param key | Class / where applicable | Exact operation or reason |
|---|---|---|
| `switchMode` | D, all | Discrete topology/electrical constraint. Retain exact selector; don't interpolate the connected and disconnected models. No synthetic drag gesture. |
| `groundMode` | D, all | Discrete potential-gauge/grounding-terminal choice. The actual drawn ground wire/symbol is a point handle: drag across the y=0 mid-plane to snap exactly to the top or bottom plate (`requiredLayer: plates`). This changes φ references only, not E or drop force, so it remains safe live. The `none` center-reference state has no physical connector to grab and stays in the inspector select; no interpolation/cycling. |
| `sourceVoltageU0` | S, all | Range [-400,400] V, step 10. In closed mode it is constant-source U₀; a local group is anchored just above the actual upper plate at `(0,g.halfD+0.35)`, requires `plates`, and relies on the host's t=0-only pilot.  In open mode it is historical Uref used to set Qref, not a connected source; inspector-only absent a separate visible reference-source object. Preserve the mode-specific label. |
| `distanceMm` | G, all | Drag the true visible gap dimension line at world x=-1.74m, from y=-halfD to +halfD; exact inverse `d_mm=|y|*2000/70`, integer snap [8,40]mm. Layer `plates`. Static no-drop study may sweep geometry; if a live oil drop is active, geometry handle is suppressed after t=0 because the model does not account for moving-boundary work. |
| `areaRatioS` | G, all | Drag the actual upper-plate left edge `(g.topLeft,+halfD)`; inverse `(1.5-x)/3`, clamp [0.30,1.00], snap 0.05 exactly. Layer `plates`, same static/live-drop rule as distance. |
| `refDistanceMm` | S, open only | d₀∈[8,40] mm, step 1. Historical reference gap for Qref, not current plate position. Inspector-only until a genuine reference apparatus/badge exists. |
| `refAreaRatioS` | S, open only | S₀ ratio∈[0.30,1.00], step 0.05. Historical reference overlap for Qref; inspector-only until a truthful reference marker exists. |
| `dielectricEr` | S, all | Relative permittivity εr∈[1,6], step 0.5. Local group at gap center `((g.left+g.right)/2,0)`, requires `plates`; host pilot is t=0 only. εr>1 has a rendered hatch. |
| `refDielectricEr` | S, open only | εr₀∈[1,6], step 0.5. Historical material for Qref; inspector-only, not attached to the current dielectric. |
| `probeFracP` | G, all | Drag the actual probe dot P at `(g.probeX,-halfD+2·halfD·p)`; clamp [0.10,0.90], snap 0.05. Layer `oilDrop`. Live: changes φP observation only, never E, Q, force, or drop trajectory. |
| `oilDropEnabled` | D, all | Discrete visibility/dynamics switch. Keep exact inspector toggle; no fractional droplet existence. |
| `dropStartFrac` (new, default 0.5) | G, oil drop only | Initial droplet height fraction, [0.10,0.90], step 0.05. Drag the actual initial oil-drop point at `(g.dropX,-halfD+2·halfD·dropStartFrac)`; layer `oilDrop`, t=0 only. Legacy saved scenes retain the mid-gap start. |
| `dropChargeSteps` | S, oil drop only | Excess-electron count n∈[0,5], integer step 1. Grouped local scalars at the actual t=0 drop, requires `oilDrop`; the host pilot limits edits to t=0. q=−ne; force is not a separate input. |
| `dropMassScale` | S, oil drop only | m/m₀∈[0.5,2.5], step 0.1. Grouped local scalar at actual t=0 drop, requires `oilDrop`; host pilot is t=0 only. It scales the stated teaching mass. |
| `stokesDrag` | S, oil drop only | Linear-drag rate β∈[0,12] s⁻¹, step 1. Grouped local scalar at actual t=0 drop, requires `oilDrop`; host pilot is t=0 only. Drag force remains output. |
| `C`, `Q`, `U`, Eᵧ, φP, energy, force components, drop height/speed/terminal event, electrometer angle | O, all | Read-only analytic/dynamic results; do not drag computed fields, force balance or terminal position as input. |

### Geometry behavior added

- The gap gesture uses the rendered dimension witness (actual visible dimension line), not a guessed plate-center marker. Its inverse reproduces the schema's 1mm increment.
- Area is manipulated at the real leading edge of the overlapping upper plate. The old 0.01-rounded callback did not respect the declared 0.05 step; all area and probe inverses now use exact schema grids.
- The ground wire/symbol is a discrete, live top↔bottom gauge handle that snaps by y-sign; `none` remains the inspector-only third state. It updates potential readouts but never field or force.
- The P point is explicitly a live observation; it remains available while time advances and requires the visible `oilDrop` layer.
- Optional `dropStartFrac` makes the displayed oil droplet's initial vertical location an actual reset-only input rather than a hidden hard-coded midpoint. Omitted old scene values default to 0.5.
- Plate geometry remains adjustable throughout the static (no oil-drop) capacitance sweep because no evolving particle history exists. With the live oil-drop model, plates/area are initial-only: live plate movement would need moving-boundary energy/work and a precisely modeled external operation. The droplet-height handle is initial-only and only appears if an enabled droplet is present.
- No field/force output becomes draggable. `probeFracP` remains the sole always-live model-space observation handle.

### Candidate test and evidence status

Focused candidate tests now also check exact mode-specific scalar groups, layer IDs, semantic anchors, schema membership, legacy defaults, initial-height geometry and probe noninterference. The tests exercise schema inverses, bounds/step grids, edit policy, E01 tube-y boundary and E02 free-fall guard. This worker did **not** run tests, browser gestures, screenshots, theme/viewport coverage, or file:// offline interaction; all remain pending root's scoped runner. Root owns the scoped public-cloud browser/offline audit; these items remain pending that run and must not be signed as accepted based only on source or tests.
