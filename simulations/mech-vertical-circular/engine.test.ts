import { describe, expect, it } from 'vitest';
import { createInitialState, stepVerticalCircular, checkInvariants, type VerticalCircularParams } from './engine.js';

describe('M06 mech-vertical-circular verification', () => {
  it('derails smooth outer hemisphere near arccos(2/3) (< 1e-6 rad for tiny launchperturbation) and conserves energy < 1e-6', () => {
    const params: VerticalCircularParams = {
      trackMode: 'outer-dome',
      mass: 1.0,
      radius: 1.6,
      vLaunch: 1e-4,
      startAngleDeg: 0.01
    };
    let state = createInitialState(params);
    for (let i = 0; i < 1500; i++) {
      state = stepVerticalCircular(state, params, 0.004).nextState;
      if (state.derailed) break;
    }

    expect(state.derailed).toBe(true);
    const analyticalRad = Math.acos(2 / 3);
    const measuredRad = (state.derailAngleDeg! * Math.PI) / 180;
    expect(Math.abs(measuredRad - analyticalRad)).toBeLessThan(1e-6);

    // Continue free projectile motion and confirm energy conservation
    for (let i = 0; i < 60; i++) {
      state = stepVerticalCircular(state, params, 0.004).nextState;
    }
    const eNow = 0.5 * params.mass * (state.vx * state.vx + state.vy * state.vy) + params.mass * 9.8 * state.y;
    expect(Math.abs(eNow - state.initialEnergy) / Math.abs(state.initialEnergy)).toBeLessThan(1e-6);
  });
});

describe('H25 M06 unilateral versus bilateral constraints',()=>{
  const R=1.6,g=9.8;
  const p:VerticalCircularParams={trackMode:'outer-dome',mass:1,radius:R,vLaunch:1,startAngleDeg:30};
  it('immediately releases a supercritical outer dome launch, preserving position and velocity',()=>{
    const q={...p,vLaunch:5},s=createInitialState(q);
    expect(s.derailed).toBe(true);expect(s.normalForceN).toBe(0);
    expect(s.events[0]?.time).toBe(0);
    const next=stepVerticalCircular(s,q,.2);
    expect(next.nextState.x).toBeCloseTo(s.x+s.vx*.2,11);
    expect(next.nextState.y).toBeCloseTo(s.y+s.vy*.2-.5*g*.2**2,11);
    expect(next.events).toHaveLength(1);
    expect(stepVerticalCircular(next.nextState,q,.1).events).toHaveLength(0);
  });
  it('does not silently perturb an exactly stationary top equilibrium',()=>{
    const q={...p,vLaunch:0,startAngleDeg:0},s=createInitialState(q);
    const next=stepVerticalCircular(s,q,3).nextState;
    expect(next.x).toBeCloseTo(0,13);expect(next.y).toBeCloseTo(R,13);
    expect(next.vx).toBeCloseTo(0,13);expect(next.normalForceN).toBeCloseTo(g,12);
    expect(next.derailed).toBe(false);
  });
  it('locates an outer release inside a coarse step and integrates the entire remainder',()=>{
    const s=createInitialState(p),r=stepVerticalCircular(s,p,.8),event=r.events[0];
    const t=.3328391586693,angle=53.229676833868496*Math.PI/180;
    const v=Math.sqrt(g*R*Math.cos(angle)),rem=.8-t;
    expect(event?.time).toBeCloseTo(t,7);
    expect(r.nextState.derailed).toBe(true);expect(r.nextState.t).toBeCloseTo(.8,13);
    expect(r.nextState.x).toBeCloseTo(R*Math.sin(angle)+v*Math.cos(angle)*rem,7);
    expect(r.nextState.y).toBeCloseTo(R*Math.cos(angle)-v*Math.sin(angle)*rem-.5*g*rem**2,7);
  });
  it('finds the first inner release even when a large step spans the top and returns',()=>{
    const q={...p,trackMode:'inner-loop' as const,vLaunch:8},s=createInitialState(q);
    const r=stepVerticalCircular(s,q,2);
    expect(r.events).toHaveLength(1);expect(r.events[0]?.time).toBeCloseTo(.6279073638354,7);
    expect(r.nextState.derailAngleDeg).toBeCloseTo(46.06216011426045,5);
    expect(r.nextState.t).toBeCloseTo(2,12);
  });
  it('retains contact through zero-force tangencies at the side and top',()=>{
    for(const v of [Math.sqrt(2*g*R),Math.sqrt(5*g*R)]){
      const q={...p,trackMode:'inner-loop' as const,vLaunch:v};
      let s=createInitialState(q);
      for(let i=0;i<2400;i++){
        s=stepVerticalCircular(s,q,1/240).nextState;
        expect(s.derailed).toBe(false);expect(s.normalForceN).toBeGreaterThanOrEqual(0);
        expect(Math.hypot(s.x,s.y)).toBeCloseTo(R,11);
      }
    }
  });
  it('allows signed compressive rod reaction, without treating negative force as loss of constraint',()=>{
    const q={...p,trackMode:'light-rod' as const,vLaunch:Math.sqrt(4.5*g*R)};
    let s=createInitialState(q),negative=false;
    for(let i=0;i<1600;i++){
      s=stepVerticalCircular(s,q,1/240).nextState;
      negative ||= s.normalForceN<-.1;
      expect(s.derailed).toBe(false);expect(Math.hypot(s.x,s.y)).toBeCloseTo(R,11);
    }
    expect(negative).toBe(true);
  });
});

