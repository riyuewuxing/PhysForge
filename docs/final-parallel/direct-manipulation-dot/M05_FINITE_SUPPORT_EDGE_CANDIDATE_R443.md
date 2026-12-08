# M05 finite-support endpoint browser audit candidate (from R443)

**Status: audit candidate only. Runtime, screenshot evidence and archive NOT_RUN. No M05 whole-model signoff or ledger update.**

## Reused evidence; not repeated
- R142 receipt `RECEIPT_R142_M01_B4_O01_M11.md`: R137 public run `48050148103`, artifact `16163625405`, hash-verified Web + disconnected-file evidence for three ordinary M05 stocks, including four-phase stock/edited behavior, friction/energy/momentum accounting and the initial-velocity vector inputs.
- Existing paired inclined stock: Web `48013466210`, file `48022645930`.
- R396 receipt `RECEIPT_R396_M01_M02_X01_M05.md`: run `48168021704`, artifact `16221641313`, verified actual native plank↔conveyor selector, mode-local fields and one UI step per mode.

The current four authored rows all have paired scoped evidence, but the full M05 direct acceptance remains OPEN. These receipts do not exercise finite support: authored stocks omit `carrierLengthM`, so it resolves to the model's infinite-support default of 0. The physics specification's H22 defines a finite conveyor endpoint at fixed ±L/2, terminates contact while preserving incoming velocity, and deliberately does not simulate post-edge free fall. That model-specific endpoint behavior remains unverified in real Web/file runtime.

## New isolated scenario
This candidate selects the existing `conveyor-horizontal-startup` stock and uses only the actual visible native `carrierLengthM` range input to set a valid 3 m support length. It does not change the authored stock or add a preset/count. It then uses the actual play control to reach the fixed right endpoint and verifies the true painted runtime state against an independent classroom calculation:

- m=2 kg, μ=0.25, g=9.8 m/s², belt=4 m/s, θ=0, initial block speed=0.
- a=μg=2.45 m/s²; finite edge x=L/2=1.5 m.
- t_edge=√(L/a)=1.1065666703 s; incoming block speed=2.7110883423 m/s, still below belt speed.
- relative slip=4t_edge−1.5=2.9262666814 m; friction heat=14.3387067388 J; motor work=21.6887067388 J; block ΔK=7.35 J; independent ΔK+Q−W=0.
- Require the model's terminal flag at the exact fixed edge, valid actual continuous rendered samples, no further physical/readout change after a real post-terminal single-step, and actual reset to t=0 while retaining the explicitly selected 3 m length.

It records actual input/key events, canvas pixel fingerprints, readouts, all screenshots and full source pins. It builds nothing, dispatches no Actions and requires exact matching offline HTML for the separate offline run. It explicitly does **not** claim a draggable endpoint handle; the current candidate exercises the existing native length parameter, not a new direct endpoint control.

## Provenance and run commands
Assigned base: R443 `0e98d1e3f74656e2537d246459bc0fdf31b088b1`. Branch/commit and all M05, physics, Web-panel/host and file-export source pins are checked by the script. The two runner invocations are separate to preserve distinct source/build provenance:

```sh
PF_M05_SOURCE_SHA=<exact-checkout-sha> PF_M05_PRODUCT_SHA=<product-source-sha> \
  node scripts/audit-dot-direct-m05-finite-edge.mjs web

PF_M05_SOURCE_SHA=<exact-checkout-sha> PF_M05_PRODUCT_SHA=<product-source-sha> \
PF_M05_FINITE_HTML=/absolute/path/to/mech-block-conveyor.html \
  node scripts/audit-dot-direct-m05-finite-edge.mjs offline
```

Artifacts are written to `artifacts/dot-direct-m05-finite-edge/<host>/`: JSON report plus screenshot sequence. Browser/runtime, exact build-to-source binding, Web/file artifact hashes, and all captured evidence remain **NOT_RUN** until parent executes and independently reviews the results. This is one incremental event gate only; M05 remains OPEN (4/4 paired authored rows do not equal whole-model acceptance).

Root R450 integration verifies historical R443 pins separately and updates only current expected host SHA for SimulationStage `5c394eba7c545072546f1e785e127a362c3ceee6` (M01 prediction event guard) and RightControlPanel `6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730` (B2 RC-role state correctness). Changes are independently scoped to those models; M05 controls/engine/event code unchanged. Public rerunner preserves separate outputs; actual result pending.
