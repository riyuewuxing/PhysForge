import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DiagramPrimitive,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import {
  drawInfiniteParallaxTrack,
  resolveDeadZoneCamera1D,
  type DeadZoneCamera1DState,
} from '../motionCameraKit.js';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawHorizontalDynamometer,
  drawInstrumentPanel,
  drawLabTrack,
  drawLabWoodBlock,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  frictionTransitionEngine,
  refreshManualPullState,
  resolveFrictionLoad,
  type FrictionTransitionParams,
  type FrictionTransitionState,
} from './engine.js';
import { frictionTransitionPresets } from './presets.js';

const BOARD_LEFT_X = -2.58;
const BOARD_RIGHT_X = 0.48;
const BLOCK_START_X = -2.06;
const BLOCK_DEADZONE_MAX_X = -1.06;
const BLOCK_SCALE_WORLD_PER_M = 0.4; // 死区起跑行程 2.5 m，之后无缝平滑跟拍
const FIXED_BLOCK_X = -1.24;
const TABLE_Y = -0.35;
const PULL_SCALE = 0.02; // m / N

function getPullBlockCamera(state: FrictionTransitionState): DeadZoneCamera1DState {
  return resolveDeadZoneCamera1D(state.x, {
    originWorld: BLOCK_START_X,
    scaleWorldPerM: BLOCK_SCALE_WORLD_PER_M,
    deadZoneMaxWorld: BLOCK_DEADZONE_MAX_X,
  });
}

function getPullBlockVisX(state: FrictionTransitionState): number {
  return getPullBlockCamera(state).bodyWorld;
}

function getPullBoardOffset(state: FrictionTransitionState): number {
  // 前 1.6 m 直观呈现活动木板右端真实拉出；超过后保持拉环在左半区安全视野内、板面木纹按真实位移连续滑过
  return clamp(state.x * 0.28, 0, 0.46);
}

type ScreenBox = { left: number; top: number; right: number; bottom: number };

function measureTextBox(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  h: number,
  align: CanvasTextAlign = 'center',
  baseline: CanvasTextBaseline = 'middle'
): ScreenBox {
  const w = ctx.measureText(text).width;
  const left = align === 'left' || align === 'start' ? cx : align === 'right' || align === 'end' ? cx - w : cx - w * 0.5;
  const top = baseline === 'top' || baseline === 'hanging' ? cy : baseline === 'bottom' ? cy - h : cy - h * 0.5;
  return { left, top, right: left + w, bottom: top + h };
}

function boxOverlapArea(a: ScreenBox, b: ScreenBox, pad = 2): number {
  const x = Math.max(0, Math.min(a.right + pad, b.right) - Math.max(a.left - pad, b.left));
  const y = Math.max(0, Math.min(a.bottom + pad, b.bottom) - Math.max(a.top - pad, b.top));
  return x * y;
}

