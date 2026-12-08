import { describe, expect, it } from 'vitest';
import { resolvePluginParams, visibleControlHandles } from '@physforge/sim-sdk';
import { emBoundedMagneticFieldPlugin as plugin } from './plugin.js';
import { createInitialState, fieldSignedDistance } from './engine.js';

describe('B1 direct independent inputs',()=>{
  const p=resolvePluginParams(plugin.paramSchema,{mode:'rectangular',family:'single',fieldScale:1.2,initialSpeed:2,launchAngleDeg:20});
  it('maps the actual right edge to width, never radial distance or a result',()=>{
    const h=plugin.getControlHandles!(createInitialState(p),p).find(h=>h.id==='field-scale')!;
    expect(h.hitSegment).toEqual({from:{x:1.2,y:-.96},to:{x:1.2,y:.96}});
    expect(h.onDrag({x:1.7,y:1.8})).toEqual({fieldScale:1.7});
    expect(h.onDrag({x:-4,y:2.0})).toEqual({fieldScale:.5});
    expect(h.onDrag({x:Infinity,y:1})).toEqual({fieldScale:1.2});
    expect(fieldSignedDistance({x:1.7,y:1.3,z:0},'rectangular',1.7)).toBeCloseTo(0,9);
    expect(visibleControlHandles([h],new Set())).toEqual([]);
  });
  it('exposes true initial vector only when it corresponds to this family and layer',()=>{
    const s=createInitialState(p),h=plugin.getControlHandles!(s,p).find(h=>h.id==='launch-velocity')!;
    expect(h.onDrag(h.position)).toEqual({initialSpeed:2,launchAngleDeg:20});
    expect(h.onDrag(h.origin!)).toEqual({initialSpeed:0,launchAngleDeg:20});
    expect(visibleControlHandles([h],new Set(['fieldRegion']))).toEqual([]);
    expect(plugin.getControlHandles!({...s,t:1/240},p)).toEqual([]);
    const scaling=resolvePluginParams(plugin.paramSchema,{...p,family:'scaling'});
    expect(plugin.getControlHandles!(createInitialState(scaling),scaling).some(h=>h.id==='launch-velocity')).toBe(false);
    expect(plugin.getDirectScalarGroups!(scaling).find(g=>g.id==='beam-settings')!.keys).toContain('initialSpeed');
  });
  it('keeps circle radius and signed field parameters independent',()=>{
    const c=resolvePluginParams(plugin.paramSchema,{...p,mode:'circular',family:'focusing'});
    const h=plugin.getControlHandles!(createInitialState(c),c).find(h=>h.id==='field-scale')!;
    expect(h.onDrag({x:.9,y:1.2})).toEqual({fieldScale:1.5});
    expect(plugin.getDirectScalarGroups!(c).find(g=>g.id==='beam-settings')!.keys).not.toContain('launchAngleDeg');
  });
});
