# C01 / C02 direct manipulation package receipt

- Branch: `cloud/v4-direct-dot-c01-c02`
- Product base: `4aee66d9b8f1a633bcc393b5416fa7f25144e9ab`
- Scope: `simulations/comp-rigid-rolling-slip/**`, `simulations/comp-chaos-normal-coriolis/**`, this receipt.
- Shared host, renderer, CI, UI tokens, evidence ledger, and formal acceptance status were not changed.
- Tests and browser/offline acceptance: focused tests are authored but were not executed in this environment. Root owns the cloud runner. No screenshot, run, or artifact is claimed.

## C01 — rigid rolling / slip conversion

### Inputs and controls
| Parameter | Classification | Direct treatment and constraint |
|---|---|---|
| `scenario` | D | Existing panel selector between flat slip conversion and four-body incline race; not interpolated. |
| `shape` | D | Selects the moment-of-inertia coefficient c in I = c m R²; object-local scalar group. |
| `massKg` | S | 0.5–10 kg, 0.5 kg grid; object-local scalar group. |
| `radiusM` | G (flat) / S (race) | Flat: radial control on the true body-radius segment, 0.06–0.30 m, 0.02 m grid. Race: precise scalar because race icons are schematic and not a physical-radius scale; panel and local group say so. |
| `v0Mps` | G (flat) | Existing signed COM-velocity vector; inverse maps its x component to −10–15 m/s, 0.5 m/s grid. |
| `omega0Radps` | G (flat) | Existing signed −ω₀R vector; inverse divides by current physical R and snaps to −150–100 rad/s, 10 rad/s grid. |
| `muK` | S | Object-local scalar, 0–0.8, 0.05 grid; labeled as active only in the slip phase. It is not presented as static friction. |
| `inclineDeg` | G (race) | Drag the actual selected track line about its midpoint; angle snaps to 5° increments within 5°–45°. |
| Derived v, ωR, u, vc, tc, energy, dissipated heat, forces, finish order | O | Derived/observed; no output is exposed as an input handle. |

C01 uses u₀ = v₀ − ω₀R and I = c m R². In flat slip conversion the kinetic-friction transition is tc = |u₀| / [μk g (1 + 1/c)]. The rolling speed follows the conserved contact angular-momentum relation vc = (v₀ + cRω₀)/(1 + c). For incline race, ideal rolling acceleration is a = g sin(θ)/(1 + c); the static-friction sufficiency condition remains separate from μk. The body-radius handle follows the rendered circle; race icon size is explicitly not treated as a physical ruler.

### Focused assertions added
`simulations/comp-rigid-rolling-slip/direct-manipulation.test.ts` covers vector inverses and schema snapping, radius mapping/bounds, actual track-angle mapping and step snapping, hidden initial handles after time advances, context-specific scalar keys/labels, and preservation of current parameters for non-finite/overflow inverse pointers. Every handle is gated by the painted `main` layer. Existing engine tests remain untouched.

## C02 — double pendulum / normal modes / Coriolis

### Inputs and controls
| Mode / parameter | Classification | Direct treatment and constraint |
|---|---|---|
| `mode` | D | Existing discrete mode selector. |
| Double-pendulum `theta1Deg,l1M` | G | First bob/rod hit target is the actual pivot-to-bob segment. Drag inverse maps polar angle and length independently to 0.1° and 0.1 m grids; angle 10°–175°, length 0.5–1.8 m. |
| Double-pendulum `theta2Deg,l2M` | G | Second rod is its own bob1-to-bob2 segment; inverse uses current first-bob position so a lower-rod drag does not change upper-rod parameters. Same declared angle/length bounds and grids. |
| Double-pendulum `m1Kg,m2Kg` | S | Object-local mass controls; no mass is inferred from marker size. |
| Normal-mode `normalExcite` | D | Real discrete selector among symmetric, antisymmetric and single-beat initial conditions; no continuous interpolation between mode labels. |
| Normal-mode `m1Kg,springKw,springKc` | S | Object-local group; m is explicitly one equal mass for each oscillator. |
| Coriolis `diskOmegaRadps,puckSpeedMps` | S | Object-local initial-condition group at the inertial panel's puck launch point. Schema retains Ω ∈ [−3,3] rad/s (0.2 step) and v₀ ∈ [0,2] m/s (0.1 step). |
| Poincaré points, normal-mode trajectories/frequencies/energies, Coriolis paths, frame errors and accelerations | O | Derived displays/measurements, not manipulable forces or output trajectories. |

Coriolis has no physical disk boundary: the displayed circles are reference windows. Neither the reference radius nor an output path is treated as a boundary or control. Normal-mode controls retain the equal-mass equations ωs = √(kw/m) and ωa = √((kw + 2kc)/m), with m = m1 for each oscillator; the selector sets the actual authored initial displacement. Double-pendulum endpoint manipulation is restricted to t = 0; handles disappear once simulation time advances, preserve current physical inputs on non-finite/overflow pointer inverses, and require the painted `main` layer while preserving the existing two-handle IDs and layout.

### Focused assertions added
`simulations/comp-chaos-normal-coriolis/direct-manipulation.test.ts` covers independent upper/lower rod angle-and-length inverses, rod-segment hit geometry, no mid-run double-pendulum initial handle, mode-specific local control groups, antisymmetric normal-mode initial state and its frequency oracle, Coriolis initial-velocity synchronization, the prior exact 45° angle-only physical case at fixed length, painted-layer gating, and no-op preservation of values for invalid/overflow inverse pointers.

## Acceptance boundary

The source and authored test changes are not a browser test, screenshot review, offline file:// test, or formal model acceptance. Those remain pending the root-owned exact isolated runner and real browser checks. No hardware touch test, formal ledger promotion, main merge, or release is claimed.
