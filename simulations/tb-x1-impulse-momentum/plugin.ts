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
  impulseMomentumEngine,
  type ImpulseMomentumParams,
  type ImpulseMomentumState,
} from './engine.js';
import { impulseMomentumPresets } from './presets.js';

const GRAVITY = 9.8;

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
  width = 2.5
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

export const impulseMomentumPlugin: SimulationPluginV2<ImpulseMomentumParams, ImpulseMomentumState> = {
  meta: {
    id: 'tb-x1-impulse-momentum',
    title: '动量定理、冲量与缓冲减震实验',
    textbookRef: '人教版 选择性必修一 第一章 第2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'massKg',
      kind: 'number',
      label: '物体质量 m',
      unit: 'kg',
      min: 0.05,
      max: 2.0,
      step: 0.05,
      defaultValue: 0.5,
    },
    {
      key: 'dropHeightM',
      kind: 'number',
      label: '释放高度 h',
      unit: 'm',
      min: 0.5,
      max: 5.0,
      step: 0.1,
      defaultValue: 2.0,
    },
    {
      key: 'impactTimeMs',
      kind: 'number',
      label: '缓冲时间 Δt',
      unit: 'ms',
      min: 10,
      max: 250,
      step: 5,
      defaultValue: 15,
    },
    {
      key: 'restitution',
      kind: 'number',
      label: '恢复系数 e',
      min: 0,
      max: 0.9,
      step: 0.05,
      defaultValue: 0,
    },
  ],

  presets: impulseMomentumPresets,

  layers: [
    { id: 'apparatus', label: '下落装置与可压缩缓冲垫', defaultVisible: true },
    { id: 'impulse-plot', label: 'F(t) 脉冲面积（冲量不变）图', defaultVisible: true },
    { id: 'forces', label: '实时受力矢量 (F_撞 与 mg)', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'instantForceN', label: '瞬时冲击力 F_撞', unit: 'N', color: '#fb7185' },
    { key: 'avgImpactForceN', label: '平均冲击力 F̄_撞', unit: 'N', color: '#fbbf24' },
    { key: 'vMs', label: '竖直速度 v', unit: 'm/s', color: '#38bdf8' },
    { key: 'netImpulseNs', label: '合外力冲量 I_合', unit: 'N·s', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.84, minY: -1.67, maxY: 1.67 }),

  engine: impulseMomentumEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const dropY = -1.15 + (params.dropHeightM / 5.0) * 2.45;
    const cushionHandleX = 0.25 + ((params.impactTimeMs - 10) / 240) * 2.1;
    return [
      {
        id: 'drag-drop-height',
        label: `释放高度 h = ${params.dropHeightM.toFixed(1)} m`,
        position: { x: -1.55, y: dropY },
        origin: { x: -1.55, y: -1.15 },
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const frac = clamp((worldPos.y + 1.15) / 2.45, 0, 1);
          const nextH = clamp(Math.round((0.5 + frac * 4.5) * 10) / 10, 0.5, 5.0);
          return { dropHeightM: nextH };
        },
      },
      {
        id: 'drag-impact-time',
        label: `缓冲 Δt = ${params.impactTimeMs.toFixed(0)} ms`,
        position: { x: cushionHandleX, y: -1.25 },
        origin: { x: 0.25, y: -1.25 },
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const frac = clamp((worldPos.x - 0.25) / 2.1, 0, 1);
          const nextMs = clamp(Math.round((10 + frac * 240) / 5) * 5, 10, 250);
          return { impactTimeMs: nextMs };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const mg = params.massKg * GRAVITY;
    const yDraw = -1.15 + (state.yM / 5.0) * 2.45;
    const vectors: ForceVectorItem[] = [
      {
        id: 'gravity-mg',
        label: `mg = ${mg.toFixed(1)} N`,
        origin: { x: -1.55, y: yDraw },
        force: { x: 0, y: -mg },
        color: '#fbbf24',
        category: 'gravity',
      },
    ];
    if (state.instantForceN > 1e-4) {
      vectors.push({
        id: 'impact-force',
        label: `F_撞 = ${state.instantForceN.toFixed(1)} N`,
        origin: { x: -1.55, y: yDraw - 0.14 },
        force: { x: 0, y: state.instantForceN },
        color: '#fb7185',
        category: 'normal',
      });
    }
    return vectors;
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const dtS = params.impactTimeMs / 1000;
    const mg = params.massKg * GRAVITY;
    return [
      {
        id: 'impulse-momentum-theorem',
        label: '动量定理（取竖直向上为正）',
        latex: 'I_{\\text{合}} = (\\bar{F}_{\\text{撞}} - mg)\\Delta t = \\Delta p = m(v_2 - v_1)',
        substitutedLatex: `I_{\\text{合}} = ${params.massKg.toFixed(2)}\\times(${state.reboundSpeedMs.toFixed(2)} - (-${state.impactSpeedMs.toFixed(2)})) = ${state.netImpulseNs.toFixed(2)}\\,\\text{N}\\cdot\\text{s}`,
      },
      {
        id: 'average-impact-force',
        label: '平均冲击力与缓冲减震关系',
        latex: '\\bar{F}_{\\text{撞}} = \\frac{\\Delta p}{\\Delta t} + mg',
        substitutedLatex: `\\bar{F}_{\\text{撞}} = \\frac{${state.netImpulseNs.toFixed(2)}}{${dtS.toFixed(3)}} + ${mg.toFixed(1)} = ${state.avgImpactForceN.toFixed(1)}\\,\\text{N}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.8, maxY: 1.8 },
      title: '动量定理与缓冲减震 F(t) 冲量图',
      primitives: [
        { kind: 'hatchedGround', x1: -2.4, y1: -1.35, x2: -0.6, y2: -1.35, depth: 0.14 },
        { kind: 'rect', x: -1.95, y: -1.35, width: 0.85, height: 0.24, hatch: true },
        { kind: 'circle', cx: -1.52, cy: -1.15 + (state.yM / 5.0) * 2.2, r: 0.16, fill: true },
        { kind: 'rect', x: 0.15, y: -1.1, width: 2.35, height: 2.4 },
        {
          kind: 'text',
          x: 0,
          y: 1.62,
          text: `Δp=${state.netImpulseNs.toFixed(2)} N·s | Δt=${params.impactTimeMs} ms | F̄=${state.avgImpactForceN.toFixed(1)} N`,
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
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.75)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    const baseGroundY = -1.2;
    const dropScale = 2.45 / 5.0; // world m per physical m
    const ballX = -1.55;
    const ballY = baseGroundY + 0.05 + state.yM * dropScale;
    const padThickness = 0.08 + ((params.impactTimeMs - 10) / 240) * 0.26;
    const padCurrentH = Math.max(0.03, padThickness * (1 - 0.55 * state.cushionCompression));

    if (activeLayers.has('apparatus')) {
      const cardTL = worldToScreen(-2.6, 1.55, viewport);
      const cardBR = worldToScreen(-0.25, -1.55, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 12);
      ctx.fill();
      ctx.stroke();

      // 高度标尺
      const rulerTop = worldToScreen(-2.25, baseGroundY + 0.05 + 5.0 * dropScale, viewport);
      const rulerBot = worldToScreen(-2.25, baseGroundY + 0.05, viewport);
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rulerTop.x, rulerTop.y);
      ctx.lineTo(rulerBot.x, rulerBot.y);
      ctx.stroke();

      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let hTick = 0; hTick <= 5; hTick += 1) {
        const pt = worldToScreen(-2.25, baseGroundY + 0.05 + hTick * dropScale, viewport);
        ctx.beginPath();
        ctx.moveTo(pt.x - 5, pt.y);
        ctx.lineTo(pt.x + 4, pt.y);
        ctx.stroke();
        ctx.fillText(`${hTick}m`, pt.x - 8, pt.y);
      }

      // 释放高度虚线
      const releaseL = worldToScreen(-2.2, baseGroundY + 0.05 + params.dropHeightM * dropScale, viewport);
      const releaseR = worldToScreen(-0.85, baseGroundY + 0.05 + params.dropHeightM * dropScale, viewport);
      ctx.strokeStyle = '#38bdf8';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(releaseL.x, releaseL.y);
      ctx.lineTo(releaseR.x, releaseR.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 刚性地面
      const gL = worldToScreen(-2.25, baseGroundY, viewport);
      const gR = worldToScreen(-0.65, baseGroundY, viewport);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gL.x, gL.y);
      ctx.lineTo(gR.x, gR.y);
      ctx.stroke();

      // 缓冲垫（厚度随 Δt 增大，撞击时实时压缩）
      const padTL = worldToScreen(ballX - 0.52, baseGroundY + padCurrentH, viewport);
      const padBR = worldToScreen(ballX + 0.52, baseGroundY, viewport);
      const isHard = params.impactTimeMs <= 30;
      ctx.fillStyle = isHard
        ? (isPaper ? '#cbd5e1' : 'rgba(148,163,184,0.45)')
        : (isPaper ? '#bbf7d0' : 'rgba(74,222,128,0.32)');
      ctx.strokeStyle = isHard ? '#64748b' : '#22c55e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(padTL.x, padTL.y, padBR.x - padTL.x, padBR.y - padTL.y, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        isHard ? `硬地/薄垫 (Δt=${params.impactTimeMs}ms)` : `海绵缓冲垫 (Δt=${params.impactTimeMs}ms)`,
        (padTL.x + padBR.x) / 2,
        padBR.y + 14
      );

      // 下落小球
      const ballS = worldToScreen(ballX, ballY + 0.14, viewport);
      const ballR = Math.max(12, Math.min(24, ppm * (0.12 + params.massKg * 0.03)));
      const grad = ctx.createRadialGradient(ballS.x - 4, ballS.y - 4, 2, ballS.x, ballS.y, ballR);
      grad.addColorStop(0, '#bae6fd');
      grad.addColorStop(0.6, '#0284c7');
      grad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ballS.x, ballS.y, ballR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.massKg.toFixed(1)}kg`, ballS.x, ballS.y);
      ctx.restore();
    }

    // 2. 受力矢量层
    if (activeLayers.has('forces')) {
      const ballS = worldToScreen(ballX, ballY + 0.14, viewport);
      const mg = params.massKg * GRAVITY;
      const forceScalePx = 18 / Math.max(10, mg);
      const mgLen = clamp(mg * forceScalePx, 16, 48);
      drawArrow(ctx, ballS.x - 10, ballS.y, ballS.x - 10, ballS.y + mgLen, isPaper ? '#b45309' : '#fbbf24', 2.4);
      if (state.instantForceN > 1e-3) {
        const fLen = clamp((state.instantForceN / mg) * mgLen, 18, 125);
        drawArrow(ctx, ballS.x + 10, ballS.y, ballS.x + 10, ballS.y - fLen, isPaper ? '#be123c' : '#fb7185', 3.0);
        ctx.save();
        ctx.fillStyle = isPaper ? '#be123c' : '#fb7185';
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(`F_撞=${state.instantForceN.toFixed(0)}N`, ballS.x + 18, ballS.y - fLen * 0.55);
        ctx.restore();
      }
    }

    // 3. 右侧 F(t) 脉冲曲线与等面积冲量对比
    if (activeLayers.has('impulse-plot')) {
      const pTL = worldToScreen(0.05, 1.55, viewport);
      const pBR = worldToScreen(2.72, -1.05, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 48;
      const oy = pBR.y - 36;
      const pw = pBR.x - pTL.x - 68;
      const ph = pBR.y - pTL.y - 84;

      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('缓冲力脉冲 F(t)（阴影面积 = 冲量 Δp 恒定）', pTL.x + 14, pTL.y + 18);

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const tSpanMs = 260;
      const mg = params.massKg * GRAVITY;
      const refHardPeakN = (Math.PI * 0.5) * (state.netImpulseNs / 0.015) + mg;
      const fMaxAxis = Math.max(state.peakImpactForceN * 1.18, refHardPeakN * 0.55, 80);

      // 虚线对比：15ms 硬着陆尖峰参考（仅当当前 Δt > 35 ms 时显示）
      if (params.impactTimeMs > 35) {
        ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.55)' : 'rgba(148,163,184,0.45)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const u = i / 40;
          const tMs = u * 15;
          const fVal = Math.min(fMaxAxis, mg + (Math.PI * 0.5) * (state.netImpulseNs / 0.015) * Math.sin(Math.PI * u));
          const px = ox + (tMs / tSpanMs) * pw;
          const py = oy - (fVal / fMaxAxis) * ph;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 当前缓冲时间 F(t) 阴影面积与实线
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const tMs = u * params.impactTimeMs;
        const fVal = Math.min(
          fMaxAxis,
          mg + (Math.PI * 0.5) * (state.netImpulseNs / (params.impactTimeMs / 1000)) * Math.sin(Math.PI * u)
        );
        const px = ox + (tMs / tSpanMs) * pw;
        const py = oy - (fVal / fMaxAxis) * ph;
        ctx.lineTo(px, py);
      }
      ctx.lineTo(ox + (params.impactTimeMs / tSpanMs) * pw, oy);
      ctx.closePath();
      ctx.fillStyle = isPaper ? 'rgba(225,29,72,0.16)' : 'rgba(251,113,133,0.24)';
      ctx.fill();

      ctx.strokeStyle = isPaper ? '#be123c' : '#fb7185';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const tMs = u * params.impactTimeMs;
        const fVal = Math.min(
          fMaxAxis,
          mg + (Math.PI * 0.5) * (state.netImpulseNs / (params.impactTimeMs / 1000)) * Math.sin(Math.PI * u)
        );
        const px = ox + (tMs / tSpanMs) * pw;
        const py = oy - (fVal / fMaxAxis) * ph;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 平均冲击力虚线
      const avgY = oy - (Math.min(fMaxAxis, state.avgImpactForceN) / fMaxAxis) * ph;
      ctx.strokeStyle = isPaper ? '#b45309' : '#fbbf24';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, avgY);
      ctx.lineTo(ox + (params.impactTimeMs / tSpanMs) * pw, avgY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 读数汇总
      ctx.fillStyle = ink;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`I_合 = Δp = ${state.netImpulseNs.toFixed(2)} N·s`, ox + 6, oy + 20);
      ctx.fillStyle = isPaper ? '#b45309' : '#fbbf24';
      ctx.fillText(`F̄_撞 = ${state.avgImpactForceN.toFixed(1)} N`, ox + pw * 0.48, oy + 20);

      // 拖动标尺基线提示
      const barL = worldToScreen(0.25, -1.25, viewport);
      const barR = worldToScreen(2.35, -1.25, viewport);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(barL.x, barL.y);
      ctx.lineTo(barR.x, barR.y);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('← 拖动绿点调节缓冲时间 Δt (10–250 ms) →', (barL.x + barR.x) / 2, barL.y - 14);
      ctx.restore();
    }
  },
};
