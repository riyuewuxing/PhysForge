import { describe, expect, it } from 'vitest';
import { CLASSROOM_GRAVITY, degToRad } from '@physforge/physics-core';
import { contactDiagram } from './diagram.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepBlockConveyor,
  type BlockConveyorParams
} from './engine.js';

const baseParams: BlockConveyorParams = {
  systemMode: 'conveyor',
  massBlock: 2.0,
  massPlank: 4.0,
  muBlockCarrier: 0.25,
  muGround: 0,
  inclineDeg: 0,
  beltVelocity: 4.0,
  blockInitialV: 0,
  plankInitialV: 0,
  externalForcePlank: 0
};

describe('mech-block-conveyor engine', () => {
  it('captures horizontal conveyor co-moving event (< 1e-6 s) and verifies half-energy heat Q = 0.5*m*v^2', () => {
    const initial = createInitialState(baseParams);
    let state = initial;
    const dt = 0.01;
    let coMovingTime: number | null = null;

    for (let i = 0; i < 300; i++) {
      const res = stepBlockConveyor(state, baseParams, dt);
      state = res.nextState;
      if (res.events.length > 0) {
        coMovingTime = res.events[0]!.time;
      }
    }

    const exactT = baseParams.beltVelocity / (baseParams.muBlockCarrier * CLASSROOM_GRAVITY);
    const exactXBlock = (0.5 * baseParams.beltVelocity * baseParams.beltVelocity) / (baseParams.muBlockCarrier * CLASSROOM_GRAVITY);
    const exactHeat = 0.5 * baseParams.massBlock * baseParams.beltVelocity * baseParams.beltVelocity;

    expect(coMovingTime).not.toBeNull();
    expect(Math.abs(coMovingTime! - exactT)).toBeLessThan(1e-6);
    expect(state.coMovingLocked).toBe(true);
    expect(state.vBlock).toBeCloseTo(baseParams.beltVelocity, 10);
    expect(state.relativeScratch).toBeCloseTo(exactXBlock, 5);
    expect(state.frictionHeat).toBeCloseTo(exactHeat, 5);

    const inv = checkInvariants(state, initial, baseParams);
    expect(inv[0]?.passed).toBe(true);
  });

  it('captures downward inclined conveyor friction flip (< 1e-6 s) without chattering', () => {
    // 逆时针向下传送带 v_belt = -4.0 m/s, theta = 37°, sin(37°) ≈ 0.6018, cos ≈ 0.7986, mu = 0.25 (< tan37°)
    const inclinedParams: BlockConveyorParams = {
      ...baseParams,
      inclineDeg: 37,
      muBlockCarrier: 0.25,
      beltVelocity: -4.0,
      blockInitialV: 0
    };
    const theta = degToRad(37);
    const g = CLASSROOM_GRAVITY;
    const a1 = -g * (Math.sin(theta) + 0.25 * Math.cos(theta));
    const exactCoMovingT = -4.0 / a1;

    const initial = createInitialState(inclinedParams);
    let state = initial;
    let coMovingTime: number | null = null;

    for (let i = 0; i < 150; i++) {
      const res = stepBlockConveyor(state, inclinedParams, 0.01);
      state = res.nextState;
      if (res.events.length > 0) {
        coMovingTime = res.events[0]!.time;
      }
    }

    expect(coMovingTime).not.toBeNull();
    expect(Math.abs(coMovingTime! - exactCoMovingT)).toBeLessThan(1e-6);
    expect(state.coMovingLocked).toBe(false); // mu < tan(theta)，共速后继续加速下滑

    // 共速后加速度 a2 = -g*(sin(theta) - mu*cos(theta))
    const a2 = -g * (Math.sin(theta) - 0.25 * Math.cos(theta));
    const expectedVAtEnd = -4.0 + a2 * (1.5 - exactCoMovingT);
    expect(state.vBlock).toBeCloseTo(expectedVAtEnd, 4);

    const inv = checkInvariants(state, initial, inclinedParams);
    expect(inv[0]?.passed).toBe(true);
  });

  it('conserves momentum (< 1e-8) and mechanical+heat energy (< 1e-4) in smooth-ground plank model', () => {
    const plankParams: BlockConveyorParams = {
      ...baseParams,
      systemMode: 'plank',
      massBlock: 2.0,
      massPlank: 4.0,
      muBlockCarrier: 0.2,
      muGround: 0,
      blockInitialV: 6.0,
      plankInitialV: 0,
      externalForcePlank: 0
    };

    const initial = createInitialState(plankParams);
    let state = initial;
    for (let i = 0; i < 300; i++) {
      state = stepBlockConveyor(state, plankParams, 0.01).nextState;
    }

    // 解析共速 v_eq = (2*6)/(2+4) = 2.0 m/s
    // 解析相对划痕产生的热 Q = 0.5*(2*4/6)*6^2 = 24 J
    expect(state.coMovingLocked).toBe(true);
    expect(state.vBlock).toBeCloseTo(2.0, 6);
    expect(state.vCarrier).toBeCloseTo(2.0, 6);
    expect(state.frictionHeat).toBeCloseTo(24.0, 4);

    const reports = checkInvariants(state, initial, plankParams);
    for (const r of reports) {
      expect(r.passed).toBe(true);
    }
  });

  it('handles mu=0, v_belt=0, v0=v_belt, and dt=0 without NaN or Infinity', () => {
    const cases: BlockConveyorParams[] = [
      { ...baseParams, muBlockCarrier: 0 },
      { ...baseParams, beltVelocity: 0, blockInitialV: 0 },
      { ...baseParams, blockInitialV: 4.0, beltVelocity: 4.0 },
      { ...baseParams, systemMode: 'plank', muBlockCarrier: 0, muGround: 0 }
    ];

    for (const p of cases) {
      const s0 = createInitialState(p);
      const s1 = stepBlockConveyor(s0, p, 0).nextState;
      const s2 = stepBlockConveyor(s1, p, 0.02).nextState;
      const obs = computeObservables(s2, p);
      for (const val of Object.values(obs)) {
        expect(Number.isFinite(val)).toBe(true);
      }
    }
  });
});

