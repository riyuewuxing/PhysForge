import React from 'react';
import type {
  ParticleMagneticBoundaryParams,
  ParticleMagneticBoundaryState,
} from '../../../../../simulations/gk-em-particle-magnetic-boundary/engine.js';
import { toSvgPoint } from '../Camera2D.js';
import {
  CoordinateGrid,
  DragHandle,
  getV5ThemePalette,
  GlowingTrail,
  SmartLabelLayer,
  VectorArrow,
  type SmartSvgLabel,
} from '../SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from '../DeclarativeSceneRegistry.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sampleArc(
  cx: number,
  cy: number,
  r: number,
  startPhi: number,
  sweepSignedRad: number,
  steps = 72
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const phi = startPhi + (sweepSignedRad * i) / steps;
    pts.push({ x: cx + r * Math.cos(phi), y: cy + r * Math.sin(phi) });
  }
  return pts;
}

export const magneticBoundaryDynamicCircleScene: DeclarativeSceneDefinition<
  ParticleMagneticBoundaryParams,
  ParticleMagneticBoundaryState
> = {
  modelId: 'gk-em-particle-magnetic-boundary',
  showOscilloscopeByDefault: false,
  defaultBounds: () => ({ minX: -2.55, maxX: 2.55, minY: -2.05, maxY: 2.0 }),
  renderScene: ({ state, params, theme, activeLayers, viewBox, clientToWorld, onUpdateParams }) => {
    const palette = getV5ThemePalette(theme);
    const idPrefix = 'v5-gk-em-particle-magnetic-boundary';
    const sw = 1.35 / Math.max(20, viewBox.pixelsPerUnit);
    const fs = 13 / Math.max(20, viewBox.pixelsPerUnit);
    const paper = theme === 'projector';

    const showField = activeLayers.has('field-region');
    const showFamily = activeLayers.has('family-arcs');
    const showGeometry = activeLayers.has('geometry');

    const R = state.orbitRadiusM;
    const d = Math.max(0.3, params.boundarySizeM);
    const thetaRad = (params.entryAngleDeg * Math.PI) / 180;
    const sweepSigned = state.sweepSign * ((state.deflectionDeg * Math.PI) / 180);
    const frac = (state.t % 3.0) / 3.0;

    // Entry point
    const ox = params.mode === 'scaling-circle' ? -1.2 : 0;
    const oy = params.mode === 'scaling-circle' ? 0 : params.mode === 'rotating-circle' ? -0.9 : -d;

    // Active full path and progress path
    const fullArcPts = sampleArc(state.centerX, state.centerY, R, state.startPhi, sweepSigned, 80);
    const activeArcPts = sampleArc(state.centerX, state.centerY, R, state.startPhi, sweepSigned * Math.max(0.02, frac), 64);

    // Build magnetic cross lattice inside region
    const fieldCrosses: Array<{ x: number; y: number }> = [];
    const stepB = 0.44;
    if (showField) {
      if (params.mode === 'scaling-circle') {
        for (let x = -1.2 + stepB * 0.5; x < -1.2 + d - 0.1; x += stepB) {
          for (let y = -1.35; y <= 1.35; y += stepB) fieldCrosses.push({ x, y });
        }
      } else if (params.mode === 'rotating-circle') {
        for (let x = -1.95; x <= 1.95; x += stepB) {
          for (let y = -0.9 + stepB * 0.5; y < -0.9 + d - 0.1; y += stepB) fieldCrosses.push({ x, y });
        }
      } else {
        for (let x = -d + 0.18; x <= d - 0.18; x += stepB) {
          for (let y = -d + 0.18; y <= d - 0.18; y += stepB) {
            if (Math.hypot(x, y) < d - 0.14) fieldCrosses.push({ x, y });
          }
        }
      }
    }

    // Family auxiliary circles for teaching contrast
    const familyCircles: Array<{ cx: number; cy: number; r: number; critical?: boolean }> = [];
    if (showFamily) {
      if (params.mode === 'scaling-circle') {
        const rCrit = d / Math.max(0.25, 1 + Math.sin(thetaRad));
        for (const [ratio, critical] of [
          [0.65, false],
          [1.0, true],
          [1.25, false],
        ] as const) {
          const rf = rCrit * ratio;
          familyCircles.push({
            cx: -1.2 + rf * Math.sin(thetaRad),
            cy: -rf * Math.cos(thetaRad),
            r: rf,
            critical,
          });
        }
      } else if (params.mode === 'rotating-circle') {
        for (const deg of [-35, 0, 35, 70]) {
          const a = (deg * Math.PI) / 180;
          familyCircles.push({
            cx: -R * Math.sin(a),
            cy: -0.9 + R * Math.cos(a),
            r: R,
          });
        }
      } else {
        // Magnetic focusing auxiliary orbits at different entry angles with R = R_B
        for (const deg of [-10, 20, 50]) {
          const a = (deg * Math.PI) / 180;
          familyCircles.push({
            cx: R * Math.cos(a),
            cy: -d - R * Math.sin(a),
            r: R,
            critical: Math.abs(R - d) < 0.04,
          });
        }
      }
    }

    // Instantaneous velocity arrow & Lorentz force arrow
    const vLen = clamp(params.speed1e6 * 0.52, 0.28, 1.15);
    const vTip = { x: ox + Math.cos(thetaRad) * vLen, y: oy + Math.sin(thetaRad) * vLen };
    const curVTip = {
      x: state.x + Math.cos(state.velAngleRad) * 0.42,
      y: state.y + Math.sin(state.velAngleRad) * 0.42,
    };
    const toCenterDx = state.centerX - state.x;
    const toCenterDy = state.centerY - state.y;
    const distC = Math.max(1e-6, Math.hypot(toCenterDx, toCenterDy));
    const fbTip = {
      x: state.x + (toCenterDx / distC) * 0.36,
      y: state.y + (toCenterDy / distC) * 0.36,
    };

    const labels: SmartSvgLabel[] = [];
    if (showGeometry) {
      labels.push({
        id: 'center-o',
        x: state.centerX,
        y: state.centerY - 0.19,
        text: 'O',
        color: palette.particleAlt,
        bold: true,
        scale: 0.85,
      });
      labels.push({
        id: 'radius-r',
        x: (state.centerX + state.x) * 0.5,
        y: (state.centerY + state.y) * 0.5 + 0.12,
        text: `R=${R.toFixed(2)}m`,
        color: palette.particle,
        scale: 0.8,
      });
      if (params.mode === 'scaling-circle') {
        labels.push({
          id: 'bound-d',
          x: -1.2 + d * 0.5,
          y: 1.56,
          text: `d=${d.toFixed(1)}m · 临界 R(1+sinθ)=d`,
          color: palette.bField,
          scale: 0.82,
        });
      } else if (params.mode === 'rotating-circle') {
        labels.push({
          id: 'env-2r',
          x: 0,
          y: -0.9 + Math.min(2 * R, 2.35),
          text: `2R=${(2 * R).toFixed(2)}m 包络`,
          color: palette.accel,
          scale: 0.82,
        });
      } else {
        labels.push({
          id: 'focus-tag',
          x: state.focusX + 0.18,
          y: state.focusY + 0.24,
          text: Math.abs(R - d) < 0.05 ? '磁聚焦平行射出 (R=R_B)' : `出射点 (${state.exitVelAngleDeg.toFixed(0)}°)`,
          color: palette.velocity,
          bold: true,
          scale: 0.82,
        });
      }
    }

    const particleSvg = toSvgPoint({ x: state.x, y: state.y });
    const centerSvg = toSvgPoint({ x: state.centerX, y: state.centerY });
    const entrySvg = toSvgPoint({ x: ox, y: oy });
    const focusSvg = toSvgPoint({ x: state.focusX, y: state.focusY });
    const bx = params.mode === 'scaling-circle' ? -1.2 + d : d;

    const statusBadge =
      params.mode === 'magnetic-focusing'
        ? Math.abs(R - d) < 0.05
          ? '完美磁聚焦 R = R_B'
          : '圆形有界磁场偏转'
        : state.crossedRight === 1
          ? '穿出边界'
          : '相切/原界返回';

    return (
      <g>
        <defs>
          <clipPath id={`${idPrefix}-circle-clip`}>
            <circle cx={0} cy={0} r={d} />
          </clipPath>
          <clipPath id={`${idPrefix}-strip-clip`}>
            {params.mode === 'scaling-circle' ? (
              <rect x={-1.2} y={-1.6} width={d} height={3.2} />
            ) : (
              <rect x={-2.4} y={0.9 - d} width={4.8} height={d} />
            )}
          </clipPath>
        </defs>

        <CoordinateGrid minX={-3.5} maxX={3.5} minY={-2.5} maxY={2.5} step={0.5} strokeWidth={sw * 0.65} palette={palette} />

        {/* Field region */}
        {showField && (
          <g>
            {params.mode === 'scaling-circle' && (
              <rect
                x={-1.2}
                y={-1.5}
                width={d}
                height={3.0}
                fill={palette.bRegionFill}
                stroke={palette.bRegionStroke}
                strokeWidth={sw * 1.8}
                strokeDasharray={`${sw * 6} ${sw * 4}`}
              />
            )}
            {params.mode === 'rotating-circle' && (
              <rect
                x={-2.25}
                y={0.9 - d}
                width={4.5}
                height={d}
                fill={palette.bRegionFill}
                stroke={palette.bRegionStroke}
                strokeWidth={sw * 1.8}
                strokeDasharray={`${sw * 6} ${sw * 4}`}
              />
            )}
            {params.mode === 'magnetic-focusing' && (
              <circle
                cx={0}
                cy={0}
                r={d}
                fill={palette.bRegionFill}
                stroke={palette.bRegionStroke}
                strokeWidth={sw * 1.9}
                strokeDasharray={`${sw * 6} ${sw * 4}`}
              />
            )}

            {/* B-in cross markers */}
            {fieldCrosses.map((pt, idx) => {
              const s = toSvgPoint(pt);
              const r = sw * 3.8;
              return (
                <g key={`bx-${idx}`} opacity={0.58} stroke={palette.bField} strokeWidth={sw * 1.25}>
                  <line x1={s.x - r} y1={s.y - r} x2={s.x + r} y2={s.y + r} />
                  <line x1={s.x + r} y1={s.y - r} x2={s.x - r} y2={s.y + r} />
                </g>
              );
            })}
          </g>
        )}

        {/* Dynamic circle family envelope */}
        {showFamily && (
          <g
            clipPath={params.mode === 'magnetic-focusing' ? `url(#${idPrefix}-circle-clip)` : undefined}
            aria-hidden="true"
          >
            {familyCircles.map((fc, idx) => {
              const c = toSvgPoint({ x: fc.cx, y: fc.cy });
              return (
                <circle
                  key={`fc-${idx}`}
                  cx={c.x}
                  cy={c.y}
                  r={fc.r}
                  fill="none"
                  stroke={fc.critical ? palette.accel : palette.muted}
                  strokeWidth={fc.critical ? sw * 1.7 : sw * 1.1}
                  strokeDasharray={`${sw * 5} ${sw * 4}`}
                  opacity={fc.critical ? 0.85 : 0.42}
                />
              );
            })}
            {params.mode === 'rotating-circle' && (
              <circle
                cx={entrySvg.x}
                cy={entrySvg.y}
                r={2 * R}
                fill="none"
                stroke={palette.accel}
                strokeWidth={sw * 1.4}
                strokeDasharray={`${sw * 7} ${sw * 4}`}
                opacity={0.75}
              />
            )}
          </g>
        )}

        {/* Complete guiding orbit circle + radius spoke */}
        {showGeometry && (
          <g>
            <circle
              cx={centerSvg.x}
              cy={centerSvg.y}
              r={R}
              fill="none"
              stroke={palette.particleAlt}
              strokeWidth={sw * 1.2}
              strokeDasharray={`${sw * 4} ${sw * 4}`}
              opacity={0.55}
            />
            <line
              x1={centerSvg.x}
              y1={centerSvg.y}
              x2={particleSvg.x}
              y2={particleSvg.y}
              stroke={palette.particleAlt}
              strokeWidth={sw * 1.3}
              strokeDasharray={`${sw * 3} ${sw * 3}`}
              opacity={0.85}
            />
            <circle cx={centerSvg.x} cy={centerSvg.y} r={sw * 4.5} fill={palette.particleAlt} />
          </g>
        )}

        {/* Faint full trajectory preview + glowing active arc */}
        <GlowingTrail
          idPrefix={idPrefix}
          points={fullArcPts}
          color={palette.particle}
          strokeWidth={sw * 0.9}
          dashed
          opacity={0.48}
        />
        <GlowingTrail
          idPrefix={idPrefix}
          points={activeArcPts}
          color={palette.particle}
          strokeWidth={sw * 1.35}
          opacity={0.96}
        />

        {/* Entry / exit markers */}
        <circle cx={entrySvg.x} cy={entrySvg.y} r={sw * 4.2} fill={palette.accel} stroke={paper ? '#fff' : '#0f172a'} strokeWidth={sw} />
        {params.mode === 'magnetic-focusing' && (
          <circle cx={focusSvg.x} cy={focusSvg.y} r={sw * 5.0} fill="none" stroke={palette.velocity} strokeWidth={sw * 1.9} />
        )}

        {/* Velocity and Lorentz force vectors on moving particle */}
        <VectorArrow idPrefix={idPrefix} from={{ x: state.x, y: state.y }} to={curVTip} kind="velocity" strokeWidth={sw} palette={palette} />
        <VectorArrow idPrefix={idPrefix} from={{ x: state.x, y: state.y }} to={fbTip} kind="force" strokeWidth={sw * 0.95} palette={palette} />
        {/* Initial velocity guide arrow at source */}
        <VectorArrow idPrefix={idPrefix} from={{ x: ox, y: oy }} to={vTip} kind="accel" strokeWidth={sw * 0.95} dashed palette={palette} />

        {/* Moving charged particle */}
        <g data-v5-primary-body="true" data-body-id="particle">
          <circle
            cx={particleSvg.x}
            cy={particleSvg.y}
            r={sw * 9.5}
            fill={palette.particle}
            opacity={0.28}
            filter={`url(#${idPrefix}-glow)`}
          />
          <circle
            cx={particleSvg.x}
            cy={particleSvg.y}
            r={sw * 5.8}
            fill={palette.particle}
            stroke="#ffffff"
            strokeWidth={sw * 1.5}
          />
          <text
            x={particleSvg.x}
            y={particleSvg.y}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={fs * 0.68}
            fontWeight={800}
            fill="#0f172a"
            style={{ pointerEvents: 'none', userSelect: 'none' }}
          >
            +
          </text>
        </g>

        {/* Native SVG drag handles */}
        <DragHandle
          id="velocity-vec"
          position={vTip}
          radius={sw * 6.5}
          color={palette.accel}
          label={`v=${params.speed1e6.toFixed(2)}×10⁶, θ=${params.entryAngleDeg}°`}
          onDragClient={(cx, cy) => {
            const wp = clientToWorld(cx, cy);
            const dx = wp.x - ox;
            const dy = wp.y - oy;
            const nextV = clamp(Math.round((Math.hypot(dx, dy) / 0.52) * 20) / 20, 0.3, 2.5);
            const nextDeg = clamp(Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) / 5) * 5, -50, 60);
            if (Number.isFinite(nextV) && Number.isFinite(nextDeg)) {
              onUpdateParams({ speed1e6: nextV, entryAngleDeg: nextDeg });
            }
          }}
          palette={palette}
          fontSize={fs}
        />
        <DragHandle
          id="boundary-size"
          position={{ x: bx, y: 0 }}
          radius={sw * 6.5}
          color={palette.bField}
          label={`${params.mode === 'magnetic-focusing' ? 'R_B' : 'd'}=${d.toFixed(1)} m`}
          onDragClient={(cx, cy) => {
            const wp = clientToWorld(cx, cy);
            const raw = params.mode === 'scaling-circle' ? wp.x + 1.2 : Math.abs(wp.x);
            if (Number.isFinite(raw)) {
              onUpdateParams({ boundarySizeM: clamp(Math.round(raw * 10) / 10, 0.6, 2.2) });
            }
          }}
          palette={palette}
          fontSize={fs}
        />

        {/* Compact geometry readout pill inside top-left safe zone */}
        <g transform={`translate(${viewBox.minX + viewBox.width * 0.025}, ${viewBox.minY + viewBox.height * 0.09})`} style={{ pointerEvents: 'none', userSelect: 'none' }}>
          <rect
            x={0}
            y={0}
            width={fs * 17.6}
            height={fs * 3.45}
            rx={fs * 0.46}
            fill={palette.labelBg}
            stroke={palette.badgeBorder}
            strokeWidth={sw * 1.15}
          />
          <text x={fs * 0.68} y={fs * 1.18} fontSize={fs * 0.88} fontWeight={700} fill={palette.ink}>
            {`${statusBadge} · B=${params.bFieldT.toFixed(1)}T`}
          </text>
          <text x={fs * 0.68} y={fs * 2.52} fontSize={fs * 0.82} fontFamily="ui-monospace, SFMono-Regular, monospace" fill={paper ? '#334155' : '#cbd5e1'}>
            {`R=${R.toFixed(2)}m · α=${state.deflectionDeg.toFixed(1)}° · t=${state.flightTimeUs.toFixed(2)}μs`}
          </text>
        </g>

        <SmartLabelLayer labels={labels} fontSize={fs} palette={palette} />
      </g>
    );
  },
};
