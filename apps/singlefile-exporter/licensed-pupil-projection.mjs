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
  // The native local editor for the four static heat-engine lessons must never cover
  // the high-pressure end of the measured P–V path. This branch is compiled only
  // into this one approved classroom model; its MD control remains unchanged.
  const thermal=model==='thermo-cycles-kinetic-md';
  if(thermal)edits.push(
    ["        <div className=\"flex flex-wrap items-center gap-1.5\">","        <div id=\"sf-thermal-owner-editor\" role=\"region\" aria-label=\"循环图局部输入\" />\n        <div className=\"flex flex-wrap items-center gap-1.5\">"],
    ["<DirectScalarControls key={String(params.mode??params.sceneMode??'')}","<DirectScalarControls renderEditor={element=>{const slot=(params.mode==='cycle-carnot'||params.mode==='cycle-rect-pv') ? document.getElementById('sf-thermal-owner-editor') : null;return slot?createPortal(<><button type='button' data-testid='sf-thermal-end-local-edit' onClick={()=>{const trigger=document.querySelector<HTMLButtonElement>('[data-scalar-group] button[aria-expanded=true]');trigger?.click();trigger?.focus();}}>返回课堂</button>{element}</>,slot):element;}} key={String(params.mode??params.sceneMode??'')}"]
  );
  return [{name:'physforge-explicit-native-classroom-projection',enforce:'pre',transform(code,id){
    if(!id.replace(/\\/g,'/').endsWith('/src/SingleFileApp.tsx'))return null;
    for(const [from,to]of edits){if(code.split(from).length!==2)this.error('Pupil native adapter requires source review: '+from.slice(0,45));code=code.replace(from,()=>to);}
    return {code:(thermal?"import {createPortal} from 'react-dom';import './licensedThermalOwnerLane.css';\n":"")+"import {useLicensedProjection,licensedPupilOptions,licensedPupilSize} from './licensedPupilProjection.js';\n"+code,map:null};
  }}];
}
