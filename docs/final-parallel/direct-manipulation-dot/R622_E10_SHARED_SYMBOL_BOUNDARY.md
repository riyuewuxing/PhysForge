# R622 — exact E10 integration boundary and B4 size check

Read-only comparison of Dot R618 `a142ff7d0d1b6e7d21fa2f451ddad11065bd2566` and independent UI `2f9830cf0fa6963386cfe1b9930fcfc652461d93`. No merge or combined product claim.

1. Both lines modify `SimulationStage.tsx`. Preserve the UI branch's outer composition, safety lanes and layout, and the Dot `<LazyThreeStage>` props `allowDirectInitialEdit` and `onDirectInitialEdit` with initial-time, validation and layer guards. The UI-only source still has generic ThreeStage/WebGL fallback at this location. Never use a full-file replacement to merge.
2. True E10 3D ownership lives in Dot's `ThreeStage.tsx` and `DirectSpatialInputs.tsx`, not 2D canvas handlers. Preserve state/armed/primary-pointer/morph gates, actual render DOM rectangle to active camera mapping, target filtering from visible native meshes, and the scoped editor and OrbitControls ownership split. The disconnected file is a separately verified planar worksheet, not offline WebGL.
3. Repeat only affected integrated checks on the eventual real combined source. Reusable isolated proofs: actual camera and Center/Fit 48203324982, actual mesh positives 48204929119 and genuine hidden-layer negative ray 48205403476, trusted touch and two contacts 48205950855, and both hosts' permitted custom classroom geometry 48206352729; authored 9/9 in R594. Do not infer V4 formal admission or hardware from these.

R622 checks only the two existing near-cap B4 file artifacts after optional local editor-width metadata touched the shared bundle, pinned to `5096e3086fedef91c110a9499805f7a58e0fc63c`. No browser/dynamics replay or formal release.
