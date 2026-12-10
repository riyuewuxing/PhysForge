import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {computeLcNaturalOmega,computeImpedanceSummary,createInitialState} from './engine.js';
import {driveOmegaFromWorldX,driveOmegaNativeRange,emLcRlcOscillationPlugin as model} from './plugin.js';
const world=(w:number)=>-2.6+5.2*(w-1)/34;
describe('E09 originals remain analytically exact through native drive controls',()=>{
 it.each([['rlc-series-resonance-peak',1],['lc-lossless-resonance',3],['lc-zero-excitation',4]] as const)('%s: keyboard-compatible exact range and physically distinct response', (key, response)=>{
   const preset=model.presets.find(p=>p.id===key)!;
   const p=resolvePluginParams(model.paramSchema,preset.params),w=computeLcNaturalOmega(p);
   expect(p.driveOmega).toBe(1/Math.sqrt(.25*.1));expect(p.driveOmega).toBe(w);
   const f=model.getParamFields!(p).find(x=>x.key==='driveOmega')!;
   if(f.kind!=='number')throw new Error('expected native numeric control');
   expect(f.label).toContain('ω = ω₀');expect(f.step).toBe(.1);
   for(const n of [w,w-.1,w+.1]){const q=driveOmegaNativeRange(n),k=(n-q.min)/q.step;expect(k).toBeCloseTo(Math.round(k),10);}
   expect(computeImpedanceSummary(p).responseKind).toBe(response);
   const h=model.getControlHandles!(createInitialState(p),p)[0]!;
   expect(h.requiredLayer).toBe('phasorPlot');expect(h.position.x).toBeCloseTo(world(w),12);
   expect(h.onDrag({x:world(4),y:-2.18})).toEqual({driveOmega:4});
   const back=h.onDrag({x:world(w+.04),y:-2.18});
   expect(back).toEqual({driveOmega:w});expect(computeImpedanceSummary({...p,...back}).responseKind).toBe(response);
   if(response!==1)expect(computeImpedanceSummary(p).referenceCurrentPeak).toBeUndefined();
 });
 it('preserves ordinary grid, actual original endpoints and manually set absolute ω when L/C changes',()=>{
   expect(driveOmegaNativeRange(4)).toEqual({min:1,max:35,step:.1});
   expect(driveOmegaFromWorldX(-3,4,1.05)).toBe(1);
   expect(driveOmegaFromWorldX(3,4,34.95)).toBe(35);
   expect(driveOmegaFromWorldX(world(4.18),4,80)).toBe(4.2);
   expect(driveOmegaFromWorldX(NaN,4,6)).toBe(4);
   const stock=model.presets.find(x=>x.id==='rlc-series-resonance-peak')!;
   const p=resolvePluginParams(model.paramSchema,stock.params);
   const after={...p,inductanceH:.30};
   expect(after.driveOmega).toBe(p.driveOmega);
   expect(computeLcNaturalOmega(after)).not.toBe(p.driveOmega);
   const h=model.getControlHandles!(createInitialState(after),after)[0]!;
   const w=computeLcNaturalOmega(after);
   expect(h.onDrag({x:world(w),y:-2.18})).toEqual({driveOmega:w});
 });
});
