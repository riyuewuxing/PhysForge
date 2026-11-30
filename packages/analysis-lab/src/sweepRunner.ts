import {
  resolvePluginParams,
  type AnyParamFieldSpec,
  type ParamRecord,
  type SimulationPlugin
} from '@physforge/sim-sdk';

export interface ParameterSweepSpec<TParams extends ParamRecord> {
  readonly paramKey: keyof TParams & string;
  readonly values: readonly number[];
  readonly baseParams?: Partial<TParams>;
  readonly steps: number;
  readonly dt: number;
  readonly metricKeys?: readonly string[];
}

export interface SweepPointResult {
  readonly paramValue: number;
  /** Full actual resolved parameters, not merely the requested sweep value. */
  readonly params: Readonly<ParamRecord>;
  readonly timeSemantics: 'evolving' | 'static-analytic';
  readonly completedSteps: number;
  readonly finalTime: number;
  readonly halted: boolean;
  readonly finalObservables: Readonly<Record<string, number>>;
  readonly maxObservables: Readonly<Record<string, number>>;
  readonly minObservables: Readonly<Record<string, number>>;
  /** Missing units are null, never guessed from observable names. */
  readonly observableUnits: Readonly<Record<string, string | null>>;
  readonly eventCount: number;
}

export interface ParameterSweepResult {
  readonly schemaVersion: '1.0';
  readonly source: 'simulation';
  readonly modelId: string;
  readonly modelVersion: string;
  readonly paramKey: string;
  readonly paramUnit: string | null;
  readonly requestedValues: readonly number[];
  readonly baseParams: Readonly<ParamRecord>;
  readonly requestedSteps: number;
  readonly dtSeconds: number;
  readonly metricKeys: readonly string[] | null;
  readonly points: readonly SweepPointResult[];
  readonly durationMs: number;
}

export const SWEEP_LIMITS = { points: 100, stepsPerPoint: 10000, totalSteps: 100000 } as const;
const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor']);
function requireKey(key: string) {
  if (typeof key !== 'string' || !key.trim() || unsafeKeys.has(key)) throw new Error('Invalid sweep key.');
}

function validateSweep<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>, spec: ParameterSweepSpec<TParams>
): { base: TParams; field: Extract<AnyParamFieldSpec, { kind: 'number' }> } {
  requireKey(spec.paramKey);
  if (!Number.isSafeInteger(spec.steps) || spec.steps < 1 || spec.steps > SWEEP_LIMITS.stepsPerPoint ||
      !Number.isFinite(spec.dt) || spec.dt <= 0 || !Number.isFinite(spec.dt * spec.steps) ||
      !Array.isArray(spec.values) || !spec.values.length || spec.values.length > SWEEP_LIMITS.points ||
      spec.steps * spec.values.length > SWEEP_LIMITS.totalSteps)
    throw new Error('Sweep exceeds finite positive work limits.');
  const schema = plugin.paramSchema as readonly AnyParamFieldSpec[];
  const base = resolvePluginParams<TParams>(plugin.paramSchema, spec.baseParams);
  // resolvePluginParams is intentionally forgiving for UI/presets; an experiment
  // must not silently change any explicitly provided input.
  for (const [key, value] of Object.entries(spec.baseParams ?? {})) {
    requireKey(key);
    if (!schema.some(f => f.key === key) || base[key] !== value)
      throw new Error('Invalid or clamped base parameter: ' + key);
  }
  const field = (plugin.getParamFields?.(base) ?? schema).find(f => f.key === spec.paramKey);
  const stored = schema.find(f => f.key === spec.paramKey);
  if (field?.kind !== 'number' || stored?.kind !== 'number') throw new Error('Sweep requires an active numeric parameter.');
  for (const value of spec.values) {
    if (!Number.isFinite(value) || value < Math.max(field.min, stored.min) || value > Math.min(field.max, stored.max))
      throw new Error('Sweep value outside active parameter domain: ' + value);
  }
  if (new Set(spec.values).size !== spec.values.length) throw new Error('Duplicate sweep values.');
  if (spec.metricKeys !== undefined) {
    if (!Array.isArray(spec.metricKeys) || !spec.metricKeys.length || new Set(spec.metricKeys).size !== spec.metricKeys.length)
      throw new Error('Invalid sweep metric selection.');
    spec.metricKeys.forEach(requireKey);
  }
  return { base, field };
}

