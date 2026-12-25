import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '../packages/sim-sdk/src/index.js';
import { compChaosNormalCoriolisPlugin } from '../simulations/comp-chaos-normal-coriolis/plugin.js';
import { compThreeBodyGravityPlugin } from '../simulations/comp-three-body-gravity/plugin.js';
import { threeBodyGravityEngine, type BodyState, type ThreeBodyState } from '../simulations/comp-three-body-gravity/engine.js';

interface WavePluginInstance {
  transform: (this: { error: (msg: string) => never }, code: string, id: string) => { code: string; map: null } | null;
}

const waveModUrl = pathToFileURL(path.resolve('apps/singlefile-exporter/wave-pupil-projection.mjs')).href;
const waveMod = (await import(waveModUrl)) as {
  wavePupilProjectionPlugin: (model: string) => WavePluginInstance[];
};
const { wavePupilProjectionPlugin } = waveMod;

function applyWaveTransform(model: string, source: string) {
  const plugins = wavePupilProjectionPlugin(model);
  if (plugins.length === 0) return { untouched: true, code: source };
  const plugin = plugins[0]!;
  let fatal: string | null = null;
  const ctx = {
    error(msg: string): never {
      fatal = msg;
      throw new Error(msg);
    },
  };
  const out = plugin.transform.call(ctx, source, '/workspace/apps/singlefile-exporter/src/SingleFileApp.tsx');
  if (fatal) throw new Error(fatal);
  return { untouched: false, code: out?.code ?? source };
}

describe('R18 wave-pupil-projection CRLF & template guard regressions', () => {
  const singleFilePath = path.resolve('apps/singlefile-exporter/src/SingleFileApp.tsx');
  const raw = fs.readFileSync(singleFilePath, 'utf8');
  const lf = raw.replace(/\r\n/g, '\n');
  const crlf = lf.replace(/\n/g, '\r\n');

  it('produces byte-identical transformed code for LF and CRLF inputs on both wave models', () => {
    for (const model of ['wave-vibration-coupling', 'wave-2d-ripple-fdtd']) {
      const outLf = applyWaveTransform(model, lf);
      const outCrlf = applyWaveTransform(model, crlf);
      expect(outLf.untouched).toBe(false);
      expect(outCrlf.untouched).toBe(false);
      expect(outCrlf.code).toBe(outLf.code);
      expect(outLf.code).toContain("import {useWaveProjection,wavePupilOptions,wavePupilSize} from './wavePupilProjection.js';");
    }
  });

  it('rejects missing or duplicate template anchors instead of silently degrading', () => {
    const missing = lf.replace('waveNodeSpan,zeroExcitationScope]);', 'removedAnchor]);');
    expect(() => applyWaveTransform('wave-vibration-coupling', missing)).toThrow(/Wave pupil projection/);

    const anchor = 'waveNodeSpan,zeroExcitationScope]);';
    const duplicated = lf.replace(anchor, `${anchor}\n${anchor}`);
    expect(() => applyWaveTransform('wave-2d-ripple-fdtd', duplicated)).toThrow(/Wave pupil projection/);
  });

  it('leaves non-wave models completely untouched', () => {
    expect(wavePupilProjectionPlugin('mech-block-conveyor')).toEqual([]);
    expect(applyWaveTransform('em-bounded-magnetic-field', lf).untouched).toBe(true);
  });
});

describe('R18 verify-r17-new11-offline snapshot & step guard check', () => {
  it('enforces explicit missing-snapshot rejection, zero initial time, enabled controls, and step advance', () => {
    const src = fs.readFileSync(path.resolve('scripts/verify-r17-new11-offline.mjs'), 'utf8');
    expect(src).toContain('const t0 = snap0?.simTime;');
    expect(src).toContain('const finite = Number.isFinite(t0) && Number.isFinite(t1);');
    expect(src).toContain('pOk = playDisabled === false && stepDisabled === false && finite && t0 === 0 && t1 > t0;');
    expect(src).not.toContain('snap0?.simTime ?? 0');
  });
});

