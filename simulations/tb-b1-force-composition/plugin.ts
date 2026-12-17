import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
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

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.8
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(11, Math.max(6, len * 0.25));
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

  engine: forceCompositionEngine,

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'incline-decompose') {
      const rad = (params.inclineDeg * Math.PI) / 180;
      const topX = INC_BASE_RIGHT.x - INC_LEN * Math.cos(rad);
      const topY = INC_BASE_RIGHT.y + INC_LEN * Math.sin(rad);
      return [
        {
          id: 'incline-angle-handle',
          label: `斜面倾角 θ = ${params.inclineDeg.toFixed(0)}°`,
          position: { x: topX, y: topY },
          origin: INC_BASE_RIGHT,
          handleKind: 'angle',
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
    return [
      {
        id: 'f1-tip',
        label: `F₁ = ${params.f1N.toFixed(1)} N`,
        position: { x: COMP_ORIGIN.x + params.f1N * F_SCALE, y: COMP_ORIGIN.y },
        origin: COMP_ORIGIN,
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextF1 = clamp(Math.round(((worldPos.x - COMP_ORIGIN.x) / F_SCALE) * 2) / 2, 2, 20);
          return { f1N: nextF1 };
        },
      },
      {
        id: 'f2-tip',
        label: `F₂ = ${params.f2N.toFixed(1)} N (θ=${params.angleDeg.toFixed(0)}°)`,
        position: {
          x: COMP_ORIGIN.x + params.f2N * Math.cos(thetaRad) * F_SCALE,
          y: COMP_ORIGIN.y + params.f2N * Math.sin(thetaRad) * F_SCALE,
        },
        origin: COMP_ORIGIN,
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
        label: `F_合 = ${state.resultantN.toFixed(1)} N`,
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
    return [
      {
        id: 'parallelogram-law',
        label: '平行四边形定则合力公式',
        latex: 'F = \\sqrt{F_1^2 + F_2^2 + 2 F_1 F_2 \\cos\\theta}',
        substitutedLatex: `F = \\sqrt{${params.f1N.toFixed(1)}^2 + ${params.f2N.toFixed(1)}^2 + 2\\times${params.f1N.toFixed(1)}\\times${params.f2N.toFixed(1)}\\cos ${params.angleDeg.toFixed(0)}^\\circ} = ${state.resultantN.toFixed(2)}\\,\\text{N}`,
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.78)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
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
      // 斜面三角形
      ctx.fillStyle = isPaper ? 'rgba(203,213,225,0.65)' : 'rgba(51,65,85,0.55)';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pRight.x, pRight.y);
      ctx.lineTo(pCorner.x, pCorner.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 倾角弧度标注
      if (activeLayers.has('angles')) {
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pRight.x, pRight.y, Math.max(24, ppm * 0.35), Math.PI, Math.PI + rad, false);
        ctx.stroke();
        ctx.fillStyle = accentAmber;
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.fillText(`θ=${params.inclineDeg.toFixed(0)}°`, pRight.x - 36, pRight.y - 10);
      }

      // 斜面上木块
      const midWX = (INC_BASE_RIGHT.x + topX) * 0.5;
      const midWY = (INC_BASE_RIGHT.y + topY) * 0.5;
      const nx = Math.sin(rad);
      const ny = Math.cos(rad);
      const blockC = worldToScreen(midWX + nx * 0.16, midWY + ny * 0.16, viewport);
      const bw = ppm * 0.48;
      const bh = ppm * 0.3;

      ctx.save();
      ctx.translate(blockC.x, blockC.y);
      ctx.rotate(rad); // 屏幕坐标 y 向下，斜面向右下倾斜故顺时针旋转 rad
      ctx.fillStyle = isPaper ? '#fde68a' : 'rgba(251,191,36,0.25)';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2;
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      ctx.restore();

      // 重力 G 与 G₁, G₂ 分解图（比例缩放保证稳居画面内）
      const gVisLen = 1.05;
      const gEndW = { x: midWX + nx * 0.16, y: midWY + ny * 0.16 - gVisLen };
      const g1EndW = {
        x: midWX + nx * 0.16 + gVisLen * Math.sin(rad) * Math.cos(rad),
        y: midWY + ny * 0.16 - gVisLen * Math.sin(rad) * Math.sin(rad),
      };
      const g2EndW = {
        x: midWX + nx * 0.16 - gVisLen * Math.cos(rad) * Math.sin(rad),
        y: midWY + ny * 0.16 - gVisLen * Math.cos(rad) * Math.cos(rad),
      };
      const pGEnd = worldToScreen(gEndW.x, gEndW.y, viewport);
      const pG1End = worldToScreen(g1EndW.x, g1EndW.y, viewport);
      const pG2End = worldToScreen(g2EndW.x, g2EndW.y, viewport);

      if (activeLayers.has('parallelogram')) {
        ctx.strokeStyle = muted;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(pG1End.x, pG1End.y);
        ctx.lineTo(pGEnd.x, pGEnd.y);
        ctx.lineTo(pG2End.x, pG2End.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      drawArrow(ctx, blockC.x, blockC.y, pGEnd.x, pGEnd.y, accentRose, 2.8);
      drawArrow(ctx, blockC.x, blockC.y, pG1End.x, pG1End.y, accentBlue, 2.6);
      drawArrow(ctx, blockC.x, blockC.y, pG2End.x, pG2End.y, accentGreen, 2.6);

      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillStyle = accentRose;
      ctx.textAlign = 'left';
      ctx.fillText(`G=${state.gravityN.toFixed(1)}N`, pGEnd.x + 8, pGEnd.y);
      ctx.fillStyle = accentBlue;
      ctx.fillText(`G₁=${state.gParallelN.toFixed(1)}N`, pG1End.x + 8, pG1End.y - 4);
      ctx.fillStyle = accentGreen;
      ctx.textAlign = 'right';
      ctx.fillText(`G₂=${state.gPerpN.toFixed(1)}N`, pG2End.x - 8, pG2End.y + 4);
      ctx.restore();
      return;
    }

    // 平行四边形合成模式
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
    // 平行四边形辅助虚线与半透明填充
    if (activeLayers.has('parallelogram')) {
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.08)' : 'rgba(56,189,248,0.09)';
      ctx.beginPath();
      ctx.moveTo(pO.x, pO.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = muted;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.moveTo(p2.x, p2.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 夹角弧线
    if (activeLayers.has('angles') && params.angleDeg > 1) {
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pO.x, pO.y, Math.max(24, ppm * 0.34), -thetaRad, 0, false);
      ctx.stroke();
      const midA = -thetaRad * 0.5;
      ctx.fillStyle = accentAmber;
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`θ=${params.angleDeg.toFixed(0)}°`, pO.x + Math.cos(midA) * 42, pO.y + Math.sin(midA) * 42);
    }

    // 三条矢量箭头：F₁、F₂、合力 F
    drawArrow(ctx, pO.x, pO.y, p1.x, p1.y, accentBlue, 3);
    drawArrow(ctx, pO.x, pO.y, p2.x, p2.y, accentGreen, 3);
    if (state.resultantN > 0.05) {
      drawArrow(ctx, pO.x, pO.y, pR.x, pR.y, accentRose, 3.4);
    }

    // 节点 O
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(pO.x, pO.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('O', pO.x - 9, pO.y + 12);

    // 矢量文字标注（错开位置避免压线）
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.fillStyle = accentBlue;
    ctx.textAlign = 'center';
    ctx.fillText(`F₁=${params.f1N.toFixed(1)}N`, (pO.x + p1.x) / 2, p1.y + 16);

    ctx.fillStyle = accentGreen;
    ctx.textAlign = params.angleDeg > 90 ? 'right' : 'left';
    ctx.fillText(`F₂=${params.f2N.toFixed(1)}N`, p2.x + (params.angleDeg > 90 ? -10 : 10), p2.y - 10);

    ctx.fillStyle = accentRose;
    ctx.textAlign = 'left';
    ctx.fillText(`F_合=${state.resultantN.toFixed(2)}N`, pR.x + 10, pR.y);

    // 右侧定则归纳信息卡（经 worldToScreen 定位）
    const cardTL = worldToScreen(1.28, 1.4, viewport);
    const cardBR = worldToScreen(2.72, 0.25, viewport);
    ctx.fillStyle = panelFill;
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ink;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('合力区间校验', cardTL.x + 10, cardTL.y + 10);
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillStyle = muted;
    ctx.fillText(`最小: ${Math.abs(params.f1N - params.f2N).toFixed(1)} N`, cardTL.x + 10, cardTL.y + 32);
    ctx.fillText(`最大: ${(params.f1N + params.f2N).toFixed(1)} N`, cardTL.x + 10, cardTL.y + 50);
    ctx.fillStyle = accentRose;
    ctx.fillText(`当前: ${state.resultantN.toFixed(2)} N`, cardTL.x + 10, cardTL.y + 70);
    ctx.restore();
  },
};
