import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {expMechanicsErrorLabPlugin as plugin} from './plugin.js';
import {createInitialState} from './engine.js';
import {graphItems} from './geometry.js';
import {mechanicsErrorPresets} from './presets.js';
const stock=mechanicsErrorPresets.find(p=>p.id==='af-under-compensated-f-intercept')!;
const p=resolvePluginParams(plugin.paramSchema,stock.params);
describe('X01 original under-compensated scene documents an unsampled intercept',()=>{
  it('distinguishes exact theory and fitted extrapolation without adding a measured point',()=>{
    for(const m of [0,.01,.04]){
      const params={...p,hangerMassKg:m},s=createInitialState(params);
      const original=graphItems(s,params).map(x=>x.primitive),ink=plugin.exportDiagramIR!(s,params).primitives;
      expect(ink.slice(0,-1)).toEqual(original);
      expect(ink.at(-1)).toMatchObject({kind:'mathLabel',text:'理论 F₀=0.060 N（未采点） · OLS 外推 F=0.0473 N'});
      expect(s.afCurve).toHaveLength(6);
      expect(s.afCurve.filter(x=>Math.abs(x.fAppN-s.analyticInterceptF)<1e-8)).toHaveLength(0);
    }
  });
  it('keeps the other stocks and differently calibrated trials on the exact original worksheet paths',()=>{
    for(const params of [...mechanicsErrorPresets.filter(x=>x.id!==stock.id).map(x=>resolvePluginParams(plugin.paramSchema,x.params)),
      {...p,frictionForceN:.07},{...p,readingNoiseMm:.2}]){
      const s=createInitialState(params);
      expect(plugin.exportDiagramIR!(s,params).primitives).toEqual(graphItems(s,params).map(x=>x.primitive));
    }
  });
});
