# R557 — E10 3D camera/presentation candidate

Status: **candidate only; browser and WebGL runtime NOT_RUN by this worker**. Do not promote an E10 row or whole-model status from this file.

## Purpose and boundary

The existing E10 receipts already cover native authored physical interactions/physics in their recorded scopes (including the helical spatial-ray work and the R555 file-origin proof). This candidate adds only the separate missing Web 3D interaction/presentation witness: on the existing safe ideal classroom `uniform-3d-helical-pitch` stock, operate the real OrbitControls-owned WebGL camera at 1280×720 and 3840×2160; show that the explicit spatial-pick tool remains unarmed, that a trusted mouse gesture changes the rendered camera/ownership but not the physical state/time, that the real reset-view control restores the home camera/auto-fit without changing physics, and that actual full-screen 3D stage, axis, title, controls and any visible formula remain in viewport.

It does **not** edit model parameters, play/step the simulation, rerun a physics oracle, operate any apparatus, touch the negative-field cases owned by the parent, test file-origin, or claim full E10 closure. It does not alter product, UI, shared components, workflow, Actions, ledger, or main.

## Exact source baseline

- Candidate branch: `cloud/v4-direct-dot-e10-3d-camera-r556`
- Product starting point: R556 `dd251ba7acd06227903e009ccd403a1d1b29da99`
- Source blobs pinned by the audit (any difference is an intentional HOLD until reviewed, not a reason to remove the pin):
  - `apps/web/src/components/SimulationStage.tsx`: `43f77395234a3bdb571c3477398b4ff2d3c4c285`
  - `apps/web/src/stage/ThreeStage.tsx`: `cdfa1489a99598aef0944d9c22c0537cb26382f7`
  - `apps/web/src/App.tsx`: `474fb402dd40d8d87cb23c1f59dbfb0173e62480`
- Camera/owner signals are the real rendered `data-axis-orientation`, `data-e10-auto-fit`, trusted pointer events whose target is the actual `three-stage-container canvas`, and `data-magnetic-rendered` / `data-sim-time`. The tool stays `aria-pressed=false`; no synthetic pointer events are dispatched.

## Audit and validation

- New audit: `scripts/audit-dot-direct-e10-3d-camera.mjs`
- It is parameter-free with respect to physics and does not start a new workflow. It imports the repository's existing `startDistServer` and `launchBrowser`.
- After a normal supported build has produced `apps/web/dist/index.html`, the authorized public runner can run:
  `pnpm exec node scripts/audit-dot-direct-e10-3d-camera.mjs`
- It records actual per-viewport source SHA, camera state/ownership, physical state invariance, UI geometry, trusted event trace, screenshots and SHA-256 report at `artifacts/dot-direct-e10-3d-camera/`. It runs each viewport independently so a failure at one size does not hide the other result.
- Node ESM syntax check passed on the exact GitHub readback of the new script. This worker did **not** build the app, launch Playwright/WebGL, execute the browser audit, collect runtime screenshots, or invoke Actions. Those remain NOT_RUN until the parent executes the exact candidate in the approved public runner.
- Even if both scripted cases pass, this is only a scoped 3D camera/presentation receipt. It does not imply all 9 E10 presets, disconnected mode, full A–G, or whole-model acceptance.

## Candidate commit

The audit source and this handoff are isolated to this branch. Parent owns integration and actual public-runner execution; preserve the source pins and report any runtime HOLD without relaxing assertions.
