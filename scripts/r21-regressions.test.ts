import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseTeachingPack } from '../packages/pedagogy-schema/src/index.js';

const gpuMod = (await import(pathToFileURL(path.resolve('scripts/verify-hardware-gpu-60fps.mjs')).href)) as {
  resolveBrowserExecutable: (opts?: Record<string, unknown>) => string | undefined;
  resolveEffectiveFrames: (opts?: Record<string, unknown>) => {
    effectiveFrames: number;
    effectiveSource: string;
    simTimeFrozen: boolean;
  };
  evaluateGpuRound: (r: Record<string, unknown>, opts: Record<string, unknown>) => { ok: boolean; failures: string[] };
};

const intMod = (await import(pathToFileURL(path.resolve('scripts/verify-r20-interaction.mjs')).href)) as {
  BROWSER_DRAG_MODELS: string[];
  evaluateBrowserDragRecord: (r: Record<string, unknown>) => { ok: boolean; failures: string[] };
  evaluateBrowserDragSuite: (list: Array<Record<string, unknown>>) => { ok: boolean; v5Passed: number; canvasPassed: number; failures: string[] };
  evaluateInteractionModel: (r: Record<string, unknown>) => { ok: boolean; failures: string[] };
};

const R21_MISSING_32 = [
  'builder-mechanics-lab',
  'builder-custom-ode-lab',
  'mech-kinematics-chase',
  'mech-dynamic-equilibrium',
  'mech-constrained-velocity',
  'mech-projectile-coupling',
  'mech-vertical-circular',
  'mech-conical-turntable',
  'mech-spring-separation',
  'mech-collision-recoil',
  'astro-orbital-mechanics',
  'em-electrostatic-field',
  'em-capacitor-millikan',
  'em-ac-field-oscilloscope',
  'em-wireframe-rotation',
  'em-eddy-vortex-field',
  'em-ac-generator-rms',
  'em-transformer-grid',
  'em-3d-magnetic-fields',
  'wave-2d-ripple-fdtd',
  'optics-wave-interference',
  'thermo-piston-gas-laws',
  'thermo-cycles-kinetic-md',
  'modern-photoelectric-compton',
  'modern-rutherford-bohr',
  'modern-nuclear-recoil-decay',
  'stse-tokamak-magnetic-mirror',
  'stse-em-devices-suite',
  'stse-em-launch-regen-brake',
  'stse-gravity-assist-rendezvous',
  'exp-mechanics-error-lab',
  'exp-electrical-error-lab',
];

describe('R21-P1-01 GPU frame telemetry & headed Chrome resolution', () => {
  it('never lets 10 Hz UI telemetry throttling falsely kill real 60 fps WebGL draws', () => {
    const res = gpuMod.resolveEffectiveFrames({
      trackTime: true,
      hasGlCounter: true,
      glFramesDelta: 602,
      renderFramesDelta: 602,
      simTimeDeltaS: 10.02,
      rafCount: 602,
      uiTickDelta: 100,
    });
    expect(res.effectiveSource).toBe('webgl-submitted-frames');
    expect(res.effectiveFrames).toBe(602);
    expect(res.simTimeFrozen).toBe(false);
    expect(
      gpuMod.evaluateGpuRound(
        {
          wallClockMs: 10000,
          effectiveFps: 60.2,
          effectiveSource: res.effectiveSource,
          simTimeFrozen: res.simTimeFrozen,
          p95Ms: 17.2,
          pctOver33_33ms: 0.1,
          checkRealtimeRate: true,
          realtimeRate: 1.002,
        },
        { isSoftwareRenderer: false }
      ).ok
    ).toBe(true);
  });

  it('rejects idle fake rAF spins and frozen-physics empty redraw loops', () => {
    const idle = gpuMod.resolveEffectiveFrames({
      trackTime: true,
      hasGlCounter: true,
      glFramesDelta: 0,
      renderFramesDelta: 0,
      simTimeDeltaS: 0,
      rafCount: 600,
      uiTickDelta: 0,
    });
    expect(idle.effectiveFrames).toBe(0);
    expect(idle.simTimeFrozen).toBe(true);

    const frozen = gpuMod.resolveEffectiveFrames({
      trackTime: true,
      hasGlCounter: true,
      glFramesDelta: 600,
      renderFramesDelta: 600,
      simTimeDeltaS: 0,
      rafCount: 600,
      uiTickDelta: 0,
    });
    expect(frozen.effectiveFrames).toBe(0);
    expect(frozen.simTimeFrozen).toBe(true);
    expect(
      gpuMod.evaluateGpuRound(
        {
          wallClockMs: 10000,
          effectiveFps: 0,
          simTimeFrozen: true,
          p95Ms: 16.7,
          pctOver33_33ms: 0,
        },
        { isSoftwareRenderer: false }
      ).ok
    ).toBe(false);
  });

  it('picks full Chrome binary rather than headless_shell in --headed / hardware mode', () => {
    const exe = gpuMod.resolveBrowserExecutable({
      headed: true,
      gpuMode: 'hardware',
      envPath: '',
      existsSync: (p: string) => p.includes('chromium-1228/chrome-win64/chrome.exe') || p.includes('headless_shell'),
    });
    expect(exe).toBeTruthy();
    expect(exe).toContain('chrome-win64/chrome.exe');
    expect(exe).not.toContain('headless_shell');
  });
});

