# E04 Luna-B receipt — single-rod-capacitor (directed evidence only)

Date: 2026-12-04 UTC  
Branch: `cloud/v4-dot-luna-b`  
Construction base: `adb1ad57f5a423e85fc38feef480fe4bb23b4250`  
Evidence head: `3ea46442ecb579a0262b42d69b08e36597198d95`  
Scope: `simulations/em-induction-double-rod` / preset `single-rod-capacitor` only. This receipt is not the canonical ledger and does not claim E04 or whole-model strict sign-off.

## 1. Source/build lineage and ownership

The branch existed as the isolated `cloud/v4-dot-luna-b` branch and was checked at the evidence head before receipt. Compare from the exact construction base reports 10 commits ahead, 0 behind. The only paths changed from that base at the evidence head were:

- `.github/workflows/v4-dot-luna-b-e04.yml`
- `scripts/requalification-e04-analytic-browser.mjs`
- `scripts/requalification-e04-visual-closure.mjs`

No production module, shared module, product preset, canonical ledger, main, or release path was changed. The current E04 production blobs for `PHYSICS_SPEC.md` and `engine.ts` match the exact construction base: `f0bcbb6be51c2dde9f038c0cffaaf0980ebf38be` and `b2996c6de0c09d216932c87e8a1ba4fbd12cc2d9`. Historical screenshot/runtime evidence was not reused: its product/dependency closure differs. Only the unchanged physical definitions were used as the analytic reference.

Run `47383100020` completed **2/2 jobs successfully** at this head: exact build and `browser (single-rod-capacitor)`. The exact candidate report records:

- `distSha256`: `8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb`
- `indexSha256`: `4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd`
- Browser: Chromium `158.0.8127.88`; runner-only CJK font integrity step passed; browser errors and external requests: empty.
- Scoped E04 tests: 5 test files / 26 tests passed; exact Pages-base build transformed 5,420 modules.

Artifacts (GitHub retention expiry: 2026-12-18 UTC):

| Artifact | ID | Bytes | GitHub SHA-256 | Readback |
|---|---:|---:|---|---|
| Exact-build bundle | 15865405616 | 20,596,354 | `0df6197f16343fb4b159cb42bcde03b21de9179dbae911b8304102bbcdb47f3b` | Retained |
| Browser evidence ZIP | 15863569539 | 25,702,018 | `695fed22c88d320431a4d5c94ce24ee72f069faab00168b9b93f48e3fafd2fef` | Downloaded; local byte count and SHA-256 matched GitHub; `unzip -t` passed; 53 files |

## 2. Single-preset evidence

The tested initial parameters were (m=1), (C=0.25), (R=1), (B=2), (L=1), (v_0=4), one rod. The independent analytic comparison uses (lambda=8\,s^{-1}), (v(t)=2+2e^{-8t}\,m/s), (I(t)=8e^{-8t}\,A), (q(t)=1-e^{-8t}\,C). Limit energies are (K=2\,J), capacitor (=2\,J), Joule heat (=4\,J).

