import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, stepLcRlcOscillation } from './engine.js';
import { isLosslessResonanceClassroom, losslessCurrentCaption, losslessEnvelopeCaption, losslessResonanceSvgTitle } from './losslessResonanceClassroom.js';
import { emLcRlcOscillationPlugin as plugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';

const id='lc-lossless-resonance',layers=new Set(['circuit','energyBars','phasorPlot']);
function source(name:string){
  const preset=lcRlcPresets.find(p=>p.id===name);
  if(!preset)throw Error('Expected stock '+name);
  return resolvePluginParams(plugin.paramSchema,preset.params);
}
const labels=(s:ReturnType<typeof createInitialState>,p:ReturnType<typeof source>)=>
  lcScene(s,p,layers).flatMap(x=>x.primitive.kind==='text'?[x.primitive.text]:[]);
function chargeFont(width:number,height:number,p=source(id),dpr=1){
  const noop=()=>{};
  const c={font:'',
    save:noop,restore:noop,setLineDash:noop,beginPath:noop,closePath:noop,moveTo:noop,lineTo:noop,
    fill:noop,stroke:noop,arc:noop,fillRect:noop,strokeRect:noop,
    createLinearGradient:()=>({addColorStop:noop}),measureText:(s:string)=>({width:s.length*6}),
    fillText(text:string){if(text.startsWith('q='))seen.push(this.font);}};
  const seen:string[]=[],v:Viewport={width,height,dpr,scale:1,offsetX:0,offsetY:0};
  plugin.renderCanvas?.(c as unknown as CanvasRenderingContext2D,createInitialState(p),p,v,layers);
  return seen[0];
}

describe('lossless resonance stock distinguishes analytic charge envelope from the actual signed scene',()=>{
  it('reports a finite increasing envelope, not a current peak, infinite reading or changed dynamics',()=>{
    const p=source(id),s0=createInitialState(p),s1=stepLcRlcOscillation(s0,p,.05).nextState,
      s2=stepLcRlcOscillation(s0,p,.35).nextState;
    expect(isLosslessResonanceClassroom(p)).toBe(true);
    const a=plugin.formatFormulas?.(s0,p)??[],b=plugin.formatFormulas?.(s1,p)??[],c=plugin.formatFormulas?.(s2,p)??[];
    expect(a[0]).toMatchObject({id:'lc-reference',label:'解析电荷包络 · 非瞬时读数'});
    expect(a[0]?.latex).toContain('q=Q_{\\rm env}\\sin(\\omega_0t)');
    expect(a[0]?.substitutedLatex).toContain('Q_{\\rm env}=0.000\\,\\mathrm C');
    expect(b[0]?.substitutedLatex).toContain('Q_{\\rm env}=0.158\\,\\mathrm C');
    expect(c[0]?.substitutedLatex).toContain('Q_{\\rm env}=1.107\\,\\mathrm C');
    expect(c[0]?.substitutedLatex).toContain('|Z|=0.000\\,\\Omega');
    expect(c[0]?.substitutedLatex).not.toMatch(/I_m|\\infty|NaN/);
    expect(b[1]?.substitutedLatex).toContain('q='+s1.chargeQ.toFixed(3)+'\\,\\mathrm C');
    expect(c[1]?.substitutedLatex).toContain('i='+s2.currentI.toFixed(3)+'\\,\\mathrm A');
    expect(s1.currentI).toBeGreaterThan(0);
    expect(s2.currentI).toBeLessThan(0);
    expect(c[2]?.substitutedLatex).toContain('W_s='+s2.sourceWorkJ.toFixed(3)+'\\,\\mathrm J');
    expect(s2.reference.referenceCurrentPeak).toBeUndefined();
    const marks=labels(s2,p);
    expect(marks.filter(q=>q.includes('无有限周期稳态'))).toHaveLength(1);
    expect(marks).toContain(losslessCurrentCaption);
    expect(marks).toContain(losslessEnvelopeCaption);
    expect(marks).not.toContain('电流随时间增长，不绘有限峰值');
    const scene=plugin.exportDiagramIR?.(s2,p);
    expect(scene?.title).toBe(losslessResonanceSvgTitle);
    expect(scene?.primitives.filter(m=>m.kind==='polyline').map(m=>m.points.length)).toEqual([81,41]);
    expect(scene?.primitives.filter(m=>m.kind==='arrow')).toHaveLength(3);
  });
  it('only enlarges the exact stock at genuinely high CSS sizes and retains the UHD Story charge floor',()=>{
    expect(chargeFont(1024,528)).toBe('11px sans-serif');
    expect(chargeFont(1024,528,source(id),2)).toBe('11px sans-serif');
    expect(chargeFont(3744,2044)).toBe('20px sans-serif');
    expect(chargeFont(3840,2160)).toBe('20px sans-serif');
    expect(chargeFont(3840,1968)).toBe('20px sans-serif');
    expect(chargeFont(3840,1968,{...source(id),driveVoltAmpUm:8})).toBe('11px sans-serif');
  });
  it('protects other conditions, including the real zero-excitation stock and pure lossless detuning',()=>{
    const own=source(id);
    const neighbors=lcRlcPresets.filter(q=>q.id!==id).map(q=>source(q.id));
    for(const p of [...neighbors,{...own,driveVoltAmpUm:2},{...own,driveVoltAmpUm:8},{...own,driveOmega:own.driveOmega+.1}]){
      const s=createInitialState(p);
      expect(isLosslessResonanceClassroom(p)).toBe(false);
      expect(labels(s,p)).not.toContain(losslessEnvelopeCaption);
      expect(plugin.exportDiagramIR?.(s,p)?.title).not.toBe(losslessResonanceSvgTitle);
      expect(plugin.formatFormulas?.(s,p)?.[0]?.label).not.toBe('解析电荷包络 · 非瞬时读数');
    }
    const zero=source('lc-zero-excitation'),s=createInitialState(zero);
    expect(s.reference.responseKind).toBe(4);
    expect(s.currentI).toBe(0);
    expect(s.measuredPeriod).toBeNull();
    expect(chargeFont(3840,1968,zero)).toBe('20px sans-serif');
  });
});
