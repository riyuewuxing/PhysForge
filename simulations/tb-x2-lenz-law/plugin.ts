import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import { lenzLawEngine, type LenzLawParams, type LenzLawState } from './engine.js';
import { lenzLawPresets } from './presets.js';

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
  const head = Math.min(11, Math.max(6, len * 0.28));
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

export const lenzLawPlugin: SimulationPluginV2<LenzLawParams, LenzLawState> = {
  meta: {
    id: 'tb-x2-lenz-law',
    title: '楞次定律与“增反减同 / 来拒去留”',
    textbookRef: '人教版 选择性必修二 第二章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'polarity',
      kind: 'select',
      label: '磁铁下端磁极',
      defaultValue: 'N-down',
      options: [
        { label: 'N 极朝下插入/拔出', value: 'N-down' },
        { label: 'S 极朝下插入/拔出', value: 'S-down' },
      ],
    },
    {
      key: 'motionSpeedMps',
      kind: 'number',
      label: '插拔速度（正=靠近，负=远离）',
      unit: 'm/s',
      min: -2.5,
      max: 2.5,
      step: 0.2,
      defaultValue: 1.4,
    },
    {
      key: 'coilTurns',
      kind: 'number',
      label: '螺线管匝数 N',
      unit: '匝',
      min: 20,
      max: 250,
      step: 10,
      defaultValue: 120,
    },
    {
      key: 'coilROhm',
      kind: 'number',
      label: '回路电阻 R',
      unit: 'Ω',
      min: 1,
      max: 20,
      step: 1,
      defaultValue: 4,
    },
    {
      key: 'magnetStrength',
      kind: 'number',
      label: '磁铁磁性标度',
      unit: '',
      min: 0.5,
      max: 3.0,
      step: 0.1,
      defaultValue: 1.5,
    },
    {
      key: 'autoOscillate',
      kind: 'boolean',
      label: '自动上下往复插拔',
      defaultValue: false,
    },
  ],

  presets: lenzLawPresets,

  layers: [
    { id: 'fields', label: '原磁场 B_原 与感应磁场 B_感', defaultVisible: true },
    { id: 'galvo', label: '右侧灵敏电流计指针', defaultVisible: true },
    { id: 'summary', label: '增反减同 / 来拒去留判定板', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'fluxMwb', label: '磁通量 Φ', unit: 'mWb', color: '#38bdf8' },
    { key: 'emfV', label: '感应电动势 E', unit: 'V', color: '#fbbf24' },
    { key: 'inducedCurrentA', label: '感应电流 I_感', unit: 'A', color: '#4ade80' },
    { key: 'opposingForceN', label: '来拒去留阻力 F_阻', unit: 'N', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.5, maxX: 2.5, minY: -1.55, maxY: 1.82 }),

  engine: lenzLawEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const y = clamp(-params.motionSpeedMps * 0.42, -1.05, 1.05);
    return [
      {
        id: 'drag-motion-speed',
        label: `插拔速度 ${params.motionSpeedMps >= 0 ? '靠近' : '远离'} ${Math.abs(params.motionSpeedMps).toFixed(1)} m/s`,
        position: { x: -1.95, y },
        origin: { x: -1.95, y: 0 },
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextV = clamp(Math.round((-worldPos.y / 0.42) * 5) / 5, -2.5, 2.5);
          return { autoOscillate: false, motionSpeedMps: nextV };
        },
      },
    ];
  },

  getForceVectors(state): ForceVectorItem[] {
    return [
      {
        id: 'lenz-oppose',
        label: `F_阻 = ${state.opposingForceN.toFixed(2)} N`,
        origin: { x: -0.55, y: state.magnetDistM - 0.15 },
        force: { x: 0, y: state.opposingForceN * 40 },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'lenz-faraday',
        label: '法拉第定律与楞次负号（阻碍变化）',
        latex: 'E = -N\\frac{\\Delta\\Phi}{\\Delta t},\\quad I_{\\text{感}} = \\frac{E}{R}',
        substitutedLatex: `E = ${state.emfV.toFixed(2)}\\,\\text{V},\\quad I_{\\text{感}} = ${state.inducedCurrentA.toFixed(2)}\\,\\text{A}\\ (N=${params.coilTurns})`,
      },
      {
        id: 'lenz-rule',
        label: '增反减同 / 来拒去留判定',
        latex: '\\vec{F}_{\\text{阻}}\\cdot\\vec{v} \\le 0',
        substitutedLatex: `\\Phi=${state.fluxMwb.toFixed(2)}\\,\\text{mWb},\\quad \\frac{d\\Phi}{dt}=${state.fluxRateMwbS.toFixed(2)}\\,\\text{mWb/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '楞次定律实验示意图',
      primitives: [
        { kind: 'rect', x: -0.85, y: state.magnetDistM - 0.1, width: 0.6, height: 1.0 },
        { kind: 'rect', x: -1.1, y: -1.25, width: 1.1, height: 1.1 },
        { kind: 'circle', cx: 1.4, cy: -0.25, r: 0.72 },
        {
          kind: 'text',
          x: 0,
          y: 1.55,
          text: `${params.polarity} | E=${state.emfV.toFixed(2)}V | I=${state.inducedCurrentA.toFixed(2)}A`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    const coilCx = -0.55;
    const magBottomY = -0.15 + state.magnetDistM;
    const magTopY = magBottomY + 0.92;
    const magMidY = (magBottomY + magTopY) / 2;

    // 1. 条形磁铁（红 N / 蓝 S）
    const mTL = worldToScreen(coilCx - 0.24, magTopY, viewport);
    const mMidL = worldToScreen(coilCx - 0.24, magMidY, viewport);
    const mBR = worldToScreen(coilCx + 0.24, magBottomY, viewport);
    const topIsN = params.polarity === 'S-down';

    ctx.save();
    ctx.fillStyle = topIsN ? '#ef4444' : '#38bdf8';
    ctx.fillRect(mTL.x, mTL.y, mBR.x - mTL.x, mMidL.y - mTL.y);
    ctx.fillStyle = topIsN ? '#38bdf8' : '#ef4444';
    ctx.fillRect(mTL.x, mMidL.y, mBR.x - mTL.x, mBR.y - mMidL.y);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(mTL.x, mTL.y, mBR.x - mTL.x, mBR.y - mTL.y);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topIsN ? 'N' : 'S', (mTL.x + mBR.x) / 2, (mTL.y + mMidL.y) / 2);
    ctx.fillText(topIsN ? 'S' : 'N', (mTL.x + mBR.x) / 2, (mMidL.y + mBR.y) / 2);

    // 速度与阻力箭头
    const mCenter = worldToScreen(coilCx + 0.45, magMidY, viewport);
    if (Math.abs(state.dzDt) > 0.05) {
      const vDir = state.dzDt < 0 ? 1 : -1; // dzDt<0 向下靠近 -> 屏幕 y 增大
      drawArrow(ctx, mCenter.x, mCenter.y - vDir * 18, mCenter.x, mCenter.y + vDir * 24, '#fbbf24', 2.6);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(state.dzDt < 0 ? 'v (靠近)' : 'v (远离)', mCenter.x + 8, mCenter.y);
    }
    if (Math.abs(state.opposingForceN) > 0.001) {
      const fDir = state.opposingForceN > 0 ? -1 : 1; // +z 向上 -> 屏幕 y 减小
      drawArrow(ctx, mCenter.x + 70, mCenter.y - fDir * 14, mCenter.x + 70, mCenter.y + fDir * 24, '#fb7185', 2.8);
      ctx.fillStyle = '#fb7185';
      ctx.fillText(state.dzDt < 0 ? '来拒(排斥)' : '去留(吸引)', mCenter.x + 78, mCenter.y);
    }
    ctx.restore();

    // 2. 下方螺线管线圈
    const cTL = worldToScreen(coilCx - 0.52, -0.25, viewport);
    const cBR = worldToScreen(coilCx + 0.52, -1.3, viewport);
    ctx.save();
    ctx.fillStyle = panelFill;
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y, 10);
    ctx.fill();
    ctx.stroke();

    // 线圈匝纹
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    for (let i = 1; i <= 6; i++) {
      const yy = cTL.y + ((cBR.y - cTL.y) * i) / 7;
      ctx.beginPath();
      ctx.moveTo(cTL.x + 4, yy);
      ctx.lineTo(cBR.x - 4, yy);
      ctx.stroke();
    }

    if (activeLayers.has('fields')) {
      const bOrigDown = params.polarity === 'N-down';
      const bIndDown = state.lenzRelation === 0 ? null : state.lenzRelation === -1 ? !bOrigDown : bOrigDown;
      const fx1 = worldToScreen(coilCx - 0.16, -0.78, viewport);
      const fx2 = worldToScreen(coilCx + 0.16, -0.78, viewport);
      drawArrow(ctx, fx1.x, fx1.y + (bOrigDown ? -24 : 24), fx1.x, fx1.y + (bOrigDown ? 24 : -24), '#38bdf8', 3);
      if (bIndDown !== null) {
        drawArrow(ctx, fx2.x, fx2.y + (bIndDown ? -24 : 24), fx2.x, fx2.y + (bIndDown ? 24 : -24), '#4ade80', 3);
      }
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('B_原', fx1.x, cBR.y + 16);
      ctx.fillStyle = '#4ade80';
      ctx.fillText('B_感', fx2.x, cBR.y + 16);
    }
    ctx.restore();

    // 3. 右侧灵敏电流计
    if (activeLayers.has('galvo')) {
      const gC = worldToScreen(1.45, -0.35, viewport);
      const r = 68;
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gC.x, gC.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const def = clamp(state.inducedCurrentA * 0.45, -1.0, 1.0);
      const ang = -Math.PI / 2 + def * 1.05;
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(gC.x, gC.y + 12);
      ctx.lineTo(gC.x + Math.cos(ang) * (r - 12), gC.y + 12 + Math.sin(ang) * (r - 12));
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('灵敏电流计 G', gC.x, gC.y - r - 12);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`I = ${state.inducedCurrentA >= 0 ? '+' : ''}${state.inducedCurrentA.toFixed(2)} A`, gC.x, gC.y + r + 18);
      ctx.restore();
    }

    // 4. 顶部结论卡片
    if (activeLayers.has('summary')) {
      const sTL = worldToScreen(-2.35, 1.72, viewport);
      const sBR = worldToScreen(2.35, 1.32, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = state.lenzRelation === -1 ? '#fb7185' : state.lenzRelation === 1 ? '#38bdf8' : borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(sTL.x, sTL.y, sBR.x - sTL.x, sBR.y - sTL.y, 8);
      ctx.fill();
      ctx.stroke();

      const verdict =
        state.lenzRelation === -1
          ? '磁通量增大 → 增反（B_感 反向于 B_原）· 来拒（排斥靠近）'
          : state.lenzRelation === 1
            ? '磁通量减小 → 减同（B_感 同向于 B_原）· 去留（吸引挽留）'
            : '相对静止（dΦ/dt = 0）→ 无感应电流';
      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(verdict, (sTL.x + sBR.x) / 2, (sTL.y + sBR.y) / 2);
      ctx.restore();
    }
  },
};
