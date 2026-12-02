import { describe, expect, it } from 'vitest';
import { defineSimulationPlugin } from '@physforge/sim-sdk';
import {
  computeFftSpectrum,
  computePhaseLoopArea,
  fitDampedHarmonic,
  fitExponential,
  fitLinear,
  fitPolynomial,
  parsePhysicsCsv,
  runParameterSweep, replayParameterSweep, readSweepReplaySpec,
  buildCsvExperiment, SYNTHETIC_DAMPED_CSV, csvSourceLabel, requireUniformSampleInterval, replayCsvExperiment
} from './index.js';

describe('analysis-lab algorithms', () => {
  it('parses Phyphox semicolon/comma-decimal CSV and Tracker multi-row headers', () => {
    const phyphoxCsv = [
      'Time (s);Acceleration x (m/s^2);Acceleration y (m/s^2)',
      '0,000;0,125;-9,810',
      '0,020;0,250;-9,805',
      '0,040;0,375;-9,800'
    ].join('\n');

    const parsedPhy = parsePhysicsCsv(phyphoxCsv);
    expect(parsedPhy.detectedDialect).toBe('phyphox-semicolon');
    expect(parsedPhy.headers).toEqual([
      'Time (s)',
      'Acceleration x (m/s^2)',
      'Acceleration y (m/s^2)'
    ]);
    expect(parsedPhy.rows).toHaveLength(3);
    expect(parsedPhy.rows[0]!['Acceleration y (m/s^2)']).toBeCloseTo(-9.81, 6);

    const trackerCsv = [
      'mass_A',
      't\tx\ty',
      '0.0\t0.10\t2.00',
      '0.1\t0.25\t1.95'
    ].join('\n');
    const parsedTracker = parsePhysicsCsv(trackerCsv);
    expect(parsedTracker.detectedDialect).toBe('tracker-multirow');
    expect(parsedTracker.headers).toEqual(['t', 'x', 'y']);
    expect(parsedTracker.rows[1]!['x']).toBeCloseTo(0.25, 6);
  });

  it('fits linear, polynomial, exponential, and damped harmonic curves with high R^2', () => {
    const xs = [0, 1, 2, 3, 4, 5];
    const lin = fitLinear(xs, xs.map((x) => 2.5 * x - 1.2));
    expect(lin.params[0]).toBeCloseTo(2.5, 8);
    expect(lin.params[1]).toBeCloseTo(-1.2, 8);
    expect(lin.rSquared).toBeCloseTo(1, 8);

    const poly = fitPolynomial(xs, xs.map((x) => 1.5 * x * x - 2 * x + 3), 2);
    expect(poly.params[2]).toBeCloseTo(1.5, 6);
    expect(poly.rSquared).toBeCloseTo(1, 8);

    const expXs = Array.from({ length: 20 }, (_, i) => i * 0.25);
    const expYs = expXs.map((x) => 4.2 * Math.exp(-0.6 * x) + 1.5);
    const expFit = fitExponential(expXs, expYs);
    expect(expFit.rSquared).toBeGreaterThan(0.9999);
    expect(expFit.params[1]).toBeCloseTo(-0.6, 3);

    // Damped harmonic fit y(t) = 2.5 * exp(-0.18*t) * cos(4.2*t + 0.4) + 0.3
    const dt = 0.02;
    const ts = Array.from({ length: 200 }, (_, i) => i * dt);
    const ys = ts.map((t) => 2.5 * Math.exp(-0.18 * t) * Math.cos(4.2 * t + 0.4) + 0.3);
    const harm = fitDampedHarmonic(ts, ys);
    expect(harm.rSquared).toBeGreaterThan(0.999);
    expect(harm.params[0]).toBeCloseTo(2.5, 1);
    expect(harm.params[1]).toBeCloseTo(0.18, 2);
    expect(harm.params[2]).toBeCloseTo(4.2, 2);
  });

  it('computes accurate Radix-2 FFT peak frequencies and Green theorem closed-loop area', () => {
    const dt = 0.005; // 200 Hz sampling
    const n = 512;
    const samples = Array.from({ length: n }, (_, i) => {
      const t = i * dt;
      return 1.2 * Math.sin(2 * Math.PI * 12.5 * t) + 0.4 * Math.cos(2 * Math.PI * 27 * t) + 2.0;
    });

    const spec = computeFftSpectrum(samples, dt, { window: 'hann', removeDc: true });
    expect(spec.peaks.length).toBeGreaterThanOrEqual(2);
    expect(spec.peaks[0]!.frequency).toBeCloseTo(12.5, 1);
    expect(spec.peaks[1]!.frequency).toBeCloseTo(27.0, 1);

    // Ellipse (a cos t, b sin t) -> Area = pi * a * b
    const a = 3;
    const b = 2;
    const m = 400;
    const xs = Array.from({ length: m }, (_, i) => a * Math.cos((2 * Math.PI * i) / m));
    const ys = Array.from({ length: m }, (_, i) => b * Math.sin((2 * Math.PI * i) / m));
    const area = computePhaseLoopArea(xs, ys);
    expect(area.magnitudeArea).toBeCloseTo(Math.PI * a * b, 2);
  });

  it('executes headless parameter sweep deterministically', () => {
    interface P {
      k: number;
      [key: string]: number | boolean | string;
    }
    const plugin = defineSimulationPlugin<P, { t: number; v: number }>({
      meta: {
        id: 'sweep-dummy',
        title: 'Sweep Dummy',
        textbookRef: '必修二',
        curriculumTags: ['科学探究'],
        difficulty: '基础新授',
        version: '1.0.0'
      },
      paramSchema: [{ key: 'k', kind: 'number', label: 'k', min: 1, max: 10, step: 1, defaultValue: 2 }],
      presets: [],
      engine: {
        createInitialState: () => ({ t: 0, v: 0 }),
        step: (s, p, dt) => ({ nextState: { t: s.t + dt, v: s.v + p.k * dt }, events: [] }),
        computeObservables: (s) => ({ v: s.v })
      },
      layers: [],
      telemetryChannels: [],
      renderCanvas: () => {}
    });

    const result = runParameterSweep(plugin, {
      paramKey: 'k',
      values: [1, 2, 4],
      steps: 10,
      dt: 0.1
    });
    expect(result.source).toBe('simulation');
    expect(result.modelVersion).toBe('1.0.0');
    expect(result.dtSeconds).toBe(.1);
    expect(result.points.map(pt=>pt.params.k)).toEqual([1,2,4]);
    expect(result.points.map(pt=>pt.completedSteps)).toEqual([10,10,10]);
    expect(result.points[0]?.observableUnits.v).toBeNull();
    expect(()=>runParameterSweep(plugin,{paramKey:'k',values:[0],steps:10,dt:.1})).toThrow('outside');
    expect(()=>runParameterSweep(plugin,{paramKey:'k',values:[1],steps:-1,dt:.1})).toThrow('limits');
    expect(()=>runParameterSweep(plugin,{paramKey:'k',values:[1],steps:1,dt:NaN})).toThrow('limits');
    expect(()=>runParameterSweep(plugin,{paramKey:'k',values:[1],steps:1,dt:.1,baseParams:{k:NaN}})).toThrow('clamped');
    expect(()=>runParameterSweep(plugin,{paramKey:'k',values:[1],steps:1,dt:.1,metricKeys:['unknown']})).toThrow('Missing');
    const restored=replayParameterSweep(plugin,JSON.parse(JSON.stringify(result)));
    expect(restored.points).toEqual(result.points);
    const damaged={...result,points:result.points.map((p,i)=>i===0?{...p,finalObservables:{v:999}}:p)};
    expect(()=>replayParameterSweep(plugin,damaged)).toThrow('differs');
    expect(()=>replayParameterSweep(plugin,{...result,modelVersion:'older'})).toThrow('version');
    expect(()=>readSweepReplaySpec({...result,requestedSteps:1000000})).toThrow('Invalid');
    expect(result.points.map((pt) => pt.finalObservables['v'])).toEqual([
      expect.closeTo(1, 10),
      expect.closeTo(2, 10),
      expect.closeTo(4, 10)
    ]);
  });
});


