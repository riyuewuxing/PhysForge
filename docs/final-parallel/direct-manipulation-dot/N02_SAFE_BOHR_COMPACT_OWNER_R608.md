# N02 safe Bohr compact portrait owner/readability audit (R608)

## Evidence-gap decision

The exact reviewed R608 source does **not** contain a 390×844 portrait owner/readability run for either safe Bohr classroom preset.

- R539's exact script `scripts/audit-dot-direct-n02-photon-responsive-owner-r528.mjs` sets `VIEWPORTS = [[1024,768],[1280,720],[1920,1080],[3840,2160]]`; its verified eight rows are those four sizes × Web/disconnected file. R539 run 48196805334, source `f544d6a2c31f44fbaba237c34b07409399d2b689`, artifact 16233183805. No 390×844 case is present.
- The first safe preset, `bohr-balmer-ensemble-vs-single`, has earlier responsive evidence at desktop sizes in R495 and Web fullscreen checks at 1280×720, 1920×1080 and 3840×2160 in R590. Those receipts do not establish a portrait-width case.
- R608's existing affected-scope retest `scripts/audit-dot-direct-n02-bohr-second-stock-compact-r608.mjs` is only 1280×720, Web only. “Compact” in that test does not mean a 390×844 mobile portrait viewport.

The two permitted, already-approved educational stocks are only:
1. `bohr-balmer-ensemble-vs-single`: authored static n=6 ensemble, photon, 12.09 eV.
2. `bohr-photon-vs-electron-excitation`: authored static n=4 single atom, electron, 12.5 eV.

Existing paired physics/readout results remain reused; this candidate does not re-run them. It does not open/select/exercise Rutherford/scattering, alter a physical input, advance time, or inspect another model/preset.

## Candidate

- Exact base: R608 `dbed54add11842da79690472dd5cf7fa08fddedf`.
- Isolated candidate branch: `cloud/v4-direct-dot-n02-safe-bohr-compact-r608`.
- Script: `scripts/audit-dot-direct-n02-safe-bohr-compact-r608.mjs`.
- Script blob: `e5204e3b2058faacb2351ebd9a4f81ff8c510e5d`.
- Latest script commit before this receipt: `201410367dafce9333a764da7dbb0b26d4ea5c7e`.

The script checks exactly four rows: the two safe stocks × Web/disconnected `file://`, each at the real 390×844 portrait viewport and actual presentation path. It pins the reviewed model/host source, checks the authored safe t=0 state is unchanged on presentation entry, verifies the two native model-owned controls are visible 12px/30px buttons, readable and hit-tested to their own owner, and verifies the actual canvas probe-energy handle and painted `E=12.09 eV` / `E=12.50 eV` labels remain visible, legible and unobscured. It records offline HTML and screenshot hashes. It performs no touch, edit, play, step, reset, physics calculation or mode switch.

## Checks and limits

- **PASS**: isolated branch was created from the exact R608 SHA.
- **PASS**: script was fetched back from GitHub and passed `node --input-type=module --check` (exit 0).
- **NOT_RUN**: Web build/browser, file-origin browser, compact screenshots, export/runtime, public runner/Actions. The candidate is not a runtime PASS; root must run it through the approved public process.
- **NOT CLAIMED**: full N02 direct-specialty acceptance, model signoff, or any formal V4 promotion.
- No product, shared UI, workflow, canonical ledger, main branch, or other contributor's files were modified.
