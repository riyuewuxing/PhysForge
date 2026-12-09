# E07 compact native keyboard frequency cancellation — dual host

Exact tested source `57365e6fdfc89fd36c471ef446d601ddf4fd5756`, baseline `7c15d83a0d898798d590fa0aa914c2d84d22672d`. Public [run 48297551072](https://github.com/riyuewuxing/PhysForge/actions/runs/48297551072), [artifact 16280208939](https://github.com/riyuewuxing/PhysForge/actions/runs/48297551072/artifacts/16280208939), expires 2026-12-23. ZIP SHA256 `43e2aa7d21a8d85ec125513b5d371ddceb2bb069b779bef167d5287a169d91f0`, independently downloaded, CRC and all six image SHA hashes verified. Exact standalone 2,180,363 bytes SHA256 `eb38eba420320297c72684ac15192ffc6174ac353208352c554161818ff5293f`.

390×640 CSS: real Tab reaches 发电机输入 after 17 Web / 10 file presses, Enter opens, Tab selects frequency 2Hz; type 0.5Hz draft then Escape; focus returns to owner. No DOM focus() is used; Web closed its panel first, not a fresh-page end-to-end keyboard start. Both hosts keep 2Hz, t=0, peak 12.5663706144V, RMS 8.8857658763V and zero instantaneous source/load/current/power. Finite mean power 7.8956835209W and flux .1Wb also remain unchanged. Peak/RMS agree with independent ideal full-wave relations; this is renderer telemetry, **not** a verified readable on-screen label or graph visual inspection. No dynamics, real device, real electrical apparatus, other modes, new stock or formal count.

Verified screenshot SHA256:
- Web Tab `77e94bfa9712872857e242bdad52b4ffd8815f1996a46b5f28b6d07110e46d45`, draft `b963b00f7ac1c9d5a453b7ec180b677920378e6b0bb927d401748bb5499fd3ff`, cancel `e54e9134a83b8d3408e67ba9e109a00f504a4d86478c25a88d2fe7a200f04c56`.
- File Tab `31d418a250f847f3d357d5ccbb7b60012e59c6ddc66ec726a116468b752f5acd`, draft `c90f8a8ee4b681ec1432f12784a565755b5bc1a95ae1b78fb5efefa03d81852a`, cancel `a14e7d8baf883e0a9c6f5ed8303a8fbbd6c07706dcd19c82c8e0f2d12277afb7`.

Sparse isolation and temporary registry/catalog fixture passed. Product, shared UI and ledger unchanged.
