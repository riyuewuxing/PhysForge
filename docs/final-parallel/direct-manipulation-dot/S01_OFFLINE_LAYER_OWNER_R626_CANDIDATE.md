# S01 offline velocity-layer owner roundtrip — R626 candidate

**Status: audit candidate only; this subtask did not run the browser or a workflow. No new acceptance claim.**

## Reused evidence (not repeated)

- Exact starting point: R626 `7be447826c10492d27f3fc32c33f5cef5c0c33c2`.
- R599 public run [48207390213](https://github.com/riyuewuxing/PhysForge/actions/runs/48207390213), source `6520847ae450f2bf8436270fcc37a910fc17dc94`, artifact `16237788728`: one disconnected-file static `mirror-trapped-bounce` initial-angle edit and restore (`52° → 54° → 52°)); independent initial velocity-component checks; time stayed at zero. The report does not establish compact 390 px layer behavior.
- R615 public run [48209836203](https://github.com/riyuewuxing/PhysForge/actions/runs/48209836203), source `d4addb4928b040992c40922a9d0ba7b212713ffe`, artifact `16239972907`: the S01 subreport for the existing R608 compact audit passed at 390×844 CSS px / DPR2 on real `file:` origin. It showed the restored `mirror-trapped-bounce` owner at 52°, actual center hit, and unchanged safe state keys `mode`, `outerTime`, `pitchAngleDeg`. R615's overall workflow failure is unrelated to the PASS recorded for its S01 subreport.
- The R626 plugin contract remains the actual layer `velocityComponents` (“速度及平行/垂直分量”), required by the existing `mirror-classroom-angle` owner. The gap is only whether the native owner is removed while that layer is hidden and is actually reachable again after restore.

## Candidate witness

`scripts/audit-dot-direct-s01-offline-layer-owner-r626.mjs` is limited to that one existing static preset on the disconnected file at 390×844 / DPR2. It uses the actual parameter-panel checkbox `sf-layer-velocityComponents` to hide and restore the existing layer; checks the two native change events are trusted; checks that the owner disappears and returns; then center-hit-tests the restored owner, reads the already-authored `52°` value and presses Escape. It only compares the approved safe state keys before, hidden, restored and after Escape. It never submits or changes that input, steps or plays, and never reads/changes field or coil parameters.

The proposed output is only screenshots/report plus the exact exported HTML for source provenance. No product, shared UI, workflow, formal ledger or main-branch edits are included.

## Candidate state

- Isolated branch: `cloud/v4-direct-dot-s01-layer-owner-r626`.
- Base: `7be447826c10492d27f3fc32c33f5cef5c0c33c2`.
- Script commit: `89b93deb3c9d857807a637825f25ed26edf53323`.
- Node syntax check of the candidate script: **PASS**.
- Browser, screenshot, runtime, build and workflow validation for this new layer roundtrip: **NOT RUN**; parent public runner required.
- This candidate does not change R599/R615 results or claim whole-model/formal acceptance.
