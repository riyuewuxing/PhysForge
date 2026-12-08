# X02 direct-manipulation review: Web POE wheel and remaining guards

Scope: source inspection and existing actual public-run evidence, no product changes, no formal V4 ledger update. X02 is still OPEN pending the applicable complete acceptance reconciliation.

## Actual Web observation

- R310 public run https://github.com/riyuewuxing/PhysForge/actions/runs/48117579048, exact checkout 50441ecee16d305c6c1119730a30366568f945d8, artifact 16192019766, archive SHA-256 739a81d536eaad63b6cf381586d9b4f250d1f550ed3c5ca8c1f98eded3ee8875. Archive and all six screenshot hashes were independently matched.
- At 1440×900, using the actual POE toggle and real DOM overlay, a trusted wheel event reached the overlay. Camera zoom changed by 1.12× and the rendered caliper/micrometer pixel coordinates and scales changed, while the actual specimen values/readout fields remained unchanged. The auditor classified the combined masked-camera invariant as HOLD. A true source-control shield test did pass, as did separately tested Web and file pointercancel and lostpointercapture. Do not repeat those passed portions.
- Read-only cause candidate: the pinned Web `apps/web/src/components/SimulationStage.tsx` blob f1f7df16aabd1a8d5e8d9f0312f275704ad9a815 at lines 4213–4247 registers a native wheel listener on the stage box and does not test `latestRef.current.poeMasked`; the visible POE overlay at lines 5142–5162 is inside that box, so events can bubble. This is an observation and likely event path, not a claim the physical model changed or that a particular UI fix is approved.
- Shared host belongs to the other UI line. No source file has been changed here. UI owner should decide whether current specification requires camera lock under POE and, if so, implement and independently re-run only the Web masked wheel gate, preserving existing zoom, fullscreen, and model physics interactions.

## File-origin scope

- R314 public run https://github.com/riyuewuxing/PhysForge/actions/runs/48124903303 reports standalone POE source and precision-handle/camera gates PASS_SCOPED; it did not rerun the R310 cancellation. Artifact 16197765895 ZIP digest reported by GitHub ed28070d19873c3b577629168dd873f9135bc7e6f17c77eb025fbe00ed43dc04. At handoff, executor transport was disconnected during an independent ZIP-read attempt. Treat the two claims as runner-reported pending independent artifact hash/readback; do not infer Web POE outcome or physical-device acceptance.

## Model-local remaining scope

The earlier matrix R296 is superseded by later valid evidence: R297 covers alternate topology E/r and bulb E/Rp; R300 covers N=10; R310 covers actual Web/file pointer cancellation. Do not retest them merely because the earlier matrix marked them open.

- Half-bias E/Rg and bulb source/rheostat scalar group still need a real main-layer hide/no-op (and restore where required) on both hosts or a contract-authorized, traceable equivalent; existing R233 evidence covers meter groups, not these groups. Bulb slider hidden-main proof R258 and precision handles R263 do not by themselves prove scalar-group coupling.
- Reconcile applicable current specialty gates and mode-specific state/visibility checks against the exact current source and user-approved acceptance contract before promoting X02; distinguish strict model acceptance from official V4 and real hardware. No new row/ledger was signed here.
