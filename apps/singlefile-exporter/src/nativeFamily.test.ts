import { describe, expect, it } from 'vitest';
import type { SimulationPlugin, ParamRecord } from '@physforge/sim-sdk';
import { nativeFamily } from '../nativeFamily.mjs';

// Frozen legacy predicates are an independent compatibility oracle, not the
// production dispatcher. Do not discover or import other plugins by glob.
function legacy(targetPlugin: SimulationPlugin<ParamRecord, unknown>): string[] {
  const result: string[] = [];
  if (targetPlugin.paramSchema.some(f=>f.key==='topology'&&f.kind==='select'&&f.options.some(o=>o.value==='divider-lamp'))) result.push('circuitSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='sceneMode'&&f.kind==='select'&&f.options.some(o=>o.value==='thin-lens-imaging'))) result.push('opticalSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='scenario'&&f.kind==='select'&&f.options.some(o=>o.value==='atwood-constrained'))) result.push('mechanicsSlice');
  if (Boolean(targetPlugin.getTelemetryChannels)&&targetPlugin.paramSchema.some(f=>f.key==='template')) result.push('odeSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='vA0')&&targetPlugin.paramSchema.some(f=>f.key==='xB0')&&targetPlugin.paramSchema.some(f=>f.key==='reactionTime')) result.push('chaseSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='baseAngleDeg')&&targetPlugin.paramSchema.some(f=>f.key==='sweepAngleDeg')&&targetPlugin.paramSchema.some(f=>f.key==='autoSweep')) result.push('equilibriumSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='secondarySpeedRatio')&&targetPlugin.paramSchema.some(f=>f.key==='driveSpeed')&&targetPlugin.paramSchema.some(f=>f.key==='heightOrLength')) result.push('constrainedSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='carrierLengthM')&&targetPlugin.paramSchema.some(f=>f.key==='muBlockCarrier')) result.push('contactSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='trackMode'&&f.kind==='select'&&f.options.some(o=>o.value==='outer-dome'))) result.push('verticalSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='turntable-dual'))) result.push('turntableSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='initialComp')&&targetPlugin.paramSchema.some(f=>f.key==='externalForce')&&targetPlugin.paramSchema.some(f=>f.key==='springK')) result.push('springSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='pendulum-compare'))) result.push('shmSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='uniform-three-point'))) result.push('electroSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='switchMode'&&f.kind==='select'&&f.options.some(o=>o.value==='open-const-q'))) result.push('capacitorSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='wireframe-gravity-fall'))) result.push('wireSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='betatron-vortex'))) result.push('eddySlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='waveform'&&f.kind==='select'&&f.options.some(o=>o.value==='duty-square'))) result.push('generatorSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='kinetic-md-box'))) result.push('thermalCycleSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='stop-pin-cylinder'))) result.push('thermoSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='thin-film-wedge'))) result.push('waveOpticsSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='multi-tap-transformer'))) result.push('transformerSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='lc-undamped'))) result.push('lcSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='geometryType'&&f.kind==='select'&&f.options.some(o=>o.value==='uniform-helix'))) result.push('magneticSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='mode'&&f.kind==='select'&&f.options.some(o=>o.value==='doppler'))) result.push('waveSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='wavelengthCells')) result.push('rippleSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='rulerOffsetCm')&&targetPlugin.paramSchema.some(f=>f.key==='hangerMassKg')&&targetPlugin.paramSchema.some(f=>f.key==='readingNoiseMm')) result.push('mechanicsErrorSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='targetVernierMm')&&targetPlugin.paramSchema.some(f=>f.key==='rheostatTapFrac')&&targetPlugin.paramSchema.some(f=>f.key==='halfBiasSupplyV')) result.push('electricalErrorSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='omega0Radps')&&targetPlugin.paramSchema.some(f=>f.key==='shape')&&targetPlugin.paramSchema.some(f=>f.key==='muK')) result.push('rollingSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='theta1Deg')&&targetPlugin.paramSchema.some(f=>f.key==='normalExcite')&&targetPlugin.paramSchema.some(f=>f.key==='diskOmegaRadps')) result.push('advancedSlice');
  if (targetPlugin.paramSchema.some(f=>f.key==='rodMode')&&targetPlugin.paramSchema.some(f=>f.key==='railWidth')&&targetPlugin.paramSchema.some(f=>f.key==='rodResistance1')) result.push('inductionScope');
  return result;
}

