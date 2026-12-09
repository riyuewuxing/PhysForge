# E03 equivalent-gravity pendulum presentation audit candidate (R567)

**State: isolated audit-only candidate.** This is not a model-wide acceptance and does not replay E03 physics. The actual Web and disconnected `file://` browser execution is **NOT_RUN** in this worker; the public runner owner must integrate and run the exact candidate against the approved Web build before claiming visual evidence.

## Scope

Only the three benign classroom equivalent-gravity pendulum presets are covered:

- `equivalent-gravity-tilted`
- `equivalent-gravity-zero`
- `equivalent-rod-compression`

The candidate checks the real Web workbench canvas and app fullscreen presentation, plus the real standalone file-origin canvas, at 1280×720, 1920×1080, and 3840×2160. It uses the actual R566 camera payload and screen rectangle to locate the authored pendulum bob, then uses a genuine browser hover only. It requires the true canvas to be the top hit target, the live cursor to identify the native `eq-bob` handle as owner, and the exact actual `L=... · θ=...` canvas tooltip to be painted, readable by measured CSS-pixel text bounds, within the canvas, unobscured, and non-overlapping with other painted text.

It also requires the real rendered frame to remain on `mode=equivalent-gravity`, `t=0`, with the authored bob geometry, fields, and zero angular rate unchanged. The hover sends no pointer-down, drag, parameter edit, play, or step. There are no CRT, beam, hardware, voltage, apparatus, or other preset cases.

## Existing evidence reused; no duplicated physics work

- R566 E03 ledger: 9 authored preset rows; 6 have paired Web/file scoped physical evidence. The three selected equivalent-gravity rows already have physical evidence and remain scoped to their actual preset identities.
- The existing 1440×900 E03 equivalent-zero run (R534; public run 48196587321, artifact 16232987959) is reused as source/readout history, not replayed here. Its scope was the real field/readout input and physics, not three-size Stage/fullscreen/file presentation.
- Existing tilted-bob geometry/physical evidence from run 48178089031 and rod-compression evidence from runs 48021466903/48022372778 are reused. This candidate adds only presentation and native hover/readability evidence, without repeating those geometry/physics interactions.
- R534 provided eight PNGs in its archived artifact, but this worker could not inspect those image pixels because the artifact reader returned a scope error. No visual claim about those prior PNGs is made here.

## Exact candidate and pins

- Repository: `riyuewuxing/PhysForge`
- Candidate branch: `cloud/v4-direct-dot-e03-presentation-r566`
- Exact base R566: `8d04683d838e7a89cae777d403f14bfd81ad9289`
- Candidate commit: `17c1c518bc721f7a6dc5ba9453454a574af27ba2`
- Audit script path: `scripts/audit-dot-direct-e03-pendulum-presentation.mjs`
- Script blob SHA: `8362d67523cea61f3e25096f251161b9226dc84a`
- Script is the only code file changed. This worker did not modify product, shared UI/host, test gates, CI/workflows, qualification ledger, or main.

The script pins all tested behavior dependencies at the base, including E03 plugin/engine/presets, `controlHandles.ts`, Web `SimulationStage.tsx` and `App.tsx`, standalone `SingleFileApp.tsx` and exporter, and `visual-audit.mjs`. It fails on unreviewed source blobs rather than silently weakening a changed contract.

## Running and artifacts

After integration with an approved public Web distribution:

```sh
node --check scripts/audit-dot-direct-e03-pendulum-presentation.mjs
node scripts/audit-dot-direct-e03-pendulum-presentation.mjs
```

The script does not dispatch Actions. It requires `apps/web/dist/index.html`, exports one exact offline fixture per selected preset using the source-tree exporter, blocks external requests, and writes view screenshots and a JSON report under `artifacts/dot-direct-e03-pendulum-presentation/`. Each case is isolated so a hold in one host/viewport does not erase passing results for another.

## Checks actually performed here

- Read R566 E03 plugin/engine/presets, browser stage and fullscreen entry point, standalone host/exporter, canvas ownership/render path, existing E03 presentation/physics evidence, and direct-manipulation mission/protocol through the parent handoff.
- Created an isolated branch based exactly on R566 and committed the audit candidate above.
- Exact GitHub file readback matched the authored script and returned blob `8362d67523cea61f3e25096f251161b9226dc84a`.
- `node --input-type=module --check` against the exact script text: **PASS**.
- Web build, export, browser/file runtime, screenshots, screenshot visual review, Actions, hardware: **NOT_RUN**.

No status in the formal 42-model ledger is changed by this candidate.
