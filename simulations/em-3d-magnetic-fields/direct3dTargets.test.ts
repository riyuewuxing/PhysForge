import { resolvePluginParams } from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import {
  buildMagneticConductorPaths,
  createInitialState,
  getMagneticDisplayFieldLines,
  type Magnetic3dParams,
  type MagneticGeometry3D
} from './engine.js';
import { em3dMagneticFieldsPlugin, magnetic3dDirectTargetOracle } from './plugin.js';

function params(geometryType: MagneticGeometry3D, overrides: Partial<Magnetic3dParams> = {}): Magnetic3dParams {
  return {
    ...resolvePluginParams<Magnetic3dParams>(em3dMagneticFieldsPlugin.paramSchema, { geometryType, ...overrides }),
    geometryType
  };
}

function samePoint(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1e-9;
}

function pointOnSegment3(
  point: { x: number; y: number; z: number },
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number }
): boolean {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const length2 = d.x * d.x + d.y * d.y + d.z * d.z;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1,
    ((point.x - a.x) * d.x + (point.y - a.y) * d.y + (point.z - a.z) * d.z) / length2
  ));
  return samePoint(point, { x: a.x + t * d.x, y: a.y + t * d.y, z: a.z + t * d.z });
}

describe('E10 model-local exact 3D direct-target oracle', () => {
  it('anchors current edits on exact vertices of the rendered conductor paths', () => {
    for (const geometryType of ['single-loop', 'helmholtz-coil', 'finite-solenoid', 'straight-wire', 'parallel-wires'] as const) {
      const p = params(geometryType, { currentI: 0, radiusR: 0.8, solenoidTurns: 10 });
      const oracle = magnetic3dDirectTargetOracle(p);
      const target = oracle.targets.find(entry => entry.keys.includes('currentI'));
      expect(target).toBeDefined();
      expect(target!.anchorKind).toBe('conductor');
      expect(target!.requiredLayer).toBe('conductors');
      const paths = buildMagneticConductorPaths(p);
      expect(paths.some(path => path.some(segment =>
        samePoint(target!.anchor, segment.a) || samePoint(target!.anchor, segment.b)
      ))).toBe(true);
      expect(oracle.coordinateFrame).toBe('physical-model-xyz');
      expect(oracle.editPolicy).toBe('initial-parameters-only-at-t-zero');
      expect(oracle.requiresThreeRayPicker).toBe(true);
    }
  });

  it('offers geometry parameters only when they denote actual conductor geometry', () => {
    const loop = magnetic3dDirectTargetOracle(params('single-loop', { radiusR: 0.7 }));
    const loopConductor = loop.targets.find(entry => entry.keys.includes('currentI'))!;
    expect(loopConductor.keys).toContain('radiusR');

    const parallel = magnetic3dDirectTargetOracle(params('parallel-wires', { radiusR: 0.7 }));
    const parallelConductor = parallel.targets.find(entry => entry.keys.includes('currentI'))!;
    expect(parallelConductor.keys).toContain('radiusR');

    const solenoid = magnetic3dDirectTargetOracle(params('finite-solenoid', { radiusR: 0.7, solenoidTurns: 8 }));
    const solenoidConductor = solenoid.targets.find(entry => entry.keys.includes('currentI'))!;
    expect(solenoidConductor.keys).toContain('radiusR');
    expect(solenoidConductor.keys).toContain('solenoidTurns');

    const straight = magnetic3dDirectTargetOracle(params('straight-wire', { radiusR: 0.7 }));
    const straightConductor = straight.targets.find(entry => entry.keys.includes('currentI'))!;
    expect(straightConductor.keys).not.toContain('radiusR');
    expect(straight.targets.find(entry => entry.anchorKind === 'particle')?.keys).toContain('radiusR');
  });

  it('anchors particle controls at the real t=0 marker, not at a derived side-projection trajectory', () => {
    for (const geometryType of ['single-loop', 'finite-solenoid', 'straight-wire', 'uniform-helix'] as const) {
      const p = params(geometryType);
      const initial = createInitialState(p);
      const target = magnetic3dDirectTargetOracle(p).targets.find(entry => entry.anchorKind === 'particle')!;
      expect(samePoint(target.anchor, initial.position)).toBe(true);
      expect(target.keys).toEqual(expect.arrayContaining(['qOverM', 'vPerp', 'vParallel']));
    }
    expect(em3dMagneticFieldsPlugin.getControlHandles).toBeUndefined();
  });

  it('anchors uniform Bz only on the actual central field line and withholds it when B=0', () => {
    const nonzero = params('uniform-helix', { uniformBz: -2 });
    const oracle = magnetic3dDirectTargetOracle(nonzero);
    const fieldTarget = oracle.targets.find(entry => entry.keys.includes('uniformBz'));
    expect(fieldTarget).toBeDefined();
    expect(fieldTarget!.anchorKind).toBe('uniform-field-line');
    expect(fieldTarget!.requiredLayer).toBe('fieldLines3d');
    const lines = getMagneticDisplayFieldLines(nonzero);
    const centreLine = lines.find(line => line.length >= 2 && line.every(point => Math.abs(point.x) < 1e-10 && Math.abs(point.y) < 1e-10));
    expect(centreLine).toBeDefined();
    expect(pointOnSegment3(fieldTarget!.anchor, centreLine![0]!, centreLine![centreLine!.length - 1]!)).toBe(true);

    const zero = params('uniform-helix', { uniformBz: 0 });
    expect(magnetic3dDirectTargetOracle(zero).targets.some(entry => entry.keys.includes('uniformBz'))).toBe(false);
  });
});
