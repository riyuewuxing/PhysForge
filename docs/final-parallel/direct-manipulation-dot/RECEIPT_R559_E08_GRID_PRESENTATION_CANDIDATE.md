# E08 grid presentation-owner candidate (R559)

Status: **candidate only; browser execution NOT_RUN here; no acceptance claim**.

## Scope

This isolated candidate adds only:

- `scripts/audit-dot-direct-e08-grid-presentation-owner-r559.mjs`
- this receipt

It covers the four already-paired, ideal classroom `long-distance-grid` stocks on both the Web Stage and disconnected `file://` SingleFile host, at CSS viewports 390×844, 1280×720, 1920×1080, and 3840×2160. It does not edit product/UI source, shared components, workflows, formal ledgers, or Actions.

The only local direct-control groups in this mode are:

| Owner group | Label | Native fields | Required layer |
|---|---|---|---|
| `e08-grid-generator` | 发电机输入 | `sourceU0`, `genPowerKw` | `topology` |
| `e08-grid-line-resistor` | 输电线电阻 | `lineResistanceR` | `topology` |

Four source-paired stocks are used without alteration:

| Preset | U₀ | Requested power | k₁ | Rline | Scope |
|---|---:|---:|---:|---:|---|
| `high-voltage-10x-vs-20x` | 250 V | 100 kW | 20 | 20 Ω | feasible teaching comparison |
| `grid-10x-reference` | 250 V | 100 kW | 10 | 20 Ω | feasible comparison reference |
| `grid-infeasible-request` | 100 V | 200 kW | 5 | 50 Ω | invalid/no operating point |
| `grid-zero-power` | 250 V | 0 kW | 20 | 20 Ω | valid zero-flow/undefined efficiency |

## Candidate checks

The audit script builds one isolated SingleFile fixture, selects each exact authored stock via the host’s real preset control, and records all 32 Web/file × preset × viewport rows. Per row it checks:

- exact preset parameters and (t=0);
- exactly the two visible applicable owner groups, real button hit-testing, label clipping, overlap, and proximity to the source-authored anchor;
- native number-input value, min/max/step, required/validity, with editors opened and dismissed without submitting;
- actual rendered model bounds projected through the measured camera into the host canvas safe area;
- for the infeasible request, invalid-frame omission of actual measured quantities and canvas labels that identify request/no-workpoint without painting measured output labels;
- for zero power, actual zero-power observables, omitted undefined efficiency fields, and disclosure of undefined efficiency without a numeric efficiency label.

The script stores screenshot SHA-256 values, canvas text traces, actual frame/view readbacks, source pins, and host errors under `artifacts/dot-direct-e08-grid-presentation-r559/`.

## Reused / excluded evidence

Existing E08 physical evidence is reused, not repeated:

- run `48198484765`, artifact `16234163891`
- run `48196977249`, artifact `16233802805`

This candidate does not validate transformer equations, high-voltage hardware, electrical construction, power-grid operation, camera gestures, nor the full A–G model gate. Full E08 acceptance remains **OPEN**.

## Provenance and checks

- Base: canonical R559 `490b227fb46d8a6813340a0114b129457f6031ec`.
- Isolated branch: `cloud/v4-direct-dot-e08-grid-presentation-r559`.
- Candidate script commit: `c8fa611ee6e10faab2be840f18ab711323e3273d`.
- ESM syntax: **PASS**, `node --input-type=module --check -` using the committed script text.
- Browser, build, offline-file, screenshot, Actions, and physical runtime execution: **NOT_RUN** by this worker. The parent must run the candidate against the current public Web build and inspect the resulting artifacts before accepting this scoped gate.

### Pinned source at R559

- `simulations/em-transformer-grid/plugin.ts`: `e41c568f86a8cbc322ca953cca3a1ca9bd955297`
- `simulations/em-transformer-grid/engine.ts`: `bbc7a082c64e241e9f6af63e47b51323abbf34ff`
- `simulations/em-transformer-grid/presets.ts`: `757c491ad6af99a9d036cd39951ed88ebc363ba8`
- `simulations/em-transformer-grid/directScalarGroups.test.ts`: `2c3eb9942df183b7ec0ade953b0432450b5acabd`
- `apps/web/src/components/SimulationStage.tsx`: `43f77395234a3bdb571c3477398b4ff2d3c4c285`
- `apps/web/src/components/DirectScalarControls.tsx`: `22abb8effd60bb1a3c5402c2be4dbeeed70a57d9`
- `apps/web/src/components/RightControlPanel.tsx`: `c5e93d85ab46b2ac8a8898e209e775639122d23e`
- `apps/web/src/index.css`: `a50d601152c5f906aef2a2725f907eb4f9eb9ac1`
- `apps/singlefile-exporter/src/SingleFileApp.tsx`: `17ba8478d8d4fa1bd1b91c08e1475a0bc3332cbf`
- `apps/singlefile-exporter/export.mjs`: `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`
- `packages/sim-sdk/src/visualKit.ts`: `fd2964fd757e77b2473f167a4df79a81a3540832`
- `scripts/visual-audit.mjs`: `d16be8bfe52288d66dd30804c570b8ebee7d2c45`

R567 integrates exact actual evidence candidate, re-pinned for reviewed E08 camera / M08-only shared adapter changes. This does not recreate previously accepted RMS physics. No runtime count until the archive is verified. Already verified multi-tap compact and camera evidence remain independently recoverable.
