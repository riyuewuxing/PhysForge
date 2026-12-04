import { expect, it } from 'vitest';
import { resolvePluginDiagramIR } from '../../packages/export-studio/src/index.js';
import type { ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { createInitialState, stepConstrainedVelocity, type ConstrainedVelocityParams } from './engine.js';
import { mechConstrainedVelocityPlugin } from './plugin.js';
import { constrainedVelocityPresets } from './presets.js';

it('exports the actual ladder rod and both endpoint vectors after one second without an invented force', () => {
  const preset = constrainedVelocityPresets.find((candidate) => candidate.id === 'ladder-sliding-wall')!;
  const params = preset.params as ConstrainedVelocityParams;
  const state = stepConstrainedVelocity(createInitialState(params), params, 1).nextState;
  expect(state.t).toBe(1);
  const plugin = mechConstrainedVelocityPlugin as unknown as SimulationPlugin<ParamRecord, unknown>;
  const ir = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);

  // Independent endpoint geometry, not a comparison with another copy of the renderer.
  const y = 3 * Math.sin(55 * Math.PI / 180) - 1;
  const x = Math.sqrt(9 - y * y);
  const lines = ir.primitives.filter((primitive) => primitive.kind === 'line').filter((line) => !line.dashed);
  const rod = lines.find((line) => line.x1 === 0 && line.y1 > 0 && line.x2 > 0 && line.y2 === 0)!;
  expect(rod.y1).toBeCloseTo(y, 12);
  expect(rod.x2).toBeCloseTo(x, 12);
  expect(Math.hypot(rod.x2, rod.y1)).toBeCloseTo(3, 12);
  expect(lines.some((line) => line.x1 === 0 && line.x2 === 0 && line.y1 === 0 && line.y2 > y)).toBe(true);
  expect(lines.some((line) => line.y1 === 0 && line.y2 === 0 && line.x1 < 0 && line.x2 > x)).toBe(true);

  const arrows = ir.primitives.filter((primitive) => primitive.kind === 'arrow');
  const a = arrows.find((primitive) => primitive.label === 'vA')!;
  const b = arrows.find((primitive) => primitive.label === 'vB')!;
  expect([a.x1, a.y1, b.x1, b.y1]).toEqual([rod.x1, rod.y1, rod.x2, rod.y2]);
  expect(a.x2).toBe(a.x1);
  expect(a.y2).toBeLessThan(a.y1);
  expect(b.y2).toBe(b.y1);
  expect(b.x2).toBeGreaterThan(b.x1);
  expect((b.x2 - b.x1) / (a.y1 - a.y2)).toBeCloseTo(y / x, 12);
  expect(arrows.filter((primitive) => primitive.label === 'v∥')).toHaveLength(2);
  expect(arrows.filter((primitive) => primitive.label === 'v⊥')).toHaveLength(2);
  expect(ir.primitives.filter((primitive) => primitive.kind === 'text').map((primitive) => primitive.text))
    .toEqual(expect.arrayContaining(['A', 'B', 'L=3.00 m', '上端沿杆投影', '下端沿杆投影', '速度空间 · 同帧统一比例']));
  expect(mechConstrainedVelocityPlugin.getForceVectors!(state, params)).toEqual([]);
});
