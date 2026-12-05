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

describe('M11 exact undamped does not label the modeled rod as damped',()=>{
  function rodText(params:typeof p):string[]{
    const labels:string[]=[];
    const target={canvas:{dataset:{}},fillText:(x:string)=>{labels.push(x);}};
    const context=new Proxy(target,{get(o,k,r){return Reflect.has(o,k)?Reflect.get(o,k,r):()=>{};}}) as unknown as CanvasRenderingContext2D;
    plugin.renderCanvas!(context,createInitialState(params),params,{width:1024,height:576,dpr:1,scale:.85,
      offsetX:0,offsetY:0,theme:'projector'},new Set(['pendulum']));
    return labels;
  }
  it('changes just the exact zero-damping stock and preserves the previous neighboring text',()=>{
    expect(rodText(p)).toEqual(['理想刚性杆 · 无阻受迫摆']);
    const forced=shmResonancePresets.find(x=>x.id==='forced-resonance-peak')!;
    expect(rodText(resolvePluginParams(plugin.paramSchema,forced.params))).toEqual(['理想刚性杆 · 受迫阻尼摆']);
    expect(rodText({...p,driveOmega:3.005})).toEqual(['理想刚性杆 · 受迫阻尼摆']);
  });
});
