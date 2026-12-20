import React, { useRef, useState } from 'react';
import { toSvgPoint, type Point2D } from './Camera2D.js';

export type V5Theme = 'chalkboard' | 'projector';

export interface V5ThemePalette {
  readonly bg: string;
  readonly bgSubtle: string;
  readonly grid: string;
  readonly axis: string;
  readonly ink: string;
  readonly muted: string;
  readonly rail: string;
  readonly wallFill: string;
  readonly wallHatch: string;
  readonly blockBlueTop: string;
  readonly blockBlueBot: string;
  readonly blockAmberTop: string;
  readonly blockAmberBot: string;
  readonly blockEmeraldTop: string;
  readonly blockEmeraldBot: string;
  readonly blockStroke: string;
  readonly springNeutral: string;
  readonly springCompress: string;
  readonly springExtend: string;
  readonly rope: string;
  readonly eField: string;
  readonly bField: string;
  readonly bRegionFill: string;
  readonly bRegionStroke: string;
  readonly force: string;
  readonly velocity: string;
  readonly accel: string;
  readonly particle: string;
  readonly particleAlt: string;
  readonly labelBg: string;
  readonly badgeBorder: string;
}

export function getV5ThemePalette(theme: V5Theme): V5ThemePalette {
  if (theme === 'projector') {
    return {
      bg: '#f8fafc',
      bgSubtle: '#f1f5f9',
      grid: 'rgba(15, 23, 42, 0.065)',
      axis: 'rgba(51, 65, 85, 0.45)',
      ink: '#0f172a',
      muted: '#475569',
      rail: '#334155',
      wallFill: '#e2e8f0',
      wallHatch: '#64748b',
      blockBlueTop: '#bae6fd',
      blockBlueBot: '#38bdf8',
      blockAmberTop: '#fde68a',
      blockAmberBot: '#f59e0b',
      blockEmeraldTop: '#a7f3d0',
      blockEmeraldBot: '#10b981',
      blockStroke: '#0f172a',
      springNeutral: '#0369a1',
      springCompress: '#d97706',
      springExtend: '#e11d48',
      rope: '#334155',
      eField: '#d97706',
      bField: '#0369a1',
      bRegionFill: 'rgba(14, 165, 233, 0.10)',
      bRegionStroke: 'rgba(2, 132, 199, 0.55)',
      force: '#e11d48',
      velocity: '#047857',
      accel: '#b45309',
      particle: '#0284c7',
      particleAlt: '#7c3aed',
      labelBg: 'rgba(248, 250, 252, 0.88)',
      badgeBorder: 'rgba(15, 23, 42, 0.16)',
    };
  }
  return {
    bg: '#08111f',
    bgSubtle: '#0d1a2e',
    grid: 'rgba(148, 163, 184, 0.075)',
    axis: 'rgba(148, 163, 184, 0.35)',
    ink: '#f1f5f9',
    muted: '#94a3b8',
    rail: '#64748b',
    wallFill: '#1e293b',
    wallHatch: '#475569',
    blockBlueTop: '#38bdf8',
    blockBlueBot: '#0369a1',
    blockAmberTop: '#fbbf24',
    blockAmberBot: '#b45309',
    blockEmeraldTop: '#34d399',
    blockEmeraldBot: '#047857',
    blockStroke: 'rgba(241, 245, 249, 0.65)',
    springNeutral: '#7dd3fc',
    springCompress: '#fbbf24',
    springExtend: '#fb7185',
    rope: '#cbd5e1',
    eField: '#fbbf24',
    bField: '#38bdf8',
    bRegionFill: 'rgba(56, 189, 248, 0.10)',
    bRegionStroke: 'rgba(56, 189, 248, 0.55)',
    force: '#fb7185',
    velocity: '#4ade80',
    accel: '#fbbf24',
    particle: '#38bdf8',
    particleAlt: '#c084fc',
    labelBg: 'rgba(8, 17, 31, 0.82)',
    badgeBorder: 'rgba(148, 163, 184, 0.25)',
  };
}

