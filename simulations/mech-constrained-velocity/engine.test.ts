import { describe, expect, it } from 'vitest';
import {
  checkInvariants,
  createInitialState,
  stepConstrainedVelocity,
  type ConstrainedVelocityParams
} from './engine.js';

describe('M03 mech-constrained-velocity verification', () => {
  it('verifies velocity projection equality < 1e-10 and rope-pull-boat acceleration derivative < 1e-5', () => {
    const boatParams: ConstrainedVelocityParams = {
      mode: 'rope-pull-boat',
      driveSpeed: 1.5,
      heightOrLength: 1.8,
      initialAngleDeg: 30
    };
    let state = createInitialState(boatParams);
    const dt = 0.0005;
    for (let i = 0; i < 100; i++) {
      state = stepConstrainedVelocity(state, boatParams, dt).nextState;
    }
    const inv = checkInvariants(state);
    expect(inv[0]!.passed).toBe(true);
    expect(inv[0]!.measuredError).toBeLessThan(1e-10);
    expect(Math.abs(state.accelBoatMag - state.analyticalAccelBoatMag) / state.analyticalAccelBoatMag).toBeLessThan(1e-2);

    for (const mode of ['ladder-wall', 'wedge-rod'] as const) {
      const s0 = createInitialState({ mode, driveSpeed: 2.0, heightOrLength: 3.0, initialAngleDeg: 40 });
      expect(checkInvariants(s0)[0]!.measuredError).toBeLessThan(1e-10);
    }
  });
});

describe('H18 M03 independently differentiated physical paths',()=>{
  const p:ConstrainedVelocityParams={mode:'rope-pull-boat',driveSpeed:1.5,heightOrLength:1.8,initialAngleDeg:30};
  const at=(q:ConstrainedVelocityParams,t:number)=>stepConstrainedVelocity(createInitialState(q),q,t).nextState;
  it('matches exact rope-length derivative and instantaneous acceleration, including coarse steps',()=>{
    const t=.3,H=1.8,L0=H/Math.sin(Math.PI/6),L=L0-1.5*t,x=Math.sqrt(L*L-H*H);
    const s=at(p,t);
    expect(s.posA.x).toBeCloseTo(x,10);
    expect(s.velA.x).toBeCloseTo(-1.5*L/x,10);
    expect(s.accelBoatMag).toBeCloseTo(1.5**2*H**2/x**3,10);
    expect(Math.abs(s.accelBoatMag-1.5**2*H**2/x**3)).toBeLessThan(1e-5);
  });
  it('does not teleport away from shore on the first step at a steep initial angle',()=>{
    const q={...p,initialAngleDeg:75};
    const a=createInitialState(q),b=stepConstrainedVelocity(a,q,1e-6).nextState;
    expect(b.posA.x).toBeLessThan(a.posA.x);
    expect((b.posA.x-a.posA.x)/1e-6).toBeCloseTo(a.velA.x,3);
  });
  it('prescribes the ladder material endpoint speed, not an arbitrary angular speed',()=>{
    const q={...p,mode:'ladder-wall' as const,driveSpeed:2,heightOrLength:3,initialAngleDeg:40},t=.25,h=1e-5;
    const s=at(q,t),a=at(q,t-h),b=at(q,t+h),y=3*Math.sin(40*Math.PI/180)-2*t;
    expect(s.posA.y).toBeCloseTo(y,10);
    expect(Math.hypot(s.posB.x,s.posA.y)).toBeCloseTo(3,10);
    expect((b.posA.y-a.posA.y)/(2*h)).toBeCloseTo(s.velA.y,7);
    expect((b.posB.x-a.posB.x)/(2*h)).toBeCloseTo(s.velB.x,7);
  });
  it('translates the wedge and raises the constrained rod at their reported velocities',()=>{
    const q={...p,mode:'wedge-rod' as const,driveSpeed:2,heightOrLength:3,initialAngleDeg:40},t=.25,h=1e-5;
    const s=at(q,t),a=at(q,t-h),b=at(q,t+h);
    expect((b.posA.x-a.posA.x)/(2*h)).toBeCloseTo(s.velA.x,7);
    expect((b.posB.y-a.posB.y)/(2*h)).toBeCloseTo(s.velB.y,7);
    expect(s.velB.y).toBeCloseTo(2*Math.tan(40*Math.PI/180),10);
    expect(s.posB.x).toBe(a.posB.x);
  });
  it('halts at the valid boundary, records one event and never advances frozen time',()=>{
    const q={...p,initialAngleDeg:75};
    const first=stepConstrainedVelocity(createInitialState(q),q,100);
    expect(first.halt).toBe(true);
    expect(first.advancedTime).toBeLessThan(100);
    expect(first.events).toHaveLength(1);
    expect(first.nextState.t).toBeCloseTo((1.8/Math.sin(75*Math.PI/180)-1.8/Math.sin(80*Math.PI/180))/1.5,7);
    const later=stepConstrainedVelocity(first.nextState,q,1);
    expect(later.advancedTime).toBe(0);
    expect(later.events).toHaveLength(0);
    expect(later.nextState).toBe(first.nextState);
  });
  it('solves asymmetric two-rope material length constraints from both moving distances',()=>{
    // Keep the test compilable against the pre-feature engine: the new mode is intentionally absent there.
    const q={...p,mode:'dual-rope-pull' as ConstrainedVelocityParams['mode'],heightOrLength:3,initialAngleDeg:45,secondarySpeedRatio:.6};
    const t=.2,h=1e-5,s=at(q,t),a=at(q,t-h),b=at(q,t+h),L0=3/(2*Math.cos(Math.PI/4));
    const l1=L0-1.5*t,l2=L0-.9*t;
    expect(Math.hypot(s.posA.x,s.posA.y)).toBeCloseTo(l1,9);
    expect(Math.hypot(s.posA.x-3,s.posA.y)).toBeCloseTo(l2,9);
    expect((b.posA.x-a.posA.x)/(2*h)).toBeCloseTo(s.velA.x,7);
    expect((b.posA.y-a.posA.y)/(2*h)).toBeCloseTo(s.velA.y,7);
    expect((-s.posA.x*s.velA.x-s.posA.y*s.velA.y)/l1).toBeCloseTo(1.5,10);
    expect(((3-s.posA.x)*s.velA.x-s.posA.y*s.velA.y)/l2).toBeCloseTo(.9,10);
  });
});

