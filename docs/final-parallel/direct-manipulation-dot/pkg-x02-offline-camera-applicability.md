# X02 Web camera and app-presentation diagnostic — R275

Pinned product source: `riyuewuxing/PhysForge` at `a50646ee6b2a6f2c9123fa257db7ac4239281705` (R275). This note is an applicability finding and a proposed minimum boundary only; it contains no product change and no strict whole-X02 signoff.

## Standalone camera applicability

At R275, `apps/singlefile-exporter/src/SingleFileApp.tsx` derives `electricalErrorSlice` from X02's `targetVernierMm`, `rheostatTapFrac`, and `halfBiasSupplyV` schema fields (lines 173–175). X02 is therefore included by `initialApparatusDrag` (185), which enables `directCanvasSlice` (188); the standalone canvas can still expose its X02-specific direct apparatus handles.

However, the camera opt-in is separate: `nativeCameraGestures` (187) includes only rolling, electrostatic, circuit, SHM, ripple, and capacitor slices. It omits `electricalErrorSlice`. Consequently:
- the wheel listener exits at the `!nativeCameraGestures` guard (869–884);
- touch pinch/pointer camera setup, blank-background pan fallback, and double-click camera reset are all guarded by `nativeCameraGestures` (1244–1304);
- X02's offline single-file host has direct-handle support but does **not** expose its actual background wheel/pan/pinch/reset camera path at this revision.

This is a source-applicability determination, not a claim of a hardware touch test.

## Smallest model-scoped proposal (not applied)

If the owner later authorizes a standalone fix, the minimum candidate is to add `||electricalErrorSlice` to the `nativeCameraGestures` capability union at line 187 of `SingleFileApp.tsx`. This would opt X02 in using its existing schema-derived predicate; it would not alter the shared Web camera, model physics, or handle inverse maps. The direct-handle picker still runs before the blank-background pan fallback, while the two-contact pinch path owns the paired touch gesture. **This shared-host edit was deliberately not made**; the present work only prepares the real Web gate requested by the parent.

## Web and 1920 × 1080 presentation

The R275 Web `SimulationStage` owns an unconditional 2D canvas camera path: cursor wheel on the stage box (4213–4248), trusted pointer pan and two-contact pinch on blank canvas (4850–4988), and the app-provided double-click view reset (4854). This applicability comes from reading the R275 source; the new audit must establish actual X02 runtime behavior.

At 1920 × 1080, `App.tsx` includes X02 in `densePresentationLayout` and `reservePresentationTitle` (230, 237), which feed the docked formula/control presentation decision (252, 258). The new Web audit will measure the actual rendered title, formula dock, controls, canvas bounds, and both instrument handles. It does not modify shared UI or claim projector/hardware/OS-fullscreen acceptance.