- **A — preset/browser scope:** actual single-capacitor preset selection and state were checked in Chromium, with initial, intermediate, and late rendered states. This is one preset only, not the six-preset E04 matrix.
- **B — directed layout coverage:** 20 genuine screenshots, covering 1024×576, 1280×720, 1920×1080, 2560×1440, and 3840×2160; each at studio/fullscreen × chalkboard/projector. Canvas metrics and labels were collected from rendered frames. At 3840×2160 fullscreen, measured key labels were 20–23 CSS px. Fullscreen title/formula and document-viewport bounds checks passed. In this report `fullscreenOverflow: true` means document scroll dimensions do **not** exceed the viewport. The checks are directed geometry/label proxies, not whole-model visual sign-off.
- **C — analytic dynamics/energy:** 122 actual rendered-state samples over 2.045833 s; max inter-render gap 29.17 ms, mean 16.91 ms; position monotonic and speed/current nonincreasing. Maximum absolute errors: velocity (7.78\times10^{-9}), current (3.12\times10^{-8}). At 2.045833 s rendered energy was (K=2), capacitor (=2), Joule (=4\,J); independent expected values were 2.000000312, 1.999999688, 3.999999999999976 J.
- **D — continuity:** the artifact retains the live per-render physical trace plus four actual keyframe originals (initial, near 0.125 s, near 0.25 s, near 2 s). This is a state/render trace, not a continuous WebM. `wallClockVideo: NOT_CAPTURED`; a focused clip remains separately queued if needed and must not replace/repeat the already-passing analytic, responsive, or layer assertions.
- **E — visual review:** I opened the original keyframe images and original-resolution representative views at 1280×720 fullscreen projector, 3840×2160 fullscreen chalkboard, and 1024×576 fullscreen projector. In those opened images, rod/capacitor/rails/field, force/current/velocity labels, plot, controls, and fullscreen title were legible and unclipped. The archive contains the remaining matrix originals and contact sheet, but this was not a frame-by-frame manual review of all 20 matrix images; no full visual PASS is claimed.
- **F — interaction:** actual parameter sliders (B=2.2\,T), (C=0.3\,F), (R=1.2\,\Omega) changed displayed and rendered state and matched recalculated values/energy; one Step advanced exactly (1/60\,s), then paused; reset returned to initial state. 1×/2× playback speed advanced in a measured ratio of exactly 2.0 and returned/reset correctly. Four layer toggles changed visible canvas backing-buffer pixels while preserving physical state/camera, and exact view reset after wheel zoom and mouse pan passed. The responsive workflow entered and exited fullscreen through the UI. **Not exercised for this preset:** ground→rod-1 reference-frame switching (the model exposes `rod1`), 3D-view switching, and independent oscilloscope channel selection. The E04 StoryDeck is double-rod-only, so that story path is not applicable to this single-rod capacitor preset.
- **G — physics repair:** no product-physics defect was found and no product physics was changed. The local analytic probe is evidence for this one case, not a fresh engine-wide or six-preset qualification.

## 3. Pixel-vs-screenshot evidence: exact meaning

The layer test captures an in-memory copy of the Canvas backing store using `getImageData(0,0,width,height)` before each toggle, then independently compares every RGBA channel after hiding and restoring the layer. In run `47383100020`, hide changed 46,378 / 42,701 / 7,650 / 5,843 pixels respectively within the visible safe region for the four layers; restore returned **0 changed backing-buffer pixels over the full canvas** for all four. The report also records identical physical state and camera serialization before/hidden/restored.

The archived files named `*-canvas-1280x720.png` come from Playwright `canvas.screenshot()` locator captures. They are **not** raw backing-buffer dumps: the locator screenshots include composited DOM overlays positioned over the canvas. The actual RGBA restoration assertion is the in-page `getImageData` comparison, not a comparison of those PNGs. Root's independent PIL review of the latest saved locator PNGs found visible/restored screenshot differences of 134,111 / 11,139 / 11,140 / 11,140 pixels; the differing bounds were at (x\ge948), under the right-side overlay. Those screenshot diffs are retained and not described as PNG-encoding nondeterminism or as raw-canvas pixel differences.

## 4. Failed and diagnostic harness history retained

All failures below are harness/setup failures, not identified product failures; raw GitHub Actions logs and artifacts remain linked by run/artifact IDs. Their exact error excerpts are retained here.

