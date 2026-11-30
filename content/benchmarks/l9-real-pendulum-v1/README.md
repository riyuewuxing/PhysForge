# L9 measured damped pendulum sample

This is a redistributable measured dataset for the pendulum experiment already represented by PhysForge's mechanics lab. It fills the V4.0 E4 real-observation sample requirement; it is not a Tracker/phyphox-format fixture and does not alter the C-line analysis engine.

## Source, license, and selection

- Upstream: [Enze Xu, Damped Pendulum Dataset](https://github.com/EnzeXu/Damped_Pendulum_Dataset), pinned repository revision `cbf82673641ecd65e902ad5c38a048387649a2a0`.
- Selected upstream file: [`cleaned_data/len1_cond1_1.csv`](https://raw.githubusercontent.com/EnzeXu/Damped_Pendulum_Dataset/cbf82673641ecd65e902ad5c38a048387649a2a0/cleaned_data/len1_cond1_1.csv). It is an upstream cleaned export of a real sensor experiment, not the original binary sensor capture.
- The upstream repository identifies the license as Apache-2.0. The license text is included in [LICENSE-Apache-2.0.txt](LICENSE-Apache-2.0.txt); retain it and applicable upstream notices with redistributions. No endorsement is implied.
- The repository describes measurements using a PASCO PS-3220 rotary motion sensor, five pendulum lengths and three damping conditions with repeated trials. This selected file is length `0.236 m`, condition `air only`, repeat 1. The repository's `is_peak` field is upstream-derived metadata, not an instrument measurement.

## Quantities, units, and metrology

The 6,000 observations contain time in seconds, angle in radians, and angular velocity in radians per second, sampled at a median interval of `0.010 s`. Stored decimal places are 0.01 s for time and 0.001 for angle and angular velocity; decimal formatting is not a measurement uncertainty claim. The PASCO product page lists `0.18°` angular resolution. Resolution is not accuracy. The dataset and product page reviewed do not state total angle accuracy, timing accuracy, pendulum-length uncertainty, or a combined uncertainty budget. Those quantities remain unknown and must not be inferred from the fit standard error.

## Original-to-normalized mapping

- `source-air-only-len1-rep1.csv` preserves the selected cleaned upstream CSV byte-for-byte.
- `normalized-air-only-len1-rep1.csv` keeps all 6,000 observations in the same order and preserves every numeric value. It adds a 1-based `source_row` and names units explicitly: `time_s`, `angle_rad`, `angular_velocity_rad_s`. Upstream `is_peak` is copied to `source_is_peak`; it is not used in the independent fit.
- SHA-256 hashes and both source links are recorded in [source-provenance.json](source-provenance.json). The checked-in license file is the upstream Apache-2.0 license.

## Independent fit and theory check

The stand-alone calculation in `scripts/parallel-luna/analyze-l9-pendulum.mjs` detects positive turning points from measured angular-velocity crossings (`>=0` to `<0`) by linear interpolation, then fits `t_n = intercept + nT` by ordinary least squares over the first 20 s. It does not consume upstream `is_peak` and does not delete or modify observations.

For the 20 detected positive turns the mean fitted period is `1.026487 s` (regression slope standard error `0.000453 s`; residual RMS `0.011085 s`). At the first measured amplitude `0.760 rad`, `L = 0.236 m` and reference `g = 9.799 m/s²`, an independent AGM evaluation of the finite-amplitude pendulum formula gives `1.011502 s`; the measured-window fit is `1.481%` higher. This is a reference comparison, not a dissipative model fit: the observed air-only oscillation damps, and the available metrology is insufficient to claim agreement within a total uncertainty budget. The small-angle result is also reported in [analysis-reference.json](analysis-reference.json).

Two angle-local maxima (observation rows 567 and 1286, counting data rows after the header) are more than 15 ms from the nearest measured angular-velocity crossing. They are **flagged for human inspection only**. No observation is automatically removed. The full per-row flags and calculation method are in `analysis-reference.json`.

## Sources

- Dataset and experimental description: [Damped Pendulum Dataset](https://github.com/EnzeXu/Damped_Pendulum_Dataset).
- Instrument resolution: [PASCO PS-3220 Wireless Rotary Motion Sensor](https://www.pasco.com/products/sensors/wireless/wireless-rotary-motion-sensor).
