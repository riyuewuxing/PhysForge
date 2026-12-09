import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { shmResonancePresets } from './presets.js';
import { checkInvariants, computeObservables, createInitialState, stepShmResonance, type ShmResonanceParams } from './engine.js';
import { mechShmResonancePlugin } from './plugin.js';

const stock = shmResonancePresets.find(p => p.id === 'small-angle-pendulum-reference')!;
const params = resolvePluginParams(mechShmResonancePlugin.paramSchema, stock.params);

describe('M11 direct pendulum setup', () => {
  it('maps the real bob/rod point to quantized length and angle, with physical energy agreeing', () => {
    const initial = createInitialState(params);
    const handle = mechShmResonancePlugin.getControlHandles!(initial, params)[0]!;
    expect(handle.id).toBe('initial-bob-pose');
    expect(handle.requiredLayer).toBe('pendulum');
    expect(handle.hitSegment).toEqual({ from: { x: 0, y: 0 }, to: handle.position });
    expect(handle.position.x).toBeCloseTo(Math.sin(2 * Math.PI / 180), 12);
    expect(handle.position.y).toBeCloseTo(-Math.cos(2 * Math.PI / 180), 12);

    const target = { x: 1.5 * Math.sin(Math.PI / 6), y: -1.5 * Math.cos(Math.PI / 6) };
    const delta = handle.onDrag(target);
    expect(delta).toEqual({ initialAngleDeg: 30, lengthL: 1.5 });
    const changed: ShmResonanceParams = {
      ...params,
      initialAngleDeg: Number(delta.initialAngleDeg),
      lengthL: Number(delta.lengthL)
    };
    const reset = createInitialState(changed);
    expect(reset.theta).toBeCloseTo(Math.PI / 6, 12);
    const observables = computeObservables(reset, changed);
    expect(observables.potentialEnergy).toBeCloseTo(1.5 * 9.8 * (1 - Math.cos(Math.PI / 6)), 12);
    expect(checkInvariants(reset, reset, changed).every(report => report.passed)).toBe(true);
  });

  it('guards the single-sided 0–90° domain, schema step/bounds, singular and non-finite pointers', () => {
    const handle = mechShmResonancePlugin.getControlHandles!(createInitialState(params), params)[0]!;
    expect(handle.onDrag({ x: 4, y: 0 })).toEqual({ initialAngleDeg: 90, lengthL: 3 });
    expect(handle.onDrag({ x: -1, y: -1 })).toEqual({ initialAngleDeg: 0, lengthL: 1.4 });
    expect(handle.onDrag({ x: 0, y: 0 })).toEqual({ initialAngleDeg: params.initialAngleDeg, lengthL: 0.4 });
    expect(handle.onDrag({ x: Number.NaN, y: 0 })).toEqual({
      initialAngleDeg: params.initialAngleDeg, lengthL: params.lengthL
    });
    expect(handle.onDrag({ x: 0, y: Number.POSITIVE_INFINITY })).toEqual({
      initialAngleDeg: params.initialAngleDeg, lengthL: params.lengthL
    });
  });

  it('exposes only mode-relevant scalar physics at the apparatus and hides all initial controls during motion', () => {
    const compare = mechShmResonancePlugin.getDirectScalarGroups!(params)[0]!;
    expect(compare.id).toBe('pendulum-dynamic-inputs');
    expect(compare.keys).toEqual(['gravityG','massM']);
    expect(compare.requiredLayer).toBe('pendulum');
    expect(compare.position).toEqual({ x: params.lengthL + .55, y: .3 * params.lengthL });
    expect(compare.keys).not.toContain('lengthL');
    expect(compare.keys).not.toContain('initialAngleDeg');

    const damped: ShmResonanceParams = { ...params, mode: 'damped-free', dampingGamma: .4 };
    expect(mechShmResonancePlugin.getDirectScalarGroups!(damped)[0]!.keys)
      .toEqual(['gravityG','massM','dampingGamma']);
    const forced: ShmResonanceParams = { ...params, mode: 'forced-resonance', dampingGamma: .45, driveAccelAmp: .8, driveOmega: 3.065 };
    expect(mechShmResonancePlugin.getDirectScalarGroups!(forced)[0]!.keys)
      .toEqual(['gravityG','massM','dampingGamma','driveAccelAmp','driveOmega']);
    expect(mechShmResonancePlugin.getDirectScalarGroups!(forced)[0]!.position.x).toBeGreaterThan(forced.lengthL);

    const moving = stepShmResonance(createInitialState(params), params, .004).nextState;
    expect(moving.t).toBeGreaterThan(0);
    expect(mechShmResonancePlugin.getControlHandles!(moving, params)).toEqual([]);
  });
});
