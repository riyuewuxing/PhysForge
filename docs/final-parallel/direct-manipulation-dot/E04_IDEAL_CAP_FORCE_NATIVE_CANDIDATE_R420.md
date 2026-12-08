# E04 ideal-capacitor constant-force native-input audit candidate

**Status: audit candidate only. This is not a product change, a formal qualification, or a verified browser result.**

- Repository: `riyuewuxing/PhysForge`
- Isolated branch: `cloud/v4-direct-dot-e04-native-r420`
- Exact task checkpoint: R420 `63ccc6cf062a336fbf1244600600faaca9e9acf9`
- Only candidate files: `scripts/audit-dot-direct-e04-ideal-cap-force.mjs` and this handoff.
- No plugin/engine/preset, shared host/UI, formal ledger, workflow, Actions run, main ref, personal device, real apparatus, or hardware was changed or used.

## Gap and scope

At R420, the E04 model row is 3 paired scoped passes out of 6 authored presets; `single-rod-ideal-cap-constant-force` is explicitly `NOT_RUN` on both Web and file. The three already-scoped rows remain untouched. This candidate addresses only that one missing stock and one real rod-local native scalar edit.

The authored stock is the abstract classroom case:
`single` rod, capacitor, B=2 T, L=1 m, m₁=1 kg, C=0.25 F, zero resistor/rod resistance, external force 4 N, horizontal frictionless rails, v₁₀=0. It is a mathematical simulator, not instructions for constructing or operating electrical hardware.

## Planned actual browser check

The script `scripts/audit-dot-direct-e04-ideal-cap-force.mjs` uses the actual `rod1-inputs` painted local group on both served Web and a disconnected `file://` export. It rejects mass 5.5 kg under the existing 0.5–5 kg native contract, then applies 1.5 kg on the unchanged 0.5 kg step. It preserves the authored force, B, L, C, circuit topology and all other parameters.

At the initial state, the independent ideal-circuit relation
`m_eff=m₁+C(BL)²`, `a=F/m_eff`, `I=CBLa`
predicts the current to change from 1.0 A to 0.8 A while v remains zero. Six real `单步` controls then observe t=0.1 s and check actual rendered v₁, x₁ and I against constant-acceleration values:
- m_eff=2.5 kg; a=1.6 m/s²;
- v₁=0.16 m/s and Δx=0.008 m;
- actual-current trapezoidal charge integral q=0.08 C, independently checked against CBLv;
- motional emf BLv=0.32 V, checked against voltage inferred from the actual current integral q/C.

If the host exposes the capacitor-energy readout, the script also checks its rounded display against ½C(BLv)² with an explicit display-rounding allowance. The long R108 energy-history/quadrature test is deliberately not rerun. The report records PNG hashes, host/error/network checks, actual native params and rendered samples; failure produces HOLD and a diagnostic screenshot rather than a pass.

## Evidence reused, not replayed

- Current R420 `PRESET_DIRECT_PROGRESS.tsv` (blob `508b929ea0c83a5cbacf2604dd912487026c5c04`) has this preset `NOT_RUN/NOT_RUN`.
- Current `MODEL_DIRECT_PROGRESS.tsv` shows E04 at 3/6 paired rows, model overall OPEN.
- `RECEIPT_R108_R112.md`: run `48041780796` is the accepted exact single-rod capacitor Web/file transient, energy-closure and reset proof. Reused as prior family evidence, not repeated.
- `RECEIPT_R109_R110_R113.md`: run `48041942384` verified actual standalone file painted rail-width interaction, hidden-layer no-op, positive-time lock and reset on the two prior single-rod presets. Reused, not replayed.
- `pkg-e04-e05-direct-controls.md` and `em-induction-double-rod/PHYSICS_SPEC.md` define initial-only native inputs, layer ownership and the ideal zero-resistance capacitor equation. The audit does not change those contracts.

## Root-owned runner commands

From the repository root after preparing the exact Web build:

```sh
node apps/singlefile-exporter/export.mjs --model em-induction-double-rod --preset single-rod-ideal-cap-constant-force --out "$PWD/artifacts/direct-offline-html/e04-ideal-cap-force.html"
PF_E04_NATIVE_OFFLINE_HTML="$PWD/artifacts/direct-offline-html/e04-ideal-cap-force.html" node scripts/audit-dot-direct-e04-ideal-cap-force.mjs both
```

The script starts the local server only for the Web run, uses the already prepared `apps/web/dist`, and then runs the disconnected file fixture. Expected artifacts are under `artifacts/dot-direct-e04-ideal-cap-force/{web,offline}/` plus `summary.json`. No Actions workflow is part of this candidate.

## Work performed and explicit limits

- Read the exact R420 task baseline, MISSION/HANDOFF, current E04 model/preset ledger, E04 package contract, prior R103/R106/R108/R109 evidence, PhysicsSpec, engine, and native direct-control implementation.
- Node v24.22.3 module syntax check: **PASS**.
- Web/file browser execution, app build, screenshot/readback production, Actions, hardware, and full E04/A–G acceptance: **NOT_RUN here**. The formal progress ledger was not edited. Do not mark this stock accepted until a root-owned runner executes both hosts at the exact candidate source and verifies durable artifacts.
