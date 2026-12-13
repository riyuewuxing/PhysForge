import { describe, it, expect } from 'vitest';
import { resolvePluginParams, type ParamRecord } from '@physforge/sim-sdk';
import { circuitDcCapacitorMnaPlugin as circuit } from '../../../../simulations/circuit-dc-capacitor-mna/plugin.js';
import { opticsRayStudioPlugin as optics } from '../../../../simulations/optics-ray-studio/plugin.js';
import { expElectricalErrorLabPlugin as bench } from '../../../../simulations/exp-electrical-error-lab/plugin.js';
import { mechDynamicEquilibriumPlugin as equilibrium } from '../../../../simulations/mech-dynamic-equilibrium/plugin.js';
import { auditSceneHeadless } from '@physforge/ai-copilot';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import { clockLockedFor } from './clockPolicy.js';

// Stock identity and the physical reason for each clock are independent
// of the plugin declaration. The controls must recheck live values too.
const moving=new Set(['rc-charging-curve','rc-discharging-curve','bridge-capacitor-polarity','tir-water-air']);
const cases=[
  ...circuit.presets.map(p=>({model:circuit,id:p.id,params:resolvePluginParams(circuit.paramSchema,p.params)})),
  ...optics.presets.map(p=>({model:optics,id:p.id,params:resolvePluginParams(optics.paramSchema,p.params)})),
  ...bench.presets.map(p=>({model:bench,id:p.id,params:resolvePluginParams(bench.paramSchema,p.params)})),
  ...equilibrium.presets.map(p=>({model:equilibrium,id:p.id,params:resolvePluginParams(equilibrium.paramSchema,p.params)}))
];
function held(x:typeof cases[number],patch:ParamRecord={}){
  const {model:m}=x;
  return clockLockedFor(m as AnySimulationPlugin,{...x.params,...patch});
}
describe('static apparatus does not acquire a fictional clock',()=>{
  it('keeps 25 distinct stocks and ten real scans or transients',()=>{
    expect(cases).toHaveLength(25);expect(new Set(cases.map(x=>x.id)).size).toBe(25);
    expect(cases.filter(x=>!held(x))).toHaveLength(10);
  });
  for(const x of cases)it(x.id,()=>{
    expect(held(x)).toBe(x.model!==equilibrium&&!moving.has(x.id));
    if(x.model===equilibrium)expect(held(x,{autoSweep:false})).toBe(true);
    if(x.model===optics){
      expect(held(x,{animateSweep:false})).toBe(true);
      expect(held(x,{animateSweep:true})).toBe(['double-slit-interference','thin-lens-real-image'].includes(x.id));
    }
    if(x.model===circuit){
      expect(held(x,{topology:'rc-transient'})).toBe(false);
      expect(held(x,{topology:'divider-lamp'})).toBe(true);
    }
  });
});

describe('classroom locks preserve the stricter headless solver contract',()=>{
  for(const x of cases)it(x.model.meta.id+'/'+x.id,async()=>{
    const model=x.model as AnySimulationPlugin;
    const check=await auditSceneHeadless({
      schemaVersion:'2.0',modelId:model.meta.id,presetId:x.id,title:'实验',params:{...x.params},
      visibleLayers:model.layers.filter(l=>l.defaultVisible).map(l=>l.id)
    },{pluginResolver:async id=>id===model.meta.id?model:undefined});
    if(x.id==='closed-power-short-circuit'){
      expect(check.passed).toBe(false);
      expect(check.errors.join(' ')).toContain('Undefined or nonfinite observation');
    }else expect(check.passed,check.errors.join(' ')).toBe(true);
    expect(model.timeSemantics).toBeUndefined();
  });
});
