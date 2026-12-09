# M10 compact binary owner lane — R612

**Status: implementation candidate; browser proof NOT RUN.** The change is confined to the M10 model plugin. It does not change the science, engine, params, shared UI, workflow, or formal ledger.

## Exact source and scope

- Product base: R612 `456c0fb1e32d1320b7e0330eee65ed4b4863bb70`.
- Candidate branch: `cloud/v4-direct-dot-m10-owner-lane-r612`.
- Changed product path only: `simulations/astro-orbital-mechanics/plugin.ts`.
- Candidate plugin commit: `0247d2327ae24b684c4f8a982aae6fb5ac175720`; resulting blob `af601e3d3ad12a554d07095e12a6c4e7ab90b260`.
- Only the already-approved static `binary-lagrange` teaching group receives optional compact layout metadata. The canonical `position` stays exactly on the existing primary-body owner; the group label, keys and `orbit` layer contract are unchanged.

## Bounded placement behavior

For a compact binary view only (`width ≤ 430`, `height ≥ 560`), the plugin computes a conservative screen-space science bound from the initialized t=0 state, the existing Roche contour/L-point frame radius, and a 0.35 normalized-unit visual margin. It considers a lane only above the legend or below that science bound, with a 20 px science clearance, 16 px viewport edge, and 185 px of genuine local-editor height. This is presentation metadata; it does not step the engine, read or change orbit history, or alter any physical parameter.

If neither top nor bottom provides that complete space, the helper returns no lane. The existing owner stays reachable at its physical anchor rather than being hidden or moved into the drawing. This candidate therefore cannot claim a compact repair unless the actual Web and disconnected-file screenshots confirm the chosen lane and editor are clear.

No other M10 mode or workflow was run. In particular, this candidate contains no route/transfer/escape, trajectory, or dynamic test.

## Verification state

- Browser / screenshots / Web and file 390 px: **NOT RUN**; root runner required.
- Unit/type checks: **NOT RUN** in this subtask.
- Status: candidate only, not a PASS or whole-model closure.
