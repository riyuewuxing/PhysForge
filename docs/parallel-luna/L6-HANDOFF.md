# L6 handoff — independent references for Cloud intent coverage

Date: 2026-11-30
Branch: `local/luna-v4-parallel-20261130`
L6 T0: `2026-11-30T17:11:23.4211234+08:00`
Cloud source reviewed: `origin/cloud/v4-development@975aa675d40536fb46586e0a9be1b9f345a53864` (commit time 17:27:24 +08:00)
L6 freeze SHA, T1 and T2: recorded at package close below.

## Coverage decision

The frozen L3 benchmark remains unchanged at 36 cases. Its expected model IDs cover M11 (`mech-shm-resonance`, 6 cases), B2 (`builder-circuit-mna`, 5), O01 (6), W02 (5), X01 (5), X02 (5), and four reject cases. Of Cloud's original 11 intent kinds, the existing references cover small-angle pendulum and RC charge/discharge; the other eight kinds had no corresponding independent answer.

The first addendum supplies 14 cases: eight ordinary references for those uncovered kinds, three physical boundaries, and three explicit compile-rejection cases. The 36+14 core inventory contains 50 unique IDs. Cloud then added five intent kinds in `bca5244` for pendulum event semantics and lab-scale RC. The second addendum supplies one non-equivalent case per new kind; those five compatibility cases are kept separate from the 50-case core count.

| Cloud intent kind | Canonical model | Independent coverage |
|---|---|---|
| `horizontal-conveyor` | `mech-block-conveyor` | `L6-C3-01`; unit conversion and sliding segment |
| `rc-charge` / `rc-discharge` | `builder-circuit-mna` | Existing L3 `PF-L3-006`–`009`; no equivalent duplicate added |
| `small-angle-pendulum` | `mech-shm-resonance` | Existing L3 `PF-L3-001`–`005` |
| `photoelectric` | `modern-photoelectric-compton` | `L6-C3-02` threshold pass; `L6-C3-09` below-threshold undefined outputs |
| `two-car-kinematics` | `mech-kinematics-chase` | `L6-C3-03`; reaction interval and both vehicles locking at zero speed |
| `incline-projectile-impact` | `mech-projectile-coupling` | `L6-C3-04`; first impact event, position and speed |
| `ac-sine-resistive` | `em-ac-generator-rms` | `L6-C3-05` nonzero cycle; `L6-C3-10` zero-field limit |
| `ac-half-wave-resistive` | `em-ac-generator-rms` | `L6-C3-06`; instantaneous rectified output, full-cycle RMS and integrated heat |
| `compton-free-electron` | `modern-photoelectric-compton` | `L6-C3-07` at 90°; `L6-C3-11` zero-angle momentum and undefined recoil direction |
| `lc-undamped` | `em-lc-rlc-oscillation` | `L6-C3-08`; signed q/i, component energy, total energy and period |
| `pendulum-period` | `mech-shm-resonance` | `L6-C3X-01`; 90° full-amplitude period and 7T/4 event |
| `pendulum-first-upward` | `mech-shm-resonance` | `L6-C3X-02`; 30° finite-amplitude 3T/4 event |
| `rc-lab-charge` | `builder-circuit-mna` | `L6-C3X-03`; lab-scale τ and charging outputs with kΩ/μF units |
| `rc-lab-equivalent-charge` | `builder-circuit-mna` | `L6-C3X-04`; explicit equivalent resistance with distinct values |
| `rc-lab-discharge` | `builder-circuit-mna` | `L6-C3X-05`; signed discharge current and zero source current |

Cloud added five M11/B2 intent kinds in `bca5244` and then updated `RightControlPanel`, the B2 plugin/topology view and focused checks in `975aa67` to preserve lab-scale μF and mA readouts. The L6 RC extension supplies independent μF/kΩ references for the new templates; it does not check the UI formatting. L6 changes no Cloud-owned file. The five extension references cover the new outputs and event definitions; they retain different conditions/observables from the existing L3 RC and M11 cases.

## Independent calculation method and sources

