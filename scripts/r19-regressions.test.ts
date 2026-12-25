import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolvePluginParams } from '../packages/sim-sdk/src/index.js';
import { modernRutherfordBohrPlugin } from '../simulations/modern-rutherford-bohr/plugin.js';
import { rutherfordBohrPresets } from '../simulations/modern-rutherford-bohr/presets.js';
import { stseGravityAssistRendezvousPlugin } from '../simulations/stse-gravity-assist-rendezvous/plugin.js';
import { gravityAssistPresets } from '../simulations/stse-gravity-assist-rendezvous/presets.js';
import { thermoPvCyclePlugin } from '../simulations/gk-thermo-pv-cycle-work/plugin.js';

interface GraphAnalysis {
  moduleCount: number;
  simDirs: string[];
  dedicatedDeps: string[];
  leaks: string[];
}

const graphModUrl = pathToFileURL(path.resolve('apps/singlefile-exporter/module-graph.mjs')).href;
const { analyzeModuleGraph, budgetForModel } = (await import(graphModUrl)) as {
  analyzeModuleGraph: (input: {
    modelId: string;
    moduleIds: string[];
    bytes: number;
    budget?: number;
  }) => GraphAnalysis;
  budgetForModel: (modelId: string) => number;
};

const r18OfflineModUrl = pathToFileURL(path.resolve('scripts/verify-r18-new10-offline.mjs')).href;
const { evaluateB4CollisionRun, evaluateB4AtwoodSpring, evaluateStaticParamEdit } = (await import(r18OfflineModUrl)) as {
  evaluateB4CollisionRun: (input: {
    before: Record<string, number> | null;
    after: Record<string, number> | null;
    reset: Record<string, number> | null;
  }) => { ok: boolean; failures: string[] };
  evaluateB4AtwoodSpring: (input: {
    atwood: Record<string, number> | null;
    spring: Record<string, number> | null;
  }) => { ok: boolean; failures: string[] };
  evaluateStaticParamEdit: (input: {
    before: { formulas: string[]; rendered: Record<string, unknown> } | null;
    after: { formulas: string[]; rendered: Record<string, unknown> } | null;
    editedKey: string;
  }) => { changed: boolean; changedBy: string[]; reason: string };
};

describe('R19 singlefile module-graph analyzer & leak gates', () => {
  it('rejects empty module graphs instead of silently passing', () => {
    const res = analyzeModuleGraph({
      modelId: 'thermo-piston-gas-laws',
      moduleIds: [],
      bytes: 1_000_000,
    });
    expect(res.moduleCount).toBe(0);
    expect(res.leaks).toContain('empty-module-graph');
  });

  it('rejects cross-model simulation imports and disallowed heavy dependencies', () => {
    const cross = analyzeModuleGraph({
      modelId: 'thermo-piston-gas-laws',
      moduleIds: [
        'D:/repo/simulations/thermo-piston-gas-laws/plugin.ts',
        'D:/repo/simulations/mech-conical-turntable/scopeStyle.ts',
        'D:/repo/node_modules/three/build/three.module.js',
        'D:/repo/node_modules/@excalidraw/excalidraw/index.js',
        'D:/repo/node_modules/papaparse/papaparse.min.js',
        'D:/repo/node_modules/@dimforge/rapier2d-compat/rapier.mjs',
        'D:/repo/node_modules/mathjs/lib/esm/index.js',
      ],
      bytes: 1_000_000,
    });
    expect(cross.leaks).toEqual(
      expect.arrayContaining([
        'cross-model-sim:mech-conical-turntable',
        'three',
        'excalidraw',
        'papaparse',
        'rapier2d-compat',
        'mathjs',
      ])
    );
  });

  it('allows dedicated deps only for B4 (rapier2d-compat) and B5 (mathjs), and enforces SVG 1.8 MB budget', () => {
    const b4 = analyzeModuleGraph({
      modelId: 'builder-mechanics-lab',
      moduleIds: [
        'D:/repo/simulations/mech-free-sandbox/plugin.ts',
        'D:/repo/node_modules/@dimforge/rapier2d-compat/rapier.mjs',
      ],
      bytes: 2_413_230,
    });
    expect(b4.leaks).toEqual([]);
    expect(b4.dedicatedDeps).toEqual(['rapier2d-compat']);

    const b5 = analyzeModuleGraph({
      modelId: 'builder-custom-ode-lab',
      moduleIds: [
        'D:/repo/simulations/builder-custom-ode-lab/plugin.ts',
        'D:/repo/node_modules/mathjs/lib/esm/index.js',
      ],
      bytes: 2_122_207,
    });
    expect(b5.leaks).toEqual([]);
    expect(b5.dedicatedDeps).toEqual(['mathjs']);

    expect(budgetForModel('gk-em-three-stage-combo-field')).toBe(1_800_000);
    const svgOver = analyzeModuleGraph({
      modelId: 'gk-em-three-stage-combo-field',
      moduleIds: ['D:/repo/simulations/gk-em-three-stage-combo-field/plugin.ts'],
      bytes: 1_800_001,
    });
    expect(svgOver.leaks).toContain('oversize:1800001>=1800000');
  });
});

