# M02 active-pulley direct-angle candidate (R394)

## Scope and prior evidence
Canonical direct branch HEAD was R394 `d7ae828c0dcf6321e5c5ea0e935ff74c4ef6f840`. The per-stock direct ledger has six M02 stocks; only `dead-knot-triangle` and `fixed-rod-support-moment` have paired Web/file representative direct rows. Fixed-rod evidence is in R369/R375 receipts, and dead-knot is already paired. This candidate addresses the distinct missing `active-pulley-symmetry` stock and does not repeat accepted scopes or older non-direct M02 low-angle/force-only audits.

No product, shared UI, root ledger, workflow, or formal admission file is changed. Only the audit candidate and this note belong on an isolated branch from R394.

## Actual test being handed off
`scripts/audit-dot-direct-m02-active-pulley-direct-angle.mjs` is a dual-host candidate. It pins exact M02 preset/plugin/engine and the web/offline/export and direct-canvas sources, builds a disconnected SingleFile HTML from the same checkout and records its SHA, blocks external network, and loads the authentic `active-pulley-symmetry` preset in Web and its exact export in file://.

At the authored stock (m=2kg, θ=45°, t=0, auto-sweep enabled), it checks baseline tension and balance. It then targets the actual right-rope `pull-angle` canvas handle from 45° to 60° using trusted browser pointer events. It checks the actual canvas hit, native parameter/rendered angle sync, unchanged mass, expected auto-sweep disable, solvability, and unchanged t=0 context. Independent force oracle uses the model's classroom g=9.8m/s²:
- T₁=T₂=mg/(2 sinθ)=11.316219N at θ=60°.
- F₁=(-T cosθ,T sinθ), F₂=(T cosθ,T sinθ), G=(0,-mg); independently ΣFx=ΣFy=0; the renderer's force residual must remain below 1e−10N.
- The theoretical lower bound remains mg/2=9.8N.

From the repository root run `node scripts/audit-dot-direct-m02-active-pulley-direct-angle.mjs` for the paired Web+offline candidate. Optional `--web-only` is diagnostic and cannot qualify a paired row. JSON, report digest, offline HTML digest, source pins and SHA-indexed screenshots are saved under `artifacts/dot-direct-m02-active-pulley/`. Browser mouse evidence is not physical touchscreen/hardware evidence.

## Validation truth
- R394 ledger and accepted M02 pairs: reviewed.
- Model physics specification, active-pulley preset, handle inverse map, and engine equation: reviewed; independent equations derived.
- Candidate syntax: PASS (V8 async-function parse only with shebang/import lines stripped; no runtime executed).
- Web runtime: NOT_RUN by candidate author.
- Disconnected file runtime: NOT_RUN by candidate author.
- Public artifact/runner: NOT_RUN by candidate author.
- Whole-model M02 direct acceptance remains OPEN; even paired passes here cover this one stock only, not all six stocks/modes/parameters.
