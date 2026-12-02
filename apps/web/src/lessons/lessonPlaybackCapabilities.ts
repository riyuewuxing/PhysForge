import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
/** Do not conflate non-time-series telemetry plots with a static physical model.
 * The legacy branches below mirror the host playback restrictions; remove each
 * as the corresponding model adopts the explicit time-semantics contract. */
export function lessonCanAdvanceTime(model: SimulationPlugin<ParamRecord, unknown>, params: ParamRecord): boolean {
  const declared = typeof model.timeSemantics === 'function' ? model.timeSemantics(params) : model.timeSemantics;
  if (declared === 'static-analytic') return false;
  switch (model.meta.id) {
    case 'optics-wave-interference': case 'em-transformer-grid': case 'modern-photoelectric-compton': return false;
    case 'thermo-piston-gas-laws': return params.mode === 'stop-pin-cylinder';
    case 'thermo-cycles-kinetic-md': return params.mode === 'kinetic-md-box';
    case 'modern-rutherford-bohr': return params.mode !== 'bohr';
    case 'modern-nuclear-recoil-decay': return params.mode === 'half-life-mc';
    case 'comp-relativity-quantum-tunneling': return params.mode !== 'minkowski-relativity';
    default: return true;
  }
}
