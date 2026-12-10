import { describe, expect, it } from 'vitest';
import { em3dMagneticFieldsPlugin as plugin } from './plugin.js';
import { magnetic3dPresets } from './presets.js';

const initialKeys = ['qOverM', 'vPerp', 'vParallel'] as const;
function assertGrid(value: number, min: number, step: number): void {
  const k=(value-min)/step;
  expect(Math.abs(k-Math.round(k))).toBeLessThan(1e-10);
}

describe('E10 exact initial conditions in native and live-formula controls', () => {
  it('represents each authored initial condition on the native number grid', () => {
    for (const row of magnetic3dPresets) {
      for (const key of initialKeys) {
        const field=plugin.paramSchema.find(x=>x.key===key);
        if(field?.kind!=='number')throw new Error('Missing numeric '+key);
        const value=row.params[key]??field.defaultValue;
        assertGrid(value,field.min,field.step);
        expect(value).toBeGreaterThanOrEqual(field.min);
        expect(value).toBeLessThanOrEqual(field.max);
      }
    }
  });
  it('uses the same signed input domain and increments in formula and native controls', () => {
    for (const key of initialKeys) {
      const native=plugin.paramSchema.find(x=>x.key===key);
      const formula=plugin.liveFormulas.flatMap(x=>x.bindings).find(x=>x.paramKey===key);
      if(native?.kind!=='number'||!formula)throw new Error('Missing paired binding '+key);
      expect([formula.min,formula.max,formula.step]).toEqual([native.min,native.max,native.step]);
      if(key==='qOverM')expect(formula.unit).toBe('C/kg');
    }
  });
});
