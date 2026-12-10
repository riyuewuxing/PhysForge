import fs from 'node:fs';
import {describe,expect,it} from 'vitest';
import {loadSimulationById} from '../../../../simulations/catalog.js';
import {resolvePluginParams,type LiveFormulaSpec} from '../../../../packages/sim-sdk/src/index.js';

const scope={
  "wave-vibration-coupling": [
    "transverse-slope-rule",
    "causal-wavefront-startup",
    "interference-in-phase",
    "interference-anti-phase-misconception",
    "doppler-moving-source",
    "standing-wave-nodes",
    "supersonic-mach-cone",
    "causal-wavefront-left",
    "standing-wave-node",
    "interference-causal-two-arrivals",
    "doppler-sonic-boundary",
    "doppler-offaxis",
    "doppler-two-branches"
  ],
  "em-induction-double-rod": [
    "double-rod-momentum-conservation",
    "double-rod-constant-force",
    "single-rod-capacitor",
    "single-rod-battery-drive",
    "unequal-double-rod-momentum",
    "single-rod-ideal-cap-constant-force"
  ],
  "builder-optics-ray": [
    "tir-water-air",
    "parallel-glass-slab",
    "prism-dispersion",
    "optical-fiber",
    "double-slit-interference",
    "thin-lens-real-image"
  ],
  "builder-circuit-mna": [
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
  "em-electrostatic-field": [
    "dipole-opposite-charges",
    "equal-same-sign-charges",
    "uniform-three-point-trisection",
    "deflection-capacitor-tube",
    "uniform-reordered-potential",
    "uniform-equal-potential",
    "deflection-plate-contact",
    "deflection-negative-charge",
    "deflection-neutral"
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
  "em-eddy-vortex-field": [
    "betatron-vortex-acceleration",
    "eddy-solid-vs-slotted-pendulum",
    "outer-region-1overr-decay",
    "vortex-negative-charge",
    "vortex-neutral-crossing",
    "vortex-zero-ramp",
    "eddy-zero-damping"
  ],
  "em-ac-generator-rms": [
    "sine-ac-neutral-plane",
    "half-wave-rectifier-rms",
    "duty-square-wave-rms",
    "dc-ac-superposition",
    "full-wave-rectifier-rms",
    "sawtooth-wave-rms"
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
  "em-3d-magnetic-fields": [
    "helmholtz-uniform-core-3d",
    "single-loop-biot-savart",
    "finite-solenoid-3d",
    "uniform-3d-helical-pitch",
    "uniform-negative-charge",
    "uniform-negative-field",
    "uniform-zero-field",
    "uniform-parallel-only",
    "finite-wire-reverse"
  ],
  "wave-2d-ripple-fdtd": [
    "fdtd-double-slit-interference",
    "fdtd-single-slit-diffraction",
    "fdtd-obstacle-shadow-bend",
    "fdtd-refraction-snell",
    "fdtd-double-slit-fast",
    "fdtd-overlap-invalid"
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
  "modern-photoelectric-compton": [
    "photoelectric-sodium-violet",
    "photoelectric-red-below-cutoff",
    "photoelectric-shutter-closed",
    "photoelectric-same-frequency-bright"
  ],
  "exp-electrical-error-lab": [
    "emf-voltmeter-across-source",
    "half-bias-rg-bias",
    "bulb-divider-vs-limit",
    "caliper-micrometer-drill"
  ]
} as const;
type NumberGrid = {key:string;min:number;max:number;step:number;defaultValue:number};
const activity=process.env.P01_GRID_OUT||'artifacts/p01-grid';
const exact = (x:number,g:{min:number;max:number;step:number}) => {
 const pos=(x-g.min)/g.step;
 return x>=g.min && x<=g.max && Math.abs(pos-Math.round(pos))<=1e-8;
};
describe('P01 actual native input metadata, not physical or browser acceptance',()=>{
 it('probes only the exact explicit 16 standard classroom model keys',async()=>{
  const results=[];
  let authored=0;
  for(const [model,keys] of Object.entries(scope)){
   const plugin=await loadSimulationById(model);
   if(!plugin)throw Error('missing allowed model '+model);
   expect(plugin.meta.id).toBe(model);
   for(const key of keys){
    const row=plugin.presets.find(x=>x.id===key);
    if(!row)throw Error('missing named preset: '+model+'/'+key);
    const params=resolvePluginParams(plugin.paramSchema,row.params);
    const native=(plugin.getParamFields?.(params)??plugin.paramSchema).filter(x=>x.kind==='number') as readonly NumberGrid[];
    const live=(plugin as typeof plugin&{ liveFormulas?: readonly LiveFormulaSpec[] }).liveFormulas??[];
    const entries=native.map(f=>{
     const pick=typeof row.params[f.key]==='number'?'stock':'default';
     const value=params[f.key];
     if(typeof value!=='number'||!Number.isFinite(value))throw Error('non-numeric active param '+f.key);
     return {key:f.key,value,pick,min:f.min,max:f.max,step:f.step,nativeReachable:exact(value,f),
      liveLiteralSteps:[...new Set(live.flatMap(x=>x.bindings.filter(z=>z.paramKey===f.key).map(z=>z.step)))]};
    });
    results.push({model,preset:key,fieldCount:entries.length,flags:entries.filter(f=>!f.nativeReachable&&f.pick==='stock'),offGridDefault:entries.filter(f=>!f.nativeReachable&&f.pick==='default')});authored+=entries.length;
   }
  }
  expect(results).toHaveLength(122);
  expect(authored).toBeGreaterThan(500);
  const q={source:process.env.P01_GRID_PRODUCT,probe:process.env.GITHUB_SHA,inputModelCount:Object.keys(scope).length,rows:results,authored};
  fs.mkdirSync(activity,{recursive:true});
  fs.writeFileSync(activity+'/stock-param-grids.json',JSON.stringify(q,null,2)+'\n');
  console.log('P01_NATIVE_GRID_FLAGS '+JSON.stringify(q.rows.filter(x=>x.flags.length>0)));
 });
});
