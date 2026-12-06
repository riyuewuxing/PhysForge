# Q06 fixed final batch — RUNNING checkpoint

- Task ID: PF-Q06-LUNA-20261206; one-time fixed 14-preset scope. Branch: `assist/v4-final-20261206-q06`.
- Product parent is exact fixed base `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`. Repository `riyuewuxing/PhysForge` was verified public; runner is public standard `ubuntu-latest` only.
- Mission: `docs/ui-reference-replica/DOT_FIXED_LUNA_FINAL_BATCH_02_20261206.md` at `bd892637dd08478aad3342d5dda9a44a50481a45`. Required protocol/visual contract/requalification/final-receipt sources read at frozen docs SHA `848ab0c1949b7070136aa2d3128ef063e465d0c1`.
- Product model sources remain unchanged. No shared host, `engine.ts`, `presets.ts`, other modes, mixed EV runtime/export, or magnetic-demo source was touched.
- Scope is exactly the three allowed model-local render/test models C03/C01/N02 (9 exact presets), two EV mixed-mode entries and three magnetism entries held. EV mode isolation could not be safely proven without entering the mixed-mode source/runtime, so both stay HOLD. Magnetism entries stay NOT_QUALIFIED/scientific HOLD.
- Added a task-only workflow and model Canvas harness. It targets this branch only and runs four existing allowed test files plus one new Q06 oracle test file. Chromium is planned to capture only nine whitelisted Canvas renderers in 4 viewports × 2 themes (72 raw PNGs with SHA256/pixel/primitive metadata). This is not Workbench host, Story, file://, offline, export, or full A–G acceptance.
- Current A–G rows and source evidence are in `Q06-ag-matrix.tsv`; runner evidence is still NOT_RUN until the push-triggered workflow finishes. Strict ledger remains untouched.
- Current checkpoint time: `2026-12-06T05:25:04Z`. STOPPED: false. Next: verify the exact source-SHA Actions run/artifact, update A–G statuses only from real evidence, and stop when fixed scope is completely handled.
