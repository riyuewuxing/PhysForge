// Audit frozen browser observables without upgrading a sparse capture to event qualification.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const pack=process.argv[2];
assert.ok(['T06','T07'].includes(pack)&&process.argv.length>=4,'usage: node script T06|T07 <extracted artifact roots ...>');
const reports=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
  const p=path.join(dir,e.name);
  return e.isDirectory()?reports(p):e.name==='report.json'?[JSON.parse(fs.readFileSync(p,'utf8'))]:[];
});
const rows=process.argv.slice(3).flatMap(reports).filter(d=>d.pack===pack)
  .flatMap(d=>d.rows.filter(r=>!r.errors.length));
assert.equal(rows.length,pack==='T06'?51:57);
assert.equal(new Set(rows.map(r=>r.model+'/'+r.preset)).size,rows.length);
const close=(a,b,tol=1e-7)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol*Math.max(1,Math.abs(a),Math.abs(b));
const results=[];
for(const r of rows.sort((a,b)=>(a.model+'/'+a.preset).localeCompare(b.model+'/'+b.preset,'en'))){
  const o={model:r.model,preset:r.preset,passed:[],failed:[],pending:[]};results.push(o);
  const s=r.frames.map(f=>f.state), first=s[0],last=s.at(-1);
  const all=p=>s.every(p);
  const check=(name,value)=>(value?o.passed:o.failed).push(name);
  switch(r.model){
    case 'builder-optics-ray':
      if(r.preset==='tir-water-air'){
        check('measured critical-angle crossing; reflected fraction reaches 1 with zero transmitted share',
          first.incidentAngleDeg<first.criticalAngleDeg&&last.incidentAngleDeg>last.criticalAngleDeg&&
          first.interfaceTransmittance>0&&last.interfaceTransmittance===0&&last.interfaceReflectance===1);
        check('interface power closure',all(x=>close(x.interfaceReflectance+x.interfaceTransmittance,1)));
      }else if(r.preset==='parallel-glass-slab'){
        check('positive lateral shift and glass-bend toward normal',all(x=>x.lateralShift>0&&x.refractedAngleDeg>0&&x.refractedAngleDeg<x.incidentAngleDeg));
      }else if(r.preset==='thin-lens-real-image'){
        check('finite positive image distance and inverted image',all(x=>x.imageDistanceM>0&&x.imageAtInfinity===0&&x.magnification<0));
      }
      o.pending.push('Independent per-mode optical geometry, all boundary cases and visual ray labels.');break;
    case 'optics-wave-interference':
      if(r.preset==='grating-overlap-invalid')check('invalid overlapping grating rejected',all(x=>x.gratingValid===0&&x.outerTime===0));
      else if(r.preset==='wedge-zero-angle')check('parallel-film boundary is dark for this half-wave-loss preset',all(x=>x.wedgeAngleDeg===0&&x.halfWaveLoss&&close(x.centerIntensity,0)));
      else if(r.preset==='grating-missing-order-3')check('first missing order is 3',all(x=>x.gratingValid===1&&x.firstMissingOrder===3));
      o.pending.push('Other spacing, missing-order, and defect measurements and visual profiles.');break;
    case 'thermo-cycles-kinetic-md':
      if(first.mode==='kinetic-md-box')check('positive kinetic energy and relative drift below one part per million',all(x=>x.kineticEnergy>0&&Math.abs(x.energyRelativeError)<1e-6));
      else if(r.preset==='carnot-crossed-reservoirs')check('crossed reservoirs rejected without invented cycle work',all(x=>x.cycleValid===0&&x.sumWJ===undefined));
      else check('closed cycle: zero delta U and total heat equals work',all(x=>x.cycleValid===1&&close(x.sumDuJ,0)&&close(x.sumWJ,x.sumQJ)));
      o.pending.push('Sample-dwell convergence or full phase/event timings by mode.');break;
    case 'thermo-piston-gas-laws':
      check('positive thermodynamic state and ideal gas closure',all(x=>x.pressureKPa>0&&x.volumeL>0&&x.temperatureK>0&&close(x.pvOverNrt,1)));
      if(first.mode==='mercury-tube-tilt')check('retained plus spilled mercury equals original column',all(x=>close(x.mercuryColumnCm+x.spilledMercuryCm,x.mercuryCm)));
      else if(first.mode==='multi-stroke-pump')check('measured terminal pump stage equals requested integer count',Number.isInteger(last.completedStrokes)&&last.completedStrokes===last.pumpStrokesK);
      else if(r.preset==='cylinder-cooling-hit-pin')check('positive pin reaction by captured late frame',last.pinReactionN>0);
      else if(r.preset==='cylinder-pin-detach')check('reaction vanishes by captured late frame',close(last.pinReactionN,0));
      o.pending.push('Pin/pump step neighbors and sign/oracle for individual stages.');break;
    case 'wave-2d-ripple-fdtd':
      if(r.preset==='fdtd-overlap-invalid')
        check('overlap refusal: no valid aperture, time advance or averaging',all(x=>x.geometryValid===0&&x.outerTime===0&&x.stepsRun===0&&x.screenAverageSamples===0));
      else {
        check('valid numerical domain and Courant bounded by 2D stability limit',all(x=>x.geometryValid===1&&x.courantNumber>=0&&x.courantNumber<=Math.SQRT1_2));
        check('stepped real field from reset',first.stepsRun===0&&last.stepsRun>0&&last.outerTime>0);
        o.pending.push('Screen wavefront and diffraction/measurement plateau not implied by solver steps.');}
      break;
    case 'wave-vibration-coupling':
      check('wave speed equals frequency times wavelength',all(x=>close(x.waveSpeed,x.frequency*x.wavelength)));
      if(first.mode==='transverse'&&Number.isFinite(first.arrivalTime))
        check('causal left/right probe is quiet before its computed arrival',s.filter(x=>x.t<x.arrivalTime-1e-6).length>0&&s.filter(x=>x.t<x.arrivalTime-1e-6).every(x=>close(x.probeY,0)));
      o.pending.push('Per-branch causal, Doppler, interference and node event frames.');break;
    case 'modern-photoelectric-compton':
      if(first.mode==='compton'){
        check('analytic Compton wavelength shift from actual observed scattering angle',all(x=>close(x.deltaLambdaPm,2.42631024*(1-Math.cos(x.scatterAngleDeg*Math.PI/180)),1e-5)));
        check('momentum, energy, and mass shell close',all(x=>[x.momentumResidualRel,x.energyResidualRel,x.massShellResidualRel].every(e=>Number.isFinite(e)&&Math.abs(e)<1e-8)));
      }else{
        check('photoelectric threshold matches photon energy and work function',all(x=>Boolean(x.thresholdPassed)===(x.photonEnergyEv>=x.workFunctionEv)));
        check('no collected current without emission; zero current at retarding stop',all(x=>
          x.currentMa>=0&&(!x.emissionActive?x.currentMa===0:true)&&(!x.stoppingDefined||x.anodeVoltageV> -x.stoppingVoltageV||x.currentMa===0)));
        if(r.preset==='photoelectric-high-energy-stopped')check('emission without collected current at high retardation',last.emissionActive===1&&last.currentMa===0);
      }
      o.pending.push('Visual semantic label verification, control sweep and calibrated extremes.');break;
    case 'modern-rutherford-bohr':
      if(first.mode==='rutherford'){
        check('elastic central event conserves energy and angular momentum',all(x=>Math.abs(x.energyDriftRel)<1e-6&&Math.abs(x.angularMomentumDriftRel)<1e-6));
        check('displayed angular result agrees with analytical scattering angle',all(x=>close(x.rutherfordAngleDeg,x.analyticalAngleDeg,1e-3)));
      }else check('single atom visible lines never exceed ensemble combinations',all(x=>x.maxSingleAtomLines>=0&&x.maxSingleAtomLines<=x.totalCombinationLines));
      o.pending.push('Frame-neighbor/transition and visual checks.');break;
    default: o.pending.push('No additional physical oracle in this trace audit.');
  }
}
const counts=Object.fromEntries(['passed','failed','pending'].map(k=>[k,results.reduce((n,r)=>n+r[k].length,0)]));
console.log(JSON.stringify({pack,presets:rows.length,product:'e01c4f0ac045b1271dd9f03732647743e2cc57f5',level:'OBSERVED_ASSERTIONS_ONLY',counts,results},null,2));
if(counts.failed)process.exitCode=1;
