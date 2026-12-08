# E07 sine coil-area witness — isolated R483 candidate

## Status and ownership

This is an **audit candidate only**. It adds one model-specific browser audit and this receipt; it does not change simulator/product code, shared UI, progress ledgers, Actions, or qualification status. It makes no acceptance/sign-off claim.

- Repository: public `riyuewuxing/PhysForge`
- Canonical base inspected: `cloud/v4-direct-manipulation-dot`, R483 `077ea601bb78d3ad7e0bfbbedac0640cc9a02cc7`
- Candidate branch: `cloud/v4-direct-dot-e07-sine-area-r483`
- Candidate source pins are checked at runtime by the script: E07 plugin `9134c45cbdd0a3d96729d7372e03fd66fd4b578a`, engine `2d6b0aa7978e2771bdfdfd907e221f897334e06c`, presets `c16231567d1f286e0eee37d9dfa9f8d10853b942`, physics specification `f94e031315c7cb3a30a8382ea48c03dfffb6bd75`, E07 direct test `d206415616ff685f3e5471e85931b713624f575b`. Shared host pins are recorded in the script, including current SingleFileApp blob `289fe37b42f5b6802d3badd36cd77caee7063737`.

## Ledger / prior-evidence reconciliation

At the inspected R483 ledger, E07 has six authored stocks; three rows already have paired scoped Web and file evidence and E07 remains `OPEN`:

- `half-wave-rectifier-rms`: retain R469 / run 48183700825; genuine native B edit and signed source / positive-only load / heat checks at separately measured phases. Same-time parity remains HOLD; do not rerun.
- `duty-square-wave-rms`: retain runs 48021466903 and 48022858306; real D edit and synthetic RMS. Do not rerun.
- `full-wave-rectifier-rms`: retain R418 / run 48173310293; real frequency edit and signed-source / rectified-load distinction. Do not rerun.
- `sine-ac-neutral-plane`, `dc-ac-superposition`, and `sawtooth-wave-rms` remain Web/file `NOT_RUN` in the direct-progress ledger. This candidate selects only the safe ideal classroom sine stock. Existing sine animation/visual evidence is not counted as this missing direct-input gate.
- The current model summary is `6 stocks, 3 paired Web rows, 3 paired file rows, 0 safety holds, OPEN`. This one candidate cannot close the model.

Reference receipts rechecked: R469 E07/B4/E09 scoped evidence; R418 E07 full-wave pair; the prior E07 half-wave and full-wave candidate notes; E03/E07 handoff, ledger, and regression notes. No high-power or real-apparatus operation is in scope.

## New narrow witness

`scripts/audit-dot-direct-e07-sine-coil-area.mjs` is prepared for the missing `sine-ac-neutral-plane` authored stock only. It requires separate public Web and true disconnected `file://` SingleFile executions, captures original PNGs and SHA-256 fingerprints, records exact offline HTML hash, and compares only stable initial/source-input observations across hosts (not falsely synchronous dynamic timestamps).

It performs the real visible, layer-bound `generator-source` object-local control with trusted browser input and ordinary form submission:

- The authored coil area is confirmed as `S=0.20 m²` by the local number input and the ordinary inspector.
- Native number schema must actually report min `0.05`, max `0.5`, step `0.05`; `0.25 m²` is entered via trusted keyboard input and must pass `checkValidity()` before submission.
- Ordinary inspector readback and the engine-rendered amplitude independently have to reflect the edit. At `t=0`, the oracle checks `E_m=NBSω`, `Φ=BS`, `NΦ`, zero induced emf/current/load power/heat, `U_rms=E_m/√2`, and `P_avg=U_rms²/R`.
- At separately measured positive and negative phases, the script checks the signed sine source equals the ideal resistive-load voltage, signed current, nonnegative resistor power, RMS/average power, flux/linkage, and the exact integrated `Q(t)=E_m²/R[t/2−sin(4πft)/(8πf)]`. The physical animation must use ordinary `1x` speed and pause must freeze time.
- Once time advances, the source-input group must remain present but become unavailable; this checks the initial-state-only history guard.

The fixture is explicitly the abstract classroom ideal AC generator/resistor model. The script does not operate, recommend, or validate real electrical or high-power equipment.

## Validation status

- Exact candidate JavaScript passed Node ESM syntax-only validation (exit 0) before publication.
- The GitHub runtime audit, browser interaction, Web/file screenshots, artifact hashes, and any public runner execution are **NOT_RUN** by this worker. They remain pending the parent’s public build/runner and independent artifact review.
- No Actions workflow was launched here. The script itself refuses to build or dispatch Actions; it requires the already-built public Web `dist` and the exact disconnected fixture supplied by the public test setup.
- Strict E07 acceptance and formal sign-off: **OPEN / NOT CLAIMED**.
- Remaining E07 direct rows outside this candidate: `dc-ac-superposition`, `sawtooth-wave-rms`; E07 full model and other hardware scopes remain unqualified.

## Reproduction

From the exact candidate checkout, with the public Web build and disconnected E07 fixture already available:

```sh
node --check scripts/audit-dot-direct-e07-sine-coil-area.mjs
node scripts/audit-dot-direct-e07-sine-coil-area.mjs both
```

The latter must produce separate `web` and `offline` artifacts. A successful result would be scoped evidence for this one stock and gate only, not whole-model acceptance.
