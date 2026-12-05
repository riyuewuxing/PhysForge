# Luna Cloud 2 · W01/W02/E07/E08 Handoff

Status: **RUNNING** · Task: `PF-V4-CL2-WAVE-EM-20261205`

## Branch and authority

- Repository: `riyuewuxing/PhysForge` (GitHub metadata verified `public`).
- Branch: `assist/v4-cloud-luna-2-wave-em`.
- Shared integration baseline: `e293743fb2869f61a14ada5e40f74e7d6767a572`.
- Current product SHA: `0604fa7be70309f3658ef1ad520cd138c3dd810b` (W02 and E07 accepted; remaining model work continues on this head).
- Product sources stay inside the owned model directories: W01 `wave-vibration-coupling`, W02 `wave-2d-ripple-fdtd`, E07 `em-ac-generator-rms`, and E08 `em-transformer-grid`.
- The isolated workflow runs only on this branch, checks the public repository guard, uses `ubuntu-latest`, and keeps generated screenshots/reports in Actions artifacts. It does not deploy or publish the application.

## Inherited STOPPED records

- B: branch HEAD `cd0045963d66f92439571f983775176950c7732f`; product `75eaaedf99d332a9c2bd5f5a1fe02bb7aadc362e`; STOPPED. B's W02 patch fixes invalid-overlap prompt placement but has no post-fix portrait screenshot. B reports W01 production source unchanged; its dynamic-interaction evidence is inherited for review, not a substitute for this line's final acceptance.
- C: branch HEAD `b8f32333c002dad85f1138575b146d6319141db6`; product `dee1a0cab220f786abf4c81dba12774c330458d5`; STOPPED. C's E07/E08 handoff confirms unresolved 390×844 DPR2 collisions. The C model patches for M02/M07 remain outside this line.
- The previous records and the new baseline diverge. Only the owned model-directory diffs are being ported; old shared UI, other-model edits, and generated screenshot trees are excluded.

## Acceptance matrix

For each source-derived preset: workbench at 1024×571 DPR1 chalkboard, 1920×1080 DPR1 chalkboard, 3840×2160 DPR1 chalkboard, 390×844 DPR2 chalkboard, and 1920×1080 DPR1 projector; direct-speech mode; Story where applicable. Interactions cover actual parameter drag, manual pan/zoom/reset, play/pause/late state/return, and W02 invalid configuration.

Test, build, browser, and screenshot evidence will be tied to actual source SHA and public Actions run/artifact IDs. Automated issue counts do not establish visual acceptance. Screenshots are manually reviewed, with defects and follow-up captures recorded below. Physical hardware/GPU results remain `NOT_RUN` unless an actual device test is performed.

## Progress and evidence

| Model | Product change | Targeted tests | Five-environment visuals | Dynamic / Story / direct speech | Status |
|---|---|---|---|---|---|
| W01 | No B production edit reported; final model audit pending | NOT_RUN | NOT_RUN | NOT_RUN | OPEN |
| W02 | B invalid-overlap label/physical-request-boundary patch; stacked formula layout and presentation regression coverage | 31 assertions PASS | 30/30 workbench rows PASS; formula and layout issues 0 | 6/6 direct speech, 6/6 Story, dynamic drag plus live ripple pixels PASS; invalid 20/14 configuration remained at t=0 | PASS |
| E07 | C-owned formula and engine coverage; responsive portrait stack places generator above the readable voltage/power plot | 28 assertions PASS | 30/30 workbench rows PASS; all six 390×844 DPR2 captures manually reviewed, portrait labels/readouts separated | 6/6 direct speech, 6/6 Story, interaction row PASS | PASS |
| E08 | C formula/readability patch to port; portrait grid/multi-tap collisions still require a fix | NOT_RUN | NOT_RUN | NOT_RUN | OPEN |

W02 acceptance is tied to product SHA `91b7efd4271042f20911dffae7dcf179bcf6791f`, public Actions run `47525907585`, and artifact `15935034438`. Manually reviewed the 390×844 DPR2 invalid-overlap interaction capture: the warning is positioned above the tank, requested width/separation remain unchanged, and the time readout is `t = 0.00 s`; direct-speech and Story captures were also reviewed. All W02 automated row/error counts were zero.

E07 acceptance is tied to product SHA `0604fa7be70309f3658ef1ad520cd138c3dd810b`, public Actions run `47527852405`, and artifact `15935374527`. The first real mobile screenshots showed overlaps that the audit did not flag; the portrait-only model layout was changed and all six new 390×844 DPR2 screenshots were manually reviewed. The generator and magnetic labels sit above the waveform and its full voltage/power readouts; synthetic waveform labels and the duty rail have separate rows. Text size and physical values were retained. All 28 tests and browser counts passed with zero issues.

## Remaining

1. Port only E08's owned model/test changes from the stopped product and fix its observed portrait grid/multi-tap collisions without altering other models or common UI.
2. Complete W01/W02 dynamic interactions, all presets, direct speech, Story, five environments, formula rendering, and all four models' scientific correctness checks.
3. Run a final four-model matrix on final product code; manually review captured screens; update `LUNA_CLOUD_2_RUN_STATE.json` after each model and finish with `STOPPED`, actual final product SHA, evidence IDs, and remaining items.
