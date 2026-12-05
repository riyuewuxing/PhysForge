import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { emLcRlcOscillationPlugin, lcScene } from './plugin.js';
import { lcRlcPresets } from './presets.js';
import {
  checkInvariants,
  computeLcNaturalOmega,
  computeImpedanceSummary,
  computeObservables,
  createInitialState,
  stepLcRlcOscillation,
  type LcRlcParams
} from './engine.js';

function getPreset(idx: number): LcRlcParams {
  return resolvePluginParams(emLcRlcOscillationPlugin.paramSchema, lcRlcPresets[idx]!.params);
}

describe('em-lc-rlc-oscillation period, 20-cycle conservation, and resonance peak (E09)', () => {
  it('conserves LC energy (< 1e-5) over 20 full periods and matches T = 2*pi*sqrt(L*C) (< 1e-5)', () => {
    const params = getPreset(0);
    const w0 = computeLcNaturalOmega(params);
    const expectedT = (2 * Math.PI) / w0;
    const initial = createInitialState(params);
    let st = initial;
    const dt = expectedT / 50;
    for (let i = 0; i < 20 * 50; i++) {
      st = stepLcRlcOscillation(st, params, dt).nextState;
    }

    expect(st.measuredPeriod).not.toBeNull();
    expect(Math.abs(st.measuredPeriod! - expectedT) / expectedT).toBeLessThan(1e-5);
    const reports = checkInvariants(st, initial, params);
    expect(reports.every(r=>r.passed)).toBe(true);
    expect(Math.abs(st.energyElectricJ+st.energyMagneticJ-initial.initialEnergyJ)/initial.initialEnergyJ).toBeLessThan(1e-5);
  });

  it('reaches exact resonance current amplitude Um / R at omega = 1/sqrt(LC)', () => {
    const resParams = getPreset(1); // omega = 1/sqrt(0.25*0.1) = 6.324555, Um=10, R=2 => Ipeak = 5.0 A
    let st = createInitialState(resParams);
    // Decay time constant tau = 2L/R = 0.25 s; integrate 4 s (> 16 tau) to true steady state
    for (let i = 0; i < 400; i++) {
      st = stepLcRlcOscillation(st, resParams, 0.01).nextState;
    }
    let peakI = 0;
    for (let i = 0; i < 200; i++) {
      st = stepLcRlcOscillation(st, resParams, 0.005).nextState;
      peakI = Math.max(peakI, Math.abs(st.currentI));
    }
    const expectedI = resParams.driveVoltAmpUm / resParams.resistanceR;
    expect(Math.abs(peakI - expectedI) / expectedI).toBeLessThan(1e-4);
  });

  it('handles zero drive voltage and zero dt boundaries cleanly', () => {
    const p0: LcRlcParams = { ...getPreset(1), driveVoltAmpUm: 0 };
    const s0 = createInitialState(p0);
    expect(stepLcRlcOscillation(s0, p0, 0).nextState).toEqual(s0);
    const s1 = stepLcRlcOscillation(s0, p0, 0.1).nextState;
    expect(Number.isFinite(s1.chargeQ)).toBe(true);
  });
});

