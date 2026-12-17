import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { WAVE_SPACING_M, waveFormationEngine, type WaveFormationParams } from './engine.js';
import { waveFormationPlugin } from './plugin.js';

function makeParams(patch: Partial<WaveFormationParams>): WaveFormationParams {
  return resolvePluginParams(waveFormationPlugin.paramSchema, patch) as WaveFormationParams;
}

describe('tb-x1-wave-formation (横波形成与双图对比) physics engine', () => {
  it('enforces v = λ / T and causal rest before wavefront reaches distant particles', () => {
    const params = makeParams({
      wavelengthM: 2.0,
      periodS: 2.0,
      amplitudeM: 0.5,
      probeIndex: 10,
      direction: 'right',
      causalStartup: true,
    });
    const init = waveFormationEngine.createInitialState(params);
    expect(init.waveSpeedMs).toBeCloseTo(1.0, 7);
    // probeIndex=10 在 x = 2.5 m 处；t = 1.0 s 时波前仅到 x = 1.0 m，P10 必须仍静止
    const t1 = waveFormationEngine.step(init, params, 1.0).nextState;
    expect(t1.probeStarted).toBe(false);
    expect(t1.probeYM).toBe(0);
    expect(t1.probeVyMs).toBe(0);

    // t = 3.0 s 时波前已过 P10（滞后 2.5 s -> 相位 0.5 s = T/4 -> 达正向最大振幅）
    const t3 = waveFormationEngine.step(t1, params, 2.0).nextState;
    expect(t3.probeStarted).toBe(true);
    expect(t3.probeYM).toBeCloseTo(0.5, 6);
  });

  it('reverses probe vertical velocity sign when wave propagation direction flips', () => {
    const base = {
      wavelengthM: 2.0,
      periodS: 2.0,
      amplitudeM: 0.5,
      probeIndex: 5,
      causalStartup: false,
    };
    const rightState = waveFormationEngine.createInitialState(makeParams({ ...base, direction: 'right' }));
    const leftState = waveFormationEngine.createInitialState(makeParams({ ...base, direction: 'left' }));
    // t=0 时同一波形 y_R(x,0) === y_L(x,0)，但上下坡对应的质点振动速度 vy 严格大小相等、方向相反
    expect(rightState.probeYM).toBeCloseTo(leftState.probeYM, 7);
    expect(rightState.probeVyMs).toBeCloseTo(-leftState.probeVyMs, 7);
    expect(rightState.probeVyMs * leftState.probeVyMs).toBeLessThan(0);
  });

  it('keeps particle x-coordinates strictly constant (no longitudinal drift)', () => {
    const params = makeParams({ wavelengthM: 3.0, periodS: 1.5, amplitudeM: 0.7, causalStartup: true });
    let state = waveFormationEngine.createInitialState(params);
    for (let i = 0; i < 60; i++) {
      state = waveFormationEngine.step(state, params, 0.05).nextState;
    }
    state.particles.forEach((p, idx) => {
      expect(p.xM).toBeCloseTo(idx * WAVE_SPACING_M, 9);
    });
  });

  it('passes all wave-speed, non-migration and causal wavefront invariants', () => {
    const params = makeParams({ wavelengthM: 4.0, periodS: 0.8, amplitudeM: 0.8, direction: 'left', causalStartup: true });
    const init = waveFormationEngine.createInitialState(params);
    const stepped = waveFormationEngine.step(init, params, 0.6).nextState;
    const reports = waveFormationEngine.checkInvariants!(stepped, init, params);
    expect(reports.length).toBeGreaterThanOrEqual(3);
    expect(reports.every((r) => r.passed)).toBe(true);
  });
});
