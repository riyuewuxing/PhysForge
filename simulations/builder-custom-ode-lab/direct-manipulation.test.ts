import { describe, expect, it } from 'vitest';
import { resolvePluginParams, createWorldMapper, type Viewport } from '@physforge/sim-sdk';
import { b5ChartBounds,b5ChartOrdinateScale,builderCustomOdeLabPlugin as model } from './plugin.js';

describe('B5 model-local editing of inputs rather than chart outputs',()=>{
 for(const template of ['harmonic-custom','custom-expr','lagrangian-pendulum','kepler-2d'] as const){
   it('accepts the correct chart inverse and independent local inputs: '+template,()=>{
     const p=resolvePluginParams(model.paramSchema,{template,initialPos:1.1,initialVel:1.6});
     const s=model.engine.createInitialState(p);
     const [h]=model.getControlHandles!(s,p);
     expect(h?.requiredLayer).toBe('axes');
     expect(h?.onDrag({x:0.25,y:1.4/b5ChartOrdinateScale(p)})).toEqual(template==='kepler-2d'?{initialPos:.4}:{initialPos:.3,initialVel:1.4});
     expect(h?.onDrag({x:Number.NaN,y:0})).toEqual({});
     expect(model.getControlHandles!({...s,t:.1},p)).toEqual([]);
     const [g]=model.getDirectScalarGroups!(p);
     expect(g?.requiredLayer).toBe('axes');
     expect(g?.keys).not.toContain('exprText');
     expect(g?.keys.includes('initialVel')).toBe(template==='kepler-2d');
   });
 }
});

it('puts the harmonic owner before the fitted chart edge without changing the measured ordinate or control',()=>{
  const p=resolvePluginParams(model.paramSchema,{template:'harmonic-custom'}),b=b5ChartBounds(p),v:Viewport={width:972,height:509,dpr:1,scale:.52,offsetX:0,offsetY:0};
  const a=model.getDirectScalarGroups!(p,v)[0]!,orig=model.getDirectScalarGroups!(p)[0]!;const lane=(a as typeof a & {ownerLane?:{x:number;y:number;editorWidth:number}}).ownerLane;
  expect(lane).toBeDefined();expect([a.position,a.id,a.keys]).toEqual([orig.position,orig.id,orig.keys]);expect(lane!.x+12+lane!.editorWidth).toBeLessThan(createWorldMapper(v).toX(b.minX));
  expect(model.getDirectScalarGroups!(p,{...v,offsetX:-400})[0]).not.toHaveProperty('ownerLane');
});