export const V5SvgDefs: React.FC<{ idPrefix: string; palette: V5ThemePalette }> = ({ idPrefix, palette }) => (
  <defs>
    <linearGradient id={`${idPrefix}-block-blue`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={palette.blockBlueTop} />
      <stop offset="100%" stopColor={palette.blockBlueBot} />
    </linearGradient>
    <linearGradient id={`${idPrefix}-block-amber`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={palette.blockAmberTop} />
      <stop offset="100%" stopColor={palette.blockAmberBot} />
    </linearGradient>
    <linearGradient id={`${idPrefix}-block-emerald`} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={palette.blockEmeraldTop} />
      <stop offset="100%" stopColor={palette.blockEmeraldBot} />
    </linearGradient>
    <pattern id={`${idPrefix}-hatch`} width="0.22" height="0.22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <line x1="0" y1="0" x2="0" y2="0.22" stroke={palette.wallHatch} strokeWidth="0.04" />
    </pattern>
    <filter id={`${idPrefix}-glow`} x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="0.08" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
    <marker id={`${idPrefix}-arrow-force`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.force} />
    </marker>
    <marker id={`${idPrefix}-arrow-velocity`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.velocity} />
    </marker>
    <marker id={`${idPrefix}-arrow-accel`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill={palette.accel} />
    </marker>
    <marker id={`${idPrefix}-arrow-efield`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.eField} />
    </marker>
    <marker id={`${idPrefix}-arrow-muted`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
      <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill={palette.muted} />
    </marker>
  </defs>
);

export const CoordinateGrid: React.FC<{
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  step: number;
  strokeWidth: number;
  palette: V5ThemePalette;
  showAxes?: boolean;
}> = ({ minX, maxX, minY, maxY, step, strokeWidth, palette, showAxes = true }) => {
  const safeStep = Math.max(0.25, step);
  const xs: number[] = [];
  const ys: number[] = [];
  const xStart = Math.floor(minX / safeStep) * safeStep;
  const yStart = Math.floor(minY / safeStep) * safeStep;
  for (let x = xStart; x <= maxX + 1e-6 && xs.length < 80; x += safeStep) xs.push(x);
  for (let y = yStart; y <= maxY + 1e-6 && ys.length < 80; y += safeStep) ys.push(y);

  return (
    <g aria-hidden="true">
      {xs.map((x) => (
        <line key={`gx-${x.toFixed(3)}`} x1={x} y1={-maxY} x2={x} y2={-minY} stroke={palette.grid} strokeWidth={strokeWidth} />
      ))}
      {ys.map((y) => (
        <line key={`gy-${y.toFixed(3)}`} x1={minX} y1={-y} x2={maxX} y2={-y} stroke={palette.grid} strokeWidth={strokeWidth} />
      ))}
      {showAxes && (
        <>
          {minY <= 0 && maxY >= 0 && (
            <line x1={minX} y1={0} x2={maxX} y2={0} stroke={palette.axis} strokeWidth={strokeWidth * 1.4} strokeDasharray={`${strokeWidth * 5} ${strokeWidth * 4}`} />
          )}
          {minX <= 0 && maxX >= 0 && (
            <line x1={0} y1={-maxY} x2={0} y2={-minY} stroke={palette.axis} strokeWidth={strokeWidth * 1.4} strokeDasharray={`${strokeWidth * 5} ${strokeWidth * 4}`} />
          )}
        </>
      )}
    </g>
  );
};

export const MetallicBlock: React.FC<{
  id: string;
  idPrefix: string;
  cx: number;
  cy: number;
  width: number;
  height: number;
  angleDeg?: number;
  variant?: 'blue' | 'amber' | 'emerald';
  label?: string;
  subLabel?: string;
  strokeWidth: number;
  fontSize: number;
  palette: V5ThemePalette;
  primaryBody?: boolean;
}> = ({
  id,
  idPrefix,
  cx,
  cy,
  width,
  height,
  angleDeg = 0,
  variant = 'blue',
  label,
  subLabel,
  strokeWidth,
  fontSize,
  palette,
  primaryBody = true,
}) => {
  const sp = toSvgPoint({ x: cx, y: cy });
  const r = Math.min(width, height) * 0.12;
  return (
    <g
      data-v5-primary-body={primaryBody ? 'true' : undefined}
      data-body-id={id}
      transform={`translate(${sp.x}, ${sp.y}) rotate(${-angleDeg})`}
    >
      <rect
        x={-width * 0.5}
        y={-height * 0.5}
        width={width}
        height={height}
        rx={r}
        fill={`url(#${idPrefix}-block-${variant})`}
        stroke={palette.blockStroke}
        strokeWidth={strokeWidth * 1.4}
      />
      {/* Top specular highlight */}
      <line
        x1={-width * 0.38}
        y1={-height * 0.5 + strokeWidth * 2}
        x2={width * 0.38}
        y2={-height * 0.5 + strokeWidth * 2}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth={strokeWidth * 1.1}
        strokeLinecap="round"
      />
      {label && (
        <text
          x={0}
          y={subLabel ? -fontSize * 0.25 : 0}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight={700}
          fill={variant === 'amber' ? '#0f172a' : '#f8fafc'}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {label}
        </text>
      )}
      {subLabel && (
        <text
          x={0}
          y={fontSize * 0.72}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize * 0.72}
          fontWeight={600}
          fill={variant === 'amber' ? 'rgba(15,23,42,0.85)' : 'rgba(248,250,252,0.88)'}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {subLabel}
        </text>
      )}
    </g>
  );
};

export const FixedWall: React.FC<{
  idPrefix: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  thickness: number;
  strokeWidth: number;
  palette: V5ThemePalette;
}> = ({ idPrefix, x1, y1, x2, y2, thickness, strokeWidth, palette }) => {
  const a = toSvgPoint({ x: x1, y: y1 });
  const b = toSvgPoint({ x: x2, y: y2 });
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1e-6, Math.hypot(dx, dy));
  const nx = (-dy / len) * thickness;
  const ny = (dx / len) * thickness;
  const pts = `${a.x},${a.y} ${b.x},${b.y} ${b.x + nx},${b.y + ny} ${a.x + nx},${a.y + ny}`;
  return (
    <g aria-hidden="true">
      <polygon points={pts} fill={palette.wallFill} />
      <polygon points={pts} fill={`url(#${idPrefix}-hatch)`} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={palette.rail} strokeWidth={strokeWidth * 2.2} strokeLinecap="round" />
    </g>
  );
};

export const HelicalSpring: React.FC<{
  from: Point2D;
  to: Point2D;
  coils?: number;
  amplitude: number;
  strainRatio?: number; // <0 compressed, >0 extended
  strokeWidth: number;
  palette: V5ThemePalette;
  cut?: boolean;
}> = ({ from, to, coils = 8, amplitude, strainRatio = 0, strokeWidth, palette, cut = false }) => {
  const a = toSvgPoint(from);
  const b = toSvgPoint(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1e-4, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const endStub = Math.min(len * 0.14, len * 0.18);
  const bodyLen = Math.max(0.02, len - 2 * endStub);
  const segs = coils * 2;
  const pts: string[] = [`M ${a.x} ${a.y}`, `L ${a.x + ux * endStub} ${a.y + uy * endStub}`];

  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const side = i % 2 === 1 ? 1 : -1;
    const px = a.x + ux * (endStub + bodyLen * t) + nx * amplitude * side;
    const py = a.y + uy * (endStub + bodyLen * t) + ny * amplitude * side;
    pts.push(`L ${px} ${py}`);
  }
  pts.push(`L ${b.x - ux * endStub} ${b.y - uy * endStub}`, `L ${b.x} ${b.y}`);

  const color =
    strainRatio < -0.05
      ? palette.springCompress
      : strainRatio > 0.05
        ? palette.springExtend
        : palette.springNeutral;

  return (
    <path
      d={pts.join(' ')}
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth * 1.9}
      strokeLinejoin="round"
      strokeLinecap="round"
      strokeDasharray={cut ? `${strokeWidth * 4} ${strokeWidth * 3}` : undefined}
      opacity={cut ? 0.4 : 1}
    />
  );
};

export const LightRope: React.FC<{
  from: Point2D;
  to: Point2D;
  strokeWidth: number;
  palette: V5ThemePalette;
  cut?: boolean;
  slack?: boolean;
}> = ({ from, to, strokeWidth, palette, cut = false, slack = false }) => {
  const a = toSvgPoint(from);
  const b = toSvgPoint(to);
  if (cut) {
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.max(1e-6, Math.hypot(dx, dy));
    const gx = (dx / len) * Math.min(len * 0.22, 0.28);
    const gy = (dy / len) * Math.min(len * 0.22, 0.28);
    return (
      <g opacity={0.55}>
        <line x1={a.x} y1={a.y} x2={mx - gx} y2={my - gy} stroke={palette.rope} strokeWidth={strokeWidth * 1.6} strokeDasharray={`${strokeWidth * 3} ${strokeWidth * 3}`} />
        <line x1={mx + gx} y1={my + gy} x2={b.x} y2={b.y} stroke={palette.rope} strokeWidth={strokeWidth * 1.6} strokeDasharray={`${strokeWidth * 3} ${strokeWidth * 3}`} />
        <line x1={mx - strokeWidth * 6} y1={my - strokeWidth * 6} x2={mx + strokeWidth * 6} y2={my + strokeWidth * 6} stroke={palette.force} strokeWidth={strokeWidth * 2} />
        <line x1={mx + strokeWidth * 6} y1={my - strokeWidth * 6} x2={mx - strokeWidth * 6} y2={my + strokeWidth * 6} stroke={palette.force} strokeWidth={strokeWidth * 2} />
      </g>
    );
  }
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={palette.rope}
      strokeWidth={strokeWidth * 1.8}
      strokeDasharray={slack ? `${strokeWidth * 4} ${strokeWidth * 3}` : undefined}
      strokeLinecap="round"
    />
  );
};

