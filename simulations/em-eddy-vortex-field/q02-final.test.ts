import { describe, expect, it } from 'vitest';
import { eddyVortexPresets } from './presets.js';
import { computeClosedLoopCirculation, computeObservables, createInitialState, stepEddyVortex } from './engine.js';
import type { EddyVortexParams } from './engine.js';

const byId = new Map(eddyVortexPresets.map((preset) => [preset.id, preset]));
const ids = [
  'betatron-vortex-acceleration',
  'eddy-solid-vs-slotted-pendulum',
  'outer-region-1overr-decay',
  'vortex-negative-charge',
  'vortex-neutral-crossing',
  'vortex-zero-ramp',
  'eddy-zero-damping'
] as const;
const eddyDefaults: EddyVortexParams = {
  mode: 'betatron-vortex', cylinderRadiusR: 1.2, bDotRate: 1.5, bField0: 1.0,
  particleChargeRatio: 1.6, particleInitRadius: 0.9, pendulumLengthL: 1.0,
  solidDampingGamma: 2.2, slottedDampingGamma: 0.06, initialAngleDeg: 35
};
function completeParams(p: Partial<EddyVortexParams>): EddyVortexParams {
  // Match the plugin parameter-schema defaults before applying partial preset overrides.
  const merged = { ...eddyDefaults, ...p } as EddyVortexParams;
  const modes = merged.mode === 'betatron-vortex' || merged.mode === 'eddy-damping-compare';
  const numbers = [merged.cylinderRadiusR, merged.bDotRate, merged.bField0, merged.particleChargeRatio,
    merged.particleInitRadius, merged.pendulumLengthL, merged.solidDampingGamma, merged.slottedDampingGamma, merged.initialAngleDeg];
  if (!modes || numbers.some(v => !Number.isFinite(v))) {
    throw new Error('assigned E06 preset has incomplete/non-finite classroom parameters after schema defaults');
  }
  return merged;
}
const preset = (id: typeof ids[number]): EddyVortexParams => {
  const value = byId.get(id);
  if (!value) throw new Error('missing assigned E06 preset '+id);
  return completeParams(value.params);
};
const close = (actual:number, expected:number, digits=8) => expect(actual).toBeCloseTo(expected,digits);

describe('Q02 E06 assigned classroom presets',()=>{
  it('has exactly seven unique assigned presets and no out-of-scope preset was added',()=>{
    expect(eddyVortexPresets.map(p=>p.id)).toEqual(ids);
    expect(new Set(eddyVortexPresets.map(p=>p.id)).size).toBe(7);
  });

  it('keeps inner and outer vortex-field laws, signed charge, zero ramp, and circulation independent',()=>{
    for (const id of ['betatron-vortex-acceleration','vortex-negative-charge'] as const) {
      const p=preset(id),s=createInitialState(p),o=computeObservables(s,p);
      const expectedEy=-p.bDotRate*p.particleInitRadius/2;
      close(o.Ex!,0);close(o.Ey!,expectedEy);
      close(o.bLocal!,p.bField0);
      close(o.specificKineticEnergy!,0.18);
      const stepped=stepEddyVortex(s,p,0.2).nextState;
      const after=computeObservables(stepped,p);
      close(after.specificEnergyResidual!,0,6);
      expect(Math.sign(after.specificElectricWork!)).toBe(Math.sign(p.particleChargeRatio));
    }
    const outer=preset('outer-region-1overr-decay'),s=createInitialState(outer),o=computeObservables(s,outer);
    const expected=-outer.bDotRate*outer.cylinderRadiusR**2/(2*outer.particleInitRadius);
    close(o.Ey!,expected,10);close(o.Ex!,0);close(o.bLocal!,0);
    const {lineIntegral,negDPhiDt}=computeClosedLoopCirculation(0.7*1.2,1.2,1.5);
    close(lineIntegral,-1.5*Math.PI*(0.7*1.2)**2,10);
    close(lineIntegral,negDPhiDt,10);

    const zero=preset('vortex-zero-ramp'),z0=createInitialState(zero),z=stepEddyVortex(z0,zero,0.55).nextState;
    const w=zero.particleChargeRatio*zero.bField0,t=z.t;
    close(z.px,zero.particleInitRadius+0.6*(Math.cos(w*t)-1)/w,8);
    close(z.py,-0.6*Math.sin(w*t)/w,8);
    close(computeObservables(z,zero).specificKineticEnergy!,0.18,8);
    close(z.specificElectricWork,0,12);
  });

  it('records the exact neutral straight-line boundary exit and keeps the outer field interpretation',()=>{
    const p=preset('vortex-neutral-crossing'),s=createInitialState(p),dt=2;
    const result=stepEddyVortex(s,p,dt),o=computeObservables(result.nextState,p);
    const exit=Math.sqrt(p.cylinderRadiusR**2-p.particleInitRadius**2)/0.6;
    const event=result.events.find(e=>e.id.startsWith('vortex-boundary-exit-'));
    expect(event).toBeDefined();
    close(event!.time,exit,10);
    close(result.nextState.t,dt,10);
    close(result.nextState.px,p.particleInitRadius,10);
    close(result.nextState.py,-0.6*dt,10);
    expect(o.inCore).toBe(0);
    close(o.particleSpeed!,0.6,10);
    close(o.specificElectricWork!,0,12);
  });

  it('closes each damping energy ledger and leaves the two zero-damping trajectories identical',()=>{
    const p=preset('eddy-solid-vs-slotted-pendulum'),s=createInitialState(p),z=stepEddyVortex(s,p,3.1).nextState;
    const o=computeObservables(z,p),E0=9.8*p.pendulumLengthL*(1-Math.cos(p.initialAngleDeg*Math.PI/180));
    close(o.solidEnergySpecific!+o.solidHeatSpecific!,E0,5);
    close(o.slottedEnergySpecific!+o.slottedHeatSpecific!,E0,5);
    expect(o.solidHeatSpecific).toBeGreaterThan(o.slottedHeatSpecific!);
    expect(o.solidHeatSpecific).toBeGreaterThanOrEqual(0);
    expect(o.slottedHeatSpecific).toBeGreaterThanOrEqual(0);

    const q=preset('eddy-zero-damping'),q0=createInitialState(q),qf=stepEddyVortex(q0,q,1.4).nextState,qo=computeObservables(qf,q);
    close(qf.solidTheta,qf.slottedTheta,12);
    close(qf.solidOmega,qf.slottedOmega,12);
    close(qo.solidHeatSpecific!,0,12);
    close(qo.slottedHeatSpecific!,0,12);
    close(qo.solidEnergySpecific!,qo.solidEnergySpecific!+qo.solidHeatSpecific!,10);
  });
});
