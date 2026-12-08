# M07 conical-pendulum-rest native geometry audit candidate (R505)

Status: **isolated audit candidate; runtime NOT_RUN; no paired-row or whole-model promotion.**

## Why this row and this gate

At canonical R505 `617a0860824db5cd25ef5d485c64e57971548538`, the exact direct ledger has `mech-conical-turntable` at 2/6 Web and 2/6 file scoped rows, whole status OPEN. The authored `conical-pendulum-rest` stock is NOT_RUN on both hosts. The already-paired `conical-pendulum-steady` (run 48022858306) and `turntable-a-dominant` (runs 48174822741, 48173310313) are deliberately not repeated.

The model source has a real, visible `length` handle on the pendulum segment, owning layer `turntable`, available only at the initial state. It maps the actual pointer position to `pendulumLength` in 0.1 m increments. The missing subgate is an actual geometry edit on the rest-only preset, paired Web and disconnected file://: change L from 1.5 to 1.9 m using the painted native segment, without starting simulation time. Keep the authored angular rate ω=1 rad/s. Independently check the static threshold ωcrit=√(g/L): it changes from √(9.8/1.5)=2.55604 rad/s to √(9.8/1.9)=2.27156 rad/s, remaining above ω. At the new length, the expected state is still a vertical support, T=mg=9.8 N, θ=0, R=0, speed=0, and zero vertical residual. The row must not invent or display a period for this non-rotating equilibrium. This uses only the ordinary ideal classroom preset; no breakout or free-flight case.

## Candidate and ownership

- Isolated branch: `cloud/v4-direct-dot-m07-conical-rest-r505`
- Exact product baseline: R505 `617a0860824db5cd25ef5d485c64e57971548538`
- New audit only: [scripts/audit-dot-direct-m07-conical-rest.mjs](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-dot-m07-conical-rest-r505/scripts/audit-dot-direct-m07-conical-rest.mjs)
- Script commit: `c20f9c710f12356cbad064ad7584e4e71068df95`
- Script blob: `3cc6684548f03aa8b60f8407db5fdf45d00a3c08`
- Scope: one authored stock, actual trusted mouse pointer on the painted length segment, 1440x900 Web and standalone file:// host. It checks pointer capture/release, exact native control synchronization, t=0 lock, rendered pivot/bob geometry, actual T/θ/R/v/threshold readbacks, no period row, external-network isolation, and before/after screenshots with hashes.

The script pins the model plugin, engine, preset, gravity constant, shared transform/picker, both actual canvas hosts, Web readout panel, offline exporter, and visual-audit helpers to their exact R505 blobs. It has passed an exact GitHub read-back and `node --input-type=module --check`. No product or shared UI, workflow, ledgers, or other model files were changed. Export/build, Web/file browser runtime, screenshots, and Actions are **NOT_RUN by this worker**; root must run the candidate on the public runner. Until that occurs, the preset remains NOT_RUN and M07 remains OPEN.