import { describe, expect, it } from 'vitest';
import { dispatchParamEdit, resolvePluginParams } from '@physforge/sim-sdk';
import { frictionTransitionEngine, type FrictionTransitionParams } from './engine.js';
import { frictionTransitionPlugin } from './plugin.js';

function makeParams(patch: Partial<FrictionTransitionParams>): FrictionTransitionParams {
  return resolvePluginParams(frictionTransitionPlugin.paramSchema, patch) as FrictionTransitionParams;
}

describe('tb-b1-friction-transition (静摩擦力与滑动摩擦力突变实验) physics engine', () => {
  it('maintains static friction f = F_pull and zero velocity below f_max', () => {
    const params = makeParams({ driveMode: 'manual', pullForceN: 10, massKg: 3, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    for (let i = 0; i < 50; i++) {
      state = frictionTransitionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.isSliding).toBe(false);
    expect(state.v).toBe(0);
    expect(state.frictionN).toBeCloseTo(10, 6);
    const invs = frictionTransitionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('captures exact breakaway peak f_max and sudden drop to kinetic friction f_k in ramp mode', () => {
    const params = makeParams({ driveMode: 'ramp', rampRateNS: 3.0, massKg: 3.0, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    let breakawayTime: number | null = null;
    for (let i = 0; i < 300; i++) {
      const res = frictionTransitionEngine.step(state, params, 0.02);
      state = res.nextState;
      if (res.events.length > 0 && breakawayTime === null) {
        breakawayTime = res.events[0]!.time;
      }
    }
    // f_max = 0.5 * 3 * 9.8 = 14.7 N => t_break = 14.7 / 3.0 = 4.9 s
    expect(breakawayTime).not.toBeNull();
    expect(breakawayTime!).toBeCloseTo(4.9, 5);
    expect(state.isSliding).toBe(true);
    expect(state.frictionN).toBeCloseTo(0.35 * 3 * 9.8, 5);
    const invs = frictionTransitionEngine.checkInvariants!(state, state, params);
    expect(invs.every((inv) => inv.passed)).toBe(true);
  });

  it('clamps kinetic friction mu_k <= mu_s when inconsistent parameter overrides are passed', () => {
    const params = makeParams({ driveMode: 'manual', pullForceN: 25, massKg: 2, muStatic: 0.3, muKinetic: 0.6 });
    const state = frictionTransitionEngine.createInitialState(params);
    expect(state.kineticN).toBeLessThanOrEqual(state.maxStaticN + 1e-6);
    expect(state.isSliding).toBe(true);
  });

  it('handles dt=0 and zero pull force cleanly without NaN or Infinity', () => {
    const params = makeParams({ driveMode: 'manual', pullForceN: 0, massKg: 3 });
    const init = frictionTransitionEngine.createInitialState(params);
    const next = frictionTransitionEngine.step(init, params, 0).nextState;
    expect(next).toBe(init);
    const obs = frictionTransitionEngine.computeObservables(next, params);
    expect(Object.values(obs).every(Number.isFinite)).toBe(true);
  });

  it('preserves full f-F_pull curve history and accelerates continuously without artificial end-stop clamping', () => {
    const params = makeParams({ apparatusMode: 'pull-block', driveMode: 'ramp', rampRateNS: 3.0, massKg: 3.0, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    // 推进至 t = 13 s（远超突破时刻 4.9 s，检验曲线不丢前半段且木块无假挡板硬停、持续真实加速）
    for (let i = 0; i < 650; i++) {
      state = frictionTransitionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.samples[0]!.fPull).toBeCloseTo(0, 6);
    expect(state.samples.some((s) => Math.abs(s.fFric - state.maxStaticN) < 0.2)).toBe(true);
    expect(state.isSliding).toBe(true);
    expect(state.x).toBeGreaterThan(20);
    expect(state.v).toBeGreaterThan(10);
    expect(state.a).toBeGreaterThan(5);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);
  });

  it('supports textbook improved pull-board apparatus with steady kinetic friction reading', () => {
    const params = makeParams({ apparatusMode: 'pull-board', driveMode: 'ramp', rampRateNS: 3.0, massKg: 3.0, muStatic: 0.5, muKinetic: 0.35 });
    let state = frictionTransitionEngine.createInitialState(params);
    for (let i = 0; i < 280; i++) {
      state = frictionTransitionEngine.step(state, params, 0.02).nextState;
    }
    expect(state.isSliding).toBe(true);
    expect(state.x).toBeGreaterThan(0);
    expect(state.frictionN).toBeCloseTo(0.35 * 3.0 * 9.8, 5);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);
  });

  it('preserves real inertial mass m = 2, 3, 4 kg when normalForceOverrideN = 10 N (J06 P0)', () => {
    for (const [massKg, expectedA] of [
      [2, 1],
      [3, 2 / 3],
      [4, 0.5],
    ] as const) {
      const pSlide = makeParams({
        apparatusMode: 'pull-block',
        driveMode: 'manual',
        massKg,
        normalForceOverrideN: 10,
        muStatic: 0.4,
        muKinetic: 0.3,
        pullForceN: 5,
      });
      const init = frictionTransitionEngine.createInitialState(pSlide);
      expect(init.maxStaticN).toBeCloseTo(4, 10);
      expect(init.kineticN).toBeCloseTo(3, 10);
      expect(init.isSliding).toBe(true);
      expect(init.frictionN).toBeCloseTo(3, 10);
      expect(init.a).toBeCloseTo(expectedA, 10);

      let s = init;
      for (let i = 0; i < 25; i++) {
        s = frictionTransitionEngine.step(s, pSlide, 0.02).nextState;
      }
      expect(s.t).toBeCloseTo(0.5, 10);
      expect(s.a).toBeCloseTo(expectedA, 10);
      expect(s.v).toBeCloseTo(expectedA * 0.5, 8);
      expect(s.x).toBeCloseTo(0.5 * expectedA * 0.25, 8);
      expect(frictionTransitionEngine.checkInvariants!(s, init, pSlide).every((inv) => inv.passed)).toBe(true);

      const obs = frictionTransitionEngine.computeObservables(s, pSlide);
      expect(obs.normalForceN).toBeCloseTo(10, 10);
      expect(obs.a).toBeCloseTo(expectedA, 10);
    }
  });

  it('verifies override static/threshold/breakaway/uniform-sliding transitions and default load', () => {
    const base = {
      apparatusMode: 'pull-block' as const,
      driveMode: 'manual' as const,
      massKg: 3,
      normalForceOverrideN: 10,
      muStatic: 0.4,
      muKinetic: 0.3,
    };

    // 2 N < f_max = 4 N: static equilibrium
    const p2 = makeParams({ ...base, pullForceN: 2 });
    const s2 = frictionTransitionEngine.step(frictionTransitionEngine.createInitialState(p2), p2, 0.2).nextState;
    expect(s2.isSliding).toBe(false);
    expect(s2.frictionN).toBeCloseTo(2, 10);
    expect(s2.v).toBe(0);
    expect(s2.x).toBe(0);

    // 4 N == f_max: still at threshold static equilibrium
    const p4 = makeParams({ ...base, pullForceN: 4 });
    const s4 = frictionTransitionEngine.step(frictionTransitionEngine.createInitialState(p4), p4, 0.2).nextState;
    expect(s4.isSliding).toBe(false);
    expect(s4.frictionN).toBeCloseTo(4, 10);
    expect(s4.v).toBe(0);

    // Slightly above 4 N: breaks away, kinetic friction drops to 3 N and opposes +x motion
    const pBreak = makeParams({ ...base, pullForceN: 4.05 });
    let sBreak = frictionTransitionEngine.createInitialState(pBreak);
    sBreak = frictionTransitionEngine.step(sBreak, pBreak, 0.5).nextState;
    expect(sBreak.isSliding).toBe(true);
    expect(sBreak.frictionN).toBeCloseTo(3, 10);
    expect(sBreak.a).toBeCloseTo((4.05 - 3) / 3, 10);
    expect(sBreak.v).toBeCloseTo(((4.05 - 3) / 3) * 0.5, 8);
    expect(sBreak.x).toBeGreaterThan(0);

    // Reduce pull to 3 N while sliding: constant velocity (a = 0), x continues increasing
    const pUniform = makeParams({ ...base, pullForceN: 3 });
    const vBefore = sBreak.v;
    const xBefore = sBreak.x;
    const sSteady = frictionTransitionEngine.step(sBreak, pUniform, 0.4).nextState;
    expect(sSteady.isSliding).toBe(true);
    expect(sSteady.frictionN).toBeCloseTo(3, 10);
    expect(sSteady.a).toBeCloseTo(0, 10);
    expect(sSteady.v).toBeCloseTo(vBefore, 8);
    expect(sSteady.x).toBeCloseTo(xBefore + vBefore * 0.4, 8);

    // Default load (normalForceOverrideN = 0 -> N = m*g = 29.4 N)
    const pDef = makeParams({ ...base, normalForceOverrideN: 0, pullForceN: 15 });
    const sDef = frictionTransitionEngine.createInitialState(pDef);
    expect(sDef.maxStaticN).toBeCloseTo(0.4 * 3 * 9.8, 10);
    expect(sDef.kineticN).toBeCloseTo(0.3 * 3 * 9.8, 10);
    expect(sDef.isSliding).toBe(true);
    expect(sDef.a).toBeCloseTo((15 - 0.3 * 3 * 9.8) / 3, 10);
  });

  it('keeps formulas, force vectors, and diagram IR consistent with normalForceOverrideN (J06 P0)', () => {
    const p = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'manual',
      massKg: 3,
      normalForceOverrideN: 10,
      muStatic: 0.4,
      muKinetic: 0.3,
      pullForceN: 5,
    });
    const s = frictionTransitionEngine.createInitialState(p);

    const formulas = frictionTransitionPlugin.formatFormulas!(s, p);
    const regime = formulas.find((f) => f.id === 'friction-regime')!;
    expect(regime.latex).toContain('\\mu_k N');
    expect(regime.latex).not.toContain('\\mu_k m g');
    expect(regime.substitutedLatex).toContain('0.30\\times 10.0 = 3.00');
    expect(regime.substitutedLatex).not.toContain('29.4');

    const accel = formulas.find((f) => f.id === 'accel-law')!;
    expect(accel.substitutedLatex).toContain('0.67');

    const vectors = frictionTransitionPlugin.getForceVectors!(s, p);
    const gVec = vectors.find((v) => v.id === 'gravity')!;
    const nVec = vectors.find((v) => v.id === 'normal')!;
    const fVec = vectors.find((v) => v.id === 'friction')!;
    const extVec = vectors.find((v) => v.id === 'external-vertical');
    expect(gVec.force.y).toBeCloseTo(-29.4, 6);
    expect(nVec.force.y).toBeCloseTo(10, 6);
    expect(extVec).toBeDefined();
    expect(extVec!.force.y).toBeCloseTo(19.4, 6);
    expect(gVec.force.y + nVec.force.y + extVec!.force.y).toBeCloseTo(0, 6);
    expect(fVec.force.x).toBeCloseTo(-3, 6);
  });

  it('preserves state through dispatchParamEdit when reducing manual pullForceN while sliding to 3 N equilibrium (J06 A)', () => {
    const p5 = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'manual',
      massKg: 3,
      normalForceOverrideN: 10,
      muStatic: 0.4,
      muKinetic: 0.3,
      pullForceN: 5,
    });
    let state = frictionTransitionEngine.createInitialState(p5);
    for (let i = 0; i < 54; i++) {
      state = frictionTransitionEngine.step(state, p5, 0.02).nextState;
    }
    expect(state.t).toBeCloseTo(1.08, 8);
    expect(state.a).toBeCloseTo(2 / 3, 8);
    expect(state.v).toBeCloseTo(0.72, 8);
    expect(state.x).toBeCloseTo(0.5 * (2 / 3) * 1.08 * 1.08, 6);

    const tBefore = state.t;
    const xBefore = state.x;
    const vBefore = state.v;
    const sampleCountBefore = state.samples.length;

    const p3 = makeParams({ ...p5, pullForceN: 3 });
    const editRes = dispatchParamEdit(frictionTransitionPlugin, state, p5, p3, ['pullForceN'], 'edit');
    expect(editRes.mode).toBe('reuse');
    if (editRes.mode !== 'reuse') return;

    const afterEdit = editRes.nextState;
    expect(afterEdit.t).toBeCloseTo(tBefore, 10);
    expect(afterEdit.x).toBeCloseTo(xBefore, 10);
    expect(afterEdit.v).toBeCloseTo(vBefore, 10);
    expect(afterEdit.isSliding).toBe(true);
    expect(afterEdit.breakawayTime).toBe(state.breakawayTime);
    expect(afterEdit.fPull).toBeCloseTo(3, 10);
    expect(afterEdit.frictionN).toBeCloseTo(3, 10);
    expect(afterEdit.a).toBeCloseTo(0, 10);
    expect(afterEdit.samples.length).toBeGreaterThanOrEqual(sampleCountBefore);
    expect(frictionTransitionEngine.checkInvariants!(afterEdit, state, p3).every((inv) => inv.passed)).toBe(true);

    // Resume 0.68 s: uniform motion x = xBefore + vBefore * 0.68 (~0.88 m)
    let resumed = afterEdit;
    for (let i = 0; i < 34; i++) {
      resumed = frictionTransitionEngine.step(resumed, p3, 0.02).nextState;
    }
    expect(resumed.t).toBeCloseTo(1.76, 8);
    expect(resumed.isSliding).toBe(true);
    expect(resumed.frictionN).toBeCloseTo(3, 10);
    expect(resumed.a).toBeCloseTo(0, 10);
    expect(resumed.v).toBeCloseTo(vBefore, 8);
    expect(resumed.x).toBeCloseTo(xBefore + vBefore * 0.68, 6);

    // Direct load from rest at 3 N must stay strictly static at origin
    const staticInit = frictionTransitionEngine.createInitialState(p3);
    let staticAfter = staticInit;
    for (let i = 0; i < 34; i++) {
      staticAfter = frictionTransitionEngine.step(staticAfter, p3, 0.02).nextState;
    }
    expect(staticAfter.isSliding).toBe(false);
    expect(staticAfter.x).toBe(0);
    expect(staticAfter.v).toBe(0);
    expect(staticAfter.frictionN).toBeCloseTo(3, 10);
  });

  it('decelerates at -1/3 m/s^2 when reducing sliding manual pullForceN to 2 N, then locks to static friction at stop', () => {
    const p5 = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'manual',
      massKg: 3,
      normalForceOverrideN: 10,
      muStatic: 0.4,
      muKinetic: 0.3,
      pullForceN: 5,
    });
    let state = frictionTransitionEngine.createInitialState(p5);
    for (let i = 0; i < 54; i++) {
      state = frictionTransitionEngine.step(state, p5, 0.02).nextState;
    }
    const p2 = makeParams({ ...p5, pullForceN: 2 });
    const editRes = dispatchParamEdit(frictionTransitionPlugin, state, p5, p2, ['pullForceN'], 'edit');
    expect(editRes.mode).toBe('reuse');
    if (editRes.mode !== 'reuse') return;

    const afterEdit = editRes.nextState;
    expect(afterEdit.isSliding).toBe(true);
    expect(afterEdit.frictionN).toBeCloseTo(3, 10);
    expect(afterEdit.a).toBeCloseTo(-1 / 3, 10);
    expect(afterEdit.v).toBeCloseTo(0.72, 8);

    // Step 0.6 s while still sliding (v: 0.72 -> 0.52)
    let mid = afterEdit;
    for (let i = 0; i < 30; i++) {
      mid = frictionTransitionEngine.step(mid, p2, 0.02).nextState;
    }
    expect(mid.isSliding).toBe(true);
    expect(mid.v).toBeCloseTo(0.52, 6);
    expect(mid.a).toBeCloseTo(-1 / 3, 8);

    // Step 2.0 s more (enough to hit v = 0 at dt = 0.72 / (1/3) = 2.16 s total)
    let stopped = mid;
    for (let i = 0; i < 100; i++) {
      stopped = frictionTransitionEngine.step(stopped, p2, 0.02).nextState;
    }
    expect(stopped.isSliding).toBe(false);
    expect(stopped.v).toBe(0);
    expect(stopped.a).toBe(0);
    expect(stopped.frictionN).toBeCloseTo(2, 10);
    expect(stopped.x).toBeCloseTo(state.x + (0.72 * 0.72) / (2 * (1 / 3)), 5);
  });

  it('resets state on explicit reset, preset load, apparatus switch, driveMode change, or non-pullForce edits', () => {
    const p5 = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'manual',
      massKg: 3,
      normalForceOverrideN: 10,
      muStatic: 0.4,
      muKinetic: 0.3,
      pullForceN: 5,
    });
    const state = frictionTransitionEngine.step(frictionTransitionEngine.createInitialState(p5), p5, 0.5).nextState;
    const p3 = makeParams({ ...p5, pullForceN: 3 });

    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, p3, ['pullForceN'], 'reset')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, p3, ['pullForceN'], 'preset')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, p3, ['pullForceN'], 'load')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, makeParams({ ...p3, apparatusMode: 'pull-board' }), ['apparatusMode', 'pullForceN'], 'edit')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, makeParams({ ...p3, driveMode: 'ramp' }), ['driveMode', 'pullForceN'], 'edit')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, makeParams({ ...p3, massKg: 4 }), ['massKg', 'pullForceN'], 'edit')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, p5, makeParams({ ...p5, massKg: 4 }), ['massKg'], 'edit')).toEqual({ mode: 'reset' });
    expect(dispatchParamEdit(frictionTransitionPlugin, state, makeParams({ ...p5, driveMode: 'ramp' }), makeParams({ ...p3, driveMode: 'ramp' }), ['pullForceN'], 'edit')).toEqual({ mode: 'reset' });

    // pull-board manual -> manual pullForceN only also preserves state
    const pb5 = makeParams({ ...p5, apparatusMode: 'pull-board', pullForceN: 10 });
    const pbState = frictionTransitionEngine.step(frictionTransitionEngine.createInitialState(pb5), pb5, 0.4).nextState;
    const pb3 = makeParams({ ...pb5, pullForceN: 3 });
    const pbRes = dispatchParamEdit(frictionTransitionPlugin, pbState, pb5, pb3, ['pullForceN'], 'edit');
    expect(pbRes.mode).toBe('reuse');
    if (pbRes.mode === 'reuse') {
      expect(pbRes.nextState.t).toBeCloseTo(pbState.t, 10);
      expect(pbRes.nextState.x).toBeCloseTo(pbState.x, 10);
      expect(pbRes.nextState.isSliding).toBe(true);
      expect(pbRes.nextState.frictionN).toBeCloseTo(3, 10);
      expect(pbRes.nextState.a).toBeCloseTo(0, 10);
    }
  });

  it('triggers exactly once at t=4.9 s when N=49 N (f_max=39.2 N < 40 N cap) and preserves exact jump samples (codex-r505 A)', () => {
    const params = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'ramp',
      massKg: 6,
      normalForceOverrideN: 49,
      muStatic: 0.8,
      muKinetic: 0.3,
      rampRateNS: 8,
    });
    const dt = 1 / 240;
    let state = frictionTransitionEngine.createInitialState(params);
    const events: { time: number; label: string }[] = [];
    for (let i = 0; i < 1440; i++) {
      const res = frictionTransitionEngine.step(state, params, dt);
      state = res.nextState;
      for (const e of res.events) events.push({ time: e.time, label: e.label });
    }
    expect(events).toHaveLength(1);
    expect(events[0]!.time).toBeCloseTo(4.9, 8);
    expect(state.breakawayTime).toBeCloseTo(4.9, 8);
    expect(state.isSliding).toBe(true);
    expect(state.fPull).toBeCloseTo(40, 8);
    expect(state.frictionN).toBeCloseTo(14.7, 8);
    expect(state.a).toBeCloseTo((40 - 14.7) / 6, 8);
    expect(state.x).toBeGreaterThan(2.5);

    // Exact (fMax, fMax) -> (fMax, fK) pair with NO fake fMax + 0.01 sample
    const jumpIdx = state.samples.findIndex(
      (s, i) =>
        i + 1 < state.samples.length &&
        Math.abs(s.fPull - 39.2) < 1e-9 &&
        Math.abs(s.fFric - 39.2) < 1e-9 &&
        Math.abs(state.samples[i + 1]!.fPull - 39.2) < 1e-9 &&
        Math.abs(state.samples[i + 1]!.fFric - 14.7) < 1e-9
    );
    expect(jumpIdx).toBeGreaterThanOrEqual(0);
    expect(state.samples.some((s) => Math.abs(s.fPull - 39.21) < 1e-6)).toBe(false);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);

    // Exact step-end equality stays static; very next step triggers immediately at t=4.9 s (not deferred by 1 frame)
    const init = frictionTransitionEngine.createInitialState(params);
    const atEqual = frictionTransitionEngine.step(init, params, 4.9);
    expect(atEqual.events).toHaveLength(0);
    expect(atEqual.nextState.isSliding).toBe(false);
    expect(atEqual.nextState.breakawayTime).toBeNull();
    expect(atEqual.nextState.frictionN).toBeCloseTo(39.2, 8);
    const nextStep = frictionTransitionEngine.step(atEqual.nextState, params, dt);
    expect(nextStep.events).toHaveLength(1);
    expect(nextStep.events[0]!.time).toBeCloseTo(4.9, 8);
    expect(nextStep.nextState.breakawayTime).toBeCloseTo(4.9, 8);
    expect(nextStep.nextState.isSliding).toBe(true);
    expect(nextStep.nextState.v).toBeGreaterThan(0);

    // Small (f_max - f_k < 0.2 N) must NOT be swallowed by sample deduplication
    const pTiny = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'ramp',
      massKg: 1,
      normalForceOverrideN: 1,
      muStatic: 0.5,
      muKinetic: 0.35,
      rampRateNS: 1,
    });
    let sTiny = frictionTransitionEngine.createInitialState(pTiny);
    for (let i = 0; i < 100; i++) {
      sTiny = frictionTransitionEngine.step(sTiny, pTiny, 0.02).nextState;
    }
    const tinyJump = sTiny.samples.findIndex(
      (s, i) =>
        i + 1 < sTiny.samples.length &&
        Math.abs(s.fPull - 0.5) < 1e-9 &&
        Math.abs(s.fFric - 0.5) < 1e-9 &&
        Math.abs(sTiny.samples[i + 1]!.fPull - 0.5) < 1e-9 &&
        Math.abs(sTiny.samples[i + 1]!.fFric - 0.35) < 1e-9
    );
    expect(tinyJump).toBeGreaterThanOrEqual(0);
  });

  it('remains strictly static at cap equality N=50 N (f_max=40 N === 40 N cap) with endpoint (40,40) (codex-r505 A)', () => {
    const params = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'ramp',
      massKg: 6,
      normalForceOverrideN: 50,
      muStatic: 0.8,
      muKinetic: 0.3,
      rampRateNS: 8,
    });
    const dt = 1 / 240;
    let state = frictionTransitionEngine.createInitialState(params);
    const events: { time: number; label: string }[] = [];
    for (let i = 0; i < 1440; i++) {
      const res = frictionTransitionEngine.step(state, params, dt);
      state = res.nextState;
      for (const e of res.events) events.push({ time: e.time, label: e.label });
    }
    expect(events).toHaveLength(0);
    expect(state.breakawayTime).toBeNull();
    expect(state.isSliding).toBe(false);
    expect(state.x).toBe(0);
    expect(state.v).toBe(0);
    expect(state.a).toBe(0);
    expect(state.fPull).toBeCloseTo(40, 10);
    expect(state.frictionN).toBeCloseTo(40, 10);
    const lastSample = state.samples[state.samples.length - 1]!;
    expect(lastSample.fPull).toBeCloseTo(40, 10);
    expect(lastSample.fFric).toBeCloseTo(40, 10);
    expect(state.samples.every((s) => Math.abs(s.fFric - s.fPull) < 1e-9)).toBe(true);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);
  });

  it('remains strictly static when override is 0 (N=mg=58.8 N, f_max=47.04 N > 40 N cap) (codex-r505 A)', () => {
    const params = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'ramp',
      massKg: 6,
      normalForceOverrideN: 0,
      muStatic: 0.8,
      muKinetic: 0.3,
      rampRateNS: 8,
    });
    const dt = 1 / 240;
    let state = frictionTransitionEngine.createInitialState(params);
    const events: { time: number; label: string }[] = [];
    for (let i = 0; i < 1440; i++) {
      const res = frictionTransitionEngine.step(state, params, dt);
      state = res.nextState;
      for (const e of res.events) events.push({ time: e.time, label: e.label });
    }
    expect(events).toHaveLength(0);
    expect(state.breakawayTime).toBeNull();
    expect(state.isSliding).toBe(false);
    expect(state.x).toBe(0);
    expect(state.v).toBe(0);
    expect(state.a).toBe(0);
    expect(state.fPull).toBeCloseTo(40, 10);
    expect(state.frictionN).toBeCloseTo(40, 10);
    expect(state.maxStaticN).toBeCloseTo(47.04, 8);
    const lastSample = state.samples[state.samples.length - 1]!;
    expect(lastSample.fPull).toBeCloseTo(40, 10);
    expect(lastSample.fFric).toBeCloseTo(40, 10);
    expect(state.samples.every((s) => Math.abs(s.fFric - s.fPull) < 1e-9)).toBe(true);
    expect(frictionTransitionEngine.checkInvariants!(state, state, params).every((inv) => inv.passed)).toBe(true);
  });

  it('keeps manual 40 N equality static from rest, and preserves kinetic friction when already sliding with v>0 (codex-r505 A)', () => {
    const pEq = makeParams({
      apparatusMode: 'pull-block',
      driveMode: 'manual',
      massKg: 6,
      normalForceOverrideN: 50,
      muStatic: 0.8,
      muKinetic: 0.3,
      pullForceN: 40,
    });
    let sEq = frictionTransitionEngine.createInitialState(pEq);
    for (let i = 0; i < 50; i++) {
      sEq = frictionTransitionEngine.step(sEq, pEq, 0.02).nextState;
    }
    expect(sEq.isSliding).toBe(false);
    expect(sEq.x).toBe(0);
    expect(sEq.v).toBe(0);
    expect(sEq.a).toBe(0);
    expect(sEq.frictionN).toBeCloseTo(40, 10);

    // Start sliding via schema-valid N=40 (f_max=32 N, f_k=12 N) at 40 N pull, then reduce to 32 N equality while v > 0
    const pLowBase = makeParams({ ...pEq, normalForceOverrideN: 40, pullForceN: 40 });
    let sLow = frictionTransitionEngine.createInitialState(pLowBase);
    for (let i = 0; i < 20; i++) {
      sLow = frictionTransitionEngine.step(sLow, pLowBase, 0.02).nextState;
    }
    expect(sLow.isSliding).toBe(true);
    expect(sLow.v).toBeGreaterThan(1);
    const pLowEq = makeParams({ ...pLowBase, pullForceN: 32 });
    const lowEditRes = dispatchParamEdit(frictionTransitionPlugin, sLow, pLowBase, pLowEq, ['pullForceN'], 'edit');
    expect(lowEditRes.mode).toBe('reuse');
    if (lowEditRes.mode === 'reuse') {
      expect(lowEditRes.nextState.isSliding).toBe(true);
      expect(lowEditRes.nextState.frictionN).toBeCloseTo(12, 10);
      expect(lowEditRes.nextState.a).toBeCloseTo((32 - 12) / 6, 8);
      const after = frictionTransitionEngine.step(lowEditRes.nextState, pLowEq, 0.2).nextState;
      expect(after.isSliding).toBe(true);
      expect(after.frictionN).toBeCloseTo(12, 10);
    }

    // Also verify N=50 (f_max=40 N, f_k=15 N) when already sliding with v > 0 at manual pull 40 N
    const sSlide50 = {
      ...frictionTransitionEngine.createInitialState(pEq),
      isSliding: true,
      v: 1.5,
      frictionN: 15,
      a: (40 - 15) / 6,
      breakawayTime: 0,
    };
    const after50 = frictionTransitionEngine.step(sSlide50, pEq, 0.2).nextState;
    expect(after50.isSliding).toBe(true);
    expect(after50.frictionN).toBeCloseTo(15, 10);
    expect(after50.a).toBeCloseTo((40 - 15) / 6, 8);
  });
});
