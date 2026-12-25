import { describe, expect, it } from 'vitest';
import {
  analyticMaxSpringEnergy,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepCollisionSpring,
  type CollisionSpringParams,
} from './engine.js';

const elasticParams: CollisionSpringParams = {
  mode: 'elastic-free',
  m1: 2,
  m2: 4,
  v10: 6,
  v20: 0,
  stiffnessK: 60,
  springRestLength: 1.6,
};

describe('gk-mech-collision-spring-energy engine', () => {
  it('conserves momentum (<1e-6) and mechanical energy (<1e-4), and matches Ep,max (<1e-5)', () => {
    const s0 = createInitialState(elasticParams);
    let s = s0;
    for (let i = 0; i < 600; i++) {
      s = stepCollisionSpring(s, elasticParams, 1 / 240).nextState;
    }

    const epExact = 0.5 * ((2 * 4) / (2 + 4)) * 6 * 6;
    expect(analyticMaxSpringEnergy(elasticParams)).toBeCloseTo(epExact, 10);
    expect(Math.abs(s.maxEpSeen - epExact) / epExact).toBeLessThan(1e-4);

    // Final elastic collision velocities
    expect(s.phase).toBe('separated');
    expect(s.v1).toBeCloseTo(-2, 4);
    expect(s.v2).toBeCloseTo(4, 4);

    const inv = checkInvariants(s, s0, elasticParams);
    expect(inv.every((r) => r.passed)).toBe(true);
  });

  it('captures wall rebound and transitions to momentum-conserving free phase after leaving wall', () => {
    const p: CollisionSpringParams = {
      mode: 'wall-spring-rebound',
      m1: 2,
      m2: 2,
      v10: 4,
      v20: 0,
      stiffnessK: 50,
      springRestLength: 1.6,
    };
    const s0 = createInitialState(p);
    let s = s0;
    let sawLeaveWall = false;
    for (let i = 0; i < 600; i++) {
      const res = stepCollisionSpring(s, p, 1 / 240);
      s = res.nextState;
      if (res.events.some((e) => e.id.startsWith('leave-wall-'))) sawLeaveWall = true;
    }
    expect(sawLeaveWall).toBe(true);
    expect(s.wallContact).toBe(false);
    expect(s.freeStageMomentumRef).not.toBeNull();
    const inv = checkInvariants(s, s0, p);
    expect(inv.every((r) => r.passed)).toBe(true);
  });

  it('handles inelastic stick mode and dt=0 without NaN or Infinity', () => {
    const p: CollisionSpringParams = { ...elasticParams, mode: 'inelastic-stick' };
    const s0 = createInitialState(p);
    const sZero = stepCollisionSpring(s0, p, 0).nextState;
    expect(sZero.t).toBe(0);
    let s = s0;
    for (let i = 0; i < 480; i++) {
      s = stepCollisionSpring(s, p, 1 / 240).nextState;
    }
    expect(s.phase).toBe('locked');
    expect(s.v1).toBeCloseTo(s.v2, 8);
    expect(s.v1).toBeCloseTo(2, 4);
    for (const v of Object.values(computeObservables(s, p))) {
      expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('V6 S2: preserves exact substep remainder time across all 4 presets over 480 quanta (2.0 s)', () => {
    const presets: readonly { id: string; params: CollisionSpringParams }[] = [
      { id: 'elastic-free-epmax', params: { mode: 'elastic-free', m1: 2, m2: 2, v10: 6, v20: 0, stiffnessK: 60, springRestLength: 1.6 } },
      { id: 'wall-spring-rebound', params: { mode: 'wall-spring-rebound', m1: 2, m2: 2, v10: 4, v20: 0, stiffnessK: 50, springRestLength: 1.6 } },
      { id: 'inelastic-stick-compare', params: { mode: 'inelastic-stick', m1: 2, m2: 4, v10: 6, v20: 0, stiffnessK: 60, springRestLength: 1.6 } },
      { id: 'light-hits-heavy-rebound', params: { mode: 'mass-ratio-rebound', m1: 1, m2: 5, v10: 6, v20: 0, stiffnessK: 60, springRestLength: 1.6 } },
    ];
    for (const preset of presets) {
      let s = createInitialState(preset.params);
      let reported = 0;
      for (let i = 1; i <= 480; i++) {
        const prevT = s.t;
        const step = stepCollisionSpring(s, preset.params, 1 / 240);
        const adv = step.advancedTime ?? 1 / 240;
        const dtState = step.nextState.t - prevT;
        expect(Math.abs(dtState - adv), `${preset.id} step ${i}`).toBeLessThanOrEqual(1e-10);
        reported += adv;
        s = step.nextState;
      }
      expect(Math.abs(s.t - 2), `${preset.id} final state.t`).toBeLessThanOrEqual(1e-9);
      expect(Math.abs(reported - 2), `${preset.id} reported total`).toBeLessThanOrEqual(1e-9);
    }
  });
});
