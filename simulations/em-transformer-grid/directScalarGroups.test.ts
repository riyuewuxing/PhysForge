import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { createInitialState, type TransformerGridParams } from './engine.js';
import { emTransformerGridPlugin, transformerDirectScalarGroups, transformerScene } from './plugin.js';

function params(overrides: Partial<TransformerGridParams> = {}): TransformerGridParams {
  return resolvePluginParams<TransformerGridParams>(emTransformerGridPlugin.paramSchema, overrides);
}

function same(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-9;
}

function pointHitsVisiblePrimitive(point: { x: number; y: number }, marks: ReturnType<typeof transformerScene>): boolean {
  return marks.some(({ primitive }) => {
    if (primitive.kind === 'circle') {
      return Math.hypot(point.x - primitive.cx, point.y - primitive.cy) <= primitive.r + 1e-9;
    }
    if (primitive.kind === 'rect') {
      return point.x >= primitive.x - 1e-9 && point.x <= primitive.x + primitive.width + 1e-9
        && point.y >= primitive.y - 1e-9 && point.y <= primitive.y + primitive.height + 1e-9;
    }
    const onSegment = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const dx = b.x - a.x, dy = b.y - a.y, length2 = dx * dx + dy * dy;
      const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length2));
      return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy)) < 1e-8;
    };
    if (primitive.kind === 'line' || primitive.kind === 'arrow') {
      return onSegment({ x: primitive.x1, y: primitive.y1 }, { x: primitive.x2, y: primitive.y2 });
    }
    if (primitive.kind === 'polyline' || primitive.kind === 'trajectory') {
      return primitive.points.some((p, index) => index > 0 && onSegment(primitive.points[index - 1]!, p));
    }
    return false;
  });
}

describe('E08 direct scalar apparatus anchors', () => {
  for (const [width, height, portrait] of [[1280, 720, false], [390, 844, true]] as const) {
    it(`anchors every transformer scalar group to a visible ${portrait ? 'portrait' : 'landscape'} object`, () => {
      const p = params({ mode: 'multi-tap-transformer' });
      const groups = transformerDirectScalarGroups(p, { width, height });
      const marks = transformerScene(createInitialState(p), p, new Set(['topology']), portrait);
      const visibleKeys = new Set(emTransformerGridPlugin.getParamFields!(p).map(field => field.key));

      expect(groups).toHaveLength(8);
      const secondary3Load = groups.find(group => group.id === 'e08-secondary3-load')!;
      // The landscape resistor spans x=2.66..2.84 and y=-0.78..-0.48;
      // portrait's corresponding resistor is in a different authored lane.
      expect(secondary3Load.position).toEqual(portrait ? { x: -1.18, y: 2.755 } : { x: 2.75, y: -0.63 });
      for (const group of groups) {
        expect(group.requiredLayer).toBe('topology');
        expect(pointHitsVisiblePrimitive(group.position, marks), `${group.id} anchor (${group.position.x}, ${group.position.y}) must hit an authored topology primitive`).toBe(true);
        for (const key of group.keys) expect(visibleKeys.has(key)).toBe(true);
      }
      expect(groups.flatMap(group => group.keys)).not.toContain('baselineParallelUsers');
      expect(marks.some(({ primitive }) => primitive.kind === 'text' && primitive.text.includes('拖动滑轨'))).toBe(false);
    });
  }

  it('uses only a blank compact lane while preserving every true world anchor', () => {
    const p=params({mode:'multi-tap-transformer'});
    const width=342,height=756,scale=.2538174139051332,offsetX=19.1,offsetY=64.54166666666666;
    const groups=transformerDirectScalarGroups(p,{width,height,scale,offsetX,offsetY});
    const anchors=transformerDirectScalarGroups(p,{width,height});
    const diagramTop=height/2+offsetY-11.2*.24*Math.min(width,height)*scale;
    expect(groups.map(g=>g.position)).toEqual(anchors.map(g=>g.position));
    expect(groups.map(g=>g.ownerLane?.y)).toEqual([0,0,36,36,72,72,108,108].map(d=>groups[0]!.ownerLane!.y+d));
    for(const g of groups){
      const lane=g.ownerLane!;
      expect(lane.y+15).toBeLessThanOrEqual(lane.bottom);
      expect(lane.bottom).toBeLessThanOrEqual(diagramTop-10);
    }
    const squeezed=transformerDirectScalarGroups(p,{width,height:300,scale:1.7,offsetX:0,offsetY:33});
    expect(squeezed.every(g=>g.ownerLane?.x===-1)).toBe(true);
  });

  it('moves the branch-3 switch target to the exact open/closed blade tip', () => {
    const open = params({ mode: 'multi-tap-transformer', branch3Closed: false });
    const closed = { ...open, branch3Closed: true };
    const openedTarget = transformerDirectScalarGroups(open, { width: 1280, height: 720 }).find(group => group.id === 'e08-secondary3-switch')!;
    const closedTarget = transformerDirectScalarGroups(closed, { width: 1280, height: 720 }).find(group => group.id === 'e08-secondary3-switch')!;
    expect(openedTarget.position.x).toBe(1.66);
    expect(openedTarget.position.y).toBeCloseTo(-0.02, 9);
    expect(closedTarget.position.x).toBe(1.66);
    expect(closedTarget.position.y).toBeCloseTo(-0.22, 9);
    const marks = transformerScene(createInitialState(open), open, new Set(['topology']));
    expect(pointHitsVisiblePrimitive(openedTarget.position, marks)).toBe(true);
  });

  it('exposes only visibly anchored generator and line-resistor values for the grid, not the fixed winding icon as a ratio control', () => {
    for (const [width, height, portrait] of [[1280, 720, false], [390, 844, true]] as const) {
      const p = params({ mode: 'long-distance-grid' });
      const groups = transformerDirectScalarGroups(p, { width, height });
      const marks = transformerScene(createInitialState(p), p, new Set(['topology']), portrait);
      expect(groups.map(group => group.keys).flat()).toEqual(['sourceU0', 'genPowerKw', 'lineResistanceR']);
      expect(groups).toHaveLength(2);
      for (const group of groups) {
        expect(group.requiredLayer).toBe('topology');
        expect(pointHitsVisiblePrimitive(group.position, marks), `${group.id} anchor (${group.position.x}, ${group.position.y}) must hit an authored topology primitive`).toBe(true);
      }
    }
  });
});
