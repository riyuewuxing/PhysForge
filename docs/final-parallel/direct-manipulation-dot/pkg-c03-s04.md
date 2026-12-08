# C03 / S04 direct-manipulation package receipt

Branch: `cloud/v4-direct-dot-c03-s04`

Base: `149b88402bb611299e292050c8dd46bdbb0e5425` (observed public Dot branch head at assignment). Package code candidate: `29d8998937d1d3780937548958f3425b8cff3c35`. The sequential content-API commits are `c603aa1230e859c79c02e8f2c0efbd63fa325c4c`, `db63789164b6910ec715226f9bf9bdbf077e57ee`, `fc2ab88ff06a3bc465d8c1449ea5f0e7682849b3`, `75ce6bdd7bf61dcfcf4cd001cdf7a75dc5a7ce80`, `5553456f34f1898bded7d9f5297dda835aa3f1fe`, `ffd0eca0d8392122e74ab2d2ea2e08c0715feb49`, and `29d8998937d1d3780937548958f3425b8cff3c35`. This receipt is package-local and does not promote either model in a global qualification ledger.

## Changed package scope

- C03: `simulations/comp-relativity-quantum-tunneling/{engine.ts,plugin.ts,engine.test.ts,PHYSICS_SPEC.md}`
- S04: `simulations/stse-gravity-assist-rendezvous/{plugin.ts,engine.test.ts,PHYSICS_SPEC.md}`

## Actual code changes

- C03 adds two independent initial-input scalar groups for the TDSE packet and potential topology/width, while retaining the real potential-height drag as the sole direct `barrierHeightV0` editor. Its moving-state handle is suppressed after the TDSE advances and when the stored state/input key does not match the selected mode inputs. The mode-specific Lorentz boost scalar is anchored on the displayed observer axis; the actual event point continues to own only event coordinates. Minkowski remains `static-analytic`.
- S04 exposes local-mode inputs at their actual symbol/frame anchors. The gravity-assist impact marker remains the sole `impactParam`/side editor; its world coordinate stays absolute and the verified host effective viewport translates the drawn body/craft/trace and the control together into planet-frame screen coordinates. It is no longer offered after the flyby clock advances. The circular-orbit comparison adds an initial tangential-velocity-vector handle: its endpoint uses the renderer's exact `0.42` vector scale, drag projection changes only `deltaVFraction`, ignores radial pointer motion, snaps to the declared 0.01 lattice, and locks after start. The model metadata and exported-scene title now call the second mode a phase comparison (not docking).
- Both models require their visible physical layer for the hit target/control group. No shared host, renderer, workflow, engine-framework, test-runner, CI, or public release files were changed.

## Scoped unit-test targets (not run in this worker environment)

- `pnpm exec vitest run simulations/comp-relativity-quantum-tunneling/engine.test.ts simulations/stse-gravity-assist-rendezvous/engine.test.ts`
- The new assertions cover mode-limited groups, state/input boundary, existing parameter ownership, frame-correct initial flyby handles, true vector endpoint correspondence, signed tangential Δv mapping and radial rejection. Existing physics/orbit tests remain unchanged.

## Required parent acceptance / browser oracle (not performed here)

1. Load each model's stock presets; record exact product SHA, model and preset IDs, active fields, visible `main`/`orbit` layer, and current state time.
2. In C03 TDSE at (t=0), verify packet and potential topology groups are reachable only on the plotted initial wavepacket/potential, dragging the existing height handle changes only `barrierHeightV0`, and each control updates the exact inspector value. Start the TDSE, pause at nonzero (t), then show that the old potential geometry handle cannot be dragged and initial-scalar groups are not editable. Reset and repeat. Switch to Minkowski: verify the β control lies on the rendered (ct') observer axis, the event marker moves (x,ct), β and interval readouts update from their own inputs, and the displayed clock remains stopped at (t=0).
3. In S04 trailing and leading flyby presets, record the drawn signed (b) marker in both heliocentric and planet-frame views; dragging on the marker changes (b)/side on the declared range lattice. After a real nonzero-time step, verify no initial-condition handle remains available. Confirm the local μ/rp scalar group appears at the selected frame's planet marker.
4. In the circular phase-comparison preset, record the target orbit, tracked path, arrow origin/tip, phase-lag telemetry and explicit “non-docking” label. Drag along the actual initial velocity endpoint; verify the appropriate direction and Δv value change, no radial velocity is introduced, and after advancing time the initial vector handle is locked. A visually plausible trajectory alone is not a physics pass: compare the resulting first-target-period phase difference against the recorded model outputs and retain actual event/timestamp/hash evidence.
5. Capture original viewport screenshots before/after each drag, actual interaction traces, and output values at 1280x720 plus a narrow phone viewport. These targets must be run on the same built candidate; this receipt is a test/evidence plan, not a browser or strict A-G pass.

## Truthful status

This worker did not run repository tests, typecheck, a browser, or CI. No screenshots, recordings, or browser traces were produced. Code/test changes are candidate only; parent acceptance remains pending. No claims of strict A-G acceptance or model completion are made.
