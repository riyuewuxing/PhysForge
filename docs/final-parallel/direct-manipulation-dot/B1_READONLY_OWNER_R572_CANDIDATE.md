# B1 read-only owner/hit presentation candidate — R572

## Status

Candidate audit only; **not a model acceptance or a physics requalification**. The worker did not run a browser, build, public workflow, or collect screenshots. The root runner must execute the script against the exact public Web build and disconnected `file://` fixture before any scope claim can change.

## Reconciliation and reason for this narrow addition

At canonical R572 `89bacb3add56228700be3a0d226749bd4766f4f4`, `PRESET_DIRECT_PROGRESS.tsv` marks `builder-composite-em-field / misconception-lorentz-work` as paired Web/file scoped pass, with its prior verified scope limited to the actual rectangular field-edge edit and local B readback. The matching Web script is `scripts/audit-dot-direct-b1.mjs` (blob `c8f8a018145b3e997ec08758f91121b01faa8025`), and the offline witness is `scripts/audit-dot-direct-field-region-offline.mjs` (blob `8d55c8defa260453751b5686c42b7aac05514537`). Handoff records runs `48013466210` and `48024551338`. Those are useful standard-view interactive evidence, but both alter model inputs; they do not establish a read-only no-op inspection of the scene-local field owner while preserving field inputs, camera, and initial time.

This candidate closes only that evidence gap. It reuses the already-paired single stock and does not repeat the physical edit, independent physical calculation, or trajectory history.

## Exact scope

- One approved educational negative-control stock: `misconception-lorentz-work`.
- Two hosts: standard Web and the actual disconnected `file://` standalone.
- One standard viewport only: 1440×900 CSS px, DPR 1.
- Read-only checks: initial t=0; measured B1 viewport; actual painted rectangular field-edge topmost hit and pointer cursor on hover with no pointerdown; actual `direct-scalar-field-settings` button topmost hit; opening the `场区参数` owner; reading the native Bz label/unit/range/step/current value; closing without applying.
- Explicit before/after equality for fieldScale, magneticFieldZ, time, and camera scale/offset.
- The beam-settings group is never queried or opened. No play, step, reset, parameter submission, animation, physics oracle, particle/trajectory evaluation, or work calculation is performed.
- The preset’s educational “Lorentz work” negative-control identity is only the fixture identifier. This audit does **not** assert the scientific result or validate any beam functionality. Keep this static evidence separate from any future beam-feature work.

## Source pins (product unchanged from R572)

- B1 plugin: `simulations/em-bounded-magnetic-field/plugin.ts`, blob `535eb0b6796d98f4f475b92e04773aff26622c3e`
- Shared scalar owner UI: `apps/web/src/components/DirectScalarControls.tsx`, blob `22abb8effd60bb1a3c5402c2be4dbeeed70a57d9`
- Web Stage: `apps/web/src/components/SimulationStage.tsx`, blob `b01ecda1b2867e36848d2717266c0add165ea6d2`
- Standalone host: `apps/singlefile-exporter/src/SingleFileApp.tsx`, blob `c70e31658821766ade463269eca4c23b2eec9ac4`
- Product baseline commit: `89bacb3add56228700be3a0d226749bd4766f4f4`

## Candidate files and validation

- `scripts/audit-dot-direct-b1-owner-readonly-r572.mjs`, blob `1228e44f297202eb63323f09c755feac428d2d36`. This audit writes only its runtime report/screenshots under `artifacts/dot-direct-b1-owner-r572/`; it changes no product state.
- JavaScript module syntax: **PASS**, `node --input-type=module --check` on the exact candidate script, exit 0.
- Web browser execution / screenshot evidence: **NOT_RUN**.
- Disconnected file execution / screenshot evidence: **NOT_RUN**.
- Typecheck, product build, Actions, model unit tests: **NOT_RUN / not applicable to authoring this script-only candidate**.
- No product, UI, CI workflow, formal ledger, or qualification file changed. No Actions were launched.

## Required runner result before reuse

Execute `node scripts/audit-dot-direct-b1-owner-readonly-r572.mjs` on the pinned product baseline with the approved Web build and set `PF_B1_OFFLINE_HTML` to the true standalone `misconception-lorentz-work` fixture. Preserve its JSON report and SHA-256 screenshots for both origins. If either owner/hit fails, record the precise host and leave the scope OPEN; do not compensate with a synthetic event, a parameter edit, or a physics rerun.
