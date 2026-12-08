import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { b5ChartOrdinateScale,builderCustomOdeLabPlugin as model } from './plugin.js';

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
