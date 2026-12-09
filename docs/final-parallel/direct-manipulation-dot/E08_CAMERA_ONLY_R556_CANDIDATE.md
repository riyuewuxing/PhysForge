# E08 camera-only isolated candidate (R556)

## Assignment and exact scope
- Model: `em-transformer-grid` (safe ideal classroom transformer only).
- Stock: `multi-tap-dual-secondary` (reuse its existing accepted authored physical/input evidence).
- Camera-only operations: native blank-background mouse pan, cursor-anchored wheel, two trusted browser touch contacts/pinch, trusted canvas double-click reset.
- Required invariant: actual `transformerRendered` remains byte-for-byte JSON-equivalent at t=0 and all real parameter inputs/selects remain unchanged.
- No topology/physics/input replay, no responsive or owner geometry work, no shared component, product, workflow, ledger, or Action change. No hardware touchscreen claim.

## Reused evidence (not rerun)
- R548 run 48198484765 / artifact 16234163891 paired all seven E08 physical/native-input rows. This package does not replay them.
- R554/R556 model-local responsive/compact object-owner work is outside the camera scope. R556 changed E08 plugin object-local compact positioning only; this candidate pins that exact plugin version and does not edit it.

## Exact source pins
Base: `dd251ba7acd06227903e009ccd403a1d1b29da99` (R556).
- `simulations/em-transformer-grid/plugin.ts`: `e41c568f86a8cbc322ca953cca3a1ca9bd955297`
- `simulations/em-transformer-grid/engine.ts`: `bbc7a082c64e241e9f6af63e47b51323abbf34ff`
- `simulations/em-transformer-grid/presets.ts`: `757c491ad6af99a9d036cd39951ed88ebc363ba8`
- `apps/web/src/components/SimulationStage.tsx`: `43f77395234a3bdb571c3477398b4ff2d3c4c285`
- `apps/web/src/store/useClassroomStore.ts`: `4fd6cc3af64a23ca680c89a3ae60fd7134877d4b`
- `apps/singlefile-exporter/src/SingleFileApp.tsx`: `17ba8478d8d4fa1bd1b91c08e1475a0bc3332cbf`
- `apps/singlefile-exporter/export.mjs`: `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`

## Source-based adapter finding
The pinned Web stage provides generic pointer camera handling, includes E08 in its transformer-stage pinch/update path, has stage-box cursor-wheel handling, and dispatches `onResetView` on canvas double-click. The pinned store's `triggerResetView` changes only the view-reset nonce.

The pinned standalone adapter currently excludes `transformerSlice` from both `nativeCameraGestures` and `directCanvasSlice`; its wheel listener is not installed when `nativeCameraGestures` is false, pointer-down camera handling returns when `directCanvasSlice` is false, and the double-click handler returns when `nativeCameraAllowed` is false. That is a concrete reason to expect a file-origin camera HOLD, not a reason to weaken the requirement or patch shared hosts here.

## Candidate and actual status
- New candidate script: `scripts/audit-dot-direct-e08-camera-only-r556.mjs`.
- The script pins all seven files above, exports the real disconnected-file fixture from the authored preset, opens a built Web dist plus that `file://` fixture offline, records trusted event/capture traces, and hashes screenshots and report. It checks only camera operations and unchanged state/input controls.
- Checked here: Node ESM syntax only (passed via `node --input-type=module --check`).
- Browser runtime, Web dist execution, actual file-origin execution, screenshots, artifact hashes, and end-to-end results: **NOT_RUN by this candidate worker**. Root must run it on the exact public R556 checkout and preserve artifacts.
- No model-level whole acceptance or camera pass is claimed. If actual standalone gestures are blocked as the source implies, keep that host `HOLD`; do not modify this lane's shared/product files.

R560 integration adds only the missing disconnected application camera lane for the safe authored multi-tap transformer mode. Reused normal native gestures and reset, POE suppression intact; readouts, other models, E08 grid mode and rendered topology unchanged. Standalone product exact Git blob `8579995a8c62e0c83dc79f1bcb8169b7d84141d3`. Both genuine browser-origin gestures and cross-fixture raw size checks now run. B4 accepted two closest caps are rechecked after this shared component update. No change to layout style dimensions or pending E08 presentation classification.