export const PulleyWheel: React.FC<{
  center: Point2D;
  radius: number;
  strokeWidth: number;
  palette: V5ThemePalette;
}> = ({ center, radius, strokeWidth, palette }) => {
  const c = toSvgPoint(center);
  return (
    <g aria-hidden="true">
      <circle cx={c.x} cy={c.y} r={radius} fill={palette.wallFill} stroke={palette.rail} strokeWidth={strokeWidth * 2} />
      <circle cx={c.x} cy={c.y} r={radius * 0.65} fill="none" stroke={palette.muted} strokeWidth={strokeWidth} opacity={0.6} />
      <circle cx={c.x} cy={c.y} r={radius * 0.22} fill={palette.ink} />
    </g>
  );
};

export const ConveyorBelt: React.FC<{
  leftX: number;
  rightX: number;
  topY: number;
  thickness: number;
  phaseOffset: number;
  strokeWidth: number;
  palette: V5ThemePalette;
}> = ({ leftX, rightX, topY, thickness, phaseOffset, strokeWidth, palette }) => {
  const p = toSvgPoint({ x: leftX, y: topY });
  const w = Math.max(0.4, rightX - leftX);
  const r = thickness * 0.5;
  return (
    <g aria-hidden="true">
      <rect x={p.x} y={p.y} width={w} height={thickness} rx={r} fill={palette.wallFill} stroke={palette.rail} strokeWidth={strokeWidth * 1.8} />
      <line
        x1={p.x + r}
        y1={p.y + thickness * 0.18}
        x2={p.x + w - r}
        y2={p.y + thickness * 0.18}
        stroke={palette.muted}
        strokeWidth={strokeWidth * 1.4}
        strokeDasharray={`${r * 0.7} ${r * 0.7}`}
        strokeDashoffset={-phaseOffset}
      />
      <circle cx={p.x + r} cy={p.y + r} r={r * 0.62} fill={palette.bgSubtle} stroke={palette.rail} strokeWidth={strokeWidth * 1.3} />
      <circle cx={p.x + w - r} cy={p.y + r} r={r * 0.62} fill={palette.bgSubtle} stroke={palette.rail} strokeWidth={strokeWidth * 1.3} />
    </g>
  );
};