/** Sequential, deterministic headless sweep. No fabricated advancement or partial success. */
export function runParameterSweep<TParams extends ParamRecord, TState>(
  plugin: SimulationPlugin<TParams, TState>,
  spec: ParameterSweepSpec<TParams>
): ParameterSweepResult {
  const startMs = performance.now();
  const { base, field } = validateSweep(plugin, spec);
  const points: SweepPointResult[] = [];
  for (const val of spec.values) {
    const overrides = { ...base, [spec.paramKey]: val } as Partial<TParams>;
    const params = resolvePluginParams<TParams>(plugin.paramSchema, overrides);
    if (params[spec.paramKey] !== val) throw new Error('Resolved sweep value differs from request.');
    const semantics = typeof plugin.timeSemantics === 'function' ? plugin.timeSemantics(params) : plugin.timeSemantics ?? 'evolving';
    let state = plugin.engine.createInitialState(params);
    let eventCount = 0, elapsed = 0, completedSteps = 0, halted = false;
    try {
      const read = (): Record<string, number> => {
        const raw = plugin.engine.computeObservables(state, params);
        const keys = spec.metricKeys ?? Object.keys(raw);
        return Object.fromEntries(keys.map(key => {
          requireKey(key);
          const value = raw[key];
          if (!Object.hasOwn(raw, key) || typeof value !== 'number' || !Number.isFinite(value))
            throw new Error('Missing or non-finite sweep observable: ' + key);
          return [key, value];
        }));
      };
      let finalObs = read();
      const initialKeys = Object.keys(finalObs);
      const maxObs = { ...finalObs }, minObs = { ...finalObs };
      if (semantics === 'evolving') {
        for (let s = 0; s < spec.steps; s++) {
          const stepRes = plugin.engine.step(state, params, spec.dt);
          state = stepRes.nextState;
          const advance = stepRes.advancedTime ?? spec.dt;
          if (!Number.isFinite(advance) || advance <= 0 || advance > spec.dt + 1e-12 * spec.dt)
            throw new Error('Parameter sweep ' + plugin.meta.id + ': engine did not advance by a valid finite time for ' + spec.paramKey + '=' + val + '.');
          elapsed += advance;
          completedSteps++;
          eventCount += stepRes.events.length;
          finalObs = read();
          if (Object.keys(finalObs).length !== initialKeys.length || initialKeys.some(key => !Object.hasOwn(finalObs, key)))
            throw new Error('Sweep observable schema changed during a point.');
          for (const [key, value] of Object.entries(finalObs)) {
            maxObs[key] = Math.max(maxObs[key]!, value);
            minObs[key] = Math.min(minObs[key]!, value);
          }
          if (stepRes.halt) { halted = true; break; }
        }
      }
      const channels = plugin.getTelemetryChannels?.(params) ?? plugin.telemetryChannels;
      const units = Object.fromEntries(initialKeys.map(key => [key, channels.find(c => c.key === key)?.unit ?? null]));
      points.push({ paramValue: val, params: { ...params }, timeSemantics: semantics, completedSteps,
        finalTime: elapsed, halted, finalObservables: finalObs, maxObservables: maxObs, minObservables: minObs,
        observableUnits: units, eventCount });
    } finally { plugin.engine.disposeState?.(state); }
  }
  return { schemaVersion: '1.0', source: 'simulation', modelId: plugin.meta.id, modelVersion: plugin.meta.version,
    paramKey: spec.paramKey, paramUnit: field.unit ?? null, requestedValues: [...spec.values],
    baseParams: { ...base }, requestedSteps: spec.steps, dtSeconds: spec.dt,
    metricKeys: spec.metricKeys ? [...spec.metricKeys] : null, points,
    durationMs: Math.max(0, performance.now() - startMs) };
}
