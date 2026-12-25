import { describe, expect, it } from 'vitest';
import { resolveParamControl } from '@physforge/sim-sdk';
import {
  analyzeThreeStage,
  checkInvariants,
  computeObservables,
  createInitialState,
  getThreeStageGeometry,
  stepThreeStage,
  TANGENT_POS_TOL,
  THREE_STAGE_D,
  THREE_STAGE_L2,
  type ThreeStageComboParams,
} from './engine.js';
import { threeStageComboFieldPlugin } from './plugin.js';

const baseParams: ThreeStageComboParams = {
  uAccelV: 18,
  uDeflectV: 12,
  bFieldT: 2.2,
  bWidthM: 2.8,
  chargeC: 1,
  massKg: 1,
  compareMode: 'single',
};

function runSimulation(p: ThreeStageComboParams, hz: number, maxTime = 2.6) {
  const dt = 1 / hz;
  const s0 = createInitialState(p);
  let s = s0;
  let xMax = s.x;
  const steps = Math.ceil(maxTime / dt);
  for (let i = 0; i < steps; i++) {
    const res = stepThreeStage(s, p, dt);
    s = res.nextState;
    if (s.x > xMax) xMax = s.x;
    if (res.halt) break;
  }
  return { s0, s, xMax, events: s.events };
}