describe('R18 C02 & C09 quantitative regressions', () => {
  it('verifies C02 double pendulum determinism, fine-step agreement, perturbation divergence, and 30s drift', () => {
    const p = resolvePluginParams(compChaosNormalCoriolisPlugin.paramSchema, compChaosNormalCoriolisPlugin.presets[0]!.params);
    const run = (params: typeof p, hz: number, seconds: number) => {
      let s = compChaosNormalCoriolisPlugin.engine.createInitialState(params);
      for (let i = 0; i < hz * seconds; i++) {
        s = compChaosNormalCoriolisPlugin.engine.step(s, params, 1 / hz).nextState;
      }
      return s;
    };
    const a = run(p, 240, 1);
    const repeat = run(p, 240, 1);
    const fine = run(p, 960, 1);
    const twin = run({ ...p, theta1Deg: Number(p.theta1Deg) + 0.1 }, 240, 1);
    const dist = (s: typeof a) => Math.hypot(...s.dpState.map((x, i) => x - a.dpState[i]!));
    expect(dist(repeat)).toBe(0);
    expect(dist(fine)).toBeLessThan(1e-7);
    expect(dist(twin)).toBeGreaterThan(0.01);
    expect(run(p, 240, 30).dpMaxRelDrift).toBeLessThan(1e-8);
  });

  it('verifies C09 r=0.14 equal-mass contact time against independent RK4 reference and 2-3 first-hit halt idempotence', () => {
    // Independent 30720 Hz RK4 reference reported in R18 construction order: 0.6860963958795461
    const refTime = 0.6860963958795461;
    const p = { scenario: 'close-encounter' as const, m1: 1, m2: 1, m3: 1, collisionRadius: 0.14 };
    let s = threeBodyGravityEngine.createInitialState(p);
    let halted = false;
    for (let i = 0; i < 240 * 2; i++) {
      const r = threeBodyGravityEngine.step(s, p, 1 / 240);
      s = r.nextState;
      if (r.halt) {
        halted = true;
        break;
      }
    }
    expect(halted).toBe(true);
    expect(Math.abs(s.t - refTime)).toBeLessThan(1e-6);
    const [u, v] = s.collidedPair!.split('-').map((idx) => s.bodies[Number(idx) - 1]!);
    expect(Math.abs(Math.hypot(u!.x - v!.x, u!.y - v!.y) - 0.14)).toBeLessThan(1e-9);

    // Symmetric 2-3 first contact + post-halt idempotence across 240 Hz & 960 Hz
    const bodies: readonly [BodyState, BodyState, BodyState] = [
      { x: -10, y: 0, vx: 0, vy: 0 },
      { x: 0, y: -0.1, vx: 0, vy: 0.5 },
      { x: 0, y: 0.1, vx: 0, vy: -0.5 },
    ];
    for (const hz of [240, 960]) {
      let state: ThreeBodyState = {
        ...threeBodyGravityEngine.createInitialState(p),
        bodies,
        trails: [
          [{ x: bodies[0].x, y: bodies[0].y }],
          [{ x: bodies[1].x, y: bodies[1].y }],
          [{ x: bodies[2].x, y: bodies[2].y }],
        ],
        comX: -10 / 3,
        comY: 0,
        px: 0,
        py: 0,
      };
      let hitEvent = null;
      for (let i = 0; i < hz; i++) {
        const step = threeBodyGravityEngine.step(state, p, 1 / hz);
        state = step.nextState;
        if (step.halt) {
          hitEvent = step.events[0] ?? null;
          const again = threeBodyGravityEngine.step(state, p, 1 / hz);
          expect(again.advancedTime).toBe(0);
          expect(again.events).toEqual([]);
          break;
        }
      }
      expect(state.collidedPair).toBe('2-3');
      expect(hitEvent).not.toBeNull();
      const b2 = state.bodies[1];
      const b3 = state.bodies[2];
      expect(Math.abs(Math.hypot(b2.x - b3.x, b2.y - b3.y) - 0.14)).toBeLessThan(1e-9);
      const midX = (b2.x + b3.x) / 2;
      const midY = (b2.y + b3.y) / 2;
      expect(Math.abs((hitEvent?.position?.x ?? 99) - midX)).toBeLessThan(1e-9);
      expect(Math.abs((hitEvent?.position?.y ?? 99) - midY)).toBeLessThan(1e-9);
    }
    expect(compThreeBodyGravityPlugin.meta.id).toBe('comp-three-body-gravity');
  });
});
