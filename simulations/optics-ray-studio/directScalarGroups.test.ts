import { describe, expect, it } from 'vitest';
import { opticsRayStudioPlugin } from './plugin.js';
import { createInitialState, type OpticsParams } from './engine.js';

const baseParams: OpticsParams = {
  sceneMode: 'tir-interface',
  incidentAngleDeg: 35,
  n1: 1.5,
  n2: 1.0,
  slabThickness: 1.0,
  prismApexDeg: 60,
  fiberHalfWidth: 0.3,
  wavelengthNm: 600,
  slitSeparationMm: 0.5,
  screenDistanceM: 1.5,
  animateSweep: false,
};

describe('optics-ray-studio direct-input classification', () => {
  it('exposes each active non-geometric material/apparatus input on its own visible object group', () => {
    type SchemaKey = (typeof opticsRayStudioPlugin.paramSchema)[number]['key'];
    const expected: Record<OpticsParams['sceneMode'], SchemaKey[]> = {
      'tir-interface': ['n1', 'n2', 'animateSweep'],
      'parallel-slab': ['n1', 'animateSweep'],
      'prism-dispersion': ['n1', 'animateSweep'],
      'optical-fiber': ['n1', 'n2', 'animateSweep'],
      'double-slit': ['wavelengthNm', 'slitSeparationMm', 'screenDistanceM'],
      'thin-lens-imaging': [],
    };

    const mediumLayer = opticsRayStudioPlugin.layers.find(layer => layer.id === 'medium');
    expect(mediumLayer?.defaultVisible).toBe(true);

    for (const [sceneMode, keys] of Object.entries(expected) as Array<[OpticsParams['sceneMode'], SchemaKey[]]>) {
      const groups = opticsRayStudioPlugin.getDirectScalarGroups?.({
        ...baseParams,
        sceneMode,
      });
      expect(groups?.flatMap(group => group.keys) ?? []).toEqual(keys);
      expect((groups ?? []).every(group => group.requiredLayer === 'medium')).toBe(true);
    }

    const schemaKeys = new Set(opticsRayStudioPlugin.paramSchema.map(field => field.key));
    for (const keys of Object.values(expected)) {
      for (const key of keys) expect(schemaKeys.has(key)).toBe(true);
    }
  });

  it('labels n₁ broadly while stating the prism-specific 589 nm reference', () => {
    const n1 = opticsRayStudioPlugin.paramSchema.find(field => field.key === 'n1');
    expect(n1?.label).toContain('折射率');
    expect(n1?.label).toContain('589 nm');
    expect(n1?.kind).toBe('number');
    if(n1?.kind!=='number')throw Error('n1 must expose actual numeric lattice');
    const prism=opticsRayStudioPlugin.presets.find(p=>p.id==='prism-dispersion');
    const stock=prism?.params.n1;
    expect(stock).toBe(1.52);
    expect(((stock as number)-n1.min)/n1.step).toBeCloseTo(52,9);
  });

  it('maps all three double-slit inputs to the independent paraxial fringe-spacing oracle', () => {
    const cases: Array<[Partial<OpticsParams>, number]> = [
      [{ wavelengthNm: 620 }, 1.86],
      [{ slitSeparationMm: 0.6 }, 1.5],
      [{ screenDistanceM: 1.8 }, 2.16],
    ];

    for (const [change, expectedSpacingMm] of cases) {
      const params: OpticsParams = { ...baseParams, sceneMode: 'double-slit', ...change };
      const spacingMm = createInitialState(params).fringeSpacingMm;
      const independentlyCalculatedMm =
        params.screenDistanceM * params.wavelengthNm * 1e-3 / params.slitSeparationMm;
      expect(spacingMm).toBeCloseTo(independentlyCalculatedMm, 10);
      expect(spacingMm).toBeCloseTo(expectedSpacingMm, 10);
    }
  });
});
