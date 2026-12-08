import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emWireframeRotationPlugin } from './plugin.js';
import { wireframePresets } from './presets.js';
import { createInitialState, stepWireframeRotation, type WireframeParams } from './engine.js';

function params(overrides:Partial<WireframeParams>={}):WireframeParams{
  return resolvePluginParams(emWireframeRotationPlugin.paramSchema,{...wireframePresets[0]!.params,...overrides}) as WireframeParams;
}
function handle(p:WireframeParams,id:string,state=createInitialState(p)){
  return emWireframeRotationPlugin.getControlHandles!(state,p).find(item=>item.id===id);
}

describe('E05 direct physical geometry and object-local values',()=>{
  it('places the size grip on the real loop boundary for circle, square and base-down triangle',()=>{
    for(const shape of ['circle','square','triangle'] as const){
      const p=params({loopShape:shape,loopSizeL:.9}),s=createInitialState(p),h=handle(p,'loop-size',s)!;
      expect(h.requiredLayer).toBe('conductor');
      if(shape==='circle')expect(h.position).toEqual({x:.45,y:s.centerY});
      if(shape==='square')expect(h.position).toEqual({x:.45,y:s.centerY+.45});
      if(shape==='triangle')expect(h.position).toEqual({x:.45,y:s.centerY-.45});
      const next=h.onDrag(shape==='circle'?{x:.55,y:s.centerY}:{x:.55,y:s.centerY+(shape==='triangle'?-.55:.55)});
      expect(next.loopSizeL).toBe(1.1);
    }
  });

  it('maps H from the painted field boundary, including the gradient zone half-height',()=>{
    const dual=params({fieldProfile:'dual-opposite',zoneHeightH:1}),ds=createInitialState(dual);
    const dh=handle(dual,'field-zone-height',ds)!;
    expect(dh.requiredLayer).toBe('fields');
    expect(dh.position).toEqual({x:-1.5,y:-1});
    expect(dh.hitSegment).toEqual({from:{x:-1.5,y:-1},to:{x:1.5,y:-1}});
    expect(dh.onDrag({x:0,y:-1.36}).zoneHeightH).toBe(1.4);

    const gradient=params({fieldProfile:'linear-gradient',zoneHeightH:1}),gs=createInitialState(gradient);
    const gh=handle(gradient,'field-zone-height',gs)!;
    expect(gh.position).toEqual({x:-1.5,y:-2});
    expect(gh.onDrag({x:0,y:-2.76}).zoneHeightH).toBe(1.4);
    expect(gh.onDrag({x:0,y:NaN})).toEqual({});

    const single=params({fieldProfile:'single-zone',zoneHeightH:1}),ss=createInitialState(single);
    expect(handle(single,'field-zone-height',ss)?.position).toEqual({x:-1.5,y:-1});
    const offField={...ds,centerY:-5};
    expect(handle(dual,'field-zone-height',offField)).toBeUndefined();
  });

  it('sizes a rotating rod from its actual end and rejects all handles once the history starts',()=>{
    const p=params({mode:'rotating-rod',loopSizeL:1}),s=createInitialState(p);
    const h=handle(p,'loop-size',s)!;
    expect(h.position).toEqual({x:1,y:0});
    expect(h.onDrag({x:.6,y:.8}).loopSizeL).toBe(1);
    const moving=stepWireframeRotation(s,p,.1).nextState;
    expect(emWireframeRotationPlugin.getControlHandles!(moving,p)).toEqual([]);
  });

  it('binds scalar groups to painted inputs and keeps unpainted zero-field controls in the inspector',()=>{
    const fall=params({magneticB:1.5,mode:'wireframe-gravity-fall'});
    const fg=emWireframeRotationPlugin.getDirectScalarGroups!(fall);
    expect(fg.map(g=>g.id)).toEqual(['field-B','falling-loop-inputs']);
    expect(fg.find(g=>g.id==='field-B')?.position).toEqual({x:-1.5+1.5/7,y:-1/6});
    expect(fg.find(g=>g.id==='falling-loop-inputs')?.keys).toEqual(['massM','resistanceR']);
    expect(fg.every(g=>g.requiredLayer==='fields'||g.requiredLayer==='conductor')).toBe(true);

    const zero=params({magneticB:0});
    expect(emWireframeRotationPlugin.getDirectScalarGroups!(zero).some(g=>g.id==='field-B')).toBe(false);

    const disk=params({mode:'faraday-disk',loopSizeL:1,magneticB:2});
    const rg=emWireframeRotationPlugin.getDirectScalarGroups!(disk);
    expect(rg.map(g=>g.id)).toEqual(['field-B','rotation-rate','load-resistance']);
    expect(rg.find(g=>g.id==='rotation-rate')?.position).toEqual({x:0,y:0});
    expect(rg.find(g=>g.id==='load-resistance')?.position).toEqual({x:1.92,y:0});
    expect(rg.find(g=>g.id==='load-resistance')?.keys).toEqual(['resistanceR']);
  });
});
