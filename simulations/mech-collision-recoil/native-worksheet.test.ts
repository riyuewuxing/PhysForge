import {describe,it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {mechCollisionRecoilPlugin as plugin} from './plugin.js';
import {collisionRecoilPresets} from './presets.js';
import {collisionDiagram} from './diagram.js';
import {createInitialState,stepCollisionRecoil,computeObservables} from './engine.js';

describe('M09 exact nine stock native worksheets',()=>{
 for(const spec of collisionRecoilPresets)it(spec.id,()=>{
  const p=resolvePluginParams(plugin.paramSchema,spec.params),initial=createInitialState(p);
  for(const t of [0,.3,1.2]){
   const s=t?stepCollisionRecoil(initial,p,t).nextState:initial,d=collisionDiagram(s,p),ir=plugin.exportDiagramIR!(s,p),o=computeObservables(s,p);
   expect([ir.width,ir.height]).toEqual([960,760]);
   const physical=d.items.filter(i=>i.layer!=='momentumTriangle').map(({primitive:q})=>q.kind==='text'?{...q,svgFontSize:18}:q);
   expect(ir.primitives.slice(0,physical.length)).toEqual(physical);
   const arrows=ir.primitives.slice(physical.length).filter(q=>q.kind==='arrow');
   const expected=[{x:o.px1!,y:o.py1!},{x:o.px2!,y:o.py2!},{x:o.px!,y:o.py!}].map(q=>({x:q.x*d.momentum.scale,y:q.y*d.momentum.scale})).filter(q=>Math.hypot(q.x,q.y)>1e-11);
   expect(arrows).toHaveLength(expected.length);
   const canvasArrows=d.items.filter(i=>i.layer==='momentumTriangle'&&i.primitive.kind==='arrow').map(i=>i.primitive);
   expect(canvasArrows).toHaveLength(expected.length);
   for(const [i,q] of canvasArrows.entries()){if(q.kind!=='arrow')throw Error('nonarrow');expect(q.x2-q.x1).toBeCloseTo(expected[i]!.x,12);expect(q.y2-q.y1).toBeCloseTo(expected[i]!.y,12);}
   if(expected.length>1&&Math.abs(o.px1!*o.py2!-o.py1!*o.px2!)<1e-10){
     expect(new Set(canvasArrows.map(q=>q.kind==='arrow'?q.y1.toFixed(8):'')).size).toBe(expected.length);
     expect(new Set(arrows.map(q=>q.y1.toFixed(8))).size).toBe(expected.length);
   }
   arrows.forEach((a,i)=>{expect(a.x2-a.x1).toBeCloseTo(expected[i]!.x,12);expect(a.y2-a.y1).toBeCloseTo(expected[i]!.y,12);});
   const texts=ir.primitives.filter(q=>q.kind==='text');
   expect(texts.every(q=>(q.svgFontSize??0)>=18)).toBe(true);
   expect(texts.some(q=>q.text.includes('t='+s.t.toFixed(5)))).toBe(true);
   if(p.mode==='boat-recoil')expect(texts.some(q=>q.text.includes('机械动能不守恒'))).toBe(true);
   if(p.mode==='bullet-block')expect(texts.some(q=>q.text.includes('Q=f d='))).toBe(true);
   if(Math.hypot(o.px!,o.py!)<1e-10)expect(texts.some(q=>q.text==='p总 = 0')).toBe(true);
  }
 });
 it('keeps custom worksheet output identical',()=>{
  const p={...resolvePluginParams(plugin.paramSchema,collisionRecoilPresets[0]!.params),mass1:2.13},s=createInitialState(p),d=collisionDiagram(s,p);
  expect(plugin.exportDiagramIR!(s,p)).toEqual({width:960,height:600,viewBox:d.bounds,title:'实际几何与动量矢量图',primitives:d.items.map(i=>i.primitive)});
 });
});
