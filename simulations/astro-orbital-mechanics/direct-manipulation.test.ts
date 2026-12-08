import { resolvePluginParams, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { astroOrbitalMechanicsPlugin } from './plugin.js';
import { astroOrbitalPresets } from './presets.js';
import { buildAstroScaleContext, checkInvariants, computeObservables, createInitialState, stepAstroOrbital, type AstroOrbitalParams, type AstroOrbitalState } from './engine.js';

const plugin=astroOrbitalMechanicsPlugin as SimulationPluginV2<AstroOrbitalParams,AstroOrbitalState>;
const preset=(id:string)=>resolvePluginParams(plugin.paramSchema,astroOrbitalPresets.find(p=>p.id===id)!.params);

describe('M10 initialized-orbit direct manipulation',()=>{
  it('changes only the initialized tangential speed vector and refuses hidden, nonfinite, or historical handles',()=>{
    const p=preset('solar-escape-velocity'),s=createInitialState(p),h=plugin.getControlHandles!(s,p).find(q=>q.id==='periapsis-speed')!;
    const origin={x:s.xNorm,y:s.yNorm},speed=Math.hypot(s.vxNorm,s.vyNorm);
    expect(h.requiredLayer).toBe('orbit');
    expect(h.origin).toEqual(origin);
    expect(h.position).toEqual({x:origin.x+.35*s.vxNorm,y:origin.y+.35*s.vyNorm});
    expect(h.hitSegment).toEqual({from:origin,to:h.position});
    const tangent={x:s.vxNorm/speed,y:s.vyNorm/speed};
    const target=1.31,drag={x:origin.x+tangent.x*.35*target+100*tangent.y,y:origin.y+tangent.y*.35*target-100*tangent.x};
    expect(h.onDrag(drag)).toEqual({v0Ratio:target});
    expect(h.onDrag({x:Infinity,y:0})).toEqual({});
    expect(h.onDrag({x:0,y:NaN})).toEqual({});

    const changed={...p,...h.onDrag({x:origin.x+tangent.x*.35*target,y:origin.y+tangent.y*.35*target})};
    const next=createInitialState(changed),obs=computeObservables(next,changed);
    expect(next.xNorm).toBeCloseTo(origin.x,12);
    expect(next.yNorm).toBeCloseTo(origin.y,12);
    expect(obs.energyNorm).toBeCloseTo(.5*target*target-1,10);
    expect(checkInvariants(next,next,changed).every(q=>q.passed)).toBe(true);
    expect(plugin.getControlHandles!(stepAstroOrbital(s,p,.01).nextState,p)).toEqual([]);
  });

  it('drags the real Hohmann target-orbit boundary in radius space, only during the initial transfer state',()=>{
    const p=preset('hohmann-geo-transfer'),s=createInitialState(p),h=plugin.getControlHandles!(s,p).find(q=>q.id==='target-r2')!;
    expect(s.hohmannPhase).toBe('transfer');
    expect(h.requiredLayer).toBe('orbit');
    expect(h.handleKind).toBe('radius');
    expect(h.origin).toEqual({x:0,y:0});
    expect(h.position).toEqual({x:-p.r2OverR1,y:0});
    expect(h.hitSegment).toEqual({from:{x:-p.r2OverR1,y:-.06},to:{x:-p.r2OverR1,y:.06}});
    expect(h.onDrag({x:-2.8,y:0})).toEqual({r2OverR1:2.8});
    expect(h.onDrag({x:-.5,y:0})).toEqual({r2OverR1:1.2});
    expect(h.onDrag({x:-5,y:0})).toEqual({r2OverR1:3.5});
    expect(h.onDrag({x:NaN,y:0})).toEqual({});
    expect(plugin.getControlHandles!({...s,hohmannPhase:'parking'},p)).toEqual([]);

    const changed={...p,...h.onDrag({x:-2.8,y:0})},next=createInitialState(changed);
    expect(next.hohmannPhase).toBe('transfer');
    expect(next.events[0]?.id).toBe('hohmann-burn-1');
    expect(next.semiMajorAxisNorm0).toBeCloseTo((1+changed.r2OverR1)/2,7);
    expect(checkInvariants(next,next,changed).every(q=>q.passed)).toBe(true);
    expect(plugin.getControlHandles!(stepAstroOrbital(s,p,.01).nextState,p)).toEqual([]);
  });

  it('classifies per-mode physical scalar inputs at the actual visible primary and excludes playback and geometry duplicates',()=>{
    const k=preset('kepler-ellipse-second-law'),h=preset('hohmann-geo-transfer'),b=preset('binary-lagrange-roche');
    expect(plugin.getDirectScalarGroups!(k)).toEqual([{
      id:'kepler-orbit-scale',label:'轨道尺度 / 中心天体',keys:['scaleRegime','r1Ratio'],
      position:{x:0,y:0},requiredLayer:'orbit'
    }]);
    expect(plugin.getDirectScalarGroups!(h)).toEqual([{
      id:'hohmann-orbit-scale',label:'轨道尺度 / 中心天体',keys:['scaleRegime','r1Ratio'],
      position:{x:0,y:0},requiredLayer:'orbit'
    }]);
    expect(plugin.getDirectScalarGroups!(b)).toEqual([{
      id:'binary-system-inputs',label:'双星初始参数',keys:['massRatioQ','scaleRegime','r1Ratio'],
      position:{x:-b.massRatioQ,y:0},requiredLayer:'orbit'
    }]);
    for(const g of [...plugin.getDirectScalarGroups!(k),...plugin.getDirectScalarGroups!(h),...plugin.getDirectScalarGroups!(b)]){
      expect(g.keys).not.toContain('simSpeed');
      expect(g.keys).not.toContain('v0Ratio');
      expect(g.keys).not.toContain('r2OverR1');
    }

    const scaled={...k,r1Ratio:1.5},s=createInitialState(k),ss=createInitialState(scaled);
    expect(buildAstroScaleContext(scaled).r1SI/buildAstroScaleContext(k).r1SI).toBeCloseTo(1.5,12);
    expect(ss.xNorm).toBeCloseTo(s.xNorm,12);
    expect(ss.yNorm).toBeCloseTo(s.yNorm,12);
  });
});
