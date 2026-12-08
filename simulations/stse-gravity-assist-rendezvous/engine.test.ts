import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { stseGravityAssistRendezvousPlugin, orbitEntityGlyphs } from './plugin.js';
import { gravityAssistPresets } from './presets.js';
import {
  createInitialState,
  stepGravityAssistRendezvous,
  type GravityAssistRendezvousParams
} from './engine.js';

function getPreset(idx: number): GravityAssistRendezvousParams {
  return resolvePluginParams(stseGravityAssistRendezvousPlugin.paramSchema, gravityAssistPresets[idx]!.params);
}

describe('stse-gravity-assist-rendezvous invariants (S04)', () => {
  it('represents every numeric default, preset, and endpoint exactly on its range lattice', () => {
    for (const field of stseGravityAssistRendezvousPlugin.paramSchema) {
      if (field.kind !== 'number' || field.min === undefined || field.max === undefined || field.step === undefined) continue;
      const {min,max,step}=field;
      const lattice=(n:number)=>{
        expect(n).toBeGreaterThanOrEqual(min);
        expect(n).toBeLessThanOrEqual(max);
        const index=(n-min)/step;
        expect(index).toBeCloseTo(Math.round(index),9);
      };
      lattice(field.defaultValue);
      lattice(max);
      for (const [i] of gravityAssistPresets.entries()) {
        const value=getPreset(i)[field.key as keyof GravityAssistRendezvousParams];
        if (typeof value === 'number') lattice(value);
      }
    }
    const p=getPreset(0);
    const [handle]=stseGravityAssistRendezvousPlugin.getControlHandles!(createInitialState(p),p);
    expect(handle?.onDrag({x:0,y:-0.37})).toEqual({impactParam:0.37,flybySide:'trailing'});
    expect(handle?.onDrag({x:0,y:1.4})).toEqual({impactParam:1.2,flybySide:'leading'});
  });

  it('declares independent direct scalar groups with correct teaching-mode and reference-frame anchors',()=>{
    const plugin=stseGravityAssistRendezvousPlugin,p=getPreset(0),s=createInitialState(p);
    const viewport={width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0,observationFrameId:'planet-frame' as const};
    const groups=plugin.getDirectScalarGroups?.(p,viewport)??[];
    expect(groups).toHaveLength(1);
    expect(groups[0]!.keys).toEqual(['muPlanet','planetOrbitRadius']);
    expect(groups[0]!.requiredLayer).toBe('orbit');
    expect(groups[0]!.position).toEqual({x:p.planetOrbitRadius,y:0});
    const heliocentric={...viewport,observationFrameId:'heliocentric' as const};
    expect(plugin.getDirectScalarGroups?.(p,heliocentric)?.[0]!.position).toEqual(groups[0]!.position);
    expect(groups[0]!.keys).not.toContain('impactParam');
    const active=new Set((plugin.getParamFields?.(p)??plugin.paramSchema).map(f=>f.key));
    expect(groups[0]!.keys.every(k=>active.has(k))).toBe(true);
    const h=plugin.getControlHandles!(s,p,viewport).find(x=>x.id==='impact-parameter');
    expect(h?.position).toEqual({x:p.planetOrbitRadius-3.2,y:-p.impactParam});
    expect(h!.position.x-s.planetPos.x).toBeCloseTo(-3.2,12);
    expect(h!.position.y-s.planetPos.y).toBeCloseTo(-p.impactParam,12);
    expect(h?.requiredLayer).toBe('orbit');
    const worldPoint={x:h!.position.x,y:.7};
    expect(h!.onDrag(worldPoint)).toMatchObject({impactParam:.7,flybySide:'leading'});
    const advanced=stepGravityAssistRendezvous(s,p,.1).nextState;
    expect(plugin.getControlHandles!(advanced,p,viewport)).toEqual([]);
    const rp=getPreset(2),rpGroups=plugin.getDirectScalarGroups?.(rp,viewport)??[];
    expect(rpGroups.map(x=>x.keys)).toEqual([['rendezvousBurn']]);
    const activeRendezvous=new Set((plugin.getParamFields?.(rp)??plugin.paramSchema).map(f=>f.key));
    expect(rpGroups.flatMap(x=>x.keys).every(k=>activeRendezvous.has(k))).toBe(true);
    expect(rpGroups.flatMap(x=>x.keys)).not.toContain('deltaVFraction');
    expect(rpGroups[0]!.position.x).toBeCloseTo(Math.cos(.08),12);
    expect(rpGroups[0]!.position.y).toBeCloseTo(Math.sin(.08),12);
  });
  it('maps the displayed orbital velocity endpoint to tangential Δv for both signs without adding radial velocity',()=>{
    const plugin=stseGravityAssistRendezvousPlugin,base=getPreset(2);
    for(const burn of ['prograde-boost','retro-lower-catchup'] as const){
      const p={...base,rendezvousBurn:burn},s=createInitialState(p);
      const h=plugin.getControlHandles!(s,p).find(x=>x.id==='rendezvous-initial-tangential-speed')!;
      expect(h.requiredLayer).toBe('orbit');
      expect(h.handleKind).toBe('vector');
      expect(h.position.x).toBeCloseTo(s.pos.x+.42*s.vel.x,12);
      expect(h.position.y).toBeCloseTo(s.pos.y+.42*s.vel.y,12);
      const sign=burn==='prograde-boost'?1:-1;
      const target={x:s.pos.x+1.7,y:s.pos.y+.42*(1+sign*.10)};
      expect(h.onDrag(target).deltaVFraction).toBe(.1);
      expect(h.onDrag({x:Number.NaN,y:target.y})).toEqual({deltaVFraction:p.deltaVFraction});
      expect(h.onDrag({x:Number.POSITIVE_INFINITY,y:target.y})).toEqual({deltaVFraction:p.deltaVFraction});
      expect(h.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({deltaVFraction:p.deltaVFraction});
      expect(plugin.getControlHandles!({...s,pos:{x:Number.NaN,y:s.pos.y}},p)).toEqual([]);
      const extremeState={...s,pos:{x:Number.MAX_VALUE,y:Number.MAX_VALUE}};
      const extremeHandle=plugin.getControlHandles!(extremeState,p).find(x=>x.id==='rendezvous-initial-tangential-speed')!;
      expect(Number.isFinite(extremeHandle.position.x)&&Number.isFinite(extremeHandle.position.y)).toBe(true);
      expect(extremeHandle.onDrag({x:-Number.MAX_VALUE,y:0})).toEqual({deltaVFraction:p.deltaVFraction});
      expect(h.onDrag({x:Number.NaN,y:target.y}).deltaVFraction).toBe(p.deltaVFraction);
      expect(h.onDrag({x:Number.POSITIVE_INFINITY,y:target.y}).deltaVFraction).toBe(p.deltaVFraction);
      expect(h.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE}).deltaVFraction).toBe(p.deltaVFraction);
      const advanced=stepGravityAssistRendezvous(s,p,.1).nextState;
      expect(plugin.getControlHandles!(advanced,p)).toEqual([]);
    }
  });
  it('conserves planet-frame encounter speed (< 1e-5) while speeding up trailing vs slowing down leading flybys', () => {
    const trailing = getPreset(0);
    let stT = createInitialState(trailing);
    for (let i = 0; i < 120; i++) {
      stT = stepGravityAssistRendezvous(stT, trailing, 0.1).nextState;
    }
    expect(stT.planetFrameSpeedRelErr).toBeLessThan(1e-5);
    expect(stT.helioEnergyCurrent - stT.helioEnergyInitial).toBeGreaterThan(0.05);

    const leading = getPreset(1);
    let stL = createInitialState(leading);
    for (let i = 0; i < 120; i++) {
      stL = stepGravityAssistRendezvous(stL, leading, 0.1).nextState;
    }
    expect(stL.planetFrameSpeedRelErr).toBeLessThan(1e-5);
    expect(stL.helioEnergyCurrent - stL.helioEnergyInitial).toBeLessThan(-0.05);
  });

  it('proves prograde boost lags further behind after one target period while retro drop catches up', () => {
    const prograde = getPreset(2);
    let stP = createInitialState(prograde);
    const totalTime = 2 * Math.PI;
    const steps = 200;
    for (let i = 0; i < steps; i++) {
      stP = stepGravityAssistRendezvous(stP, prograde, totalTime / steps).nextState;
    }
    expect(stP.chaserAngleRad).toBeLessThan(2 * Math.PI - 0.1);

    const retro: GravityAssistRendezvousParams = { ...prograde, rendezvousBurn: 'retro-lower-catchup' };
    let stR = createInitialState(retro);
    for (let i = 0; i < steps; i++) {
      stR = stepGravityAssistRendezvous(stR, retro, totalTime / steps).nextState;
    }
    expect(stR.chaserAngleRad).toBeGreaterThan(stP.chaserAngleRad);
  });

  it('handles dt=0 cleanly without NaN', () => {
    const p = getPreset(0);
    const st = createInitialState(p);
    expect(stepGravityAssistRendezvous(st, p, 0).nextState.t).toBe(0);
  });

  it('provides a signed impact-parameter aiming handle and planet-frame origin/velocity', () => {
    const params = getPreset(0);
    const state = createInitialState(params);
    const frames = stseGravityAssistRendezvousPlugin.referenceFrames ?? [];
    const planetFrame = frames.find((frame) => frame.id === 'planet-frame');
    const heliocentric = frames.find((frame) => frame.id === 'heliocentric');
    const handle = stseGravityAssistRendezvousPlugin.getControlHandles?.(state, params)
      .find((item) => item.id === 'impact-parameter');

    // Correct the old half-coordinate expectation: Canvas draws actual world coordinates.
    expect(planetFrame?.getOrigin(state, params)).toEqual(state.planetPos);
    expect(planetFrame?.getVelocity?.(state, params)).toEqual(state.planetVel);
    expect(heliocentric?.getOrigin(state, params)).toEqual({ x: 0, y: 0 });
    expect(handle).toBeDefined();
    expect(handle?.onDrag({ x: handle.position.x, y: 0.7 })['flybySide']).toBe('leading');
    expect(handle?.onDrag({ x: handle.position.x, y: -0.7 })['flybySide']).toBe('trailing');
    expect(handle?.onDrag({ x: Number.NaN, y: 0.7 })).toEqual({impactParam:params.impactParam,flybySide:params.flybySide});
    expect(handle?.onDrag({ x: handle!.position.x, y: Number.POSITIVE_INFINITY })).toEqual({impactParam:params.impactParam,flybySide:params.flybySide});
    expect(handle?.onDrag({ x: handle!.position.x, y: Number.MAX_VALUE })).toEqual({impactParam:1.2,flybySide:'leading'});
  });
});