const originalTargets = [
  ['circuit-dc-capacitor-mna', () => import('../../../simulations/circuit-dc-capacitor-mna/plugin.js')],
  ['builder-custom-ode-lab', () => import('../../../simulations/builder-custom-ode-lab/plugin.js')],
  ['mech-free-sandbox', () => import('../../../simulations/mech-free-sandbox/plugin.js')],
  ['optics-ray-studio', () => import('../../../simulations/optics-ray-studio/plugin.js')],
  ['comp-chaos-normal-coriolis', () => import('../../../simulations/comp-chaos-normal-coriolis/plugin.js')],
  ['comp-rigid-rolling-slip', () => import('../../../simulations/comp-rigid-rolling-slip/plugin.js')],
  ['em-3d-magnetic-fields', () => import('../../../simulations/em-3d-magnetic-fields/plugin.js')],
  ['em-ac-generator-rms', () => import('../../../simulations/em-ac-generator-rms/plugin.js')],
  ['em-capacitor-millikan', () => import('../../../simulations/em-capacitor-millikan/plugin.js')],
  ['em-eddy-vortex-field', () => import('../../../simulations/em-eddy-vortex-field/plugin.js')],
  ['em-electrostatic-field', () => import('../../../simulations/em-electrostatic-field/plugin.js')],
  ['em-induction-double-rod', () => import('../../../simulations/em-induction-double-rod/plugin.js')],
  ['em-lc-rlc-oscillation', () => import('../../../simulations/em-lc-rlc-oscillation/plugin.js')],
  ['em-transformer-grid', () => import('../../../simulations/em-transformer-grid/plugin.js')],
  ['em-wireframe-rotation', () => import('../../../simulations/em-wireframe-rotation/plugin.js')],
  ['exp-electrical-error-lab', () => import('../../../simulations/exp-electrical-error-lab/plugin.js')],
  ['exp-mechanics-error-lab', () => import('../../../simulations/exp-mechanics-error-lab/plugin.js')],
  ['mech-block-conveyor', () => import('../../../simulations/mech-block-conveyor/plugin.js')],
  ['mech-conical-turntable', () => import('../../../simulations/mech-conical-turntable/plugin.js')],
  ['mech-constrained-velocity', () => import('../../../simulations/mech-constrained-velocity/plugin.js')],
  ['mech-dynamic-equilibrium', () => import('../../../simulations/mech-dynamic-equilibrium/plugin.js')],
  ['mech-kinematics-chase', () => import('../../../simulations/mech-kinematics-chase/plugin.js')],
  ['mech-shm-resonance', () => import('../../../simulations/mech-shm-resonance/plugin.js')],
  ['mech-spring-separation', () => import('../../../simulations/mech-spring-separation/plugin.js')],
  ['mech-vertical-circular', () => import('../../../simulations/mech-vertical-circular/plugin.js')],
  ['optics-wave-interference', () => import('../../../simulations/optics-wave-interference/plugin.js')],
  ['thermo-cycles-kinetic-md', () => import('../../../simulations/thermo-cycles-kinetic-md/plugin.js')],
  ['thermo-piston-gas-laws', () => import('../../../simulations/thermo-piston-gas-laws/plugin.js')],
  ['wave-2d-ripple-fdtd', () => import('../../../simulations/wave-2d-ripple-fdtd/plugin.js')],
  ['wave-vibration-coupling', () => import('../../../simulations/wave-vibration-coupling/plugin.js')],
] as const;

describe('native family dispatch vs original parameter schemas', () => {
  it('keeps unknown targets in the compatibility path', () => {
    expect(nativeFamily('new-model')).toBe('');
    expect(nativeFamily('__proto__')).toBe('');
  });
  for (const [directory, load] of originalTargets) {
    it(directory + ' keeps its exact native controls and no foreign family', async () => {
      const plugin = (await load()).default as unknown as SimulationPlugin<ParamRecord, unknown>;
      expect(legacy(plugin)).toEqual([nativeFamily(directory)]);
      expect(plugin.presets.length).toBeGreaterThan(0);
    });
  }
});
