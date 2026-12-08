import { describe, expect, it } from 'vitest';
import { waveVibrationCouplingPlugin } from './plugin.js';
import {
  computeObservables,
  createInitialState,
  stepWaveCoupling,
  type WaveCouplingParams
} from './engine.js';

const base: WaveCouplingParams = {
  mode: 'interference',
  amplitude: 0.5,
  frequency: 1.5,
  wavelength: 2,
  direction: 'right',
  causalFront: true,
  probeX: 0.5,
  probeY: 0,
  sourceSeparation: 4,
  phaseDiffDeg: 0,
  sourceSpeedRatio: 0.4
};

function independentCausalSum(t: number, p: WaveCouplingParams) {
  const c = p.wavelength * p.frequency;
  const omega = 2 * Math.PI * p.frequency;
  const k = 2 * Math.PI / p.wavelength;
  const half = p.sourceSeparation / 2;
  const r1 = Math.hypot(p.probeX + half, p.probeY);
  const r2 = Math.hypot(p.probeX - half, p.probeY);
  const dPhi0 = p.phaseDiffDeg * Math.PI / 180;
  const active1 = !p.causalFront || c * t >= r1;
  const active2 = !p.causalFront || c * t >= r2;
  const y1 = active1 ? p.amplitude * Math.sin(omega * t - k * r1) : 0;
  const y2 = active2 ? p.amplitude * Math.sin(omega * t - k * r2 + dPhi0) : 0;
  const both = active1 && active2;
  const deltaAtP = dPhi0 - k * (r2 - r1);
  const amplitude = both
    ? 2 * p.amplitude * Math.abs(Math.cos(deltaAtP / 2))
    : active1 || active2 ? p.amplitude : 0;
  return {
    displacement: y1 + y2,
    activeCount: Number(active1) + Number(active2),
    arrival1: r1 / c,
    arrival2: r2 / c,
    signedPathDifference: r2 - r1,
    phaseAtP: deltaAtP,
    amplitude
  };
}

function at(t: number, p: WaveCouplingParams) {
  return stepWaveCoupling(createInitialState(p), p, t);
}

describe('W01 direct source-phase input and causal geometry', () => {
  it('classifies Δφ₀ as a source-local interference scalar, distinct from propagation delay', () => {
    const groups = waveVibrationCouplingPlugin.getDirectScalarGroups?.(base) ?? [];
    const group = groups.find(candidate => candidate.id === 'wave-sources');

    expect(group).toBeDefined();
    expect(group?.requiredLayer).toBe('interferenceField');
    const phaseField = waveVibrationCouplingPlugin.getParamFields?.(base)?.find(field => field.key === 'phaseDiffDeg');
    expect(phaseField?.label).toContain('初相差');
    expect(group?.keys).toEqual(expect.arrayContaining([
      'phaseDiffDeg', 'causalFront', 'frequency', 'wavelength'
    ]));
    expect(group?.position.x).toBe(-base.sourceSeparation / 2);
    expect(group?.position.y).toBe(0.48);

    const dopplerGroups = waveVibrationCouplingPlugin.getDirectScalarGroups?.({
      ...base, mode: 'doppler'
    }) ?? [];
    expect(dopplerGroups.some(candidate => candidate.keys.includes('phaseDiffDeg'))).toBe(false);
  });

  it('changes only S₂ emission phase while retaining exact causal arrival times', () => {
    const t = 0.6; // S₂ has arrived at 0.5 s; S₁ will arrive at 5/6 s.
    const outcomes = [0, 180].map(phaseDiffDeg => {
      const p = { ...base, phaseDiffDeg };
      const result = at(t, p);
      const oracle = independentCausalSum(t, p);
      const observables = computeObservables(result.nextState, p);
      expect(result.events).toHaveLength(1);
      expect(result.events[0]?.id).toBe('interference-arrive-2');
      expect(result.events[0]?.time).toBeCloseTo(oracle.arrival2, 12);
      expect(result.nextState.probeDisplacement).toBeCloseTo(oracle.displacement, 12);
      expect(observables.activeCount).toBe(1);
      expect(observables.probeY).toBeCloseTo(oracle.displacement, 12);
      return { p, result, oracle };
    });

    expect(outcomes[0]?.oracle.arrival1).toBeCloseTo(5 / 6, 12);
    expect(outcomes[0]?.oracle.arrival2).toBeCloseTo(0.5, 12);
    expect(outcomes[0]?.result.events).toEqual(outcomes[1]?.result.events);
    expect(outcomes[0]?.oracle.displacement).toBeCloseTo(-outcomes[1]!.oracle.displacement, 12);
  });

  it('keeps the two arrivals geometric and predicts destructive/constructive phase independently', () => {
    const t = 1.25;
    const outcomes = [0, 180].map(phaseDiffDeg => {
      const p = { ...base, phaseDiffDeg };
      const beforeArrival = at(0.4, p);
      expect(beforeArrival.nextState.probeDisplacement).toBe(0);
      expect(beforeArrival.nextState.arrivalCount).toBe(0);

      const result = at(t, p);
      const oracle = independentCausalSum(t, p);
      const observables = computeObservables(result.nextState, p);
      expect(result.events.map(event => event.id)).toEqual([
        'interference-arrive-2', 'interference-arrive-1'
      ]);
      expect(result.events[0]?.time).toBeCloseTo(0.5, 12);
      expect(result.events[1]?.time).toBeCloseTo(5 / 6, 12);
      expect(result.nextState.arrivalCount).toBe(2);
      expect(result.nextState.probeDisplacement).toBeCloseTo(oracle.displacement, 12);
      expect(observables.signedPathDifference).toBeCloseTo(-1, 12);
      expect(observables.phaseAtProbeDeg).toBeCloseTo(oracle.phaseAtP * 180 / Math.PI, 10);
      expect(observables.analyticalAmplitude).toBeCloseTo(oracle.amplitude, 12);
      return { result, oracle };
    });

    expect(outcomes[0]?.oracle.amplitude).toBeCloseTo(0, 12);
    expect(outcomes[1]?.oracle.amplitude).toBeCloseTo(1, 12);
    expect(outcomes[0]?.result.events).toEqual(outcomes[1]?.result.events);
  });
});
