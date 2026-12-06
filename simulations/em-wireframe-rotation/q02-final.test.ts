import { describe, expect, it } from 'vitest';
import { wireframePresets } from './presets.js';
import { computeFluxAndCuttingFactor, computeObservables, createInitialState, stepWireframeRotation } from './engine.js';
import type { WireframeParams } from './engine.js';

const byId = new Map(wireframePresets.map((preset)=>[preset.id,preset]));
const ids=[
  'dual-opposite-field-2x-emf',
  'triangle-loop-linear-emf',
  'rotating-rod-cutting',
  'faraday-copper-disk',
  'wireframe-offgrid-flux',
  'disk-driven-power',
  'disk-reverse-drive',
  'circle-gradient-flux'
] as const;
const wireDefaults: WireframeParams = {
  mode: 'wireframe-gravity-fall', loopShape: 'square', fieldProfile: 'dual-opposite',
  magneticB: 1.5, loopSizeL: 0.8, zoneHeightH: 1.0, massM: 0.5, resistanceR: 1.0,
  initialVy: 2.0, omegaRadS: 4.0, gravityEnabled: true
};
function completeParams(p: Partial<WireframeParams>): WireframeParams {
  // Match the plugin parameter-schema defaults before applying partial preset overrides.
  const merged = { ...wireDefaults, ...p } as WireframeParams;
  const modes = merged.mode === 'wireframe-gravity-fall' || merged.mode === 'rotating-rod' || merged.mode === 'faraday-disk';
  const shapes = merged.loopShape === 'square' || merged.loopShape === 'triangle' || merged.loopShape === 'circle';
  const profiles = merged.fieldProfile === 'single-zone' || merged.fieldProfile === 'dual-opposite' || merged.fieldProfile === 'linear-gradient';
  const numbers = [merged.magneticB, merged.loopSizeL, merged.zoneHeightH, merged.massM, merged.resistanceR, merged.initialVy, merged.omegaRadS];
  if (!modes || !shapes || !profiles || numbers.some(v => !Number.isFinite(v)) || typeof merged.gravityEnabled !== 'boolean') {
    throw new Error('assigned E05 preset has incomplete/non-finite classroom parameters after schema defaults');
  }
  return merged;
}
const preset=(id:typeof ids[number]): WireframeParams=>{
  const value=byId.get(id);
  if(!value)throw new Error('missing assigned E05 preset '+id);
  return completeParams(value.params);
};
const close=(actual:number,expected:number,digits=8)=>expect(actual).toBeCloseTo(expected,digits);
const overlap=(a:number,b:number,lo:number,hi:number)=>Math.max(0,Math.min(b,hi)-Math.max(a,lo));
function independentSquare(y:number,p:ReturnType<typeof preset>){
  const L=p.loopSizeL,H=p.zoneHeightH,top=y+L/2,bottom=y-L/2;
  if(p.fieldProfile==='dual-opposite'){
    const plus=overlap(bottom,top,-H,0),minus=overlap(bottom,top,-2*H,-H);
    const flux=p.magneticB*L*(plus-minus);
    const field=(x:number)=>x>0||x< -2*H?0:x> -H?p.magneticB:-p.magneticB;
    return {flux,gradient:L*(field(top)-field(bottom))};
  }
  const area=overlap(bottom,top,-H,0);
  const field=(x:number)=>x>0||x< -H?0:p.magneticB;
  return {flux:p.magneticB*L*area,gradient:L*(field(top)-field(bottom))};
}
function independentCircleFlux(y:number,p:ReturnType<typeof preset>){
  const r=p.loopSizeL/2,loY=Math.max(y-r,-2*p.zoneHeightH),hiY=Math.min(y+r,0);
  if(hiY<=loY)return 0;
  // Integrate after y_world=y+r sin(theta), making the circular chord density smooth at both ends.
  const lo=Math.asin(Math.max(-1,Math.min(1,(loY-y)/r))),hi=Math.asin(Math.max(-1,Math.min(1,(hiY-y)/r))),n=256,h=(hi-lo)/n;
  const density=(theta:number)=>2*r*r*Math.cos(theta)**2*p.magneticB*(1-(y+r*Math.sin(theta))/(2*p.zoneHeightH));
  let sum=density(lo)+density(hi);
  for(let i=1;i<n;i++)sum+=(i%2?4:2)*density(lo+h*i);
  return sum*h/3;
}