export const UniformFieldRegion: React.FC<{
  idPrefix: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  kind: 'b-in' | 'b-out' | 'e-up' | 'e-down' | 'e-right' | 'e-left';
  strokeWidth: number;
  fontSize: number;
  label?: string;
  palette: V5ThemePalette;
}> = ({ idPrefix, minX, maxX, minY, maxY, kind, strokeWidth, fontSize, label, palette }) => {
  const topLeft = toSvgPoint({ x: minX, y: maxY });
  const w = Math.max(0.1, maxX - minX);
  const h = Math.max(0.1, maxY - minY);
  const isB = kind.startsWith('b-');
  const cols = Math.max(2, Math.min(8, Math.round(w / 0.85)));
  const rows = Math.max(2, Math.min(7, Math.round(h / 0.85)));

  return (
    <g>
      <rect
        x={topLeft.x}
        y={topLeft.y}
        width={w}
        height={h}
        fill={isB ? palette.bRegionFill : 'rgba(251, 191, 36, 0.08)'}
        stroke={isB ? palette.bRegionStroke : 'rgba(251, 191, 36, 0.55)'}
        strokeWidth={strokeWidth * 1.6}
        strokeDasharray={`${strokeWidth * 6} ${strokeWidth * 4}`}
      />
      {isB &&
        Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((__, c) => {
            const sx = topLeft.x + ((c + 0.5) / cols) * w;
            const sy = topLeft.y + ((r + 0.5) / rows) * h;
            const rad = strokeWidth * 3.8;
            return kind === 'b-in' ? (
              <g key={`b-${r}-${c}`} opacity={0.62} stroke={palette.bField} strokeWidth={strokeWidth * 1.3}>
                <line x1={sx - rad} y1={sy - rad} x2={sx + rad} y2={sy + rad} />
                <line x1={sx + rad} y1={sy - rad} x2={sx - rad} y2={sy + rad} />
              </g>
            ) : (
              <circle key={`b-${r}-${c}`} cx={sx} cy={sy} r={rad * 0.55} fill={palette.bField} opacity={0.68} />
            );
          })
        )}
      {!isB &&
        (() => {
          const vertical = kind === 'e-up' || kind === 'e-down';
          const lines = vertical ? cols : rows;
          return Array.from({ length: lines }).map((_, idx) => {
            const frac = (idx + 0.5) / lines;
            if (kind === 'e-down') {
              const x = topLeft.x + frac * w;
              return <line key={`e-${idx}`} x1={x} y1={topLeft.y + h * 0.1} x2={x} y2={topLeft.y + h * 0.9} stroke={palette.eField} strokeWidth={strokeWidth * 1.2} opacity={0.55} markerEnd={`url(#${idPrefix}-arrow-efield)`} />;
            }
            if (kind === 'e-up') {
              const x = topLeft.x + frac * w;
              return <line key={`e-${idx}`} x1={x} y1={topLeft.y + h * 0.9} x2={x} y2={topLeft.y + h * 0.1} stroke={palette.eField} strokeWidth={strokeWidth * 1.2} opacity={0.55} markerEnd={`url(#${idPrefix}-arrow-efield)`} />;
            }
            if (kind === 'e-right') {
              const y = topLeft.y + frac * h;
              return <line key={`e-${idx}`} x1={topLeft.x + w * 0.08} y1={y} x2={topLeft.x + w * 0.92} y2={y} stroke={palette.eField} strokeWidth={strokeWidth * 1.2} opacity={0.55} markerEnd={`url(#${idPrefix}-arrow-efield)`} />;
            }
            const y = topLeft.y + frac * h;
            return <line key={`e-${idx}`} x1={topLeft.x + w * 0.92} y1={y} x2={topLeft.x + w * 0.08} y2={y} stroke={palette.eField} strokeWidth={strokeWidth * 1.2} opacity={0.55} markerEnd={`url(#${idPrefix}-arrow-efield)`} />;
          });
        })()}
      {label && (
        <text
          x={topLeft.x + w * 0.5}
          y={topLeft.y - fontSize * 0.55}
          textAnchor="middle"
          fontSize={fontSize * 0.92}
          fontWeight={700}
          fill={isB ? palette.bField : palette.eField}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {label}
        </text>
      )}
    </g>
  );
};