function drawPlacedForceLabel(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  color: string,
  label: string,
  isPaper: boolean,
  viewport: { width: number; height: number },
  candidates: readonly { cx: number; cy: number }[],
  obstacles: ScreenBox[],
  bounds: ScreenBox
): void {
  const scale = labFontScale(viewport);
  ctx.save();
  ctx.font = labFont(11.5, viewport, 700, true);
  const tw = ctx.measureText(label).width;
  const padX = 6;
  const bw = tw + padX * 2;
  const bh = Math.round(18 * scale);

  let bestBox: ScreenBox | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  const evalCandidate = (rawCx: number, rawCy: number) => {
    const cx = clamp(rawCx, bounds.left + bw * 0.5, Math.max(bounds.left + bw * 0.5, bounds.right - bw * 0.5));
    const cy = clamp(rawCy, bounds.top + bh * 0.5, Math.max(bounds.top + bh * 0.5, bounds.bottom - bh * 0.5));
    const box: ScreenBox = { left: cx - bw * 0.5, top: cy - bh * 0.5, right: cx + bw * 0.5, bottom: cy + bh * 0.5 };
    let score = 0;
    for (const obs of obstacles) {
      score += boxOverlapArea(box, obs, 2) * 10;
    }
    score += Math.hypot(cx - anchorX, cy - anchorY) * 0.01;
    if (score < bestScore) {
      bestScore = score;
      bestBox = box;
    }
  };

  for (const c of candidates) {
    evalCandidate(c.cx, c.cy);
    if (bestScore < 1) break;
  }
  if (bestBox && bestScore >= 10) {
    for (const dy of [-bh - 10, bh + 10, -(bh * 2 + 18), bh * 2 + 18, -(bh * 3 + 26)]) {
      for (const dx of [0, -bw * 0.65, bw * 0.65, -bw * 1.15, bw * 1.15]) {
        evalCandidate(anchorX + dx, anchorY + dy);
      }
    }
  }

  const chosen = bestBox!;
  const chosenCx = (chosen.left + chosen.right) * 0.5;
  const chosenCy = (chosen.top + chosen.bottom) * 0.5;
  const dist = Math.hypot(chosenCx - anchorX, chosenCy - anchorY);

  if (dist > bh * 0.95) {
    const nearX = clamp(anchorX, chosen.left, chosen.right);
    const nearY = clamp(anchorY, chosen.top, chosen.bottom);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 1.1;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.lineTo(nearX, nearY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.90)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(chosen.left, chosen.top, bw, bh, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, chosenCx, chosenCy + 0.5);
  ctx.restore();

  obstacles.push(chosen);
}

function drawFrictionForceArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  isPaper: boolean,
  viewport: { width: number; height: number }
): ScreenBox {
  drawCrispVector(ctx, x1, y1, x2, y2, color, undefined, isPaper, viewport);
  return {
    left: Math.min(x1, x2) - 2,
    top: Math.min(y1, y2) - 5,
    right: Math.max(x1, x2) + 2,
    bottom: Math.max(y1, y2) + 5,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawBoardRail(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  thickness: number
): void {
  const half = thickness * 0.5;
  const grad = ctx.createLinearGradient(0, y - half, 0, y + half);
  grad.addColorStop(0, '#475569');
  grad.addColorStop(0.35, '#cbd5e1');
  grad.addColorStop(1, '#334155');
  ctx.save();
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(x1, y - half, Math.max(2, x2 - x1), thickness, 2);
  ctx.fill();
  ctx.restore();
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.6
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(6, len * 0.28));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.7, y2 - uy * head * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.45, y2 - uy * head + ux * head * 0.45);
  ctx.lineTo(x2 - ux * head + uy * head * 0.45, y2 - uy * head - ux * head * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const frictionTransitionPlugin: SimulationPluginV2<FrictionTransitionParams, FrictionTransitionState> = {
  meta: {
    id: 'tb-b1-friction-transition',
    title: '静摩擦力与滑动摩擦力突变实验',
    textbookRef: '人教版 必修第一册 第三章 第2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'apparatusMode',
      kind: 'select',
      label: '实验装置',
      defaultValue: 'pull-block',
      options: [
        { label: '装置 1：静止长木板 · 拉动木块', value: 'pull-block' },
        { label: '装置 2：教材改进 · 定测力计抽长木板', value: 'pull-board' },
      ],
    },
    {
      key: 'driveMode',
      kind: 'select',
      label: '拉动方式',
      defaultValue: 'ramp',
      options: [
        { label: '传感器匀增拉力（见证突变峰）', value: 'ramp' },
        { label: '手动设定恒定拉力 F_拉', value: 'manual' },
      ],
    },
    {
      key: 'pullForceN',
      kind: 'number',
      label: '手动拉力 F_拉',
      unit: 'N',
      min: 0,
      max: 40,
      step: 0.5,
      defaultValue: 10,
    },
    {
      key: 'rampRateNS',
      kind: 'number',
      label: '自动拉力增速 dF/dt',
      unit: 'N/s',
      min: 1,
      max: 8,
      step: 0.5,
      defaultValue: 3.0,
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '木块总质量 m',
      unit: 'kg',
      min: 1,
      max: 10,
      step: 0.5,
      defaultValue: 3.0,
    },
    {
      key: 'normalForceOverrideN',
      kind: 'number',
      label: '法向载荷 F_N（0 按 m·g）',
      unit: 'N',
      min: 0,
      max: 50,
      step: 1,
      defaultValue: 0,
    },
    {
      key: 'muStatic',
      kind: 'number',
      label: '最大静摩擦因数 μ_s',
      min: 0.2,
      max: 0.8,
      step: 0.05,
      defaultValue: 0.5,
    },
    {
      key: 'muKinetic',
      kind: 'number',
      label: '动摩擦因数 μ_k',
      min: 0.1,
      max: 0.7,
      step: 0.01,
      defaultValue: 0.35,
    },
  ],

  presets: frictionTransitionPresets,

  layers: [
    { id: 'apparatus', label: '长木板与弹簧测力计', defaultVisible: true },
    { id: 'forces', label: '水平受力矢量 (F_拉 与 f)', defaultVisible: true },
    { id: 'curve', label: '实时 f-F_拉 特征突变曲线', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'fPull', label: '外拉力 F_拉', unit: 'N', color: '#38bdf8' },
    { key: 'frictionN', label: '摩擦力 f', unit: 'N', color: '#fb7185' },
    { key: 'v', label: '木块速度 v', unit: 'm/s', color: '#fbbf24' },
    { key: 'a', label: '木块加速度 a', unit: 'm/s²', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.77, minY: -1.07, maxY: 1.57 }),

  engine: frictionTransitionEngine,

  applyParamEdit(state, prevParams, nextParams, changedKeys) {
    if (
      prevParams.apparatusMode === nextParams.apparatusMode &&
      prevParams.driveMode === 'manual' &&
      nextParams.driveMode === 'manual' &&
      changedKeys.length === 1 &&
      changedKeys[0] === 'pullForceN'
    ) {
      return {
        mode: 'reuse',
        nextState: refreshManualPullState(state, nextParams),
      };
    }
    return { mode: 'reset' };
  },

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    const isPullBoard = params.apparatusMode === 'pull-board';
    const load = resolveFrictionLoad(params);
    const loadSuffix = load.isNormalOverridden ? ` · N=${load.normal.toFixed(0)}N` : '';
    return [
      {
        id: 'friction-block-props',
        label: `${isPullBoard ? '抽木板' : '拉木块'} · m=${load.m.toFixed(1)}kg / μ_s=${load.muS.toFixed(2)}${loadSuffix}`,
        keys: ['apparatusMode', 'massKg', 'normalForceOverrideN', 'muStatic', 'muKinetic'],
        position: { x: -1.78, y: 1.12 },
        requiredLayer: 'apparatus',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const baseF = params.driveMode === 'manual' ? params.pullForceN : state.fPull;
    if (params.apparatusMode === 'pull-board') {
      const boardRightX = -0.68 + getPullBoardOffset(state);
      const handleX = Math.min(0.42, boardRightX + 0.14 + clamp(baseF, 0, 40) * 0.012);
      return [
        {
          id: 'pull-ring',
          label: `左右拖木板拉环调抽板力 F_抽 = ${baseF.toFixed(1)} N`,
          position: { x: handleX, y: TABLE_Y + 0.08 },
          origin: { x: boardRightX, y: TABLE_Y + 0.08 },
          hitSegment: {
            from: { x: boardRightX - 0.08, y: TABLE_Y + 0.08 },
            to: { x: Math.min(0.46, Math.max(handleX + 0.12, boardRightX + 0.42)), y: TABLE_Y + 0.08 },
          },
          showLabelWhenIdle: false,
          requiredLayer: 'apparatus',
          handleKind: 'vector',
          color: '#38bdf8',
          onDrag(worldPos) {
            const nextPull = clamp(Math.round(((worldPos.x - (boardRightX + 0.14)) / 0.012) * 2) / 2, 0, 40);
            return { driveMode: 'manual', pullForceN: nextPull };
          },
        },
      ];
    }

    const blockX = getPullBlockVisX(state);
    const originX = blockX + 0.32;
    const handleX = Math.min(0.38, originX + clamp(baseF, 0, 40) * PULL_SCALE);
    return [
      {
        id: 'pull-ring',
        label: `左右拖测力计拉环调 F_拉 = ${baseF.toFixed(1)} N`,
        position: { x: handleX, y: TABLE_Y + 0.28 },
        origin: { x: originX, y: TABLE_Y + 0.28 },
        hitSegment: {
          from: { x: originX, y: TABLE_Y + 0.28 },
          to: { x: Math.min(0.44, Math.max(handleX + 0.24, originX + 0.58)), y: TABLE_Y + 0.28 },
        },
        showLabelWhenIdle: false,
        requiredLayer: 'apparatus',
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextPull = clamp(Math.round(((worldPos.x - originX) / PULL_SCALE) * 2) / 2, 0, 40);
          return { driveMode: 'manual', pullForceN: nextPull };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const load = resolveFrictionLoad(params);
    const isPullBoard = params.apparatusMode === 'pull-board';
    const bx = isPullBoard ? FIXED_BLOCK_X : getPullBlockVisX(state);
    const vectors: ForceVectorItem[] = [
      {
        id: 'gravity',
        label: `G = ${load.gravityN.toFixed(1)} N`,
        origin: { x: bx, y: TABLE_Y + 0.34 },
        force: { x: 0, y: -load.gravityN },
        color: '#94a3b8',
        category: 'gravity',
      },
      {
        id: 'normal',
        label: `N = ${load.normal.toFixed(1)} N`,
        origin: { x: bx, y: TABLE_Y + 0.08 },
        force: { x: 0, y: load.normal },
        color: '#4ade80',
        category: 'normal',
      },
    ];
    if (load.isNormalOverridden && Math.abs(load.externalVerticalForceN) > 0.05) {
      const up = load.externalVerticalForceN > 0;
      vectors.push({
        id: 'external-vertical',
        label: `${up ? 'F_外↑' : 'F_外↓'} = ${Math.abs(load.externalVerticalForceN).toFixed(1)} N`,
        origin: { x: bx, y: TABLE_Y + 0.56 },
        force: { x: 0, y: load.externalVerticalForceN },
        color: '#a78bfa',
        category: 'other',
      });
    }
    if (isPullBoard) {
      if (state.frictionN > 0.05) {
        vectors.push(
          {
            id: 'spring-tension',
            label: `T_秤 = ${state.frictionN.toFixed(1)} N`,
            origin: { x: bx - 0.34, y: TABLE_Y + 0.34 },
            force: { x: -state.frictionN, y: 0 },
            color: '#38bdf8',
            category: 'tension',
          },
          {
            id: 'friction',
            label: `${state.isSliding ? 'f_滑' : 'f_静'} = ${state.frictionN.toFixed(1)} N`,
            origin: { x: bx + 0.34, y: TABLE_Y + 0.16 },
            force: { x: state.frictionN, y: 0 },
            color: '#fb7185',
            category: 'friction',
          }
        );
      }
      return vectors;
    }

    if (state.fPull > 0.05) {
      vectors.push({
        id: 'pull',
        label: `F_拉 = ${state.fPull.toFixed(1)} N`,
        origin: { x: bx + 0.34, y: TABLE_Y + 0.28 },
        force: { x: state.fPull, y: 0 },
        color: '#38bdf8',
        category: 'tension',
      });
    }
    if (state.frictionN > 0.05) {
      vectors.push({
        id: 'friction',
        label: `${state.isSliding ? 'f_滑' : 'f_静'} = ${state.frictionN.toFixed(1)} N`,
        origin: { x: bx - 0.34, y: TABLE_Y + 0.1 },
        force: { x: -state.frictionN, y: 0 },
        color: '#fb7185',
        category: 'friction',
      });
    }
    return vectors;
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const load = resolveFrictionLoad(params);
    const isPullBoard = params.apparatusMode === 'pull-board';
    const items: FormulaDisplayItem[] = [
      {
        id: 'friction-regime',
        label: state.isSliding ? '滑动摩擦力（动摩擦阶段）' : '静摩擦力（二力平衡阶段）',
        latex: state.isSliding
          ? load.isNormalOverridden
            ? 'f_{\\text{滑}} = \\mu_k N'
            : 'f_{\\text{滑}} = \\mu_k N = \\mu_k m g'
          : load.isNormalOverridden
            ? 'f_{\\text{静}} = F_{\\text{拉}} \\le f_{\\max} = \\mu_s N'
            : 'f_{\\text{静}} = F_{\\text{拉}} \\le f_{\\max} = \\mu_s m g',
        substitutedLatex: state.isSliding
          ? `f_{\\text{滑}} = ${load.muK.toFixed(2)}\\times ${load.normal.toFixed(1)} = ${state.kineticN.toFixed(2)}\\,\\text{N}`
          : `f_{\\text{静}} = ${state.frictionN.toFixed(2)}\\,\\text{N} \\le ${state.maxStaticN.toFixed(2)}\\,\\text{N}`,
      },
      {
        id: 'accel-law',
        label: isPullBoard ? '教材改进原理（木块静止平衡读数）' : '木块运动状态判定',
        latex: isPullBoard ? 'T_{\\text{秤}} = f\\quad (\\text{与抽板快慢/加速无关})' : 'a = \\frac{F_{\\text{拉}} - f}{m}',
        substitutedLatex: isPullBoard
          ? `T_{\\text{秤}} = ${state.frictionN.toFixed(2)}\\,\\text{N},\\quad x_{\\text{板}} = ${state.x.toFixed(2)}\\,\\text{m}`
          : `a = ${state.a.toFixed(2)}\\,\\text{m/s}^2,\\quad x = ${state.x.toFixed(2)}\\,\\text{m}`,
      },
    ];
    if (load.isNormalOverridden) {
      const extY = load.externalVerticalForceN;
      const dirText = extY >= 0 ? '\\uparrow' : '\\downarrow';
      items.push({
        id: 'vertical-balance',
        label: '竖直外载平衡（指定支持力）',
        latex: 'N + F_{\\text{外},y} = m g',
        substitutedLatex: `N = ${load.normal.toFixed(1)}\\,\\text{N},\\quad F_{\\text{外},y} = ${extY >= 0 ? '+' : '-'}${Math.abs(extY).toFixed(1)}\\,\\text{N}\\ (${dirText})`,
      });
    }
    return items;
  },

  exportDiagramIR(state, params): DiagramIR {
    const load = resolveFrictionLoad(params);
    const isPullBoard = params.apparatusMode === 'pull-board';
    const bx = isPullBoard ? FIXED_BLOCK_X : getPullBlockVisX(state);
    const primitives: DiagramPrimitive[] = [
      { kind: 'hatchedGround', x1: -2.4, y1: TABLE_Y, x2: 1.2, y2: TABLE_Y, depth: 0.16 },
      { kind: 'block', cx: bx, cy: TABLE_Y + 0.28, width: 0.68, height: 0.48, label: `m=${load.m.toFixed(1)}kg` },
      { kind: 'arrow', x1: bx + 0.34, y1: TABLE_Y + 0.28, x2: bx + 1.0, y2: TABLE_Y + 0.28, label: isPullBoard ? `f=${state.frictionN.toFixed(1)}N` : `F_拉=${state.fPull.toFixed(1)}N` },
      { kind: 'arrow', x1: bx - 0.34, y1: TABLE_Y + 0.12, x2: bx - 0.96, y2: TABLE_Y + 0.12, label: isPullBoard ? `T秤=${state.frictionN.toFixed(1)}N` : `f=${state.frictionN.toFixed(1)}N` },
      {
        kind: 'text',
        x: 1.3,
        y: 0.5,
        text: `${state.isSliding ? '滑动摩擦' : '静摩擦'} | N=${load.normal.toFixed(1)}N | f_max=${state.maxStaticN.toFixed(1)}N`,
        align: 'middle',
      },
    ];
    if (load.isNormalOverridden && Math.abs(load.externalVerticalForceN) > 0.05) {
      const up = load.externalVerticalForceN > 0;
      primitives.push({
        kind: 'arrow',
        x1: bx,
        y1: TABLE_Y + 0.52,
        x2: bx,
        y2: TABLE_Y + (up ? 0.98 : 0.12),
        label: `F外${up ? '↑' : '↓'}=${Math.abs(load.externalVerticalForceN).toFixed(1)}N`,
      });
    }
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.6, maxY: 1.6 },
      title: isPullBoard ? '定测力计抽长木板测摩擦力示意图' : '静摩擦与滑动摩擦突变受力图',
      primitives,
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const isPullBoard = params.apparatusMode === 'pull-board';
    const labelObstacles: ScreenBox[] = [];
    const scale = labFontScale(viewport);
    const curveLeftLimit = activeLayers.has('curve')
      ? worldToScreen(0.62, 1.48, viewport).x - 8
      : viewport.width - 8;
    const labelBounds: ScreenBox = {
      left: 6,
      top: 6,
      right: Math.max(120, curveLeftLimit),
      bottom: viewport.height - 6,
    };
    let pullBlockBox: ScreenBox | null = null;
    let pullDynoCapBox: ScreenBox | null = null;
    let pullDynoTubeBox: ScreenBox | null = null;
    let pullExtraWeightsCount = 0;

    // 1. 实验装置区（装置 1：死区跟拍 + 视差无限开放桌面；装置 2：教材改进定测力计连续抽长木板）
    if (activeLayers.has('apparatus')) {
      const pBL = worldToScreen(BOARD_LEFT_X, TABLE_Y, viewport);
      const pBR = worldToScreen(BOARD_RIGHT_X, TABLE_Y, viewport);
      const railH = Math.max(10, ppm * 0.085);

      ctx.save();
      if (!isPullBoard) {
        // === 装置 1：死区起跑 + 无支腿无红挡板开放视差无限桌面 ===
        const cam = getPullBlockCamera(state);
        drawInfiniteParallaxTrack(ctx, viewport, cam, {
          leftWorldX: BOARD_LEFT_X,
          rightWorldX: BOARD_RIGHT_X,
          trackWorldY: TABLE_Y,
          thicknessPx: railH,
          parallaxHeightWorld: 0.72,
          surfaceStyle: 'lab',
          isPaper,
          originLabel: '0m',
          bodyPosM: state.x,
        });

        // 木块按死区相机真实起跑，抵达右安全窗后平滑由镜头接管无限加速
        const blockVisX = cam.bodyWorld;
        const bTL = worldToScreen(blockVisX - 0.32, TABLE_Y + 0.56, viewport);
        const bBR = worldToScreen(blockVisX + 0.32, TABLE_Y + 0.04, viewport);
        pullExtraWeightsCount = Math.max(0, Math.min(4, Math.floor((params.massKg - 1.5) / 2)));
        const { hookX, hookY } = drawLabWoodBlock(
          ctx,
          bTL.x,
          bTL.y,
          bBR.x - bTL.x,
          bBR.y - bTL.y,
          params.massKg,
          isPaper,
          viewport,
          state.isSliding
            ? Math.abs(state.a) <= 1e-6
              ? '匀速滑行'
              : state.a < 0
                ? '减速滑行'
                : cam.isFollowing
                  ? '持续加速'
                  : '加速滑行'
            : '静止平衡'
        );
        pullBlockBox = { left: bTL.x, top: bTL.y - pullExtraWeightsCount * 8, right: bBR.x + 8, bottom: bBR.y };
        labelObstacles.push(pullBlockBox);
        ctx.font = labFont(12, viewport, 700, true);
        labelObstacles.push(measureTextBox(ctx, `m = ${params.massKg.toFixed(1)} kg`, (bTL.x + bBR.x) * 0.5, bTL.y + (bBR.y - bTL.y) * 0.38, Math.round(14 * scale)));

        // 透明有机玻璃弹簧测力计（随木块一同移动，紧凑尺寸留足右侧与图表净空）
        const dynoBodyLen = Math.max(76, Math.max(60, ppm * 0.56));
        const dynoRatio = clamp(state.fPull / 40, 0, 1);
        const dynoTubeX = hookX + 8 + dynoRatio * 22;
        drawHorizontalDynamometer(
          ctx,
          hookX,
          hookY,
          Math.max(60, ppm * 0.56),
          state.fPull,
          40,
          isPaper,
          viewport
        );
        pullDynoTubeBox = { left: dynoTubeX - 2, top: hookY - 13, right: dynoTubeX + dynoBodyLen + 16, bottom: hookY + 13 };
        ctx.font = labFont(11.5, viewport, 700, true);
        pullDynoCapBox = measureTextBox(ctx, `测力计 ${state.fPull.toFixed(1)} N`, dynoTubeX + dynoBodyLen * 0.5, hookY - 17, Math.round(15 * scale), 'center', 'bottom');
        labelObstacles.push(pullDynoTubeBox, pullDynoCapBox);

        // 顶部状态提示（精简短句居中于左半区，并给下方力标留足净空）
        const badgeP = worldToScreen(-1.12, TABLE_Y + 1.24, viewport);
        const badgeCol = state.isSliding ? accentRose : accentBlue;
        const badgeText = !state.isSliding
          ? `● 静止平衡：静摩擦力 f = F_拉 = ${state.frictionN.toFixed(1)} N`
          : Math.abs(state.a) <= 1e-6
            ? `● 滑动平衡：木块匀速右滑，f_k 恒为 ${state.kineticN.toFixed(1)} N`
            : state.a < 0
              ? `● 滑动减速：木块减速右滑，f_k 恒为 ${state.kineticN.toFixed(1)} N`
              : cam.isFollowing
                ? `● 持续加速滑行（x = ${state.x.toFixed(1)} m）：f_k 恒为 ${state.kineticN.toFixed(1)} N`
                : `● 突破最大静摩擦：木块右滑，f_k 恒为 ${state.kineticN.toFixed(1)} N`;
        ctx.fillStyle = badgeCol;
        ctx.font = labFont(11.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, badgeP.x, badgeP.y);
        labelObstacles.push(measureTextBox(ctx, badgeText, badgeP.x, badgeP.y, Math.round(16 * scale)));
      } else {
        // === 装置 2：教材经典改进——左墙固定弹簧测力计 + 木块相对地面静止 + 下方无支腿活动长木板连续向右抽出 ===
        drawLabTrack(ctx, pBL.x, pBL.y, pBR.x, railH, isPaper, true);
        const railTopY = pBL.y - railH * 0.5;
        const boardShift = getPullBoardOffset(state);
        const mobL = -1.96 + boardShift;
        const mobR = -0.68 + boardShift;
        const boardHWorld = 0.14;

        // 1) 左侧固定钢制墙桩（锚固在静止实验台左端）
        const wallL = worldToScreen(BOARD_LEFT_X + 0.04, TABLE_Y + 0.86, viewport);
        const wallR = worldToScreen(BOARD_LEFT_X + 0.18, TABLE_Y, viewport);
        const wallGrad = ctx.createLinearGradient(wallL.x, 0, wallR.x, 0);
        wallGrad.addColorStop(0, isPaper ? '#64748b' : '#475569');
        wallGrad.addColorStop(0.5, isPaper ? '#cbd5e1' : '#94a3b8');
        wallGrad.addColorStop(1, isPaper ? '#475569' : '#334155');
        ctx.fillStyle = wallGrad;
        ctx.strokeStyle = isPaper ? '#1e293b' : '#cbd5e1';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(wallL.x, wallL.y, wallR.x - wallL.x, railTopY - wallL.y, [4, 4, 0, 0]);
        ctx.fill();
        ctx.stroke();

        // 2) 活动长木板实体（无支腿！带清晰左右端面、按真实位移连续滚动的实木纹理与右端抽拉手环）
        const mTL = worldToScreen(mobL, TABLE_Y + boardHWorld + 0.03, viewport);
        const mBR = worldToScreen(mobR, TABLE_Y + 0.03, viewport);
        const mW = Math.max(60, mBR.x - mTL.x);
        const mH = Math.max(14, mBR.y - mTL.y);
        const boardGrad = ctx.createLinearGradient(0, mTL.y, 0, mBR.y);
        if (isPaper) {
          boardGrad.addColorStop(0, '#fde68a');
          boardGrad.addColorStop(0.55, '#d97706');
          boardGrad.addColorStop(1, '#92400e');
        } else {
          boardGrad.addColorStop(0, '#b45309');
          boardGrad.addColorStop(0.5, '#78350f');
          boardGrad.addColorStop(1, '#451a03');
        }
        ctx.fillStyle = boardGrad;
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(mTL.x, mTL.y, mW, mH, 3);
        ctx.fill();
        ctx.stroke();
        // 活动木板上的连续木纹刻线（长程抽拉时木纹按 state.x 持续向右移动，直观体现木板永不撞停）
        ctx.strokeStyle = isPaper ? 'rgba(120,53,15,0.4)' : 'rgba(254,243,199,0.34)';
        ctx.lineWidth = 1.3;
        const grainStep = Math.max(18, mW / 6);
        const extraScrollPx = Math.max(0, state.x - 0.46 / 0.28) * ppm * 0.4;
        const grainOffset = extraScrollPx % grainStep;
        for (let lx = mTL.x + grainOffset + 6; lx < mBR.x - 4; lx += grainStep) {
          ctx.beginPath();
          ctx.moveTo(lx, mTL.y + 3);
          ctx.lineTo(lx, mBR.y - 3);
          ctx.stroke();
        }
        // 右端金属抽拉环
        const ringY = (mTL.y + mBR.y) * 0.5;
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(mBR.x + 8, ringY, 6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.font = labFont(10, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(
          `活动长木板（向右抽出 x=${state.x.toFixed(2)}m）`,
          (mTL.x + mBR.x) * 0.5,
          pBL.y + railH * 0.5 + 8
        );

        // 3) 相对地面始终静止的木块（稳稳放在活动木板顶面）
        const bTL = worldToScreen(FIXED_BLOCK_X - 0.32, TABLE_Y + boardHWorld + 0.55, viewport);
        const bBR = worldToScreen(FIXED_BLOCK_X + 0.32, TABLE_Y + boardHWorld + 0.03, viewport);
        pullExtraWeightsCount = Math.max(0, Math.min(4, Math.floor((params.massKg - 1.5) / 2)));
        drawLabWoodBlock(
          ctx,
          bTL.x,
          bTL.y,
          bBR.x - bTL.x,
          bBR.y - bTL.y,
          params.massKg,
          isPaper,
          viewport,
          '木块静止平衡'
        );
        pullBlockBox = { left: bTL.x, top: bTL.y - pullExtraWeightsCount * 8, right: bBR.x, bottom: bBR.y };
        labelObstacles.push(pullBlockBox);
        labelObstacles.push({ left: mTL.x, top: mTL.y, right: mBR.x + 14, bottom: mBR.y });

        // 4) 水平固定在左墙桩与木块左端之间的透明弹簧测力计（右端留出 24px 钢丝净空不挤碰木块）
        const midBlockY = (bTL.y + bBR.y) * 0.5;
        const scaleStart = wallR.x + 4;
        const scaleLen = Math.max(54, bTL.x - scaleStart - 24);
        const dynoBodyLen = Math.max(76, scaleLen);
        const dynoTubeX = scaleStart + 8 + clamp(state.frictionN / 40, 0, 1) * 22;
        drawHorizontalDynamometer(
          ctx,
          scaleStart,
          midBlockY,
          scaleLen,
          state.frictionN,
          40,
          isPaper,
          viewport
        );
        pullDynoTubeBox = { left: dynoTubeX - 2, top: midBlockY - 13, right: dynoTubeX + dynoBodyLen + 16, bottom: midBlockY + 13 };
        ctx.font = labFont(11.5, viewport, 700, true);
        pullDynoCapBox = measureTextBox(ctx, `测力计 ${state.frictionN.toFixed(1)} N`, dynoTubeX + dynoBodyLen * 0.5, midBlockY - 17, Math.round(15 * scale), 'center', 'bottom');
        labelObstacles.push(pullDynoTubeBox, pullDynoCapBox);
        // 测力计右端钢丝连到木块左侧挂钩
        ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(scaleStart + scaleLen, midBlockY);
        ctx.lineTo(bTL.x, midBlockY);
        ctx.stroke();

        // 顶部教学高亮结论（精简短句居中于左半区，绝不碰右侧图表）
        const badgeP = worldToScreen(-1.12, TABLE_Y + 1.24, viewport);
        const badgeCol = state.isSliding ? accentGreen : accentBlue;
        const badgeText = state.isSliding
          ? `● 抽板中（x = ${state.x.toFixed(1)} m）：木块静止平衡，测力计稳读 f_k = ${state.kineticN.toFixed(1)} N`
          : `● 抽板前静平衡：测力计 T = f_静 = ${state.frictionN.toFixed(1)} N`;
        ctx.fillStyle = badgeCol;
        ctx.font = labFont(11.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, badgeP.x, badgeP.y);
        labelObstacles.push(measureTextBox(ctx, badgeText, badgeP.x, badgeP.y, Math.round(16 * scale)));
      }
      ctx.restore();
    }

    // 2. 清晰带胶囊标签的水平受力矢量对照（基于文字与器械包围盒避让，必要时带引线）
    if (activeLayers.has('forces')) {
      const load = resolveFrictionLoad(params);
      if (!isPullBoard) {
        const blockVisX = getPullBlockVisX(state);
        const bTL = worldToScreen(blockVisX - 0.32, TABLE_Y + 0.56, viewport);
        const bBR = worldToScreen(blockVisX + 0.32, TABLE_Y + 0.04, viewport);
        const railP = worldToScreen(blockVisX, TABLE_Y, viewport);
        const fOriginL = worldToScreen(blockVisX - 0.32, TABLE_Y + 0.16, viewport);
        const fTipL = worldToScreen(Math.max(BOARD_LEFT_X + 0.08, blockVisX - 0.32 - clamp(state.frictionN * 0.02, 0, 0.76)), TABLE_Y + 0.16, viewport);
        // Elevate pull vector cleanly above the dynamometer caption while preserving direction and scale.
        const pullY = pullDynoCapBox ? Math.min(bTL.y - 4, pullDynoCapBox.top - 10) : bTL.y;
        const pOriginR = { x: bBR.x, y: pullY };
        const pTipR = {
          x: worldToScreen(Math.min(0.36, blockVisX + 0.32 + clamp(state.fPull * 0.02, 0, 0.78)), TABLE_Y + 0.56, viewport).x,
          y: pullY,
        };
        const pendingLabels: { anchorX: number; anchorY: number; color: string; label: string; candidates: { cx: number; cy: number }[] }[] = [];

        if (state.frictionN > 0.1) {
          const arrowBox = drawFrictionForceArrow(ctx, fOriginL.x, fOriginL.y, fTipL.x, fTipL.y, accentRose, isPaper, viewport);
          labelObstacles.push(arrowBox);
          const fLabel = `f = ${state.frictionN.toFixed(1)} N`;
          const midX = (fOriginL.x + fTipL.x) * 0.5;
          ctx.font = labFont(11.5, viewport, 700, true);
          const fw = ctx.measureText(fLabel).width + 12;
          pendingLabels.push({
            anchorX: midX,
            anchorY: fOriginL.y,
            color: accentRose,
            label: fLabel,
            candidates: [
              { cx: fTipL.x - fw * 0.5 - 6, cy: fOriginL.y },
              { cx: Math.min(midX, bTL.x - fw * 0.5 - 6), cy: fOriginL.y - 20 },
              { cx: Math.min(midX, bTL.x - fw * 0.5 - 6), cy: railP.y + 34 },
              { cx: Math.min(bTL.x - fw * 0.5 - 8, midX - 18), cy: bTL.y - 20 },
            ],
          });
        }
        if (state.fPull > 0.1) {
          if (pullY < bTL.y - 6) {
            ctx.save();
            ctx.strokeStyle = accentBlue;
            ctx.globalAlpha = 0.45;
            ctx.lineWidth = 1.1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(bBR.x, bTL.y);
            ctx.lineTo(bBR.x, pullY);
            ctx.stroke();
            ctx.restore();
          }
          const arrowBox = drawFrictionForceArrow(ctx, pOriginR.x, pOriginR.y, pTipR.x, pTipR.y, accentBlue, isPaper, viewport);
          labelObstacles.push(arrowBox);
          const pLabel = `F_拉 = ${state.fPull.toFixed(1)} N`;
          const midX = (pOriginR.x + pTipR.x) * 0.5;
          ctx.font = labFont(11.5, viewport, 700, true);
          const pw = ctx.measureText(pLabel).width + 12;
          pendingLabels.push({
            anchorX: midX,
            anchorY: pOriginR.y,
            color: accentBlue,
            label: pLabel,
            candidates: [
              { cx: pTipR.x + pw * 0.5 + 8, cy: pOriginR.y },
              { cx: midX, cy: pOriginR.y - 18 },
              { cx: pTipR.x + pw * 0.5 + 6, cy: pullDynoTubeBox ? pullDynoTubeBox.bottom + 18 : pOriginR.y + 32 },
              { cx: (pullDynoTubeBox ? (pullDynoTubeBox.left + pullDynoTubeBox.right) * 0.5 : midX), cy: railP.y + 34 },
            ],
          });
        }
        if (load.isNormalOverridden && Math.abs(load.externalVerticalForceN) > 0.05) {
          const up = load.externalVerticalForceN > 0;
          const vBaseY = (pullBlockBox?.top ?? bTL.y) - 4;
          const vLenPx = Math.max(24, Math.round(0.32 * ppm));
          const vOrig = { x: (bTL.x + bBR.x) * 0.5, y: vBaseY };
          const vTip = { x: vOrig.x, y: Math.max(28, vBaseY - vLenPx) };
          const arrowBox = drawFrictionForceArrow(
            ctx,
            up ? vOrig.x : vTip.x,
            up ? vOrig.y : vTip.y,
            up ? vTip.x : vOrig.x,
            up ? vTip.y : vOrig.y,
            isPaper ? '#6d28d9' : '#a78bfa',
            isPaper,
            viewport
          );
          labelObstacles.push(arrowBox);
          const vLabel = `${up ? '外卸载↑' : '外压载↓'} ${Math.abs(load.externalVerticalForceN).toFixed(1)}N (N=${load.normal.toFixed(1)}N)`;
          ctx.font = labFont(11.5, viewport, 700, true);
          const vw = ctx.measureText(vLabel).width + 12;
          const midY = (vOrig.y + vTip.y) * 0.5;
          pendingLabels.push({
            anchorX: vOrig.x,
            anchorY: midY,
            color: isPaper ? '#6d28d9' : '#a78bfa',
            label: vLabel,
            candidates: [
              { cx: vOrig.x - vw * 0.5 - 10, cy: midY - 6 },
              { cx: vOrig.x, cy: vTip.y - 16 },
              { cx: vOrig.x - vw * 0.5 - 10, cy: vTip.y - 12 },
              { cx: vOrig.x + vw * 0.5 + 10, cy: vTip.y - 18 },
            ],
          });
        }
        for (const item of pendingLabels) {
          drawPlacedForceLabel(ctx, item.anchorX, item.anchorY, item.color, item.label, isPaper, viewport, item.candidates, labelObstacles, labelBounds);
        }
      } else {
        const boardShift = getPullBoardOffset(state);
        const mobR = -0.68 + boardShift;
        const bTL = worldToScreen(FIXED_BLOCK_X - 0.32, TABLE_Y + 0.14 + 0.55, viewport);
        const tY = pullDynoCapBox ? Math.min(bTL.y - 4, pullDynoCapBox.top - 10) : worldToScreen(FIXED_BLOCK_X, TABLE_Y + 0.64, viewport).y;
        const tOrig = { x: worldToScreen(FIXED_BLOCK_X - 0.32, TABLE_Y + 0.64, viewport).x, y: tY };
        const tTip = { x: worldToScreen(FIXED_BLOCK_X - 0.32 - clamp(state.frictionN * 0.02, 0, 0.62), TABLE_Y + 0.64, viewport).x, y: tY };
        const fOrig = worldToScreen(FIXED_BLOCK_X + 0.32, TABLE_Y + 0.44, viewport);
        const fTip = worldToScreen(Math.min(0.34, FIXED_BLOCK_X + 0.32 + clamp(state.frictionN * 0.02, 0, 0.62)), TABLE_Y + 0.44, viewport);
        const pOrig = worldToScreen(mobR + 0.08, TABLE_Y + 0.1, viewport);
        const pTip = worldToScreen(Math.min(0.4, mobR + 0.08 + clamp(state.fPull * 0.015, 0, 0.52)), TABLE_Y + 0.1, viewport);

        const pendingLabels: { anchorX: number; anchorY: number; color: string; label: string; candidates: { cx: number; cy: number }[] }[] = [];
        if (state.frictionN > 0.1) {
          labelObstacles.push(drawFrictionForceArrow(ctx, tOrig.x, tOrig.y, tTip.x, tTip.y, accentGreen, isPaper, viewport));
          labelObstacles.push(drawFrictionForceArrow(ctx, fOrig.x, fOrig.y, fTip.x, fTip.y, accentRose, isPaper, viewport));
          pendingLabels.push({
            anchorX: (tOrig.x + tTip.x) * 0.5,
            anchorY: tOrig.y,
            color: accentGreen,
            label: `T_秤=${state.frictionN.toFixed(1)}N`,
            candidates: [
              { cx: (tOrig.x + tTip.x) * 0.5, cy: tOrig.y - 18 },
              { cx: tTip.x - 42, cy: tOrig.y },
            ],
          });
          pendingLabels.push({
            anchorX: (fOrig.x + fTip.x) * 0.5,
            anchorY: fOrig.y,
            color: accentRose,
            label: `f=${state.frictionN.toFixed(1)}N`,
            candidates: [
              { cx: (fOrig.x + fTip.x) * 0.5, cy: fOrig.y - 18 },
              { cx: fTip.x + 36, cy: fOrig.y },
            ],
          });
        }
        if (state.fPull > 0.1) {
          labelObstacles.push(drawFrictionForceArrow(ctx, pOrig.x, pOrig.y, pTip.x, pTip.y, accentBlue, isPaper, viewport));
          pendingLabels.push({
            anchorX: (pOrig.x + pTip.x) * 0.5,
            anchorY: pOrig.y,
            color: accentBlue,
            label: `F_抽=${state.fPull.toFixed(1)}N`,
            candidates: [
              { cx: (pOrig.x + pTip.x) * 0.5, cy: pOrig.y + 22 },
              { cx: pTip.x + 38, cy: pOrig.y },
            ],
          });
        }
        for (const item of pendingLabels) {
          drawPlacedForceLabel(ctx, item.anchorX, item.anchorY, item.color, item.label, isPaper, viewport, item.candidates, labelObstacles, labelBounds);
        }
      }
    }

    // 3. 右侧仪器级 f-F_拉 突变特征曲线（带网格、刻度、突变峰高亮与清晰标注）
    if (activeLayers.has('curve')) {
      const boxL = 0.62;
      const boxR = 2.68;
      const boxT = 1.48;
      const boxB = -0.98;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        'f - F_拉 静/滑动摩擦突变曲线',
        isPaper,
        viewport
      );

      ctx.save();
      const pw = Math.max(20, innerR - innerL);
      const ph = Math.max(20, innerB - innerT);
      const maxF = 40;
      const maxFric = Math.max(25, Math.ceil((state.maxStaticN * 1.25) / 5) * 5);

      const mapPt = (fp: number, ff: number) => ({
        x: innerL + clamp(fp / maxF, 0, 1) * pw,
        y: innerB - clamp(ff / maxFric, 0, 1) * ph,
      });

      // 网格线与刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.32)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10.5, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let k = 0; k <= 4; k++) {
        const fv = (maxFric * k) / 4;
        const gy = innerB - (k / 4) * ph;
        ctx.beginPath();
        ctx.moveTo(innerL, gy);
        ctx.lineTo(innerR, gy);
        ctx.stroke();
        ctx.fillText(`${fv.toFixed(0)}`, innerL - 6, gy);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const xTick of [0, 10, 20, 30, 40]) {
        const gx = innerL + (xTick / maxF) * pw;
        ctx.beginPath();
        ctx.moveTo(gx, innerT);
        ctx.lineTo(gx, innerB);
        ctx.stroke();
        ctx.fillText(`${xTick}N`, gx, innerB + 4);
      }

      // 主轴
      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(innerL, innerT - 4);
      ctx.lineTo(innerL, innerB);
      ctx.lineTo(innerR + 4, innerB);
      ctx.stroke();

      // 理论突变轮廓底虚线（45°斜升 → 垂直突降 → 水平 f_k）
      const p0 = mapPt(0, 0);
      const pPeak = mapPt(state.maxStaticN, state.maxStaticN);
      const pDrop = mapPt(state.maxStaticN, state.kineticN);
      const pEnd = mapPt(maxF, state.kineticN);
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.5)' : 'rgba(148,163,184,0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(pPeak.x, pPeak.y);
      ctx.lineTo(pDrop.x, pDrop.y);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 关键特征值标注
      ctx.font = labFont(11, viewport, 700, true);
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`f_max=${state.maxStaticN.toFixed(1)}N`, Math.min(innerR - 72, pPeak.x + 5), pPeak.y - 3);
      ctx.fillStyle = accentRose;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`f_k=${state.kineticN.toFixed(1)}N`, innerR - 4, pEnd.y + 5);

      // 实时采样折线
      if (state.samples.length >= 2) {
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 3;
        ctx.beginPath();
        state.samples.forEach((s, idx) => {
          const pt = mapPt(s.fPull, s.fFric);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }

      const curP = mapPt(state.fPull, state.frictionN);
      ctx.fillStyle = accentRose;
      ctx.beginPath();
      ctx.arc(curP.x, curP.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  },
};
export default frictionTransitionPlugin;
