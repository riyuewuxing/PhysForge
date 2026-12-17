import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { motionCompositionEngine, type MotionCompositionParams } from './engine.js';
import { motionCompositionPlugin } from './plugin.js';

function makeParams(patch: Partial<MotionCompositionParams>): MotionCompositionParams {
  return resolvePluginParams(motionCompositionPlugin.paramSchema, patch) as MotionCompositionParams;
}

describe('tb-b2-motion-composition (曲线运动条件与蜡块运动合成) physics engine', () => {
  it('produces straight-line composition when horizontal accel ax = 0', () => {
    const params = makeParams({ mode: 'wax-block', vx: 2.0, ax: 0, vy: 3.0 });
    const init = motionCompositionEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 50; i++) {
      state = motionCompositionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.x).toBeCloseTo(2.0, 5);
    expect(state.y).toBeCloseTo(3.0, 5);
    const invs = motionCompositionEngine.checkInvariants!(state, init, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('produces parabolic curve x = vx*t + 0.5*ax*t^2 when ax > 0', () => {
    const params = makeParams({ mode: 'wax-block', vx: 0.5, ax: 2.0, vy: 2.0 });
    const init = motionCompositionEngine.createInitialState(params);
    let state = init;
    for (let i = 0; i < 100; i++) {
      state = motionCompositionEngine.step(state, params, 0.02).nextState;
    }
    // t = 2.0 => x = 0.5*2 + 0.5*2*4 = 5.0 m, y = 4.0 m
    expect(state.x).toBeCloseTo(5.0, 5);
    expect(state.y).toBeCloseTo(4.0, 5);
    expect(state.vxCur).toBeCloseTo(4.5, 5);
  });

  it('achieves zero downstream drift for river-boat when cos(theta) = -vw/vb and bisects bank arrival', () => {
    // vw = 2.5, vb = 5.0, theta = 120 deg => cos(120) = -0.5 => vx_res = 0!
    const params = makeParams({ mode: 'river-boat', vx: 2.5, vy: 5.0, boatHeadingDeg: 120, riverWidthM: 40 });
    let state = motionCompositionEngine.createInitialState(params);
    let halted = false;
    for (let i = 0; i < 600; i++) {
      const res = motionCompositionEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.halt) {
        halted = true;
        break;
      }
    }
    expect(halted).toBe(true);
    expect(state.crossedBank).toBe(true);
    // t_cross = 40 / (5 * sin(120)) = 40 / (2.5 * sqrt(3)) = 9.237604 s
    expect(state.crossTimeS).toBeCloseTo(40 / (5 * Math.sin((120 * Math.PI) / 180)), 4);
    expect(Math.abs(state.x)).toBeLessThan(1e-5);
  });

  it('handles dt=0 cleanly without NaN or Infinity', () => {
    const params = makeParams({ mode: 'river-boat', vx: 3.0, vy: 4.0, boatHeadingDeg: 90, riverWidthM: 40 });
    const init = motionCompositionEngine.createInitialState(params);
    const same = motionCompositionEngine.step(init, params, 0).nextState;
    expect(same).toBe(init);
    const obs = motionCompositionEngine.computeObservables(same, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });
});
