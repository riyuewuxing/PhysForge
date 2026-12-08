import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emAcFieldOscilloscopePlugin, mapEquivalentBobDrag } from './plugin.js';
import { acScopePresets } from './presets.js';
import { createInitialState, stepAcScope, type AcScopeParams } from './engine.js';

function getPreset(idx:number):AcScopeParams{
  return resolvePluginParams(emAcFieldOscilloscopePlugin.paramSchema,acScopePresets[idx]!.params);
}

describe('E03 physical direct manipulation contract',()=>{
  it('exposes only the actual mode inputs and keeps observed outputs out of parameter controls',()=>{
    const expected:Record<AcScopeParams['mode'],string[]>={
      'ac-square-wave':['mode','periodT','accelA0'],
      'ac-sine-wave':['mode','periodT','accelA0'],
      'oscilloscope-lissajous':['mode','uAccelV','uXMaxV','uYMaxV','periodT','freqRatioYOverX','phaseDeltaDeg'],
      'equivalent-gravity':['mode','eqFieldAccelX','eqFieldAccelY','pendulumLengthL','initialAngleDeg']
    };
    for(let i=0;i<4;i++){
      const p=getPreset(i);
      expect(emAcFieldOscilloscopePlugin.getParamFields!(p).map(f=>f.key)).toEqual(expected[p.mode]);
    }
  });

  it('anchors qE/m at its origin and the physical rod/bob to the true t=0 geometry',()=>{
    const p=getPreset(2),s=createInitialState(p);
    const handles=emAcFieldOscilloscopePlugin.getControlHandles!(s,p);
    const field=handles.find(h=>h.id==='eq-field')!,bob=handles.find(h=>h.id==='eq-bob')!;
    expect(field).toMatchObject({origin:{x:0,y:0},requiredLayer:'mainStage',handleKind:'vector'});
    expect(field.position.x).toBeCloseTo(p.eqFieldAccelX*.1,12);
    expect(field.position.y).toBeCloseTo(p.eqFieldAccelY*.1,12);
    expect(bob).toMatchObject({requiredLayer:'mainStage',handleKind:'point',hitSegment:{from:{x:0,y:0}}});
    expect(bob.position.x).toBeCloseTo(p.pendulumLengthL*Math.sin(p.initialAngleDeg*Math.PI/180),12);
    expect(bob.position.y).toBeCloseTo(-p.pendulumLengthL*Math.cos(p.initialAngleDeg*Math.PI/180),12);
    expect(bob.hitSegment?.to).toEqual(bob.position);
  });

  it('inverts bob dragging to the real rod length and angle with declared grid/bounds',()=>{
    const p=getPreset(2),state=createInitialState(p);
    const bob=emAcFieldOscilloscopePlugin.getControlHandles!(state,p).find(h=>h.id==='eq-bob')!;
    const angle=27*Math.PI/180,radius=1.26;
    const next=bob.onDrag({x:radius*Math.sin(angle),y:-radius*Math.cos(angle)});
    expect(next.pendulumLengthL).toBe(1.3);
    expect(next.initialAngleDeg).toBe(25);
    expect(mapEquivalentBobDrag({x:4,y:0},p)).toMatchObject({pendulumLengthL:2,initialAngleDeg:90});
    expect(mapEquivalentBobDrag({x:0,y:0},p)).toMatchObject({
      pendulumLengthL:p.pendulumLengthL,initialAngleDeg:p.initialAngleDeg
    });
    expect(mapEquivalentBobDrag({x:Number.NaN,y:1},p)).toMatchObject({
      pendulumLengthL:p.pendulumLengthL,initialAngleDeg:p.initialAngleDeg
    });
  });

  it('clamps the applied-field inverse map and preserves an invalid pointer component',()=>{
    const p=getPreset(2),s=createInitialState(p);
    const field=emAcFieldOscilloscopePlugin.getControlHandles!(s,p).find(h=>h.id==='eq-field')!;
    expect(field.onDrag({x:99,y:-99})).toEqual({eqFieldAccelX:15,eqFieldAccelY:-8});
    expect(field.onDrag({x:Number.NaN,y:99})).toEqual({eqFieldAccelX:p.eqFieldAccelX,eqFieldAccelY:12});
  });

  it('removes both energy/initial-condition handles as soon as time advances',()=>{
    const p=getPreset(2),s=createInitialState(p);
    expect(emAcFieldOscilloscopePlugin.getControlHandles!(s,p)).toHaveLength(2);
    const moving=stepAcScope(s,p,.02).nextState;
    expect(emAcFieldOscilloscopePlugin.getControlHandles!(moving,p)).toEqual([]);
    expect(emAcFieldOscilloscopePlugin.getControlHandles!(s,getPreset(0))).toEqual([]);
  });
});
