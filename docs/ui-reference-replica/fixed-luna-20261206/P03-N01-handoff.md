# P03-N01 fixed-package handoff

- **Status: STOPPED; assigned P03-N01 package work is complete.**
- Branch: `assist/v4-fixed-20261206-p03-n01`
- Exact source base: `453365a4279b215a0aac2802737f8b9ba1d49522`
- Tested product source: `2807be05d3e0e0cbfe80ff84b6ff1c663a5616fc`
- Scope remained limited to `simulations/modern-photoelectric-compton/{plugin.ts,sceneGeometry.ts,direct tests}` plus the unique P03-N01 workflow, browser audit and receipt paths. No shared renderer/engine, presets, unrelated model, or physics geometry was changed.
- Public repository/standard-runner boundary was verified by the workflow. No private/local runner, device authorization, main merge, deployment, or release was used.

## Implemented adjustment

Applied a renderer-local CSS canvas density ramp to N01 screen-space educational mark strokes/arrowheads/circles and label font. Axes, physical geometry and coordinates, formulas/readouts, presets, and model physics remain unchanged. Compact and phone font sizes remain unchanged.

## Final verification and evidence

- Public workflow run **47608695767**, job **145953139920**, conclusion **success**: [workflow run](https://github.com/riyuewuxing/PhysForge/actions/runs/47608695767).
- Direct N01 and physics tests: **22 passed** (6 N01 direct + 16 engine tests).
- Web typecheck and exact-source production build: **passed**.
- Exact-base comparator: run **47538721018**, artifact **15940551496**, SHA256 `75b6888adbc988a83bb29402e1327aac433166ec3514457f91728dce0a35de24`.
- Final browser audit compared exact base and changed product in workbench and direct-speech modes: **16 preset/viewport rows, 32 view pairs, 64 PNG captures**. It covered nine stock presets at 1920×1080, three focus presets at 3840×2160, plus 1024×571 compact and 390×844 DPR2 phone sentinels. Targeted same-frequency, high-energy and backscatter controls were changed and restored at desktop and UHD. Product audit rows had zero errors; external network requests were zero; measured labels stayed within the canvas with no text overlaps/UI-covered labels.
- Change measurements: UHD label fonts workbench **18→23 px**, direct speech **16→20 px**; maximum marker-stroke increase **27.4–28.0%** on targeted UHD states. Compact font stayed **12 px** and DPR2 phone font stayed **10 px**.
- CJK evidence used the installed public Noto Sans CJK in the runner's zh fallback chain. Reviewed the UHD workbench image and four-view contact sheet; Chinese glyphs rendered, enlarged marks/labels were legible, and compact/phone remained unchanged with no apparent clipping/overlap.
- Final evidence artifact **15970840797**: [download artifact](https://github.com/riyuewuxing/PhysForge/actions/runs/47608695767/artifacts/15970840797), ZIP SHA256 `c4d39c03c865b02c1fc47cf12d51655e3a13b061b9372ee91ce4f41de43755d3`, 41,401,456 bytes. It contains 64 PNGs and JSON comparison/report/manifest files (68 ZIP members; manifest enumerates 67 evidence files).
- There were intermediate failed attempts while correcting the audit harness (coordinate mapping/RAF capture, phone inspector mounting/compact label semantics, one malformed test regex, and CJK fallback-chain expectation). These were harness issues, not evidence of product regression. A preceding successful capture lacked an installed CJK font; the final run supersedes it. Final run8 is the reported successful evidence.

## Acceptance boundary and stop

- Focused browser/visual evidence is **not** strict A–G signoff. **Strict A–G acceptance: NOT CLAIMED.** This fixed package does not sign off all N01 requirements or the whole PhysForge application.
- Native hardware/device and Windows-specific font fallback: **NOT RUN**.
- All assigned P03-N01 work is done; no new model/package task is authorized here. Wait for parent coordination/Sol rather than beginning another task.
