# S02 compact static owner/presentation candidate (Round 8)

## Baseline and scope
- Repository: `riyuewuxing/PhysForge`
- Exact requested base: R592 `801c60ec42af829a356923e9223dc2af6c271665`
- Isolated branch: `cloud/v4-direct-dot-s02-static-compact-r8`
- Candidate: `scripts/audit-dot-direct-s02-static-compact-r8.mjs` (final source blob `b0d95b27a97a907142d9b2dd3b1950d4fb531b06`; final syntax check was against the fetched committed bytes).
- Only stocks in the candidate: `hall-electron-vs-hole` and `flowmeter-open-circuit`, at an untouched initial frame in Web and exported standalone-file origin. No other device/preset is selected, exported, or tested.

## Existing evidence reused
- `PRESET_DIRECT_PROGRESS.tsv` at R592 (blob `a120837aa2d2b831a53fd404ce759588c4e16727`) records both stocks as paired Web/file `SCOPED_PASS`, from runs `48019482518` and `48020091359`.
- R27 receipt `RECEIPT_R27.md` (blob `ee7e4118bdd72076e6d35baa31d3056eacefcb78`) records the signed Hall/flow Web check in run `48019482518`, source `c4a6f1179a7fa07da05ea2afea0381641b31050a`. The Web artifact `16149311768` has archive digest `sha256:76a0f34d9036a2ee9a70397da2d4a093abe88de84155d23165761700b65acb76`; the companion offline artifact `16149117183` has digest `sha256:664f5954cb87fba96df8a508893849446aaf1f1ba9798a7eb1562060415d6445`.
- R30 receipt `RECEIPT_R30.md` (blob `049da0d6fca3536bb7a77dab68f593ac2ccf8b23`) states the disconnected S02 Hall and flow directional rows also passed in run `48020091359`, source `f6eba2721aec0f23917aa997dec211f1b904e21b`; offline artifact `16149670944`, digest `sha256:1156d0934242851bd5190ec749bf0c50d81e56c742ea80da26520f84d9416e3d`.
- Those receipts describe S02's actual signed Hall / flow readouts, direction, visible labels, and input adjustments. They do not establish compact owner-button reachability. The old directional harness uses a `1920×1080` viewport and parameter-inspector controls.
- Current R592 plugin blob `09444774f43f3b69ff2cbbf03d8b2fd6ad0abf0e` anchors `hall-material-inputs` to the actual Hall semiconductor and `flowmeter-inputs` to the actual pipe, both requiring the `main` layer. The focused test blob `4af8a3f3abca14a463c2a947a9d5905a8c69820f` checks those model-local keys/anchors. The current shared rendering path uses `DirectScalarControls.tsx` blob `b40263d01934b2bb817f322bb8284c83c569ff0f` and Stage blob `93f8643189ac67289b023a465b6768d25eb6dd9b`; no shared files are changed here.

## Actual evidence gap and proposed gate
The gap is narrowly **unverified compact static reachability**, not an established product bug: current paired directional receipts are desktop-sized and do not report whether the newly added local owner buttons remain visible, fit the scene, and receive a real center hit at a 390×844 browser viewport.

The candidate has four read-only rows (two permitted stocks × Web/file):
- Confirm the selected authored preset/device from the actual page and rendered `deviceRendered` telemetry at t=0.
- Confirm the true model-local owner button is visible, within the real canvas, and is the topmost element under its center; do not open it.
- Confirm real `deviceFraming` bounds fit the compact canvas, then require both the rendered state and camera metadata to remain byte-for-byte unchanged after passive observation.
- Save a viewport PNG and standalone HTML hash if a root-owned public runner executes it.

The candidate does not change any field, carrier, B, voltage/current, model mode, clock, camera, or UI. It does not test dynamics, calibrate a device, inspect or alter workflows/ledger, or claim whole S02 acceptance. A hit/reachability pass would remain scoped evidence only.

## Validation state
- ESM syntax check against the exact committed script bytes: **PASS**.
- Browser/build/export, file-origin execution, screenshots, and public artifact verification: **NOT_RUN** by this worker. The root may run the candidate on the approved public fixture; do not treat this note as a pass or formal A–G sign-off.
- The cited R27/R30 workflows had aggregate run-level failures due to other included scopes; only the specifically documented S02 subresults are reused here. Do not misrepresent those workflows as fully green.
