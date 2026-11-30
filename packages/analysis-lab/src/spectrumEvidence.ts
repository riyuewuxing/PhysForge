import { computeCalibratedSpectrum, FFT_EVIDENCE_MAX_SAMPLES, FFT_INTERVAL_TOLERANCE, requireUniformSampleInterval, type CalibratedFftSpectrum, type FftWindowKind } from './fftAnalyzer.js';

export interface SpectrumParameterRun {
  readonly startIndex:number;
  readonly params:Readonly<Record<string,number|string|boolean>>;
}
export interface SpectrumInput {
  readonly modelId:string;
  readonly modelVersion:string;
  readonly channel:string;
  /** Unit at each recorded sample must agree; unknown is null. */
  readonly unit:string|null;
  readonly samples:readonly {readonly t:number;readonly value:number}[];
  readonly window:FftWindowKind;
  readonly removeDc:boolean;
  readonly configuration:'constant-at-samples'|'varied-at-samples'|'unknown';
  readonly parameterRuns:readonly SpectrumParameterRun[];
}
export interface SpectrumEvidence {
  readonly schemaVersion:'1.0';
  readonly kind:'fft-spectrum';
  readonly source:'simulation-telemetry';
  readonly algorithmVersion:'calibrated-fft-1';
  readonly input:SpectrumInput;
  readonly maxRelativeIntervalDeviation:number;
  readonly allowedRelativeIntervalDeviation:number;
  readonly spectrum:CalibratedFftSpectrum;
}
function plain(x:unknown):x is Record<string,unknown>{return x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  (Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);}
function text(x:unknown,max=128):x is string{return typeof x==='string'&&x.length<=max&&x.trim().length>0;}
function parseInput(raw:unknown):SpectrumInput{
  if(!plain(raw)||Object.keys(raw).length!==9||!text(raw.modelId)||!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(raw.modelId)||
    !text(raw.modelVersion)||!text(raw.channel)||(raw.unit!==null&&(typeof raw.unit!=='string'||raw.unit.length>128))||
    !Array.isArray(raw.samples)||raw.samples.length<8||raw.samples.length>FFT_EVIDENCE_MAX_SAMPLES||
    !raw.samples.every(s=>plain(s)&&Object.keys(s).length===2&&typeof s.t==='number'&&Number.isFinite(s.t)&&s.t>=0&&typeof s.value==='number'&&Number.isFinite(s.value))||
    (raw.window!=='hann'&&raw.window!=='rectangular')||typeof raw.removeDc!=='boolean'||
    !Array.isArray(raw.parameterRuns)||raw.parameterRuns.length>raw.samples.length||
    (raw.configuration!=='constant-at-samples'&&raw.configuration!=='varied-at-samples'&&raw.configuration!=='unknown'))
    throw new Error('Invalid spectrum input.');
  const runs:SpectrumParameterRun[]=[];
  let entriesTotal=0;
  for(const run of raw.parameterRuns){
    if(!plain(run)||Object.keys(run).length!==2||typeof run.startIndex!=='number'||!Number.isSafeInteger(run.startIndex)||
      run.startIndex<0||run.startIndex>=raw.samples.length||!plain(run.params)||
      (!runs.length?run.startIndex!==0:run.startIndex<=runs[runs.length-1]!.startIndex))throw new Error('Invalid FFT parameter run.');
    const entries=Object.entries(run.params);
    entriesTotal+=entries.length;
    if(entries.length>512||entriesTotal>65536||entries.some(([k,v])=>!text(k)||['__proto__','prototype','constructor'].includes(k)||
      !(typeof v==='boolean'||(typeof v==='string'&&v.length<=1024)||(typeof v==='number'&&Number.isFinite(v)))))
      throw new Error('Invalid or oversized FFT parameter history.');
    const params=Object.fromEntries(entries.sort(([a],[b])=>a<b?-1:a>b?1:0)) as Record<string,number|string|boolean>;
    if(runs.length&&JSON.stringify(runs[runs.length-1]!.params)===JSON.stringify(params))throw new Error('Redundant FFT parameter run.');
    runs.push({startIndex:run.startIndex,params});
  }
  const configuration=runs.length===0?'unknown':runs.length===1?'constant-at-samples':'varied-at-samples';
  if(configuration!==raw.configuration)throw new Error('FFT parameter run classification mismatch.');
  return {modelId:raw.modelId,modelVersion:raw.modelVersion,channel:raw.channel,unit:raw.unit,
    samples:raw.samples.map(s=>({t:s.t,value:s.value})),window:raw.window,removeDc:raw.removeDc,configuration,parameterRuns:runs};
}
export function buildSpectrumEvidence(raw:SpectrumInput):SpectrumEvidence{
  const input=parseInput(raw);
  const times=input.samples.map(s=>s.t);
  const dt=requireUniformSampleInterval(times,FFT_INTERVAL_TOLERANCE);
  let deviation=0;
  for(let i=1;i<times.length;i++)deviation=Math.max(deviation,Math.abs((times[i]!-times[i-1]!)-dt)/dt);
  const spectrum=computeCalibratedSpectrum(input.samples.map(s=>s.value),dt,input.window,input.removeDc);
  return {schemaVersion:'1.0',kind:'fft-spectrum',source:'simulation-telemetry',algorithmVersion:'calibrated-fft-1',
    input,maxRelativeIntervalDeviation:deviation,allowedRelativeIntervalDeviation:FFT_INTERVAL_TOLERANCE,spectrum};
}
function equal(expected:unknown,raw:unknown,scale:number,derived=false,field=''):boolean{
  if(typeof expected==='number'){
    if(typeof raw!=='number'||!Number.isFinite(raw))return false;
    if(!derived)return expected===raw;
    if(field==='magnitudes'||field==='magnitude'||field==='removedMean')
      return Math.abs(expected-raw)<=1e-10*Math.max(scale,Math.abs(expected),Math.abs(raw))+16*Number.MIN_VALUE;
    if(field==='phases')return Math.abs(Math.atan2(Math.sin(expected-raw),Math.cos(expected-raw)))<=1e-10;
    return Math.abs(expected-raw)<=1e-12+1e-10*Math.max(Math.abs(expected),Math.abs(raw));
  }
  if(Array.isArray(expected))return Array.isArray(raw)&&expected.length===raw.length&&expected.every((v,i)=>equal(v,raw[i],scale,derived,field));
  if(plain(expected))return plain(raw)&&Object.keys(expected).length===Object.keys(raw).length&&Object.keys(expected).every(k=>
    Object.hasOwn(raw,k)&&equal(expected[k],raw[k],scale,derived||k==='spectrum'||k==='maxRelativeIntervalDeviation',k));
  return expected===raw;
}
export function replaySpectrumEvidence(raw:unknown):SpectrumEvidence{
  if(!plain(raw)||raw.schemaVersion!=='1.0'||raw.kind!=='fft-spectrum'||raw.source!=='simulation-telemetry'||raw.algorithmVersion!=='calibrated-fft-1')
    throw new Error('Unsupported spectrum evidence.');
  const rebuilt=buildSpectrumEvidence(parseInput(raw.input));
  const scale=rebuilt.input.samples.reduce((max,s)=>Math.max(max,Math.abs(s.value)),0);
  if(!equal(rebuilt,raw,scale))throw new Error('Saved spectrum evidence differs from recomputation.');
  return rebuilt;
}
