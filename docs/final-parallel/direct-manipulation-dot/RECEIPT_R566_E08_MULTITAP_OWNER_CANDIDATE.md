# E08 multi-tap stock presentation-owner candidate (R566)

Status: **candidate only; browser execution NOT_RUN by this worker; no presentation or whole-model acceptance claim**.

## Why this matrix is new

The R566 `PRESET_DIRECT_PROGRESS.tsv` keeps both target stock rows OPEN while recording their paired browser/physical scopes:

- `primary-resistor-parallel-users`: paired run `48020091231` (actual local load and independent steady-RMS power result).
- `multi-tap-open-load`: paired run `48196977249`; R541 receipt records the open-secondary voltage with zero current/power and a native winding-ratio interaction on both hosts.

The already-existing responsive matrix does not cover these two stocks. The exact R554 browser runner uses `multi-tap-dual-secondary` (script blob `7840fd1030e2422e9d24fd66b234ad41ba76a75b`). R556 records that same E08 run as normal/UHD pass with compact owner overlap and then model-local compact packing; R559 records the expanded editor hit issue and follow-up for that already-tested dual-secondary stock. These results are reused for shared behavior only, not transferred as evidence for the two distinct preset states.

Evidence reconciled:
- R554 responsive owner run `48200212137`, artifact `16234899613`, documented in `R556_E06_WHOLE_E08_COMPACT_LOCAL_LANES.md`.
- R559 compact expanded-owner issue note: `R559_E08_COMPACT_EXPANDED_EDITOR_AND_LEDGER_AUDIT.md`.
- R541 paired open-secondary evidence: run `48196977249`, artifact `16233802805`, CRC-clean archive; it is physical/native scope, not an all-width owner/fit matrix.
- Exact machine-readable ledger: `PRESET_DIRECT_PROGRESS.tsv` at R566, blob `c7b14e6a8c2aab920cd5ca7cac811253e8de82ed`.

## New narrow candidate scope

Branch: `cloud/v4-direct-dot-e08-multitap-owner-r566`, based exactly on R566 `8d04683d838e7a89cae777d403f14bfd81ad9289`.

Only new files:
- `scripts/audit-dot-direct-e08-multitap-owner-r566.mjs`
- this receipt

The script audits exactly two already-paired, safe ideal classroom multi-tap presets across both Web Stage and disconnected `file://` SingleFile, at 390×844, 1280×720, 1920×1080 and 3840×2160. It checks all eight source-authored topology owner chips for real visibility, label legibility, center hit-test, overlap and proximity to the pinned model/compact-packed anchor; verifies actual model bounds against the Stage safe rectangle or standalone canvas; opens one contextual local editor per stock via a trusted owner click, reads exact native value/state and validity, captures the editor screenshot, then dismisses with Escape. It asserts unchanged camera, parameter/readout frame and (t=0), and never submits a value or toggles a switch.

No physical calculation, physical interaction, playback, camera gesture, hardware/electrical construction/grid operation, product/UI code, workflow, ledger or Actions are included. Existing paired physical evidence is reused without replay.

## Provenance and checks

- Base: R566 `8d04683d838e7a89cae777d403f14bfd81ad9289`.
- Isolated branch: `cloud/v4-direct-dot-e08-multitap-owner-r566`.
- Audit script final blob: `8d9dcdc4589e77fae03fc6dd0b8e85700ac6feae`.
- Initial script-only commit: `4902d341f4da893abc0e2326af49b36672c937e8`.
- ESM syntax: **PASS**, Node exit 0 with `node --input-type=module --check -` against the final committed script text.
- Browser, TypeScript/build, file-origin runtime, screenshots/artifact, and Actions: **NOT_RUN** by this worker; no workflow was created or dispatched. Parent should run this script on the exact public candidate and verify its outputs before accepting any scoped pass.
- Full E08 direct-specialty acceptance remains **OPEN**. Hardware/real-device evidence remains outside scope.

### Pinned product and runner inputs at R566

- E08 plugin: `e41c568f86a8cbc322ca953cca3a1ca9bd955297`
- E08 engine: `bbc7a082c64e241e9f6af63e47b51323abbf34ff`
- E08 presets: `757c491ad6af99a9d036cd39951ed88ebc363ba8`
- E08 owner/anchor tests: `2c3eb9942df183b7ec0ade953b0432450b5acabd`
- Web Stage at R566: `b01ecda1b2867e36848d2717266c0add165ea6d2`
- Direct owner controls: `22abb8effd60bb1a3c5402c2be4dbeeed70a57d9`
- Right control panel: `c5e93d85ab46b2ac8a8898e209e775639122d23e`
- Web CSS: `a50d601152c5f906aef2a2725f907eb4f9eb9ac1`
- SingleFileApp at R566: `c70e31658821766ade463269eca4c23b2eec9ac4`
- Single-file exporter: `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`
- Shared world-to-screen visual kit: `fd2964fd757e77b2473f167a4df79a81a3540832`
- Visual audit helper: `d16be8bfe52288d66dd30804c570b8ebee7d2c45`

The script also pins the R566 ledger, the R541 open-secondary receipt, R556/R559 E08 scope notes and the R552 responsive script so the evidence boundary is explicit and reproducible.

R572 integrates exact reviewed script and runs only the remaining two multi-tap owner branches, not repeating the accepted dual-secondary or the separate four grid cases. Actual runtime dictates certification.
