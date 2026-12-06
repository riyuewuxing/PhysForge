import { expect, it } from 'vitest';
import { resolvePluginDiagramIR } from '../../packages/export-studio/src/index.js';
import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { createInitialState, stepConstrainedVelocity, type ConstrainedVelocityParams } from './engine.js';
import { mechConstrainedVelocityPlugin } from './plugin.js';
import { constrainedVelocityPresets } from './presets.js';

it('exports the translated wedge, fixed-axis upright rod, and two true normal projections', () => {
  const preset = constrainedVelocityPresets.find((candidate) => candidate.id === 'wedge-vertical-rod')!;
  const params = preset.params as ConstrainedVelocityParams;
  const state = stepConstrainedVelocity(createInitialState(params), params, 0.4).nextState;
  expect(state.t).toBe(0.4);
  const plugin = mechConstrainedVelocityPlugin as unknown as SimulationPlugin<ParamRecord, unknown>;
  const ir = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);

  // D=2 m, wedge travels X=2t along the floor; the rod's fixed x is 3D/4.
  const tan = Math.tan(37 * Math.PI / 180);
  const X = 0.8, xB = 1.5, yB = (2 - xB + X) * tan;
  const triangle = ir.primitives.find((p) => p.kind === 'polyline' && p.closed);
  expect(triangle?.kind).toBe('polyline');
  if (triangle?.kind !== 'polyline') throw Error('missing true triangular ramp');
  const [base, apex, tip] = triangle.points;
  expect(base).toEqual({ x: X, y: 0 });
  expect(apex?.x).toBe(X);
  expect(apex?.y).toBeCloseTo(2 * tan, 12);
  expect(tip).toEqual({ x: X + 2, y: 0 });

  const vertical = ir.primitives.filter((p) => p.kind === 'line').find((p) =>
    p.x1 === xB && p.x2 === xB && !p.dashed && p.y2 > p.y1);
  expect(vertical?.y1).toBeCloseTo(yB, 12);
  const arrows = ir.primitives.filter((p) => p.kind === 'arrow');
  const a = arrows.find((p) => p.label === 'vA')!;
  const b = arrows.find((p) => p.label === 'vB')!;
  expect([a.x1, a.y1, b.x1]).toEqual([X, 0, xB]);
  expect(b.y1).toBeCloseTo(yB, 12);
  expect(a.y2).toBe(0);
  expect(b.x2).toBe(xB);
  expect(a.x2).toBeGreaterThan(a.x1);
  expect(b.y2).toBeGreaterThan(b.y1);
  expect((b.y2 - b.y1) / (a.x2 - a.x1)).toBeCloseTo(tan, 12);
  expect(arrows.filter((p) => p.label === 'vₙ')).toHaveLength(2);
  expect(arrows.filter((p) => p.label === 'vₜ')).toHaveLength(1);
  expect(ir.primitives.filter((p) => p.kind === 'mathLabel' && p.text === 'vₜ')).toHaveLength(1);
  expect(arrows.some((p) => p.label === 'v∥' || p.label === 'v⊥')).toBe(false);
  expect(ir.primitives.filter((p) => p.kind === 'text').map((p) => p.text)).toEqual(expect.arrayContaining([
    '斜面 A', '竖杆 B', '斜面材料点法向投影', '竖杆接触点法向投影', '速度空间 · 同帧统一比例'
  ]));
  expect(mechConstrainedVelocityPlugin.getForceVectors!(state, params)).toEqual([]);
});
