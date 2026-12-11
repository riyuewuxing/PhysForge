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
