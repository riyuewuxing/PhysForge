import {describe,expect,it} from 'vitest';
import {rutherfordPortrait,rutherfordPortraitLayout,RUTHERFORD_PORTRAIT_BODY,atomicGeometry} from './sceneGeometry.js';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {modernRutherfordBohrPlugin} from './plugin.js';
import {createInitialState} from './engine.js';
import {rutherfordBohrPresets} from './presets.js';
describe('N02 portrait ledger',()=>{
 it('reserves an ordered ledger and a separate apparatus lane even with a real bottom dock',()=>{
  for(const [w,h,bottom] of [[390,422,414],[390,518,510],[342,756,525]]){
   const obstacles=h===756?[{x:170,y:606,width:318,height:146}]:[];
   const v=rutherfordPortraitLayout(w!,h!,obstacles);
   expect(v.bottom).toBe(bottom);
   expect(v.safe.bottom-v.safe.top).toBeGreaterThan(80);
   expect(v.safe.bottom).toBeLessThan(v.captionY-18);
   expect(v.captionY).toBeLessThan(v.headingY);
   expect(v.rowY(5)).toBeLessThan(v.bottom-16);
  }
  expect(rutherfordPortrait(390,422)).toBe(true);
  expect(rutherfordPortrait(1280,720)).toBe(false);
  expect(RUTHERFORD_PORTRAIT_BODY.minX).toBeLessThan(-2.45);
 });
 it('keeps the thirteen actual source-ledger entries in order',()=>{
  const p=resolvePluginParams(modernRutherfordBohrPlugin.paramSchema,rutherfordBohrPresets[0]!.params);
  const rows=atomicGeometry(createInitialState(p),p).marks.flatMap(m=>m.primitive.kind==='text'&&m.primitive.x===1.60?[m.primitive.text]:[]);
  expect(rows).toHaveLength(13);
  expect(rows[0]).toBe('独立数值与解析核验');
  expect(rows[3]).toContain('解析 θ');
  expect(rows[4]).toContain('远区数值 θ');
  expect(rows[12]).toContain('不含核反冲');
 });
});
