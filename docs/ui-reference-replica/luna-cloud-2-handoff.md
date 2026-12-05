# Luna Cloud 2 · W01/W02/E07/E08 Handoff

Status: **STOPPED** · Task: `PF-V4-CL2-WAVE-EM-20261205`

## Branch and authority

- Repository: `riyuewuxing/PhysForge` (GitHub metadata verified `public`).
- Branch: `assist/v4-cloud-luna-2-wave-em`.
- Shared integration baseline: `e293743fb2869f61a14ada5e40f74e7d6767a572`.
- W01 model code commit: `49b0824c789e96749bf39bea81fb8df27061104a`; exact source used for final all-model acceptance: `3301b2f06c89f007c3ae298313b4dfe0bbe3b88b`.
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
| W01 | Retarded-time coordinate equations; arrival status off the receiver marker; Doppler formulas scoped by speed branch | 34 assertions PASS on targeted run 47543777910; final 112-assertion all-model run PASS | 65/65 rows across 13 presets and five environments PASS; zero formula overflow | 13/13 direct speech and Story; dynamic drag, playback, pause, reset, pan and zoom PASS | PASS |
| W02 | B invalid-overlap label/physical-request-boundary patch; stacked formula layout and presentation regression coverage | 31 assertions PASS | 30/30 workbench rows PASS; formula and layout issues 0 | 6/6 direct speech, 6/6 Story, dynamic drag plus live ripple pixels PASS; invalid 20/14 configuration remained at t=0 | PASS |
| E07 | C-owned formula and engine coverage; responsive portrait stack places generator above the readable voltage/power plot | 28 assertions PASS | 30/30 workbench rows PASS; all six 390×844 DPR2 captures manually reviewed, portrait labels/readouts separated | 6/6 direct speech, 6/6 Story, interaction row PASS | PASS |
| E08 | Portrait adjustment rail reserved as a fixed label obstacle; full control value and range retained with unambiguous guidance | 19 model assertions PASS | 35/35 workbench rows PASS; all seven 390×844 DPR2 preset captures manually reviewed | 7/7 direct speech, 7/7 Story, 1 parameter interaction PASS | PASS |

W02 acceptance is tied to product SHA `91b7efd4271042f20911dffae7dcf179bcf6791f`, public Actions run `47525907585`, and artifact `15935034438`. Manually reviewed the 390×844 DPR2 invalid-overlap interaction capture: the warning is positioned above the tank, requested width/separation remain unchanged, and the time readout is `t = 0.00 s`; direct-speech and Story captures were also reviewed. All W02 automated row/error counts were zero.

E07 acceptance is tied to product SHA `0604fa7be70309f3658ef1ad520cd138c3dd810b`, public Actions run `47527852405`, and artifact `15935374527`. The first real mobile screenshots showed overlaps that the audit did not flag; the portrait-only model layout was changed and all six new 390×844 DPR2 screenshots were manually reviewed. The generator and magnetic labels sit above the waveform and its full voltage/power readouts; synthetic waveform labels and the duty rail have separate rows. Text size and physical values were retained. All 28 tests and browser counts passed with zero issues.

E08 acceptance is tied to product SHA `f40d4264ff9d87148a01015baad5f0bf475e0246`, public Actions run `47537142281`, and artifact `15939488515`. The first genuine phone screenshots showed the adjustment track crossing its guidance. The portrait renderer now reserves the track as a fixed label obstacle; its actual hit row, displayed model parameter and full range remain intact. All seven 390×844 DPR2 presets were manually reviewed after the correction, as were direct speech and Story. All 19 model assertions, 35/35 workbench rows, 7/7 direct-speech rows, 7/7 Story rows, and the interaction row passed with zero invalid configurations, browser issues or errors. The Story shared host title remains clipped at the top edge; the model-owned content is visible and the host is outside this branch's allowed files.

W01 product-code commit is `49b0824c789e96749bf39bea81fb8df27061104a`; targeted public Actions run `47543777910` passed 34 assertions, 65/65 workbench rows, 13/13 direct-speech rows, 13/13 Story rows, and the interaction. Final source requalification is `3301b2f06c89f007c3ae298313b4dfe0bbe3b88b`, public Actions run `47544355115`, artifact `15943365521`. Manually reviewed the subsonic, sonic, and supersonic formula cards at top and scrolled positions; the sonic card states `β = 1` and marks the forward periodic frequency undefined, while the supersonic card shows only its valid backward axial frequency and Mach-angle condition. Also reviewed final direct-speech and Story captures. All 13 W01 phone captures had manual review after the receiver-status collision fix; the final run recaptured all 13 and showed zero issues.

Earlier W01 runs remain recorded as failures: `985da2e` failed its test gate; `d74291e` passed tests/build but had 40 formula-overflow rows; `0f1127a` and `66aabec` each had 20 retarded-formula overflows; `5b39e1d` failed a stale test expectation after moving to gathered. These runs are not acceptance evidence. The passing product SHA is `46e766f1fdde3785f8ff1f6ae4911865e297a38c`.

## Final all-model requalification

The final source SHA `3301b2f06c89f007c3ae298313b4dfe0bbe3b88b` passed the public `[CL2:ALL]` Actions run `47544355115` (run 25). The run executed 112 assertions, built the exact `/PhysForge/` web output, and passed 160/160 workbench rows, 32/32 direct-speech rows, 32/32 Story rows, four interactions, and the W02 invalid-configuration check. Failed rows, browser issues, and errors were all zero. Artifact `15943365521` contains the report and 50 review screenshots: https://github.com/riyuewuxing/PhysForge/actions/runs/47544355115/artifacts/15943365521

The W02 post-fix portrait screenshot keeps the requested 20-cell slit width and 14-cell center separation, places the warning above the tank, and remains at `t = 0.00 s`; solving does not start. E07 and E08 retained their reviewed portrait readout/label separation in the final matrix. No font-size reduction or physical-value substitution was used.

## Remaining

1. The shared Story/Presenter host may clip the lower formula rail at its initial scroll position for W01; the panel is scrollable. The E08 Story host title remains clipped at the top edge. Shared-host files are outside this branch's owned model scope.
2. Physical hardware/GPU measurements remain `NOT_RUN`.
