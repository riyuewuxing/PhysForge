# N02 Bohr mode-switch keyboard gap, R348

## Scope
- Candidate base: `7975dbf141515f25762eabf163e10341c0d33474` (R348).
- Only the approved classroom Bohr teaching preset `bohr-photon-vs-electron-excitation` is targeted.
- The candidate audit uses both public Web and disconnected `file://` hosts, one actual visible native mode select, and trusted keyboard events to switch the probe from electron to photon while preserving 12.5 eV.
- No product, shared host, UI, physics engine, preset, ledger, or workflow changes are made.

## Evidence reused; not repeated
- At R348, `PRESET_DIRECT_PROGRESS.tsv` records scoped Web and file evidence for the two Bohr teaching presets; full qualification remains open.
- `docs/v4-t07-bohr-population-probe-browser-evidence.json` records run 47208431612 / artifact 15774772680. It provides directional static 1920×1080 comparisons of the two named Bohr presets and their expected readouts, but explicitly is not full visual sign-off or a keyboard/native interaction gate.
- Existing `scripts/audit-dot-direct-atomic.mjs` implements a web/file native painted-energy handle and population-mode audit for `bohr-balmer-ensemble-vs-single`; it does not exercise the second Bohr preset's electron-versus-photon mode switch via keyboard.

## Narrow scientific oracle
For the preset's authored 12.5 eV probe and single-atom n=4 spectrum:
- Independent ground-to-n=3 transition: `13.6(1 - 1/9) = 12.0888888889 eV`.
- In electron mode, the model should reach n=3 and retain `0.4111111111 eV` kinetic energy, without ionization.
- After an actual keyboard-only mode change to photon at unchanged energy, the photon should be transmitted unchanged; it should not be absorbed or ionize hydrogen. The n=4 single-atom spectrum remains three lines and the H-alpha line remains unchanged.

The candidate script records actual DOM selector/readback, `isTrusted` key events (ArrowUp/Down, Tab, Enter), model-rendered state, Web/file screenshots and hashes, file HTML hash/size, and external-request/page-error holds. It does not use state injection or call the hidden param update function.

## Actual test status
- Candidate source added at `scripts/audit-dot-direct-n02-keyboard.mjs`; Node v24 `node --check --input-type=module` passed after the syntax-fix commit.
- **NOT_RUN**: no browser, build, export, screenshot, or runtime evidence has been produced by this worker. A valid scoped pass requires the actual public Web bundle and a standalone file opened offline; the script's HOLD status must be preserved until those real rows pass.
- This candidate is not N02 whole-model acceptance and does not change the official ledger or admission.

## Safety exclusions
No scattering preset, scattering parameter, scattering calculation/optimization, radioactive-source case, apparatus or hardware, S03, deployment, private Actions, or user device is used. Other N02 teaching or out-of-scope rows are not modified.