describe('H22 M05 independent Coulomb phase and boundary tests',()=>{
  const p:BlockConveyorParams={...baseParams,systemMode:'plank',muBlockCarrier:.8,muGround:.5,blockInitialV:1,plankInitialV:1};
  it('stops a jointly moving plank without spurious reverse motion or heat after stopping',()=>{
    const s0=createInitialState(p),r=stepBlockConveyor(s0,p,1),s=r.nextState;
    const stop=1/(.5*9.8),x=.5*stop;
    expect(s.vBlock).toBe(0);expect(s.vCarrier).toBe(0);
    expect(s.xBlock).toBeCloseTo(x,9);expect(s.xCarrier).toBeCloseTo(x,9);
    expect(s.groundHeat).toBeCloseTo(3,9);expect(s.relativeScratch).toBeCloseTo(0,12);
    expect(r.events).toHaveLength(1);expect(Math.abs(r.events[0]!.time-stop)).toBeLessThan(1e-7);
    expect(s.plankStopped).toBe(true);
  });
  it('does not declare an impossible initial static contact under a strong pull',()=>{
    const q={...p,muGround:0,muBlockCarrier:.1,blockInitialV:0,plankInitialV:0,externalForcePlank:30},s0=createInitialState(q);
    expect(s0.coMovingLocked).toBe(false);
    const s=stepBlockConveyor(s0,q,.2).nextState;
    expect(s.coMovingLocked).toBe(false);
    expect(s.vBlock).toBeCloseTo(.98*.2,10);expect(s.vCarrier).toBeCloseTo((30-1.96)/4*.2,10);
    expect(s.relativeScratch).toBeCloseTo(.5*((30-1.96)/4-.98)*.2**2,10);
  });
  it('lets ground static friction hold a stationary plank against the moving block',()=>{
    const q={...p,muBlockCarrier:.2,blockInitialV:2,plankInitialV:0};
    const s=stepBlockConveyor(createInitialState(q),q,2).nextState;
    expect(s.vBlock).toBe(0);expect(s.vCarrier).toBe(0);expect(s.plankStopped).toBe(true);
    expect(s.xCarrier).toBe(0);expect(s.xBlock).toBeCloseTo(4/(2*1.96),9);
    expect(s.frictionHeat).toBeCloseTo(4,9);expect(s.groundHeat).toBe(0);
  });
  it('resolves static failure due to ground deceleration, not external force sign',()=>{
    const q={...p,muBlockCarrier:.1,blockInitialV:2,plankInitialV:2};
    const s0=createInitialState(q),s=stepBlockConveyor(s0,q,.1).nextState;
    expect(s0.coMovingLocked).toBe(false);expect(s.coMovingLocked).toBe(false);
    expect(s.vBlock).toBeCloseTo(2-.98*.1,10);expect(s.vCarrier).toBeCloseTo(2+(1.96-29.4)/4*.1,10);
    expect(s.frictionHeat).toBeGreaterThan(0);
  });
  it('halts at the optional physical edge and does not integrate unsupported contact',()=>{
    const q={...baseParams,systemMode:'conveyor' as const,beltVelocity:0,blockInitialV:4,muBlockCarrier:0,carrierLengthM:2};
    const r=stepBlockConveyor(createInitialState(q),q,2);
    expect(r.halt).toBe(true);expect(r.nextState.xBlock).toBeCloseTo(1,9);
    expect(r.advancedTime).toBeCloseTo(.25,9);expect(r.events).toHaveLength(1);
    const a=stepBlockConveyor(r.nextState,q,1);expect(a.nextState).toBe(r.nextState);expect(a.advancedTime).toBe(0);expect(a.events).toHaveLength(0);
  });
  it('checks absolute work-energy residual in joules rather than a dimensionless tolerance',()=>{
    const s0=createInitialState(p),s=stepBlockConveyor(s0,p,1).nextState;
    const reports=checkInvariants(s,s0,p);
    expect(reports.some(r=>r.unit==='J'&&r.tolerance===1e-7&&r.passed)).toBe(true);
    expect(reports[0]!.measuredError).toBeLessThan(1e-7);
  });
});

