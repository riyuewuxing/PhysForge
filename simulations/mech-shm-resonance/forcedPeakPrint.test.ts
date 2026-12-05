import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {mechShmResonancePlugin as plugin} from './plugin.js';
import {shmResonancePresets} from './presets.js';
import {createInitialState,stepShmResonance} from './engine.js';

const ordered=shmResonancePresets.find(q=>q.id==='forced-resonance-peak')!;
const p=resolvePluginParams(plugin.paramSchema,ordered.params);
const s0=createInitialState(p);
describe('M11 exact forced stock: correct signed worksheet and separate analytic reference',()=>{
  it('keeps the original physical support, rod and bob and aligns the arc with both rays',()=>{
    for(const s of [s0,stepShmResonance(s0,p,1).nextState]){
      const ir=plugin.exportDiagramIR!(s,p),line=ir.primitives.flatMap(q=>q.kind==='line'&&!q.dashed&&q.x1===0?[q]:[])[0]!;
      expect([line.x2,line.y2]).toEqual([p.lengthL*Math.sin(s.theta),-p.lengthL*Math.cos(s.theta)]);
      const arc=ir.primitives.flatMap(q=>q.kind==='arc'?[q]:[])[0]!;
      expect(arc.startAngle).toEqual(-Math.PI/2);expect(arc.endAngle-arc.startAngle).toBeCloseTo(s.theta,12);
      const text=ir.primitives.flatMap(q=>q.kind==='mathLabel'?[q.text]:[]);
      expect(text[0]).toContain('实际摆角');
      expect(text[2]).toBe('驱动 ωd = 3.065 rad/s');
      expect(text[3]).toBe('线性特解 A = 0.287 rad（非实测）');
      expect(text.every(q=>!q.includes('\\'))).toBe(true);
    }
  });
  it('places the physical 3.065 rad/s stock exactly on the only applicable input grid',()=>{
    const field=plugin.paramSchema.find(q=>q.key==='driveOmega');
    expect(field?.kind).toBe('number');if(field?.kind!=='number')throw Error('missing range');
    expect(field.step).toBe(.005);
    expect((p.driveOmega-field.min!)/field.step!).toBeCloseTo(513,12);
    expect(p.driveOmega).toBe(3.065);
    for(const item of shmResonancePresets){
      const q=resolvePluginParams(plugin.paramSchema,item.params);
      expect(plugin.getParamFields!(q).some(f=>f.key==='driveOmega')).toBe(q.mode==='forced-resonance');
    }
  });
  it('omits only the true zero arc and leaves custom driving on its previous export',()=>{
    const q=plugin.exportDiagramIR!({...s0,theta:0},p);
    expect(q.primitives.some(x=>x.kind==='arc'||x.kind==='arcAngle')).toBe(false);
    const custom={...p,driveOmega:3.15};
    expect(plugin.exportDiagramIR!(createInitialState(custom),custom).primitives.some(x=>x.kind==='arcAngle')).toBe(true);
  });
});
