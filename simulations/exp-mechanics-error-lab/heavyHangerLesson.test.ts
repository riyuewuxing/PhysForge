import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState, stepMechanicsErrorLab } from './engine.js';
import { afGeometry, graphItems, tapeGeometry } from './geometry.js';
import { exactHeavyHangerLesson, heavyHangerSummary, heavyHangerWorksheetNote } from './heavyHangerLesson.js';
import { expMechanicsErrorLabPlugin as plugin } from './plugin.js';
import { mechanicsErrorPresets } from './presets.js';

const stock=mechanicsErrorPresets.find(x=>x.id==='af-heavy-hanger-bend')!;
const p=resolvePluginParams(plugin.paramSchema,stock.params);
const X=[.02,.05,.1,.2,.35,.5],M=.4,g=9.8;
describe('X01 exact large-hanger bend: changing total mass is not a linear calibration',()=>{
  it('preserves six distinct samples on the full mass-dependent concave curve',()=>{
    const s=createInitialState(p);
    expect(s.afCurve).toHaveLength(6);
    expect(s.analyticInterceptA).toBe(0);
    expect(s.analyticInterceptF).toBeCloseTo(0,14);
    let last=1/M;
    for(const [i,{fAppN,aAnalytic,aMeasured}] of s.afCurve.entries()){
      const m=X[i]!;
      expect(fAppN).toBeCloseTo(g*m,13);
      expect(aAnalytic).toBeCloseTo(fAppN/(M+m),13);
      expect(aMeasured).toBeCloseTo(aAnalytic,13);
      if(i){
        const l=s.afCurve[i-1]!;
        const k=(aMeasured-l.aMeasured)/(fAppN-l.fAppN);
        expect(k).toBeGreaterThan(0);expect(k).toBeLessThan(last);last=k;
      }
    }
    expect(s.afCurve[0]!.fAppN).toBeGreaterThan(0);
    expect(s.afCurve.at(-1)!.aAnalytic).toBeCloseTo(4.9/.9,13);
    expect(4.9/M).toBeCloseTo(12.25,13);
  });
  it('distinguishes the unconstrained six-point least-squares slope from the tangent and the positive fit offset from theory',()=>{
    const s=createInitialState(p),x=s.afCurve.map(z=>z.fAppN),y=s.afCurve.map(z=>z.aMeasured);
    const mean=(z:readonly number[])=>z.reduce((a,b)=>a+b,0)/z.length;
    const xm=mean(x),ym=mean(y);
    const k=mean(x.map((z,i)=>(z-xm)*(y[i]!-ym)))/mean(x.map(z=>(z-xm)**2));
    expect(s.slopeFit).toBeCloseTo(k,13);
    expect(s.interceptFitA).toBeCloseTo(ym-k*xm,13);
    expect(s.interceptFitA).toBeGreaterThan(.7);
    expect(1/k).toBeGreaterThan(2*M);
    expect(heavyHangerSummary(s,p)).toContain('k=1.047 ≠ 1/M=2.50 kg⁻¹');
    expect(afGeometry(s,p).data.theory[0]).toEqual({f:0,a:0});
  });
  it('does not change the six-sample regression when the active experiment, demo clock or ruler zero changes',()=>{
    const s=createInitialState(p);
    for(const m of [0,.21,.5]){
      const u={...p,hangerMassKg:m}, n=createInitialState(u);
      expect(exactHeavyHangerLesson(u)).toBe(true);
      expect(n.afCurve).toEqual(s.afCurve);
      expect(n.tapeDots).not.toEqual(s.tapeDots);
      expect(n.aTrueMps2).toBeCloseTo(g*m/(M+m),13);
      expect(M*n.aTrueMps2).toBeCloseTo(g*m-m*n.aTrueMps2,13);
      expect(stepMechanicsErrorLab(n,u,1/60).nextState.tapeDots).toEqual(n.tapeDots);
      const r=tapeGeometry(n,u).dots,move=tapeGeometry(n,{...u,rulerOffsetCm:4}).dots;
      for(const [i,t] of move.entries()){
        expect(t.x).toBe(r[i]!.x);
        expect(t.reading).toBeCloseTo(r[i]!.reading-4,13);
      }
    }
  });
  it('adds one print-only explanatory text without changing any plot element or other presets',()=>{
    const s=createInitialState(p),native=plugin.exportDiagramIR!(s,p).primitives;
    expect(native.at(-1)).toMatchObject({kind:'text',x:0,y:.8,text:heavyHangerWorksheetNote(s,p)});
    expect(native.at(-1)).toMatchObject({text:expect.stringContaining('圆点为模拟逐差')});
    const ink=graphItems(s,p,false).map(x=>x.primitive);
    expect(native.slice(0,ink.length)).toEqual(ink);
    expect(ink.filter(x=>x.kind==='circle')).toHaveLength(6);
    expect(ink.filter(x=>x.kind==='polyline')).toHaveLength(2);
    for(const v of [...mechanicsErrorPresets.filter(x=>x.id!==stock.id).map(x=>resolvePluginParams(plugin.paramSchema,x.params)),
      {...p,readingNoiseMm:.1},{...p,trackTiltDeg:.5}]){
      expect(exactHeavyHangerLesson(v)).toBe(false);
      const notes=graphItems(createInitialState(v),v).filter(x=>x.role==='worksheet-note');
      // The compensated-origin stock now has its own distinct worksheet note.
      // Preserve the negative control against heavy-hanger text in every neighbor.
      if(v.scenario==='ideal-compensated'){
        expect(notes).toHaveLength(1);
        expect(notes[0]!.primitive).toMatchObject({kind:'text',text:expect.stringContaining('理论过原点')});
        expect(notes[0]!.primitive).not.toMatchObject({text:expect.stringContaining('m≪M 才')});
      }else expect(notes).toHaveLength(0);
    }
  });
});