it('detects a finite edge even when a coarse step would return inside the interval',()=>{
  const p={...baseParams,beltVelocity:0,blockInitialV:4,muBlockCarrier:0, inclineDeg:30,carrierLengthM:2};
  // Without contact loss the quadratic would later return to the origin.
  const a=9.8*.5,T=(4-Math.sqrt(16-2*a))/a;
  const r=stepBlockConveyor(createInitialState(p),p,8/a);
  expect(r.halt).toBe(true);expect(r.nextState.xBlock).toBeCloseTo(1,10);expect(r.nextState.t).toBeCloseTo(T,10);
});
it('uses the moving plank edge rather than ground coordinates',()=>{
  const p={...baseParams,systemMode:'plank' as const,muBlockCarrier:0,blockInitialV:3,plankInitialV:2,carrierLengthM:2};
  const r=stepBlockConveyor(createInitialState(p),p,4);
  expect(r.halt).toBe(true);expect(r.nextState.t).toBeCloseTo(1,10);
  expect(r.nextState.xBlock).toBeCloseTo(3,10);expect(r.nextState.xCarrier).toBeCloseTo(2,10);
});
it('conserves absolute energy and agrees across coarse/fine partition for diverse Coulomb phases',()=>{
  for(const systemMode of ['conveyor','plank'] as const)
  for(const muBlockCarrier of [0,.1,.8])
  for(const muGround of [0,.25,.5])
  for(const externalForcePlank of [-20,0,30])
  for(const blockInitialV of [-2,0,3])
  for(const plankInitialV of [-1,0,3]){
    const p={...baseParams,systemMode,muBlockCarrier,muGround,externalForcePlank,blockInitialV,plankInitialV,inclineDeg:37,beltVelocity:-1};
    const init=createInitialState(p),coarse=stepBlockConveyor(init,p,2).nextState;
    let fine=init;for(let i=0;i<200;i++)fine=stepBlockConveyor(fine,p,.01).nextState;
    expect(checkInvariants(coarse,init,p)[0]!.measuredError,JSON.stringify({p,coarse})).toBeLessThan(1e-7);
    expect(checkInvariants(fine,init,p)[0]!.measuredError,JSON.stringify({p,fine})).toBeLessThan(1e-7);
    for(const k of ['xBlock','xCarrier','vBlock','vCarrier','relativeScratch','frictionHeat','groundHeat','carrierWork'] as const)
      expect(Math.abs(coarse[k]-fine[k]),JSON.stringify({p,k,coarse:coarse[k],fine:fine[k]})).toBeLessThan(1e-7);
    expect(fine.coMovingLocked).toBe(coarse.coMovingLocked);expect(fine.plankStopped).toBe(coarse.plankStopped);
  }
});

