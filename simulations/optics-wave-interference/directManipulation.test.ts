import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { opticsWaveInterferencePlugin } from './plugin.js';
import { waveOpticsPresets } from './presets.js';
import { computeKeyOpticsMetrics, createInitialState, evalFraunhoferGratingIntensity } from './engine.js';
import { makeOpticsApparatus, makeOpticsProfile } from './sceneGeometry.js';

function getPreset(id: string) {
  const preset=waveOpticsPresets.find(row=>row.id===id);
  if(!preset)throw new Error('missing O01 preset '+id);
  return resolvePluginParams(opticsWaveInterferencePlugin.paramSchema,preset.params);
}

describe('O01 direct input contract',()=>{
  it('attaches wavelength and medium values to each applicable apparatus while keeping outputs read-only',()=>{
    for(const id of ['air-wedge-flat-fringes','newtons-rings-standard']){
      const p=getPreset(id),groups=opticsWaveInterferencePlugin.getDirectScalarGroups!(p);
      expect(groups).toHaveLength(1);
      expect(groups[0]!.keys).toEqual(['wavelengthNm','refractiveIndexN2']);
      expect(groups[0]!.requiredLayer).toBe('apparatus');
      expect(groups[0]!.position).toEqual({x:-2.05,y:2.18});
    }
    const grating=getPreset('grating-missing-order-3'),group=opticsWaveInterferencePlugin.getDirectScalarGroups!(grating)[0]!;
    expect(group.keys).toEqual(['wavelengthNm','slitWidthMicron','slitCountN','gratingPitchMicron']);
    expect(group.requiredLayer).toBe('apparatus');
    expect(group.keys).not.toContain('missingOrders');
    const single={...grating,slitCountN:1};
    expect(opticsWaveInterferencePlugin.getDirectScalarGroups!(single)[0]!.keys)
      .toEqual(['wavelengthNm','slitWidthMicron','slitCountN']);
  });

  it('uses the actual exaggerated wedge surface as an exact inverse for the physical angle',()=>{
    const p=getPreset('air-wedge-flat-fringes'),state=createInitialState(p);
    const handle=opticsWaveInterferencePlugin.getControlHandles!(state,p).find(row=>row.id==='wedge-angle')!;
    const targetAngle=.02,base=.78,leverArm=900;
    const targetY=base+leverArm*Math.tan(targetAngle*Math.PI/180);
    expect(handle.position.x).toBe(-.12);
    expect(handle.position.y).toBeCloseTo(base+leverArm*Math.tan(p.wedgeAngleDeg*Math.PI/180),12);
    const change=handle.onDrag({x:handle.position.x,y:targetY}).wedgeAngleDeg;
    if(typeof change!=='number')throw new Error('wedge drag did not return a numeric angle');
    expect(change).toBe(targetAngle);
    const edited={...p,wedgeAngleDeg:change},end=makeOpticsApparatus(edited).gapSamples!.at(-1)!;
    expect(end.upperY).toBeCloseTo(targetY,12);
    const expected=1000*edited.wavelengthNm*1e-9/(2*edited.refractiveIndexN2*Math.tan(edited.wedgeAngleDeg*Math.PI/180));
    expect(computeKeyOpticsMetrics(edited).wedgeSpacingMm).toBeCloseTo(expected,12);
    expect(opticsWaveInterferencePlugin.getControlHandles!(state,{...p,wedgeAngleDeg:0}).some(row=>row.id==='wedge-angle')).toBe(true);
  });

  it('inverts the visible spherical lens sag at a fixed physical radius without editing the computed rings',()=>{
    const p=getPreset('newtons-rings-standard'),state=createInitialState(p),rMm=2.5,rM=rMm*1e-3,base=.78;
    const handle=opticsWaveInterferencePlugin.getControlHandles!(state,p).find(row=>row.id==='newton-curvature')!;
    const profile=makeOpticsProfile(p),sample=makeOpticsApparatus(p).gapSamples!.find(row=>row.xMm===rMm*1000)!;
    expect(handle.position.x).toBeCloseTo(-1.15+2.06*rMm/(2*profile.max),12);
    expect(handle.position.y).toBeCloseTo(sample.upperY,12);
    const targetRadius=3.25,targetSag=rM*rM/(targetRadius+Math.sqrt(targetRadius*targetRadius-rM*rM));
    const targetY=base+22000*targetSag;
    const change=handle.onDrag({x:handle.position.x,y:targetY}).lensRadiusR;
    if(typeof change!=='number')throw new Error('Newton sag drag did not return a numeric radius');
    expect(change).toBe(targetRadius);
    const edited={...p,lensRadiusR:change},editedApparatus=makeOpticsApparatus(edited);
    const editedSample=editedApparatus.gapSamples!.find(row=>row.xMm===rMm*1000)!;
    expect(editedSample.upperY).toBeCloseTo(targetY,12);
    const opticalPath=p.wavelengthNm*1e-9/(2*p.refractiveIndexN2);
    const expectedFirstDark=1000*Math.sqrt(opticalPath*(2*change-opticalPath));
    expect(computeKeyOpticsMetrics(edited).newtonR1Mm).toBeCloseTo(expectedFirstDark,12);
  });

  it('keeps grating dimensions numeric when the rendered aperture is schematic and rejects invalid topology',()=>{
    const p=getPreset('grating-missing-order-3'),groups=opticsWaveInterferencePlugin.getDirectScalarGroups!(p);
    expect(opticsWaveInterferencePlugin.getControlHandles!(createInitialState(p),p)).toEqual([]);
    expect(makeOpticsApparatus(p).slits?.length).toBe(p.slitCountN);
    expect(computeKeyOpticsMetrics(p).missingOrders).toContain(3);
    const invalid={...p,slitWidthMicron:8,gratingPitchMicron:4};
    expect(makeOpticsApparatus(invalid)).toMatchObject({valid:false,slits:[]});
    expect(computeKeyOpticsMetrics(invalid)).toMatchObject({gratingValid:false,missingOrders:[]});
    expect(opticsWaveInterferencePlugin.getDirectScalarGroups!(invalid)[0]!.keys).toEqual(groups[0]!.keys);
    expect(opticsWaveInterferencePlugin.getControlHandles!(createInitialState(invalid),invalid)).toEqual([]);
    const fractionalCount={...p,slitCountN:2.5};
    expect(computeKeyOpticsMetrics(fractionalCount).gratingValid).toBe(false);
    expect(evalFraunhoferGratingIntensity(0,fractionalCount)).toBeUndefined();
  });

  it('retains discrete film mode controls and never returns derived observations as drag inputs',()=>{
    const wedge=getPreset('air-wedge-concave-defect'),fields=opticsWaveInterferencePlugin.getParamFields!(wedge);
    expect(fields.find(field=>field.key==='defectMode')).toMatchObject({kind:'select'});
    expect(fields.find(field=>field.key==='halfWaveLoss')).toMatchObject({kind:'boolean'});
    const grating=getPreset('grating-missing-order-3');
    expect(opticsWaveInterferencePlugin.getParamFields!(grating).find(field=>field.key==='slitCountN'))
      .toMatchObject({kind:'number',step:1});
    const outputs=['wedgeSpacingMm','newtonR1Mm','missingOrders','firstOrderIntensity'];
    for(const p of [wedge,getPreset('newtons-rings-standard'),grating]){
      const keys=opticsWaveInterferencePlugin.getDirectScalarGroups!(p).flatMap(group=>group.keys);
      const handleIds=opticsWaveInterferencePlugin.getControlHandles!(createInitialState(p),p).map(row=>row.id);
      expect(outputs.some(output=>keys.includes(output))).toBe(false);
      expect(handleIds.some(id=>outputs.includes(id))).toBe(false);
    }
  });
});
