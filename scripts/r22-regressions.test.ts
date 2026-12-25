import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const gpuMod = (await import(pathToFileURL(path.resolve('scripts/verify-hardware-gpu-60fps.mjs')).href)) as {
  computeAlignedGlMetrics: (opts: Record<string, unknown>) => Record<string, unknown>;
  evaluateGpuRound: (r: Record<string, unknown>, opts: Record<string, unknown>) => { ok: boolean; failures: string[] };
};

const cpMod = (await import(pathToFileURL(path.resolve('scripts/verify-r22-classroom-presentation.mjs')).href)) as {
  evaluateClassroomPresentationRecord: (r: Record<string, unknown>) => { ok: boolean; failures: string[] };
};

const matrixMod = (await import(pathToFileURL(path.resolve('scripts/v6-matrix-728.mjs')).href)) as {
  evaluateClassroomPresentationCell: (cpRec: Record<string, unknown> | null, cpReport: Record<string, unknown> | null) => { status: string; evidence: string };
};

describe('R22-P1-01 WebGL frame interval metrology & aligned window ruling', () => {
  it('computes latency strictly from WebGL submitted intervals and rejects 210 Hz rAF masking', () => {
    const metrics = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 1000,
      lastGlTs: 11000,
      firstGlCount: 180,
      lastGlCount: 780,
      firstRenderCount: 180,
      lastRenderCount: 780,
      firstSimTime: 3,
      lastSimTime: 13,
      glIntervals: Array.from({ length: 600 }, () => 16.67),
      rafIntervals: Array.from({ length: 2100 }, () => 4.76),
      rafCount: 2100,
      totalWallClockMs: 10008,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(metrics.glFramesDelta).toBe(600);
    expect(metrics.alignedSpanMs).toBe(10000);
    expect(metrics.effectiveFps).toBeGreaterThanOrEqual(60);
    expect(metrics.clockLocked60Hz).toBe(false);
    expect(metrics.glP95Ms).toBe(16.67);
    expect(metrics.rafP95Ms).toBe(4.76);
    expect(gpuMod.evaluateGpuRound(metrics, { isSoftwareRenderer: false }).ok).toBe(true);

    // 210 Hz rAF looks crisp (4.9 ms) while actual WebGL submission stalls at 28 ms -> MUST fail
    expect(
      gpuMod.evaluateGpuRound(
        {
          ...metrics,
          rafP95Ms: 4.9,
          p95Ms: 4.9,
          glP95Ms: 28,
          glPctOver33_33ms: 0.2,
        },
        { isSoftwareRenderer: false }
      ).ok
    ).toBe(false);

    // GL >33.33ms stall ratio >1% MUST fail even when rAF reports 0%
    expect(
      gpuMod.evaluateGpuRound(
        {
          ...metrics,
          rafPctOver33_33ms: 0,
          pctOver33_33ms: 0,
          glP95Ms: 17.5,
          glPctOver33_33ms: 1.5,
        },
        { isSoftwareRenderer: false }
      ).ok
    ).toBe(false);
  });

  it('rejects real frame drop (59.68 fps) and sub-60 edge (59.98 fps) under strict >= 60.0 fps ruling', () => {
    const sub60Edge = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 1000,
      lastGlTs: 11004,
      firstGlCount: 180,
      lastGlCount: 780,
      firstRenderCount: 180,
      lastRenderCount: 780,
      firstSimTime: 3,
      lastSimTime: 13,
      glIntervals: Array.from({ length: 600 }, () => 16.67),
      rafIntervals: Array.from({ length: 2100 }, () => 4.76),
      rafCount: 2100,
      totalWallClockMs: 10008,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(sub60Edge.effectiveFps).toBe(59.98);
    expect(gpuMod.evaluateGpuRound(sub60Edge, { isSoftwareRenderer: false }).ok).toBe(false);

    const drop = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 0,
      lastGlTs: 10002.6,
      firstGlCount: 0,
      lastGlCount: 597,
      firstRenderCount: 0,
      lastRenderCount: 597,
      firstSimTime: 0,
      lastSimTime: 9.9958,
      glIntervals: [...Array.from({ length: 596 }, () => 16.67), 33.4],
      rafIntervals: Array.from({ length: 2088 }, () => 4.8),
      rafCount: 2088,
      totalWallClockMs: 10002.6,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(drop.effectiveFps).toBe(59.68);
    expect(gpuMod.evaluateGpuRound(drop, { isSoftwareRenderer: false }).ok).toBe(false);
  });
});

describe('R22-P2-01 classroom presentation evaluator & matrix sign-off guard', () => {
  const baseGood = {
    modelId: 'em-induction-double-rod',
    fullscreenEntered: true,
    topbarHiddenInFullscreen: true,
    rightPanelHiddenInFullscreen: true,
    stageExpanded: true,
    formulaClippedInChalkboard: false,
    formulaClippedInProjector: false,
    projectorThemeApplied: true,
    toolsEntryReachable: true,
    toolCycleRequired: true,
    toolCycleOk: true,
    toolCycleFailures: [],
    exitRestoredTopbar: true,
    exitRestoredRightPanel: true,
    exitClearedFullscreenChrome: true,
    exitRestoredTheme: true,
    exitResidualOverlay: false,
    errors: [],
    httpBlocked: [],
  };

  it('intercepts all five negative classroom presentation failure classes', () => {
    expect(cpMod.evaluateClassroomPresentationRecord(baseGood).ok).toBe(true);
    expect(cpMod.evaluateClassroomPresentationRecord({ ...baseGood, topbarHiddenInFullscreen: false }).ok).toBe(false);
    expect(cpMod.evaluateClassroomPresentationRecord({ ...baseGood, projectorThemeApplied: false }).ok).toBe(false);
    expect(cpMod.evaluateClassroomPresentationRecord({ ...baseGood, formulaClippedInChalkboard: true }).ok).toBe(false);
    expect(cpMod.evaluateClassroomPresentationRecord({ ...baseGood, toolsEntryReachable: false }).ok).toBe(false);
    expect(cpMod.evaluateClassroomPresentationRecord({ ...baseGood, exitResidualOverlay: true }).ok).toBe(false);
  });

  it('keeps 课堂展示 NOT_RUN even when automation passes 93/93 until human flagship review', () => {
    const passAuto = matrixMod.evaluateClassroomPresentationCell(
      { ok: true, toolCycleRequired: true },
      { passedModels: 93, models: 93 }
    );
    expect(passAuto.status).toBe('NOT_RUN');
    expect(passAuto.evidence).toContain('93/93');
    expect(
      matrixMod.evaluateClassroomPresentationCell(
        { ok: false, failures: ['FORMULA_OVERLAY_CLIPPED'] },
        { passedModels: 92, models: 93 }
      ).status
    ).toBe('FAIL');
  });
});
