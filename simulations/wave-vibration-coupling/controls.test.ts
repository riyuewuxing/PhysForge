import {describe,it,expect} from 'vitest';
import {visibleControlHandles} from '@physforge/sim-sdk';
import {waveVibrationCouplingPlugin as plugin} from './plugin.js';
import {createInitialState,evaluateTransverseWave,evaluateStandingWave,computeWaveSpeed,computeObservables,type WaveCouplingParams} from './engine.js';
const base:WaveCouplingParams={mode:'transverse',amplitude:.6,frequency:.8,wavelength:2.4,direction:'right',causalFront:false,probeX:1.5,probeY:0,sourceSeparation:3.6,phaseDiffDeg:0,sourceSpeedRatio:.45};
const handles=(p:WaveCouplingParams,t=0)=>plugin.getControlHandles!({...createInitialState(p),t},p);
const get=(p:WaveCouplingParams,id:string)=>handles(p).find(h=>h.id===id)!;
describe('W01 direct physical controls',()=>{
 it('rejects both coordinates as one transaction on every W01 point/shape/source handle',()=>{
   const ids=new Set<string>();
   for(const mode of ['transverse','standing','interference','doppler'] as const){
     const p={...base,mode};
     for(const h of handles(p)){
       ids.add(h.id);
       for(const n of [Number.NaN,Number.POSITIVE_INFINITY,Number.NEGATIVE_INFINITY]){
         expect(h.onDrag({x:.7,y:n}),mode+':'+h.id+' invalid y').toEqual({});
         expect(h.onDrag({x:n,y:.3}),mode+':'+h.id+' invalid x').toEqual({});
       }
       const values=Object.values(h.onDrag(h.position));
       expect(values.length).toBeGreaterThan(0);
       expect(values.every(v=>typeof v==='number'&&Number.isFinite(v))).toBe(true);
     }
   }
   expect([...ids].sort()).toEqual(['wave-amplitude','wave-probe','wave-source-left','wave-source-right','wave-wavelength']);
 });
 it('anchors both controls to real initial extrema for right, left and standing waves',()=>{
   for(const p of [base,{...base,direction:'left' as const},{...base,mode:'standing' as const}]){
     const a=get(p,'wave-amplitude'),w=get(p,'wave-wavelength');
     const fn=p.mode==='standing'?evaluateStandingWave:evaluateTransverseWave;
     expect(fn(a.position.x,0,p).y).toBeCloseTo(a.position.y,12);
     expect(fn(w.position.x,0,p).y).toBeCloseTo(w.position.y,12);
     expect(a.onDrag(a.position)).toEqual({amplitude:p.amplitude});
     expect(w.onDrag(w.position)).toEqual({wavelength:p.wavelength});
     const n={...p,amplitude:Number(a.onDrag({x:a.position.x,y:(p.mode==='standing'?2:1)*.95}).amplitude)};
     expect(n.amplitude).toBe(.95);
     expect(w.onDrag({x:w.position.x/p.wavelength*3.2,y:w.position.y})).toEqual({wavelength:3.2});
     expect(computeWaveSpeed({...p,wavelength:3.2})).toBeCloseTo(3.2*p.frequency,12);
   }
 });
 it('clamps and snaps initial-shape edits; hides them for causal startup, advancing state, and hidden waveform',()=>{
   expect(get(base,'wave-amplitude').onDrag({x:0,y:-9})).toEqual({amplitude:0});
   expect(get(base,'wave-amplitude').onDrag({x:0,y:9})).toEqual({amplitude:1.2});
   expect(get(base,'wave-wavelength').onDrag({x:9,y:0})).toEqual({wavelength:.5});
   expect(get(base,'wave-wavelength').onDrag({x:-9,y:0})).toEqual({wavelength:4});
   for(const hs of [handles({...base,causalFront:true}),handles(base,.1),visibleControlHandles(handles(base),new Set(['probeParticle']))])expect(hs.map(h=>h.id)).toEqual(['wave-probe']);
   expect(visibleControlHandles(handles(base),new Set(['waveform'])).map(h=>h.id)).toEqual(['wave-amplitude','wave-wavelength']);
 });
 it('moves both coherent sources symmetrically by editing the actual separation',()=>{
   const p={...base,mode:'interference' as const,probeX:0,probeY:1.4};
   const r=get(p,'wave-source-right'),l=get(p,'wave-source-left');
   expect(r.position).toEqual({x:1.8,y:0});expect(l.position).toEqual({x:-1.8,y:0});
   expect(r.onDrag({x:2.5,y:9})).toEqual({sourceSeparation:5});
   expect(l.onDrag({x:-1.2,y:9})).toEqual({sourceSeparation:2.4});
   expect(r.onDrag({x:-1,y:0})).toEqual({sourceSeparation:1});
   const q={...p,sourceSeparation:5};expect(computeObservables(createInitialState(q),q).signedPathDifference).toBeCloseTo(0,12);
 });
});
