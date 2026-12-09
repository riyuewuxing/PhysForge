import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { dutyCycleFromRailX, dutyRailVisible, emAcGeneratorRmsPlugin } from './plugin.js';
import { acGeneratorPresets } from './presets.js';
import { createInitialState, stepAcGeneratorRms, type AcGeneratorParams } from './engine.js';

function getPreset(idx:number):AcGeneratorParams{
  return resolvePluginParams(emAcGeneratorRmsPlugin.paramSchema,acGeneratorPresets[idx]!.params);
}

describe('E07 direct manipulation contract',()=>{
  it('keeps each waveform mode input set and does not offer an abstract synthetic source as an apparatus',()=>{
    const cases=[
      ['sine',false,false],['half-wave',false,false],['full-wave',false,false],
      ['duty-square',true,false],['sawtooth',false,false],['dc-plus-sine',false,true]
    ] as const;
    for(const [waveform,hasDuty,hasOffset] of cases){
      const p={...getPreset(0),waveform};
      const fields=emAcGeneratorRmsPlugin.getParamFields!(p).map(f=>f.key);
      expect(fields.includes('dutyCycleD')).toBe(hasDuty);
      expect(fields.includes('dcOffsetV')).toBe(hasOffset);
      const groups=emAcGeneratorRmsPlugin.getDirectScalarGroups!(p);
      if(waveform==='dc-plus-sine'){
        expect(groups).toHaveLength(1);
        expect(groups[0]).toMatchObject({id:'generator-synthetic-offset',keys:['dcOffsetV'],requiredLayer:'powerFill'});
        expect(groups[0]?.keys).not.toContain('magneticB');
      }else expect(groups.length).toBe(waveform==='sine'||waveform==='half-wave'||waveform==='full-wave'?1:0);
    }
  });

  it('attaches only real electromechanical source scalars to the rendered coil layer',()=>{
    const p=getPreset(0),groups=emAcGeneratorRmsPlugin.getDirectScalarGroups!(p);
    expect(groups).toEqual([{
      id:'generator-source',label:'发电机输入',
      keys:['turnsN','magneticB','coilAreaS','freqHz'],
      position:{x:-1.45,y:0},requiredLayer:'coil3d'
    }]);
    const fields=emAcGeneratorRmsPlugin.getParamFields!(p).map(f=>f.key);
    expect(fields).toEqual(['waveform','turnsN','magneticB','coilAreaS','freqHz','loadR']);
    expect(groups[0]!.keys.every(key=>fields.includes(key))).toBe(true);
    // There is no painted load resistor, so R stays in the right-side exact inspector.
    expect(groups[0]!.keys).not.toContain('loadR');
  });

  it('maps the duty rail to exact 0.05 input steps and rejects invalid geometry safely',()=>{
    expect(dutyCycleFromRailX(0,0,100,.25)).toBe(0);
    expect(dutyCycleFromRailX(13,0,100,.25)).toBe(.15);
    expect(dutyCycleFromRailX(50,0,100,.25)).toBe(.5);
    expect(dutyCycleFromRailX(100,0,100,.25)).toBe(1);
    expect(dutyCycleFromRailX(-5,0,100,.25)).toBe(0);
    expect(dutyCycleFromRailX(105,0,100,.25)).toBe(1);
    expect(dutyCycleFromRailX(Number.NaN,0,100,.25)).toBe(.25);
    expect(dutyCycleFromRailX(50,1,1,.25)).toBe(.25);
  });

  it('makes the duty rail, its handle, and the graph share one visible layer',()=>{
    const p={...getPreset(2),dutyCycleD:.25},layers=new Set(['powerFill']);
    expect(dutyRailVisible(p,layers)).toBe(true);
    expect(dutyRailVisible(p,new Set(['coil3d']))).toBe(false);
    expect(dutyRailVisible(getPreset(0),layers)).toBe(false);
    const s=createInitialState(p),handle=emAcGeneratorRmsPlugin.getControlHandles!(s,p)[0]!;
    expect(handle).toMatchObject({id:'duty-cycle',requiredLayer:'powerFill'});
    expect(handle.position.y).toBe(-1.12);
    expect(handle.onDrag({x:-2.25,y:100}).dutyCycleD).toBe(0);
    expect(handle.onDrag({x:0,y:-100}).dutyCycleD).toBe(.5);
    expect(handle.onDrag({x:2.25,y:0}).dutyCycleD).toBe(1);
    expect(dutyRailVisible(p,new Set())).toBe(false);
  });

  it('does not allow a source waveform change after accumulated heat has begun',()=>{
    const p={...getPreset(2),dutyCycleD:.25},s=createInitialState(p);
    expect(emAcGeneratorRmsPlugin.getControlHandles!(s,p)).toHaveLength(1);
    const later=stepAcGeneratorRms(s,p,.1).nextState;
    expect(later.t).toBeGreaterThan(0);
    expect(emAcGeneratorRmsPlugin.getControlHandles!(later,p)).toEqual([]);
  });
});
