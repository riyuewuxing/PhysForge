import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  inclinePulleyEngine,
  type InclinePulleyParams,
  type InclinePulleyState,
} from './engine.js';
import { inclinePulleyPresets } from './presets.js';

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
  width = 2.6
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 4) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(5, len * 0.28));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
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

export const inclinePulleyPlugin: SimulationPluginV2<InclinePulleyParams, InclinePulleyState> = {
  meta: {
    id: 'gk-mech-incline-pulley-system',
    title: '连接体动力学（斜面滑轮与整体法/隔离法内力分配）',
    textbookRef: '人教版 必修第一册 第四章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '连接体模型',
      defaultValue: 'incline-pulley',
      options: [
        { label: '斜面 + 定滑轮悬挂连接体', value: 'incline-pulley' },
        { label: '水平双物块外力推动（内力分配）', value: 'two-blocks-push' },
      ],
    },
    {
      key: 'massAKg',
      kind: 'number',
      label: '物体 A 质量 m_A',
      unit: 'kg',
      min: 0.5,
      max: 8,
      step: 0.5,
      defaultValue: 2,
    },
    {
      key: 'massBKg',
      kind: 'number',
      label: '物体 B 质量 m_B',
      unit: 'kg',
      min: 0.5,
      max: 8,
      step: 0.5,
      defaultValue: 3,
    },
    {
      key: 'inclineDeg',
      kind: 'number',
      label: '斜面倾角 θ',
      unit: '°',
      min: 15,
      max: 60,
      step: 5,
      defaultValue: 30,
    },
    {
      key: 'frictionMu',
      kind: 'number',
      label: '动摩擦因数 μ',
      unit: '',
      min: 0,
      max: 0.5,
      step: 0.05,
      defaultValue: 0.2,
    },
    {
      key: 'externalForceN',
      kind: 'number',
      label: '水平外推力 F',
      unit: 'N',
      min: 5,
      max: 80,
      step: 5,
      defaultValue: 40,
    },
  ],

  presets: inclinePulleyPresets,

  layers: [
    { id: 'system', label: '连接体装置与实时运动', defaultVisible: true },
    { id: 'forces', label: '内力 T / N_AB 矢量标注', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'accelMps2', label: '公共加速度 a', unit: 'm/s²', color: '#4ade80' },
    { key: 'internalForceN', label: '内力 T / N_AB', unit: 'N', color: '#fb7185' },
    { key: 'speedMps', label: '系统速度 v', unit: 'm/s', color: '#38bdf8' },
    { key: 'massRatioB', label: '质量分配比 m_B/(m_A+m_B)', unit: '', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.52, maxX: 2.52, minY: -1.27, maxY: 1.69 }),

  engine: inclinePulleyEngine,

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'two-blocks-push') {
      const fx = -2.2 + clamp(params.externalForceN / 80, 0.1, 1) * 1.1;
      return [
        {
          id: 'drag-push-f',
          label: `外推力 F=${params.externalForceN} N`,
          position: { x: fx, y: 0.2 },
          origin: { x: -2.2, y: 0.2 },
          handleKind: 'vector',
          color: '#fbbf24',
          onDrag(worldPos) {
            const f = clamp((worldPos.x + 2.2) / 1.1, 0.1, 1);
            return { externalForceN: clamp(Math.round((f * 80) / 5) * 5, 5, 80) };
          },
        },
      ];
    }
    const y = -0.8 + clamp((params.massBKg - 0.5) / 7.5, 0, 1) * 1.3;
    return [
      {
        id: 'drag-mass-b',
        label: `悬挂 m_B=${params.massBKg.toFixed(1)} kg`,
        position: { x: 1.55, y },
        origin: { x: 1.55, y: -0.8 },
        handleKind: 'point',
        color: '#fb7185',
        onDrag(worldPos) {
          const f = clamp((worldPos.y + 0.8) / 1.3, 0, 1);
          return { massBKg: clamp(Math.round((0.5 + f * 7.5) * 2) / 2, 0.5, 8) };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    return [
      {
        id: 'internal-force',
        label: params.mode === 'incline-pulley' ? `T = ${state.internalForceN.toFixed(1)} N` : `N_AB = ${state.internalForceN.toFixed(1)} N`,
        origin: { x: 0, y: 0.2 },
        force: { x: state.internalForceN, y: 0 },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'two-blocks-push') {
      return [
        {
          id: 'whole-isolate',
          label: '整体法求加速度 + 隔离法内力分配（与 μ 无关）',
          latex: 'a = \\frac{F - \\mu(m_A+m_B)g}{m_A+m_B},\\quad N_{AB} = \\frac{m_B}{m_A+m_B}F',
          substitutedLatex: `a = ${state.accelMps2.toFixed(2)}\\,\\text{m/s}^2,\\quad N_{AB} = ${state.internalForceN.toFixed(1)}\\,\\text{N}\\ (\\mu=${params.frictionMu.toFixed(2)})`,
        },
      ];
    }
    return [
      {
        id: 'incline-whole',
        label: '整体法求加速度 & 隔离 B 求绳张力',
        latex: 'a = \\frac{m_B g - m_A g\\sin\\theta - f}{m_A + m_B},\\quad T = m_B(g - a)',
        substitutedLatex: `a = ${state.accelMps2.toFixed(2)}\\,\\text{m/s}^2,\\quad T = ${state.internalForceN.toFixed(1)}\\,\\text{N}\\ (m_B g = ${(params.massBKg * 9.8).toFixed(1)}\\,\\text{N})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '连接体整体法与隔离法示意图',
      primitives: [
        { kind: 'line', x1: -2.2, y1: -1.0, x2: 2.2, y2: -1.0 },
        { kind: 'block', cx: -0.4, cy: 0.0, width: 0.5, height: 0.4, label: `A:${params.massAKg}kg` },
        { kind: 'block', cx: 1.1, cy: 0.0, width: 0.5, height: 0.4, label: `B:${params.massBKg}kg` },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `a=${state.accelMps2.toFixed(2)}m/s² | 内力=${state.internalForceN.toFixed(1)}N | μ=${params.frictionMu}`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';

    if (!activeLayers.has('system')) return;

    if (params.mode === 'incline-pulley') {
      const rad = (params.inclineDeg * Math.PI) / 180;
      const baseLeft = -2.0;
      const baseY = -1.15;
      const apexX = 0.75;
      const apexY = baseY + Math.min(2.15, (apexX - baseLeft) * Math.tan(rad));
      const pL = worldToScreen(baseLeft, baseY, viewport);
      const pR = worldToScreen(apexX, baseY, viewport);
      const pTop = worldToScreen(apexX, apexY, viewport);

      ctx.save();
      // 斜面三角形
      ctx.fillStyle = isPaper ? '#e2e8f0' : 'rgba(148,163,184,0.18)';
      ctx.strokeStyle = muted;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.lineTo(pTop.x, pTop.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 滑轮
      const pulley = worldToScreen(apexX + 0.08, apexY + 0.08, viewport);
      ctx.fillStyle = isPaper ? '#ffffff' : '#1e293b';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pulley.x, pulley.y, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // A 在斜面上位置
      const slopeLen = Math.hypot(apexX - baseLeft, apexY - baseY);
      const fracA = clamp(0.45 + state.dispM * 0.22, 0.18, 0.78);
      const ax = baseLeft + (apexX - baseLeft) * fracA;
      const ay = baseY + (apexY - baseY) * fracA + 0.2;
      const pA = worldToScreen(ax, ay, viewport);

      // B 悬挂位置
      const bx = apexX + 0.22;
      const by = clamp(apexY - 0.85 - state.dispM * 0.35, -1.0, apexY - 0.35);
      const pB = worldToScreen(bx, by, viewport);

      // 细绳
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pulley.x, pulley.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();

      // 物块 A 与 B
      for (const [pt, col, txt] of [
        [pA, '#38bdf8', `A ${params.massAKg}kg`],
        [pB, '#fb7185', `B ${params.massBKg}kg`],
      ] as const) {
        ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.fillRect(pt.x - 28, pt.y - 18, 56, 36);
        ctx.strokeRect(pt.x - 28, pt.y - 18, 56, 36);
        ctx.fillStyle = ink;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, pt.x, pt.y);
      }

      if (activeLayers.has('forces')) {
        drawArrow(ctx, pB.x, pB.y - 18, pB.x, pB.y - 58, '#4ade80', 2.8);
        ctx.fillStyle = '#4ade80';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`T=${state.internalForceN.toFixed(1)}N`, pB.x + 12, pB.y - 42);
      }

      const hud = worldToScreen(0, 1.52, viewport);
      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `斜面倾角 ${params.inclineDeg}° (斜长=${slopeLen.toFixed(1)}m) | a=${state.accelMps2.toFixed(2)} m/s² | 绳张力 T=${state.internalForceN.toFixed(1)} N`,
        hud.x,
        hud.y
      );
      ctx.restore();
    } else {
      // 水平双物块推动模型
      const gL = worldToScreen(-2.4, -0.55, viewport);
      const gR = worldToScreen(2.4, -0.55, viewport);
      ctx.save();
      ctx.strokeStyle = muted;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(gL.x, gL.y);
      ctx.lineTo(gR.x, gR.y);
      ctx.stroke();

      const shift = clamp(state.dispM * 0.45, -0.6, 0.9);
      const aTL = worldToScreen(-0.9 + shift, 0.25, viewport);
      const aBR = worldToScreen(-0.1 + shift, -0.55, viewport);
      const bTL = worldToScreen(-0.1 + shift, 0.25, viewport);
      const bBR = worldToScreen(0.9 + shift, -0.55, viewport);

      ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.22)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.fillRect(aTL.x, aTL.y, aBR.x - aTL.x, aBR.y - aTL.y);
      ctx.strokeRect(aTL.x, aTL.y, aBR.x - aTL.x, aBR.y - aTL.y);

      ctx.fillStyle = isPaper ? '#ffe4e6' : 'rgba(251,113,133,0.22)';
      ctx.strokeStyle = '#fb7185';
      ctx.fillRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y);
      ctx.strokeRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y);

      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`A (${params.massAKg}kg)`, (aTL.x + aBR.x) / 2, (aTL.y + aBR.y) / 2);
      ctx.fillText(`B (${params.massBKg}kg)`, (bTL.x + bBR.x) / 2, (bTL.y + bBR.y) / 2);

      if (activeLayers.has('forces')) {
        const midY = (aTL.y + aBR.y) / 2;
        drawArrow(ctx, aTL.x - 65, midY, aTL.x - 4, midY, '#fbbf24', 3.2);
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(`F=${params.externalForceN}N`, aTL.x - 35, midY - 16);

        drawArrow(ctx, bTL.x, midY, bTL.x + 54, midY, '#4ade80', 3.2);
        ctx.fillStyle = '#4ade80';
        ctx.fillText(`N_AB=${state.internalForceN.toFixed(1)}N`, bTL.x + 30, bTL.y - 14);
      }

      const hud = worldToScreen(0, 1.35, viewport);
      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.fillText(
        `动摩擦 μ=${params.frictionMu.toFixed(2)} | a=${state.accelMps2.toFixed(2)} m/s² | 内力 N_AB = [m_B/(m_A+m_B)]F = ${state.internalForceN.toFixed(1)} N`,
        hud.x,
        hud.y
      );
      ctx.restore();
    }
  },
};
