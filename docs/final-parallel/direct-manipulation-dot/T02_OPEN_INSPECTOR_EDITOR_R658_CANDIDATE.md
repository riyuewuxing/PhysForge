# T02 open-inspector local-editor reachability candidate — R658

**Status: isolated candidate, NOT RUN.** The source review found one real narrow gap: the old T02 views audit opens and reads local editor fields only after the inspector has been closed. R639 tested owner-button centers/handle hit surfaces with the inspector open, but did not expand the owner editor in that state. No existing test was duplicated or promoted.

## Exact allowed scope

- Model `thermo-cycles-kinetic-md`, Web only, 1024×768 CSS, DPR2, actual inspector/readout panel kept open.
- One already-paired static initial stock each from MD, Carnot, and rectangular P–V:
  - `kinetic-md-300-maxwell` — `md-ensemble-inputs`: `particleCountN`, `brownianPollen`
  - `carnot-ideal-cycle` — `carnot-cycle-scalars`: `compressionRatioV2OverV1`, `molesN`
  - `rect-pv-thermo-cycle` — `rect-cycle-scalars`: `tColdK`, `compressionRatioV2OverV1`, `rectPressureRatio`, `molesN`
- Each row checks actual native owner hit, opens the real owner, measures the editor field and label bounds/value/topmost center hit, and captures one Web original while the inspector remains open.
- One native Tab is intended to place focus on the first field, followed by Escape to close without editing. No value is entered or changed; Apply is never activated. The state/readout is compared exactly before and after.
- No offline/file host, parameter writes, dynamics, drag, play, step, time advance, or unrelated model is included.

## Evidence reconciliation

- The existing `scripts/audit-dot-direct-t02-views.mjs` pins T02 renderer/readouts, opens the inspector for its overlap/view capture, then explicitly closes it before `auditLocalControls()` expands the object-local editor and reads inputs. It later reopens the inspector. It does not establish that editor fields are readable while that inspector is still open.
- R639 public run [48214490425](https://github.com/riyuewuxing/PhysForge/actions/runs/48214490425), source `f5a4f561f6ba8fcc4b4ca1fdea3531de07db7903`, artifact 16241239049, ZIP digest `sha256:8dcebc5ba70c3d862fa40ba63ce6e52a1476fc4d3aa337bfedcb637cb4c948ea`, report digest `a9f1245e3ea13aaeaa2e972aead8f8cc5e817f9f70de142d015394c3049dbb2e`: 7/7 owner-button center hits and 5/5 potential handle surface hits with inspector open, but explicitly no gesture and no expanded editor replay.
- R540/R612/R617 raw-canvas/inspector intersections are reused as prior evidence only. Their background measurements do not demonstrate whether newly opened native inputs/labels are unobstructed.

## R658 source-boundary result

Primary base is R658 `a15de82e06241419101b993b6b8f2a51b1f97198`. From R639's source to R658, the relevant T02 plugin, Web Stage, and CSS are unchanged. The Web shared scalar component gained optional layout context, but the T02 plugin's `getDirectScalarGroups:p=>` ignores it; therefore the candidate pins current R658 sources rather than replaying stale behavior. The separate SingleFileApp change is N02 file-origin-only and is not part of this Web candidate.

## Candidate handoff

- Isolated branch: `cloud/v4-direct-dot-t02-open-inspector-editor-r658`, based exactly on R658.
- Candidate script: `scripts/audit-dot-direct-t02-open-inspector-editors-r658.mjs`
- Script commit: `bce48fb22cf42bd59082ca3ea4defd623f28d04c`
- The script pins the exact T02 plugin/presets, Web host, current scalar component, inspector, CSS, existing audit helper, and old T02 views script.
- Browser/build/runner and syntax check: **NOT RUN**. No workflow was added or dispatched; no product, shared UI, ledger, or primary branch was modified.

The candidate is only a focused witness for native editor/readout behavior while the inspector is open. Even a successful run would not waive the separate raw-foreground/shared-layout gate or establish full T02 acceptance.
