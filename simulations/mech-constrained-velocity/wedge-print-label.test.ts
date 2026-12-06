import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { renderDiagramToSvg, resolvePluginDiagramIR } from '../../packages/export-studio/src/index.js';
import type { DiagramPrimitive, ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { createInitialState, type ConstrainedVelocityParams } from './engine.js';
import { constrainedGeometry, mechConstrainedVelocityPlugin } from './plugin.js';
import { constrainedVelocityPresets } from './presets.js';

const plugin = mechConstrainedVelocityPlugin as unknown as SimulationPlugin<ParamRecord, unknown>;
const preset = (id: string): ConstrainedVelocityParams =>
  constrainedVelocityPresets.find((candidate) => candidate.id === id)!.params as ConstrainedVelocityParams;
const unit = (degrees: number) => ({ x: Math.sin(degrees * Math.PI / 180), y: Math.cos(degrees * Math.PI / 180) });

describe('M03 wedge-only print caption clearance', () => {
  it.each([20, 37, 75])('preserves physical primitives and offsets only the upper tangential caption at %s°', (angle) => {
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

  it.each([15, 19])('separates only the crowded lower normal caption at the shallow %s° probe', (angle) => {
    const params = { ...preset('wedge-vertical-rod'), initialAngleDeg: angle };
    const state = createInitialState(params);
    const shared = constrainedGeometry(state, params);
    const expected = [...shared.structure, ...shared.vectors].map((item) => item.primitive);
    const print = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);
    expect(print.viewBox).toEqual(shared.bounds);
    expect(print.primitives).toHaveLength(expected.length + 2);

    const upper = expected.findIndex((p) => p.kind === 'arrow' && p.label === 'vₜ');
    const lower = expected.findIndex((p, index) => index > upper && p.kind === 'arrow' && p.label === 'vₙ');
    expect(lower).toBeGreaterThan(upper);
    const tangent = expected[upper] as Extract<DiagramPrimitive, { kind: 'arrow' }>;
    const normal = expected[lower] as Extract<DiagramPrimitive, { kind: 'arrow' }>;
    const { label: upperLabel, ...upperArrow } = tangent;
    const { label: lowerLabel, ...lowerArrow } = normal;
    const repaired = [...print.primitives];
    expect(repaired[upper]).toEqual(upperArrow);
    expect(repaired[upper + 1]).toMatchObject({ kind: 'mathLabel', text: upperLabel });

    // One upper decoration is inserted earlier in the primitive list.
    expect(repaired[lower + 1]).toEqual(lowerArrow);
    const label = repaired[lower + 2] as Extract<DiagramPrimitive, { kind: 'mathLabel' }>;
    expect(label).toMatchObject({ kind: 'mathLabel', text: lowerLabel, align: 'middle', fontSize: 13 });
    const dx = label.x - (normal.x1 + normal.x2) / 2;
    const dy = label.y - (normal.y1 + normal.y2) / 2;
    const n = unit(angle);
    expect(Math.abs(dx * n.x + dy * n.y)).toBeLessThan(1e-12);
    expect(dx * n.y - dy * n.x).toBeGreaterThan(0.1);
    expect(label.x).toBeLessThan(print.viewBox.maxX);
    expect(label.y).toBeGreaterThan(print.viewBox.minY);

    repaired.splice(lower + 1, 2, normal);
    repaired.splice(upper, 2, tangent);
    expect(repaired).toEqual(expected);
  });

  it.each([
    { angle: 37, expectedSha256: 'c443264119bdc7932f6c12c1241612dcc02672dfe2f4b0ae49172664d6900654' },
    { angle: 75, expectedSha256: '3ba3e9752d2100346c954ae4b7685c03e1024dc4ca09e1aa6549c2bbb1685b89' }
  ])('keeps the previously downloaded $angle° SVG byte-exact by pure rendering', ({ angle, expectedSha256 }) => {
    const params = { ...preset('wedge-vertical-rod'), initialAngleDeg: angle };
    const state = createInitialState(params);
    const ir = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);
    const rendered = renderDiagramToSvg(ir, { monochrome: true });
    expect(createHash('sha256').update(rendered).digest('hex')).toBe(expectedSha256);
  });

  it.each(['boat-dock-winch', 'ladder-sliding-wall'])('does not transform the print primitives for %s', (id) => {
    const params = preset(id), state = createInitialState(params);
    const shared = constrainedGeometry(state, params);
    const print = resolvePluginDiagramIR(plugin, state, params as unknown as ParamRecord);
    expect(print.viewBox).toEqual(shared.bounds);
    expect(print.primitives).toEqual([...shared.structure, ...shared.vectors].map((item) => item.primitive));
  });
});
