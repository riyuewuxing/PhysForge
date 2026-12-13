import { clockLockedFor } from '../stage/clockPolicy.js';
import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
/** Do not conflate non-time-series telemetry plots with a static physical model.
 * The legacy branches below mirror the host playback restrictions; remove each
 * as the corresponding model adopts the explicit time-semantics contract. */
export function lessonCanAdvanceTime(model: SimulationPlugin<ParamRecord, unknown>, params: ParamRecord): boolean {
  return !clockLockedFor(model,params);
}
