import { resolvePluginParams, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import { mechConicalTurntablePlugin } from './plugin.js';
import { conicalTurntablePresets } from './presets.js';
import { checkInvariants, createInitialState, diskRadius, stepConicalTurntable, type ConicalTurntableParams, type ConicalTurntableState } from './engine.js';

const plugin=mechConicalTurntablePlugin as SimulationPluginV2<ConicalTurntableParams,ConicalTurntableState>;
const preset=(id:string)=>resolvePluginParams(plugin.paramSchema,conicalTurntablePresets.find(p=>p.id===id)!.params);

describe('M07 initialized-apparatus direct manipulation',()=>{
  it('edits actual disk radii only through visible radial construction and rebuilds a valid taut-rope initial state',()=>{
    const p=preset('turntable-friction-flip'),s=createInitialState(p);
    const handles=plugin.getControlHandles!(s,p),a=handles.find(h=>h.id==='radius-a')!,b=handles.find(h=>h.id==='radius-b')!;
    expect(a.requiredLayer).toBe('construction');
    expect(a.position).toEqual(s.a);
    expect(a.origin).toEqual({x:0,y:0});
    expect(a.hitSegment).toEqual({from:{x:0,y:0},to:s.a});
    expect(b.requiredLayer).toBe('construction');
    expect(b.position).toEqual(s.b);
    expect(a.onDrag({x:-.94,y:0})).toEqual({radiusA:.9});
    expect(a.onDrag({x:Infinity,y:0})).toEqual({});
    expect(b.onDrag({x:.8,y:0})).toEqual({radiusB:.8});

    const changed={...p,...a.onDrag({x:-.94,y:0}),...b.onDrag({x:.8,y:0})};
    const next=createInitialState(changed);
    expect(next.rA).toBeCloseTo(changed.radiusA,12);
    expect(next.rB).toBeCloseTo(changed.radiusB,12);
    expect(next.ropeLength).toBeCloseTo(changed.radiusA+changed.radiusB,12);
    expect(checkInvariants(next,next,changed).every(q=>q.passed)).toBe(true);
    expect(plugin.getControlHandles!(stepConicalTurntable(s,p,.01).nextState,p)).toEqual([]);
  });

  it('edits cone length from the actual pivot-to-bob rope, retaining the static/rotating physical branch',()=>{
    const p=preset('conical-pendulum-steady'),s=createInitialState(p),h=plugin.getControlHandles!(s,p).find(q=>q.id==='length')!;
    expect(h.requiredLayer).toBe('turntable');
    expect(h.origin).toEqual({x:0,y:1.1});
    expect(h.position).toEqual(s.a);
    expect(h.hitSegment).toEqual({from:h.origin,to:s.a});
    expect(h.onDrag({x:1.8,y:1.1})).toEqual({pendulumLength:1.8});
    expect(h.onDrag({x:NaN,y:1.1})).toEqual({});
    const changed={...p,...h.onDrag({x:1.8,y:1.1})},next=createInitialState(changed);
    expect(Math.hypot(next.a.x,next.a.y-1.1)).toBeCloseTo(changed.pendulumLength,12);
    expect(next.rotatingCone).toBe(changed.omega>Math.sqrt(CLASSROOM_GRAVITY/changed.pendulumLength));
    expect(checkInvariants(next,next,changed).every(q=>q.passed)).toBe(true);
    expect(plugin.getControlHandles!(stepConicalTurntable(s,p,.01).nextState,p)).toEqual([]);
  });

  it('classifies independent scalars by apparatus mode without duplicating geometry inputs',()=>{
    const disk=preset('turntable-balanced'),cone=preset('conical-pendulum-steady');
    expect(plugin.getDirectScalarGroups!(disk)).toEqual([{
      id:'turntable-operating-conditions',label:'圆盘初始条件',keys:['omega','massA','massB','mu'],
      position:{x:0,y:-.78*diskRadius(disk)},requiredLayer:'turntable'
    }]);
    expect(plugin.getDirectScalarGroups!(cone)).toEqual([{
      id:'conical-pendulum-operating-conditions',label:'摆的初始条件',keys:['omega','massA'],
      position:{x:0,y:1.1},requiredLayer:'turntable'
    }]);
    for(const group of [...plugin.getDirectScalarGroups!(disk),...plugin.getDirectScalarGroups!(cone)]){
      expect(group.keys).not.toContain('radiusA');
      expect(group.keys).not.toContain('radiusB');
      expect(group.keys).not.toContain('pendulumLength');
    }
  });
});
