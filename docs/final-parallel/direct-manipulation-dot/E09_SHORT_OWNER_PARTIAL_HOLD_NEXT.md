# E09 short-view partial owner relocation — remaining visual HOLD

## Finding and exact provenance

Baseline `7c15d83a0d898798d590fa0aa914c2d84d22672d`; public baseline [run 48298128055](https://github.com/riyuewuxing/PhysForge/actions/runs/48298128055), [artifact 16280302527](https://github.com/riyuewuxing/PhysForge/actions/runs/48298128055/artifacts/16280302527), ZIP SHA256 `ac269b91b350b35a0103cc0e3eaa6ccb005b6a87634dddbdaa06d72832450e7e`, CRC verified. Actual Web zero-source and file detuned 390×640 originals show the E09-local “电振荡参数” button obscuring actual i/q/uC readouts. Zero-source Web visibly says “无可测周期 · 零信号未发生过零”; no false-period claim was established.

Candidate exact test source `b8871713c21d3f447f91ae7dcac692e6c9490788`: E09 plugin only opts in to move this owner up when canvas width ≤500px; normal canvas retains original coordinates. [Public run 48300087207](https://github.com/riyuewuxing/PhysForge/actions/runs/48300087207), [artifact 16282896691](https://github.com/riyuewuxing/PhysForge/actions/runs/48300087207/artifacts/16282896691), ZIP SHA256 `a0462dc81057a8ef86754b4977db5e52ab8998199859fac5227e6ef31337b8cc`, expires 2026-12-23; independently extracted, CRC and all eight original PNG SHA verified. Two hosts × 390×640/1024×768 × zero-source/detuned: visible owner center hit, open capacitance actual 0.1F, Escape and unchanged full rendered frame. 1024×768 four PNG hashes byte-identical to baseline (not a claim for other sizes). Zero-source actual initial q=0, i=0, zero drive, responseKind=4; detuned initial i=0, |Z|=1.7Ω and analytic reference 10/1.7=5.88235A (reference distinct from actual). These are initial-state checks; no dynamic/release/hardware claims.

## Honest limitation

Visually inspected candidate Web zero-source and file detuned short originals: the button no longer covers i/q/uC, but the short diagram is still too small/dense and its reference plot labels collide. **Short-screen readability remains HOLD**; this partial candidate is not a full fix, and its expanded editor, other presets, dynamic states, accessibility and arbitrary widths remain unverified. An earlier y=2.35 unconditional trial `e5e10e28b045961cf187d9f145ce4fb0d53e84f9` lost the owner at 1024 and must not be cherry-picked; this is why the candidate uses a compact-only condition. No common UI, ledger, main, deployment, or release modified.

Final original screenshot SHA256:
- Web zero 390 `87a7bef85c9122b04296b86cf4f61bf45d0b32c5cac451acaa7c6c40b7d98e98`, 1024 `cae150365ed11eb64fb8e0aa12318bd73fc562abf8a0f70ef5c4435d5689fd3b`.
- File zero 390 `6a90ebfac52d2e62490cf7b2afb6c40a794d06892e9179711a426787ba660140`, 1024 `6dd381ad3ab93e5647635a983f16f87977f3ad37462bc493e75211a515c288a7`.
- Web detuned 390 `7808f8c0a7c068096be3a39bd331bf025da95e5bc7186d5c6f4e7a8397c4e6f3`, 1024 `1bec0138fcca43ecfebf811c3d985ce8eddecc5b2d24127b1cc3888abd61e0bd`.
- File detuned 390 `36b8c95dfc8200418e73dcd1ea3142624308b1fae08ffc7dea182be65b0c7843`, 1024 `405605bd326f2a8144931b301c72acf20491d87ed0137e7b0c0fd78b855cafa7`.

Standalone export: zero 2,190,710 bytes SHA `abfb9d8be63b7eed114b5f4a9788efcc2a0d5a9eb50096f81c1add4c96afe5c7`; detuned 2,190,710 bytes SHA `3bf67bad5deaaeb0b35806f22a6f2babfd1a86228690b621e0804583e62adebf`.
