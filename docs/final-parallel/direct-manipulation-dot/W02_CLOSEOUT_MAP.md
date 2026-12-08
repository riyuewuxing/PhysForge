# W02 direct-specialty closeout map — candidate only

Date: 2026-12-08  
Isolated candidate lineage: root branch R217, commit 6b368970481cd5f17dd8e11e7994a8a00c827727  
Model: wave-2d-ripple-fdtd (W02)  
Status: OPEN. This package proposes one missing real scalar-input gate; it does not promote W02 or the formal qualification ledger.

## Contract and role inventory

The six stock presets cover four mode families:

| Mode / stocks | G: geometry | S: local physical scalars | D: discrete / topology | O: outputs |
|---|---|---|---|---|
| Double slit: fdtd-double-slit-interference, fdtd-double-slit-fast, fdtd-overlap-invalid | Actual two-aperture width edge and center-separation segment; invalid overlap has no geometry handles | wavelengthCells, waveSpeed, amplitude | mode and integer-grid validity | Solved field and screen mean-square values are outputs |
| Single slit: fdtd-single-slit-diffraction | Actual aperture width edge | Same three wave-source scalars | mode and integer-grid validity | Same output rule |
| Obstacle: fdtd-obstacle-shadow-bend | Actual half-width maps to the odd physical blocked width 2w+1 cells | Same three wave-source scalars | mode and odd-grid width rule | Same output rule |
| Refraction: fdtd-refraction-snell | Slanted interface is defined by the model, not dragged as fictitious geometry | Same three plus refractiveIndexN for the right medium | mode | Refracted speeds, wavelengths, and receiver values are derived outputs |

The local scalar contract is object-anchored to the wave source / medium and requires waveField to be visible. DX is 0.05 m; source frequency is f=c0/λ with λ=wavelengthCells·DX; the engine enforces CFL r≤0.45. Screen values are finite-window mean-square displacement, not energy flux. Physics specification rejects unqualified far-field/steady-state claims and says this is a 2D scalar acoustic analogy, not measured water waves.

## Reused evidence — avoid replay

- R147, RECEIPT_R147_W02_CLOUD_EVIDENCE.md: independently hashed Web originals for valid t=0 input/geometry deltas: single-slit width 8→10; obstacle half-width 5→8 (17 blocked cells); refraction n 1.75→1.80; fast-double-slit separation 30→34. No solver step or propagated-wave result.
- R152, RECEIPT_R152_B2_RESET_E01_W02_O01.md, detailed at R154: same four valid initial-state direct-input cases in genuine disconnected file:// with exact HTML and screenshot hashes; no replay.
- R180, RECEIPT_R180_W02_TRUSTED_INPUT_PENDING.md, resolved by R182, RECEIPT_R182_W02_E02_M11_EXACT.md: actual trusted 14→16→18→20→22 inspector recovery, exact separate aperture rows, then real canvas geometry drag 22→24 on both hosts; invalid geometry stayed unsolved/no-handle.
- R193/R198, RECEIPT_R193_W02_CHANGED_INDEX_FILE.md and RECEIPT_R198_W02_WEB_B2_FILE.md: genuine finite-window refraction result in disconnected HTML and separate Web retry at n=1.80; sample counts differ and are not claimed numerically identical. One Web run has background pan and cursor-anchored wheel. This tests a medium scalar, not the wave-source scalar group.
- R196/R199, RECEIPT_R196_E02_GAP_WEB_AND_W02_AUDIT.md and RECEIPT_R199_W02_FILE_CAMERA_AND_T01_RERUN.md: file-origin camera pan/wheel/pinch/reset with unchanged wave state. CDP touch is not physical touchscreen evidence.

At R217, the ledger reports W02 6/6 representative Web and 6/6 representative disconnected-file cases; its model row remains OPEN and no W02 full direct-specialty signoff exists.

## New candidate delta: wave-source scalars

Existing unit tests assert that W02 declares an object-local wave-source group, but the reviewed browser receipts do not exercise wavelengthCells, waveSpeed, or amplitude through that group. Added scripts/audit-dot-direct-w02-final-gate.mjs for one valid fast-double-slit stock only, Web plus actual offline file://.

The script records exact product/source hashes and browser screenshots, then:
1. locks the authored stock at t=0 and confirms no solver tick or premature screen reading;
2. commits A=1.2 via the visible local group, requiring trusted browser input/Apply events and exact inspector/rendered readback;
3. compares matched one-step fields at A=1 and A=1.2; the independent linear scalar-wave oracle expects max-field ratio 1.2;
4. commits wavelengthCells=12 and waveSpeed=1.8 separately while preserving t=0 lock, checking λ=0.60 m, f=c/λ, and CFL;
5. runs the real scalar FDTD to the conservative nominal receiver window on both hosts, verifies actual steps/sample counts and finite receiver data, while claiming neither far-field peaks nor steady state;
6. emits screenshots, exact standalone HTML hash, report.json and report checksum.

This tests the new source-scalar role only. Geometry, R182 invalid recovery, prior n=1.8 propagation, and R193/R196 camera gestures are reused, not repeated. The script is a test candidate, not a PASS until parent runs and reviews raw public-runner evidence.

Invocation after exact-source Web build and public runner export:
PHYSFORGE_PRODUCT_SHA=<full-built-source-sha> node scripts/audit-dot-direct-w02-final-gate.mjs
Optional scope: PHYSFORGE_W02_SOURCE_SCOPE=web, file, or all. Default is all.

## Remaining closeout gates

- Shared UI layout/size/fullscreen belong to the parallel Chat line. This audit uses 1440×900 only; screenshots still require human visual review for actual figure readability and labels.
- The source-scalar check uses one exact stock only; evidence does not transfer automatically to other five stocks/modes. The ordinary double-slit row retains its prior evidence and is not silently promoted.
- This package does not establish every applicable G/S/D/O role across the complete W02 mode/preset set, all viewport/fullscreen screenshots, physical touchscreen behavior, hardware acceptance, or formal V4/A–G admission.
- No canonical ledger, workflow/Actions, common UI host, main branch, or release is modified. Strict W02 model status remains OPEN until the parent reviews all remaining applicable role/view gates.

## Durable recovery pointer

Candidate branch: cloud/v4-direct-dot-w02-closeout. Audit implementation first persisted at commit 1c76e2b58eeedf8aeb7139bde51359a27b2e54f9, parented directly on R217 6b368970481cd5f17dd8e11e7994a8a00c827727. That commit contains the W02 audit and this map; the following recovery-only documentation commit adds this pointer. Syntax check passed with Node's module parser. No browser/public-runner execution is claimed; root must run and inspect the report and image artifacts before any PASS.
