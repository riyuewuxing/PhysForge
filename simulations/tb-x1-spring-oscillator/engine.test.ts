import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { springOscillatorEngine, type SpringOscillatorParams } from './engine.js';
import { springOscillatorPlugin } from './plugin.js';

function makeParams(patch: Partial<SpringOscillatorParams>): SpringOscillatorParams {
  return resolvePluginParams(springOscillatorPlugin.paramSchema, patch) as SpringOscillatorParams;
}

describe('tb-x1-spring-oscillator (简谐运动与弹簧振子) physics engine', () => {
  it('computes exact period T = 2π√(m/k) strictly independent of amplitude A (isochronism)', () => {
    const smallA = springOscillatorEngine.createInitialState(
      makeParams({ massKg: 1.0, springK: 16, amplitudeM: 0.3 })
    );
    const largeA = springOscillatorEngine.createInitialState(
      makeParams({ massKg: 1.0, springK: 16, amplitudeM: 1.2 })
    );
    expect(smallA.periodS).toBeCloseTo(Math.PI / 2, 7);
    expect(largeA.periodS).toBeCloseTo(smallA.periodS, 7);
    expect(largeA.totalEnergyJ).toBeCloseTo(smallA.totalEnergyJ * 16, 6);
  });

  it('doubles period when mass increases 4-fold', () => {
    const m1 = springOscillatorEngine.createInitialState(makeParams({ massKg: 1.0, springK: 16 }));
    const m4 = springOscillatorEngine.createInitialState(makeParams({ massKg: 4.0, springK: 16 }));
    expect(m4.periodS / m1.periodS).toBeCloseTo(2.0, 7);
  });

  it('reaches zero velocity and max restoring force at turning point and max speed at equilibrium', () => {
    const params = makeParams({ massKg: 1.0, springK: 16, amplitudeM: 0.8, phaseDeg: 0 });
    const atEnd = springOscillatorEngine.createInitialState(params);
    expect(atEnd.xM).toBeCloseTo(0.8, 7);
    expect(Math.abs(atEnd.vMs)).toBeLessThan(1e-7);
    expect(atEnd.forceN).toBeCloseTo(-16 * 0.8, 7);

    // 经过 T/4 = π/8 秒到达平衡位置
    const quarterT = atEnd.periodS / 4;
    const atEquil = springOscillatorEngine.step(atEnd, params, quarterT).nextState;
    expect(Math.abs(atEquil.xM)).toBeLessThan(1e-6);
    expect(atEquil.vMs).toBeCloseTo(-0.8 * 4, 6);
    expect(atEquil.potentialEnergyJ).toBeLessThan(1e-6);
    expect(atEquil.kineticEnergyJ).toBeCloseTo(atEnd.totalEnergyJ, 6);
  });

  it('preserves mechanical energy conservation across long multi-period evolution', () => {
    const params = makeParams({ massKg: 2.4, springK: 35, amplitudeM: 0.95, phaseDeg: 45 });
    const init = springOscillatorEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 300; i++) {
      state = springOscillatorEngine.step(state, params, 0.03).nextState;
    }
    const reports = springOscillatorEngine.checkInvariants!(state, init, params);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
