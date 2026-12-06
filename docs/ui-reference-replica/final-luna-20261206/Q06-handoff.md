# Q06 fixed final batch — RUNNING checkpoint

- Exact fixed scope: `PF-Q06-LUNA-20261206`, 14 rows, branch `assist/v4-final-20261206-q06`, product base `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`. Public repo and public standard runner.
- Mission `bd892637dd08478aad3342d5dda9a44a50481a45`; required frozen docs SHA `848ab0c1949b7070136aa2d3128ef063e465d0c1`.
- No product model, engine, preset, shared host, mixed EV, magnetic-demo, or forbidden-mode source was changed or accessed. Only task harness/workflow/receipts changed.
- The authorized nine C03/C01/N02 rows are the only ones used for direct tests and Canvas capture. EV 2 rows are HOLD due unverified isolation. Magnetism 3 rows are scientific HOLD/NOT_QUALIFIED.
- Browser evidence at source `89147a5acc4001021b55801d233515432b172361`: 72 raw PNGs across nine exact presets × four CSS viewport sizes (390×844 DPR2, 1280×720, 1920×1080, 3840×2160) × two themes; zero external requests and console errors. Artifact ID `15972227486`, digest `f56f4760cfcf9580a7239d6a764c4890268d7b577b0d21039a507238bab6dbd4`. This proves Canvas captured/active, not human visual acceptance, host, Story, export, offline, or A–G completion.
- Existing model suite evidence: Q06 run `47613526703`, source `7402857565442c2b2f9173ed1089633bb3ac7da0`, reports 17 passed suites and 60 passed assertions / 0 assertion failures from the four existing model files. Task-local exact-preset file failed collection with exact message `Cannot find package '@physforge/sim-sdk' imported from .../scripts/v4-final-20261206-q06-physics.test.ts`; the workflow stayed red. Fix is limited to that task-local test importing the same package helper by direct relative source path; no product source changed.
- Run 4 artifact `15972861807` not yet assigned; retrieve only after follow-up run.
- Current matrix remains NOT_RUN for Q06 acceptance fields pending the fix/run; holds unchanged. No strict ledger change. Checkpoint `2026-12-06T05:33:07Z`; STOPPED false.