export const GlowingTrail: React.FC<{
  idPrefix: string;
  points: readonly Point2D[];
  color: string;
  strokeWidth: number;
  dashed?: boolean;
  opacity?: number;
}> = ({ idPrefix, points, color, strokeWidth, dashed = false, opacity = 0.92 }) => {
  if (points.length < 2) return null;
  const d = points
    .map((p, i) => {
      const s = toSvgPoint(p);
      return `${i === 0 ? 'M' : 'L'} ${s.x.toFixed(4)} ${s.y.toFixed(4)}`;
    })
    .join(' ');
  return (
    <g opacity={opacity}>
      {!dashed && (
        <path
          d={d}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth * 3.4}
          strokeLinejoin="round"
          strokeLinecap="round"
          opacity={0.22}
          filter={`url(#${idPrefix}-glow)`}
        />
      )}
      <path
        d={d}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth * (dashed ? 1.5 : 2.1)}
        strokeLinejoin="round"
        strokeLinecap="round"
        strokeDasharray={dashed ? `${strokeWidth * 5} ${strokeWidth * 4}` : undefined}
      />
    </g>
  );
};

export const VectorArrow: React.FC<{
  idPrefix: string;
  from: Point2D;
  to: Point2D;
  kind: 'force' | 'velocity' | 'accel' | 'efield' | 'muted';
  strokeWidth: number;
  dashed?: boolean;
  palette: V5ThemePalette;
}> = ({ idPrefix, from, to, kind, strokeWidth, dashed = false, palette }) => {
  const a = toSvgPoint(from);
  const b = toSvgPoint(to);
  if (Math.hypot(b.x - a.x, b.y - a.y) < strokeWidth * 2.5) return null;
  const color =
    kind === 'force'
      ? palette.force
      : kind === 'velocity'
        ? palette.velocity
        : kind === 'accel'
          ? palette.accel
          : kind === 'efield'
            ? palette.eField
            : palette.muted;
  return (
    <line
      x1={a.x}
      y1={a.y}
      x2={b.x}
      y2={b.y}
      stroke={color}
      strokeWidth={strokeWidth * 2.3}
      strokeLinecap="round"
      strokeDasharray={dashed ? `${strokeWidth * 4} ${strokeWidth * 3}` : undefined}
      markerEnd={`url(#${idPrefix}-arrow-${kind})`}
    />
  );
};