describe('H18 M03 geometry, orthogonal decomposition and terminal guards',()=>{
  it('preserves constraints and decomposes actual velocities for every mode, parameter extreme and time',()=>{
    for(const mode of ['rope-pull-boat','ladder-wall','wedge-rod','dual-rope-pull'] as const)
      for(const driveSpeed of [0,.5,5])for(const heightOrLength of [1,4])for(const initialAngleDeg of [15,45,75])
      for(const secondarySpeedRatio of [0,.6,1.5]){
        const p:ConstrainedVelocityParams={mode,driveSpeed,heightOrLength,initialAngleDeg,secondarySpeedRatio};
        let s=createInitialState(p);
        for(const dt of [0,.0001,.03,.4,20]){
          s=stepConstrainedVelocity(s,p,dt).nextState;
          expect(checkInvariants(s).every(x=>x.passed)).toBe(true);
          for(const c of s.constraints){
            expect(Math.hypot(c.unit.x,c.unit.y)).toBeCloseTo(1,12);
            expect(c.parallel.x+c.perpendicular.x).toBeCloseTo(c.velocity.x,10);
            expect(c.parallel.y+c.perpendicular.y).toBeCloseTo(c.velocity.y,10);
            expect(c.perpendicular.x*c.unit.x+c.perpendicular.y*c.unit.y).toBeCloseTo(0,10);
            expect(Math.abs(c.velocity.x*c.unit.x+c.velocity.y*c.unit.y-c.expected)).toBeLessThan(1e-10);
          }
          if(driveSpeed===0)expect(Math.hypot(s.velA.x,s.velA.y,s.velB.x,s.velB.y)).toBe(0);
        }
      }
  });
  it('captures independent analytic terminal times for rod and ramp',()=>{
    const q={driveSpeed:2,heightOrLength:3,initialAngleDeg:40};
    for(const [mode,expected] of [['ladder-wall',3*Math.sin(40*Math.PI/180)/2],['wedge-rod',.75*3/2]] as const){
      const p={...q,mode},r=stepConstrainedVelocity(createInitialState(p),p,20);
      expect(r.halt).toBe(true);expect(r.events).toHaveLength(1);
      expect(Math.abs(r.nextState.t-expected)).toBeLessThan(1e-7);
      expect(r.nextState.terminal).toBeTruthy();
      expect(stepConstrainedVelocity(r.nextState,p,1).advancedTime).toBe(0);
    }
  });
  it('dual rope terminates before degeneracy with an independent exact time',()=>{
    const p:ConstrainedVelocityParams={mode:'dual-rope-pull',driveSpeed:1.5,heightOrLength:3,initialAngleDeg:45,secondarySpeedRatio:.6};
    const expected=(3/Math.cos(Math.PI/4)-3.06)/2.4,r=stepConstrainedVelocity(createInitialState(p),p,10);
    expect(r.halt).toBe(true);expect(Math.abs(r.nextState.t-expected)).toBeLessThan(1e-7);
    expect(r.nextState.posA.y).toBeLessThan(0);
    expect(r.nextState.projectionResidual).toBeLessThan(1e-10);
  });
});

