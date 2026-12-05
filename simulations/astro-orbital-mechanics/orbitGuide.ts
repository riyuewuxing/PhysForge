import type { AstroOrbitalParams } from './engine.js';

export type OrbitGuide = {
  points: readonly { x: number; y: number }[];
  closed: boolean;
  kind: 'kepler' | 'transfer' | 'clipped';
};

export type OrbitGuideBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

let orbitGuideCache: { key: string; guide: OrbitGuide | null } | null = null;

export function orbitAnalyticalGuide(
  p: Pick<AstroOrbitalParams, 'mode' | 'v0Ratio' | 'r2OverR1'>
): OrbitGuide | null {
  const key = [p.mode, p.v0Ratio, p.r2OverR1].join(':');
  if (orbitGuideCache?.key === key) return orbitGuideCache.guide;
  let guide: OrbitGuide | null = null;
  if (p.mode !== 'binary-lagrange') {
    const transfer = p.mode === 'hohmann-transfer';
    const rho = Math.max(1.1, p.r2OverR1);
    const v2 = transfer ? (2 * rho) / (1 + rho) : Math.max(0.5, p.v0Ratio) ** 2;
    const ex = v2 - 1;
    const e = Math.abs(ex);
    // "closed" describes the displayed guide, not physical orbital type.
    const closed = !transfer && e < 1 && v2 / (1 - e) <= 6;
    const n = closed ? 128 : 256;
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i < (closed ? n : n + 1); i++) {
      const theta = transfer ? (Math.PI * i) / n : closed ? (2 * Math.PI * i) / n : -Math.PI + (2 * Math.PI * i) / n;
      const denominator = 1 + ex * Math.cos(theta);
      if (denominator <= 0) continue;
      const radius = v2 / denominator;
      if (radius > 6) continue;
      points.push({ x: radius * Math.cos(theta), y: radius * Math.sin(theta) });
    }
    guide = { points, closed, kind: transfer ? 'transfer' : closed ? 'kepler' : 'clipped' };
  }
  orbitGuideCache = { key, guide };
  return guide;
}

export function closedKeplerOrbitBounds(
  p: Pick<AstroOrbitalParams, 'mode' | 'v0Ratio' | 'r2OverR1'>
): OrbitGuideBounds | null {
  if (p.mode !== 'kepler-ellipse') return null;
  const guide = orbitAnalyticalGuide(p);
  if (!guide?.closed || !guide.points.length) return null;
  return {
    minX: Math.min(0, ...guide.points.map((q) => q.x)),
    maxX: Math.max(1, ...guide.points.map((q) => q.x)),
    minY: Math.min(-0.2, ...guide.points.map((q) => q.y)),
    maxY: Math.max(0.45, ...guide.points.map((q) => q.y))
  };
}
