import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { bulletBlockEngine, type BulletBlockParams } from './engine.js';
import { bulletBlockPlugin } from './plugin.js';

function makeParams(patch: Partial<BulletBlockParams>): BulletBlockParams {
  return resolvePluginParams(bulletBlockPlugin.paramSchema, patch) as BulletBlockParams;
}

describe('gk-mech-bullet-block-momentum physics engine', () => {
  it('reaches exact common speed and max heat when block is long enough', () => {
    const p = makeParams({ bulletMassKg: 1, blockMassKg: 3, v0Mps: 10, frictionN: 15, blockLengthM: 3.2 });
    let s = bulletBlockEngine.createInitialState(p);
    for (let i = 0; i < 60; i++) s = bulletBlockEngine.step(s, p, 0.02).nextState;
    expect(s.phase).toBe(1);
    expect(s.vBullet).toBeCloseTo(2.5, 5);
    expect(s.vBlock).toBeCloseTo(2.5, 5);
    expect(s.relDispM).toBeCloseTo(2.5, 4);
    expect(s.heatQJ).toBeCloseTo(37.5, 3);
  });

  it('pierces through when L < L_min while still strictly conserving momentum and energy', () => {
    const p = makeParams({ bulletMassKg: 1, blockMassKg: 3, v0Mps: 10, frictionN: 15, blockLengthM: 1.4 });
    let s = bulletBlockEngine.createInitialState(p);
    for (let i = 0; i < 60; i++) s = bulletBlockEngine.step(s, p, 0.02).nextState;
    expect(s.phase).toBe(2);
    expect(s.vBullet).toBeGreaterThan(s.vBlock);
    expect(s.relDispM).toBeCloseTo(1.4, 5);
    expect(s.heatQJ).toBeCloseTo(21.0, 4);
    expect(bulletBlockEngine.checkInvariants!(s, bulletBlockEngine.createInitialState(p), p).every((i) => i.passed)).toBe(true);
  });

  it('computes exact critical minimum length L_min = m*M*v0^2 / (2*f*(m+M))', () => {
    const p = makeParams({ bulletMassKg: 2, blockMassKg: 6, v0Mps: 8, frictionN: 16, blockLengthM: 5 });
    const s = bulletBlockEngine.createInitialState(p);
    // Q_max = 0.5 * 2 * 6 / 8 * 64 = 48 J -> L_min = 48 / 16 = 3.0 m
    expect(s.minLengthM).toBeCloseTo(3.0, 6);
  });

  it('keeps total momentum invariant throughout sliding and after embedding', () => {
    const p = makeParams({ bulletMassKg: 0.5, blockMassKg: 4.5, v0Mps: 12, frictionN: 10, blockLengthM: 4.0 });
    const init = bulletBlockEngine.createInitialState(p);
    let s = init;
    for (let i = 0; i < 40; i++) {
      s = bulletBlockEngine.step(s, p, 0.025).nextState;
      expect(bulletBlockEngine.checkInvariants!(s, init, p).every((x) => x.passed)).toBe(true);
    }
  });
});
