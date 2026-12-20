import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { simulationCatalog } from '@physforge/simulations/catalog';
import { MODEL_GUIDES, getModelGuide } from './modelGuides.js';
import { MODEL_GUIDE_DETAILS, getModelGuideDetail } from './modelGuideDetails.js';

describe('MODEL_GUIDES coverage for all catalog models', () => {
  it('provides non-empty structured guidance for every catalog model', () => {
    expect(simulationCatalog.length).toBeGreaterThanOrEqual(81);
    const missing: string[] = [];
    for (const entry of simulationCatalog) {
      const guide = getModelGuide(entry.meta.id);
      if (!guide) {
        missing.push(entry.meta.id);
        continue;
      }
      expect(guide.what.trim().length, `${entry.meta.id}.what`).toBeGreaterThan(15);
      expect(guide.why.trim().length, `${entry.meta.id}.why`).toBeGreaterThan(15);
      expect(guide.observe.trim().length, `${entry.meta.id}.observe`).toBeGreaterThan(15);
      expect(guide.interact.trim().length, `${entry.meta.id}.interact`).toBeGreaterThan(10);
    }
    expect(missing).toEqual([]);
  });

  it('contains no orphan model IDs outside the catalog', () => {
    const validIds = new Set(simulationCatalog.map((entry) => entry.meta.id));
    const orphans = Object.keys(MODEL_GUIDES).filter((id) => !validIds.has(id));
    expect(orphans).toEqual([]);
  });
});

describe('MODEL_GUIDE_DETAILS rich physics guide coverage & KaTeX validity', () => {
  it('provides formulas, variables, derivation steps, and classroom demo steps for every catalog model', () => {
    const missing: string[] = [];
    for (const entry of simulationCatalog) {
      const id = entry.meta.id;
      const detail = getModelGuideDetail(id);
      if (!detail) {
        missing.push(id);
        continue;
      }
      expect(detail.formulas.length, `${id}.formulas`).toBeGreaterThanOrEqual(2);
      expect(detail.variables.length, `${id}.variables`).toBeGreaterThanOrEqual(2);
      expect(detail.derivation.length, `${id}.derivation`).toBeGreaterThanOrEqual(3);
      expect(detail.demoSteps.length, `${id}.demoSteps`).toBeGreaterThanOrEqual(3);

      for (const f of detail.formulas) {
        expect(f.name.trim().length, `${id}.formula.name`).toBeGreaterThan(2);
        expect(f.condition.trim().length, `${id}.formula.condition`).toBeGreaterThan(8);
        expect(
          () => katex.renderToString(f.latex, { throwOnError: true, strict: false }),
          `${id}.formula.latex: ${f.latex}`
        ).not.toThrow();
      }

      for (const v of detail.variables) {
        expect(v.name.trim().length, `${id}.var.name`).toBeGreaterThan(1);
        expect(v.unit.trim().length, `${id}.var.unit`).toBeGreaterThan(0);
        expect(v.meaning.trim().length, `${id}.var.meaning`).toBeGreaterThan(6);
        expect(
          () => katex.renderToString(v.symbol, { throwOnError: true, strict: false }),
          `${id}.var.symbol: ${v.symbol}`
        ).not.toThrow();
      }

      for (const d of detail.derivation) {
        expect(d.title.trim().length, `${id}.derivation.title`).toBeGreaterThan(3);
        expect(d.detail.trim().length, `${id}.derivation.detail`).toBeGreaterThan(15);
        if (d.latex) {
          expect(
            () => katex.renderToString(d.latex!, { throwOnError: true, strict: false }),
            `${id}.derivation.latex: ${d.latex}`
          ).not.toThrow();
        }
      }

      for (const s of detail.demoSteps) {
        expect(s.stage.trim().length, `${id}.demo.stage`).toBeGreaterThan(1);
        expect(s.action.trim().length, `${id}.demo.action`).toBeGreaterThan(10);
      }
    }
    expect(missing).toEqual([]);
  });

  it('contains no orphan detail IDs outside the catalog', () => {
    const validIds = new Set(simulationCatalog.map((entry) => entry.meta.id));
    const orphans = Object.keys(MODEL_GUIDE_DETAILS).filter((id) => !validIds.has(id));
    expect(orphans).toEqual([]);
  });
});
