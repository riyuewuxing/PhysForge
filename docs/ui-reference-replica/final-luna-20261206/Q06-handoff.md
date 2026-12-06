# Q06 fixed final batch — RUNNING checkpoint

- Task: `PF-Q06-LUNA-20261206`, exact 14-row fixed scope on `assist/v4-final-20261206-q06`; product base `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`. Public repo, standard `ubuntu-latest` runner only.
- Frozen mission `docs/ui-reference-replica/DOT_FIXED_LUNA_FINAL_BATCH_02_20261206.md` at `bd892637dd08478aad3342d5dda9a44a50481a45`; required frozen docs at `848ab0c1949b7070136aa2d3128ef063e465d0c1`.
- No product source changed; only task workflow/scripts/state/receipts are being modified. No shared host, engine, presets, mixed EV code/runtime/export, magnetism source, or other model has been accessed.
- Rows: 9 C03/C01/N02 allowed for model-local direct tests and Canvas-only render capture; two mixed EV rows remain HOLD because isolation is unverified without entering mixed-mode sources; three magnetic-demo rows remain scientific HOLD/not-qualified.
- First exact push run: `47612993582`, source SHA `2f73eecdad4d82a3f2eb60505ce2bd8bec2e2bc6`, artifact `15971559913`. Dependencies installed; exact scoped Vitest command returned exit 1, a genuine red result. JSON-only reporter hid assertion details in logs; artifact upload succeeded but could not be read in this read-only execution environment. The failure was not suppressed or converted to green.
- Added runner-side scoped failure diagnostics and a continue-through-independent-canvas-evidence path while preserving a final red gate when Vitest failed. No product source/test scope expansion.
- Current A–G rows remain provisional/NOT_RUN for the allowed nine until diagnostics and browser run complete; all holds unchanged. Strict ledger untouched.
- Checkpoint: `2026-12-06T05:27:14Z`. STOPPED: false. Next: inspect exact follow-up public runner output and screenshot/evidence artifact, then finalize accurate rows and stop.
