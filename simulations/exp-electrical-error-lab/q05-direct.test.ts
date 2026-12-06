import {describe,it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {expElectricalErrorLabPlugin} from './plugin.js';
import {electricalErrorPresets} from './presets.js';
import {createInitialState,solveBulbOperatingPoint,solveEmfViaMna,solveHalfBiasViaMna} from './engine.js';

const stock=(id:string)=>{
  const row=electricalErrorPresets.find(p=>p.id===id);
  if(!row)throw new Error('missing Q05 stock preset '+id);
  return resolvePluginParams(expElectricalErrorLabPlugin.paramSchema,row.params);
};
describe('Q05 independent X02 stock-row oracle',()=>{
  it('checks the four assigned measurement presets at t=0 against calibration and circuit identities',()=>{
    const ids=['emf-voltmeter-across-source','half-bias-rg-bias','bulb-divider-vs-limit','caliper-micrometer-drill'];
    expect(electricalErrorPresets.filter(p=>ids.includes(p.id))).toHaveLength(4);
    for(const id of ids){
      const p=stock(id),s=createInitialState(p);
      expect(s.t).toBe(0);
      if(id==='emf-voltmeter-across-source'){
        const q=solveEmfViaMna(p),outer=p.emfWiring==='voltmeter-across-source';
        expect(q.fitError).toBeLessThan(1e-6);
        expect(q.eFittedV).toBeCloseTo(outer?p.emfVolts*p.rVoltmeterOhm/(p.rVoltmeterOhm+p.rInternalOhm):p.emfVolts,8);
        expect(q.rFittedOhm).toBeCloseTo(outer?p.rInternalOhm*p.rVoltmeterOhm/(p.rVoltmeterOhm+p.rInternalOhm):p.rInternalOhm+p.rAmmeterOhm,8);
        expect(q.uiCurve.length).toBeGreaterThanOrEqual(5);
      }else if(id==='half-bias-rg-bias'){
        const q=solveHalfBiasViaMna(p.halfBiasSupplyV,p.rgTrueOhm);
        expect(q.rgMeasuredOhm).toBeLessThan(q.rgTrueOhm);
        expect(q.rgMeasuredOhm).toBeCloseTo(q.rgTrueOhm*q.rSeriesR1Ohm/(2*q.rSeriesR1Ohm+q.rgTrueOhm),8);
        expect(q).toEqual(s.halfBias);
      }else if(id==='bulb-divider-vs-limit'){
        const q=solveBulbOperatingPoint(p);
        expect(q.voltageV).toBeGreaterThan(0);
        expect(q.currentA).toBeCloseTo(.14*q.voltageV*Math.pow(q.voltageV+1e-6,-.38),8);
        const dividerZero=solveBulbOperatingPoint({...p,bulbWiring:'voltage-divider'},0);
        const limitZero=solveBulbOperatingPoint({...p,bulbWiring:'current-limit'},0);
        expect(dividerZero.voltageV).toBe(0);
        expect(dividerZero.currentA).toBe(0);
        expect(limitZero.voltageV).toBeGreaterThan(0);
      }else{
        expect(s.instrument.vernierReadoutMm).toBe(23.46);
        expect(s.instrument.vernierCoincidentIndex).toBe(23);
        expect(s.instrument.microReadoutMm).toBe(5.73);
        expect(s.instrument.vernierQuantErrorMm).toBe(0);
        expect(s.instrument.microQuantErrorMm).toBe(0);
      }
    }
  });
});