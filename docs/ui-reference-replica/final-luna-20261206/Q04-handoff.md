# Q04 fixed-batch handoff

**Status: STOPPED; not strict-signed.** This is the worker handoff for task `PF-V4-FIXED-BATCH-02-Q04`. Scope was exactly 14 presets/3 models. No next model or task was taken.

## Frozen scope and ownership

- Public repository: `riyuewuxing/PhysForge`; only public standard GitHub Actions runner used.
- Exact product base: `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc`. Branch `assist/v4-final-20261206-q04` was created from that SHA after confirming it was absent; final workflow independently verified base ancestry and an allowlisted Q04-only source diff.
- Fixed task: [DOT_FIXED_LUNA_FINAL_BATCH_02_20261206.md](https://github.com/riyuewuxing/PhysForge/blob/bd892637dd08478aad3342d5dda9a44a50481a45/docs/ui-reference-replica/DOT_FIXED_LUNA_FINAL_BATCH_02_20261206.md). Required AGENTS/protocol/contracts/requalification/C011 receipt/ledger/session-handoff documents were read at frozen SHA `848ab0c1949b7070136aa2d3128ef063e465d0c1`.
- Exact whitelist: B5 `builder-custom-ode-lab` (4), F11 `comp-chaos-normal-coriolis` (3), T02 `thermo-cycles-kinetic-md` (7). No other model was loaded by the Q04 audit.
- No strict qualification ledger, shared engine/SDK/host, preset file, main branch, merge, release, private repo, local machine, browser identity, or credentials were touched. The only runtime/model-local source change is F11 display math formatting; physics engine and presets remain unchanged.

## Final verified evidence

- Final tested source: `9a580568b0c077dd44320415840ec0b5fb8fd242`.
- Public Actions run [47617435898](https://github.com/riyuewuxing/PhysForge/actions/runs/47617435898), artifact [15974365955](https://github.com/riyuewuxing/PhysForge/actions/runs/47617435898/artifacts/15974365955), ZIP SHA-256 `df6f1c88ee04b965a0fa7098bbd31a528848e34d1679b184690bf69e11f97159` (22,179,624 bytes; expires 2026-12-20). The artifact contains `artifacts/q04/Q04-browser-results.json`, `test-discovery.json`, `build-provenance.json`, the actual exported SVG/HTML files, and 59 PNG screenshots under `artifacts/ui-audit/`; each screenshot hash is in the browser report and its selected per-preset member/hash is recorded in `Q04-ag-matrix.tsv`.
- Final run conclusion: success; all 8 explicitly discovered Q04 test files passed (70 assertions). Test files: B5 engine/framing/Q04 visual; F11 engine/Q04 visual; T02 engine/classroomLabels/Q04 visual.
- The Q04-only type-check gate found `q04ErrorCount=0`. The whole-repository `pnpm typecheck` itself still exits 1 with 29 baseline errors in unrelated `comp-rigid-rolling-slip/geometry.test.ts`, `modern-photoelectric-compton/engine.test.ts`, and `wave-2d-ripple-fdtd/presentation.test.ts`; the Q04 task did not modify them.
- One public standard-runner build bound to base `5bcb02b5e8deba05eeeb9695e6283d8534f5cabc` and source `9a580568b0c077dd44320415840ec0b5fb8fd242`: dist SHA-256 `4d1529026e60997da23a590e6eb80b330a2a8531345f4ed44d91b9593d27b2d5`; index `152753a9fcfb02a11bd1212abb8287a52407b06a341e7469bf473e00561bfcac`; entry `index-8BqpIm5P.js` SHA `56f09d4586a1a9e8858921ceaad8bbc18475a31a81714f57f5a2860b9633fa43`; gzip 183,506 bytes, 651 files. Q04-only source path guard returned no out-of-scope paths.
- Runner/browser: Chromium `158.0.8127.88`; resolved CSS-requested CJK font was `Noto Sans CJK SC|/home/runner/.local/share/fonts/NotoSansCJK-Regular.ttc`. Browser/console errors `[]`; external requests `[]`; file:// smoke succeeded for B5/F11/T02.
- Screenshots include online 1440×900; offline B5 1280×720 and F11/T02 1440×900; SVG previews 1168×532; representative phone captures 390×844 CSS at DPR2 (780×1688 pixels), one per model family. The actual Canvas bounding boxes in these phone samples were left 49/top 89/342×756 CSS with 684×1512 backing buffers.
- Final browser audit emitted **no** `Q04_F11_AUDIT_HOLD`. It checked F11 formula overflow/KaTeX validity, true DP section timing, normal-mode analytic motion/energy, signed Coriolis and zero-Ω controls. The local formula issue was repaired by splitting δ=θ₁−θ₂ / c₁₂=cos δ and representing anti-mode effective stiffness kₐ=kᴡ+2kᴄ separately from ω₂=√(kₐ/m). No model physics was changed.

## Reused A-oracles and current A–G coverage

The frozen ledger’s historical focused A sources were reused per preset and are keyed in the unique 14-row TSV matrix:
- B5: run 47144603602 / artifact 15746121863 (`FOCUSED_ODE_DYNAMIC_FOUR_PRESET_ORACLES_PASS`);
- F11: run 47075610061 / artifact 15704227645 plus the C010 receipt (`FOCUSED_LONG_DEFAULT_MECHANICS_PHYSICS_PASS`);
- T02: run 47091081071 / artifact 15710798604 (`FOCUSED_CYCLE_GEOMETRY_MD_WINDOWS_PASS`).

The current browser pass adds actual rendered telemetry, temporal samples/physical event, real SVG exports with label/nonfinite checks, model-family control interactions, and file:// selection. Specifically, B5 tests actual valid stock Duffing motion, an edited −4x analytic run, and that `1/0` is rejected without advancing; Kepler compares energy/angular momentum at live time; the driven pendulum is checked as driven rather than falsely required to conserve an unforced energy. F11 runs the double-pendulum section to t≥3.4, analytical normal/anti modes, and negative/zero-Ω Coriolis controls. T02 measures all three MD presets after t>0.8 with collisions and wall impulse/pressure telemetry; static Carnot/PV presets check cycle validity, and the crossed-reservoir case remains invalid until an actual parameter correction. These are recorded as per-row A–G findings, not strict signoff.

## Preserved non-final attempts / red evidence

- Run 47616453512 / artifact 15973521927 found DP kinetic-formula overflow at 236px in a 218px field.
- Run 47616802719 / artifact 15973792837 still found DP overflow at 234/218 after an initial abbreviation.
- Run 47617123976 / artifact 15973059754 found the normal anti-frequency row at 235/218 after DP was cleared.
- The final source/run 47617435898 is the only authoritative result and passed the online F11 formula audits with no HOLD. Intermediate push runs 47616795980 and 47617110986 ended during sequential code/test assertion updates before the paired assertion file was committed; they are superseded, not silently represented as green.

## Open acceptance boundary

- The 14-row TSV status is `EVIDENCE_CAPTURED_NOT_STRICT_SIGNED`. PNGs were captured and SHA-256-bound, but this worker has **not** completed independent full-resolution visual reading/signoff of the originals. Current viewport coverage is not the required cross-size/two-theme matrix: 1024×571, 1920×1080, 2560×1440, 3840×2160, and broad both-theme review remain unverified; only representative mobile and 1440×900 workbench/offline evidence is present, with a T02 projector sample.
- Some new B5/F11 samples are shorter than a full cycle; the old focused A-oracles are reused and no broader full-cycle visual claim is made. The per-row D field distinguishes actual samples, event endpoints, static/N/A cases, and partial timing.
- The report does not update the strict ledger, certify strict completion, or authorize integration/merge. Root/Sol must inspect the artifact’s actual screenshot bytes at the required risk viewports/themes and make any next decision within the proper model ownership.

## Unique Q04 files on this branch

- `docs/ui-reference-replica/final-luna-20261206/Q04-state.json`
- `docs/ui-reference-replica/final-luna-20261206/Q04-handoff.md`
- `docs/ui-reference-replica/final-luna-20261206/Q04-ag-matrix.tsv`
- `.github/workflows/v4-final-20261206-q04.yml`
- `scripts/q04-final-browser-audit.mjs`
- `simulations/builder-custom-ode-lab/q04-final-visual.test.ts`
- `simulations/comp-chaos-normal-coriolis/plugin.ts`
- `simulations/comp-chaos-normal-coriolis/q04-final-visual.test.ts`
- `simulations/thermo-cycles-kinetic-md/q04-final-visual.test.ts`
