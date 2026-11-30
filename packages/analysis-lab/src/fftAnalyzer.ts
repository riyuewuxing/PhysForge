export type FftWindowKind = 'hann' | 'rectangular';

export interface FftPeak {
  readonly frequency: number;
  readonly magnitude: number;
  readonly binIndex: number;
}

export interface FftSpectrumResult {
  readonly frequencies: readonly number[];
  readonly magnitudes: readonly number[];
  readonly phases: readonly number[];
  readonly sampleRate: number;
  readonly binCount: number;
  readonly peaks: readonly FftPeak[];
}

export interface FftOptions {
  readonly window?: FftWindowKind;
  readonly removeDc?: boolean;
  readonly topPeaks?: number;
}

/**
 * 迭代版 Cooley-Tukey 基-2 快速傅里叶变换（零外部依赖）
 */
function radix2FftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    while (j & bit) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i]!;
      re[i] = re[j]!;
      re[j] = tr;
      const ti = im[i]!;
      im[i] = im[j]!;
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const angle = (-2 * Math.PI) / len;
    const wLenRe = Math.cos(angle);
    const wLenIm = Math.sin(angle);

    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let j = 0; j < half; j++) {
        const uIdx = i + j;
        const vIdx = uIdx + half;
        const uRe = re[uIdx]!;
        const uIm = im[uIdx]!;
        const vRe = re[vIdx]! * wRe - im[vIdx]! * wIm;
        const vIm = re[vIdx]! * wIm + im[vIdx]! * wRe;

        re[uIdx] = uRe + vRe;
        im[uIdx] = uIm + vIm;
        re[vIdx] = uRe - vRe;
        im[vIdx] = uIm - vIm;

        const nextWRe = wRe * wLenRe - wIm * wLenIm;
        wIm = wRe * wLenIm + wIm * wLenRe;
        wRe = nextWRe;
      }
    }
  }
}

/**
 * Legacy analysis-lab-1 initializer; keep its numerical behavior for saved damped fits.
 * New evidence and UI must use computeCalibratedSpectrum below.
 */
export function computeFftSpectrum(
  samples: readonly number[],
  dt: number,
  options: FftOptions = {}
): FftSpectrumResult {
  if (!Number.isFinite(dt) || dt <= 0) {
    throw new Error(`computeFftSpectrum requires positive finite dt, got ${dt}.`);
  }
  if (samples.length > 1_048_576 || samples.some(value => !Number.isFinite(value))) throw new Error('FFT requires bounded finite samples.');
  if (samples.length < 4) {
    throw new Error(`computeFftSpectrum requires at least 4 samples, got ${samples.length}.`);
  }

  const windowKind = options.window ?? 'hann';
  const removeDc = options.removeDc ?? true;
  const topPeaks = options.topPeaks ?? 3;

  const nOrig = samples.length;
  let mean = 0;
  if (removeDc) {
    for (let i = 0; i < nOrig; i++) {
      mean += samples[i]!;
    }
    mean /= nOrig;
  }

  let nFft = 64;
  while (nFft < nOrig) {
    nFft <<= 1;
  }

  const re = new Float64Array(nFft);
  const im = new Float64Array(nFft);

  let windowSum = 0;
  for (let i = 0; i < nOrig; i++) {
    const w =
      windowKind === 'hann'
        ? nOrig > 1
          ? 0.5 * (1 - Math.cos((2 * Math.PI * i) / (nOrig - 1)))
          : 1
        : 1;
    windowSum += w;
    re[i] = (samples[i]! - mean) * w;
  }

  radix2FftInPlace(re, im);

  const halfBins = nFft >> 1;
  const sampleRate = 1 / dt;
  const df = sampleRate / nFft;
  const norm = windowSum > 0 ? 2 / windowSum : 1;

  const frequencies: number[] = new Array(halfBins);
  const magnitudes: number[] = new Array(halfBins);
  const phases: number[] = new Array(halfBins);

  for (let k = 0; k < halfBins; k++) {
    frequencies[k] = k * df;
    const r = re[k]!;
    const imVal = im[k]!;
    const rawMag = Math.hypot(r, imVal) * norm;
    magnitudes[k] = k === 0 ? rawMag * 0.5 : rawMag;
    phases[k] = Math.atan2(imVal, r);
  }

  // Extract local maxima for top-K peaks (skip DC bin 0 unless requested)
  const candidates: FftPeak[] = [];
  for (let k = 1; k < halfBins - 1; k++) {
    const prev = magnitudes[k - 1]!;
    const cur = magnitudes[k]!;
    const next = magnitudes[k + 1]!;
    if (cur >= prev && cur > next && cur > 1e-12) {
      // Parabolic interpolation around peak bin for sub-bin frequency estimate
      const denom = prev - 2 * cur + next;
      const delta = Math.abs(denom) > 1e-14 ? 0.5 * ((prev - next) / denom) : 0;
      const clampedDelta = Math.max(-0.5, Math.min(0.5, delta));
      candidates.push({
        frequency: (k + clampedDelta) * df,
        magnitude: cur,
        binIndex: k
      });
    }
  }

  candidates.sort((a, b) => b.magnitude - a.magnitude);

  return {
    frequencies,
    magnitudes,
    phases,
    sampleRate,
    binCount: nFft,
    peaks: candidates.slice(0, topPeaks)
  };
}

