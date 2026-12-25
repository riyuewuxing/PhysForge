import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { simulationPlugins } from '@physforge/simulations/registry';
import { EXPERIMENT_CATALOG, getExperimentById, resolveStartupRoute } from './experimentCatalog.js';

/**
 * Independent semantic expectations derived from docs/v6/MIGRATION_MATRIX.md
 * (intentionally NOT copied from EXPERIMENT_CATALOG.modelId/presetId).
 */
const SEMANTIC_CONTRACTS: Readonly<
  Record<
    string,
    {
      readonly forbiddenModelIds?: readonly string[];
      readonly requiredParamKeys?: readonly string[];
      readonly titleIncludes?: readonly string[];
      readonly requiredObservableKeys?: readonly string[];
      readonly quantitativeCheck?: (plugin: (typeof simulationPlugins)[number]) => void;
    }
  >
> = {
  'exp-j01-lever-balance': {
    forbiddenModelIds: ['mech-dynamic-equilibrium'],
    titleIncludes: ['杠杆'],
    requiredParamKeys: ['fulcrumX', 'leftForceN', 'leftArmM', 'rightForceN', 'rightArmM'],
    requiredObservableKeys: ['netTorqueNm', 'leftTorqueNm', 'rightTorqueNm'],
  },
  'exp-j02-pulley-system': {
    forbiddenModelIds: ['gk-mech-incline-pulley-system'],
    titleIncludes: ['滑轮'],
    requiredParamKeys: ['supportingStrands', 'loadWeightN', 'movablePulleyWeightN', 'liftHeightM'],
    requiredObservableKeys: ['pullForceN', 'ropePullDistanceM', 'efficiency'],
  },
  'exp-j03-buoyancy-archimedes': {
    forbiddenModelIds: ['tb-b1-apparent-weight'],
    titleIncludes: ['浮力'],
    requiredParamKeys: ['liquidDensityKgM3', 'objectDensityKgM3', 'objectVolumeCm3'],
    requiredObservableKeys: ['buoyancyN', 'displacedVolumeCm3', 'scaleReadingN'],
    quantitativeCheck: (plugin) => {
      const p = resolvePluginParams(plugin.paramSchema, {
        liquidDensityKgM3: 1000,
        objectDensityKgM3: 2500,
        objectVolumeCm3: 100,
        submergedFraction: 1,
      });
      const s = plugin.engine.createInitialState(p);
      const obs = plugin.engine.computeObservables(s, p);
      expect(obs.buoyancyN).toBeCloseTo(0.98, 6);
    },
  },
  'exp-j04-liquid-pressure': {
    forbiddenModelIds: ['thermo-piston-gas-laws'],
    titleIncludes: ['液体压强'],
    requiredParamKeys: ['liquidDensityKgM3', 'depthM'],
    requiredObservableKeys: ['gaugePressurePa'],
    quantitativeCheck: (plugin) => {
      const p = resolvePluginParams(plugin.paramSchema, {
        liquidDensityKgM3: 1000,
        depthM: 0.2,
      });
      const s = plugin.engine.createInitialState(p);
      const obs = plugin.engine.computeObservables(s, p);
      expect(obs.gaugePressurePa).toBeCloseTo(1960, 4);
    },
  },
  'exp-j07-series-parallel': {
    forbiddenModelIds: ['builder-circuit-mna'],
    titleIncludes: ['串并联'],
    requiredParamKeys: ['topology', 'emfV', 'r1Ohm', 'r2Ohm', 'switchClosed', 'shortFault'],
    requiredObservableKeys: ['totalCurrentA', 'branch1CurrentA', 'branch2CurrentA'],
    quantitativeCheck: (plugin) => {
      const pSer = resolvePluginParams(plugin.paramSchema, { topology: 'series', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: false });
      const oSer = plugin.engine.computeObservables(plugin.engine.createInitialState(pSer), pSer);
      expect(oSer.totalCurrentA).toBeCloseTo(0.5, 6);
      const pPar = resolvePluginParams(plugin.paramSchema, { topology: 'parallel', emfV: 6, r1Ohm: 6, r2Ohm: 6, switchClosed: true, shortFault: false });
      const oPar = plugin.engine.computeObservables(plugin.engine.createInitialState(pPar), pPar);
      expect(oPar.totalCurrentA).toBeCloseTo(2.0, 6);
      expect(oPar.branch1CurrentA).toBeCloseTo(1.0, 6);
      expect(oPar.branch2CurrentA).toBeCloseTo(1.0, 6);
    },
  },
  'exp-j08-ohms-law': {
    forbiddenModelIds: ['tb-b3-closed-circuit-ui'],
    titleIncludes: ['欧姆定律'],
    requiredParamKeys: ['resistanceOhm', 'voltageV'],
    requiredObservableKeys: ['currentA', 'slopeAperV', 'fitSlopeAperV'],
    quantitativeCheck: (plugin) => {
      const p = resolvePluginParams(plugin.paramSchema, { resistanceOhm: 10, voltageV: 3, sampleInit: 'seeded-4pts' });
      const o = plugin.engine.computeObservables(plugin.engine.createInitialState(p), p);
      expect(o.currentA).toBeCloseTo(0.3, 6);
      expect(o.fitSlopeAperV).toBeCloseTo(0.1, 6);
    },
  },
  'exp-j09-plane-mirror': {
    forbiddenModelIds: ['builder-optics-ray'],
    titleIncludes: ['平面镜'],
    requiredParamKeys: ['objectX', 'objectY', 'mirrorAngleDeg', 'mirrorHalfLength'],
    requiredObservableKeys: ['objectDistM', 'imageDistM', 'objectImageDistM'],
    quantitativeCheck: (plugin) => {
      const p = resolvePluginParams(plugin.paramSchema, {
        objectX: -0.3,
        objectY: 0,
        mirrorAngleDeg: 0,
      });
      const s = plugin.engine.createInitialState(p);
      const obs = plugin.engine.computeObservables(s, p);
      expect(obs.objectDistM).toBeCloseTo(0.3, 6);
      expect(obs.imageDistM).toBeCloseTo(0.3, 6);
      expect(obs.objectImageDistM).toBeCloseTo(0.6, 6);
    },
  },
  'exp-j10-convex-lens': {
    titleIncludes: ['薄透镜'],
    requiredParamKeys: ['focalLengthCm', 'objectDistCm'],
    requiredObservableKeys: ['imageDistCm', 'magnification'],
    quantitativeCheck: (plugin) => {
      const pReal = resolvePluginParams(plugin.paramSchema, { mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 30 });
      const oReal = plugin.engine.computeObservables(plugin.engine.createInitialState(pReal), pReal);
      expect(oReal.imageDistCm).toBeCloseTo(60, 4);
      expect(oReal.magnification).toBeCloseTo(2, 4);
      const pVirt = resolvePluginParams(plugin.paramSchema, { mode: 'thin-lens-formula', focalLengthCm: 20, objectDistCm: 12 });
      const oVirt = plugin.engine.computeObservables(plugin.engine.createInitialState(pVirt), pVirt);
      expect(oVirt.imageDistCm).toBeCloseTo(-30, 4);
    },
  },
  'exp-c01-spring-dangle-stick': {
    forbiddenModelIds: ['comp-rigid-rolling-slip'],
    titleIncludes: ['细棒'],
    requiredParamKeys: ['massKg', 'lengthM', 'stiffnessK', 'restLengthM'],
    requiredObservableKeys: ['stickLengthM', 'torqueNm', 'totalEnergyJ', 'springExtensionM'],
  },
  'exp-c09-three-body-gravity': {
    forbiddenModelIds: ['astro-orbital-mechanics'],
    titleIncludes: ['三体'],
    requiredParamKeys: ['m1', 'm2', 'm3'],
    requiredObservableKeys: ['comX', 'comY', 'totalEnergy', 'totalAngularMomentum'],
    quantitativeCheck: (plugin) => {
      const baseP = resolvePluginParams(plugin.paramSchema, { m1: 1, m2: 1, m3: 0 });
      const heavyP = resolvePluginParams(plugin.paramSchema, { m1: 1, m2: 1, m3: 0.6 });
      let s0 = plugin.engine.createInitialState(baseP);
      let s1 = plugin.engine.createInitialState(heavyP);
      for (let i = 0; i < 60; i++) {
        s0 = plugin.engine.step(s0, baseP, 1 / 120).nextState;
        s1 = plugin.engine.step(s1, heavyP, 1 / 120).nextState;
      }
      const o0 = plugin.engine.computeObservables(s0, baseP);
      const o1 = plugin.engine.computeObservables(s1, heavyP);
      const primaryShift = Math.hypot((o1.x1 ?? 0) - (o0.x1 ?? 0), (o1.y1 ?? 0) - (o0.y1 ?? 0));
      expect(primaryShift).toBeGreaterThan(1e-3);
    },
  },
};

