import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const matrixMod = (await import(pathToFileURL(path.resolve('scripts/v6-matrix-728.mjs')).href)) as {
  THREE_D_MODELS: Set<string>;
  evaluateThreeDCell: (id: string, td: Record<string, unknown> | null, hw: Record<string, unknown> | null) => { status: string };
  evaluateFormulaDataCell: (fd: Record<string, unknown> | null, legacyConflict: boolean, legacyReason: string | null) => { status: string };
  evaluateInteractionCell: (intRec: Record<string, unknown> | null) => { status: string } | null;
  evaluateTeachingR20Cell: (teachRec: Record<string, unknown> | null) => { status: string } | null;
};

const fdMod = (await import(pathToFileURL(path.resolve('scripts/verify-r20-formula-data.mjs')).href)) as {
  extractEqNumericValues: (tex: string) => number[];
  compareFormulaSnapshotValues: (ssr: string[], dom: string[]) => { ok: boolean; mismatches: string[] };
  validateSvgXml: (xml: string) => { ok: boolean; primitiveCount: number; reason: string | null };
  evaluateFormulaDataModel: (r: Record<string, unknown>) => { ok: boolean; failures: string[] };
};

const intMod = (await import(pathToFileURL(path.resolve('scripts/verify-r20-interaction.mjs')).href)) as {
  evaluateInteractionModel: (r: Record<string, unknown>) => { ok: boolean; failures: string[] };
};

const teachMod = (await import(pathToFileURL(path.resolve('scripts/verify-r20-teaching.mjs')).href)) as {
  evaluateTeachingModel: (r: Record<string, unknown>) => { status: string; failures: string[] };
};

const gpuMod = (await import(pathToFileURL(path.resolve('scripts/verify-hardware-gpu-60fps.mjs')).href)) as {
  evaluateGpuRound: (r: Record<string, unknown>, opts: Record<string, unknown>) => { ok: boolean; failures: string[] };
  evaluateGpuSummary: (inp: Record<string, unknown>) => { isSoftwareRenderer: boolean; hardwareGpuVerified: boolean; status: string };
};

describe('R20 canonical 6-model 3D scope & anti-spoof gates', () => {
  it('aligns THREE_D_MODELS strictly to all 6 ThreeStage models with zero obsolete IDs', () => {
    expect([...matrixMod.THREE_D_MODELS].sort()).toEqual([
      'astro-orbital-mechanics',
      'builder-composite-em-field',
      'em-3d-magnetic-fields',
      'em-induction-double-rod',
      'stse-em-devices-suite',
      'stse-tokamak-magnetic-mirror',
    ]);
    expect(matrixMod.THREE_D_MODELS.has('em-charged-particle-3d')).toBe(false);
    expect(matrixMod.THREE_D_MODELS.has('stse-magnetron-mirror-tokamak')).toBe(false);
  });

  it('keeps software-rendered 3D as NOT_RUN and rejects spoofed hardware PASS', () => {
    expect(
      matrixMod.evaluateThreeDCell(
        'builder-composite-em-field',
        { ok: true, isSoftwareRenderer: true, hardwareGpuVerified: false, rendererBackend: 'SwiftShader' },
        null
      ).status
    ).toBe('NOT_RUN');
    expect(
      matrixMod.evaluateThreeDCell(
        'builder-composite-em-field',
        { ok: true, isSoftwareRenderer: true, hardwareGpuVerified: true, rendererBackend: 'SwiftShader' },
        null
      ).status
    ).toBe('FAIL');
  });
});

