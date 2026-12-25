import React from 'react';
import { degToRad } from '@physforge/physics-core';
import type {
  BlockConveyorParams,
  BlockConveyorState,
} from '../../../../../simulations/mech-block-conveyor/engine.js';
import { toSvgPoint } from '../Camera2D.js';
import {
  DragHandle,
  getV5ThemePalette,
  MetallicBlock,
  SmartLabelLayer,
  VectorArrow,
  type SmartSvgLabel,
} from '../SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from '../DeclarativeSceneRegistry.js';

function slopeWorld(params: BlockConveyorParams, sAlong: number, nNormal = 0) {
  const a = params.systemMode === 'conveyor' ? degToRad(params.inclineDeg) : 0;
  const c = Math.cos(a);
  const si = Math.sin(a);
  return { x: sAlong * c - nNormal * si, y: sAlong * si + nNormal * c };
}

function isFiniteCarrier(params: BlockConveyorParams): boolean {
  return (
    typeof params.carrierLengthM === 'number' &&
    Number.isFinite(params.carrierLengthM) &&
    params.carrierLengthM > 0
  );
}

export const blockConveyorScene: DeclarativeSceneDefinition<BlockConveyorParams, BlockConveyorState> = {
  modelId: 'mech-block-conveyor',
  showOscilloscopeByDefault: true,
  defaultBounds: (params) => {
    const finite = isFiniteCarrier(params);
    const half = finite ? Math.max(2.6, (params.carrierLengthM ?? 8) * 0.5 + 0.9) : 5.2;
    const theta = params.systemMode === 'conveyor' ? degToRad(params.inclineDeg) : 0;
    const dy = half * Math.abs(Math.sin(theta));
    return {
      minX: -half * Math.cos(theta) - 0.8,
      maxX: half * Math.cos(theta) + 0.8,
      minY: -2.1 - dy,
      maxY: 2.3 + dy,
    };
  },
  getDynamicBounds: (state, params) => {
    const finite = isFiniteCarrier(params);
    if (finite) return null;
    if (params.systemMode === 'plank') {
      const plankHalf = 3.2;
      const minS = Math.min(state.xBlock - 2.2, state.xCarrier - plankHalf - 1.0);
      const maxS = Math.max(state.xBlock + 2.2, state.xCarrier + plankHalf + 1.0);
      return { minX: minS, maxX: maxS, minY: -2.1, maxY: 2.4 };
    }
    // Infinite conveyor tracks block cleanly along the slope while belt/ruler scroll past
    const a = degToRad(params.inclineDeg);
    const c = Math.cos(a);
    const si = Math.sin(a);
    const bx = state.xBlock * c;
    const by = state.xBlock * si;
    return {
      minX: bx - 5.0,
      maxX: bx + 5.0,
      minY: by - 2.4,
      maxY: by + 2.5,
    };
  },
  getFollowTarget: (state, params) => {
    if (isFiniteCarrier(params)) return null;
    return slopeWorld(params, state.xBlock, 0.3);
  },
  renderScene: ({ state, params, theme, activeLayers, presentationMode, viewBox, clientToWorld, onUpdateParams }) => {
    const palette = getV5ThemePalette(theme);
    const paper = theme === 'projector';
    const idPrefix = 'v5-mech-block-conveyor';
    const sw = 1.35 / Math.max(20, viewBox.pixelsPerUnit);
    const fs = 13 / Math.max(20, viewBox.pixelsPerUnit);

    const isBelt = params.systemMode === 'conveyor';
    const finite = isFiniteCarrier(params);
    const angleDeg = isBelt ? params.inclineDeg : 0;
    const angleRad = degToRad(angleDeg);
    const cosA = Math.cos(angleRad);
    const sinA = Math.sin(angleRad);

    const showCarrier = activeLayers.has('carrier');
    const showBlock = activeLayers.has('block');
    const showScratch = activeLayers.has('scratchTrack');
    const showVectors = activeLayers.has('forceAndVelocity');
    const showEvents = activeLayers.has('eventPins');

    const beltDepth = isBelt ? 0.56 : 0.34;
    const blockW = 0.78;
    const blockH = 0.62;
    const plankHalfLen = finite ? (params.carrierLengthM ?? 8) * 0.5 : 3.4;

    // Visible span in slope-aligned coordinate `s`
    const centerS = (viewBox.minX + viewBox.width * 0.5) * cosA + (-viewBox.minY - viewBox.height * 0.5) * sinA;
    const halfVis = Math.hypot(viewBox.width, viewBox.height) * 0.55 + 2.0;
    const leftS = finite ? -(params.carrierLengthM ?? 8) * 0.5 : centerS - halfVis;
    const rightS = finite ? (params.carrierLengthM ?? 8) * 0.5 : centerS + halfVis;

    // Belt tread animation phase (world meters)
    const treadSpacing = 0.65;
    const beltPhase = isBelt ? ((params.beltVelocity * state.t) % treadSpacing + treadSpacing) % treadSpacing : 0;

    // Ruler ticks (1.0x world-space meter scale scrolling past)
    const meterTicks: number[] = [];
    const tickStart = Math.floor(leftS);
    const tickEnd = Math.ceil(rightS);
    for (let xm = tickStart; xm <= tickEnd && meterTicks.length < 80; xm += 1) {
      meterTicks.push(xm);
    }

    // 0.35x parallax sky/ground guide lines for clear velocity sensation
    const parallaxSpacing = 2.4;
    const parallaxOffset = -centerS * 0.65;
    const pStart = Math.floor((viewBox.minX - parallaxOffset) / parallaxSpacing) * parallaxSpacing;
    const parallaxLines: number[] = [];
    for (let px = pStart; px + parallaxOffset <= viewBox.minX + viewBox.width + parallaxSpacing && parallaxLines.length < 40; px += parallaxSpacing) {
      parallaxLines.push(px + parallaxOffset);
    }

    const labels: SmartSvgLabel[] = [];
    const vecScale = 0.28;
    const fScale = 0.085;
    const clampVec = (v: number, cap = 2.1) => Math.max(-cap, Math.min(cap, v));

    // Scratch strip bounds in carrier coordinates
    const scratchStartS = state.xCarrier + state.scratchMinM;
    const scratchEndS = state.xCarrier + state.scratchMaxM;
    const scratchLen = Math.max(0, scratchEndS - scratchStartS);

    if (showVectors) {
      if (Math.abs(state.vBlock) > 0.05) {
        const tip = slopeWorld(params, state.xBlock + clampVec(state.vBlock * vecScale), blockH + 0.38);
        labels.push({
          id: 'v1',
          x: tip.x,
          y: tip.y + 0.26,
          text: `v₁=${state.vBlock.toFixed(2)} m/s`,
          color: palette.velocity,
          bold: true,
          scale: 0.85,
        });
      }
      if (Math.abs(state.vCarrier) > 0.05) {
        const vTip = slopeWorld(params, state.xCarrier + clampVec(state.vCarrier * vecScale), -beltDepth - 0.56);
        labels.push({
          id: 'v2',
          x: vTip.x,
          y: vTip.y - 0.24,
          text: `${isBelt ? 'v带' : 'v₂'}=${state.vCarrier.toFixed(2)} m/s`,
          color: palette.accel,
          bold: true,
          scale: 0.84,
        });
      }
      if (Math.abs(state.frictionOnBlockN) > 0.05) {
        const fDir = state.frictionOnBlockN >= 0 ? 1 : -1;
        const fStartS = state.xBlock + fDir * (blockW * 0.5 + 0.05);
        const fLen = Math.max(0.45, Math.min(1.35, Math.abs(state.frictionOnBlockN * fScale)));
        const fEndS = fStartS + fDir * fLen;
        const fTip = slopeWorld(params, fEndS, 0.14);
        labels.push({
          id: 'f1',
          x: fTip.x + fDir * 0.52 * cosA,
          y: fTip.y + fDir * 0.52 * sinA + 0.44,
          text: `f₁=${state.frictionOnBlockN.toFixed(2)} N (${state.coMovingLocked ? '静' : '滑'})`,
          color: palette.force,
          bold: true,
          scale: 0.82,
        });
      }
      if (!isBelt && Math.abs(state.groundFrictionN) > 0.05) {
        const fgTip = slopeWorld(params, state.xCarrier + clampVec(state.groundFrictionN * fScale, 1.4), -beltDepth - 0.16);
        labels.push({
          id: 'fg',
          x: fgTip.x,
          y: fgTip.y - 0.34,
          text: `f地=${state.groundFrictionN.toFixed(2)} N`,
          color: palette.muted,
          scale: 0.78,
        });
      }
    }

    if (showEvents && state.coMovingLocked && state.t > 0.02) {
      const p = slopeWorld(params, state.xBlock, blockH + 1.05);
      labels.push({
        id: 'ev-comove',
        x: p.x,
        y: p.y,
        text: '共速锁定 v₁ = v₂（摩擦力突变）',
        color: paper ? '#0369a1' : '#38bdf8',
        bold: true,
        scale: 0.86,
      });
    }
    if (showEvents && state.terminal) {
      const p = slopeWorld(params, state.xBlock, blockH + 1.05);
      labels.push({
        id: 'ev-term',
        x: p.x,
        y: p.y,
        text: state.terminal === 'left-edge' ? '到达左端脱离边界' : '到达右端脱离边界',
        color: palette.force,
        bold: true,
        scale: 0.88,
      });
    }

    const canDragInit = state.t === 0 && !state.terminal;
    const carrierOrigin = slopeWorld(params, state.xCarrier, -beltDepth - 0.45);
    const carrierHandlePos = slopeWorld(params, state.xCarrier + state.vCarrier * vecScale, -beltDepth - 0.45);
    const blockOrigin = slopeWorld(params, state.xBlock, blockH + 0.36);
    const blockHandlePos = slopeWorld(params, state.xBlock + state.vBlock * vecScale, blockH + 0.36);

    const projectSpeed = (clientX: number, clientY: number, origin: { x: number; y: number }) => {
      const wp = clientToWorld(clientX, clientY);
      return Math.round((((wp.x - origin.x) * cosA + (wp.y - origin.y) * sinA) / vecScale) * 2) / 2;
    };

    // Transform group maps slope-aligned (s, n_up) directly into SVG (s, -n_up) rotated by -angleDeg
    const beltFadeGradId = `${idPrefix}-belt-fade`;
    const beltBodyGradId = `${idPrefix}-belt-body`;
    const plankGradId = `${idPrefix}-plank-body`;

    const plankLeft = finite
      ? -plankHalfLen
      : Math.min(state.xCarrier - plankHalfLen, state.xBlock - 1.4, scratchStartS - 0.6);
    const plankRight = finite
      ? plankHalfLen
      : Math.max(state.xCarrier + plankHalfLen, state.xBlock + 1.4, scratchEndS + 0.6);
    const rollerPositions: number[] = [];
    if (isBelt) {
      const rStep = 1.6;
      const r0 = finite ? leftS + beltDepth * 0.5 : Math.ceil((leftS + 0.5) / rStep) * rStep;
      const r1 = finite ? rightS - beltDepth * 0.5 : rightS - 0.5;
      for (let rx = r0; rx <= r1 + 1e-6 && rollerPositions.length < 32; rx += rStep) {
        rollerPositions.push(rx);
      }
      if (finite && rollerPositions.length >= 1) {
        if (Math.abs(rollerPositions[rollerPositions.length - 1]! - r1) > 0.25) {
          rollerPositions.push(r1);
        }
      }
    }

    return (
      <g>
        <defs>
          <linearGradient id={beltBodyGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={paper ? '#cbd5e1' : '#475569'} />
            <stop offset="50%" stopColor={paper ? '#94a3b8' : '#1e293b'} />
            <stop offset="100%" stopColor={paper ? '#cbd5e1' : '#334155'} />
          </linearGradient>
          <linearGradient id={plankGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={paper ? '#fde68a' : '#b48a54'} />
            <stop offset="55%" stopColor={paper ? '#d9a760' : '#78532b'} />
            <stop offset="100%" stopColor={paper ? '#b47b3c' : '#573b1d'} />
          </linearGradient>
          <linearGradient id={beltFadeGradId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="white" stopOpacity="0" />
            <stop offset="10%" stopColor="white" stopOpacity="1" />
            <stop offset="90%" stopColor="white" stopOpacity="1" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </linearGradient>
          <mask id={`${idPrefix}-infinite-mask`}>
            <rect x={leftS} y={-2} width={Math.max(1, rightS - leftS)} height={4} fill={`url(#${beltFadeGradId})`} />
          </mask>
        </defs>

        {/* 0.35x Parallax background lines */}
        <g opacity={0.45} aria-hidden="true">
          {parallaxLines.map((px, idx) => (
            <line
              key={`pl-${idx}`}
              x1={px}
              y1={viewBox.minY}
              x2={px}
              y2={viewBox.minY + viewBox.height}
              stroke={palette.grid}
              strokeWidth={sw * 0.9}
              strokeDasharray={`${sw * 8} ${sw * 10}`}
            />
          ))}
        </g>

        {/* Slope-aligned frame: physics (s, n) -> SVG (s, -n) rotated around origin */}
        <g transform={`rotate(${-angleDeg})`}>
          {/* 1.0x world-space meter ruler & 0 m origin post */}
          <g aria-hidden="true">
            {meterTicks.map((xm) => {
              const isZero = xm === 0;
              return (
                <g key={`tick-${xm}`}>
                  <line
                    x1={xm}
                    y1={beltDepth}
                    x2={xm}
                    y2={beltDepth + (isZero ? 0.34 : 0.16)}
                    stroke={isZero ? palette.accel : palette.muted}
                    strokeWidth={isZero ? sw * 2.1 : sw * 1.1}
                  />
                  <text
                    x={xm}
                    y={beltDepth + (isZero ? 0.56 : 0.38)}
                    textAnchor="middle"
                    fontSize={fs * (isZero ? 0.85 : 0.72)}
                    fontWeight={isZero ? 700 : 500}
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                    fill={isZero ? palette.accel : palette.muted}
                  >
                    {isZero ? '0 m' : `${xm}`}
                  </text>
                </g>
              );
            })}
            {/* Ground surface for plank mode */}
            {!isBelt && (
              <line
                x1={leftS - 6}
                y1={beltDepth}
                x2={rightS + 6}
                y2={beltDepth}
                stroke={palette.rail}
                strokeWidth={sw * 2.2}
              />
            )}
          </g>

          {/* Carrier: Conveyor Belt OR Long Plank */}
          {showCarrier && isBelt && (
            <g mask={finite ? undefined : `url(#${idPrefix}-infinite-mask)`}>
              <rect
                x={leftS}
                y={0}
                width={Math.max(1, rightS - leftS)}
                height={beltDepth}
                rx={finite ? beltDepth * 0.5 : 0}
                fill={`url(#${beltBodyGradId})`}
                stroke={palette.rail}
                strokeWidth={sw * 1.7}
              />
              {/* Top & bottom moving belt treads */}
              <line
                x1={leftS + (finite ? beltDepth * 0.45 : 0)}
                y1={sw * 2.6}
                x2={rightS - (finite ? beltDepth * 0.45 : 0)}
                y2={sw * 2.6}
                stroke={paper ? '#475569' : '#94a3b8'}
                strokeWidth={sw * 1.6}
                strokeDasharray={`${treadSpacing * 0.42} ${treadSpacing * 0.58}`}
                strokeDashoffset={-beltPhase}
              />
              <line
                x1={leftS + (finite ? beltDepth * 0.45 : 0)}
                y1={beltDepth - sw * 2.6}
                x2={rightS - (finite ? beltDepth * 0.45 : 0)}
                y2={beltDepth - sw * 2.6}
                stroke={paper ? '#64748b' : '#64748b'}
                strokeWidth={sw * 1.1}
                strokeDasharray={`${treadSpacing * 0.42} ${treadSpacing * 0.58}`}
                strokeDashoffset={beltPhase}
              />
              {/* Rotating rollers */}
              {rollerPositions.map((rx, idx) => {
                const rad = beltDepth * 0.34;
                const cy = beltDepth * 0.5;
                const rotDeg = ((params.beltVelocity * state.t) / Math.max(0.1, rad)) * (180 / Math.PI);
                return (
                  <g key={`roller-${idx}`} transform={`translate(${rx}, ${cy}) rotate(${rotDeg})`}>
                    <circle cx={0} cy={0} r={rad} fill={palette.bgSubtle} stroke={palette.rail} strokeWidth={sw * 1.4} />
                    <line x1={-rad * 0.7} y1={0} x2={rad * 0.7} y2={0} stroke={palette.muted} strokeWidth={sw * 1.1} />
                    <line x1={0} y1={-rad * 0.7} x2={0} y2={rad * 0.7} stroke={palette.muted} strokeWidth={sw * 1.1} />
                  </g>
                );
              })}
              {/* Finite endpoint caps */}
              {finite && (
                <>
                  <line x1={leftS} y1={-0.18} x2={leftS} y2={beltDepth + 0.14} stroke={palette.force} strokeWidth={sw * 2} strokeDasharray={`${sw * 3} ${sw * 2}`} />
                  <line x1={rightS} y1={-0.18} x2={rightS} y2={beltDepth + 0.14} stroke={palette.force} strokeWidth={sw * 2} strokeDasharray={`${sw * 3} ${sw * 2}`} />
                </>
              )}
            </g>
          )}

          {showCarrier && !isBelt && (
            <g data-body-id="plank">
              <rect
                x={plankLeft}
                y={0}
                width={Math.max(1.2, plankRight - plankLeft)}
                height={beltDepth}
                rx={0.05}
                fill={`url(#${plankGradId})`}
                stroke={palette.blockStroke}
                strokeWidth={sw * 1.6}
              />
              <text
                x={(plankLeft + plankRight) * 0.5}
                y={beltDepth * 0.52}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={fs * 0.78}
                fontWeight={700}
                fill={paper ? '#451a03' : '#fef3c7'}
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {`木板 m₂ = ${params.massPlank.toFixed(1)} kg${finite ? ` (L=${params.carrierLengthM} m)` : ''}`}
              </text>
            </g>
          )}

          {/* Glowing relative scratch strip anchored to carrier */}
          {showScratch && scratchLen > 0.01 && (
            <g>
              <rect
                x={scratchStartS}
                y={-0.06}
                width={scratchLen}
                height={0.09}
                rx={0.03}
                fill={palette.force}
                opacity={0.32}
                filter={`url(#${idPrefix}-glow)`}
              />
              <line
                x1={scratchStartS}
                y1={0}
                x2={scratchEndS}
                y2={0}
                stroke={palette.force}
                strokeWidth={sw * 3.1}
                strokeLinecap="round"
              />
              <text
                x={(scratchStartS + scratchEndS) * 0.5}
                y={-0.14}
                textAnchor="middle"
                fontSize={fs * 0.72}
                fontWeight={700}
                fill={palette.force}
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {`划痕 s_rel=${state.relativeScratch.toFixed(2)} m`}
              </text>
            </g>
          )}

          {/* Contact block m1 */}
          {showBlock && (
            <MetallicBlock
              id="m1"
              idPrefix={idPrefix}
              cx={state.xBlock}
              cy={blockH * 0.5}
              width={blockW}
              height={blockH}
              variant={state.coMovingLocked ? 'emerald' : 'blue'}
              label="m₁"
              subLabel={`${params.massBlock.toFixed(1)} kg`}
              strokeWidth={sw}
              fontSize={fs * 0.92}
              palette={palette}
            />
          )}
        </g>

        {/* World-space vector arrows */}
        {showVectors && (
          <g>
            {Math.abs(state.vBlock) > 0.05 && (
              <VectorArrow
                idPrefix={idPrefix}
                from={blockOrigin}
                to={slopeWorld(params, state.xBlock + clampVec(state.vBlock * vecScale), blockH + 0.36)}
                kind="velocity"
                strokeWidth={sw}
                palette={palette}
              />
            )}
            {Math.abs(state.vCarrier) > 0.05 && (
              <VectorArrow
                idPrefix={idPrefix}
                from={carrierOrigin}
                to={slopeWorld(params, state.xCarrier + clampVec(state.vCarrier * vecScale), -beltDepth - 0.45)}
                kind="accel"
                strokeWidth={sw}
                palette={palette}
              />
            )}
            {Math.abs(state.frictionOnBlockN) > 0.05 && (() => {
              const fDir = state.frictionOnBlockN >= 0 ? 1 : -1;
              const fStartS = state.xBlock + fDir * (blockW * 0.5 + 0.05);
              const fLen = Math.max(0.45, Math.min(1.35, Math.abs(state.frictionOnBlockN * fScale)));
              return (
                <VectorArrow
                  idPrefix={idPrefix}
                  from={slopeWorld(params, fStartS, 0.14)}
                  to={slopeWorld(params, fStartS + fDir * fLen, 0.14)}
                  kind="force"
                  strokeWidth={sw * 1.15}
                  palette={palette}
                />
              );
            })()}
            {!isBelt && Math.abs(state.groundFrictionN) > 0.05 && (
              <VectorArrow
                idPrefix={idPrefix}
                from={slopeWorld(params, state.xCarrier, -beltDepth - 0.16)}
                to={slopeWorld(params, state.xCarrier + clampVec(state.groundFrictionN * fScale, 1.4), -beltDepth - 0.16)}
                kind="muted"
                strokeWidth={sw}
                palette={palette}
              />
            )}
          </g>
        )}

        {/* Direct manipulation handles at t = 0 */}
        {canDragInit && showVectors && (
          <g>
            <DragHandle
              id="block-v0"
              position={blockHandlePos}
              radius={sw * 7}
              color={palette.velocity}
              label={`拖调 v₁₀=${params.blockInitialV.toFixed(1)} m/s`}
              onDragClient={(cx, cy) => {
                const v = Math.max(-6, Math.min(8, projectSpeed(cx, cy, blockOrigin)));
                if (Number.isFinite(v)) onUpdateParams({ blockInitialV: v });
              }}
              palette={palette}
              fontSize={fs}
            />
            <DragHandle
              id="carrier-v0"
              position={carrierHandlePos}
              radius={sw * 7}
              color={palette.accel}
              label={`拖调 ${isBelt ? 'v带' : 'v₂₀'}=${state.vCarrier.toFixed(1)} m/s`}
              onDragClient={(cx, cy) => {
                const raw = projectSpeed(cx, cy, carrierOrigin);
                if (!Number.isFinite(raw)) return;
                if (isBelt) {
                  onUpdateParams({ beltVelocity: Math.max(-6, Math.min(6, raw)) });
                } else {
                  onUpdateParams({ plankInitialV: Math.max(-4, Math.min(6, raw)) });
                }
              }}
              palette={palette}
              fontSize={fs}
            />
          </g>
        )}

        {/* Compact heat/energy status badge in top-left of view */}
        {(() => {
          const p = toSvgPoint({ x: viewBox.minX + viewBox.width * 0.03, y: -(viewBox.minY + viewBox.height * (presentationMode ? 0.19 : 0.10)) });
          return (
            <g transform={`translate(${p.x}, ${p.y})`} style={{ pointerEvents: 'none', userSelect: 'none' }}>
              <rect
                x={0}
                y={0}
                width={fs * 17.6}
                height={fs * 3.55}
                rx={fs * 0.48}
                fill={palette.labelBg}
                stroke={palette.badgeBorder}
                strokeWidth={sw * 1.2}
              />
              <text x={fs * 0.72} y={fs * 1.22} fontSize={fs * 0.94} fontWeight={700} fill={palette.ink}>
                {`${isBelt ? '传送带' : '木块—木板'} · ${state.coMovingLocked ? '共速锁定' : '相对滑动'}`}
              </text>
              <text x={fs * 0.72} y={fs * 2.62} fontSize={fs * 0.86} fontFamily="ui-monospace, SFMono-Regular, monospace" fill={paper ? '#334155' : '#cbd5e1'}>
                {`Q₁=${state.frictionHeat.toFixed(2)} J · s_rel=${state.relativeScratch.toFixed(2)} m`}
              </text>
            </g>
          );
        })()}

        <SmartLabelLayer labels={labels} fontSize={fs} palette={palette} />
      </g>
    );
  },
};
