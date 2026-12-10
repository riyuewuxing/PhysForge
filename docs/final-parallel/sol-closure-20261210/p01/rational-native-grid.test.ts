import {describe,expect,it} from 'vitest';
import {loadSimulationById} from '../../../../simulations/catalog.js';
import {resolvePluginParams,type LiveFormulaSpec} from '../../../../packages/sim-sdk/src/index.js';

// Intentionally enumerate only the 13 presently diagnosed stock mismatches.
// The three analytic E09 roots are a separate interface contract, never rounded.
const cases=[
  [
    "em-induction-double-rod",
    "double-rod-momentum-conservation",
    "resistorR",
    1.5,
    0.1
  ],
  [
    "em-induction-double-rod",
    "double-rod-constant-force",
    "resistorR",
    1.5,
    0.1
  ],
  [
    "em-induction-double-rod",
    "unequal-double-rod-momentum",
    "resistorR",
    1.5,
    0.1
  ],
  [
    "em-electrostatic-field",
    "equal-same-sign-charges",
    "v0y",
    -0.3,
    0.1
  ],
  [
    "em-electrostatic-field",
    "uniform-three-point-trisection",
    "testChargeRatio",
    0.3,
    0.1
  ],
  [
    "em-electrostatic-field",
    "uniform-reordered-potential",
    "testChargeRatio",
    0.3,
    0.1
  ],
  [
    "em-electrostatic-field",
    "uniform-equal-potential",
    "testChargeRatio",
    0.3,
    0.1
  ],
  [
    "em-wireframe-rotation",
    "rotating-rod-cutting",
    "resistanceR",
    0.5,
    0.1
  ],
  [
    "em-eddy-vortex-field",
    "outer-region-1overr-decay",
    "bField0",
    0.5,
    0.1
  ],
  [
    "em-eddy-vortex-field",
    "outer-region-1overr-decay",
    "particleInitRadius",
    1.25,
    0.05
  ],
  [
    "optics-wave-interference",
    "air-wedge-flat-fringes",
    "wavelengthNm",
    589,
    1
  ],
  [
    "optics-wave-interference",
    "air-wedge-concave-defect",
    "wavelengthNm",
    532,
    1
  ],
  [
    "optics-wave-interference",
    "newtons-rings-standard",
    "wavelengthNm",
    589,
    1
  ]
] as const;
async function model(id:string,stock:string){
 const plugin=await loadSimulationById(id);if(!plugin)throw new Error('Missing authorized model '+id);
 const option=plugin.presets.find(x=>x.id===stock);if(!option)throw new Error('Missing stock '+stock);
 return {plugin,params:resolvePluginParams(plugin.paramSchema,option.params)};
}
describe('P01 stock accuracy: model input, numeric metadata, and independent anchor replay',()=>{
 it.each(cases)('%s / %s retains exact %s = %s on the active control grid',async(id,stock,key,value,step)=>{
  const {plugin,params}=await model(id,stock);
  expect(params[key]).toBe(value);
  const field=(plugin.getParamFields?.(params)??plugin.paramSchema).find(x=>x.key===key);
  if(field?.kind!=='number')throw new Error('Expected active numeric field: '+key);
  expect(field.step).toBe(step);
  expect(value).toBeGreaterThan(field.min);expect(value).toBeLessThan(field.max);
  const slots=(value-field.min)/step;
  expect(slots).toBeCloseTo(Math.round(slots),9);
  const live=(plugin as typeof plugin&{liveFormulas?:readonly LiveFormulaSpec[]}).liveFormulas??[];
  const bindings=live.flatMap(x=>x.bindings.filter(b=>b.paramKey===key));
  if(['resistorR','resistanceR','testChargeRatio','wavelengthNm'].includes(key))expect(bindings.length).toBeGreaterThan(0);
  for(const b of bindings)expect(b.step).toBe(step);
 });
 it('returns exactly to the authored negative vertical velocity from the painted vector endpoint',async()=>{
  const {plugin,params}=await model('em-electrostatic-field','equal-same-sign-charges');
  const initial=plugin.engine.createInitialState(params);
  const h=plugin.getControlHandles!(initial,params).find(x=>x.id==='initial-velocity')!;
  expect(h.onDrag(h.position)).toEqual({v0x:2,v0y:-.3});
  expect(h.onDrag({x:h.position.x,y:h.position.y+.018})).toEqual({v0x:2,v0y:-.2});
 });
 it('uses the exact 0.05 m half-tenth trajectory radius inside the author-preserving readout',async()=>{
  const {plugin,params}=await model('em-eddy-vortex-field','outer-region-1overr-decay');
  const initial=plugin.engine.createInitialState(params);
  const h=plugin.getControlHandles!(initial,params).find(x=>x.id==='particle-initial-radius')!;
  expect(h.label).toBe('r₀=1.25 m');expect(h.onDrag(h.position)).toEqual({particleInitRadius:1.25});
  expect(h.onDrag({x:1.30,y:0})).toEqual({particleInitRadius:1.30});
  expect(h.onDrag({x:10,y:0})).toEqual({particleInitRadius:1.8});
  expect(h.onDrag({x:0,y:0})).toEqual({particleInitRadius:.3});
  expect(h.onDrag({x:NaN,y:0})).toEqual({});
 });
});
