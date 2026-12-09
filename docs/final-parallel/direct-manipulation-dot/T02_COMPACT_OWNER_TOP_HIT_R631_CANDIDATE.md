# T02 compact owner top-hit witness candidate — R631

**Status: isolated audit candidate only. No browser run or acceptance claim.**

## Scope and prior evidence reused

- Exact candidate base: R631 `20105b3314eedc929dad4715add08cbc6f2d7e3a`.
- The existing T02 compact raw-background / inspector-overlap evidence cited by the parent in R540, R612 and R617 is reused without repeating physical checks, raw pixel sampling or screenshots.
- Read-only source review found that `scripts/audit-dot-direct-t02-views.mjs` opens the compact inspector, then closes it before `auditLocalControls` performs scalar-owner/handle checks, and reopens it afterward. The R612 raw-foreground script samples the inspector/canvas intersection, not the model-local scalar button or direct-handle coordinate. Thus the exact open-inspector native owner top-hit remains a distinct unproven scope.
- The seven T02 authored rows are the existing rows in `audit-dot-direct-t02-views.mjs`: `kinetic-md-300-maxwell`, `carnot-ideal-cycle`, `carnot-crossed-reservoirs`, `rect-pv-thermo-cycle`, `md-400-pollen`, `md-fast-sample`, and `rect-pv-wide`. The script maps each to its existing mode-local scalar group; MD and Carnot rows also check the plugin-declared initial canvas handle. The two rectangular-cycle rows correctly mark the output-vertex handle as not applicable.

## Candidate

- Isolated branch: `cloud/v4-direct-dot-t02-owner-hit-r631`.
- Browser witness: `scripts/audit-dot-direct-t02-compact-owner-hit-r631.mjs`.
- The runner selects only each named authored preset, leaves the actual Web right inspector open at 1024×768 CSS px / DPR2, verifies its true paused (t=0) state, and records read-only DOM top-hit evidence for the native scalar-owner button. Where the plugin provides a handle, it uses the actual `data-thermal-direct-targets` handle coordinate and requires the canvas to remain the topmost DOM event recipient.
- It does not open the local editor, change a value, switch layers, dispatch a pointer event, play, step, replay MD, inspect raw pixels, or capture screenshots. Its result is a topmost-surface reachability witness only, not proof of a completed drag or parameter-edit gesture.

## Provenance and checks

Source pins embedded in the script match R631:
- T02 plugin `5764fe664dabf104a7e9e2d504113b683d4699ca`
- T02 presets `26f5992a91e2abe583b332399dad478ff8905d57`
- Web SimulationStage `93f8643189ac67289b023a465b6768d25eb6dd9b`
- DirectScalarControls `5096e3086fedef91c110a9499805f7a58e0fc63c`
- RightControlPanel `c5e93d85ab46b2ac8a8898e209e775639122d23e`
- Web App `474fb402dd40d8d87cb23c1f59dbfb0173e62480`
- `scripts/visual-audit.mjs` `d16be8bfe52288d66dd30804c570b8ebee7d2c45`

- Script-only commit: `f54243d0752d5f9ef58b75dafb5efce2c474f328`.
- Script blob: `dd216ae00294e824ec9250f8766151035ccc8c21`.
- This exact GitHub-read-back script passed `node --check`.
- Browser, build, screenshots, public runner and workflow: **NOT RUN**. Parent runner required.
- This branch changes only the isolated script and this note; no production code, shared UI, workflow, ledger, main ref or formal acceptance state is changed.
- Scope is Web only. Standalone file-origin, full model/A–G and formal V4 acceptance remain outside this candidate.
