import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { circuitDcCapacitorMnaPlugin as model } from '../../../../simulations/circuit-dc-capacitor-mna/plugin.js';
import { dividerWiperY } from '../../../../simulations/circuit-dc-capacitor-mna/dividerView.js';
import type { CircuitParams } from '../../../../simulations/circuit-dc-capacitor-mna/engine.js';

const settings = resolvePluginParams<CircuitParams>(model.paramSchema,
  { topology:'divider-lamp', emf:12, internalR:1.5, sliderR:10.6 });
describe('divider precision without changing the stock scene',()=>{
  it('can reach all 201 half-percent marks from the physical wiper and the inspector',()=>{
    const range=model.getParamFields!(settings).find(f=>f.key==='sliderR');
    if (range?.kind!=='number') throw Error('missing divider range');
    expect([range.min,range.max,range.step]).toEqual([0,20,.1]);
    const handle=model.getControlHandles!(model.engine.createInitialState(settings),settings)[0]!;
    for(let n=0;n<=200;n++) expect(handle.onDrag({x:handle.position.x,y:dividerWiperY(n/10)}).sliderR).toBe(n/10);
    expect(model.presets[0]?.params).toMatchObject({internalR:1,sliderR:10});
  });
  it('uses a separate KCL root, not the contradictory reference drawing',()=>{
    const s=model.engine.createInitialState(settings);
    // The stamp (and the displayed I–U samples) regularises the fractional
    // negative exponent at zero. Solve that law by bisection, not the MNA's
    // Newton iteration, and bound the residual against the unregularised law.
    const lamp=(u:number)=>.25*u/(u+1e-6)**.35;
    let lo=0,hi=12;
    for(let i=0;i<70;i++){
      const U=(lo+hi)/2, diff=(12-U)/(9.4+1.5)-U/10.6-lamp(U);
      if(diff>0)lo=U;else hi=U;
    }
    const U=(lo+hi)/2,I=lamp(U);
    // By convexity of x^-0.35 the difference is bounded by the tangent
    // over [U,U+1e-6], with a separate 1e-9 A numerical tolerance.
    const actual=s.terminalVoltage,ideal=.25*actual**.65;
    expect(actual).toBeGreaterThan(3);
    expect(Math.abs(s.branchCurrent2-ideal)).toBeLessThan(ideal*.35e-6/actual+1e-9);
    expect(s.terminalVoltage).toBeCloseTo(U,8);
    expect(s.branchCurrent2).toBeCloseTo(I,9);
    expect(s.totalCurrent).toBeCloseTo(I+U/10.6,7);
    expect(s.outputPower).toBeCloseTo(U*I,7);
    expect(s.terminalVoltage).not.toBeCloseTo(6.4,1);
  });
});