import { mechBlockConveyorPlugin } from './plugin.js';
describe('H23 M05 force and reference contracts',()=>{
  const model=mechBlockConveyorPlugin;
  it('displays actual static friction during common acceleration, not a zero force',()=>{
    const p={...baseParams,systemMode:'plank' as const,externalForcePlank:6,muBlockCarrier:.8,muGround:0};
    const s=stepBlockConveyor(createInitialState(p),p,.5).nextState;
    const f=model.getForceVectors!(s,p).find(x=>x.id==='friction');
    expect(s.coMovingLocked).toBe(true);expect(f?.force.x).toBeCloseTo(2,12);
  });
  it('edits initial plank velocity rather than the unused belt parameter',()=>{
    const p={...baseParams,systemMode:'plank' as const,plankInitialV:2,beltVelocity:4};
    const s=createInitialState(p),h=model.getControlHandles!(s,p)[0]!;
    const changed=h.onDrag(h.position);
    expect(changed.plankInitialV).toBe(2);expect(changed.beltVelocity).toBeUndefined();
    expect(model.getControlHandles!(stepBlockConveyor(s,p,.1).nextState,p)).toHaveLength(0);
  });
  it('supplies actual carrier and block frame velocities',()=>{
    const p={...baseParams,inclineDeg:37},s=stepBlockConveyor(createInitialState(p),p,.2).nextState;
    for(const [id,v] of [['carrier',s.vCarrier],['block',s.vBlock]] as const){
      const frame=model.referenceFrames!.find(x=>x.id===id);
      expect(frame?.getVelocity?.(s,p)).toEqual({x:v*Math.cos(degToRad(37)),y:v*Math.sin(degToRad(37))});
    }
  });
  it('exports the moved block and actual finite support rather than a fixed initial picture',()=>{
    const p={...baseParams,beltVelocity:0,blockInitialV:4,muBlockCarrier:0,carrierLengthM:2};
    const s=stepBlockConveyor(createInitialState(p),p,2).nextState,ir=model.exportDiagramIR!(s,p);
    const block=ir.primitives.find(x=>x.kind==='block');
    expect(block?.kind).toBe('block');
    if(block?.kind!=='block')throw Error('no block');
    expect(block.cx).toBeCloseTo(1,9);
    expect(ir.primitives.some(x=>x.kind==='line'&&x.x1===-1&&x.x2===1&&x.y1===0&&x.y2===0)).toBe(true);
    expect(ir.primitives.some(x=>x.kind==='text'&&x.text.includes('边界'))).toBe(true);
  });
});

import { contactSupport, contactInitialView, contactBoundsFit, fitContactViewport, relativeVelocityStrips, sampledSlipDistance } from './diagram.js';
describe('H24 long-run contact viewport',()=>{
  it('keeps a bounded visible interval around the actual block on ideal infinite support',()=>{
    const initial=createInitialState(baseParams);
    const s=stepBlockConveyor(initial,baseParams,30).nextState;
    expect(s.xBlock).toBeGreaterThan(100);
    const support=contactSupport(s,baseParams);
    expect(support.finite).toBe(false);
    expect(support.right-support.left).toBeCloseTo(6,10);
    expect((support.left+support.right)/2).toBeCloseTo(s.xBlock,10);
    const size={width:1280,height:720};
    expect(contactInitialView(s,baseParams,size).scale).toBeGreaterThan(.75*contactInitialView(initial,baseParams,size).scale);
  });
  it('does not move the ends of a finite conveyor to follow the block',()=>{
    const p={...baseParams,carrierLengthM:2};
    const s=stepBlockConveyor(createInitialState(p),p,10).nextState;
    expect(s.terminal).toBeTruthy();
    const support=contactSupport(s,p);
    expect(support).toMatchObject({finite:true,left:-1,right:1,center:0});
  });
  it('distinguishes the critical applied force on a frictionless-ground plank',()=>{
    const p={...baseParams,systemMode:'plank' as const,muBlockCarrier:.2,muGround:0};
    const critical=(p.massBlock+p.massPlank)*p.muBlockCarrier*CLASSROOM_GRAVITY;
    for(const delta of [-1e-7,1e-7]){
      const q={...p,externalForcePlank:critical+delta};
      const s=stepBlockConveyor(createInitialState(q),q,.2).nextState;
      expect(s.coMovingLocked).toBe(delta<0);
    }
  });
});

it('fits the long-run world position without changing the physical state',()=>{
  const s=stepBlockConveyor(createInitialState(baseParams),baseParams,30).nextState;
  const v={width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0};
  const safe={left:30,right:960,top:30,bottom:550};
  expect(contactBoundsFit(s,baseParams,v,safe)).toBe(false);
  const next=fitContactViewport(s,baseParams,v,safe)!;
  expect(contactBoundsFit(s,baseParams,next,safe)).toBe(true);
  expect(s.t).toBeCloseTo(30,10);
});
it('integrates both sides of a velocity crossing and never invents missing samples',()=>{
  const strips=relativeVelocityStrips([0,2,3,4,5],[2,-2,null,2,2],[0,0,0,0,0]);
  expect(strips).toHaveLength(3);
  expect(sampledSlipDistance(strips)).toBeCloseTo(4,12);
  expect(sampledSlipDistance(relativeVelocityStrips([0,1],[2,2],[1,1]))).toBeCloseTo(1,12);
});

