# Lane B T02 Carnot inspector threshold pair

Status: paired direct-Web diagnostic captured; no acceptance count changed and no product source changed.

## Scope and provenance

- Evidence branch: `cloud/v4-direct-codex-dual-evidence`
- Probe source commit: `969f04a5449480e2a2b8a582b979c9ba60973f0a`
- Exact product-source checkpoint: `6617ee3c42a33b56699223b094175121b4d4ad46`
- Read-only Chat UI reference: `cloud/v4-ui-reference-chat` at `2f9830cf0fa6963386cfe1b9930fcfc652461d93`
- Model/preset: `thermo-cycles-kinetic-md / carnot-ideal-cycle`; cycle-Carnot, TH=600 K, TC=300 K, n=1, V₂/V₁=2.5, valid cycle, t=0.
- Public workflow [run 48307974303](https://github.com/riyuewuxing/PhysForge/actions/runs/48307974303), job `148317274131`, completed successfully. It used non-cone sparse checkout with `!/simulations/stse-em-launch-regen-brake/`, verified that protected directory absent, and temporarily removed only the protected registry/catalog entries. The isolated direct Web build SHA-256 is `d4a6ed0f6440684820f4b103f2b868673846ccfc2280e3eb057317819c386d11`; external request attempts: 0.
- Report SHA-256: `d5f24191bd488dcc516a671e2b649634824080a9c512a4aff90d55376954617e`.
- [Artifact 16287756184](https://github.com/riyuewuxing/PhysForge/actions/runs/48307974303/artifacts/16287756184): ZIP SHA-256 `07cb7a5b59251e148f11f7e257c479a38953b932508287f3612dce2544d58561`, expires 2026-12-23 13:04 UTC. Contains JSON report, report checksum, source/build provenance and original Web screenshots.

## Findings

- **390×640 browser; actual stage 342×552.** With the inspector open its measured rectangle is x=106, y=110, 272×518, z-index 20; it intersects the canvas by 140,896 CSS px² and leaves 57 CSS px at the stage right edge. The scene owner node remains connected but receives the model's `hidden` state; it is not replaced or covered as a live control. It is visible and center-hit-topmost again after dismissal. Native Tab reaches it in 13 steps when closed, but not within 120 while open. Of 5,720 canvas samples beneath the panel, 330 exceeded RGB 27. No pointer or click was issued.
- **Safe 971×705 stage; browser 1023×767.** The panel measures x=807.22, y=70.92, 199.80×683.08 and overlaps the canvas by 136,476.875 CSS px². The scene owner remains visible at x=126.94, y=114.94, 88.02×30; its center hit resolves to itself, with zero panel intersection. All 5,480 sampled canvas pixels under the panel were at or below RGB 27. The canvas and owner nodes stay stable through open/dismiss.
- On both sizes, the panel toggle is reached through the top-level Tools menu. After toggling, focus falls to `BODY` rather than returning to the menu/toggle. At the safe stage, the owner is reachable by Tab in 9 steps with the inspector either closed or open. Space did not expand it in this run; Enter did. Tab then reached the unchanged V₂/V₁ field at 2.5; Escape closed the editor and restored focus to the owner.
- Exact rendered state and readout remained unchanged: cycle-Carnot, 600 K / 300 K, n=1, ratio 2.5, t=0; W=2285.53951 J, Qᵢₙ=4571.07902 J, Qₒᵤₜ=2285.53951 J, ΔU=0, η=50%. Readout SHA-256 before/after Escape: `8852fd87756833d6d4939f47f2046fdf10e38fc0f65223aa980628c12f7a76c5`.

## Original Web screenshot SHA-256

- 390×640: initial `13146c14bd92fcec3d44bcebfadb3b72d3644aca32b8311a5f4dbf6dfc3a8aa2`; dismissed `70cf0470db18fa4a67b7c6adaa522798c5ba6e0a5041cc4cfd11b118fcf7273f`; open `21109b16c54b91ce5662489cf8389af2f59e602f8920f6bb5d64df575e92a0f0`; final dismissed `486878b72fb08ffe08a876d0edaba08bf47bddbf0a436cfc60c1b81e7fdd3b54`.
- 971×705: initial `2af6773e2c46a7b85a7bf3c5f569695b1c0ca1026ac1de0cea6e9500c138fc51`; dismissed `47b04d7079d8cee6667b029a2cf7100a4109ee76f5b3f96eb31affb489f1d7c1`; open `08fa435dbf7fe6a23a18a375fe59569b28eb39a8a6d24bf5385b87d1887f1531`; final dismissed matches initial.

The separate offline single-file evidence remains in [receipt 48296702359](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-codex-dual-evidence/docs/final-parallel/direct-manipulation-dot/receipts/t02-carnot-compact-keyboard-dual-48296702359.md); it was not rerun here.
