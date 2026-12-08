# B2 RC-disconnect source-field reachability handoff

**Status: HOLD — web RC transition exposes a likely stale source-field projection; no shared UI change was made here.** This note is model-specific diagnostic handoff, not whole-B2 acceptance.

## Reproduced scope and evidence

- R255 targeted run: **48084882246**, artifact **16176454977**. The actual Web native `switchClosed` control transitioned the RC model to open-source discharge; the independent initial voltage/current/charge/energy/time-constant checks passed before the run stopped at the legacy `param-slider-emf` DOM-count assertion. The corresponding offline RC native-switch evidence already passed and is reused; do not repeat it.
- Follow-up audit script on this branch: `scripts/audit-dot-direct-b2-source-discrete-gap.mjs`, run only with `rc-web` for this diagnostic. It records E/r DOM counts, computed visibility, panel/viewport rectangles, label, enabled/read-only/inert/pointer state, center hit-test, containing scroll offsets, and the actual `b2Rendered` state before classifying an input as user-facing. It retains a strict HOLD if a disconnected source control is actually visible. The R255 browser result is not itself a complete user-facing diagnosis because its previous assertion only counted DOM nodes; the new diagnostic must be run to attach the measured visibility/hit evidence.

## Exact model contract and likely cause

1. `simulations/circuit-dc-capacitor-mna/plugin.ts` (blob `741e940446632455919a89b538ff7ff3427ea6f9`) defines `activeCircuitParamKeys(params)`. For `topology === 'rc-transient' && !params.switchClosed`, it filters out both `emf` and `internalR`. `getParamFields(p)` at lines 532–539 uses this active-key list, so the model's active-field predicate is already correct.
2. `apps/web/src/components/RightControlPanel.tsx` (blob `efac3d0d7d139e90e03513148dd24e8ec9439a62`) computes `displayFields` through `plugin.getParamFields?.(params)` in the `useMemo` at lines 82–89. Its dependency array at line 135 includes `params.topology`, `params.internalR`, `params.r1` and `params.capacitance`, but **omits `params.switchClosed`**.
3. Therefore, when the panel memo is first computed in the charging state, its cached `displayFields` includes E/r. The actual native checkbox changes `switchClosed` to false, but the memo does not recompute from the new active-key predicate. The observed remaining `param-slider-emf` can thus be a real stale, user-facing editor rather than harmless hidden DOM. The follow-up must use its measured visibility and hit-test to establish the exact user-facing state.
4. `apps/web/src/components/SimulationStage.tsx` (blob `f1f7df16aabd1a8d5e8d9f0312f275704ad9a815`, line 3794) serializes `b2Rendered` from `p.engine.computeObservables(drawState, pm)`; `apps/singlefile-exporter/src/SingleFileApp.tsx` (blob `23dd31d02b0da8a9c9064e4dd8475c1b647195f3`, line 680) spreads the same `frame.observables`. The physics outputs are independently checked by the runner. Engine state `rcTimeConstant` is mapped to rendered `timeConstant`; capacitor energy is exposed as `capacitorEnergy`.

## Smallest candidate repair (shared UI owner)

Add `params.switchClosed` to the dependency array of the `RightControlPanel.tsx` `useMemo` that computes `displayFields`. No circuit-model change or broad filtering refactor is indicated. This shared component belongs to the UI construction line; this branch does **not** edit it.

After the authorized UI owner integrates the fix, rerun only the Web RC switch gate (`rc-web`) and retain the offline PASS. Expected post-switch state: no user-facing E/r fields and no source-local chip, while rendered discharge readbacks remain (V_C=10\,\mathrm V), (I_C=-10/9\,\mathrm A), (Q=0.5\,\mathrm C), (U_C=2.5\,\mathrm J), and \\(\tau=0.45\\,\mathrm s). Do not claim full B2 or PhysForge acceptance from this delta.
