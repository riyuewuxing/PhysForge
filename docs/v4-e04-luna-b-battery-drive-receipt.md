# E04 Luna-B receipt — single-rod-battery-drive

Date: 2026-12-04 UTC  
Branch: `cloud/v4-dot-luna-b`  
Construction base: `adb1ad57f5a423e85fc38feef480fe4bb23b4250`  
Battery evidence head: `2e12d32c43afb3966e96e6c4307c3b8a67ad0c40`  
Scope: `simulations/em-induction-double-rod` / preset `single-rod-battery-drive`. This receipt is not the canonical ledger and does not claim six-preset E04 or whole-model strict sign-off.

## Source and exact artifact lineage

At evidence head `2e12d32`, comparison to the exact construction base was 16 commits ahead / 0 behind; the changed paths were limited to the E04 workflow, E04 analytic/visual scripts, capacitor-specific E04 workflow/scripts/receipt, and this E04-only battery work. No production or shared module, preset implementation, ledger, main, or release path was modified. Compare `3ea46442ecb579a0262b42d69b08e36597198d95` → `2e12d32c43afb3966e96e6c4307c3b8a67ad0c40` shows only five E04 harness/docs/workflow additions; the production candidate remains `3ea46442ecb579a0262b42d69b08e36597198d95`.

