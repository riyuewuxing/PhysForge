# Luna Cloud 2 · W01/W02/E07/E08 Handoff

Status: **RUNNING** · Task: `PF-V4-CL2-WAVE-EM-20261205`

## Branch and authority

- Repository: `riyuewuxing/PhysForge` (GitHub metadata verified `public`).
- Branch: `assist/v4-cloud-luna-2-wave-em`.
- Shared integration baseline: `e293743fb2869f61a14ada5e40f74e7d6767a572`.
- Current product SHA: `e293743fb2869f61a14ada5e40f74e7d6767a572`.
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
| W01 | No B production edit reported; current baseline audit pending | NOT_RUN | NOT_RUN | NOT_RUN | OPEN |
| W02 | B invalid-overlap label/physical-request-boundary patch to port | NOT_RUN | NOT_RUN | NOT_RUN | OPEN |
| E07 | C formula/readability patch to port; portrait collisions still require a fix | NOT_RUN | NOT_RUN | NOT_RUN | OPEN |
| E08 | C formula/readability patch to port; portrait grid/multi-tap collisions still require a fix | NOT_RUN | NOT_RUN | NOT_RUN | OPEN |

No product or visual acceptance is claimed before the first runner artifact is reviewed.

## Remaining

1. Inspect the baseline screenshots and identify actual model-local collision sources.
2. Port W02, E07, and E08 model/test changes from their stopped products without changing physical values or common UI.
3. Fix E07/E08 portrait collisions and test the full source-derived preset inventory.
4. Verify W01/W02 parameter changes, play/pause/late state, invalid W02 halt, Story, direct speech, all five environments, formula rendering, and physical model tests.
5. Update `LUNA_CLOUD_2_RUN_STATE.json` after each completed model and finish with `STOPPED`, actual final product SHA, evidence IDs, and remaining items.
