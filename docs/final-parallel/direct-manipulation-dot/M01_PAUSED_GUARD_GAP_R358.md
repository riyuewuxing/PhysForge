# M01 paused initial-condition lock candidate, R358

## Evidence reconciliation
- Exact base: R358 `a649785af98b3403a051def9f9fc07d0a6ba870e`.
- At this base, `MODEL_DIRECT_PROGRESS.tsv` has `mech-kinematics-chase` 3 stock rows, 1 Web/file representative (catchup) and 2 without direct representative proof.
- `PRESET_DIRECT_PROGRESS.tsv` records catchup scope runs 48018838265, 48019482518, 48020091359; brake-safe-margin and both-braking-lock remain NOT_RUN in this direct-specialty table.
- Prior A–G strict-cloud closure records for brake-safe-margin and both-braking-lock were read and retained; this candidate does not repeat their physical trajectory, figure, or complete model-review gates.
- R137/R142 references in the handoff to “startup / positive-friction / plank” are for `mech-block-conveyor` (the scoped audit script names that model explicitly), not `mech-kinematics-chase`. They are not counted as M01 chase evidence.
- Existing `scripts/audit-dot-direct-thermo-kinematics.mjs` M01 path tests catchup xB0 handle and vA0 local scalar at t=0, then plays. It does not attempt a valid direct scalar submission after pausing at nonzero t.
- Read-only host source at R358 shows direct scalar groups can render when paused and unscrubbed, while `onCommit` forwards a parameter only when the displayed model time is exactly zero. The non-zero paused no-op guard has source evidence but no M01-specific real Web/file interaction receipt.

## Narrow candidate
`scripts/audit-dot-direct-m01-paused-guard.mjs` tests only the ordinary named `brake-safe-margin` classroom stock:
1. Open the exact stock in public Web and an exported standalone HTML file opened as `file://` while offline.
2. Use real Play/Pause to reach and hold a nonzero frame, without replaying the previous trajectory acceptance.
3. Open the actual object-local A initial-condition group and type valid `vA0=21` through trusted keyboard input while the authored value is 20 m/s.
4. Submit via Tab/Enter and require the displayed parameter to remain 20, the paused physical readout to remain unchanged, the native canvas screenshot hash to match, and no external file-origin requests.
5. Record actual source/build, HTML hash/size, screenshots, trusted key trace, readbacks, browser errors, and status separately for both hosts.

No product, physics, host, UI, official ledger, Actions workflow or other model is changed. No state injection or direct parameter setter is used.

## Test status
- **NOT_RUN**: no browser, public bundle run, HTML export, screenshot or runtime evidence has been produced by this worker. Node v24 `node --check --input-type=module` passed after the readiness-predicate correction.
- A passing scoped result would only close this paused initial-parameter guard for one named stock in two hosts; it would not close all M01 direct parameters or whole-model acceptance.

## Scope exclusions
Only the safe one-dimensional classroom chase/braking preset is used. No other M01 row, model, user device, deployment, GitHub Actions, real-road guidance or physical hardware is included.
