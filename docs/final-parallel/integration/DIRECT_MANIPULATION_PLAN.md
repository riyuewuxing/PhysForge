# Direct manipulation expansion — source audit and design contract (2026-12-08)

Scope: 42 permitted models in catalog; S03 isolated and not read/executed. Source baseline facbf97c (B3 verified); W01 later change separately tested. Actual plugin.ts source snippets reviewed for all 42 rows, including getControlHandles and conditional branches. All 42 expose a handle method; this is **not** a measured parameter coverage, every-mode interaction, or offline acceptance statement. Existing handles below are representative, not exhaustive. Proposed controls require exact schema/geometry/engine review before implementation.

## Research-backed interaction principles

- Shneiderman, direct manipulation: persistent representations of objects, physical actions, immediately visible incremental/reversible feedback. Source: https://www.cs.umd.edu/users/ben/about.html and https://www.tandfonline.com/doi/abs/10.1080/01449298208914450 .
- PhET research/design and student interviews: https://phet-origin.colorado.edu/en/research ; https://phet.colorado.edu/publications/PhET%20Interview%20Paper%20Final.pdf#page=15 (direct-grasp finding from indexed excerpt; not a full-paper review). Direct object manipulation is a design heuristic grounded in interview findings, not proof of learning effectiveness in this product.
- MIT learnability notes: https://designftw.mit.edu/lectures/learnability/ . For nonspatial quantities, labelled commands/controls are more honest than invented physical analogies.

## Implementation contract

1. Class G: geometric input — edit actual point, segment, vector, axis, radius or dimension, invert exact mapping; use the same param schema bounds/step and engine as inspector. Hit visible actual object rather than invisible placeholder. No derived output editing masquerading as an independent input. Distinguish actual world dimensions from stylized symbols.
2. Class S: scalar without natural coordinate — design a reusable compact object-local labelled value chip/rail (mass, resistance, refractive index, material constants, frequency). Horizontal delta or explicit +/- controls must have labelled unit, known step, exact value, keyboard access and a reset/undo path. Bind same param source; do not replace the approved inspector or pretend moving an object's shape represents the scalar. This generic chip is a proposed next implementation, not shipped in B3/W01.
3. Class D: discrete/topological — real switch or valid mode/level choice; don't pretend interpolation is physical. Class O: computed/observed — read-only display; choose correct independent input instead.
4. Initial-condition controls are available only at valid initial state or an explicit reset/edit transition; do not silently teleport a running system. Probe/location controls may use explicit mode-defined semantics. Preserve history validity and parameter changes' declared reset semantics.
5. Pointer and touch: consistent CSS-pixel hit tests, layer/POE visibility, capture/cancel, no competing camera fit during drag, background pan/pinch remains distinct; verify zoom/DPR, close targets and supported reference frames. Render physical anchors with compact affordance, value readout on hover/active; avoid duplicate text and inspector/tool/plot occlusions. No invisible interactive target if the layer is hidden (except actual always-painted symbols).
6. Acceptance for each new mode/param: exact inverse/quantization/physical invariant tests + actual mouse and touch gesture (not direct JS callbacks) + inspector→model/model→inspector/readout + boundary and hidden-layer checks + approved shell geometry and real screenshots. Offline file:// gesture parity for each enabled model; recheck export caps. 3D requires actual projected hit geometry and separate orbit gestures. Static source inventory never equals acceptance.

## 42-model adaptation ledger

