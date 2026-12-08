# E02 open-Q historical reference inspector delta

Base: c19d087c8ed96a857ca862fa51eb4002e22c9612 (R296), PhysForge V4 public repository.
Branch: cloud/v4-direct-dot-e02-reference-audit
Scope: only four historical open-Q reference values; this is not overall E02 acceptance or a ledger update.

## Physical-role decision

In the disconnected/open comparison, the reference tuple defines the earlier baseline apparatus used to establish Qref = Cref Uref, where Cref = ε0 εr,ref A0 (Sref/S0) / dref. The visible live plates, live dielectric, and current C are a separate apparatus state. Therefore none of the four reference values is a coordinate or current property of a visible live object:

| Parameter | Open-mode label and role | Why it stays inspector-only |
|---|---|---|
| sourceVoltageU0 (Uref) | “断开前参考电压 Uref”; historical voltage used to derive Qref, not a connected source | A source-voltage chip anchored to the live upper plate would falsely imply that the disconnected battery remains attached. No separately drawn/registered reference source exists. |
| refDistanceMm (d0) | “断开前参考间距 d₀”; baseline gap in Cref | The visible dimension line edits live distanceMm. Mapping it to d0 would make the diagram lie about which plates moved. There is no separate reference capacitor/baseline marker. |
| refAreaRatioS (Sref/S0) | “断开前参考面积比”; baseline overlap in Cref | The visible upper-plate edge edits live areaRatioS; it is not a distinct historical overlap marker. |
| refDielectricEr (εr,ref) | “断开前参考 εr0”; historical material for Cref | The live dielectric hatch represents current dielectricEr. Treating the same hatch as the old reference material would conflate two physical states. |

The exact pinned plugin’s getParamFields includes the three ref* fields only for open-const-q and relabels sourceVoltageU0 to Uref there. Its closed-U label is “恒压电源 U₀”. E02 direct geometry/scalar groups do not create reference-value handles. This preserves the truthful distinction: live distanceMm, areaRatioS, and dielectricEr are measurable current apparatus values; d0, Sref/S0, and εr,ref are historical model inputs. Editing a reference value recomputes the initial Qref and resulting open-state U/E at t=0; it is not a physical transient or direct plate movement.

## Narrow verification

scripts/audit-dot-direct-e02-open-reference-inspector.mjs is a prepared real-browser audit for a runner that already has the exact public Web build and a disconnected SingleFile HTML export. It performs no build or Actions work.

- On both Web and file://, load the exact authored open-switch-distance-invariant stock and keep the run button in the visible “运行” (paused) state, t=0, bottom-reference, ordinary capacitor.
- Edit only the four reference range inputs by actual trusted arrow-key input; no DOM assignments or mocked events. Verify exact labels, schema ranges/steps, native input/change evidence, unchanged live-plate controls, and after each edit compare full-precision state and visible C/Q/Qref/U/E/energy readbacks against a separately implemented ideal parallel-plate oracle.
- Use closed-switch-const-u only as a visibility setup. Verify that the three historical reference controls/captions and stale Qref readout are absent, while sourceVoltageU0 is visibly labeled as live “恒压电源 U₀”. This is not a native mode-switch claim or closed-mode physics acceptance.
- The file-origin context is explicitly offline and rejects external network requests. Each source/build and offline HTML hash plus screenshots and a JSON result are saved by the runner.
- Exact R296 model and host blobs are pinned. Any changed product/host source aborts the run instead of silently attributing evidence to another build.

## Independent expected final state

Starting from authored stock (Uref=200 V, d0=20 mm, Sref/S0=1, εr,ref=1, live d=28 mm, live S/S0=1, live εr=1), the audit uses native input steps to finish at Uref=180 V, d0=25 mm, Sref/S0=0.85, εr,ref=2. The independent oracle then predicts:

- Cref = 24.083390850816 pF
- Qref = Q = 4.33501035314688 nC
- current live C = 12.6488397325714 pF (unchanged by the reference edits)
- current open-state U = 342.72 V, signed Ey = −12,240 V/m
- current capacitor energy = 0.742847374115249 μJ

These are expected values, not run results.

## Status and limitations

Prepared; real Web and offline browser execution: NOT_RUN. This note and audit script do not modify product source, shared UI/host code, build workflows, presets, test/qualification ledgers, or formal admission. A successful future script run is only this narrow reference-role/input/readback evidence; the rest of E02’s previously enumerated modes, direct geometry, camera, oil-drop dynamics, presentation, scientific review, and full-model strict gate remain outside this package.

Source review of R296 also shows the standalone numeric range inputs have adjacent visible span captions but no programmatic HTML label association. The script checks the visible caption and actual keyboard edit and does not claim screen-reader label accessibility; this is reported as a separate UI/accessibility consideration, not silently fixed in this test-only package.
