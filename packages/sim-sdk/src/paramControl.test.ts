import { describe, expect, it } from 'vitest';
import { resolveParamControl } from './paramControl.js';

describe('resolveParamControl', () => {
  const vLaunchField = {
    key: 'vLaunch',
    kind: 'number' as const,
    label: '初始切向速率 v₀',
    unit: 'm/s',
    min: 0,
    max: 12,
    step: 0.01,
    defaultValue: 0.01,
  };

  it('marks exact sqrt(5gR) critical speed with = sign and 6 decimals', () => {
    const v5 = Math.sqrt(5 * 9.8 * 1.6);
    const res = resolveParamControl(vLaunchField, { trackMode: 'inner-loop', radius: 1.6 }, v5);
    expect(res.label).toContain('=');
    expect(res.formattedValue).toBe(`${v5.toFixed(6)} m/s`);
    expect(res.criticalStatus?.kind).toBe('exact');
    expect(res.exactActions).toBeUndefined();
  });

  it('distinguishes rounded 8.85 from exact sqrt(5gR), drops = sign, and exposes exact recovery action', () => {
    const v5 = Math.sqrt(5 * 9.8 * 1.6);
    const res = resolveParamControl(vLaunchField, { trackMode: 'inner-loop', radius: 1.6 }, 8.85);
    expect(res.label).not.toContain('=');
    expect(res.formattedValue).toBe('8.850000 m/s');
    expect(res.criticalStatus?.kind).toBe('near-below');
    expect(res.criticalStatus?.badge).toContain('脱轨');
    expect(res.exactActions?.[0]?.value).toBeCloseTo(v5, 12);
  });

  it('distinguishes sqrt(2gR) exact vs perturbed values', () => {
    const v2 = Math.sqrt(2 * 9.8 * 1.6);
    const exact = resolveParamControl(vLaunchField, { trackMode: 'inner-loop', radius: 1.6 }, v2);
    expect(exact.criticalStatus?.kind).toBe('exact');
    expect(exact.label).toContain('√(2gR)');

    const off = resolveParamControl(vLaunchField, { trackMode: 'inner-loop', radius: 1.6 }, 5.61);
    expect(off.label).not.toContain('=');
    expect(off.criticalStatus?.kind).toBe('near-above');
    expect(off.exactActions?.[0]?.value).toBeCloseTo(v2, 12);
  });

  it('marks solar escape velocity sqrt(2) exact vs deviated', () => {
    const field = {
      key: 'v0Ratio',
      kind: 'number' as const,
      label: '初速度比 v₀/v_环',
      min: 0.7,
      max: 1.45,
      step: 0.01,
      defaultValue: 1,
    };
    const exact = resolveParamControl(field, { scaleRegime: 'solar-au' }, Math.SQRT2);
    expect(exact.criticalStatus?.kind).toBe('exact');
    const below = resolveParamControl(field, { scaleRegime: 'solar-au' }, 1.41);
    expect(below.criticalStatus?.kind).toBe('near-below');
    expect(below.exactActions?.[0]?.value).toBeCloseTo(Math.SQRT2, 12);
  });

  it('preserves ordinary exact step formatting without step="any"', () => {
    const field = {
      key: 'accelA',
      kind: 'number' as const,
      label: '电梯加速度 a',
      unit: 'm/s²',
      min: -9.8,
      max: 8,
      step: 0.1,
      defaultValue: 2.5,
    };
    const res = resolveParamControl(field, {}, 2.5);
    expect(res.step).toBe(0.1);
    expect(res.formattedValue).toBe('2.5 m/s²');
  });
});