| Run / head | Raw failure excerpt / classification | Artifact(s) and disposition |
|---|---|---|
| `47375747344` / `755ffa98fb2f8c368673ba83894666a89f2f3ea0` | `TypeError: Input does not meet YAML 1.2 "Core Schema" specification: cache` from `pnpm/action-setup@v4` with `cache: pnpm`; browser never ran. | Build artifact 15859864325, 20,596,355 B, SHA-256 `a00878681e34fd6d4496f13945adbdab60ea9354aea9751458ebfcfdf36cd270`; no browser artifact. Fixed at `45f65cc` by setting cache false. |
| `47378226465` / `bd907f2be6f5740c16b8fd37f26fd0654fc37cc6` | `TypeError: energyExpected is not a function` at `scripts/requalification-e04-analytic-browser.mjs:144:18`, called by `runParameterizedProbe`. | Browser artifact 15863221704, 1,052 B, SHA-256 `ffd4b2692688905a4d751601084bd3b3deadab61a73b46eaeba29d4d687d8424`; diagnostic failure receipt. |
| `47378433976` / `4f7aefb156af034e1e2270c502c0329f7d4d32c3` | Same raw `TypeError: energyExpected is not a function` at line 144:18. | Browser artifact 15861473621, 1,050 B, SHA-256 `933b114d6d47d78ea1ed421f1b80313643edc8aefe647f195dbb3a179607fc12`; helper naming fixed at `5003517`. |
| `47380057170` / `248a724a626763f77fe25131833fe197518dde6c` | `AssertionError [ERR_ASSERTION]` on `assert.ok(keyFrames[1].physicalTimeS>=0.125&&keyFrames[1].physicalTimeS<0.16)`; actual first eligible rendered capture was beyond the narrow upper bound. | Browser artifact 15862543273, 2,019,949 B, SHA-256 `b9b1257a57d59ae9a1eea551a508e19d41d2c5f9d8ee4eb8b2a0f38c5560888c`; capture changed to event-driven first rendered frame at/after target in `a2022b8`. |
| `47380670860` / `a2022b85de7e64faca25544bbedfa6677f216dbf` | `AssertionError [ERR_ASSERTION]: restoring layer must restore original canvas pixels: 金属导轨与匀强磁场`; expected locator PNG hash `f6e8aa170618fd12c3595558f3fe0ec0e51d8b61423e1e35c82d7e117695492f`, actual `51b79c2c56990afff2288972e01fc83a8cd76c540507a67bed90c3ae0692092c`. | Browser artifact 15863309881, 2,498,898 B, SHA-256 `6e0467b7a6cb538d3c4bf80d93dea256b99a375853154d695bea988d0ca14879`. Subsequent diagnosis established the compared locator PNG is composited with DOM overlays; this does not establish a backing-buffer pixel defect. The test now compares backing-buffer RGBA via `getImageData`. |
| `47381548577` / `ae9592db721e753809ef4b384a07a5cfa93dadd5` | Diagnostic-only layer/state/camera probe; not a final closure run. | Browser artifact 15863433393, 20,238,828 B, SHA-256 `a6af4d6ab258bfa58fd1cb2197a065b95851942c84195dbc497b7374801eab59`; used to retain original before/off/restored views and state/camera evidence. |
| `47382404778` / `5a383ebf5c2a078b596c0eecd19a088cb9ee0b37` | Passed diagnostic direct-`getImageData` layer comparison and full run, but superseded by the latest tightened full-canvas assertion at 3ea4644. | Browser artifact 15862369857, 25,705,215 B, SHA-256 `aacc86a2b9fbf92043c7a06ec01e70324517d0965ed33425eddc54e12a927ba3`; readback/ZIP CRC passed in earlier diagnostic. |
| `47383100020` / `3ea46442ecb579a0262b42d69b08e36597198d95` | Latest exact source/build run passed both jobs; full-buffer restoration assertions are in the current harness. | Final evidence artifacts listed above; downloaded, size/hash matched, ZIP CRC passed. |

Commits in this scoped harness sequence: `45f65cc` (YAML action input), `5003517` (helper name collision), `248a724` (keyframes/layers/zoom/pan), `a2022b8` (event-driven keyframes), `ae9592d` (layer diagnostics), `5a383eb` (direct RGBA capture/compare), `3ea4644` (full-canvas RGBA restore assertion). No changes to production model files.

## 5. Closure boundary and next work

Status: **directed one-preset evidence PASS; strict sign-off NOT_SIGNED_OFF**.

