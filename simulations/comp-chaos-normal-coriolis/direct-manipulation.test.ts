import { resolvePluginParams, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { compChaosNormalCoriolisPlugin } from './plugin.js';
import { chaosNormalCoriolisPresets } from './presets.js';
import { createInitialState, normalQuantities, type ChaosNormalCoriolisParams, type ChaosNormalCoriolisState } from './engine.js';
import { pendulumBobs } from './geometry.js';

function params(idx:number, overrides:Partial<ChaosNormalCoriolisParams>={}):ChaosNormalCoriolisParams{
  return resolvePluginParams(compChaosNormalCoriolisPlugin.paramSchema,{...chaosNormalCoriolisPresets[idx]!.params,...overrides});
}
const plugin=compChaosNormalCoriolisPlugin as SimulationPluginV2<ChaosNormalCoriolisParams,ChaosNormalCoriolisState>;

describe('C02 direct manipulation contract',()=>{
  it('drags each double-pendulum rod independently in length and absolute angle',()=>{
    const p=params(0,{mode:'double-pendulum',l1M:1,l2M:1,theta1Deg:135,theta2Deg:135});
    const state=createInitialState(p),handles=plugin.getControlHandles?.(state,p)??[];
    expect(handles.map(h=>h.id)).toEqual(['double-pendulum-bob1','double-pendulum-bob2']);
    expect(handles[0]?.hitSegment).toEqual({from:{x:0,y:0},to:pendulumBobs(state.dpState,p)[0]});
    const a=45.6*Math.PI/180,len1=1.44;
    const first=handles[0]!.onDrag({x:len1*Math.sin(a),y:-len1*Math.cos(a)});
    expect(first.l1M).toBe(1.4);
    expect(Number(first.theta1Deg)).toBeCloseTo(45.6,8);
    expect(Object.keys(first).sort()).toEqual(['l1M','theta1Deg']);

    const [b1]=pendulumBobs(state.dpState,p),b=60*Math.PI/180,len2=1.34;
    const second=handles[1]!.onDrag({x:b1.x+len2*Math.sin(b),y:b1.y-len2*Math.cos(b)});
    expect(second.l2M).toBe(1.3);
    expect(Number(second.theta2Deg)).toBeCloseTo(60,8);
    expect(Object.keys(second).sort()).toEqual(['l2M','theta2Deg']);
  });

  it('keeps rod length fixed for an angle-only drag and preserves values for invalid inverses',()=>{
    const p=params(0,{mode:'double-pendulum',l1M:1.2,l2M:1.1,theta1Deg:135,theta2Deg:120});
    const state=createInitialState(p),handles=plugin.getControlHandles?.(state,p)??[];
    const angle=42.3*Math.PI/180;
    const sameRadius=handles[0]!.onDrag({x:p.l1M*Math.sin(angle),y:-p.l1M*Math.cos(angle)});
    expect(sameRadius.l1M).toBe(p.l1M);
    expect(Number(sameRadius.theta1Deg)).toBeCloseTo(42.3,8);
    expect(handles[0]!.onDrag({x:Number.NaN,y:0})).toEqual({theta1Deg:p.theta1Deg,l1M:p.l1M});
    expect(handles[0]!.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({theta1Deg:p.theta1Deg,l1M:p.l1M});
    expect(handles[1]!.onDrag({x:Number.POSITIVE_INFINITY,y:0})).toEqual({theta2Deg:p.theta2Deg,l2M:p.l2M});
    expect(handles.every(h=>h.requiredLayer==='main')).toBe(true);
  });

  it('preserves only-reset initial condition editing for the double-pendulum handles',()=>{
    const p=params(0,{mode:'double-pendulum'});
    const state=createInitialState(p);
    expect(plugin.getControlHandles?.(state,p)).toHaveLength(2);
    const running={...state,t:.01};
    expect(plugin.getControlHandles?.(running,p)).toEqual([]);
  });

  it('declares the appropriate local mass and discrete/scalar groups by mode',()=>{
    const dp=params(0,{mode:'double-pendulum'});
    const nm=params(1,{mode:'normal-modes',normalExcite:'antisymmetric',m1Kg:2,springKw:20,springKc:10});
    const cor=params(2,{mode:'coriolis-disk',diskOmegaRadps:-1.4,puckSpeedMps:1.2});
    expect(plugin.getDirectScalarGroups?.(dp)[0]?.keys).toEqual(['m1Kg','m2Kg']);
    expect(plugin.getDirectScalarGroups?.(nm)[0]?.keys).toEqual(['normalExcite','m1Kg','springKw','springKc']);
    expect(plugin.getDirectScalarGroups?.(cor)[0]?.keys).toEqual(['diskOmegaRadps','puckSpeedMps']);
    for(const group of [...plugin.getDirectScalarGroups?.(dp)??[],...plugin.getDirectScalarGroups?.(nm)??[],...plugin.getDirectScalarGroups?.(cor)??[]]){
      expect(group.requiredLayer).toBe('main');
      expect(Number.isFinite(group.position.x)&&Number.isFinite(group.position.y)).toBe(true);
    }

    const state=createInitialState(nm),q=normalQuantities(state,nm);
    expect(state.nmVerlet.positions).toEqual([.6,-.6]);
    expect(q.w1).toBeCloseTo(Math.sqrt(20/2),10);
    expect(q.w2).toBeCloseTo(Math.sqrt((20+2*10)/2),10);

    const corState=createInitialState(cor);
    expect(corState.labVel).toEqual({x:1.2,y:0});
    expect(corState.rotDirectState.slice(2)).toEqual([1.2,0]);
  });
});
