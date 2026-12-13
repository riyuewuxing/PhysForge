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
    let lo=0,hi=12;
    for(let i=0;i<70;i++){
      const U=(lo+hi)/2, diff=(12-U)/(9.4+1.5)-U/10.6-.25*U**.65;
      if(diff>0)lo=U;else hi=U;
    }
    const U=(lo+hi)/2,I=.25*U**.65;
    expect(s.terminalVoltage).toBeCloseTo(U,7);
    expect(s.totalCurrent).toBeCloseTo(I+U/10.6,7);
    expect(s.outputPower).toBeCloseTo(U*I,7);
    expect(s.terminalVoltage).not.toBeCloseTo(6.4,1);
  });
});
