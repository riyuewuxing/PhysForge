# E03 CRT static classroom candidate — Round 11

Status: **candidate only; no browser run, artifact, or acceptance claim has been produced by this author.** This records a narrow static host/presentation check for three already-listed classroom CRT stocks.

## Scope and safeguards

- Model: \`em-ac-field-oscilloscope\`, mode \`oscilloscope-lissajous\` only.
- The script selects the authored stock and reads the native input values and actual \`acRendered\` state at \`t=0\`. It takes one screenshot per stock/host and, on file-origin, checks the visible classroom status/boundary readout.
- No numeric field is edited, no handle is dragged, and playback/step/time advance are never invoked. It makes no claim about real CRT/electron-gun/deflection-plate hardware.
- \`crt-screen-miss\` is explicitly **only the static t=0 center-lit stock depiction**. Its advertised quarter-period miss remains **NOT_RUN**; no phase/time is advanced.
- These are presence/presentation observations only. They do **not** satisfy the paired direct manipulation criterion and do not close E03.

## Authored rows

| Preset | Expected t=0 state | Boundary |
|---|---|---|
| \`crt-plate-contact\` | \`beamStatus=3\` (Y plate), beam off, no screen coordinates | Static initial Y-contact state only |
| \`crt-screen-miss\` | \`beamStatus=0\` (lit) at \`(0,0)\` | The actual T/4 screen-miss event remains NOT_RUN |
| \`crt-no-acceleration\` | \`beamStatus=1\`, beam off, no screen coordinates | Static no-acceleration boundary; no fictitious spot |

The expected values are based on the authored preset parameters and the model's t=0 state construction, not on a new physical run. A public runner must verify them before any scoped static result is recorded.

## Pinned provenance

- Requested product starting point: \`24ed36e33f10c5754b6c6fae85c1391ae2f04758\` (R714).
- Presets: \`simulations/em-ac-field-oscilloscope/presets.ts\`, blob \`b1fe169f3fc8e9373c69798a60bc2773f11f9f86\`.
- Engine: \`simulations/em-ac-field-oscilloscope/engine.ts\`, blob \`5265987e9a0f1d51e138502e885f01e991d407d0\`.
- Drawing/status labels: \`simulations/em-ac-field-oscilloscope/plugin.ts\`, blob \`9ff419a6669e19f75ec71fcb6eb5e47d49fd5a93\`.
- Web host: \`apps/web/src/components/SimulationStage.tsx\`, blob \`93f8643189ac67289b023a465b6768d25eb6dd9b\`.
- File host: \`apps/singlefile-exporter/src/SingleFileApp.tsx\`, blob \`74c22781c93337dca066b22ae2c88192dfdc5e59\`.
- Existing helper: \`scripts/visual-audit.mjs\`; existing CRT fixture default: \`artifacts/direct-offline-html/e03-crt.html\`, overridable by \`PF_E03_CRT_OFFLINE_HTML\`.

## Candidate execution

From a public runner with the required dependencies and artifacts:
\`\`\`sh
node scripts/audit-dot-direct-e03-crt-static-r11.mjs both
\`\`\`
This candidate creates six host/preset screenshots and JSON observations. It does not run or invoke GitHub Actions itself. Until a root-owned public run verifies the output, all browser/file evidence remains NOT_RUN.
