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
  kinematicsGraphsEngine,
  type KinematicsGraphsParams,
  type KinematicsGraphsState,
} from './engine.js';
import { kinematicsGraphsPresets } from './presets.js';

const V0_ORIGIN = { x: -2.0, y: 1.38 };
const V0_SCALE = 0.09;
const ACCEL_ORIGIN = { x: -2.0, y: 0.96 };
const ACCEL_SCALE = 0.13;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawTrackRail(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y: number,
  x2: number,
  thickness: number
): void {
  const half = thickness * 0.5;
  const grad = ctx.createLinearGradient(0, y - half, 0, y + half);
  grad.addColorStop(0, '#39434f');
  grad.addColorStop(0.35, '#dce6f2');
  grad.addColorStop(0.7, '#68788a');
  grad.addColorStop(1, '#303945');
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

export const kinematicsGraphsPlugin: SimulationPluginV2<KinematicsGraphsParams, KinematicsGraphsState> = {
  meta: {
    id: 'tb-b1-kinematics-graphs',
    title: '直线运动图像与打点纸带入门',
    textbookRef: '人教版 必修第一册 第1–2章',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'v0',
      kind: 'number',
      label: '初速度 v₀',
      unit: 'm/s',
      min: -10,
      max: 10,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'accelA',
      kind: 'number',
      label: '加速度 a',
      unit: 'm/s²',
      min: -6,
      max: 6,
      step: 0.2,
      defaultValue: 2.0,
    },
    {
      key: 'tickIntervalS',
      kind: 'number',
      label: '计数点时间间隔 T',
      unit: 's',
      min: 0.05,
      max: 0.2,
      step: 0.05,
      defaultValue: 0.1,
    },
    {
      key: 'brakeStop',
      kind: 'boolean',
      label: '单向减速刹车锁止',
      defaultValue: false,
    },
  ],

  presets: kinematicsGraphsPresets,

  layers: [
    { id: 'track', label: '导轨与滑行小车', defaultVisible: true },
    { id: 'tape', label: '同步打点纸带与计数点', defaultVisible: true },
    { id: 'vt-preview', label: '嵌入式 v-t 阴影面积图', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'x', label: '位移 x', unit: 'm', color: '#38bdf8' },
    { key: 'v', label: '瞬时速度 v', unit: 'm/s', color: '#fbbf24' },
    { key: 'a', label: '加速度 a', unit: 'm/s²', color: '#f472b6' },
    { key: 'totalDistance', label: '总路程 s', unit: 'm', color: '#4ade80' },
    { key: 'lastDeltaX', label: '相邻点距 Δx', unit: 'm', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -3.28, maxX: 2.78, minY: -1.32, maxY: 1.62 }),

  engine: kinematicsGraphsEngine,

  getControlHandles(_state, params): ControlHandle[] {
    return [
      {
        id: 'initial-v0',
        label: `v₀ = ${params.v0.toFixed(1)} m/s`,
        position: { x: V0_ORIGIN.x + params.v0 * V0_SCALE, y: V0_ORIGIN.y },
        origin: V0_ORIGIN,
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextV0 = clamp(Math.round(((worldPos.x - V0_ORIGIN.x) / V0_SCALE) * 2) / 2, -10, 10);
          return { v0: nextV0 };
        },
      },
      {
        id: 'accel-a',
        label: `a = ${params.accelA.toFixed(1)} m/s²`,
        position: { x: ACCEL_ORIGIN.x + params.accelA * ACCEL_SCALE, y: ACCEL_ORIGIN.y },
        origin: ACCEL_ORIGIN,
        handleKind: 'vector',
        color: '#f472b6',
        onDrag(worldPos) {
          const nextA = clamp(Math.round(((worldPos.x - ACCEL_ORIGIN.x) / ACCEL_SCALE) * 5) / 5, -6, 6);
          return { accelA: nextA };
        },
      },
    ];
  },

  getForceVectors(state): ForceVectorItem[] {
    if (Math.abs(state.a) < 1e-4) {
      return [
        {
          id: 'balanced-net',
          label: 'F_合 = 0 N（平衡态）',
          origin: { x: -1.1, y: 0.45 },
          force: { x: 0, y: 0 },
          color: '#4ade80',
          category: 'net',
        },
      ];
    }
    return [
      {
        id: 'net-force',
        label: `a = ${state.a.toFixed(1)} m/s²`,
        origin: { x: -1.1, y: 0.45 },
        force: { x: state.a * 12, y: 0 },
        color: '#f472b6',
        category: 'net',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const signA = state.a >= 0 ? '+' : '';
    const tickT = Math.max(0.02, params.tickIntervalS);
    const deltaXRule = state.a * tickT * tickT;
    return [
      {
        id: 'velocity-time',
        label: '速度与时间关系',
        latex: 'v(t) = v_0 + a t',
        substitutedLatex: `v(${state.t.toFixed(2)}) = ${params.v0.toFixed(1)} ${signA}${state.a.toFixed(1)}\\times ${state.t.toFixed(2)} = ${state.v.toFixed(2)}\\,\\text{m/s}`,
      },
      {
        id: 'displacement-time',
        label: '位移与时间关系（v-t 图面积）',
        latex: 'x(t) = v_0 t + \\frac{1}{2}a t^2',
        substitutedLatex: `x = ${state.x.toFixed(2)}\\,\\text{m},\\quad s_{\\text{路程}} = ${state.totalDistance.toFixed(2)}\\,\\text{m}`,
      },
      {
        id: 'tape-diff',
        label: '打点纸带逐差法定律',
        latex: '\\Delta x = a T^2',
        substitutedLatex: `\\Delta x = ${state.a.toFixed(1)}\\times(${tickT.toFixed(2)})^2 = ${deltaXRule.toFixed(4)}\\,\\text{m}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const cartScreenX = clamp(state.x * 0.12, -1.8, 1.8);
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.8, maxY: 1.8 },
      title: '直线运动打点计时器纸带与 v-t 图像',
      primitives: [
        { kind: 'hatchedGround', x1: -2.5, y1: 0.25, x2: 2.5, y2: 0.25, depth: 0.16 },
        { kind: 'block', cx: cartScreenX, cy: 0.5, width: 0.65, height: 0.34, label: `v=${state.v.toFixed(1)}` },
        { kind: 'rect', x: -2.3, y: -0.75, width: 4.6, height: 0.42 },
        ...state.dots.slice(-10).map((d) => ({
          kind: 'circle' as const,
          cx: clamp(-2.0 + (d.x - state.x) * 0.22 + 2.0, -2.2, 2.2),
          cy: -0.54,
          r: 0.04,
          fill: true,
        })),
        {
          kind: 'text',
          x: 0,
          y: 1.35,
          text: `v0=${params.v0.toFixed(1)} m/s, a=${state.a.toFixed(1)} m/s², x=${state.x.toFixed(2)} m`,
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
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentPink = isPaper ? '#be185d' : '#f472b6';

    // 1. 顶部直操基线标尺（v₀ 与 a 拖拽基线）
    {
      const vBase = worldToScreen(V0_ORIGIN.x, V0_ORIGIN.y, viewport);
      const vMinS = worldToScreen(V0_ORIGIN.x - 10 * V0_SCALE, V0_ORIGIN.y, viewport);
      const vMaxS = worldToScreen(V0_ORIGIN.x + 10 * V0_SCALE, V0_ORIGIN.y, viewport);
      const aBase = worldToScreen(ACCEL_ORIGIN.x, ACCEL_ORIGIN.y, viewport);
      const aMinS = worldToScreen(ACCEL_ORIGIN.x - 6 * ACCEL_SCALE, ACCEL_ORIGIN.y, viewport);
      const aMaxS = worldToScreen(ACCEL_ORIGIN.x + 6 * ACCEL_SCALE, ACCEL_ORIGIN.y, viewport);
      ctx.save();
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(vMinS.x, vBase.y);
      ctx.lineTo(vMaxS.x, vBase.y);
      ctx.moveTo(aMinS.x, aBase.y);
      ctx.lineTo(aMaxS.x, aBase.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('v₀ 手柄', vMinS.x - 8, vBase.y);
      ctx.fillStyle = accentPink;
      ctx.fillText('a 手柄', aMinS.x - 8, aBase.y);
      ctx.restore();
    }

    // 2. 小车导轨（物理坐标滚动刻度 + 小车主体）
    if (activeLayers.has('track')) {
      const trackL = -2.65;
      const trackR = 0.25;
      const trackY = 0.25;
      const pL = worldToScreen(trackL, trackY, viewport);
      const pR = worldToScreen(trackR, trackY, viewport);

      drawTrackRail(ctx, pL.x, pL.y, pR.x, Math.max(6, ppm * 0.06));

      // 滚动刻度线，体现真实位移变化
      ctx.save();
      const meterSpan = 16; // 导轨窗口跨度
      const centerMeter = state.x;
      const minTickM = Math.floor(centerMeter - meterSpan * 0.5);
      const maxTickM = Math.ceil(centerMeter + meterSpan * 0.5);
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let m = minTickM; m <= maxTickM; m += 2) {
        const wx = -1.2 + (m - centerMeter) * 0.16;
        if (wx < trackL + 0.08 || wx > trackR - 0.08) continue;
        const pt = worldToScreen(wx, trackY, viewport);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y + 4);
        ctx.lineTo(pt.x, pt.y + 11);
        ctx.stroke();
        ctx.fillText(`${m}m`, pt.x, pt.y + 13);
      }

      // 小车本体（位于导轨中心，背景刻度反向滚动，永远不飞出视口）
      const cartCenterX = -1.2;
      const cartW = 0.64;
      const cartH = 0.34;
      const cTL = worldToScreen(cartCenterX - cartW / 2, trackY + 0.06 + cartH, viewport);
      const cBR = worldToScreen(cartCenterX + cartW / 2, trackY + 0.06, viewport);
      ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.24)';
      ctx.strokeStyle = state.stopped ? '#ef4444' : accentBlue;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y, 7);
      ctx.fill();
      ctx.stroke();

      // 车轮
      const wheelR = Math.max(4, ppm * 0.045);
      const w1 = worldToScreen(cartCenterX - 0.18, trackY + 0.04, viewport);
      const w2 = worldToScreen(cartCenterX + 0.18, trackY + 0.04, viewport);
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(w1.x, w1.y, wheelR, 0, Math.PI * 2);
      ctx.arc(w2.x, w2.y, wheelR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        state.stopped ? '已刹停 v=0' : `v=${state.v.toFixed(1)} m/s`,
        (cTL.x + cBR.x) / 2,
        (cTL.y + cBR.y) / 2
      );

      // 瞬时速度箭头
      if (Math.abs(state.v) > 0.08) {
        const vStart = worldToScreen(cartCenterX, trackY + 0.52, viewport);
        const vTip = worldToScreen(cartCenterX + clamp(state.v * 0.08, -0.9, 0.9), trackY + 0.52, viewport);
        drawArrow(ctx, vStart.x, vStart.y, vTip.x, vTip.y, accentAmber, 2.6);
      }
      ctx.restore();
    }

    // 3. 同步打点纸带（世界坐标映射）
    if (activeLayers.has('tape')) {
      const tapeL = -2.65;
      const tapeR = 0.25;
      const tapeTop = -0.35;
      const tapeBot = -0.92;
      const pTL = worldToScreen(tapeL, tapeTop, viewport);
      const pBR = worldToScreen(tapeR, tapeBot, viewport);
      const timerPos = worldToScreen(tapeR - 0.18, (tapeTop + tapeBot) / 2, viewport);

      ctx.save();
      ctx.fillStyle = isPaper ? '#fffbeb' : 'rgba(254,243,199,0.12)';
      ctx.strokeStyle = isPaper ? '#d97706' : 'rgba(251,191,36,0.45)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 4);
      ctx.fill();
      ctx.stroke();

      // 打点计时器头
      ctx.fillStyle = isPaper ? '#334155' : '#475569';
      ctx.fillRect(timerPos.x - 10, pTL.y - 6, 20, pBR.y - pTL.y + 12);

      // 纸带点迹：以当前位置 state.x 为打点计时器头 x_head，历史点相对偏移映射
      const dotScale = 0.16; // 世界米 / 物理米
      const headX = tapeR - 0.22;
      const dotY = (tapeTop + tapeBot) / 2;

      ctx.beginPath();
      ctx.rect(pTL.x + 4, pTL.y, pBR.x - pTL.x - 8, pBR.y - pTL.y);
      ctx.clip();

      for (let i = 0; i < state.dots.length; i++) {
        const dot = state.dots[i]!;
        const wx = headX - (state.x - dot.x) * dotScale;
        if (wx < tapeL + 0.04 || wx > tapeR - 0.04) continue;
        const pt = worldToScreen(wx, dotY, viewport);
        ctx.fillStyle = accentBlue;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, Math.max(3, ppm * 0.028), 0, Math.PI * 2);
        ctx.fill();

        if (i % 2 === 0) {
          ctx.fillStyle = muted;
          ctx.font = '10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(`#${dot.index}`, pt.x, pt.y - 7);
        }
      }
      ctx.restore();

      // 纸带下方总结信息条（不与纸带内部重叠）
      const infoPos = worldToScreen(-1.2, tapeBot - 0.18, viewport);
      ctx.save();
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(
        `T=${params.tickIntervalS.toFixed(2)}s | Δx_理论=aT²=${(state.a * params.tickIntervalS * params.tickIntervalS).toFixed(3)}m | 位移 x=${state.x.toFixed(2)}m | 路程 s=${state.totalDistance.toFixed(2)}m`,
        infoPos.x,
        infoPos.y
      );
      ctx.restore();
    }

    // 4. 右侧嵌入式 v-t 阴影面积图（纯 worldToScreen 映射）
    if (activeLayers.has('vt-preview')) {
      const boxL = 0.55;
      const boxR = 2.65;
      const boxT = 1.45;
      const boxB = -0.95;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('v-t 图像（阴影面积 = 位移 x）', pTL.x + 12, pTL.y + 10);

      // 图表内部坐标系映射到世界坐标矩形内
      const gL = boxL + 0.24;
      const gR = boxR - 0.14;
      const gT = boxT - 0.34;
      const gB = boxB + 0.24;
      const gMidY = (gT + gB) / 2;
      const tMax = Math.max(6, Math.ceil(state.t + 1));
      const vMax = 14;

      const ptOrigin = worldToScreen(gL, gMidY, viewport);
      const ptEndT = worldToScreen(gR, gMidY, viewport);
      const ptTopV = worldToScreen(gL, gT, viewport);
      const ptBotV = worldToScreen(gL, gB, viewport);

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ptOrigin.x, ptTopV.y);
      ctx.lineTo(ptOrigin.x, ptBotV.y);
      ctx.moveTo(ptOrigin.x, ptOrigin.y);
      ctx.lineTo(ptEndT.x, ptOrigin.y);
      ctx.stroke();

      ctx.font = '10px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.fillText('v', ptOrigin.x - 5, ptTopV.y + 4);
      ctx.textAlign = 'left';
      ctx.fillText('t', ptEndT.x - 6, ptOrigin.y + 12);

      // 采样 0..state.t 曲线并填充面积
      const samples = 40;
      const mapPt = (tt: number, vv: number) => {
        const wx = gL + (clamp(tt, 0, tMax) / tMax) * (gR - gL);
        const wy = gMidY + (clamp(vv, -vMax, vMax) / vMax) * ((gT - gB) * 0.48);
        return worldToScreen(wx, wy, viewport);
      };

      const vAt = (tt: number): number => {
        if (params.brakeStop && params.v0 * params.accelA < 0 && Math.abs(params.accelA) > 1e-6) {
          const tStop = -params.v0 / params.accelA;
          if (tt >= tStop) return 0;
        }
        return params.v0 + params.accelA * tt;
      };

      // 阴影填充
      ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.22)' : 'rgba(56,189,248,0.24)';
      ctx.beginPath();
      ctx.moveTo(ptOrigin.x, ptOrigin.y);
      for (let i = 0; i <= samples; i++) {
        const tt = (state.t * i) / samples;
        const p = mapPt(tt, vAt(tt));
        ctx.lineTo(p.x, p.y);
      }
      const pEndBase = mapPt(state.t, 0);
      ctx.lineTo(pEndBase.x, ptOrigin.y);
      ctx.closePath();
      ctx.fill();

      // 折线本体
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const tt = (state.t * i) / samples;
        const p = mapPt(tt, vAt(tt));
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      // 当前时刻点
      const curP = mapPt(state.t, state.v);
      ctx.fillStyle = accentPink;
      ctx.beginPath();
      ctx.arc(curP.x, curP.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },
};
