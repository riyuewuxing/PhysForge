import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  circularTransmissionEngine,
  type CircularTransmissionParams,
  type CircularTransmissionState,
} from './engine.js';
import { circularTransmissionPresets } from './presets.js';

const VIS_R_SCALE = 0.62;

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
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(6, len * 0.25));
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

function centersForMode(params: CircularTransmissionParams): {
  cA: { x: number; y: number };
  cB: { x: number; y: number };
  rVisA: number;
  rVisB: number;
} {
  const rVisA = params.radiusA * VIS_R_SCALE;
  const rVisB = params.radiusB * VIS_R_SCALE;
  if (params.mode === 'coaxial') {
    return { cA: { x: -0.65, y: 0.1 }, cB: { x: -0.65, y: 0.1 }, rVisA, rVisB };
  }
  if (params.mode === 'gear') {
    const cxA = -1.15;
    return { cA: { x: cxA, y: 0.1 }, cB: { x: cxA + rVisA + rVisB, y: 0.1 }, rVisA, rVisB };
  }
  return { cA: { x: -1.35, y: 0.1 }, cB: { x: 0.45, y: 0.1 }, rVisA, rVisB };
}

export const circularTransmissionPlugin: SimulationPluginV2<CircularTransmissionParams, CircularTransmissionState> = {
  meta: {
    id: 'tb-b2-circular-transmission',
    title: '圆周运动描述与三大传动装置',
    textbookRef: '人教版 必修第二册 第六章 第1节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '机械传动装置',
      defaultValue: 'belt',
      options: [
        { label: '皮带 / 链条传动（v_A = v_B）', value: 'belt' },
        { label: '齿轮啮合传动（v_A = v_B · 反向）', value: 'gear' },
        { label: '同轴双轮转动（ω_A = ω_B）', value: 'coaxial' },
      ],
    },
    {
      key: 'radiusA',
      kind: 'number',
      label: 'A 轮半径 r_A',
      unit: 'm',
      min: 0.4,
      max: 1.8,
      step: 0.1,
      defaultValue: 1.2,
    },
    {
      key: 'radiusB',
      kind: 'number',
      label: 'B 轮半径 r_B',
      unit: 'm',
      min: 0.4,
      max: 1.8,
      step: 0.1,
      defaultValue: 0.6,
    },
    {
      key: 'omegaA',
      kind: 'number',
      label: '主动轮 A 角速度 ω_A',
      unit: 'rad/s',
      min: 0.5,
      max: 6.0,
      step: 0.5,
      defaultValue: 2.0,
    },
  ],

  presets: circularTransmissionPresets,

  layers: [
    { id: 'vectors', label: '边缘线速度 v 与向心加速度 a_n 矢量', defaultVisible: true },
    { id: 'compare-card', label: '物理量比例对比面板', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'vA', label: 'A 边缘线速度 v_A', unit: 'm/s', color: '#38bdf8' },
    { key: 'vB', label: 'B 边缘线速度 v_B', unit: 'm/s', color: '#fb7185' },
    { key: 'omegaA', label: 'A 角速度 ω_A', unit: 'rad/s', color: '#fbbf24' },
    { key: 'omegaB', label: 'B 角速度 |ω_B|', unit: 'rad/s', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.4, maxX: 2.87, minY: -1.13, maxY: 1.5 }),

  engine: circularTransmissionEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const { cA, cB, rVisB } = centersForMode(params);
    return [
      {
        id: 'radius-b-handle',
        label: `r_B = ${params.radiusB.toFixed(1)} m`,
        position: { x: cB.x + rVisB, y: cB.y },
        origin: cB,
        handleKind: 'radius',
        color: '#fb7185',
        onDrag(worldPos) {
          const dist = Math.hypot(worldPos.x - cB.x, worldPos.y - cB.y);
          const nextR = clamp(Math.round((dist / VIS_R_SCALE) * 10) / 10, 0.4, 1.8);
          return { radiusB: nextR };
        },
      },
      {
        id: 'omega-a-handle',
        label: `ω_A = ${params.omegaA.toFixed(1)} rad/s`,
        position: { x: cA.x, y: -1.18 + params.omegaA * 0.14 },
        origin: { x: cA.x, y: -1.18 },
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextW = clamp(Math.round(((worldPos.y - -1.18) / 0.14) * 2) / 2, 0.5, 6.0);
          return { omegaA: nextW };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const ratioR = params.radiusA / Math.max(0.2, params.radiusB);
    return [
      {
        id: 'linear-angular',
        label: '线速度、角速度与向心加速度关系',
        latex: 'v = \\omega r,\\quad a_n = \\omega^2 r = \\frac{v^2}{r}',
        substitutedLatex: `v_A = ${state.vA.toFixed(2)}\\,\\text{m/s},\\quad v_B = ${state.vB.toFixed(2)}\\,\\text{m/s}`,
      },
      {
        id: 'transmission-rule',
        label: params.mode === 'coaxial' ? '同轴传动规律（等 ω）' : '皮带/齿轮传动规律（等 v）',
        latex:
          params.mode === 'coaxial'
            ? '\\omega_A = \\omega_B \\Rightarrow \\frac{v_A}{v_B} = \\frac{r_A}{r_B}'
            : 'v_A = v_B \\Rightarrow \\frac{\\omega_A}{\\omega_B} = \\frac{r_B}{r_A}',
        substitutedLatex:
          params.mode === 'coaxial'
            ? `\\omega = ${state.omegaA.toFixed(1)}\\,\\text{rad/s},\\quad \\frac{a_{nA}}{a_{nB}} = ${ratioR.toFixed(2)}`
            : `|\\omega_B| = ${Math.abs(state.omegaB).toFixed(2)}\\,\\text{rad/s},\\quad \\frac{a_{nA}}{a_{nB}} = ${(1 / ratioR).toFixed(2)}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const { cA, cB, rVisA, rVisB } = centersForMode(params);
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.8, minY: -1.6, maxY: 1.6 },
      title: '圆周运动三大机械传动对比图',
      primitives: [
        { kind: 'circle', cx: cA.x, cy: cA.y, r: rVisA },
        { kind: 'circle', cx: cB.x, cy: cB.y, r: rVisB },
        {
          kind: 'text',
          x: 0.4,
          y: 1.32,
          text: `${params.mode} | vA=${state.vA.toFixed(2)} | vB=${state.vB.toFixed(2)} | ωB=${Math.abs(state.omegaB).toFixed(2)}`,
          align: 'middle',
        },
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
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    const { cA, cB, rVisA, rVisB } = centersForMode(params);
    const pCA = worldToScreen(cA.x, cA.y, viewport);
    const pCB = worldToScreen(cB.x, cB.y, viewport);
    const pxRA = rVisA * ppm;
    const pxRB = rVisB * ppm;

    ctx.save();
    // 皮带切线绘制
    if (params.mode === 'belt') {
      const dx = pCB.x - pCA.x;
      const dy = pCB.y - pCA.y;
      const dist = Math.hypot(dx, dy);
      if (dist > Math.abs(pxRA - pxRB) + 2) {
        const baseAng = Math.atan2(dy, dx);
        const alpha = Math.acos(clamp((pxRA - pxRB) / dist, -1, 1));
        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 3;
        for (const sign of [1, -1]) {
          const ang = baseAng + sign * alpha;
          ctx.beginPath();
          ctx.moveTo(pCA.x + pxRA * Math.cos(ang), pCA.y + pxRA * Math.sin(ang));
          ctx.lineTo(pCB.x + pxRB * Math.cos(ang), pCB.y + pxRB * Math.sin(ang));
          ctx.stroke();
        }
      }
    }

    // 绘制轮 A 与辐条
    ctx.fillStyle = isPaper ? 'rgba(224,242,254,0.45)' : 'rgba(56,189,248,0.12)';
    ctx.strokeStyle = accentBlue;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pCA.x, pCA.y, pxRA, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (let k = 0; k < 4; k++) {
      const a = state.thetaA + (k * Math.PI) / 2;
      ctx.strokeStyle = isPaper ? 'rgba(3,105,161,0.35)' : 'rgba(56,189,248,0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pCA.x, pCA.y);
      ctx.lineTo(pCA.x + pxRA * Math.cos(-a), pCA.y + pxRA * Math.sin(-a));
      ctx.stroke();
    }

    // 绘制轮 B 与辐条
    ctx.fillStyle = isPaper ? 'rgba(252,231,243,0.45)' : 'rgba(251,113,133,0.12)';
    ctx.strokeStyle = accentRose;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(pCB.x, pCB.y, pxRB, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (let k = 0; k < 4; k++) {
      const a = state.thetaB + (k * Math.PI) / 2;
      ctx.strokeStyle = isPaper ? 'rgba(190,18,60,0.35)' : 'rgba(251,113,133,0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pCB.x, pCB.y);
      ctx.lineTo(pCB.x + pxRB * Math.cos(-a), pCB.y + pxRB * Math.sin(-a));
      ctx.stroke();
    }

    // 齿轮齿纹提示
    if (params.mode === 'gear') {
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2;
      const teethA = Math.max(8, Math.round(params.radiusA * 12));
      for (let i = 0; i < teethA; i++) {
        const a = -state.thetaA + (i * Math.PI * 2) / teethA;
        ctx.beginPath();
        ctx.moveTo(pCA.x + (pxRA - 4) * Math.cos(a), pCA.y + (pxRA - 4) * Math.sin(a));
        ctx.lineTo(pCA.x + (pxRA + 5) * Math.cos(a), pCA.y + (pxRA + 5) * Math.sin(a));
        ctx.stroke();
      }
      const teethB = Math.max(8, Math.round(params.radiusB * 12));
      for (let i = 0; i < teethB; i++) {
        const a = -state.thetaB + (i * Math.PI * 2) / teethB;
        ctx.beginPath();
        ctx.moveTo(pCB.x + (pxRB - 4) * Math.cos(a), pCB.y + (pxRB - 4) * Math.sin(a));
        ctx.lineTo(pCB.x + (pxRB + 5) * Math.cos(a), pCB.y + (pxRB + 5) * Math.sin(a));
        ctx.stroke();
      }
    }

    // 边缘亮点 A 与 B 及其线速度/向心加速度矢量
    const ptAW = { x: cA.x + rVisA * Math.cos(state.thetaA), y: cA.y + rVisA * Math.sin(state.thetaA) };
    const ptBW = { x: cB.x + rVisB * Math.cos(state.thetaB), y: cB.y + rVisB * Math.sin(state.thetaB) };
    const pA = worldToScreen(ptAW.x, ptAW.y, viewport);
    const pB = worldToScreen(ptBW.x, ptBW.y, viewport);

    ctx.fillStyle = accentBlue;
    ctx.beginPath();
    ctx.arc(pA.x, pA.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentRose;
    ctx.beginPath();
    ctx.arc(pB.x, pB.y, 6, 0, Math.PI * 2);
    ctx.fill();

    if (activeLayers.has('vectors')) {
      const vVis = 0.14;
      const vxA = -Math.sin(state.thetaA) * state.vA * vVis;
      const vyA = Math.cos(state.thetaA) * state.vA * vVis;
      const pVA = worldToScreen(ptAW.x + vxA, ptAW.y + vyA, viewport);
      drawArrow(ctx, pA.x, pA.y, pVA.x, pVA.y, accentAmber, 2.6);

      const dirB = Math.sign(state.omegaB) || 1;
      const vxB = -Math.sin(state.thetaB) * state.vB * dirB * vVis;
      const vyB = Math.cos(state.thetaB) * state.vB * dirB * vVis;
      const pVB = worldToScreen(ptBW.x + vxB, ptBW.y + vyB, viewport);
      drawArrow(ctx, pB.x, pB.y, pVB.x, pVB.y, accentAmber, 2.6);

      // 向心加速度指向圆心
      const anScale = 0.06;
      const pAnA = worldToScreen(
        ptAW.x - Math.cos(state.thetaA) * clamp(state.anA * anScale, 0.12, rVisA * 0.8),
        ptAW.y - Math.sin(state.thetaA) * clamp(state.anA * anScale, 0.12, rVisA * 0.8),
        viewport
      );
      drawArrow(ctx, pA.x, pA.y, pAnA.x, pAnA.y, accentGreen, 2.2);
    }

    // 右侧比例对比面板
    if (activeLayers.has('compare-card')) {
      const cardTL = worldToScreen(1.25, 1.38, viewport);
      const cardBR = worldToScreen(2.75, -0.82, viewport);
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const lx = cardTL.x + 12;
      let ly = cardTL.y + 16;
      const lh = Math.max(22, (cardBR.y - cardTL.y - 32) / 6);
      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('A / B 运动量对比', lx, ly);
      ly += lh * 1.1;

      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = accentBlue;
      ctx.fillText(`r_A=${params.radiusA.toFixed(1)} | r_B=${params.radiusB.toFixed(1)}`, lx, ly);
      ly += lh;
      ctx.fillStyle = accentAmber;
      ctx.fillText(`v_A=${state.vA.toFixed(2)} | v_B=${state.vB.toFixed(2)}`, lx, ly);
      ly += lh;
      ctx.fillStyle = accentRose;
      ctx.fillText(`ω_A=${state.omegaA.toFixed(2)} | ω_B=${state.omegaB.toFixed(2)}`, lx, ly);
      ly += lh;
      ctx.fillStyle = accentGreen;
      ctx.fillText(`a_nA=${state.anA.toFixed(1)} | a_nB=${state.anB.toFixed(1)}`, lx, ly);
      ly += lh;
      ctx.fillStyle = muted;
      ctx.fillText(`T_A=${state.periodA.toFixed(2)}s | T_B=${state.periodB.toFixed(2)}s`, lx, ly);
    }
    ctx.restore();
  },
};
