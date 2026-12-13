// A02 independent check: use the real SDK under irregular batches vs direct solver stepping.
// Not a browser claim. Cross-check event identity, readings and archived immutability.
// Only the listed ordinary *entirely authorized* model directories are loaded.
import { describe, it, expect, afterAll } from 'vitest';
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { resolvePluginParams } from '../packages/sim-sdk/src/index.ts';
import { advancePhysicalTime, budgetFrame, settleFrame, retainSample, withDisplayTail } from '../packages/sim-sdk/src/physicalTimeline.ts';
import { lessonCanAdvanceTime } from '../apps/web/src/lessons/lessonPlaybackCapabilities.ts';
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
const selected=units;
const dir = 'evidence';
mkdirSync(dir,{recursive:true});
const result = {source:process.env.GITHUB_SHA, candidate:process.env.PF_SUBJECT, phase:'independent direct vs foreground multi-batch & observation laws; not signoff', stress:[], rows:[]};
const write = () => writeFileSync(dir+'/time.json',JSON.stringify(result));
const H = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const values = x => Object.fromEntries(Object.entries(x).filter(([,v])=>typeof v==='number'||typeof v==='boolean'||typeof v==='string'&&v.length<64));
const different = (x,y)=>[...new Set([...Object.keys(x),...Object.keys(y)])].filter(k=>!Object.is(x[k],y[k])).map(k=>[k,x[k],y[k]]);
const h=1/240;
const staticRows=new Set([
  ...["divider-lamp-measurement","nonlinear-lamp-iv","thin-lens-real-image","half-bias-rg-bias","caliper-micrometer-drill","closed-circuit-max-power","nonlinear-diode-iv","closed-power-short-circuit","series-parallel-branches","parallel-glass-slab","prism-dispersion","optical-fiber","double-slit-interference","emf-voltmeter-across-source","bulb-divider-vs-limit"],
  ...units.find(u=>u.model==='em-transformer-grid').keys,...units.find(u=>u.model==='optics-wave-interference').keys,
  'carnot-ideal-cycle','rect-pv-thermo-cycle','carnot-crossed-reservoirs','rect-pv-wide',
  'mercury-tube-inverted-spill','mercury-spill-conserved','mercury-horizontal-reference',
  'vacuum-pump-boyle-strokes','pump-injection-stages','pump-zero-stroke'
]);
const longSeconds={'chaos-double-pendulum':30,'ideal-spring-oscillator':20,
  'small-angle-pendulum-reference':6,'large-angle-nonisochronous':6,'brake-safe-margin':12,
  'catchup-acceleration':12,'both-braking-lock':12,'cylinder-cooling-hit-pin':5};
