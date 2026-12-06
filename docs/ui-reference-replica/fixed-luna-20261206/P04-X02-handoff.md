# P04-X02 handoff · RUNNING

Task: PF-V4-LUNA-P04-X02  
Branch: `assist/v4-fixed-20261206-p04-x02`  
Source base: `453365a4279b215a0aac2802737f8b9ba1d49522`  
Last observed: 2026-12-06T04:04:13Z UTC.

## Scope and baseline
Only `simulations/exp-electrical-error-lab/{geometry.ts,plugin.ts,direct tests}` plus unique P04-X02 workflow/audit/state/report paths. The actual red item is small mobile caliper/micrometer body and scale text. Reusable old run 47540958581/artifact 15940664440 already proved both real pointer drags and distinct calibration/stock restore at the baseline; that old screenshot cannot prove the new layout.

No strict acceptance is claimed. No shared SDK/host/engine/preset, other-model, main, merge, release, deployment, private/local runner or device work is authorized.

## Current work
A phone-only model-local camera fit and CSS-pixel instrument font/scale-label sizing are being added. Tick spacing and quantization formulas remain unchanged. The compact label positions reserve more space for the readout and true-proportion close-up. Actual browser proof is pending; do not treat this code as accepted until run results and the PNG text boxes are checked.

## Reused baseline evidence
- Focused X02 browser run 47540958581, artifact 15940664440, source `453365a...`: six images, both pointer drags; calibrated restore `[12.991, 5.996] → [13, 6]`; stock restore `[23.46, 5.73]`.
- Earlier run 47540707920/artifact 15941103769 contains the original wrong restore expectation; retain as failure history.