/** An FFT requires strictly increasing, approximately uniform sampling.
 * 1% maximum relative interval deviation is an explicit input policy, not a resampling algorithm. */
export function requireUniformSampleInterval(times: readonly number[], maxRelativeDeviation = 0.01): number {
  if (times.length < 2 || times.some(t=>!Number.isFinite(t)) ||
    !Number.isFinite(maxRelativeDeviation) || maxRelativeDeviation < 0)
    throw new Error('Invalid sample timestamps.');
  const dt = (times[times.length-1]! - times[0]!) / (times.length-1);
  if (!Number.isFinite(dt) || dt <= 0) throw new Error('Sample times must strictly increase.');
  for (let i=1;i<times.length;i++) {
    const interval = times[i]! - times[i-1]!;
    if (interval <= 0 || Math.abs(interval-dt) > maxRelativeDeviation*dt)
      throw new Error('Nonuniform sampling: explicit resampling is required before FFT or damped harmonic initialization.');
  }
  return dt;
}


export const FFT_EVIDENCE_MAX_SAMPLES=8192;
export const FFT_INTERVAL_TOLERANCE=0.01;
export interface CalibratedFftSpectrum extends FftSpectrumResult {
  readonly sampleCount:number;
  readonly dtSeconds:number;
  readonly durationSeconds:number;
  readonly nyquistHz:number;
  readonly binSpacingHz:number;
  /** 1/(N dt), not the spacing of a zero-padded spectrum. */
  readonly rayleighHz:number;
  /** Equivalent noise bandwidth, not a promise of two-tone resolving power. */
  readonly equivalentNoiseBandwidthHz:number;
  readonly coherentGain:number;
  readonly window:FftWindowKind;
  readonly removeDc:boolean;
  readonly removedMean:number;
}

/** One-sided sinusoidal amplitude, including undoubled DC and Nyquist bins.
 * No PSD or RMS claim. Peak amplitude is the bin amplitude, not a fitted value. */
export function computeCalibratedSpectrum(samples:readonly number[],dt:number,
  window:FftWindowKind='hann',removeDc=true):CalibratedFftSpectrum {
  if(!Number.isFinite(dt)||dt<=0||!Number.isFinite(1/dt)||samples.length<4||
    samples.length>FFT_EVIDENCE_MAX_SAMPLES||samples.some(v=>!Number.isFinite(v))||
    (window!=='hann'&&window!=='rectangular')||typeof removeDc!=='boolean')
    throw new Error('Invalid or oversized calibrated FFT input.');
  const n=samples.length;
  const origin=samples[0]!;
  const mean=removeDc?origin+samples.reduce((sum,v)=>sum+(v-origin)/n,0):0;
  if(!Number.isFinite(mean))throw new Error('FFT mean overflow.');
  let size=64;while(size<n)size*=2;
  const re=new Float64Array(size),im=new Float64Array(size);
  let weightSum=0,weightSq=0;
  for(let i=0;i<n;i++){
    const w=window==='hann'?.5*(1-Math.cos(2*Math.PI*i/(n-1))):1;
    re[i]=(samples[i]!-mean)*w;weightSum+=w;weightSq+=w*w;
  }
  radix2FftInPlace(re,im);
  const sampleRate=1/dt,nyquistHz=sampleRate/2,binSpacingHz=sampleRate/size;
  const frequencies:number[]=[],magnitudes:number[]=[],phases:number[]=[];
  let maximum=0;
  for(let k=0;k<=size/2;k++){
    const mag=Math.hypot(re[k]!,im[k]!)/weightSum*(k===0||k===size/2?1:2);
    if(!Number.isFinite(mag))throw new Error('FFT spectrum overflow.');
    frequencies.push(k*binSpacingHz);magnitudes.push(mag);phases.push(Math.atan2(im[k]!,re[k]!));
    maximum=Math.max(maximum,mag);
  }
  const candidates:FftPeak[]=[];
  // Relative numerical floor preserves genuinely small signals. DC is not a
  // periodic peak; Nyquist is a boundary bin, not an interpolated interior one.
  const floor=maximum*1e-10;
  for(let k=1;k<magnitudes.length;k++){
    const cur=magnitudes[k]!,prev=magnitudes[k-1]!,next=magnitudes[k+1];
    if(!(cur>floor&&cur>=prev&&(next===undefined||cur>next)))continue;
    let delta=0;
    if(next!==undefined){
      const denom=(prev/cur)-2+(next/cur);
      if(Math.abs(denom)>1e-14)delta=Math.max(-.5,Math.min(.5,.5*(prev/cur-next/cur)/denom));
    }
    candidates.push({frequency:(k+delta)*binSpacingHz,magnitude:cur,binIndex:k});
  }
  candidates.sort((a,b)=>b.magnitude-a.magnitude);
  const result={frequencies,magnitudes,phases,sampleRate,binCount:size,peaks:candidates.slice(0,3),
    sampleCount:n,dtSeconds:dt,durationSeconds:(n-1)*dt,nyquistHz,binSpacingHz,
    rayleighHz:sampleRate/n,equivalentNoiseBandwidthHz:sampleRate*weightSq/(weightSum*weightSum),
    coherentGain:weightSum/n,window,removeDc,removedMean:mean};
  if(![result.durationSeconds,result.rayleighHz,result.equivalentNoiseBandwidthHz,result.binSpacingHz].every(Number.isFinite))
    throw new Error('FFT timing metadata overflow.');
  return result;
}
