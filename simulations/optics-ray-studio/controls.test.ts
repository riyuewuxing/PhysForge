import { describe, expect, it } from 'vitest';
import { pickControlHandle,visibleControlHandles,worldToScreen,distanceToControlSegment, type Viewport } from '@physforge/sim-sdk';
import { createInitialState, type OpticsParams } from './engine.js';
import { opticalControlHandles } from './controls.js';
const base:OpticsParams={sceneMode:'tir-interface',incidentAngleDeg:35,n1:1.5,n2:1,slabThickness:1,prismApexDeg:60,fiberHalfWidth:.3,wavelengthNm:600,slitSeparationMm:.5,screenDistanceM:1.5,animateSweep:false,objectDistanceM:1.5,focalLengthM:.65};
const layers=new Set(['medium','rays','normalLine']);
const vp:Viewport={width:1280,height:720,dpr:2,scale:1.2,offsetX:37,offsetY:-19};
const find=(p:OpticsParams,id:string)=>opticalControlHandles(createInitialState(p),p).find(h=>h.id===id)!;
describe('optics direct manipulation',()=>{
  it('inverts the actual incoming beam direction for all four ray modes and all slider endpoints',()=>{
    for(const sceneMode of ['tir-interface','parallel-slab','prism-dispersion','optical-fiber'] as const)
      for(const incidentAngleDeg of [0,1,22,35,60,85]){
        const p={...base,sceneMode,incidentAngleDeg};
        const h=find(p,'incident-angle');
        expect(h.position).toEqual(createInitialState(p).rays[0]!.from);
        expect(h.onDrag(h.position)).toEqual({incidentAngleDeg,animateSweep:false});
        expect(h.hitSegment).toBeDefined();
      }
  });
  it('picks the actual interior of the incident ray, not just the old incidence vertex, across zoom and DPR',()=>{
    const h=find(base,'incident-angle'),s=h.hitSegment!;
    const mid={x:(s.from.x+s.to.x)/2,y:(s.from.y+s.to.y)/2};
    for(const scale of [.4,1.2,3]){
      const v={...vp,scale};const q=worldToScreen(mid.x,mid.y,v);
      expect(pickControlHandle([h],v,q,layers,()=>14)?.id).toBe(h.id);
      expect(pickControlHandle([h],v,q,new Set(['medium']),()=>14)).toBeUndefined();
      expect(pickControlHandle([h],v,{x:q.x+1000,y:q.y},layers,()=>14)).toBeUndefined();
    }
    expect(visibleControlHandles([h],new Set(['medium']))).toEqual([]);
    expect(distanceToControlSegment({x:10,y:10},{x:0,y:0},{x:0,y:5})).toBeCloseTo(Math.sqrt(125));
  });
  it('uses inverse incidence direction to cross the critical boundary with the engine, not painted output',()=>{
    const h=find(base,'incident-angle'),rad=(a:number)=>a*Math.PI/180;
    for(const angle of [20,60]){
      const patch=h.onDrag({x:-1.3*Math.sin(rad(angle)),y:1.3*Math.cos(rad(angle))});
      expect(patch.incidentAngleDeg).toBe(angle);
      const s=createInitialState({...base,incidentAngleDeg:Number(patch.incidentAngleDeg)});
      expect(s.isTotalInternalReflection).toBe(angle===60);
      if(angle===60){expect(s.interfaceReflectance).toBe(1);expect(s.interfaceTransmittance).toBe(0);}
      else expect(Math.sin(rad(s.refractedAngleDeg!))).toBeCloseTo(1.5*Math.sin(rad(angle)),10);
    }
  });
  it('changes only the corresponding geometric input on the slab, prism, fiber and lens',()=>{
    expect(find({...base,sceneMode:'parallel-slab'},'slab-thickness').onDrag({x:1.65,y:-.73})).toEqual({slabThickness:1.5});
    expect(find({...base,sceneMode:'parallel-slab'},'slab-thickness').onDrag({x:1.65,y:-10})).toEqual({slabThickness:1.8});
    expect(find({...base,sceneMode:'prism-dispersion'},'prism-apex').onDrag({x:1.6*Math.tan(70*Math.PI/360),y:-.64})).toEqual({prismApexDeg:70});
    expect(find({...base,sceneMode:'optical-fiber'},'fiber-width').onDrag({x:1.65,y:.49})).toEqual({fiberHalfWidth:.5});
    const lens={...base,sceneMode:'thin-lens-imaging' as const};
    expect(find(lens,'object-distance').onDrag({x:-.65,y:.55})).toEqual({objectDistanceM:.65});
    expect(find(lens,'focal-length-left').onDrag({x:-.8,y:0})).toEqual({focalLengthM:.8});
    expect(find(lens,'focal-length-right').onDrag({x:.8,y:0})).toEqual({focalLengthM:.8});
    expect(createInitialState({...lens,objectDistanceM:.65}).imageAtInfinity).toBe(true);
    expect(createInitialState({...lens,focalLengthM:.8}).imageDistanceM).toBeCloseTo(1.5*.8/(1.5-.8),10);
  });
  it('keeps schematic slit controls numeric and gives point handles priority over overlapping segments',()=>{
    const p={...base,sceneMode:'double-slit' as const};
    expect(opticalControlHandles(createInitialState(p),p)).toEqual([]);
    const ray=find(base,'incident-angle'),s=ray.hitSegment!;
    const q={x:(s.from.x+s.to.x)/2,y:(s.from.y+s.to.y)/2};
    const point={...ray,id:'legacy-point',position:q,hitSegment:undefined,requiredLayer:undefined};
    expect(pickControlHandle([ray,point],vp,worldToScreen(q.x,q.y,vp),layers,()=>14)?.id).toBe('legacy-point');
  });
});
