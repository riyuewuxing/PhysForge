# M06 — outer-launch-release radius & one-step projectile candidate

**Status: candidate harness only; NOT_RUN.** This is not an M06 full acceptance receipt and does not promote any ledger row.

## Scope and baseline

- Isolated branch: `cloud/v4-direct-dot-m06-outer-release-radius-r395`.
- Candidate base: R395 `a98484001eb988c4442e4bc24ff03aa6e9bdf93a`.
- The canonical direct-manipulation branch was observed two commits ahead of R395 during this package. This candidate intentionally remains isolated at R395 so its provenance is explicit; it must be integrated by the root onto the intended current checkout without overwriting those commits.
- Added only `scripts/audit-dot-direct-m06-outer-release-radius.mjs`; no product, shared UI, progress ledger, workflow, Actions, or main change.
- One safe classroom stock only: `outer-launch-release`, outer dome, authored (m=1,kg, R=1.6,m, v_0=5,m/s, \theta_0=30^\circ). It complements, and does not repeat, the existing `smooth-dome-derail` initial-angle proof in run 48018541624 (Web artifact 16149456017; disconnected-file artifact 16149167138).

## Gate implemented

On Web and a separately opened disconnected `file://` fixture, the script:
1. Pins the M06 plugin/engine/diagram/presets, classroom (g), Web/standalone hosts, and shared visual-audit harness to their R395 Git blobs before asserting.
2. Loads the exact authored stock and verifies all four parameter values and the actual rendered initial state.
3. Drags the real visible `requiredLayer: track` radius handle through trusted browser mouse pointer events from (1.6\,m) to (1.8\,m); records the measured viewport mapping, hit-test, cursor, event trace, readback, and screenshot hashes. It does not synthesize DOM events or write slider values.
4. Uses the independent one-sided radial equation
   [
   N_{required,out}=m(g\cos\theta_0-v_0^2/R)
   ]
   to establish that the edited stock requires a negative support reaction at (R=1.8\,m), then checks the app reports immediate release at (t=0), zero supported normal reaction, the correct position/tangent velocity, and consistent energy.
5. Clicks the actual single-step control once, compares position and velocity to exact constant-gravity projectile equations and checks mechanical-energy conservation; then clicks the actual reset control and verifies the edited radius/state are restored.

The independent check at the target radius is (N_{required,out}=-5.4018399318\,N). Initial state from the authored angle is ((x,y)=(0.9,1.5588457268)\,m), ((v_x,v_y)=(4.330127019,-2.5)\,m/s), and (E=27.77668812\,J). A single time step is measured from the rendered simulation state; the oracle uses that measured Δt rather than assuming a fixed rate.

## Execution

After root integrates the candidate on the exact checkout to be tested and builds the **public** Web bundle plus its exact standalone M06 export:

- Web: `node scripts/audit-dot-direct-m06-outer-release-radius.mjs web`
- Disconnected fixture: `PF_M06_FILE_HTML=/absolute/path/to/mech-vertical-circular.html node scripts/audit-dot-direct-m06-outer-release-radius.mjs offline`

Set `PF_M06_SOURCE_SHA` and `PF_M06_PRODUCT_SHA` to the exact source and tested checkout SHAs as appropriate; the script also captures the standalone HTML SHA-256. Reports and PNGs are written under `artifacts/dot-direct-m06-outer-release-radius/{web,offline}/`. Run the two hosts independently. Root owns integration and public runner dispatch; this agent did not dispatch Actions or build.

## Honest validation state

- V8 syntax parse of the script after stripping its Node import/shebang wrapper: **PASS**.
- Actual Node syntax check / script execution: **NOT_RUN** (no execution environment selected for this subagent).
- Web build, standalone export, browser interaction, screenshots, Action evidence: **NOT_RUN**.
- Hardware touch, other five M06 stocks, loop thresholds/long-time behavior, and formal M06 acceptance: **NOT_RUN**.
- The script can report only `PASS_SCOPED_ONLY_FOR_OUTER_RELEASE_RADIUS_AND_PROJECTILE_STEP`; that is a targeted scoped result, not whole-model closure.
