import { describe, expect, it } from 'vitest';
import {
  resolvePluginParams,
  worldToScreen,
  type ControlHandle,
  type ParamRecord,
  type SimulationPluginV2,
  type Viewport
} from '@physforge/sim-sdk';
import { loadSimulationById, simulationCatalog } from './catalog.js';

interface RecordedGeometry {
  worldXs: number[];
  worldYs: number[];
  points: Array<{ x: number; y: number }>;
  labelPlateCount?: number;
}

type Transform = [number, number, number, number, number, number];

function createSpyContext(vp: Viewport, out: RecordedGeometry, separateLabelPlates = false): CanvasRenderingContext2D {
  const stack: Transform[] = [];
  let transform: Transform = [1, 0, 0, 1, 0, 0];
  // M04 paints CSS-pixel rounded label plates after world geometry. They are
  // allowed to reflow independently of the camera, so they must not enter
  // index-matched world-coordinate statistics. Recognize only a closed,
  // four-corner quadratic path filled immediately before its centered text.
  let pathStart = 0, cornerCount = 0, pathClosed = false;
  let filledPlate: { start: number; end: number } | null = null;

  const point = (x: number, y: number): void => {
    const [a, b, c, d, e, f] = transform;
    const sx = a * x + c * y + e;
    const sy = b * x + d * y + f;
    expect(Number.isFinite(sx) && Number.isFinite(sy)).toBe(true);
    out.worldXs.push(sx);
    out.worldYs.push(sy);
    out.points.push({ x: sx, y: sy });
  };
  const multiply = (next: Transform): void => {
    const [a, b, c, d, e, f] = transform;
    const [na, nb, nc, nd, ne, nf] = next;
    transform = [
      a * na + c * nb,
      b * na + d * nb,
      a * nc + c * nd,
      b * nc + d * nd,
      a * ne + c * nf + e,
      b * ne + d * nf + f
    ];
  };
  const addRect = (x: number, y: number, width: number, height: number): void => {
    if (width >= vp.width * 0.9 && height >= vp.height * 0.9) return;
    point(x, y);
    point(x + width, y);
    point(x, y + height);
    point(x + width, y + height);
  };
  const gradientStub = { addColorStop: () => undefined };
  const spy = {
    save: () => stack.push([...transform]),
    restore: () => { transform = stack.pop() ?? [1, 0, 0, 1, 0, 0]; },
    translate: (x: number, y: number) => multiply([1, 0, 0, 1, x, y]),
    rotate: (angle: number) => multiply([Math.cos(angle), Math.sin(angle), -Math.sin(angle), Math.cos(angle), 0, 0]),
    scale: (x: number, y: number) => multiply([x, 0, 0, y, 0, 0]),
    transform: (a: number, b: number, c: number, d: number, e: number, f: number) => multiply([a, b, c, d, e, f]),
    setTransform: (a: number, b: number, c: number, d: number, e: number, f: number) => { transform = [a, b, c, d, e, f]; },
    resetTransform: () => { transform = [1, 0, 0, 1, 0, 0]; },
    beginPath: () => { pathStart = out.points.length; cornerCount = 0; pathClosed = false; filledPlate = null; },
    closePath: () => { pathClosed = true; },
    moveTo: (x: number, y: number) => point(x, y),
    lineTo: (x: number, y: number) => point(x, y),
    arc: (x: number, y: number, radius = 0) => {
      point(x, y);
      point(x + radius, y);
      point(x - radius, y);
      point(x, y + radius);
      point(x, y - radius);
    },
    arcTo: (x1: number, y1: number, x2: number, y2: number) => { point(x1, y1); point(x2, y2); },
    quadraticCurveTo: (cx: number, cy: number, x: number, y: number) => { cornerCount++; point(cx, cy); point(x, y); },
    bezierCurveTo: (c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number) => {
      point(c1x, c1y); point(c2x, c2y); point(x, y);
    },
    ellipse: (x: number, y: number, radiusX = 0, radiusY = 0) => {
      point(x, y); point(x + radiusX, y); point(x - radiusX, y); point(x, y + radiusY); point(x, y - radiusY);
    },
    stroke: () => { filledPlate = null; },
    fill: () => {
      filledPlate = separateLabelPlates && pathClosed && cornerCount === 4 && out.points.length - pathStart === 13
        ? { start: pathStart, end: out.points.length } : null;
    },
    clip: () => undefined,
    setLineDash: () => undefined,
    rect: addRect,
    roundRect: addRect,
    fillRect: addRect,
    strokeRect: addRect,
    clearRect: () => undefined,
    fillText: (text: string, x: number, y: number) => {
      expect(typeof text).toBe('string');
      if (filledPlate && filledPlate.end === out.points.length) {
        const { start, end } = filledPlate;
        const pts = out.points.slice(start, end);
        const [a,b,c,d,e,f] = transform;
        const tx=a*x+c*y+e, ty=b*x+d*y+f;
        const minX=Math.min(...pts.map(q=>q.x)),maxX=Math.max(...pts.map(q=>q.x));
        const minY=Math.min(...pts.map(q=>q.y)),maxY=Math.max(...pts.map(q=>q.y));
        // Actual resolver centers text in the filled plate. Do not discard
        // other rounded objects or merely nearby geometry.
        if (Math.abs(tx-(minX+maxX)/2)<1e-7 && Math.abs(ty-(minY+maxY)/2)<1e-7) {
          out.points.splice(start,end-start);
          out.worldXs.splice(start,end-start);
          out.worldYs.splice(start,end-start);
          out.labelPlateCount=(out.labelPlateCount??0)+1;
        }
      }
      filledPlate=null;
    },
    strokeText: (text: string, _x: number, _y: number) => expect(typeof text).toBe('string'),
    measureText: (text: string) => ({ width: text.length * 7.5 }),
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
    createPattern: () => null,
    font: '13px sans-serif',
    canvas: { width: vp.width, height: vp.height },
    fillStyle: '#fff',
    strokeStyle: '#fff',
    lineWidth: 1,
    globalAlpha: 1,
    shadowColor: 'transparent',
    shadowBlur: 0,
    globalCompositeOperation: 'source-over',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    lineCap: 'butt',
    lineJoin: 'miter'
  };
  return spy as unknown as CanvasRenderingContext2D;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) * 0.5;
}