import { mechConstrainedVelocityPlugin,constrainedGeometry,constrainedPresentationText,fitConstrainedViewport,constrainedViewBounds } from './plugin.js';
it('shares actual geometry and vector decomposition with print and handle contracts',()=>{
  for(const mode of ['rope-pull-boat','ladder-wall','wedge-rod','dual-rope-pull'] as const){
    const p:ConstrainedVelocityParams={mode,driveSpeed:1.5,heightOrLength:3,initialAngleDeg:45,secondarySpeedRatio:.6};
    const s=createInitialState(p),g=constrainedGeometry(s,p),model=mechConstrainedVelocityPlugin;
    expect(model.getControlHandles!(s,p)[0]!.onDrag(model.getControlHandles!(s,p)[0]!.position).initialAngleDeg).toBe(45);
    const forces=model.getForceVectors!(s,{...p,payloadMassKg:2});
    if(mode==='rope-pull-boat'||mode==='dual-rope-pull'){expect(forces).toHaveLength(1);expect(forces[0]!.origin).toEqual(s.posA);expect(forces[0]!.force.x).toBe(0);expect(forces[0]!.force.y).toBeCloseTo(-19.6,12);expect(forces[0]!.unit).toBe('N');}else expect(forces).toEqual([]);
    expect(createInitialState({...p,payloadMassKg:2})).toEqual(s);
    const source=[...g.structure,...g.vectors].map(x=>x.primitive),diagram=model.exportDiagramIR!(s,p);
    expect(diagram.viewBox).toEqual(g.bounds);
    if(mode==='wedge-rod'||mode==='dual-rope-pull'){
      // Exactly one crowded print caption is decoupled from the arrow tip;
      // the physical vectors and every other primitive stay exact.
      const captions=source.map(part=>part.kind==='arrow'?part.label:undefined);
      const index=mode==='wedge-rod'?captions.indexOf('vₜ'):captions.lastIndexOf('v⊥'),original=source[index];
      if(original?.kind!=='arrow')throw Error('missing original labeled vector');
      const {label,...sameArrow}=original;
      expect(diagram.primitives).toHaveLength(source.length+1);
      expect(diagram.primitives.slice(0,index)).toEqual(source.slice(0,index));
      expect(diagram.primitives[index]).toEqual(sameArrow);
      expect(diagram.primitives[index+1]).toMatchObject({kind:'mathLabel',text:label,fontSize:13,align:'middle'});
      expect(diagram.primitives.slice(index+2)).toEqual(source.slice(index+1));
    }else expect(diagram.primitives).toEqual(source);
    expect(g.vectors.some(x=>x.role==='parallel'&&x.primitive.kind==='arrow')).toBe(true);
    expect(g.vectors.some(x=>x.role==='perpendicular'&&x.primitive.kind==='arrow')).toBe(true);
  }
});

it('keeps mobile dual-rope projection labels clear of the formula panel',()=>{
  expect(mechConstrainedVelocityPlugin.meta.title).toBe('关联速度 (M03)');
  expect(constrainedPresentationText('dual-rope-pull',390,844,'速度空间 · 同帧统一比例')).toBe('速度空间');
  expect(constrainedPresentationText('dual-rope-pull',390,844,'左绳投影（左收绳速率）')).toBe('左绳投影');
  expect(constrainedPresentationText('dual-rope-pull',390,844,'右绳投影（右收绳速率）')).toBe('右绳投影');
  expect(constrainedPresentationText('dual-rope-pull',1920,1080,'速度空间 · 同帧统一比例')).toBe('速度空间 · 同帧统一比例');
  expect(constrainedPresentationText('ladder-wall',390,844,'速度空间 · 同帧统一比例')).toBe('速度空间 · 同帧统一比例');
});

