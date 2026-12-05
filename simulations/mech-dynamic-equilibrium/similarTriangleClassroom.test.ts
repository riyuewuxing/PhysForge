import {describe,expect,it} from 'vitest';
import {angleRange,createInitialState,type EquilibriumParams} from './engine.js';
import {mechDynamicEquilibriumPlugin as plugin} from './plugin.js';
import {equilibriumPresets} from './presets.js';

const stock=equilibriumPresets.find(p=>p.id==='similar-triangle-support')!.params as EquilibriumParams;
const bounds=(p:EquilibriumParams)=>plugin.formatFormulas?.(createInitialState(p),p).find(f=>f.id==='eq-bound');
describe('smooth incline classroom caption',()=>{
  it('reports the accessible minimum and explicitly separates the excluded zero-angle limit',()=>{
    expect(angleRange(stock.mode)).toEqual([10,75]);
    for(const sweepAngleDeg of [10,30,42,75]){
      const p={...stock,sweepAngleDeg};
      const signal=bounds(p);
      expect(signal?.latex).toContain('F_{\\min,[10^\\circ,75^\\circ]}=3.46\\,\\mathrm N');
      expect(signal?.latex).toContain('F\\to0\\,\\mathrm N\\;(\\theta\\to0^\\circ,\\;\\text{角域外})');
      expect(createInitialState(p).minPullForceN).toBe(0); // existing global theoretical limit is unchanged
    }
    expect(bounds({...stock,mass:3.5})?.latex).toContain('6.05\\,\\mathrm N');
  });
  it('does not alter any other stock force-bound formula',()=>{
    const saw=new Set<string>();
    for(const a of equilibriumPresets){
      if(a.id==='similar-triangle-support')continue;
      const p=a.params as EquilibriumParams,v=createInitialState(p).minPullForceN; saw.add(a.id);
      const text=bounds(p)?.latex;
      if(a.id==='hemisphere-suspended-rope'){
        expect(text).toContain('T_{\\min,[1^\\circ,51^\\circ]}=7.3550');
        expect(text).toContain('\\lim_{\\theta\\to0^+}T=7.3500');
        expect(text).toContain('分配不唯一');
      }else expect(text).toBe(v===undefined?undefined:'F_{2,\\min}='+v.toFixed(2)+'\\,\\mathrm N');
    }
    expect(saw.size).toBe(5);
  });
});
