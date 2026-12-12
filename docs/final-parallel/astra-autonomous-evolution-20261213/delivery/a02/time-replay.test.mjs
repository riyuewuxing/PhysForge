// A02 independent check: use the real SDK under irregular batches vs direct solver stepping.
// Not a browser claim. Cross-check event identity, readings and archived immutability.
// Only the listed ordinary *entirely authorized* model directories are loaded.
import { describe, it, expect, afterAll } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { resolvePluginParams } from '../packages/sim-sdk/src/index.ts';
import { advancePhysicalTime, budgetFrame, retainSample, withDisplayTail } from '../packages/sim-sdk/src/physicalTimeline.ts';
import { ensureRapierLoaded } from '../simulations/mech-free-sandbox/rapierLoader.ts';
const imports = import.meta.glob('../simulations/*/plugin.ts');
const units = [
 {
  "model": "builder-circuit-mna",
  "dir": "circuit-dc-capacitor-mna",
  "keys": [
   "divider-lamp-measurement",
   "rc-charging-curve",
   "rc-discharging-curve",
   "closed-circuit-max-power",
   "bridge-capacitor-polarity",
   "nonlinear-diode-iv",
   "closed-power-short-circuit",
   "series-parallel-branches",
   "nonlinear-lamp-iv"
  ]
 },
 {
  "model": "builder-custom-ode-lab",
  "dir": "builder-custom-ode-lab",
  "keys": [
   "harmonic-undamped",
   "nonlinear-duffing-expr",
   "kepler-elliptical-orbit",
   "lagrangian-driven-pendulum"
  ]
 },
 {
  "model": "builder-mechanics-lab",
  "dir": "mech-free-sandbox",
  "keys": [
   "elastic-equal-mass",
   "inelastic-collision",
   "incline-slide-impact",
   "newtons-cradle-chain",
   "atwood-udwadia-analytical",
   "ideal-spring-oscillator"
  ]
 },
 {
  "model": "builder-optics-ray",
  "dir": "optics-ray-studio",
  "keys": [
   "tir-water-air",
   "parallel-glass-slab",
   "prism-dispersion",
   "optical-fiber",
   "double-slit-interference",
   "thin-lens-real-image"
  ]
 },
 {
  "model": "comp-chaos-normal-coriolis",
  "dir": "comp-chaos-normal-coriolis",
  "keys": [
   "chaos-double-pendulum",
   "coupled-normal-modes-beat",
   "coriolis-rotating-disk"
  ]
 },
 {
  "model": "comp-rigid-rolling-slip",
  "dir": "comp-rigid-rolling-slip",
  "keys": [
   "solid-sphere-slip-to-roll",
   "bowling-backspin-return",
   "four-rigid-bodies-incline-race"
  ]
 },
 {
  "model": "em-ac-generator-rms",
  "dir": "em-ac-generator-rms",
  "keys": [
   "sine-ac-neutral-plane",
   "half-wave-rectifier-rms",
   "duty-square-wave-rms",
   "dc-ac-superposition",
   "full-wave-rectifier-rms",
   "sawtooth-wave-rms"
  ]
 },
 {
  "model": "em-capacitor-millikan",
  "dir": "em-capacitor-millikan",
  "keys": [
   "open-switch-distance-invariant",
   "closed-switch-const-u",
   "millikan-oil-drop-balance",
   "top-plate-grounded-potential",
   "millikan-free-fall",
   "millikan-rise-contact",
   "capacitor-reversed-polarity",
   "capacitor-reference-double-gap"
  ]
 },
 {
  "model": "em-electrostatic-field",
  "dir": "em-electrostatic-field",
  "keys": [
   "dipole-opposite-charges",
   "equal-same-sign-charges",
   "uniform-three-point-trisection",
   "deflection-capacitor-tube",
   "uniform-reordered-potential",
   "uniform-equal-potential",
   "deflection-plate-contact",
   "deflection-negative-charge",
   "deflection-neutral"
  ]
 },
 {
  "model": "em-induction-double-rod",
  "dir": "em-induction-double-rod",
  "keys": [
   "double-rod-momentum-conservation",
   "double-rod-constant-force",
   "single-rod-capacitor",
   "single-rod-battery-drive",
   "unequal-double-rod-momentum",
   "single-rod-ideal-cap-constant-force"
  ]
 },
 {
  "model": "em-lc-rlc-oscillation",
  "dir": "em-lc-rlc-oscillation",
  "keys": [
   "lc-free-energy-exchange",
   "rlc-series-resonance-peak",
   "rlc-damped-decay",
   "rlc-critical-decay",
   "rlc-overdamped-decay",
   "rlc-detuned-driven",
   "lc-lossless-resonance",
   "lc-lossless-detuned",
   "lc-zero-excitation"
  ]
 },
 {
  "model": "em-transformer-grid",
  "dir": "em-transformer-grid",
  "keys": [
   "primary-resistor-parallel-users",
   "high-voltage-10x-vs-20x",
   "multi-tap-dual-secondary",
   "grid-10x-reference",
   "grid-infeasible-request",
   "grid-zero-power",
   "multi-tap-open-load"
  ]
 },
 {
  "model": "em-wireframe-rotation",
  "dir": "em-wireframe-rotation",
  "keys": [
   "dual-opposite-field-2x-emf",
   "triangle-loop-linear-emf",
   "rotating-rod-cutting",
   "faraday-copper-disk",
   "wireframe-offgrid-flux",
   "disk-driven-power",
   "disk-reverse-drive",
   "circle-gradient-flux"
  ]
 },
 {
  "model": "exp-electrical-error-lab",
  "dir": "exp-electrical-error-lab",
  "keys": [
   "emf-voltmeter-across-source",
   "half-bias-rg-bias",
   "bulb-divider-vs-limit",
   "caliper-micrometer-drill"
  ]
 },
 {
  "model": "exp-mechanics-error-lab",
  "dir": "exp-mechanics-error-lab",
  "keys": [
   "af-under-compensated-f-intercept",
   "af-over-compensated-a-intercept",
   "af-heavy-hanger-bend",
   "af-ideal-compensated-origin"
  ]
 },
 {
  "model": "mech-block-conveyor",
  "dir": "mech-block-conveyor",
  "keys": [
   "conveyor-horizontal-startup",
   "conveyor-inclined-downward-break",
   "conveyor-misconception-positive-friction",
   "plank-smooth-ground-momentum"
  ]
 },
 {
  "model": "mech-conical-turntable",
  "dir": "mech-conical-turntable",
  "keys": [
   "turntable-friction-flip",
   "turntable-breakout",
   "conical-pendulum-steady",
   "turntable-a-dominant",
   "turntable-balanced",
   "conical-pendulum-rest"
  ]
 },
 {
  "model": "mech-constrained-velocity",
  "dir": "mech-constrained-velocity",
  "keys": [
   "boat-dock-winch",
   "ladder-sliding-wall",
   "wedge-vertical-rod",
   "dual-rope-asymmetric"
  ]
 },
 {
  "model": "mech-dynamic-equilibrium",
  "dir": "mech-dynamic-equilibrium",
  "keys": [
   "dead-knot-triangle",
   "active-pulley-symmetry",
   "similar-triangle-support",
   "hemisphere-suspended-rope",
   "hinged-rod-compression-tension",
   "fixed-rod-support-moment"
  ]
 },
 {
  "model": "mech-kinematics-chase",
  "dir": "mech-kinematics-chase",
  "keys": [
   "brake-safe-margin",
   "catchup-acceleration",
   "both-braking-lock"
  ]
 },
 {
  "model": "mech-shm-resonance",
  "dir": "mech-shm-resonance",
  "keys": [
   "small-angle-pendulum-reference",
   "large-angle-nonisochronous",
   "damped-phase-spiral",
   "forced-resonance-peak",
   "zero-angle-equilibrium",
   "undamped-resonance"
  ]
 },
 {
  "model": "mech-spring-separation",
  "dir": "mech-spring-separation",
  "keys": [
   "horizontal-natural-length-sep",
   "incline-spring-sep",
   "external-pull-early-sep",
   "spring-recontact",
   "spring-zero-tangent",
   "spring-initial-release"
  ]
 },
 {
  "model": "mech-vertical-circular",
  "dir": "mech-vertical-circular",
  "keys": [
   "smooth-dome-derail",
   "inner-loop-subcritical",
   "light-rod-full-loop",
   "inner-loop-critical",
   "outer-launch-release",
   "inner-loop-side-turn"
  ]
 },
 {
  "model": "optics-wave-interference",
  "dir": "optics-wave-interference",
  "keys": [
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
  ]
 },
 {
  "model": "thermo-cycles-kinetic-md",
  "dir": "thermo-cycles-kinetic-md",
  "keys": [
   "kinetic-md-300-maxwell",
   "carnot-ideal-cycle",
   "rect-pv-thermo-cycle",
   "md-400-pollen",
   "md-fast-sample",
   "carnot-crossed-reservoirs",
   "rect-pv-wide"
  ]
 },
 {
  "model": "thermo-piston-gas-laws",
  "dir": "thermo-piston-gas-laws",
  "keys": [
   "cylinder-pin-detach",
   "mercury-tube-inverted-spill",
   "vacuum-pump-boyle-strokes",
   "cylinder-cooling-hit-pin",
   "mercury-spill-conserved",
   "mercury-horizontal-reference",
   "pump-injection-stages",
   "pump-zero-stroke"
  ]
 },
 {
  "model": "wave-2d-ripple-fdtd",
  "dir": "wave-2d-ripple-fdtd",
  "keys": [
   "fdtd-double-slit-interference",
   "fdtd-single-slit-diffraction",
   "fdtd-obstacle-shadow-bend",
   "fdtd-refraction-snell",
   "fdtd-double-slit-fast",
   "fdtd-overlap-invalid"
  ]
 },
 {
  "model": "wave-vibration-coupling",
  "dir": "wave-vibration-coupling",
  "keys": [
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
  ]
 },
 {
  "model": "em-3d-magnetic-fields",
  "dir": "em-3d-magnetic-fields",
  "keys": [
   "helmholtz-uniform-core-3d",
   "single-loop-biot-savart",
   "finite-solenoid-3d",
   "uniform-3d-helical-pitch",
   "uniform-negative-charge",
   "uniform-negative-field",
   "uniform-zero-field",
   "uniform-parallel-only",
   "finite-wire-reverse"
  ]
 },
 {
  "model": "em-eddy-vortex-field",
  "dir": "em-eddy-vortex-field",
  "keys": [
   "betatron-vortex-acceleration",
   "eddy-solid-vs-slotted-pendulum",
   "outer-region-1overr-decay",
   "vortex-negative-charge",
   "vortex-neutral-crossing",
   "vortex-zero-ramp",
   "eddy-zero-damping"
  ]
 }
];
const dir = 'evidence';
mkdirSync(dir,{recursive:true});
const result = {source:process.env.GITHUB_SHA, candidate:process.env.PF_SUBJECT, phase:'interval equivalence not physical signoff', rows:[]};
const write = () => writeFileSync(dir+'/time.json',JSON.stringify(result));
const H = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const values = x => Object.fromEntries(Object.entries(x).filter(([,v])=>typeof v==='number'||typeof v==='boolean'||typeof v==='string'&&v.length<64));
const different = (x,y)=>[...new Set([...Object.keys(x),...Object.keys(y)])].filter(k=>!Object.is(x[k],y[k])).map(k=>[k,x[k],y[k]]);
const h=1/240, record=1/60;
const clock=[[200,50,5,33,11,120,0,240],[9,6,28,4,41,15,88,13,7,0]];
function law(test, label, data) {
  if(!test) throw Error(label+' '+JSON.stringify(data)?.slice(0,420));
}
function trace(plugin, preset, row) {
  const engine=plugin.engine, params=resolvePluginParams(plugin.paramSchema,preset.params);
  const semantic=typeof plugin.timeSemantics==='function'?plugin.timeSemantics(params):plugin.timeSemantics;
  row.params=values(params);row.semantics=semantic??'evolving/default';row.samples=[];row.warnings=[];
  const take=(state,phase)=>{
    const o=engine.computeObservables(state,params);
    const nf=Object.keys(o).filter(k=>!Number.isFinite(o[k]));
    if(nf.length&&!row.nonfinite)row.nonfinite=[phase,nf];
    return o;
  };
  let direct=engine.createInitialState(params), batched=engine.createInitialState(params);
  const initial=take(direct,0), same=take(batched,0);
  row.samples.push({q:0,t:0,obs:initial,state:values(direct)});
  law(isDeepStrictEqual(initial,same),'different at creation',different(initial,same));
  const target=semantic==='static-analytic'?0:plugin.meta.id==='wave-2d-ripple-fdtd'?300:720;
  let count=0,events=[],all=[],durable=[],dt=0,reason=null,old=[];
  try{
    for(let i=0;i<target;i++){
      const step=engine.step(direct,params,h);
      direct=step.nextState;
      const advanced=step.advancedTime??h;
      law(Number.isFinite(advanced)&&advanced>=0&&advanced<=h+1e-12,'invalid direct quantum',advanced);
      dt+=advanced;
      if(step.events.length)events.push(...step.events);
      if(step.halt||advanced===0)reason=step.halt?'terminal':'no-advance';
      count++;
      const obs=take(direct,count);
      all.push({t:dt,obs});
      if(step.events.length||count===1||count%60===0||reason||count===target) {
        if(row.samples.length<64)row.samples.push({q:count,t:dt,obs,state:values(direct),events:step.events});
      }
      if(reason)break;
    }
    row.quanta=count;row.advanced=dt;row.reason=reason;row.events=events.slice(0,20);
    row.directDigest=H(all);
    let N=0,T=0,last=0,pause=null,runs=0, total=0,carry=0,wall=0,observedEvents=[], observedCount=0;
    const every=clock[units.findIndex(x=>x.model===plugin.meta.id)%2];
    while(N<target&&!pause){
      const delta=every[runs++%every.length], budget=budgetFrame(wall,wall+delta,1,carry);
      wall+=delta;carry=budget.carry;total+=budget.quanta;
      law(Math.abs(total+carry-wall*.24)<1e-8 && budget.quanta<=24,'lost interval credit',{wall,total,carry});
      if(!budget.quanta)continue;
      const res=advancePhysicalTime({engine,params,state:batched,time:T,lastRecorded:last,
        quanta:Math.min(target-N,budget.quanta),interval:record,
        emit:sample=>{
          const d=all[observedCount*4+3]??all.at(-1);
          law(d&&Math.abs(sample.t-d.t)<=1e-10&&isDeepStrictEqual(d.obs,sample.observables),'archive not on same step',[observedCount,sample.t,d?.t,d&&different(sample.observables,d.obs)]);
          observedCount++;retainSample(durable,sample,256);
          old.push(H(sample.observables));
        }
      });
      T=res.time;batched=res.state;last=res.lastRecorded;pause=res.reason;N+=res.steps;
      observedEvents.push(...res.events);
      const d=all[N-1],actual=take(batched,N);
      law(d&&Math.abs(d.t-T)<1e-10&&isDeepStrictEqual(d.obs,actual),'tail diverges',[N,T,d?.t,d&&different(d.obs,actual)]);
      const displayed=withDisplayTail(durable,res.tail??{t:T,state:batched,observables:actual});
      law(displayed.at(-1)?.t===T && isDeepStrictEqual(displayed.at(-1)?.observables,actual),'display tail diverges',[N,T]);
    }
    law(count===N&&reason===pause&&isDeepStrictEqual(events,observedEvents),'terminal/event mismatch',[N,count,reason,pause]);
    row.batches=runs;row.archive=durable.length;row.displayClock=T;
    row.stale=[];
    for(const [i,sample]of durable.entries()) {
      const v=take(sample.state,'replay');
      if(H(sample.observables)!==old[i]||!isDeepStrictEqual(v,sample.observables))row.stale.push([i,sample.t,different(sample.observables,v).slice(0,4)]);
    }
    law(!row.stale.length,'state snapshot mutation',row.stale[0]);
    law(!row.nonfinite,'nonfinite or missing observable',row.nonfinite);
    row.verdict=target===0?'STATIC_INITIAL_EQUAL':'DIRECT_AND_BATCH_EQUAL';
  }finally{
    engine.disposeState?.(direct);engine.disposeState?.(batched);
  }
}
describe('A02 same-state observation contract',()=>{
  it('conserves elapsed time under jitter, background stalls, fractional refresh, 24-step backlog and zero credit',()=>{
    for(const fps of [24,30,50,59.94,60,90,120,144])for(const speed of [.25,.5,1,2]) {
      let n=0,w=0,c=0;
      for(let i=0;i<360;i++){
        const next=w+(i===40?600:1000/fps);
        const r=budgetFrame(w,next,speed,c);c=r.carry;w=next;n+=r.quanta;
        law(Math.abs(n+c-w*speed*.24)<1e-7,'credit',[fps,speed,n,c,w]);
      }
      while(c>=1){const r=budgetFrame(w,w,speed,c);n+=r.quanta;c=r.carry;}
      expect(Math.abs(w*.24*speed-n)).toBeLessThan(1+1e-9);
    }
  });
  for(const u of units)for(const key of u.keys)it(u.model+'/'+key,async()=>{
    const row={id:u.model+'/'+key,verdict:'UNPROVEN'};
    result.rows.push(row);
    try{
      const loader=imports['../simulations/'+u.dir+'/plugin.ts'];
      law(Boolean(loader),'missing sparse module',u.dir);
      const mod=await loader();
      const plugin=mod.default??Object.values(mod).find(p=>p?.meta?.id===u.model);
      law(plugin?.meta?.id===u.model,'alias mismatch',plugin?.meta?.id);
      const preset=plugin.presets.find(p=>p.id===key);
      law(Boolean(preset),'missing approved key',key);
      if(u.dir==='mech-free-sandbox')await ensureRapierLoaded();
      trace(plugin,preset,row);
    }catch(e){
      row.verdict='RED';row.error=String(e?.stack??e).slice(0,850);
      throw e;
    }
  },120000);
});
afterAll(()=>{write();expect(result.rows.length).toBe(194);expect(new Set(result.rows.map(x=>x.id)).size).toBe(194);});
