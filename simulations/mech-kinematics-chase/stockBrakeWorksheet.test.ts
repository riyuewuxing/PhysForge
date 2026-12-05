import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { renderDiagramToSvg } from '../../packages/export-studio/src/svgRenderer.js';
import { renderDiagramToTikz } from '../../packages/export-studio/src/tikzRenderer.js';
import { computeObservables,createInitialState,stepKinematicsChase } from './engine.js';
import { mechKinematicsChasePlugin as plugin } from './plugin.js';
import { kinematicsChasePresets as presets } from './presets.js';

const id='brake-safe-margin';
const p=resolvePluginParams(plugin.paramSchema,presets.find(row=>row.id===id)!.params);
const h=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
const labelReplacement=(s:string)=>s.replaceAll('|\\Delta x|=','d=')
  .replaceAll('x_A=','x(A)=').replaceAll('x_B=','x(B)=').replaceAll('>v_A<','>v(A)<').replaceAll('>v_B<','>v(B)<');
const extract=(items:ReturnType<NonNullable<typeof plugin.exportDiagramIR>>['primitives'])=>items.flatMap(d=>
   d.kind==='mathLabel'?[d.text]:d.kind==='arrow'&&d.label?[d.label]:[]);
describe('M01 stock brake worksheet notation in SVG and TeX',()=>{
  it('uses worksheet notation common to both native SVG and TikZ while keeping x and |xB-xA| in meters',()=>{
    const s=createInitialState(p), q=plugin.exportDiagramIR!(s,p);
    expect(extract(q.primitives)).toEqual(['x(A)=0.00 m','x(B)=42.00 m','d=42.00 m','v(A)','v(B)']);
    const svg=renderDiagramToSvg(q), tikz=renderDiagramToTikz(q);
    for(const a of [svg,tikz]){
      expect(a).toContain('d=42.00 m');
      expect(a).toContain('x(A)=0.00 m');
      expect(a).toContain('v(A)');
      expect(a).not.toContain('\\Delta');
    }
    const opt={showVelocityVectors:false};
    expect(extract(plugin.exportDiagramIR!(s,p,opt).primitives)).toEqual(['x(A)=0.00 m','x(B)=42.00 m','d=42.00 m']);
  });
  it('keeps the single moving velocity arrow and exact locked A in the retained live stopped phase',()=>{
    // R1 genuine user frame + download; this calculation does not replay
    // or modify the existing native animation.
    const t=5.645833333333333;
    const s=stepKinematicsChase(createInitialState(p),p,t).nextState;
    const v:Record<string,number>={t:s.t,...computeObservables(s)};
    expect(v.xA).toBe(58);
    expect(v.xB).toBe(75.875);
    expect(v.vA).toBe(0);
    expect(v.vB).toBe(6);
    expect(v.gap).toBe(17.875);
    expect(v.minGap).toBeCloseTo(11.9,11);
    expect(v.firstCoVelocityTime).toBe(3.9);
    expect(v.meetCount).toBe(0);
    const d=plugin.exportDiagramIR!(s,p);
    expect(extract(d.primitives)).toEqual(['x(A)=58.00 m','x(B)=75.88 m','d=17.88 m','v(B)']);
    const archive=process.env.M01_BRAKE_R1_FIXTURE, output=process.env.M01_BRAKE_R2_OUT;
    if(archive&&output){
      const stored=fs.readFileSync(path.join(archive,'report.json'));
      expect(h(stored)).toBe('7ed72759576b168ce74916afd35d6a5fc6479a156c62bb2b7cad78a2ab0651bf');
      const record=JSON.parse(stored.toString()).phases.find((p:{name:string})=>p.name==='actualGapGripAndStoppedClockScope');
      const retained=record.stop.after;
      expect(Object.keys(v).sort()).toEqual(Object.keys(retained).sort());
      for(const [k,x] of Object.entries(v))expect(x,k).toBeCloseTo(retained[k],10);
      const old=fs.readFileSync(path.join(archive,'stock-brake-stopped-worksheet.svg'));
      expect(h(old)).toBe('d79ee8aac96dd86468fa5961ad99dfaf60edcdf3742245cba8b6dbea1ee09b6c');
      const after=renderDiagramToSvg(d);
      expect(after).toBe(labelReplacement(old.toString()));
      fs.mkdirSync(output,{recursive:true});
      fs.writeFileSync(path.join(output,'after-retained-stopped-input.svg'),after);
      fs.writeFileSync(path.join(output,'after-retained-stopped-input.tex'),renderDiagramToTikz(d));
      fs.writeFileSync(path.join(output,'retained-stopped-state-check.json'),JSON.stringify({t,actualR1:retained,deterministic:v,sameSvgApartFromLabels:true},null,2)+'\n');
    }
  });
  it('does not switch the other unqualified preset or a user-edited clearance to the signed export style',()=>{
    // Exact catchup has its own typed signed-vs-absolute worksheet proof.
    const rest=presets.filter(z=>z.id!==id&&z.id!=='catchup-acceleration'&&z.id!=='both-braking-lock').map(z=>resolvePluginParams(plugin.paramSchema,z.params));
    for(const pm of [...rest,{...p,xB0:48}]){
      const d=plugin.exportDiagramIR!(createInitialState(pm),pm);
      const a=extract(d.primitives);
      expect(a.some(t=>t.startsWith('x_A='))).toBe(true);
      expect(a.some(t=>t.startsWith('|\\Delta x|='))).toBe(true);
      expect(a.some(t=>t.startsWith('d='))).toBe(false);
    }
  });
});
