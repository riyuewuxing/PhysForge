import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { createInitialState, stepMechanicsErrorLab } from './engine.js';
import { afGeometry, graphItems, tapeGeometry } from './geometry.js';
import { exactOverCompensatedLesson, overCompensatedIntercepts } from './overCompensatedLesson.js';
import { expMechanicsErrorLabPlugin as plugin } from './plugin.js';
import { mechanicsErrorPresets } from './presets.js';

const stock=mechanicsErrorPresets.find(p=>p.id==='af-over-compensated-a-intercept')!;
const p=resolvePluginParams(plugin.paramSchema,stock.params);

describe('X01 exact over-compensated positive acceleration axis',()=>{
  it('separates theory at zero hanger from noisy OLS and never injects a zero-force sweep sample',()=>{
    const state=createInitialState(p);
    const bias=.4*9.8*Math.sin(4*Math.PI/180)-.05;
    expect(state.analyticInterceptA).toBeCloseTo(.558613442692428,13);
    expect(state.analyticInterceptF).toBeCloseTo(-bias,13);
    expect(state.aTrueMps2).toBeCloseTo((.04*9.8+bias)/.44,13);
    expect(state.aDiffMeasuredMps2).not.toBeCloseTo(state.aTrueMps2,5);
    const neverSampled=state.afCurve.map(x=>x.fAppN);
    expect(neverSampled).toHaveLength(6);
    for(const [i,F] of neverSampled.entries())expect(F).toBeCloseTo((i+1)*.098,14);
    const xbar=state.afCurve.reduce((acc,x)=>acc+x.fAppN,0)/6;
    const ybar=state.afCurve.reduce((acc,x)=>acc+x.aMeasured,0)/6;
    const num=state.afCurve.reduce((acc,x)=>acc+(x.fAppN-xbar)*(x.aMeasured-ybar),0);
    const den=state.afCurve.reduce((acc,x)=>acc+(x.fAppN-xbar)**2,0);
    expect(state.interceptFitA).toBeCloseTo(ybar-num/den*xbar,13);
    expect(state.interceptFitA-state.analyticInterceptA).toBeGreaterThan(.02);
    const unladen=createInitialState({...p,hangerMassKg:0});
    expect(unladen.aTrueMps2).toBeCloseTo(bias/.4,13);
    expect(unladen.tapeDots).not.toEqual(state.tapeDots);
    expect(unladen.afCurve).toEqual(state.afCurve);
    const d=unladen.tapeDots.map(x=>x.posCm*.01);
    expect(unladen.aDiffMeasuredMps2).toBeCloseTo((d[6]!-2*d[3]!+d[0]!)/(9*.1**2),13);
  });
  it('adds text, not fake data, to the otherwise unchanged plotted worksheet geometry',()=>{
    const s=createInitialState(p),works=plugin.exportDiagramIR!(s,p).primitives;
    const n=overCompensatedIntercepts(s);
    expect(n).toContain('理论 a₀=+0.5586 m/s²（F=0 未采点）');
    expect(n).toContain('OLS 外推 a=+'+s.interceptFitA.toFixed(4)+' m/s²');
    expect(works.at(-1)).toMatchObject({kind:'mathLabel',x:0,y:.8,text:n+' · 六圆点为模拟逐差'});
    const unannotated=graphItems(s,p,false).map(x=>x.primitive);
    expect(works.slice(0,unannotated.length)).toEqual(unannotated);
    expect(afGeometry(s,p).data.measured).toHaveLength(6);
    expect(afGeometry(s,p).data.theory[0]).toEqual({f:0,a:s.analyticInterceptA});
    expect(afGeometry(s,p).data.fit[0]).toEqual({f:0,a:s.interceptFitA});
  });
  it('preserves true sampled positions and readings when only demonstration time or ruler origin changes',()=>{
    const s=createInitialState(p),moved=tapeGeometry(s,{...p,rulerOffsetCm:4});
    const orig=tapeGeometry(s,p);
    const stepped=stepMechanicsErrorLab(s,p,1/60).nextState;
    expect(stepped.t).toBeCloseTo(1/60,14);
    expect(stepped.tapeDots).toEqual(s.tapeDots);
    expect(stepped.afCurve).toEqual(s.afCurve);
    for(const [i,v] of moved.dots.entries()){
      expect(v.x).toBe(orig.dots[i]!.x);expect(v.reading).toBeCloseTo(orig.dots[i]!.reading-4,14);
    }
    expect(exactOverCompensatedLesson({...p,hangerMassKg:0,rulerOffsetCm:4})).toBe(true);
  });
  it('does not extend the stock annotation to other presets or changed calibration',()=>{
    const variants=[...mechanicsErrorPresets.filter(x=>x.id!==stock.id).map(x=>resolvePluginParams(plugin.paramSchema,x.params)),
      {...p,readingNoiseMm:.2},{...p,trackTiltDeg:3.5},{...p,seed:p.seed+1}];
    for(const u of variants){
      const s=createInitialState(u);
      expect(exactOverCompensatedLesson(u)).toBe(false);
      expect(graphItems(s,u).some(x=>x.primitive.kind==='mathLabel')).toBe(false);
      expect(plugin.exportDiagramIR!(s,u).primitives.some(x=>x.kind==='mathLabel'&&x.text.includes('OLS 外推 a='))).toBe(false);
    }
  });
});
