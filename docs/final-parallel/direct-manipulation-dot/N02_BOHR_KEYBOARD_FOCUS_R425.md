# N02 safe Bohr keyboard focus-recovery candidate (R425)

## Candidate lineage and scope

- Isolated branch: `cloud/v4-direct-dot-n02-bohr-focus-r425`
- Requested base: `4c6297c66c349d4e6bb6eb878c04e7ce4487e817` (R425).
- Candidate script commit: `e61a544f36089efa9ef2e6609317c89ed8b93d10`.
- Candidate script: `scripts/audit-dot-direct-n02-bohr-focus.mjs`, blob `261933ffcc6f0c6c1272c30bffaa2d850ee895bb`.
- The shared construction branch advanced to R426 `1627f0a0d68c3138156cf4f0c6d98027bddcb044` during this task; this worker did not alter it. This candidate intentionally remains based on the parent-requested R425 pin and changes only its audit script and this receipt.
- Only `modern-rutherford-bohr / bohr-balmer-ensemble-vs-single`, the safe static n=6 Bohr teaching spectrum, Web and disconnected standalone hosts. It opens the model-owned `n02-bohr-emission` button via actual tab navigation and trusted Enter, tabs to its first native field, then sends trusted Escape and checks the panel closes, focus returns to that same trigger, and both the exact model readback and canvas pixels remain unchanged.
- No values are committed. The audit does not open other presets, use or inspect Rutherford/scattering behavior, invoke a source/apparatus, modify a product/shared host/UI/physics file, update the canonical ledger, dispatch Actions, or claim whole-model acceptance.

## Evidence reconciliation

- R367 receipt `RECEIPT_R367_O01_M01_N02_SCOPED.md` (blob `8a89845337757518bc520cdb5f1ced7ba8dd6d5b`) records R362 run `48141753912`, artifact `16204581996`: trusted ArrowUp/Tab/Enter changed the probe kind from electron to photon at fixed 12.5 eV on both Web and file. Reused, not repeated. That was a different control and did not check the local emission editor's Escape/focus behavior.
- R387 receipt `RECEIPT_R387_X01_WEB_AND_N02_BOHR_LAYER.md` (blob `dc576a9c4c9b1ef86ab1407665b7027c7db14b40`) records R386 run `48154305153`, artifact `16211958272`: N02 main-layer hide/restore on both hosts. Reused, not repeated.
- Existing R387 candidate `scripts/audit-dot-direct-n02-bohr-main-layer.mjs` (blob `e6f82f4a84fc9e6dbb795fd03e01cd004e9e6b02`) opens and closes the emission group by click, then checks layer ownership. It does not exercise keyboard focus navigation or Escape recovery.
- `N02_KEYBOARD_GAP_R348.md` describes the earlier probe-kind keyboard candidate; R367's R362 actual evidence supersedes its earlier NOT_RUN status for that specific probe-kind gate. It does not cover this separate local-editor focus-recovery path.
- The pinned `DirectScalarControls.tsx` source implements Escape by collapsing the group and calling `trigger.current?.focus()`; this candidate verifies that behavior in actual Web and disconnected file instances rather than inferring it from source.

## Exact source pins and checks

The candidate pins the R425 blobs for the Bohr plugin and presets, `DirectScalarControls.tsx`, `SimulationStage.tsx`, `SingleFileApp.tsx`, the standalone exporter, and `scripts/visual-audit.mjs`. The relevant R425 source blobs were fetched and their emission-group, required-main-layer, native button/aria-expanded/aria-controls, Escape/focus-return, and authored n=6 ensemble contracts matched the candidate's guards.

- **PASS**: Node v24.22.3 syntax-only check against the exact GitHub read-back of blob `261933ffcc6f0c6c1272c30bffaa2d850ee895bb`, using `node --input-type=module --check`.
- **NOT_RUN**: exporter execution, Web browser, disconnected `file://` browser, keyboard runtime, screenshot evidence, and public runner. No browser/runtime pass is claimed. Root may run this exact candidate from a public workflow; keep it HOLD unless both real hosts pass and their artifacts are independently inspected.
- No ledger promotion or full N02/direct-specialty signoff is made.


Root integrated at R434: the two host pins now identify `8033019db7d1ec72382979e3f83303f9e10b43b1` and `6a57e30d39c3a3ce112d10bd626aa77cea665e34`. Since R425, changes in those hosts concern X02 mask and M01 pan/wheel/layer only; N02 signature, local control and presets remain fixed. Public runner still pending at commit time.
