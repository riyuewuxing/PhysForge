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

  it('keeps Bohr physical anchors fixed while placing compact owner chips below the science caption',()=>{
    const p=getPreset('bohr-balmer-ensemble-vs-single');
    const ordinary=modernRutherfordBohrPlugin.getDirectScalarGroups!(p);
    const compact=modernRutherfordBohrPlugin.getDirectScalarGroups!(p,
      {width:390,height:844,dpr:1,scale:1,offsetX:0,offsetY:0});
    type OwnerLane={x:number;y:number;top:number;bottom:number;editorWidth?:number};
    const lanes=compact.map(group=>(group as typeof group & {ownerLane?:OwnerLane}).ownerLane);
    expect(lanes).toHaveLength(2);
    expect(compact.map(group=>group.position)).toEqual(ordinary.map(group=>group.position));
    const emission=lanes[0],probeKind=lanes[1];
    if(!emission||!probeKind)throw new Error('compact owner-lane fit was not returned');
    expect(emission).toMatchObject({x:12,top:expect.any(Number),bottom:844});
    expect(probeKind).toMatchObject({x:252,top:emission.top,bottom:844});
    for(const lane of [emission,probeKind]){
      expect(lane.bottom-lane.top).toBeGreaterThanOrEqual(132);
      expect(lane.bottom-lane.top).toBeLessThanOrEqual(174);
      expect(lane.editorWidth).toBeGreaterThanOrEqual(200);
      expect(lane.editorWidth).toBeLessThanOrEqual(218);
      // DirectScalarControls' first candidate is at (x+12,y-15), leaving
      // a 15px gap before the scrollable editor starts at lane.top.
      expect(lane.y-15+30).toBeLessThan(lane.top);
    }
    const triggerRects=lanes.map(lane=>({left:lane.x+12,right:lane.x+12+114}));
    expect(triggerRects[0].right).toBeLessThan(triggerRects[1].left);
    const desktop=modernRutherfordBohrPlugin.getDirectScalarGroups!(p,
      {width:1280,height:720,dpr:1,scale:1,offsetX:0,offsetY:0});
    expect(desktop.map(group=>(group as typeof group & {ownerLane?:OwnerLane}).ownerLane))
      .toEqual([undefined,undefined]);
    const tooShort=modernRutherfordBohrPlugin.getDirectScalarGroups!(p,
      {width:390,height:650,dpr:1,scale:1,offsetX:0,offsetY:0});
    expect(tooShort.map(group=>(group as typeof group & {ownerLane?:OwnerLane}).ownerLane))
      .toEqual([undefined,undefined]);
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
