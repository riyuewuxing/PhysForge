import React from 'react';
import {
  BLOCK_WIDTH,
  WALL_X,
  type CollisionSpringParams,
  type CollisionSpringState,
} from '@physforge/simulations/gk-mech-collision-spring-energy';
import { toSvgPoint } from '../Camera2D.js';
import {
  CoordinateGrid,
  FixedWall,
  getV5ThemePalette,
  HelicalSpring,
  MetallicBlock,
  SmartLabelLayer,
  VectorArrow,
  type SmartSvgLabel,
} from '../SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from '../DeclarativeSceneRegistry.js';

export const collisionSpringEnergyScene: DeclarativeSceneDefinition<CollisionSpringParams, CollisionSpringState> = {
  modelId: 'gk-mech-collision-spring-energy',
  defaultBounds: () => ({ minX: -3.2, maxX: 4.8, minY: -1.8, maxY: 2.6 }),
  getDynamicBounds: (s, p) => {
    const minX = Math.min(-3.2, s.x1 - 1.2, s.x2 - 1.2);
    const maxX = Math.max(p.mode === 'wall-spring-rebound' ? WALL_X + 0.8 : 4.8, s.x1 + 1.2, s.x2 + 1.2);
    return { minX, maxX, minY: -1.8, maxY: 2.6 };
  },
  showOscilloscopeByDefault: true,
  renderScene: ({ state, params, theme, activeLayers, viewBox }) => {
    const palette = getV5ThemePalette(theme);
    const idPrefix = 'v5-gk-mech-collision-spring-energy';
    const sw = 1.4 / Math.max(20, viewBox.pixelsPerUnit);
    const fs = 13 / Math.max(20, viewBox.pixelsPerUnit);

    const showTrack = activeLayers.has('track');
    const showBars = activeLayers.has('energy-bars');
    const showVectors = activeLayers.has('vectors');

    const blockH = 0.68;
    const blockY = blockH * 0.5;
    const springRightX = state.x2 - BLOCK_WIDTH * 0.5;
    const springLeftX =
      state.phase === 'approach' || state.phase === 'separated'
        ? springRightX - params.springRestLength
        : state.x1 + BLOCK_WIDTH * 0.5;
    const strain = state.compression / Math.max(0.2, params.springRestLength * 0.4);

    const labels: SmartSvgLabel[] = [];
    if (showVectors) {
      if (Math.abs(state.v1) > 0.05) {
        labels.push({ id: 'v1', x: state.x1, y: blockY + 0.85, text: `v₁=${state.v1.toFixed(2)}`, color: palette.velocity, bold: true, scale: 0.88 });
      }
      if (Math.abs(state.v2) > 0.05) {
        labels.push({ id: 'v2', x: state.x2, y: blockY + 0.85, text: `v₂=${state.v2.toFixed(2)}`, color: palette.velocity, bold: true, scale: 0.88 });
      }
      labels.push({
        id: 'phase',
        x: (state.x1 + state.x2) * 0.5,
        y: 1.78,
        text:
          state.phase === 'approach'
            ? '接近阶段'
            : state.phase === 'wall-hold'
              ? '靠墙压缩（动量不守恒）'
              : state.phase === 'locked'
                ? '共速粘连锁定'
                : state.phase === 'separated'
                  ? '恢复原长 · 已分离'
                  : '弹簧耦合压缩/回弹（动量守恒）',
        color: palette.ink,
        bold: true,
        scale: 0.9,
      });
    }

    const barMaxE = Math.max(1, state.initialEnergy);
    const barOrigin = { x: viewBox.minX + viewBox.width * 0.035, y: viewBox.minY + viewBox.height * 0.11 };
    const barH = 1.05;
    const barW = 0.28;
    const bars = [
      { key: 'ke1', label: 'Ek1', val: state.ke1, color: '#38bdf8' },
      { key: 'ke2', label: 'Ek2', val: state.ke2, color: '#fbbf24' },
      { key: 'ep', label: 'Ep', val: state.ep, color: '#fb7185' },
    ];

    return (
      <g>
        <CoordinateGrid minX={-12} maxX={18} minY={-3} maxY={4} step={1} strokeWidth={sw * 0.7} palette={palette} />

        {showTrack && (
          <>
            <FixedWall idPrefix={idPrefix} x1={-12} y1={0} x2={18} y2={0} thickness={0.32} strokeWidth={sw} palette={palette} />
            {params.mode === 'wall-spring-rebound' && (
              <FixedWall idPrefix={idPrefix} x1={WALL_X} y1={0} x2={WALL_X} y2={1.65} thickness={0.28} strokeWidth={sw} palette={palette} />
            )}
          </>
        )}

        <HelicalSpring
          from={{ x: springLeftX, y: blockY }}
          to={{ x: springRightX, y: blockY }}
          coils={9}
          amplitude={0.22}
          strainRatio={-strain}
          strokeWidth={sw}
          palette={palette}
        />

        <MetallicBlock
          id="A"
          idPrefix={idPrefix}
          cx={state.x1}
          cy={blockY}
          width={BLOCK_WIDTH}
          height={blockH}
          variant="blue"
          label="A"
          subLabel={`${params.m1} kg`}
          strokeWidth={sw}
          fontSize={fs * 0.92}
          palette={palette}
        />

        <MetallicBlock
          id="B"
          idPrefix={idPrefix}
          cx={state.x2}
          cy={blockY}
          width={BLOCK_WIDTH}
          height={blockH}
          variant="amber"
          label="B"
          subLabel={`${params.m2} kg`}
          strokeWidth={sw}
          fontSize={fs * 0.92}
          palette={palette}
        />

        {showVectors && (
          <>
            <VectorArrow idPrefix={idPrefix} from={{ x: state.x1, y: blockY + 0.52 }} to={{ x: state.x1 + Math.max(-1.6, Math.min(1.6, state.v1 * 0.22)), y: blockY + 0.52 }} kind="velocity" strokeWidth={sw} palette={palette} />
            <VectorArrow idPrefix={idPrefix} from={{ x: state.x2, y: blockY + 0.52 }} to={{ x: state.x2 + Math.max(-1.6, Math.min(1.6, state.v2 * 0.22)), y: blockY + 0.52 }} kind="velocity" strokeWidth={sw} palette={palette} />
          </>
        )}

        {showBars && (
          <g transform={`translate(${barOrigin.x}, ${barOrigin.y})`}>
            <rect x={-0.14} y={-0.12} width={bars.length * 0.48 + 0.16} height={barH + 0.52} rx={0.1} fill={palette.labelBg} stroke={palette.badgeBorder} strokeWidth={sw * 1.2} />
            {bars.map((b, idx) => {
              const frac = Math.max(0, Math.min(1, b.val / barMaxE));
              const h = frac * barH;
              const bx = idx * 0.48 + 0.08;
              return (
                <g key={b.key}>
                  <rect x={bx} y={0} width={barW} height={barH} rx={0.04} fill="rgba(148,163,184,0.12)" />
                  <rect x={bx} y={barH - h} width={barW} height={h} rx={0.04} fill={b.color} />
                  <text x={bx + barW * 0.5} y={barH + 0.22} textAnchor="middle" fontSize={fs * 0.65} fontWeight={700} fill={palette.ink}>
                    {b.label}
                  </text>
                </g>
              );
            })}
          </g>
        )}

        <SmartLabelLayer labels={labels} fontSize={fs} palette={palette} />
      </g>
    );
  },
};
