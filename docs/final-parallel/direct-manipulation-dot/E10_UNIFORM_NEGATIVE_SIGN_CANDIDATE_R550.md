# E10 uniform-negative sign/no-work audit candidate (R550)

## Scope and ownership

This is an isolated, audit-only candidate for exactly two benign ideal classroom stocks in `em-3d-magnetic-fields`:

- `uniform-negative-charge`
- `uniform-negative-field`

It does not duplicate the accepted single-loop reversal case from R506 or the root/other-agent static-coil and zero/parallel cases. It does not modify product, shared UI, workflows, the canonical ledger, or Actions, and does not use real apparatus or operational trajectory applications.

## Provenance

- Canonical starting point: `1943681dbb32c5f23c3408ec5fe677b7db8ca896` (R550).
- Isolated branch: `cloud/v4-direct-dot-e10-negative-sign-r550`.
- Script introduction commit: `b84da2c601e958166679c9c60a9d946894a346ec`; follow-up accuracy correction commit: `687552a5fcea865bec947e094cfea943c6bdb028`.
- Current audit script blob: `4d2df3232948150ef188c779c932d79600bc4983`, `scripts/audit-dot-direct-e10-uniform-negative-signs-r550.mjs`.
- Exact GitHub readback matched the source text; `node --input-type=module --check` on the fetched GitHub blob passed (exit 0).
- The branch-base product/source pins are encoded inside the script and checked before any runtime audit. Script commit adds only that audit file.
- R551 later changed standalone `SingleFileApp.tsx` for E06 only (new blob `17ba8478d8d4fa1bd1b91c08e1475a0bc3332cbf`); this candidate intentionally remains pinned to R550. If integrated after R551, update/review the pin only after confirming that exact host change remains E06-only.

## What the candidate will test

For each stock independently in Web and its disconnected `file://` export, the runner will record the live native controls and actual `magneticRendered` state; make one trusted keyboard increment of the relevant signed control (`q/m) or `B_z`), verify the resulting signed field and acceleration against an independent `(q/m)(v\times B)` calculation, restore the authored value, and take two real UI single-steps within `t\le0.05\,s`. It checks finite state, signed acceleration direction, `v\cdot a\approx0`, and kinetic-energy/speed conservation, then checks Web/file parity and the opposite-`B_z`, same-curvature relation between the two negative-`qB_z) stocks.

The candidate deliberately uses the actual rendered velocity in the physical oracle. It does not infer a physical initial state from a range thumb.

## Known source-level native-grid issue retained as HOLD

At R550 the two presets author `vParallel=-0.7` in `simulations/em-3d-magnetic-fields/presets.ts`, while the visible native schema in `simulations/em-3d-magnetic-fields/plugin.ts` declares `min=-2`, `step=0.2`. The authored value is not on that step lattice. This is a source-level mismatch; the actual browser value/validity and whether the rendered (v_z) differs have **not** yet been observed.

The runner records the real `value`, `valueAsNumber`, range, `stepMismatch`, `checkValidity()`, and rendered `v_z`. If the native control/readback is off-grid or does not correspond to rendered (v_z), it preserves an explicit `HOLD_ANCILLARY_VPARALLEL_GRID` status while still attempting the independent signed `q/m)/`B_z) physics path. It does not silently repair, normalize, or assume a value for this separate issue.

## Verification status

- Static source review: done for R550 preset, parameter schema, initial-state and uniform-field equations, renderer telemetry, and offline single-step controls.
- Exact candidate source readback: passed.
- Exact candidate Node ESM syntax check: passed.
- Browser build, offline export execution, Web/file browser audit, screenshots, and runtime evidence: **NOT_RUN**. This subagent did not trigger Actions or a runner. No physics acceptance is claimed.
- Formal direct-scope/whole-model acceptance: **OPEN** pending root integration and actual runtime.

## Expected next action

Root may integrate the isolated candidate, re-pin any approved host-only change, then run the scoped Web and disconnected-file audit on the exact reviewed product sources. Preserve any independent native-grid HOLD even if the signed physics rows pass.

R557 root integration: only the E10 axial native parameter grid changes min/max/units unchanged from 0.2 to 0.1, which represents existing authored `−0.7` and schema default `+0.7` without snapping. Earlier valid 0.2 increments all remain valid, physical solver/presets untouched. The latest file host pin resolves a reviewed E06-only addition, and product pin `4d62abe5f5688240508a17b34c02d1524214dc60` includes R553's equivalent vPerp correction. Actual paired negative field/charge cases are still NOT_RUN until exact browser artifacts. No beams, apparatus, hardware, operational use or inferred pass.
