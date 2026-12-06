import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState, stepMechanicsErrorLab } from './engine.js';
import { afGeometry, graphItems, tapeGeometry } from './geometry.js';
import { exactIdealCompensatedLesson, idealCompensatedIntercepts, idealCompensatedWorksheetNote } from './idealCompensatedLesson.js';
import { expMechanicsErrorLabPlugin as plugin } from './plugin.js';
import { mechanicsErrorPresets } from './presets.js';

const stock=mechanicsErrorPresets.find(x=>x.id==='af-ideal-compensated-origin')!;
const p=resolvePluginParams(plugin.paramSchema,stock.params);
const masses=[.01,.02,.03,.04,.05,.06],M=.4,g=9.8;

describe('X01 compensated origin: zero theoretical bias is not a constrained linear fit',()=>{
  it('separates the exact origin, finite-mass curve, and six positive simulated samples',()=>{
    const s=createInitialState(p);
    expect(s.analyticInterceptA).toBeCloseTo(0,14);
    expect(s.analyticInterceptF).toBeCloseTo(0,14);
    expect(afGeometry(s,p).data.theory[0]).toEqual({f:0,a:0});
    expect(s.afCurve).toHaveLength(6);
    for(const [i,q] of s.afCurve.entries()){
      const m=masses[i]!;
      expect(q.fAppN).toBeCloseTo(m*g,13);
      expect(q.fAppN).toBeGreaterThan(0);
      expect(q.aAnalytic).toBeCloseTo(m*g/(M+m),13);
      expect(q.aMeasured).toBeCloseTo(q.aAnalytic,13);
      expect(q.aAnalytic).toBeLessThan(q.fAppN/M);
    }
    expect(s.aTrueMps2).toBeCloseTo(.04*g/.44,13);
    expect((.04*g/M)/s.aTrueMps2-1).toBeCloseTo(.1,13);
  });
  it('keeps the independent unconstrained OLS intercept and slope distinct from the theory',()=>{
    const s=createInitialState(p),x=masses.map(m=>m*g),y=masses.map(m=>m*g/(M+m));
    const mean=(v:readonly number[])=>v.reduce((a,b)=>a+b,0)/v.length;
    const xb=mean(x),yb=mean(y);
    const k=mean(x.map((v,i)=>(v-xb)*(y[i]!-yb)))/mean(x.map(v=>(v-xb)**2));
    expect(s.slopeFit).toBeCloseTo(k,13);
    expect(s.slopeFit).toBeLessThan(1/M);
    expect(s.interceptFitA).toBeCloseTo(yb-k*xb,13);
    expect(s.interceptFitA).toBeCloseTo(.0475747503560765,12);
    expect(s.interceptFitF).toBeLessThan(0);
    expect(idealCompensatedIntercepts(s)).toBe('理论过原点 · OLS 外推 a₀=0.0476 m/s²');
    expect(s.rSquared).toBeGreaterThan(.998);
  });
  it('keeps the force sweep invariant under active hanger, ruler and time changes',()=>{
    const s=createInitialState(p);
    for(const m of [0,.05,.5]){
      const u={...p,hangerMassKg:m},n=createInitialState(u);
      expect(exactIdealCompensatedLesson(u)).toBe(true);
      expect(n.afCurve).toEqual(s.afCurve);
      expect(n.aTrueMps2).toBeCloseTo(m*g/(M+m),13);
      expect(stepMechanicsErrorLab(n,u,1/60).nextState.tapeDots).toEqual(n.tapeDots);
      const a=tapeGeometry(n,u).dots,b=tapeGeometry(n,{...u,rulerOffsetCm:4}).dots;
      for(const [i,d] of b.entries()){
        expect(d.x).toBe(a[i]!.x);
        expect(d.reading).toBeCloseTo(a[i]!.reading-4,12);
      }
    }
  });
  it('adds only the scoped worksheet note, retaining all six measured circles and both curves',()=>{
    const s=createInitialState(p),items=graphItems(s,p),native=plugin.exportDiagramIR!(s,p).primitives;
    expect(items.at(-1)).toMatchObject({role:'worksheet-note',primitive:{kind:'text',x:0,y:.8,text:idealCompensatedWorksheetNote(s)}});
    expect(native.at(-1)).toEqual(items.at(-1)!.primitive);
    expect(items.filter(x=>x.role==='measured'&&x.primitive.kind==='circle')).toHaveLength(6);
    expect(items.filter(x=>x.primitive.kind==='polyline').map(x=>x.role)).toEqual(['theory','fit']);
    expect(graphItems(s,p,false).every(x=>x.role!=='worksheet-note')).toBe(true);
    for(const v of [...mechanicsErrorPresets.filter(x=>x.id!==stock.id).map(x=>resolvePluginParams(plugin.paramSchema,x.params)),{...p,readingNoiseMm:.1},{...p,trackTiltDeg:.5}]){
      expect(exactIdealCompensatedLesson(v)).toBe(false);
      expect(graphItems(createInitialState(v),v).some(x=>x.primitive.kind==='text'&&x.primitive.text.includes('理论过原点'))).toBe(false);
    }
  });
});