import { verticalDiagram,verticalForceVectors,fitVerticalViewport,verticalBoundsFit } from './diagram.js';
describe('H25 M06 geometric and near-critical contracts',()=>{
  const p:VerticalCircularParams={trackMode:'outer-dome',mass:1,radius:1.6,vLaunch:1,startAngleDeg:30};
  it('distinguishes true roots arbitrarily close to the two tangencies in the tested range',()=>{
    for(const [ratio,t] of [[2.00001,.7484224459293988],[4.99999,.8147199846567162]] as const){
      const q={...p,trackMode:'inner-loop' as const,vLaunch:Math.sqrt(ratio*9.8*p.radius)};
      const r=stepVerticalCircular(createInitialState(q),q,1);
      expect(r.nextState.derailed).toBe(true);expect(r.events[0]?.time).toBeCloseTo(t,6);
    }
  });
  it('uses a real upper semicircle and separate actual constrained/free trails in the common diagram',()=>{
    const a=stepVerticalCircular(createInitialState(p),p,.2).nextState;
    const b=stepVerticalCircular(a,p,.4).nextState;
    const d=verticalDiagram(b,p);
    expect(d.items.some(i=>i.role==='track'&&i.primitive.kind==='arc'&&i.primitive.startAngle===0&&i.primitive.endAngle===Math.PI)).toBe(true);
    const contact=d.items.find(i=>i.role==='contact')?.primitive,free=d.items.find(i=>i.role==='free')?.primitive;
    expect(contact?.kind).toBe('trajectory');expect(free?.kind).toBe('trajectory');
    if(contact?.kind!=='trajectory'||free?.kind!=='trajectory')throw Error('missing trails');
    expect(free.dashed).toBe(true);expect(contact.points.at(-1)).toEqual(free.points[0]);
    expect(free.points.at(-1)).toEqual({x:b.x,y:b.y});
    expect(verticalForceVectors(b,p).map(f=>f.id)).toEqual(['mg']);
  });
  it('keeps the signed compression direction in the force diagram',()=>{
    const q={...p,trackMode:'light-rod' as const,vLaunch:Math.sqrt(4.5*9.8*p.radius)};
    let s=createInitialState(q);
    for(let i=0;i<1500&&s.normalForceN>=-.1;i++)s=stepVerticalCircular(s,q,1/240).nextState;
    const f=verticalForceVectors(s,q).find(v=>v.id==='fn');
    expect(s.normalForceN).toBeLessThan(-.1);expect(f).toBeDefined();
    expect(f!.force.x*s.x+f!.force.y*s.y).toBeCloseTo(-s.normalForceN*q.radius,10);
  });
  it('retains the release and track in a useful full view before switching to long-flight follow',()=>{
    const q={...p,vLaunch:5};
    const v={width:1440,height:900,dpr:1,scale:1,offsetX:0,offsetY:0},safe={left:30,right:1100,top:28,bottom:690};
    const s=stepVerticalCircular(createInitialState(q),q,2.15).nextState;
    const fit=fitVerticalViewport(s,q,v,safe)!;
    const ppm=.24*Math.min(v.width,v.height)*fit.scale;
    expect(s.derailed).toBe(true);expect(Math.hypot(s.x,s.y)).toBeGreaterThan(6*q.radius);
    expect(ppm).toBeGreaterThanOrEqual(16);
    const ox=.45*v.width+fit.offsetX,oy=.5*v.height+fit.offsetY;
    for(const pt of [{x:-q.radius,y:0},{x:q.radius,y:0},{x:0,y:q.radius},s.release!,...s.trail,{x:s.x,y:s.y}]){
      expect(ox+pt.x*ppm).toBeGreaterThanOrEqual(safe.left);
      expect(ox+pt.x*ppm).toBeLessThanOrEqual(safe.right);
      expect(oy-pt.y*ppm).toBeGreaterThanOrEqual(safe.top);
      expect(oy-pt.y*ppm).toBeLessThanOrEqual(safe.bottom);
    }
    expect(verticalBoundsFit(s,q,fit,safe)).toBe(true);
    const late=stepVerticalCircular(s,q,6-s.t).nextState;
    const local=fitVerticalViewport(late,q,v,safe)!;
    const lp=.24*Math.min(v.width,v.height)*local.scale;
    expect(lp).toBeGreaterThanOrEqual(16);
    expect(verticalBoundsFit(late,q,local,safe)).toBe(true);
    expect(.5*v.height+local.offsetY-late.release!.y*lp).toBeLessThan(safe.top);
  });
  it('keeps late projectile geometry visible without moving the physical ball',()=>{
    const s=stepVerticalCircular(createInitialState({...p,vLaunch:5}),{...p,vLaunch:5},6).nextState;
    const v={width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0},safe={left:30,right:960,top:28,bottom:550};
    const fit=fitVerticalViewport(s,p,v,safe)!;
    expect(verticalBoundsFit(s,p,fit,safe)).toBe(true);expect(fit.scale).toBeGreaterThan(.1);
    expect(s.t).toBe(6);expect(s.trail.length).toBeLessThanOrEqual(1201);
  });
});