describe('Q02 E05 assigned classroom presets',()=>{
  it('has exactly the eight assigned presets',()=>{
    expect(wireframePresets.map(p=>p.id)).toEqual(ids);
    expect(new Set(wireframePresets.map(p=>p.id)).size).toBe(8);
  });

  it('matches independent signed field-overlap oracles for the rectangular boundary cases',()=>{
    for(const id of ['dual-opposite-field-2x-emf','wireframe-offgrid-flux'] as const){
      const p=preset(id);
      for(const y of [0.65,0.3,-0.2,-0.75,-1.2]){
        const actual=computeFluxAndCuttingFactor(y,p),want=independentSquare(y,p);
        close(actual.fluxWb,want.flux,8);
        close(actual.dPhiDy,want.gradient,8);
      }
    }
    const p=preset('dual-opposite-field-2x-emf'),s=createInitialState(p),result=stepWireframeRotation(s,p,1.4);
    const o=computeObservables(result.nextState,p);
    expect(result.nextState.events.length).toBeGreaterThanOrEqual(2);
    expect(result.nextState.events.every(e=>Number.isFinite(e.time)&&e.time>0)).toBe(true);
    close(o.energyResidualJ!,0,5);
    expect(o.jouleHeatJ).toBeGreaterThan(0);
  });

  it('matches the independent circular-gradient flux, signed gradient, and evolving energy budget',()=>{
    const p=preset('circle-gradient-flux'),r=p.loopSizeL/2;
    for(const y of [-0.6,-0.9,-0.2]){
      const actual=computeFluxAndCuttingFactor(y,p);
      close(actual.fluxWb,independentCircleFlux(y,p),6);
      if(y===-0.6)close(actual.dPhiDy,-p.magneticB/(2*p.zoneHeightH)*Math.PI*r*r,8);
      else{
        const eps=1e-5;
        const derivative=(independentCircleFlux(y+eps,p)-independentCircleFlux(y-eps,p))/(2*eps);
        close(actual.dPhiDy,derivative,5);
      }
    }
    const s=createInitialState(p),next=stepWireframeRotation(s,p,0.6).nextState,o=computeObservables(next,p);
    close(o.fluxWb!,independentCircleFlux(next.centerY,p),5);
    close(o.energyResidualJ!,0,4);
    expect(next.events.length).toBeGreaterThan(0);
  });

  it('keeps shape-specific fall physics and rotational emf, torque, flux, and power signs separate',()=>{
    const tri=preset('triangle-loop-linear-emf'),t0=createInitialState(tri),tf=stepWireframeRotation(t0,tri,0.45).nextState,to=computeObservables(tf,tri);
    close(to.energyResidualJ!,0,4);
    expect(tf.events.length).toBeGreaterThan(0);

    for(const id of ['rotating-rod-cutting','faraday-copper-disk','disk-driven-power','disk-reverse-drive'] as const){
      const p=preset(id),s=createInitialState(p),initial=computeObservables(s,p),next=stepWireframeRotation(s,p,0.8).nextState,o=computeObservables(next,p);
      const c=0.5*p.magneticB*p.loopSizeL**2,emf=c*p.omegaRadS,current=emf/p.resistanceR,power=emf*current;
      close(initial.emfV!,emf,10);close(initial.currentA!,current,10);
      close(initial.drivePowerW!,power,10);close(o.emfV!,emf,10);
      close(o.currentA!,current,10);close(o.emTorqueNm!,-c*current,10);
      close(o.drivePowerW!,power,10);close(o.driveWorkJ!,power*0.8,8);
      close(o.jouleHeatJ!,power*0.8,8);close(o.energyResidualJ!,0,12);
      if(p.mode==='faraday-disk')close(o.fluxWb!,p.magneticB*Math.PI*p.loopSizeL**2,10);
      else expect('fluxWb' in o).toBe(false);
    }
    const p=preset('disk-reverse-drive'),reverse=computeObservables(stepWireframeRotation(createInitialState(p),p,0.4).nextState,p);
    expect(reverse.emfV).toBeLessThan(0);
    expect(reverse.emTorqueNm).toBeGreaterThan(0);
    expect(reverse.drivePowerW).toBeGreaterThan(0);
  });
});
