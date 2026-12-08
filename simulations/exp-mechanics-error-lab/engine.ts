import { CLASSROOM_GRAVITY, createSeededPrng, degToRad } from '@physforge/physics-core';
import type { InvariantReport, StepResult } from '@physforge/sim-sdk';

export type MechanicsErrorScenario =
  | 'ideal-compensated'
  | 'under-compensated'
  | 'over-compensated'
  | 'heavy-hanger-bend'
  | 'synthetic-tape';

export type MechanicsErrorParams = {
  scenario: MechanicsErrorScenario;
  cartMassKg: number;
  hangerMassKg: number;
  trackTiltDeg: number;
  frictionForceN: number;
  readingNoiseMm: number;
  seed: number;
  phyphoxOverlayCsv: string;
  rulerOffsetCm?: number;
  syntheticAccelerationMps2?: number;
};

export interface TapePoint {
  readonly index: number;
  readonly timeS: number;
  readonly posCm: number;
}

export interface AfSweepPoint {
  readonly fAppN: number;
  readonly aMeasured: number;
  readonly aAnalytic: number;
}

export interface MechanicsErrorState {
  readonly t: number;
  readonly syntheticTapeOnly?: true;
  readonly aTrueMps2: number;
  readonly aDiffMeasuredMps2: number;
  readonly diffErrorMps2: number;
  readonly slopeFit: number;
  readonly interceptFitA: number;
  readonly interceptFitF: number;
  readonly analyticInterceptA: number;
  readonly analyticInterceptF: number;
  readonly rSquared: number;
  readonly tapeDots: readonly TapePoint[];
  readonly afCurve: readonly AfSweepPoint[];
  readonly csvOverlayPoints: readonly { fAppN: number; a: number }[];
}

export function computeTrueCartAcceleration(
  cartM: number,
  hangerM: number,
  tiltDeg: number,
  frictionN: number
): number {
  const M = Math.max(0.05, cartM);
  const m = Math.max(0, hangerM);
  const sinTh = Math.sin(degToRad(tiltDeg));
  const net = m * CLASSROOM_GRAVITY + M * CLASSROOM_GRAVITY * sinTh - frictionN;
  // The sampled tape starts in forward motion; constant resisting force is valid throughout.
  return net / (M + m);
}

export function generateTickerAndDiffAccel(
  aTrue: number,
  noiseMm: number,
  seed: number
): { dots: TapePoint[]; aDiff: number } {
  const T = 0.1; // 5-tick interval at 50 Hz
  const rng = createSeededPrng((Math.round(seed) || 1) >>> 0);
  const dots: TapePoint[] = [];
  // Ensure v(t) remains positive across the entire six-interval sample,
  // including a negative net force. This is not a release-from-rest model.
  const v0 = 0.15 + Math.max(0, -aTrue * 6 * T);
  for (let i = 0; i <= 6; i++) {
    const ti = i * T;
    const xM = v0 * ti + 0.5 * aTrue * ti * ti;
    const noiseM = noiseMm > 0 ? rng.gaussian(0, noiseMm * 1e-3) : 0;
    dots.push({ index: i, timeS: ti, posCm: (xM + noiseM) * 100 });
  }
  // s1..s6 in meters
  const s = [1, 2, 3, 4, 5, 6].map((k) => (dots[k]!.posCm - dots[k - 1]!.posCm) * 0.01);
  const aDiff = ((s[3]! + s[4]! + s[5]!) - (s[0]! + s[1]! + s[2]!)) / (9 * T * T);
  return { dots, aDiff };
}

