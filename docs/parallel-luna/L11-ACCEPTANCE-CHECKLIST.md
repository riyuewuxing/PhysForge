# L11 — Final integration acceptance preparation

**State: preparation only. No formal browser/device acceptance was run in this work package.** The latest Cloud PR #216 head reviewed for script inventory is draft SHA `5f1c6e381b882adde8f711cdd585aee1c1c54269`; it is not the L7 integrated candidate. Its three commits since `d4d72a2` changed only the shared control panel, stage renderer and visual-audit script. Four impact workflows on this head completed successfully, while the PR description still leaves the application editor, actual browser IndexedDB and full physics/lesson playback acceptance pending. Before L7 execution, obtain the explicitly published candidate SHA, create an isolated worktree at that SHA, record the worktree SHA, and confirm the candidate's scripts and interfaces before using them.

## Existing acceptance tools to reuse

The Cloud candidate already contains lesson, experiment and controlled-AI browser scripts, plus an intent benchmark runner. Reuse these; do not build another browser framework:

- `node scripts/v4-lesson-browser.mjs`
- `node scripts/v4-lesson-advanced-offline.mjs`
- `node scripts/v4-experiment-browser.mjs`
- `node scripts/v4-controlled-ai-browser.mjs`
- `node scripts/run-intent-benchmark.mjs`

The current scripts were read at `d4d72`; recheck their contents at the eventual candidate SHA because Cloud is still working. The draft head's V4 AI, lesson, experiment and dual-track impact workflows completed successfully, while PR #216 explicitly leaves the application editor, browser IndexedDB and full physics/lesson playback acceptance pending. Run only scripts and package checks that cover the chosen candidate's changed paths, then inspect the actual browser results.

### Existing script contracts read at the draft head

- `v4-lesson-browser.mjs` starts the web dev server at `127.0.0.1:4173`; it opens the command palette, edits a lesson beat and private teacher note, saves/captures/reorders, previews, reloads, and reopens the Vault lesson. It checks that the teacher-only note does not appear in student-facing playback.
- `v4-lesson-advanced-offline.mjs` consumes a built web app at the `/PhysForge/` base path, checks the service worker, takes the browser offline, reloads, and exercises lesson JSON import/export and fullscreen/presenter state persistence. It does not by itself prove every experiment or AI flow works offline.
- `v4-experiment-browser.mjs` uses a `/PhysForge/` preview build, checks the main JS gzip ceiling and lazy CSV parser, exercises an 80-sample synthetic fit and CSV import/fit, verifies parameters/residuals, then reopens the saved Vault analysis and recomputes it. Synthetic rows are explicitly labeled non-measured; add the L9 measured sample as a distinct real-data case.
- `v4-controlled-ai-browser.mjs` uses a named fixture URL and fixture key, exercises controlled proposal verification and applying an intent to a model; it is not a real Provider/BYOK acceptance.
- `run-intent-benchmark.mjs` requires exactly `<frozen-suite.json> <sha256> <new-report.json>` and runs the application-owned intent verifier against a named frozen suite. It can produce new reports for the unchanged L3 36-case and L6 14+5-case suites without inventing IDs.

## Acceptance sequence

1. **Model and parameter editing:** open affected models, run and pause them, change core parameters, reset, and confirm numerical values and visible formulas update together. Exercise representative L2/L3 independent reference cases for changed intents.
2. **Course editing and playback:** edit a lesson, save, reload, restore it, and play/pause/seek the saved sequence. Confirm content survives refresh and no private teacher-only prompt appears in student playback.
3. **Experiment data:** import a measured CSV, inspect parsed units and rows, fit it, review residuals and flagged observations, save the analysis in the Lab/Vault flow, reopen it, and recompute. Verify no point was silently dropped.
4. **Workspace files:** import supported lesson/project files, make a change, export, re-import the exported file, and compare the restored state. Exercise an invalid-file path without losing the current project.
5. **AI modeling:** run the controlled fixture flow, inspect intent/parameters/units/outputs, load the result into a real simulation, edit a parameter and run it. Compare output with independent references. Keep real Provider and real BYOK validation as separate results; the fixture key, a mock provider, or a controlled candidate cannot pass those checks.
6. **Viewport coverage:** repeat critical controls on desktop and a narrow browser viewport (390×844 CSS px) and tablet-sized emulation (768×1024 CSS px), recording which actions are actually visible and operable. Emulation is not a real iPad result.
7. **Offline and recovery:** test the supported root and `/PhysForge/` subpath, disconnect network after assets load, reload, and confirm required flows plus saved-state recovery. Record any external requests. Do not claim offline success from a build alone.
8. **Known regressions:** reproduce C01/F10 `rolling-energy` width with the original 186 px available / 195 px content assertion; check E10 full-screen formula-card occlusion; review E02 formula visibility and the L8 plugin-hash erratum; then repeat formula and control checks at narrow widths. Capture candidate-SHA screenshots and console/network diagnostics.

## Select checks by change scope

| Changed area | Smallest relevant acceptance set |
| --- | --- |
| AI intent/units/compiler | AI contract tests, controlled-AI browser, `run-intent-benchmark.mjs` on frozen L3/L6 files; add real Provider/BYOK checks only when those paths change or are being formally admitted |
| Experiment CSV/import/fit/Vault | affected package tests and `v4-experiment-browser.mjs`; include measured-data provenance and anomaly review when data changes |
| Lesson editor/playback/storage | affected workspace/web tests, both lesson browser scripts, save/restore and offline flow |
| Shared stage, formula, control or responsive UI | affected package tests plus browser audit for C01/F10, E10, E02 and changed narrow viewports |
| Offline assets, routes or export | root and `/PhysForge/` offline browser flow, external-request inspection, refresh/re-import; run the relevant export check only if export code changed |
| Data-only/reference-only package | source/license/hash checks and independent calculation; no UI browser run unless UI or import behavior changed |

If a change crosses modules, expand to the dependency closure. Full release gates belong to the fixed final release SHA, not every isolated work package. Reuse valid same-SHA evidence only when the source and dependency closure are unchanged.

## Defect severity

- **Blocking:** wrong physics or units/signs; corrupt or lost imported/saved data; silent observation deletion; formula/result mismatch; inaccessible required operation; leakage of private content; offline requirement failure; a required flow broken; 60 fps or fixed-step red line violated; a required route/export is unusable.
- **Ordinary defect:** behavior is physically and data-correct but an important state, control, or responsive path has a reproducible regression; workaround exists and no release red line is violated.
- **Non-blocking optimization:** cosmetic refinement, documentation clarity, or performance improvement that remains within existing rendering/performance limits and does not obstruct a required task.

## Separate result records

For the eventual L7 candidate, record actual SHA and outcome independently for: candidate browser audit; simulated narrow/tablet viewports; real iPad hardware; real Provider; real BYOK; offline root and subpath; and any unavailable environment. Use **NOT_RUN** for work that did not execute. The current status of each is **NOT_RUN** pending L7; preparation is not a pass.
