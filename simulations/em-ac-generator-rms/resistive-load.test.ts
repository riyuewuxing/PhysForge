import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emAcGeneratorRmsPlugin as plugin } from './plugin.js';
import { acGeneratorPresets } from './presets.js';
import { createInitialState, stepAcGeneratorRms } from './engine.js';

const saw=acGeneratorPresets.find(p=>p.id==='sawtooth-wave-rms')!;
const p=resolvePluginParams(plugin.paramSchema,saw.params);
const drag=plugin.getControlHandles!(createInitialState(p),p)[0]!;

describe('独立锯齿波的负载标尺',()=>{
  it('changes only load, not waveform calibration, and locks accumulated heat',()=>{
    expect(drag).toMatchObject({id:'resistive-load',requiredLayer:'powerFill'});
    expect(plugin.getDirectScalarGroups!(p)).toEqual([]);
    expect(drag.onDrag(drag.position)).toEqual({loadR:p.loadR});
    expect(drag.onDrag({x:NaN,y:0})).toEqual({loadR:p.loadR});
    expect(drag.onDrag({x:-1e6,y:0})).toEqual({loadR:2});
    expect(drag.onDrag({x:1e6,y:0})).toEqual({loadR:30});
    expect(plugin.getControlHandles!(stepAcGeneratorRms(createInitialState(p),p,.125).nextState,p)).toEqual([]);
  });
  it('maps every legal tick, including endpoints, and checks a full-period Joule integral',()=>{
    for(let i=0;i<=14;i++){
      const R=2+2*i;
      const patch=drag.onDrag({x:-2.25+4.5*(.565+.42*i/14),y:0});
      expect(patch).toEqual({loadR:R});
      const q={...p,loadR:R},s=createInitialState(q);
      const peak=2*Math.PI*q.freqHz*q.turnsN*q.magneticB*q.coilAreaS;
      const average=peak**2/(3*R);
      expect(s.uRmsV).toBeCloseTo(peak/Math.sqrt(3),11);
      expect(s.pAvgW).toBeCloseTo(average,11);
      expect(stepAcGeneratorRms(s,q,1/q.freqHz).nextState.jouleHeatJ).toBeCloseTo(average/q.freqHz,10);
    }
  });
});
