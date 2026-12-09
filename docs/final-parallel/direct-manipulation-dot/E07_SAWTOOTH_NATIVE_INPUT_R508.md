# E07 sawtooth native-input audit candidate (R508)

## Status

Audit candidate only. Runtime is **NOT_RUN**; no browser, Web build, offline build, CI run, or formal ledger promotion was performed by this worker. This does not qualify the E07 whole model or mark this row PASS.

- Canonical source branch at task start: `cloud/v4-direct-manipulation-dot`
- Canonical HEAD at task start: R508 `1c144fb69601b72afcae4bc68731c413665791c1`
- Isolated candidate branch: `cloud/v4-direct-dot-e07-sawtooth-r508`
- Candidate HEAD after the audit script: `5cbd202c91318ca080fdb153ec811d9fda00f2eb`
- Script: [`scripts/audit-dot-direct-e07-sawtooth.mjs`](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-dot-e07-sawtooth-r508/scripts/audit-dot-direct-e07-sawtooth.mjs)
- Script blob SHA: `7c8973a6ba32f3ae6abf8bc4ed2b765aee50c73f`
- Script was fetched back from GitHub byte-for-byte and passed `node --input-type=module --check` via stdin.

## Why this row

The R508 preset ledger leaves only `sawtooth-wave-rms` without Web/file scoped evidence among the intended synthetic teaching waveform rows. Sine, half-wave, full-wave and duty-square already have paired evidence; this audit does not replay them. The separate `dc-ac-superposition` row also remains NOT_RUN and is outside this assignment.

The current authored preset is `turnsN=10, magneticB=0.5 T, coilAreaS=0.2 m², freqHz=2 Hz, loadR=10 Ω`. The engine defines sawtooth load `u=Um(2φ−1)`, exact RMS `|Um|/√3`, and a sinusoidal coil reference `e=Um sin(2πφ)`, `Φ=BS cos(2πφ)`. The UI text identifies this as an independent synthetic teaching waveform, not output from the rotating coil.

Important scope distinction: source code excludes sawtooth from `isGeneratorLoad`, so there is no object-local `generator-source` scalar group or canvas drag handle for this preset. The proposed interaction is the actual native parameter-panel HTML range input for `magneticB` (`0.5→0.6 T` by a trusted ArrowRight key event), not a claim of direct manipulation of an on-canvas object. The script records `isTrusted`, verifies native range limits/step, and gates on the model being reset at `t=0` after the edit.

## Proposed real-browser checks

The script is scoped to exactly this one preset and runs each host independently:

- Web: served exact build, select the stock preset, use the real `param-slider-magneticB` range control.
- Disconnected standalone: exact exported file fixture, select the stock preset, use `sf-param-magneticB`; require the explanatory note that it is synthetic and not coil output.
- Native single-step sampling across one bounded period, with actual frame/time/phase readback on each step. The audit checks `Um=NBSω`; sawtooth `u(φ)`; sinusoidal `e(φ)); `Φ(φ)`; independent `Urms=|Um|/√3`; `i=u/R`; `p=u²/R`; `Pavg=Urms²/R`; and exact integrated heat using the sawtooth squared-wave primitive. Opposite load/source signs are checked in both half-period regions, and actual pre/post-wrap samples are compared with the independent analytic one-sided jump (`+Um	o−Um`, `2Um)).
- The script saves screenshots and JSON reports under `artifacts/dot-direct-e07-sawtooth-{web,offline}/`. For file-origin execution, supply `PF_E07_SAWTOOTH_OFFLINE_HTML` or place the approved exact fixture at `artifacts/direct-offline-html/e07-sawtooth.html`.
- The `both` mode compares the actual Web/file samples but does not claim a hardware or real generator test.

## Pinned inputs

The script asserts the exact R508 file blobs before testing:

- `simulations/em-ac-generator-rms/plugin.ts`: `9134c45cbdd0a3d96729d7372e03fd66fd4b578a`
- `simulations/em-ac-generator-rms/engine.ts`: `2d6b0aa7978e2771bdfdfd907e221f897334e06c`
- `simulations/em-ac-generator-rms/presets.ts`: `c16231567d1f286e0eee37d9dfa9f8d10853b942`
- `apps/web/src/App.tsx`: `474fb402dd40d8d87cb23c1f59dbfb0173e62480`
- `apps/web/src/components/SimulationStage.tsx`: `7b0d5bb07ad07e215442df74c0522e872ac6247e`
- `apps/web/src/components/RightControlPanel.tsx`: `6a77cc6b45bfec5e07f01f0f8d90fcad9baa3730`
- `apps/singlefile-exporter/src/SingleFileApp.tsx`: `5481687e1e2fe51cbfd893a379a4e42cc34ba369`

Any source drift intentionally blocks this candidate until the audit is reviewed against the changed product.

## Changes and limits

Only the new audit script and this receipt were added on the isolated candidate branch. No model plugin, shared UI, workflow, canonical ledger, or main branch was modified. No Actions were dispatched; no private runner, local MCP, user device, or hardware was used.