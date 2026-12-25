import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const gpuMod = (await import(pathToFileURL(path.resolve('scripts/verify-hardware-gpu-60fps.mjs')).href)) as {
  computeAlignedGlMetrics: (opts: Record<string, unknown>) => Record<string, unknown>;
  resolveEffectiveFrames: (opts: Record<string, unknown>) => {
    effectiveFrames: number;
    effectiveSource: string;
    simTimeFrozen: boolean;
  };
  evaluateGpuRound: (r: Record<string, unknown>, opts: Record<string, unknown>) => { ok: boolean; failures: string[] };
  evaluateGpuSummary: (opts: Record<string, unknown>) => {
    isSoftwareRenderer: boolean;
    hardwareGpuVerified: boolean;
    status: string;
    failures: string[];
  };
};

describe('R23-P1-01 strict >= 60.0 fps threshold & high-refresh WebGL gating', () => {
  it('strictly rejects 59.95 fps and 59.98 fps even if clockLocked60Hz is claimed', () => {
    const edge5995 = {
      alignedSpanMs: 10000,
      wallClockMs: 10000,
      effectiveFps: 59.95,
      glP95Ms: 16.67,
      glPctOver33_33ms: 0,
      rafP95Ms: 4.8,
      rafPctOver33_33ms: 0,
      effectiveSource: 'webgl-submitted-frames',
      clockLocked60Hz: true,
      simTimeFrozen: false,
      checkRealtimeRate: true,
      realtimeRate: 1.0,
    };
    const res5995 = gpuMod.evaluateGpuRound(edge5995, { isSoftwareRenderer: false });
    expect(res5995.ok).toBe(false);
    expect(res5995.failures).toContain('LOW_FPS:59.95');

    const edge600In10004 = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 1000,
      lastGlTs: 11004,
      firstGlCount: 180,
      lastGlCount: 780,
      firstRenderCount: 180,
      lastRenderCount: 780,
      firstSimTime: 3,
      lastSimTime: 13.004,
      glIntervals: Array.from({ length: 600 }, () => 16.67),
      rafIntervals: Array.from({ length: 2100 }, () => 4.76),
      rafCount: 2100,
      totalWallClockMs: 10008,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(edge600In10004.clockLocked60Hz).toBe(false);
    expect(edge600In10004.effectiveFps).toBe(59.98);
    expect(gpuMod.evaluateGpuRound(edge600In10004, { isSoftwareRenderer: false }).ok).toBe(false);
  });

  it('accepts exact 60.0 fps and unlocked high-refresh 120+ / 200+ fps hardware rounds', () => {
    const exact60 = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 0,
      lastGlTs: 10000,
      firstGlCount: 0,
      lastGlCount: 600,
      firstRenderCount: 0,
      lastRenderCount: 600,
      firstSimTime: 0,
      lastSimTime: 10.0,
      glIntervals: Array.from({ length: 600 }, () => 16.67),
      rafIntervals: Array.from({ length: 600 }, () => 16.67),
      rafCount: 600,
      totalWallClockMs: 10000,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(exact60.effectiveFps).toBe(60);
    expect(exact60.clockLocked60Hz).toBe(false);
    expect(gpuMod.evaluateGpuRound(exact60, { isSoftwareRenderer: false }).ok).toBe(true);

    const high144 = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 1000,
      lastGlTs: 11004,
      firstGlCount: 200,
      lastGlCount: 1641,
      firstRenderCount: 200,
      lastRenderCount: 1641,
      firstSimTime: 2,
      lastSimTime: 12.004,
      glIntervals: Array.from({ length: 1441 }, () => 6.94),
      rafIntervals: Array.from({ length: 1441 }, () => 6.94),
      rafCount: 1441,
      totalWallClockMs: 10008,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(high144.effectiveFps).toBeGreaterThanOrEqual(120);
    expect(high144.clockLocked60Hz).toBe(false);
    expect(
      gpuMod.evaluateGpuSummary({
        rendererBackend: 'ANGLE (NVIDIA GeForce RTX 5070 Laptop GPU Direct3D11)',
        claimedHardwarePass: false,
        rounds: [high144, high144, high144],
      }).status
    ).toBe('PASS');

    // Software rendering can NEVER claim hardware PASS even at 144 fps
    expect(
      gpuMod.evaluateGpuSummary({
        rendererBackend: 'ANGLE (Google SwiftShader)',
        claimedHardwarePass: true,
        rounds: [high144, high144, high144],
      }).status
    ).toBe('FAIL_SOFTWARE_SPOOFED_AS_HARDWARE');
  });

  it('rejects 210 Hz rAF masking GL p95 or >33.33ms stall ratio violations', () => {
    const baseHigh = gpuMod.computeAlignedGlMetrics({
      firstGlTs: 0,
      lastGlTs: 10000,
      firstGlCount: 0,
      lastGlCount: 1200,
      firstRenderCount: 0,
      lastRenderCount: 1200,
      firstSimTime: 0,
      lastSimTime: 10.0,
      glIntervals: Array.from({ length: 1200 }, () => 8.33),
      rafIntervals: Array.from({ length: 2100 }, () => 4.76),
      rafCount: 2100,
      totalWallClockMs: 10000,
      hasGlCounter: true,
      uiTickDelta: 110,
    });
    expect(gpuMod.evaluateGpuRound(baseHigh, { isSoftwareRenderer: false }).ok).toBe(true);

    const maskedP95 = { ...baseHigh, rafP95Ms: 4.8, p95Ms: 4.8, glP95Ms: 25.0 };
    expect(gpuMod.evaluateGpuRound(maskedP95, { isSoftwareRenderer: false }).ok).toBe(false);

    const maskedOver33 = { ...baseHigh, rafPctOver33_33ms: 0, pctOver33_33ms: 0, glPctOver33_33ms: 1.25 };
    expect(gpuMod.evaluateGpuRound(maskedOver33, { isSoftwareRenderer: false }).ok).toBe(false);
  });

  it('rejects idle rAF spins and frozen-physics empty redraws at high refresh', () => {
    const idle = gpuMod.resolveEffectiveFrames({
      trackTime: true,
      hasGlCounter: true,
      glFramesDelta: 0,
      renderFramesDelta: 0,
      simTimeDeltaS: 0,
      rafCount: 2100,
      uiTickDelta: 0,
    });
    expect(idle.effectiveFrames).toBe(0);
    expect(idle.simTimeFrozen).toBe(true);
    expect(
      gpuMod.evaluateGpuRound(
        {
          alignedSpanMs: 10000,
          effectiveFps: 0,
          glP95Ms: 4.8,
          glPctOver33_33ms: 0,
          simTimeFrozen: idle.simTimeFrozen,
        },
        { isSoftwareRenderer: false }
      ).ok
    ).toBe(false);

    const frozen = gpuMod.resolveEffectiveFrames({
      trackTime: true,
      hasGlCounter: true,
      glFramesDelta: 2100,
      renderFramesDelta: 2100,
      simTimeDeltaS: 0,
      rafCount: 2100,
      uiTickDelta: 0,
    });
    expect(frozen.effectiveFrames).toBe(0);
    expect(frozen.simTimeFrozen).toBe(true);
    expect(
      gpuMod.evaluateGpuRound(
        {
          alignedSpanMs: 10000,
          effectiveFps: 0,
          glP95Ms: 4.8,
          glPctOver33_33ms: 0,
          simTimeFrozen: frozen.simTimeFrozen,
        },
        { isSoftwareRenderer: false }
      ).ok
    ).toBe(false);
  });
});
