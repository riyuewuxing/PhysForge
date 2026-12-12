// A family is a build capability, not a user preset. Direct aliases resolve
// before this table. An unknown model keeps the old schema dispatch. Never feed
// any other model's identity, plugin or code to the pupil's single-file app.
const compiled = new Map(Object.entries({
  "circuit-dc-capacitor-mna": "circuitSlice",
  "builder-custom-ode-lab": "odeSlice",
  "mech-free-sandbox": "mechanicsSlice",
  "optics-ray-studio": "opticalSlice",
  "comp-chaos-normal-coriolis": "advancedSlice",
  "comp-rigid-rolling-slip": "rollingSlice",
  "em-3d-magnetic-fields": "magneticSlice",
  "em-ac-generator-rms": "generatorSlice",
  "em-capacitor-millikan": "capacitorSlice",
  "em-eddy-vortex-field": "eddySlice",
  "em-electrostatic-field": "electroSlice",
  "em-induction-double-rod": "inductionScope",
  "em-lc-rlc-oscillation": "lcSlice",
  "em-transformer-grid": "transformerSlice",
  "em-wireframe-rotation": "wireSlice",
  "exp-electrical-error-lab": "electricalErrorSlice",
  "exp-mechanics-error-lab": "mechanicsErrorSlice",
  "mech-block-conveyor": "contactSlice",
  "mech-conical-turntable": "turntableSlice",
  "mech-constrained-velocity": "constrainedSlice",
  "mech-dynamic-equilibrium": "equilibriumSlice",
  "mech-kinematics-chase": "chaseSlice",
  "mech-shm-resonance": "shmSlice",
  "mech-spring-separation": "springSlice",
  "mech-vertical-circular": "verticalSlice",
  "optics-wave-interference": "waveOpticsSlice",
  "thermo-cycles-kinetic-md": "thermalCycleSlice",
  "thermo-piston-gas-laws": "thermoSlice",
  "wave-2d-ripple-fdtd": "rippleSlice",
  "wave-vibration-coupling": "waveSlice"
}));
export const nativeFamily = directory => compiled.get(directory) ?? '';
