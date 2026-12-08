import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { modernPhotoelectricComptonPlugin } from './plugin.js';
import { photoelectricComptonPresets } from './presets.js';
import {
  COMPTON_WAVELENGTH_NM,
  checkInvariants,
  createInitialState,
  solveComptonScattering,
  solvePhotoelectric
} from './engine.js';

function getPreset(id:string){
  const row=photoelectricComptonPresets.find(p=>p.id===id);
  if(!row)throw new Error('missing N01 preset '+id);
  return resolvePluginParams(modernPhotoelectricComptonPlugin.paramSchema,row.params);
}
function groupsById(p:ReturnType<typeof getPreset>){
  return Object.fromEntries((modernPhotoelectricComptonPlugin.getDirectScalarGroups!(p)??[]).map(g=>[g.id,g]));
}

describe('N01 model-local input groups',()=>{
  it('keeps photoelectric controls tied to the right physical object and only exposes active inputs',()=>{
    const p=getPreset('photoelectric-sodium-violet'),groups=groupsById(p);
    expect(groups['n01-photo-source']).toMatchObject({keys:['intensityRel'],requiredLayer:'apparatus'});
    expect(groups['n01-photo-cathode']).toMatchObject({keys:['cathodeMetal'],requiredLayer:'apparatus'});
    expect(groups['n01-photo-reference']).toMatchObject({
      keys:['freezeRefEnabled','refWavelengthNm','refIntensityRel'],requiredLayer:'characteristic'
    });
    const activeFields=new Set(modernPhotoelectricComptonPlugin.getParamFields!(p).map(f=>f.key));
    for(const group of Object.values(groups))for(const key of group.keys)expect(activeFields.has(key)).toBe(true);
    const localKeys=Object.values(groups).flatMap(g=>g.keys);
    expect(localKeys).not.toContain('wavelengthNm'); // already represented by the true incident-beam grip
    expect(localKeys).not.toContain('anodeVoltageV'); // already represented by the I-U graph point
    expect(localKeys.some(key=>['currentMa','stoppingVoltageV','maxKineticEv'].includes(key))).toBe(false);
  });

  it('gates custom work function and reference coordinates to the selected material / visible reference curve',()=>{
    const ordinary=groupsById(getPreset('photoelectric-sodium-violet'));
    expect(ordinary['n01-photo-cathode']!.keys).not.toContain('customWorkFunctionEv');
    const custom=groupsById(getPreset('photoelectric-high-energy-stopped'));
    expect(custom['n01-photo-cathode']!.keys).toEqual(['cathodeMetal','customWorkFunctionEv']);
    expect(custom['n01-photo-reference']!.keys).toEqual(['freezeRefEnabled']);
    const disabled=groupsById({...getPreset('photoelectric-sodium-violet'),freezeRefEnabled:false});
    expect(disabled['n01-photo-reference']!.keys).toEqual(['freezeRefEnabled']);
    const customNa=groupsById({...getPreset('photoelectric-high-energy-stopped'),cathodeMetal:'Na'});
    expect(customNa['n01-photo-cathode']!.keys).toEqual(['cathodeMetal']);
  });

  it('maps the Compton scalar group only to the incident photon input, leaving angle and conservation outputs separate',()=>{
    const p=getPreset('compton-molybdenum-90deg'),groups=groupsById(p);
    expect(Object.keys(groups)).toEqual(['n01-compton-input']);
    expect(groups['n01-compton-input']).toMatchObject({keys:['xrayWavelengthNm'],requiredLayer:'apparatus'});
    const activeFields=new Set(modernPhotoelectricComptonPlugin.getParamFields!(p).map(f=>f.key));
    for(const key of groups['n01-compton-input']!.keys)expect(activeFields.has(key)).toBe(true);
    expect(groups['n01-compton-input']!.keys).not.toContain('scatterAngleDeg'); // already a vector-angle grip
    const forward=solveComptonScattering(.071,0),back=solveComptonScattering(.071,180);
    expect(forward.deltaLambdaNm).toBe(0);
    expect(forward.electronKineticKev).toBe(0);
    expect(forward.recoilAngleDefined).toBe(false);
    expect(back.deltaLambdaNm).toBeCloseTo(2*COMPTON_WAVELENGTH_NM,14);
    expect(back.recoilAngleDefined).toBe(true);
    expect(checkInvariants(createInitialState({...p,scatterAngleDeg:0})).every(v=>v.passed)).toBe(true);
    expect(checkInvariants(createInitialState({...p,scatterAngleDeg:180})).every(v=>v.passed)).toBe(true);
  });

  it('does not expose a handle from the previous experiment mode during a mode transition',()=>{
    const photo=getPreset('photoelectric-sodium-violet');
    const staleComptonState=createInitialState({...photo,mode:'compton'});
    expect(modernPhotoelectricComptonPlugin.getControlHandles!(staleComptonState,photo)).toEqual([]);
  });

  it('keeps intensity independent of threshold energy and keeps shuttered / subthreshold current zero',()=>{
    const p=getPreset('photoelectric-sodium-violet'),base=solvePhotoelectric(p);
    const bright=solvePhotoelectric({...p,intensityRel:p.intensityRel*2});
    expect(bright.currentMa).toBeCloseTo(base.currentMa*2,12);
    expect(bright.stoppingVoltageV).toBeCloseTo(base.stoppingVoltageV,12);
    expect(bright.cutoffFreqHz).toBe(base.cutoffFreqHz);
    const dark=solvePhotoelectric({...p,intensityRel:0});
    expect(dark.currentMa).toBe(0);
    expect(dark.stoppingDefined).toBe(false);
    const subthreshold=solvePhotoelectric({...p,cathodeMetal:'Pt',intensityRel:3});
    expect(subthreshold.thresholdPassed).toBe(false);
    expect(subthreshold.currentMa).toBe(0);
    expect(checkInvariants(createInitialState({...p,intensityRel:0})).every(v=>v.passed)).toBe(true);
  });
});
