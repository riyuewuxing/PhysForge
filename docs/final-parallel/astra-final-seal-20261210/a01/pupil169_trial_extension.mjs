// Native projection is added only to named, independently reproduced classroom cases.
// Unknown/custom export, unlisted sibling or different model does not compile this adapter.
const cases={
  "builder-custom-ode-lab": [
    "harmonic-undamped",
    "kepler-elliptical-orbit",
    "lagrangian-driven-pendulum",
    "nonlinear-duffing-expr"
  ],
  "comp-chaos-normal-coriolis": [
    "chaos-double-pendulum",
    "coriolis-rotating-disk",
    "coupled-normal-modes-beat"
  ],
  "comp-rigid-rolling-slip": [
    "bowling-backspin-return",
    "four-rigid-bodies-incline-race",
    "solid-sphere-slip-to-roll"
  ],
  "em-electrostatic-field": [
    "deflection-capacitor-tube",
    "deflection-negative-charge",
    "deflection-neutral",
    "deflection-plate-contact",
    "dipole-opposite-charges",
    "equal-same-sign-charges",
    "uniform-equal-potential",
    "uniform-reordered-potential",
    "uniform-three-point-trisection"
  ],
  "exp-electrical-error-lab": [
    "bulb-divider-vs-limit",
    "caliper-micrometer-drill",
    "emf-voltmeter-across-source",
    "half-bias-rg-bias"
  ],
  "mech-collision-recoil": [
    "boat-person-recoil",
    "boat-zero-speed",
    "elastic-1d-heavy-hits-light",
    "oblique-equal-mass-elastic",
    "oblique-grazing",
    "oblique-miss"
  ],
  "modern-photoelectric-compton": [
    "photoelectric-red-below-cutoff",
    "photoelectric-same-frequency-bright",
    "photoelectric-shutter-closed",
    "photoelectric-sodium-violet"
  ],
  "thermo-cycles-kinetic-md": [
    "carnot-crossed-reservoirs",
    "carnot-ideal-cycle",
    "kinetic-md-300-maxwell",
    "md-400-pollen",
    "md-fast-sample",
    "rect-pv-thermo-cycle",
    "rect-pv-wide"
  ],
  "circuit-dc-capacitor-mna": [
    "divider-lamp-measurement",
    "rc-charging-curve",
    "rc-discharging-curve",
    "closed-circuit-max-power",
    "bridge-capacitor-polarity",
    "nonlinear-diode-iv",
    "closed-power-short-circuit",
    "series-parallel-branches",
    "nonlinear-lamp-iv"
  ],
  "mech-free-sandbox": [
    "elastic-equal-mass",
    "inelastic-collision",
    "incline-slide-impact",
    "newtons-cradle-chain",
    "atwood-udwadia-analytical",
    "ideal-spring-oscillator"
  ],
  "optics-ray-studio": [
    "tir-water-air",
    "parallel-glass-slab",
    "prism-dispersion",
    "optical-fiber",
    "double-slit-interference",
    "thin-lens-real-image"
  ],
  "em-ac-generator-rms": [
    "sine-ac-neutral-plane",
    "half-wave-rectifier-rms",
    "duty-square-wave-rms",
    "dc-ac-superposition",
    "full-wave-rectifier-rms",
    "sawtooth-wave-rms"
  ],
  "em-capacitor-millikan": [
    "open-switch-distance-invariant",
    "closed-switch-const-u",
    "millikan-oil-drop-balance",
    "top-plate-grounded-potential",
    "millikan-free-fall",
    "millikan-rise-contact",
    "capacitor-reversed-polarity",
    "capacitor-reference-double-gap"
  ],
  "em-induction-double-rod": [
    "double-rod-momentum-conservation",
    "double-rod-constant-force",
    "single-rod-capacitor",
    "single-rod-battery-drive",
    "unequal-double-rod-momentum",
    "single-rod-ideal-cap-constant-force"
  ],
  "em-lc-rlc-oscillation": [
    "lc-free-energy-exchange",
    "rlc-series-resonance-peak",
    "rlc-damped-decay",
    "rlc-critical-decay",
    "rlc-overdamped-decay",
    "rlc-detuned-driven",
    "lc-lossless-resonance",
    "lc-lossless-detuned",
    "lc-zero-excitation"
  ],
  "em-transformer-grid": [
    "primary-resistor-parallel-users",
    "high-voltage-10x-vs-20x",
    "multi-tap-dual-secondary",
    "grid-10x-reference",
    "grid-infeasible-request",
    "grid-zero-power",
    "multi-tap-open-load"
  ],
  "em-wireframe-rotation": [
    "dual-opposite-field-2x-emf",
    "triangle-loop-linear-emf",
    "rotating-rod-cutting",
    "faraday-copper-disk",
    "wireframe-offgrid-flux",
    "disk-driven-power",
    "disk-reverse-drive",
    "circle-gradient-flux"
  ],
  "exp-mechanics-error-lab": [
    "af-under-compensated-f-intercept",
    "af-over-compensated-a-intercept",
    "af-heavy-hanger-bend",
    "af-ideal-compensated-origin"
  ],
  "mech-block-conveyor": [
    "conveyor-horizontal-startup",
    "conveyor-inclined-downward-break",
    "conveyor-misconception-positive-friction",
    "plank-smooth-ground-momentum"
  ],
  "mech-conical-turntable": [
    "turntable-friction-flip",
    "turntable-breakout",
    "conical-pendulum-steady",
    "turntable-a-dominant",
    "turntable-balanced",
    "conical-pendulum-rest"
  ],
  "mech-constrained-velocity": [
    "boat-dock-winch",
    "ladder-sliding-wall",
    "wedge-vertical-rod",
    "dual-rope-asymmetric"
  ],
  "mech-dynamic-equilibrium": [
    "dead-knot-triangle",
    "active-pulley-symmetry",
    "similar-triangle-support",
    "hemisphere-suspended-rope",
    "hinged-rod-compression-tension",
    "fixed-rod-support-moment"
  ],
  "mech-kinematics-chase": [
    "brake-safe-margin",
    "catchup-acceleration",
    "both-braking-lock"
  ],
  "mech-shm-resonance": [
    "small-angle-pendulum-reference",
    "large-angle-nonisochronous",
    "damped-phase-spiral",
    "forced-resonance-peak",
    "zero-angle-equilibrium",
    "undamped-resonance"
  ],
  "mech-spring-separation": [
    "horizontal-natural-length-sep",
    "incline-spring-sep",
    "external-pull-early-sep",
    "spring-recontact",
    "spring-zero-tangent",
    "spring-initial-release"
  ],
  "mech-vertical-circular": [
    "smooth-dome-derail",
    "inner-loop-subcritical",
    "light-rod-full-loop",
    "inner-loop-critical",
    "outer-launch-release",
    "inner-loop-side-turn"
  ],
  "optics-wave-interference": [
    "air-wedge-flat-fringes",
    "air-wedge-concave-defect",
    "newtons-rings-standard",
    "grating-missing-order-3",
    "wedge-zero-angle",
    "wedge-convex-defect",
    "newton-bright-center",
    "grating-rational-missing",
    "grating-single-slit",
    "grating-overlap-invalid",
    "newton-dense-outer-rings"
  ],
  "thermo-piston-gas-laws": [
    "cylinder-pin-detach",
    "mercury-tube-inverted-spill",
    "vacuum-pump-boyle-strokes",
    "cylinder-cooling-hit-pin",
    "mercury-spill-conserved",
    "mercury-horizontal-reference",
    "pump-injection-stages",
    "pump-zero-stroke"
  ]
};
export function licensedPupilProjectionPlugin(model,authored,embedded) {
  const keys=cases[model]; if(!keys||embedded||!keys.includes(authored))return [];
  const edits=[
    ["  const [parameterPanelOpen,setParameterPanelOpen]=useState(()=>!window.matchMedia('(max-width: 600px)').matches);",
     "  const [parameterPanelOpen,setParameterPanelOpen]=useState(()=>!window.matchMedia('(max-width: 600px)').matches);\n  const [licensedProjection,toggleLicensedProjection]=useLicensedProjection(activePresetId,"+JSON.stringify(keys)+",bigScreen,parameterPanelOpen,setBigScreen,setParameterPanelOpen);"],
    ["onClick={() => setBigScreen((b) => !b)}","aria-pressed={bigScreen}\n            onClick={toggleLicensedProjection}"],
    ["data-model-id={targetPlugin.meta.id}","data-model-id={targetPlugin.meta.id}\n      data-licensed-pupil-projection={licensedProjection ? 'yes' : undefined}"],
    ["const plot = new uPlot(\n      {","const plot = new uPlot(\n      licensedPupilOptions({"],
    ["      },\n      measuredScope?[[0],[null],[null]]:[[0],[0],[0]],","      },wrap),\n      measuredScope?[[0],[null],[null]]:[[0],[0],[0]],"],
    ["plot.setSize({ width: Math.max(280, uplotWrapRef.current.clientWidth), height: 150 })","plot.setSize(licensedPupilSize(uplotWrapRef.current))"],
    ["waveNodeSpan,zeroExcitationScope]);","waveNodeSpan,zeroExcitationScope,licensedProjection,parameterPanelOpen]);"]
  ];
  return [{name:'physforge-explicit-native-classroom-projection',enforce:'pre',transform(code,id){
    if(!id.replace(/\\/g,'/').endsWith('/src/SingleFileApp.tsx'))return null;
    for(const [from,to]of edits){if(code.split(from).length!==2)this.error('Pupil native adapter requires source review: '+from.slice(0,45));code=code.replace(from,()=>to);}
    return {code:"import {useLicensedProjection,licensedPupilOptions,licensedPupilSize} from './licensedPupilProjection.js';\n"+code,map:null};
  }}];
}
