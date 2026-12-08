# T02 isolated camera-gap review (R337)

## Baseline and scope

- Review baseline: `5f9ad6184f68789951592f34b7e42d2af64b3690` (canonical R337), model `thermo-cycles-kinetic-md` only.
- Candidate branch: `cloud/v4-direct-dot-t02-camera-r337`.
- This is one model-local camera/physics-invariance gap audit. It does not change the model, shared Web or SingleFile host, CSS/UI, Actions, formal ledgers, or another model's evidence.

## Reused evidence (not repeated)

- The current model inventory shows 7/7 T02 stock rows have scoped Web and file-origin representative evidence, while full direct acceptance remains `OPEN`.
- R111 run [48042204011](https://github.com/riyuewuxing/PhysForge/actions/runs/48042204011), artifact 16158233170, established the five other safe stock rows in both hosts; its accepted work covers native physical/direct inputs, independent thermal results, and stock reset. The ideal Carnot baseline runs 48019482518 and 48020091359 remain reused; R93 run 48037274320 covers the crossed-reservoir recovery/reset.
- R148 run [48052641134](https://github.com/riyuewuxing/PhysForge/actions/runs/48052641134), artifact 16164496108, verified all 14 compact/large standalone view rows. The compact Web inspector/stage overlap remains an explicit UI-owned HOLD and is not modified here.
- R171 run [48061535529](https://github.com/riyuewuxing/PhysForge/actions/runs/48061535529), artifact 16167378545, closed the two formerly pending immersive Web raw-canvas layer-restore rows; the earlier five stable Web rows and fourteen offline rows remain reused. This is layer evidence, not camera-gesture evidence.
- The R337 T02 view runner checks presentation, viewport/readout geometry, layers and POE, but does not exercise T02-specific native blank-canvas pan, cursor-anchored wheel, two-contact pinch, or camera-only reset. C01's generic/model-specific camera proof is not substituted for this T02 scope.

This is a **missing model-specific verification**, not evidence of a camera product defect or a whole-model failure.

## Candidate audit

Added `scripts/audit-dot-direct-t02-native-camera.mjs` (blob `54d24ac56c5bd2d879fe0f3c8fcb6a260cf1336b`). It reuses the exact safe `carnot-ideal-cycle` stock at t=0 on both the public Web canvas and disconnected `file://` canvas, at 1440×900/DPR1. It does not edit parameters, advance time, re-run physical input cases, or change layer/presentation state.

The script requires the exact R337 ancestry and pins the T02 model, renderer, shared canvas hosts and SDK blobs. Per host it records hash-indexed screenshots and the real rendered state while it checks:
1. a trusted blank-canvas mouse pan with measured offset/visible T_H target translation;
2. a trusted wheel zoom that preserves the world coordinate under the actual cursor;
3. two trusted touch pointers on blank canvas, with the camera scale following the actual contact-separation ratio;
4. a trusted double-click returning scale and offsets to their actual starting values.

For every gesture it requires exact T02 rendered parameters, cycle outputs and t=0 to remain unchanged. It also verifies the ideal Carnot efficiency and net-work oracle, true canvas hit targets, touch pointer IDs, actual layer state, and separate Web/file connectivity. A HOLD or selector/source mismatch is not waived.

## Verification status

- `node --input-type=module --check` on the candidate script: **PASS**.
- Actual Web/file browser run: **NOT_RUN** by this worker.
- Public build, standalone export, screenshots/runtime evidence, camera gate: **PENDING**.
- Product files and official qualification counts: **UNCHANGED**.
- This candidate is not a camera PASS, full T02 closure, or A–G acceptance. Root must run the exact pinned audit against the public build and matching standalone export, inspect the raw report/screenshots, and record the run/artifact hashes before considering this subgate closed.

Invocation after the exact public build and matching file export exist:

```sh
node scripts/audit-dot-direct-t02-native-camera.mjs \
  --offline-html=/absolute/path/to/thermo-cycles-kinetic-md.html \
  --web-origin=http://127.0.0.1:4173
```
