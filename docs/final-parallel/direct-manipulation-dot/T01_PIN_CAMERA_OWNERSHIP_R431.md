# T01 pin-handle vs camera ownership candidate (R431 base)

## Candidate lineage

- Isolated branch: `cloud/v4-direct-dot-t01-pin-camera-ownership-r431`
- Exact requested base R431: `d8c6af3ec4716b16feb0831768dba4fd528275c9`.
- Script commit: `3319a1e3f86b7e531bb5911e6b03c191685ed1a7`.
- Script: `scripts/audit-dot-direct-t01-pin-camera-ownership.mjs`, blob `5d4f5fd41785c09ee1612a78cc0795842fc9ecc7`.
- Shared construction branch had already advanced to R432 `46e6262321289e844e48869a0e58d503a275f0a8`; this isolated candidate remains based on the specified R431 and does not modify the shared branch or root ledger.

## Exact gap and reused evidence

The current T01 ledger retains all eight representative rows as Web/file `SCOPED_PASS`, with T01 whole direct-specialty still `OPEN_PRESERVE_EXISTING_EVIDENCE`.

Existing coverage is real and reused:
- R221/R226: standalone-file cylinder pin-volume edit and apparatus-hidden no-op (R221 run `48075025298`, artifact `16173662446`).
- R236/R246: Web native camera and pin touch plus later Web hidden-layer no-op (R236 run `48078969594`, artifact `16177195386`; R242 run `48080679490`, artifact `16176047469`).
- R353/R356, summarized in R360: disconnected-file and Web camera pan/wheel/pinch/reset evidence (artifacts `16204401740` and `16204527247`).
- R379: separate initial-temperature edit, active-time lock, reset, and re-edit on the cylinder (run `48145632592`, artifact `16205849630`).

The remaining narrow gap is input/camera ownership during a *single real pin-volume handle drag*. The R236 Web audit records `cameraAfterTouch` after a real pin edit but does not compare it to the post-pinch camera; the existing stock drag audit checks the new pin value but not camera equality. Separate camera-pass receipts do not prove that the active model handle cannot also pan/scale the camera. The R221/R242 hidden-layer no-op already covers layer visibility and is not repeated.

The candidate runs only the safe ideal classroom `cylinder-pin-detach` preset on Web and disconnected standalone hosts. It performs one already-established pin-volume 5.0→5.5 L native pointer drag, verifies the actual hit path and parameter/readback, checks that no other authored cylinder input changes, and requires the real model viewport to equal its baseline after every pointer move and after release. It does **not** replay camera gestures, edit temperature, test the initial-condition lock, toggle layers, or inspect any other stock/mode. The single repeated handle movement is necessary to observe the previously unasserted camera side effect; its physics and camera-gate evidence are reused rather than broadened.

## Static validation and status

- Candidate pins the exact R431 T01 plugin/engine/preset, Web and standalone host sources, exporter, audit helper, and prior T01 scripts. Each of the 10 pins matched its expected GitHub blob at the R431 base.
- Relevant authored preset and `pin-volume` source guards matched.
- **PASS**: Node v24.22.3 syntax-only check on the exact GitHub read-back of script blob `5d4f5fd41785c09ee1612a78cc0795842fc9ecc7`.
- **NOT_RUN**: exporter, Web browser, disconnected `file://` browser, actual pointer interaction, screenshots, public runner. No runtime pass or model qualification is claimed. No Action was dispatched and no official ledger count/status was changed.


Root integration R439: changed only the standalone host pin to inspected `aa86241dcc7a2c46fa2d3a5ee7c6dfc217e6bb81`, whose changes since the candidate affect M01 camera and force readback, not T01. Same pass/fail thresholds and original no-runtime author caveat. Runner saves independent results so a HOLD in either test cannot suppress the other's archived proof.
