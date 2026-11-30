import {describe,it,expect} from 'vitest';
import {exampleIntent,verifyModelIntent,compileModelIntent} from './index.js';
const get=(r:Awaited<ReturnType<typeof verifyModelIntent>>,key:string)=>r.checks.find(c=>c.observable===key)?.actual;
describe('Compton and ideal LC independent reference expansion',()=>{
  it('checks signed electron recoil, zero angle undefined and backward scatter',async()=>{
    const base=exampleIntent('compton-free-electron');
    const r=await verifyModelIntent(base);
    expect(r.status).toBe('verified');
    expect(get(r,'deltaLambdaPm')).toBeCloseTo(2.42631024,7);
    expect(get(r,'recoilAngleDeg')).toBeLessThan(0);
    expect(get(r,'pElectronX')).toBeGreaterThan(0);
    expect(get(r,'pElectronY')).toBeLessThan(0);
    for(const angle of [0,.00001,180]){
      const z=await verifyModelIntent({...base,quantities:{...base.quantities,scatterAngleDeg:{value:angle,unit:'°'}}});
      expect(z.status).toBe('verified');
      if(angle===0){expect(get(z,'recoilAngleDeg')).toBeNull();expect(get(z,'pElectron')).toBe(0);}
      if(angle===180){expect(get(z,'deltaLambdaPm')).toBeCloseTo(4.85262048,7);// IEEE signed zeros represent the same exact physical transverse momentum.
        expect(Math.abs(get(z,'pElectronY')!)).toBe(0);}
    }
    expect(compileModelIntent({...base,quantities:{...base.quantities,xrayWavelengthNm:{value:71,unit:'pm'}}}).scene.params.xrayWavelengthNm).toBeCloseTo(.071,12);
  });
  it('compares sign, initial energy and zero amplitude, including high-frequency long-time corner',async()=>{
    const base=exampleIntent('lc-undamped');
    for(const [q,L,C,t] of [[.5,.25,.1,.2],[-1,.05,.02,5],[0,.05,.02,5],[1,1,.5,5]]){
      const intent={...base,quantities:{initialChargeC:{value:q!,unit:'C'},inductanceH:{value:L!,unit:'H'},capacitanceF:{value:C!,unit:'F'},time:{value:t!,unit:'s'}}};
      const r=await verifyModelIntent(intent);
      expect(r.status,r.errors.join(' ')).toBe('verified');
      expect(get(r,'totalEmEnergyJ')).toBeCloseTo(q!*q!/(2*C!),3);
      expect(get(r,'jouleHeatJ')).toBe(0);expect(get(r,'sourceWorkJ')).toBe(0);
    }
    const converted=compileModelIntent({...base,quantities:{...base.quantities,initialChargeC:{value:500,unit:'mC'},inductanceH:{value:250,unit:'mH'}}});
    expect(converted.scene.params).toMatchObject({initialChargeC:.5,inductanceH:.25});
  });
});
