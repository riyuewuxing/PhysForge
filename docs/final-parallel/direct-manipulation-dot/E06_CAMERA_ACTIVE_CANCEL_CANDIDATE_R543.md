# E06 camera and active-native-cancel candidate (R543 base)

## Exact scope

This isolated candidate covers only the benign classroom preset `eddy-solid-vs-slotted-pendulum` on actual Web and disconnected `file://` hosts. It adds no product/UI, shared host, workflow, or ledger change and does not launch Actions.

The existing E06 physics rows remain reused: R537 records the seven authored scopes paired Web/file, and R432 separately covers the native damping edit/physical comparison. This candidate adds only the remaining visual/interaction witnesses for the selected safe stock:

- Hit-tested source-derived midpoint of the actual pendulum-length handle and endpoint of the actual initial-angle handle.
- The exact `particle` owner layer; verify each handle stops accepting native hits while this layer is off, then is restored without changing the model or camera.
- Real background pan, cursor-anchored wheel zoom, two distinct captured browser touch pointers for pinch, and double-click camera reset.
- Separate active native touch-pointer cancellation while each painted physical handle is captured. Each uses only a 2 CSS px sub-grid movement, then requires trusted `pointercancel` and `lostpointercapture`, no active capture, and unchanged full rendered physical state, parameter inputs, and camera.

No time advancement or parameter retuning is intended. A failed invariant is a HOLD, not a pass.

## Source and saved candidate

- Isolated branch: `cloud/v4-direct-dot-e06-camera-cancel-r543`
- Base: R543 `01fb111632563c75f972cffb024012237bc36314`
- Final candidate branch head: `b14adb724b65156fdf372860320bfa80e85eaa3b`
- Script: [`scripts/audit-dot-direct-e06-camera-active-cancel.mjs`](https://github.com/riyuewuxing/PhysForge/blob/cloud/v4-direct-dot-e06-camera-cancel-r543/scripts/audit-dot-direct-e06-camera-active-cancel.mjs)
- Exact fetched GitHub blob SHA: `971e0e17f7335f781594d6b58ce2231725196bd5`
- The script pins its reviewed model and input/camera host source. If unrelated changes advance a shared host, review and refresh the pins against the integrated checkout rather than weakening them.
- Offline fixture is passed via `PF_E06_EDDY_CAMERA_HTML`; the file-origin page and Web page are tested independently.

## Verification status

- Exact saved GitHub script re-fetched from the candidate branch and syntax-checked with Node ESM mode: PASS (`node --input-type=module --check`).
- Browser execution, export, screenshots, Web/file assertions, and CI/Actions: NOT_RUN by this candidate author; root owns integration and the actual run.
- E06 strict whole-model status remains OPEN until the integrated source is independently run and the full remaining model gates are closed. This is not a formal A–G or whole-model acceptance claim.

## Reused receipts

- R432: E06 damping input and independent physics evidence already paired; do not rerun here.
- R534 / R537: final authored E06 rows and 7/7 exact Web/file physics pairing; do not repeat those input/physics scenarios.
- The prior R537 responsive-owner candidate is a separate scope; preserve it and integrate without replacing its evidence.
