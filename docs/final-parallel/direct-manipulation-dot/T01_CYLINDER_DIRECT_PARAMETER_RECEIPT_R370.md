# T01 safe-cylinder native initial-parameter audit — candidate receipt

**State:** candidate harness authored; browser evidence is **NOT_RUN by this package author** and no acceptance/pass is claimed. Parent/root must run on the actual Web build and a hash-pinned standalone export, then append the real source/build/artifact evidence.

## Provenance and ownership

- Isolated branch: cloud/v4-direct-dot-t01-cylinder-state-e1ca
- Exact product base checked immediately before branch creation: e1ca177bb297743dfaa9b135e1f698fe5369a169
- Task-owned files:
  - scripts/audit-dot-direct-t01-cylinder-state.mjs
  - this receipt only
- No model/plugin, engine, preset, shared UI, global styles, formal ledger, Actions workflow, or product source was changed.
- Scope is only the benign ideal classroom thermo-piston-gas-laws / cylinder-pin-detach stock in stop-pin-cylinder mode. It does not select or exercise another preset or mode. Mercury-tube and all other non-cylinder cases are excluded.
- Existing T01 camera evidence is reused, not replayed: R350 (file camera; verified ZIP/artifact 16201859394), R353 (file trusted two-contact gesture; artifact 16204401740), and R356 (Web pan/wheel/two-contact/reset; artifact 16204527247, product source cd48642395d5c886e4bab5cbaab80d503611376c). This harness performs no camera gestures.

## Executable scope

The script runs exactly one host per invocation (web or offline) and requires the exact tested source SHA in PF_T01_SOURCE_SHA. For offline, it also requires PF_T01_FILE_HTML pointing to the standalone export specifically made from the safe cylinder-pin-detach preset. The report captures the HTML hash/size, screenshots and SHA-256, trusted native input-event trace, browser errors, network attempts, and rendered readbacks.

It tests the schema-declared initial-state scalar initialTempK (200–600 K, step 10 K), not the live target-temperature setpoint:

1. Read stock at t=0, parameter 260 K, and independently verify P=nRT/V, PV/(nRT)=1, pinned volume, and one-way support reaction.
2. Use keyboard input against the visible model-local cylinder-gas-load scalar editor to apply 270 K. Require a trusted input event, the right-panel value and rendered initial temperature to agree, t=0, and the independent ideal-gas/stop readbacks to remain coherent.
3. Advance real simulation time beyond 0.12 s and pause. Attempt a schema-valid 280 K edit only through the native visible field. The lock passes only if the field/apply control is disabled, or applying is a strict no-op: the parameter, paused time and physical state must remain unchanged. An unrequested parameter update or time reset is a HOLD.
4. Use the actual host reset control; record whether the reset restores 260 K or retains the current valid parameter rather than presuming a contract. Verify t=0 and physical readback. Then apply a distinct valid initial-temperature value after reset to prove the edit path has reopened.

The browser context is genuinely offline for the standalone run. The script rejects external HTTP(S) requests and page errors; file-origin request failures are also rejected.

## Run instructions for root

After preparing the exact Web distribution and the pinned standalone file, run the script separately:

- Web: PF_T01_SOURCE_SHA=<actual-product-commit> node scripts/audit-dot-direct-t01-cylinder-state.mjs web
- File: PF_T01_SOURCE_SHA=<actual-product-commit> PF_T01_FILE_HTML=<absolute-safe-cylinder-export.html> node scripts/audit-dot-direct-t01-cylinder-state.mjs offline

Reports and screenshots are written under artifacts/dot-direct-t01-cylinder-state/{web,offline}/. Record the actual public run/artifact IDs and verify downloaded originals and hashes before treating any scoped row as evidence.

## Limits

Even if both scoped runs pass, this is only a narrow T01 native scalar/state gate for one classroom cylinder preset. It does not sign off all T01 modes/presets, the complete model, touch hardware, projector/4K, or any formal qualification. The whole-model T01 status stays OPEN until all remaining applicable parameter/mode/preset, layer, offline, visual and physical gates are independently reconciled and verified. No Actions run or acceptance-ledger update was initiated by this package.
