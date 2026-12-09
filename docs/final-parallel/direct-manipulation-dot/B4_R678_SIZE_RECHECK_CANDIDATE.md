# B4 R678 two-file portable size recheck candidate — NOT RUN

## Why a new check is needed

The R625 evidence index records the prior successful public R624 envelope check:
- Run: [48211451362](https://github.com/riyuewuxing/PhysForge/actions/runs/48211451362), source `be0ca7a5535979845f12b6276892b7f1b536f1a4`, artifact 16240209664.
- Exact two approved B4 HTML files: `elastic-equal-mass` 2,499,334 bytes and `inelastic-collision` 2,499,335 bytes. Hard cap: 2,500,000 bytes (decimal; unchanged).
- R624 explicitly pinned the old shared `SingleFileApp.tsx` adapter blob `1491b3c5ae0c6b81035507f8af222eb009866602`. Its workflow/artifact are successful but do not cover the current adapter.
- At R678 `dfcae241e81ef5a60a2e1b0565b6570f842502b6`, the exact adapter blob is now `74c22781c93337dca066b22ae2c88192dfdc5e59`; exporter remains `0e8099e5bec793ccf75c72a2d57f983a6eec17bc`.
- The public artifact inventory at check time had no later B4 envelope artifact after R624. R622 failed with the prior adapter pin; it is not current proof.

## Candidate harness

`scripts/audit-dot-direct-b4-offline-envelope-r678.mjs` exports only model `builder-mechanics-lab` with these two previously approved classroom presets:
1. `elastic-equal-mass`
2. `inelastic-collision`

It pins the R678 adapter and exporter blobs, makes exactly those two export calls, writes only those two HTML outputs plus a JSON receipt under `artifacts/premerge`, records each actual byte count and SHA-256, and fails if either output exceeds 2,500,000 bytes or if extra HTML files appear. It uses no browser, physics interaction, playback, parameter edit, or non-B4 export. No product, engine, shared UI, workflow, or ledger is changed by this candidate.

## Status

Candidate only. No runner/export/browser was launched by this worker; actual current-adapter sizes and hashes remain NOT_RUN and must be recorded by the root's public-runner execution. No pass or closure is claimed.

Isolated branch: `cloud/v4-direct-dot-b4-envelope-r678`, based exactly on R678. Candidate files only.
