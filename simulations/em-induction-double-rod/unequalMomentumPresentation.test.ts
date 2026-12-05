import {resolvePluginParams,selectLiveFormulas} from '@physforge/sim-sdk';
import {describe,expect,it} from 'vitest';
import {createInitialState,type InductionParams,type InductionState} from './engine.js';
import {emInductionDoubleRodPlugin as plugin} from './plugin.js';

const target='unequal-double-rod-momentum';
function paramsFor(id:string):InductionParams{
  const preset=plugin.presets.find(p=>p.id===id);
  if(!preset)throw new Error('missing E04 preset '+id);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}
function equation(p:InductionParams,s:InductionState=createInitialState(p)){
  return plugin.formatFormulas?.(s,p).find(f=>f.id==='unequal-rod-weighted-momentum');
}
function marks(p:InductionParams){
  return plugin.exportDiagramIR?.(createInitialState(p),p)?.primitives.filter(d=>d.kind==='fieldMarker')??[];
}

describe('E04 passive unequal rails presentation',()=>{
  it('states the weighted conserved quantity and current value in kg·m²/s, not ordinary momentum',()=>{
    const p=paramsFor(target),f=equation(p);
    expect(f?.latex).toContain('m_1L_2v_1+m_2L_1v_2');
    expect(f?.latex).toContain('\\mathrm{const}');
    expect(f?.substitutedLatex).toContain('4.800\\,\\mathrm{kg}\\cdot\\mathrm{m}^2/\\mathrm{s}');
    const q={...p,railWidth:1.5,railWidth2:0.7,mass1:2,mass2:0.8};
    expect(equation(q,{...createInitialState(q),v1:2.25,v2:0.5})?.substitutedLatex)
      .toContain('3.750\\,\\mathrm{kg}\\cdot\\mathrm{m}^2/\\mathrm{s}');
    expect(plugin.presets.find(x=>x.id===target)?.description).toContain('t→∞ 时 L₁v₁−L₂v₂→0');
  });

  it('does not append an inapplicable conservation statement to other presets or forced/nonideal parameters',()=>{
    const p=paramsFor(target);
    for(const without of [
      {...p,railWidth2:0}, {...p,railWidth2:p.railWidth},
      {...p,externalForce:0.01}, {...p,frictionMu:0.001}, {...p,inclineDeg:0.01},
      {...p,circuitLoad:'battery' as const}, {...p,rodMode:'single' as const}
    ])expect(equation(without)).toBeUndefined();
    for(const preset of plugin.presets.filter(x=>x.id!==target))expect(equation(paramsFor(preset.id))).toBeUndefined();
  });

  it('keeps the same read-only symbolic statement after the classroom formula panel loads',()=>{
    const p=paramsFor(target);
    const live=(q:InductionParams)=>selectLiveFormulas(plugin.liveFormulas,q).find(f=>f.id==='unequal-rod-weighted-momentum');
    expect(live(p)?.latex).toBe(equation(p)?.latex);
    expect(live(p)?.bindings).toEqual([]);
    for(const q of [
      {...p,externalForce:0.5}, {...p,frictionMu:0.01}, {...p,inclineDeg:5},
      {...p,railWidth2:1.2}, {...p,railWidth2:0},
      ...plugin.presets.filter(p=>p.id!==target).map(p=>paramsFor(p.id))
    ]) expect(live(q)).toBeUndefined();
  });

  it('keeps all field positions and sign semantics, changing SVG-sized radius only on the passive unequal and exact driven stock lessons',()=>{
    const p=paramsFor(target),m=marks(p),f=marks({...p,externalForce:0.01});
    expect(m).toHaveLength(21);
    expect(m.map(({radius,...x})=>x)).toEqual(f.map(({radius,...x})=>x));
    expect(m.every(x=>x.symbol==='cross'&&x.radius===6.5)).toBe(true);
    expect(marks({...p,magneticB:-p.magneticB}).every(x=>x.symbol==='dot'&&x.radius===6.5)).toBe(true);
    const drivenId='double-rod-constant-force',driven=paramsFor(drivenId);
    expect(marks(driven).length).toBeGreaterThan(0);
    expect(marks(driven).every(x=>x.symbol==='cross'&&x.radius===6.5)).toBe(true);
    expect(marks({...driven,externalForce:6.01}).every(x=>x.symbol==='cross'&&x.radius===0.035)).toBe(true);
    expect(marks({...driven,magneticB:-driven.magneticB}).every(x=>x.symbol==='dot'&&x.radius===0.035)).toBe(true);
    for(const preset of plugin.presets.filter(x=>![target,drivenId].includes(x.id)))
      expect(marks(paramsFor(preset.id)).every(x=>x.radius===0.035)).toBe(true);
  });
});