export interface SmartSvgLabel {
  readonly id: string;
  readonly x: number; // world X
  readonly y: number; // world Y
  readonly text: string;
  readonly color: string;
  readonly align?: 'start' | 'middle' | 'end';
  readonly bold?: boolean;
  readonly scale?: number;
}

/**
 * Collision-free SVG label layer: converts world label anchors into SVG coords and
 * runs iterative vertical/horizontal box separation so no two text tags overlap.
 */
export const SmartLabelLayer: React.FC<{
  labels: readonly SmartSvgLabel[];
  fontSize: number;
  palette: V5ThemePalette;
}> = ({ labels, fontSize, palette }) => {
  const placed = labels.map((item) => {
    const sp = toSvgPoint({ x: item.x, y: item.y });
    const fs = fontSize * (item.scale ?? 1);
    const estW = Math.max(fs * 1.4, [...item.text].reduce((acc, ch) => acc + (ch.charCodeAt(0) > 127 ? fs * 1.02 : fs * 0.58), 0)) + fs * 0.7;
    const estH = fs * 1.38;
    const cx =
      item.align === 'start' ? sp.x + estW * 0.5 : item.align === 'end' ? sp.x - estW * 0.5 : sp.x;
    return { ...item, cx, cy: sp.y, w: estW, h: estH, fs };
  });

  // 8 relaxation passes to push overlapping label boxes apart cleanly
  for (let pass = 0; pass < 8; pass++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!;
        const b = placed[j]!;
        const overlapX = (a.w + b.w) * 0.5 - Math.abs(a.cx - b.cx);
        const overlapY = (a.h + b.h) * 0.5 - Math.abs(a.cy - b.cy);
        if (overlapX > 0 && overlapY > 0) {
          const push = overlapY * 0.56 + fontSize * 0.08;
          if (a.cy <= b.cy) {
            a.cy -= push;
            b.cy += push;
          } else {
            a.cy += push;
            b.cy -= push;
          }
        }
      }
    }
  }

  return (
    <g style={{ pointerEvents: 'none', userSelect: 'none' }}>
      {placed.map((item) => (
        <g key={item.id}>
          <rect
            x={item.cx - item.w * 0.5}
            y={item.cy - item.h * 0.5}
            width={item.w}
            height={item.h}
            rx={item.fs * 0.28}
            fill={palette.labelBg}
            stroke={palette.badgeBorder}
            strokeWidth={item.fs * 0.055}
          />
          <text
            x={item.cx}
            y={item.cy}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={item.fs}
            fontWeight={item.bold ? 700 : 600}
            fill={item.color}
          >
            {item.text}
          </text>
        </g>
      ))}
    </g>
  );
};

