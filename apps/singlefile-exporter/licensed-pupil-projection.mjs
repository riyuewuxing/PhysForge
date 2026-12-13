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
  "mech-free-sandbox": [
    "elastic-equal-mass",
    "inelastic-collision",
    "incline-slide-impact",
    "newtons-cradle-chain",
    "atwood-udwadia-analytical",
    "ideal-spring-oscillator"
  ],
  "em-ac-generator-rms": [
    "duty-square-wave-rms",
    "sawtooth-wave-rms"
  ],
  "em-transformer-grid": [
    "primary-resistor-parallel-users",
    "multi-tap-dual-secondary",
    "multi-tap-open-load"
  ],
  "exp-mechanics-error-lab": [
    "af-under-compensated-f-intercept",
    "af-over-compensated-a-intercept",
    "af-heavy-hanger-bend"
  ],
  "mech-block-conveyor": [
    "conveyor-inclined-downward-break"
  ],
  "mech-dynamic-equilibrium": [
    "dead-knot-triangle"
  ],
  "mech-spring-separation": [
    "incline-spring-sep",
    "spring-recontact",
    "spring-zero-tangent",
    "spring-initial-release"
  ],
  "mech-vertical-circular": [
    "smooth-dome-derail",
    "light-rod-full-loop",
    "outer-launch-release"
  ],
  "optics-wave-interference": [
    "air-wedge-flat-fringes",
    "wedge-convex-defect"
  ]
};
const added = {
  // These six native classroom entries had a visual-only border toggle, no canvas growth.
  // Each model has its own invocation and switching to an unlisted case ends ownership.
  "comp-relativity-quantum-tunneling": ["minkowski-lorentz-twins"],
  "stse-em-devices-suite": ["hall-electron-vs-hole","flowmeter-open-circuit"],
  "modern-rutherford-bohr": ["bohr-balmer-ensemble-vs-single","bohr-photon-vs-electron-excitation"],
  "modern-nuclear-recoil-decay": ["half-life-mc-ensemble"],
  "circuit-dc-capacitor-mna": [
    "bridge-capacitor-polarity",
    "closed-circuit-max-power",
    "closed-power-short-circuit",
    "divider-lamp-measurement",
    "nonlinear-diode-iv",
    "nonlinear-lamp-iv",
    "rc-charging-curve",
    "rc-discharging-curve",
    "series-parallel-branches"
  ],
  "optics-ray-studio": [
    "double-slit-interference",
    "optical-fiber",
    "parallel-glass-slab",
    "prism-dispersion",
    "thin-lens-real-image",
    "tir-water-air"
  ],
  "em-ac-generator-rms": [
    "dc-ac-superposition",
    "full-wave-rectifier-rms",
    "half-wave-rectifier-rms",
    "sine-ac-neutral-plane"
  ],
  "em-lc-rlc-oscillation": [
    "lc-free-energy-exchange",
    "lc-lossless-detuned",
    "lc-lossless-resonance",
    "lc-zero-excitation",
    "rlc-critical-decay",
    "rlc-damped-decay",
    "rlc-detuned-driven",
    "rlc-overdamped-decay",
    "rlc-series-resonance-peak"
  ],
  "em-transformer-grid": [
    "grid-10x-reference",
    "grid-infeasible-request",
    "grid-zero-power",
    "high-voltage-10x-vs-20x"
  ],
  "em-wireframe-rotation": [
    "circle-gradient-flux",
    "disk-driven-power",
    "disk-reverse-drive",
    "dual-opposite-field-2x-emf",
    "faraday-copper-disk",
    "rotating-rod-cutting",
    "triangle-loop-linear-emf",
    "wireframe-offgrid-flux"
  ],
  "exp-mechanics-error-lab": [
    "af-ideal-compensated-origin"
  ],
  "mech-block-conveyor": [
    "conveyor-horizontal-startup",
    "conveyor-misconception-positive-friction",
    "plank-smooth-ground-momentum"
  ],
  "mech-constrained-velocity": [
    "boat-dock-winch",
    "dual-rope-asymmetric",
    "ladder-sliding-wall",
    "wedge-vertical-rod"
  ],
  "mech-dynamic-equilibrium": [
    "active-pulley-symmetry",
    "fixed-rod-support-moment",
    "hemisphere-suspended-rope",
    "hinged-rod-compression-tension",
    "similar-triangle-support"
  ],
  "mech-shm-resonance": [
    "damped-phase-spiral",
    "forced-resonance-peak",
    "large-angle-nonisochronous",
    "small-angle-pendulum-reference",
    "undamped-resonance",
    "zero-angle-equilibrium"
  ],
  "mech-vertical-circular": [
    "inner-loop-critical",
    "inner-loop-side-turn",
    "inner-loop-subcritical"
  ],
  "optics-wave-interference": [
    "air-wedge-concave-defect",
    "grating-missing-order-3",
    "grating-overlap-invalid",
    "grating-rational-missing",
    "grating-single-slit",
    "newton-bright-center",
    "newton-dense-outer-rings",
    "newtons-rings-standard",
    "wedge-zero-angle"
  ],
  "thermo-piston-gas-laws": [
    "cylinder-cooling-hit-pin",
    "cylinder-pin-detach",
    "mercury-horizontal-reference",
    "mercury-spill-conserved",
    "mercury-tube-inverted-spill",
    "pump-injection-stages",
    "pump-zero-stroke",
    "vacuum-pump-boyle-strokes"
  ],
  "em-induction-double-rod": [
    "double-rod-constant-force",
    "double-rod-momentum-conservation",
    "single-rod-battery-drive",
    "single-rod-capacitor",
    "single-rod-ideal-cap-constant-force",
    "unequal-double-rod-momentum"
  ],
  "em-capacitor-millikan": [
    "capacitor-reference-double-gap",
    "capacitor-reversed-polarity",
    "closed-switch-const-u",
    "millikan-free-fall",
    "millikan-oil-drop-balance",
    "millikan-rise-contact",
    "open-switch-distance-invariant",
    "top-plate-grounded-potential"
  ],
  "mech-conical-turntable": [
    "conical-pendulum-rest",
    "conical-pendulum-steady",
    "turntable-a-dominant",
    "turntable-balanced",
    "turntable-breakout",
    "turntable-friction-flip"
  ],
  "mech-kinematics-chase": [
    "both-braking-lock",
    "brake-safe-margin",
    "catchup-acceleration"
  ],
  "mech-spring-separation": [
    "external-pull-early-sep",
    "horizontal-natural-length-sep"
  ]
};
const layoutByClassroom={
  "thermo-piston-gas-laws/vacuum-pump-boyle-strokes": "licensedThermoHeading",
  "mech-block-conveyor/conveyor-horizontal-startup": "licensedMotionTrace",
  "mech-block-conveyor/conveyor-misconception-positive-friction": "licensedMotionTrace",
  "mech-block-conveyor/plank-smooth-ground-momentum": "licensedMotionTrace",
  "mech-constrained-velocity/boat-dock-winch": "licensedMotionTrace",
  "thermo-piston-gas-laws/mercury-horizontal-reference": "licensedThermoHeading",
  "thermo-piston-gas-laws/mercury-spill-conserved": "licensedThermoHeading",
  "thermo-piston-gas-laws/mercury-tube-inverted-spill": "licensedThermoHeading",
  "thermo-piston-gas-laws/pump-injection-stages": "licensedThermoHeading",
  "thermo-piston-gas-laws/pump-zero-stroke": "licensedThermoHeading",
  "mech-constrained-velocity/dual-rope-asymmetric": "licensedMotionTrace",
  "mech-constrained-velocity/ladder-sliding-wall": "licensedMotionTrace",
  "mech-constrained-velocity/wedge-vertical-rod": "licensedMotionTrace",
  "em-induction-double-rod/double-rod-constant-force": "licensedInductionAxes",
  "em-induction-double-rod/double-rod-momentum-conservation": "licensedInductionAxes",
  "em-induction-double-rod/single-rod-battery-drive": "licensedInductionAxes",
  "em-induction-double-rod/single-rod-capacitor": "licensedInductionAxes",
  "em-induction-double-rod/single-rod-ideal-cap-constant-force": "licensedInductionAxes",
  "em-induction-double-rod/unequal-double-rod-momentum": "licensedInductionAxes",
  "em-capacitor-millikan/capacitor-reference-double-gap": "licensedPanelTrace",
  "em-capacitor-millikan/capacitor-reversed-polarity": "licensedPanelTrace",
  "em-capacitor-millikan/closed-switch-const-u": "licensedPanelTrace",
  "em-capacitor-millikan/millikan-free-fall": "licensedPanelTrace",
  "em-capacitor-millikan/millikan-oil-drop-balance": "licensedPanelTrace",
  "em-capacitor-millikan/millikan-rise-contact": "licensedPanelTrace",
  "em-capacitor-millikan/open-switch-distance-invariant": "licensedPanelTrace",
  "em-capacitor-millikan/top-plate-grounded-potential": "licensedPanelTrace",
  "mech-conical-turntable/conical-pendulum-rest": "licensedCompactLab",
  "mech-conical-turntable/conical-pendulum-steady": "licensedCompactLab",
  "mech-conical-turntable/turntable-a-dominant": "licensedCompactLab",
  "mech-conical-turntable/turntable-balanced": "licensedCompactLab",
  "mech-conical-turntable/turntable-breakout": "licensedCompactLab",
  "mech-conical-turntable/turntable-friction-flip": "licensedCompactLab",
  "mech-kinematics-chase/both-braking-lock": "licensedSpectrumTrace",
  "mech-kinematics-chase/brake-safe-margin": "licensedSpectrumTrace",
  "mech-kinematics-chase/catchup-acceleration": "licensedSpectrumTrace",
  "mech-spring-separation/external-pull-early-sep": "licensedCompactLab",
  "mech-spring-separation/horizontal-natural-length-sep": "licensedCompactLab"
};
export function licensedPupilProjectionPlugin(model,authored,embedded) {
  const layout=layoutByClassroom[model+"/"+authored];
  const sideBySideChannels=["licensedCompactLab","licensedSpectrumTrace","licensedPanelTrace"].includes(layout);
  const additional=!!added[model]?.includes(authored),keys=additional?added[model]:cases[model]; if(!keys||embedded||!keys.includes(authored))return [];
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
  // The native local editor for the seven thermal lessons must never cover
  // the gas box, initial conditions or the P–V path. This branch is compiled only
  // into this one approved classroom model; other transforms are unchanged.
  const thermal=model==='thermo-cycles-kinetic-md';
  if(thermal)edits.push(
    ["function resolveSliceCamera(params:ParamRecord,width:number,height:number){","function resolveSliceCamera(params:ParamRecord,width:number,height:number){\n  if(thermalCycleSlice)return licensedThermalCamera(params,width,height);"],
    ["const tabletDockEligible=inductionScope||opticalSlice||circuitSlice;","const tabletDockEligible=thermalCycleSlice||inductionScope||opticalSlice||circuitSlice;"],
    ["        <div className=\"flex flex-wrap items-center gap-1.5\">","        <div id=\"sf-thermal-owner-editor\" role=\"region\" aria-label=\"热学图局部输入\" />\n        <div className=\"flex flex-wrap items-center gap-1.5\">"],
    ["<DirectScalarControls key={String(params.mode??params.sceneMode??'')}","<DirectScalarControls renderEditor={element=>{const slot=document.getElementById('sf-thermal-owner-editor');return slot?createPortal(<><button type='button' data-testid='sf-thermal-end-local-edit' onClick={()=>{const trigger=document.querySelector<HTMLButtonElement>('[data-scalar-group] button[aria-expanded=true]');trigger?.click();trigger?.focus();}}>返回课堂</button>{element}</>,slot):element;}} key={String(params.mode??params.sceneMode??'')}"]
  );
  const induction=layout==="licensedInductionAxes";
  if(induction)edits.push(
    ["        <div className=\"flex flex-wrap items-center gap-1.5\">","        <div id=\"sf-induction-owner-editor\" role=\"region\" aria-label=\"导轨图局部输入\" />\n        <div className=\"flex flex-wrap items-center gap-1.5\">"],
    ["<DirectScalarControls key={String(params.mode??params.sceneMode??'')}","<DirectScalarControls renderEditor={element=>{const slot=(licensedProjection&&matchMedia('(min-width:900px)').matches) ? document.getElementById('sf-induction-owner-editor') : null;return slot?createPortal(<><button type='button' data-testid='sf-induction-end-local-edit' onClick={()=>{const trigger=document.querySelector<HTMLButtonElement>('[data-scalar-group] button[aria-expanded=true]');trigger?.click();trigger?.focus();}}>返回课堂</button>{element}</>,slot):element;}} key={String(params.mode??params.sceneMode??'')}"]
  );
  if(induction)edits.push(["    ctx.restore();\n  };\n\n  const syncPlot =","    ctx.restore();\n    reserveInductionInk(directScalarRoot.current,directScalarSurface.current,canvas,th);\n  };\n\n  const syncPlot ="]);
  return [{name:'physforge-explicit-native-classroom-projection',enforce:'pre',transform(code,id){
    if(!id.replace(/\\/g,'/').endsWith('/src/SingleFileApp.tsx'))return null;
    if(additional){const dep=edits.find(r=>r[0]==='waveNodeSpan,zeroExcitationScope]);');if(!dep)this.error('licensed chart effect contract changed');dep[1]=dep[1].replace(',licensedProjection,',",licensedProjection && matchMedia('(min-width:900px)').matches,");}
    for(const [from,to]of edits){if(code.split(from).length!==2)this.error('Pupil native adapter requires source review: '+from.slice(0,45));code=code.replace(from,()=>to);}
    return {code:(induction?"import {createPortal} from 'react-dom'; import {reserveInductionInk} from './licensedInductionInk.js';\n":"")+(layout?"import './"+layout+".css';\n":"")+(additional?"import './licensedPupilViewportBudget.css';\n":"")+(thermal?"import {createPortal} from 'react-dom';import './licensedThermalOwnerLane.css'; import {licensedThermalCamera} from './licensedThermalCamera.js';\n":"")+"import {useLicensedProjection,licensedPupilOptions,licensedPupilSize} from './"+(sideBySideChannels?'licensedInlineTrace':'licensedPupilProjection')+".js';\n"+code,map:null};
  }}];
}
