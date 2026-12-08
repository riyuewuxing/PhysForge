# W02 direct-manipulation audit receipt

**Scope:** W02 only, `wave-2d-ripple-fdtd`. This receipt adds web-origin direct-control evidence for the single-slit, obstacle-shadow, refraction, and fast double-slit presets. The ordinary double-slit web/file control evidence in [RECEIPT_R12.md](RECEIPT_R12.md) is reused without rerun.

**Source and run identity:** repository `riyuewuxing/PhysForge`; source commit `6f1b2edc820208208f9f824d030131d3ebc554f8`; candidate branch `cloud/v4-direct-codex-luna-w02`. Local isolated-runtime run ID `w02-direct-ui-web-luna-20261208`. The SHA-256 of its machine-readable run manifest is `f0684dc9eadd9efce27d1c869b2f138a5a794123694bd402047dea94af6545de` ([run manifest](../../../simulations/wave-2d-ripple-fdtd/evidence/w02-direct-web/w02-direct-ui-run.json)). There is no GitHub Actions run ID for this local run.

**Build and entry point:** the W02-only single-file exporter completed its build and its built-in isolation checks, producing a temporary 2,189,492-byte HTML artifact with SHA-256 `bccac8e413cef50ce5bcf894c99141646c384167c4ab5e9ad96f7878f164be19`. The web interaction run used the isolated W02-only Vite app at `http://127.0.0.1:5173/PhysForge/?model=wave-2d-ripple-fdtd`, source files at the commit above, and a temporary W02 catalog alias. The app reported no page errors or non-loopback requests.

## Observed web interactions

The browser viewport was 1440 × 900 CSS pixels at DPR 1. The simulation canvas measured 1366 × 812 CSS pixels. Geometry actions used Chromium mouse pointer down/move/up events on the visible canvas; refraction used the visible local parameter group and its number field. Each result below was read from the live canvas render state, not inferred from the screenshot. The complete pointer coordinates and before/after values are in the run manifest.

| Preset | Actual interaction and state change | Solver state | Screenshot SHA-256 |
| --- | --- | --- | --- |
| `fdtd-single-slit-diffraction` | Dragged the aperture-width handle from 8 to 10 grid cells; the rendered aperture is 10 rows wide. | `Δt=0.0041666667 s`, CFL `0.0833333`; `t=0`, 0 steps, 0 receiver samples. | [PNG](../../../simulations/wave-2d-ripple-fdtd/evidence/w02-direct-web/fdtd-single-slit-diffraction.png) `beb6acfa26b579c81e2534cfc72ab7d4a4c0f2a57c563be63c43501956d05ed5` |
| `fdtd-obstacle-shadow-bend` | Dragged obstacle half-width from `w=5` to `w=8`; the resulting blocked interval is rows 67–83, 17 actual grid rows. | `Δt=0.0041666667 s`, CFL `0.0833333`; `t=0`, 0 steps, 0 receiver samples. | [PNG](../../../simulations/wave-2d-ripple-fdtd/evidence/w02-direct-web/fdtd-obstacle-shadow-bend.png) `a67e98d75f25e968d3ac6eadeae8e17e30b13cf7287992949a8d74c270f5504e` |
| `fdtd-refraction-snell` | Applied `refractiveIndexN=1.8` through the visible “介质参数” local control; live state changed from preset `1.75` to `1.8`. | `Δt=0.0041666667 s`, CFL `0.0833333`; `t=0`, 0 steps, 0 receiver samples. | [PNG](../../../simulations/wave-2d-ripple-fdtd/evidence/w02-direct-web/fdtd-refraction-snell.png) `3ff5b4b3cee04b937b0856a43ee4ad1b3ee151bbd8d8fc1e508b2208a0f5fd6a` |
| `fdtd-double-slit-fast` | Dragged slit separation from 30 to 34 grid cells; the rendered separation is 34 cells (1.70 m), with the preset source speed held at 2 m/s. | `Δt=0.0041666667 s`, CFL `0.1666667`; `t=0`, 0 steps, 0 receiver samples. | [PNG](../../../simulations/wave-2d-ripple-fdtd/evidence/w02-direct-web/fdtd-double-slit-fast.png) `aa39cc433fb18f9cc5bd220a44ee719cf8526c4dcd31ee0146ccb34eba5be68c` |

The run did not advance a simulation. These screenshots and states establish that the visible controls update the W02 parameters and discrete geometry; they establish no wave phase, diffraction pattern, interference result, or receiver measurement.

## File-origin gate

The single-file build itself passed. Opening `file:///tmp/w02-direct.html` in the cloud Chromium browser was blocked with `net::ERR_BLOCKED_BY_ADMINISTRATOR`; the browser displayed “This page is blocked. Your organization doesn’t allow you to view this site.” Therefore **direct-control file-origin parity is HOLD** for the four interactions above. I did not alter browser policy or use a workaround that bypasses it. Existing offline model/strict-closure evidence is referenced in the manifest and was not rerun; it does not close this new direct-control file-origin gate.

## Applicability and gates

This model is a linear scalar 2D acoustic-wave analogue solved by FDTD, not a hydrodynamic free-surface water-wave model. The obstacle is a blocked-grid mask; refraction uses a slanted piecewise speed field with `c₂=c₀/n`. The screen reports finite-window mean squared displacement `⟨u²⟩`, not energy flux. Those limits matter to interpretation, and this audit made no physical-outcome claim.

- **PASS:** W02 web direct controls for single-slit width, obstacle half-width, refraction index, and fast double-slit separation.
- **PASS by reuse:** ordinary double-slit web/file interaction in `RECEIPT_R12.md`; existing scoped W02 numerical/visual receipts are reused without rerunning valid physics evidence.
- **PASS:** W02 single-file exporter build and its scoped isolation checks.
- **PASS:** the previously run W02 test selection, 4 files / 11 assertions: `directManipulation.test.ts`, `singleSlitGridCaption.test.ts`, `singleSlitWideInk.test.ts`, and `singleSlitStockMeaning.test.ts`.
- **HOLD:** direct-control parity from a `file://` page, blocked by the cloud browser administrator policy.
- **NOT RUN:** a simulation/receiver measurement in this audit; physical touchscreen input; any model outside W02.

No W02 source defect was found in this audit, so no model code was changed. The branch changes are limited to this receipt and W02-local audit screenshots/manifest.
