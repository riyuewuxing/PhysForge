# X01/X02 直接操作输入审计与交接回执

- Public repository: `riyuewuxing/PhysForge`
- Work branch: `cloud/v4-direct-dot-experiments`
- Pinned audit base: `5f5794813570600eab652db16c335ef8057e3fe3`
- Actual branch parent: `2091e8d88c8a68c76d9ba878f5fbbcf5955690ba` (the pinned commit plus the two already-present scalar pilot/UI-spacing commits)
- Owned product paths: `simulations/exp-mechanics-error-lab/**`, `simulations/exp-electrical-error-lab/**`

This is a model-local implementation checkpoint, not a qualification-ledger update or release acceptance. The shared host and runner remain root-owned. It does not claim browser, offline, touch hardware, screenshot, CI, or full-product validation.

## X01 `exp-mechanics-error-lab` input inventory

| Mode / key | Type | Range / step | Direct operation / reason |
| --- | --- | --- | --- |
| `scenario` | D | 5 discrete modes | Selector remains in the inspector; changes experiment contract, not continuous interpolation. |
| `cartMassKg` | S | 0.1–1.5 kg / 0.05 | Precise inspector. The rendered a–F/tape views do not draw the cart as a manipulable mass. |
| `hangerMassKg` | S | 0–0.5 kg / 0.01 | Precise inspector; no visible hanger/body exists in the current view. |
| `trackTiltDeg` | S | 0–10° / 0.5 | Precise inspector; no incline geometry is drawn, so mapping pointer location to tilt would invent a spatial control. |
| `frictionForceN` | S | 0–0.3 N / 0.01 | Precise inspector; it is a model parameter, not a visible force-vector input. |
| `readingNoiseMm` | S | 0–0.8 mm / 0.05 | Precise inspector; seeded readout uncertainty, not a geometric property. |
| `seed` | S | 1–99,999,999 / 1 | Precise inspector; deterministic PRNG configuration, not a physical quantity. |
| `phyphoxOverlayCsv` | D | two declared choices | Selector remains an explicit choice; the built-in values are examples, not claimed real measurements. |
| `rulerOffsetCm` | G (measurement-frame geometry only) | −5–20 cm / 0.1 | Drag the visible zero mark on the tape. It translates readout coordinates, not the underlying motion or interval differences. The handle now requires visible `tape` layer. |
| `syntheticAccelerationMps2` | S initial condition | 0–5 m/s² / 0.1 | New local exact-value group anchored at the visible synthetic tape; only shown in `synthetic-tape` mode and gated by `tape`. This mode is a static analytic sample, not an animation. |
| `aTrueMps2`, `aDiffMeasuredMps2`, error, intercepts, OLS, R², dots/curve, overlay points | O | computed | Read-only; no output-to-input handles. |

X01's ordinary graph/tape scenarios still have no drawn cart/hanger/incline. Their physical scalar inputs therefore remain in the inspector rather than receiving decorative, non-invertible handles. The zero-mark gesture is affine over an offset-independent tape domain and clamps/snaps to the declared limits.

## X02 `exp-electrical-error-lab` input inventory

| Key | Type | Range / step | Direct operation / reason |
| --- | --- | --- | --- |
| `mode`, `emfWiring`, `bulbWiring`, `vernierDivisions` | D | finite selectors | Inspector selection; these change circuit topology or instrument resolution and must not be continuously interpolated. |
| `emfVolts` | S | 1.5–12 V / 0.5 V (mode-specific field range is retained) | Exact local input at the actual source in E/r and bulb modes. |
| `rInternalOhm` | S | 0.2–4 Ω / 0.2 Ω | Exact local source-assembly input in E/r mode. |
| `rAmmeterOhm`, `rVoltmeterOhm` | S | 0.05–2 Ω / 0.1 Ω; 20–3000 Ω / 50 Ω | Precise inspector; the measurement meters remain independent inputs. No derived fitted r is made draggable. |
| `rheostatMaxOhm` | S | 5–100 Ω / 5 Ω | Exact local entry at the visible variable-resistor apparatus in bulb mode. |
| `rheostatTapFrac` | G | 0–1 / 0.05 | New direct wiper handle in both divider and current-limit modes. Divider inverse map is bottom-to-top to match the model's lower/upper resistance fractions; current-limit map spans the complete existing resistor element from its left to right terminal, with the right-terminal segment active per the engine's Rs=(1−f)R law; endpoints and values snap to 0.05. The visible slider is drawn at the same forward-map coordinate. |
| `halfBiasSupplyV` | S | 1.5–12 V / 1.5 V | Exact local input at the half-bias supply. |
| `rgTrueOhm` | S | 20–300 Ω / 10 Ω | Exact local entry at the actual galvanometer symbol. Inferred `rgMeasuredOhm` remains output-only. |
| `targetVernierMm` | G, true object length | 0–50 mm / 0.001 mm | Drag the physical jaw continuously at the schema's 0.001 mm step. The actual jaw is positioned at the true target; display reading independently quantizes to 1/N mm for N=10/20/50. |
| `targetMicrometerMm` | G, true object length | 0–20 mm / 0.001 mm | Drag the physical thimble/body at the schema's 0.001 mm step. The true barrel edge follows this value; the reading independently quantizes to 0.01 mm. |
| fitted E/r, half-bias inferred Rg, lamp I/U/work point, quantized readings and error | O | computed | Read-only; no output-value manipulation handles. |

### Physical/quantization correction

Previously the instrument handles snapped the *true target* to the instrument's display resolution, making quantization error disappear during direct dragging, and the drawn jaw/barrel followed the rounded readout. The work now keeps true length at the declared 0.001 mm parameter step and positions the jaw/barrel from that true length; the displayed reading and absolute quantization error remain independently calculated from the instrument resolution. Test examples in the new focused suite: true caliper target 23.467 mm reads 23.50/23.45/23.46 mm for 10/20/50 divisions with 0.033/0.017/0.007 mm error; micrometer target 5.737 mm reads 5.74 mm with 0.003 mm error.

## Changes in this checkpoint

- X01 plugin: tape-layer visibility for the zero handle; exact local acceleration input only on the visible synthetic tape.
- X02 plugin/geometry: mode-scoped scalar groups; directly draggable rheostat wiper with exact forward/inverse geometry in both wiring modes; continuous true-length instrument handles; rendered caliper/micrometer geometry and the run-time rendered-state coordinates follow true target values, not rounded readouts.
- Added model-local focused test files: `simulations/exp-mechanics-error-lab/direct-manipulation.test.ts` and `simulations/exp-electrical-error-lab/direct-manipulation.test.ts`.

## Verification boundary / handoff

- Repository visibility was verified as `public`; the unique branch was created from the actual branch head above. No workflow file was added, no Action was triggered, no main/Chat merge/deployment/official acceptance ledger was changed.
- The attached Dot cloud workspace is read-only. I did not claim tests passed: the two new test files, typecheck/build, browser interaction, offline `file://` export, screenshot review and actual touchscreen hardware are **NOT_RUN here**. Root owns the public scoped runner and shared-host browser gates; run the exact two focused test files plus required affected model/browser/standalone checks before using this candidate.
- No screenshot, public-run ID, or image/archive hash was generated by this subtask. No formal signature or global progress percentage is claimed.
- Review specifically that object-local scalar buttons do not overlap each other/apparatus in the shared host; host placement and the root-owned runner were not altered here.
- Hardware touch, offline HTML interaction and full A–G model acceptance remain NOT_RUN. Candidate only; no formal qualification promotion.

