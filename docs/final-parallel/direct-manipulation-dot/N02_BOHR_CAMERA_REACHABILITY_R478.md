# N02 Bohr viewport-camera audit candidate (R478)

## Assignment and scope

- Repository: `riyuewuxing/PhysForge`
- Isolated branch: `cloud/v4-direct-dot-n02-bohr-camera-r478`
- Exact observed canonical parent / product baseline: `9ee8a30c2935d9b89403a8a9c4a58664a49c4837` (R478, 2026-12-08).
- Candidate HEAD before this receipt commit: `0eead62b709d2851aac5063f81909b1cd54555ce`; final branch HEAD is this receipt commit.
- Script: `scripts/audit-dot-direct-n02-bohr-camera.mjs`
- Final script blob: `a0fcdd39d3225b7ed75de74019bde5d114152888`.
- Exact source pins in the script cover the N02 plugin/presets/engine/scene geometry, Web stage, standalone host/exporter, viewport controller, and visual audit helper.
- No product, shared UI, parent branch, canonical progress ledger, workflow, or formal acceptance file was changed.

Only `modern-rutherford-bohr / bohr-balmer-ensemble-vs-single`, the safe static (n=6) teaching-spectrum preset, is in scope. The audit attempts trusted background mouse pan, wheel zoom anchored at the cursor, two-contact pinch, and double-click camera reset in both Web and `file://` standalone hosts. Every operation must preserve the exact Bohr rendered state/readback at (t=0). Hit-tested blank paths are required to clear the actual painted N02 handles and visible local controls. It does not change probe energy or any parameter, enter Rutherford/scattering behavior, inspect or run another preset, or use a real source/apparatus.

## Exact R478 gap found

The R478 source shows a model-specific standalone camera reachability gap:

1. The N02 `atomicSlice` is included by `initialApparatusDrag`; therefore the standalone model canvas participates in the direct-canvas path and publishes its measured `atomicDirectViewport` and visible `atomicHandles`.
2. The standalone `nativeCameraGestures` capability expression does **not** include `atomicSlice`.
3. Standalone blank-background pan/pinch, the canvas wheel listener, and double-click camera reset all depend on `nativeCameraGestures`. Thus code inspection predicts these camera actions are unavailable for the N02 file-origin canvas even though the canvas is rendered and N02 handle support exists.
4. The Web stage supplies its generic canvas pointer/camera path; the candidate still demands actual Web and standalone runtime observations and screenshot hashes rather than treating source inspection as proof.

5. The standalone ResizeObserver's `updateSize()` unconditionally calls `resolveSliceCamera(...)` and spreads the resulting authored default view into the viewport without testing `rollingManualView`. Thus a resize can reset a manually adjusted camera. The idle draw path has no N02-specific per-frame auto-fit branch, so under an unchanged viewport the concern is resize/reset rather than ordinary redraw.

These are source-level diagnoses on the exact R478 source pins, not claims that a browser run was made or that the user-visible behavior has been independently observed. The audit is deliberately fail-closed: any absent native gesture, camera readback, actual hit-tested canvas event, or invariant preservation remains HOLD. Resize persistence itself is noted but not separately runtime-tested in this candidate.

## Reused, not repeated N02 evidence

- R362 / `RECEIPT_R367_O01_M01_N02_SCOPED.md`, run `48141753912`, artifact `16204581996`: trusted probe-kind keyboard comparison at fixed 12.5 eV on both hosts.
- R386 / `N02_BOHR_MAIN_LAYER_GATE_R378.md` and `RECEIPT_R387_X01_WEB_AND_N02_BOHR_LAYER.md`, run `48154305153`, artifact `16211958272`: actual main-layer hide/restore on both hosts.
- R434 / `N02_BOHR_KEYBOARD_FOCUS_R425.md`, run `48177073004`, artifact `16226421068`: native local-editor keyboard focus/Escape recovery on both hosts.
- R47 / `RECEIPT_R47.md`, run `48024551338`, artifact `16149804475`: actual N02 probe-energy geometry and independent readback.
- These reused gates do not demonstrate N02 whole-model qualification or the missing standalone background-camera path.

## Candidate audit behavior

The script is a scoped, executable public-runner candidate only. It verifies the exact source HEAD and product pins; exports the one allowed standalone fixture from that same source; records artifact and screenshot SHA-256; loads exact Web and disconnected-file hosts; intercepts cross-origin/network access; requires visible, in-viewport canvas reachability; then independently records pan, anchored zoom, two distinct trusted touch pointer IDs with real pointer capture, and camera reset. It requires full N02 rendered-readback identity and (t=0) at every camera stage. A reset is credited only after a real preceding camera gesture changed the camera; it is not credited from a double-click on an unchanged default view.

The workflow does not run automatically from this candidate and no artifact is asserted to exist. Root must review the exact candidate pins and arrange an authorized public-runner execution if useful. If the standalone camera owner repairs the narrowly observed product gap in a later shared-host change, do **not** weaken source checks; re-pin and review the exact unrelated host diff before rerunning this audit against the corrected source.

## Checks and status

- **PASS**: isolated source readback and exact R478 model/host pins recorded in the candidate script.
- **PASS**: syntax-only check of the exact GitHub-read-back script blob `a0fcdd39d3225b7ed75de74019bde5d114152888` using Node v24.22.3 and `node --input-type=module --check`.
- **NOT_RUN**: exporter execution, public Web browser, offline `file://` browser, camera interactions, screenshots/artifact inspection, Actions, and device/touchscreen hardware.
- **HOLD**: this is a candidate gap package, not N02 whole-model acceptance. No matrix row or formal progress number was promoted.
