import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { stseEmDevicesSuitePlugin } from './plugin.js';
import { emDevicesPresets } from './presets.js';
import { deviceClassroomGeometry } from './deviceGeometry.js';
import { createInitialState, type EmDevicesParams } from './engine.js';

const classroomPresets = [
  ['cyclotron-classic-vs-rel', 'cyclotron'],
  ['hall-electron-vs-hole', 'hall-sensor'],
  ['mhd-peak-power', 'mhd-generator'],
  ['velocity-selector-spectrometer', 'velocity-selector'],
  ['cyclotron-gap-classroom', 'cyclotron'],
  ['flowmeter-open-circuit', 'em-flowmeter']
] as const;

function getPresetParams(id: string): EmDevicesParams {
  const preset = emDevicesPresets.find((candidate) => candidate.id === id);
  if (!preset) throw new Error(`Missing S02 classroom preset: ${id}`);
  return resolvePluginParams(stseEmDevicesSuitePlugin.paramSchema, preset.params);
}

function dragMagneticField(params: EmDevicesParams): EmDevicesParams {
  const handle = stseEmDevicesSuitePlugin.getControlHandles!(createInitialState(params), params)
    .find((candidate) => candidate.id === 'device-b-field');
  if (!handle) throw new Error(`Missing magnetic field control for ${params.device}`);

  const update = handle.onDrag({ x: handle.position.x, y: handle.position.y + 0.24 });
  if (params.device === 'mass-spectrometer') {
    if (typeof update.bDeflectT !== 'number') throw new Error('Mass spectrometer control did not update B₂');
    return { ...params, bDeflectT: update.bDeflectT };
  }
  if (typeof update.bFieldT !== 'number') throw new Error(`${params.device} control did not update B`);
  return { ...params, bFieldT: update.bFieldT };
}

describe('stse-em-devices-suite P06 classroom controls', () => {
  it('keeps each of the six named presets inside its apparatus camera bounds', () => {
    for (const [presetId, device] of classroomPresets) {
      const params = getPresetParams(presetId);
      expect(params.device).toBe(device);

      const handle = stseEmDevicesSuitePlugin.getControlHandles!(createInitialState(params), params)
        .find((candidate) => candidate.id === 'device-b-field');
      expect(handle).toBeDefined();
      if (!handle) throw new Error(`Missing magnetic field control for ${presetId}`);

      const { minX, maxX, minY, maxY } = deviceClassroomGeometry(params).bounds;
      expect(handle.position.x).toBeGreaterThanOrEqual(minX);
      expect(handle.position.x).toBeLessThanOrEqual(maxX);
      expect(handle.position.y).toBeGreaterThanOrEqual(minY);
      expect(handle.position.y).toBeLessThanOrEqual(maxY);
    }
  });

  it('maps magnetic-field drags to the physical readout for every preset', () => {
    for (const [presetId] of classroomPresets) {
      const beforeParams = getPresetParams(presetId);
      const before = createInitialState(beforeParams);
      const afterParams = dragMagneticField(beforeParams);
      const after = createInitialState(afterParams);

      if (beforeParams.device === 'cyclotron') {
        expect(after.cyclotronAnalyticalEnergyJ).toBeGreaterThan(before.cyclotronAnalyticalEnergyJ);
      } else if (beforeParams.device === 'hall-sensor') {
        expect(Math.abs(after.hallVoltageV)).toBeGreaterThan(Math.abs(before.hallVoltageV));
      } else if (beforeParams.device === 'mhd-generator') {
        expect(after.mhdEmfV).toBeGreaterThan(before.mhdEmfV);
        expect(after.mhdLoadCurrentA).toBeGreaterThan(before.mhdLoadCurrentA);
      } else if (beforeParams.device === 'velocity-selector') {
        expect(after.selectedSpeed).toBeLessThan(before.selectedSpeed);
      } else {
        expect(after.flowVoltageV).toBeGreaterThan(before.flowVoltageV);
        expect(after.flowRateM3ps).toBe(before.flowRateM3ps);
      }
    }
  });

  it('uses the electric-field handle for selector speed and the deflection-field handle in spectrometer mode', () => {
    const selector = getPresetParams('velocity-selector-spectrometer');
    const selectorHandles = stseEmDevicesSuitePlugin.getControlHandles!(createInitialState(selector), selector);
    const electric = selectorHandles.find((candidate) => candidate.id === 'device-e-field');
    expect(electric).toBeDefined();
    if (!electric) throw new Error('Missing selector electric-field control');

    const electricUpdate = electric.onDrag({ x: electric.position.x, y: electric.position.y + 0.24 });
    if (typeof electricUpdate.eFieldVPerM !== 'number') throw new Error('Selector control did not update E');
    const fasterSelector = createInitialState({ ...selector, eFieldVPerM: electricUpdate.eFieldVPerM });
    expect(fasterSelector.selectedSpeed).toBeGreaterThan(createInitialState(selector).selectedSpeed);

    const spectrometer: EmDevicesParams = { ...selector, device: 'mass-spectrometer' };
    const before = createInitialState(spectrometer);
    const after = createInitialState(dragMagneticField(spectrometer));
    expect(after.spectrometerRadiusM).toBeLessThan(before.spectrometerRadiusM);
  });
});
