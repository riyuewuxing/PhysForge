# E05 Faraday-disk radius audit correction (R444)

**Status: candidate; browser/runtime NOT_RUN from this isolated branch. No product or shared-host files changed.**

## Exact baseline and prior runs

- Candidate branch: `cloud/v4-direct-dot-e05-radius-r444`, based directly on R444 product checkout `db13f317534835908c8ebb8fcb0ccb41a8a0fa5c`.
- The E05 plugin/engine/preset at R444 remain:
  - plugin `0b133ef0c2bb1df8d352757fbb8baaa8de605481`
  - engine `8a25417bbd57efabf1ca42831a8bef71b46bab6a`
  - preset `d1474c626afb971d2b800ecaab698aae1f0be2e9`
- R414 Web runner `48173374841` (artifact `16222134509`, sha256 `4edd8d0513138a0c6bdb031345ac7b3e1a3467cb2b5814f9515d8cd457c1dddc`) and R417 Web runner `48174276742` (artifact `16223433622`, sha256 `3627411b42f230433e238d4520b1e113e69396b061d0af6aa3137a9d39531278`) both completed the scoped Web build and single-file export, then failed identically in Web and offline hosts before any pointer gesture. Job logs show `page.waitForFunction: Timeout 15000ms exceeded` at `openFixture` line 143, followed by the outer “both independent hosts run before parity” failure. The runs did not reach screenshots, hover, capture, drag, or physics assertions. Artifact downloads were retrievable but not inspectable within this thread’s Library scope; no visual result is claimed.
- The independent R417 receipt `RECEIPT_R417_SCOPED_RUNNER_REPAIRS.md` correctly identifies the prior coordinate-remapping problem and the candidate already recalculates client coordinates from the current published viewport on each trusted pointer move.

## Root cause confirmed from exact R444 sources

This timeout is an audit precondition bug, not evidence of a product failure:

- At R444 the Web `SimulationStage` publishes `wireRendered` with `mode`, `magneticB`, `loopSizeL`, `omegaRadS`, and observables, but not `resistanceR` (`apps/web/src/components/SimulationStage.tsx`, source SHA `8033019db7d1ec72382979e3f83303f9e10b43b1`).
- The disconnected `SingleFileApp` snapshot is likewise constructed without `resistanceR` (`apps/singlefile-exporter/src/SingleFileApp.tsx`, source SHA `aa86241dcc7a2c46fa2d3a5ee7c6dfc217e6bb81`).
- The original runner waited for `d.resistanceR === 0.4` in that actual snapshot and then asserted the same absent property on `stock`; because `undefined !== 0.4`, both hosts necessarily time out before testing the handle.

## Narrow audit correction

New script: `scripts/audit-dot-direct-e05-faraday-disk-radius-r444.mjs` (only test harness). It removes the unsupported `wireRendered.resistanceR` expectation and verifies the actual authored resistance through the existing host-native parameter controls (`param-slider-resistanceR` Web, `sf-param-resistanceR` file). After the radius drag it checks the same control remains at 0.4 Ω. It retains the independent low-voltage disk equations, the actual t=0/no-history conditions, trusted native pointer/capture checks, Web/file parity, and the R417 per-move camera-aware coordinate remapping. The E05 product/plugin, shared UI, workflows, formal ledger, and prior evidence remain untouched.

## Checks actually performed

- Node ESM syntax check for the exact candidate script: **PASS**.
- Web/file runtime, browser screenshots, actual pointer/capture, physical readbacks, and Actions for this candidate: **NOT_RUN**.
- No product defect is established by R414/R417; only the candidate audit’s unsupported readback precondition is established. Root must run the exact candidate script against an exact built R444-derived checkout before considering any scoped pass.
