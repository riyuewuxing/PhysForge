# O01 wedge geometry owner-layer audit (R491 candidate)

Status at authoring: **candidate only; runtime NOT_RUN; no whole-model promotion**.

## Why this is a distinct gate

At canonical R491 `82b44b3f92484de2a68c4dfb41447af12ebb3dc3`, the O01 per-preset ledger records 11/11 paired rows as `PASS_DIRECT_SCOPE_CANDIDATE`; this does not itself close formal A–G or whole-model acceptance. The existing evidence covers the relevant halves, but not their cross-product:

- R377/R380 verifies actual apparatus hide/reveal, local-control hit suppression and exact painted restoration for the **grating scalar group** (`grating-rational-missing`), not a canvas geometry handle.
- R418 verifies actual `air-wedge-flat-fringes` geometry drag and pointercancel/lostcapture on Web and file://, with the apparatus layer visible; it does not hide/restore that handle's required layer.

Source at R491 declares the wedge's actual `wedge-angle` point handle with `requiredLayer:'apparatus'`. Shared hit testing filters required layers, and both Web Stage and standalone host derive active targets from the visible-layer set. The unpaired requirement is therefore actual layer ownership of this **existing geometry input**, not another stock, physics replay, camera gesture, scalar edit, or UI redesign.

## Isolated candidate

- Branch: `cloud/v4-direct-dot-o01-geometry-owner-layer-r491`
- Product/source baseline: exact public canonical R491 `82b44b3f92484de2a68c4dfb41447af12ebb3dc3`
- Audit script: [scripts/audit-dot-direct-o01-geometry-owner-layer.mjs](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-dot-o01-geometry-owner-layer-r491/scripts/audit-dot-direct-o01-geometry-owner-layer.mjs)
- Script commit: `480d0e9e593dcd2cc2e2f321cf9fb1cec84355c1`
- Scope: exact classroom `air-wedge-flat-fringes` at t=0, both actual Web and disconnected file://. Confirms trusted layer-checkbox changes; actual handle hit cursor present → absent → restored at the same mapped point; active fringe/intensity layers survive; optical params/readbacks and camera remain unchanged; hiding changes canvas pixels, restoring recovers the original canvas pixels exactly. Every gate is source-pinned and the script preserves per-host screenshots and a hash-indexed report.

No model source, shared UI, ledger, or workflow was edited. No Actions/build/browser was launched by this worker. Runtime evidence and artifact verification remain **NOT_RUN** and must be performed by the root's public runner; hardware and formal A–G acceptance remain outside this scoped audit.

## Candidate verification

- GitHub read-back of the exact script blob `92288f0b32e2b7b3276bb31c2fee1e3331e5c29f`: ESM syntax **PASS** with `node --input-type=module --check`.
- Eight exact-R491 source guards (stock exists; wedge handle requires apparatus; shared/Web/file handle filtering uses active layers; Web and standalone checkbox/canvas contracts; separate fringes/intensity layers): **8/8 PASS** in a read-only source comparison.
- Final isolated candidate branch head after receipt update: `6e02709bbfeb7d148e276feaf3627454dc7ab148` (verify branch tip before dispatch). This is a candidate commit only, not a product release.
- Browser, offline HTML, screenshots, and runtime report: **NOT_RUN** by this worker.
