import {describe,expect,it} from 'vitest';
import { CLASSROOM_GRAVITY, degToRad } from '@physforge/physics-core';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {mechProjectileCouplingPlugin} from './plugin.js';
import {projectileCouplingPresets} from './presets.js';
import {projectileVelocityScale} from './diagram.js';
import {createInitialState,stepProjectileCoupling} from './engine.js';


describe('M04 safe classroom direct-manipulation candidate',()=>{
  const plugin=mechProjectileCouplingPlugin;
  const preset=(index:number)=>resolvePluginParams(plugin.paramSchema,projectileCouplingPresets[index]!.params);

  it('limits direct controls to the horizontal incline and horizontal trough cases and locks after evolution',()=>{
    for(const index of [0,1]){
      const p=preset(index),s=createInitialState(p);
      const handles=plugin.getControlHandles!(s,p);
      const ids=handles.map(h=>h.id);
      expect(ids).toContain('launch-vec');
      expect(handles.find(h=>h.id==='launch-vec')?.requiredLayer).toBe('construction');
      expect(handles.find(h=>h.id==='incline-angle')?.requiredLayer).toBe(index===0?'surface':undefined);
      expect(handles.find(h=>h.id==='trough-radius')?.requiredLayer).toBe(index===1?'surface':undefined);
      const groups=plugin.getDirectScalarGroups?.(p)??[];
      expect(groups.map(g=>g.keys)).toEqual(index===0?[['mass','dragCoeff']]:[['mass']]);
      const active=new Set((plugin.getParamFields?.(p)??plugin.paramSchema).map(f=>f.key));
      expect(groups.every(g=>g.requiredLayer==='surface'&&g.keys.every(k=>active.has(k)))).toBe(true);
      expect(groups.flatMap(g=>g.keys)).not.toContain('inclineDeg');
      expect(groups.flatMap(g=>g.keys)).not.toContain('troughRadius');
      const advanced=stepProjectileCoupling(s,p,.1).nextState;
      expect(advanced.t).toBeGreaterThan(0);
      expect(plugin.getControlHandles!(advanced,p)).toEqual([]);
    }
    for(const index of [2,3]){
      const p=preset(index),s=createInitialState(p);
      expect(plugin.getControlHandles!(s,p).map(h=>h.id)).toEqual(['launch-vec']);
      expect(plugin.getDirectScalarGroups?.(p)??[]).toEqual([]);
    }
  });

  it('maps the displayed horizontal initial-velocity arrow only to v0 on the declared 0.5 m/s lattice',()=>{
    for(const index of [0,1]){
      const p=preset(index),s=createInitialState(p);
      const h=plugin.getControlHandles!(s,p).find(v=>v.id==='launch-vec')!;
      const scale=projectileVelocityScale(s,p),targetSpeed=index===0?9.5:6.5;
      expect(h.position.x).toBeCloseTo(p.v0*scale,12);
      expect(h.position.y).toBe(0);
      const patch=h.onDrag({x:targetSpeed*scale,y:100});
      expect(patch.v0).toBe(targetSpeed);
      expect(patch).not.toHaveProperty('launchAngleDeg');
      expect(h.onDrag({x:Number.NaN,y:0}).v0).toBe(p.v0);
    }
  });

  it('uses the drawn incline segment for the angular inverse and the actual right rim for trough radius',()=>{
    const pIncline=preset(0),sIncline=createInitialState(pIncline);
    const angle=plugin.getControlHandles!(sIncline,pIncline).find(h=>h.id==='incline-angle')!;
    const expectedX=2*pIncline.v0*pIncline.v0*Math.tan(degToRad(pIncline.inclineDeg))/CLASSROOM_GRAVITY;
    expect(angle.position.x).toBeCloseTo(expectedX,12);
    expect(angle.position.y).toBeCloseTo(-expectedX*Math.tan(degToRad(pIncline.inclineDeg)),12);
    expect(angle.hitSegment).toEqual({from:{x:0,y:0},to:angle.position});
    expect(angle.onDrag({x:1,y:-Math.tan(degToRad(42.4))})).toEqual({inclineDeg:42});
    expect(angle.onDrag({x:1,y:0})).toEqual({inclineDeg:15});
    expect(angle.onDrag({x:1,y:-100})).toEqual({inclineDeg:60});
    expect(angle.onDrag({x:Number.NaN,y:0})).toEqual({inclineDeg:pIncline.inclineDeg});

    const pTrough=preset(1),sTrough=createInitialState(pTrough);
    const radius=plugin.getControlHandles!(sTrough,pTrough).find(h=>h.id==='trough-radius')!;
    expect(radius.position).toEqual({x:2*pTrough.troughRadius,y:0});
    expect(radius.origin).toEqual({x:pTrough.troughRadius,y:0});
    expect(radius.onDrag({x:4,y:0})).toEqual({troughRadius:2});
    expect(radius.onDrag({x:4,y:3})).toEqual({troughRadius:2});
    expect(radius.onDrag({x:100,y:0})).toEqual({troughRadius:5});
    expect(radius.onDrag({x:0,y:Number.NaN})).toEqual({troughRadius:pTrough.troughRadius});
  });
});
