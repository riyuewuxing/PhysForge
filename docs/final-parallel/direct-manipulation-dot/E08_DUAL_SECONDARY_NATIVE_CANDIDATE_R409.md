# E08 dual-secondary native ratio audit candidate (R409)

This is an isolated browser-audit candidate, not a product change, formal acceptance, or safety claim.

- Repository: `riyuewuxing/PhysForge`
- Canonical source parent verified at task start: `73f2c3d1b6de1ce2f020fa73b2c7ba92e251e817` (R409)
- Candidate branch: `cloud/v4-direct-dot-e08-transformer-r409`
- Harness: `scripts/audit-dot-direct-e08-dual-secondary.mjs`
- This note and the harness are the only candidate files. No product code, shared UI/host, CI/workflow, formal ledger, Actions run, or main ref was changed.

## Existing coverage checked first

At R409, `MODEL_DIRECT_PROGRESS.tsv` lists E08 (`em-transformer-grid`) as 7 stock rows, 1 scoped Web row, 1 scoped file row, overall `OPEN`.

The per-stock ledger records:
- `primary-resistor-parallel-users`: paired `SCOPED_PASS`, run `48020091231`. This already-accepted stock and its load/power workflow are intentionally not repeated.
- `multi-tap-dual-secondary`: Web and disconnected file are both `NOT_RUN`; this is the one selected missing classroom stock.
- The five grid/open-load rows also remain untested here and are outside this candidate.

The existing E08 package documents the authored object-local controls, exact `topology` layer ownership and the steady-state RMS equations. It also says package tests/browser acceptance were not run. The current model source confirms `multi-tap-dual-secondary` is an ideal multi-tap transformer classroom preset with `R_0=0`, `n_1:n_2:n_3=4:2:1`, two connected loads, and no actual AC transient solver. This candidate uses only that ordinary classroom preset.

## Candidate scenario and independent checks

The script runs separately on the public Web build and a real disconnected `file://` export, with networking disabled in the file-host browser context. It selects no other preset or model.

1. Verify the preset-authored inputs and visible RMS readouts at the initial time.
2. Through the actual object-local `e08-primary-source` scalar group, lower the simulation source from 220 V to the schema-valid 100 V. This is only a mathematical classroom simulation; no physical circuit or device is connected.
3. Through the actual visible `e08-secondary2-coil` scalar group, attempt invalid `n_2=11` and confirm native range/step validation rejects it without changing the model; then apply valid `n_2=3`.
4. Verify time remains at zero and all unrelated stock parameters remain unchanged.
5. Independently derive the resulting secondary voltages from `U_k/U_1=n_k/n_1`; derive the two load currents from Ohm's law and the modeled load count; then compare the rendered primary current and total power against `P_1=U_2I_2+U_3I_3`. With the selected `R_0=0), also verify `P_0=P_1`. The oracle is expressed from the published ideal-transformer ratio, resistor loads and power balance; it does not import or call the app's engine.
6. Save authored-stock and edited-state screenshots with SHA-256, fixture SHA-256, actual values, native schema checks, page errors, and attempted external requests in a machine-readable report.

This is a static steady-state RMS check. It makes no claim about transient AC waveforms, real wiring, mains safety, physical devices, or full E08 closure.

## Reproduction

From the exact candidate source in the public standard runner after the usual exact Web build:

```sh
node --check scripts/audit-dot-direct-e08-dual-secondary.mjs
node scripts/audit-dot-direct-e08-dual-secondary.mjs
mkdir -p artifacts/direct-offline-html
node apps/singlefile-exporter/export.mjs \
  --model em-transformer-grid \
  --preset multi-tap-dual-secondary \
  --out "$PWD/artifacts/direct-offline-html/e08-dual-secondary.html"
PF_E08_OFFLINE_HTML="$PWD/artifacts/direct-offline-html/e08-dual-secondary.html" \
  node scripts/audit-dot-direct-e08-dual-secondary.mjs --offline
```

The runner should archive both reports, screenshots, the disconnected HTML and the exact source/build provenance. This candidate does not create or dispatch any workflow.

## Verification status and remaining gates

- The harness was syntax-checked with Node's `--input-type=module --check` (exit 0) before upload.
- No Web build, browser execution, standalone export, file-origin browser run, screenshot, test suite, workflow, or Actions run was performed by this worker. Runtime results remain `NOT_RUN`; this note is not evidence of a passing model.
- Even if these two scoped browser runs pass, only this one preset and one viewport are covered. The remaining E08 stock rows, portrait/compact and large views, other mode parameters, layer hide/restore, reset/initial-state locks, and full direct-operation qualification remain open for the parent.
- Only the safe abstract classroom ideal-transformer mode is in scope. No real electrical apparatus, high-voltage grid workflow, hardware, private Actions, or excluded S03 model was accessed or run.
