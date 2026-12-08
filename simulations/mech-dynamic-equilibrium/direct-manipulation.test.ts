import { describe, expect, it } from 'vitest';
import { visibleControlHandles } from '@physforge/sim-sdk';
import { createInitialState, stepEquilibrium, type EquilibriumMode, type EquilibriumParams } from './engine.js';
import { mechDynamicEquilibriumPlugin } from './plugin.js';

const modes: readonly EquilibriumMode[] = [
  'dead-knot-rotate',
  'active-pulley-knot',
  'hemisphere-similar',
  'hemisphere-suspension',
  'hinged-rod',
  'fixed-rod'
];

const pointerAtAngle=(mode:EquilibriumMode,angleDeg:number)=>{
  const a=angleDeg*Math.PI/180;
  if(mode==='hemisphere-similar'||mode==='hemisphere-suspension')return {x:-Math.sin(a),y:Math.cos(a)};
  if(mode==='hinged-rod'||mode==='fixed-rod')return {x:-Math.cos(a),y:Math.sin(a)};
  return {x:Math.cos(a),y:Math.sin(a)};
};

describe('M02 direct equilibrium geometry control',()=>{
  it('inverts the actual force/normal/rod direction in every physical mode',()=>{
    for(const mode of modes){
      const p:EquilibriumParams={mode,mass:2,baseAngleDeg:37,sweepAngleDeg:35,autoSweep:true,radiusM:1,anchorHeightM:.6,rodLengthM:1.2,pullForceN:8};
      const state=createInitialState(p),handles=mechDynamicEquilibriumPlugin.getControlHandles!(state,p),handle=handles[0]!;
      expect(handles.every(h=>h.requiredLayer==='ropes')).toBe(true);
      expect(visibleControlHandles(handles,new Set(['ropes']))).toEqual(handles);
      expect(visibleControlHandles(handles,new Set())).toHaveLength(0);
      for(const h of handles){expect(h.onDrag({x:Number.NaN,y:0})).toEqual({});expect(h.onDrag({x:Number.POSITIVE_INFINITY,y:0})).toEqual({});}
      const change=handle.onDrag(pointerAtAngle(mode,50));
      expect(change.sweepAngleDeg,mode).toBe(50);
      expect(change.autoSweep,mode).toBe(false);
      expect(mechDynamicEquilibriumPlugin.getControlHandles!(stepEquilibrium(state,p,.01).nextState,p)).toHaveLength(0);
    }
  });

  it('moves only independent physical geometry inputs with their exact inverse maps',()=>{
    const model=mechDynamicEquilibriumPlugin;
    const dead:EquilibriumParams={mode:'dead-knot-rotate',mass:2,baseAngleDeg:37,sweepAngleDeg:35,autoSweep:true};
    const ds=createInitialState(dead),support=model.getControlHandles!(ds,dead).find(h=>h.id==='support-angle')!;
    const a=50*Math.PI/180;
    expect(support.onDrag({x:-1.48*Math.sin(a),y:1.48*Math.cos(a)})).toEqual({baseAngleDeg:50,autoSweep:false});

    for(const mode of ['hinged-rod','fixed-rod'] as const){
      const p:EquilibriumParams={mode,mass:2,baseAngleDeg:37,sweepAngleDeg:35,autoSweep:true,rodLengthM:1.2,pullForceN:8};
      const s=createInitialState(p),handles=model.getControlHandles!(s,p);
      const axis=handles.find(h=>h.id==='rod-axis-angle')!,length=handles.find(h=>h.id==='rod-length')!;
      expect(axis.onDrag({x:-1.2*Math.cos(a),y:-1.2*Math.sin(a)})).toEqual({baseAngleDeg:50,autoSweep:false});
      const old=37*Math.PI/180;
      expect(length.onDrag({x:-.6*1.4*Math.cos(old),y:-.6*1.4*Math.sin(old)})).toEqual({rodLengthM:1.4,autoSweep:false});
      expect(length.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({});
    }

    const sphere:EquilibriumParams={mode:'hemisphere-suspension',mass:2,baseAngleDeg:37,sweepAngleDeg:35,autoSweep:true,radiusM:1,anchorHeightM:.6};
    const ss=createInitialState(sphere),sphereHandles=model.getControlHandles!(ss,sphere);
    expect(sphereHandles.find(h=>h.id==='hemisphere-radius')!.onDrag({x:0,y:-1.3})).toEqual({radiusM:1.3,autoSweep:false});
    expect(sphereHandles.find(h=>h.id==='hemisphere-radius')!.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({});
    expect(sphereHandles.find(h=>h.id==='anchor-height')!.onDrag({x:0,y:2})).toEqual({anchorHeightM:1,autoSweep:false});
  });
});