describe('H53 F07 independent educational state/representation regressions',()=>{
  it('preserves the target initial phase in both coordinates and reported angle',()=>{
    const p=getPreset(2),a=createInitialState(p);
    const b=stepGravityAssistRendezvous(a,p,.1).nextState;
    expect(b.targetAngleRad-a.targetAngleRad).toBeCloseTo(.1,10);
    expect(b.planetPos.x).toBeCloseTo(Math.cos(b.targetAngleRad),10);
    expect(b.planetPos.y).toBeCloseTo(Math.sin(b.targetAngleRad),10);
    expect(b.planetVel.x).toBeCloseTo(-Math.sin(b.targetAngleRad),10);
    expect(b.planetVel.y).toBeCloseTo(Math.cos(b.targetAngleRad),10);
  });
  it('uses actual angular separation for the first target-period observation',()=>{
    const p=getPreset(2),a=createInitialState(p);
    let b=a;
    for(let i=0;i<200;i++)b=stepGravityAssistRendezvous(b,p,a.targetOrbitPeriod/200).nextState;
    expect(b.chaserPhaseLagAfterPeriod).not.toBeNull();
    expect(b.chaserPhaseLagAfterPeriod!).toBeCloseTo(b.targetAngleRad-b.chaserAngleRad,6);
  });
  it('does not present finite-radius encounter speed as an asymptotic velocity',()=>{
    const p=getPreset(0),a=createInitialState(p);
    const o=stseGravityAssistRendezvousPlugin.engine.computeObservables(a,p);
    expect(o.relativeSpeed).toBeCloseTo(Math.hypot(a.vel.x-a.planetVel.x,a.vel.y-a.planetVel.y),10);
    expect(o.relativeSpecificEnergy).toBeCloseTo(.5*o.relativeSpeed!**2-p.muPlanet/Math.hypot(a.pos.x-a.planetPos.x,a.pos.y-a.planetPos.y),10);
    const f=stseGravityAssistRendezvousPlugin.formatFormulas!(a,p);
    expect(f.some(x=>x.label.includes('局部二体'))).toBe(true);
    expect(f.some(x=>x.latex.includes('v}_{\\infty}'))).toBe(false);
  });
  it('keeps the two teaching modes separate and the planet marker in its actual world reference frame',()=>{
    const a=getPreset(0),b=getPreset(2);
    const fields=(p:GravityAssistRendezvousParams)=>(stseGravityAssistRendezvousPlugin.getParamFields?.(p)??stseGravityAssistRendezvousPlugin.paramSchema).map(f=>f.key);
    expect(fields(a)).not.toContain('rendezvousBurn');
    expect(fields(b)).not.toContain('impactParam');
    expect(fields(b)).not.toContain('muPlanet');
    const state=createInitialState(a);
    const frame=stseGravityAssistRendezvousPlugin.referenceFrames!.find(f=>f.id==='planet-frame')!;
    expect(frame.getOrigin(state,a)).toEqual(state.planetPos);
    expect(frame.getVelocity!(state,a)).toEqual(state.planetVel);
  });
});

