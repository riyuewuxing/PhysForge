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
  evalFieldAt,
  evalPathPoint,
  potentialWorkEngine,
  START_A,
  type PotentialWorkParams,
  type PotentialWorkState,
} from './engine.js';
import { potentialWorkPresets } from './presets.js';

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
  width = 2.4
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

export const potentialWorkPlugin: SimulationPluginV2<PotentialWorkParams, PotentialWorkState> = {
  meta: {
    id: 'tb-b3-potential-work',
    title: '电场力做功、电势能与等势面',
    textbookRef: '人教版 必修第三册 第十章 第1–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '电场类型',
      defaultValue: 'uniform-field',
      options: [
        { label: '匀强电场（竖直等势面）', value: 'uniform-field' },
        { label: '正点电荷电场（同心圆等势面）', value: 'point-charge' },
      ],
    },
    {
      key: 'fieldStrength',
      kind: 'number',
      label: '场强标度 E / kQ',
      unit: 'V/m',
      min: 100,
      max: 1000,
      step: 50,
      defaultValue: 500,
    },
    {
      key: 'testChargeMicroC',
      kind: 'number',
      label: '检验电荷 q',
      unit: 'μC',
      min: -5,
      max: 5,
      step: 0.5,
      defaultValue: 4,
    },
    {
      key: 'endX',
      kind: 'number',
      label: '终点 B 横坐标 x_B',
      unit: 'm',
      min: -1.8,
      max: 1.8,
      step: 0.1,
      defaultValue: 1.4,
    },
    {
      key: 'endY',
      kind: 'number',
      label: '终点 B 纵坐标 y_B',
      unit: 'm',
      min: -1.2,
      max: 1.2,
      step: 0.1,
      defaultValue: 0.4,
    },
    {
      key: 'pathDetourM',
      kind: 'number',
      label: '路径弯折偏离量',
      unit: 'm',
      min: -1.2,
      max: 1.2,
      step: 0.1,
      defaultValue: 1.0,
    },
  ],

  presets: potentialWorkPresets,

  layers: [
    { id: 'field-lines', label: '电场线方向', defaultVisible: true },
    { id: 'equipotential', label: '等势面标尺', defaultVisible: true },
    { id: 'energy-bars', label: '电势能与做功对照', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'phiCurrent', label: '当前电势 φ', unit: 'V', color: '#a78bfa' },
    { key: 'epCurrentMj', label: '电势能 E_p', unit: 'mJ', color: '#fb923c' },
    { key: 'deltaEkMj', label: '电场力已做功 W', unit: 'mJ', color: '#38bdf8' },
    { key: 'uAB', label: '电势差 U_AB', unit: 'V', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.65, maxX: 2.35, minY: -1.92, maxY: 1.62 }),

  engine: potentialWorkEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const mid = evalPathPoint(0.5, params);
    return [
      {
        id: 'drag-end-b',
        label: `终点 B (${params.endX.toFixed(1)}, ${params.endY.toFixed(1)})`,
        position: { x: params.endX, y: params.endY },
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          return {
            endX: clamp(Math.round(worldPos.x * 10) / 10, -1.8, 1.8),
            endY: clamp(Math.round(worldPos.y * 10) / 10, -1.2, 1.2),
          };
        },
      },
      {
        id: 'drag-path-bend',
        label: `拉弯路径 (偏离 ${params.pathDetourM.toFixed(1)}m)`,
        position: mid,
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const mx = (START_A.x + params.endX) * 0.5;
          const my = (START_A.y + params.endY) * 0.5;
          const dx = params.endX - START_A.x;
          const dy = params.endY - START_A.y;
          const len = Math.max(0.01, Math.hypot(dx, dy));
          const nx = -dy / len;
          const ny = dx / len;
          const proj = (worldPos.x - mx) * nx + (worldPos.y - my) * ny;
          return { pathDetourM: clamp(Math.round(proj * 2 * 10) / 10, -1.2, 1.2) };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const { ex, ey } = evalFieldAt(state.x, state.y, params);
    const fx = params.testChargeMicroC * 1e-3 * ex; // mN
    const fy = params.testChargeMicroC * 1e-3 * ey;
    return [
      {
        id: 'electric-force',
        label: `F_电 = qE`,
        origin: { x: state.x, y: state.y },
        force: { x: fx, y: fy },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'work-potential',
        label: '电场力做功与电势差关系',
        latex: 'W_{AB} = qU_{AB} = q(\\varphi_A - \\varphi_B) = E_{pA} - E_{pB}',
        substitutedLatex: `W_{AB} = ${params.testChargeMicroC.toFixed(1)}\\,\\mu\\text{C} \\times (${state.uAB.toFixed(0)}\\,\\text{V}) = ${state.workExactMj.toFixed(2)}\\,\\text{mJ}`,
      },
      {
        id: 'path-independence',
        label: '路径积分对比（验证与路径无关）',
        latex: 'W_{\\text{曲线}} = \\int_A^B q\\vec{E}\\cdot d\\vec{l} \\equiv W_{\\text{直线}}',
        substitutedLatex: `L_{\\text{径}}=${state.pathLengthM.toFixed(2)}\\,\\text{m},\\quad W_{\\text{曲线}}=${state.workPathMj.toFixed(2)}\\,\\text{mJ}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '电场力做功与等势面示意图',
      primitives: [
        { kind: 'line', x1: START_A.x, y1: START_A.y, x2: params.endX, y2: params.endY, dashed: true },
        { kind: 'circle', cx: START_A.x, cy: START_A.y, r: 0.08, fill: true },
        { kind: 'circle', cx: params.endX, cy: params.endY, r: 0.08, fill: true },
        { kind: 'circle', cx: state.x, cy: state.y, r: 0.1, fill: true },
        {
          kind: 'text',
          x: 0,
          y: 1.45,
          text: `U_AB=${state.uAB.toFixed(0)}V | W_AB=${state.workExactMj.toFixed(2)}mJ | L=${state.pathLengthM.toFixed(2)}m`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';

    // 1. 等势面与电场线
    if (params.mode === 'uniform-field') {
      if (activeLayers.has('equipotential')) {
        ctx.save();
        ctx.strokeStyle = isPaper ? 'rgba(124,58,237,0.35)' : 'rgba(167,139,250,0.35)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillStyle = isPaper ? '#6d28d9' : '#c4b5fd';
        ctx.textAlign = 'center';
        for (let wx = -2.0; wx <= 2.01; wx += 0.8) {
          const top = worldToScreen(wx, 1.45, viewport);
          const bot = worldToScreen(wx, -1.35, viewport);
          ctx.beginPath();
          ctx.moveTo(top.x, top.y);
          ctx.lineTo(bot.x, bot.y);
          ctx.stroke();
          const phi = -params.fieldStrength * wx;
          ctx.fillText(`${phi.toFixed(0)}V`, top.x, top.y - 8);
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
      if (activeLayers.has('field-lines')) {
        for (const wy of [-1.0, -0.35, 0.35, 1.0]) {
          const pL = worldToScreen(-2.3, wy, viewport);
          const pR = worldToScreen(2.1, wy, viewport);
          drawArrow(ctx, pL.x, pL.y, pR.x, pR.y, isPaper ? 'rgba(2,132,199,0.32)' : 'rgba(56,189,248,0.28)', 1.8);
        }
      }
    } else {
      const src = worldToScreen(-2.4, 0, viewport);
      if (activeLayers.has('equipotential')) {
        ctx.save();
        ctx.strokeStyle = isPaper ? 'rgba(124,58,237,0.38)' : 'rgba(167,139,250,0.38)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        for (const r of [0.8, 1.4, 2.1, 3.0, 4.1]) {
          const edge = worldToScreen(-2.4 + r, 0, viewport);
          const rPx = Math.abs(edge.x - src.x);
          ctx.beginPath();
          ctx.arc(src.x, src.y, rPx, -0.95, 0.95);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }
      ctx.save();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(src.x, src.y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('+Q', src.x, src.y);
      ctx.restore();
    }

    // 2. 直线对照虚线 + 实际弯曲路径
    const pA = worldToScreen(START_A.x, START_A.y, viewport);
    const pB = worldToScreen(params.endX, params.endY, viewport);
    ctx.save();
    ctx.strokeStyle = muted;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const pt = evalPathPoint(i / 60, params);
      const sp = worldToScreen(pt.x, pt.y, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.stroke();

    // A、B 端点标记
    for (const [sp, tag, phi] of [
      [pA, 'A', state.phiA],
      [pB, 'B', state.phiB],
    ] as const) {
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${tag} (${phi.toFixed(0)}V)`, sp.x, sp.y + 18);
    }
    ctx.restore();

    // 3. 移动中的检验电荷与实时电场力矢量
    const pQ = worldToScreen(state.x, state.y, viewport);
    const qCol = params.testChargeMicroC >= 0 ? '#fb7185' : '#38bdf8';
    ctx.save();
    ctx.fillStyle = qCol;
    ctx.beginPath();
    ctx.arc(pQ.x, pQ.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(params.testChargeMicroC >= 0 ? '+q' : '-q', pQ.x, pQ.y);
    ctx.restore();

    const { ex, ey } = evalFieldAt(state.x, state.y, params);
    const fScale = 0.032 * params.testChargeMicroC;
    const fEnd = worldToScreen(state.x + clamp(ex * fScale * 0.015, -0.9, 0.9), state.y + clamp(ey * fScale * 0.015, -0.9, 0.9), viewport);
    drawArrow(ctx, pQ.x, pQ.y, fEnd.x, fEnd.y, '#ef4444', 2.8);

    // 4. 底部结论与实时能量对账卡（世界坐标）
    if (activeLayers.has('energy-bars')) {
      const cTL = worldToScreen(-2.3, -1.42, viewport);
      const cBR = worldToScreen(2.2, -1.85, viewport);
      ctx.save();
      ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.75)';
      ctx.strokeStyle = isPaper ? '#cbd5e1' : 'rgba(148,163,184,0.3)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = '600 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `弧长 L=${state.pathLengthM.toFixed(2)}m | 曲线积分 W=${state.workPathMj.toFixed(2)}mJ | 解析 qU_AB=${state.workExactMj.toFixed(2)}mJ`,
        (cTL.x + cBR.x) / 2,
        (cTL.y + cBR.y) / 2
      );
      ctx.restore();
    }
  },
};
