# N01 visible-light compact owner residual — R601

**Status: witness prepared, NOT RUN; no acceptance claim.** This is an isolated, read-only candidate for one uncovered presentation scope. It does not change product code, tests, workflows, ledgers, presets, or physics.

## Exact scope and pins

- Product base: PhysForge `cloud/v4-direct-manipulation-dot` R601, `d357d4c7760967558832ad11709ac0c88f157086`.
- Candidate branch: `cloud/v4-direct-dot-n01-compact-owner-r601`.
- Candidate harness: `scripts/audit-dot-direct-n01-compact-owner-r601.mjs`.
- Candidate harness blob: `7a1ff6838c9995d79dcd7748a3f68bf192d519b2`; initial candidate commit `f226bae3ba1a5e47489b813c95dfd2288212b7da`.
- Four and only four model stocks in the harness: `photoelectric-sodium-violet`, `photoelectric-red-below-cutoff`, `photoelectric-shutter-closed`, `photoelectric-same-frequency-bright`. The harness keeps their true visible wavelength in the 380–780 nm band.
- No non-visible stock is selected/rendered. No apparatus or device use, high-energy, field, calibration, or physics modification is in scope.

## Existing valid evidence reused

- R542, workflow run [48197211319](https://github.com/riyuewuxing/PhysForge/actions/runs/48197211319), source `176256d9c37ca55132f2c36b2824074876bb9d95`, artifact 16232963643: visible 650 nm red stock, native source-intensity readback and independent below-work-function energy check.
- R545, workflow run [48197653615](https://github.com/riyuewuxing/PhysForge/actions/runs/48197653615), source `4e72db33ee4d7bf486f7c26d1e69e48a2a72e94a`, artifact 16235040818: paired visible 405 nm classroom rows; true current/stopping readbacks and native Web/file controls.
- R558, workflow run [48201110995](https://github.com/riyuewuxing/PhysForge/actions/runs/48201110995), source `19a7a99637f3a1ce75edf9b2b23c2924ebae710b`, artifact 16236311842: all four allowed visible-light stocks across Web and disconnected HTML, including local owner hit testing, native value readback, Escape/no-change, presentation entry/exit, screenshots and HTML provenance. Its tested widths are 1024, 1280, 1920 and 3840 CSS px.
- R563 receipt `docs/final-parallel/direct-manipulation-dot/R563_E08_COMPACT_EDITOR_VERIFIED_N01_VISIBLE_PRESENTATION.md` carries the R558 evidence forward and explicitly limits it to the four visible-light classroom stocks; it does not claim N01 compact-phone owner coverage.

## Specific uncovered gate

The verified R558 owner/presentation matrix starts at 1024 px; it does not establish that the actual object-local owner buttons and their native editors fit and receive real hits at 390×844. A separate C012 source file describes a mixed phone/UHD audit across more than this approved visible-light subset, but no such execution artifact/receipt was referenced in the N01 evidence reviewed here. I did not run or reuse that mixed-scope audit.

The new harness is limited to 390×844, device scale 2, for the four already-paired visible-light stocks on both the actual Web host and generated disconnected file host. It records exact HTML and screenshot SHA-256 values; requires an on-screen rendered canvas, in-viewport owner buttons and editor, center-point hit to the exact owner, finite/true native displayed values, and unchanged initial-state observables after opening/escaping and leaving presentation. It does not re-run physics interactions.

## Execution state

- Candidate script and note are on an isolated branch; no root branch or shared file was changed.
- Runtime / browser: **NOT RUN** (awaiting root’s public runner).
- Node syntax check: **NOT RUN** in this subtask.
- HTML exports, screenshots, run ID and artifacts: **NOT YET PRODUCED**.
- This is a test candidate, not a PASS or formal N01 signoff.
