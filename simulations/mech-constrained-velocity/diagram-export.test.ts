import { describe, expect, it } from 'vitest';
import { renderDiagramToSvg, resolvePluginDiagramIR } from '../../packages/export-studio/src/index.js';
import type { DiagramPrimitive, ParamRecord, SimulationPlugin } from '@physforge/sim-sdk';
import { createInitialState, type ConstrainedVelocityParams } from './engine.js';
import { mechConstrainedVelocityPlugin } from './plugin.js';
import { constrainedVelocityPresets } from './presets.js';

describe('M03 boat classroom print DiagramIR', () => {
  it('uses the real boat preset, shared scene/vector source, and the user-facing resolver', () => {
    const preset = constrainedVelocityPresets.find((item) => item.id === 'boat-dock-winch');
    expect(preset).toBeDefined();
    const params = preset!.params as ConstrainedVelocityParams;
    const state = createInitialState(params);
    const appPlugin = mechConstrainedVelocityPlugin as unknown as SimulationPlugin<ParamRecord, unknown>;

    // This is the same resolver called by ExportStudioDrawer, not a synthetic DiagramIR fixture.
    const ir = resolvePluginDiagramIR(appPlugin, state, params as unknown as ParamRecord);
    expect(ir.title).toBe('关联速度 · 真实几何与速度分解');
    expect(ir.width).toBe(900);
    expect(ir.height).toBe(560);

    const labels = ir.primitives
      .filter((primitive): primitive is Extract<DiagramPrimitive, { kind: 'text' | 'mathLabel' }> =>
        primitive.kind === 'text' || primitive.kind === 'mathLabel')
      .map((primitive) => primitive.text);
    const arrowLabels = ir.primitives
      .filter((primitive): primitive is Extract<DiagramPrimitive, { kind: 'arrow' }> => primitive.kind === 'arrow')
      .map((primitive) => primitive.label);

    expect(ir.viewBox).toEqual(mechConstrainedVelocityPlugin.exportDiagramIR!(state, params).viewBox);
    expect(ir.viewBox.minX).toBeLessThan(ir.viewBox.maxX);
    expect(ir.viewBox.minY).toBeLessThan(ir.viewBox.maxY);
    expect(ir.primitives.some((primitive) => primitive.kind === 'polyline' && primitive.closed)).toBe(true);
    expect(ir.primitives.some((primitive) => primitive.kind === 'circle' && primitive.fill === false)).toBe(true);
    expect(labels).toContain('固定滑轮');
    expect(labels).toContain('速度空间 · 同帧统一比例');
    expect(labels.some((label) => label.startsWith('l=') && label.endsWith(' m'))).toBe(true);
    expect(arrowLabels).toContain('v船');
    expect(arrowLabels).toContain('v∥');
    expect(arrowLabels).toContain('v⊥');
    expect(labels.some((label) => /张力|合力/.test(label))).toBe(false);

    const svg = renderDiagramToSvg(ir, { monochrome: true });
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('固定滑轮');
    expect(svg).toContain('速度空间 · 同帧统一比例');
    expect(svg).toContain('v船');
    expect(svg).toContain('v∥');
    expect(svg).toContain('v⊥');
    expect(svg).not.toContain('cdn.jsdelivr');
    expect(svg).not.toContain('unpkg.com');
  });
});
