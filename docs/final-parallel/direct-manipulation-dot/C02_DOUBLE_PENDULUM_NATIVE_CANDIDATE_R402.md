# C02 double-pendulum browser audit candidate (R402)

This is an isolated **audit harness candidate**, not a product change or sign-off.

- Repository: `riyuewuxing/PhysForge`
- Candidate branch: `cloud/v4-direct-dot-c02-double-pendulum-r402`
- Canonical source parent: `786d96053af3f6538d5747882dab4ca9b333f03f` (direct branch R402)
- Harness: `scripts/audit-dot-direct-c02-double-pendulum.mjs`
- Harness commit: `a7a2ab8210fa97c3a4284178e49f54bc1e2e0474`
- Harness blob: `0a8576a1db9c8f66fb96f33e210193a1f05630ee`
- Touched scope: this script and this candidate handoff only; no simulation/plugin, shared host/UI, formal ledger, workflow, or product code edits.

## Existing C02 evidence checked

At the R402 canonical tree, `MODEL_DIRECT_PROGRESS.tsv` lists C02 as 3 stock rows, 1 scoped Web row, 1 scoped file row, overall `OPEN`.

The exact stock ledger has:
- `chaos-double-pendulum`: Web `NOT_RUN`, disconnected file `NOT_RUN`.
- `coupled-normal-modes-beat`: paired `SCOPED_PASS`, run `48017138270`.
- `coriolis-rotating-disk`: Web/file `NOT_RUN`; excluded from this package by scope.

`RECEIPT_R17.md` verifies the existing normal-mode evidence: `k_c=10→16 N/m`, actual frequencies 5 and 7.54983443527075 rad/s, independently matching `√25` and `√(25+2×16)`, on Web and disconnected file. This candidate does not repeat that case.

`pkg-c01-c02.md` documents the double-pendulum geometry handles and mode-local mass controls, but states that its package tests and browser/file acceptance were not run. The existing model test source covers independent upper/lower rod inverse maps, invalid inverse inputs, initial-only visibility, and main-layer declarations; execution remains unverified here.

## Candidate coverage

Run separately on the public Web build and on the exact disconnected `file://` fixture:

- Use only the authored benign ideal classroom `chaos-double-pendulum` preset.
- Exercise the existing object-local `pendulum-masses` control: reject `m₁=4 kg` by its native schema validity; then apply `m₁=1.5 kg` on the 0.1 kg grid. Confirm `m₂=1 kg`, both 1 m rod lengths, both 135° initial angles, and initial time are unchanged.
- Advance briefly and compare the actual visible `dpTheta1/dpTheta2` readouts at their reported sample time against an independently implemented fixed-step RK4 integration of the ideal double-pendulum Lagrange equations, solving the 2×2 mass matrix rather than copying the app's explicit acceleration formula, using the edited masses and authored initial state. At t=0, compare the live energy readout with the independent potential-energy expression. The tolerance accounts for the UI's 0.001 rad display rounding.
- Reconstruct the ideal rigid-chain coordinates from the actual live angle readouts and live rod-length controls; assert each segment norm equals its corresponding rod length. This is an analytic rigid-length oracle, **not** a pixel-derived measurement of the painted rods.
- Capture initial and moving screenshots with SHA-256, record the disconnected fixture's SHA-256, page errors, and any HTTP(S) request. The file run uses a browser context with networking disabled.

The script supports Web by default and the file fixture with `--offline`; the latter defaults to `artifacts/direct-offline-html/c02.html` or accepts an explicit `PF_C02_OFFLINE_HTML`. It requires the same approved public runner build/fixture setup as the existing direct audit scripts.

## Verification and outstanding gates

- Final harness source (commit `a7a2ab8210fa97c3a4284178e49f54bc1e2e0474`) was fetched back from GitHub and passed `node --input-type=module --check -`.
- No Web build, Vitest, browser execution, offline execution, Actions run, screenshots, or artifacts were performed by this worker. The row remains `NOT_RUN/NOT_RUN` until the root's approved public runner produces and verifies them.
- Even if both scoped runs pass, that would cover one safe stock and one local scalar workflow only; it would not close the whole C02 model. Actual native upper/lower rod dragging in both hosts, layer-hidden no-op/restore, initial-only lock/reset behavior, compact and large views, and painted-rod pixel/scale confirmation remain unproven by this candidate. Do not change formal acceptance counts or ledger status from this note.
- No normal-mode, Coriolis, projectile/collision, weapon, S03, private Action, or user-device workflow was run.
