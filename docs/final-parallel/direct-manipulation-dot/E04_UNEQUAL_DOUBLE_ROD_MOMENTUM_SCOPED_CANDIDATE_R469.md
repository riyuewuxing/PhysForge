# E04 unequal double-rod momentum — scoped audit candidate (R469)

## Verification before work

At exact canonical source `908772907e6e63683afbd9cb157bd2cc2eb2442d` (R469), `docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv` blob `bdbfe18fd3ebcf16c756fa96d226d8cf992415eb` marks the authored `unequal-double-rod-momentum` preset `NOT_RUN` on both Web and file, with no run IDs. The model row in `MODEL_DIRECT_PROGRESS.tsv` blob `cfcb7f4fb6c4e9a1fda74676c8fe99f39323a574` remains E04 `OPEN` (6 stocks, 4 paired scoped passes).

This scope selects only the benign ideal unequal-width double-rod classroom case. It does not replay the verified single-rod capacitor/battery or equal-width momentum evidence, and it does not run the separate equal-width constant-force stock. No real apparatus or equipment is involved.

## Candidate harness

- Script: `scripts/audit-dot-direct-e04-unequal-double-rod-momentum.mjs`
- Branch: `cloud/v4-direct-dot-e04-unequal-double-rod-momentum-audit`
- Base: R469 `908772907e6e63683afbd9cb157bd2cc2eb2442d`
- Script commit: `8af53fbffe2312faecde02b5454345f3d6b24a91`
- Script Git blob: `10e33fd9e4b5286b2ae641466475accab84de5d1`
- It pins the R469 E04 plugin, engine and physics specification blobs: `0ca031e5ebb5651f276ed99f52efae72c5a40ee4`, `b2996c6de0c09d216932c87e8a1ba4fbd12cc2d9`, and `f0bcbb6be51c2dde9f038c0cffaaf0980ebf38be`. A changed model source requires inspection before running.

The runner opens the exact stock on built Web and a disconnected single-file copy. It verifies the real initial width ratio, bar positions, velocities, B field, and induced current, then uses the actual rod-2-local scalar editor to change only `mass2` from the authored 1 kg to valid 2 kg. It captures trusted control/input/submit events, requires ordinary 1× playback and a real paused rendered trajectory, compares actual `x₁,x₂,v₁,v₂,I` against an independent analytic solution, computes generalized momentum from the actual rendered velocities, distinguishes it from ordinary mechanical momentum, estimates Joule heat by integrating the actual rendered current samples, and checks kinetic energy plus that heat against the initial energy. It finally uses the real reset control and confirms that the authored 1 kg input returns. Screenshots, exact offline HTML SHA-256, browser/network diagnostics and source SHA/blob provenance are written by the runner. No app state is injected to create the edit or physics result.

## Independent classroom oracle

For the exact authored case after the native `mass2=2 kg` edit:

`m₁=m₂=2 kg`, `L₁=1.2 m`, `L₂=0.6 m`, `B=1.5 T`, `R_\text{tot}=2.5 Ω`, `v₁(0)=4 m/s`, `v₂(0)=0`; incline, friction and external force are zero.

The coupled equations give
`I=B(L₁v₁−L₂v₂)/R_\text{tot}`,
`dv₁/dt=−B L₁ I/m₁`,
`dv₂/dt=+B L₂ I/m₂`,
and `λ=B²(L₁²/m₁+L₂²/m₂)/R_\text{tot}=0.81 s⁻¹`.
Thus `I(t)=2.88e^{-λt} A`,
`v₁(t)=4−3.2(1−e^{-λt})`,
`v₂(t)=1.6(1−e^{-λt})`.
The conserved quantity is
`P_w=m₁L₂v₁+m₂L₁v₂=4.8 kg·m²/s`; ordinary `m₁v₁+m₂v₂` is not the conserved quantity in this unequal-width case. As `t→∞`, `L₁v₁−L₂v₂→0`, giving `v₁→0.8 m/s`, `v₂→1.6 m/s`. These are analytic predictions, not measured browser results.

At exactly 3 s, the independent prediction is approximately `v₁=1.081718 m/s`, `v₂=1.459141 m/s`, `I=0.253546 A`, `x₁=7.502817 m`, `x₂=3.298591 m`, `Q_J=12.700794 J`, and `K=3.299206 J`; `P_w=4.8 kg·m²/s`, while ordinary mechanical momentum is about `5.081718 kg·m/s` versus 8 kg·m/s initially. The predicted energy residual `K+Q_J−16 J` is numerical round-off.

## Verification and remaining gate

- `node --input-type=module --check` on the exact candidate source: **PASS**.
- GitHub readback exactly matches the submitted script.
- Web build, single-file export, browser runtime, screenshot evidence and actual Web/file readbacks: **NOT_RUN by this worker**. No Action launched.
- This is a candidate only, not an E04 or preset PASS. Root should run it on the approved public build/fixture and preserve the actual reports/artifacts before any scoped signoff. The E04 model row remains `OPEN`; other remaining E04 scope is intentionally outside this candidate.


Root R472 corrects candidate browser-side model ID argument and asserts the observed ordinary Reset contract: initial time and geometry reset, edited rod mass preserved. No engine changes, no earlier single-rod or equal-width case replay. Pending exact public verification.
