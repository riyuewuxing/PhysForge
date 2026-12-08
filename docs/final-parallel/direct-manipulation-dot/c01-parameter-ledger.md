# C01 per-preset direct-manipulation ledger

- Scope: only C01, model id comp-rigid-rolling-slip, three presets below.
- Product basis: cloud/v4-direct-manipulation-dot at f6eba2721aec0f23917aa997dec211f1b904e21b (R30); the audit child branch was fast-forwarded to this upstream head before adding this ledger.
- This ledger is a source-grounded input/output map, not a browser receipt or formal acceptance. No acceptance row is promoted here.
- Formal C01 per-preset direct-manipulation status remains 0/3 until the parent runs and reviews the new exact-scope web/file fixture. The old representative R19 receipt is reused only for its unchanged, named baseline and not rerun.

## Classification and live controls

G = a visible spatial quantity whose actual canvas geometry is directly manipulated. S = a numeric/closed-enum model input edited through the model-local scalar group. D = a discrete topology/constitutive selection (including the existing selector in the model panel or the select control inside a scalar group). O = derived/read-only output; it must not be made an input.

All three preset files are immutable stock rows; changing a control is a runtime edit, not a change to preset source.

| Preset | Active inputs and classification | Hidden, ignored, or derived |
|---|---|---|
| solid-sphere-slip-to-roll | D scenario=flat-bowling-slip; D shape=solid-sphere; S massKg=2.0 kg; G radiusM=0.12 m via the true body-radius segment; G v0Mps=7.0 m/s via signed COM-velocity vector; G omega0Radps=0 via the signed -omega0 R vector; S muK=0.25 via slip-properties | inclineDeg=20 is not returned by getParamFields in flat mode and has no role in the horizontal model. O: t,x,v,omegaR,slipSpeed/current u, energy terms, friction, acceleration, contact-point angular momentum, transition to rolling. |
| bowling-backspin-return | D scenario=flat-bowling-slip; D shape=solid-sphere; S massKg=2.0 kg; G radiusM=0.12 m; G v0Mps=4.0 m/s; G omega0Radps=-120 rad/s; S muK=0.30 | inclineDeg=20 is hidden/irrelevant as above. O: the same horizontal state and energy outputs; the expected transient includes v crossing zero while u=v-omega R remains positive, then u approaching zero at the exact hybrid transition, followed by reverse rolling and return across x=0. |
| four-rigid-bodies-incline-race | D scenario=incline-race; D shape=solid-sphere (selects the highlighted/selected body and its readout); S massKg=1.5 kg; S radiusM=0.12 m via race-properties, explicitly not a geometric radius drag because the four icons are schematic; G inclineDeg=25 degrees by dragging the actual selected track line | v0Mps=0, omega0Radps=0 and muK=0.30 remain stored but are omitted from getParamFields in race mode; race initialization sets v=omega=0 and the ideal pure-roll race does not use muK. O: selected-body t,x,v,omegaR, energies, acceleration and requiredStaticMu; all four visible body rows report s,v,a and the minimum static-friction ratio. |

## Constitutive / observation contract

The model uses I=c m R^2 with c=0.4 solid sphere, 0.5 solid cylinder, 2/3 hollow sphere, and 1 thin ring.

In flat slip mode, signed contact slip is u=v-omega R. For positive u, the kinetic-friction force is -muK m g, a=-muK g and alpha=muK g/(cR). The exact slip-to-roll event time and rolling speed are:

- tc=|u0|/[muK g(1+1/c)] for muK>0, where u0=v0-omega0 R.
- vc=(v0+c R omega0)/(1+c).
- At transition v=omega R and u=0. Contact-point angular momentum m R v+I omega is conserved while slipping; dissipated heat is derived from the analytic integral m c/[2(1+c)](u0^2-u^2), not inferred from a plot.
- muK=0 has no finite transition. The local UI labels it as active only in the slip segment; it is not a static-friction value.

For the race, ideal no-slip acceleration is a_i=g sin(theta)/(1+c_i), distance s_i=0.5 a_i t^2 and speed v_i=a_i t. The displayed minimum static-friction condition is mu_s >= c_i/(1+c_i) tan(theta). The product does not expose an actual mu_s input: do not claim the race has independently verified available traction. Mass and physical R affect inertia/energy but cancel from ideal acceleration; race icon radius is deliberately schematic and is not scaled from R. The four simultaneous rows, not the selected body alone, are needed to verify ordering and unequal inertias.

## Browser work in audit-dot-direct-c01-complete.mjs

The new runner intentionally excludes solid-sphere-slip-to-roll from its execution list. Its unchanged R19 web-mouse/file-touch receipt is retained as representative physics evidence only; it does not validate the direct geometry handles or the other two presets.

The runner will exercise bowling-backspin-return and four-rigid-bodies-incline-race in both web and disconnected file contexts. Web uses native mouse events; file mode uses browser-native touch pointer events. Both assert that down/move lands on the actual simulation canvas, and report the observed pointerType. File mode accepts named exports at artifacts/direct-offline-html/comp-rigid-rolling-slip-bowling-backspin-return.html and artifacts/direct-offline-html/comp-rigid-rolling-slip-four-rigid-bodies-incline-race.html; if absent, its generic C01 HTML must provide a preset selector.

Backspin scripted edits:
1. At t=0, drag the real signed initial-velocity, initial-omega, and body-radius markers to v0=5.0 m/s, omega0=-100 rad/s, R=0.16 m. These are geometry inputs, not canvas pans.
2. Confirm slip-properties contains exactly shape, massKg and muK (not radiusM); reject off-grid mass=2.25 kg without changing the parameter; then apply shape=solid-cylinder, mass=2.5 kg and muK=0.35.
3. Recompute independently from the actual live values (c=0.5): u0=21 m/s, tc=2.0408163265 s, vc=-2.0 m/s, a=-3.43 m/s^2 before the event, and static-free reverse rolling after the event. Verify a live pre-event state with v<0 while u>0, the post-event v≈omegaR≈-2 m/s and u≈0, energy plus analytic heat closure, and x<0 after the analytic return time (about 3.57143 s). This proves both the backspin reversal and return trajectory without using an authored screenshot as a physics oracle.
4. After time advances, assert that the actual scalar group and painted initial handles disappear; stale-pointer movement must not alter initial values.

Race scripted edits:
1. At t=0, drag the actual selected sphere track to 32 degrees and verify the model snaps the geometry gesture to the 5-degree grid at 30 degrees.
2. Verify race-properties contains exactly shape, massKg and radiusM. Reject off-grid R=0.13 m (the schema lattice from min 0.06 by 0.02) without changing R. Apply shape=thin-ring, mass=2.5 kg and physical R=0.16 m; assert hidden/irrelevant v0, omega0 and muK are not presented as live fields.
3. From a live t>0 frame, independently calculate the selected thin-ring acceleration 2.45 m/s^2, s=0.5at^2, v=at and requiredStaticMu=tan(30 degrees)/2. Read back the actual host-computed selected mechanics and the four actually painted text rows; check each shape's a, s and v, with the expected sphere > cylinder > hollow-sphere > ring ordering.
4. After playback, assert the local scalar group and direct angle marker are unavailable and pointer movement on the former marker does not change theta.

Artifacts from the runner are evidence for the parent to inspect, not an automatic strict pass. Root must review the produced report, screenshots, and exact run artifact; source checks, this map, and R19 alone do not close the two new rows.
