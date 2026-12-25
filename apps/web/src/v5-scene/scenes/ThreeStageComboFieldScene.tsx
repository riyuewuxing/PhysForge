import React from 'react';
import {
  getThreeStageGeometry,
  type ThreeStageComboParams,
  type ThreeStageComboState,
} from '@physforge/simulations/gk-em-three-stage-combo-field';
import { toSvgPoint } from '../Camera2D.js';
import {
  CoordinateGrid,
  DragHandle,
  getV5ThemePalette,
  GlowingTrail,
  SmartLabelLayer,
  UniformFieldRegion,
  type SmartSvgLabel,
} from '../SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from '../DeclarativeSceneRegistry.js';

export const threeStageComboFieldScene: DeclarativeSceneDefinition<ThreeStageComboParams, ThreeStageComboState> = {
  modelId: 'gk-em-three-stage-combo-field',
  defaultBounds: (p) => {
    const geom = getThreeStageGeometry(p);
    return { minX: geom.accelStartX - 0.6, maxX: geom.bEndX + 1.2, minY: -2.9, maxY: 2.9 };
  },
  showOscilloscopeByDefault: true,
  renderScene: ({ state, params, theme, activeLayers, viewBox, clientToWorld, onUpdateParams }) => {
    const palette = getV5ThemePalette(theme);
    const idPrefix = 'v5-gk-em-three-stage-combo-field';
    const sw = 1.4 / Math.max(20, viewBox.pixelsPerUnit);
    const fs = 13 / Math.max(20, viewBox.pixelsPerUnit);
    const geom = getThreeStageGeometry(params);
    const a = state.analytics;

    const showFields = activeLayers.has('fields');
    const showCircle = activeLayers.has('circle-guide');
    const showTrail = activeLayers.has('trail');

    const pSvg = toSvgPoint({ x: state.x, y: state.y });
    const cSvg = toSvgPoint({ x: a.centerX, y: a.centerY });
    const topPlate = toSvgPoint({ x: geom.deflectStartX, y: geom.plateHalfGap });
    const botPlate = toSvgPoint({ x: geom.deflectStartX, y: -geom.plateHalfGap });

    const labels: SmartSvgLabel[] = [
      { id: 's1', x: (geom.accelStartX + geom.deflectStartX) * 0.5, y: 2.15, text: `① 加速 U₁=${params.uAccelV}V`, color: palette.eField, bold: true, scale: 0.88 },
      { id: 's2', x: (geom.deflectStartX + geom.deflectEndX) * 0.5, y: 2.15, text: `② 偏转 U₂=${params.uDeflectV}V`, color: palette.eField, bold: true, scale: 0.88 },
      { id: 's3', x: (geom.deflectEndX + geom.bEndX) * 0.5, y: 2.15, text: `③ 磁场 B=${params.bFieldT.toFixed(2)}T`, color: palette.bField, bold: true, scale: 0.88 },
    ];
    if (Number.isFinite(a.cyclotronR) && a.cyclotronR < 20) {
      const statusText = a.tangentStatus === 'exact'
        ? '（精确相切）'
        : a.tangentStatus === 'returns'
          ? '（高于临界·折返）'
          : '（低于临界·穿出）';
      labels.push({
        id: 'bmin',
        x: geom.bEndX,
        y: -2.1,
        text: `B_临=${a.bMinTangent.toFixed(6)}T${statusText}`,
        color: a.tangentToRight ? palette.velocity : a.returnsToDeflect ? '#f59e0b' : palette.muted,
        bold: a.tangentToRight,
        scale: 0.8,
      });
    }
    labels.push({
      id: 'strip-note',
      x: (geom.deflectEndX + geom.bEndX) * 0.5,
      y: 2.52,
      text: 'x∈(2.4, 2.4+W_B] 匀强磁场（竖直宽带）· 极板仅 |y|≤1.3',
      color: palette.muted,
      bold: false,
      scale: 0.72,
    });

    return (
      <g>
        <CoordinateGrid minX={-3} maxX={10} minY={-4} maxY={4} step={1} strokeWidth={sw * 0.7} palette={palette} />

        {showFields && (
          <>
            {/* Stage 1: Accelerating Electric Field */}
            <UniformFieldRegion
              idPrefix={idPrefix}
              minX={geom.accelStartX}
              maxX={geom.deflectStartX}
              minY={-geom.plateHalfGap}
              maxY={geom.plateHalfGap}
              kind={params.chargeC >= 0 ? 'e-right' : 'e-left'}
              strokeWidth={sw}
              fontSize={fs}
              palette={palette}
            />
            {/* Stage 2: Deflecting Plates */}
            <UniformFieldRegion
              idPrefix={idPrefix}
              minX={geom.deflectStartX}
              maxX={geom.deflectEndX}
              minY={-geom.plateHalfGap}
              maxY={geom.plateHalfGap}
              kind={params.uDeflectV >= 0 ? 'e-down' : 'e-up'}
              strokeWidth={sw}
              fontSize={fs}
              palette={palette}
            />
            {/* Metallic top & bottom deflecting plates */}
            <rect x={topPlate.x} y={topPlate.y - 0.14} width={geom.deflectEndX - geom.deflectStartX} height={0.14} rx={0.04} fill={palette.rail} />
            <rect x={botPlate.x} y={botPlate.y} width={geom.deflectEndX - geom.deflectStartX} height={0.14} rx={0.04} fill={palette.rail} />

            {/* Stage 3: Bounded Magnetic Field */}
            <UniformFieldRegion
              idPrefix={idPrefix}
              minX={geom.deflectEndX}
              maxX={geom.bEndX}
              minY={-2.05}
              maxY={2.05}
              kind={params.bFieldT >= 0 ? 'b-in' : 'b-out'}
              strokeWidth={sw}
              fontSize={fs}
              palette={palette}
            />
          </>
        )}

        {/* Analytical cyclotron circle guide */}
        {showCircle && Number.isFinite(a.cyclotronR) && a.cyclotronR > 0.1 && a.cyclotronR < 10 && !a.hitsDeflectPlate && (
          <g opacity={0.52}>
            <circle cx={cSvg.x} cy={cSvg.y} r={a.cyclotronR} fill="none" stroke={palette.bField} strokeWidth={sw * 1.4} strokeDasharray={`${sw * 5} ${sw * 4}`} />
            <circle cx={cSvg.x} cy={cSvg.y} r={sw * 4.5} fill={palette.accel} />
            <text x={cSvg.x} y={cSvg.y - fs * 0.65} textAnchor="middle" fontSize={fs * 0.8} fontWeight={700} fill={palette.accel}>
              O (R={a.cyclotronR.toFixed(2)}m)
            </text>
          </g>
        )}

        {/* Trails */}
        {showTrail && state.secondaryTrail.length > 1 && (
          <GlowingTrail idPrefix={idPrefix} points={state.secondaryTrail} color={palette.particleAlt} strokeWidth={sw} dashed opacity={0.78} />
        )}
        {showTrail && state.trail.length > 1 && (
          <GlowingTrail idPrefix={idPrefix} points={state.trail} color={palette.particle} strokeWidth={sw} />
        )}

        {/* Moving charged particle */}
        <g data-v5-primary-body="true" data-body-id="particle">
          <circle cx={pSvg.x} cy={pSvg.y} r={0.22} fill={palette.particle} fillOpacity={0.25} />
          <circle cx={pSvg.x} cy={pSvg.y} r={0.12} fill={palette.particle} stroke="#ffffff" strokeWidth={sw * 1.2} />
        </g>

        {/* Direct draggable magnetic boundary width handle */}
        <DragHandle
          id="b-width"
          position={{ x: geom.bEndX, y: 0 }}
          radius={0.18}
          color={palette.bField}
          label={`W_B=${params.bWidthM.toFixed(1)}m`}
          palette={palette}
          fontSize={fs}
          onDragClient={(cx, cy) => {
            const wp = clientToWorld(cx, cy);
            const nextW = Math.max(1.0, Math.min(4.5, Math.round((wp.x - geom.deflectEndX) * 10) / 10));
            onUpdateParams({ bWidthM: nextW });
          }}
        />

        <SmartLabelLayer labels={labels} fontSize={fs} palette={palette} />
      </g>
    );
  },
};
