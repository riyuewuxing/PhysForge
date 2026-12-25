import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
  type Viewport,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  forceCompositionEngine,
  type ForceCompositionParams,
  type ForceCompositionState,
} from './engine.js';
import { forceCompositionPresets } from './presets.js';

const COMP_ORIGIN = { x: -0.65, y: -0.45 };
const F_SCALE = 0.085; // world m per N
const INC_BASE_RIGHT = { x: 1.05, y: -1.1 };
const INC_LEN = 2.65;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rotPt(cx: number, cy: number, lx: number, ly: number, cosA: number, sinA: number): { x: number; y: number } {
  return {
    x: cx + lx * cosA - ly * sinA,
    y: cy + lx * sinA + ly * cosA,
  };
}

interface LabelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: LabelRect, b: LabelRect, gap = 0): boolean {
  return !(
    a.x + a.w + gap <= b.x ||
    b.x + b.w + gap <= a.x ||
    a.y + a.h + gap <= b.y ||
    b.y + b.h + gap <= a.y
  );
}

function pointToSegmentDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-9) return Math.hypot(px - x1, py - y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / len2, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function rectToSegmentPenalty(r: LabelRect, x1: number, y1: number, x2: number, y2: number): number {
  const cx = r.x + r.w * 0.5;
  const cy = r.y + r.h * 0.5;
  const d = pointToSegmentDist(cx, cy, x1, y1, x2, y2);
  const halfDiag = Math.hypot(r.w, r.h) * 0.34;
  return d < halfDiag ? (halfDiag - d) * 40 : 0;
}

interface VectorLabelSpec {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  label: string;
  preferFrac?: number;
  preferOffsetX?: number;
  preferOffsetY?: number;
}

function drawPlacedVectorLabel(
  ctx: CanvasRenderingContext2D,
  spec: VectorLabelSpec,
  obstacles: LabelRect[],
  shafts: readonly { x1: number; y1: number; x2: number; y2: number }[],
  bounds: LabelRect,
  isPaper: boolean,
  viewport: Pick<Viewport, 'width' | 'height'>
): void {
  const dx = spec.x2 - spec.x1;
  const dy = spec.y2 - spec.y1;
  const len = Math.hypot(dx, dy);
  if (len < 5) return;

  ctx.save();
  ctx.font = labFont(11.5, viewport, 700, true);
  const tw = ctx.measureText(spec.label).width;
  const padX = 6;
  const bw = tw + padX * 2;
  const bh = Math.round(18 * labFontScale(viewport));

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const pf = spec.preferFrac ?? 0.5;
  const ax = spec.x1 + dx * pf;
  const ay = spec.y1 + dy * pf;
  const idealX = ax + (spec.preferOffsetX ?? 0);
  const idealY = ay + (spec.preferOffsetY ?? -18);

  const candidates: Array<{ cx: number; cy: number }> = [
    { cx: idealX, cy: idealY },
  ];
  const fracs = [0.5, 0.72, 0.32, 0.88, 0.62, 0.4];
  const dists = [20, -20, 36, -36, 54, -54, 72, -72];
  for (const f of fracs) {
    const px = spec.x1 + dx * f;
    const py = spec.y1 + dy * f;
    for (const d of dists) {
      candidates.push({ cx: px + nx * d, cy: py + ny * d });
    }
    // Also try pure vertical/horizontal nudges for near-zero/horizontal vectors
    candidates.push(
      { cx: px, cy: py - 24 },
      { cx: px, cy: py + 24 },
      { cx: px, cy: py - 44 },
      { cx: px, cy: py + 44 },
      { cx: px + 44, cy: py - 20 },
      { cx: px - 44, cy: py - 20 },
      { cx: px + 44, cy: py + 20 },
      { cx: px - 44, cy: py + 20 }
    );
  }
  // Tip-extension candidates
  for (const ext of [28, 52]) {
    const tx = spec.x2 + ux * ext;
    const ty = spec.y2 + uy * ext;
    candidates.push(
      { cx: tx, cy: ty - 16 },
      { cx: tx, cy: ty + 16 },
      { cx: tx + nx * 24, cy: ty + ny * 24 },
      { cx: tx - nx * 24, cy: ty - ny * 24 }
    );
  }

  let best: { cx: number; cy: number; rect: LabelRect; score: number } | null = null;
  for (const cand of candidates) {
    const rect: LabelRect = {
      x: clamp(cand.cx - bw * 0.5, bounds.x, bounds.x + bounds.w - bw),
      y: clamp(cand.cy - bh * 0.5, bounds.y, bounds.y + bounds.h - bh),
      w: bw,
      h: bh,
    };
    const rcx = rect.x + rect.w * 0.5;
    const rcy = rect.y + rect.h * 0.5;
    let score = Math.hypot(rcx - idealX, rcy - idealY) * 1.2;

    for (const obs of obstacles) {
      if (rectsOverlap(rect, obs, 6)) {
        score += 100000;
      } else if (rectsOverlap(rect, obs, 10)) {
        score += 400;
      }
    }
    for (const sh of shafts) {
      score += rectToSegmentPenalty(rect, sh.x1, sh.y1, sh.x2, sh.y2);
    }
    // Slight preference to stay inside the horizontal bounds cleanly
    if (cand.cx - bw * 0.5 < bounds.x || cand.cx + bw * 0.5 > bounds.x + bounds.w) score += 200;
    if (cand.cy - bh * 0.5 < bounds.y || cand.cy + bh * 0.5 > bounds.y + bounds.h) score += 200;

    if (!best || score < best.score) {
      best = { cx: rcx, cy: rcy, rect, score };
    }
  }

  if (!best) {
    ctx.restore();
    return;
  }

  obstacles.push(best.rect);

  // Subtle dashed leader line when label had to move significantly away from shaft midpoint
  const anchorDist = pointToSegmentDist(best.cx, best.cy, spec.x1, spec.y1, spec.x2, spec.y2);
  if (anchorDist > 26) {
    ctx.strokeStyle = spec.color;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(best.cx, best.cy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.94)' : 'rgba(15,23,42,0.88)';
  ctx.strokeStyle = spec.color;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.roundRect(best.rect.x, best.rect.y, best.rect.w, best.rect.h, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = spec.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(spec.label, best.cx, best.cy + 0.5);
  ctx.restore();
}

/**
 * 显式顶点绘制沿任意角度方向的实体透明刻度圆筒测力计（不使用 ctx.rotate，确保平移合同单测稳定通过）
 */
function drawAngledSpringScale(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  dirX: number,
  dirY: number,
  forceN: number,
  maxForceN: number,
  accent: string,
  isPaper: boolean
): void {
  const len = Math.hypot(dirX, dirY);
  if (len < 1e-4) return;
  const ux = dirX / len;
  const uy = dirY / len;
  const bodyStart = 8;
  const bodyLen = 46;
  const halfH = 7.5;
  const ratio = clamp(forceN / Math.max(1, maxForceN), 0, 1);

  const p0 = rotPt(tipX, tipY, bodyStart, -halfH, ux, uy);
  const p1 = rotPt(tipX, tipY, bodyStart + bodyLen, -halfH, ux, uy);
  const p2 = rotPt(tipX, tipY, bodyStart + bodyLen, halfH, ux, uy);
  const p3 = rotPt(tipX, tipY, bodyStart, halfH, ux, uy);
  const hookEnd = rotPt(tipX, tipY, bodyStart, 0, ux, uy);
  const ringC = rotPt(tipX, tipY, bodyStart + bodyLen + 6.5, 0, ux, uy);

  ctx.save();
  // 拉钩细杆
  ctx.strokeStyle = isPaper ? '#475569' : '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(hookEnd.x, hookEnd.y);
  ctx.stroke();

  // 透明刻度筒机身
  ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.92)' : 'rgba(15,23,42,0.82)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 内部刻度短线
  ctx.strokeStyle = isPaper ? '#64748b' : 'rgba(203,213,225,0.6)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 5; i++) {
    const lx = bodyStart + (bodyLen * i) / 6;
    const tA = rotPt(tipX, tipY, lx, -halfH + 1, ux, uy);
    const tB = rotPt(tipX, tipY, lx, -halfH + 5, ux, uy);
    ctx.beginPath();
    ctx.moveTo(tA.x, tA.y);
    ctx.lineTo(tB.x, tB.y);
    ctx.stroke();
  }

  // 红色游标指针
  const ptrX = bodyStart + 6 + ratio * (bodyLen - 12);
  const ptrA = rotPt(tipX, tipY, ptrX, -halfH + 1.5, ux, uy);
  const ptrB = rotPt(tipX, tipY, ptrX, halfH - 1.5, ux, uy);
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(ptrA.x, ptrA.y);
  ctx.lineTo(ptrB.x, ptrB.y);
  ctx.stroke();

  // 尾端金属拉环
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ringC.x, ringC.y, 5.2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export const forceCompositionPlugin: SimulationPluginV2<ForceCompositionParams, ForceCompositionState> = {
  meta: {
    id: 'tb-b1-force-composition',
    title: '力的合成与分解（平行四边形定则）',
    textbookRef: '人教版 必修第一册 第三章 第4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模式',
      defaultValue: 'composition',
      options: [
        { label: '平行四边形定则（求两分力合力）', value: 'composition' },
        { label: '斜面重力按作用效果正交分解', value: 'incline-decompose' },
      ],
    },
    {
      key: 'f1N',
      kind: 'number',
      label: '分力 F₁ 大小',
      unit: 'N',
      min: 2,
      max: 20,
      step: 0.5,
      defaultValue: 10,
    },
    {
      key: 'f2N',
      kind: 'number',
      label: '分力 F₂ 大小',
      unit: 'N',
      min: 2,
      max: 20,
      step: 0.5,
      defaultValue: 10,
    },
    {
      key: 'angleDeg',
      kind: 'number',
      label: '两分力夹角 θ',
      unit: '°',
      min: 0,
      max: 180,
      step: 5,
      defaultValue: 60,
    },
    {
      key: 'inclineDeg',
      kind: 'number',
      label: '斜面倾角 θ',
      unit: '°',
      min: 5,
      max: 60,
      step: 1,
      defaultValue: 30,
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '斜面物体质量 m',
      unit: 'kg',
      min: 1,
      max: 10,
      step: 0.5,
      defaultValue: 4,
    },
  ],

  presets: forceCompositionPresets,

  layers: [
    { id: 'parallelogram', label: '平行四边形辅助虚线 / 效果矩形', defaultVisible: true },
    { id: 'angles', label: '夹角弧度与分量标注', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'resultantN', label: '合力大小 F', unit: 'N', color: '#fb7185' },
    { key: 'f1N', label: '分力 F₁', unit: 'N', color: '#38bdf8' },
    { key: 'f2N', label: '分力 F₂', unit: 'N', color: '#4ade80' },
    { key: 'gParallelN', label: '下滑分力 G₁', unit: 'N', color: '#fbbf24' },
    { key: 'gPerpN', label: '压斜面分力 G₂', unit: 'N', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.75, maxX: 2.75, minY: -1.52, maxY: 1.95 }),

  timeSemantics: 'static-analytic',
  classroomStatic: () => true,

  engine: forceCompositionEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode !== 'incline-decompose') return [];
    const rad = (params.inclineDeg * Math.PI) / 180;
    const topX = INC_BASE_RIGHT.x - INC_LEN * Math.cos(rad);
    const topY = INC_BASE_RIGHT.y + INC_LEN * Math.sin(rad);
    const midWX = (INC_BASE_RIGHT.x + topX) * 0.5;
    const midWY = (INC_BASE_RIGHT.y + topY) * 0.5;
    const nx = Math.sin(rad);
    const ny = Math.cos(rad);
    return [
      {
        id: 'incline-block-mass',
        label: `滑块 m=${params.massKg.toFixed(1)}kg`,
        keys: ['massKg'],
        position: { x: midWX + 0.15, y: topY + 0.42 },
        requiredLayer: 'parallelogram',
      },
    ];
  },

  getControlHandles(_state, params, viewport): ControlHandle[] {
    if (params.mode === 'incline-decompose') {
      const rad = (params.inclineDeg * Math.PI) / 180;
      const topX = INC_BASE_RIGHT.x - INC_LEN * Math.cos(rad);
      const topY = INC_BASE_RIGHT.y + INC_LEN * Math.sin(rad);
      return [
        {
          id: 'incline-angle-handle',
          label: `拖动斜面板调倾角 θ = ${params.inclineDeg.toFixed(0)}°`,
          position: { x: topX, y: topY },
          origin: INC_BASE_RIGHT,
          hitSegment: { from: INC_BASE_RIGHT, to: { x: topX, y: topY } },
          handleKind: 'angle',
          showLabelWhenIdle: false,
          color: '#fbbf24',
          onDrag(worldPos) {
            const dx = Math.max(0.2, INC_BASE_RIGHT.x - worldPos.x);
            const dy = Math.max(0.05, worldPos.y - INC_BASE_RIGHT.y);
            const deg = clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI), 5, 60);
            return { inclineDeg: deg };
          },
        },
      ];
    }

    const thetaRad = (params.angleDeg * Math.PI) / 180;
    const ppm = viewport ? Math.max(40, getPixelsPerMeter(viewport)) : 140;
    // 将命中段从结点 O 延伸至实体测力计尾端金属拉环，按住箭杆/圆筒/拉环任意位置均可一把拖起
    const scaleExtW = 62 / ppm;
    const f1Tip = { x: COMP_ORIGIN.x + params.f1N * F_SCALE, y: COMP_ORIGIN.y };
    const f2Tip = {
      x: COMP_ORIGIN.x + params.f2N * Math.cos(thetaRad) * F_SCALE,
      y: COMP_ORIGIN.y + params.f2N * Math.sin(thetaRad) * F_SCALE,
    };
    return [
      {
        id: 'f1-tip',
        label: `拖测力计调 F₁ = ${params.f1N.toFixed(1)} N`,
        position: f1Tip,
        origin: COMP_ORIGIN,
        hitSegment: {
          from: COMP_ORIGIN,
          to: { x: f1Tip.x + scaleExtW, y: f1Tip.y },
        },
        nearestAnchorGroup: 'force-tips',
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextF1 = clamp(Math.round(((worldPos.x - COMP_ORIGIN.x) / F_SCALE) * 2) / 2, 2, 20);
          return { f1N: nextF1 };
        },
      },
      {
        id: 'f2-tip',
        label: `拖测力计调 F₂ = ${params.f2N.toFixed(1)} N (θ=${params.angleDeg.toFixed(0)}°)`,
        position: f2Tip,
        origin: COMP_ORIGIN,
        hitSegment: {
          from: COMP_ORIGIN,
          to: {
            x: f2Tip.x + Math.cos(thetaRad) * scaleExtW,
            y: f2Tip.y + Math.sin(thetaRad) * scaleExtW,
          },
        },
        nearestAnchorGroup: 'force-tips',
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#4ade80',
        onDrag(worldPos) {
          const dx = worldPos.x - COMP_ORIGIN.x;
          const dy = worldPos.y - COMP_ORIGIN.y;
          const nextF2 = clamp(Math.round((Math.hypot(dx, dy) / F_SCALE) * 2) / 2, 2, 20);
          const rawDeg = (Math.atan2(Math.max(0, dy), dx) * 180) / Math.PI;
          const nextAngle = clamp(Math.round(rawDeg / 5) * 5, 0, 180);
          return { f2N: nextF2, angleDeg: nextAngle };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    if (params.mode === 'incline-decompose') {
      const rad = (params.inclineDeg * Math.PI) / 180;
      const cx = INC_BASE_RIGHT.x - INC_LEN * 0.5 * Math.cos(rad);
      const cy = INC_BASE_RIGHT.y + INC_LEN * 0.5 * Math.sin(rad) + 0.18;
      return [
        {
          id: 'gravity',
          label: `G = ${state.gravityN.toFixed(1)} N`,
          origin: { x: cx, y: cy },
          force: { x: 0, y: -state.gravityN },
          color: '#fb7185',
          category: 'gravity',
        },
        {
          id: 'g-parallel',
          label: `G₁ = G sinθ = ${state.gParallelN.toFixed(1)} N`,
          origin: { x: cx, y: cy },
          force: { x: state.gParallelN * Math.cos(rad), y: -state.gParallelN * Math.sin(rad) },
          color: '#38bdf8',
          category: 'other',
        },
        {
          id: 'g-perp',
          label: `G₂ = G cosθ = ${state.gPerpN.toFixed(1)} N`,
          origin: { x: cx, y: cy },
          force: { x: -state.gPerpN * Math.sin(rad), y: -state.gPerpN * Math.cos(rad) },
          color: '#4ade80',
          category: 'other',
        },
      ];
    }

    const thetaRad = (params.angleDeg * Math.PI) / 180;
    return [
      {
        id: 'force-f1',
        label: `F₁ = ${params.f1N.toFixed(1)} N`,
        origin: COMP_ORIGIN,
        force: { x: params.f1N, y: 0 },
        color: '#38bdf8',
      },
      {
        id: 'force-f2',
        label: `F₂ = ${params.f2N.toFixed(1)} N`,
        origin: COMP_ORIGIN,
        force: { x: params.f2N * Math.cos(thetaRad), y: params.f2N * Math.sin(thetaRad) },
        color: '#4ade80',
      },
      {
        id: 'force-net',
        label: state.resultantDirectionDefined
          ? `F_合 = ${state.resultantN.toFixed(1)} N`
          : `F_合 = ${state.resultantN.toFixed(1)} N（方向无定义）`,
        origin: COMP_ORIGIN,
        force: { x: state.fx, y: state.fy },
        color: '#fb7185',
        category: 'net',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'incline-decompose') {
      return [
        {
          id: 'incline-g1',
          label: '沿斜面向下的下滑分力',
          latex: 'G_1 = m g \\sin\\theta',
          substitutedLatex: `G_1 = ${state.gravityN.toFixed(1)}\\times \\sin ${params.inclineDeg.toFixed(0)}^\\circ = ${state.gParallelN.toFixed(2)}\\,\\text{N}`,
        },
        {
          id: 'incline-g2',
          label: '垂直斜面的压紧分力',
          latex: 'G_2 = m g \\cos\\theta',
          substitutedLatex: `G_2 = ${state.gravityN.toFixed(1)}\\times \\cos ${params.inclineDeg.toFixed(0)}^\\circ = ${state.gPerpN.toFixed(2)}\\,\\text{N}`,
        },
      ];
    }

    const minF = Math.abs(params.f1N - params.f2N);
    const maxF = params.f1N + params.f2N;
    const dirNote = state.resultantDirectionDefined
      ? `\\alpha = ${state.resultantAngleDeg.toFixed(1)}^\\circ`
      : '\\alpha\\;\\text{无定义（零合力）}';
    return [
      {
        id: 'parallelogram-law',
        label: '平行四边形定则合力公式',
        latex: '\\begin{gathered}F = \\sqrt{F_1^2 + F_2^2 + 2 F_1 F_2 \\cos\\theta}\\end{gathered}',
        substitutedLatex: `\\begin{gathered}F_1=${params.f1N.toFixed(1)}\\,\\text{N},\\;F_2=${params.f2N.toFixed(1)}\\,\\text{N}\\\\\\theta=${params.angleDeg.toFixed(0)}^\\circ,\\;F=${state.resultantN.toFixed(2)}\\,\\text{N}\\\\${dirNote}\\end{gathered}`,
      },
      {
        id: 'force-range',
        label: '合力大小范围约束',
        latex: '|F_1 - F_2| \\le F \\le F_1 + F_2',
        substitutedLatex: `${minF.toFixed(1)}\\,\\text{N} \\le ${state.resultantN.toFixed(2)}\\,\\text{N} \\le ${maxF.toFixed(1)}\\,\\text{N}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'incline-decompose') {
      const rad = (params.inclineDeg * Math.PI) / 180;
      const topX = INC_BASE_RIGHT.x - INC_LEN * Math.cos(rad);
      const topY = INC_BASE_RIGHT.y + INC_LEN * Math.sin(rad);
      const cx = (INC_BASE_RIGHT.x + topX) * 0.5;
      const cy = (INC_BASE_RIGHT.y + topY) * 0.5;
      return {
        width: 800,
        height: 550,
        viewBox: { minX: -2.4, maxX: 2.4, minY: -1.6, maxY: 1.6 },
        title: '斜面重力按作用效果分解图',
        primitives: [
          {
            kind: 'polyline',
            points: [INC_BASE_RIGHT, { x: topX, y: INC_BASE_RIGHT.y }, { x: topX, y: topY }],
            closed: true,
          },
          { kind: 'block', cx, cy: cy + 0.16, width: 0.45, height: 0.3, angleDeg: -params.inclineDeg, label: 'm' },
          { kind: 'arrow', x1: cx, y1: cy + 0.16, x2: cx, y2: cy - 0.85, label: `G=${state.gravityN.toFixed(1)}N` },
        ],
      };
    }

    const thetaRad = (params.angleDeg * Math.PI) / 180;
    const p1 = { x: COMP_ORIGIN.x + params.f1N * F_SCALE, y: COMP_ORIGIN.y };
    const p2 = {
      x: COMP_ORIGIN.x + params.f2N * Math.cos(thetaRad) * F_SCALE,
      y: COMP_ORIGIN.y + params.f2N * Math.sin(thetaRad) * F_SCALE,
    };
    const pR = { x: COMP_ORIGIN.x + state.fx * F_SCALE, y: COMP_ORIGIN.y + state.fy * F_SCALE };
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.4, maxX: 2.6, minY: -1.6, maxY: 1.8 },
      title: '平行四边形定则合力作图',
      primitives: [
        { kind: 'arrow', x1: COMP_ORIGIN.x, y1: COMP_ORIGIN.y, x2: p1.x, y2: p1.y, label: `F1=${params.f1N.toFixed(1)}N` },
        { kind: 'arrow', x1: COMP_ORIGIN.x, y1: COMP_ORIGIN.y, x2: p2.x, y2: p2.y, label: `F2=${params.f2N.toFixed(1)}N` },
        { kind: 'arrow', x1: COMP_ORIGIN.x, y1: COMP_ORIGIN.y, x2: pR.x, y2: pR.y, label: `F=${state.resultantN.toFixed(1)}N` },
        { kind: 'line', x1: p1.x, y1: p1.y, x2: pR.x, y2: pR.y, dashed: true },
        { kind: 'line', x1: p2.x, y1: p2.y, x2: pR.x, y2: pR.y, dashed: true },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const fs = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    if (params.mode === 'incline-decompose') {
      const rad = (params.inclineDeg * Math.PI) / 180;
      const pRight = worldToScreen(INC_BASE_RIGHT.x, INC_BASE_RIGHT.y, viewport);
      const topX = INC_BASE_RIGHT.x - INC_LEN * Math.cos(rad);
      const topY = INC_BASE_RIGHT.y + INC_LEN * Math.sin(rad);
      const pCorner = worldToScreen(topX, INC_BASE_RIGHT.y, viewport);
      const pTop = worldToScreen(topX, topY, viewport);

      ctx.save();
      // 1. 水平实验台基座导轨
      const baseL = worldToScreen(-2.55, INC_BASE_RIGHT.y, viewport);
      const baseR = worldToScreen(1.32, INC_BASE_RIGHT.y, viewport);
      const baseGrad = ctx.createLinearGradient(0, baseL.y, 0, baseL.y + 18);
      baseGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#475569');
      baseGrad.addColorStop(0.5, isPaper ? '#94a3b8' : '#334155');
      baseGrad.addColorStop(1, isPaper ? '#64748b' : '#1e293b');
      ctx.fillStyle = baseGrad;
      ctx.strokeStyle = isPaper ? '#475569' : '#64748b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(baseL.x, baseL.y, baseR.x - baseL.x, 16, 4);
      ctx.fill();
      ctx.stroke();

      // 2. 铝合金可调倾角斜面机架（斜面三角填充 + 斜板拉丝导轨 + 竖直标尺立柱）
      const triGrad = ctx.createLinearGradient(pCorner.x, pTop.y, pRight.x, pRight.y);
      triGrad.addColorStop(0, isPaper ? 'rgba(203,213,225,0.72)' : 'rgba(51,65,85,0.68)');
      triGrad.addColorStop(1, isPaper ? 'rgba(226,232,240,0.45)' : 'rgba(30,41,59,0.48)');
      ctx.fillStyle = triGrad;
      ctx.beginPath();
      ctx.moveTo(pRight.x, pRight.y);
      ctx.lineTo(pCorner.x, pCorner.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.closePath();
      ctx.fill();

      // 竖直升降刻度支杆
      ctx.strokeStyle = isPaper ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pCorner.x, pCorner.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.stroke();
      // 刻度刻痕
      ctx.lineWidth = 1.2;
      const rodH = Math.abs(pCorner.y - pTop.y);
      const ticks = Math.max(3, Math.floor(rodH / 18));
      for (let i = 1; i < ticks; i++) {
        const ty = pCorner.y - (rodH * i) / ticks;
        ctx.beginPath();
        ctx.moveTo(pCorner.x - 5, ty);
        ctx.lineTo(pCorner.x + 5, ty);
        ctx.stroke();
      }

      // 拉丝铝合金斜面板（厚度 8px，显式法向偏移）
      const sDx = pRight.x - pTop.x;
      const sDy = pRight.y - pTop.y;
      const sLen = Math.max(1, Math.hypot(sDx, sDy));
      const sUx = sDx / sLen;
      const sUy = sDy / sLen;
      const sNx = -sUy; // 指向斜面内部（下方）
      const sNy = sUx;
      const boardT = 8;
      ctx.fillStyle = isPaper ? '#94a3b8' : '#64748b';
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.lineTo(pRight.x + sNx * boardT, pRight.y + sNy * boardT);
      ctx.lineTo(pTop.x + sNx * boardT, pTop.y + sNy * boardT);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 右端铰链转轴金属座
      ctx.fillStyle = isPaper ? '#64748b' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(pRight.x, pRight.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isPaper ? '#f8fafc' : '#0f172a';
      ctx.beginPath();
      ctx.arc(pRight.x, pRight.y, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // 倾角弧度与量角器刻线
      if (activeLayers.has('angles')) {
        const arcR = Math.max(30, ppm * 0.42);
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pRight.x, pRight.y, arcR, Math.PI, Math.PI + rad, false);
        ctx.stroke();
        ctx.fillStyle = accentAmber;
        ctx.font = labFont(12, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`θ = ${params.inclineDeg.toFixed(0)}°`, pRight.x - arcR - 6, pRight.y - 6);
      }

      // 3. 斜面上的精工实木滑块（显式旋转顶点，零 ctx.rotate）
      const midWX = (INC_BASE_RIGHT.x + topX) * 0.5;
      const midWY = (INC_BASE_RIGHT.y + topY) * 0.5;
      const wNx = Math.sin(rad);
      const wNy = Math.cos(rad);
      const blockC = worldToScreen(midWX + wNx * 0.16, midWY + wNy * 0.16, viewport);
      const halfW = Math.max(22, ppm * 0.27);
      const halfH = Math.max(14, ppm * 0.16);
      const cosR = Math.cos(rad);
      const sinR = Math.sin(rad);

      const bTL = rotPt(blockC.x, blockC.y, -halfW, -halfH, cosR, sinR);
      const bTR = rotPt(blockC.x, blockC.y, halfW, -halfH, cosR, sinR);
      const bBR = rotPt(blockC.x, blockC.y, halfW, halfH, cosR, sinR);
      const bBL = rotPt(blockC.x, blockC.y, -halfW, halfH, cosR, sinR);

      // 压紧效果示意垫层（微弹性受压高光条）
      const padA = rotPt(blockC.x, blockC.y, -halfW * 0.88, halfH + 2, cosR, sinR);
      const padB = rotPt(blockC.x, blockC.y, halfW * 0.88, halfH + 2, cosR, sinR);
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(padA.x, padA.y);
      ctx.lineTo(padB.x, padB.y);
      ctx.stroke();

      // 实木块本体
      const woodGrad = ctx.createLinearGradient(bTL.x, bTL.y, bBR.x, bBR.y);
      woodGrad.addColorStop(0, isPaper ? '#fde68a' : '#d97706');
      woodGrad.addColorStop(0.55, isPaper ? '#fcd34d' : '#b45309');
      woodGrad.addColorStop(1, isPaper ? '#f59e0b' : '#78350f');
      ctx.fillStyle = woodGrad;
      ctx.strokeStyle = isPaper ? '#92400e' : '#fef08a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bTL.x, bTL.y);
      ctx.lineTo(bTR.x, bTR.y);
      ctx.lineTo(bBR.x, bBR.y);
      ctx.lineTo(bBL.x, bBL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 木纹细节线
      ctx.strokeStyle = isPaper ? 'rgba(146,64,14,0.28)' : 'rgba(254,243,199,0.22)';
      ctx.lineWidth = 1;
      for (const frac of [-0.35, 0.35]) {
        const g1 = rotPt(blockC.x, blockC.y, -halfW * 0.82, halfH * frac, cosR, sinR);
        const g2 = rotPt(blockC.x, blockC.y, halfW * 0.82, halfH * frac, cosR, sinR);
        ctx.beginPath();
        ctx.moveTo(g1.x, g1.y);
        ctx.lineTo(g2.x, g2.y);
        ctx.stroke();
      }

      // 重心靶点与质量标签
      ctx.fillStyle = isPaper ? '#0f172a' : '#f8fafc';
      ctx.beginPath();
      ctx.arc(blockC.x, blockC.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      const labelPos = rotPt(blockC.x, blockC.y, 0, -halfH - 12, cosR, sinR);
      ctx.fillStyle = ink;
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`m = ${params.massKg.toFixed(1)} kg`, labelPos.x, labelPos.y);

      // 4. 重力 G 与作用效果正交分解 G₁, G₂
      const gVisLen = 1.05;
      const gEndW = { x: midWX + wNx * 0.16, y: midWY + wNy * 0.16 - gVisLen };
      const g1EndW = {
        x: midWX + wNx * 0.16 + gVisLen * Math.sin(rad) * Math.cos(rad),
        y: midWY + wNy * 0.16 - gVisLen * Math.sin(rad) * Math.sin(rad),
      };
      const g2EndW = {
        x: midWX + wNx * 0.16 - gVisLen * Math.cos(rad) * Math.sin(rad),
        y: midWY + wNy * 0.16 - gVisLen * Math.cos(rad) * Math.cos(rad),
      };
      const pGEnd = worldToScreen(gEndW.x, gEndW.y, viewport);
      const pG1End = worldToScreen(g1EndW.x, g1EndW.y, viewport);
      const pG2End = worldToScreen(g2EndW.x, g2EndW.y, viewport);

      if (activeLayers.has('parallelogram')) {
        // 半透明分解矩形填充
        ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.08)' : 'rgba(56,189,248,0.1)';
        ctx.beginPath();
        ctx.moveTo(blockC.x, blockC.y);
        ctx.lineTo(pG1End.x, pG1End.y);
        ctx.lineTo(pGEnd.x, pGEnd.y);
        ctx.lineTo(pG2End.x, pG2End.y);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = muted;
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pG1End.x, pG1End.y);
        ctx.lineTo(pGEnd.x, pGEnd.y);
        ctx.lineTo(pG2End.x, pG2End.y);
        ctx.stroke();
        ctx.setLineDash([]);

        // G₁ 与 G₂ 之间的直角标号
        const rt = 10;
        const rA = rotPt(blockC.x, blockC.y, rt, 0, cosR, sinR);
        const rB = rotPt(blockC.x, blockC.y, rt, rt, cosR, sinR);
        const rC = rotPt(blockC.x, blockC.y, 0, rt, cosR, sinR);
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(rA.x, rA.y);
        ctx.lineTo(rB.x, rB.y);
        ctx.lineTo(rC.x, rC.y);
        ctx.stroke();
      }

      drawCrispVector(ctx, blockC.x, blockC.y, pGEnd.x, pGEnd.y, accentRose, undefined, isPaper, viewport);
      drawCrispVector(ctx, blockC.x, blockC.y, pG1End.x, pG1End.y, accentBlue, undefined, isPaper, viewport);
      drawCrispVector(ctx, blockC.x, blockC.y, pG2End.x, pG2End.y, accentGreen, undefined, isPaper, viewport);

      const incObstacles: LabelRect[] = [
        { x: labelPos.x - 42, y: labelPos.y - 10, w: 84, h: 20 },
      ];
      const incShafts = [
        { x1: blockC.x, y1: blockC.y, x2: pGEnd.x, y2: pGEnd.y },
        { x1: blockC.x, y1: blockC.y, x2: pG1End.x, y2: pG1End.y },
        { x1: blockC.x, y1: blockC.y, x2: pG2End.x, y2: pG2End.y },
      ];
      const incBounds: LabelRect = {
        x: 12,
        y: 12,
        w: Math.max(200, worldToScreen(1.16, 0, viewport).x - 16),
        h: Math.max(200, viewport.height - 24),
      };
      drawPlacedVectorLabel(ctx, { x1: blockC.x, y1: blockC.y, x2: pGEnd.x, y2: pGEnd.y, color: accentRose, label: `G = ${state.gravityN.toFixed(1)} N`, preferFrac: 0.68, preferOffsetX: 36, preferOffsetY: 6 }, incObstacles, incShafts, incBounds, isPaper, viewport);
      drawPlacedVectorLabel(ctx, { x1: blockC.x, y1: blockC.y, x2: pG1End.x, y2: pG1End.y, color: accentBlue, label: `G₁ = ${state.gParallelN.toFixed(1)} N`, preferFrac: 0.6, preferOffsetY: -18 }, incObstacles, incShafts, incBounds, isPaper, viewport);
      drawPlacedVectorLabel(ctx, { x1: blockC.x, y1: blockC.y, x2: pG2End.x, y2: pG2End.y, color: accentGreen, label: `G₂ = ${state.gPerpN.toFixed(1)} N`, preferFrac: 0.62, preferOffsetX: -36, preferOffsetY: 16 }, incObstacles, incShafts, incBounds, isPaper, viewport);

      // 5. 右侧精密玻璃仪器分解对账面板
      const pTL = worldToScreen(1.22, 1.72, viewport);
      const pBR = worldToScreen(2.68, -0.32, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        '重力按效果正交分解',
        isPaper,
        viewport
      );
      const lx = pTL.x + 12;
      let ly = panel.innerT + 6;
      const lh = Math.round(24 * fs);
      ctx.font = labFont(11.5, viewport, 600, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentRose;
      ctx.fillText(`重力 G = ${state.gravityN.toFixed(2)} N`, lx, ly);
      ly += lh;
      ctx.fillStyle = accentBlue;
      ctx.fillText(`下滑 G₁ = ${state.gParallelN.toFixed(2)} N`, lx, ly);
      ly += lh;
      ctx.fillStyle = accentGreen;
      ctx.fillText(`压面 G₂ = ${state.gPerpN.toFixed(2)} N`, lx, ly);
      ly += lh;
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 600, false);
      ctx.fillText(`倾角 θ↑ ⇒ G₁↑、G₂↓`, lx, ly + 4);
      ctx.restore();
      return;
    }

    // ========== 模式 1：平行四边形定则（木质实验方板 + 坐标方格纸 + 橡皮筋 + 双透明刻度测力计） ==========
    const thetaRad = (params.angleDeg * Math.PI) / 180;
    const pO = worldToScreen(COMP_ORIGIN.x, COMP_ORIGIN.y, viewport);
    const p1 = worldToScreen(COMP_ORIGIN.x + params.f1N * F_SCALE, COMP_ORIGIN.y, viewport);
    const p2 = worldToScreen(
      COMP_ORIGIN.x + params.f2N * Math.cos(thetaRad) * F_SCALE,
      COMP_ORIGIN.y + params.f2N * Math.sin(thetaRad) * F_SCALE,
      viewport
    );
    const pR = worldToScreen(COMP_ORIGIN.x + state.fx * F_SCALE, COMP_ORIGIN.y + state.fy * F_SCALE, viewport);

    ctx.save();
    // 1. 木质实验方板 + 铺设白纸/暗蓝坐标纸与四角图钉
    const boardTL = worldToScreen(-2.65, 1.84, viewport);
    const boardBR = worldToScreen(1.22, -1.36, viewport);
    const bw = boardBR.x - boardTL.x;
    const bh = boardBR.y - boardTL.y;

    ctx.fillStyle = isPaper ? '#d6b88e' : '#292524';
    ctx.strokeStyle = isPaper ? '#92400e' : '#57534e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(boardTL.x, boardTL.y, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    const pad = 10;
    const sheetX = boardTL.x + pad;
    const sheetY = boardTL.y + pad;
    const sheetW = bw - pad * 2;
    const sheetH = bh - pad * 2;
    ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.95)' : 'rgba(15,23,42,0.88)';
    ctx.strokeStyle = isPaper ? '#cbd5e1' : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sheetX, sheetY, sheetW, sheetH, 6);
    ctx.fill();
    ctx.stroke();

    // 方格坐标纸细线（对应每 5 N 标度）
    ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.24)' : 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    const stepW = 5 * F_SCALE; // 5 N
    for (let wx = COMP_ORIGIN.x - stepW * 4; wx <= 1.15; wx += stepW) {
      if (wx < -2.52) continue;
      const sx = worldToScreen(wx, 0, viewport).x;
      ctx.beginPath();
      ctx.moveTo(sx, sheetY + 4);
      ctx.lineTo(sx, sheetY + sheetH - 4);
      ctx.stroke();
    }
    for (let wy = COMP_ORIGIN.y - stepW * 2; wy <= 1.75; wy += stepW) {
      if (wy < -1.26) continue;
      const sy = worldToScreen(0, wy, viewport).y;
      ctx.beginPath();
      ctx.moveTo(sheetX + 4, sy);
      ctx.lineTo(sheetX + sheetW - 4, sy);
      ctx.stroke();
    }

    // 四角金属按钉（图钉）
    for (const [px, py] of [
      [sheetX + 10, sheetY + 10],
      [sheetX + sheetW - 10, sheetY + 10],
      [sheetX + 10, sheetY + sheetH - 10],
      [sheetX + sheetW - 10, sheetY + sheetH - 10],
    ] as const) {
      ctx.fillStyle = isPaper ? '#94a3b8' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(px, py, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isPaper ? '#475569' : '#334155';
      ctx.beginPath();
      ctx.arc(px, py, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 实验板左上标尺与直拖引导提示（若被全屏演说标题浮层遮挡则隐藏，避免文字重叠）
    const hintOccluded = Boolean(
      viewport.overlayOcclusions?.some(
        (oc) => oc.right > sheetX + 16 && oc.left < sheetX + 340 && oc.bottom > sheetY && oc.top < sheetY + 30
      )
    );
    if (!hintOccluded) {
      ctx.fillStyle = muted;
      ctx.font = labFont(11, viewport, 600, false);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('木板方格纸（1 格 = 5 N）· 直接拖动 F₁/F₂ 箭杆或测力计拉环', sheetX + 22, sheetY + 8);
    }

    // 2. 固定钉 A 与拉伸橡皮筋（沿合力反方向固定在钉 A 上；零合力时 A 与 O 重合，合并标识避免重叠）
    const isZeroResultant = !state.resultantDirectionDefined || state.resultantN <= 0.05;
    const resMag = Math.max(0.1, state.resultantN);
    const anchorDist = clamp(0.45 + state.resultantN * 0.015, 0.5, 0.78);
    const anchorW = isZeroResultant
      ? { x: COMP_ORIGIN.x, y: COMP_ORIGIN.y }
      : {
          x: clamp(COMP_ORIGIN.x - (state.fx / resMag) * anchorDist, -2.42, 0.95),
          y: clamp(COMP_ORIGIN.y - (state.fy / resMag) * anchorDist, -1.18, 1.5),
        };
    const pAnchor = worldToScreen(anchorW.x, anchorW.y, viewport);
    const anchorMerged = isZeroResultant || Math.hypot(pAnchor.x - pO.x, pAnchor.y - pO.y) < 36;

    if (!anchorMerged) {
      // 琥珀色半透明橡皮筋（双股）
      ctx.strokeStyle = isPaper ? '#d97706' : '#fbbf24';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pAnchor.x, pAnchor.y);
      ctx.lineTo(pO.x, pO.y);
      ctx.stroke();
      ctx.strokeStyle = isPaper ? '#fef3c7' : 'rgba(254,243,199,0.55)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pAnchor.x, pAnchor.y);
      ctx.lineTo(pO.x, pO.y);
      ctx.stroke();

      // 固定图钉 A
      ctx.fillStyle = isPaper ? '#b45309' : '#f59e0b';
      ctx.strokeStyle = isPaper ? '#451a03' : '#fef3c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pAnchor.x, pAnchor.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText('固定钉 A', pAnchor.x - 8, pAnchor.y + 4);
    }

    // 3. 平行四边形辅助虚线与半透明填充
    if (activeLayers.has('parallelogram')) {
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.11)' : 'rgba(56,189,248,0.12)';
      ctx.beginPath();
      ctx.moveTo(pO.x, pO.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isPaper ? '#64748b' : 'rgba(148,163,184,0.75)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.moveTo(p2.x, p2.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 4. 夹角 θ 弧线（文字位置稍后按所有箭杆与标注避让后绘制）
    const showAngleArc = activeLayers.has('angles') && params.angleDeg > 1;
    const arcR = Math.max(26, ppm * 0.36);
    if (showAngleArc) {
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pO.x, pO.y, arcR, -thetaRad, 0, false);
      ctx.stroke();
    }

    // 5. 沿 F₁ 与 F₂ 方向延伸的实体透明圆筒测力计
    drawAngledSpringScale(ctx, p1.x, p1.y, p1.x - pO.x, p1.y - pO.y, params.f1N, 20, accentBlue, isPaper);
    drawAngledSpringScale(ctx, p2.x, p2.y, p2.x - pO.x, p2.y - pO.y, params.f2N, 20, accentGreen, isPaper);

    // 6. 三条发光高清矢量箭头（F₁、F₂、F_合）与统一防重叠标牌
    drawCrispVector(ctx, pO.x, pO.y, p1.x, p1.y, accentBlue, undefined, isPaper, viewport);
    drawCrispVector(ctx, pO.x, pO.y, p2.x, p2.y, accentGreen, undefined, isPaper, viewport);
    if (!isZeroResultant) {
      drawCrispVector(ctx, pO.x, pO.y, pR.x, pR.y, accentRose, undefined, isPaper, viewport);
    }

    const compShafts: Array<{ x1: number; y1: number; x2: number; y2: number }> = [
      { x1: pO.x, y1: pO.y, x2: p1.x, y2: p1.y },
      { x1: pO.x, y1: pO.y, x2: p2.x, y2: p2.y },
    ];
    if (!isZeroResultant) {
      compShafts.push({ x1: pO.x, y1: pO.y, x2: pR.x, y2: pR.y });
    }
    const compBounds: LabelRect = {
      x: sheetX + 6,
      y: sheetY + 26,
      w: Math.max(120, sheetW - 12),
      h: Math.max(120, sheetH - 32),
    };
    const originLabelText = anchorMerged ? 'O / 固定钉 A' : 'O';
    const originLabelW = anchorMerged ? 76 : 16;
    const compObstacles: LabelRect[] = [
      // 木板顶部提示条
      { x: sheetX + 18, y: sheetY + 4, w: Math.min(sheetW - 36, 360), h: 20 },
      // 结点 O 圆环与文字（或合并后的 O / 固定钉 A）
      {
        x: anchorMerged ? pO.x - originLabelW * 0.5 : pO.x - 24,
        y: anchorMerged ? pO.y + 8 : pO.y - 8,
        w: anchorMerged ? originLabelW : 32,
        h: anchorMerged ? 22 : 32,
      },
    ];
    if (anchorMerged) {
      compObstacles.push({ x: pO.x - 10, y: pO.y - 10, w: 20, h: 20 });
    } else {
      // 固定钉 A 文字
      compObstacles.push({ x: pAnchor.x - 68, y: pAnchor.y + 2, w: 62, h: 18 });
    }

    // 避让所有箭杆与既有障碍后放置 θ 角标
    if (showAngleArc) {
      const angleText = `θ=${params.angleDeg.toFixed(0)}°`;
      ctx.font = labFont(11.5, viewport, 700, true);
      const atw = ctx.measureText(angleText).width + 6;
      const ath = Math.round(16 * fs);
      const midA = -thetaRad * 0.5;
      const angleCandidates: Array<{ cx: number; cy: number }> = [];
      for (const radOff of [arcR + 18, arcR + 34, arcR - 12, arcR + 50]) {
        for (const deltaA of [0, -0.35, 0.35, -0.7, 0.7, -1.05, 1.05]) {
          const a = clamp(midA + deltaA, -Math.PI + 0.08, -0.08);
          angleCandidates.push({
            cx: pO.x + Math.cos(a) * radOff,
            cy: pO.y + Math.sin(a) * radOff,
          });
        }
      }
      // 额外提供正上方/左上方候选避免 90°/180° 共线
      angleCandidates.push(
        { cx: pO.x, cy: pO.y - arcR - 22 },
        { cx: pO.x + 28, cy: pO.y - arcR - 18 },
        { cx: pO.x - 28, cy: pO.y - arcR - 18 }
      );
      let bestAngle: { cx: number; cy: number; rect: LabelRect; score: number } | null = null;
      const idealAx = pO.x + Math.cos(midA) * (arcR + 18);
      const idealAy = pO.y + Math.sin(midA) * (arcR + 18);
      for (const cand of angleCandidates) {
        const rect: LabelRect = {
          x: clamp(cand.cx - atw * 0.5, compBounds.x, compBounds.x + compBounds.w - atw),
          y: clamp(cand.cy - ath * 0.5, compBounds.y, compBounds.y + compBounds.h - ath),
          w: atw,
          h: ath,
        };
        const rcx = rect.x + rect.w * 0.5;
        const rcy = rect.y + rect.h * 0.5;
        let score = Math.hypot(rcx - idealAx, rcy - idealAy) * 1.1;
        for (const obs of compObstacles) {
          if (rectsOverlap(rect, obs, 5)) score += 100000;
        }
        for (const sh of compShafts) {
          score += rectToSegmentPenalty(rect, sh.x1, sh.y1, sh.x2, sh.y2);
          // 强惩罚角标文字盒直接穿过任何箭杆
          const dCenter = pointToSegmentDist(rcx, rcy, sh.x1, sh.y1, sh.x2, sh.y2);
          if (dCenter < Math.max(rect.w, rect.h) * 0.48 + 3) score += 12000;
        }
        if (!bestAngle || score < bestAngle.score) {
          bestAngle = { cx: rcx, cy: rcy, rect, score };
        }
      }
      if (bestAngle) {
        compObstacles.push(bestAngle.rect);
        ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.8)';
        ctx.beginPath();
        ctx.roundRect(bestAngle.rect.x, bestAngle.rect.y, bestAngle.rect.w, bestAngle.rect.h, 4);
        ctx.fill();
        ctx.fillStyle = accentAmber;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(angleText, bestAngle.cx, bestAngle.cy + 0.5);
      }
    }

    drawPlacedVectorLabel(ctx, { x1: pO.x, y1: pO.y, x2: p1.x, y2: p1.y, color: accentBlue, label: `F₁=${params.f1N.toFixed(1)}N`, preferFrac: 0.52, preferOffsetY: 22 }, compObstacles, compShafts, compBounds, isPaper, viewport);
    drawPlacedVectorLabel(ctx, { x1: pO.x, y1: pO.y, x2: p2.x, y2: p2.y, color: accentGreen, label: `F₂=${params.f2N.toFixed(1)}N`, preferFrac: 0.58, preferOffsetX: params.angleDeg > 90 ? -24 : -18, preferOffsetY: -22 }, compObstacles, compShafts, compBounds, isPaper, viewport);
    if (!isZeroResultant) {
      drawPlacedVectorLabel(ctx, { x1: pO.x, y1: pO.y, x2: pR.x, y2: pR.y, color: accentRose, label: `F_合=${state.resultantN.toFixed(2)}N`, preferFrac: 0.68, preferOffsetX: params.angleDeg > 90 ? 28 : 26, preferOffsetY: -18 }, compObstacles, compShafts, compBounds, isPaper, viewport);
    }

    // 结点 O 黄铜金属套环
    ctx.fillStyle = isPaper ? '#fef08a' : '#f59e0b';
    ctx.strokeStyle = isPaper ? '#78350f' : '#fef3c7';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(pO.x, pO.y, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
    ctx.beginPath();
    ctx.arc(pO.x, pO.y, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.font = labFont(anchorMerged ? 11 : 12, viewport, 700, true);
    ctx.textAlign = anchorMerged ? 'center' : 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(originLabelText, anchorMerged ? pO.x : pO.x - 10, anchorMerged ? pO.y + 10 : pO.y + 8);

    // 7. 右侧精密玻璃仪器合力校验仪
    const cardTL = worldToScreen(1.32, 1.84, viewport);
    const cardBR = worldToScreen(2.70, -0.35, viewport);
    const card = drawInstrumentPanel(
      ctx,
      cardTL.x,
      cardTL.y,
      cardBR.x - cardTL.x,
      cardBR.y - cardTL.y,
      '合力区间与偏角校验',
      isPaper,
      viewport
    );

    const cx = cardTL.x + 12;
    const cw = cardBR.x - cardTL.x - 24;
    let cy = card.innerT + 6;
    const stepY = Math.round(23 * fs);

    const minF = Math.abs(params.f1N - params.f2N);
    const maxF = params.f1N + params.f2N;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = labFont(11.5, viewport, 600, true);
    ctx.fillStyle = muted;
    ctx.fillText(`最小 |F₁-F₂|: ${minF.toFixed(1)} N`, cx, cy);
    cy += stepY;
    ctx.fillText(`最大 F₁+F₂: ${maxF.toFixed(1)} N`, cx, cy);
    cy += stepY;
    ctx.fillStyle = accentRose;
    ctx.font = labFont(12.5, viewport, 700, true);
    ctx.fillText(`当前合力: ${state.resultantN.toFixed(2)} N`, cx, cy);
    cy += stepY;
    ctx.fillStyle = accentAmber;
    ctx.font = labFont(11.5, viewport, 600, false);
    ctx.fillText(
      state.resultantDirectionDefined
        ? `合力偏角 α: ${state.resultantAngleDeg.toFixed(1)}°`
        : '合力偏角 α: 无定义（零合力）',
      cx,
      cy
    );
    cy += stepY + 6;

    // 合力在区间内的可视化滑动指示槽
    const barH = 10;
    const span = Math.max(0.01, maxF - minF);
    const frac = clamp((state.resultantN - minF) / span, 0, 1);
    ctx.fillStyle = isPaper ? '#e2e8f0' : 'rgba(51,65,85,0.8)';
    ctx.beginPath();
    ctx.roundRect(cx, cy, cw, barH, 5);
    ctx.fill();
    ctx.fillStyle = accentRose;
    ctx.beginPath();
    ctx.roundRect(cx, cy, Math.max(6, cw * frac), barH, 5);
    ctx.fill();
    ctx.font = labFont(10, viewport, 600, false);
    ctx.fillStyle = muted;
    ctx.fillText('θ 越大，合力越小', cx, cy + 16);
    ctx.restore();
  },
};
export default forceCompositionPlugin;
