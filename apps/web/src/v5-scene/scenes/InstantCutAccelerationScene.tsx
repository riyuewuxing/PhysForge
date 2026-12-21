import React from 'react';
import { degToRad } from '@physforge/physics-core';
import type { InstantCutParams, InstantCutState } from '@physforge/simulations/gk-mech-instant-cut-acceleration';
import { toSvgPoint } from '../Camera2D.js';
import {
  CoordinateGrid,
  FixedWall,
  getV5ThemePalette,
  HelicalSpring,
  LightRope,
  MetallicBlock,
  SmartLabelLayer,
  VectorArrow,
  type SmartSvgLabel,
} from '../SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from '../DeclarativeSceneRegistry.js';

export const instantCutAccelerationScene: DeclarativeSceneDefinition<InstantCutParams, InstantCutState> = {
  modelId: 'gk-mech-instant-cut-acceleration',
  defaultBounds: () => ({ minX: -4.4, maxX: 4.8, minY: -3.4, maxY: 3.2 }),
  showOscilloscopeByDefault: false,
  renderScene: ({ state, params, theme, activeLayers, viewBox, onTriggerAction }) => {
    const palette = getV5ThemePalette(theme);
    const idPrefix = 'v5-gk-mech-instant-cut-acceleration';
    const sw = 1.4 / Math.max(20, viewBox.pixelsPerUnit);
    const fs = 13 / Math.max(20, viewBox.pixelsPerUnit);

    const showApparatus = activeLayers.has('apparatus');
    const showCompare = activeLayers.has('compare-card');
    const showVectors = activeLayers.has('vectors');
    const cut = state.cutActive;
    const labels: SmartSvgLabel[] = [];

    const drawVerticalSpringTop = () => {
      const ceilY = 2.45;
      const aY = 0.75 + Math.max(-2.6, Math.min(1.1, state.yA));
      const bY = -0.95 + Math.max(-3.0, Math.min(1.1, state.yB));
      const springCut = cut && params.cutTarget === 'spring';
      const ropeCut = cut && params.cutTarget === 'rope';
      const strain = springCut ? 0 : (state.springExtension - state.equilibriumExtension * 0.6) / 0.5;
      const vecScale = 0.045;

      if (showVectors) {
        const aVecA = cut ? state.aACurrent : 0;
        const aVecB = cut ? state.aBCurrent : 0;
        if (Math.abs(aVecA) > 0.2) {
          labels.push({ id: 'aA', x: -1.95, y: aY + aVecA * vecScale * 0.5, text: `a_A=${aVecA.toFixed(1)}`, color: palette.accel, bold: true, scale: 0.92 });
        }
        if (Math.abs(aVecB) > 0.2) {
          labels.push({ id: 'aB', x: -1.95, y: bY + aVecB * vecScale * 0.5, text: `a_B=${aVecB.toFixed(1)}`, color: palette.accel, bold: true, scale: 0.92 });
        }
        labels.push({ id: 'fs', x: 0.9, y: (ceilY + aY + 0.3) * 0.5, text: `F弹=${state.springForce.toFixed(1)}N`, color: palette.force, scale: 0.88 });
      }

      return (
        <g>
          <FixedWall idPrefix={idPrefix} x1={-1.8} y1={ceilY} x2={0.6} y2={ceilY} thickness={0.28} strokeWidth={sw} palette={palette} />
          <HelicalSpring from={{ x: -0.6, y: ceilY }} to={{ x: -0.6, y: aY + 0.32 }} coils={8} amplitude={0.2} strainRatio={strain} strokeWidth={sw} palette={palette} cut={springCut} />
          <LightRope from={{ x: -0.6, y: aY - 0.32 }} to={{ x: -0.6, y: bY + 0.32 }} strokeWidth={sw} palette={palette} cut={ropeCut} slack={springCut} />
          <MetallicBlock id="A" idPrefix={idPrefix} cx={-0.6} cy={aY} width={0.86} height={0.64} variant="blue" label="A" subLabel={`${params.massA} kg`} strokeWidth={sw} fontSize={fs * 0.95} palette={palette} />
          <MetallicBlock id="B" idPrefix={idPrefix} cx={-0.6} cy={bY} width={0.86} height={0.64} variant="amber" label="B" subLabel={`${params.massB} kg`} strokeWidth={sw} fontSize={fs * 0.95} palette={palette} />
          {showVectors && cut && (
            <>
              <VectorArrow idPrefix={idPrefix} from={{ x: -1.25, y: aY }} to={{ x: -1.25, y: aY + Math.max(-1.2, Math.min(1.2, state.aACurrent * vecScale)) }} kind="accel" strokeWidth={sw} palette={palette} />
              <VectorArrow idPrefix={idPrefix} from={{ x: -1.25, y: bY }} to={{ x: -1.25, y: bY + Math.max(-1.2, Math.min(1.2, state.aBCurrent * vecScale)) }} kind="accel" strokeWidth={sw} palette={palette} />
            </>
          )}
        </g>
      );
    };

    const drawVerticalRopeTop = () => {
      const ceilY = 2.45;
      const aY = 0.75 + Math.max(-2.6, Math.min(1.1, state.yA));
      const bY = -0.95 + Math.max(-3.0, Math.min(1.1, state.yB));
      const ropeCut = cut && params.cutTarget === 'rope';
      const springCut = cut && params.cutTarget === 'spring';
      const strain = springCut ? 0 : (state.springExtension - state.equilibriumExtension * 0.6) / 0.5;
      const vecScale = 0.045;

      if (showVectors) {
        labels.push({ id: 'tTop', x: 0.55, y: (ceilY + aY + 0.3) * 0.5, text: `T=${state.ropeTension.toFixed(1)}N`, color: palette.rope, scale: 0.88 });
        labels.push({ id: 'fsBot', x: 0.55, y: (aY + bY) * 0.5, text: `F弹=${state.springForce.toFixed(1)}N`, color: palette.force, scale: 0.88 });
        if (cut) {
          labels.push({ id: 'aA', x: -1.65, y: aY, text: `a_A=${state.aACurrent.toFixed(1)}`, color: palette.accel, bold: true, scale: 0.9 });
          labels.push({ id: 'aB', x: -1.65, y: bY, text: `a_B=${state.aBCurrent.toFixed(1)}`, color: palette.accel, bold: true, scale: 0.9 });
        }
      }

      return (
        <g>
          <FixedWall idPrefix={idPrefix} x1={-1.8} y1={ceilY} x2={0.6} y2={ceilY} thickness={0.28} strokeWidth={sw} palette={palette} />
          <LightRope from={{ x: -0.6, y: ceilY }} to={{ x: -0.6, y: aY + 0.32 }} strokeWidth={sw} palette={palette} cut={ropeCut} />
          <HelicalSpring from={{ x: -0.6, y: aY - 0.32 }} to={{ x: -0.6, y: bY + 0.32 }} coils={7} amplitude={0.2} strainRatio={strain} strokeWidth={sw} palette={palette} cut={springCut} />
          <MetallicBlock id="A" idPrefix={idPrefix} cx={-0.6} cy={aY} width={0.86} height={0.64} variant="blue" label="A" subLabel={`${params.massA} kg`} strokeWidth={sw} fontSize={fs * 0.95} palette={palette} />
          <MetallicBlock id="B" idPrefix={idPrefix} cx={-0.6} cy={bY} width={0.86} height={0.64} variant="amber" label="B" subLabel={`${params.massB} kg`} strokeWidth={sw} fontSize={fs * 0.95} palette={palette} />
          {showVectors && cut && (
            <>
              <VectorArrow idPrefix={idPrefix} from={{ x: -1.25, y: aY }} to={{ x: -1.25, y: aY + Math.max(-1.3, Math.min(1.3, state.aACurrent * vecScale)) }} kind="accel" strokeWidth={sw} palette={palette} />
              {Math.abs(state.aBCurrent) > 0.2 && (
                <VectorArrow idPrefix={idPrefix} from={{ x: -1.25, y: bY }} to={{ x: -1.25, y: bY + Math.max(-1.3, Math.min(1.3, state.aBCurrent * vecScale)) }} kind="accel" strokeWidth={sw} palette={palette} />
              )}
            </>
          )}
        </g>
      );
    };

    const drawIncline = () => {
      const th = degToRad(params.angleDeg);
      const ct = Math.cos(th), st = Math.sin(th);
      const top = { x: 1.4, y: 1.9 };
      const bot = { x: top.x - 5.2 * ct, y: top.y - 5.2 * st };
      const along = (d: number, n = 0.34) => ({ x: top.x - d * ct - n * st, y: top.y - d * st + n * ct });
      const aPos = along(1.95 - Math.max(-1.2, Math.min(1.2, state.xA)));
      const bPos = along(3.55 - Math.max(-1.4, Math.min(1.0, state.xB)));
      const ropeCut = cut && params.cutTarget === 'rope';
      const springCut = cut && params.cutTarget === 'spring';

      return (
        <g>
          <FixedWall idPrefix={idPrefix} x1={bot.x} y1={bot.y} x2={top.x} y2={top.y} thickness={0.32} strokeWidth={sw} palette={palette} />
          <FixedWall idPrefix={idPrefix} x1={top.x - 0.1 * st} y1={top.y + 0.1 * ct} x2={top.x + 0.7 * st} y2={top.y + 0.85 * ct} thickness={0.22} strokeWidth={sw} palette={palette} />
          <HelicalSpring from={along(0.05)} to={along(1.62 - Math.max(-1.2, Math.min(1.2, state.xA)))} coils={7} amplitude={0.18} strainRatio={springCut ? 0 : 0.25} strokeWidth={sw} palette={palette} cut={springCut} />
          <LightRope from={along(2.3 - Math.max(-1.2, Math.min(1.2, state.xA)))} to={along(3.22 - Math.max(-1.4, Math.min(1.0, state.xB)))} strokeWidth={sw} palette={palette} cut={ropeCut} slack={springCut} />
          <MetallicBlock id="A" idPrefix={idPrefix} cx={aPos.x} cy={aPos.y} width={0.76} height={0.58} angleDeg={params.angleDeg} variant="blue" label="A" subLabel={`${params.massA}kg`} strokeWidth={sw} fontSize={fs * 0.85} palette={palette} />
          <MetallicBlock id="B" idPrefix={idPrefix} cx={bPos.x} cy={bPos.y} width={0.76} height={0.58} angleDeg={params.angleDeg} variant="amber" label="B" subLabel={`${params.massB}kg`} strokeWidth={sw} fontSize={fs * 0.85} palette={palette} />
        </g>
      );
    };

    const drawTiltedDualHang = () => {
      const th = degToRad(params.angleDeg);
      const L = 1.6;
      const anchor = { x: -1.1 - L * Math.sin(th), y: 0.2 + L * Math.cos(th) };
      const bob = { x: -1.1 + Math.max(-2.2, Math.min(2.2, state.xA)), y: 0.2 + Math.max(-2.4, Math.min(1.8, state.yA)) };
      const rightWallX = 0.85;
      const leftIsSpring = params.cutTarget === 'rope';
      return (
        <g>
          <FixedWall idPrefix={idPrefix} x1={anchor.x - 0.65} y1={anchor.y} x2={anchor.x + 0.65} y2={anchor.y} thickness={0.22} strokeWidth={sw} palette={palette} />
          <FixedWall idPrefix={idPrefix} x1={rightWallX} y1={-0.6} x2={rightWallX} y2={1.2} thickness={0.22} strokeWidth={sw} palette={palette} />
          {leftIsSpring ? (
            <HelicalSpring from={anchor} to={bob} coils={8} amplitude={0.18} strainRatio={0.22} strokeWidth={sw} palette={palette} />
          ) : (
            <LightRope from={anchor} to={bob} strokeWidth={sw} palette={palette} />
          )}
          <LightRope from={bob} to={{ x: rightWallX, y: 0.2 }} strokeWidth={sw} palette={palette} cut={cut} />
          <MetallicBlock id="A" idPrefix={idPrefix} cx={bob.x} cy={bob.y} width={0.68} height={0.68} variant="blue" label="A" subLabel={`${params.massA}kg`} strokeWidth={sw} fontSize={fs * 0.9} palette={palette} />
          {showVectors && (
            <VectorArrow idPrefix={idPrefix} from={bob} to={{ x: bob.x, y: bob.y - 0.95 }} kind="force" strokeWidth={sw} palette={palette} />
          )}
        </g>
      );
    };

    const cardPos = toSvgPoint({ x: 1.95, y: 2.05 });
    const btnPos = toSvgPoint({ x: 3.5, y: -1.32 });

    return (
      <g>
        <CoordinateGrid minX={-5} maxX={5} minY={-4} maxY={4} step={1} strokeWidth={sw * 0.7} palette={palette} showAxes={false} />

        {showApparatus &&
          (params.scenario === 'vertical-spring-top-rope-bottom'
            ? drawVerticalSpringTop()
            : params.scenario === 'vertical-rope-top-spring-bottom'
              ? drawVerticalRopeTop()
              : params.scenario === 'incline-spring-block-rope'
                ? drawIncline()
                : drawTiltedDualHang())}

        {/* Crisp t=0- vs t=0+ side-by-side comparison card inside SVG */}
        {showCompare && (
          <g transform={`translate(${cardPos.x}, ${cardPos.y})`}>
            <rect x={0} y={0} width={3.1} height={2.85} rx={0.18} fill={palette.labelBg} stroke={palette.badgeBorder} strokeWidth={sw * 1.4} />
            <text x={0.22} y={0.42} fontSize={fs * 0.92} fontWeight={700} fill={palette.ink}>t = 0⁻ vs t = 0⁺ 瞬时突变对比</text>
            <line x1={0.18} y1={0.62} x2={2.92} y2={0.62} stroke={palette.badgeBorder} strokeWidth={sw} />
            <text x={0.22} y={0.98} fontSize={fs * 0.8} fill={theme === 'projector' ? '#334155' : palette.muted}>剪断前 (t = 0⁻ 静力平衡)</text>
            <text x={0.22} y={1.32} fontSize={fs * 0.82} fontFamily="monospace" fill={palette.ink}>F弹={state.springForceMinus.toFixed(1)}N · T绳={state.ropeTensionMinus.toFixed(1)}N</text>
            <text x={0.22} y={1.62} fontSize={fs * 0.8} fontFamily="monospace" fill={theme === 'projector' ? '#334155' : palette.muted}>a_A = 0.00 · a_B = 0.00 m/s²</text>
            <line x1={0.18} y1={1.82} x2={2.92} y2={1.82} stroke={palette.badgeBorder} strokeWidth={sw} strokeDasharray={`${sw * 3} ${sw * 3}`} />
            <text x={0.22} y={2.12} fontSize={fs * 0.78} fontWeight={700} fill={cut ? palette.force : palette.accel}>剪断瞬间 (t = 0⁺)</text>
            <text x={0.22} y={2.48} fontSize={fs * 0.82} fontWeight={700} fontFamily="monospace" fill={palette.accel}>a_A={state.aAPlus.toFixed(2)} · a_B={state.aBPlus.toFixed(2)} m/s²</text>
          </g>
        )}

        {/* Interactive one-click Cut / Restore button right inside the SVG stage */}
        <g
          data-testid="v5-btn-cut-toggle"
          transform={`translate(${btnPos.x}, ${btnPos.y})`}
          style={{ cursor: 'pointer' }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onTriggerAction?.('toggle-cut');
          }}
        >
          <rect
            x={-1.15}
            y={-0.3}
            width={2.3}
            height={0.6}
            rx={0.3}
            fill={cut ? '#0284c7' : '#e11d48'}
            stroke="rgba(255,255,255,0.4)"
            strokeWidth={sw * 1.4}
          />
          <text x={0} y={0} textAnchor="middle" dominantBaseline="central" fontSize={fs * 0.88} fontWeight={700} fill="#ffffff">
            {cut ? '↺ 恢复连接 (t = 0⁻)' : '✂ 一键剪断 (t = 0⁺)'}
          </text>
        </g>

        <SmartLabelLayer labels={labels} fontSize={fs} palette={palette} />
      </g>
    );
  },
};
