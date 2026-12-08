# M05 Native Discrete-Mode Audit Candidate (R390)

## Status

Audit-only candidate on `cloud/v4-direct-dot-m05-mode-switch-r390`, branched from the then-current canonical direct-manipulation head `59824ddb8d12447256dffbb89db3470b568681de`. Canonical was five commits ahead of the assignment's R385 baseline `0246b276654b33a6fd168523d93ada9dbfbc6929`; the intervening diff contained M03/X01 workflow and receipt updates plus an N02 workflow correction, not M05 product changes. All pinned M05 product and host sources still match the R385 Git blob hashes.

This candidate does **not** change product code, shared UI, workflow files, acceptance ledgers, or formal admission. It does not claim M05 completion. This is one scoped missing-gate candidate for the classroom `mech-block-conveyor` model only.

## Why this is the remaining M05 gap selected

The existing tracker and verified receipts already cover the four relevant classroom stocks and the most consequential continuous interactions:

- `conveyor-horizontal-startup`, `conveyor-misconception-positive-friction`, and `plank-smooth-ground-momentum`: run `48050148103`, artifact `16163625405`; Web plus disconnected file, stock/edited lock phases, independent friction/energy/momentum checks, and native carrier/block velocity-vector edits.
- `conveyor-inclined-downward-break`: Web receipt run `48013466210` / artifact `16146761420`; disconnected-file receipt run `48022645930` / artifact `16151016916`.

The first archive SHA256 is `6ab4c19bb5be3ffa18d428afeadf7e271560664994772aa4508c1b1247f4492d`. Its artifact/report label includes “M01 conveyor stock delta,” but the report identifies model `mech-block-conveyor` and the M05 stocks above. Do not infer from that label that this is a separate M01 model receipt.

Those receipts do not demonstrate an actual discrete `systemMode` transition between the conveyor and plank physical models. M05 exposes distinct parameters and forces for those modes, so the native mode selector is the highest-impact remaining narrow D gate; repeating the already verified vector drags, friction stock rows, or inclined case would add little.

## Candidate audit

Script: [`scripts/audit-dot-direct-m05-mode-switch.mjs`](../../../scripts/audit-dot-direct-m05-mode-switch.mjs)  
Script blob: `a06114fced5c9be67123b6b4fb8d6f183517f3b6`  
Script commit: `d7db5da249d54e41e74e6e93a075f66759dfedc2`

The audit runs only authored stock `plank-smooth-ground-momentum` at the initial time and operates the real native selector via trusted keyboard input, plank → conveyor → plank. It then takes one actual UI single-step in each mode, checks the independently predicted constant-acceleration kinematics and friction heat, and resets before switching modes. This is not a long-time trajectory replay. In either host it requires:

1. One unambiguous native select with the exact authored option order and trusted keyboard/change events.
2. The mode-specific editable fields appear for the active model and disappear for the inactive model, while shared authored values remain correct.
3. The actual host canvas publishes the selected mode at `t=0`; each single-step advances only a short interval; reset returns to the same `t=0` readouts before the next selector transition.
4. Rendered friction, acceleration, energy, and contact state at `t=0`, plus one-step positions, velocities, relative slip, and friction heat, agree with independent classroom Coulomb-friction and constant-acceleration calculations using classroom gravity `g=9.8 m/s²`: for this stock, `m1=2 kg`, `m2=4 kg`, `mu=0.2`, and `v1=6 m/s`; conveyor `v_belt=4 m/s`, plank `v2=0 m/s`. The expected initial block friction is `−3.92 N`, block acceleration `−1.96 m/s²`, and plank acceleration `+0.98 m/s²`; the conveyor is a prescribed-velocity carrier with zero carrier acceleration.
5. No page errors, external HTTP(S) requests, or failed requests; screenshots, exact offline HTML hash, source/product SHAs, source pins, raw selector event trace, and trusted single-step/reset click events are kept in the report.

Commands for a standard public runner with the matching Web build and dependencies:
- Web: `PF_M05_SOURCE_SHA=<exact-commit> PF_M05_PRODUCT_SHA=<exact-product-commit> node scripts/audit-dot-direct-m05-mode-switch.mjs web`
- Disconnected file: `PF_M05_SOURCE_SHA=<exact-commit> PF_M05_PRODUCT_SHA=<exact-product-commit> PF_M05_FILE_HTML=<exact-exported-M05-HTML> node scripts/audit-dot-direct-m05-mode-switch.mjs offline`

Output directory: `artifacts/dot-direct-m05-mode-switch/<host>/`.

## Checks and remaining work

- Verified canonical-to-R385 comparison and source blob pins for all M05 model, host, gravity, exporter, and shared audit files.
- Candidate script passed a syntax-only V8 parse after stripping the ESM import declarations and shebang and substituting the script URL expression. No script code was executed in that parse.
- **NOT_RUN:** Node `--check`, built Web browser run, disconnected `file://` browser run, screenshots/report generation, and every physical touch/trackpad hardware test. No Actions were dispatched by this worker.
- Root must run the candidate on both hosts and inspect the actual report/artifacts before accepting this narrow D gate. This evidence alone does not close M05's other model/preset, layer, camera, presentation, or formal full-model gates.