describe('EXPERIMENT_CATALOG & resolveStartupRoute (S5 / Review 01)', () => {
  it('contains exactly 10 junior (J01-J10) and 10 competition (C01-C10) unique experiments', () => {
    const junior = EXPERIMENT_CATALOG.filter((e) => e.track === 'junior');
    const comp = EXPERIMENT_CATALOG.filter((e) => e.track === 'competition');
    expect(junior).toHaveLength(10);
    expect(comp).toHaveLength(10);
    expect(new Set(EXPERIMENT_CATALOG.map((e) => e.id)).size).toBe(20);
    expect(junior.map((e) => e.code)).toEqual(['J01', 'J02', 'J03', 'J04', 'J05', 'J06', 'J07', 'J08', 'J09', 'J10']);
    expect(comp.map((e) => e.code)).toEqual(['C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10']);
  });

  it('maps every experiment to a real canonical model with valid presets and declared variables', () => {
    const byId = new Map(simulationPlugins.map((p) => [p.meta.id, p]));
    for (const exp of EXPERIMENT_CATALOG) {
      const plugin = byId.get(exp.modelId);
      expect(plugin, `${exp.code} missing model ${exp.modelId}`).toBeDefined();
      const presetIds = new Set(plugin!.presets.map((p) => p.id));
      expect(presetIds.has(exp.presetId), `${exp.code} missing preset ${exp.presetId}`).toBe(true);
      for (const cid of exp.comparePresetIds ?? []) {
        expect(presetIds.has(cid), `${exp.code} missing comparePreset ${cid}`).toBe(true);
      }
      const schemaKeys = new Set(plugin!.paramSchema.map((f) => f.key));
      for (const v of exp.variables) {
        expect(schemaKeys.has(v), `${exp.code} variable "${v}" missing in ${exp.modelId} paramSchema`).toBe(true);
      }
      expect(exp.question.length).toBeGreaterThan(5);
      expect(exp.steps.length).toBeGreaterThanOrEqual(2);
      expect(exp.expectedSummary.length).toBeGreaterThan(5);
      expect(exp.boundaryNote.length).toBeGreaterThan(5);
      expect(exp.variables.length).toBeGreaterThanOrEqual(1);
    }
  });

  it.each(Object.entries(SEMANTIC_CONTRACTS))(
    'enforces independent physical semantics for %s',
    (expId, contract) => {
      const exp = getExperimentById(expId);
      expect(exp, `missing experiment ${expId}`).toBeDefined();
      if (contract.forbiddenModelIds) {
        expect(contract.forbiddenModelIds).not.toContain(exp!.modelId);
      }
      const plugin = simulationPlugins.find((p) => p.meta.id === exp!.modelId);
      expect(plugin, `missing plugin ${exp!.modelId}`).toBeDefined();
      for (const word of contract.titleIncludes ?? []) {
        expect(plugin!.meta.title).toContain(word);
      }
      const paramKeys = new Set(plugin!.paramSchema.map((f) => f.key));
      for (const k of contract.requiredParamKeys ?? []) {
        expect(paramKeys.has(k), `${expId} missing param ${k} on ${exp!.modelId}`).toBe(true);
      }
      const preset = plugin!.presets.find((p) => p.id === exp!.presetId);
      expect(preset, `${expId} missing preset ${exp!.presetId}`).toBeDefined();
      const params = resolvePluginParams(plugin!.paramSchema, preset!.params);
      const state = plugin!.engine.createInitialState(params);
      const obs = plugin!.engine.computeObservables(state, params);
      for (const ok of contract.requiredObservableKeys ?? []) {
        expect(typeof obs[ok], `${expId} missing observable ${ok} on ${exp!.modelId}`).toBe('number');
      }
      contract.quantitativeCheck?.(plugin!);
    }
  );

  it('resolves ?experiment= links with deterministic V6.0 precedence and rejects invalid IDs', () => {
    expect(resolveStartupRoute('?mode=presenter&session=abc&model=foo')).toEqual({
      kind: 'presenter',
      sessionId: 'abc',
    });
    expect(
      resolveStartupRoute('?model=comp-chaos-normal-coriolis&preset=coriolis-rotating-disk&experiment=exp-c05-coriolis-frame')
    ).toEqual({
      kind: 'native',
      modelId: 'comp-chaos-normal-coriolis',
      presetId: 'coriolis-rotating-disk',
    });
    expect(resolveStartupRoute('?experiment=exp-c05-coriolis-frame&ext=ext:phet:ohms-law')).toEqual({
      kind: 'native',
      modelId: 'comp-chaos-normal-coriolis',
      presetId: 'coriolis-rotating-disk',
      experimentId: 'exp-c05-coriolis-frame',
    });
    expect(resolveStartupRoute('?ext=ext:myphysicslab:pendulum-double-pendulum')).toEqual({
      kind: 'external',
      extId: 'ext:myphysicslab:pendulum-double-pendulum',
    });
    expect(resolveStartupRoute('').kind).toBe('default');
    expect(resolveStartupRoute('?preset=foo').kind).toBe('error');
    expect(resolveStartupRoute('?model=').kind).toBe('error');
    expect(resolveStartupRoute('?experiment=').kind).toBe('error');
    expect(resolveStartupRoute('?experiment=unknown-id').kind).toBe('error');
    expect(resolveStartupRoute('?ext=').kind).toBe('error');
  });
});
