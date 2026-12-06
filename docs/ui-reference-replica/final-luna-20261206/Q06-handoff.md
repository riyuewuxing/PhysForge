# Q06 fixed final batch — RUNNING checkpoint

- Fixed scope: `PF-Q06-LUNA-20261206`, 14 rows only, branch `assist/v4-final-20261206-q06`, exact product base `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`. Repository is public; runner `ubuntu-latest`.
- Frozen mission SHA `bd892637dd08478aad3342d5dda9a44a50481a45`; required frozen docs SHA `848ab0c1949b7070136aa2d3128ef063e465d0c1`.
- Product source remains unchanged. Only this task’s workflow, test harness, and receipts are modified. Shared host/engine/presets, EV mixed sources, magnetism sources, or disallowed modes not accessed.
- Exactly 9 C03/C01/N02 presets are allowed for direct tests/Canvas-only rendering. Two EV rows remain HOLD because mixed-mode isolation is not verified. Three magnetic demos stay NOT_QUALIFIED/HOLD.
- Run 1 `47612993582` on source `2f73eecdad4d82a3f2eb60505ce2bd8bec2e2bc6`: dependency install succeeded; Vitest exit 1; test artifact `15971559913` uploaded. Readback is blocked by this execution workspace being read-only.
- Run 2 `47613161510` on source `8b2a4c7a10934a1a7d3cd3dd1298ac9bfbb3cf39`: dependency install succeeded; scoped diagnostic saw 5 test results, 60 passed assertions, 0 failed assertions. The verifier nevertheless flagged exact custom test file missing/empty, preventing browser execution; workflow preserved a red result and uploaded artifact.
- A third diagnostic revision now records per-file status, normalized paths, aggregate file/suite counts and assertion counts. Current test rows remain provisional until file discovery/status is verified.
- No strict ledger change. Current checkpoint `2026-12-06T05:28:55Z`; STOPPED false. Next: resolve only harness/report-path verification and run permitted browser capture; keep final A–G grounded and stop at the 14 fixed rows.
