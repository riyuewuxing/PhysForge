import {describe,it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {em3dMagneticFieldsPlugin as plugin,magneticProjectionScene} from './plugin.js';
import {magnetic3dPresets} from './presets.js';
import {createInitialState,stepMagnetic3d} from './engine.js';

describe('E10 stock native worksheet preserves exact sampled physics',()=>{
 for(const spec of magnetic3dPresets)it(spec.id,()=>{
   const p=resolvePluginParams(plugin.paramSchema,spec.params);
   const initial=createInitialState(p),s=stepMagnetic3d(initial,p,.55).nextState;
   const marks=magneticProjectionScene(s,p,new Set(['conductors','fieldLines3d','handednessTriad']));
   const ir=plugin.exportDiagramIR!(s,p);
   expect([ir.width,ir.height]).toEqual([960,680]);
   expect(ir.primitives.slice(0,marks.length)).toEqual(marks.map(({primitive:q,tone})=>{
     if(q.kind==='polyline'&&tone==='field')return {...q,dashed:true};
     if(q.kind==='polyline'&&tone==='trail')return {kind:'trajectory',points:q.points,strokeWidth:3};
     if(q.kind==='polyline'&&tone==='wire')return {kind:'trajectory',points:q.points,strokeWidth:2.5};
     if(q.kind==='text')return {...q,svgFontSize:18};
     return q;
   }));
   const texts=ir.primitives.filter(q=>q.kind==='text');
   expect(texts.every(q=>(q.svgFontSize??0)>=18)).toBe(true);
   expect(texts.some(q=>q.text.includes('t='+s.t.toFixed(5)))).toBe(true);
   expect(texts.some(q=>q.text.includes('-x 出纸面'))).toBe(true);
   expect(ir.primitives.some(q=>q.kind==='circle'&&q.fill&&q.cx===s.position.z&&q.cy===s.position.y)).toBe(true);
   if(p.geometryType==='uniform-helix'){
     expect(texts.some(q=>q.text.includes('I='))).toBe(false);
     expect(texts.some(q=>q.text.includes('Bz='+p.uniformBz))).toBe(true);
     if(p.uniformBz===0)expect(ir.primitives.filter(q=>q.kind==='polyline'&&q.dashed)).toHaveLength(0);
   }
 });
 it('custom paired-wire export remains unchanged',()=>{
   const p={...resolvePluginParams(plugin.paramSchema,magnetic3dPresets[0]!.params),geometryType:'parallel-wires' as const};
   const s=createInitialState(p);
   expect(plugin.exportDiagramIR!(s,p).height).toBe(540);
 });
});
