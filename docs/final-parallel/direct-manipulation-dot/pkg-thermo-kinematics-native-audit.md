# T01/T02 and M01/M11 native-input audit package

## Scope and state

This package adds one Playwright audit runner, `scripts/audit-dot-direct-thermo-kinematics.mjs`, for the thermodynamic piston (T01), Carnot cycle (T02), kinematics chase (M01), and pendulum (M11) model-local direct inputs. It was authored on the exclusive branch `cloud/v4-direct-dot-thermo-kinematics`, fast-forwarded from the current shared Dot branch before authoring. The runner has **not** been built or executed by this package owner; root is responsible for the approved cloud fixture runs.

No product, shared shell, CSS, workflow, or acceptance-ledger files are changed. No Actions, build, local MCP, or browser run was invoked here.

## How root runs it

From the project workspace after the scoped public fixture is built:

- Web: `node scripts/audit-dot-direct-thermo-kinematics.mjs`
- File: `node scripts/audit-dot-direct-thermo-kinematics.mjs offline`

The offline invocation expects `artifacts/direct-offline-html/{model-id}.html` for each of the four models. If the file fixture includes a preset selector, the runner selects the named preset. Otherwise it checks every required initial parameter and reports HOLD if the fixture is not that exact preset; it does not silently substitute a different state.

Reports and original PNGs are written under `artifacts/dot-direct-thermo-kinematics-web/` and `artifacts/dot-direct-thermo-kinematics-offline/`. Each image is SHA-256 indexed in `report.json`. The report source uses `GITHUB_SHA`/ `GITHUB_COMMIT` when supplied by the runner.

## Native input sequences and independent physics oracles

All initial-condition geometry changes happen at the actual initial epoch. T01/T02 visible control points are taken from the model's painted Canvas marker (including its white outline); M01/M11 use the current model-specific camera/framing dataset and the shared world-to-screen transform. Every manipulation uses Playwright's real `page.mouse` pointer events and verifies the active parameter/readout. No simulation state or plugin callback is called directly.

| Model | Exact preset | Actual geometry drag | Direct scalar edit | Independent readback |
|---|---|---|---|---|
| T01 | `cylinder-pin-detach` | lower pin stop V₀: 5 → 7 L | n: 0.25 → 0.30 mol | checks pinned state and V=V₀; p=nRT/V; pV/(nRT)=1; positive stop reaction against P_atm+mg/A |
| T02 | `carnot-ideal-cycle` | high reservoir T_H: 600 → 700 K | V₂/V₁: 2.5 → 2.8 | checks T_H>T_C, η=1−T_C/T_H, W=nR(T_H−T_C)ln(V₂/V₁), Q_in=nRT_H ln(V₂/V₁), ΣQ=ΣW and ΣΔU=0 |
| M01 | `catchup-acceleration` | target initial position x_B0: 16 → 24 m | A initial velocity v_A0: 0 → 2 m/s | after actual playback, checks x_A=v_A0t+½a_At², x_B=x_B0+v_B0t+½a_Bt² and corresponding velocities/separation |
| M11 | `small-angle-pendulum-reference` | bob pose: (θ₀=2°, L=1 m) → (30°, 1.5 m) | mass: 1 → 2 kg | checks ω₀=√(g/L), initial U=m g L(1−cosθ), initial tension m g cosθ, then recomputes K/U/string tension from the measured running state and checks conservative energy drift <1% |

The M01 and M11 rows wait for genuine browser simulation time and then compare the rendered state against analytic formulae, rather than declaring a result from parameter changes alone. T01/T02 are intentionally verified as static/reset-state conditions because these controls define initial apparatus/reservoir conditions.

## What a PASS means—and does not mean

A runner row marked `PASS_SCOPED` means the named web or file fixture completed this exact interaction and model-local oracle without recorded page errors or off-site requests. It is not a strict A–G signature, a full-model qualification, a claim about untested presets, or evidence for hardware/iPad/GPU/BYOK acceptance. Root must run and inspect both invocations independently before reporting parity or acceptance. A failed or mismatched offline preset is a HOLD, not a waived test.
