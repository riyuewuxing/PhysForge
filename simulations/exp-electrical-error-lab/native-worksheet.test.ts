import {describe,it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {expElectricalErrorLabPlugin as plugin} from './plugin.js';
import {electricalErrorPresets} from './presets.js';
import {createInitialState} from './engine.js';
import {electricalDiagram,electricalItems} from './geometry.js';
describe('X02 native vector worksheet and compact ink',()=>{
 for(const preset of electricalErrorPresets)it(preset.id,()=>{
  const p=resolvePluginParams(plugin.paramSchema,preset.params),s=createInitialState(p),d=electricalDiagram(s,p);
  const original=electricalItems(s,p).map(i=>i.primitive);
  expect(d.primitives.slice(0,original.length).map(q=>{if(q.kind!=='text')return q;const {svgFontSize,...rest}=q;expect(svgFontSize).toBeGreaterThanOrEqual(14);return rest;})).toEqual(original);
  expect([d.width,d.height]).toEqual([960,920]);
  expect(d.primitives.slice(-2)).toMatchObject([{kind:'text',text:d.title,svgFontSize:25},{kind:'text',svgFontSize:17}]);
  const compact=electricalItems(s,p,390);
  // Compact instrument's local magnification is translated vertically;
  // the actual main/sleeve graduations and all physical circuit/plot
  // coordinates are not moved.
  const physical=(i:ReturnType<typeof electricalItems>[number])=>{
    const q=i.primitive;if(q.kind==='text')return false;
    if(p.mode==='caliper-micrometer'&&q.kind==='line'&&q.y1>=-.5&&q.y1<=.3&&q.y2>=-.5&&q.y2<=.3)return false;
    return true;
  };
  expect(compact.filter(physical)).toEqual(electricalItems(s,p,1920).filter(physical));
 });
 it('retains explicit compact instrument scope and true numeric readout',()=>{
  const p=resolvePluginParams(plugin.paramSchema,electricalErrorPresets[3]!.params),s=createInitialState(p),items=electricalItems(s,p,390);
  const texts=items.flatMap(i=>i.primitive.kind==='text'?[i.primitive.text]:[]);
  expect(texts).toContain('测微器 · 固定尺0.5 mm · 可动尺50格（局部展开）');
  expect(texts.some(t=>t.includes('23.46 mm'))).toBe(true);expect(texts.some(t=>t.includes('5.73 mm'))).toBe(true);
 });
});
