import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import compChaosNormalCoriolisPlugin from './plugin.js';
import { createInitialState, type ChaosNormalCoriolisParams } from './engine.js';
import { chaosNormalCoriolisPresets } from './presets.js';
import { advancedBounds, advancedItems } from './geometry.js';

describe('Q04 C02 compact formula layout', () => {
  it('keeps every assigned preset and preserves the double-pendulum energy terms in compact lines', () => {
    expect(chaosNormalCoriolisPresets.map(p => p.id)).toEqual([
      'chaos-double-pendulum',
      'coupled-normal-modes-beat',
      'coriolis-rotating-disk'
    ]);
    const preset = chaosNormalCoriolisPresets.find(p => p.id === 'chaos-double-pendulum')!;
    const params = resolvePluginParams<ChaosNormalCoriolisParams>(compChaosNormalCoriolisPlugin.paramSchema, preset.params);
    const state = createInitialState(params);
    const rows = compChaosNormalCoriolisPlugin.formatFormulas!(state, params);
    const kinetic = rows.find(row => row.id === 'dp-kinetic')!;
    const potential = rows.find(row => row.id === 'dp-potential')!;

    expect(kinetic.label).toBe('动能与耦合项');
    expect(kinetic.latex).toContain('\\omega_i&=\\dot\\theta_i');
    expect(kinetic.latex).toContain('M_1&=m_1+m_2');
    expect(kinetic.latex).toContain('\\delta&=\\theta_1-\\theta_2');
    expect(kinetic.latex).toContain('c_{12}&=\\cos\\delta');
    expect(kinetic.latex).toContain('i&=1,2');
    expect(kinetic.latex).toContain('u_i&=L_i\\omega_i');
    expect(kinetic.latex).toContain('\\tfrac12M_1u_1^2');
    expect(kinetic.latex).toContain('\\tfrac12m_2u_2^2');
    expect(kinetic.latex).toContain('m_2u_1u_2c_{12}');

    expect(potential.label).toBe('重力势能（固定支点为零）');
    expect(potential.latex).toContain('-m_1gL_1\\cos\\theta_1');
    expect(potential.latex).toContain('-m_2gL_1\\cos\\theta_1');
    expect(potential.latex).toContain('-m_2gL_2\\cos\\theta_2');
  });
});

describe('Q04 compact visual glyph spacing', () => {
  const paramsFor = (id: string) => {
    const preset = chaosNormalCoriolisPresets.find(p => p.id === id)!;
    return resolvePluginParams<ChaosNormalCoriolisParams>(compChaosNormalCoriolisPlugin.paramSchema, preset.params);
  };
  const textItems = (params: ChaosNormalCoriolisParams) => {
    const state = createInitialState(params);
    return advancedItems(state, params).flatMap(item => {
      const d = item.primitive;
      return d.kind === 'text' ? [d] : [];
    });
  };
  const textContaining = (items: ReturnType<typeof textItems>, token: string) => {
    const found = items.find(item => item.text.includes(token));
    if (!found) throw new Error('Missing expected label: ' + token);
    return found;
  };

  it('puts the double-pendulum heading and Poincare headings on their own visual lanes', () => {
    const params = paramsFor('chaos-double-pendulum');
    const items = textItems(params);
    const title = textContaining(items, '双摆 · 绝对角');
    const legend = textContaining(items, '主摆实线');
    const poincare = textContaining(items, '庞加莱截面');
    const axis = textContaining(items, 'θ₂ / rad');
    const count = textContaining(items, '截面点');
    const lengths = textContaining(items, 'L₁=');
    const diagnostics = textContaining(items, '主值角距');
    expect(title.x).toBe(0);
    const state = createInitialState(params), lane = advancedBounds(state, params);
    const phoneText = advancedItems(state, params, {width: 390}).flatMap(({primitive: p})=>p.kind==='text'?[p]:[]);
    for(const caption of ['双摆 · 绝对角', '主值角距']){
      expect(textContaining(phoneText, caption).x).toBe((lane.minX+lane.maxX)/2);
    }
    expect(title.y - legend.y).toBeGreaterThanOrEqual(.7);
    expect(poincare.x).toBeGreaterThan(2);
    expect(poincare.y).toBeGreaterThan(items.find(item => item.text.includes('ω₂ / rad·s⁻¹'))!.y + .5);
    expect(axis.y - count.y).toBeGreaterThanOrEqual(.6);
    expect(lengths.y - diagnostics.y).toBeGreaterThanOrEqual(.6);
    expect(advancedBounds(createInitialState(params), params).maxY).toBeGreaterThan(title.y);
  });

  it('separates normal-mode energy and frequency readouts by more than one text line', () => {
    const params = paramsFor('coupled-normal-modes-beat');
    const items = textItems(params);
    const energy = textContaining(items, 'K=');
    const modal = textContaining(items, 'E同相=');
    const frequencies = textContaining(items, 'ω₁=');
    expect(energy.y - modal.y).toBeGreaterThanOrEqual(.7);
    expect(modal.y - frequencies.y).toBeGreaterThanOrEqual(.7);
    expect(advancedBounds(createInitialState(params), params).minY).toBeLessThan(frequencies.y - .1);
  });

  it('keeps the Coriolis summary below both live radius labels and within model bounds', () => {
    const params = paramsFor('coriolis-rotating-disk');
    const items = textItems(params);
    const radii = items.filter(item => item.text.startsWith('r='));
    const summary = textContaining(items, '同一长度比例');
    expect(radii).toHaveLength(2);
    expect(Math.min(...radii.map(item => item.y)) - summary.y).toBeGreaterThan(.6);
    expect(advancedBounds(createInitialState(params), params).minY).toBeLessThan(summary.y - .1);
  });
});