describe('R19 hardened verify-r18-new10 assertions', () => {
  const before = { t: 0, totalMomentumX: 2.6, primaryVx: 2.6, secondaryVx: 0 };
  const after = { t: 1.0833, totalMomentumX: 2.599, primaryVx: 0.002, secondaryVx: 2.597 };
  const reset = { t: 0, totalMomentumX: 2.6, primaryVx: 2.6, secondaryVx: 0 };

  it('rejects pre-collision ticks, momentum drift, missing velocity exchange, and bad reset', () => {
    expect(evaluateB4CollisionRun({ before, after, reset }).ok).toBe(true);
    expect(evaluateB4CollisionRun({ before, after: { ...after, t: 0.1 }, reset }).ok).toBe(false);
    expect(evaluateB4CollisionRun({ before, after: { ...after, totalMomentumX: 1.5 }, reset }).ok).toBe(false);
    expect(evaluateB4CollisionRun({ before, after: { ...after, primaryVx: 2.6, secondaryVx: 0 }, reset }).ok).toBe(false);
    expect(evaluateB4CollisionRun({ before, after, reset: { ...reset, t: 0.02 } }).ok).toBe(false);
  });

  it('enforces Atwood tension/halt idempotence and spring mechanical energy conservation', () => {
    const tExact = (2 * 1 * 2 * 9.8) / 3;
    const atwood = { constraintTensionN: tExact, atwoodAtLimit: 1, tAfterHalt: 0.69, tAfterExtraStep: 0.69 };
    const spring = { e0: 15.625, e1: 15.625, x0: 0.8, x1: -1.1 };
    expect(evaluateB4AtwoodSpring({ atwood, spring }).ok).toBe(true);
    expect(evaluateB4AtwoodSpring({ atwood: { ...atwood, tAfterExtraStep: 0.72 }, spring }).ok).toBe(false);
    expect(evaluateB4AtwoodSpring({ atwood, spring: { ...spring, e1: 14.5 } }).ok).toBe(false);
  });

  it('rejects static edits where only the edited slider key changed while physical observables froze', () => {
    expect(
      evaluateStaticParamEdit({
        editedKey: 'pressure',
        before: { formulas: ['T=300K'], rendered: { pressure: 1, vL: 2 } },
        after: { formulas: ['T=300K'], rendered: { pressure: 2, vL: 2 } },
      }).changed
    ).toBe(false);
    expect(
      evaluateStaticParamEdit({
        editedKey: 'pressure',
        before: { formulas: ['T=300K'], rendered: { pressure: 1, vL: 2 } },
        after: { formulas: ['T=600K'], rendered: { pressure: 2, vL: 2 } },
      }).changed
    ).toBe(true);
  });
});

describe('R19 P2 label-touch fixes contract', () => {
  it('moves Rutherford scalar anchors away from legend and +Ze nucleus label while preserving keys', () => {
    const p = resolvePluginParams(modernRutherfordBohrPlugin.paramSchema, rutherfordBohrPresets[0]!.params);
    const groups = modernRutherfordBohrPlugin.getDirectScalarGroups!(p);
    expect(groups.find((g) => g.id === 'n02-rutherford-alpha')?.position.y).toBeGreaterThan(1.7);
    expect(groups.find((g) => g.id === 'n02-rutherford-target')?.position.y).toBeLessThan(-0.6);
  });

  it('keeps gravity-assist planet anchor contract intact and pv-cycle plugin finite', () => {
    const gp = resolvePluginParams(stseGravityAssistRendezvousPlugin.paramSchema, gravityAssistPresets[0]!.params);
    const gGroups = stseGravityAssistRendezvousPlugin.getDirectScalarGroups!(gp);
    expect(gGroups[0]?.position).toEqual({ x: gp.planetOrbitRadius, y: 0 });
    expect(thermoPvCyclePlugin.presets.length).toBeGreaterThanOrEqual(4);
  });
});
