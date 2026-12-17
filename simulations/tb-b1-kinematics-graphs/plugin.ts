import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawInstrumentPanel,
  drawLabCart,
  drawLabTrack,
  drawTickerTimer,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'kinematics-timer',
        label: `打点 T=${params.tickIntervalS.toFixed(2)}s / ${params.brakeStop ? '刹车锁止' : '可折返'}`,
        keys: ['tickIntervalS', 'brakeStop'],
        position: { x: 1.55, y: 1.38 },
        requiredLayer: 'track',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const v0Pos = { x: V0_ORIGIN.x + params.v0 * V0_SCALE, y: V0_ORIGIN.y };
    const aPos = { x: ACCEL_ORIGIN.x + params.accelA * ACCEL_SCALE, y: ACCEL_ORIGIN.y };
    return [
      {
        id: 'initial-v0',
        label: `左右拖初速度矢量 v₀ = ${params.v0.toFixed(1)} m/s`,
        position: v0Pos,
        origin: V0_ORIGIN,
        hitSegment: {
          from: V0_ORIGIN,
          to: { x: Math.abs(params.v0) < 1 ? V0_ORIGIN.x + 0.35 : v0Pos.x, y: V0_ORIGIN.y },
        },
        showLabelWhenIdle: false,
        requiredLayer: 'track',
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextV0 = clamp(Math.round(((worldPos.x - V0_ORIGIN.x) / V0_SCALE) * 2) / 2, -10, 10);
          return { v0: nextV0 };
        },
      },
      {
        id: 'accel-a',
        label: `左右拖加速度矢量 a = ${params.accelA.toFixed(1)} m/s²`,
        position: aPos,
        origin: ACCEL_ORIGIN,
        hitSegment: {
          from: ACCEL_ORIGIN,
          to: { x: Math.abs(params.accelA) < 0.6 ? ACCEL_ORIGIN.x + 0.35 : aPos.x, y: ACCEL_ORIGIN.y },
        },
        showLabelWhenIdle: false,
        requiredLayer: 'track',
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentPink = isPaper ? '#be185d' : '#f472b6';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    // 1. 顶部直操基线标尺（v₀ 与 a 拖拽基线，大号清晰胶囊标识）
    {
      const vBase = worldToScreen(V0_ORIGIN.x, V0_ORIGIN.y, viewport);
      const vMinS = worldToScreen(V0_ORIGIN.x - 10 * V0_SCALE, V0_ORIGIN.y, viewport);
      const vMaxS = worldToScreen(V0_ORIGIN.x + 10 * V0_SCALE, V0_ORIGIN.y, viewport);
      const aBase = worldToScreen(ACCEL_ORIGIN.x, ACCEL_ORIGIN.y, viewport);
      const aMinS = worldToScreen(ACCEL_ORIGIN.x - 6 * ACCEL_SCALE, ACCEL_ORIGIN.y, viewport);
      const aMaxS = worldToScreen(ACCEL_ORIGIN.x + 6 * ACCEL_SCALE, ACCEL_ORIGIN.y, viewport);
      ctx.save();
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.5)' : 'rgba(148,163,184,0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(vMinS.x, vBase.y);
      ctx.lineTo(vMaxS.x, vBase.y);
      ctx.moveTo(aMinS.x, aBase.y);
      ctx.lineTo(aMaxS.x, aBase.y);
      ctx.stroke();
      ctx.setLineDash([]);
      // 零点刻度短竖线
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(vBase.x, vBase.y - 6);
      ctx.lineTo(vBase.x, vBase.y + 6);
      ctx.moveTo(aBase.x, aBase.y - 6);
      ctx.lineTo(aBase.x, aBase.y + 6);
      ctx.stroke();

      ctx.font = labFont(12, viewport, 700, false);
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('初速 v₀', vMinS.x - 10, vBase.y);
      ctx.fillStyle = accentPink;
      ctx.fillText('加速度 a', aMinS.x - 10, aBase.y);
      ctx.restore();
    }

    // 2. 精密铝合金实验导轨 + 实体打点计时器 + 高精工小车主体（车轮真实滚转 + 纸带直连车尾）
    if (activeLayers.has('track')) {
      const trackL = -2.68;
      const trackR = 0.28;
      const trackY = 0.14;
      const pL = worldToScreen(trackL, trackY, viewport);
      const pR = worldToScreen(trackR, trackY, viewport);
      const railH = Math.max(10, ppm * 0.085);

      drawLabTrack(ctx, pL.x, pL.y, pR.x, railH, isPaper, true);

      // 固定静止桌面标尺（彻底消灭传送带刻度滚屏）：按本次演示量程平滑外扩，0m 与打点计时器牢牢钉在导轨上不动
      ctx.save();
      let minVisM = 0;
      let maxVisM = 12;
      if (params.brakeStop && params.v0 * params.accelA < -1e-6) {
        const stopX = -(params.v0 * params.v0) / (2 * params.accelA);
        minVisM = Math.min(0, Math.floor(stopX * 1.15));
        maxVisM = Math.max(10, Math.ceil(stopX * 1.15));
      } else {
        const previewX = params.v0 * 2.5 + 0.5 * params.accelA * 6.25;
        if (params.v0 < 0 || previewX < 0) minVisM = Math.min(-10, Math.floor(previewX * 1.1));
        if (params.v0 > 0 || previewX > 0) maxVisM = Math.max(12, Math.min(20, Math.ceil(previewX * 1.1)));
      }
      for (const dot of state.dots) {
        if (dot.x < minVisM) minVisM = Math.floor(dot.x * 1.12);
        if (dot.x > maxVisM) maxVisM = Math.ceil(dot.x * 1.12);
      }
      if (state.x < minVisM) minVisM = Math.floor(state.x * 1.12);
      if (state.x > maxVisM) maxVisM = Math.ceil(state.x * 1.12);
      const spanM = Math.max(8, maxVisM - minVisM);
      const tickStep = spanM <= 14 ? 2 : spanM <= 32 ? 4 : spanM <= 65 ? 10 : Math.ceil(spanM / 6 / 10) * 10;

      const usableL = trackL + 0.58;
      const usableR = trackR - 0.36;
      const mapMeterToWorldX = (mVal: number) => usableL + ((mVal - minVisM) / spanM) * (usableR - usableL);

      const firstTick = Math.ceil(minVisM / tickStep) * tickStep;
      ctx.font = labFont(10.5, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let m = firstTick; m <= maxVisM + 1e-6; m += tickStep) {
        const wx = mapMeterToWorldX(m);
        if (wx < trackL + 0.14 || wx > trackR - 0.08) continue;
        const pt = worldToScreen(wx, trackY, viewport);
        ctx.strokeStyle = m === 0 ? accentAmber : isPaper ? '#64748b' : 'rgba(148,163,184,0.5)';
        ctx.lineWidth = m === 0 ? 2 : 1.4;
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y + railH * 0.5);
        ctx.lineTo(pt.x, pt.y + railH * 0.5 + (m === 0 ? 9 : 7));
        ctx.stroke();
        ctx.fillStyle = m === 0 ? accentAmber : muted;
        ctx.fillText(`${m}m`, pt.x, pt.y + railH * 0.5 + 9);
      }

      // 铝合金精工小车：沿静止导轨真实滑行（轮毂按真实位移滚转，车停轮停！）
      const cartWorldX = mapMeterToWorldX(state.x);
      const cartWpx = Math.max(70, ppm * 0.72);
      const cartHpx = Math.max(38, ppm * 0.38);
      const cartScreen = worldToScreen(cartWorldX, trackY, viewport);
      const railTopY = cartScreen.y - railH * 0.5;
      const wheelPhaseRad = state.x * 4.5;

      // 固定螺栓安装的电火花打点计时器（钉死在静止导轨 0m 左侧，绝不随车飘移）
      const zeroWorldX = mapMeterToWorldX(0);
      const timerWorldX = Math.max(trackL + 0.26, zeroWorldX - 0.34);
      const timerPos = worldToScreen(timerWorldX, trackY, viewport);
      const timerW = Math.max(46, ppm * 0.42);
      const timerH = Math.max(36, ppm * 0.34);
      const timerCy = railTopY - timerH * 0.5;

      // 先画真实牵引纸带（从固定打点计时器右侧限位孔一路真实拉长至小车尾部夹具，并同步印出计数点）
      const clampXEst = cartScreen.x - cartWpx * 0.5 - 6;
      const clampYEst = railTopY - cartHpx * 0.52;
      if (activeLayers.has('tape')) {
        const tapeStartX = timerPos.x + timerW * 0.44;
        ctx.save();
        if (clampXEst >= tapeStartX + 4) {
          // 纸带张紧拉长态
          ctx.fillStyle = isPaper ? '#fef3c7' : '#f5eedc';
          ctx.strokeStyle = isPaper ? '#b45309' : '#a89978';
          ctx.lineWidth = 1.2;
          ctx.fillRect(tapeStartX, clampYEst - 3, clampXEst - tapeStartX + 2, 6);
          ctx.strokeRect(tapeStartX, clampYEst - 3, clampXEst - tapeStartX + 2, 6);
          // 纸带本体同步印出真实空间分布的点迹（点距稀疏度随加速度肉眼直见）
          ctx.fillStyle = '#1e1b4b';
          let lastDotPx = -Infinity;
          for (const d of state.dots) {
            const dxPx = worldToScreen(mapMeterToWorldX(d.x), trackY, viewport).x - cartWpx * 0.5 - 6;
            if (dxPx < tapeStartX + 3 || dxPx > clampXEst - 2 || dxPx - lastDotPx < 5) continue;
            lastDotPx = dxPx;
            ctx.beginPath();
            ctx.arc(dxPx, clampYEst, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // 小车在零点左侧/折返松弛态
          ctx.strokeStyle = isPaper ? '#b45309' : '#f5eedc';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(tapeStartX, clampYEst);
          ctx.quadraticCurveTo((tapeStartX + clampXEst) * 0.5, clampYEst + 12, clampXEst, clampYEst);
          ctx.stroke();
        }
        ctx.restore();
      }

      drawTickerTimer(
        ctx,
        timerPos.x,
        timerCy,
        timerW,
        timerH,
        state.t,
        !state.stopped && Math.abs(state.v) > 0.05,
        isPaper,
        viewport
      );

      const cartAnchors = drawLabCart(ctx, cartScreen.x, railTopY, cartWpx, cartHpx, {
        wheelPhaseRad,
        readoutText: state.stopped ? '已刹停 0.0' : `v=${state.v.toFixed(1)}`,
        brakeAlert: state.stopped,
        showWeights: true,
        showTapeClamp: true,
        isPaper,
        viewport,
      });

      // 瞬时速度发光矢量与胶囊读数
      if (Math.abs(state.v) > 0.08) {
        const vY = cartAnchors.topCenterY - 12;
        const vLenPx = clamp(state.v * ppm * 0.065, -ppm * 0.72, ppm * 0.72);
        drawCrispVector(
          ctx,
          cartScreen.x,
          vY,
          cartScreen.x + vLenPx,
          vY,
          accentAmber,
          `v = ${state.v.toFixed(1)} m/s`,
          isPaper,
          viewport,
          -15
        );
      }
      ctx.restore();
    }

    // 3. 下方放大打点纸带测量特写窗（真实米白纸带 + 智能防重叠点迹 + 逐差测量大括号）
    if (activeLayers.has('tape')) {
      const tapeL = -2.68;
      const tapeR = 0.28;
      const tapeTop = -0.34;
      const tapeBot = -0.96;
      const pTL = worldToScreen(tapeL, tapeTop, viewport);
      const pBR = worldToScreen(tapeR, tapeBot, viewport);
      const tw = pBR.x - pTL.x;
      const th = pBR.y - pTL.y;

      ctx.save();
      // 纸带托盘暗底槽
      ctx.fillStyle = isPaper ? 'rgba(226,232,240,0.7)' : 'rgba(15,23,42,0.72)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, tw, th, 8);
      ctx.fill();
      ctx.stroke();

      // 内部真实暖米色纸带条（居中悬浮在托盘槽内）
      const stripPadY = Math.max(12, th * 0.24);
      const stripY = pTL.y + stripPadY;
      const stripH = Math.max(20, th - stripPadY * 2);
      const stripGrad = ctx.createLinearGradient(0, stripY, 0, stripY + stripH);
      if (isPaper) {
        stripGrad.addColorStop(0, '#fffdf5');
        stripGrad.addColorStop(0.5, '#fef9e7');
        stripGrad.addColorStop(1, '#f3e8c8');
      } else {
        stripGrad.addColorStop(0, '#f5eedc');
        stripGrad.addColorStop(0.5, '#ebe1c5');
        stripGrad.addColorStop(1, '#d8cba8');
      }
      ctx.fillStyle = stripGrad;
      ctx.strokeStyle = isPaper ? '#d97706' : '#a89978';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(pTL.x + 8, stripY, tw - 26, stripH, 2);
      ctx.fill();
      ctx.stroke();

      // 右端打点压片头（金属蓝灰）
      const headXpx = pBR.x - 22;
      ctx.fillStyle = isPaper ? '#334155' : '#475569';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(headXpx - 7, pTL.y + 4, 14, th - 8, 3);
      ctx.fill();
      ctx.stroke();

      // 裁剪区绘制清晰计数点（自动按像素最小间距抽稀，绝不糊成一团！）
      ctx.save();
      ctx.beginPath();
      ctx.rect(pTL.x + 10, pTL.y + 2, tw - 30, th - 4);
      ctx.clip();

      const dotScale = 0.22; // 拉大放大倍率使点距清晰舒展
      const headWorldX = tapeR - 0.24;
      const dotCenterY = stripY + stripH * 0.5;
      const visibleDots: Array<{ x: number; index: number; physX: number }> = [];
      let lastDrawnX = Infinity;
      const minGapPx = Math.round(24 * fScale);

      // 从最新点（右侧）向左倒序筛选，优先保留清晰不重叠的点迹
      for (let i = state.dots.length - 1; i >= 0; i--) {
        const dot = state.dots[i]!;
        const wx = headWorldX - (state.x - dot.x) * dotScale;
        if (wx < tapeL + 0.1 || wx > tapeR - 0.12) continue;
        const px = worldToScreen(wx, 0, viewport).x;
        if (Math.abs(lastDrawnX - px) < minGapPx && i !== state.dots.length - 1) continue;
        lastDrawnX = px;
        visibleDots.push({ x: px, index: dot.index, physX: dot.x });
      }
      visibleDots.reverse();

      for (const d of visibleDots) {
        // 靛蓝碳粉点 + 细微反光外圈
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(d.x, dotCenterY, Math.max(3.6, 3.8 * fScale), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.3;
        ctx.stroke();

        // 计数点编号标注在纸带上方清晰区
        ctx.fillStyle = isPaper ? '#0f172a' : '#e2e8f0';
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`P${d.index}`, d.x, stripY - 3);
      }

      // 展示最新相邻两点间的实测间距大括号标注
      if (visibleDots.length >= 2) {
        const dPrev = visibleDots[visibleDots.length - 2]!;
        const dLast = visibleDots[visibleDots.length - 1]!;
        const segGap = Math.abs(dLast.physX - dPrev.physX);
        const by = stripY + stripH + 4;
        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(dPrev.x, by);
        ctx.lineTo(dPrev.x, by + 5);
        ctx.lineTo(dLast.x, by + 5);
        ctx.lineTo(dLast.x, by);
        ctx.stroke();
        ctx.fillStyle = accentAmber;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`Δs=${segGap.toFixed(2)}m`, (dPrev.x + dLast.x) * 0.5, by + 6);
      }
      ctx.restore();

      // 纸带下方大字号统计卡片（高对比胶囊条）
      const infoPos = worldToScreen(-1.2, tapeBot - 0.18, viewport);
      const summaryText = `T=${params.tickIntervalS.toFixed(2)}s  |  Δx=aT²=${(state.a * params.tickIntervalS * params.tickIntervalS).toFixed(3)}m  |  位移 x=${state.x.toFixed(2)}m  |  路程 s=${state.totalDistance.toFixed(2)}m`;
      ctx.font = labFont(11.5, viewport, 700, true);
      const sw = ctx.measureText(summaryText).width + 20;
      const sh = Math.round(22 * fScale);
      ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.94)' : 'rgba(15,23,42,0.84)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(infoPos.x - sw * 0.5, infoPos.y, sw, sh, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(summaryText, infoPos.x, infoPos.y + sh * 0.52);
      ctx.restore();
    }

    // 4. 右侧仪器级 v-t 阴影面积图（网格 + 刻度 + 正负面积区分 + 发光折线）
    if (activeLayers.has('vt-preview')) {
      const boxL = 0.52;
      const boxR = 2.68;
      const boxT = 1.48;
      const boxB = -1.02;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        'v - t 实时图像（阴影面积 = 位移 x）',
        isPaper,
        viewport
      );

      ctx.save();
      const midY = (innerT + innerB) * 0.5;
      const tMax = Math.max(6, Math.ceil(state.t + 1));
      const vMax = 12;
      const pw = Math.max(20, innerR - innerL);
      const halfH = Math.max(20, (innerB - innerT) * 0.46);

      // 细网格线与纵轴速度刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.32)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10.5, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const vv of [-10, -5, 0, 5, 10]) {
        const gy = midY - (vv / vMax) * halfH;
        ctx.beginPath();
        ctx.moveTo(innerL, gy);
        ctx.lineTo(innerR, gy);
        ctx.stroke();
        ctx.fillText(`${vv}`, innerL - 6, gy);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let k = 1; k <= 3; k++) {
        const tv = (tMax * k) / 3;
        const gx = innerL + (k / 3) * pw;
        ctx.beginPath();
        ctx.moveTo(gx, innerT);
        ctx.lineTo(gx, innerB);
        ctx.stroke();
        ctx.fillText(`${tv.toFixed(0)}s`, gx, innerB + 4);
      }

      // 主坐标轴（带箭头）
      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(innerL, innerB);
      ctx.lineTo(innerL, innerT - 4);
      ctx.moveTo(innerL, midY);
      ctx.lineTo(innerR + 4, midY);
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText('v(m/s)', innerL + 6, innerT + 4);

      const mapPt = (tt: number, vv: number) => ({
        x: innerL + (clamp(tt, 0, tMax) / tMax) * pw,
        y: midY - (clamp(vv, -vMax, vMax) / vMax) * halfH,
      });

      const vAt = (tt: number): number => {
        if (params.brakeStop && params.v0 * params.accelA < 0 && Math.abs(params.accelA) > 1e-6) {
          const tStop = -params.v0 / params.accelA;
          if (tt >= tStop) return 0;
        }
        return params.v0 + params.accelA * tt;
      };

      // 正/负面积渐变填充
      const samples = 48;
      const areaGrad = ctx.createLinearGradient(0, innerT, 0, innerB);
      areaGrad.addColorStop(0, isPaper ? 'rgba(2,132,199,0.34)' : 'rgba(56,189,248,0.36)');
      areaGrad.addColorStop(0.5, isPaper ? 'rgba(2,132,199,0.08)' : 'rgba(56,189,248,0.08)');
      areaGrad.addColorStop(1, isPaper ? 'rgba(225,29,72,0.34)' : 'rgba(251,113,133,0.36)');

      ctx.fillStyle = areaGrad;
      ctx.beginPath();
      ctx.moveTo(innerL, midY);
      for (let i = 0; i <= samples; i++) {
        const tt = (state.t * i) / samples;
        const p = mapPt(tt, vAt(tt));
        ctx.lineTo(p.x, p.y);
      }
      const pEndBase = mapPt(state.t, 0);
      ctx.lineTo(pEndBase.x, midY);
      ctx.closePath();
      ctx.fill();

      // 发光 v-t 曲线
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i <= samples; i++) {
        const tt = (state.t * i) / samples;
        const p = mapPt(tt, vAt(tt));
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();

      // 当前时刻脉冲高亮圆点 + 面积读数角标
      const curP = mapPt(state.t, state.v);
      ctx.fillStyle = accentPink;
      ctx.beginPath();
      ctx.arc(curP.x, curP.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = state.x >= 0 ? accentGreen : accentPink;
      ctx.font = labFont(12, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`面积 x = ${state.x.toFixed(2)} m`, innerR - 4, innerT + 2);
      ctx.restore();
    }
  },
};