it('fits the complete valid motion domain in the supplied safe rectangle and keeps the initial-angle handle honest',()=>{
  for(const mode of ['rope-pull-boat','ladder-wall','wedge-rod','dual-rope-pull'] as const)
    for(const initialAngleDeg of [15,37,75])for(const heightOrLength of [1,4]){
      const p:ConstrainedVelocityParams={mode,driveSpeed:1.5,heightOrLength,initialAngleDeg};
      const s=createInitialState(p),model=mechConstrainedVelocityPlugin;
      const h=model.getControlHandles!(s,p)[0]!;
      expect(h.onDrag(h.position).initialAngleDeg).toBe(initialAngleDeg);
      expect(model.getControlHandles!(stepConstrainedVelocity(s,p,.001).nextState,p)).toHaveLength(0);
      for(const [width,height,right,bottom] of [[1392,852,1090,680],[900,600,600,435],[600,420,570,380]] as const){
        const safe={left:30,right,top:28,bottom},vp=fitConstrainedViewport(p,{width,height,dpr:1,scale:1,offsetX:0,offsetY:0},safe)!;
        const b=constrainedViewBounds(p),ppm=.24*Math.min(width,height)*vp.scale;
        const x=(n:number)=>.45*width+vp.offsetX+ppm*n,y=(n:number)=>.5*height+vp.offsetY-ppm*n;
        expect(x(b.minX)).toBeGreaterThanOrEqual(safe.left-1e-9);expect(x(b.maxX)).toBeLessThanOrEqual(right+1e-9);
        expect(y(b.maxY)).toBeGreaterThanOrEqual(safe.top-1e-9);expect(y(b.minY)).toBeLessThanOrEqual(bottom+1e-9);
      }
    }
});

it('keeps all geometry and velocity primitives inside constrainedViewBounds and scales boat camera >=1.5x from 25° to 75°',()=>{
  const model=mechConstrainedVelocityPlugin;
  for(const mode of ['rope-pull-boat','ladder-wall','wedge-rod','dual-rope-pull'] as const){
    for(const initialAngleDeg of [15,37,75])for(const heightOrLength of [1,4]){
      const p:ConstrainedVelocityParams={mode,driveSpeed:1.5,heightOrLength,initialAngleDeg,secondarySpeedRatio:.6};
      const b=constrainedViewBounds(p);
      const s0=createInitialState(p);
      const sMid=stepConstrainedVelocity(s0,p,.15).nextState;
      const sEnd=stepConstrainedVelocity(s0,p,100).nextState;
      for(const s of [s0,sMid,sEnd]){
        const g=constrainedGeometry(s,p);
        for(const {primitive:d} of [...g.structure,...g.vectors]){
          if(d.kind==='line'||d.kind==='arrow'){
            expect(d.x1).toBeGreaterThanOrEqual(b.minX-1e-6);expect(d.x1).toBeLessThanOrEqual(b.maxX+1e-6);
            expect(d.x2).toBeGreaterThanOrEqual(b.minX-1e-6);expect(d.x2).toBeLessThanOrEqual(b.maxX+1e-6);
            expect(d.y1).toBeGreaterThanOrEqual(b.minY-1e-6);expect(d.y1).toBeLessThanOrEqual(b.maxY+1e-6);
            expect(d.y2).toBeGreaterThanOrEqual(b.minY-1e-6);expect(d.y2).toBeLessThanOrEqual(b.maxY+1e-6);
          }else if(d.kind==='circle'){
            expect(d.cx-d.r).toBeGreaterThanOrEqual(b.minX-1e-6);expect(d.cx+d.r).toBeLessThanOrEqual(b.maxX+1e-6);
            expect(d.cy-d.r).toBeGreaterThanOrEqual(b.minY-1e-6);expect(d.cy+d.r).toBeLessThanOrEqual(b.maxY+1e-6);
          }else if(d.kind==='text'){
            expect(d.x).toBeGreaterThanOrEqual(b.minX-1e-6);expect(d.x).toBeLessThanOrEqual(b.maxX+1e-6);
            expect(d.y).toBeGreaterThanOrEqual(b.minY-1e-6);expect(d.y).toBeLessThanOrEqual(b.maxY+1e-6);
          }
        }
      }
    }
    expect(model.getTelemetryChannels!({mode,driveSpeed:1.5,heightOrLength:2,initialAngleDeg:30}).length).toBeGreaterThanOrEqual(4);
  }
  const safe={left:30,right:980,top:28,bottom:545},vp={width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0};
  const vp25=fitConstrainedViewport({mode:'rope-pull-boat',driveSpeed:1.5,heightOrLength:1.8,initialAngleDeg:25},vp,safe)!;
  const vp75=fitConstrainedViewport({mode:'rope-pull-boat',driveSpeed:1.5,heightOrLength:1.8,initialAngleDeg:75},vp,safe)!;
  expect(vp75.scale).toBeGreaterThanOrEqual(vp25.scale*1.5);
});