function parseOverlayCsv(csvText = ''): { fAppN: number; a: number }[] {
  if (!csvText) return [];
  const out: { fAppN: number; a: number }[] = [];
  for (const line of csvText.split(/\r?\n/)) {
    const cleaned = line.trim();
    if (!cleaned || cleaned.startsWith('#') || /^[a-zA-Z]/.test(cleaned)) continue;
    const parts = cleaned.split(/[;\t,]/).map((s) => s.trim());
    if (parts.length !== 2 || parts.some(s => !s)) continue;
    const values = parts.map(Number);
    if (Number.isFinite(values[0]) && Number.isFinite(values[1]) && values[0]! >= 0 && values[0]! <= 100 && Math.abs(values[1]!) <= 100) {
      out.push({ fAppN: values[0]!, a: values[1]! });
    }
  }
  return out;
}

export function solveMechanicsErrorAnalysis(params: MechanicsErrorParams): Omit<MechanicsErrorState, 't'> {
  if(params.scenario==='synthetic-tape'){
    // Dedicated motion-law sample, not an invented cart/force experiment.
    const a=params.syntheticAccelerationMps2??2.5;
    if(!Number.isFinite(a)||a<0||a>5)throw Error('Synthetic tape acceleration outside [0,5] m/s².');
    const {dots,aDiff}=generateTickerAndDiffAccel(a,0,params.seed);
    return {syntheticTapeOnly:true,aTrueMps2:a,aDiffMeasuredMps2:aDiff,diffErrorMps2:Math.abs(aDiff-a),
      slopeFit:0,interceptFitA:0,interceptFitF:0,analyticInterceptA:0,analyticInterceptF:0,rSquared:0,
      tapeDots:dots,afCurve:[],csvOverlayPoints:[]};
  }
  const M = Math.max(0.05, params.cartMassKg);
  const mActive = Math.max(0, params.hangerMassKg);
  const aTrue = computeTrueCartAcceleration(M, mActive, params.trackTiltDeg, params.frictionForceN);
  const { dots, aDiff } = generateTickerAndDiffAccel(aTrue, Math.max(0, params.readingNoiseMm), params.seed);

  const masses =
    params.scenario === 'heavy-hanger-bend'
      ? [0.02, 0.05, 0.1, 0.2, 0.35, 0.5]
      : [0.01, 0.02, 0.03, 0.04, 0.05, 0.06];

  const afCurve: AfSweepPoint[] = masses.map((mi, idx) => {
    const fApp = mi * CLASSROOM_GRAVITY;
    const aAna = computeTrueCartAcceleration(M, mi, params.trackTiltDeg, params.frictionForceN);
    const { aDiff: aMeas } = generateTickerAndDiffAccel(aAna, Math.max(0, params.readingNoiseMm), params.seed + idx * 17);
    return { fAppN: fApp, aMeasured: aMeas, aAnalytic: aAna };
  });

  // OLS fit a = slope * F + interceptA (over first points or all points)
  const n = afCurve.length;
  let sumX = 0;
  let sumY = 0;
  for (const pt of afCurve) {
    sumX += pt.fAppN;
    sumY += pt.aMeasured;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let sxx = 0;
  let sxy = 0;
  let sst = 0;
  for (const pt of afCurve) {
    sxx += (pt.fAppN - meanX) * (pt.fAppN - meanX);
    sxy += (pt.fAppN - meanX) * (pt.aMeasured - meanY);
    sst += (pt.aMeasured - meanY) * (pt.aMeasured - meanY);
  }
  const slopeFit = sxx > 1e-12 ? sxy / sxx : 0;
  const interceptFitA = meanY - slopeFit * meanX;
  const interceptFitF = Math.abs(slopeFit) > 1e-12 ? -interceptFitA / slopeFit : 0;

  let sse = 0;
  for (const pt of afCurve) {
    const pred = slopeFit * pt.fAppN + interceptFitA;
    sse += (pt.aMeasured - pred) * (pt.aMeasured - pred);
  }
  const rSquared = sst > 1e-12 ? 1 - sse / sst : 1;

  // Linearized small-mass theory (F << Mg): a ~ (F + Mg sinθ - f)/M => a0 = (Mg sinθ - f)/M
  const sinTh = Math.sin(degToRad(params.trackTiltDeg));
  const netBias = M * CLASSROOM_GRAVITY * sinTh - params.frictionForceN;
  const analyticInterceptA = netBias / M;
  const analyticInterceptF = -netBias;

  return {
    aTrueMps2: aTrue,
    aDiffMeasuredMps2: aDiff,
    diffErrorMps2: Math.abs(aDiff - aTrue),
    slopeFit,
    interceptFitA,
    interceptFitF,
    analyticInterceptA,
    analyticInterceptF,
    rSquared,
    tapeDots: dots,
    afCurve,
    csvOverlayPoints: parseOverlayCsv(params.phyphoxOverlayCsv)
  };
}

export function createInitialState(params: MechanicsErrorParams): MechanicsErrorState {
  return { t: 0, ...solveMechanicsErrorAnalysis(params) };
}

/** A presentation cursor through already-generated paper-tape readings.
 * Linear between samples for playback only; it is not an extra observation. */
export function tapeReplayFrame(state: MechanicsErrorState) {
  const dots=state.tapeDots;
  if(state.syntheticTapeOnly||state.t<=0||dots.length<2)return null;
  const last=dots[dots.length-1]!, timeS=Math.min(state.t,last.timeS);
  const upper=dots.findIndex((d,i)=>i>0&&d.timeS>=timeS);
  const right=dots[upper<0?dots.length-1:upper]!,left=dots[(upper<0?dots.length-1:upper)-1]!;
  const fraction=Math.max(0,Math.min(1,(timeS-left.timeS)/(right.timeS-left.timeS)));
  return {timeS,leftIndex:left.index,rightIndex:right.index,recordedCount:dots.filter(d=>d.timeS<=timeS+1e-10).length,
    displayPositionCm:left.posCm+(right.posCm-left.posCm)*fraction};
}

export function stepMechanicsErrorLab(
  state: MechanicsErrorState,
  params: MechanicsErrorParams,
  dt: number
): StepResult<MechanicsErrorState> {
  if (!Number.isFinite(dt) || dt < 0) throw new Error(`Invalid dt: ${dt}`);
  if(params.scenario==='synthetic-tape')return {nextState:createInitialState(params),events:[],advancedTime:0,halt:true};
  if (dt === 0) return { nextState: state, events: [] };
  const end=state.tapeDots.at(-1)?.timeS??0;
  const nextTime=Math.min(end,state.t+dt);
  const advancedTime=Math.max(0,nextTime-state.t);
  // The experiment is a replay of the six measured intervals, not an
  // indefinitely running cart. Finish on the actual last recorded sample.
  if(advancedTime===0)return {nextState:state,events:[],advancedTime:0,halt:true};
  return {nextState:{...state,t:nextTime},events:[],advancedTime,halt:nextTime>=end};
}

export function computeObservables(state: MechanicsErrorState): Record<string, number> {
  if(state.syntheticTapeOnly)return {t:state.t,aTrueMps2:state.aTrueMps2,aDiffMeasuredMps2:state.aDiffMeasuredMps2,
    diffErrorMps2:state.diffErrorMps2,tapeEndpointM:state.tapeDots[6]!.posCm*.01};
  return {
    t: state.t,
    aTrueMps2: state.aTrueMps2,
    aDiffMeasuredMps2: state.aDiffMeasuredMps2,
    diffErrorMps2: state.diffErrorMps2,
    interceptFitA: state.interceptFitA,
    interceptFitF: state.interceptFitF,
    rSquared: state.rSquared
  };
}

export function checkInvariants(state: MechanicsErrorState, _i: MechanicsErrorState, params: MechanicsErrorParams): InvariantReport[] {
  const err = state.syntheticTapeOnly||params.readingNoiseMm === 0 ? state.diffErrorMps2 : 0;
  return [
    {
      name: '零噪声 50Hz 纸带逐差法绝对误差 (m/s²)',
      measuredError: err,
      tolerance: 1e-10,
      passed: err < 1e-10,
      unit: 'm/s²'
    }
  ];
}
