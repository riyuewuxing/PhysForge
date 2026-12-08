# B2 RC-disconnect source-field reachability handoff

**Status: HOLD — web RC transition exposes a likely stale source-field projection; no shared UI change was made here.** This is a model-specific diagnostic handoff, not whole-B2 acceptance.

## Reproduced scope and evidence

- R255 targeted run: **48084882246**, artifact **16176454977**. The actual Web native switchClosed control transitioned RC to open-source discharge; independent initial voltage/current/charge/energy/time-constant checks passed before the run stopped at the old param-slider-emf DOM-count assertion. The matching offline RC native-switch evidence already passed and is reused; do not repeat it.
- The updated audit script scripts/audit-dot-direct-b2-source-discrete-gap.mjs should be run only as rc-web for this diagnostic. It records E/r DOM counts, computed visibility, panel/viewport rectangles, associated label, enabled/read-only/inert/pointer state, center hit-test, containing scroll offsets, and actual b2Rendered physics before classifying an input as user-facing. It keeps a strict HOLD when a disconnected source control is actually visible. R255's earlier DOM count alone does not prove whether the remaining element was visible; attach measured visibility/hit evidence from the new diagnostic run.
- The offline native-switch PASS is reused. No file-host replay is needed.

## Exact model contract and likely cause

1. simulations/circuit-dc-capacitor-mna/plugin.ts (blob 741e940446632455919a89b538ff7ff3427ea6f9) defines activeCircuitParamKeys(params). For topology === 'rc-transient' && !params.switchClosed, it filters out both emf and internalR. getParamFields(p) at lines 532–539 uses this list, so the model's active-field predicate is correct.
2. apps/web/src/components/RightControlPanel.tsx (blob efac3d0d7d139e90e03513148dd24e8ec9439a62) computes displayFields via plugin.getParamFields?.(params) in the useMemo at lines 82–89. Its dependency array at line 135 includes params.topology, params.internalR, params.r1 and params.capacitance, but **omits params.switchClosed**.
3. Thus, if the panel memo is first computed in charge mode, its cached displayFields contains E/r. The native checkbox changes switchClosed to false, but the memo does not recompute from the model's active-key predicate. The remaining param-slider-emf may therefore be a stale, user-facing editor rather than harmless hidden DOM; use measured diagnosis rather than the count alone.
4. apps/web/src/components/SimulationStage.tsx (blob f1f7df16aabd1a8d5e8d9f0312f275704ad9a815, line 3794) serializes b2Rendered from p.engine.computeObservables(drawState, pm). apps/singlefile-exporter/src/SingleFileApp.tsx (blob 23dd31d02b0da8a9c9064e4dd8475c1b647195f3, line 680) spreads the same frame.observables. The audit uses those rendered outputs; engine rcTimeConstant maps to rendered timeConstant, and stored energy maps to capacitorEnergy.

## Smallest candidate repair (shared UI owner)

Add params.switchClosed to the dependency array of the RightControlPanel.tsx useMemo that computes displayFields. No circuit-model change or broad filtering refactor is indicated. The shared component belongs to the UI construction line; this branch does **not** edit it.

After the UI owner integrates the change, rerun only Web RC switching (rc-web) and reuse the offline PASS. Expected post-switch state: no user-facing E/r fields and no source-local chip, while rendered discharge readbacks remain V_C=10 V, I_C=-10/9 A, Q=0.5 C, U_C=2.5 J, and τ=0.45 s. Do not claim whole-B2 or PhysForge acceptance from this delta.

## Actual Web reproduction (R259)

[Run 48088107662](https://github.com/riyuewuxing/PhysForge/actions/runs/48088107662), artifact 16178999488, exact candidate `7e158ccabeff4bbfe65aaddde8f95798beb18c6c`. Archive SHA-256 `5a5ac5fe84e7ae97ac54922ef57fbdb67edfee8c9acaf041b209fcfa700e63f1` and actual 1440×900 HOLD screenshot SHA-256 `bbda20fd3efae2711df112502d5f62bbb9cac4c7accb447ec54482ad4fe14121` independently verified.

Trusted touch toggled charging to disconnected discharge. At t=0 the capacitor is at 10 V, 0.5 C, 2.5 J with −1.111111 A discharge current, zero source current/terminal contribution and 0.45 s time constant. The on-canvas source chip correctly disappears. The Web inspector nevertheless exposes exactly one enabled, non-read-only, visible, pointer-reachable slider for each of E and r in the existing scrollable panel. Real center hit-testing lands on both respective slider inputs. This confirms a Web UI leak, not a failed circuit solve, and B2 remains HOLD. The file-only discharge passed R255 and was not rerun. Recommended to the separate UI owner: refresh field memo when switchClosed changes, or use its equivalent new field derivation in the UI branch; after integration replay only R259 and check the reconnect path preserves source presentation. Shared UI remains unchanged in this branch.
