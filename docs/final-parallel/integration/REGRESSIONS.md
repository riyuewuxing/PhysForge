# Integration regressions / strict reds

- R1: baseline-integrated 1024×768 right formula gate 78/256 PASS, 178 FAIL, 34 models; 492 horizontal and 12 vertical row violations, 154px content width, no runtime/network errors. Existing card and fit hook identical to old Chat02. Actual screenshot confirms clipped tails. No threshold change; preserve reference geometry and readable min, investigate semantic layout. Evidence: turn01-alias-formula-receipt.json, run 47804028054.
- R2: fixture-only formula probe run 47805343069 failed at web typecheck, TS2345 capture index under noUncheckedIndexedAccess, not a product failure. Explicit undefined guard fixes type narrowing; rerun only this probe. No change to product or assertions. No PASS claimed before new result.

- R2 result: run 47805525115 typecheck and fixture application passed, strict formula gate failed on 5/46; 41/46 formerly red keys now pass only in prototype. Preserve failure cases and do not adopt experimental formatting unchecked. See exact queue and receipt.

- Turn 2 R3: run 47807502773 all four fixture jobs failed before build, duplicate `anchor` declaration in augmented report patch. Rename audit-specific anchor, add node --check before apply; no product failure or browser result. Re-run only v2 gate.
