import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import compRelativityQuantumPlugin from './plugin.js';
import { createInitialState, type RelativityQuantumParams } from './engine.js';
import { relativityBounds, relativityItems } from './geometry.js';
import { relativityQuantumPresets } from './presets.js';

const phone = { width: 390, height: 844, scale: 1, offsetX: 0, offsetY: 0, theme: 'chalkboard' } as never;
const paramsFor = (id: string) => {
  const preset = relativityQuantumPresets.find(p => p.id === id)!;
  return resolvePluginParams<RelativityQuantumParams>(compRelativityQuantumPlugin.paramSchema, preset.params);
};
const labelsFor = (id: string) => {
  const params = paramsFor(id);
  const state = createInitialState(params);
  const labels = relativityItems(state, params, phone).flatMap(item => {
    const d = item.primitive;
    return d.kind === 'text' ? [d] : [];
  });
  return { params, state, labels };
};
const label = (labels: ReturnType<typeof labelsFor>['labels'], text: string) => {
  const found = labels.find(item => item.text.includes(text));
  if (!found) throw new Error('Missing expected label: ' + text);
  return found;
};

describe('Q04 C03 phone canvas glyph spacing', () => {
  it('separates TDSE title, independent axis captions, chart scale labels, and x-axis labels', () => {
    for (const id of ['tdse-sub-barrier-tunneling', 'tdse-double-barrier-resonance']) {
      const { params, state, labels } = labelsFor(id);
      const title = label(labels, '一维含时薛定谔演化');
      const units = label(labels, '512 节点');
      const density = label(labels, '概率密度');
      const amplitude = label(labels, '波函数：Re ψ');
      const xAxis = label(labels, 'x（约化长度）');
      const firstTick = labels.find(item => item.text === '-50')!;
      expect(title.y - units.y).toBeGreaterThanOrEqual(.7);
      expect(units.y - density.y).toBeGreaterThanOrEqual(.6);
      expect(density.y).toBeGreaterThan(2.55);
      expect(amplitude.x).toBeGreaterThan(0);
      expect(xAxis.y).toBeLessThan(firstTick.y - .5);
      const potential = label(labels, 'V(x) 独立轴');
      const topPotentialTick = label(labels, '+5');
      expect(potential.x - topPotentialTick.x).toBeGreaterThan(7);
      expect(potential.y).toBeGreaterThan(topPotentialTick.y);
      expect(potential.y).toBeLessThan(-.2);
      const bounds = relativityBounds(params, phone);
      expect(bounds.maxY).toBeGreaterThan(title.y);
      expect(bounds.minY).toBeLessThan(label(labels, '边缘占据历史峰值').y - .1);
      expect(state.mode).toBe('tdse-tunneling');
    }
  });

  it('separates Minkowski axis labels, event readouts, proper-time notes, and endpoint labels', () => {
    const { params, state, labels } = labelsFor('minkowski-lorentz-twins');
    const title = label(labels, '闵可夫斯基图');
    const subtitle = label(labels, '理想折返');
    const ct = labels.find(item => item.text === 'ct' && item.y > 1)!;
    const ctPrime = label(labels, 'ct′');
    const event = label(labels, 'E=(');
    const invariant = label(labels, '跨系误差');
    const note = label(labels, '光锥斜率');
    const properMode = label(labels, '留守（实线） 远行（虚线）');
    const boostFactors = label(labels, 'β=');
    const properTime = label(labels, '留守 cτ=');
    const timelineNote = label(labels, '瞬时反向');
    const endpoint = label(labels, 'O(0,0)');
    const comparison = label(labels, '每段惯性运动长度/时间单位相同');
    const sameEndpoints = label(labels, '两条世界线比较的是相同出发/重逢事件');
    expect(title.y - subtitle.y).toBeGreaterThanOrEqual(.8);
    expect(subtitle.y - ct.y).toBeGreaterThanOrEqual(.8);
    expect(Math.abs(ctPrime.x - ct.x)).toBeGreaterThan(1.4);
    expect(event.y - invariant.y).toBeGreaterThanOrEqual(.7);
    expect(invariant.y - note.y).toBeGreaterThanOrEqual(.7);
    expect(properMode.y - boostFactors.y).toBeGreaterThanOrEqual(.7);
    expect(boostFactors.y - properTime.y).toBeGreaterThanOrEqual(.7);
    expect(Math.abs(timelineNote.y - endpoint.y)).toBeGreaterThanOrEqual(.7);
    expect(endpoint.y - comparison.y).toBeGreaterThanOrEqual(.7);
    expect(labels.filter(item => item.text === 'ct' && item.y < 0)).toHaveLength(1);
    expect(state.mode).toBe('minkowski-relativity');
    expect(comparison.y - sameEndpoints.y).toBeGreaterThanOrEqual(.7);
    expect(relativityBounds(params, phone).minY).toBeLessThan(sameEndpoints.y - .1);
  });
});
