import {
  resolvePluginParams,
  worldToScreen,
  type ForceVectorItem,
  type ParamRecord,
  type SimulationPluginV2,
  type Viewport,
} from '@physforge/sim-sdk';
import { describe, expect, it } from 'vitest';
import { loadSimulationById, simulationCatalog } from './catalog.js';
import { getModelTrackInfo } from './modelTracks.js';
import { textbookCatalogEntries } from './textbookCatalog.js';
import { textbookPlugins } from './textbookRegistry.js';

interface CanvasPoint {
  x: number;
  y: number;
}

function makeRecordingContext(): { ctx: CanvasRenderingContext2D; points: CanvasPoint[] } {
  const points: CanvasPoint[] = [];
  let tx = 0;
  let ty = 0;
  const stack: Array<[number, number]> = [];
  const push = (x: unknown, y: unknown) => {
    if (typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)) {
      points.push({ x: x + tx, y: y + ty });
    }
  };
  const noop = () => {};
  const ctx = {
    save: () => stack.push([tx, ty]),
    restore: () => {
      const prev = stack.pop();
      if (prev) {
        tx = prev[0];
        ty = prev[1];
      }
    },
    beginPath: noop,
    closePath: noop,
    stroke: noop,
    fill: noop,
    clip: noop,
    setLineDash: noop,
    setTransform: noop,
    translate: (dx: number, dy: number) => {
      if (Number.isFinite(dx) && Number.isFinite(dy)) {
        tx += dx;
        ty += dy;
      }
    },
    rotate: noop,
    scale: noop,
    clearRect: noop,
    measureText: (t: string) => ({ width: t.length * 7 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    moveTo: (x: number, y: number) => push(x, y),
    lineTo: (x: number, y: number) => push(x, y),
    quadraticCurveTo: (_cx: number, _cy: number, x: number, y: number) => push(x, y),
    bezierCurveTo: (_c1x: number, _c1y: number, _c2x: number, _c2y: number, x: number, y: number) => push(x, y),
    arcTo: (_x1: number, _y1: number, x2: number, y2: number) => push(x2, y2),
    arc: (x: number, y: number) => push(x, y),
    ellipse: (x: number, y: number) => push(x, y),
    rect: (x: number, y: number) => push(x, y),
    roundRect: (x: number, y: number) => push(x, y),
    fillRect: (x: number, y: number) => push(x, y),
    strokeRect: (x: number, y: number) => push(x, y),
    fillText: (_t: string, x: number, y: number) => push(x, y),
    strokeText: (_t: string, x: number, y: number) => push(x, y),
  } as unknown as CanvasRenderingContext2D;
  return { ctx, points };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

describe('Textbook & Gaokao new-model strict contract gate (textbookCatalog / textbookRegistry)', () => {
  it('keeps textbookCatalogEntries 1:1 synced with textbookPlugins, simulationCatalog, dynamic loaders and track map', async () => {
    expect(textbookCatalogEntries.length).toBeGreaterThanOrEqual(1);
    expect(textbookCatalogEntries.length).toBe(textbookPlugins.length);

    for (const plugin of textbookPlugins) {
      const tbEntry = textbookCatalogEntries.find((c) => c.meta.id === plugin.meta.id);
      expect(tbEntry, `${plugin.meta.id} missing in textbookCatalogEntries`).toBeDefined();
      expect(tbEntry!.meta).toEqual(plugin.meta);

      const globalEntry = simulationCatalog.find((c) => c.meta.id === plugin.meta.id);
      expect(globalEntry, `${plugin.meta.id} missing in global simulationCatalog`).toBeDefined();
      expect(globalEntry!.meta).toEqual(plugin.meta);

      const loaded = await loadSimulationById(plugin.meta.id);
      expect(loaded, `${plugin.meta.id} failed dynamic loadSimulationById`).toBeDefined();
      expect(loaded!.meta.id).toBe(plugin.meta.id);

      const trackInfo = getModelTrackInfo(plugin.meta);
      expect(['textbook', 'gaokao']).toContain(trackInfo.track);
      expect(trackInfo.bookOrder).toBeGreaterThanOrEqual(1);
      expect(trackInfo.bookOrder).toBeLessThanOrEqual(9);
    }
  });

  it.each(textbookCatalogEntries.map((c) => [c.meta.id, c.meta.title]))(
    'passes full physics, invariant, DiagramIR, pan/zoom & control-handle contract for %s (%s)',
    async (modelId) => {
      const loaded = await loadSimulationById(modelId);
      expect(loaded).toBeDefined();
      const plugin = loaded as SimulationPluginV2<ParamRecord, unknown>;

      expect(plugin.presets.length, `${modelId} must define at least 3 classroom presets`).toBeGreaterThanOrEqual(3);
      expect(typeof plugin.getControlHandles, `${modelId} must implement getControlHandles`).toBe('function');
      expect(typeof plugin.getDirectScalarGroups, `${modelId} must implement getDirectScalarGroups`).toBe('function');
      expect(typeof plugin.formatFormulas, `${modelId} must implement formatFormulas`).toBe('function');
      expect(typeof plugin.exportDiagramIR, `${modelId} must implement exportDiagramIR`).toBe('function');
      expect(plugin.telemetryChannels.length, `${modelId} must expose telemetryChannels`).toBeGreaterThanOrEqual(2);

      const schemaKeys = new Set(plugin.paramSchema.map((f) => f.key));
      const layerIds = new Set(plugin.layers.map((l) => l.id));
      let testedHandle = false;
      let testedHitSegment = false;
      let testedScalarGroup = false;
      for (const preset of plugin.presets) {
        const params = resolvePluginParams(plugin.paramSchema, preset.params);
        const init = plugin.engine.createInitialState(params);
        let state = init;
        for (let i = 0; i < 6; i++) {
          state = plugin.engine.step(state, params, 0.02).nextState;
        }

        // 1. Finite observables
        const obs = plugin.engine.computeObservables(state, params);
        expect(Object.keys(obs).length).toBeGreaterThan(0);
        for (const [key, val] of Object.entries(obs)) {
          expect(Number.isFinite(val), `${modelId}/${preset.id} non-finite observable ${key}=${val}`).toBe(true);
        }

        // 2. Invariants
        if (plugin.engine.checkInvariants) {
          for (const inv of plugin.engine.checkInvariants(state, init, params)) {
            expect(inv.passed, `${modelId}/${preset.id} invariant failed: ${inv.name}`).toBe(true);
          }
        }

        // 3. Formulas & DiagramIR
        const formulas = plugin.formatFormulas!(state, params);
        expect(formulas.length, `${modelId}/${preset.id} empty formulas`).toBeGreaterThan(0);
        const ir = plugin.exportDiagramIR!(state, params);
        expect(ir.primitives.length, `${modelId}/${preset.id} empty DiagramIR`).toBeGreaterThan(0);

        // 4. Control handles usable, include physical hitSegment & produce finite next step
        const handles = plugin.getControlHandles!(state, params);
        if (handles.length > 0) {
          testedHandle = true;
          for (const handle of handles) {
            expect(handle.id.trim().length).toBeGreaterThan(0);
            expect(handle.label.trim().length).toBeGreaterThan(0);
            expect(Number.isFinite(handle.position.x) && Number.isFinite(handle.position.y)).toBe(true);
            if (handle.hitSegment) {
              testedHitSegment = true;
              expect(
                Number.isFinite(handle.hitSegment.from.x) &&
                  Number.isFinite(handle.hitSegment.from.y) &&
                  Number.isFinite(handle.hitSegment.to.x) &&
                  Number.isFinite(handle.hitSegment.to.y),
                `${modelId} handle ${handle.id} non-finite hitSegment`
              ).toBe(true);
            }
            const patch = handle.onDrag({ x: handle.position.x + 0.35, y: handle.position.y + 0.25 });
            expect(Object.keys(patch).length, `${modelId} handle ${handle.id} returned empty patch`).toBeGreaterThan(0);
            const nextParams = resolvePluginParams(plugin.paramSchema, { ...params, ...patch });
            const nextInit = plugin.engine.createInitialState(nextParams);
            const nextStep = plugin.engine.step(nextInit, nextParams, 1 / 60).nextState;
            const nextObs = plugin.engine.computeObservables(nextStep, nextParams);
            for (const [k, v] of Object.entries(nextObs)) {
              expect(Number.isFinite(v), `${modelId} handle ${handle.id} non-finite ${k}`).toBe(true);
            }
          }
        }

        // 4b. DirectScalarGroups contract (valid anchor, schema keys & existing requiredLayer)
        const scalarGroups = plugin.getDirectScalarGroups!(params);
        if (scalarGroups.length > 0) {
          testedScalarGroup = true;
          for (const g of scalarGroups) {
            expect(g.id.trim().length, `${modelId} empty scalar group id`).toBeGreaterThan(0);
            expect(g.label.trim().length, `${modelId} empty scalar group label`).toBeGreaterThan(0);
            expect(Number.isFinite(g.position.x) && Number.isFinite(g.position.y), `${modelId} scalar group ${g.id} non-finite position`).toBe(true);
            expect(g.keys.length, `${modelId} scalar group ${g.id} has empty keys`).toBeGreaterThan(0);
            for (const k of g.keys) {
              expect(schemaKeys.has(k), `${modelId} scalar group ${g.id} unknown param key ${k}`).toBe(true);
            }
            expect(layerIds.has(g.requiredLayer), `${modelId} scalar group ${g.id} unknown layer ${g.requiredLayer}`).toBe(true);
          }
        }

        // 5. Force vectors if implemented
        if (plugin.getForceVectors) {
          const vectors: ForceVectorItem[] = plugin.getForceVectors(state, params);
          for (const vec of vectors) {
            expect(Number.isFinite(vec.origin.x) && Number.isFinite(vec.origin.y)).toBe(true);
            expect(Number.isFinite(vec.force.x) && Number.isFinite(vec.force.y)).toBe(true);
          }
        }
      }
      expect(testedHandle, `${modelId} returned no control handles across all presets`).toBe(true);
      expect(testedHitSegment, `${modelId} must expose at least one physical hitSegment handle`).toBe(true);
      expect(testedScalarGroup, `${modelId} must expose at least one DirectScalarGroup`).toBe(true);

      // 6. Coordinate pan/zoom alignment on both chalkboard and projector themes
      const firstParams = resolvePluginParams(plugin.paramSchema, plugin.presets[0]!.params);
      const firstState = plugin.engine.createInitialState(firstParams);
      const layerSet = new Set(plugin.layers.filter((l) => l.defaultVisible).map((l) => l.id));
      const baseVp: Viewport = { width: 960, height: 540, dpr: 1, scale: 1, offsetX: 0, offsetY: 0, theme: 'chalkboard' };
      const panX = 140;
      const panY = -85;
      const panVp: Viewport = { ...baseVp, offsetX: panX, offsetY: panY, theme: 'projector' };

      const baseRec = makeRecordingContext();
      const panRec = makeRecordingContext();
      plugin.renderCanvas(baseRec.ctx, firstState, firstParams, baseVp, layerSet);
      plugin.renderCanvas(panRec.ctx, firstState, firstParams, panVp, layerSet);

      expect(baseRec.points.length, `${modelId} drew no canvas primitives`).toBeGreaterThan(8);
      const count = Math.min(baseRec.points.length, panRec.points.length);
      const dxs: number[] = [];
      const dys: number[] = [];
      for (let i = 0; i < count; i++) {
        dxs.push(panRec.points[i]!.x - baseRec.points[i]!.x);
        dys.push(panRec.points[i]!.y - baseRec.points[i]!.y);
      }
      expect(Math.abs(median(dxs) - panX), `${modelId} panX mismatch`).toBeLessThan(12);
      expect(Math.abs(median(dys) - panY), `${modelId} panY mismatch`).toBeLessThan(12);

      // Sanity check worldToScreen consistency
      const p0 = worldToScreen(0, 0, baseVp);
      const p1 = worldToScreen(0, 0, panVp);
      expect(p1.x - p0.x).toBeCloseTo(panX, 5);
      expect(p1.y - p0.y).toBeCloseTo(panY, 5);
    }
  );
});