describe('E09 independent physical oracles and truthful observation boundaries',()=>{
  const run=(p:LcRlcParams,t:number)=>{
    let s=createInitialState(p);const n=Math.ceil(t/.013);
    for(let i=0;i<n;i++)s=stepLcRlcOscillation(s,p,t/n).nextState;
    return s;
  };
  it('does not silently add resistance to a lossless off-resonance driven circuit',()=>{
    const p={...getPreset(1),resistanceR:0,driveOmega:4},z=computeImpedanceSummary(p);
    expect(z.zMag).toBeCloseTo(Math.abs(4*p.inductanceH-1/(4*p.capacitanceF)),12);
    expect(z.responseKind).toBe(2);
    expect(z.referenceCurrentPeak).toBeCloseTo(p.driveVoltAmpUm/z.zMag,12);
  });
  it('lossless exact resonance has no finite periodic current amplitude and follows the secular solution',()=>{
    const p={...getPreset(1),resistanceR:0,driveOmega:computeLcNaturalOmega(getPreset(1))},w=p.driveOmega,t=1.137;
    const z=computeImpedanceSummary(p),s=run(p,t),A=p.driveVoltAmpUm/(2*p.inductanceH*w);
    expect(z.zMag).toBeLessThan(1e-12);
    expect(z.responseKind).toBe(3);
    expect(z.referenceCurrentPeak).toBeUndefined();
    expect(s.chargeQ).toBeCloseTo(A*t*Math.sin(w*t),6);
    expect(s.currentI).toBeCloseTo(A*(Math.sin(w*t)+w*t*Math.cos(w*t)),6);
    expect(s.jouleHeatJ).toBe(0);
    expect(s.sourceWorkJ).toBeCloseTo(s.energyElectricJ+s.energyMagneticJ,6);
  });
  it('integrates heat independently in a damped circuit and matches the analytical trajectory',()=>{
    const p=getPreset(2),t=1.137,s=run(p,t),a=p.resistanceR/(2*p.inductanceH),w0=1/Math.sqrt(p.inductanceH*p.capacitanceF),w=Math.sqrt(w0*w0-a*a);
    const q=p.initialChargeC*Math.exp(-a*t)*(Math.cos(w*t)+a/w*Math.sin(w*t));
    const i=-p.initialChargeC*Math.exp(-a*t)*w0*w0/w*Math.sin(w*t);
    expect(s.chargeQ).toBeCloseTo(q,6);expect(s.currentI).toBeCloseTo(i,6);
    const heat=p.initialChargeC**2/(2*p.capacitanceF)-q*q/(2*p.capacitanceF)-p.inductanceH*i*i/2;
    expect(s.jouleHeatJ).toBeCloseTo(heat,6);
    expect(s.sourceWorkJ).toBe(0);
    expect(checkInvariants(s,createInitialState(p),p).every(r=>r.passed)).toBe(true);
  });
  it('distinguishes critical and overdamped free decay without inventing a measured period',()=>{
    for(const R of [2,3]){
      const p={...getPreset(2),inductanceH:.25,capacitanceF:.25,resistanceR:R},t=.91,s=run(p,t),a=R/(2*p.inductanceH),w0=4;
      const beta=Math.sqrt(Math.max(0,a*a-w0*w0));
      const q=beta===0?p.initialChargeC*(1+a*t)*Math.exp(-a*t):p.initialChargeC*Math.exp(-a*t)*(Math.cosh(beta*t)+a/beta*Math.sinh(beta*t));
      const i=beta===0?-p.initialChargeC*w0*w0*t*Math.exp(-a*t):-p.initialChargeC*w0*w0/beta*Math.exp(-a*t)*Math.sinh(beta*t);
      expect(s.chargeQ).toBeCloseTo(q,6);expect(s.currentI).toBeCloseTo(i,6);
      expect(s.measuredPeriod).toBeNull();expect(computeObservables(s).measuredPeriod).toBeUndefined();
      expect(s.dampingRegime).toBe(R===2?2:3);
    }
  });
  it('a corrupted damped or driven stored energy cannot pass a zero-error finite-number audit',()=>{
    for(const p of [getPreset(1),getPreset(2)]){
      const initial=createInitialState(p),s=run(p,.73);
      expect(checkInvariants({...s,energyElectricJ:s.energyElectricJ+.25},initial,p).some(r=>!r.passed)).toBe(true);
    }
  });
  it('does not publish an unobserved period as a zero-second measurement',()=>{
    expect(computeObservables(createInitialState(getPreset(0))).measuredPeriod).toBeUndefined();
  });
  it('includes actual driven energy and a signed work ledger, not just a bounded theoretical amplitude',()=>{
    const p={...getPreset(1),driveOmega:5.1,resistanceR:1.2},s=run(p,.823);
    const Q=s.jouleHeatJ,W=s.sourceWorkJ;
    expect(Q).toBeGreaterThan(0);
    expect(W).toBeCloseTo(s.energyElectricJ+s.energyMagneticJ+Q,6);
    expect(computeObservables(s).energyResidualJ).toBeCloseTo(0,6);
  });
});

describe('E09 exact independent driven and boundary checks',()=>{
  it('matches lossless off-resonance superposition rather than treating the particular solution as the actual trajectory',()=>{
    const p={...getPreset(1),resistanceR:0,driveOmega:4},w0=computeLcNaturalOmega(p),w=p.driveOmega,A=p.driveVoltAmpUm/(p.inductanceH*(w0*w0-w*w)),t=.932;
    let s=createInitialState(p);for(let j=0;j<100;j++)s=stepLcRlcOscillation(s,p,t/100).nextState;
    expect(s.chargeQ).toBeCloseTo(A*(Math.cos(w*t)-Math.cos(w0*t)),6);
    expect(s.currentI).toBeCloseTo(A*(-w*Math.sin(w*t)+w0*Math.sin(w0*t)),6);
    expect(s.reference.steadyCurrentPeak).toBeUndefined();expect(s.reference.responseKind).toBe(2);
  });
  it('resonance with zero drive is degenerate but does not grow or publish an undefined phase',()=>{
    const p={...getPreset(1),resistanceR:0,driveVoltAmpUm:0,driveOmega:computeLcNaturalOmega(getPreset(1))};
    const s=stepLcRlcOscillation(createInitialState(p),p,.5).nextState,o=computeObservables(s);
    expect(s.reference.responseKind).toBe(4);expect(o.referenceCurrentPeak).toBeUndefined();expect(o.referencePhaseRad).toBeUndefined();
    expect(s.chargeQ).toBe(0);expect(s.currentI).toBe(0);expect(s.sourceWorkJ).toBe(0);
  });
  it('damped driven source work is independently accumulated, including negative instantaneous power',()=>{
    const p={...getPreset(1),resistanceR:.8,driveOmega:4},initial=createInitialState(p);
    let s=initial,negative=false,previousQ=0;
    for(let j=0;j<500;j++){s=stepLcRlcOscillation(s,p,.004).nextState;negative ||= s.drivePowerW<0;expect(s.jouleHeatJ).toBeGreaterThanOrEqual(previousQ);previousQ=s.jouleHeatJ;}
    expect(negative).toBe(true);expect(s.energyResidualJ).toBeCloseTo(0,6);
    expect(checkInvariants(s,initial,p).every(r=>r.passed)).toBe(true);
  });
});

