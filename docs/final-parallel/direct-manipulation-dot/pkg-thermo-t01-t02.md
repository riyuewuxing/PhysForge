# T01/T02 direct-input package handoff

Baseline: `5f5794813570600eab652db16c335ef8057e3fe3`. Scope is limited to `simulations/thermo-piston-gas-laws/**`, `simulations/thermo-cycles-kinetic-md/**`, and this uniquely owned `pkg-thermo-*` note. No shared shell, global UI tokens, official qualification ledger, Chat branch, or isolated S03 files are touched.

## Parameter classification by mode

### T01 — thermo-piston-gas-laws

| Mode | Active parameter | Class | Direct-input decision |
|---|---|---|---|
| all | `mode` | D | Validated mode selector; no interpolation between different physical systems. |
| stop-pin-cylinder | `pinVolumeL` | G | Implemented: drag the visible lower-stop segment; inverse is world y → litres using the same stable apparatus scale, clamp 3–10 L and snap 0.5 L. Visible only at t=0; hidden with the apparatus layer. |
| stop-pin-cylinder | `molesN`, `initialTempK`, `targetTempK`, `heatingRateKPerS`, `pistonAreaCm2`, `pistonMassKg` | S | No natural screen-space degree of freedom. Keep exact panel inputs; candidate for object-local labelled chips on the cylinder/apparatus card. Do not turn piston position into temperature or mass. |
| mercury-tube-tilt | `tubeTiltDeg` | G | Implemented: drag the actual drawn tube axis; inverse is angle from its midpoint, clamp −90°…90° and snap 5°. It edits orientation, not the liquid interface. |
| mercury-tube-tilt | `mercuryCm`, `tubeLengthCm`, `pistonAreaCm2`, `targetTempK` | S | Not metric geometry in the current schematic: tube length and cross-section are not drawn to a documented scale; with overflow, the displayed mercury length is a derived equilibrium result and is not the reference charge. Keep labelled panel values; candidates for chips attached outside the tube body/open end. |
| multi-stroke-pump | `pumpDirection` | D | Discrete extract/inject operation choice; no continuous drag. |
| multi-stroke-pump | `pumpStrokesK` | D | Integer count 0–10 of completed ideal operations. Keep a discrete panel selection; do not drag the computed stage/pressure output. |
| multi-stroke-pump | `tankVolumeL`, `pumpDeltaVL`, `targetTempK` | S | Apparatus explicitly says volumes are schematic and not to scale; use labelled panel or future object-local scalar groups, not geometric resizing. |
| non-applicable | all other mode-specific fields | — | Hidden by `getParamFields`; no canvas handle or stale affordance. |

The cylinder diagram scale is now bounded from the schema maximum (V₀=10 L) and the ideal endpoint temperature, so it stays fixed while `pinVolumeL` changes. A changed stop can physically leave the piston initially pinned or already floating; the engine remains authoritative for that transition.

### T02 — thermo-cycles-kinetic-md

| Mode | Active parameter | Class | Direct-input decision |
|---|---|---|---|
| all | `mode` | D | Select one model family; no interpolation between MD and analytic cycles. |
| kinetic-md-box | `mdSpeedScale` | S | Existing labelled initial-speed rail; the value is a velocity multiplier, not a temperature multiplier. Handle is available only at t=0 and requires the visible `mainView` layer. |
| kinetic-md-box | `particleCountN` | D | Integer ensemble size in 50-particle increments. Keep a discrete field; no false continuous particle-count handle. |
| kinetic-md-box | `brownianPollen` | D | Add/remove one heavy tracer as a true discrete topology choice, not an input to the gas-only histogram. |
| kinetic-md-box | `seed` | D/configuration | Deterministic initial microstate selector; preserve exact integer via inspector, do not use it as a physical geometric drag. |
| cycle-carnot | `tHotK` | S | Existing labelled high-source rail, snapped by schema steps. It now clamps to the smallest 50 K value strictly above T_C for all drags from valid states; the explicitly crossed-reservoir preset can be dragged back to a valid request. |
| cycle-carnot | `tColdK`, `compressionRatioV2OverV1`, `molesN` | S | No independent screen-space object geometry in the current analytic chart; retain exact panel control and propose object-local value groups. |
| cycle-rect-pv | `tColdK`, `compressionRatioV2OverV1`, `rectPressureRatio`, `molesN` | S | These determine the analytic path and ledger; they are not draggable computed path vertices. Use labelled scalar controls near the cycle card if the shared host supports it. `tHotK` is intentionally absent because maximum temperature is derived from P, V and n. |
| non-applicable | remaining mode-specific fields | — | Hidden by `getParamFields`; no stale controls or handles. |

## Object-local scalar candidates for shared shell integration

These are design candidates, not shipped or accepted shell controls. Preserve the right-panel inspector as precise fallback; use units/schema steps and the same parameter/undo/reset source. Do not overlay the principal apparatus, text, or chart.

| Model/mode | Candidate scalar values | Local anchor/layer | Policy |
|---|---|---|---|
| T01 cylinder | n, T₀, T*, heating rate, S, mp | Cylinder outside edge near (-1.13, 0); `apparatus` | Separate from the stop-position G handle; reset/edit state only. |
| T01 mercury tube | h₀, L, S, T | Midpoint of the tube's open-side normal, computed from its current axis; `apparatus` | Never bind h₀ to the post-spill interface. Tube angle remains the sole geometry handle. |
| T01 pump | V, ΔV, T | Tank–pump assembly near (-1.15, 0.03); `apparatus` | Keep extract/inject and stroke count discrete. The explanatory picture is explicitly not to scale. |
| T02 MD | Initial speed multiplier sv | Adjacent to the MD box left boundary at `MD_SPEED_RAIL`; `mainView` | Initial-condition value only; hidden after t>0 until explicit reset. Never describe it as temperature. |
| T02 Carnot | T_H, T_C, rV, n | Cycle-card perimeter; `mainView` | T_H remains on its dedicated rail with strict T_H > T_C guard; other inputs stay labelled scalar values. |
| T02 rectangle | T_C, rV, rP, n | Cycle-card perimeter; `mainView` | Scalar controls only. Do not manipulate plotted vertices as independent states. |

## Validation and limits

Targeted Vitest files are included for both models. Parent-controlled public cloud validation is still required before claiming a test pass. These source-level tests do not demonstrate a real mouse/touch gesture, browser hit target, layer switch, zoom/DPR behavior, offline `file://` parity, or physical touch hardware. Those remain NOT_RUN until exact-run evidence is returned by the parent. No formal model qualification or strict acceptance count is changed here.
