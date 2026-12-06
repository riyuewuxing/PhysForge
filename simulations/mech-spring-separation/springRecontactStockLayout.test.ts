import {describe,expect,it} from 'vitest';
import {resolvePluginParams,type DiagramPrimitive} from '@physforge/sim-sdk';
import {springDiagram} from './diagram.js';
import {createInitialState,stepSpringSeparation,type SpringSepParams} from './engine.js';
import {mechSpringSeparationPlugin as plugin} from './plugin.js';
import {springSepPresets} from './presets.js';

const stock=springSepPresets.find(p=>p.id==='spring-recontact')!;
const p=resolvePluginParams(plugin.paramSchema,stock.params);
const start=createInitialState(p);
const step=(t:number)=>stepSpringSeparation(start,p,t).nextState;
const captions=new Set(['m₁','m₂','F弹','F₁₂','F₂₁']);
const contacts=(ink:readonly DiagramPrimitive[])=>ink.flatMap<DiagramPrimitive>(q=>{
  if((q.kind==='text'||q.kind==='mathLabel')&&captions.has(q.text))return [];
  if(q.kind==='arrow'&&q.label&&captions.has(q.label)){const {label:_,...g}=q;return [g];}
  return [q];
});
const strokes=(ink:readonly DiagramPrimitive[])=>ink.flatMap<DiagramPrimitive>(q=>{
  if(q.kind==='text'||q.kind==='mathLabel')return [];
  if(q.kind==='arrow'){const {label:_,...g}=q;return [g];}
  return [q];
});
const f=(s:typeof start,pp:SpringSepParams=p)=>plugin.formatFormulas!(s,pp).find(x=>x.id==='contact')!;
describe('M08 classroom spring recontact only: compact substitutions and truthful print geometry',()=>{
  it('folds all three phases without losing any signed number, unit, or the very small positive gaps',()=>{
    const states=[start,step(.75),step(2)];
    const rows=states.map(s=>f(s).substitutedLatex!);
    for(const x of rows){
      expect(x.split('\\\\')).toHaveLength(4);
      expect(x).toContain('\\mathrm N');
      expect(x).toContain('\\mathrm{m/s^2}');
      expect(x).toContain('\\mathrm m');
    }
    expect(rows[0]).toContain('F_N=24.000');
    expect(rows[0]).toContain('a_1=7.100,\\;a_2=7.100');
    expect(rows[1]).toContain('d=1.54\\times 10^{-5}');
    expect(rows[1]).toContain('a_1=-5.493,\\;a_2=-4.900');
    expect(rows[2]).toContain('a_1=8.546,\\;a_2=-4.900');
    expect(rows[2]).toContain('再接触前冻结');
    expect(rows[2]).toContain('F_N=0.000');
    expect(f(states[1]!).latex).toContain('a_2&=F/m_2');
    expect(f(states[2]!).latex).toBe(f(states[1]!).latex);
  });
  it('moves exactly five contact captions without moving real shapes or forces',()=>{
    const before=springDiagram(start,p), now=plugin.exportDiagramIR!(start,p);
    expect(now.viewBox).toEqual(before.bounds);
    expect(contacts(now.primitives)).toEqual(contacts(before.items.map(q=>q.primitive)));
    expect(now.primitives.flatMap(q=>(q.kind==='text'||q.kind==='mathLabel')&&captions.has(q.text)?[q.text]:[])).toEqual(['m₁','m₂','F弹','F₂₁','F₁₂']);
  });
  it('only at frozen recontact uses a reading lane, retains all physical signed arrows and uses actual terminal values',()=>{
    const free=step(1.3);expect(free.terminal).toBeNull();expect(free.separated).toBe(true);
    const old=springDiagram(free,p);
    expect(plugin.exportDiagramIR!(free,p).primitives).toEqual(old.items.map(q=>q.primitive));
    const terminal=step(2);
    expect(terminal.terminal).toBe('recontact');
    expect(terminal.t).toBeCloseTo(1.6103797957876382,10);
    const proto=springDiagram(terminal,p), now=plugin.exportDiagramIR!(terminal,p);
    expect(strokes(now.primitives)).toEqual(strokes(proto.items.map(q=>q.primitive)));
    expect(now.viewBox).toEqual({...proto.bounds,maxX:proto.bounds.maxX+3.42});
    const read=now.primitives.flatMap(q=>q.kind==='mathLabel'?[q]:[]);
    expect(read).toHaveLength(8);expect(read.every(q=>q.x>proto.bounds.maxX)).toBe(true);
    expect(read[1]?.text).toBe('坡下左块 m₁；坡上右块 m₂');
    expect(read[2]?.text).toContain('0.738 s');expect(read[3]?.text).toContain('1.610 s');
    expect(read[4]?.text).toContain('v₁=+1.003，v₂=-2.652');
    const noForces={showForceLabels:false};
    for(const s of [start,free,terminal]) expect(plugin.exportDiagramIR!(s,p,noForces).primitives)
      .toEqual(springDiagram(s,p,noForces).items.map(q=>q.primitive));
  });
  it('does not opt a near-stock custom scene into either change',()=>{
    const custom={...p,initialComp:1.3};
    const s=createInitialState(custom);
    expect(f(s,custom).substitutedLatex).toMatch(/F_N=.*\\quad a_1=/);
    expect(plugin.exportDiagramIR!(s,custom).primitives).toEqual(springDiagram(s,custom).items.map(q=>q.primitive));
  });
});
