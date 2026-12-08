import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { CYCL_DISPLAY_RADIUS } from './cyclotronFlight.js';
import { deviceDiagramPoint, getDeviceSchematic } from './deviceGeometry.js';
import { createInitialState, stepEmDevices, type EmDevicesParams } from './engine.js';
import { stseEmDevicesSuitePlugin } from './plugin.js';

function params(overrides: Partial<EmDevicesParams> = {}): EmDevicesParams {
  return resolvePluginParams(stseEmDevicesSuitePlugin.paramSchema, overrides) as EmDevicesParams;
}

describe('S02 classroom electromagnetic device direct controls', () => {
  it('preserves the established painted B/E field rails and bounds while rejecting bad pointers and live-history edits', () => {
    const p = params({ device: 'velocity-selector', bFieldT: 1.5, eFieldVPerM: 200000 });
    const s = createInitialState(p);
    const handles = stseEmDevicesSuitePlugin.getControlHandles!(s, p);
    const b = handles.find(h => h.id === 'device-b-field')!;
    const e = handles.find(h => h.id === 'device-e-field')!;

    expect(b.position.x).toBe(1.28); // Actual B rail painted by renderCanvas.
    expect(b.position.y).toBeCloseTo(-0.6 + ((1.5 - 0.2) / (4 - 0.2)) * 1.2, 12);
    expect(b.requiredLayer).toBe('main');
    expect(b.onDrag({ x: 1.28, y: 0.6 })).toEqual({ bFieldT: 4 });
    expect(b.onDrag({ x: 1.28, y: -0.6 })).toEqual({ bFieldT: 0.2 });
    expect(b.onDrag({ x: 1.28, y: 0 })).toEqual({ bFieldT: 2.1 });
    expect(b.onDrag({ x: Number.NaN, y: 0.4 })).toEqual({});
    expect(b.onDrag({ x: 1.28, y: Number.POSITIVE_INFINITY })).toEqual({});

    expect(e.position.x).toBe(-1.65); // Actual E rail painted only for the velocity selector.
    expect(e.position.y).toBeCloseTo(-0.6 + ((200000 - 10000) / 490000) * 1.2, 12);
    expect(e.onDrag({ x: -1.65, y: 0.6 })).toEqual({ eFieldVPerM: 500000 });
    expect(e.onDrag({ x: -1.65, y: -0.6 })).toEqual({ eFieldVPerM: 10000 });
    expect(e.onDrag({ x: -1.65, y: 0 })).toEqual({ eFieldVPerM: 260000 });
    expect(e.onDrag({ x: Number.NaN, y: 0 })).toEqual({});

    const advanced = stepEmDevices(s, p, 0.001).nextState;
    expect(stseEmDevicesSuitePlugin.getControlHandles!(advanced, p)).toEqual([]);
  });

  it('uses the narrow deflection-field range only for mass spectrometry and exposes no E rail there', () => {
    const p = params({ device: 'mass-spectrometer', bDeflectT: 1.1 });
    const handles = stseEmDevicesSuitePlugin.getControlHandles!(createInitialState(p), p);
    expect(handles.map(h => h.id)).toEqual(['device-b-field']);
    const b = handles[0]!;
    expect(b.position.y).toBeCloseTo(-0.6 + ((1.1 - 0.2) / (2 - 0.2)) * 1.2, 12);
    expect(b.onDrag({ x: 1.28, y: 0.6 })).toEqual({ bDeflectT: 2 });
    expect(b.onDrag({ x: 1.28, y: -0.6 })).toEqual({ bDeflectT: 0.2 });
  });

  it('anchors direct scalar groups to each active classroom apparatus and exposes only its own inputs', () => {
    const beam = params({ device: 'velocity-selector' });
    const beamGroup = stseEmDevicesSuitePlugin.getDirectScalarGroups!(beam)
      .find(group => group.id === 'beam-particle-inputs')!;
    const beamState = createInitialState(beam);
    expect(beamGroup.keys).toEqual(['particleSpeedMps', 'chargeC', 'massKg']);
    expect(beamGroup.position).toEqual(deviceDiagramPoint(beamState.particlePos.x, beamState.particlePos.y));
    expect(beamGroup.requiredLayer).toBe('main');

    const hall = params({ device: 'hall-sensor' });
    const hallPart = getDeviceSchematic(hall.device, hall).parts.find(part => part.id === 'hall-semiconductor')!;
    const hallGroup = stseEmDevicesSuitePlugin.getDirectScalarGroups!(hall)
      .find(group => group.id === 'hall-material-inputs')!;
    expect(hallGroup.keys).toEqual(['hallCurrentA', 'hallDensityPerM3', 'hallThicknessM', 'carrierType']);
    expect(hallGroup.position).toEqual({ x: hallPart.x, y: hallPart.y });

    const mhd = params({ device: 'mhd-generator' });
    const mhdDiagram = getDeviceSchematic(mhd.device, mhd);
    const mhdGroups = stseEmDevicesSuitePlugin.getDirectScalarGroups!(mhd);
    const duct = mhdDiagram.parts.find(part => part.id === 'mhd-duct')!;
    const load = mhdDiagram.parts.find(part => part.id === 'mhd-load')!;
    expect(mhdGroups.map(group => group.id)).toEqual(['mhd-channel-inputs', 'mhd-load-input']);
    expect(mhdGroups[0]!.keys).toEqual(['particleSpeedMps', 'mhdDuctWidthM', 'mhdDuctAreaM2', 'mhdPlasmaResOhmM']);
    expect(mhdGroups[0]!.position).toEqual({ x: duct.x, y: duct.y });
    expect(mhdGroups[1]!.keys).toEqual(['mhdLoadOhm']);
    expect(mhdGroups[1]!.position).toEqual({ x: load.x, y: load.y });

    const flow = params({ device: 'em-flowmeter' });
    const pipe = getDeviceSchematic(flow.device, flow).parts.find(part => part.id === 'flowmeter-pipe')!;
    const flowGroup = stseEmDevicesSuitePlugin.getDirectScalarGroups!(flow)
      .find(group => group.id === 'flowmeter-inputs')!;
    expect(flowGroup.keys).toEqual(['particleSpeedMps', 'flowDiameterM']);
    expect(flowGroup.position).toEqual({ x: pipe.x, y: pipe.y });

    const cyclotron = params({ device: 'cyclotron' });
    const rfGroup = stseEmDevicesSuitePlugin.getDirectScalarGroups!(cyclotron)
      .find(group => group.id === 'cyclotron-rf-inputs')!;
    expect(rfGroup.keys).toEqual(['cyclotronVoltageV', 'relativisticDetune']);
    expect(rfGroup.position).toEqual({ x: -0.25, y: CYCL_DISPLAY_RADIUS + 0.12 });

    expect(mhdGroups.every(group => group.requiredLayer === 'main')).toBe(true);
    const invalidHall = { ...hall, hallCurrentA: Number.NaN };
    expect(stseEmDevicesSuitePlugin.getDirectScalarGroups!(invalidHall)).toEqual([]);
  });
});