describe('R20 Track B pure evaluators', () => {
  it('extracts equation numeric values without confusing subscripts or unit exponents', () => {
    expect(fdMod.extractEqNumericValues('v_1 = 9.80\\text{ m/s^2},\\ a \\approx 1.5 \\times 10^{3}')).toEqual([9.8, 1500]);
    expect(fdMod.compareFormulaSnapshotValues(['v=9.800'], ['v=9.80']).ok).toBe(true);
    expect(fdMod.compareFormulaSnapshotValues(['v=9.800'], ['v=4.20']).ok).toBe(false);
    expect(fdMod.validateSvgXml('<svg viewBox="0 0 10 10"><circle cx="1" cy="2" r="3"/></svg>').ok).toBe(true);
    expect(fdMod.validateSvgXml('<svg viewBox="0 0 10 10"><line x1="NaN" y1="0" x2="1" y2="1"/></svg>').ok).toBe(false);
  });

  it('rejects missing formula IDs, empty scope sampling, and drift', () => {
    const base = {
      expectedFormulaIds: ['f1'],
      actualFormulaIds: ['f1'],
      katexErrorCount: 0,
      hasNanInfinity: false,
      obsFinite0: true,
      snapshotOk: true,
      svgValid: true,
      scopeApplicable: true,
      scopeSampledAfterStep: true,
      scopeOverHeightPx: 60,
      errors: [],
      httpBlocked: [],
    };
    expect(fdMod.evaluateFormulaDataModel(base).ok).toBe(true);
    expect(fdMod.evaluateFormulaDataModel({ ...base, actualFormulaIds: [] }).ok).toBe(false);
    expect(fdMod.evaluateFormulaDataModel({ ...base, scopeSampledAfterStep: false }).ok).toBe(false);
    expect(fdMod.evaluateFormulaDataModel({ ...base, snapshotOk: false }).ok).toBe(false);
  });

  it('rejects frozen sliders, unresponsive handles, static unlock, and broken actions', () => {
    const base = {
      presetSetOk: true,
      coveredPresetCount: 3,
      expectedPresetCount: 3,
      paramSyncOk: true,
      paramRestoreOk: true,
      playbackStateOk: true,
      handlesDeclared: true,
      handleDragOk: true,
      actionsDeclared: true,
      actionOk: true,
      errors: [],
      httpBlocked: [],
    };
    expect(intMod.evaluateInteractionModel(base).ok).toBe(true);
    expect(intMod.evaluateInteractionModel({ ...base, paramSyncOk: false }).ok).toBe(false);
    expect(intMod.evaluateInteractionModel({ ...base, handleDragOk: false }).ok).toBe(false);
    expect(intMod.evaluateInteractionModel({ ...base, playbackStateOk: false }).ok).toBe(false);
    expect(intMod.evaluateInteractionModel({ ...base, actionOk: false }).ok).toBe(false);
  });

  it('enforces teaching quantitative tolerance and keeps uncovered models NOT_RUN', () => {
    expect(teachMod.evaluateTeachingModel({ coverageKind: 'none' }).status).toBe('NOT_RUN');
    expect(
      teachMod.evaluateTeachingModel({
        coverageKind: 'teaching-pack',
        hasPackOrExp: true,
        hasGuide4Tabs: true,
        presetMismatch: false,
        quantAssertions: [{ key: 'y', expected: 1.0, actual: 2.0, absTol: 0.01 }],
        errors: [],
        httpBlocked: [],
      }).status
    ).toBe('FAIL');
  });
});

describe('R20 hardware GPU 60 fps anti-spoof gate', () => {
  it('blocks SwiftShader from passing as real hardware and enforces p95/stall/duration gates', () => {
    const good = { wallClockMs: 10000, effectiveFps: 60.5, p95Ms: 17.5, pctOver33_33ms: 0.1, checkRealtimeRate: true, realtimeRate: 1.0 };
    expect(
      gpuMod.evaluateGpuSummary({ rendererBackend: 'ANGLE (Google SwiftShader)', claimedHardwarePass: true, rounds: [good, good, good] }).status
    ).toBe('FAIL_SOFTWARE_SPOOFED_AS_HARDWARE');
    expect(
      gpuMod.evaluateGpuSummary({ rendererBackend: 'ANGLE (NVIDIA RTX 4060)', claimedHardwarePass: false, rounds: [good, good, good] }).status
    ).toBe('PASS');
    expect(gpuMod.evaluateGpuRound({ ...good, p95Ms: 22 }, { isSoftwareRenderer: false }).ok).toBe(false);
    expect(gpuMod.evaluateGpuRound({ ...good, wallClockMs: 1500 }, { isSoftwareRenderer: false }).ok).toBe(false);
  });
});
