# Scoped X01 / E09 / M01 adoption receipt

After explicit approval, `cloud/v4-direct-manipulation-dot` was freshly read as `9a1889381a4c7ec50bb0865dc3697f1e576d0e4b` and advanced, with that exact expected SHA and **no force**, to the validated `c0114fb4bf07b06d05a5c2ea554562c2d7d53ddf`. This was after the 20:35 Beijing status that described staging as not yet adopted. Fresh remote readback is +3/0 and exactly the same five previously approved E09/X01/M01 model paths:

- `simulations/em-lc-rlc-oscillation/plugin.ts`
- `simulations/exp-mechanics-error-lab/compactGraphTicks.test.ts`
- `simulations/exp-mechanics-error-lab/compactGraphTicks.ts`
- `simulations/exp-mechanics-error-lab/plugin.ts`
- `simulations/mech-kinematics-chase/plugin.ts`

All five product blobs match the evidence-only staging receipt [8ca9dc16](https://github.com/riyuewuxing/PhysForge/commit/8ca9dc16107253107a103a38281c40581f003503); N01 `c8ad892c387c344cfce75f1ab6d541c7d2941da8`, all three E02 blobs, and common Web, SDK and B4 export chain were freshly reread unchanged. Both specialty ledgers and the formal visual ledger remain byte-identical:

- `docs/final-parallel/direct-manipulation-dot/MODEL_DIRECT_PROGRESS.tsv`: `734257faa338a3ad857286182efa7541288b1627`.
- `docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv`: `8cf6106b3b33edc3c2ff6920d4d3d972854dcb33`.
- `docs/v4-visual-qualification-ledger.tsv`: `9014c1e2d66138ae44312aade8f78586e7dabfc7`.

Combined proof [public run 48302047997](https://github.com/riyuewuxing/PhysForge/actions/runs/48302047997) / [artifact 16284376212](https://github.com/riyuewuxing/PhysForge/actions/runs/48302047997/artifacts/16284376212) checkout was that **exact** adopted product SHA. 21 pinned blobs matched, Web/File typecheck and Web build passed. The two raw B4 outputs were independently extracted and hashed: `elastic-equal-mass` 2,499,728 B and `inelastic-collision` 2,499,729 B (272/271 B below unchanged 2,500,000 B). No new push workflow was observed on the adopted product SHA.

The three approvals are scoped and leave the visible issues intact: X01 compact paper-tape/ruler crowding and Web explanation overlay, E09 expanded 390×640 editor/diagram cover, M01 initial owner/readout overlap and x/m contact. Original E02 manual and other shared holds are also untouched. No workflow or receipt transferred into target. This adoption changed no other ref. The preceding isolated staging and evidence branches remain separate. No adjustment to count, main, deployment, or release. Individual model staging commits are independently revertible upon later approval.
