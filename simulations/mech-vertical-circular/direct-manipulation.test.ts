import { describe, expect, it } from 'vitest';
import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import { visibleControlHandles } from '@physforge/sim-sdk';
import { createInitialState, stepVerticalCircular, type VerticalCircularParams } from './engine.js';
import { mechVerticalCircularPlugin } from './plugin.js';

const base:VerticalCircularParams={trackMode:'outer-dome',mass:1,radius:1.6,vLaunch:.01,startAngleDeg:.5};

describe('M06 direct track geometry controls',()=>{
  it('directly changes the actual track radius in each discrete track mode',()=>{
    for(const trackMode of ['outer-dome','inner-loop','light-rod'] as const){
      const p={...base,trackMode},s=createInitialState(p),handles=mechVerticalCircularPlugin.getControlHandles!(s,p);
      const radius=handles.find(h=>h.id==='radius-handle');
      expect(radius).toBeDefined();
      if(!radius)throw new Error('missing radius handle for '+trackMode);
      expect(radius.requiredLayer).toBe('track');
      expect(visibleControlHandles([radius],new Set(['track']))).toEqual([radius]);
      expect(visibleControlHandles([radius],new Set<string>())).toHaveLength(0);
      expect(radius.position).toEqual({x:p.radius,y:0});
      expect(radius.onDrag({x:.8,y:0})).toEqual({radius:.8});
      expect(radius.onDrag({x:2,y:0})).toEqual({radius:2});
      expect(radius.onDrag({x:2.5,y:0})).toEqual({radius:2.5});
      expect(radius.onDrag({x:Number.NaN,y:0})).toEqual({});
      expect(radius.onDrag({x:Number.POSITIVE_INFINITY,y:0})).toEqual({});
      expect(radius.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({});
    }
  });

  it('maps the physical outer-dome mass point to its bounded initial angle and preserves the radial-force law',()=>{
    const p={...base,trackMode:'outer-dome' as const},s=createInitialState(p);
    const handle=mechVerticalCircularPlugin.getControlHandles!(s,p).find(h=>h.id==='start-angle');
    expect(handle).toBeDefined();
    if(!handle)throw new Error('missing outer-dome start-angle handle');
    expect(handle.requiredLayer).toBeUndefined();
    expect(visibleControlHandles([handle],new Set())).toEqual([handle]);
    const theta=10*Math.PI/180;
    const target={x:p.radius*Math.sin(theta),y:p.radius*Math.cos(theta)};
    const patch=handle.onDrag(target);
    expect(patch).toEqual({startAngleDeg:10});
    expect(handle.onDrag({x:0,y:0})).toEqual({});
    expect(handle.onDrag({x:-p.radius*Math.sin(10*Math.PI/180),y:p.radius*Math.cos(10*Math.PI/180)})).toEqual({startAngleDeg:0});
    expect(handle.onDrag({x:Number.MAX_VALUE,y:Number.MAX_VALUE})).toEqual({});
    const upper=30*Math.PI/180;
    expect(handle.onDrag({x:p.radius*Math.sin(upper),y:p.radius*Math.cos(upper)})).toEqual({startAngleDeg:30});
    expect(handle.onDrag({x:Number.NaN,y:1})).toEqual({});
    const changed={...p,...patch},next=createInitialState(changed);
    expect(next.x).toBeCloseTo(p.radius*Math.sin(theta),12);
    expect(next.y).toBeCloseTo(p.radius*Math.cos(theta),12);
    expect(next.normalForceN).toBeCloseTo(p.mass*(CLASSROOM_GRAVITY*Math.cos(theta)-p.vLaunch*p.vLaunch/p.radius),12);
    expect(next.derailed).toBe(false);
    expect(mechVerticalCircularPlugin.getControlHandles!(stepVerticalCircular(s,p,.01).nextState,p)).toHaveLength(0);
  });
});
