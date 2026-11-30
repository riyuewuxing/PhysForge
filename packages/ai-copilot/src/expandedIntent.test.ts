import {describe,it,expect} from 'vitest';
import {loadSimulationById} from '@physforge/simulations/catalog';
import {compileModelIntent,exampleIntent,verifyModelIntent} from './index.js';
const actual=(r:Awaited<ReturnType<typeof verifyModelIntent>>,key:string)=>r.checks.find(c=>c.observable===key)?.actual;
describe('expanded independent physics references',()=>{
  it('crosses both braking lock points without reversing; validates reaction interval',async()=>{
    const base=exampleIntent('two-car-kinematics');
    const r=await verifyModelIntent(base);
    expect(r.status).toBe('verified');
    expect(actual(r,'xA')).toBeCloseTo(30,9);expect(actual(r,'xB')).toBeCloseTo(25,9);
    expect(actual(r,'vA')).toBeCloseTo(0,9);expect(actual(r,'vB')).toBeCloseTo(0,9);
    expect(actual(r,'gap')).toBeCloseTo(5,9);
    const early=await verifyModelIntent({...base,quantities:{...base.quantities,time:{value:500,unit:'ms'}}});
    expect(early.status).toBe('verified');
    expect(actual(early,'xA')).toBeCloseTo(6,9);expect(actual(early,'vA')).toBeCloseTo(12,9);
    expect(actual(early,'xB')).toBeCloseTo(18.75,9);
  });
  it('checks actual terminal impact and rejects an event with false location',async()=>{
    const intent=exampleIntent('incline-projectile-impact');
    const r=await verifyModelIntent(intent);
    expect(r.status).toBe('verified');expect(r.event?.id).toBe('m04-impact');
    expect(actual(r,'x')).toBeCloseTo(36/4.9,6);expect(actual(r,'y')).toBeCloseTo(-36/4.9,6);
    expect(actual(r,'speed')).toBeCloseTo(Math.sqrt(180),6);
    const base=(await loadSimulationById('mech-projectile-coupling'))!;
    const forged={...base,engine:{...base.engine,step:(...args:Parameters<typeof base.engine.step>)=>{
      const result=base.engine.step(...args);
      return {...result,events:result.events.map(e=>({...e,position:{x:999,y:999}}))};
    }}};
    const bad=await verifyModelIntent(intent,{pluginResolver:async()=>forged});
    expect(bad.status).toBe('rejected');expect(bad.checks.find(c=>c.observable==='x')?.passed).toBe(false);
    for(const angle of [15,60]){
      const edge=await verifyModelIntent({...intent,quantities:{...intent.quantities,inclineDeg:{value:angle,unit:'°'},v0:{value:14,unit:'m/s'}}});
      expect(edge.status).toBe('verified');
    }
  });
  it('distinguishes generator EMF from half-wave load and independently integrates heat',async()=>{
    const A=4*Math.PI,R=10;
    for(const kind of ['ac-sine-resistive','ac-half-wave-resistive'] as const){
      const half=kind==='ac-half-wave-resistive',r=await verifyModelIntent(exampleIntent(kind));
      expect(r.status).toBe('verified');
      expect(actual(r,'sourceEmfV')).toBeCloseTo(-A,8);
      expect(actual(r,'uInstV')).toBeCloseTo(half?0:-A,8);
      expect(actual(r,'uRmsV')).toBeCloseTo(A/(half?2:Math.SQRT2),8);
      expect(actual(r,'jouleHeatJ')).toBeCloseTo(A*A/R*(half?.125:.1875),8);
      const input=exampleIntent(kind);
      const many=await verifyModelIntent({...input,quantities:{...input.quantities,time:{value:20,unit:'s'}}});
      expect(many.status).toBe('verified');
      expect(actual(many,'jouleHeatJ')).toBeCloseTo(A*A/R*(half?5:10),6);
    }
    const i=exampleIntent('ac-sine-resistive');
    expect(()=>compileModelIntent({...i,quantities:{...i.quantities,turnsN:{value:1.5,unit:'匝'}}})).toThrow('整数');
    expect(()=>compileModelIntent({...i,quantities:{...i.quantities,freqHz:{value:0,unit:'Hz'}}})).toThrow('范围');
    expect(compileModelIntent({...i,quantities:{...i.quantities,coilAreaS:{value:2000,unit:'cm²'},magneticB:{value:500,unit:'mT'}}}).scene.params).toMatchObject({magneticB:.5,coilAreaS:.2});
  });
});
