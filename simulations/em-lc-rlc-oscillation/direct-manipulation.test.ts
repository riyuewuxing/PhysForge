import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { emLcRlcOscillationPlugin, driveOmegaFromWorldX } from './plugin.js';
import { createInitialState, stepLcRlcOscillation, type LcRlcParams } from './engine.js';
import { lcRlcPresets } from './presets.js';

const railMin = -2.6;
const railMax = 2.6;
const frequencyX = (omega:number) => railMin + (railMax-railMin)*(omega-1)/34;
function params(mode:LcRlcParams['mode'], values:Partial<LcRlcParams>={}) {
  return resolvePluginParams<LcRlcParams>(emLcRlcOscillationPlugin.paramSchema, {
    mode,
    inductanceH: .25,
    capacitanceF: .1,
    resistanceR: 2,
    initialChargeC: .5,
    driveVoltAmpUm: 10,
    driveOmega: 6.325,
    ...values
  });
}

describe('E09 direct manipulation contract', () => {
  it('exposes only independent inputs for the selected physical mode', () => {
    const cases = [
      ['lc-undamped', ['mode', 'initialChargeC', 'inductanceH', 'capacitanceF']],
      ['rlc-damped', ['mode', 'resistanceR', 'inductanceH', 'capacitanceF', 'initialChargeC']],
      ['rlc-ac-resonance', ['mode', 'driveOmega', 'resistanceR', 'driveVoltAmpUm', 'inductanceH', 'capacitanceF']]
    ] as const;
    for (const [mode, expected] of cases) {
      const p = params(mode);
      expect(emLcRlcOscillationPlugin.getParamFields?.(p).map(field=>field.key)).toEqual(expected);
    }
  });

  it('anchors the driven frequency input to its actual axis, states rad/s, and requires that layer', () => {
    const p = params('rlc-ac-resonance');
    const initial = createInitialState(p);
    const handle = emLcRlcOscillationPlugin.getControlHandles?.(initial, p)[0];
    expect(handle).toBeDefined();
    expect(handle?.position.x).toBeCloseTo(frequencyX(p.driveOmega), 12);
    expect(handle?.position.y).toBe(-2.18);
    expect(handle?.label).toBe('ω=6.33 rad/s');
    expect(handle?.requiredLayer).toBe('phasorPlot');
  });

  it('maps the frequency rail to 1–35 rad/s, preserving its 0.1 rad/s grid', () => {
    const p = params('rlc-ac-resonance');
    const handle = emLcRlcOscillationPlugin.getControlHandles?.(createInitialState(p), p)[0];
    expect(driveOmegaFromWorldX(-10, p.driveOmega)).toBe(1);
    expect(driveOmegaFromWorldX(10, p.driveOmega)).toBe(35);
    expect(driveOmegaFromWorldX(frequencyX(18.04), p.driveOmega)).toBe(18);
    expect(driveOmegaFromWorldX(frequencyX(18.06), p.driveOmega)).toBe(18.1);
    expect(handle?.onDrag({x:-10,y:-2.18}).driveOmega).toBe(1);
    expect(handle?.onDrag({x:10,y:-2.18}).driveOmega).toBe(35);
  });

  it('preserves the last finite value on invalid pointer samples', () => {
    expect(driveOmegaFromWorldX(Number.NaN, 6.325)).toBe(6.325);
    expect(driveOmegaFromWorldX(Number.POSITIVE_INFINITY, 6.325)).toBe(6.325);
    expect(driveOmegaFromWorldX(Number.NEGATIVE_INFINITY, 6.325)).toBe(6.325);
    expect(driveOmegaFromWorldX(Number.NaN, Number.NaN)).toBe(1);
  });

  it('does not offer a live frequency drag after the oscillator leaves its reset epoch', () => {
    const p = params('rlc-ac-resonance');
    const initial = createInitialState(p);
    const advanced = stepLcRlcOscillation(initial, p, .001).nextState;
    expect(advanced.t).toBeGreaterThan(0);
    expect(emLcRlcOscillationPlugin.getControlHandles?.(advanced, p)).toEqual([]);
  });

  it('does not expose a phasor-plot drag target in free or damped modes', () => {
    for (const mode of ['lc-undamped', 'rlc-damped'] as const) {
      const p = params(mode);
      expect(emLcRlcOscillationPlugin.getControlHandles?.(createInitialState(p), p)).toEqual([]);
    }
  });
  it('makes passive RLC stock capacitances exactly reachable without changing other mode grids', () => {
    const fieldsFor = (mode: LcRlcParams['mode']) => emLcRlcOscillationPlugin.getParamFields?.(params(mode)) ?? [];
    const passiveC = fieldsFor('rlc-damped').find(field => field.key === 'capacitanceF');
    expect(passiveC).toMatchObject({ min: .02, max: .5, step: .01 });
    if (passiveC?.kind !== 'number') throw new Error('Passive capacitance must be an actual numeric field');

    const passiveStocks = lcRlcPresets.filter(preset =>
      ['rlc-damped-decay', 'rlc-critical-decay', 'rlc-overdamped-decay'].includes(preset.id));
    expect(passiveStocks.map(preset => preset.params.capacitanceF)).toEqual([.1, .25, .25]);
    for (const capacitance of passiveStocks.map(preset => preset.params.capacitanceF)) {
      if (typeof capacitance !== 'number') throw new Error('Authored passive stock must state its numeric capacitance');
      const stepsFromMinimum = (capacitance - passiveC.min) / passiveC.step;
      expect(Number.isInteger(stepsFromMinimum)).toBe(true);
    }

    for (const mode of ['lc-undamped', 'rlc-ac-resonance'] as const) {
      const field = fieldsFor(mode).find(candidate => candidate.key === 'capacitanceF');
      if (field?.kind !== 'number') throw new Error('Active capacitance must remain a numeric field');
      expect(field.step).toBe(.02);
      const stockValue = .1;
      const originalGridIndex = (stockValue - field.min) / field.step;
      expect(Number.isInteger(originalGridIndex)).toBe(true);
    }
  });

});
