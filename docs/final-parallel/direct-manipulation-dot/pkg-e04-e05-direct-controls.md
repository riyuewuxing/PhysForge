# E04 / E05 direct-manipulation package contract

Status: **source and focused Vitest tests are committed on an isolated public branch; those tests and browser/offline checks are NOT_RUN in this worker.** No shared host/UI/CSS, CI, ledger, engine, presets, or physics files are changed.

Repository: `riyuewuxing/PhysForge` (public). Work branch: `cloud/v4-direct-dot-induction`, created from the then-current direct-manipulation branch HEAD `ba8c3ee696b9a75f796c7a24300b932f23a45ffe` (parent `5c638ce60ed148d2c4bc08d96a7589a4e1933bb9`). Before package edits, the work branch was fast-forwarded to `2be3b9bed1afb2f13ea4d8ba275caa8d4d9b9db7`; the intervening three shared commits had no E04/E05 source-path changes. No Actions were dispatched.

## Shared interaction contract

These model plugins use the landed `getDirectScalarGroups(params)` API, not a second editor/overlay. Each group names the actual rendered model layer and anchors on a painted apparatus object. The shared scalar host is initial-only. Geometry grips are returned only when `t === 0` and the engine event list is empty; changing parameters after integration would rewrite the meaning of accumulated flux, charge, energy, impulse, and events. All inverse maps reject non-finite pointer input, clamp to the existing schema range, and snap to the existing schema step. The inspector remains the exact fallback.

Computed voltage/EMF, current, flux, magnetic force/torque, energy, and dynamical state are outputs, never inputs.

## E04 — `em-induction-double-rod`

### Per-mode input classification

| Mode | Inputs by class | Local interaction / constraints |
| --- | --- | --- |
| Double rods | G: L1=`railWidth`, L2=`railWidth2`, constant external-force magnitude `externalForce`; S: B, m1/m2, circuit R, rod internal r1/r2, incline, friction, initial v1/v2; D: `rodMode=double`; O: current, charge, EMF, Ampère forces, kinetic energy, Joule heat, events and invariants | L1/L2 grips attach to actual rod endpoints; a vector grip follows external force only through its 0–5N direct-drag range. B and rod mass/internal resistance use rod/field-local numeric groups. `externalForce` joins rod-1 scalar group only above 5N, avoiding duplicate scalar/arrow controls. `resistorR` stays in the inspector because the double-rod drawing has no distinct external resistor body. |
| Single rod + resistor | G: L1, external force; S: B, m1, external R, rod r1, incline, friction, initial v1; D: single mode and load selector; O: computed channels above | R group attaches to the rendered zig-zag load. Other groups are restricted to visible inputs. |
| Single rod + capacitor | G: L1, external force; S: B, m1, C, rod r1, incline, friction, initial v1; D: single mode and load selector; O: current, capacitor charge/energy, EMF, force and histories | C group attaches to the actual two-plate element. R and E are not locally exposed. |
| Single rod + battery | G: L1, external force; S: B, m1, battery E, rod r1, incline, friction, initial v1; D: single mode and load selector; O: current, source work, EMF, force and histories | E group attaches to the actual unequal-length battery plates. R and C are not locally exposed. |

The unchanged schema is the source of truth: B 0–3 T/0.1; L1 0.5–2.0 m/0.1; L2 0–2.0 m/0.1, where 0 means linked to L1 until rod 2 is edited; incline 0–45°/5; mass 0.5–5 kg/0.5; external R 0–6 Ω/0.2; each rod r 0–3 Ω/0.1; C 0.05–1 F/0.05; battery E 0–12 V/0.5; force 0–12 N/0.5; friction μ 0–0.5/0.02; initial v1 0–8 m/s/0.5; initial v2 0–6 m/s/0.5. External force remains a nonnegative constant +x input.

### Exact object anchors and inverses

| Input | World anchor and inverse | Layer / timing |
| --- | --- | --- |
| L1 | Actual rod-1 upper endpoint from `inductionDiagramGeometry`; the rod is centered at y=0, so L1 = 2 × abs(pointer.y) | `rods`; reset epoch only; clamp 0.5–2.0m, 0.1m |
| L2 | Actual rod-2 upper endpoint using effective L2 when legacy `railWidth2=0` | `rods`; reset epoch only; drag writes explicit L2 0.5–2.0m, 0.1m without changing L1 |
| External force | Vector base/tip at rod-1 application point, translated to the same screen-space +37px lane used by the painted green arrow | `forceVectors`; reset epoch only. Renderer is 24px/N, compact-width scaled, capped at 120px. The direct inverse is intentionally 0<F≤5N/0.5N so its full-size span matches the visible cap. At F=0 there is no painted arrow, and above 5N the full-size vector saturates; those two states use the rod-local numeric group and inspector for exact 0–12N editing. |
| Rod 1 scalar group | Initial rod-1 center (double x=0.3m; single x=−0.2m from `createInitialState` and `rodDisplayX`) | `rods`; mass1 + rodResistance1; externalForce added only when current force >5N; initial-only |
| Rod 2 scalar group | Initial rod-2 center, x=−0.9m in standard initial state | `rods`; mass2 + rodResistance2; double mode only; initial-only |
| Magnetic B group | Actual center field glyph (0,0), only when nonzero B causes it to be painted | `railsAndField`; initial-only; no invisible zero-field target |
| Single-load group | Actual circuit-element center at `(g.x2,0)` | `rods`; resistor mode exposes only R, capacitor only C, battery only E; initial-only |

