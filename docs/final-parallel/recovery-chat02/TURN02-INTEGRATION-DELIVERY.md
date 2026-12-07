# Chat02 integration handoff — partial strict delivery, 11/13 recovery rows

Candidate product SHA `c6e358fe1d767347481d9be05d95577a27f0428d`; comparison base `45094922fad6835d3fa49b5b915e5a121c963d5c`. Ledger commit `74468fe030de9667ffc861e305385b6c58b28530`. Independently strict: C01 5/5, S02 6/6. Historical 22/41 unchanged; own historical + new =33, six transferred to Chat01, two remain HOLD. Do not add transferred rows to Chat02's signatures. This is a partial integration candidate, not final 41/41 and not deployment.

## Exact changed product/test paths since recovery base
- `apps/singlefile-exporter/src/SingleFileApp.tsx`
- `apps/web/src/App.tsx`
- `apps/web/src/components/ExportStudioDrawer.tsx`
- `apps/web/src/components/RightControlPanel.tsx`
- `apps/web/src/components/SimulationStage.tsx`
- `apps/web/src/index.css`
- `apps/web/src/stage/ThreeStage.tsx`
- `packages/export-studio/src/pngRenderer.ts`
- `simulations/em-bounded-magnetic-field/eventCallouts.ts`
- `simulations/em-bounded-magnetic-field/plugin.ts`
- `simulations/stse-em-devices-suite/p06-controls.test.ts`
- `simulations/stse-em-devices-suite/plugin.ts`

Adopt selectively or reconcile at the above source, not blind merging branch or copying fixture registry diff. Shared web changes are C01/S02-scoped presentation, exact parameter slider/grid, native export metadata, actual camera/morph ownership, readout/axis clearance and themed controls. Native export 600 DPI density metadata, only applicable paths; verify combined integration impact, especially shared host/style/render/export controls and other owner's edits. C01 latest HUD placement is rendering only; S02 device engine unchanged. No registry/catalog modifications committed; isolated runner fixture removes excluded mixed model only during run. Do not integrate fixture-only registry diff, workflows by default, or archived red artifacts as code.

Evidence: qualification.tsv, TURN02-C01-SIGNOFF.md, TURN02-SENSOR-SIGNOFF.md, TURN02-S02-PARTICLE-SIGNOFF.md, new-cluster-turn-02-receipt.json, REGRESSIONS.md, earlier receipts. New five public runs all completed, 12 jobs green, 507 PNG and 2 HTML report members verified with archive SHA/CRC. No full-product integration runtime or real device certification asserted.

## Remaining genuine boundary
S03 `ev-pure-em-regen-brake` and `ev-blended-regen-mech`: HOLD_ISOLATION, no read/execution of excluded mixed model source. A civilian-only authorized and independently isolated actual product runtime (not merely a simulated replacement or a new oracle) must be provided/verified before any actual A–G sign-off; its allowlisted dependency closure, preset routing and build/test scope must exclude unauthorized content. Without that evidence, the existing mixed runtime cannot be treated as approved or certified. No fabricated PASS, no authorization expansion. Do not merge/deploy automatically.

Chat01 observed read-only HEAD 6344624b0a1f54f99cfa43086d27ac9a9fb26b9c. Integration owner decides reconciliation; current line does not write other branches, main or deployment.
