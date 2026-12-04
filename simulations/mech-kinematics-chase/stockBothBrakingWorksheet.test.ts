import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { renderDiagramToSvg } from '../../packages/export-studio/src/svgRenderer.js';
import { renderDiagramToTikz } from '../../packages/export-studio/src/tikzRenderer.js';
import { computeObservables, createInitialState, stepKinematicsChase } from './engine.js';
import { mechKinematicsChasePlugin as plugin } from './plugin.js';
import { kinematicsChasePresets as presets } from './presets.js';

const id='both-braking-lock';
const p=resolvePluginParams(plugin.paramSchema,presets.find(x=>x.id===id)!.params);
const at=(t:number)=>stepKinematicsChase(createInitialState(p),p,t).nextState;
const show=(d:ReturnType<NonNullable<typeof plugin.exportDiagramIR>>)=>d.primitives.flatMap(a=>
  a.kind==='mathLabel'?[a.text]:a.kind==='arrow'&&a.label?[a.label]:[]);
describe('M01 stock both-braking worksheet uses text safe in both supported exporters',()=>{
  it('prints the actual initial physical x and d with two positive speed arrows',()=>{
    const q=plugin.exportDiagramIR!(createInitialState(p),p);
    expect(show(q)).toEqual(['x(A)=0.00 m','x(B)=35.00 m','d=35.00 m','v(A)','v(B)']);
    for(const surface of [renderDiagramToSvg(q),renderDiagramToTikz(q)]){
      expect(surface).toContain('d=35.00 m');expect(surface).toContain('v(B)');expect(surface).not.toContain('\\Delta');
    }
    const arrow=q.primitives.filter(x=>x.kind==='arrow');
    expect(arrow.map(x=>[x.x1,x.x2])).toEqual([[0,12],[35,42]]);
  });
  it('does not invent a negative distance or velocity arrow when both traces have locked',()=>{
    const q=at(6.1),o=computeObservables(q),d=plugin.exportDiagramIR!(q,p);
    expect([o.xA,o.xB,o.vA,o.vB,o.deltaX,o.gap,o.minGap,o.aStopped,o.bStopped]).toEqual([60,59.5,0,0,-.5,.5,0,1,1]);
    expect(o.firstMeetTime).toBeCloseTo(4.5-Math.sqrt(1/6),13);
    expect(o.firstCoVelocityTime).toBe(4.5);
    expect(show(d)).toEqual(['x(A)=60.00 m','x(B)=59.50 m','d=0.50 m']);
    expect(d.primitives.filter(x=>x.kind==='arrow')).toHaveLength(0);
    expect(d.primitives.filter(x=>x.kind==='block').map(x=>x.cx)).toEqual([60,59.5]);
    const justBStop=plugin.exportDiagramIR!(at(3.6),p);
    expect(justBStop.primitives.filter(x=>x.kind==='arrow').map(a=>a.label)).toEqual(['v(A)']);
  });
  it('does not broaden this exact preset shorthand to a changed gap or changed acceleration',()=>{
    for(const x of [{...p,xB0:36},{...p,aB:-4.5}]){
      const d=plugin.exportDiagramIR!(createInitialState(x),x);
      expect(show(d)).toContain('x_A=0.00 m');
      expect(show(d)).toContain('|\\Delta x|='+x.xB0.toFixed(2)+' m');
      expect(show(d)).not.toContain('d='+x.xB0.toFixed(2)+' m');
    }
  });
});