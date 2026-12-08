# B4 incline object-local scalar — isolated candidate R450

## Status and ownership

This is an **audit candidate, not an acceptance result**. It adds only a browser audit script and this receipt on isolated branch `cloud/v4-direct-dot-b4-incline-scalar-r450`, based on exact R450 `b0b166cd004daa59a3c44b380681be8d0747f4c7`. It does not change product code, shared UI, workflows, canonical progress files, or formal qualification.

- Audit script commit: `11f54fe9b7c172a8a21690be563283907000e993`
- Audit script blob: `4d096b02353c225e6fd18f563792f6eae2008993`
- Static check: `node --input-type=module --check` on the exact GitHub-readback script passed (exit 0).
- Actual Web/file browser run, public workflow, screenshots, and artifacts: **NOT_RUN** by this isolated worker. Root must integrate/run the candidate before any runtime claim.

## Reconciled gap (R450)

The R450 preset ledger has six B4 stocks: elastic and inelastic collisions, ideal spring oscillator, and Atwood already have scoped Web/file evidence; `incline-slide-impact` and `newtons-cradle-chain` remain NOT_RUN. The model remains OPEN. I selected only the benign incline-slide stock and did not dispatch or exercise the cradle.

The existing B4 collision/Atwood/spring results are retained, not replayed. The older `V4_B4_INCLINE_LUNA_A_RECEIPT.md` contains real incline visual/animation, physics and camera evidence plus the former canvas mass-ratio/inspector interactions. That older receipt does **not** supply a current direct-scalar receipt for the source-declared `incline-apparatus` group; the R450 direct preset row is still NOT_RUN. The older mass-ratio handle and camera are deliberately excluded from this candidate.

## Candidate gate

Run from the audited product checkout with its already-built public Web distribution:

```sh
node scripts/audit-dot-direct-b4-incline-scalar-r450.mjs both
```

The script refuses the run if any audited product dependency differs from its exact R450 Git blob. It uses the real Web host and the official standalone exporter to open a disconnected `file://` fixture; it does not build the Web app or invoke Actions.

On each host it checks only the actual stock `incline-slide-impact` at `t=0`:

1. Stock source values (`inclineDeg=30°`, `g=9.8 m/s²`, `μ=0.05`, target mass ratio 1.5, `e=0.9`).
2. The visible `斜面参数` local group is a native button with a real nonzero box; its measured center hit resolves to that exact button. The input is inside the source-declared `incline-apparatus` group.
3. All three live group values are actual native number inputs with their source-schema min/max/step:
   - incline angle 15…45°, step 5°;
   - gravity 0…15 m/s², step 0.2;
   - friction coefficient 0…0.6, step 0.05.
4. An unsubmitted off-step 17° draft is natively invalid and does not change the model. It then applies 30→35°, 9.8→10, and 0.05→0.1 through the actual Apply controls; other model parameters remain fixed.
5. After each input the real renderer remains at initial (t=0), with no engine-unavailable state. An independent construction-geometry oracle checks slider (x,y) and ramp-aligned angle; an independent energy sum checks gravitational potential energy using the two dynamic bodies and the engine's (-1.2,m) reference. Velocity, momentum and initial kinetic energy remain zero. Web/file values are compared if both actual runs pass.
6. Trusted browser pointer/click/input events, page errors, failed requests and external HTTP requests are recorded. Screenshots are hashed into the runner's `artifacts/dot-direct-b4-incline-scalar-r450/` output.

## Exact R450 source contract

The source files were read at the pinned base and are protected by blob checks in the harness:

| File | R450 Git blob |
|---|---|
| `simulations/mech-free-sandbox/plugin.ts` | `45c1d8134c1b5e2e28d4e6c48237266fc3552807` |
| `simulations/mech-free-sandbox/engine.ts` | `3cc2ea8708f7de962913bb5e4b024c220b8d212e` |
| `apps/web/src/components/SimulationStage.tsx` | `5c394eba7c545072546f1e785e127a362c3ceee6` |
| `apps/web/src/components/DirectScalarControls.tsx` | `ecaa74fd710cc2bfd2ca9d33a8425302ed532eb8` |
| `apps/singlefile-exporter/src/SingleFileApp.tsx` | `aa86241dcc7a2c46fa2d3a5ee7c6dfc217e6bb81` |

The plugin declares `incline-apparatus` for `incline-slide`, with `keys: ['inclineDeg','gravity','friction']` and `requiredLayer: 'bodies'`. The stock's angle-driven slider geometry follows the plugin's fixed ramp anchor, tangent coordinate (-1.15,m), and (0.28,m) normal offset. The engine reports the slider's (x,y), angle, velocities, total horizontal momentum and gravitational energy; the independent oracle is recorded in the harness, not inferred from screenshots.

## Explicit limits

Even if the future scoped browser script passes, it will be only a scoped B4 object-local scalar/initial-state receipt. It does **not** close the incline preset's full A–G/direct requirements, the other open cradle preset, B4 as a whole, all viewport sizes, camera/gesture, run-time acceleration/collision dynamics, physical-device/touch behavior, or the formal strict ledger. No such completion is claimed here.


Root R459 integration: host pins now Stage `8f6f0c4ab4693862befe564236cf733295c02d83`, standalone `61c3b962cc10f0b5bacf73eb25a4c34b05448349`. The scope additions since R450 are limited to M01/B2 prediction, an E05 native radius/scroll lock, and B2 RC data. Mechanic plugin and renderer contracts remain unchanged. No product edits in this integration, no repeat of prior camera or incline trajectory evidence.