// The native diagram still exports every vector; the workbench may suppress
// only the block-friction arrow already drawn by its Auto-FBD overlay.
it('keeps velocity and ground-friction arrows when Auto-FBD owns block friction',()=>{
  const p:BlockConveyorParams={...baseParams,systemMode:'plank',muGround:.2,muBlockCarrier:.25,blockInitialV:4,plankInitialV:1};
  const s=stepBlockConveyor(createInitialState(p),p,.05).nextState;
  const full=contactDiagram(s,p).items;
  const reduced=contactDiagram(s,p,true).items;
  const labels=(items:typeof full)=>items.flatMap(i=>i.primitive.kind==='arrow'?[i.primitive.label??'']:[]);
  expect(labels(full).some(x=>x.startsWith('f₁='))).toBe(true);
  expect(labels(full).some(x=>x.startsWith('f地='))).toBe(true);
  expect(labels(full).some(x=>x.startsWith('v₁='))).toBe(true);
  expect(labels(reduced)).toEqual(labels(full).filter(x=>!x.startsWith('f₁=')));
});

// A playback correction is not a fresh layout: do not snap the entire scene back to center.
it('pans only the necessary distance over continuous contact motion',()=>{
  const p={...baseParams,beltVelocity:4,blockInitialV:0,carrierLengthM:0};
  const safe={left:30,right:960,top:30,bottom:550};
  let state=createInitialState(p),v=fitContactViewport(state,p,{width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0},safe)!;
  const scale=v.scale;
  for(let i=0;i<300;i++){
    state=stepBlockConveyor(state,p,.01).nextState;
    if(!contactBoundsFit(state,p,v,safe)){
      const next=fitContactViewport(state,p,v,safe,true)!;
      expect(Math.hypot(next.offsetX-v.offsetX,next.offsetY-v.offsetY)).toBeLessThan(12);
      expect(next.scale).toBe(scale);v=next;
    }
  }
  expect(state.t).toBeCloseTo(3,9);
});

// Preserve actual dimensions and clear the unused normal-direction margins at the ends of a sloped support.
it('keeps an inclined point-mass block legible at compact classroom size',()=>{
  const p={...baseParams,systemMode:'conveyor' as const,inclineDeg:37,beltVelocity:-4,blockInitialV:0,carrierLengthM:0};
  const s=stepBlockConveyor(createInitialState(p),p,1.15).nextState;
  const safe={left:30,right:960,top:90,bottom:610};
  const fit=fitContactViewport(s,p,{width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0},safe)!;
  const ppm=.24*Math.min(fit.width,fit.height)*fit.scale;
  expect(.55*ppm).toBeGreaterThan(40);
  expect(contactBoundsFit(s,p,fit,safe)).toBe(true);
  const block=contactDiagram(s,p).items.find(i=>i.primitive.kind==='block')?.primitive;
  expect(block?.kind).toBe('block');if(block?.kind!=='block')throw Error('missing block');
  expect(block.width).toBe(.55);expect(block.height).toBe(.42);
});

it('retains signed actual contact force and phase in the live numeric readout',()=>{
  const model=mechBlockConveyorPlugin;
  const cases=[
    {params:baseParams,time:0,phase:'滑动摩擦',force:4.9},
    {params:baseParams,time:3,phase:'静摩擦',force:0},
    {params:{...baseParams,inclineDeg:37,beltVelocity:-4},time:0,phase:'滑动摩擦',force:-.25*2*CLASSROOM_GRAVITY*Math.cos(degToRad(37))},
    {params:{...baseParams,systemMode:'plank' as const,externalForcePlank:6,muBlockCarrier:.8,muGround:0},time:.5,phase:'静摩擦',force:2}
  ];
  for(const {params,time,phase,force} of cases){
    const state=stepBlockConveyor(createInitialState(params),params,time).nextState;
    const row=model.formatFormulas!(state,params).find(x=>x.id==='m05-force');
    expect(state.frictionOnBlockN).toBeCloseTo(force,9);
    expect(row?.substitutedLatex).toContain('f_1='+state.frictionOnBlockN.toFixed(3));
    expect(row?.substitutedLatex).toContain(phase);
    expect(row?.substitutedLatex).toContain('a_1=');
    expect(row?.substitutedLatex).toContain('a_2=');
  }
});
