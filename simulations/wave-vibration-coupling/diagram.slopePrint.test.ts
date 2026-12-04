import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { waveDiagramScene, waveExport } from './diagram.js';
import { createInitialState, stepWaveCoupling } from './engine.js';
import { waveVibrationCouplingPlugin as plugin } from './plugin.js';

const stockPreset=plugin.presets.find(p=>p.id==='transverse-slope-rule')!;
const stock=resolvePluginParams(plugin.paramSchema,stockPreset.params);
const oldPrimitives=(s:ReturnType<typeof createInitialState>,p:typeof stock)=>waveDiagramScene(s,p).filter(
  m=>m.primitive.kind!=='text'||!m.primitive.text.startsWith('屏幕热色')
).map(m=>m.primitive);

describe('W01 stock slope worksheet only',()=>{
  it('puts only the nine spatial ruler numerals and two amplitudes past the full physical envelope',()=>{
    for(const t of [0,.05,.46875,.7375,1.25,1.3791666666666667,4.3]){
      const q=stepWaveCoupling(createInitialState(stock),stock,t).nextState;
      const old=oldPrimitives(q,stock),got=waveExport(q,stock);
      expect(got.primitives).toHaveLength(old.length);
      expect(got.viewBox).toEqual({minX:-4.55,maxX:4.55,minY:-2.7,maxY:2.05});
      let ticks=0,amplitudes=0;
      for(const [i,p] of old.entries()){
        if(p.kind==='text'&&p.y===-.24&&p.text===String(p.x)&&Number.isInteger(p.x)){
          expect(got.primitives[i]).toEqual({...p,x:p.x===0 ? .12 : p.x,y:-.8});ticks++;
        }else if(p.kind==='text'&&p.x===-.34&&(p.text==='0.60'||p.text==='-0.60')){
          expect(got.primitives[i]).toEqual({...p,x:-4.25});amplitudes++;
        }else expect(got.primitives[i]).toEqual(p);
      }
      expect([ticks,amplitudes]).toEqual([9,2]);
      expect(got.metadata?.t).toBe(String(q.t));
    }
  });
  it('leaves each of the twelve other stock outputs and changed-probe/frequency variants on the exact old path',()=>{
    const others=plugin.presets.filter(p=>p.id!==stockPreset.id);
    expect(others).toHaveLength(12);
    const params=[...others.map(p=>resolvePluginParams(plugin.paramSchema,p.params)),{...stock,probeX:1.1},{...stock,frequency:.9}];
    for(const p of params)for(const t of [0,.05,1.25]){
      const q=stepWaveCoupling(createInitialState(p),p,t).nextState;
      expect(JSON.stringify(waveExport(q,p).primitives)).toBe(JSON.stringify(oldPrimitives(q,p)));
    }
  });
});