it('audits zero-reference-energy side turn in joules rather than dividing by nearly zero',()=>{
  const p:VerticalCircularParams={trackMode:'inner-loop',mass:1,radius:1.6,vLaunch:Math.sqrt(2*9.8*1.6),startAngleDeg:0};
  const init=createInitialState(p);let s=init;
  for(let i=0;i<2400;i++){
    s=stepVerticalCircular(s,p,1/240).nextState;
    const report=checkInvariants(s,init,p)[0]!;
    expect(report.unit).toBe('J');expect(report.measuredError).toBeLessThan(1e-8);expect(report.passed).toBe(true);
  }
});

it('keeps the exact bilateral-rod separatrix asymptotic for 25 seconds without numerical branch reversal',()=>{
  const p:VerticalCircularParams={trackMode:'light-rod',mass:1,radius:1.6,vLaunch:Math.sqrt(4*9.8*1.6),startAngleDeg:0};
  const init=createInitialState(p);let s=init;
  for(let i=0;i<6000;i++){
    s=stepVerticalCircular(s,p,1/240).nextState;
    const k=Math.sqrt(9.8/p.radius),theta=4*Math.atan(Math.exp(-k*s.t));
    expect(s.x).toBeGreaterThanOrEqual(0);expect(s.vy).toBeGreaterThanOrEqual(0);
    expect(s.x).toBeCloseTo(p.radius*Math.sin(theta),12);
    expect(s.y).toBeCloseTo(p.radius*Math.cos(theta),12);
    expect(s.vx).toBeCloseTo(-2*k*p.radius*Math.sin(theta/2)*Math.cos(theta),12);
    expect(checkInvariants(s,init,p)[0]?.passed).toBe(true);
  }
  expect(s.x).toBeLessThan(1e-23);expect(s.derailed).toBe(false);
});

