# E09 detuned-driven native source-amplitude audit candidate

**State: isolated audit candidate only. No browser acceptance, formal signoff, or product change is claimed.**

- Repository: `riyuewuxing/PhysForge`
- Candidate branch: `cloud/v4-direct-dot-e09-um-r414`
- Exact starting checkpoint: R414 `7ee72a239f4e801e2c3efa235d702a1ec0668e0f`
- Candidate files only: `scripts/audit-dot-direct-e09-detuned-um.mjs` and this note.
- No model/plugin/engine, shared host/UI, formal ledger, workflow, Actions run, main ref, hardware, or user-local resource was changed.
- At inspection, canonical `cloud/v4-direct-manipulation-dot` had advanced to `e869586692418fa74f82252c66be29b643e2eb6c`, three commits beyond R414, touching only C02/E05/M07/O01 runner or evidence paths. The candidate is intentionally isolated at its requested R414 parent; transplant only these two candidate files onto a current checkpoint if integrating.

## Why this single row

At R414, `PRESET_DIRECT_PROGRESS.tsv` shows E09 has seven paired Web/file `SCOPED_PASS` stock rows and two still `NOT_RUN`: `rlc-series-resonance-peak` and `rlc-detuned-driven`. This candidate covers only the latter's missing native control-to-physical-readout scope; it does not claim to close E09 or address the series peak.

For the selected authored `rlc-detuned-driven` stock, R=.8 Ω, L=.25 H, C=.1 F, Uₘ=10 V, ω=4 rad/s, and q₀=i₀=0. This is an idealized, low-voltage *classroom simulation*, not electrical construction guidance or hardware evidence. The direct group is model-local `lc-circuit`, with `driveVoltAmpUm` exposed only in the driven mode and the circuit layer. The frequency rail remains untouched.

## Candidate browser gate

`scripts/audit-dot-direct-e09-detuned-um.mjs` covers the same one stock on served Web and a true disconnected `file://` export, at 1440×900. It:

1. Confirms exact preset parameters, mode and t=0 rendered/native readbacks.
2. Opens the model's actual visible scalar group, inspects the native numeric control contract (0–20 V, 2 V step), rejects off-grid 11 V without altering the simulation, then applies valid 12 V.
3. Verifies the edit stays at t=0, preserves q=i=0, does not change L/C/R/ω/q₀, and updates the actual source and inductor voltages.
4. Independently computes Xₗ=ωL=1 Ω, X꜀=1/(ωC)=2.5 Ω, ΔX=−1.5 Ω, |Z|=1.7 Ω, Iₘ=Uₘ/|Z| (5.882353→7.058824 A), and phase atan2(ΔX,R)=−1.080839 rad. It checks actual canvas telemetry and visible readouts against these values. A 20% Uₘ increase should yield a 20% linear increase in the reference current while leaving impedance and phase unchanged.
5. Records before/after PNGs with SHA-256, full readbacks, offline fixture hash, page errors and external-request checks. Any failed assertion emits a HOLD report and screenshot rather than a pass.

The harness does **not** advance time, move `driveOmega`, or repeat existing frequency/phase/transient runs.

## Evidence intentionally reused, not replayed

- R414 current E09 ledger: `lc-lossless-resonance` and `lc-lossless-detuned` already have paired direct interactions in runs `48030998120`, `48031805851`, and `48032819381`; the latter includes actual Web/file frequency-rail drag and independent detuned oracle.
- Existing historical `rlc-detuned-driven` transient/media and phase receipts: `47469114447` and `47469390812`, including the distinct 4→8 rad/s frequency/phase observation. Those are physics-history evidence; this candidate adds only the presently missing current native `Uₘ direct-scalar scope and does not duplicate their waveforms or time-domain run.

## Commands for a root-owned public runner

From the repository root after preparing the exact candidate Web build:

```sh
node scripts/audit-dot-direct-e09-detuned-um.mjs
mkdir -p artifacts/direct-offline-html
node apps/singlefile-exporter/export.mjs --model em-lc-rlc-oscillation --preset rlc-detuned-driven --out "$PWD/artifacts/direct-offline-html/e09-detuned-driven.html"
PF_E09_UM_OFFLINE_HTML="$PWD/artifacts/direct-offline-html/e09-detuned-driven.html" node scripts/audit-dot-direct-e09-detuned-um.mjs --offline
```

Expected output directories are `artifacts/dot-direct-e09-detuned-um-web/` and `artifacts/dot-direct-e09-detuned-um-offline/`. Preserve exact source/build provenance, exported HTML SHA, screenshots, and both JSON reports if the root runs these. No private Actions or candidate-owned workflow is needed.

## Work actually performed

- Compared the R414 exact E09 ledger and model contract, verified the direct group/native IDs against current Web and SingleFileApp source, and reconciled prior E09 scoped receipts before selecting the only row in this candidate.
- Final script passed `node --input-type=module --check` using Node v24.22.3 before upload.
- The browser runner, application build, Web/file execution, screenshot/readback production, Actions, and hardware tests are **NOT_RUN by this worker**. No qualification-ledger row was modified. Treat the candidate as unverified until a root-owned run confirms the exact source and authentic artifacts.