Run [47387986960](https://github.com/riyuewuxing/PhysForge/actions/runs/47387986960) at `2e12d32` completed all three jobs successfully: `exact-build`, `battery-browser`, and the separate `capacitor-video-only` job. The E04 test step actually found and passed five files / 26 tests: `visualStyle.test.ts` 9, `engine.test.ts` 9, `capacitorWindow.test.ts` 3, `labelLayout.test.ts` 2, `viewport.test.ts` 3. Pages-base build transformed 5,420 modules and completed successfully.

Exact build facts:
- Product source for this battery run: `2e12d32c43afb3966e96e6c4307c3b8a67ad0c40`
- `distSha256`: `8aae035198d09b0d69e3ff2d69506328db2e5bb49ef431448fa98e869a4625eb`
- `indexSha256`: `4d0cd280f870135415b84003dde9375b6f7c798ca3c0710eb826dfbafaba13dd`
- Browser: Chrome/Chromium `158.0.8127.88`; runner CJK font checksum and installation passed; browser errors and external requests were empty.
- Exact-build artifact 15868569173: 20,596,355 bytes, SHA-256 `704ae85a9742782c4c484be4199cd1560bba77f2b5cafff9e40bdaf30854d92d`; downloaded and verified byte count, SHA and ZIP CRC (648 files; `testzip() = None`). Its embedded `t02-build-provenance.json` identifies the source and hashes above.
- Battery evidence artifact 15869497556: 25,374,604 bytes, SHA-256 `954fe3afab1492d73e0cf03f8328200246adf2cfdeb07152f00f59af1288d658`; downloaded and verified byte count, SHA and ZIP CRC (53 files; `testzip() = None`). Both artifacts expire 2026-12-18 UTC. The archive includes the original screenshots, four keyframes, interaction evidence and two reports.

## A–G evidence for this one preset

**A — preset and state.** The live UI selected `single-rod-battery-drive` and the rendered state identified a single rod with the expected starting values. This does not establish the other five E04 presets.

**B — views and layout.** The archive includes 20 real browser screenshots: 1024×576, 1280×720, 1920×1080, 2560×1440 and 3840×2160; studio/fullscreen × chalkboard/projector for each viewport. I opened the 1280×720 fullscreen-projector original, a crop from the original 3840×2160 fullscreen-chalkboard screenshot, and the original near-16-s keyframe. In those inspected images the rails, moving rod, field, force/current/velocity labels, plot and controls are visible; the sampled 4K crop showed no label overlap or clipping. This is a directed visual review of three selected originals, not manual review of all 20 matrix images or a full 4K hardware/projector review.

**C — independent dynamics and energy.** Initial parameters: (m=4.5\,\mathrm{kg}), (R=2\,\Omega), (B=1.5\,\mathrm T), (L=1\,\mathrm m), battery emf (E=6\,\mathrm V), (v_0=0). With (\lambda=B^2L^2/(mR)=0.25\,\mathrm{s}^{-1}), the independent solution is
(v(t)=4(1-e^{-0.25t})\,\mathrm{m/s}),
(I(t)=3e^{-0.25t}\,\mathrm A),
(K(t)=36(1-e^{-0.25t})^2\,\mathrm J),
(Q_J(t)=36(1-e^{-0.5t})\,\mathrm J), and
(W_{source}(t)=72(1-e^{-0.25t})\,\mathrm J).
The exact-build browser report contains 962 rendered-state samples over 16.0458333 s, maximum inter-render gap 50 ms, mean gap 16.697 ms. Maximum absolute analytic errors: (v=4.4853\times10^{-14}), (I=3.3307\times10^{-14}). At (t=16.0458333\,s), UI values (K=34.708\,J, Q_J=35.988\,J, W_{source}=70.696\,J); independent values were 34.7081012, 35.9881970, 70.6962982 J. Errors and external requests: none.

**D — temporal evidence.** The separate visual run records 964 actual rendered frames across the 16.0458333-s physical trajectory, plus genuine browser keyframes at (t=0), 0.5125 s, 4.0125 s, and 16.0125 s. The final measured state was (x_1=49.4730, v_1=3.92757\,\mathrm{m/s}, I=0.05432\,\mathrm A). This is a real state/render trace with paused keyframe images, not a continuous WebM; a wall-clock clip was not captured for this battery preset, and manual frame-by-frame review of the full trajectory was not done.

**E — visual record.** The archive retains the complete 20-image viewport/theme/mode set, keyframe originals, and a contact sheet. The three selected originals named above were manually opened; the full matrix was not. The screenshot files (including files named `*-canvas-1280x720.png`) are image captures and are not raw pixel-buffer exports. The restoration metric below comes from in-page RGBA reads.

**F — interactions.** Three actual controls were changed and checked against independently recalculated rendered values and energy: (B=1.7\,T), (R=2.4\,\Omega), and (E=7\,V). One `Step` advanced exactly (1/60\,s), left the simulation paused, then reset to the initial state. The measured 2×/1× playback advance ratio was 2.00585; returning to 1× and reset succeeded. Four layer controls were toggled; each changed visible pixels while preserving physical state and camera. The in-page `getImageData` full backing-buffer comparison recorded hide differences of 46,430 / 17,371 / 7,639 / 5,751 pixels and exactly 0 changed RGBA pixels after restoration for all four. Wheel zoom and mouse pan each changed only the view and reset exactly. The exposed ground→rod-1 reference-frame path, any available 3D path, and independent oscilloscope-channel selection were not exercised in this battery run; fullscreen exit/path and StoryDeck were not separately checked here.

**G — repair scope.** No product physics defect was identified by these one-preset probes, and no product physics or rendering code was changed. The independent formula probe is not an engine-wide or six-preset qualification.

## Related capacitor evidence and closure boundary

The neighboring single-rod-capacitor row has a separate receipt: [`v4-e04-luna-b-single-rod-capacitor-receipt.md`](v4-e04-luna-b-single-rod-capacitor-receipt.md). Its follow-up now records actual page-level video artifact 15868897301 and the earlier failed ffmpeg-sidecar harness, with exact report and readback details. That clip supplements only the capacitor row; it is not evidence for this battery preset. The wall-clock clip report's raw field/unit typo and duplicate-identical WebM entry are disclosed in that receipt.

**Status: directed exact-build analytic and visual sample PASS; this battery preset remains strict NOT_SIGNED_OFF.** Missing work includes review of the full continuous visual trajectory, applicable reference-frame/3D/scope-channel paths, complete visual review, and native iPad/GPU/projector evidence. No six-preset E04 sign-off or canonical-ledger update is made.
