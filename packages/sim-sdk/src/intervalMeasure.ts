import type { ParamRecord } from './index.js';

export interface ReadingContext {
  readonly modelId: string;
  readonly modelVersion: string;
  readonly params: Readonly<ParamRecord>;
  readonly units: Readonly<Record<string, string | null>>;
}
export interface Reading {
  readonly t: number;
  readonly observables: Readonly<Record<string, number>>;
  readonly context?: ReadingContext;
}
export interface TimeTrace {
  readonly samples: readonly { t: number; y: number }[];
  readonly bounds: readonly [number, number];
}
export interface IntervalResult {
  readonly duration: number;
  readonly change: number;
  readonly secant: number;
  readonly trapezoid: number;
  readonly minStep: number;
  readonly maxStep: number;
}

const own = (a: object, k: string) => Object.prototype.hasOwnProperty.call(a,k);
function sameParameters(a: Readonly<ParamRecord>, b: Readonly<ParamRecord>) {
  return a === b || Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => own(b,k) && Object.is(a[k],b[k]));
}

/** Reject gaps, stale owners, changing parameters or units; never synthesize a zero.
 * Time here is seconds, not a reduced, presentation or sample-index clock. */
export function measuredTrace(readings: readonly Reading[], key: string, required: ReadingContext): TimeTrace {
  if (readings.length < 2) throw new RangeError('请先运行或单步，至少保存两个采样点。');
  if (!own(required.units,key) || typeof required.units[key] !== 'string')
    throw new RangeError('请选择有明确定义的观测通道。');
  let previous = -Infinity, lo = Infinity, hi = -Infinity;
  let checked: ReadingContext | undefined;
  const samples = readings.map(({ t, observables, context }) => {
    if (!context || context.modelId !== required.modelId || context.modelVersion !== required.modelVersion)
      throw new RangeError('样本来自不同的模型或版本，请重新采样。');
    if (context !== checked) {
      if (!own(context.units,key) || context.units[key] !== required.units[key])
        throw new RangeError('通道单位不一致，不能在同一区间计算。');
      if (!sameParameters(context.params,required.params))
        throw new RangeError('采样期间改变了参数，请复位后重新采样。');
      checked = context;
    }
    const y = observables[key];
    if (!Number.isFinite(t) || t <= previous) throw new RangeError('采样时刻必须严格递增。');
    if (!own(observables,key) || y === undefined || !Number.isFinite(y))
      throw new RangeError('所选通道有缺失读数，未以零代替或插值。');
    previous = t; lo = Math.min(lo,y); hi = Math.max(hi,y);
    return { t, y };
  });
  if (!Number.isFinite(hi - lo) || !Number.isFinite(previous - samples[0]!.t))
    throw new RangeError('读数超出可表示范围。');
  return { samples, bounds: [lo,hi] };
}

/** Signed integral of the measured polyline, not a new solver or the exact
 * continuous integral. Actual event times are retained; do not assume 60 Hz. */
export function measureInterval(trace: TimeTrace, a: number, b: number): IntervalResult {
  const pts = trace.samples;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b >= pts.length || a >= b)
    throw new RangeError('请选择两个不同的、时刻递增的采样点。');
  const first = pts[a]!, last = pts[b]!;
  let sum = 0, compensation = 0, minStep = Infinity, maxStep = 0;
  for (let i=a+1; i<=b; i++) {
    const p = pts[i-1]!, q = pts[i]!, dt = q.t-p.t;
    if (!(dt > 0)) throw new RangeError('区间包含无效步长。');
    const term = (p.y/2 + q.y/2)*dt - compensation;
    const next = sum + term;
    compensation = (next - sum) - term;
    sum = next;
    minStep = Math.min(minStep,dt); maxStep = Math.max(maxStep,dt);
  }
  const duration = last.t - first.t, change = last.y - first.y;
  const result = { duration, change, secant: change/duration, trapezoid: sum, minStep, maxStep };
  if (!Object.values(result).every(Number.isFinite)) throw new RangeError('区间结果超出可表示范围。');
  return result;
}
