import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { modernNuclearRecoilDecayPlugin } from './plugin.js';
import { nuclearRecoilPresets } from './presets.js';
import { createInitialState } from './engine.js';
import { halfLifeGraphOffset } from './portraitLayout.js';

function paramsAt(index: number) {
  return resolvePluginParams(modernNuclearRecoilDecayPlugin.paramSchema, nuclearRecoilPresets[index]!.params);
}

describe('N03 benign direct scalar groups', () => {
  it('anchors decay initial-condition values to the visible decay vertex', () => {
    const params = paramsAt(0);
    const group = modernNuclearRecoilDecayPlugin.getDirectScalarGroups!(params)[0]!;
    const state = createInitialState(params);
    const ir = modernNuclearRecoilDecayPlugin.exportDiagramIR!(state, params);
    const vertex = ir.primitives.find(item => item.kind === 'circle' && item.cx === 0 && item.cy === 0);

    expect(group).toEqual({
      id: 'n03-decay-initial-condition',
      label: '衰变初始条件',
      keys: ['decayKind', 'parentZ', 'parentMassU', 'massDefectU'],
      position: { x: 0, y: 0 },
      requiredLayer: 'main'
    });
    expect(vertex).toMatchObject({ kind: 'circle', cx: group.position.x, cy: group.position.y });
    expect(modernNuclearRecoilDecayPlugin.layers.some(layer => layer.id === group.requiredLayer && layer.defaultVisible)).toBe(true);
    expect(group.keys.every(key => modernNuclearRecoilDecayPlugin.getParamFields!(params).some(field => field.key === key))).toBe(true);
  });

  it('anchors initial sample-count values to the actual t=0 sample and expected curve endpoint', () => {
    const params = paramsAt(2);
    const group = modernNuclearRecoilDecayPlugin.getDirectScalarGroups!(params)[0]!;
    const state = createInitialState(params);
    const ir = modernNuclearRecoilDecayPlugin.exportDiagramIR!(state, params);
    const curves = ir.primitives.filter(item => item.kind === 'polyline');
    const initialPoint = { x: 0.15, y: 0.9 };

    expect(group).toEqual({
      id: 'n03-half-life-initial-sample',
      label: 't=0 初始样本',
      keys: ['nucleiCountN0'],
      position: initialPoint,
      requiredLayer: 'main'
    });
    expect(curves.filter(curve => curve.points[0]?.x === initialPoint.x && curve.points[0]?.y === initialPoint.y).length).toBeGreaterThanOrEqual(2);
    expect(modernNuclearRecoilDecayPlugin.layers.some(layer => layer.id === group.requiredLayer && layer.defaultVisible)).toBe(true);
    expect(group.keys.every(key => modernNuclearRecoilDecayPlugin.getParamFields!(params).some(field => field.key === key))).toBe(true);
  });

  it('tracks the portrait graph translation in the host world frame', () => {
    const params = paramsAt(2);
    const viewport = { width: 390, height: 844 } as unknown as Viewport;
    const shift = halfLifeGraphOffset(viewport);
    const group = modernNuclearRecoilDecayPlugin.getDirectScalarGroups!(params, viewport)[0]!;
    expect(group.position).toEqual({ x: 0.15 + shift.x, y: 0.9 + shift.y });
    // Canvas graph rendering applies this same shift before mapping to pixels.
    expect(Math.abs(group.position.x - shift.x - 0.15)).toBeLessThanOrEqual(Number.EPSILON);
    expect(Math.abs(group.position.y - shift.y - 0.9)).toBeLessThanOrEqual(Number.EPSILON);
  });

  it('keeps existing live field and half-life handles as the sole direct geometry controls', () => {
    for (const index of [0, 2]) {
      const params = paramsAt(index);
      const groups = modernNuclearRecoilDecayPlugin.getDirectScalarGroups!(params);
      const handles = modernNuclearRecoilDecayPlugin.getControlHandles!(createInitialState(params), params);
      expect(groups.length).toBe(1);
      expect(handles.length).toBe(1);
      expect(groups[0]!.keys).not.toContain('magneticFieldT');
      expect(groups[0]!.keys).not.toContain('halfLifeS');
      expect(groups[0]!.keys).not.toContain('seed');
    }
  });
});
