import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {createInitialState,stepKinematicsChase} from './engine.js';
import {mechKinematicsChasePlugin as plugin} from './plugin.js';
import {kinematicsChasePresets as presets} from './presets.js';

const stock=resolvePluginParams(plugin.paramSchema,presets.find(x=>x.id==='catchup-acceleration')!.params);
const values=(a:readonly DiagramPrimitive[])=>a.flatMap(q=>
  q.kind==='mathLabel'?[q.text]:q.kind==='arrow'&&q.label?[q.label]:[]);
describe('M01 stock catchup worksheet notation',()=>{
  it('prints true positions and nonnegative distance before and after the ideal point encounter',()=>{
    const s=createInitialState(stock),v=stepKinematicsChase(s,stock,10.5).nextState;
    expect(v.xB-v.xA).toBeCloseTo(-10.25,10);
    expect(values(plugin.exportDiagramIR!(s,stock).primitives)).toEqual(['x(A)=0.00 m','x(B)=16.00 m','d=16.00 m','v(B)']);
    expect(values(plugin.exportDiagramIR!(v,stock).primitives)).toEqual(['x(A)=110.25 m','x(B)=100.00 m','d=10.25 m','v(A)','v(B)']);
    expect(plugin.formatFormulas!(v,stock).find(x=>x.id==='chase-eq')!.substitutedLatex).toContain('-10.250');
  });
  it('does not broaden the print guard to an edited catchup or an edited two-stop case',()=>{
    const c={...stock,xB0:17};
    for(const p of [c,{...resolvePluginParams(plugin.paramSchema,presets.find(x=>x.id==='both-braking-lock')!.params),xB0:36}]){
      const captions=values(plugin.exportDiagramIR!(createInitialState(p),p).primitives);
      expect(captions.some(s=>s.startsWith('|'+String.fromCharCode(92)+'Delta x|='))).toBe(true);
      expect(captions.some(s=>s.startsWith('d='))).toBe(false);
    }
  });
});
