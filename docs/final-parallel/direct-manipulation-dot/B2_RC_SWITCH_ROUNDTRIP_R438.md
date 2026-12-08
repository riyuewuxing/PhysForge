# B2 — RC native switch round-trip candidate (R438)

**Status: candidate only; actual runtime is NOT_RUN. This is not a B2 whole-model sign-off or formal V4 admission.**

- Repository: `riyuewuxing/PhysForge`
- Isolated branch base: `c4ac0573a19e20dc3c2209098f2a2d59a6b15c0b` (R438)
- Candidate audit: `scripts/audit-dot-direct-b2-rc-roundtrip.mjs`
- Scope: one ordinary, safe classroom `builder-circuit-mna / rc-charging-curve` native discrete-switch round trip in Web and disconnected standalone HTML.
- Explicitly not tested: camera gestures, layer/POE interaction, direct scalar edits or their canvas locations, hardware, other B2 stocks/modes, full model gate.

## Why this is a distinct missing gate

The previous R255/R259 diagnostic and `audit-dot-direct-b2-source-discrete-gap.mjs` exercise the RC checkbox only in the charge → discharge direction. They do not re-close the switch and establish that the source-connected initial condition and controls are restored after the disconnect event. No B2 round-trip witness was found in the reviewed receipts.

The known Web visibility issue is preserved as a hard assertion, not waived. R259’s real Web receipt verified the switch and discharge physics but also found E/r sliders remained visible and pointer-reachable after disconnect because the Web control-panel memo omitted `switchClosed`. The separate UI owner must correct that shared component before Web can pass. This branch intentionally changes no shared host/UI code. The new audit checks both directions and requires E/r to disappear in discharge and become available again after reconnect. If the R259 defect remains, the Web row must remain HOLD.

## Independent initial-state oracle

The exact R438 authored stock has E=10 V, source internal resistance r=1 Ω, R₁=9 Ω and C=0.05 F. Its exact authored RC engine gives:

| Native switch state | Expected at t=0 |
|---|---|
| Connected charge | Uc=0 V; Ic=+1 A; Q=0 C; stored energy U=0 J; τ=(r+R₁)C=0.50 s; source terminal voltage=9 V; source current=+1 A |
| Disconnected discharge | Uc=10 V; Ic=−10/9 A; Q=0.50 C; stored energy U=2.50 J; τ=R₁C=0.45 s; source terminal voltage/current=0 |
| Reconnected charge | Must return to the same exact connected t=0 state as the first row, not carry the discharged capacitor’s voltage/history forward |

The harness also checks the rendered Uc/Ic/Q readouts against the independent engine values, the actual native checkbox/caption association, trusted touch activation, and the matching mode-local source/discharge groups. It measures input visibility/reachability only to enforce active-role semantics; it does not retest scalar positioning.

## Provenance and execution state

The audit checks exact Git blob pins for the unchanged R438 B2 plugin and engine, records current full source revision, real Web dist hash, standalone HTML hash, per-phase screenshots and event traces, and rejects external network requests or browser errors. It never builds the Web app. The parent integration runner must use the exact approved public checkout/build and preserve per-host HOLD/PASS independently.

- Node v24.22.3 syntax check on the candidate source: **PASS**.
- Web/standalone browser execution, PNGs, screenshots, and Actions run: **NOT_RUN**.
- Shared UI fix status: not changed by this branch; R259’s previously observed Web leak remains an integration prerequisite.
- Current direct-specialty B2 state: still **OPEN**; no ledger or acceptance count changed.


Root R445: shared protocol assigns active-parameter semantics and event binding to Dot. After exact R259 reproduction, RightControlPanel now invalidates its field list on switchClosed changes; this fixes only stale-field semantics, not layout. Prior exact panel blob `86b956bcd8a41234b0e5899e692ad25c7c2f581e`; full new blob recorded by R445 commit. Both runtime hosts must pass before closure.
