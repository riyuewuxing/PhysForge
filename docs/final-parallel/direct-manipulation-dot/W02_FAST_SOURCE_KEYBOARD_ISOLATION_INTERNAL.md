# W02 fast double-slit source keyboard and slit isolation

Baseline `7c15d83a0d898798d590fa0aa914c2d84d22672d`; branch `cloud/v4-direct-dot-internal-w02-next`; exact test checkout `c0a9b836bd4994c999950d001a544ed6f20ba2c7`. Product and formal ledger unchanged.

Existing R249 [48081853465](https://github.com/riyuewuxing/PhysForge/actions/runs/48081853465), artifact 16177980471, already demonstrated the actual local fast-double A/λ/c inputs and finite receiver sample. Its `audit-dot-direct-w02-final-gate.mjs` uses input.fill + Apply click. Existing R325/R327 already cover captured double-slit geometry touch and cancellation; neither was replayed here.

This test isolates an additional keyboard path: at t=0, the same fast double-slit stock accepts local wavelength 10→12 through trusted keyboard input and Enter. It requires the displayed and right-panel values agree; slit separation/width, amplitude, speed, solver steps and field time remain finite and unchanged, actual geometry stays valid, and frequency = speed / (12 × 0.05 m). It uses no propagated-wave, conservation, far-field or steady-state claims.

[Public run 48295631742](https://github.com/riyuewuxing/PhysForge/actions/runs/48295631742), job 148274145652, passed both Web and disconnected-file invocations. [Artifact 16279986709](https://github.com/riyuewuxing/PhysForge/actions/runs/48295631742/artifacts/16279986709) includes reports, actual before/draft/after PNGs and standalone HTML; GitHub reports ZIP SHA-256 `8b0f61f3e33ab4b07a6b613dac3edbb62cd7dc672937ccd5024c714429741251` and 2,889,451 bytes. Author has not independently downloaded the ZIP, checked individual report/screenshot hashes, or visually inspected images; keep these independent-review gates open.

No new preset/model count, real hardware, shared UI/Stage/exporter, official acceptance or release. Public runner uses prior sparse exclusion and temporary registry/catalog-only fixture removal.
