import { describe, expect, it } from 'vitest';
import { resolvePluginParams, type DiagramPrimitive } from '@physforge/sim-sdk';
import { springDiagram } from './diagram.js';
import { createInitialState, stepSpringSeparation, type SpringSepParams } from './engine.js';
import { mechSpringSeparationPlugin as plugin } from './plugin.js';
import { springSepPresets } from './presets.js';

const id='horizontal-natural-length-sep';
const p=resolvePluginParams(plugin.paramSchema,springSepPresets.find(row=>row.id===id)!.params);
const moving=new Set(['m₁','m₂','F₂₁','F弹']);
function immutableInk(q:DiagramPrimitive):DiagramPrimitive[]{
  if((q.kind==='text'||q.kind==='mathLabel')&&moving.has(q.text))return [];
  if(q.kind==='arrow'&&q.label&&moving.has(q.label)){
    const {label,...arrow}=q;return [arrow];
  }
  return [q];
}
const formula=(s:ReturnType<typeof createInitialState>,p:SpringSepParams)=>plugin.formatFormulas!(s,p).find(item=>item.id==='contact')!;
describe('M08 horizontal stock worksheet semantic labels and compact equation',()=>{
  it('moves four captions but no force vector, coil, geometry, or non-moving labels',()=>{
    const s=createInitialState(p);
    const source=springDiagram(s,p), after=plugin.exportDiagramIR!(s,p);
    expect(after.viewBox).toEqual(source.bounds);
    expect(after.primitives.flatMap(immutableInk)).toEqual(source.items.flatMap(item=>immutableInk(item.primitive)));
    expect(after.primitives.filter(x=>x.kind==='mathLabel').map(x=>x.text)).toEqual(['F弹','F₂₁']);
    for(const label of ['m₁','m₂']){
      const before=source.items.find(i=>i.primitive.kind==='text'&&i.primitive.text===label)!.primitive;
      expect(before.kind).toBe('text');
      if(before.kind!=='text')throw Error(label);
      expect(after.primitives).toContainEqual({...before,x:before.x-.09,y:before.y+.042});
    }
    for(const label of ['F₂₁','F弹']){
      const before=source.items.find(i=>i.primitive.kind==='arrow'&&i.primitive.label===label)!.primitive;
      expect(before.kind).toBe('arrow');
      if(before.kind!=='arrow')throw Error(label);
      expect(after.primitives).toContainEqual({kind:'mathLabel',text:label,x:before.x2,y:before.y2+.15,align:'middle',fontSize:13});
    }
    const opts={showForceLabels:false};
    expect(plugin.exportDiagramIR!(s,p,opts).primitives).toEqual(springDiagram(s,p,opts).items.map(x=>x.primitive));
  });
  it('keeps all previous bytes of the prototype DiagramIR for the unqualified stock presets and one changed calibration',()=>{
    const cases=[...springSepPresets.filter(x=>x.id!==id).map(x=>({id:x.id,params:resolvePluginParams(plugin.paramSchema,x.params)})),
      {id:'changed-horizontal-calibration',params:{...p,initialComp:.7}}];
    for(const {id:scene,params} of cases){
      const s=createInitialState(params);
      // The exact incline stock has its own five-label worksheet test.
      // Exact recontact and early pull now have independent true-geometry,
      // caption and folded-formula tests; the exact tangent now has its own
      // captured worksheet and formal proof. Initial-release now has a separate
      // true-ink + no-attraction proof; every other old negative remains.
      if(scene!=='incline-spring-sep'&&scene!=='spring-recontact'&&scene!=='external-pull-early-sep'&&scene!=='spring-zero-tangent'&&scene!=='spring-initial-release'){
        const d=springDiagram(s,params);
        expect(plugin.exportDiagramIR!(s,params)).toEqual({title:'弹簧连接体 · 真实斜面与接触几何',width:960,height:540,viewBox:d.bounds,primitives:d.items.map(x=>x.primitive)});
      }
      if(scene!=='spring-recontact'&&scene!=='external-pull-early-sep'&&scene!=='spring-zero-tangent'&&scene!=='spring-initial-release')expect(formula(s,params).substitutedLatex).toMatch(/F_N=.*\\quad a_1=/);
    }
  });
  it('has separate flexible stock readout rows without rounding away the genuine microscopic gap',()=>{
    const s=createInitialState(p), a=formula(s,p);
    const f=stepSpringSeparation(s,p,.5).nextState, b=formula(f,p);
    expect(a.substitutedLatex?.split('\\\\')).toHaveLength(4);
    expect(b.substitutedLatex?.split('\\\\')).toHaveLength(4);
    expect(a.substitutedLatex).toContain('F_N=20.000\\,\\mathrm N');
    expect(a.substitutedLatex).toContain('a_1=10.000,\\;a_2=10.000\\,\\mathrm{m/s^2}');
    expect(a.substitutedLatex).toContain('共同运动');
    expect(b.substitutedLatex).toContain('F_N=0.000\\,\\mathrm N');
    expect(b.substitutedLatex).toContain('d=5.53\\times 10^{-7}\\,\\mathrm m');
    expect(b.substitutedLatex).toContain('分离后自由运动');
    expect(b.latex).toContain('a_2&=F/m_2');
    expect(stepSpringSeparation(s,p,.5).nextState).toEqual(f);
  });
});
