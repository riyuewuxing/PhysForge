import {describe,expect,it} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {mechShmResonancePlugin as plugin} from './plugin.js';
import {shmResonancePresets} from './presets.js';
import {createInitialState,stepShmResonance,computeObservables} from './engine.js';
const found=shmResonancePresets.find(q=>q.id==='undamped-resonance')!;
const p=resolvePluginParams(plugin.paramSchema,found.params),s0=createInitialState(p);
describe('M11 exact undamped: the physical worksheet, not a declared infinite observation',()=>{
  it('preserves actual equilibrium body and has no degenerate arc at 0',()=>{
    const d=plugin.exportDiagramIR!(s0,p),shape=d.primitives;
    expect(shape.some(x=>x.kind==='arc'||x.kind==='arcAngle')).toBe(false);
    expect(shape.find(x=>x.kind==='circle')).toEqual({kind:'circle',cx:0,cy:-1,r:.1});
    const labels=shape.flatMap(x=>x.kind==='mathLabel'?[x.text]:[]);
    expect(labels[0]).toBe('实际摆角 θ = 0.000°');
    expect(labels[2]).toBe('γ = 0；线性模型无有限周期特解');
    expect(labels[3]).toBe('摆杆和角度取当前非线性状态');
  });
  it('uses actual forward/backward nonlinear angles in radians and leaves detuned geometry unchanged',()=>{
    for(const t of [1,1.25]){
      const s=stepShmResonance(s0,p,t).nextState,obs=computeObservables(s,p),d=plugin.exportDiagramIR!(s,p);
      expect(obs.linearResponseDefined).toBe(0);expect(obs.linearResponseAmplitude).toBeUndefined();
      expect(obs.thetaLinearRad).toBeCloseTo(.8/6*t*Math.sin(3*t),8);
      const rod=d.primitives.flatMap(q=>q.kind==='line'&&!q.dashed&&q.x1===0?[q]:[])[0]!;
      const arc=d.primitives.flatMap(q=>q.kind==='arc'?[q]:[])[0]!;
      expect([rod.x2,rod.y2]).toEqual([Math.sin(s.theta),-Math.cos(s.theta)]);
      expect(arc.startAngle).toBe(-Math.PI/2);expect(arc.endAngle-arc.startAngle).toBeCloseTo(s.theta,12);
    }
    const detuned={...p,driveOmega:3.005};
    expect(plugin.exportDiagramIR!(createInitialState(detuned),detuned).primitives.some(q=>q.kind==='arcAngle')).toBe(true);
  });
});
