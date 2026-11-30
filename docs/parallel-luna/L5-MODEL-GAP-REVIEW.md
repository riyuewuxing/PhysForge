# L5 — Six-model gap review

Date: 2026-11-30  
Branch: `local/luna-v4-parallel-20261130`  
L5 T0: `2026-11-30T16:48:25.0253079+08:00`  
L5 T1 (evidence review complete): `2026-11-30T17:08:16.4628295+08:00`  
Candidate reviewed: L1 frozen code SHA `60c2980db2a98119cb060679e01f605cdb7f604b`  
L5 substantive review freeze SHA: `502ea58e87e9bca863eb4db84382c42a04a2cff5`.

## Scope and decision

This review is limited to Luna's six assigned model directories. The 43×8 L1 matrix reports all six as `PASS` for physics and textbook dimensions; the uncovered row dimension was classroom presentation for five models. E05's existing `PASS` comes from the shared lesson-flow suite and explicitly does not claim an individual model review. I manually reviewed the original candidate screenshots listed below and did not repeat the completed six-model test suite.

No model-specific physics or content defect was found that Luna can safely change within the current ownership map. No production model file was changed. The E10 formula-card obstruction is preserved as a C-line/shared-stage handoff. The C01/F10 `rolling-energy` width failure remains C-line-owned and is not modified or re-tested here.

## Screenshot review

All listed screenshots are present in the L1 evidence directory, and their actual byte size/SHA256 match `artifacts/local-delivery/L1/60c2980/evidence-index.json`. The relevant online/offline run manifests identify source head `60c2980db2a98119cb060679e01f605cdb7f604b`.

| Model | Screenshot (local artifact path) | SHA256 | Review outcome |
|---|---|---|---|
| E05 `em-wireframe-rotation` | `screenshots/offline-full/H34_E05_offline_disk.png` (1440×900) | `b67bfc023ac8e9ec9ab496f07d14cd461193d32c23c08eb275bd52015bf05d1f` | PASS supplemental desktop read-through: disk, flux presentation, controls and scope are legible; no visible label collision. |
| E02 `em-capacitor-millikan` | `screenshots/e02-focus/V3_E02_oil_projector_formula_visible.png` (1024×768) | `c90b80032e25f86a60e8c6edb148b2465094ea9bc60ed3c1e52184b63b1343b0` | PASS supplemental projector read-through: formula rows and numeric values are visible; the original focused audit also recorded no DOM formula overflow. |
| E10 `em-3d-magnetic-fields` | `screenshots/online-full/E10_04_fullscreen_3d.png` (1440×900) | `e724b17ea26755fcd478d52dc975e44b82c6183a2f2d5cad0120723c043cb0b1` | CONDITIONAL: 3D coil, field lines and particle path are visible, but the formula card covers part of the right-side field. This is a known shared-stage presentation issue for C line; no Luna model edit. |
| F04 `modern-rutherford-bohr` (matrix code N02) | `screenshots/offline-full/H48_F04_offline_bohr_projector.png` (1440×900) | `c1cef0768a94a777521b2d9941e153109839ca207a30bbec8e163fe227a9212b` | PASS supplemental desktop read-through: energy levels, transition labels, spectrum and controls are distinguishable; no visible label overlap. Existing L1 evidence additionally covers 1024×768 and 1920×1080 probe states. |
| B1 `builder-composite-em-field` | `screenshots/b1-focus/V3_B1_workbench_projector.png` (1440×900) | `a290925f9e76e070daf4ecd15fd7bcdd41c73782dc14902309d394226a4b26f3` | PASS supplemental desktop read-through: trajectory, axes, controls and scope are readable; vector annotations approach the lower-left canvas edge but do not overlap in this capture. |
| W02 `wave-2d-ripple-fdtd` | `screenshots/offline-full/H41_W02_offline_fdtd-double-slit-fast.png` (1440×900) | `e84cdafebaa102c313d7d3f7b7df42c251e76c2a839b08abbd73ba9ed54243f2` | PASS supplemental desktop read-through: double-slit wave field, slit labels, screen profile and values are legible. Layout is dense; no visible label collision or value/explanation conflict in this capture. |

The supplemental outcomes are image-level observations, not updates to the frozen matrix. Narrow-screen/model-specific classroom checks remain `NOT_RUN` where the existing evidence does not contain a narrow viewport. The listed evidence paths are ignored local artifacts and are retained in place.

## L1 provenance discrepancy found during L4/L5 audit

The L1 matrix and evidence index files themselves match their recorded hashes. However, the E02 `pluginInventory.evidence` entry in the frozen matrix is stale: it records `simulations/em-capacitor-millikan/plugin.ts` as 17,563 bytes / SHA256 `51b474298aeb8e0e88f4c9879c61786c23f43c5308ca6335bce04905f5bb39be`, while the same file at the frozen L1 candidate (unchanged since that SHA) is 17,733 bytes / SHA256 `20d50d13fbf45d89943b14c775fbd6833e310cd68197cf5d81661d2404e0cc21`. The other plugin/preset inventory files for these six rows matched the current candidate bytes and hashes.

This is an inventory-provenance defect, not a missing screenshot or a failed E02 formula test: the focused E02 and full online manifests record the frozen candidate SHA, and the selected E02 screenshot's evidence-index entry matches its actual bytes and SHA. The matrix's `pluginInventory` was inherited from the historical row instead of being refreshed for the candidate. The immutable L1 matrix and index are left untouched; this correction is documented here so C line and reviewers do not treat the stale E02 source hash as candidate provenance.

## Work and validation record

- Reviewed only the existing screenshot/readability evidence; no model test, full audit, typecheck, build, or visual-audit command was rerun because no relevant production file changed and L1 already passed its targeted suites.
- Checked all six selected screenshot files against the L1 evidence index: all six match exactly.
- Checked the six rows' plugin/preset inventory source hashes: 11 of 12 entries match; only the stale E02 plugin entry differs as detailed above.
- Reviewed `git diff 60c2980..HEAD -- simulations`: changes after the L1 freeze are confined to Luna reference tests; the six model implementation files have not changed.
- No new credential or personal data was added; this document contains only repository-relative paths, public commit IDs, local evidence hashes, and review observations.

T2 (handoff completion and remote verification): `2026-11-30T17:10:19.7044739+08:00`. `git ls-remote` confirmed the independent Luna branch at `502ea58e87e9bca863eb4db84382c42a04a2cff5`. This time records completion before the terminal time-record follow-up commit. No C-line-owned files were edited.
