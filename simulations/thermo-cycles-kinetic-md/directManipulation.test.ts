import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { thermoCyclesKineticMdPlugin } from './plugin.js';
import { createInitialState, stepThermoCycleMd, type ThermoCycleMdParams } from './engine.js';
import { CARNOT_T_RAIL, INVALID_T_AXIS, MD_SPEED_RAIL, invalidTemperatureX } from './sceneGeometry.js';

const resolve = (overrides: Partial<ThermoCycleMdParams>) =>
  resolvePluginParams<ThermoCycleMdParams>(thermoCyclesKineticMdPlugin.paramSchema, overrides);

describe('T02 direct input handles', () => {
  it('classifies exposed editable inputs by mode without leaking irrelevant cycle/MD controls', () => {
    const fields = (params: ThermoCycleMdParams) => thermoCyclesKineticMdPlugin.getParamFields!(params).map(field => field.key);
    const md = resolve({ mode: 'kinetic-md-box' });
    const carnot = resolve({ mode: 'cycle-carnot' });
    const rect = resolve({ mode: 'cycle-rect-pv' });
    expect(fields(md)).toEqual(['mode', 'brownianPollen', 'particleCountN', 'mdSpeedScale', 'seed']);
    expect(fields(carnot)).toEqual(['mode', 'tHotK', 'tColdK', 'compressionRatioV2OverV1', 'molesN']);
    expect(fields(rect)).toEqual(['mode', 'tColdK', 'compressionRatioV2OverV1', 'rectPressureRatio', 'molesN']);
    expect(thermoCyclesKineticMdPlugin.getControlHandles!(createInitialState(rect), rect)).toEqual([]);
  });

  it('groups only direct scalars that do not duplicate geometry handles or violate cycle domains', () => {
    const md = resolve({ mode: 'kinetic-md-box' });
    const mdGroup = thermoCyclesKineticMdPlugin.getDirectScalarGroups!(md)[0]!;
    expect(mdGroup.keys).toEqual(['particleCountN', 'brownianPollen']);
    expect(mdGroup.keys).not.toContain('mdSpeedScale');
    expect(mdGroup.keys).not.toContain('seed');

    const carnot = resolve({ mode: 'cycle-carnot', tHotK: 600, tColdK: 450 });
    const carnotGroup = thermoCyclesKineticMdPlugin.getDirectScalarGroups!(carnot)[0]!;
    expect(carnotGroup.keys).toEqual(['compressionRatioV2OverV1', 'molesN']);
    expect(carnotGroup.keys).not.toContain('tHotK');
    // T_C has a dependent upper bound T_H-25 K that this static-schema group
    // cannot enforce; leave T_C on the precise inspector until the host adds it.
    expect(carnotGroup.keys).not.toContain('tColdK');

    const rect = resolve({ mode: 'cycle-rect-pv' });
    const rectGroup = thermoCyclesKineticMdPlugin.getDirectScalarGroups!(rect)[0]!;
    expect(rectGroup.keys).toEqual(['tColdK', 'compressionRatioV2OverV1', 'rectPressureRatio', 'molesN']);
    expect(rectGroup.requiredLayer).toBe('mainView');
    expect(Number.isFinite(rectGroup.position.x) && Number.isFinite(rectGroup.position.y)).toBe(true);
  });

  it('keeps MD initial-speed scaling at reset/edit state, on the visible apparatus layer', () => {
    const params = resolve({ mode: 'kinetic-md-box', mdSpeedScale: 1 });
    const initial = createInitialState(params);
    const handle = thermoCyclesKineticMdPlugin.getControlHandles!(initial, params).find(h => h.id === 'md-speed-scale')!;
    expect(handle.requiredLayer).toBe('mainView');
    expect(handle.position.x).toBe(MD_SPEED_RAIL.x);
    expect(handle.onDrag({ x: MD_SPEED_RAIL.x, y: MD_SPEED_RAIL.y1 }).mdSpeedScale).toBe(2);
    expect(handle.onDrag({ x: Number.NaN, y: Number.NaN }).mdSpeedScale).toBe(1);
    const doubled = createInitialState({ ...params, mdSpeedScale: 2 });
    expect(doubled.kineticEnergy / initial.kineticEnergy).toBeCloseTo(4, 12);
    const running = stepThermoCycleMd(initial, params, .001).nextState;
    expect(running.t).toBeGreaterThan(0);
    expect(thermoCyclesKineticMdPlugin.getControlHandles!(running, params)).toEqual([]);
  });

  it('protects the valid rail, preserves invalid requests on their own axis, and recovers at an explicit valid target', () => {
    const valid = resolve({ mode: 'cycle-carnot', tHotK: 600, tColdK: 450, compressionRatioV2OverV1: 2.5, molesN: 1 });
    const validState = createInitialState(valid);
    expect(validState.cycle.valid).toBe(true);
    const validHandle = thermoCyclesKineticMdPlugin.getControlHandles!(validState, valid).find(h => h.id === 'carnot-t-hot')!;
    const lowestRail = validHandle.onDrag({ x: CARNOT_T_RAIL.x0, y: CARNOT_T_RAIL.y });
    expect(lowestRail.tHotK).toBe(500);
    expect(validHandle.onDrag({ x: Number.NaN, y: Number.NaN }).tHotK).toBe(600);
    expect(Number(lowestRail.tHotK)).toBeGreaterThan(valid.tColdK);
    expect(createInitialState({ ...valid, tHotK: Number(lowestRail.tHotK) }).cycle.valid).toBe(true);

    const crossed = resolve({ mode: 'cycle-carnot', tHotK: 400, tColdK: 450, compressionRatioV2OverV1: 2.5, molesN: 1 });
    expect(createInitialState(crossed).cycle.valid).toBe(false);
    const crossedHandle = thermoCyclesKineticMdPlugin.getControlHandles!(createInitialState(crossed), crossed).find(h => h.id === 'carnot-t-hot')!;
    const belowSchema = crossedHandle.onDrag({ x: INVALID_T_AXIS.x0, y: INVALID_T_AXIS.yHot });
    expect(belowSchema.tHotK).toBe(400);
    expect(createInitialState({ ...crossed, tHotK: Number(belowSchema.tHotK) }).cycle.valid).toBe(false);
    expect(crossedHandle.onDrag(crossedHandle.position).tHotK).toBe(400);
    const equality = crossedHandle.onDrag({ x: invalidTemperatureX(450), y: INVALID_T_AXIS.yHot });
    expect(equality.tHotK).toBe(450);
    expect(createInitialState({ ...crossed, tHotK: Number(equality.tHotK) }).cycle.valid).toBe(false);
    const recover = crossedHandle.onDrag({ x: invalidTemperatureX(500), y: INVALID_T_AXIS.yHot });
    expect(recover.tHotK).toBe(500);
    expect(crossedHandle.onDrag({ x: Number.POSITIVE_INFINITY, y: Number.NaN }).tHotK).toBe(400);
    const recovered = createInitialState({ ...crossed, tHotK: Number(recover.tHotK) });
    expect(recovered.cycle.valid).toBe(true);
    expect(recovered.cycle.carnotEfficiency).toBeCloseTo(1 - 450 / 500, 12);
    expect(stepThermoCycleMd(recovered, { ...crossed, tHotK: 500 }, 1).nextState.t).toBe(0);
  });
});
