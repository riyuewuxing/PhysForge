import { describe,it,expect } from 'vitest';
import { ensureRapierLoaded } from './rapierLoader.js';
import { computeObservables, createInitialState, cradleReadings, disposeSandbox, stepSandbox, type SandboxParams } from './engine.js';
import { mechFreeSandboxPlugin } from './plugin.js';

const p:SandboxParams={scenario:'newtons-cradle',gravity:9.8,restitution:1,friction:0,massRatio:1,inclineDeg:30,springK:20};

describe('horizontal chain: retain both the transfer and the genuine rail exit',()=>{
  it('uses the support and the leftmost rim, never an assumed contact event',async()=>{
    await ensureRapierLoaded();
    const s=createInitialState(p);
    try {
      for(const [x,expected] of [[2.9,-.35],[3.125,-.125],[3.25,0],[3.5,.25]] as const){
        const probe={...s,bodies:s.bodies.map(b=>b.id==='floor'?{...b,x:1,halfW:2}:b.id==='c3'?{...b,x,halfW:.25}:b)};
        expect(cradleReadings(probe).railClearanceM).toBeCloseTo(expected,12);
      }
      expect(cradleReadings(s).lastBallX).toBe(1);
    }finally{disposeSandbox(s);}
  });
  for(const gravity of [0,9.8])it('retains full 3 s evolution at g='+gravity,async()=>{
    await ensureRapierLoaded();
    const params={...p,gravity};
    let state=createInitialState(params);
    let post:{t:number;y:number;vy:number;vx:number}|undefined;
    let center=false,samples=0;
    try{
      for(let i=1;i<=720;i++){
        const step=stepSandbox(state,params,1/240);
        state=step.nextState;
        if(step.halt||!state.rapierActive)throw Error('chain terminated or WASM unavailable');
        const o=computeObservables(state,params),r=cradleReadings(state);
        if(i===192){
          expect(o.totalMomentumX).toBeCloseTo(3,2);
          expect(o.kineticEnergy).toBeCloseTo(4.5,2);
          expect(r.lastBallVx).toBeCloseTo(3,2);
        }
        if(r.railOffsetM>0&&r.railClearanceM<0)center=true;
        if(r.railClearanceM>0){
          post??={t:state.t,y:r.lastBallY,vy:r.lastBallVy,vx:r.lastBallVx};
          const tau=state.t-post.t;
          if(Math.abs(r.lastBallVy-post.vy+gravity*tau)>.001||
             Math.abs(r.lastBallVx-post.vx)>.001||
             Math.abs(r.lastBallY-post.y-tau*(post.vy-gravity*tau/2))>.008)
            throw Error('departed from free flight '+state.t);
          samples++;
        }
      }
      expect(center).toBe(true);
      expect(samples).toBeGreaterThan(180);
      expect(state.t).toBeCloseTo(3,10);
      const end=computeObservables(state,params);
      expect(end.lastBallVy).toBeCloseTo(state.bodies.find(b=>b.id==='c3')!.vy,10);
      expect(end.mechanicalEnergyJ).toBeCloseTo(end.kineticEnergy!+end.potentialEnergy!,10);
      expect(Math.abs(end.mechanicalEnergyJ!-state.initialEnergy)).toBeLessThan(.07);
      if(gravity>0)expect(end.potentialEnergy!).toBeLessThan(0);
      else expect(end.lastBallVy).toBeCloseTo(0,8);
      const formulas=mechFreeSandboxPlugin.formatFormulas!(state,params);
      expect(formulas.some(f=>f.id==='cradle-components'&&f.substitutedLatex?.includes(end.lastBallVy!.toFixed(2)))).toBe(true);
      expect(formulas.some(f=>f.id==='cradle-energy'&&f.substitutedLatex?.includes(end.mechanicalEnergyJ!.toFixed(3)))).toBe(true);
    }finally{disposeSandbox(state);}
  });
});
