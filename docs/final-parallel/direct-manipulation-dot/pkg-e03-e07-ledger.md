# E03 / E07 direct-manipulation package ledger

- Scope: simulations/em-ac-field-oscilloscope/**, simulations/em-ac-generator-rms/** and this unique pkg-e03-e07* package documentation only.
- Public source base: cloud/v4-direct-manipulation-dot at 2091e8d88c8a68c76d9ba878f5fbbcf5955690ba; work branch: cloud/v4-direct-dot-ac.
- Status: source and focused tests prepared, **not yet browser/offline accepted**. This is a package candidate, not a formal model signoff.

## Change summary

| Model | Product change | Physical/input contract |
|---|---|---|
| E03 equivalent-gravity | The actual rigid-rod segment and bob are now direct editable geometry at the valid initial state. The qE/m vector is an explicit origin-based vector input. Both require the painted mainStage layer. | Bob drag inverts the actual rendered metric point r=L(sin θ, −cos θ) to L and θ, quantizing to the parameter schema. qE/m control uses a declared 0.1 world-unit/(m/s²) display scale; its mapping is not interpreted as a metric force-vector length. |
| E07 generator modes | The source values are offered in an object-local scalar group at the real displayed coil, only for sine / ideal half-wave / ideal full-wave generator cases. The duty rail uses the graph's real phase axis and is tied to its powerFill visibility. | Source and duty edits are available at t=0 only: changing these inputs after time advances would invalidate accumulated heat/history. The coil group does not imply a generator for the separate synthetic waveforms. |

## E03 parameter/input inventory

The existing getParamFields remains mode-sensitive; computed screen points, field acceleration, pendulum state/energy and rod reaction are observables, not draggable inputs.

| Mode | Active editable keys (schema range / step) | Direct path / disposition |
|---|---|---|
| Square AC | periodT 0.6–4.0 s / 0.2; accelA0 0–10 m/s² / 0.5 | Exact, non-spatial source scalars remain in the inspector. The four particle lanes are trajectories, not the field apparatus; do not drag a computed particle as an initial/source value. |
| Sine AC | periodT 0.6–4.0 s / 0.2; accelA0 0–10 m/s² / 0.5 | Same rationale as square AC; no fictitious field plate/control object is drawn in this mode. |
| CRT/Lissajous | uAccelV 0–2400 V / 100; uXMaxV, uYMaxV 0–200 V / 5; periodT 0.6–4.0 s / 0.2; freqRatioYOverX 0.5–4 / 0.5; phaseDeltaDeg 0–180° / 15 | These are independent source inputs. The scene draws the true output screen trace but not an electron gun or deflection-plate apparatus. Keep the scalars in the inspector rather than claiming a screen-point drag edits source voltage; the beam status, screen coordinates and trace remain outputs. |
| Equivalent gravity | eqFieldAccelX −15–15 m/s² / 0.1; eqFieldAccelY −8–12 m/s² / 0.1; pendulumLengthL 0.5–2 m / 0.1; initialAngleDeg −180–180° / 5 | eq-field edits the true applied qE/m vector with per-axis schema clamps and 0.1 display scaling. eq-bob hits the actual pivot-to-bob rod and sets L/θ from the bob point; L is clamped/snapped to 0.5–2 m / 0.1 m and θ to −180–180° / 5°. Both are withheld once state.t !== 0 and hidden with mainStage. |

mode is a discrete model choice, not continuously interpolated. The input set is unchanged from the model schema; no displayed observable becomes an input. The bob inverse preserves the scene's sign convention: θ = atan2(x, −y).

## E07 parameter/input inventory

| Mode | Active inputs (schema range / step) | Direct path / disposition |
|---|---|---|
| Sine, half-wave, full-wave | turnsN 1–30 / 1; magneticB 0–2 T / 0.1; coilAreaS 0.05–0.5 m² / 0.05; freqHz 0–5 Hz / 0.5; loadR 2–30 Ω / 2 | Real generator/ideal-rectifier modes paint the coil and applied-field region. A local group anchored at coil center (−1.45, 0) on coil3d exposes only N, B, S, f. No R control is attached to a nonexistent resistor: R stays in the exact inspector. |
| Duty square | Same N/B/S/f/R plus dutyCycleD 0–1 / 0.05 | duty-cycle maps the graph rail's x fraction exactly to D in 0.05 increments. It exists only at t=0, and requires powerFill; the drawn rail now uses that same layer gate. |
| Sawtooth | Same N/B/S/f/R | Synthetic teaching waveform, not represented as a bare rotating-coil output; no coil-local scalar group. |
| DC + sine | Same N/B/S/f/R plus dcOffsetV 0–20 V / 2 | Independent synthetic teaching waveform; the DC input stays in the inspector and no physical coil controls are offered. |

waveform is a discrete mode choice. For the synthetic square/sawtooth/DC+AC modes, NBSω is the amplitude calibration documented in PHYSICS_SPEC.md; it is not a claim that a bare coil produces those waveforms. uPeakV, source/load voltage, flux, current, RMS, instantaneous/average power and accumulated Joule heat are outputs. The generic duty editor uses the existing shared scalar UI contract only at the actual model-provided apparatus anchor; no duplicate UI component or host changes were introduced.

## Focused test source and verification boundary

New files:
- simulations/em-ac-field-oscilloscope/direct-manipulation.test.ts
- simulations/em-ac-generator-rms/direct-manipulation.test.ts

The tests cover exact mode input selection; the true bob/rod and field anchors; geometric inverse/quantization/clamps/non-finite input; removal of initial-condition controls after time advances; E07 real-vs-synthetic mode eligibility; source-group key/layer/anchor; duty axis bounds/step/non-finite behavior; duty rail/handle layer parity; and history guard.

**NOT_RUN here:** Vitest, package/web typecheck/build, actual browser pointer/touch gestures, root/subpath shell, standalone file:// gesture parity, final screenshots, physical touchscreen, and full model/preset acceptance. Parent/root owns targeted public-runner tests and integration. No workflow was dispatched from this package.
