import {describe,it,expect} from 'vitest';
import {buildCsvExperiment} from './experimentData.js';
import {computeCalibratedSpectrum} from './fftAnalyzer.js';
import {buildSpectrumEvidence,replaySpectrumEvidence} from './spectrumEvidence.js';
import {buildExperimentReport,summarizeResiduals} from './experimentReport.js';
const title={title:'实验 <script>alert(1)</script>',exportedAt:'2026-11-30T00:00:00.000Z'};
describe('calibrated FFT, residual diagnostics and reports',()=>{
  it('retains undoubled DC and Nyquist, and correct interior amplitude across tiny scales',()=>{
    const n=128,dt=1/128;
    const s=computeCalibratedSpectrum(Array.from({length:n},(_,i)=>3+2*Math.cos(2*Math.PI*12*i/n)+4*(-1)**i),dt,'rectangular',false);
    expect(s.frequencies.at(-1)).toBe(64);
    expect(s.magnitudes[0]).toBeCloseTo(3,12);
    expect(s.magnitudes[12]).toBeCloseTo(2,12);
    expect(s.magnitudes.at(-1)).toBeCloseTo(4,12);
    expect(s.peaks[0]?.frequency).toBe(64);
    expect(s.equivalentNoiseBandwidthHz).toBeCloseTo(1,12);
    const tiny=computeCalibratedSpectrum(Array.from({length:n},(_,i)=>1e-15*Math.sin(2*Math.PI*12*i/n)),dt,'rectangular',true);
    expect(tiny.peaks[0]?.frequency).toBeCloseTo(12,10);
    expect(tiny.peaks[0]!.magnitude/1e-15).toBeCloseTo(1,10);
  });
  it('distinguishes zero-padded grid from record resolution, Hann gain and ENBW',()=>{
    const n=100,dt=.01;
    const s=computeCalibratedSpectrum(Array.from({length:n},(_,i)=>2*Math.cos(2*Math.PI*10*i*dt)),dt,'hann');
    expect(s.binCount).toBe(128);
    expect(s.sampleRate).toBe(100);
    expect(s.binSpacingHz).toBe(100/128);
    expect(s.rayleighHz).toBe(1);
    expect(s.coherentGain).toBeCloseTo(.495,12);
    expect(s.equivalentNoiseBandwidthHz).toBeCloseTo(1.5*n/(n-1),12);
    expect(s.durationSeconds).toBeCloseTo(.99,12);
    expect(s.peaks[0]?.frequency).toBeCloseTo(10,0);
  });
  it('replays captured raw samples, rejects modified spectrum, and refuses irregular timestamps',()=>{
    const input={modelId:'test',modelVersion:'1',channel:'x',unit:'m',configuration:'constant-at-samples' as const,parameterRuns:[{startIndex:0,params:{mass:2}}],
      window:'rectangular' as const,removeDc:true,samples:Array.from({length:64},(_,i)=>({t:i/64,value:Math.cos(2*Math.PI*8*i/64)}))};
    const e=buildSpectrumEvidence(input);
    expect(e.spectrum.peaks[0]?.frequency).toBeCloseTo(8,10);
    expect(replaySpectrumEvidence(JSON.parse(JSON.stringify(e)))).toEqual(e);
    expect(()=>replaySpectrumEvidence({...e,spectrum:{...e.spectrum,nyquistHz:999}})).toThrow('differs');
    expect(()=>buildSpectrumEvidence({...input,samples:input.samples.map((s,i)=>i===10?{...s,t:s.t+.01}:s)})).toThrow('Nonuniform');
    expect(buildExperimentReport(e,title)).toContain('Nyquist');
    const tiny=buildSpectrumEvidence({...input,samples:input.samples.map(s=>({...s,value:s.value*1e-15}))});
    expect(()=>replaySpectrumEvidence({...tiny,spectrum:{...tiny.spectrum,magnitudes:tiny.spectrum.magnitudes.map((v,i)=>i===8?1e-13:v)}})).toThrow('differs');
    const varied=buildSpectrumEvidence({...input,configuration:'varied-at-samples',parameterRuns:[{startIndex:0,params:{mass:2}},{startIndex:16,params:{mass:3}}]});
    expect(varied.input.parameterRuns[1]?.params.mass).toBe(3);
    expect(()=>buildSpectrumEvidence({...input,parameterRuns:[{startIndex:0,params:{mass:2}},{startIndex:16,params:{mass:3}}]})).toThrow('classification');
  });
  it('reports actual residuals, row numbers and untrusted HTML as inert escaped text',()=>{
    const raw='t (s),x [m],note\n0,1,bad\n1,2,bad\n2,2,bad\n3,4,bad';
    const {record}=buildCsvExperiment(raw,{kind:'imported',filename:'<img src=x onerror=alert(1)>.csv'},{x:'t (s)',y:'x [m]'},'linear');
    const summary=summarizeResiduals(record);
    expect(summary.count).toBe(4);
    expect(summary.mean).toBeCloseTo(0,12);
    expect(summary.worstRecord).toBe(4);
    expect(summary.maxAbsolute).toBeCloseTo(.7,12);
    const html=buildExperimentReport(record,title);
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('id="evidence-json"');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toContain('原始记录');
  });
});
