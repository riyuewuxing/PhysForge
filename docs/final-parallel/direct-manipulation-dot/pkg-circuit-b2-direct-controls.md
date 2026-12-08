# B2 direct-manipulation package contract

Baseline: `cloud/v4-direct-manipulation-dot` at `553c1d77e26190972e2d4bb49c05bbb28dbcc2b1`.
Model: `builder-circuit-mna` (`simulations/circuit-dc-capacitor-mna`).
Only the schematic is a physical component layer; plots/meters/current arrows are readouts, not input objects.

## Input/output classification

`topology` is a discrete topology choice, not a continuous drag. `switchClosed` is a discrete choice only in RC-transient (charge vs discharge) and nonlinear-lamp-diode (diode vs lamp). The schematic does not yet draw a real switch body, so keep those choices in the explicit selector rather than inventing a hidden toggle target.

The active continuous inputs exposed in the inspector are now topology-specific:

| Topology / state | Active inputs | Deliberately absent |
| --- | --- | --- |
| divider-lamp | `emf`, `internalR`, `sliderR` | `r1`, `r2`, `capacitance`, `switchClosed` |
| closed-power | `emf`, `internalR`, `sliderR` | `r1`, `r2`, `capacitance`, `switchClosed` |
| series-parallel-dynamic | `emf`, `internalR`, `r1`, `r2`, `sliderR` | `capacitance`, `switchClosed` |
| rc-transient, switch closed | `emf`, `internalR`, `r1`, `capacitance`, `switchClosed` | `r2`, `sliderR` |
| rc-transient, source disconnected | `r1`, `capacitance`, `switchClosed` | `emf`, `internalR` (source values are not connected) |
| rc-bridge-charge | `emf`, `internalR`, `r1`, `r2`, `sliderR`, `capacitance` | `switchClosed` |
| nonlinear-lamp-diode | `emf`, `internalR`, `sliderR`, `switchClosed` | `r1`, `r2`, `capacitance` |

All computed node voltages, current branches, terminal values, output power, efficiency, capacitor charge/current/energy and model-error flags are class O (read-only). Do not create a drag handle from any of those readouts.

The native schema constraints remain the source of truth: `emf 0–24 V / 1 V`; `internalR 0–10000 Ω` (inspector uses 0.2 Ω steps through 5 Ω, otherwise 1 Ω); `r1 1–10000 Ω` (inspector caps at 20 Ω while the current value is ≤20 Ω, otherwise 10000 Ω; 1 Ω step); `r2 1–20 Ω / 1 Ω`; `sliderR 0–20 Ω / 0.5 Ω`; `capacitance 1e-6–0.5 F` (1 μF steps below 0.01 F, otherwise 0.01 F). All ranges, including the dynamic classroom ranges, must be taken from `getParamFields`, not re-created in a control.

## Exact direct-object anchors

Coordinates below are world-space coordinates from `topologyEdges` and `dividerView.geometry`, not screen guesses. Every model-local scalar group should require `schematic`. Groups are proposed API data for root to wire; this package does not add a duplicate custom overlay.

| Input/object | Modes | World anchor | Layer / behavior |
| --- | --- | --- | --- |
| Source emf (E) | ordinary topologies | ((-1.70,0)), center of source battery | `schematic`; initial-only scalar group |
| Source emf (E) | divider-lamp | ((-2.05,0.167)), divider battery center | `schematic`; initial-only scalar group |
| Internal resistance (r) | ordinary topologies | ((-0.93,1.12)), center of source resistor | `schematic`; initial-only scalar group |
| Internal resistance (r) | divider-lamp | ((-1.175,1.427)), center of source resistor | `schematic`; initial-only scalar group |
| (R_1) | series-parallel | ((-0.04,1.12)), real series resistor | `schematic`; initial-only scalar group |
| (R_1) | RC charging / discharging | ((0.125,1.12)) when charging; ((0,1.12)) when discharging | `schematic`; initial-only scalar group |
| (R_1) | RC bridge | ((-0.22,0.555)), upper left bridge resistor | `schematic`; initial-only scalar group |
| (R_2) | series-parallel | ((0.32,0)), lower right branch resistor | `schematic`; initial-only scalar group |
| (R_2) | RC bridge | ((1.70,-0.555)), right lower resistor; the shared parameter also controls its equal left counterpart | `schematic`; initial-only group, label must make linked pair clear |
| (C) | RC-transient | ((1.70,0)), capacitor center | `schematic`; initial-only scalar group |
| (C) | RC bridge | ((0.74,0)), bridge capacitor center | `schematic`; initial-only scalar group |
| (R_p) | nonlinear-lamp-diode | ((0.125,1.12)), horizontal series resistor center | `schematic`; initial-only scalar group, **not** a length/geometry parameter |
| (R_p) | closed-power / series-parallel | ((1.70,y)), actual vertical variable-resistor body, (y=-0.7+1.4R_p/20) | existing physical drag handle; `schematic`; live geometry input; no duplicate scalar group |
| (R_p) | RC bridge | ((1.70,y)), actual upper right vertical resistor, (y=0.20+0.71R_p/20) | existing physical drag handle; `schematic`; live geometry input; no duplicate scalar group |
| (R_p) | divider-lamp | ((0.17,y)), real wiper, (y=-1.093+2.52R_p/20) | existing physical wiper handle; `schematic`; live geometry input; no duplicate scalar group |

The slider parameter is electrical resistance, not a literal movement-dependent resistor length. The existing handles map only the actual variable-resistor path, clamp to 0–20 Ω and quantize to 0.5 Ω. This patch adds a required `schematic` layer to the handles so hiding the physical circuit removes the interaction target.

## State timing

The shared direct scalar-group host is initial-only. Numeric group edits should be accepted at the reset epoch and restart/reset before dynamics resume. The existing `sliderR` controls are genuine physical rheostat/wiper inputs; they can remain live on the steady/DC and bridge topologies because they change a circuit input without moving any computed output. RC capacitor state and its charge/energy are not editable; `capacitance` changes go through reset-only scalar controls. A switch action must be an explicit topology event, not a hidden continuous drag.

## Regression coverage

`plugin.test.ts` verifies the active-input set per topology (including disconnected-source RC discharge), exact resistor-axis/wiper endpoints, 0.5 Ω quantization/clamping, and schematic layer ownership. These are focused source-level tests; real browser/touch and exported offline gesture parity remain for the parent integration gate.