function fieldAudit(initial){
  const sx=178,cx=200,cy=150,dx=.05;let n=0,count=0,worst=0,start=0;
  const power=Array(cy).fill(0);
  return {
    step(s,r){
      if(r.stepsRun===s.stepsRun)return;
      law(r.stepsRun===s.stepsRun+1&&s.nx===cx&&s.ny===cy,'unexpected grid or dt',r.stepsRun);
      for(const x of [48,120,148,176])for(const y of [41,64,75,98,120]){
        const j=y*cx+x,F=s.fieldSnapshot;
        const k=(s.speedSnapshot[j]*h/dx)**2;
        const pred=(2-4*k)*F[j]-s.fdtdRef.uPrev[j]+k*(F[j+1]+F[j-1]+F[j+cx]+F[j-cx]);
        worst=Math.max(worst,Math.abs(r.fieldSnapshot[j]-pred));n++;
      }
      if(r.fieldTime>=initial.averageStartTime){
        if(!count)start=r.fieldTime;
        for(let y=0;y<cy;y++)power[y]+=r.fieldSnapshot[y*cx+sx]**2;
        count++;
      }
    },
    end(s){
      const observed=[...s.screenIntensity],avg=power.map(x=>count?x/count:0);
      const distance=Math.max(...avg.map((v,y)=>Math.abs(v-observed[y])));
      return {n,count,start,worst,distance,observed,avg};
    }
  };
}
const clock=[[200,50,5,33,11,120,0,240],[9,6,28,4,41,15,88,13,7,0]];
function law(test, label, data) {
  if(!test) throw Error(label+' '+JSON.stringify(data)?.slice(0,420));
}
function trace(plugin, preset, row) {
  const engine=plugin.engine, params=resolvePluginParams(plugin.paramSchema,preset.params);
  const semantic=typeof plugin.timeSemantics==='function'?plugin.timeSemantics(params):plugin.timeSemantics;
  const steady=plugin.classroomStatic?.(params)===true;
  const declaredSteady=["divider-lamp-measurement","nonlinear-lamp-iv","thin-lens-real-image","half-bias-rg-bias","caliper-micrometer-drill","closed-circuit-max-power","nonlinear-diode-iv","closed-power-short-circuit","series-parallel-branches","parallel-glass-slab","prism-dispersion","optical-fiber","double-slit-interference","emf-voltmeter-across-source","bulb-divider-vs-limit"].includes(preset.id);
  law(steady===declaredSteady,'incorrect independent steady-state declaration',[preset.id,steady]);
  if(steady)law(semantic!=='static-analytic','steady classroom must not rewrite raw engine',[preset.id]);
  row.classroomOnlyLock=steady;
  row.params=values(params);row.semantics=semantic??'evolving/default';row.samples=[];row.warnings=[];
  const take=(state,phase)=>{
    const o=engine.computeObservables(state,params);
    const nf=Object.keys(o).filter(k=>!Number.isFinite(o[k]));
    if(nf.length&&!row.nonfinite)row.nonfinite=[phase,nf];
    return o;
  };
  let direct=engine.createInitialState(params), batched=engine.createInitialState(params);
  const initial=take(direct,0), same=take(batched,0);
  const capture=state=>state?.bodies && plugin.meta.id==='builder-mechanics-lab' ?
    {...values(state),bodies:state.bodies.filter(b=>b.dynamic).map(b=>values(b))}:values(state);
  row.samples.push({q:0,t:0,obs:initial,state:capture(direct)});
  law(isDeepStrictEqual(initial,same),'different at creation',different(initial,same));
  const isField=plugin.meta.id==='wave-2d-ripple-fdtd',audit=isField?fieldAudit(direct):null;
  const record=isField?1/20:1/60, period=isField?12:4;
  row.canPlay=lessonCanAdvanceTime(plugin,params);
  law(row.canPlay===!staticRows.has(preset.id),'host clock contract',[plugin.meta.id,preset.id,row.canPlay]);
  // Also deliberately exercise the raw SDK on static lessons to expose bypasses:
  // a synthetic transport clock here must NEVER be interpreted as lesson time.
  const target=isField?4440:240*(longSeconds[preset.id]??3);row.quantumTarget=target;
  row.actualHostMode=row.canPlay?'timed':'static / raw SDK negative control';
  let count=0,events=[],all=[],durable=[],dt=0,reason=null,old=new Map(),expected=[];
  try{
    for(let i=0;i<target;i++){
      const step=engine.step(direct,params,h);
      audit?.step(direct,step.nextState);
      direct=step.nextState;
      const advanced=step.advancedTime??h;
      law(Number.isFinite(advanced)&&advanced>=0&&advanced<=h+1e-12,'invalid direct quantum',advanced);
      dt+=advanced;
      if(step.events.length)events.push(...step.events);
      if(step.halt||advanced===0)reason=step.halt?'terminal':'no-advance';
      count++;
      const obs=take(direct,count);
      all.push({t:dt,obs});
      if(count%period===0||reason)expected.push(all.at(-1));
      if(step.events.length||count===1||count%(target>3600?180:60)===0||reason||count===target) {
        if(row.samples.length<160)row.samples.push({q:count,t:dt,obs,state:capture(direct),events:step.events});
      }
      if(reason)break;
    }
    row.quanta=count;row.advanced=dt;row.reason=reason;row.events=events.slice(0,20);
    row.directDigest=H(all);
    if(audit){
      row.field=audit.end(direct);
      const {n,count:means,worst,distance}=row.field;
      if(initial.geometryValid){
        law(n===target*20&&worst<5e-7,'interior field stencil',[n,worst]);
        law(means===direct.screenAverageSamples&&means>0&&distance<5e-6,'independent mean-square profile',[means,direct.screenAverageSamples,distance]);
      }else law(n===0&&means===0,'invalid field advanced',[n,means]);
    }

    let N=0,T=0,last=0,pause=null,runs=0,carry=0,wall=0,observedEvents=[], observedCount=0;
    // Bound the delivered wall interval at the full sample horizon. No
    // truncation inside the callback; the SDK decides when to repay credit.
    const every=clock[units.findIndex(x=>x.model===plugin.meta.id)%2];
    let callCount=0,heavy=0,maxBatches=0,backlog=0,prevResult=null;
    while(N<target&&!pause){
      law(runs<target+30,'repayment stalled',[N,target,runs,carry]);
      const delta=every[runs++%every.length];
      const next=Math.min(target/.24,wall+delta);
      let ticks=0,paid=0,calls=0,stopped=false;
      const settled=settleFrame(wall,next,1,carry,quanta=>{
        law(!stopped&&quanta<=24&&quanta>=1&&N+quanta<=target,'extra or unbounded step',[N,quanta,target]);
        calls++;callCount++;
      const res=advancePhysicalTime({engine,params,state:batched,time:T,lastRecorded:last,
        quanta,interval:record,
        emit:sample=>{
          const d=expected[observedCount];
          law(d&&Math.abs(sample.t-d.t)<=1e-10&&isDeepStrictEqual(d.obs,sample.observables),'archive not on same step',[observedCount,sample.t,d?.t,d&&different(sample.observables,d.obs)]);
          observedCount++;retainSample(durable,sample,isField?480:2400);
          old.set(sample.t,H(sample.observables));
        }
      });
      T=res.time;batched=res.state;last=res.lastRecorded;pause=res.reason;N+=res.steps;
      observedEvents.push(...res.events);
      const d=all[N-1],actual=take(batched,N);
      law(d&&Math.abs(d.t-T)<1e-10&&isDeepStrictEqual(d.obs,actual),'tail diverges',[N,T,d?.t,d&&different(d.obs,actual)]);
      const displayed=withDisplayTail(durable,res.tail??{t:T,state:batched,observables:actual});
      law(displayed.at(-1)?.t===T && isDeepStrictEqual(displayed.at(-1)?.observables,actual),'display tail diverges',[N,T]);
      prevResult=res;paid+=res.steps;stopped=!!res.reason;
      return res;
      },()=>{const value=ticks;ticks+=runs%3===1?7:1;return value;});
      law(settled.batches===calls&&settled.steps===paid&&calls<=12,'batch accounting',[calls,paid,settled.batches,settled.steps]);
      law(settled.result===(calls?prevResult:null),'stale group result',calls);
      if(runs%3===1)law(calls<2,'CPU debt not bounded',calls);
      carry=settled.carry; wall=next;
      if(!pause)law(Math.abs(N+carry-wall*.24)<1e-7,'lost interval credit',{N,wall,carry});
      else law(carry===0,'debt after event',carry);
      if(calls>1)heavy++;maxBatches=Math.max(maxBatches,calls);backlog=Math.max(backlog,carry);
    }
    row.delivery={runs,callCount,heavy,maxBatches,backlog,carry,wall};
    law(count===N&&reason===pause&&isDeepStrictEqual(events,observedEvents),'terminal/event mismatch',[N,count,reason,pause]);
    row.batches=runs;row.archive=durable.length;row.displayClock=T;
    row.emissions=observedCount;row.replacements=observedCount-old.size;
    law(observedCount===expected.length && old.size===durable.length,'missing emission or wrong replacement count',{observedCount,expected:expected.length,stored:durable.length,unique:old.size});
    if(reason==='terminal')law(durable.at(-1).t===dt&&isDeepStrictEqual(durable.at(-1).observables,all.at(-1).obs),'lost terminal at equal time',dt);
    row.stale=[];
    for(const [i,sample]of durable.entries()) {
      const v=take(sample.state,'replay');
      if(H(sample.observables)!==old.get(sample.t)||!isDeepStrictEqual(v,sample.observables))row.stale.push([i,sample.t,different(sample.observables,v).slice(0,4)]);
    }
    law(!row.stale.length,'state snapshot mutation',row.stale[0]);
    law(!row.nonfinite,'nonfinite or missing observable',row.nonfinite);
    row.verdict=row.canPlay?'DIRECT_AND_BATCH_EQUAL':'STATIC_HOST_CONTRACT';
    row.clockMismatch = {solver:direct.t??null,transport:T};
    if(row.canPlay && Number.isFinite(direct.t))law(Math.abs(direct.t-T)<1e-8,'active physical and solver clocks diverge',row.clockMismatch);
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

  it('pays foreground work exactly under fractional rates and a forced 12-call cap; rejects incomplete and stale batches',()=>{
    for(const fps of [2,5,15,24,30,50,59.94,60,90,120,144])for(const speed of [.25,.5,1,2]){
      let w=0,c=0,n=0,debt=0,burst=0,repay=0;
      for(let i=0;i<360||c>=1;i++){
        law(i<1200,'stuck debt',{w,n,c});
        const next=w+(i>=360?0:i===40?5200:1000/fps);
        let tick=0,calls=0,paid=0;
        const step=settleFrame(w,next,speed,c,q=>{
          calls++;paid+=q;
          law(Number.isInteger(q)&&q>0&&q<=24,'invalid callback',q);
          return {steps:q,reason:null};
        },()=>{let t=tick;tick+=i%7===1?6:0;return t;});
        c=step.carry;w=next;n+=paid;
        law(paid===step.steps&&calls===step.batches&&calls<=(i%7===1?1:12),'CPU limit',[fps,speed,i,calls]);
        law(Math.abs(n+c-w*speed*.24)<1e-7,'foreground lost credit',[fps,speed,n,c,w]);
        burst=Math.max(burst,calls);debt=Math.max(debt,c);
        if(i>=360)repay++;
      }
      law(Math.abs(n-w*speed*.24)<1+1e-8&&burst===12,'failed to drain capped debt',[n,w,speed,burst]);
      result.stress.push({fps,speed,w,n,c,burst,debt,repay});
    }
    expect(()=>settleFrame(0,250,1,0,()=>({steps:8,reason:null}),()=>0)).toThrow();
    let stopped=0;
    const tail=settleFrame(0,2000,2,0,q=>++stopped===3?{reason:'predicate',steps:5}:{reason:null,steps:q},()=>0);
    expect(tail).toEqual({result:{reason:'predicate',steps:5},carry:0,steps:53,batches:3});
    expect(settleFrame(0,500,1,0,()=>null,()=>0)).toEqual({result:null,steps:0,batches:0,carry:0});
    for(const bad of [[0,1,1,-1],[0,NaN,1,0],[0,0,-1,0]])expect(()=>budgetFrame(...bad)).toThrow();
  });
  for(const u of selected)for(const key of u.keys)it(u.model+'/'+key,async()=>{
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
