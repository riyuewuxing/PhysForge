# M02 similar-triangle native-input audit candidate (R502 base)

## Exact checkpoint and scope
- Repository: `riyuewuxing/PhysForge`
- Isolated candidate branch: `cloud/v4-direct-dot-m02-similar-triangle-r502`
- Base product/checkpoint: `0343ac8cae043d2b379bbf2e91387c6dae2d0dc2` (canonical R502, “Close B5 four authored direct scopes and add two M02 paired statics”).
- Baseline preset-ledger blob at that base: `806c3c7558791872943ef336c6bd9c67d6e552f2`. The exact `similar-triangle-support` row remains `NOT_RUN / NOT_RUN`; M02 is `6` stock rows, `5` Web and `5` disconnected-file scopes paired, and `OPEN`.
- Added only `scripts/audit-dot-direct-m02-similar-triangle.mjs` and this receipt. No product, shared UI, tests, workflow, Actions, or canonical ledger edits.

The audit is intentionally limited to the authored ideal smooth-incline / horizontal-pull free-body example. It does not claim a hemisphere suspension, recommend apparatus construction, give real load-bearing advice, or treat the model as dynamics.

## Nonduplicated prior evidence
- The already-paired M02 rows are `dead-knot-triangle` (runs `48013466210,48022645930`), `active-pulley-symmetry` (`48168021694`), `hemisphere-suspended-rope` and `hinged-rod-compression-tension` (`48190180584`), and `fixed-rod-support-moment` (`48143591183,48144473505`). The R502 paired sphere/hinge receipt is `R502_M02_SPHERE_AND_HINGE_PAIRED.md`.
- None of those runs qualifies this separate historical `hemisphere-similar` stock; the R502 ledger still marks only this row NOT_RUN. No prior proof above was rerun.

## Intended real-browser witness
The script opens the exact authored stock separately in the Web host and a disconnected `file://` SingleFile export. At 1440×900 it observes the actual rendered dataset and uses a trusted browser pointer gesture on the model's existing `pull-angle` handle (not an injected store/engine edit or generic property editor), changing the true surface-normal angle from 30° to 50°. It records pointer trust/capture/release, the mapped handle/canvas hit, camera invariance, and native input synchronization.

For `m=2 kg`, `g=9.8 m/s²`, the independent oracle checks `N=mg/cos(theta)`, `F=mg tan(theta)`, and vector closure `N(-sin(theta),cos(theta)) + F(1,0) + (0,-mg)=0`. It checks authored and edited observables/readouts in each host, unchanged mass/mode, `t=0`, and the handle's expected initial-only transition `autoSweep=true → false`. This is one mouse-pointer geometry case at one viewport; it does not assert touch hardware, other sizes, or whole-model closure.

The script preflights exact source blob pins before running; among the pinned sources are the M02 preset/plugin/engine/physics specification, Web and SingleFile hosts, native viewport/control mapping, classroom gravity, exporter, and the shared visual-audit helper. The baseline ledger row is intentionally reported here, not modified by the candidate.

## Actual status (do not count as acceptance)
- GitHub readback of the audit script is exact (blob `114761fdff2e8272735a8da58a05bd98d97cbc02`).
- `node --input-type=module --check` on that exact readback: **PASS**.
- Web build/typecheck, Web runtime, disconnected file runtime/export, screenshots, actual pointer/physics observation, public Actions run/artifact, formal A–G, and device/hardware checks: **NOT_RUN** here.
- Therefore this is a syntax-checked runnable candidate only. No browser PASS, no new evidence SHA/runner exists yet, and the ledger must remain unchanged until the authorized root runner verifies real artifacts.