describe('E09 shared circuit/export and mode-specific controls',()=>{
  const layers=new Set(['circuit','energyBars','phasorPlot']);
  it('keeps capacitor and source gaps and exports the same physical geometry',()=>{
    for(const p of [getPreset(0),getPreset(1),getPreset(2)]){
      const s=createInitialState(p),marks=lcScene(s,p,layers).map(m=>m.primitive);
      expect(emLcRlcOscillationPlugin.exportDiagramIR!(s,p).primitives).toEqual(marks);
      expect(marks.some(q=>q.kind==='line'&&q.x1===-2.73&&q.x2===-2.73&&Math.min(q.y1,q.y2)<.06&&Math.max(q.y1,q.y2)>.06)).toBe(false);
      expect(marks.some(q=>q.kind==='polyline'&&q.points.length===81)).toBe(true);
      if(p.mode==='rlc-ac-resonance')expect(marks.some(q=>q.kind==='line'&&q.y1===-.72&&q.y2===-.72&&Math.min(q.x1,q.x2)<-1.55&&Math.max(q.x1,q.x2)>-1.55)).toBe(false);
    }
  });
  it('does not expose inactive driving controls or fabricated reference curves',()=>{
    const free=getPreset(0),drive=getPreset(1);
    expect(emLcRlcOscillationPlugin.getParamFields!(free).some(f=>f.key==='driveOmega')).toBe(false);
    expect(emLcRlcOscillationPlugin.getControlHandles!(createInitialState(free),free)).toHaveLength(0);
    expect(emLcRlcOscillationPlugin.getParamFields!(drive).some(f=>f.key==='initialChargeC')).toBe(false);
    const singular={...drive,resistanceR:0,driveOmega:computeLcNaturalOmega(drive)},s=createInitialState(singular);
    expect(lcScene(s,singular,layers).some(m=>m.primitive.kind==='text'&&m.primitive.text.includes('无有限周期稳态'))).toBe(true);
    expect(lcScene(s,singular,layers).some(m=>m.primitive.kind==='text'&&m.primitive.text.includes('峰值标尺'))).toBe(false);
  });
});

describe('E09 label and fit regression',()=>{
  it('reserves disjoint world rows for energy bar, summary, period, and resonance rail',()=>{
    const layers=new Set(['circuit','energyBars','phasorPlot']);
    for(let i=0;i<lcRlcPresets.length;i++){
      const p=getPreset(i),s=createInitialState(p),marks=lcScene(s,p,layers);
      const bar=marks.find(m=>m.primitive.kind==='rect'&&m.primitive.width===5.6&&m.primitive.height===.12)?.primitive;
      const summary=marks.find(m=>m.primitive.kind==='text'&&m.primitive.text.startsWith('储能 '));
      expect(bar?.kind).toBe('rect');expect(summary?.slot).toBe(5.6);
      if(bar?.kind!=='rect'||summary?.primitive.kind!=='text')throw Error('missing ledger');
      expect(bar.y-summary.primitive.y).toBeGreaterThanOrEqual(.30);
      const oldPeriod=marks.find(m=>m.primitive.kind==='text'&&m.primitive.text.startsWith('实测'));
      const exactOverdamped=lcRlcPresets[i]?.id==='rlc-overdamped-decay';
      const exactCritical=lcRlcPresets[i]?.id==='rlc-critical-decay';
      const label=exactOverdamped?'过阻尼衰减 · 无振荡周期':exactCritical?'临界阻尼 · 无振荡周期':null;
      const period=label?marks.find(m=>m.primitive.kind==='text'&&m.primitive.text===label):oldPeriod;
      if(label)expect(oldPeriod).toBeUndefined();
      if(p.mode!=='rlc-ac-resonance'){
        expect(period?.slot).toBe(2.8);
        if(period?.primitive.kind!=='text')throw Error('period');
        expect(period.primitive.y-(bar.y+bar.height)).toBeGreaterThan(.25);
      }else{
        const handle=emLcRlcOscillationPlugin.getControlHandles!(s,p)[0]!;
        expect(summary.primitive.y-handle.position.y).toBeGreaterThan(.4);
      }
      for(const [width,height] of [[1024,768],[1440,900],[768,1024]]){
        const vp={width:width!,height:height!,dpr:1,scale:1,offsetX:0,offsetY:0};
        const safe={left:30,right:vp.width-290,top:30,bottom:vp.height-190};
        const fit=emLcRlcOscillationPlugin.fitLcViewport(vp,safe);
        expect(fit).not.toBeNull();expect(emLcRlcOscillationPlugin.lcBoundsFit(fit!,safe)).toBe(true);
      }
    }
  });
});
