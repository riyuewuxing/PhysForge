import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'transmission-radii',
        label: `r_A=${params.radiusA.toFixed(1)}m / r_B=${params.radiusB.toFixed(1)}m`,
        keys: ['radiusA', 'radiusB', 'omegaA'],
        position: { x: 1.95, y: 1.25 },
        requiredLayer: 'compare-card',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const { cA, cB, rVisA, rVisB } = centersForMode(params);
    const bTip = { x: cB.x + rVisB, y: cB.y };
    const aTip = { x: cA.x - rVisA, y: cA.y };
    const wTip = { x: cA.x, y: -1.18 + params.omegaA * 0.14 };
    return [
      {
        id: 'radius-b-handle',
        label: `拖动 B 轮轮缘调半径 r_B = ${params.radiusB.toFixed(1)} m`,
        position: bTip,
        origin: cB,
        hitSegment: { from: cB, to: bTip },
        showLabelWhenIdle: false,
        handleKind: 'radius',
        color: '#fb7185',
        onDrag(worldPos) {
          const dist = Math.hypot(worldPos.x - cB.x, worldPos.y - cB.y);
          const nextR = clamp(Math.round((dist / VIS_R_SCALE) * 10) / 10, 0.4, 1.8);
          return { radiusB: nextR };
        },
      },
      {
        id: 'radius-a-handle',
        label: `拖动 A 轮轮缘调半径 r_A = ${params.radiusA.toFixed(1)} m`,
        position: aTip,
        origin: cA,
        hitSegment: { from: cA, to: aTip },
        showLabelWhenIdle: false,
        handleKind: 'radius',
        color: '#38bdf8',
        onDrag(worldPos) {
          const dist = Math.hypot(worldPos.x - cA.x, worldPos.y - cA.y);
          const nextR = clamp(Math.round((dist / VIS_R_SCALE) * 10) / 10, 0.4, 1.8);
          return { radiusA: nextR };
        },
      },
      {
        id: 'omega-a-handle',
        label: `上下拖调主动轮转速 ω_A = ${params.omegaA.toFixed(1)} rad/s`,
        position: wTip,
        origin: { x: cA.x, y: -1.18 },
        hitSegment: { from: { x: cA.x, y: -1.18 }, to: { x: cA.x, y: -1.18 + Math.max(0.3, params.omegaA * 0.14) } },
        showLabelWhenIdle: false,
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    const { cA, cB, rVisA, rVisB } = centersForMode(params);
    const pCA = worldToScreen(cA.x, cA.y, viewport);
    const pCB = worldToScreen(cB.x, cB.y, viewport);
    const pxRA = rVisA * ppm;
    const pxRB = rVisB * ppm;

    // 辅助函数：绘制带拉丝金属轮毂、6 根粗辐条、中心黄铜轴承与外齿廓的精密传动轮
    const drawPrecisionWheel = (
      cx: number,
      cy: number,
      radiusPx: number,
      theta: number,
      accent: string,
      isGear: boolean,
      teethCount: number,
      tag: string
    ) => {
      ctx.save();
      // 齿轮梯形外齿（外啮合啮合齿廓）
      if (isGear) {
        const toothH = clamp(radiusPx * 0.14, 5, 11);
        const halfAng = (Math.PI / teethCount) * 0.48;
        ctx.fillStyle = isPaper ? '#cbd5e1' : '#334155';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < teethCount; i++) {
          const a0 = -theta + (i * Math.PI * 2) / teethCount;
          const rIn = radiusPx - 2;
          const rOut = radiusPx + toothH;
          const p0x = cx + rIn * Math.cos(a0 - halfAng);
          const p0y = cy + rIn * Math.sin(a0 - halfAng);
          const p1x = cx + rOut * Math.cos(a0 - halfAng * 0.55);
          const p1y = cy + rOut * Math.sin(a0 - halfAng * 0.55);
          const p2x = cx + rOut * Math.cos(a0 + halfAng * 0.55);
          const p2y = cy + rOut * Math.sin(a0 + halfAng * 0.55);
          const p3x = cx + rIn * Math.cos(a0 + halfAng);
          const p3y = cy + rIn * Math.sin(a0 + halfAng);
          if (i === 0) ctx.moveTo(p0x, p0y);
          else ctx.lineTo(p0x, p0y);
          ctx.lineTo(p1x, p1y);
          ctx.lineTo(p2x, p2y);
          ctx.lineTo(p3x, p3y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 金属拉丝轮盘本体
      const rimGrad = ctx.createRadialGradient(cx - radiusPx * 0.25, cy - radiusPx * 0.25, radiusPx * 0.1, cx, cy, radiusPx);
      if (isPaper) {
        rimGrad.addColorStop(0, '#f8fafc');
        rimGrad.addColorStop(0.68, '#e2e8f0');
        rimGrad.addColorStop(0.88, '#94a3b8');
        rimGrad.addColorStop(1, '#475569');
      } else {
        rimGrad.addColorStop(0, '#334155');
        rimGrad.addColorStop(0.65, '#1e293b');
        rimGrad.addColorStop(0.86, '#475569');
        rimGrad.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = rimGrad;
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 内凹轮腔圆环
      ctx.strokeStyle = isPaper ? 'rgba(71,85,105,0.35)' : 'rgba(148,163,184,0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx * 0.78, 0, Math.PI * 2);
      ctx.stroke();

      // 6 根高质感粗辐条（随 theta 真实转动）
      ctx.strokeStyle = isPaper ? 'rgba(51,65,85,0.52)' : 'rgba(203,213,225,0.42)';
      ctx.lineWidth = clamp(radiusPx * 0.08, 2.5, 5);
      ctx.lineCap = 'round';
      for (let k = 0; k < 6; k++) {
        const a = -theta + (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(cx + radiusPx * 0.2 * Math.cos(a), cy + radiusPx * 0.2 * Math.sin(a));
        ctx.lineTo(cx + radiusPx * 0.76 * Math.cos(a), cy + radiusPx * 0.76 * Math.sin(a));
        ctx.stroke();
      }

      // 中心黄铜轴承套
      const hubR = clamp(radiusPx * 0.2, 6, 13);
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, hubR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx, cy, hubR * 0.38, 0, Math.PI * 2);
      ctx.fill();

      // 轮标识
      ctx.fillStyle = accent;
      ctx.font = labFont(11.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(tag, cx, cy + radiusPx + (isGear ? 14 : 8));
      ctx.restore();
    };

    ctx.save();
    // 1. 左侧机械传动实验机座玻璃底板
    const stageTL = worldToScreen(-2.38, 1.42, viewport);
    const stageBR = worldToScreen(1.08, -1.08, viewport);
    const modeTitle =
      params.mode === 'belt'
        ? '皮带不打滑传动（边缘线速度 v_A ≡ v_B）'
        : params.mode === 'gear'
          ? '外啮合齿轮传动（v_A ≡ v_B · 转向相反）'
          : '同轴双轮传动（角速度 ω_A ≡ ω_B）';
    drawInstrumentPanel(
      ctx,
      stageTL.x,
      stageTL.y,
      stageBR.x - stageTL.x,
      stageBR.y - stageTL.y,
      modeTitle,
      isPaper,
      viewport
    );

    // 2. 双层工业橡胶防滑传动皮带（带移动虚线纹理体现线速度一致）
    if (params.mode === 'belt') {
      const dx = pCB.x - pCA.x;
      const dy = pCB.y - pCA.y;
      const dist = Math.hypot(dx, dy);
      if (dist > Math.abs(pxRA - pxRB) + 2) {
        const baseAng = Math.atan2(dy, dx);
        const alpha = Math.acos(clamp((pxRA - pxRB) / dist, -1, 1));
        for (const sign of [1, -1]) {
          const ang = baseAng + sign * alpha;
          const x1 = pCA.x + (pxRA + 2) * Math.cos(ang);
          const y1 = pCA.y + (pxRA + 2) * Math.sin(ang);
          const x2 = pCB.x + (pxRB + 2) * Math.cos(ang);
          const y2 = pCB.y + (pxRB + 2) * Math.sin(ang);

          ctx.strokeStyle = isPaper ? '#1e293b' : '#475569';
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.strokeStyle = accentAmber;
          ctx.lineWidth = 2;
          ctx.setLineDash([7, 9]);
          ctx.lineDashOffset = -sign * state.thetaA * pxRA;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }

    // 3. 精密传动轮 A & B（同轴模式先画大轮再叠小轮）
    const isGear = params.mode === 'gear';
    const teethA = Math.max(10, Math.round(params.radiusA * 14));
    const teethB = Math.max(10, Math.round(params.radiusB * 14));
    if (params.mode === 'coaxial' && pxRB > pxRA) {
      drawPrecisionWheel(pCB.x, pCB.y, pxRB, state.thetaB, accentRose, false, teethB, `外轮 B (r=${params.radiusB.toFixed(1)}m)`);
      drawPrecisionWheel(pCA.x, pCA.y, pxRA, state.thetaA, accentBlue, false, teethA, '');
    } else {
      drawPrecisionWheel(
        pCA.x,
        pCA.y,
        pxRA,
        state.thetaA,
        accentBlue,
        isGear,
        teethA,
        params.mode === 'coaxial' ? `同轴 A/B (r_A=${params.radiusA.toFixed(1)}m)` : `主动轮 A (r=${params.radiusA.toFixed(1)}m)`
      );
      drawPrecisionWheel(
        pCB.x,
        pCB.y,
        pxRB,
        state.thetaB,
        accentRose,
        isGear,
        teethB,
        params.mode === 'coaxial' ? '' : `从动轮 B (r=${params.radiusB.toFixed(1)}m)`
      );
    }

    // 4. 边缘荧光追踪点 A / B 及其切向线速度、向心加速度矢量
    const ptAW = { x: cA.x + rVisA * Math.cos(state.thetaA), y: cA.y + rVisA * Math.sin(state.thetaA) };
    const ptBW = { x: cB.x + rVisB * Math.cos(state.thetaB), y: cB.y + rVisB * Math.sin(state.thetaB) };
    const pA = worldToScreen(ptAW.x, ptAW.y, viewport);
    const pB = worldToScreen(ptBW.x, ptBW.y, viewport);

    for (const [pt, col, lbl] of [
      [pA, accentBlue, 'A'],
      [pB, accentRose, 'B'],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(9.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, pt.x, pt.y + 0.5);
    }

    if (activeLayers.has('vectors')) {
      const vVis = 0.14;
      const vxA = -Math.sin(state.thetaA) * state.vA * vVis;
      const vyA = Math.cos(state.thetaA) * state.vA * vVis;
      const pVA = worldToScreen(ptAW.x + vxA, ptAW.y + vyA, viewport);
      drawCrispVector(ctx, pA.x, pA.y, pVA.x, pVA.y, accentAmber, `v_A`, isPaper, viewport, -14);

      const dirB = Math.sign(state.omegaB) || 1;
      const vxB = -Math.sin(state.thetaB) * state.vB * dirB * vVis;
      const vyB = Math.cos(state.thetaB) * state.vB * dirB * vVis;
      const pVB = worldToScreen(ptBW.x + vxB, ptBW.y + vyB, viewport);
      drawCrispVector(ctx, pB.x, pB.y, pVB.x, pVB.y, accentAmber, `v_B`, isPaper, viewport, -14);

      const anScale = 0.06;
      const pAnA = worldToScreen(
        ptAW.x - Math.cos(state.thetaA) * clamp(state.anA * anScale, 0.14, rVisA * 0.78),
        ptAW.y - Math.sin(state.thetaA) * clamp(state.anA * anScale, 0.14, rVisA * 0.78),
        viewport
      );
      drawCrispVector(ctx, pA.x, pA.y, pAnA.x, pAnA.y, accentGreen, undefined, isPaper, viewport, 0);
    }

    // 5. 右侧仪器级 A/B 运动量定量比例对照表
    if (activeLayers.has('compare-card')) {
      const cardTL = worldToScreen(1.22, 1.42, viewport);
      const cardBR = worldToScreen(2.85, -1.08, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardBR.x - cardTL.x,
        cardBR.y - cardTL.y,
        'A / B 运动量实时对照',
        isPaper,
        viewport
      );

      const lx = innerL - Math.round(22 * fScale);
      const rx = innerR;
      const rows = [
        { k: '半径 r', v: `${params.radiusA.toFixed(1)} : ${params.radiusB.toFixed(1)} m`, col: accentBlue },
        { k: '线速度 v', v: `${state.vA.toFixed(2)} vs ${state.vB.toFixed(2)}`, col: accentAmber },
        { k: '角速度 ω', v: `${state.omegaA.toFixed(2)} vs ${Math.abs(state.omegaB).toFixed(2)}`, col: accentRose },
        { k: '向心 a_n', v: `${state.anA.toFixed(1)} vs ${state.anB.toFixed(1)}`, col: accentGreen },
        { k: '周期 T', v: `${state.periodA.toFixed(2)} vs ${state.periodB.toFixed(2)} s`, col: muted },
      ];
      const stepY = Math.max(26, (innerB - innerT) / rows.length);
      rows.forEach((row, idx) => {
        const y = innerT + idx * stepY + 4;
        ctx.fillStyle = ink;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(row.k, lx, y);

        ctx.fillStyle = row.col;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.fillText(row.v, rx, y);

        if (idx < rows.length - 1) {
          ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(lx, y + stepY - 6);
          ctx.lineTo(rx, y + stepY - 6);
          ctx.stroke();
        }
      });
    }
    ctx.restore();
  },
};
export default circularTransmissionPlugin;
