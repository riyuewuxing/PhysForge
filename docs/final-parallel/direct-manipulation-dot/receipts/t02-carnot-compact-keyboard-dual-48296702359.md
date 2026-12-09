# Lane B T02 Carnot compact keyboard checkpoint

Status: scoped Web/file evidence captured; no acceptance count changed.

## Scope and provenance

- Working branch: `cloud/v4-direct-codex-dual-evidence`
- Requested base: `cloud/v4-direct-manipulation-dot` at `7c15d83a0d898798d590fa0aa914c2d84d22672d`
- Verified comparison at capture commit `9bccee2ab1ff4237037baaa05ecf910d345101b3`: 20 commits ahead, 0 behind; base is the merge base.
- Exact product-source checkpoint tested: `6617ee3c42a33b56699223b094175121b4d4ad46`; product code was not changed.
- Viewport: 390 × 640 CSS px, DPR 1.
- Only the approved `thermo-cycles-kinetic-md / carnot-ideal-cycle` static preset was used: cycle-carnot, TH=600 K, TC=300 K, n=1, V₂/V₁=2.5, t=0.
- Public GitHub Actions run: [48296702359](https://github.com/riyuewuxing/PhysForge/actions/runs/48296702359), job `148277913635` completed successfully.
- The runner used strict sparse checkout with `!/simulations/stse-em-launch-regen-brake/`, verified the protected directory was absent, and temporarily removed only the protected registry/catalog entries. The disconnected file browser context was offline. Both hosts recorded zero external request attempts.
- Direct Web build tree SHA-256: `d4a6ed0f6440684820f4b103f2b868673846ccfc2280e3eb057317819c386d11`.

## Findings

- **Web:** Before opening the inspector, the scene-native Carnot owner was visible and its center was topmost. After opening, the owner was absent from the DOM/Tab sequence; 120 Tab presses did not reach it. Escape was not invoked because the owner could not be focused. The open inspector intersected the canvas by 272 × 518 = 140,896 CSS px². Of 5,720 sampled canvas pixels under that area, 330 exceeded the RGB 27 threshold. Exact stock parameters and t=0 remained unchanged.
- **Offline single-file:** Tab reached the native owner in 5 steps; Space expanded it; Tab reached the untouched V₂/V₁ field showing 2.5; Escape closed it and returned focus to the owner. Exact stock parameters, readouts, and t=0 remained unchanged. With the inspector open, the owner center hit the preset selector, the expanded popup center hit `sf-f02-readouts`, and the panel intersected the canvas by 311 × 371 = 115,381 CSS px². The original viewport PNG SHA-256 was identical before and after Escape, so keyboard dismissal did not produce a pixel-level viewport change in this capture.
- These are supplemental direct-source findings, not a combined UI build, product repair, formal acceptance pass, or count increment.

## Original viewport screenshot hashes

Web:

- `web-before-panel.png`: `13146c14bd92fcec3d44bcebfadb3b72d3644aca32b8311a5f4dbf6dfc3a8aa2`
- `web-panel-open-owner-closed.png`: `3eb11e03be4ca9cfbe57e4df8e5e56aee5027045839221a4960cfa2c99d72809`
- `web-owner-open.png`: `c93f37bdae44261d4f765ff3abbb8e8c46364268dda4e8f08e9391bda35f781f`
- `web-after-escape.png`: `c93f37bdae44261d4f765ff3abbb8e8c46364268dda4e8f08e9391bda35f781f`
- Web note: the last two filenames are capture-stage labels only; no scene owner was found and no Escape action was performed.

Offline single-file:

- `file-before-panel.png`: `44296227e8180066a9abcee664360b0d688fd12ac545ef358be03ea7763fd70c`
- `file-panel-open-owner-closed.png`: `5415232874a0c9286d8e88d98d2da7452c4eb9545b190a62deebc7afaf7361e8`
- `file-owner-open.png`: `84ff6c0d7059543e2f0514e3952fffd919ba095deab5496a1fd437441d3bb25b`
- `file-after-escape.png`: `84ff6c0d7059543e2f0514e3952fffd919ba095deab5496a1fd437441d3bb25b`

## Artifact

[Workflow artifact 16280467777](https://github.com/riyuewuxing/PhysForge/actions/runs/48296702359/artifacts/16280467777) contains the JSON report, report checksum, exact source pins, build provenance, exported single-file fixture and its checksum, original screenshots, and raw canvas captures.

- ZIP size: 2,772,002 bytes
- ZIP SHA-256: `833da6fc54b9ee1e6781b705cee1909a3c1d8655e37b8b8309cbcc119ea89101`
- Expires: 2026-12-23 11:58:55 UTC
