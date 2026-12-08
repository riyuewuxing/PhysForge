# E07 full-wave direct-frequency candidate

Status: **candidate only; browser acceptance is NOT_RUN.** This is an audit-only package; it does not change product code, shared UI, the qualification ledger, or Actions.

## Exact source and prior evidence

- Candidate branch: `cloud/v4-direct-dot-e07-fullwave-frequency-r405`
- Base: R405 `8a6a13d83a57ccb05cf255389da9bfeca6fe236b`. Branch lookup confirmed that the E07 plugin, existing generator audit and direct-progress ledger still had the same blobs as R405 when checked.
- E07 source pins at R405: plugin `9134c45cbdd0a3d96729d7372e03fd66fd4b578a`; engine `2d6b0aa7978e2771bdfdfd907e221f897334e06c`; presets `c16231567d1f286e0eee37d9dfa9f8d10853b942`.
- The direct-progress ledger marks `full-wave-rectifier-rms` Web/file `NOT_RUN`; only `duty-square-wave-rms` has scoped passes. Existing [R33](https://github.com/riyuewuxing/PhysForge/blob/8a6a13d83a57ccb05cf255389da9bfeca6fe236b/docs/final-parallel/direct-manipulation-dot/RECEIPT_R33.md) and [R39/R40](https://github.com/riyuewuxing/PhysForge/blob/8a6a13d83a57ccb05cf255389da9bfeca6fe236b/docs/final-parallel/direct-manipulation-dot/RECEIPT_R39_R40.md) already validate the synthetic duty case and source/load distinction at phase zero. This candidate deliberately does not replay duty, sine, or square physics.

## Narrow new gate

The runner opens only stock `full-wave-rectifier-rms`, hit-tests the actual `generator-source` local control (source contract: `coil3d` layer), and applies `freqHz: 2 → 0.5 Hz` using trusted keyboard input and the real Apply button. At exact initial time, it independently checks:

- `Um=NBS(2πf)=π V`, `Urms=Um/√2≈2.22144 V`, `Pavg=Urms²/R≈0.49348 W`, `Ipeak=Um/R≈0.31416 A`.
- Initial `t=0`: source emf/load voltage/current/instantaneous power are zero; flux is `BS=0.1 Wb`.
- At a measured paused sample around source phase 3/4: `e=Um sin(2πφ)<0`, but ideal full-wave load `u=Um|sin(2πφ)|>0`; current, instantaneous and average powers match their independent equations.
- The object-local source control is visible and centered-hit-tested at the initial epoch, then hidden after simulation time advances. The same scope runs independently in served Web and disconnected file:// host, compares static results, records trusted event traces, and hashes before/after screenshots.

Runner entry point: `node scripts/audit-dot-direct-e07-fullwave-frequency.mjs [web|offline|both]`. The offline path accepts `PF_E07_FULLWAVE_OFFLINE_HTML` and falls back to the existing E07 duty fixture path. The real file-origin fixture must be generated/provided by the authorized public runner at the candidate source; do not claim parity if that fixture is absent or mismatched.

## What actually ran here

- GitHub source/receipt/ledger review and R405 blob comparison: completed.
- V8/Node syntax-only check of the candidate script: **PASS** (`node --input-type=module --check` on the exact pre-upload source).
- Browser build, Web/file execution, screenshots and physical readback: **NOT_RUN here**. Do not promote the ledger or call this a strict acceptance until the root's authorized public runner verifies the exact candidate commit and archives the real artifacts.
