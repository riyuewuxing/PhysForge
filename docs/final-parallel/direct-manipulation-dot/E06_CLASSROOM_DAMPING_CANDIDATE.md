# E06 classroom damping direct-scalar audit candidate (R414)

**Status: isolated audit candidate only. This is not product acceptance or full E06 closure.** The browser and disconnected-file runs are `NOT_RUN`; no product, shared UI, host, ledger, workflow, or release files were changed.

## Baseline and prior evidence

- Repository: `riyuewuxing/PhysForge`.
- Candidate branch: `cloud/v4-direct-dot-e06-damping-scalar-r414`.
- Exact base: R414 `7ee72a239f4e801e2c3efa235d702a1ec0668e0f`.
- Mission: `docs/final-parallel/direct-manipulation-dot/MISSION.md` (`162f76ed669f730ba518f4a67b97b14fbf967c5a`); HANDOFF `c75f974353d7b2e4eb34aeb38dc6682fa9433ca0`; source survey `docs/final-parallel/integration/DIRECT_MANIPULATION_PLAN.md` (`167a50d76f50c4cecb8e90c14446b5dcd0fc3010`).
- At R414, the per-preset ledger records `eddy-solid-vs-slotted-pendulum` and `eddy-zero-damping` as Web/file `NOT_RUN`. The two separate vortex stocks, `betatron-vortex-acceleration` and `outer-region-1overr-decay`, are already `SCOPED_PASS` in run `48019719015`; this candidate does not repeat them.
- Existing `scripts/audit-dot-direct-eddy.mjs` covers the two `betatron-vortex` stocks and their field/force oracle, initial-only gate, and Web/file run. It does not exercise `eddy-damping-compare`. The candidate chooses exactly one remaining nonzero-damping classroom preset, leaving `eddy-zero-damping` untouched.
- R414 source pins (canonical branch blobs were checked against this baseline):
  - E06 plugin `90a3b60a156e9930782d8bf528515bdfc60236d2`
  - engine `2ff2d9fe5ac5a3b1d95369c8b2766b983157defd`
  - presets `e52f5a8645c13ce93680733e958f8f12a548490d`
  - Web stage `9b0a6ba349bfae3189a00fd85a12ae50b31bb763`
  - disconnected host `a57f7e5b3e1762ed8d66df25ca39276a01783fa3`
  - progress ledger `3c3bcf9c7697973cdc9e56d61e43a9acb68c6de2`

## Exact scope and independent physical oracle

The harness `scripts/audit-dot-direct-e06-classroom-damping.mjs` targets only `eddy-solid-vs-slotted-pendulum`: idealized 1 kg specific-energy teaching comparison, `L=1.0 m`, `θ₀=35°`, authored `γ_s=2.4 s⁻¹`, `γ_l=0.06 s⁻¹`. It proposes one genuine object-local scalar edit, solid-board `γ_s: 2.4 → 1.6 s⁻¹), using the visible native local-control button and keyboard/form entry. It checks a rejected 4.2 s⁻¹ value, exact inspector readback, unchanged slot coefficient and initial conditions, the local button's visible center hit-test, and trusted pointer/keyboard/submit events.

The reference is independently integrated at the actual paused time (not an assumed duration) using RK4 with a 0.25 ms maximum step:
- θ̇=ω
- ω̇=−(9.8/L)sin(θ)−2γf(θ)ω
- ẊQ/m=2γf(θ)L²ω²
- f(θ)=1 for |θ|≤0.35 rad, 0.05 for |θ|≥0.45 rad, and the source-defined smooth transition between.

Each Web and real `file://` run independently checks both pendula's angle, angular speed, mechanical energy, and dissipated heat against that oracle; the model's energy-plus-heat residual; the expected lower-energy/higher-dissipation solid-board comparison; and separate initial-only controls/reset behavior. It records page/canvas screenshots and SHA-256 values. Motion is sampled only in a short, ordinary-speed ~2 s window. No real magnets, physical apparatus, hardware, or construction procedures are represented.

Run after the public Web build:
```sh
node --check scripts/audit-dot-direct-e06-classroom-damping.mjs
node scripts/audit-dot-direct-e06-classroom-damping.mjs both
```
Use `web` or `offline` to run one host only. The offline fixture is exported locally from this exact checkout. The script expects the runner's build and the existing `visual-audit.mjs` browser helpers; it does not trigger Actions.

## Work actually done and remaining

- Read the mission, handoff, 42-model source survey, R414 ledger, exact E06 plugin/engine/presets, Web/standalone host, and prior E06 audit script.
- Node syntax check of the candidate script: **PASS** (`node --input-type=module --check`, stdin).
- Candidate is isolated from product/UI/ledger/workflows.
- Web build, Web/browser execution, offline `file://` execution, screenshots, physical readbacks, public runner/Actions, and hardware tests: **NOT_RUN** here. Root must run this exact candidate against a publicly built, SHA-pinned artifact and verify archived evidence before any status promotion.