it('captures a same-sign guard excursion around a near-side angular turning point',()=>{
  // 60-digit quadrature of dt=sqrt(R/g)dθ/sqrt(v₀²/(gR)-2-2cosθ).
  for(const [radius,tExact] of [[.8,.529719126969281621],[1.6,.749135973608393609],[2.5,.936419967010492012]] as const){
    const p:VerticalCircularParams={trackMode:'inner-loop',mass:1,radius,vLaunch:Math.sqrt(2.00000001*9.8*radius),startAngleDeg:0};
    const init=createInitialState(p),r=stepVerticalCircular(init,p,1.5);
    expect(r.nextState.derailed).toBe(true);expect(r.events).toHaveLength(1);
    expect(Math.abs(r.events[0]!.time-tExact)).toBeLessThan(2e-7);
    expect(r.nextState.derailAngleDeg).toBeCloseTo(89.99999980901407,7);
    expect(r.nextState.t).toBeCloseTo(1.5,12);
    let s=init;const events=[];
    for(let i=0;i<360;i++){const step=stepVerticalCircular(s,p,1/240);s=step.nextState;events.push(...step.events);}
    expect(events).toHaveLength(1);expect(Math.abs(events[0]!.time-tExact)).toBeLessThan(2e-7);
  }
});


describe('M06 continuous classroom camera',()=>{
  it('uses a larger constrained view without changing the world geometry',()=>{
    const p:VerticalCircularParams={trackMode:'inner-loop',mass:1,radius:1.6,vLaunch:Math.sqrt(5*9.8*1.6),startAngleDeg:0};
    const s=createInitialState(p),v={width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0},safe={left:30,right:960,top:90,bottom:600};
    const fit=fitVerticalViewport(s,p,v,safe)!;
    const diameter=.24*Math.min(v.width,v.height)*fit.scale*2*p.radius;
    expect(diameter/(safe.bottom-safe.top)).toBeGreaterThan(.58);
    expect(verticalBoundsFit(s,p,fit,safe)).toBe(true);
  });
  it('does not snap to a larger scale on transition from full history to local flight',()=>{
    const p:VerticalCircularParams={trackMode:'outer-dome',mass:1,radius:1.6,vLaunch:5,startAngleDeg:30};
    let s=createInitialState(p);
    const safe={left:30,right:960,top:90,bottom:600};
    let v=fitVerticalViewport(s,p,{width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0},safe)!;
    for(let i=0;i<360;i++){
      s=stepVerticalCircular(s,p,1/60).nextState;
      if(!verticalBoundsFit(s,p,v,safe)){
        const old=v,next=fitVerticalViewport(s,p,v,safe,true)!;
        expect(next.scale).toBeLessThanOrEqual(old.scale+1e-12);
        expect(next.scale/old.scale).toBeGreaterThan(.9);
        expect(verticalBoundsFit(s,p,next,{left:safe.left-1e-6,right:safe.right+1e-6,top:safe.top-1e-6,bottom:safe.bottom+1e-6})).toBe(true);
        v=next;
      }
    }
    expect(.24*Math.min(v.width,v.height)*v.scale).toBeGreaterThanOrEqual(16-1e-6);
    expect(s.t).toBeCloseTo(6,10);
  });
});
