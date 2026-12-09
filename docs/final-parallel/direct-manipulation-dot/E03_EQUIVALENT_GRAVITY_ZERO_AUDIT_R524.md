# E03 equivalent-gravity-zero native audit candidate

**State: isolated audit candidate only; Web and disconnected `file://` execution is NOT_RUN. No E03 product, shared UI, formal ledger, or workflow files were changed on this branch.**

## Scope and current ledger

- Repository: `riyuewuxing/PhysForge`; isolated branch: `cloud/v4-direct-dot-e03-zero-static-r524`.
- Exact branch base at creation: R524 `93e311dc631276d7460ae642dafea01745a3c282`.
- Mission: `docs/final-parallel/direct-manipulation-dot/MISSION.md`, blob `162f76ed669f730ba518f4a67b97b14fbf967c5a`; HANDOFF blob `cd8000e2c6698fbb1be6869537a2b46cd00e5ac4`; protocol blob `28e52c552fee4776e5c916e07c7d6000b98e40ea`.
- Exact direct-lane stock inventory: `PRESET_DIRECT_PROGRESS.tsv`, blob `2830cb691dcb4f8cb563e7a986ee63e8be6d8614`. The row `em-ac-field-oscilloscope / equivalent-gravity-zero` is OPEN with Web=NOT_RUN and file=NOT_RUN at this source. In `MODEL_DIRECT_PROGRESS.tsv`, E03 has 9 stock rows, 3 scoped Web rows, 3 scoped file rows, and remains OPEN for full direct acceptance. The historical R520 snapshot is not a formal V4 ledger.
- Reused only as evidence context, not as this preset’s proof: tilted equivalent gravity has scoped Web/file passes (run 48178089031); rod compression and the separate screen stock have old scoped passes in 48021466903/48022372778. The R421 eq-bob audit covers the tilted stock only; it is not reused as a zero-resultant test.

## Physical contract and one minimal native input

Sources at R524:
- E03 plugin `simulations/em-ac-field-oscilloscope/plugin.ts`: `2dcf4439ee7c7f976bdb4154aad414e3d77bf999`
- E03 engine: `5265987e9a0f1d51e138502e885f01e991d407d0`
- E03 presets: `b1fe169f3fc8e9373c69798a60bc2773f11f9f86`
- classroom gravity: `packages/physics-core/src/units/index.ts` `09ec52faa39161c005d74ece6d6f991b726c88fe`

The authored `equivalent-gravity-zero` stock is `eqFieldAccelX=0`, `eqFieldAccelY=9.8 m/s²`, `L=1.2 m`, `θ=35°`. E03 defines `g_eff=(a_x,a_y−9.8)`; therefore the resultant is exactly zero, the rigid rod remains at rest, and its orientation is arbitrary. The engine correctly omits `eqLowestAngleDeg` at zero magnitude. The generic `periodT` field is not used as an equivalent-gravity pendulum period; this candidate makes no period claim.

The sole proposed edit is the actual origin-based `eq-field` vector endpoint from world `(0,0.98)` to `(0,0.97)`, corresponding to the schema-valid `eqFieldAccelY:9.8→9.7 m/s²` one-step change. This is a classroom qE/m vector edit, not an output drag. It is allowed only for equivalent-gravity at `t===0` and requires `mainStage`.

Independent post-edit oracle at the same initial `θ=35°`, `L=1.2 m`, `ω=0`: `g_eff=(0,−0.1) m/s²`; a unique low-point angle becomes `0°`; `θ̈=(−0.1 sin35°)/1.2`; signed inward rod reaction is `0.1 cos35° N`; and total energy is `−1.2·0.1 cos35° J`. No time advance is claimed or required.

## Stateful explanatory-copy regression

The exact visible explanatory locators are Web `[data-testid="ac-readouts"]` and disconnected-file `[data-testid="sf-ac-readouts"]`; the conditional low-point value locators are `ac-eqLowestAngleDeg` and `sf-ac-eqLowestAngleDeg`.

At R524, both hosts carried a hard-coded zero-only note for the entire equivalent-gravity mode, so after the valid 9.7 edit the text remained false despite the now-defined 0° low point. This is a real visual/readout defect, not a physics-engine failure. Root reports that canonical R530 `556e284a89c73625a03b71dcd11ed7d7d79d5101` changed only the two model-scoped note branches, preserving layout:
- Web RightControlPanel new blob `c5e93d85ab46b2ac8a8898e209e775639122d23e`
- SingleFileApp new blob `b43cf71fe6dc4d9c624666b791a3cab1f9fadd8c`

The candidate gate explicitly requires the zero branch text at 9.8 and `合场加速度方向对应等效最低点。` after 9.7, and rejects the stale zero branch after the edit. Its source pin allowlist contains only the exact R524 and R530 blobs for these two host files. On R524 it reports HOLD; on R530 it can pass only after a genuine dual-host run confirms the corrected text and physical/readout/formula checks.

## Candidate files and verification

- Script: `scripts/audit-dot-direct-e03-equivalent-zero.mjs`, blob `174daeb041db316a56774b4722898bcac716af48`.
- This receipt is a second new file; no existing source is replaced.
- Script covers only this preset in real Web and offline-file hosts at 1440×900: exact source pins, zero-resultant missing-value semantics, actual canvas hit at the vector, trusted native mouse capture/move/up/lost-capture, right-panel parameter synchronization, independent force/energy/angle calculations, substituted formula and readout updates, no-clock-advance guard, host parity, runtime errors, outbound requests, and screenshot hashes.
- Exact module syntax check: `node --input-type=module --check` via stdin — **PASS**.
- Web build, standalone export, actual native gesture, browser screenshots, root/subpath acceptance, public runner/Actions, physical touch device, and hardware — **NOT_RUN**. The script itself does not dispatch Actions. No results are inferred from the source-only check.

R534 is the exact current canonical diagnostic run with the R530 note fix. No unrelated E03 modes exercised or strict ledger credit asserted.
