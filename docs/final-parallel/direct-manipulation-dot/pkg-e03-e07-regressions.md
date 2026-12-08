# E03 / E07 package regressions

| Prior failure mode | Guard added |
|---|---|
| E03 applied-field drag accepted non-finite pointer coordinates and had no layer contract. | Each vector component independently falls back to its current schema value on non-finite input, then clamps/snaps to the declared bounds/0.1 step. The handle declares origin (0,0), requiredLayer mainStage, and is absent outside equivalent-gravity mode and after time advances. |
| E03 exposed only qE/m while the visibly painted pendulum bob/rod had no corresponding initial-geometry edit. | The bob point now controls the same L/θ inputs used to render r=L(sin θ, −cos θ); the full actual rod is the hit segment. The inverse preserves angle convention, clamps and snaps exact schema values, and rejects the singular origin/non-finite pointer without moving the pendulum. |
| E03 editing applied field or bob after the experiment began could change the conserved-field energy or initial state without a declared history reset. | Both E03 geometric handles are returned only while state.t === 0. |
| E07 duty handle could change the source waveform during accumulated heat history, and had no required-layer gate. | It is initial-state-only and declares requiredLayer powerFill. Its x→D mapper clamps to [0,1], snaps to 0.05, and preserves the existing D for non-finite pointer/degenerate rail geometry. |
| E07 duty rail could still be painted when its graph layer was hidden although the handle was required to belong to a visible layer. | dutyRailVisible(p,layers) now gates both the rendered rail and tests; hidden powerFill cannot leave the duty interaction visible/active. |
| E07 abstract synthetic waveforms could be misrepresented as a real coil output by attaching coil controls. | The coil scalar group is limited by the engine's isGeneratorLoad predicate (sine and ideal rectifiers only); square, sawtooth and DC+AC remain separate teaching waveforms with no coil-local group. |

Tests added but **not run by this worker**: the two direct-manipulation.test.ts files. See pkg-e03-e07-ledger.md. No assertions or visual acceptance are claimed as passed.
