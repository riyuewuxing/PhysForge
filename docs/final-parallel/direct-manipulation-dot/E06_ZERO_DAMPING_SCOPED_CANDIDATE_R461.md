# E06 authored zero-damping stock — scoped audit candidate (R461)

## Scope / status

This candidate addresses only the previously unrun benign classroom preset `eddy-zero-damping` in `em-eddy-vortex-field`, mode `eddy-damping-compare`. It does not select, inspect through an interactive session, or exercise particle-acceleration / betatron scenarios. No product, shared UI, progress ledger, workflow, or formal acceptance record is changed here.

At source R461 `a486a4495fa4fd345493ffbc6c55b2b7417335d6`, the exact preset progress row marked Web and file `NOT_RUN` with no run ID. The model had 7 authored stocks and remained `OPEN`; the model-level row showed 3 paired Web/file scoped passes. The existing solid-vs-slotted damping proof is retained, not repeated.

Prior accepted evidence reused (not rerun):
- R432 receipt `docs/final-parallel/direct-manipulation-dot/R432_DAMPING_DETUNING_INDUCTION_SCOPED_RECEIPT.md`, source/receipt commit `46e6262321289e844e48869a0e58d503a275f0a8`, Web+file run `48175950594`, artifact `16226160301`. It changed only solid-board gamma 2.4→1.6 s⁻¹ while keeping slotted-board gamma 0.06 s⁻¹, with independent RK4, E+Q, initial-only guard and reset checks. This does not cover the all-zero authored stock.

## Candidate harness

- Script: `scripts/audit-dot-direct-eddy-zero-damping.mjs`
- Branch: `cloud/v4-direct-dot-e06-zero-damping-audit`
- Base: R461 `a486a4495fa4fd345493ffbc6c55b2b7417335d6`
- Script commit: `3d1f81a6757a902eba7fe4c512409a38f21cf7b2`
- Script Git blob: `3bdc8fe477fda5d7953fc46735d119074f6ddc61`
- Script source guards the exact R461 E06 plugin, engine and preset blobs: `90a3b60a156e9930782d8bf528515bdfc60236d2`, `66e8c86d846492e00967091471f3ac9937ae900f`, and `e52f5a8645c13ce93680733e958f8f12a548490d`. A later changed model source requires review rather than silently passing.

The candidate runner covers both the built public Web host and an exported disconnected single-file copy of the exact authored preset. It requires actual native playback at ordinary 1× until a rendered sample at or beyond 4 s, pauses and checks stable readback; tests the both-zero baseline on both boards; resets; uses the real slotted-board scalar button and schema-valid native value entry to change only `slottedDampingGamma` from 0 to 0.4 s⁻¹; repeats the actual playback and independent comparison; then resets back to the exact authored stock. It checks trusted click/input/Enter/submit events, both visible model-local controls and non-overlap, finite native readbacks, page/console errors, failed or external requests, screenshot hashes, exported HTML hash and an independent RK4 solution for angle, angular velocity, heat and E+Q. It does not use page-state injection to edit physics.

The independent model oracle implements the documented classroom equation:
`θ'' = -(g/L) sin θ - 2 γ f(θ) θ'`,
`Q' = 2 γ f(θ)L² θ'²`,
and `E = ½ L²ω² + gL(1−cos θ)`. For the exact 35° / 1 m stock, the zero-damping predicted initial specific energy is approximately 1.77230996596788 J/kg; at 4 s, a separate RK4 prediction for the `γ=0.4 s⁻¹` comparison is approximately `θ=0.123795 rad`, `ω=0.067544 rad/s`, `Q=1.695031 J/kg`, `E=0.077279 J/kg`. These values are oracle predictions only, not product measurements or browser evidence; the harness recomputes at the actual pause time.

## Verification and remaining gate

- `node --input-type=module --check` on the exact candidate source: **PASS**.
- GitHub branch readback exactly matched the local candidate content; source blobs were independently fetched at R461.
- Web build, single-file export, browser interactions, screenshots, and actual Web/file runtime: **NOT_RUN by this worker**. No Action was launched. The script remains a candidate, not a scoped PASS.
- Required next step: root runs the script on its approved exact public build/fixture; retain its real report, screenshots and hashes. If the R461 E06 source blob guards do not match the integrated tree, inspect and update those guards only after reviewing the E06 model diff.
- Do not sign off E06 or count the authored stock as passed until that run is verified. Other E06 scope and all hardware/device checks remain outside this candidate.


Root R467 integration: exact isolated classroom pendulum inputs only; pass the browser callback the stock identifier explicitly. Paired scope remains pending run, never switches model to operational particle mode. E09 separate non-mutating authentic rail capture/cancel and real phasor owner-layer gate shares the same Web build but each scope archives results independently. No product changes.