describe('finite-step contract in headless parameter sweeps',()=>{
  it('uses actual partial terminal time, never repeats a terminal step, and releases the state',()=>{
    type P={k:number};type S={x:number};
    let steps=0,disposed=0;
    const p=defineSimulationPlugin<P,S>({
      meta:{id:'finite-step-dummy',title:'Finite step dummy',textbookRef:'必修二',curriculumTags:['科学探究'],difficulty:'基础新授',version:'1.0.0'},
      paramSchema:[{key:'k',kind:'number',label:'k',min:1,max:10,step:1,defaultValue:2}],
      presets:[],layers:[],telemetryChannels:[],renderCanvas:()=>{},
      engine:{
        createInitialState:()=>({x:0}),
        step:(s,_p,_dt)=>{steps++;return {nextState:{x:s.x+.025},events:[{id:'stop',time:.025,label:'terminal'}],advancedTime:.025,halt:true};},
        computeObservables:s=>({x:s.x}),
        disposeState:s=>{expect(s.x).toBe(.025);disposed++;}
      }
    });
    const result=runParameterSweep(p,{paramKey:'k',values:[1,2],steps:10,dt:.1});
    expect(steps).toBe(2);expect(disposed).toBe(2);
    expect(result.points.map(p=>p.finalTime)).toEqual([.025,.025]);
    expect(result.points.map(p=>p.eventCount)).toEqual([1,1]);
  });
  it('rejects an unready solver rather than returning zero-time results and frees its state',()=>{
    type P={k:number};let disposed=0;
    const p=defineSimulationPlugin<P,{x:number}>({
      meta:{id:'unready-dummy',title:'Unready dummy',textbookRef:'必修二',curriculumTags:['科学探究'],difficulty:'基础新授',version:'1.0.0'},
      paramSchema:[{key:'k',kind:'number',label:'k',min:1,max:10,step:1,defaultValue:2}],
      presets:[],layers:[],telemetryChannels:[],renderCanvas:()=>{},
      engine:{createInitialState:()=>({x:0}),step:s=>({nextState:s,events:[],advancedTime:0}),computeObservables:s=>({x:s.x}),disposeState:()=>{disposed++;}}
    });
    expect(()=>runParameterSweep(p,{paramKey:'k',values:[1],steps:10,dt:.1})).toThrow('engine did not advance');
    expect(disposed).toBe(1);
  });
});