| Model | Source directory | Existing observed handle(s) | Next candidate work (not yet accepted) |
|---|---|---|---|
| B1 | em-bounded-magnetic-field | launch-velocity, field-scale | Launch vector and actual boundary handles; B/E strength, q/m as explicit object-local values. |
| B2 | circuit-dc-capacitor-mna | slider-resistor | Real slider, switches and editable component R/C/emf badges; topology edits only through valid circuit-builder actions. |
| B3 | optics-ray-studio | incident ray segment, slab thickness, prism apex, fiber width, object and focus points (verified run 48005366093) | Material n1/n2 and wavelength as attached scalar controls; schematic slit/screen sizes are not metric geometry. |
| B4 | mech-free-sandbox | mass-ratio | Real initial position, velocity, slope, rope constraint handles; mass, friction, spring constants as attached scalar values. |
| B5 | builder-custom-ode-lab | initial-pos (includes initialVel in applicable templates) | Initial phase-space point with explicit physical chart units; independent coefficients remain value controls. |
| M01 | mech-kinematics-chase | initial-gap at t=0 | Initial gap, speed vector, acceleration/time interval as labelled chart controls; do not move a current trajectory as if initial. |
| M02 | mech-dynamic-equilibrium | pull-angle | Force input magnitude/angle or support geometry where independent; never directly edit resultant solved forces. |
| M03 | mech-constrained-velocity | initial-angle at t=0 | Actual rope/rod initial geometry; driver speed magnitude; respect holonomic constraint. |
| M04 | mech-projectile-coupling | launch-vec at t=0 | Full actual launch arrow, incline/surface geometry if editable; drag initial speed/angle only at reset. |
| M05 | mech-block-conveyor | carrier-initial-velocity at t=0 | Actual belt/board velocity arrow, initial block position if supported; local μ and mass, not friction output. |
| M06 | mech-vertical-circular | radius-handle | Radius and initial velocity; physical guide/rope geometry and valid terminal-state behavior. |
| M07 | mech-conical-turntable | length, radius-a, radius-b at t=0 | Length/radii, angular-speed control (not solved angle), mass/μ local values; valid radius ordering. |
| M08 | mech-spring-separation | initial-compression at t=0 | Spring end geometry and initial compression; k/m values on objects; no editable separation outcome. |
| M09 | mech-collision-recoil | impact-b at t=0 in oblique mode | Initial velocity vectors, impact parameter, mass/e on bodies; collision results remain outputs. |
| M10 | astro-orbital-mechanics | periapsis-speed, target-r2 at t=0 | Initial velocity vector and target orbit radius; local central-mass/scale values; orbital outputs read-only. |
| M11 | mech-shm-resonance | initial-angle at t=0 | Actual initial pendulum position, length; drive and damping controls; avoid editing moving state silently. |
| E01 | em-electrostatic-field | q1-pos, q2-pos | Charge positions plus local signed charge and test-particle inputs; field vectors are computed outputs. |
| E02 | em-capacitor-millikan | top-plate-dist, top-plate-area, probe-p | Plate edge/face and probe; local voltage/charge/mass values; preserve isolation or constant voltage mode. |
| E03 | em-ac-field-oscilloscope | eq-field | Editable applied field vectors, plate geometry and source parameters; waveform/trajectory outputs read-only. |
| E04 | em-induction-double-rod | external-force-rod1 when positive | Actual applied force arrow with zero-force recovery and rails/initial rod geometry if independent; R/B as attached values. |
| E05 | em-wireframe-rotation | loop-size | Actual loop extent/orientation at initial state and applied rotation; flux/emf outputs read-only. |
| E06 | em-eddy-vortex-field | cyl-radius, pendulum-angle | Boundary radius, starting pendulum angle; applied field/rate values and no eddy-current output dragging. |
| E07 | em-ac-generator-rms | duty-cycle (square-wave mode) | Real switch/duty graph control, coil orientation/speed and applied B; RMS read-only. |
| E08 | em-transformer-grid | transformer-adjust | Object-local turns ratio or resistance with explicit units; no fictitious metric geometry for turns. |
| E09 | em-lc-rlc-oscillation | drive-omega in RLC mode | Real switch, component-labelled L/C/R/drive frequency, initial charge if supported; current/phase read-only. |
| E10 | em-3d-magnetic-fields | particle-vperp (planar handle) | 3D ray-pick/projected handles for independent vectors and coil geometry; distinguish orbit camera from parameter control. |
| W01 | wave-vibration-coupling | wave-probe; new source-pair, amplitude and wavelength controls in source 29934694 (verification pending at audit time) | Initial crest/trough with exact phase geometry; source separation changes pair symmetrically; frequency and phase as explicit value controls. |
| W02 | wave-2d-ripple-fdtd | slit-sep | Actual source/slit edges and integer-grid geometry; enforce valid aperture width/separation; no invalid FDTD execution. |
| O01 | optics-wave-interference | wavelength-tune | Local wavelength plus explicit wedge/curvature/grating input controls; distinguish schematic not-to-scale from metric geometry. |
| T01 | thermo-piston-gas-laws | thermo-control (mode dependent) | Piston/tube initial geometry where physical; heat/load/moles/T explicit values; p,V,T constraints enforced. |
| T02 | thermo-cycles-kinetic-md | md-speed-scale, carnot-t-hot | Object-local temperature/volume/molecular input controls; cycle vertices only with thermodynamically valid constraints. |
| N01 | modern-photoelectric-compton | compton-scatter-angle, anode-voltage-point, incident-wavelength | Whole incident/scatter input arrows and explicit wavelength/voltage controls; solved recoil energy read-only. |
| N02 | modern-rutherford-bohr | impact-param-b, probe-energy | Initial impact geometry and beam energy; discrete levels via explicit selection, no continuous artificial level dragging. |
| N03 | modern-nuclear-recoil-decay | cloud-magnetic-field, half-life-slider, control-rod-absorption | Applied field and actual independent slider controls, statistical input values; sampled decay outcomes read-only. |
| S01 | stse-tokamak-magnetic-mirror | mirror-coil-span, tokamak-major-radius | Actual coil/ring geometry with 3D selection; applied B and initial velocity explicit controls. |
| S02 | stse-em-devices-suite | device-b-field, device-e-field | Device-specific field vectors/plates/selector input; source values; never edit derived Lorentz force as input. |
| S04 | stse-gravity-assist-rendezvous | impact-parameter (gravity-assist) | Initial aiming geometry and maneuver vectors; preserve trajectory/energy/momentum constraints. |
| X01 | exp-mechanics-error-lab | tape-ruler-origin | Actual ruler and measured setup, permitted independent calibration/input controls; preserve measurement error model. |
| X02 | exp-electrical-error-lab | vernier-jaw, micrometer-thimble | Physical jaw/thimble gestures and electrical apparatus controls where mode supports; quantization exact. |
| C01 | comp-rigid-rolling-slip | initial-velocity, initial-omega at t=0 | Initial linear/angular vector and radius where independent; local inertia/μ values. |
| C02 | comp-chaos-normal-coriolis | double-pendulum-bob1, double-pendulum-bob2 at t=0 | Both initial bob angles/lengths, independent drive or rotation values; preserve constrained geometry. |
| C03 | comp-relativity-quantum-tunneling | spacetime-event, potential-height at t=0 | Actual event coordinates, barrier width/height and wavepacket initial settings; discrete outputs remain read-only. |

## Work order

First close B3 and W01; then reusable scalar control and B2/B1/E04/M04/M05/E01/E02, where instructor input has a natural object. Continue by family through M/E/W/O/T/N/S/X/C and B4/B5 with dedicated constraints. Audit per-mode parameters and verify all eligible presets, not merely default states. Preserve formal qualification and HOLD restrictions. No isolated S03 work or release until authorized. Research and source scan are done; all proposals in this ledger are not implemented until accompanied by actual receipts.
