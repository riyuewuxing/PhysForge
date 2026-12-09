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

## Existing exact 390×640 Web/file witness

The offline-file artifact is already the requested fresh 390×640 case, so it was not rerun. The runner sets `viewport: {width:390,height:640}` before creating its page context; the file context is `file://`, offline, with service workers blocked. It is not a desktop page resized after load.

- **Web route:** the 390px run starts with the parameter inspector closed, then uses native Tab through the top-level Tools button to the parameter-panel toggle and presses Enter. The closed owner is visible and topmost. With the inspector open, the owner is model-hidden and cannot be reached in 120 Tabs.
- **File route:** the single-file source defaults `parameterPanelOpen` to `!matchMedia('(max-width: 600px)').matches`, so it starts closed at 390px. There is no global Tools menu (`toolsToggle: null)); the test reaches the dedicated `sf-toggle-parameters` control and presses Enter. With the inspector open, the owner stays mounted, visible and keyboard-reachable in 5 Tabs, but its center hit goes to `sf-f02-presets`; the expanded popup center hit goes to `sf-f02-readouts`. Space opens it, Tab reaches the unchanged 2.5 field, and Escape restores focus to the owner.
- Therefore the hosts differ: Web hides the scene control at this boundary; file keeps it keyboard-usable but visually occluded and pointer-intercepted. The existing file report does **not** record `document.activeElement` immediately after the inspector toggle. It proves the next Tab sequence reaches the owner and Escape returns focus to it; capture immediate toggle focus in the joint acceptance run.

Existing exact evidence: [Web/file run 48296702359, artifact 16280467777](https://github.com/riyuewuxing/PhysForge/actions/runs/48296702359), and [paired Web threshold run 48307974303, artifact 16287756184](https://github.com/riyuewuxing/PhysForge/actions/runs/48307974303). Both are supplemental and leave counts unchanged.

## Single executable Web/file acceptance checklist

Run each host in a fresh 390×640 CSS-pixel, DPR-1 context before loading the page. Use only `thermo-cycles-kinetic-md / carnot-ideal-cycle` at 600 K, 300 K, n=1, V₂/V₁=2.5, t=0.

1. **Closed-panel baseline:** confirm the parameter leaf is closed. Record the owner’s presence, bounds, visibility/hidden attribute, Tab reachability and center `elementFromPoint` target. Expected today: both are visible and topmost before opening.
2. **Open by the host’s real keyboard route:** Web: Tools → `btn-tools-parameter-panel`; file: `sf-toggle-parameters` directly (there is no file Tools menu). After Enter, record `document.activeElement`, `aria-expanded`, and actual panel/canvas/owner rectangles. Close it by the same route and record focus again. Require focus to land on the toggle or another documented stable target. Current Web evidence lands on `BODY`; file immediate-focus evidence is missing.
3. **Open-state hit and visibility check:** record owner and popup node continuity, hidden state, bounds and center hit without clicking. Expected current 390px contrast: Web owner model-hidden; file owner still visible but intercepted by the preset selector, with the popup intercepted by readouts. The integrated UI must never leave a live control visually covered or route its hit to another control.
4. **Keyboard owner path:** when owner is visible, Tab to it, activate with Enter and Space, Tab to the unchanged 2.5 input, then Escape. Verify popup closure and focus return to the owner. When the owner is intentionally hidden for insufficient measured space, verify it is absent from Tab and hit targets.
5. **Static-state check:** compare exact input values, readouts and t=0 before/open/after/Escape. Issue no Apply, edit, reset, play, step, resize-after-load or pointer click. Save original screenshots and hashes for both hosts, plus artifact/report provenance. Do not count this diagnostic as a formal pass.

The 971×705 Web safe-stage pair remains the desktop reference; the existing offline-file evidence covers the 390×640 threshold only. Repeat both hosts after shared UI integration before claiming joint support.

## Minimal joint acceptance contract

The numbered checklist above is the single joint Web/file execution path. Preserve the separate UI-owned 760px breakpoint/overlay decision and model-local 124px hide threshold.

The 760px breakpoint and z-20 panel are independent UI rules, so placement/visibility and focus restoration require a shared-UI decision. The 124px hide threshold is model-local, protects against false scene hits, and does not resolve that UI overlap.
