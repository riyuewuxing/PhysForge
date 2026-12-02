// Analysis of measured browser records; does not infer missing events from the engine.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=process.argv[2]||'artifacts/t04';
const files=fs.readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory())
  .map(d=>path.join(root,d.name,'report.json')).filter(p=>fs.existsSync(p));
const rows=files.flatMap(file=>JSON.parse(fs.readFileSync(file,'utf8')).rows);
assert.equal(rows.length,58);
assert.equal(new Set(rows.map(r=>r.model+'/'+r.preset)).size,58);
const results=[];
for(const row of rows){
  const {model,preset}=row;
  const measured=row.sequence.map(v=>v.x);
  const final=row.frames.find(f=>f.phase==='observed-running-state').state;
  const result={model,preset,checks:[],remaining:[],errors:[]};
  results.push(result);
  function check(id,ok){(ok?result.checks:result.errors).push(id);}
  const every=f=>measured.every(f);
  const almost=(a,b,tol=1e-7)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=tol;
  const maxTime=measured.at(-1)?.t;
  check('complete recorded frames and actual browser samples',row.frames.length===4&&measured.length>3&&!row.errors.length);
  if(model==='mech-block-conveyor'){
    check('co-moving states have equal velocity',every(x=>x.coMovingLocked!==1||almost(x.vBlock,x.vCarrier,1e-8)));
    check('interface heat monotonic',measured.every((x,i)=>!i||x.frictionHeat+1e-8>=measured[i-1].frictionHeat));
    if(preset==='conveyor-inclined-downward-break')
      check('positive heat with post-slip speed mismatch',final.frictionHeat>0&&!almost(final.vBlock,final.vCarrier));
    else check('co-speed recorded at late sample',final.coMovingLocked===1);
    result.remaining.push('finite edge variant separate: no finite-edge default in inventory');
  } else if(model==='mech-collision-recoil'){
    check('reported 2D momentum balance',every(x=>Math.abs(x.momentumResidual)<1e-7));
    // The exact tangent/miss should have no collision impulse.
    if(preset==='oblique-miss'||preset==='oblique-grazing')check('no reported impact',every(x=>x.collided===0));
    else if(preset==='boat-zero-speed')check('zero speed at stationary boundary',every(x=>almost(x.vx1,0)&&almost(x.vx2,0)));
    else if(preset==='boat-person-recoil')check('finite centre of mass',every(x=>Number.isFinite(x.xCm)&&Number.isFinite(x.yCm)));
    else check('impact recorded',final.collided===1);
    result.remaining.push('exact event frame and impulses need mode-specific sign-off');
  } else if(model==='mech-conical-turntable'){
    if(preset==='turntable-breakout')check('slip out and terminal observed',final.slippingOut===1&&final.terminal===1);
    if(preset==='conical-pendulum-rest')check('rest is not an animated orbit',every(x=>almost(x.relativeSpeed,0)));
    if(preset.startsWith('conical-pendulum-'))check('vertical net force is zero',every(x=>almost(x.coneNetY,0)));
    else check('work-energy residual',every(x=>Math.abs(x.energyResidual)<1e-7));
    result.remaining.push('verify one full cone cycle or applicable friction transition');
  } else if(model==='mech-constrained-velocity'){
    check('constraint geometry and speed projection residual',every(x=>Math.abs(x.geometryResidualM)<1e-7&&Math.abs(x.projSpeedDiff)<1e-7));
    check('end of permitted motion observed',final.terminal===1);
    result.remaining.push('confirm exact boundary event and physical coordinates');
  } else if(model==='mech-dynamic-equilibrium'){
    check('no nonzero static force residual in valid solution',every(x=>x.solutionDefined!==1||Math.abs(x.netResidualN)<1e-7));
    check('sampled valid solution',final.solutionDefined===1);
    result.remaining.push('quasi-static boundaries and force triangle review');
  } else if(model==='mech-kinematics-chase'){
    check('relative velocity and separation agree with both vehicles',every(x=>almost(x.deltaX,x.xB-x.xA)&&almost(x.deltaV,x.vA-x.vB)&&almost(x.gap,Math.abs(x.deltaX))));
    check('true stationary brake locks do not reverse',every(x=>(!x.aStopped||almost(x.vA,0))&&(!x.bStopped||almost(x.vB,0))));
    if(!final.meetCount&&!final.coVelocityCount)result.remaining.push('longer capture for co-velocity/meeting or explicit no-collision outcome');
  } else if(model==='mech-projectile-coupling'){
    check('speed is magnitude of actual x and y components',every(x=>almost(x.speed,Math.hypot(x.vx,x.vy))));
    check('physical terminal is present',final.terminal===1);
    check('escape rim distinguished from contact',final.landed===(preset==='oblique-escape-rim'?0:1));
    result.remaining.push('right at event versus just after a terminal stop');
  } else if(model==='mech-shm-resonance'){
    check('numeric work-energy residual',every(x=>Math.abs(x.energyResidual)<1e-6));
    check('heat dissipation monotone',measured.every((x,i)=>!i||x.heatLostJ+1e-9>=measured[i-1].heatLostJ));
    if(preset==='zero-angle-equilibrium')check('actual equilibrium persists',every(x=>almost(x.thetaRad,0)&&almost(x.omega,0)));
    else if(!final.measuredPeriod)result.remaining.push('longer capture for full measured period / resonance');
  } else if(model==='mech-spring-separation'){
    check('zero contact force after separation',every(x=>x.separated!==1||almost(x.normalForceN,0)));
    check('work-energy budget',every(x=>Math.abs(x.energyResidual)<1e-6));
    if(preset==='spring-zero-tangent')check('tangency retains contact',every(x=>x.separated===0));
    else check('separation observed',final.separated===1);
    if(preset==='spring-recontact')check('recontact terminal observed',final.terminal===1);
    result.remaining.push('review separation geometry and one frame on each side');
  } else if(model==='mech-vertical-circular'){
    check('detached point has zero normal force',every(x=>x.derailed!==1||almost(x.normalForceN,0)));
    check('speed matches component norm',every(x=>almost(x.speed,Math.hypot(x.vx,x.vy))));
    if(['smooth-dome-derail','inner-loop-subcritical','outer-launch-release'].includes(preset))check('release observed',final.derailed===1);
    else check('appropriate constrained motion at sampled time',final.derailed===0);
    result.remaining.push('exact release/tangency and complete loop where applicable');
  } else if(model==='astro-orbital-mechanics'){
    check('finite position and velocity',every(s=>[s.position.x,s.position.y,s.velocity.x,s.velocity.y].every(Number.isFinite)));
    if(preset==='binary-lagrange-roche')check('Jacobi reference drift below 1e-5',every(x=>almost(x.jacobi,x.jacobi0,1e-5)));
    if(preset==='hohmann-geo-transfer')check('first burn observed',final.events.some(e=>e.id==='hohmann-burn-1'));
    if(preset==='kepler-ellipse-second-law')check('at least two actual sector samples',final.sectors.length>=2);
    result.remaining.push('full orbit/late burn/escape/relative equilibrium evidence as appropriate');
  }
  result.maxTime=maxTime??final.tNorm;
}
const out={rows:results,errors:results.flatMap(r=>r.errors.map(x=>[r.preset,x]))};
fs.writeFileSync(path.join(root,'observed-invariants.json'),JSON.stringify(out,null,2));
console.log('T04 observed invariant checks',results.reduce((n,r)=>n+r.checks.length,0),'failures',out.errors);
if(out.errors.length)process.exitCode=1;

