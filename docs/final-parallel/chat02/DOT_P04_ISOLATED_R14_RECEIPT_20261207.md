# R14 real S02 handle diagnostics and R15 matched observations

Exact candidate `17d4f33132a83754111b063a0f81411eb4c34aa9`; [public run 47709648828](https://github.com/riyuewuxing/PhysForge/actions/runs/47709648828), [artifact 16013011078](https://github.com/riyuewuxing/PhysForge/actions/runs/47709648828/artifacts/16013011078), SHA-256 `de7344b652a4dd4a44013abf18070a406f5e4ad6433bd59c51d23f5704d51daa`; CRC and 20 original PNG digests verified. No browser or network errors. Overall HOLD.

All six real hits changed the B handle and committed parameter readout. Hall (0.8→1.6 T), MHD (2.0→2.8 T), selector and flowmeter (1.0→1.8 T) passed their independent analytical relation, and the apparatus layer disappeared and visibly returned. The old exact canvas hash comparison did not use a consistent panel/scroll/camera state; firsthand Hall screenshots visibly show the plate before, hidden, and then repainted after the checkbox. This is not yet a passed paired layer test.

The two cyclotron observations correctly changed the model, but the check compared the finite last-complete-orbit energy against a continuous ideal-limit formula. They are intentionally different engine outputs. R15 records both and compares the ideal analytical ceiling (not the actual finite-cycle endpoint) against its independent B² ratio. The engine is unchanged. For layers R15 captures matching paused-time/head camera and identical closed-panel conditions, keeps on/off/restored originals, checks actual RGB difference against the disappearance signal and checks the instrument state remains unchanged. Neither necessary improvement removes the requirement for actual mouse input, device readout, image change and restore.

No strict promotion, no unrelated workflows, no integration or release.
