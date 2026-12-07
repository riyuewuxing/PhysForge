# Integration regressions / strict reds

- R1: baseline-integrated 1024×768 right formula gate 78/256 PASS, 178 FAIL, 34 models; 492 horizontal and 12 vertical row violations, 154px content width, no runtime/network errors. Existing card and fit hook identical to old Chat02. Actual screenshot confirms clipped tails. No threshold change; preserve reference geometry and readable min, investigate semantic layout. Evidence: turn01-alias-formula-receipt.json, run 47804028054.
- R2: fixture-only formula probe run 47805343069 failed at web typecheck, TS2345 capture index under noUncheckedIndexedAccess, not a product failure. Explicit undefined guard fixes type narrowing; rerun only this probe. No change to product or assertions. No PASS claimed before new result.

- R2 result: run 47805525115 typecheck and fixture application passed, strict formula gate failed on 5/46; 41/46 formerly red keys now pass only in prototype. Preserve failure cases and do not adopt experimental formatting unchecked. See exact queue and receipt.

- Turn 2 R3: run 47807502773 all four fixture jobs failed before build, duplicate `anchor` declaration in augmented report patch. Rename audit-specific anchor, add node --check before apply; no product failure or browser result. Re-run only v2 gate.

- R4 v2 47807760429: 252/256, 4 actual red keys; 2545 rendered rows, 174px content, no font below existing min, all original source strings exact. Fixed rod aligned row break inside ordinary parentheses left illegal TeX; 2 exact prose strings overflow. Preserve all red evidence. v3 addresses exact text boundaries and outer alignment rows, no math token substitution.

- Turn2 R5: actual product run 47809342006 shared-tests job 146595415799 failed on preexecution scope assertion for presentationCamera.test.ts (direct excluded-model reference). No Vitest execution in this job. Retain explicit NOT_RUN_SCOPE for that file and run other seven separately; do not alter old test or registry scope.

- Turn 2 R4 closed in actual product a2c54269: v3 fixture 256/256, actual product 256/256 at 1024x768 and 1024x571; original formulas unchanged, normalized token comparison exact within defined layout-only normalization. Do not conflate this with full gold visual parity. R5 scope guard preserved, seven safe tests passed; excluded camera test NOT_RUN_SCOPE.

- Turn 3 R6: first run 47814046372 artifact 16056993906 had current source but stale product metadata and 9 old captures, not required 10 with disclosure checks. Workflow checked new script syntax but invoked old capture; intended P0 job also invoked old capture. No product failure or P0/interaction PASS claimed. Correct both exact run commands, rerun only two browser jobs; preserve 24/233 passing tests and independent E2E outcomes. Require explicit report source/product/expected evidence keys before receipt.

- Turn 3 R6 closed by corrected run 47814382341; exact report metadata and actual P0 invocation verified. R7 run 47815411286 gold failed because closed native details child buttons retain layout boxes; actual screenshot showed collapsed menu and target geometry. No product change/threshold reduction: closed-state + checkVisibility + actual pointer hit testing; run 47816167776 passed, closed 0 hits/open 4 hits, all original clicks retained. Keep failed report artifact 16056983386 and passing 16058315785. Same product 231/1670 tests, packs and scenes passed in run 47816785829.
