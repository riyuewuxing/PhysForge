import { describe, expect, it } from 'vitest';
import { resolvePluginDiagramIR } from '../../packages/export-studio/src/index.js';
import type { DiagramPrimitive, ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { createInitialState, type ConstrainedVelocityParams } from './engine.js';
import { constrainedGeometry, mechConstrainedVelocityPlugin } from './plugin.js';
import { constrainedVelocityPresets } from './presets.js';

const plugin = mechConstrainedVelocityPlugin as unknown as SimulationPlugin<ParamRecord, unknown>;
const preset = (id: string): ConstrainedVelocityParams =>
  constrainedVelocityPresets.find((candidate) => candidate.id === id)!.params as ConstrainedVelocityParams;
const unit = (degrees: number) => ({ x: Math.sin(degrees * Math.PI / 180), y: Math.cos(degrees * Math.PI / 180) });

describe('M03 wedge-only print caption clearance', () => {
  it.each([15, 37, 75])('preserves physical primitives and offsets only the upper tangential caption at %s°', (angle) => {
    const params = { ...preset('wedge-vertical-rod'), initialAngleDeg: angle };
    const state = createInitialState(params);
    const shared = constrainedGeometry(state, params);
    const original = [...shared.structure, ...shared.vectors].map((item) => item.primitive);
    const print = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);
    expect(print.viewBox).toEqual(shared.bounds);
    expect(print.primitives).toHaveLength(original.length + 1);

    const top = original.findIndex((p) => p.kind === 'arrow' && p.label === 'vₜ');
    const tangent = original[top] as Extract<DiagramPrimitive, { kind: 'arrow' }>;
    expect(tangent.label).toBe('vₜ');
    const { label, ...sameArrow } = tangent;
    expect(print.primitives.slice(0, top)).toEqual(original.slice(0, top));
    expect(print.primitives[top]).toEqual(sameArrow);
    expect(print.primitives.slice(top + 2)).toEqual(original.slice(top + 1));

    const moved = print.primitives[top + 1] as Extract<DiagramPrimitive, { kind: 'mathLabel' }>;
    expect(moved).toMatchObject({ kind: 'mathLabel', text: label, align: 'middle', fontSize: 13 });
    const dx = moved.x - (tangent.x1 + tangent.x2) / 2;
    const dy = moved.y - (tangent.y1 + tangent.y2) / 2;
    const n = unit(angle);
    expect(Math.abs(dx * n.y - dy * n.x)).toBeLessThan(1e-12);
    expect(dx * n.x + dy * n.y).toBeGreaterThan(0.1);
    expect(moved.x).toBeLessThan(print.viewBox.maxX);
    expect(moved.y).toBeLessThan(print.viewBox.maxY);
  });

  it.each(['boat-dock-winch', 'ladder-sliding-wall'])('does not transform the print primitives for %s', (id) => {
    const params = preset(id), state = createInitialState(params);
    const shared = constrainedGeometry(state, params);
    const print = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);
    expect(print.viewBox).toEqual(shared.bounds);
    expect(print.primitives).toEqual([...shared.structure, ...shared.vectors].map((item) => item.primitive));
  });
});