it('names wedge decomposition normal/tangential rather than parallel to the surface',()=>{
  const p:ConstrainedVelocityParams={mode:'wedge-rod',driveSpeed:1.5,heightOrLength:3,initialAngleDeg:40};
  const s=createInitialState(p),g=constrainedGeometry(s,p);
  for(const [role,label] of [['parallel','vₙ'],['perpendicular','vₜ']] as const){
    const arrows=g.vectors.filter(x=>x.role===role&&x.primitive.kind==='arrow');
    expect(arrows).toHaveLength(2);
    for(const {primitive} of arrows)if(primitive.kind==='arrow')expect(primitive.label).toBe(label);
  }
  expect(mechConstrainedVelocityPlugin.getTelemetryChannels!(p).find(c=>c.key==='projection1')?.label).toBe('法向投影 vₙ');
});

it('separates only a coincident right-rope print label, on the outside of its unchanged shaft',()=>{
  const p:ConstrainedVelocityParams={mode:'dual-rope-pull',driveSpeed:1.5,heightOrLength:3,initialAngleDeg:45,secondarySpeedRatio:.6};
  const model=mechConstrainedVelocityPlugin, start=createInitialState(p);
  for(const s of [start,stepConstrainedVelocity(start,p,.05).nextState,stepConstrainedVelocity(start,p,10).nextState]){
    const g=constrainedGeometry(s,p),source=[...g.structure,...g.vectors].map(x=>x.primitive);
    const index=source.map(a=>a.kind==='arrow'?a.label:undefined).lastIndexOf('v⊥'),prior=source[index];
    if(prior?.kind!=='arrow')throw Error('missing right perpendicular velocity');
    const {label,...sameArrow}=prior,diagram=model.exportDiagramIR!(s,p),caption=diagram.primitives[index+1];
    if(caption?.kind!=='mathLabel')throw Error('missing separate right perpendicular caption');
    expect(diagram.primitives).toEqual([...source.slice(0,index),sameArrow,caption,...source.slice(index+1)]);
    expect(caption).toMatchObject({text:label,fontSize:13,align:'middle'});
    const right=s.constraints[1]!.unit,dx=caption.x-(prior.x1+prior.x2)/2,dy=caption.y-(prior.y1+prior.y2)/2;
    expect(dx*right.x+dy*right.y).toBeGreaterThan(0);
    expect(dx*(-right.y)+dy*right.x).toBeCloseTo(0,12);
    expect(caption.x).toBeGreaterThan(g.bounds.minX);
    expect(caption.x).toBeLessThan(g.bounds.maxX);
    expect(caption.y).toBeGreaterThan(g.bounds.minY);
    expect(caption.y).toBeLessThan(g.bounds.maxY);
  }
  // Opposite approach directions already yield separate tip labels. A zero
  // drive has no vector labels to move; neither case should gain a primitive.
  for(const params of [{...p,secondarySpeedRatio:1.2},{...p,driveSpeed:0}]){
    const s=createInitialState(params),g=constrainedGeometry(s,params);
    expect(model.exportDiagramIR!(s,params).primitives).toEqual([...g.structure,...g.vectors].map(x=>x.primitive));
  }
});