describe('R21-P1-02 real browser pointer-drag gates', () => {
  it('covers all 5 V5 SVG flagships and at least 12 legacy Canvas models', () => {
    expect(intMod.BROWSER_DRAG_MODELS.length).toBeGreaterThanOrEqual(17);
    for (const v5Id of [
      'gk-mech-instant-cut-acceleration',
      'gk-em-three-stage-combo-field',
      'gk-mech-collision-spring-energy',
      'mech-block-conveyor',
      'gk-em-particle-magnetic-boundary',
    ]) {
      expect(intMod.BROWSER_DRAG_MODELS).toContain(v5Id);
    }
  });

  it('rejects fake drags, out-of-bounds coordinates, and incomplete drag suites', () => {
    const good = {
      modelId: 'mech-block-conveyor',
      coordValid: true,
      dragged: true,
      changedKeys: ['param-blockInitialV'],
      observableChanged: true,
      errors: [],
      ok: true,
    };
    expect(intMod.evaluateBrowserDragRecord(good).ok).toBe(true);
    expect(intMod.evaluateBrowserDragRecord({ ...good, changedKeys: [] }).ok).toBe(false);
    expect(intMod.evaluateBrowserDragRecord({ ...good, coordValid: false }).ok).toBe(false);
    expect(intMod.evaluateBrowserDragRecord({ ...good, observableChanged: false }).ok).toBe(false);
    expect(intMod.evaluateBrowserDragSuite([good]).ok).toBe(false);
    expect(
      intMod.evaluateInteractionModel({
        presetSetOk: true,
        coveredPresetCount: 4,
        expectedPresetCount: 4,
        paramSyncOk: true,
        paramRestoreOk: true,
        playbackStateOk: true,
        handlesDeclared: true,
        handleDragOk: true,
        browserDragRequired: true,
        browserDragOk: false,
        actionsDeclared: false,
        actionOk: true,
        errors: [],
        httpBlocked: [],
      }).ok
    ).toBe(false);
  });
});

describe('R21 Track B teaching pack closure for all 32 formerly uncovered models', () => {
  it('provides Zod-valid teaching packs with POE, misconception, and >=2 quantitative questions each', () => {
    const packsDir = path.resolve('content/teaching-packs');
    for (const id of R21_MISSING_32) {
      const fp = path.join(packsDir, `${id}.json`);
      expect(fs.existsSync(fp), `Missing pack ${id}.json`).toBe(true);
      const pack = parseTeachingPack(JSON.parse(fs.readFileSync(fp, 'utf8')));
      expect(pack.poeWorksheets.length).toBeGreaterThanOrEqual(1);
      expect(pack.misconceptions.length).toBeGreaterThanOrEqual(1);
      expect(pack.variantQuestions.length).toBeGreaterThanOrEqual(2);
      for (const q of pack.variantQuestions) {
        expect(Object.keys(q.verification.expectedMetrics).length).toBeGreaterThanOrEqual(1);
      }
    }
    expect(fs.readdirSync(packsDir).filter((f) => f.endsWith('.json')).length).toBeGreaterThanOrEqual(80);
  });
});
