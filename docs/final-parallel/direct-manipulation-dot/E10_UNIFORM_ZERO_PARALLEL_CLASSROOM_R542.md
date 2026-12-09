# E10 — uniform zero-field / parallel-only classroom candidate (R542)

Status: **AUDIT CANDIDATE, NOT YET BROWSER-VERIFIED.** This does not sign E10, change any ledger, or close a preset. Root owns canonical integration and public-run evidence.

## Scope and provenance

- Isolated candidate branch: `cloud/v4-direct-dot-e10-uniform-classroom-r542`
- Exact base: canonical R542 `4e72db33ee4d7bf486f7c26d1e69e48a2a72e94a`
- Script: `scripts/audit-dot-direct-e10-uniform-zero-parallel-r542.mjs`
- Script commit: `f9b24f582a4d441a2d2e3456c80e5aa9f1e24462`
- Scope is only the two safe ideal classroom stocks `uniform-zero-field` and `uniform-parallel-only`.
- No product, engine, host, shared UI, workflow, formal ledger, or Actions file is changed.

Before creating the candidate, the R542 `PRESET_DIRECT_PROGRESS.tsv` blob `8dd02d5179dd85dc21b52cee1741aaf7efec750f` was read. Both target rows are `NOT_RUN / NOT_RUN` for Web/file and remain `OPEN_PRESERVE_EXISTING_EVIDENCE`. Existing E10 evidence is preserved: R506 receipt blob `3f50526b601ff4e7c7dad1855570a84b151c6ba2` documents R503 public run 48190931846 (source `c440384b44f1b93eb03dc182339497e4ffe95c04`, artifact 16230568358) for a **different** `single-loop-biot-savart` current-reversal stock. It does not cover these two presets. Existing E10 engine test blob `13f36849a291d640480be01c9a72e9ea5d54e65b` checks zero-B and parallel-only straight motion in a 0.7 s unit-test step; that source test is reused as prior physics evidence, not rerun or represented as a browser result.

Relevant R542 source pins are embedded in the script, including E10 engine/plugin/presets/spec, the actual Web stage canvas readback, Web parameter panel, standalone E10 canvas/readout and exporter, and the prior E10 audit examples. The script fails closed on pin or authored-input drift.

## Candidate browser contract

For each of the two target rows, run one fresh actual Web page and one independently generated E10 standalone HTML opened at a true `file://` URL with the browser offline. Use the existing parameter inspector only, not synthetic state or simulated pointer events:

1. Assert the exact authored initial values and true `t=0` state from the rendered E10 state dataset.
2. Use the native, schema-valid `vParallel` range control (min −2, max 2, step 0.2), with one trusted keyboard increment from 1.0 to 1.2 m/s. Require actual trusted input evidence, matching control value, and matching E10 rendered state before time advances.
3. Run the real bounded simulation from 0.12 s up to but below 0.65 s, pause it, and compare actual rendered position against the independent straight-line oracle `p(t)=p₀+v₀t`. Verify unchanged velocity/speed/specific kinetic energy and `a=(q/m)(v×B)=0`, plus stable paused time.
4. Record Web/file screenshots, standalone HTML SHA-256/size, report and report SHA-256. Block and report any external network request; fail on page/console errors.

Exact physical expectations:
- Zero field: authored `Bz=0 T, q/m=1 C/kg, v⊥=1.5 m/s, v∥=1.0 m/s`; after the one native edit, `v∥=1.2 m/s`, while `B=0` and `a=0`.
- Parallel-only: authored `Bz=2 T, q/m=1 C/kg, v⊥=0, v∥=1.0 m/s`; after the same valid edit, `v∥=1.2 m/s`, `v×B=0`, and the particle remains in uniform straight motion.
- Both begin at the source-defined uniform-model position `(0.4,0,−1.2) m`. No equipment, measured field, hardware, or real apparatus claim is made.

## Verification state at handoff

- `node --check --input-type=module` on the exact authored script: **PASS**.
- Browser run, Web interactions/screenshots, standalone exports, and file-origin run: **NOT_RUN**. No public Actions workflow was launched.
- Only after root runs the exact pinned script on the public PhysForge runner may its per-host rows be recorded as scoped evidence. Even a scoped pass does not close whole E10, prove 3D ray-picking, or change formal V4 admission.

R547 runs exact unchanged E10 model and hosts. Updated only the current authoritative ledger file hash (both target rows still NOT_RUN). No other stress case or hardware work.
