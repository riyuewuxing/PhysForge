import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '../packages/sim-sdk/src/index.ts';
import { compRelativityQuantumTunnelingPlugin } from '../simulations/comp-relativity-quantum-tunneling/plugin.js';
import { relativityQuantumPresets } from '../simulations/comp-relativity-quantum-tunneling/presets.js';
import { createInitialState as createC03, stepRelativityQuantum, solveLorentzInterval, TDSE_DX, TDSE_GRID_N } from '../simulations/comp-relativity-quantum-tunneling/engine.js';
import { compRigidRollingSlipPlugin } from '../simulations/comp-rigid-rolling-slip/plugin.js';
import { rigidRollingPresets } from '../simulations/comp-rigid-rolling-slip/presets.js';
import { createInitialState as createC01, stepRigidRollingSlip } from '../simulations/comp-rigid-rolling-slip/engine.js';
import { modernRutherfordBohrPlugin } from '../simulations/modern-rutherford-bohr/plugin.js';
import { rutherfordBohrPresets } from '../simulations/modern-rutherford-bohr/presets.js';
import { createInitialState as createN02, stepRutherfordBohr, solveRutherfordScattering, solveBohrTransitions, RUTHERFORD_DEMO_DURATION_S } from '../simulations/modern-rutherford-bohr/engine.js';