- `scripts/parallel-luna/verify-l6-references.mjs` imports no application package, engine, AI adapter, or tested-program result. It checks the C3 strict envelope shape and recalculates all expected values from the input quantities.
- Reference equations are grounded in these MIT model specifications: `simulations/mech-block-conveyor/PHYSICS_SPEC.md`, `simulations/modern-photoelectric-compton/PHYSICS_SPEC.md`, `simulations/mech-kinematics-chase/PHYSICS_SPEC.md`, `simulations/mech-projectile-coupling/PHYSICS_SPEC.md`, `simulations/em-ac-generator-rms/PHYSICS_SPEC.md`, `simulations/em-lc-rlc-oscillation/PHYSICS_SPEC.md`, `simulations/mech-shm-resonance/PHYSICS_SPEC.md`, and `simulations/circuit-dc-capacitor-mna/PHYSICS_SPEC.md`.
- The 30°/90° pendulum references use the arithmetic-geometric mean identity for the complete elliptic integral; this is numerically independent of Cloud's fixed Simpson rule. Compton electron momentum is calculated by direct photon-vector subtraction, independent of the half-angle stability formula in the candidate.
- Planck's constant, the speed of light and the elementary charge use exact SI values. The electron mass uses the NIST CODATA 2022 value `9.1093837139×10⁻³¹ kg` ([NIST CODATA 2022 electron mass](https://physics.nist.gov/cgi-bin/cuu/Value?me%7Csearch_for=mass+of+electron)). The existing model engine is pinned to its earlier `9.1093837015×10⁻³¹ kg`; the resulting Compton differences remain within the independently declared absolute tolerances. No production constants were changed.
- Unit cases cover `km/h`, `ms`, `mT`, `cm²`, `mH`, `mF`, `mC`, `kΩ` and `μF`. The boundary/refusal cases include below-threshold photoelectric emission, B=0, zero-angle Compton recoil, missing time, resistance with voltage units, and a fractional coil-turn count.

## L2 experimental samples and remaining gap

The existing L2 references already cover analytical force balance and signed friction (`X01`), deterministic seeded ticker differencing and noise reproducibility, negative acceleration, voltmeter/ammeter loading and half-deflection bias (`X02`), and vernier/micrometer quantization. These cases are documented in the two L2 handoff tests and were not copied into a second equivalent benchmark.

The four CSV files under `tests/parallel-luna/fixtures/` are explicitly documented as synthetic parser fixtures, not measurements. They exercise dialect, units, malformed rows and row provenance; they cannot support a truthful physical outlier decision or an experimental fit-to-theory claim. The current Cloud residual panel also explicitly says it does not automatically delete outliers. No real, licensed measurement dataset or accepted outlier policy is present in the reviewed scope. Accordingly, outlier analysis on imported observations is `NOT_RUN`; no synthetic dataset was invented. C line owns the experiment/analysis UI and needs a sourced dataset, uncertainty metadata, and an explicit review policy before a physical outlier benchmark can be frozen.

## Validation and evidence

- Local independent check: `node scripts/parallel-luna/verify-l6-references.mjs` — `PASS: 14 core and 5 Cloud-extension cases independently recalculated; 36+14=50 core benchmark IDs plus 5 non-duplicate extension IDs; 1,291 assertions.` It validates the C3 strict envelope shape, reference coverage, units and values; it does not execute the Cloud application or call a provider. The command completed synchronously in under one second; no background process/watchdog was needed.
- `git diff --check` — pass at review; no whitespace errors.
- SHA256/size at review: frozen L3 base `content/benchmarks/l3-physics-intent-v1.json` 37,138 bytes, `902fc6f177b97391c0752032b22e2b619189c3c5d6afab613cf25303861b212c`; core addendum `content/benchmarks/l6-c3-independent-v1.json` 14,307 bytes, `8c70c16bd531cd64ff8b4d787723f7bd6ee3b8f0d303ca25f3fc370d8b11ae31`; latest Cloud template extension `content/benchmarks/l6-cloud-template-extension-v1.json` 4,643 bytes, `d45e40ca3e672749a74313615d0af9c8021a70b4fcd6d82f38cc4278cd715ede`; calculator/strict validator `scripts/parallel-luna/verify-l6-references.mjs` 20,555 bytes, `63195779490efc4097a8b651ebb191831f3bb255ac1846fd249b2e890e78997c`.
- C3 application runner against the Cloud branch: `NOT_RUN`; these are Luna-side frozen reference files. No natural-language provider, real BYOK key, AI route, or engine output was used as an oracle.
- Screenshots: `NOT_APPLICABLE` to static reference/JSON work. L7 UI, playback, import/export and offline browser checks remain `NOT_RUN` until Cloud issues an explicit integration candidate SHA.

## Freeze record

L6 T1 (references reviewed and targeted validator complete): `2026-11-30T17:31:27.9760297+08:00`.
L6 substantive freeze SHA: `193f9ddd7ff4d36e9c6cbfeb455b97823f533b72`.
L6 T2 (push and remote SHA verification): `2026-11-30T17:33:12.2103172+08:00`; `git ls-remote` returned `193f9ddd7ff4d36e9c6cbfeb455b97823f533b72` for `refs/heads/local/luna-v4-parallel-20261130`. The terminal timing-record follow-up is a separate documentation-only commit.
