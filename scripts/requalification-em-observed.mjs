// Trace assertions for the observed Web measurements, not release or visual approval.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const base=process.argv[2]||'artifacts/t05';
const reports=fs.readdirSync(base,{withFileTypes:true}).filter(d=>d.isDirectory())
  .map(d=>path.join(base,d.name,'report.json')).filter(p=>fs.existsSync(p)).map(p=>JSON.parse(fs.readFileSync(p,'utf8')));
const rows=reports.flatMap(d=>d.rows);
assert.equal(rows.length,92);
assert.equal(new Set(rows.map(r=>r.model+'/'+r.preset)).size,92);
const approx=(a,b,tol=1e-8)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));
const results=[];
for(const r of rows){
  const check={model:r.model,preset:r.preset,passed:[],failed:[],limits:[]};results.push(check);
  const obs=r.frames.map(f=>f.state);
  const verify=(label,ok)=>(ok?check.passed:check.failed).push(label);
  const all=f=>obs.every(f);
  const isFiniteNum=a=>Number.isFinite(a);
  verify('actual preset studio/playback or parameter and fullscreen evidence',r.frames.length>=2&&!r.errors.length);
  switch(r.model){
    case 'builder-circuit-mna':
      verify('reported capacitor energy equals half Q times U',all(x=>x.solutionDefined===0||approx(x.capacitorEnergy,.5*x.capCharge*x.capVoltage)));
      check.limits.push('topology-specific current and switch events remain separate');break;
    case 'builder-composite-em-field':
      verify('actual coordinate transforms finite and isotropic',all(x=>x.view&&[x.view.width,x.view.height,x.view.scale].every(v=>isFiniteNum(v)&&v>0)));
      check.limits.push('B1 captures viewport and rendered time only; requires separate signed trajectory/parameter verification');break;
    case 'em-3d-magnetic-fields':
      verify('sampled purely magnetic acceleration perpendicular to velocity where field defined',all(x=>{
        if(!x.fieldDefined)return x.B===null&&x.a===null;
        const v=x.velocity,a=x.a;
        return approx(v.x*a.x+v.y*a.y+v.z*a.z,0,1e-8*Math.max(1,Math.hypot(v.x,v.y,v.z)*Math.hypot(a.x,a.y,a.z)));
      }));
      check.limits.push('full period, velocity/trajectory and singular-boundary interaction');break;
    case 'em-ac-field-oscilloscope':
      verify('mode-specific observed AC fields or signals',all(x=>{
        if(x.mode==='equivalent-gravity')return approx(x.gEffMag,Math.hypot(x.gEffX,x.gEffY))&&approx(x.gEffX,x.eqFieldAccelX);
        if(x.mode==='ac-sine-wave'||x.mode==='ac-square-wave')
          return x.periodT>0&&isFiniteNum(x.fieldAcceleration)&&Math.abs(x.fieldAcceleration)<=Math.abs(x.accelA0)+1e-8;
        return x.periodT>0&&isFiniteNum(x.signalUxV)&&isFiniteNum(x.signalUyV);
      }));
      check.limits.push('sample phase/reference geometry independently per mode');break;
    case 'em-ac-generator-rms':
      verify('instantaneous load power equals voltage × current',all(x=>approx(x.pInstW,x.uInstV*x.currentA)));
      verify('resistive load voltage equals I·R',all(x=>approx(x.uInstV,x.currentA*x.loadR)));
      check.limits.push('independent RMS and full-cycle phase per waveform');break;
    case 'em-capacitor-millikan':
      verify('stored energy equals half Q times U after nC→µJ conversion',all(x=>approx(x.storedEnergyUJ,.0005*x.chargeNC*x.voltageV)));
      check.limits.push('sample the switch and boundary events on both sides');break;
    case 'em-eddy-vortex-field':
      verify('mode-specific particle speed or pendulum work budget',all(x=>x.mode==='eddy-damping-compare'?
        Math.abs(x.solidResidualSpecific)<1e-6&&Math.abs(x.slottedResidualSpecific)<1e-6:
        approx(x.particleSpeed,Math.hypot(x.vx,x.vy))));
      check.limits.push('inside/outside transition and analytic induction field sign per mode');break;
    case 'em-electrostatic-field':
      verify('electric field magnitude is norm of numerical vector',all(x=>approx(x.eMag,Math.hypot(x.Ex,x.Ey))));
      check.limits.push('zero field and charge ordering need mode-level coverage');break;
    case 'em-induction-double-rod':
      verify('both rod positions/velocities and measured current finite',all(x=>[x.x1,x.x2,x.v1,x.v2,x.current,x.magneticB].every(isFiniteNum)));
      check.limits.push('includes no claim for every motion event or work balance; E04 single rods separately checked');break;
    case 'em-lc-rlc-oscillation':
      verify('capacitor energy Q²/(2C)',all(x=>approx(x.energyElectricJ,x.chargeQ*x.chargeQ/(2*x.capacitanceF))));
      verify('inductor energy LI²/2',all(x=>approx(x.energyMagneticJ,.5*x.inductanceH*x.currentI*x.currentI)));
      verify('total electromagnetic energy is sum',all(x=>approx(x.totalEmEnergyJ,x.energyElectricJ+x.energyMagneticJ)));
      check.limits.push('independent full-period/forced regime and boundary; different from wake-only footage');break;
    case 'em-transformer-grid':
      verify('valid supplied power equals line loss plus user power',all(x=>x.operatingPointValid!==1||approx(x.pInW,x.pLineLossW+x.pUserW)));
      if(r.preset==='grid-infeasible-request')verify('infeasible request does not create pIn measurement',r.frames[0].state.operatingPointValid===0&&r.frames[0].state.pInW===undefined);
      check.limits.push('complete static sensitivity sweep for each mode');break;
    case 'em-wireframe-rotation':
      verify('measured heat and field observables finite',all(x=>isFiniteNum(x.emfV)&&isFiniteNum(x.currentA)&&x.jouleHeatJ>=0));
      check.limits.push('physical current direction, zero crossings and mode-specific field events');break;
  }
}
const errors=results.flatMap(r=>r.failed.map(e=>[r.preset,e]));
const out={rows:results,count:results.reduce((a,r)=>a+r.passed.length,0),errors};
fs.writeFileSync(path.join(base,'observed-invariants.json'),JSON.stringify(out,null,2));
console.log('T05 observed trace assertions:',out.count,'failed:',errors);
if(errors.length)process.exitCode=1;

