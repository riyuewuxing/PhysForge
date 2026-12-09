import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { thermoCyclesKineticMdPlugin as plugin } from './plugin.js';
import { evaluateClosedCycle } from './engine.js';

describe('T02 authored classroom settings are selectable on the native min-based decimal lattice', () => {
  it('keeps both endpoints, defaults, and all active stock numeric values on their HTML step grid', () => {
    let checked=0;
    for (const preset of plugin.presets) {
      const p=resolvePluginParams(plugin.paramSchema,preset.params);
      for (const f of plugin.getParamFields!(p)) {
        if(f.kind!=='number')continue;
        if (!Object.prototype.hasOwnProperty.call(p, f.key)) throw Error('missing resolved numeric field: '+f.key);
        const key = f.key as keyof typeof p;
        for (const value of [f.min,f.max,f.defaultValue,Number(p[key])]) {
          expect(Number.isFinite(value),preset.id+':'+f.key).toBe(true);
          const index=(value-f.min)/f.step;
          expect(Math.abs(index-Math.round(index)),preset.id+':'+f.key+'='+value).toBeLessThan(1e-7);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(75);
  });
  it('keeps Carnot stock exactly 2.5 and W, Q, eta consistent for adjacent native ticks', () => {
    const preset=plugin.presets.find(p=>p.id==='carnot-ideal-cycle')!;
    const p=resolvePluginParams(plugin.paramSchema,preset.params);
    expect(p.compressionRatioV2OverV1).toBe(2.5);
    for(const r of [2.4,2.5,2.6]){
      const c=evaluateClosedCycle({...p,compressionRatioV2OverV1:r});
      expect(c.valid).toBe(true);
      expect(c.sumWJ).toBeCloseTo(p.molesN*8.31446261815324*(p.tHotK-p.tColdK)*Math.log(r),8);
      expect(c.sumQJ).toBeCloseTo(c.sumWJ,8);
      expect(c.efficiency).toBeCloseTo(1-p.tColdK/p.tHotK,12);
    }
  });
  it('admits the authored rectangular upper pressure ratio 3.5 without changing the physical envelope',()=>{
    const preset=plugin.presets.find(p=>p.id==='rect-pv-thermo-cycle')!;
    const p=resolvePluginParams(plugin.paramSchema,preset.params);
    const rp=3.5,rv=p.compressionRatioV2OverV1;
    const c=evaluateClosedCycle({...p,rectPressureRatio:rp});
    const unit=p.molesN*8.31446261815324*p.tColdK;
    expect(c.valid).toBe(true);
    expect(c.sumWJ).toBeCloseTo(unit*(rp-1)*(rv-1),8);
    expect(c.qInJ).toBeCloseTo(unit*(1.5*(rp-1)+2.5*rp*(rv-1)),8);
    expect(c.maxTemperatureK).toBeCloseTo(p.tColdK*rp*rv,9);
  });
});