function c03Preset(id: string) {
  const preset = relativityQuantumPresets.find(item => item.id === id);
  if (!preset) throw new Error('Missing exact Q06 preset ' + id);
  return resolvePluginParams(compRelativityQuantumTunnelingPlugin.paramSchema, preset.params);
}
function c01Preset(id: string) {
  const preset = rigidRollingPresets.find(item => item.id === id);
  if (!preset) throw new Error('Missing exact Q06 preset ' + id);
  return resolvePluginParams(compRigidRollingSlipPlugin.paramSchema, preset.params);
}
function n02Preset(id: string) {
  const preset = rutherfordBohrPresets.find(item => item.id === id);
  if (!preset) throw new Error('Missing exact Q06 preset ' + id);
  return resolvePluginParams(modernRutherfordBohrPlugin.paramSchema, preset.params);
}
function discreteEnergy(state: ReturnType<typeof createC03>) {
  let energy = 0;
  for (let j = 0; j < TDSE_GRID_N; j += 1) {
    const a = state.psiRe[j]!;
    const b = state.psiIm[j]!;
    const v = state.potential[j]!;
    const ha = (2 * a - (state.psiRe[j - 1] ?? 0) - (state.psiRe[j + 1] ?? 0)) / (2 * TDSE_DX ** 2) + v * a;
    const hb = (2 * b - (state.psiIm[j - 1] ?? 0) - (state.psiIm[j + 1] ?? 0)) / (2 * TDSE_DX ** 2) + v * b;
    energy += (a * ha + b * hb) * TDSE_DX;
  }
  return energy;
}
describe('PF-Q06 exact fixed preset physical oracles', () => {
  it('tdse-sub-barrier-tunneling: exact preset stays sub-barrier, normalized, and has measurable transmission', () => {
    const p = c03Preset('tdse-sub-barrier-tunneling');
    expect(p.mode).toBe('tdse-tunneling');
    expect(p.potentialShape).toBe('single-barrier');
    expect(p.waveMomentumK0 ** 2 / 2).toBeLessThan(p.barrierHeightV0);
    let state = createC03(p);
    const energy0 = discreteEnergy(state);
    for (let i = 0; i < 375; i += 1) state = stepRelativityQuantum(state, p, 0.04).nextState;
    expect(state.totalNorm).toBeCloseTo(1, 10);
    expect(discreteEnergy(state)).toBeCloseTo(energy0, 9);
    expect(state.transmissionProb).toBeGreaterThan(0.005);
    expect(state.maxBoundaryProb).toBeLessThan(0.01);
  });

  it('tdse-double-barrier-resonance: exact two-barrier preset partitions actual support and closes probability', () => {
    const p = c03Preset('tdse-double-barrier-resonance');
    expect(p.mode).toBe('tdse-tunneling');
    expect(p.potentialShape).toBe('double-barrier');
    expect(p.waveMomentumK0 ** 2 / 2).toBeLessThan(p.barrierHeightV0);
    let state = createC03(p);
    for (let i = 0; i < 375; i += 1) state = stepRelativityQuantum(state, p, 0.04).nextState;
    const support = Array.from(state.potential).flatMap((value, index) => value !== 0 ? [index] : []);
    expect(support.length).toBeGreaterThan(0);
    const first = support[0]!;
    const last = support.at(-1)!;
    let left = 0, cavityAndBarriers = 0, right = 0;
    for (let j = 0; j < TDSE_GRID_N; j += 1) {
      const probability = (state.psiRe[j]! ** 2 + state.psiIm[j]! ** 2) * TDSE_DX;
      if (j < first) left += probability;
      else if (j > last) right += probability;
      else cavityAndBarriers += probability;
    }
    expect(state.reflectionProb).toBeCloseTo(left, 12);
    expect(state.transmissionProb).toBeCloseTo(right, 12);
    expect(left + cavityAndBarriers + right).toBeCloseTo(state.totalNorm, 12);
    expect(state.totalNorm).toBeCloseTo(1, 10);
  });

  it('minkowski-lorentz-twins: exact static analytic preset preserves interval and invents no clock time', () => {
    const p = c03Preset('minkowski-lorentz-twins');
    expect(p.mode).toBe('minkowski-relativity');
    expect(solveLorentzInterval(p.lorentzBeta, p.eventX, p.eventCt).err).toBeLessThan(1e-10);
    const semantics = typeof compRelativityQuantumTunnelingPlugin.timeSemantics === 'function'
      ? compRelativityQuantumTunnelingPlugin.timeSemantics(p)
      : compRelativityQuantumTunnelingPlugin.timeSemantics;
    expect(semantics).toBe('static-analytic');
    const result = stepRelativityQuantum(createC03(p), p, 2);
    expect(result.nextState.t).toBe(0);
    expect(result.advancedTime).toBe(0);
    expect(result.halt).toBe(true);
  });

  it('solid-sphere-slip-to-roll: exact preset reaches analytic transition and v=ωR', () => {
    const p = c01Preset('solid-sphere-slip-to-roll');
    const tc = (2 * p.v0Mps) / (7 * p.muK * 9.8);
    const expectedV = (5 * p.v0Mps) / 7;
    const state = stepRigidRollingSlip(createC01(p), p, tc + 0.4).nextState;
    expect(state.mode).toBe('pure-rolling');
    expect(state.transitionTimeS).toBeCloseTo(tc, 6);
    expect(state.transitionSpeedMps).toBeCloseTo(expectedV, 6);
    expect(state.v).toBeCloseTo(state.omega * p.radiusM, 8);
  });

  it('bowling-backspin-return: exact preset reverses centre-of-mass direction after slip locks', () => {
    const p = c01Preset('bowling-backspin-return');
    let state = createC01(p);
    for (let i = 0; i < 80; i += 1) state = stepRigidRollingSlip(state, p, 0.05).nextState;
    expect(state.mode).toBe('pure-rolling');
    expect(state.v).toBeLessThan(0);
    expect(state.v).toBeCloseTo(state.omega * p.radiusM, 8);
  });

  it('four-rigid-bodies-incline-race: exact preset preserves the four-body order and energy', () => {
    const p = c01Preset('four-rigid-bodies-incline-race');
    let state = createC01(p);
    for (let i = 0; i < 60; i += 1) state = stepRigidRollingSlip(state, p, 0.05).nextState;
    expect(state.inclinePositions['solid-sphere']).toBeGreaterThan(state.inclinePositions['solid-cylinder']);
    expect(state.inclinePositions['solid-cylinder']).toBeGreaterThan(state.inclinePositions['hollow-sphere']);
    expect(state.inclinePositions['hollow-sphere']).toBeGreaterThan(state.inclinePositions['thin-ring']);
    expect(Math.abs(state.currentEnergyJ - state.initialEnergyJ) / (Math.abs(state.initialEnergyJ) + 1)).toBeLessThan(1e-6);
  });

  it('rutherford-gold-foil-scatter: exact classroom preset matches independent Coulomb angle and energy', () => {
    const p = n02Preset('rutherford-gold-foil-scatter');
    expect(p.mode).toBe('rutherford');
    const result = solveRutherfordScattering(p.alphaEnergyMev, p.targetZ, p.impactParamFm);
    expect(result.angleErrorRad).toBeLessThan(1e-4);
    expect(result.energyDriftRel).toBeLessThan(1e-6);
    const advanced = stepRutherfordBohr(createN02(p), p, RUTHERFORD_DEMO_DURATION_S);
    expect(advanced.nextState.mode).toBe('rutherford');
    expect(advanced.advancedTime).toBeGreaterThan(0);
    expect(advanced.halt).toBe(true);
  });

  it('bohr-balmer-ensemble-vs-single: exact ensemble preset has 15 group lines and four Balmer lines', () => {
    const p = n02Preset('bohr-balmer-ensemble-vs-single');
    expect(p.mode).toBe('bohr');
    expect(p.populationMode).toBe('ensemble');
    const result = solveBohrTransitions(p);
    expect(result.spectralLines).toHaveLength(15);
    expect(result.spectralLines.filter(line => line.lowerN === 2 && line.upperN >= 3 && line.upperN <= 6)).toHaveLength(4);
    expect(result.totalCombinationLines).toBe(15);
    expect(result.maxSingleAtomLines).toBe(5);
    expect(stepRutherfordBohr(createN02(p), p, 1)).toMatchObject({ advancedTime: 0, halt: true });
  });

  it('bohr-photon-vs-electron-excitation: exact electron preset reaches n=3 and conserves excess energy', () => {
    const p = n02Preset('bohr-photon-vs-electron-excitation');
    expect(p.mode).toBe('bohr');
    expect(p.probeKind).toBe('electron');
    const result = solveBohrTransitions(p);
    expect(result.excitationAccepted).toBe(true);
    expect(result.reachedLevel).toBe(3);
    expect(result.residualElectronEv).toBeCloseTo(12.5 - 12.08888888888889, 6);
    expect(stepRutherfordBohr(createN02(p), p, 1)).toMatchObject({ advancedTime: 0, halt: true });
  });
});