/**
 * Declarative native-pointer drag handle in SVG space (zero manual pixel hit testing).
 */
export const DragHandle: React.FC<{
  id: string;
  position: Point2D;
  radius: number;
  color: string;
  label?: string;
  onDragClient: (clientX: number, clientY: number) => void;
  palette: V5ThemePalette;
  fontSize: number;
}> = ({ id, position, radius, color, label, onDragClient, palette, fontSize }) => {
  const sp = toSvgPoint(position);
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const activeIdRef = useRef<number | null>(null);

  return (
    <g
      data-testid={`v5-handle-${id}`}
      style={{ cursor: dragging ? 'grabbing' : 'grab' }}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        activeIdRef.current = e.pointerId;
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (activeIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        onDragClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (activeIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        activeIdRef.current = null;
        setDragging(false);
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // pointer already released
        }
      }}
      onPointerCancel={() => {
        activeIdRef.current = null;
        setDragging(false);
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
    >
      {/* Generous invisible hit area for touch/whiteboard interaction */}
      <circle cx={sp.x} cy={sp.y} r={radius * 2.1} fill="transparent" />
      <circle
        cx={sp.x}
        cy={sp.y}
        r={radius * (dragging || hovered ? 1.28 : 1)}
        fill={color}
        fillOpacity={dragging ? 0.45 : 0.22}
        stroke={color}
        strokeWidth={radius * 0.24}
      />
      <circle cx={sp.x} cy={sp.y} r={radius * 0.42} fill={color} />
      {label && (hovered || dragging) && (
        <text
          x={sp.x}
          y={sp.y - radius * 1.9}
          textAnchor="middle"
          fontSize={fontSize * 0.88}
          fontWeight={700}
          fill={palette.ink}
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {label}
        </text>
      )}
    </g>
  );
};
