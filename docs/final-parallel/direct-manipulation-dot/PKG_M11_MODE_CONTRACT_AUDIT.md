# M11 discrete-mode and runtime scalar-schema audit

- Scope: one isolated M11 audit of the real `mode` enum and direct scalar group metadata in the browser and disconnected standalone HTML. It does not repeat bob geometry, playback, physics histories, camera, touch, layers/POE, or viewport/presentation cases.
- Product baseline before this audit: `0b0ade3a577d6bac1da7ac2e28f4709d13ec59c8` on `cloud/v4-direct-manipulation-dot`.
- Runner: `scripts/audit-dot-direct-m11-mode-contract.mjs`.
- Planned browser path: open the actual M11 parameter panel, establish the exact `small-angle-pendulum-reference` compare stock, then change the visible native mode select using trusted browser click/keyboard transitions compare → damped-free → forced-resonance. At each step, assert the exact `shmRendered.mode`, `t=0`, unchanged shared inputs, exact active direct-scalar keys, absence (not just disabled state) of irrelevant keys, active-input enabled flags, and visible native HTML min/max/step/unit metadata. Probe valid endpoints and invalid one-step-outside values without pressing Apply and require the model frame to stay unchanged. Run each host independently and record error/network status, screenshots, and exported-file SHA/size.
- No result is claimed here. Root is to run the script on the public construction branch and append the actual run/artifact identifiers after inspecting its raw report. If a host fails, preserve the HOLD and diagnostics; do not relax the gate.
- Current M11 implementation uses a single global M11 `paramSchema` with mode-specific group key lists. This source fact does not substitute for the pending actual browser/file audit.

## Reusable M11 evidence (do not replay)

| Evidence | Actual scope |
|---|---|
| Runs 48030866641 / 48035950820; artifacts 16153642727 / 16156067160 | Five non-small-angle stock rows, direct bob setup, mode-local scalar example, independent physics, playback/live lockout/reset. R71's four held Web rows were separately repaired by R89; R89's Web follow-up is 4/4. |
| Runs 48019482518 / 48020091359 | Existing small-angle Web/file baseline evidence. |
| Runs 48064424653; artifact 16170245165 | Forced-resonance Web/file gravity, mass and damping edits; actual native min/max/step and unit checks; independent output oracles; PASS 6/6. This is **forced-mode only**, not by itself a compare/damped UI run. |
| Runs 48039472226 / 48041942376; artifacts 16158116101 / 16160115664 | Large-angle multi-view/presentation/file view 5/5, and the other five-stock alternate Web/file view/layer/POE matrix 10/10. The latter claims only Web 1440×900 and standalone 1920×1080 DPR2 for those stocks. |
| Runs 48044117501 / 48048411519 / 48050715141 / 48058842119 / 48061028197; artifacts 16159437666 / 16162402708 / 16162643287 / 16167072330 / 16168475630 | Hidden-required-layer guard, no-move cancellation/capture cleanup, forced native touch, four remaining offline poses, and four remaining Web poses. Reuse each scoped PASS only. Hardware touch is NOT_RUN; undamped-resonance is explicitly N/A for a new touch-geometry oracle. |
| Runs 48069642434 / 48071882621; artifacts 16171542840 / 16171988305 | R201 standalone camera route and R212 Web-only pan → real bob edit → separate camera reset. R212 reuses already-passed Web pinch/wheel; no full M11 sign-off. |

## Limits

This is not a full M11 acceptance receipt and does not sign or update the formal V4 ledger. Compact/default/large view coverage is treated as a model-family/representative-stock contract, not an all-six-stocks-by-all-viewports product claim. User hardware, projector, BYOK, and formal A–G qualification remain outside this audit.
