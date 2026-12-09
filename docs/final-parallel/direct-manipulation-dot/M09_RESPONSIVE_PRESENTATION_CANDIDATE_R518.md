# M09 responsive Stage/file presentation audit candidate (R518)

Status: **candidate harness only; browser/runtime NOT_RUN; no new evidence PASS or whole-model signoff**.

## Exact source and ownership

- Public repository: `riyuewuxing/PhysForge`
- Isolated candidate branch: `cloud/v4-direct-dot-m09-responsive-r518`
- Candidate base: canonical R518 `f27eafaf6c943d02b82a248e0e71013c1f03ca0d` (parent-confirmed; HEAD at branch creation).
- Harness commit: `7169188ee33eecb8fe80c4684f759bf4d5bdf360`
- Harness path/blob: `scripts/audit-dot-direct-m09-responsive-reachability-r518.mjs`, `5bca42305ca15566974b5b3d3d8d3ca7529feb07`.
- This receipt is a separate incremental commit; final branch SHA will be read back after its creation.
- No product/model/shared UI/CSS, canonical ledger, workflow/Actions file, or other lane's source was changed. No workflow was dispatched.

## Scope prepared

One static, presentation-only 48-case matrix:

- Six exact authored M09 stocks: `horizontal-natural-length-sep`, `incline-spring-sep`, `external-pull-early-sep`, `spring-recontact`, `spring-zero-tangent`, `spring-initial-release`.
- Four CSS viewports: 1024×768 compact, 1280×720 HD, 1920×1080 Full HD, and 3840×2160 emulated 4K.
- Both app hosts per viewport: actual Web Stage and a separately exported, disconnected `file://` SingleFile page.
- The immediate-release stock is read only at its authored t=0 state; the audit never starts, steps, or advances it.

The harness pins the R518 hosts, M09 plugin/engine/presets/diagram, shared direct-scalar control, right parameter panel, shared world-to-screen mapper, exporter, and visual audit helper. On each row it reads the authored values plus the renderer's actual `springRendered` and `springViewport` data; checks the stage/canvas bounds; computes the actual initial-compression and surface-angle handle screen positions from the pinned model geometry/mapper; requires unobstructed trusted pointer-hover recognition; verifies unchanged time, camera and all authored parameters; opens the only approved object-local scalar (`springK`), checks the native 10–80 N/m, 5 N/m-step input and focuses it without changing its value; and saves a Stage screenshot plus hash. It does not drag or edit a control.

Prior R517 physical/local-stiffness proofs are reused, not repeated: [R517 M09/M07 receipt](R517_M09_INITIAL_STIFFNESS_M07_STATIC_SIGNS_PAIRED.md) records M09's six paired scoped rows from public run 48193610238 / artifact 16233690698. This candidate does not alter those counts or promote M09 to whole-model PASS.

## Actual preparation checks and what remains

- Canonical HEAD was re-read as R518 `f27eafaf6c943d02b82a248e0e71013c1f03ca0d`; source pins match the R518 host changes provided by the parent.
- Candidate branch readback confirmed the harness blob above.
- A V8 Function-constructor parse passed after stripping its ESM imports and replacing `import.meta.url`; this is **not** `node --check`.
- **NOT_RUN:** Node `--check`, Web build/typecheck, six SingleFile exports, any Web/file browser interaction, any of the 48 viewport rows, screenshots/PNG hashes, public Actions/runner, device/hardware tests, or acceptance.
- Expected runner output directory: `artifacts/dot-direct-m09-responsive-reachability-r518/`, containing six HTML export hashes, 48 row records/screenshots where reached, and `summary.json`.
- 3840×2160 is an emulated CSS viewport, not a physical 4K display test.

A parent-owned public runner must execute the exact candidate before any scoped presentation status is reported. A failure should stay HOLD with the saved per-row evidence; do not modify shared hosts or formal/canonical ledgers from this branch.

R526: reviewed R518→R525 host diffs; added mode branches are E05/M07 only, M09 renderer/plugin/model paths unchanged. Updated only two exact host pins to current HEAD, kept previous integrated behavior and retained all candidate gate thresholds; added standalone cap check.