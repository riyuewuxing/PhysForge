
# W02 fdtd-single-slit-diffraction: isolated native/disk and finite screen angle proof

**Status: physical angle read-back measured from retained data; exact new browser jobs pending, no strict promotion.** The only product change for this branch `a72ec77786ca7f93536a1ba9a929f75bb51919db` from canonical `074f5e366935d201121320458217490ef97591d7` is the stock description from misleading “球面波 / 几何直线传播极限” to actual 2D side-spreading arc fronts and finite-screen comparison, plus its model specification and focused test. No preset numbers, source/solver/stencil, other preset, Stage, shared SDK or ledger change.

## Reuse with exact dependencies and diagnosed historical red

- Canonical row is `FDTD_SINGLE_SLIT_LATE_STABILITY_PASS_ANGLE_AND_VISUAL_PENDING` / `CONTACT_SHEET_SCREENED_NOT_SIGNED`. Previous dynamic instability pre-fix remains in [47041312760/artifact15686799405](https://github.com/riyuewuxing/PhysForge/actions/runs/47041312760/artifacts/15686799405) and the source-replacement study. The old hard prescribed displacement sheet reflected the returning wave; additive (2 C^2 sin k_d) drive was calibrated against the discrete uniform one-dimensional stencil and scaled with input amplitude. It is not an assertion of a perfect no-reflection sponge or absolute incident amplitude in the entire finite apparatus.
- Retained [47044327988/artifact15689869466](https://github.com/riyuewuxing/PhysForge/actions/runs/47044327988/artifacts/15689869466), 17,531,083 B, independent CRC 26/26, ZIP SHA `c8c593d027f471c006966af7b04c097fb1480c59595d1c22691b9ff062e8c676`, truly holds two reports + 24 PNG, no video. Late stock record `requalification-fdtd-late/report.json` exact SHA `3aab997b54afb333e204a67c9481ab30804d5537b5882d0d498e941b0d4fab38`, product `60a74d5a08bdb2f0c4da1428985cd9b5c15abbda`. Compare five dependency blobs: W02 engine `f19a5556627191a86919b58d26f6f4892dac5b67`, exact presets pre-copy `410e253149ff0419ce31b3ac3fe8473b7aefc3fa` (parameters still unchanged), actual physics-core solver `ac6825471fb97ab31a0d45ffcfe51c5a722e04b8`, its entry point and engine tests identical to baseline. The historical same-row measured screen histories can be reused for physics but not assumed to clear current composition.
- [47275162891/artifact15812659298](https://github.com/riyuewuxing/PhysForge/actions/runs/47275162891/artifacts/15812659298) already checked signed legend raw white labels at 1440×900/1280×720, DPR1 and fixed physical still; archived proof and model `diagram.ts` exact blob `acaf5fc96f6f239953b6b880a96108d52126a774` stand. No repeated static legend matrix. The old 44-period raw PNG was also visually inspected and shows actual curved wavefronts and measured screen profile. It does not become a continuous recording.
- Existing H41 offline actual entry selects only `fdtd-double-slit-fast` and `fdtd-refraction-snell`; H41 online early stock does not reach measurement gate. T08 package inventory is not new direct offline stock evidence. One exact stock standalone artifact is newly requested, no other preset.

## Reproducible angle, no fabricated lobe width

Use `scripts/requalification-w02-stock-angle-readback.mjs` on the original late report extracted from archive. Reconstruct independent adjacent disjoint means from actual cumulative count (n) and vector (M), `(m M_b - n M_a)/(m-n)`; compare to raw windows before extracting any peak. Physics (a=.40,m,lambda=.60,m,L=5.50,m), actual aperture 72…79 center (j_0=75.5); use `θ=atan2((j0-j) × .05 m,5.50 m)`, upward positive. Full non-sponge rows 16…133 are +28.409° to −27.597°. The more conservative interior j26…123 (10 more rows excluded each side) is **+24.228° to −23.356°**.

| Original disjoint field-time bounds (s) | Count | Screen peak index (angle) | Peak `⟨u²⟩` | min/peak in inner window |
|---|---:|---|---:|---:|
| 21.570833–26.362500 | 1150 | 81 (-2.8624°) | 0.03870156 | 60.654% |
| 26.362500–31.145833 | 1148 | 81 (-2.8624°) | 0.03863135 | 60.811% |
| 31.145833–35.941667 | 1151 | 81 (-2.8624°) | 0.03872854 | 60.604% |

No measured left or right half-height crossing anywhere in this inner window; no measured FWHM. Latest window relative values at −20°, −10°, 0°, +10°, +20° are 64.11%, 94.95%, 90.97%, 87.78%, 65.96%. This is a small repeatable off-axis finite-screen maximum, not asserted as perfect Fraunhofer symmetry, `⟨u²⟩`is displacement squared rather than flux. Ideal uniform scalar Fraunhofer `sin θ₁ = λ/a = 1.5` has no real first dark direction; its ideal half-height angle ±41.638° would be outside even the full usable screen. That reference is a domain check, not a fitted match or visual claim. The measured maxima are coordinate-tagged, not guessed from arbitrary ripples.

## New scoped native obligations

- One genuine normal UI-speed video through incident fronts, slit, actual side expansion, pre-average vs measured screen. Keep physical/internal/wall clocks and original files separate. Validate true source bitmap and 118 actual rendered profile vertices on the same y coordinate, not a fabricated curve. Do not replay 20/28/36/44-period history.
- Target real applicable wavelength/width controls and resets, layers, actual split units, UI ruler against same measured native horizontal wall/screen geometry, genuine export of actual contours and plot, stock fullscreen/auto-generated Story distinction. Only the single-slit generated beat can be counted (no authored deck, no actual Canvas handle for single slit or 3D path).
- One new exact file-origin case with network disabled, Step, t>gate actual mean/native chart, Reset and zero HTTP. No deployment, no user desktop or synthetic footage. Any real output limitation is a recorded HOLD, not waived by a successful job.
