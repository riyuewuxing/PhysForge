# E05 low-voltage Faraday-disk radius candidate

**State: audit candidate only; Web/file browser acceptance is NOT_RUN.** This package does not change product code, shared UI, formal qualification ledger, workflows, or any physical model.

## Baseline and evidence reconciliation

- Isolated branch: `cloud/v4-direct-dot-e05-faraday-disk-radius-r411`
- Base R411: `3579cee006c8f659b3a19a11b877ed15be978ddc`. The current canonical branch and the R411 pin were checked for the E05 plugin, engine, presets, and ledger; their blob hashes matched.
- Source pins: plugin `0b133ef0c2bb1df8d352757fbb8baaa8de605481`; engine `8a25417bbd57efabf1ca42831a8bef71b46bab6a`; presets `d1474c626afb971d2b800ecaab698aae1f0be2e9`; Web host `68bea6da8b3f2d057669c403e667625234c9aeff`; disconnected host `a57f7e5b3e1762ed8d66df25ca39276a01783fa3`; ledger `3c3bcf9c7697973cdc9e56d61e43a9acb68c6de2`.
- The R411 ledger shows `rotating-rod-cutting` already SCOPED_PASS (run `48019482433`, local B plus emf/current/torque/power); this candidate avoids repeating it.
- `faraday-copper-disk` remains Web/file NOT_RUN, so this tests one missing stock/mode rather than widening into the falling-loop presets or disk-drive variants.

## Narrow intended test

From the authentic `faraday-copper-disk` stock (`B=1.2 T, R=0.4 Ω, ω=5 rad/s, radius=1.0 m)), the script hit-tests the visible `loop-size` radius point, confirms the canvas cursor picks the handle and captures a trusted native mouse pointer, and drags the actual disk edge to `0.8 m`. That reduces the modeled output to **1.92 V**. It checks the matched inspector radius and independent geometry/physics:

- `Φ=BπR²=2.41274315796 Wb`
- `ℰ=∫₀ᴿ Bωr dr=½BωR²=1.92 V`
- `I=ℰ/R=4.8 A`; `τ=−½BωR²I=−1.8432 N·m`; `P=ℰI=I²R=9.216 W`
- The edit remains at exact `t=0`, with zero swept flux, work, heat and energy residual. The no-hardware, ideal classroom scope is explicit.

The same single stock case is intended for served Web and disconnected `file://` hosts, with screenshots SHA-256 indexed, trusted pointer/capture events retained, and exact physical readbacks compared across hosts. Runner: `node scripts/audit-dot-direct-e05-faraday-disk-radius.mjs [web|offline|both]`; provide the exact-source offline fixture at `PF_E05_FARADAY_DISK_OFFLINE_HTML`.

## Work actually performed here

- Read the task mission/protocol, R411 ledger and E05 plugin/engine/preset/host source.
- Node/V8 syntax-only check of the audit script: **PASS**.
- Browser build, native Web/file execution, screenshots/readbacks, Actions, and hardware tests: **NOT_RUN here**. Do not promote the ledger or call this strict acceptance until the root runner verifies this exact candidate source and archives authentic artifacts.