Smallest remaining applicable items before any strict claim for this row: exercise the exposed rod-1 reference-frame control; inspect 3D mode if the UI's 3D path is available for this preset; independently toggle/inspect oscilloscope channels; decide whether the actual 122-frame state trace satisfies the continuity evidence requirement or capture a focused wall-clock clip against the already-built dist. Keep each of these separate from the directional analytic and static visual metrics. No native iPad/GPU/projector/hardware evidence is present. This row does not sign off the other five E04 presets, all themes/modes/combinations, or the model-wide A–G requirement.

Next safe E04 preset after saving this receipt: `single-rod-battery-drive`, with its own scoped analytic/browser evidence and receipt. Do not update the canonical ledger from this subtask.

## 6. Follow-up — focused wall-clock video (2026-12-04 UTC)

The original §2-D/§5 “NOT_CAPTURED” and queued-clip statements describe the state when this receipt was first written. The clip-only follow-up below supersedes that narrow status; it does not sign off this row or alter the analytic/layout evidence above.

- First attempt: run [47386746977](https://github.com/riyuewuxing/PhysForge/actions/runs/47386746977), head `d8eab5d8589eb10aed1dee5195c5c05326319f98). Exact product build `3ea46442ecb579a0262b42d69b08e36597198d95`, its artifact download/hash check, runner CJK font verification, and Chrome succeeded. It failed at `browser.newPage()` before browser playback because Playwright's video sidecar was absent. Retained raw log excerpt:

  `browserContext.newPage: Executable doesn't exist at /home/runner/.cache/ms-playwright/ffmpeg-1013/ffmpeg-linux`

  Playwright's log then requested `npx playwright install ffmpeg`. Failed diagnostic artifact 15869081985: 883 bytes, SHA-256 `546e38d77142727638811dc93045811c1cb1cf26f78d43618391c9712e4e6472`. This was a recorder dependency/setup failure, not a product assertion or video result.
- The scoped workflow was corrected to install Playwright's own encoder sidecar with `pnpm exec playwright install ffmpeg` (not system FFmpeg). Parent verified that the installed CLI's dry run selects `ffmpeg-1013`. No product files changed.
- Retry: run [47387986960](https://github.com/riyuewuxing/PhysForge/actions/runs/47387986960), branch head `2e12d32c43afb3966e96e6c4307c3b8a67ad0c40`. `capacitor-video-only` and `exact-build` both completed successfully. This was a focused live-recording job against the preserved exact product build; it did not rerun the already-passed responsive matrix or the capacitor analytic/A–B/C/F assertions.
- The video report confirms product source `3ea46442ecb579a0262b42d69b08e36597198d95`, dist hash `8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb`, index hash `4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd`, Chromium `158.0.8127.88`, and no browser errors or external requests.
- Successful clip artifact [15868897301](https://github.com/riyuewuxing/PhysForge/actions/runs/47387986960/artifacts/15868897301): 2,223,930 bytes, API SHA-256 `73fad7e5263bc737f44df93a7b4d8e110c9c5f19900d7f79cb1c14b90ed8e628`, expires 2026-12-18 UTC. Downloaded archive size/hash matched the API. It contains one unique WebM: `single-rod-capacitor-continuous-browser.webm`, 632,522 bytes, SHA-256 `575ffc80cf68560598894c755dacacc513c3a39b5db5db26205d3be44302f781`; ffprobe reads VP9, 1280×720, 97 frames at 25 fps (about 3.88 s), and the report identifies Playwright page-level `recordVideo`, not a screenshot sequence. The archive also contains `page@c84c38b8d0d6a74a6db6d570a758cc50.webm`, which is byte-identical to the named clip; count these as one recording, not two.
- The recorded playback trace has 126 real rendered states across 2.0791667 simulation seconds, maximum inter-render gap 20.833 ms. The raw JSON key is named `measuredPlaybackWallS` and stores `2173.9`; its samples are explicitly `wallMs`, and the video length is under 4 s, so the wall playback is about **2.1739 s**, not 2,173.9 seconds. Preserve that original key/value as a report-schema unit error; any future use of this script should correct the field to milliseconds or convert it to seconds. No valid clip or analytic evidence was rerun just for this reporting typo.
- Manual video sampling at 0.4–3.8 s showed the moving scene and controls; the 0.0-s frame is white/blank while the page is loading. The separate retained initial-state screenshot is the source for the pre-play scene. Thus this is genuine live-motion evidence with a short page-load prelude, not a clean video of the initial state through playback start; no frame-by-frame visual PASS is claimed.

Updated narrow closure status: the clip-only continuity evidence is now **CAPTURED and artifact-retained**. The single-rod capacitor row remains **strict NOT_SIGNED_OFF**. Its exposed ground→rod-1 reference-frame control, any genuinely available 3D path, and independent oscilloscope-channel selection are still not exercised here; no native iPad/GPU/projector/hardware evidence exists. Image screenshots, in-page backing-buffer RGBA restoration, the analytic witness, and wall-clock video remain distinct evidence types.


## 7. Focused missing-controls attempt R1 (2026-12-04 UTC)

- Exact test head `714f932c4a099707358f45c515ffd7d44b1cca37`, product source/build unchanged from §§1–3. Workflow [47393020604](https://github.com/riyuewuxing/PhysForge/actions/runs/47393020604) downloaded the previously retained exact dist and passed the setup/hash/font/Chrome steps. It failed at `scripts/requalification-e04-capacitor-controls.mjs:237:10` with the preserved raw assertion excerpt: `AssertionError [ERR_ASSERTION]: need repeated actual rod drawing samples during follow interval`.
- This was the first harness that reached the actual Tools-popover reference selector, captured ground/rod1 state and view, changed rod1 frame with unchanged physical state plus a nonzero in-page `getImageData` difference, then exercised both independent scope channel buttons while preserving separate units. The assertion stopped before the WebGL 3D check; this run does **not** establish rod-one-follow success or 3D evidence.
- The failed assertion combined “start/end instrumented tall-rectangle samples exist” and “at least eight running samples exist”; the job log does not print those individual counts. The original sensor wrapped `CanvasRenderingContext2D.roundRect` and filtered calls by the live simulation-canvas attribute. Thus the failure means the required visual witness was not collected by this instrumentation; it does not by itself show a product defect, and it does not pass follow.
- Exact workflow artifact [15869882901](https://github.com/riyuewuxing/PhysForge/actions/runs/47393020604/artifacts/15869882901): 2,533,959 bytes, SHA-256 `a8ce625dcb09a9a77a9620260783c49d8a961e7a8b13ef3e8d7b427274809bd6`, retained through 2026-12-18 UTC; six files were uploaded. Raw job log is retained on the linked run, with exact run/head/artifact provenance.
- Harness-only correction `78266179f1c7bb2e684b83d6f5554577da69e426` removes the `roundRect` geometry filter in favor of actual 2D Canvas backing-buffer RGBA conductor-color detection and requestAnimationFrame samples. It records pixel-detection diagnostics and defers the follow verdict until after the actual WebGL 3D/return-to-2D checks, so the retry artifact will retain those paths even if the rod-raster detector remains inconclusive. One corrected exact-candidate workflow run, `47394467342`, is pending. No production file, physics, previous A/B/C/D, original keyframes, video, or canonical ledger was changed.

Current row status remains **strict NOT_SIGNED_OFF** until a complete, reviewable F scope witness passes alongside earlier still-applicable controls; this failed diagnostic run is not promoted.


## 8. Focused missing-controls attempt R2 (2026-12-04 UTC)

- Workflow [47394467342](https://github.com/riyuewuxing/PhysForge/actions/runs/47394467342), exact test head `78266179f1c7bb2e684b83d6f5554577da69e426`, redownloaded the same exact capacitor dist artifact `15865405616` and passed digest, font, and Chrome setup.
- The actual rod-one pixel-follow section completed without an assertion abort, then the test opened E04's actual hybrid WebGL 3D mode and passed the live-container / WebGL-context / spatial-point / viewport-dimension checks. It then failed on a harness read: raw excerpt: `locator.getAttribute: Timeout 18000ms exceeded` while waiting for `getByTestId('simulation-canvas')`, at `scripts/requalification-e04-capacitor-controls.mjs:69:47` from line 314, the `assert.deepEqual(await read(), stateBefore3d, ...)` attempted while the UI is in 3D mode and the 2D simulation Canvas has been unmounted. This is an invalid hidden-locator/state read, not a product failure. It stopped before screenshot `07-3d-actual-hybrid-scene`, before the return-to-2D exact-state/camera check, and before the final pixel-follow verdict; therefore neither 3D nor rod-one-follow is promoted from this attempt.
- Failure artifact [15870488597](https://github.com/riyuewuxing/PhysForge/actions/runs/47394467342/artifacts/15870488597): 3,034,492 bytes, ZIP SHA-256 `f852e895e67bc302dfb87650a7eaa5eadb9a97ebde98528f28b864b1f1cb555d`, expires 2026-12-18 UTC. The exact raw job log remains under the linked run/job.
- The next harness correction will not read a 2D Canvas while in 3D: use live `ThreeStage` WebGL/spatial instrumentation and visible paused-state control there, then verify exact physics state and camera only after 2D returns. The actual Canvas pixel-follow sensor is retained unchanged pending its report values / final follow verdict. No production or previous A/B/C/D/video path has been altered.

Row status remains **strict NOT_SIGNED_OFF**. Screenshot evidence, exact in-memory RGBA, analytic samples, video, actual Canvas raster detection, and actual WebGL inspection are distinct measures and will not be collapsed.


## 9. Focused missing-controls attempt R3 (2026-12-04 UTC)

- Workflow [47395193652](https://github.com/riyuewuxing/PhysForge/actions/runs/47395193652), test head `9965c34fdfb5e2e8062ebaf9c985ae065f6de18e`, used the same exact product dist/build from run `47383100020`; build hash, runner font, and Chrome setup passed. It progressed through reference-frame selector, independent A/B scope selections with separate units, actual 2D→3D WebGL/spatial checks, visible paused topbar status, and return to 2D with exact physical-state and camera equality assertions.
- The actual in-memory 2D Canvas RGBA scan during rod-1 follow captured 16 requestAnimationFrame samples over `t=0.4958333333333328` to `0.995833333333331` s. Engine state changed from `x1=2.2369325540810423 m` to `x1=3.24157995836642 m` (displacement `1.004647404285378 m`). The color-run raster detector reported candidate rod center `512 CSS px` at start and `526 CSS px` at end, maximum observed drift `14 CSS px` against the test threshold `≤2 px`; all 16 samples met the detector's 60-pixel run threshold. Raw workflow assertion excerpt: `actual rod-one following-frame pixel witness must be complete and stable` (the detailed sample JSON is in the linked job log and retained archive).
- This is a measured Canvas raster-follow failure signal, but the color-mask candidate has not yet been independently correlated with a manually reviewed original-resolution crop or start/end `data-induction-view` camera values; therefore it is **unresolved**, not yet attributed to a product-camera defect and not yet accepted as a strict follow pass. Do not loosen the ≤2 px threshold or infer the object from a screenshot locator. Earlier screenshot/composited UI, pixel RGBA, analytic, video, and WebGL checks remain separate evidence classes.
- Artifact [15871004025](https://github.com/riyuewuxing/PhysForge/actions/runs/47395193652/artifacts/15871004025): 3,827,840 bytes, ZIP SHA-256 `852692eb8402ebe5f40cb76207a6008a9b900359eb28bc9b7721d773b7e37ade`, expires 2026-12-18 UTC. Exact raw log is retained in the linked run/job. No production physics or shared files changed.

Single-rod capacitor remains **strict NOT_SIGNED_OFF** pending independent visual/camera adjudication of this 14-pixel raster drift and any needed correction/recheck. If the actual `rod1` viewport is verified anchored and the raster candidate is proven to be another object, correct only the test detector using product-rendered geometry and raw Canvas pixels; if the rod truly drifts, fix the narrow camera behavior without changing the physics or prior accepted traces.


## 10. Independent correction to R3 rod-raster interpretation (2026-12-04 UTC)

- Preserve R3 exactly as a failed harness assertion: the report still records 16 broad-mask samples, candidate center 512→526 CSS px, 14 px range, and the original assertion. This is not overwritten, reclassified as a passing test, or removed from run 47395193652 / artifact 15871004025.
- Independent root inspection of the retained original-resolution screenshots from artifact 15871004025 identifies the physical conductor at page columns 519–530 (center 524.5 px) in both paused rod-1 frame 05 and follow frame 06. At the second horizontal support band (page y=357–396), the conductor has the same column support; its measured center changes only −0.3182 px. In the ground negative-control frame 04, the conductor is at columns 595–606 (center 600.5 px), a +76 px shift relative to rod-1. These are manually reviewed screenshot coordinates, not in-page RGBA readbacks.
- Therefore R3's 14 px was a false candidate from its broad 10%–90%-height, longest-color-run detector: moving force-arrow/text colors were included. It is not evidence that the physical rod drifted, and no product camera/physics defect is established. The screenshots are composited page images; none is relabeled as raw-canvas output or byte-equality evidence.
- One narrowly scoped follow-only retry is authorized, without rerunning scope, 3D, return-to-2D, A/B/C/D, responsive, keyframe, or video checks. The corrected in-page RGBA witness will inspect only the conductor band corresponding to page y=225–253 (canvas y=177–205 at the established 48 px canvas top), using G≥170, B≥175, G−R≥23, B−R≥26; require dense support in ≥27 of 28 rows, a single contiguous conductor cluster, and a weighted centroid across that cluster (not the strongest column). It will preserve the ground-frame negative control (expected +76 px) and record actual camera transform during RAF samples. Any failure and its raw artifacts remain explicit; no threshold is loosened.
- Row status remains **strict NOT_SIGNED_OFF** until that focused witness is complete and separately reviewed. Even a passing focused follow check closes only this missing control, not the entire E04 row.


## 11. Follow-only retry R4 stopped at its layout guard (2026-12-04 UTC)

- The single authorized follow-only retry was workflow run [47396918203](https://github.com/riyuewuxing/PhysForge/actions/runs/47396918203), head 4debcbdf83fd873e71311e45be85bcfc962d548e. It reused the exact previously-qualified product bundle from run 47383100020, with the same expected dist/index hashes. Dependency install, artifact downloads, font verification, and Chromium setup all passed.
- It stopped before opening Tools, switching observation frame, or calling the direct in-page RGBA conductor detector. Exact raw assertion from the job log: AssertionError [ERR_ASSERTION]: The focused detector must use the established canvas top of 48 CSS px: {"viewport":{"width":1280,"height":720},"devicePixelRatio":1,"canvas":{"left":49,"top":49,"width":1232,"height":672,"backingWidth":1232,"backingHeight":672}} (scripts/requalification-e04-capacitor-follow.mjs:96:10).
- This is a harness/layout-assumption mismatch discovered before any rod-follow interaction, not a product-camera finding and not evidence for or against actual follow. In this exact run the canvas top was 49 CSS px (not the assumed 48); no conductor RGBA measurements, controls, camera snapshots, or screenshots were collected. The report file preserving the measured layout and failure was uploaded.
- Raw log and artifact remain at the linked run. Artifact [15876305302](https://github.com/riyuewuxing/PhysForge/actions/runs/47396918203/artifacts/15876305302): 1,371 bytes, SHA-256 73d94739a6e5532f03db1866dffa1d5f02625561f479bdbb2e86652b56e11136, retained to 2026-12-18 UTC.
- No further retry was launched and no harness assumption was changed after this failure. The manual coordinate adjudication in §10 remains valid only for the retained prior screenshots; R4 neither reproduces nor rebuts it. Row status remains **strict NOT_SIGNED_OFF** pending explicit direction on whether/how to reconcile the one-pixel layout-origin difference for a future focused capture.
