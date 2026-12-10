import {describe,it,expect} from 'vitest';
import {resolvePluginParams} from '@physforge/sim-sdk';
import {createInitialState} from './engine.js';
import {fitTouchingWarningRows,rippleScene} from './diagram.js';
import {wave2dRippleFdtdPlugin} from './plugin.js';

const input=(d:number)=>resolvePluginParams(wave2dRippleFdtdPlugin.paramSchema,{
  mode:'double-slit',slitWidthCells:20,slitSepCells:d
});
const status=(d:number)=>{
  const p=input(d),s=createInitialState(p);
  const texts=rippleScene(s,p).flatMap(({primitive:m})=>m.kind==='text'?[m.text]:[]);
  return {s,texts,formula:wave2dRippleFdtdPlugin.formatFormulas?.(s,p)?.find(f=>f.id==='invalid')};
};
describe('W02 exact distinct-aperture boundary display',()=>{
  it('retains full title and diagnostic ink before the physical tank in short views',()=>{
    const title={y:51,ascent:8,descent:7},warning={y:80,ascent:7,descent:8};
    const rows=fitTouchingWarningRows(220,62,title,warning);
    expect(rows).not.toBeNull();
    expect(rows!.titleY-title.ascent).toBeGreaterThanOrEqual(8);
    expect(rows!.titleY+title.descent+5).toBeLessThanOrEqual(rows!.warningY-warning.ascent);
    expect(rows!.warningY+warning.descent+5).toBeLessThanOrEqual(62);
    expect(fitTouchingWarningRows(220,25,title,warning)).toBeNull();
  });
  it('reports actual equality and adjacency without manufacturing valid apertures or an overlap',()=>{
    const {s,texts,formula}=status(20);
    expect(s.geometry.valid).toBe(false);
    expect(s.geometry.apertures).toEqual([]);
    expect(s.stepsRun).toBe(0);
    expect(s.screenAverageSamples).toBe(0);
    expect(wave2dRippleFdtdPlugin.getDirectScalarGroups?.(input(20))).toEqual([]);
    expect(texts).toContain('缝宽 = 中心距 = 20 格 · 两缝相接，未启动求解');
    expect(formula?.latex).toBe('a<d');
    expect(formula?.substitutedLatex).toContain('两缝相接，请调整参数');
    expect(formula?.substitutedLatex).not.toContain('开口重叠');
  });
  it('preserves the established inequality and valid restored gap',()=>{
    const overlap=status(18);
    expect(overlap.s.geometry.valid).toBe(false);
    expect(wave2dRippleFdtdPlugin.getDirectScalarGroups?.(input(18))).toEqual([]);
    expect(overlap.texts).toContain('缝宽 20 格 > 中心距 18 格 · 未启动求解');
    expect(overlap.formula?.substitutedLatex).toContain('开口重叠');
    const restored=status(22);
    expect(restored.s.geometry.valid).toBe(true);
    expect(wave2dRippleFdtdPlugin.getDirectScalarGroups?.(input(22))?.map(g=>g.id)).toEqual(['wave-source']);
    expect(restored.formula).toBeUndefined();
    const [a,b]=restored.s.geometry.apertures;
    expect([a?.widthCells,b?.widthCells]).toEqual([20,20]);
    expect(b!.firstJ-a!.lastJ-1).toBe(2);
    expect(restored.s.stepsRun).toBe(0);
  });
});