describe('S04 measured presentation trail', () => {
  it('keeps approach and closest passage at both actual workbench step rates', () => {
    const p=getPreset(0);
    for(const dt of [1/120,1/240]){
      let s=createInitialState(p), minimum=Infinity, minimumT=0;
      while(s.t<10.68){
        s=stepGravityAssistRendezvous(s,p,dt).nextState;
        const r=Math.hypot(s.pos.x-s.planetPos.x,s.pos.y-s.planetPos.y);
        if(r<minimum){minimum=r;minimumT=s.t;}
      }
      expect(s.trail[0]!.t).toBe(0);
      expect(s.trail.length).toBeGreaterThan(200);
      expect(s.trail.length).toBeLessThanOrEqual(420);
      expect(s.trail.at(-1)!.t).toBeGreaterThan(10.62);
      expect(s.trail.some(v=>Math.abs(v.t-minimumT)<.052)).toBe(true);
      expect(s.trail.every((q,i,a)=>i===0||q.t-a[i-1]!.t>=.04-1e-10)).toBe(true);
      expect(s.planetFrameSpeedRelErr).toBeLessThan(1e-5);
    }
  });
  it('keeps the rendered/exported path endpoint at the actual current state', () => {
    const p=getPreset(2), a=createInitialState(p);
    const b=stepGravityAssistRendezvous(a,p,.015).nextState;
    expect(b.trail).toBe(a.trail);
    const trace=stseGravityAssistRendezvousPlugin.exportDiagramIR!(b,p).primitives.find(x=>x.kind==='trajectory');
    expect(trace&&trace.kind==='trajectory'&&trace.points.at(-1)).toEqual(b.pos);
  });
});

it('enlarges direct symbolic entity markers without changing Story/reference geometry',()=>{
 for(const size of [12,18,25])for(const mark of [1,1.5,3])for(const bodyWorldPx of [2,8,25]){
  const original=orbitEntityGlyphs(size,mark,bodyWorldPx,false),direct=orbitEntityGlyphs(size,mark,bodyWorldPx,true);
  expect(original).toEqual({body:Math.max(5,Math.min(size*.9,bodyWorldPx)),probe:Math.max(5,size*.39)});
  expect(direct.body).toBeGreaterThanOrEqual(original.body);expect(direct.probe).toBeGreaterThanOrEqual(original.probe);
 }
});