describe('experiment evidence and input honesty',()=>{
  it('preserves raw source, units, row identity and exclusions without pretending the source is measured',()=>{
    const raw='t (s);x [cm];flag\n0;1,25;0\n1;bad;0\n2;5,25;0\n3;;0\n4;9,25;0';
    const source={kind:'imported',filename:'sample.csv'} as const;
    const {record}=buildCsvExperiment(raw,source,{x:'t (s)',y:'x [cm]'},'linear');
    expect(record.rawCsv).toBe(raw);
    expect(record.source).toEqual(source);
    expect(record.selection).toEqual({x:{header:'t (s)',unit:'s'},y:{header:'x [cm]',unit:'cm'}});
    expect(record.fit.params).toEqual([expect.closeTo(2,10),expect.closeTo(1.25,10)]);
    expect(record.excludedRecords).toEqual([3,5]);
    expect(record.fit.samples.map(s=>s.record)).toEqual([2,4,6]);
    expect(record.issues).toHaveLength(2);
    expect(record.fit.samples.every(s=>Math.abs(s.residual)<1e-10)).toBe(true);
    expect(JSON.parse(JSON.stringify(record))).toEqual(record);
    expect(csvSourceLabel(source)).toContain('未核实');
  });
  it('labels the deterministic demo as synthetic and preserves declared units',()=>{
    const source={kind:'synthetic',generator:'damped-oscillator-v1'} as const;
    const {record}=buildCsvExperiment(SYNTHETIC_DAMPED_CSV,source,{x:'Time (s)',y:'Velocity x (m/s)'},'damped-harmonic');
    expect(record.source.kind).toBe('synthetic');
    expect(record.fit.samples).toHaveLength(80);
    expect(record.fit.rSquared).toBeGreaterThan(.999);
    expect(csvSourceLabel(source)).toContain('非实测');
  });
  it('rejects duplicate or dangerous headers, extra columns, ambiguous fits and non-decimal values',()=>{
    for(const raw of ['t,t\n1,2\n2,3','t,__proto__\n1,2\n2,3','t,x\n1,2,3\n2,3'])
      expect(()=>parsePhysicsCsv(raw)).toThrow();
    const p=parsePhysicsCsv('t,x\n0,0x10\n1,2\n2,3');
    expect(p.issues).toEqual([{record:2,column:'x',reason:'invalid'}]);
    expect(()=>buildCsvExperiment('t,x\n1,2\n1,3',{kind:'manual',editedFrom:'manual'},{x:'t',y:'x'},'linear')).toThrow('distinct');
    expect(()=>buildCsvExperiment('t,x\n0,1\n1,2',{kind:'manual',editedFrom:'manual'},{x:'t',y:'t'},'linear')).toThrow('distinct');
  });
  it('rejects irregular or duplicate time samples instead of silently estimating a frequency',()=>{
    expect(requireUniformSampleInterval([0,.01,.02,.03])).toBeCloseTo(.01,12);
    for(const t of [[0,.01,.01,.03],[0,.01,.03,.04],[0,.01,NaN],[.03,.02,.01]])
      expect(()=>requireUniformSampleInterval(t)).toThrow();
    expect(()=>computeFftSpectrum([0,1,NaN,0],.01)).toThrow('finite');
  });
});


