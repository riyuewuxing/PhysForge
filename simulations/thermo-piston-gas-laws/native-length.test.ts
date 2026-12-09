import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { thermoPistonGasLawsPlugin as plugin } from './plugin.js';
import { createInitialState, computeObservables } from './engine.js';

describe('T01 uses the same 62 cm classroom length in the native controls and in the gas solution',()=>{
  const stock=plugin.presets.find(p=>p.id==='mercury-tube-inverted-spill')!;
  const p=resolvePluginParams(plugin.paramSchema,stock.params);
  it('puts the stock, both endpoints and adjacent lengths on the actual min-based native lattice',()=>{
    const f=plugin.getParamFields!(p).find(f=>f.key==='tubeLengthCm');
    if(!f||f.kind!=='number')throw Error('missing active secondary geometry field');
    expect([f.min,f.max,f.defaultValue,f.step]).toEqual([45,90,75,1]);
    for(const L of [45,61,p.tubeLengthCm,63,90])expect(Number.isInteger((L-f.min)/f.step)).toBe(true);
    expect(p.tubeLengthCm).toBe(62);
  });
  it('preserves the genuine spill/no-spill transition with identical gas reference on either side',()=>{
    const L0=30,h0=22,rFull=1+h0*Math.sin(-Math.PI/3)/76;
    const boundary=h0+L0/rFull;
    expect(boundary).toBeGreaterThan(62);expect(boundary).toBeLessThan(63);
    for(const L of [61,62,63]) {
      const s=createInitialState({...p,tubeLengthCm:L}),o=computeObservables(s);
      if (typeof o.pressureKPa!=='number'||typeof o.airColumnCm!=='number'||typeof o.mercuryColumnCm!=='number') throw Error('missing physical classroom gas readout');
      expect(o.overflowed).toBe(Number(L<boundary));expect(s.t).toBe(0);
      expect(o.pvOverNrt).toBeCloseTo(1,12);
      expect(o.pressureKPa*o.airColumnCm).toBeCloseTo(101.325*L0,9);
      if(L<boundary){expect(o.spilledMercuryCm).toBeGreaterThan(0);expect(o.airColumnCm+o.mercuryColumnCm).toBeCloseTo(L,11);}
      else{expect(o.spilledMercuryCm).toBe(0);expect(o.mercuryColumnCm).toBe(h0);expect(o.airColumnCm).toBeCloseTo(L0/rFull,10);}
    }
  });
});
