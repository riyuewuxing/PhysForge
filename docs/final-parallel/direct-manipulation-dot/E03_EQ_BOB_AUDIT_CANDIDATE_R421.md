# E03 equivalent-gravity bob geometry audit candidate (R421)

**State: isolated audit candidate only; Web and disconnected `file://` browser execution is NOT_RUN.** No E03 product source, shared host/UI, ledger, workflow, or formal qualification state is changed.

## Scope selection and existing-evidence reconciliation

- Repository: `riyuewuxing/PhysForge`.
- Isolated branch: `cloud/v4-direct-dot-e03-eq-bob-r421`.
- Exact base R421: `77dd370f739cb2f41497eb6b538ec12b8217cc12`.
- Mission: `docs/final-parallel/direct-manipulation-dot/MISSION.md` (`162f76ed669f730ba518f4a67b97b14fbf967c5a)); current HANDOFF (`c75f974353d7b2e4eb34aeb38dc6682fa9433ca0)); parallel protocol (`28e52c552fee4776e5c916e07c7d6000b98e40ea)); E03 source survey (`167a50d76f50c4cecb8e90c14446b5dcd0fc3010)).
- R421 ledger blob: `508b929ea0c83a5cbacf2604dd912487026c5c04`.
- E03 row `equivalent-gravity-tilted` is Web/file `NOT_RUN`; the adjacent `equivalent-rod-compression` already has scoped passes in runs `48021466903` and `48022372778`.
- The actual screen/Lissajous stock `oscilloscope-lissajous-2to1` already has scoped Web/file passes in those same runs. This candidate therefore does **not** select or replay a CRT, screen-deflection, apparatus, or voltage preset. It chooses the neighboring safe pure-math bob-geometry control that R421 still marks NOT_RUN.
- The existing model handle is `eq-bob`, a t=0 point/segment on the real pendulum bob, with a required visible `mainStage` layer. Its inverse maps radial distance to `pendulumLengthL` (0.5–2.0 m, 0.1 m grid) and polar angle to `initialAngleDeg` (−180–180°, 5° grid). Single-file host `acSlice` exposes this initial-apparatus handle only through its initial-phase gate.
- Source pins at R421: E03 plugin `2dcf4439ee7c7f976bdb4154aad414e3d77bf999`; engine `5265987e9a0f1d51e138502e885f01e991d407d0`; presets `b1fe169f3fc8e9373c69798a60bc2773f11f9f86`; Web host `9b0a6ba349bfae3189a00fd85a12ae50b31bb763`; standalone host `a57f7e5b3e1762ed8d66df25ca39276a01783fa3`.

## Candidate run

Harness: `scripts/audit-dot-direct-e03-eq-bob.mjs`. It selects only `equivalent-gravity-tilted`, whose stock starts with `L=1.2 m`, θ₀=−10°, and abstract classroom field accelerations `(9.8, 0) m/s²). In each real Web and standalone-file host, it projects the exact bob coordinate using the measured `acView`, verifies the actual canvas hit, and uses trusted browser mouse/pointer input to drag the bob to the same radius at −5°. It records the capture lifecycle, screenshots, and their SHA-256 hashes.

Independent checks derive `L=hypot(eqX,eqY)` and θ=`atan2(eqX,-eqY)`; expected endpoint after snapping is `x=1.2 sin(-5°)=-0.104586...` m and `y=-1.2 cos(-5°)=-1.195433...` m. It independently checks angular acceleration, signed rod constraint force, and one-kilogram classroom energy against the source equations; the applied field values must remain unchanged. The two hosts are compared only for this one edited t=0 state. No high-voltage, CRT, radiation, real equipment, or hardware case is present.

Run after the approved public Web build:
```sh
node --check scripts/audit-dot-direct-e03-eq-bob.mjs
node scripts/audit-dot-direct-e03-eq-bob.mjs both
```
Use `web` / `offline` to run one host independently. The script exports the exact standalone fixture from this checkout and uses the existing `visual-audit.mjs` browser helpers. It does not dispatch Actions.

## Work done and honest status

- Read MISSION, HANDOFF, shared protocol, 42-model source survey, R421 E03 ledger, E03 engine/plugin/presets, direct pointer handling in both hosts, integration receipt indexes, and the R421 regression record.
- Node syntax check of the exact candidate script: **PASS** (`node --input-type=module --check`, stdin).
- Candidate files are isolated; no product/UI/formal-ledger or workflow edits.
- Web build, Web pointer execution, disconnected `file://` execution, screenshot capture, actual geometry/energy readback, public runner/Actions, and hardware: **NOT_RUN**. The candidate must be run against the exact public artifact and its evidence independently verified before any acceptance status changes.
