import { describe, expect, it } from 'vitest';
import { resolvePluginParams, type Viewport } from '@physforge/sim-sdk';
import { kinematicsChasePresets } from './presets.js';
import { createInitialState, stepKinematicsChase, type KinematicsChaseParams } from './engine.js';
import { chaseSceneLayout, mechKinematicsChasePlugin } from './plugin.js';

const stock = kinematicsChasePresets.find(p => p.id === 'catchup-acceleration')!;
const params = resolvePluginParams(mechKinematicsChasePlugin.paramSchema, stock.params);
const viewport: Viewport = { width: 1280, height: 720, dpr: 1, scale: 1, offsetX: 0, offsetY: 0, canvasControlHandles: true };

describe('M01 direct initial-condition controls', () => {
  it('classifies editable scalar inputs by actual car and keeps legacy scenario as preset provenance', () => {
    const fields = mechKinematicsChasePlugin.getParamFields!(params);
    expect(fields.map(field => field.key)).toEqual(['vA0','aA','reactionTime','xB0','vB0','aB','massA','massB']);
    expect(fields.some(field => field.key === 'scenario')).toBe(false);

    const groups = mechKinematicsChasePlugin.getDirectScalarGroups!(params);
    expect(groups.map(group => group.id)).toEqual(['chase-a-initial-inputs','chase-b-initial-inputs']);
    expect(groups.map(group => group.keys)).toEqual([
      ['vA0','aA','reactionTime','massA'],
      ['vB0','aB','massB']
    ]);
    expect(groups.every(group => group.requiredLayer === 'cars')).toBe(true);
    const lane = chaseSceneLayout(createInitialState(params), params).lane;
    expect(groups[0]!.position).toEqual({ x: 0, y: lane });
    expect(groups[1]!.position).toEqual({ x: params.xB0, y: -lane });
    expect(groups.flatMap(group => group.keys)).not.toContain('xB0');
  });

  it('hits the visible B-car body, inverts the true initial gap, and respects parameter bounds', () => {
    const initial = createInitialState(params);
    const handle = mechKinematicsChasePlugin.getControlHandles!(initial, params, viewport)[0]!;
    expect(handle.id).toBe('initial-gap');
    expect(handle.requiredLayer).toBe('cars');
    expect(handle.label).toContain('16 m');
    expect(handle.position).toEqual({ x: 16, y: -chaseSceneLayout(initial, params).lane });
    expect(handle.hitSegment).toBeDefined();
    expect(handle.hitSegment!.from.x).toBeLessThan(handle.position.x);
    expect(handle.hitSegment!.to.x).toBeGreaterThan(handle.position.x);
    expect(handle.onDrag({ x: 24.4, y: handle.position.y })).toEqual({ xB0: 24 });
    expect(handle.onDrag({ x: -100, y: 0 })).toEqual({ xB0: 5 });
    expect(handle.onDrag({ x: 100, y: 0 })).toEqual({ xB0: 80 });
    expect(handle.onDrag({ x: Number.NaN, y: 0 })).toEqual({ xB0: params.xB0 });
    expect(handle.onDrag({ x: 24, y: Number.POSITIVE_INFINITY })).toEqual({ xB0: params.xB0 });
  });

  it('edits initial conditions only, then preserves exact kinematics and readouts after reset', () => {
    const initial = createInitialState(params);
    expect(mechKinematicsChasePlugin.getControlHandles!(initial, params, viewport)).toHaveLength(1);
    const changed: KinematicsChaseParams = { ...params, xB0: 20, vA0: 4 };
    const reset = createInitialState(changed);
    expect(reset.xB).toBe(20);
    expect(reset.vA).toBe(4);
    expect(mechKinematicsChasePlugin.getControlHandles!(stepKinematicsChase(reset, changed, .1).nextState, changed, viewport)).toEqual([]);

    const afterOneSecond = stepKinematicsChase(reset, changed, 1).nextState;
    expect(afterOneSecond.xA).toBeCloseTo(5, 12);
    expect(afterOneSecond.xB).toBeCloseTo(28, 12);
    expect(afterOneSecond.xB - afterOneSecond.xA).toBeCloseTo(23, 12);
  });
});
