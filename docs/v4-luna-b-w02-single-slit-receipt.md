
# W02 fdtd-single-slit-diffraction: isolated native/disk and finite screen angle proof

**Status: physical angle, exact native Web/file positive gates and two measured visual holds; no strict promotion.** The only product change for this branch `a72ec77786ca7f93536a1ba9a929f75bb51919db` from canonical `074f5e366935d201121320458217490ef97591d7` is the stock description from misleading “球面波 / 几何直线传播极限” to actual 2D side-spreading arc fronts and finite-screen comparison, plus its model specification and focused test. No preset numbers, source/solver/stencil, other preset, Stage, shared SDK or ledger change.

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


## First exact Web and network-blocked file results

Both jobs in [47419837619](https://github.com/riyuewuxing/PhysForge/actions/runs/47419837619) were actually green at proof head `52c24bc56e6972547c42c3d2834f46f3d438c321` over product `a72ec77786ca7f93536a1ba9a929f75bb51919db`; scoped Web TypeScript and the 1 dedicated new test passed. Native visual issues are independently ruled below, not erased by green jobs.

- [Web dist 15884973807](https://github.com/riyuewuxing/PhysForge/actions/runs/47419837619/artifacts/15884973807) 20,613,523 B, ZIP SHA `371b71c33ad63899f680e69794eb40574e95cf2179b611f9d1835ea2ee0b7163`. Built output inventory 647 files SHA `698d57de33b322fc16331ec2880bdecb062b06e52d086fdfae8593fe1c449540`, index `c30a90680c104242b2a7413a3eabbae40c0db664261e7c71c3426a005821790c`.
- [Actual Web archive 15884904213](https://github.com/riyuewuxing/PhysForge/actions/runs/47419837619/artifacts/15884904213) 9,880,231 B CRC 19/19, SHA `0470d89abfbd5e235e358ce8341096417518601a3d50a6749a3420d6026a3a8c`, report `ff92417cfb6502971423711745af219addf6401f2375da736486d0ae658dc80c`, all original image/video/SVG file hashes independently verified. Chromium `159.0.8154.6`, zero recorded errors or external requests.
- **Continuous field:** genuine `stock-single-slit-genuine-browser.webm`, SHA `4ced5d8b4fd7275a1f28620aa479f4457769f3b709c2fc67637d35b9579af84c`, decoded independently 465 VP9 original frames, 1280×720, 18.60 s wrapper, PTS 0–18.56 gap≤0.04 s; 11.7242 measured wall-s span between genuine 1× UI Play/Pause. The 643 physical render records end at 11.6625 s/2,799 solver ticks with 510 actual mean samples; max physical gap .0500 s and max wall paint gap .0508 s. First measured |u(center)|≥10⁻³ at actual 7.5125 s, reported as a threshold crossing, not exact causality; sample window begins only after the observed gate 9.5392146 s, first seen nonzero count 2 at 9.5458333. Real field screenshots before aperture/curving after slit/pre-mean/real measured screen; final mean 0.03640378 u² (DOM 0.03640), peak 0.03720395. No 20/28/36/44 replay or claim of steady state for 11.6625 s.
- **Measured, not asserted standard distance:** true Canvas at 49.66960 px/m, genuine ruler handle drag endpoints (394.6470,510.6817)/(667.8298,510.6817) page equal y; native `L=5.500 m (Δx=5.50, Δy=0.00)` recorded. Native source bitmap checksum restoration and actual profile 118 vertices: waveField OFF omits only real source raster; profile OFF omits curve; ON restores the exact shape/bitmap and unchanged physical read. Scope measured A=mean u² and B=instantaneous u with separate axes after the original pair shared the u unit (maximum amplitude / instantaneous center displacement default), held physical clock unchanged. Width actual 8→9 → .45 m and λ12→13 → .65 m reset accumulation without fake image data; one paused 1/60 s Step (4 internal ticks) and exact physical Reset. Actual regular fullscreen held/returned stock physical snapshot; generated actual single-slit second beat paused with exact physical return. These are not manual camera/3D or authored Story claims; ordinary generated entry passes through another uncounted choice, so “custom” selector value after a real edit is not exact UI-name preservation.
- **True local worksheet:** 723,480 B actual browser SVG SHA `80399de463862b1754bb5fd4e84a492db52c5cf867ebfd15d5acdb9b271645a2`, t=11.6625 s, 6,532 line elements with actual contours and uniquely 118 real measured profile points, actual native preview rechecked. No pseudo-color bitmap in vector print.
- [Actual standalone 15886401434](https://github.com/riyuewuxing/PhysForge/actions/runs/47419837619/artifacts/15886401434): 1,686,494 B CRC 7/7 ZIP SHA `af4ff647f04e93a0e85831bd0eb307e4a877a6b8459fae957496e8c39aa69848`, report `4622fb990cd84b53b10af85fd57531b2fa67d093c3a1eabb9c9f9391f183a2f6`, exact file 2,158,816 B SHA `5b719dcc703230606511f3bba84f0d04cbaa47d94c9427c064454f72af761aa6`. Real `file:` with browser network disabled, zero outbound requests/errors; selected stock on initial render, native Step 1/60 s =4 ticks, true 2× UI playback paused t=10.4458333 with 218 actual samples/0.9083333 s, native displayed 0.03595 u² and actual 118 physical screen vertices, same 5.500m derived via painted wall to screen. Native cold-state reset exact. All three actual 1280×720 originals viewed. No no-system-font claim.

### Real native holds distinct from passed runtime guards

1. **Single-slit grid/timing caption intersects real opaque tank/wall.** Native standalone `11-file-origin-stock-initial.png` and `12-file-origin-measured-screen.png` (actual crop screen [310,124,580,181]) visibly cross the top vertical wall. Online 1280×720 initial Canvas-local ink x301.952824–546.069523, y86.171049–98.171049, vs actual tank and wall starting y81.709251; direct fullscreen t11.6625 ink x284.167213–535.282447/y152.314221–164.314221 vs wall start y150.105727 and native left/right wall x315.642070–324.182819. Do not confuse with previously repaired color legend. Model hypothesis: the all-label resolver's generic 22 CSS px boxes move the 11px metadata strip down across the already-painted physical wall. The model-local next patch is constrained to the single-slit grid metadata glyph position and native proof at held t0, not solver/playback, new panes or template-wide changes.
2. **Generated Story separate shared framing hold:** actual `14-actual-generated-single-slit-beat.png` (1280×720) shows a real large right formula card superimposed on the profile outline and upper screen-side scale. It is not an authored deck or same regular fullscreen mode. Did not modify shared Stage. Keep this visible layout hold even if Story navigation and after-state are good; a grid-only caption fix will not cure it.

- Story 2/6 is `fdtd-single-slit-diffraction`; raw original SHA `ddf29e02910baa54d5b5209f73ceaccdae4990c1c12e5f7bf3029737c473dcfb`. Original PNG raster read (not unrecorded DOM metrics): Canvas shell long x0..1279 and y0..568; physical tank x383..948/y72..495, actual cyan receiver x887, drawn right profile outline x969..1086/y72..495. Formula outer edge about x936..1255/y24..397 (measured raster border); it covers the right profile's upper ~325 px, not the cyan receiver itself. Actual ordinary fullscreen original SHA `a74ab1983ed9385285802d7b7c73169d422610234e052d5be579a3967761e9a8` has its right formula at x936+ as well; measured safe right 919, native screen x633.0732, actual geometry predicts profile x715.919–833.781 with 102px clear to formula. `SimulationStage.tsx:1626–1642` gives W02 safe-fit gated by no Story, despite computed formula exclusion; shared owner received these measurements. The locally pending patch does not change Story/host.

### Exact original source inventory for initial candidate

| Online original or derived proof file | SHA-256 |
|---|---|
| `01-live-initial.png` | `714919504158c0d3c084327164774235492a8e3801fd03010109526d48dcfc3b` |
| `02-live-before-aperture.png` | `24e13abe9528e8313103f91be38c0f877641eaf4183f09f3f7572c9eb17622f1` |
| `03-live-after-aperture.png` | `c1fb83fdb9016c8cf24532edcc95d11b7906bb3cdb6a0d606bd798cdab6074f1` |
| `04-live-pre-mean.png` | `ceae0c3e4825ab5c37890c6b321090305c14733a03c62fb975a1c16709d93c52` |
| `05-live-measured-screen.png` | `fb4a8bf21bf44d784fe282d007527a7b2eda4b46a0476f39d72f2883c3afc96b` |
| `06-layer-field-off.png` | `797c6c9bc162e871ac8c811629a2f37b093ac3567e693c7a3d6d17e1cca86649` |
| `06-layer-profile-off.png` | `a895558f3abf807f784b67b2b48d16bc8b445e037b144cd599236888bad74852` |
| `07-real-ruler-wall-to-screen.png` | `5710a82996f9dbe88b5dd23a9e1bfa6351b744f71358e16da820de8cf38c44e0` |
| `08-direct-fullscreen-live-pause.png` | `a74ab1983ed9385285802d7b7c73169d422610234e052d5be579a3967761e9a8` |
| `09-true-worksheet-preview.png` | `4f3f2dd82ab27dff21b667030cf710cc27cdb6d80aea437e7c9dcd1ef9ccf61c` |
| `10-real-split-scope-u-and-usquared.png` | `4607da83a66615c8fcf4acefd0e54a58b64b5b248288db48c3729b065127de1d` |
| `14-actual-generated-single-slit-beat.png` | `ddf29e02910baa54d5b5209f73ceaccdae4990c1c12e5f7bf3029737c473dcfb` |
| `native-live-state-trace.json` | `a9b66425511e7e7eb518f9f74b706f5347c62ed44644f6b3319a39801f52dd14` |
| `stock-single-slit-genuine-browser.webm` | `4ced5d8b4fd7275a1f28620aa479f4457769f3b709c2fc67637d35b9579af84c` |
| `stock-single-slit-measured-worksheet.svg` | `80399de463862b1754bb5fd4e84a492db52c5cf867ebfd15d5acdb9b271645a2` |

| Offline original | SHA-256 |
|---|---|
| `11-file-origin-stock-initial.png` | `1f3cc9be71a8cbfe5e0f3d1f02efbf8079310b71d7af49510718391a4b999f8f` |
| `12-file-origin-measured-screen.png` | `45fc4c6b6aa22781f745b7f2ce118d7aeb1cd8ca77f29c4e52e4a1a020279896` |
| `13-file-real-reset.png` | `748a2c304fcc6efa3c58b0dfa7f4d65715a7688df4d54dd676d99f22fc12dcc5` |
