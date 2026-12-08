# N01 / N02 direct-input package

Branch: `cloud/v4-direct-dot-atomic`  
Fork point: latest public `cloud/v4-direct-manipulation-dot` observed at `ba8c3ee696b9a75f796c7a24300b932f23a45ffe`. Work is limited to the N01/N02 plugins, their model-local tests, and this evidence specification.

## Parameter identity and scope

| Model / mode | Existing physical controls preserved | Added local inputs | Discrete choices | Read-only outputs |
|---|---|---|---|---|
| N01 photoelectric | Existing incident-wavelength control follows the incident-beam depiction; anode voltage remains on the measured I–U graph point. | Intensity P at the source; custom work function W₀ only when custom cathode material is selected; reference wavelength/intensity only while the same-material reference is enabled. | Experiment mode, cathode material, and reference on/off. | Emission/current, stopping voltage Uc, maximum kinetic energy Ekm, cutoff values and both curves. No result is a drag input. |
| N01 Compton | Existing θ handle is on the scattered-photon vector; forward and backscatter limits remain 0° and 180°. | Incident X-ray wavelength λ attached to the incident-photon apparatus. | Experiment mode. | Δλ, scattered energy, recoil energy/vector and conservation residuals. |
| N02 Rutherford | Existing signed impact-parameter b rail is retained. | Alpha initial kinetic energy Kα near the incoming beam; target charge Z₂ near the fixed target nucleus. | Experiment mode. | Integrated trajectory, force, scattering angle and closest approach. The target remains an ideal fixed point charge; no nuclear radius, recoil, nuclear force or quantum effect is implied. |
| N02 Bohr | Existing E_probe rail remains the probe-energy input; no energy-level or emitted-photon output is draggable. | n_max and emitting population mode at the energy-level diagram; probe kind at the independent ground-state probe rail. | Bohr mode, ensemble vs single-atom cascade, and photon vs electron probe. | Hydrogen line positions/count/color, excitation outcome, residual energy and ionization state. The model is n-only; it does not depict an electron orbit or claim transition probabilities. |

Only inputs active in the selected mode are exposed by the object-local groups. In photoelectric mode the material group includes W₀ only for `cathodeMetal='custom'`; the reference group includes λ_ref and P_ref only while its toggle is on. In Compton mode no photoelectric controls are exposed. In N02 the Rutherford and Bohr groups are mutually exclusive. No local group contains a computed observation or duplicates an input already controlled by its model-specific visible handle.

The Rutherford impact handle is gated to a matching Rutherford state at t=0. This matters because the engine integrates the physical trajectory once from its initial conditions; editing b after elapsed demonstration time would trigger the engine's input-key mismatch path and reconstruct the initial state. The web host separately gates local scalar editing to a displayed initial frame (frame.t === 0), not merely a paused frame. Bohr and N01 are static analytic comparisons with no physical elapsed-time claim. All groups require their visible host layer: apparatus / characteristic for N01 and main for N02.

## Physical checks represented in package tests

- Photoelectric control groups are checked against current mode-specific parameter declarations; custom W₀ and reference controls are conditional. A physical regression checks that intensity scales empirical current without shifting cutoff/stopping energy, and closed-shutter or sub-threshold illumination yields zero current.
- Compton scalar coverage is limited to incoming λ; θ remains on the photon-vector geometry. Tests verify zero-angle no-transfer / undefined recoil direction and 180° maximum wavelength shift, plus the conservation invariant.
- Rutherford groups exclude b and all computed results. A targeted test checks the b input rail is absent once the integrated trajectory has advanced, preventing accidental teleport/reset.
- Bohr groups expose n_max, population semantics and probe type while leaving E_probe on its existing rail. Tests check that ensemble n=6 has 15 allowed pairs, a single-atom cascade has 5 adjacent steps, and the same 12.5 eV input does not resonantly excite a photon but can excite an electron to the highest permitted example level with the remaining energy explicit.

## Browser acceptance oracle for the root task

Run against one public, same-source browser candidate; record actual SHA, before/after originals, console/network outcome and accepted parameter values. These checks have **not** been run in this worker.

1. N01 photoelectric: open `photoelectric-sodium-violet`; use the existing beam-wavelength and I–U voltage handles without duplicating them. Open the source group and double P: at the same voltage and wavelength, current/saturation scale changes while Uc and Ekm do not. Select Zn to verify threshold behavior; select custom to expose W₀. Toggle the reference off/on and ensure λ_ref/P_ref appear only when active. Hide apparatus and characteristic separately; their groups must disappear with their owner layer.
2. N01 Compton: open `compton-molybdenum-90deg`; edit λ through the incident-photon local group and θ only on the existing scattered-vector handle. Test θ=0° and 180°, confirming no recoil direction is reported at 0°, and read the same-step energy/momentum closure outputs. Do not move the computed recoil vector as if it were an input.
3. N02 Rutherford: open `rutherford-gold-foil-scatter`; use the Kα/Z₂ local inputs and existing signed b rail at t=0. Check the resulting independently integrated track, analytical-vs-numerical angle, energy drift and closest approach using the model's invariant tolerance. Start and advance time: the b grip and local initial-condition editor must no longer permit changes until reset to a valid t=0 frame. Verify the actual trajectory is not silently restarted by a drag.
4. N02 Bohr: open `bohr-balmer-ensemble-vs-single`; vary n_max and population type locally, then alter E_probe only on its existing rail and toggle photon/electron probe type. Verify line-count semantics and the 12.5 eV photon-vs-electron contrast, explicit energy balance, static t=0, and no draggable spectral output.
5. For all four modes, confirm local controls disappear when apparatus, characteristic, or main is hidden; right-panel/formula/observable state synchronizes on commit; and pointer interaction does not take over pan except on real handles. Physical touch-device testing remains `NOT_RUN` unless directly captured.

## Worker execution status

The two model test files are source-only additions. No local checkout is available in this read-only worker environment; no tests, build, screenshot, browser event, or offline `file://` run has been executed here. All such items are **NOT_RUN** pending root's isolated public acceptance run. No strict model signature, ledger update, release or deployment is claimed.
