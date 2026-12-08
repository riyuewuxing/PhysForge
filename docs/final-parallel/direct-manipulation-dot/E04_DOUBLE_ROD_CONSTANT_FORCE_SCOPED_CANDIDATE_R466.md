# E04 double-rod constant-force — scoped audit candidate (R466)

## Verification before work

At exact source commit `9f0bfcf75ec32a4d89b5c93d7b706038d55060ec` (R466), `docs/final-parallel/direct-manipulation-dot/PRESET_DIRECT_PROGRESS.tsv` blob `34a27b7f39cda639b33e40fde820fe529b8e1b03` marks the authored `double-rod-constant-force` stock `NOT_RUN` on both Web and file, with no run IDs. The E04 model row in `MODEL_DIRECT_PROGRESS.tsv` blob `029763ff43142d413c5bd4622ae1dcbdc5a41698` remains `OPEN` (6 stocks; 4 paired scoped passes).

Existing E04 evidence is preserved and not replayed: the ledger already records paired single-rod capacitor/ideal-capacitor checks and the separate unequal-width double-rod momentum row. This candidate selects only the previously unrun equal-width constant-force double-rod preset; it does not touch the single-rod capacitor/battery cases or the unequal-width momentum case.

## Candidate harness

- Script: `scripts/audit-dot-direct-e04-double-rod-constant-force.mjs`
- Branch: `cloud/v4-direct-dot-e04-double-rod-constant-force-audit`
- Base: R466 `9f0bfcf75ec32a4d89b5c93d7b706038d55060ec`
- Script commit: `75b0fa22e3c713b9801d6278dc6f1ce229f8307c`
- Script Git blob: `e123f97d3aa60e69f1741169fbb2211241daa453`
- It pins R466 E04 plugin, engine and physics specification blobs: `0ca031e5ebb5651f276ed99f52efae72c5a40ee4`, `b2996c6de0c09d216932c87e8a1ba4fbd12cc2d9`, and `f0bcbb6be51c2dde9f038c0cffaaf0980ebf38be`. A changed E04 source requires review before running.

The harness covers the exact preset on built Web and a disconnected single-file copy, verifies the actual initial equal-width, horizontal, frictionless two-rod state, then uses the visible rod-1 local control and native valid input to change only the external force from the authored 6 N to 8 N. It requires ordinary 1× playback, actual advancing/pause readback, the native reset back to the authored 6 N stock, a trusted control/input/submit trace, page/console/network checks, and screenshot plus exported HTML hashes. It checks the rendered `x₁,x₂,v₁,v₂,I` against an independent closed-form finite-resistance solution at the actual paused time. It adds no production/UI/ledger change and performs no physical apparatus operation.

## Independent classroom oracle

For the exact stock values `m₁=2 kg`, `m₂=1 kg`, `B=1.5 T`, `L₁=L₂=1 m`, `R_\text{tot}=1.5+0.5+0.5=2.5 Ω`, zero incline/friction and native-edited `F=8 N`:

`I=BL(v₁-v₂)/R_\text{tot}`,
`a₁=(F-BLI)/m₁`,
`a₂=BLI/m₂`,
`λ=(BL)²(1/m₁+1/m₂)/R_\text{tot}=1.35 s⁻¹`.

With `d∞=F/(m₁λ)`, the independent solution is
`v₂=a[t-(1-e^{-λt})/λ]`,
`v₁=v₂+d∞(1-e^{-λt})`,
`I=(BL/R_\text{tot})d∞(1-e^{-λt})`,
where `a=F/(m₁+m₂)`. Position, cumulative Joule heat and external work are independently derived in the script. It also trapezoid-integrates the actual rendered current samples to estimate product-path Joule heat, compares that and force-times-rendered-displacement with the analytic solution, and checks the measured kinetic-energy plus integrated heat against measured external work. At exactly 3 s, these equations predict approximately `v₁=8.970447 m/s`, `v₂=6.059106 m/s`, `I=1.746805 A`, `x₁=15.744113 m`, `x₂=7.811773 m`; these are predictions, not measured product/browser data.

Initially, `I=0`, so rod 1 accelerates at `F/m₁=4 m/s²` and rod 2 at zero; the shared asymptotic acceleration is `F/(m₁+m₂)=8/3 m/s²`, with `I→1.777778 A`. The test explicitly treats these as a finite-time approach to a limit, not an exactly reached finite-time steady state. Independent analytic energy accounting checks `ΔK+Q_\text{Joule}=W_\text{ext}`; the predicted residual at 3 s is numerical round-off only.

## Verification and remaining gate

- `node --input-type=module --check` on the exact candidate source: **PASS**.
- GitHub readback exactly matches the submitted script.
- Public Web build, single-file export, browser execution, screenshots and actual Web/file readbacks: **NOT_RUN by this worker**. No Action launched.
- The script is a candidate audit only. Root should run it on the approved public build/fixture and preserve the true report, screenshots, HTML digest and source provenance. Do not mark this stock or E04 as passed before verifying that run; E04 remains `OPEN`.