function isScreenCornerHud(x: number, y: number, viewport: Viewport): boolean {
  return (x > viewport.width - 230 && y < 155) || (x < 24 && y < 65);
}

describe('Wave B: 全仓 43 单元坐标系与缩放平移锁死审计', () => {
  it.each(simulationCatalog.map(({ meta }) => ({ modelId: meta.id })))('$modelId responds to pan and zoom without NaN or handle divergence', async ({ modelId }) => {
    const panX = 140;
    const panY = -85;
    const baseVp: Viewport = { width: 1440, height: 900, dpr: 1, scale: 1, offsetX: 0, offsetY: 0 };
    const pannedVp: Viewport = { ...baseVp, offsetX: panX, offsetY: panY };
    const zoomedVp: Viewport = { ...baseVp, scale: 2 };

    const plugin = await loadSimulationById(modelId) as SimulationPluginV2<ParamRecord, unknown>;
    expect(plugin).toBeDefined();
    const presets = plugin.presets.length > 0 ? plugin.presets : [null];

    for (const preset of presets) {
        const params = resolvePluginParams(plugin.paramSchema, preset?.params);
        const state = plugin.engine.createInitialState(params);
        const layers = new Set(plugin.layers.map((layer) => layer.id));
        const base: RecordedGeometry = { worldXs: [], worldYs: [], points: [] };
        const panned: RecordedGeometry = { worldXs: [], worldYs: [], points: [] };
        const zoomed: RecordedGeometry = { worldXs: [], worldYs: [], points: [] };

        const separateLabelPlates = modelId === 'mech-projectile-coupling';
        plugin.renderCanvas(createSpyContext(baseVp, base, separateLabelPlates), state, params, baseVp, layers);
        plugin.renderCanvas(createSpyContext(pannedVp, panned, separateLabelPlates), state, params, pannedVp, layers);
        plugin.renderCanvas(createSpyContext(zoomedVp, zoomed, separateLabelPlates), state, params, zoomedVp, layers);
        if (separateLabelPlates) {
          for (const view of [base,panned,zoomed]) expect(view.labelPlateCount??0,'M04 label plate separation must be exercised').toBeGreaterThan(0);
        }

        const context = `${modelId} (${preset?.id ?? 'default'})`;
        expect(base.worldXs.length, `${context} rendered no geometry`).toBeGreaterThan(0);
        const panDeltas = base.points.flatMap((point, index) => {
          if (isScreenCornerHud(point.x, point.y, baseVp)) return [];
          // B1 intentionally culls background field lattice markers occluded by its screen-space HUD.
          // When occlusion changes the emitted array length under pan, pair each point to its nearest shifted counterpart.
          const moved = modelId === 'builder-composite-em-field' && base.points.length !== panned.points.length
            ? panned.points.reduce<{ x: number; y: number; d: number } | undefined>((best, cand) => {
                if (isScreenCornerHud(cand.x, cand.y, pannedVp)) return best;
                const d = Math.hypot(cand.x - (point.x + panX), cand.y - (point.y + panY));
                return !best || d < best.d ? { x: cand.x, y: cand.y, d } : best;
              }, undefined)
            : panned.points[index];
          if (!moved || isScreenCornerHud(moved.x, moved.y, pannedVp)) return [];
          return [{ x: moved.x - point.x, y: moved.y - point.y }];
        });
        expect(panDeltas.length, `${context} had no measurable scene geometry`).toBeGreaterThan(0);
        const dxMedian = median(panDeltas.map((point) => point.x));
        const dyMedian = median(panDeltas.map((point) => point.y));
        expect(Math.abs(dxMedian - panX), `${context} failed panX: ${dxMedian.toFixed(1)}`).toBeLessThan(28);
        expect(Math.abs(dyMedian - panY), `${context} failed panY: ${dyMedian.toFixed(1)}`).toBeLessThan(28);

        const zoomRatios = base.points.flatMap((point, index) => {
          const scaled = zoomed.points[index];
          if (!scaled || isScreenCornerHud(point.x, point.y, baseVp) || isScreenCornerHud(scaled.x, scaled.y, zoomedVp)) return [];
          const baseRadius = Math.hypot(point.x - baseVp.width * 0.45, point.y - baseVp.height * 0.5);
          if (baseRadius < 20) return [];
          const zoomRadius = Math.hypot(scaled.x - zoomedVp.width * 0.45, scaled.y - zoomedVp.height * 0.5);
          return [zoomRadius / baseRadius];
        });
        expect(zoomRatios.length, `${context} had no measurable zoom geometry`).toBeGreaterThan(0);
        expect(median(zoomRatios), `${context} failed 2x zoom scaling`).toBeGreaterThan(1.45);
        if (separateLabelPlates) console.info(`${context}: separated label plates ${[base,panned,zoomed].map(v=>v.labelPlateCount).join('/')}; pan median ${dxMedian.toFixed(3)},${dyMedian.toFixed(3)}; zoom median ${median(zoomRatios).toFixed(6)}`);

        if (plugin.getControlHandles) {
          const handles: ControlHandle[] = plugin.getControlHandles(state, params);
          for (const handle of handles) {
            const p0 = worldToScreen(handle.position.x, handle.position.y, baseVp);
            const pz = worldToScreen(handle.position.x, handle.position.y, zoomedVp);
            expect(Number.isFinite(p0.x) && Number.isFinite(p0.y), `${context} handle ${handle.id}`).toBe(true);
            expect(Math.hypot(pz.x - 1440 * 0.45, pz.y - 900 * 0.5)).toBeCloseTo(
              2 * Math.hypot(p0.x - 1440 * 0.45, p0.y - 900 * 0.5),
              4
            );
          }
        }
    }
  }, 20000);
});
