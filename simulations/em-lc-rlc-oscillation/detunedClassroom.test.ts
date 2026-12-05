import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { computeImpedanceSummary, computeLcNaturalOmega, createInitialState } from './engine.js';
import { detunedRlcReferenceValues, isDetunedRlcClassroom } from './detunedClassroom.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';

function params(id:string) {
  const preset=lcRlcPresets.find(x=>x.id===id);
  if(!preset)throw Error('Missing classroom preset '+id);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}
const id='rlc-detuned-driven';
const layers=new Set(['circuit','energyBars','phasorPlot']);

describe('E09 detuned classroom reference is not actual current',()=>{
  it('uses the driven zero state even with the independent hidden free-mode input',()=>{
    const p={...params(id),initialChargeC:.5},s=createInitialState(p);
    expect(isDetunedRlcClassroom(p)).toBe(true);
    expect([s.chargeQ,s.currentI,s.initialEnergyJ]).toEqual([0,0,0]);
    const f=plugin.formatFormulas?.(s,p)??[];
    expect(f[0]?.label).toBe('受迫稳态参考 · 实际另含衰减瞬态');
    const rows=f[0]?.substitutedLatex?.split('\\\\');
    expect(rows).toHaveLength(3);
    expect(rows?.[0]).toContain('X_L-X_C=-1.500\\,\\Omega');
    expect(rows?.[0]).not.toContain('\\varphi');
    expect(rows?.[1]).toBe('\\varphi=-1.081\\,\\mathrm{rad}');
    expect(f[0]?.substitutedLatex).toContain('|Z|=1.700\\,\\Omega,\\;I_m=5.882\\,\\mathrm A');
    expect(f[1]?.substitutedLatex).toBe('i=0.000\\,\\mathrm A,\\;q=0.000\\,\\mathrm C');
  });
  it('reports a positive phase on the inductive side without moving the analytic resonance mark',()=>{
    const p=params(id),other={...p,driveOmega:8};
    for(const q of [p,other]){
      const f=lcScene(createInitialState(q),q,layers),peak=computeLcNaturalOmega(q);
      const trueX=(w:number)=>.36+2.52*(w-1)/34;
      expect(f.find(x=>x.primitive.kind==='text'&&x.primitive.text.startsWith('ω₀='))?.primitive).toMatchObject({x:trueX(peak),y:.32});
      expect(f.find(x=>x.primitive.kind==='text'&&x.primitive.text.startsWith('Iₘ(ω)'))?.slot).toBe(2.62);
      expect(f.some(x=>x.primitive.kind==='circle'&&x.primitive.r===.045&&Math.abs(x.primitive.cx-trueX(q.driveOmega))<1e-10)).toBe(true);
    }
    const f=detunedRlcReferenceValues(computeImpedanceSummary(other));
    expect(f?.split('\\\\')[0]).toContain('X_L-X_C=0.750\\,\\Omega');
    expect(f?.split('\\\\')[1]).toBe('\\varphi=0.753\\,\\mathrm{rad}');
    expect(f).not.toContain('5.882');
  });
  it.each(['rlc-series-resonance-peak','lc-lossless-resonance','lc-lossless-detuned','lc-zero-excitation','lc-free-energy-exchange','rlc-damped-decay','rlc-critical-decay','rlc-overdamped-decay'])
  ('does not assign detuned formula or new layout guard to %s',name=>{
    const p=params(name);expect(isDetunedRlcClassroom(p)).toBe(false);
    expect(plugin.formatFormulas?.(createInitialState(p),p)?.[0]?.label).not.toBe('受迫稳态参考 · 实际另含衰减瞬态');
  });
  it('does not make an absorbing steady response out of lossless detuning, exact lossless resonance, or zero drive',()=>{
    for(const name of ['lc-lossless-detuned','lc-lossless-resonance','lc-zero-excitation']){
      const p=params(name);expect(detunedRlcReferenceValues(computeImpedanceSummary(p))).toBeNull();
    }
  });
});
