import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  e10FluxCoreMaterial,
  e10FluxHaloMaterial,
} from '../apps/web/src/stage/spatialMaterials.js';

describe('R24 visual polish & frozen asset invariants', () => {
  it('keeps apps/web/src/index.css strictly frozen', () => {
    const hash = execFileSync('git', ['hash-object', 'apps/web/src/index.css'], {
      encoding: 'utf8',
    }).trim();
    expect(hash).toBe('26790f989ced6018e1541347b59ad3a13c541674');
  });

  it('keeps R22/R23 single-file slices CSV count at 93 (when local artifacts exist) and untouched e10PoseClock', () => {
    expect(fs.existsSync('apps/web/src/stage/e10PoseClock.ts')).toBe(true);
    expect(fs.existsSync('apps/web/src/stage/e10PoseClock.test.ts')).toBe(true);
    expect(fs.existsSync('apps/singlefile-exporter/export.mjs')).toBe(true);
    expect(fs.existsSync('scripts/export-all-slices.mjs')).toBe(true);
    const r22Csv = path.resolve('artifacts/v6/writer-r22-20261224-1724/slices.csv');
    const r23Csv = path.resolve('artifacts/v6/writer-r23-20261224-1912/slices.csv');
    if (fs.existsSync(r22Csv) && fs.existsSync(r23Csv)) {
      const parseRows = (p: string) =>
        fs
          .readFileSync(p, 'utf8')
          .trim()
          .split(/\r?\n/)
          .slice(1)
          .map((line) => {
            const cols = line.split(',').map((c) => c.replace(/^"|"$/g, ''));
            return { file: path.basename(cols[0] ?? ''), bytes: cols[1], sha256: cols[2] };
          });
      const r22Rows = parseRows(r22Csv);
      const r23Rows = parseRows(r23Csv);
      expect(r22Rows).toHaveLength(93);
      expect(r23Rows).toHaveLength(93);
      expect(r23Rows).toEqual(r22Rows);
    }
  });

  it('narrows e10-legend-stack and lifts e10-local-helical-hero formula scale in v6-workbench-layout.css', () => {
    const css = fs.readFileSync('apps/web/src/v6-workbench-layout.css', 'utf8');
    expect(css).not.toContain('width: calc(100% - 344px)');
    expect(css).toContain('width: fit-content;');
    expect(css).toContain('max-width: min(440px, 34vw);');
    expect(css).toContain('left: 16px;');
    expect(css).toContain('[data-e10-compact-hero="true"] [data-testid="e10-legend-stack"]');
    expect(css).toContain('clamp(28px, calc(24 * var(--pf-ref-unit)), 36px)');
    expect(css).toContain('width: min(340px, 25vw);');
    expect(css).toContain('@media (min-width: 1200px) and (min-height: 780px) and (orientation: landscape)');
  });

  it('converges context outer return field lines while keeping meridian > context contrast', () => {
    const mCore = e10FluxCoreMaterial(true, 'meridian');
    const cCore = e10FluxCoreMaterial(true, 'context');
    const mHalo = e10FluxHaloMaterial('meridian');
    const cHalo = e10FluxHaloMaterial('context');
    try {
      expect(mCore.opacity).toBeGreaterThan(cCore.opacity * 3);
      expect(cCore.opacity).toBeGreaterThan(0.2);
      expect(cCore.opacity).toBeLessThanOrEqual(0.22);
      expect(cHalo.opacity).toBeGreaterThan(0);
      expect(cHalo.opacity).toBeLessThanOrEqual(0.02);
      expect(mHalo.opacity).toBeGreaterThan(cHalo.opacity * 10);
    } finally {
      mCore.dispose();
      cCore.dispose();
      mHalo.dispose();
      cHalo.dispose();
    }
  });
});
