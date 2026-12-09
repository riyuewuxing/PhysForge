# T02 Carnot inspector: UI-owner handoff

**Decision:** The panel placement, overlay and focus-return work belongs to the shared UI owner. The model-local guard correctly hides the scene control when the compact layout leaves too little room, but it cannot reserve space for or reposition the inspector. This is a diagnostic handoff only; no product source or acceptance count changed.

## Source route

Read-only Chat UI reference: `cloud/v4-ui-reference-chat` at `2f9830cf0fa6963386cfe1b9930fcfc652461d93`.

- In Chat `App.tsx`, the parameter-panel toggle is inside `toolsOpen`; the panel mounts under `store.rightSidebarOpen && !fullscreenPresentation`. The toggle lives under the top-level Tools button, so the native route is Tools → parameter-panel toggle.
- Chat `RightControlPanel.tsx` positions the panel as `absolute right-3 top-[22px] z-20`, width 272px. Chat `index.css` independently changes panel width at `max-width:760px` to `min(272px, calc(100vw - 64px))`.
- Chat `SimulationStage.tsx` has `thermalView`, but this branch has no `DirectScalarControls`, `thermalDirectViewport` or `thermalDirectTargets`. Preserve `thermalView` and pass any direct-input geometry as a separate model-local path; do not replace the stage source wholesale.
- On the direct-source side, T02 controls are editable only at the static valid frame (`t=0`, not playing/scrubbing/masked/presenting). `positionDirectScalarControls` hides the group when the measured right boundary is below 124px (114px minimum group width plus 10px clearance). This prevents a stale/covered live target; it does not prevent the UI panel from covering scene paint.

## What the paired probe showed

See [receipt 48307974303](receipts/t02-carnot-inspector-threshold-pair-48307974303.md) and [artifact 16287756184](https://github.com/riyuewuxing/PhysForge/actions/runs/48307974303/artifacts/16287756184).

- At browser 390×640 (actual stage 342×552), opening the inspector gives only 57px of stage space at the right edge. The 272×518 panel overlaps the canvas by 140,896 CSS px²; 330/5,720 sampled pixels under it exceed RGB 27. The owner remains mounted but hidden by the model guard; after dismissal it is visible and its center hit resolves to the owner.
- At the safe 971×705 stage (browser 1023×767), the panel overlaps the canvas by 136,476.875 CSS px², while the scene owner remains visible and topmost with no panel intersection. All 5,480 canvas samples under this panel were at or below RGB 27. Canvas and owner DOM nodes stayed stable at both sizes.
- The panel toggle currently returns focus to `BODY` after opening and closing. At the safe stage the owner is Tab-reachable in 9 steps with the inspector either closed or open. Space did not activate it in this capture; Enter opened it. Escape closed its editor and restored focus to the owner. The field remained 2.5 and the readout digest was unchanged.
- The exact static Carnot inputs/readouts stayed unchanged at t=0. No click or pointer action was issued. Offline file evidence is separate: the existing receipt shows canvas/panel overlap and an incorrect center hit in the file rendition; do not treat the Web result as file acceptance.

## Minimal joint acceptance contract

1. At 390×640 and the 971×705 safe stage, record actual canvas, inspector, owner and popup rectangles before, during and after opening the inspector. Preserve a stable canvas/owner node; classify each state as absent, model-hidden or visible-but-intercepted.
2. The panel must not conceal live scene input or falsely route a hit to the panel/readout behind it. If space is below the model’s 124px threshold, keep the owner hidden and out of Tab/hit targets; otherwise keep it visible, topmost and keyboard reachable. Keep the compact science/readout viewport usable.
3. Reach the inspector by native keyboard through Tools → toggle. Return focus to that control or another explicit stable target after open/close. Verify native owner activation with Enter and Space; verify Escape closes the editor and returns focus to its owner.
4. With the approved static Carnot values (600 K, 300 K, n=1, V₂/V₁=2.5), prove parameters, readouts and t=0 are identical across each transition. Repeat the geometry/hit/focus checks separately in disconnected single-file HTML before claiming file support.

The 760px breakpoint and z-20 panel are independent UI rules, so placement/visibility and focus restoration require a shared-UI decision. The 124px hide threshold is model-local, protects against false scene hits, and does not resolve that UI overlap.