No L handle is attached to a computed velocity/force/EMF readout. Incline remains inspector-only because the 2D rails are rendered horizontal; no false slope geometry is invented.

## E05 — `em-wireframe-rotation`

### Per-mode input classification

| Mode | Inputs by class | Local interaction / constraints |
| --- | --- | --- |
| Falling closed loop | G: loop size L and magnetic-region height H; S: signed B0, mass m, total R, initial downward speed v0, gravity toggle; D: loop shape and field profile; O: actual flux/cutting factor/EMF/current/force/energy/boundary events | L grip attaches to actual conductor; H grip attaches to a painted field boundary. B0 group is on a visible nonzero field glyph; mass/R group is on the loop. v0 stays in inspector because its existing velocity arrow is fixed display length, not a numeric scale. |
| Rotating rod | G: full rod length L; S: signed B, omega, R; D: mode; O: EMF/current/torque/drive power/work/Joule heat/swept flux | L grip on actual rod endpoint; B group on visible field glyph; omega at actual hub; R at actual schematic load. |
| Faraday disk | G: true disk radius L; S: signed B, omega, R; D: mode; O: actual disk flux (distinct from swept flux), EMF/current/torque/power/work/heat | Radius grip on actual disk rim; remaining local groups use the same field/hub/load anchors. No local B group when B=0 because there is no painted field glyph. |

The unchanged schema is authoritative: B −3–3 T/0.1; L 0.3–1.4 m/0.1; H 0.5–2.0 m/0.1; mass 0.1–3 kg/0.1; R 0.2–5 Ω/0.2; v0 0–6 m/s/0.5; omega −10–10 rad/s/0.5; gravity is boolean. Shape and field-profile choices remain discrete selector inputs.

### Exact object anchors and inverses

| Input | World anchor and inverse | Layer / timing |
| --- | --- | --- |
| L, falling circle | Actual rightmost circumference at (L/2,yc); new L = 2 × sqrt(x²+(y−yc)²) | `conductor`; initial-only; clamp 0.3–1.4m/0.1 |
| L, falling square | Actual upper-right corner at (L/2,yc+L/2); new L = sqrt(2) × distance(pointer,(0,yc)) | `conductor`; same bounds and step |
| L, falling triangle | Actual lower-right vertex at (L/2,yc−L/2) of the authored base-down triangle; same radial inverse as square because its vertex offsets are (L/2,−L/2) | `conductor`; same bounds and step |
| L, rotating rod/disk | Actual rod endpoint (L cos(angle), L sin(angle)) / disk rim; new L = sqrt(x²+y²) | `conductor`; initial-only |
| H, single field | Painted lower boundary y=−H | `fields`; reset-only; H=abs(y), 0.5–2.0m/0.1 |
| H, opposite double field | Painted interface y=−H shared by +B and −B zones | `fields`; same inverse and bounds |
| H, linear gradient | Painted lower boundary y=−2H | `fields`; H=abs(y)/2; same bounds. The gradient extent is 2H, not H. |
| B0, falling | Actual first-row glyph in top field zone at x=−1.5+1.5/7, y=−H/6 | `fields`; scalar group only while nonzero B paints the glyph |
| B, rotating | Actual grid glyph at (−0.48L,+0.48L), away from initial horizontal conductor | `fields`; scalar group only when B is nonzero |
| mass/R, falling | Actual conductor centerline: circle/square right side at (L/2,yc), triangle right-slope midpoint at (L/4,yc) | `conductor`; keys massM + resistanceR; initial-only |
| omega, rotating | Painted bearing/hub at (0,0) | `conductor`; key omegaRadS; initial-only |
| R, rotating | Center of painted dashed resistor rectangle at (1.92L,0) | `conductor`; key resistanceR; initial-only |

The old E05 size grip used (L/2,yc) for all falling shapes; that point is not on the authored triangle. Shape-aware anchors and inverse mappings now derive from the rendered circle/outline. H uses the same real rectangle boundaries as the renderer. The H handle is omitted after the moving scene scrolls the field out of its rendered follow view.

## Tests and evidence boundary

New focused source tests:
- `simulations/em-induction-double-rod/direct-manipulation.test.ts`: actual endpoint anchors; L1/L2 range and step; single/double availability; visible force inverse, zero vector, 5N cap, invalid-pointer rejection, t>0 hiding; mode-specific scalar keys/layers.
- `simulations/em-wireframe-rotation/direct-manipulation.test.ts`: shape-aware geometry anchors/inverses; single/dual/gradient H mappings; finite guard, off-field suppression, rotating rod endpoint and post-start hiding; mode-/glyph-specific scalar groups.

**NOT_RUN:** The new tests, typecheck/build, actual browser pointer/CDP touch gestures, screenshots, offline `file://` interaction, artifact equivalence, and focused E04/E05 regression jobs. No visual, browser, hardware, formal-ledger, or release acceptance is claimed. Existing E04/E05 physics engine and exact gold evidence are untouched and remain candidates for reuse; a root/public targeted run is required for verification.
