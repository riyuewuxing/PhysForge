# E09 direct-manipulation package contract

Baseline: `cloud/v4-direct-manipulation-dot` at `553c1d77e26190972e2d4bb49c05bbb28dbcc2b1`.
Model: `em-lc-rlc-oscillation`.

## Parameter classification and constraints

`mode` is a discrete circuit-configuration choice. Its panel inputs are mode-filtered:

| Mode | Editable inputs | Explicitly inactive |
| --- | --- | --- |
| `lc-undamped` | (q_0,L,C) | (R) is forced to 0 by the ideal LC model; drive amplitude and frequency are unused |
| `rlc-damped` | (R,L,C,q_0) | drive amplitude and frequency are unused |
| `rlc-ac-resonance` | (omega,R,U_m,L,C) | (q_0) is forced to 0 at the driven epoch |

Units and schema intervals/steps: (L=0.05ldots1.0,H) (0.05 H), (C=0.02ldots0.5,F) (0.02 F), (R=0ldots6,Omega) (0.2 Ω), (q_0=-1ldots1,C) (0.1 C), (U_m=0ldots20,V) (2 V), (omega=1ldots35,rad/s) (0.1 rad/s). A scalar control uses the plugin schema; it must not infer values from circuit geometry or from analytical reference output.

Charge, current, voltage, electric/magnetic energy, total stored energy, heat, source work, period measurements, impedance/reference peak and regime classifications are output/observation values (O), never direct inputs.

## Anchors and time policy

The world points come from `lcScene`; each numeric control group must be attached to `circuit` unless noted otherwise:

| Input | Applicable mode(s) | World anchor | Reason |
| --- | --- | --- | --- |
| (L) | all three | ((-0.37,0.17)) | centerline of the drawn inductor coil |
| (C) | all three | ((-2.73,0.06)) | center of the two capacitor plates |
| (q_0) | undamped/damped only | ((-2.73,0.15)) | upper plate whose signed initial charge is (q_0) |
| (R) | damped/driven only | ((-1.55,1.04)) | center of the series resistor body; at (R=0) the circuit renders an ideal wire, so the input remains a model parameter rather than a draggable object |
| (U_m) | driven only | ((-1.55,-0.72)) | center of the AC source symbol |
| (omega) | driven only | ((x_omega,-2.18)), with (x_omega=-2.6+5.2(omega-1)/34) | existing frequency-axis drag handle on `phasorPlot`; do not duplicate it with a scalar group |

All scalar groups follow the SDK's initial-only contract. (q_0,L,C,omega) must not alter a running state: changing (q_0) would desynchronize the declared initial charge, changing (L/C) changes stored energy without switched-parameter work, and the engine evaluates the drive as (U_mcos(omega t)), so a live frequency change can jump phase. The model's (omega) handle is therefore offered only at (t=0). The handle is finite-guarded, clamps to 1–35 rad/s, quantizes to 0.1 rad/s and requires the visible `phasorPlot` layer.

The host's initial-only reset behavior also applies to (R) and (U_m), even though the circuit equation can be extended continuously for those inputs. This conservative policy keeps all object-local groups consistent and avoids silently implying a live control event that the model does not record.

## Regression coverage

`direct-manipulation.test.ts` covers mode-specific inputs, rail/world mapping, units, finite fallback, bounds and quantization, layer contract, and initial-only visibility. Browser mouse/touch, hidden-layer interaction parity, and file:// export remain for parent integration; no physical hardware evidence is claimed.
