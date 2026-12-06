# Codex Luna 02 — isolated integration preparation

## Scope and source

- Repository: riyuewuxing/PhysForge (visibility verified public).
- Source checkpoint: 45094922fad6835d3fa49b5b915e5a121c963d5c.
- Delivery branch: cloud/v4-final-codex-luna02.
- Product scope: stse-em-launch-regen-brake presets ev-pure-em-regen-brake and ev-blended-regen-mech only.
- Product files changed: none. No launcher physics, excluded mode, shared product component, or shared acceptance ledger was changed.
- The isolated civilian archival receipt reports all five model file blob IDs unchanged at the source checkpoint. The scoped E2E harness checks those same five IDs before it will open a browser.

## Evidence inventory

See codex-luna02-evidence-inventory.json for sanitized counts and artifact identifiers.

The archived receipt reports three online energy readouts and six offline readouts for the two civilian presets. The online run is recorded as successful; its reported energy-ledger residuals are approximately 2.91e-10 J, 2.99e-8 J, and 2.91e-11 J. The receipt reports offline maximum speed error 1.47e-12 m/s and energy-channel error 1.72e-8 J. A metadata check found the offline workflow run itself concluded failure, while its cited job concluded success and is labeled as a 43-slice offline size/extra-load gate. I therefore record those six readouts as historical receipt data only, not a newly isolated offline result or strict sign-off.

The latest qualification row remains HOLD: visual review is pending, actual state/geometry is partial, native initial/late review is pending, controls are unbound, and the complete blended-stop timeline is pending. Strict status is 0/2.

## Isolated browser entry points

The non-product scripts select only the two allowed preset IDs and only the requested base path:

- Root: node scripts/parallel-luna02/e2e-root.mjs
- GitHub Pages subpath: node scripts/parallel-luna02/e2e-subpath.mjs

Set PF_E2E_ORIGIN to an already-running, isolated server for this checkout. The scripts do not start a server or build the app. Optional screenshots go to PF_E2E_EVIDENCE_DIR. They block external HTTP requests, require the selected app model ID and exact preset values, and stop if the five civilian source blobs differ from the archived evidence. Each route defines two browser cases, four total.

Example commands, once server isolation is established:

    PF_E2E_ORIGIN=http://127.0.0.1:4173 node scripts/parallel-luna02/e2e-root.mjs
    PF_E2E_ORIGIN=http://127.0.0.1:4173 node scripts/parallel-luna02/e2e-subpath.mjs

## Gate state

- E2E script syntax: 3/3 checked with node --check.
- Browser execution: root NOT_RUN, subpath NOT_RUN; no confirmed isolated app server was available.
- Current-source native/export and file-URL replay: HOLD / NOT_RUN.
- Whole repository typecheck, test, verify:packs, verify:scenes, verify:vault, build, and existing whole-suite visual/subpath audit: NOT_RUN. Those gates are not replaced by these scoped scripts.
- GitHub Actions: no run triggered. No build artifacts were created on Actions.
- Before persisting the branch update, the repository was rechecked as public, changed paths matched zero push workflows on this branch, and the branch had zero Actions runs. No runner was selected or invoked.

## Remaining work

1. Establish a server whose model loader is isolated to the selected civilian model before running the two route checks.
2. Capture and inspect browser originals for both presets at root and subpath, including the risk viewports required by the contract.
3. Record the blended preset's real first stop near 6.166 s, including before/after state and no reversal, current, or energy drift.
4. Review actual initial and late native exports and close glyph/size issues.
5. Promote neither preset until the remaining A–G evidence is complete. Preserve the broad release gates for the authorized integration owner.
