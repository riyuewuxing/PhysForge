import {resolvePluginParams} from '@physforge/sim-sdk';
import {describe,expect,it} from 'vitest';
import {createInitialState,stepAcGeneratorRms,type AcGeneratorParams} from './engine.js';
import {emAcGeneratorRmsPlugin as plugin} from './plugin.js';

const stock='half-wave-rectifier-rms';
function params(id=stock){
 const preset=plugin.presets.find(p=>p.id===id);
 if(!preset)throw new Error('required waveform stock '+id);
 return resolvePluginParams(plugin.paramSchema,preset.params);
}
function formulas(p:AcGeneratorParams,t=0){
 const s=stepAcGeneratorRms(createInitialState(p),p,t).nextState;
 const f=plugin.formatFormulas?.(s,p);
 if(!f)throw new Error('required E07 formula');
 return {s,f};
}
function print(p:AcGeneratorParams){
 const f=plugin.exportDiagramIR?.(createInitialState(p),p);
 if(!f)throw new Error('required E07 worksheet');
 return f;
}

describe('E07 half-wave stock classroom display',()=>{
 it('states clipping, not a full-wave flip, and gives the half-wave RMS and period on the actual load',()=>{
  const p=params(), positive=formulas(p,.125), negative=formulas(p,.375);
  expect(positive.s.sourceEmfV).toBeCloseTo(4*Math.PI,12);
  expect(positive.s.uInstV).toBeCloseTo(positive.s.sourceEmfV,12);
  expect(negative.s.sourceEmfV).toBeCloseTo(-4*Math.PI,12);
  expect(negative.s.uInstV).toBe(0);
  expect(negative.s.pInstW).toBe(0);
  expect(negative.s.uRmsV).toBeCloseTo(2*Math.PI,12);
  expect(negative.f[0]?.label).toContain('负半截止');
  expect(negative.f[0]?.latex).toContain('u=\\max(0,e)');
  expect(negative.f[0]?.latex).toContain('T_u=T');
  expect(negative.f[1]?.latex).toContain('=\\frac{E_m}{2}');
  expect(negative.f[2]?.substitutedLatex).toContain('u=0.00');
 });
 it('does not ascribe a finite fundamental period to a static zero load',()=>{
  const p=params();
  for(const q of [{...p,magneticB:0},{...p,freqHz:0}]){
   const {s,f}=formulas(q);
   expect(s.uRmsV).toBe(0);
   expect(f[0]?.latex).toContain('u=\\max(0,e)');
   expect(f[0]?.latex).not.toContain('T_u=');
  }
 });
 it('prints the ideal law and human-readable units without changing the five geometric paths',()=>{
  const ir=print(params()), notes=ir.primitives.filter(x=>x.kind==='text'||x.kind==='mathLabel').map(x=>x.text);
  expect(notes).toContain('理想半波整流 · u = max(0, e) · u/V');
  expect(notes).toContain('Uᵣₘₛ = 6.28 V');
  expect(notes.every(x=>!x.includes('\\mathrm')&&!x.includes('\\rm'))).toBe(true);
  expect(ir.primitives.filter(x=>x.kind==='polyline').map(x=>x.points.length)).toEqual([81,81,81,81,5]);
 });
 it('keeps the independently signed sine and full-wave equations and print contrast separate',()=>{
  const p=params('full-wave-rectifier-rms'), full=formulas(p,.375), sine=formulas(params('sine-ac-neutral-plane'),.375);
  expect(full.f[0]?.latex).toContain('u=\\left|e\\right|');
  expect(full.f[0]?.latex).toContain('T_u=\\tfrac{T}{2}');
  expect(sine.f[0]?.latex).not.toContain('\\max');
  expect(sine.s.uInstV).toBeLessThan(0);
  expect(print(p).primitives.some(x=>x.kind==='mathLabel'&&x.text==='Uᵣₘₛ = 8.89 V')).toBe(true);
 });
});