describe('gk-em-three-stage-combo-field engine', () => {
  it('matches analytic v0, tan(theta), and cyclotron radius R (<1e-12 relative)', () => {
    const a = analyzeThreeStage(baseParams);
    const v0Exact = Math.sqrt((2 * 1 * 18) / 1);
    const tanExact = (12 * THREE_STAGE_L2) / (2 * THREE_STAGE_D * 18);
    expect(Math.abs(a.v0 - v0Exact) / v0Exact).toBeLessThan(1e-12);
    expect(Math.abs(Math.abs(a.tanTheta) - tanExact) / tanExact).toBeLessThan(1e-12);

    const rExact = (baseParams.massKg * a.v1) / (Math.abs(baseParams.chargeC) * Math.abs(baseParams.bFieldT));
    expect(Math.abs(a.cyclotronR - rExact) / rExact).toBeLessThan(1e-12);
  });

  it('separates exact tangency B_min from 2.90, 2.91, and ±0.001 T across 240/480/960 Hz', () => {
    const geom = getThreeStageGeometry(baseParams);
    const bMin = analyzeThreeStage(baseParams).bMinTangent;
    const expectedBMin = (Math.hypot(6, (-12 * 2.4) / (2.6 * 6)) - (-12 * 2.4) / (2.6 * 6)) / 2.8;
    expect(Math.abs(bMin - expectedBMin)).toBeLessThan(1e-12);

    const exactRuns = [240, 480, 960].map((hz) => {
      const p: ThreeStageComboParams = { ...baseParams, bFieldT: bMin };
      const run = runSimulation(p, hz);
      expect(run.s.analytics.tangentStatus).toBe('exact');
      expect(run.s.analytics.tangentToRight).toBe(true);
      expect(run.events.some((e) => e.id.startsWith('exit-bfield-'))).toBe(false);
      const tanEvents = run.events.filter((e) => e.id.startsWith('tangent-bfield-'));
      expect(tanEvents).toHaveLength(1);
      expect(Math.abs(tanEvents[0]!.position!.x - geom.bEndX)).toBeLessThanOrEqual(TANGENT_POS_TOL);
      expect(run.xMax).toBeLessThanOrEqual(geom.bEndX + TANGENT_POS_TOL);
      expect(checkInvariants(run.s, run.s0, p)[0]?.passed).toBe(true);
      return tanEvents[0]!;
    });

    // Event timing agrees across 1/240, 1/480, and 1/960 within 1e-7 s
    expect(Math.abs(exactRuns[0]!.time - exactRuns[1]!.time)).toBeLessThanOrEqual(1e-7);
    expect(Math.abs(exactRuns[1]!.time - exactRuns[2]!.time)).toBeLessThanOrEqual(1e-7);

    // 2.91 T and B_min + 0.001 T turn back inside B-field (never tangent, never exit)
    for (const bAbove of [2.91, bMin + 0.001]) {
      const p: ThreeStageComboParams = { ...baseParams, bFieldT: bAbove };
      const run = runSimulation(p, 480);
      expect(run.s.analytics.tangentStatus).toBe('returns');
      expect(run.s.analytics.tangentToRight).toBe(false);
      expect(run.s.analytics.returnsToDeflect).toBe(true);
      expect(run.events.some((e) => e.id.startsWith('exit-bfield-'))).toBe(false);
      const turns = run.events.filter((e) => e.id.startsWith('max-penetration-'));
      expect(turns).toHaveLength(1);
      expect(turns[0]!.position!.x).toBeLessThan(geom.bEndX - 5e-4);
    }
    // 2.91 T gap matches analytic ~8.33 mm
    const a291 = analyzeThreeStage({ ...baseParams, bFieldT: 2.91 });
    expect(Math.abs((geom.bEndX - a291.xRightMost) - 0.00833)).toBeLessThan(5e-5);

    // 2.90 T and B_min - 0.001 T strictly exit right boundary (never tangent)
    for (const bBelow of [2.9, bMin - 0.001]) {
      const p: ThreeStageComboParams = { ...baseParams, bFieldT: bBelow };
      const run = runSimulation(p, 480);
      expect(run.s.analytics.tangentStatus).toBe('exits');
      expect(run.s.analytics.tangentToRight).toBe(false);
      expect(run.s.analytics.returnsToDeflect).toBe(false);
      const exits = run.events.filter((e) => e.id.startsWith('exit-bfield-'));
      expect(exits).toHaveLength(1);
      expect(Math.abs(exits[0]!.position!.x - geom.bEndX)).toBeLessThanOrEqual(1e-7);
    }
  });

  it('conserves kinetic energy strictly inside pure magnetic field (<1e-6) using BorisPusher', () => {
    const p: ThreeStageComboParams = { ...baseParams, bFieldT: 3.8, bWidthM: 3.2 };
    const run = runSimulation(p, 240);
    expect(run.s.keOnBEntry).not.toBeNull();
    const inv = checkInvariants(run.s, run.s0, p);
    expect(inv[0]?.passed).toBe(true);
    expect(run.s.keDriftInB / Math.max(1, run.s.keOnBEntry ?? 1)).toBeLessThan(1e-6);
  });

  it('distinguishes exact B_min from 2.91 T in shared resolveParamControl with restore action', () => {
    const bField = threeStageComboFieldPlugin.paramSchema.find((f) => f.key === 'bFieldT');
    expect(bField?.kind).toBe('number');
    if (!bField || bField.kind !== 'number') return;
    const preset291 = { ...baseParams, bFieldT: 2.91 };
    const ctrl291 = resolveParamControl(bField, preset291, 2.91);
    expect(ctrl291.criticalStatus?.kind).toBe('near-above');
    expect(ctrl291.exactActions?.[0]?.id).toBe('restore-bmin');
    const bExact = ctrl291.exactActions![0]!.value;
    const ctrlExact = resolveParamControl(bField, { ...baseParams, bFieldT: bExact }, bExact);
    expect(ctrlExact.criticalStatus?.kind).toBe('exact');
    expect(ctrlExact.exactActions).toBeUndefined();
  });

  it('handles negative B, B=0, q=0, U1=0, and dt=0 cleanly without NaN or Infinity', () => {
    const cases: ThreeStageComboParams[] = [
      { ...baseParams, bFieldT: -2.9 },
      { ...baseParams, bFieldT: 0 },
      { ...baseParams, chargeC: 0 },
      { ...baseParams, uAccelV: 0 },
    ];
    for (const p of cases) {
      const s0 = createInitialState(p);
      const s1 = stepThreeStage(s0, p, 0).nextState;
      const obs = computeObservables(s1, p);
      for (const v of Object.values(obs)) {
        expect(Number.isFinite(v)).toBe(true);
      }
      const run = runSimulation(p, 240, 1.8);
      for (const v of Object.values(computeObservables(run.s, p))) {
        expect(Number.isFinite(v)).toBe(true);
      }
    }
  });

  it('bypasses finite deflecting plate into drift without forced plate-hit across 240/480/960 Hz', () => {
    const geom = getThreeStageGeometry(baseParams);
    const bMin = analyzeThreeStage(baseParams).bMinTangent;
    const cases: { name: string; p: ThreeStageComboParams; expectBypass: boolean }[] = [
      { name: 'exact-Bmin', p: { ...baseParams, bFieldT: bMin }, expectBypass: true },
      { name: 'above-2.91', p: { ...baseParams, bFieldT: 2.91 }, expectBypass: true },
      { name: 'neg-2.91', p: { ...baseParams, bFieldT: -2.91 }, expectBypass: true },
      { name: 'preset-4.8', p: { ...baseParams, uDeflectV: 10, bFieldT: 4.8, bWidthM: 3.0 }, expectBypass: true },
    ];

    for (const tc of cases) {
      const evTimes: number[] = [];
      for (const hz of [240, 480, 960]) {
        const dt = 1 / hz;
        let s = createInitialState(tc.p);
        let halted = false;
        let maxSingleStep = 0;
        let prev = s;
        for (let i = 0; i < Math.ceil(4.5 / dt); i++) {
          const res = stepThreeStage(s, tc.p, dt);
          const next = res.nextState;
          const dist = Math.hypot(next.x - prev.x, next.y - prev.y);
          const speedBound = Math.max(Math.hypot(prev.vx, prev.vy), Math.hypot(next.vx, next.vy)) + 1e-6;
          const adv = res.advancedTime ?? dt;
          if (adv > 0) {
            expect(dist).toBeLessThanOrEqual(speedBound * adv + 0.05);
          }
          maxSingleStep = Math.max(maxSingleStep, dist);
          if (res.halt) {
            expect(res.advancedTime).toBeGreaterThanOrEqual(0);
            expect(res.advancedTime).toBeLessThanOrEqual(dt + 1e-12);
            s = next;
            halted = true;
            break;
          }
          prev = next;
          s = next;
        }
        expect(maxSingleStep).toBeLessThan(0.2);
        expect(halted).toBe(true);
        const bypassEv = s.events.filter((e) => e.id.startsWith('bypass-deflect-outside-'));
        const plateEv = s.events.filter((e) => e.id.startsWith('plate-hit-'));
        if (tc.expectBypass) {
          expect(bypassEv).toHaveLength(1);
          expect(Math.abs(bypassEv[0]!.position!.x - geom.deflectEndX)).toBeLessThanOrEqual(1e-9);
          expect(Math.abs(bypassEv[0]!.position!.y)).toBeGreaterThan(geom.plateHalfGap);
          expect(plateEv).toHaveLength(0);
          evTimes.push(bypassEv[0]!.time);
        }
      }
      if (evTimes.length === 3) {
        expect(Math.abs(evTimes[0]! - evTimes[1]!)).toBeLessThanOrEqual(1e-7);
        expect(Math.abs(evTimes[1]! - evTimes[2]!)).toBeLessThanOrEqual(1e-7);
      }
    }

    // Grazing just inside vs just outside top plate endpoint (y = +1.3) and hitting plate directly
    const sIn = createInitialState({ ...baseParams, bFieldT: 2.91 });
    const insideHit = stepThreeStage(
      { ...sIn, stage: 'magnetic', t: 1.0, x: geom.deflectEndX + 0.002, y: geom.plateHalfGap - 1e-4, vx: -6, vy: 0 },
      { ...baseParams, bFieldT: 0 },
      1 / 240
    );
    expect(insideHit.nextState.events.some((e) => e.id.startsWith('return-deflect-'))).toBe(true);

    const outsideHit = stepThreeStage(
      { ...sIn, stage: 'magnetic', t: 1.0, x: geom.deflectEndX + 0.002, y: geom.plateHalfGap + 1e-4, vx: -6, vy: 0 },
      { ...baseParams, bFieldT: 0 },
      1 / 240
    );
    expect(outsideHit.nextState.events.some((e) => e.id.startsWith('bypass-deflect-outside-'))).toBe(true);
    expect(outsideHit.nextState.stage).toBe('drift');

    // Drift hits outer top plate surface cleanly
    const plateHit = stepThreeStage(
      { ...sIn, stage: 'drift', t: 1.0, x: 1.2, y: geom.plateHalfGap + 0.01, vx: -2, vy: -5 },
      baseParams,
      1 / 240
    );
    expect(plateHit.halt).toBe(true);
    expect(plateHit.nextState.stage).toBe('plate-hit');
    expect(plateHit.nextState.events.some((e) => e.id.startsWith('plate-hit-'))).toBe(true);
    // Repeated step after halt returns advancedTime = 0
    const parked = stepThreeStage(plateHit.nextState, baseParams, 1 / 240);
    expect(parked.halt).toBe(true);
    expect(parked.advancedTime).toBe(0);
  });

  it('handles slider-reachable exact plate endpoints, flanking branches, and mirrors identically at 240/480/960 Hz', () => {
    const geom = getThreeStageGeometry(baseParams);
    const endpointSpecs: {
      name: string;
      p: ThreeStageComboParams;
      expectOutcome: 'endpoint-hit' | 'bypass-then-hit' | 'bypass-flyout' | 'return-deflect';
      expectY?: number;
      expectT?: number;
    }[] = [
      // q=2, U1=8, U2=-1, m=0.5, W_B=2.8: analytic y_return = 0.9/13 + 16/13 = 1.3 m at t ≈ 0.9327951 s
      {
        name: 'top-3.25-exact',
        p: { uAccelV: 8, uDeflectV: -1, bFieldT: 3.25, bWidthM: 2.8, chargeC: 2, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'endpoint-hit',
        expectY: geom.plateHalfGap,
        expectT: 0.9327951,
      },
      {
        name: 'top-3.24-bypass-flyout',
        p: { uAccelV: 8, uDeflectV: -1, bFieldT: 3.24, bWidthM: 2.8, chargeC: 2, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'bypass-flyout',
      },
      {
        name: 'top-3.26-return-deflect',
        p: { uAccelV: 8, uDeflectV: -1, bFieldT: 3.26, bWidthM: 2.8, chargeC: 2, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'return-deflect',
      },
      // q=1, U1=16, U2=18, m=0.5, W_B=2.8: analytic y_return = -8.1/13 + 25/13 = 1.3 m
      {
        name: 'top-4.16-exact',
        p: { uAccelV: 16, uDeflectV: 18, bFieldT: 4.16, bWidthM: 2.8, chargeC: 1, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'endpoint-hit',
        expectY: geom.plateHalfGap,
      },
      {
        name: 'top-4.15-bypass-hit',
        p: { uAccelV: 16, uDeflectV: 18, bFieldT: 4.15, bWidthM: 2.8, chargeC: 1, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'bypass-then-hit',
      },
      {
        name: 'top-4.17-return-deflect',
        p: { uAccelV: 16, uDeflectV: 18, bFieldT: 4.17, bWidthM: 2.8, chargeC: 1, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'return-deflect',
      },
      // Reverse mirrors (U2 < 0, B < 0)
      {
        name: 'bot-neg4.16-exact',
        p: { uAccelV: 16, uDeflectV: -18, bFieldT: -4.16, bWidthM: 2.8, chargeC: 1, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'endpoint-hit',
        expectY: -geom.plateHalfGap,
      },
      {
        name: 'bot-neg4.15-bypass-hit',
        p: { uAccelV: 16, uDeflectV: -18, bFieldT: -4.15, bWidthM: 2.8, chargeC: 1, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'bypass-then-hit',
      },
      {
        name: 'bot-neg4.17-return-deflect',
        p: { uAccelV: 16, uDeflectV: -18, bFieldT: -4.17, bWidthM: 2.8, chargeC: 1, massKg: 0.5, compareMode: 'single' },
        expectOutcome: 'return-deflect',
      },
    ];

    for (const spec of endpointSpecs) {
      const keyEventTimes: number[] = [];
      const sequences: string[] = [];
      for (const hz of [240, 480, 960]) {
        const dt = 1 / hz;
        let s = createInitialState(spec.p);
        let halted = false;
        for (let i = 0; i < Math.ceil(3.0 / dt); i++) {
          const res = stepThreeStage(s, spec.p, dt);
          s = res.nextState;
          if (res.halt) {
            expect(res.advancedTime).toBeGreaterThanOrEqual(0);
            expect(res.advancedTime).toBeLessThanOrEqual(dt + 1e-12);
            halted = true;
            break;
          }
        }
        expect(halted).toBe(true);
        const ids = s.events.map((e) => e.id.replace(/-[0-9.]+$/, ''));
        sequences.push(ids.join(','));
        if (spec.expectOutcome === 'endpoint-hit') {
          expect(s.stage).toBe('plate-hit');
          expect(ids.filter((x) => x === 'bypass-deflect-outside')).toHaveLength(0);
          expect(ids.filter((x) => x === 'return-deflect')).toHaveLength(0);
          expect(ids.filter((x) => x === 'plate-hit')).toHaveLength(1);
          expect(Math.abs(s.x - geom.deflectEndX)).toBeLessThanOrEqual(1e-12);
          expect(Math.abs(s.y - spec.expectY!)).toBeLessThanOrEqual(1e-12);
          if (spec.expectT !== undefined) {
            expect(Math.abs(s.t - spec.expectT)).toBeLessThan(1e-6);
          }
          const parked = stepThreeStage(s, spec.p, dt);
          expect(parked.halt).toBe(true);
          expect(parked.advancedTime).toBe(0);
          expect(parked.events).toHaveLength(0);
          keyEventTimes.push(s.t);
        } else if (spec.expectOutcome === 'bypass-then-hit') {
          expect(s.stage).toBe('plate-hit');
          expect(ids).toContain('bypass-deflect-outside');
          expect(ids).toContain('plate-hit');
          keyEventTimes.push(s.t);
        } else if (spec.expectOutcome === 'bypass-flyout') {
          const bp = s.events.find((e) => e.id.startsWith('bypass-deflect-outside-'));
          expect(bp).toBeDefined();
          expect(ids).not.toContain('plate-hit');
          expect(s.t).toBeGreaterThan(1.4);
          keyEventTimes.push(bp!.time);
        } else {
          const ret = s.events.find((e) => e.id.startsWith('return-deflect-'));
          expect(ret).toBeDefined();
          keyEventTimes.push(ret!.time);
        }
      }
      expect(sequences[0]).toBe(sequences[1]);
      expect(sequences[1]).toBe(sequences[2]);
      expect(Math.abs(keyEventTimes[0]! - keyEventTimes[1]!)).toBeLessThanOrEqual(1e-7);
      expect(Math.abs(keyEventTimes[1]! - keyEventTimes[2]!)).toBeLessThanOrEqual(1e-7);
    }

    // Control group exiting right boundary first (low B)
    const exitRight = runSimulation({ ...baseParams, uAccelV: 8, uDeflectV: -1, bFieldT: 0.4, bWidthM: 2.8, chargeC: 2, massKg: 0.5 }, 480);
    expect(exitRight.events.some((e) => e.id.startsWith('exit-bfield-'))).toBe(true);
    expect(exitRight.events.some((e) => e.id.startsWith('bypass-deflect-outside-'))).toBe(false);
  });
});