describe('scientific fit evidence',()=>{
  it('fits tiny physical coordinates and large time offsets without a zero-slope shortcut',()=>{
    const tiny=[0,1e-9,2e-9,3e-9],small=fitLinear(tiny,tiny.map(x=>2e6*x+1e-3));
    expect(small.params[0]).toBeCloseTo(2e6,6);
    const shifted=[1e9,1e9+1,1e9+2,1e9+3];
    const fit=fitLinear(shifted,[2,5,8,11]);
    expect(fit.params[0]).toBeCloseTo(3,10);
    expect(fit.evaluate(1e9+2)).toBeCloseTo(8,10);
    expect(()=>fitLinear([1,1],[1,2])).toThrow('range');
  });
  it('reports null R² for constant Y, units for coefficients, and OLS standard errors with actual degrees of freedom',()=>{
    const source={kind:'manual',editedFrom:'manual'} as const;
    const constant=buildCsvExperiment('t (s),x (m)\n0,2\n1,2\n2,2',source,{x:'t (s)',y:'x (m)'},'linear').record;
    expect(constant.fit.rSquared).toBeNull();
    expect(constant.fit.parameterUnits).toEqual(['m/(s)','m']);
    expect(constant.fit.linearStandardErrors).toEqual({slope:0,intercept:0,residualDegreesOfFreedom:1});
    const noisy=buildCsvExperiment('t (s),x (m)\n0,1\n1,2\n2,2\n3,4',source,{x:'t (s)',y:'x (m)'},'linear').record;
    expect(noisy.fit.linearStandardErrors?.residualDegreesOfFreedom).toBe(2);
    const sse=noisy.fit.samples.reduce((a,r)=>a+r.residual*r.residual,0);
    expect(noisy.fit.linearStandardErrors?.slope).toBeCloseTo(Math.sqrt(sse/2/5),12);
    expect(noisy.fit.linearStandardErrors?.intercept).toBeCloseTo(Math.sqrt(sse/2*(.25+2.25/5)),12);
  });
  it('does not certify arbitrary raw input as the built-in synthetic generator',()=>{
    expect(()=>buildCsvExperiment('t,x\n0,1\n1,2',{kind:'synthetic',generator:'damped-oscillator-v1'},{x:'t',y:'x'},'linear')).toThrow('generator');
  });
  it('records the actual time origin and offset of a shifted damped oscillator',()=>{
    const ts=Array.from({length:200},(_,i)=>10+i*.02);
    const raw=['t (s),x (m)',...ts.map(t=>t+','+(2.5*Math.exp(-.18*(t-10))*Math.cos(4.2*(t-10)+.4)+.3))].join('\n');
    const {record}=buildCsvExperiment(raw,{kind:'manual',editedFrom:'manual'},{x:'t (s)',y:'x (m)'},'damped-harmonic');
    expect(record.fit.xOrigin).toBe(10);
    expect(record.fit.params[4]).toBeCloseTo(.3,2);
    expect(record.fit.formulaLatex).toContain('u=x-(');
    expect(record.fit.parameterUnits).toEqual(['m','1/(s)','rad/(s)','rad','m']);
    expect(record.fit.rSquared).toBeGreaterThan(.999);
  });
});

describe('CSV experiment evidence replay',()=>{
  it('recomputes the evidence from original samples and rejects changed raw or derived data',()=>{
    const record=buildCsvExperiment('t (s),x (m)\n0,1\n1,3\n2,5',{kind:'imported',filename:'test.csv'},{x:'t (s)',y:'x (m)'},'linear').record;
    const copy=JSON.parse(JSON.stringify(record));
    expect(replayCsvExperiment(copy)).toEqual(record);
    expect(()=>replayCsvExperiment({...copy,fit:{...copy.fit,params:[99,1]}})).toThrow('recomputation');
    expect(()=>replayCsvExperiment({...copy,rawCsv:copy.rawCsv.replace('1,3','1,30')})).toThrow('recomputation');
    expect(()=>replayCsvExperiment({...copy,fit:{...copy.fit,algorithmVersion:'unknown'}})).toThrow('algorithm');
    expect(()=>replayCsvExperiment({...copy,source:{kind:'synthetic',generator:'damped-oscillator-v1'}})).toThrow('generator');
    expect(()=>replayCsvExperiment({...copy,unrecognized:{nested:{}}})).toThrow('recomputation');
  });
});
