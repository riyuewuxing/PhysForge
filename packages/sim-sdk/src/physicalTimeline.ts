import type { ParamRecord, PhysicsEvent, SimulationEngine } from './index.js';

/**
 * The rendering hosts own neither dt nor the definition of a "step".
 * Physics runs in 1/240 s quanta, but the engine owns the duration actually
 * advanced (including a partial or zero terminal step). A display frame, a
 * durable measurement, a critical event and an engine step are different.
 */
export const PHYSICS_DT = 1 / 240;
export const SINGLE_STEP_QUANTA = 4;
const MAX_BATCH = 24; // 50 ms at the highest supported speed, 2×
const ROUND_OFF = 1e-10; // measured in quanta, not seconds

export interface StepBudget {
  readonly quanta: number;
  /** Unspent quanta including fractional credit, not truncated wall time. */
  readonly carry: number;
}

/** The caller rebases its clock on pause, background or context replacement. */
export function budgetFrame(previousMs: number, nowMs: number, speed: number, carry: number): StepBudget {
  if (![previousMs, nowMs, speed, carry].every(Number.isFinite) || speed < 0 || carry < 0)
    throw new RangeError('Invalid animation clock');
  const credit = carry + Math.max(0, nowMs - previousMs) * (speed / (1000 * PHYSICS_DT));
  if (!Number.isFinite(credit)) throw new RangeError('Animation credit overflow');
  const quanta = Math.min(MAX_BATCH, Math.floor(credit + ROUND_OFF));
  return { quanta, carry: Math.max(0, credit - quanta) };
}

/**
 * One foreground paint can owe several solver batches (e.g. 2× on a
 * projector at 5 Hz owes 96 quanta, not just 24). Drain cheap work while
 * leaving a bounded turn to the browser. The host commits all events and
 * history at each call. The last result only chooses the pose to paint.
 * No timer or budget is used by the solver. No integration step is enlarged.
 * A pause requested by an event/freeze ends the turn immediately.
 */
export function settleFrame<T extends { steps:number; reason:string|null }>(
  previousMs:number, nowMs:number, speed:number, carry:number,
  run:(quanta:number)=>T|null, monotonicMs:()=>number
):{ result:T|null; carry:number; steps:number; batches:number } {
  let part=budgetFrame(previousMs,nowMs,speed,carry);
  let result:T|null=null,steps=0,batches=0;
  // The normal high-refresh path does not even read the profiling clock.
  const deadline=part.carry+ROUND_OFF>=1 ? monotonicMs()+6 : 0;
  while(part.quanta) {
    const delivered=run(part.quanta);
    if(!delivered) return {result,steps,batches,carry:0}; // inactive owner
    if(!Number.isInteger(delivered.steps)||delivered.steps<1||delivered.steps>part.quanta||
       (delivered.reason===null && delivered.steps!==part.quanta))
      throw new RangeError('Incomplete physical batch without a stop');
    result=delivered;steps+=result.steps;batches++;
    if(result.reason!==null) return {result,steps,batches,carry:0};
    if(part.carry+ROUND_OFF<1 || batches>=12 || !(monotonicMs()<deadline)) break;
    part=budgetFrame(nowMs,nowMs,0,part.carry);
  }
  return {result,steps,batches,carry:part.carry};
}

export interface PhysicalSample<State> {
  readonly t: number;
  readonly state: State;
  readonly observables: Record<string, number>;
}

type PauseReason = 'terminal' | 'predicate' | 'no-advance' | null;

export interface AdvanceRequest<P extends ParamRecord, S> {
  engine: SimulationEngine<P, S>;
  params: P;
  state: S;
  time: number;
  quanta: number;
  /** The caller owns bounded history, metadata and the archive's sampling rate. */
  lastRecorded: number;
  interval: number;
  emit(sample: PhysicalSample<S>): void;
  /** Teaching predicate must run at each solver step, not just at a paint. */
  freeze?: (observables: Record<string, number>) => boolean;
  /** Manual single-step always exposes its exact last state to replay. */
  recordEnd?: boolean;
}

export function advancePhysicalTime<P extends ParamRecord, S>(r: AdvanceRequest<P, S>) {
  if (!Number.isInteger(r.quanta) || r.quanta < 0 || r.quanta > MAX_BATCH ||
      !Number.isFinite(r.time) || !Number.isFinite(r.lastRecorded) ||
      !Number.isFinite(r.interval) || r.interval <= 0) throw new RangeError('Invalid physical batch');
  const { engine, params, freeze } = r;
  let { state, time, lastRecorded } = r;
  let reason: PauseReason = null;
  let steps = 0;
  const events: PhysicsEvent[] = [];
  let tail: PhysicalSample<S> | undefined;
  while (steps < r.quanta) {
    const step = engine.step(state, params, PHYSICS_DT);
    const advanced = step.advancedTime ?? PHYSICS_DT;
    if (!Number.isFinite(advanced) || advanced < 0 || advanced > PHYSICS_DT + 1e-12)
      throw new RangeError('Engine returned an invalid physical duration');
    state = step.nextState;
    time += advanced;
    steps++;
    if (step.events.length) events.push(...step.events);
    const obs = freeze && !step.halt ? engine.computeObservables(state, params) : undefined;
    reason = step.halt ? 'terminal' : obs && freeze?.(obs) ? 'predicate' : advanced === 0 ? 'no-advance' : null;
    if (reason || time - lastRecorded >= r.interval - 1e-10 || (r.recordEnd && steps === r.quanta)) {
      const sample = { t: time, state, observables: obs ?? engine.computeObservables(state, params) };
      r.emit(sample);
      lastRecorded = time;
      if (reason || steps === r.quanta) tail = sample;
    }
    if (reason) break;
  }
  return { time, state, steps, events, reason, lastRecorded, tail };
}

/** The newest event at the same time supersedes the sample, never duplicates it. */
export function retainSample<S extends { readonly t: number }>(history: S[], next: S, capacity: number): void {
  const end = history.at(-1);
  if (!Number.isInteger(capacity) || capacity < 1 || !Number.isFinite(next.t) || (end && next.t < end.t))
    throw new RangeError('Invalid observation order or capacity');
  if (end && next.t === end.t) history[history.length - 1] = next;
  else history.push(next);
  if (history.length > capacity) history.splice(0, history.length - capacity);
}

/** A transient render tail must not introduce irregular samples into FFT/export data. */
export function withDisplayTail<T extends { readonly t: number }>(samples: readonly T[], tail?: T): readonly T[] {
  const end = samples.at(-1);
  return tail && (!end || tail.t > end.t) ? [...samples, tail] : samples;
}
