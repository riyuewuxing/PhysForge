import { describe, expect, it } from 'vitest';
import { measuredTrace, measureInterval, type Reading } from './intervalMeasure.js';
const context = { modelId: 'cart', modelVersion:'2', params:{ a:2 }, units:{ v:'m/s' } };
const samples = [0,.03125,.125,.73,1.15].map(t=>({ t, context, observables:{ v:2*t-1 } }));
const trace = measuredTrace(samples,'v',context);
describe('time cursor on authenticated classroom samples', () => {
  it('recovers exact constant acceleration and signed displacement with an irregular terminal step', () => {
    for (const [a,b] of [[0,4],[1,3],[0,2],[2,4]] as const) {
      const r=measureInterval(trace,a,b), x=(i:number)=>samples[i]!.t**2-samples[i]!.t;
      expect(r.secant).toBeCloseTo(2,12);
      expect(r.trapezoid).toBeCloseTo(x(b)-x(a),12);
      expect(r.duration).toBe(samples[b]!.t-samples[a]!.t);
      expect(r.maxStep).toBeGreaterThanOrEqual(r.minStep);
    }
  });
  it('does not mistake a flat zero signal for a gap', () => {
    expect(measureInterval(measuredTrace(samples.map(p=>({...p,observables:{v:0}})),'v',context),0,4).trapezoid).toBe(0);
  });
  it('refuses unknown keys, stale owner/version, mixed units and changed parameters', () => {
    for (const changed of [{modelId:'other'},{modelVersion:'1'},{units:{v:'km/h'}},{params:{a:4}}]) {
      const mutated=samples.map((p,i)=>i===2?{...p,context:{...context,...changed}}:p);
      expect(()=>measuredTrace(mutated,'v',context)).toThrow();
    }
    expect(()=>measuredTrace(samples,'missing',context)).toThrow();
    expect(()=>measuredTrace(samples,'__proto__',context)).toThrow();
  });
  it('rejects gaps, invalid or duplicate times, non-finite arithmetic and reversed or fractional indices', () => {
    const invalid:Partial<Reading>[] = [
      {t:NaN},{t:0},{t:-1},{observables:{v:Infinity}},{observables:{}},{context:undefined}
    ];
    for(const row of invalid)
      expect(()=>measuredTrace([samples[0]!,{...samples[1]!,...row}],'v',context)).toThrow();
    for(const [i,j] of [[0,0],[3,2],[-1,2],[0,5],[1.5,3]] as const)
      expect(()=>measureInterval(trace,i,j)).toThrow();
    expect(()=>measureInterval({samples:[{t:0,y:0},{t:1e-310,y:9}],bounds:[0,9]},0,1)).toThrow();
  });
});
