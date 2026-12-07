# Turn 2 — shared premerge rehearsal delivery (not final integration)

- Current independent product: 4e5af89293433bb09b217f6762013b06ec4f8bad, P04 6/6 strict; new strict 0.
- 18 approved old01 paths actually merged only in disposable public runner. 255/255 discovered tests, 2 package typechecks, web build. Runtime 72 offline rows, 102 layer restore checks, 24 risk Story captures, 3 native compatibility tests. Full root+subpath E2E each PASS; 12 true 2D/3D round trips in total. Seven ZIP SHA/CRC and identical 18 merged-file hashes verified.
- Current evidence coverage 245/258; formal 176/258 unchanged. Recovery02 743c0f669d6b1d0973722b07b90e079745999872: 0/13 strict, 13 HOLD; final integration absent. Final L2/L3 NOT_RUN; physical device/GPU/BYOK NOT_RUN; two civilian conditional until safe isolation established. One excluded item remains OUT_OF_SCOPE.
- Use turn02-premerge.mjs and its exact manifest as a reviewed merge rehearsal, not as permission to overwrite other source. Recompute actual final diff/guards after recovery02 delivery.
- Full evidence receipts: turn02-premerge-receipt.json, turn02-runtime-receipt.json, turn02-full-route-e2e-receipt.json. Recovery steps in HANDOFF.md, actual final gate constraints in turn01-final-gate-plan.json.
