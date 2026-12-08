import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { thermoPistonGasLawsPlugin } from './plugin.js';
import { checkInvariants, createInitialState, stepThermoGasLaws, type ThermoGasParams } from './engine.js';
import { makeThermoApparatus } from './sceneGeometry.js';

const resolve = (overrides: Partial<ThermoGasParams>) =>
  resolvePluginParams<ThermoGasParams>(thermoPistonGasLawsPlugin.paramSchema, overrides);

describe('T01 direct physical input handles', () => {
  it('maps the actual lower-stop segment to pin volume with stable geometry and schema bounds', () => {
    const base = resolve({
      mode: 'stop-pin-cylinder', molesN: .25, initialTempK: 260, targetTempK: 420,
      heatingRateKPerS: 60, pistonAreaCm2: 50, pistonMassKg: 10, pinVolumeL: 5
    });
    const initial = createInitialState(base);
    const handle = thermoPistonGasLawsPlugin.getControlHandles!(initial, base).find(h => h.id === 'pin-volume')!;
    const apparatus = makeThermoApparatus(initial, base);
    expect(apparatus.cylinder).toBeDefined();
    expect(handle.position.y).toBe(apparatus.cylinder!.pinY);
    expect(handle.hitSegment?.from.x).toBeLessThan(handle.position.x);
    expect(handle.hitSegment?.to.x).toBeGreaterThan(handle.position.x);

    const scale = 1.74 / apparatus.cylinder!.maxVolumeL;
    const requestedY = apparatus.cylinder!.bottom + 9 * scale;
    expect(handle.onDrag({ x: handle.position.x, y: requestedY }).pinVolumeL).toBe(9);

    // Recompute after a real parameter change: the same physical stop coordinate
    // must still mean 9 L instead of chasing an input-dependent auto-fit.
    const changed = resolve({ ...base, pinVolumeL: 9 });
    const changedState = createInitialState(changed);
    const changedHandle = thermoPistonGasLawsPlugin.getControlHandles!(changedState, changed).find(h => h.id === 'pin-volume')!;
    expect(changedHandle.onDrag({ x: changedHandle.position.x, y: requestedY }).pinVolumeL).toBe(9);
    expect(handle.onDrag({ x: 0, y: -100 }).pinVolumeL).toBe(3);
    expect(handle.onDrag({ x: 0, y: 100 }).pinVolumeL).toBe(10);
    expect(handle.onDrag({ x: Number.NaN, y: Number.NaN }).pinVolumeL).toBe(5);

    const lowStop = resolve({ ...base, pinVolumeL: 3 });
    const floating = createInitialState(lowStop);
    expect(floating.mode).toBe('floating');
    expect(floating.pressurePa).toBeCloseTo(120925, 6);
    expect(floating.volumeM3).toBeCloseTo(0.004469217036840691, 12);
    expect(checkInvariants(floating, floating, lowStop).every(report => report.passed)).toBe(true);
  });

  it('drags the actual mercury-tube axis to angle but never exposes the derived liquid interface', () => {
    const params = resolve({ mode: 'mercury-tube-tilt', tubeTiltDeg: -60, tubeLengthCm: 62, mercuryCm: 22, pistonAreaCm2: 10, targetTempK: 300 });
    const state = createInitialState(params);
    expect(state.t).toBe(0);
    expect(stepThermoGasLaws(state, params, 1).nextState.t).toBe(0);
    const handle = thermoPistonGasLawsPlugin.getControlHandles!(state, params).find(h => h.id === 'tube-tilt')!;
    const tube = makeThermoApparatus(state, params).tube!;
    expect(handle.position).toEqual(tube.open);
    expect(handle.hitSegment).toEqual({ from: tube.closed, to: tube.open });

    const center = { x: (tube.closed.x + tube.open.x) / 2, y: (tube.closed.y + tube.open.y) / 2 };
    const drag = (angleDeg: number) => {
      const r = .7, a = angleDeg * Math.PI / 180;
      return handle.onDrag({ x: center.x + r * Math.cos(a), y: center.y + r * Math.sin(a) }).tubeTiltDeg;
    };
    expect(drag(30)).toBe(30);
    expect(drag(-90)).toBe(-90);
    expect(drag(120)).toBe(90);
    expect(handle.onDrag(center).tubeTiltDeg).toBe(-60);
    expect(handle.onDrag({ x: Number.POSITIVE_INFINITY, y: Number.NaN }).tubeTiltDeg).toBe(-60);

    const changedParams = resolve({ ...params, tubeTiltDeg: 30 });
    const changedState = createInitialState(changedParams);
    expect(changedState.mercuryColumnCm).toBeGreaterThan(0);
    expect(checkInvariants(changedState, changedState, changedParams).every(report => report.passed)).toBe(true);
  });

  it('exposes only mode-local scalar inputs and does not duplicate physical handles', () => {
    const cylinder = resolve({ mode: 'stop-pin-cylinder', pinVolumeL: 5 });
    const cylinderGroup = thermoPistonGasLawsPlugin.getDirectScalarGroups!(cylinder)[0]!;
    expect(cylinderGroup.keys).toEqual(['molesN', 'initialTempK', 'targetTempK', 'heatingRateKPerS', 'pistonAreaCm2', 'pistonMassKg']);
    expect(cylinderGroup.keys).not.toContain('pinVolumeL');
    expect(cylinderGroup.requiredLayer).toBe('apparatus');
    expect(Number.isFinite(cylinderGroup.position.x) && Number.isFinite(cylinderGroup.position.y)).toBe(true);

    const tube = resolve({ mode: 'mercury-tube-tilt', tubeTiltDeg: 90 });
    const tubeGroup = thermoPistonGasLawsPlugin.getDirectScalarGroups!(tube)[0]!;
    expect(tubeGroup.keys).toEqual(['mercuryCm', 'tubeLengthCm', 'pistonAreaCm2', 'targetTempK']);
    expect(tubeGroup.keys).not.toContain('tubeTiltDeg');
    expect(Number.isFinite(tubeGroup.position.x) && Number.isFinite(tubeGroup.position.y)).toBe(true);

    const pump = resolve({ mode: 'multi-stroke-pump', pumpStrokesK: 5 });
    const pumpGroup = thermoPistonGasLawsPlugin.getDirectScalarGroups!(pump)[0]!;
    expect(pumpGroup.keys).toEqual(['tankVolumeL', 'pumpDeltaVL', 'targetTempK', 'pumpDirection', 'pumpStrokesK']);
    expect(thermoPistonGasLawsPlugin.getControlHandles!(createInitialState(pump), pump)).toEqual([]);
  });

  it('keeps the computed pump stroke sequence read-only on canvas', () => {
    const params = resolve({ mode: 'multi-stroke-pump', pumpDirection: 'extract', pumpStrokesK: 5, tankVolumeL: 10, pumpDeltaVL: 2.5, targetTempK: 300 });
    const state = createInitialState(params);
    expect(state.pumpStages).toHaveLength(6);
    expect(thermoPistonGasLawsPlugin.getControlHandles!(state, params)).toEqual([]);
  });

  it('makes the cylinder stop an initial/edit-state control only', () => {
    const params = resolve({ mode: 'stop-pin-cylinder', molesN: .25, initialTempK: 260, targetTempK: 420, pinVolumeL: 5 });
    const initial = createInitialState(params);
    expect(thermoPistonGasLawsPlugin.getControlHandles!(initial, params).map(h => h.id)).toContain('pin-volume');
    const running = stepThermoGasLaws(initial, params, .01).nextState;
    expect(running.t).toBeGreaterThan(0);
    expect(thermoPistonGasLawsPlugin.getControlHandles!(running, params)).toEqual([]);
  });
});
