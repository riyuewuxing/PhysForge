import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { modernRutherfordBohrPlugin } from './plugin.js';
import { rutherfordBohrPresets } from './presets.js';
import {
  checkInvariants,
  createInitialState,
  solveBohrTransitions,
  stepRutherfordBohr
} from './engine.js';

function getPreset(id:string){
  const row=rutherfordBohrPresets.find(p=>p.id===id);
  if(!row)throw new Error('missing N02 preset '+id);
  return resolvePluginParams(modernRutherfordBohrPlugin.paramSchema,row.params);
}

describe('N02 mode-local inputs and initial-condition safety',()=>{
  it('exposes only independent Rutherford inputs locally; b stays on its existing signed physical rail',()=>{
    const p=getPreset('rutherford-gold-foil-scatter'),groups=modernRutherfordBohrPlugin.getDirectScalarGroups!(p);
    expect(groups.map(g=>g.id)).toEqual(['n02-rutherford-alpha','n02-rutherford-target']);
    expect(groups[0]).toMatchObject({keys:['alphaEnergyMev'],requiredLayer:'main'});
    expect(groups[1]).toMatchObject({keys:['targetZ'],requiredLayer:'main'});
    const activeFields=new Set(modernRutherfordBohrPlugin.getParamFields!(p).map(f=>f.key));
    for(const group of groups)for(const key of group.keys)expect(activeFields.has(key)).toBe(true);
    const localKeys=groups.flatMap(g=>g.keys);
    expect(localKeys).not.toContain('impactParamFm'); // already a signed geometry rail
    expect(localKeys.some(key=>['analyticalAngleDeg','rutherfordAngleDeg','minDistanceFm','forceN'].includes(key))).toBe(false);
    const initial=createInitialState(p);
    expect(modernRutherfordBohrPlugin.getControlHandles!(initial,p).map(h=>h.id)).toEqual(['impact-param-b']);
  });

  it('gates initial Rutherford edits to t=0 so dragging cannot silently reconstruct a running trajectory',()=>{
    const p=getPreset('rutherford-gold-foil-scatter'),initial=createInitialState(p);
    expect(initial.mode).toBe('rutherford');
    expect(modernRutherfordBohrPlugin.getControlHandles!(initial,p)).toHaveLength(1);
    const advanced=stepRutherfordBohr(initial,p,.05).nextState;
    expect(advanced.t).toBeGreaterThan(0);
    expect(modernRutherfordBohrPlugin.getControlHandles!(advanced,p)).toEqual([]);
    expect(modernRutherfordBohrPlugin.getControlHandles!(initial,{...p,mode:'bohr'})).toEqual([]);
    expect(checkInvariants(advanced,initial,p).every(v=>v.passed)).toBe(true);
  });

  it('keeps Bohr level/population and probe-type controls local while probe energy remains on its existing rail',()=>{
    const p=getPreset('bohr-balmer-ensemble-vs-single'),groups=modernRutherfordBohrPlugin.getDirectScalarGroups!(p);
    expect(groups.map(g=>g.id)).toEqual(['n02-bohr-emission','n02-bohr-probe-kind']);
    expect(groups[0]).toMatchObject({keys:['excitedLevelN','populationMode'],requiredLayer:'main'});
    expect(groups[1]).toMatchObject({keys:['probeKind'],requiredLayer:'main'});
    const activeFields=new Set(modernRutherfordBohrPlugin.getParamFields!(p).map(f=>f.key));
    for(const group of groups)for(const key of group.keys)expect(activeFields.has(key)).toBe(true);
    expect(groups.flatMap(g=>g.keys)).not.toContain('probeEnergyEv'); // existing energy rail is the input
    const handles=modernRutherfordBohrPlugin.getControlHandles!(createInitialState(p),p);
    expect(handles.map(h=>h.id)).toEqual(['probe-energy']);
    expect(handles[0]?.requiredLayer).toBe('main');
    expect(handles[0]?.onDrag({x:Number.NaN,y:0})).toEqual({});
    expect(modernRutherfordBohrPlugin.getControlHandles!(createInitialState(p),{...p,probeEnergyEv:NaN})).toEqual([]);
    const single=solveBohrTransitions({...p,populationMode:'single-atom'});
    const ensemble=solveBohrTransitions(p);
    expect(ensemble.spectralLines).toHaveLength(15);
    expect(single.spectralLines).toHaveLength(single.maxSingleAtomLines);
    expect(single.spectralLines).toHaveLength(5);
  });

  it('preserves photon-resonance versus electron-threshold semantics for the same 12.5 eV probe',()=>{
    const p=getPreset('bohr-photon-vs-electron-excitation');
    const photon=solveBohrTransitions({...p,probeKind:'photon',probeEnergyEv:12.5});
    const electron=solveBohrTransitions({...p,probeKind:'electron',probeEnergyEv:12.5});
    expect(photon.excitationAccepted).toBe(false);
    expect(photon.transmittedPhotonEv).toBe(12.5);
    expect(electron.excitationAccepted).toBe(true);
    expect(electron.reachedLevel).toBe(3);
    expect(electron.residualElectronEv).toBeCloseTo(0.4111111111111111,12);
    expect(checkInvariants(createInitialState({...p,probeKind:'photon',probeEnergyEv:12.5}),undefined,{...p,probeKind:'photon',probeEnergyEv:12.5}).every(v=>v.passed)).toBe(true);
    expect(checkInvariants(createInitialState({...p,probeKind:'electron',probeEnergyEv:12.5}),undefined,{...p,probeKind:'electron',probeEnergyEv:12.5}).every(v=>v.passed)).toBe(true);
  });
});
