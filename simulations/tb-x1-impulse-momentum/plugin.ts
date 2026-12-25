import {
  getPixelsPerMeter,
  screenToWorld,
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
  drawChromeBall,
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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

function getImpulsePlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: 0.36, xMax: 2.6, yBot: -0.78, yTop: 1.16 };
  const pTL = worldToScreen(0.05, 1.55, viewport);
  const pBR = worldToScreen(2.74, -1.02, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = pTL.x + Math.round(36 * fs) + 6;
  const oy = pBR.y - Math.round(24 * fs) - 8;
  const innerT = pTL.y + headerH + 14;
  const innerR = pBR.x - 16;
  const wTL = screenToWorld(ox, innerT, viewport);
  const wBR = screenToWorld(innerR, oy, viewport);
  return { xMin: wTL.x, xMax: wBR.x, yBot: wBR.y, yTop: wTL.y };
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'impulse-ball-props',
        label: `落球 m=${params.massKg.toFixed(2)}kg / e=${params.restitution.toFixed(2)}`,
        keys: ['massKg', 'restitution'],
        position: { x: -2.42, y: 1.38 },
        requiredLayer: 'apparatus',
      },
    ];
  },

  getControlHandles(_state, params, viewport): ControlHandle[] {
    const dropY = -1.15 + (params.dropHeightM / 5.0) * 2.45;
    const plot = getImpulsePlotBox(viewport);
    const tFrac = clamp(params.impactTimeMs / 260, 10 / 260, 250 / 260);
    const edgeX = plot.xMin + tFrac * (plot.xMax - plot.xMin);
    const edgeMidY = (plot.yBot + plot.yTop) * 0.5;
    const padH = params.impactTimeMs <= 30 ? 0.14 : 0.22 + ((params.impactTimeMs - 30) / 220) * 0.22;

    return [
      {
        id: 'drag-drop-height',
        label: `上下拖钢球调释放高度 h = ${params.dropHeightM.toFixed(1)} m`,
        position: { x: -1.55, y: dropY },
        origin: { x: -1.55, y: -1.15 },
        hitSegment: { from: { x: -1.55, y: -1.15 }, to: { x: -1.55, y: dropY + 0.16 } },
        showLabelWhenIdle: false,
        requiredLayer: 'apparatus',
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
        label: `左右拖脉冲右界调缓冲 Δt = ${params.impactTimeMs.toFixed(0)} ms`,
        position: { x: edgeX, y: edgeMidY },
        hitSegment: { from: { x: edgeX, y: plot.yBot }, to: { x: edgeX, y: plot.yTop } },
        showLabelWhenIdle: false,
        requiredLayer: 'impulse-plot',
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const frac = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
          const nextMs = clamp(Math.round((frac * 260) / 5) * 5, 10, 250);
          return { impactTimeMs: nextMs };
        },
      },
      {
        id: 'drag-cushion-pad',
        label: `上下拖缓冲垫调软硬 Δt = ${params.impactTimeMs.toFixed(0)} ms`,
        position: { x: -1.55, y: -1.35 + padH },
        hitSegment: { from: { x: -2.11, y: -1.35 + padH }, to: { x: -0.99, y: -1.35 + padH } },
        showWhenIdle: false,
        requiredLayer: 'apparatus',
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const frac = clamp((worldPos.y - (-1.35 + 0.12)) / 0.34, 0, 1);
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
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    const baseGroundY = -1.2;
    const dropScale = 2.45 / 5.0;
    const ballX = -1.52;
    const padThickness = 0.08 + ((params.impactTimeMs - 10) / 240) * 0.28;
    const padCurrentH = Math.max(0.035, padThickness * (1 - 0.55 * state.cushionCompression));
    // Physical coordinate y = 0 sits at the uncompressed pad top surface; visual pad compression stays purely graphical.
    const ballY = baseGroundY + 0.05 + state.yM * dropScale;

    if (activeLayers.has('apparatus')) {
      const cardTL = worldToScreen(-2.62, 1.55, viewport);
      const cardBR = worldToScreen(-0.22, -1.55, viewport);
      drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardBR.x - cardTL.x,
        cardBR.y - cardTL.y,
        '竖直落体缓冲减震实验台',
        isPaper,
        viewport
      );

      ctx.save();
      // 不锈钢刻度标尺立柱
      const rulerTop = worldToScreen(-2.22, baseGroundY + 0.05 + 5.0 * dropScale, viewport);
      const rulerBot = worldToScreen(-2.22, baseGroundY, viewport);
      ctx.fillStyle = isPaper ? '#e2e8f0' : 'rgba(51,65,85,0.85)';
      ctx.strokeStyle = isPaper ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.fillRect(rulerTop.x - 5, rulerTop.y, 10, rulerBot.y - rulerTop.y);
      ctx.strokeRect(rulerTop.x - 5, rulerTop.y, 10, rulerBot.y - rulerTop.y);

      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let hTick = 0; hTick <= 5; hTick += 1) {
        const pt = worldToScreen(-2.22, baseGroundY + 0.05 + hTick * dropScale, viewport);
        ctx.strokeStyle = ink;
        ctx.beginPath();
        ctx.moveTo(pt.x - 5, pt.y);
        ctx.lineTo(pt.x + 5, pt.y);
        ctx.stroke();
        ctx.fillText(`${hTick}m`, pt.x - 8, pt.y);
      }

      // 释放高度虚线与标签
      const releaseL = worldToScreen(-2.15, baseGroundY + 0.05 + params.dropHeightM * dropScale, viewport);
      const releaseR = worldToScreen(-0.65, baseGroundY + 0.05 + params.dropHeightM * dropScale, viewport);
      ctx.strokeStyle = accentBlue;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(releaseL.x, releaseL.y);
      ctx.lineTo(releaseR.x, releaseR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentBlue;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`h=${params.dropHeightM.toFixed(1)}m`, releaseR.x, releaseR.y - 3);

      // 刚性混凝土测试底座
      const gL = worldToScreen(-2.3, baseGroundY, viewport);
      const gR = worldToScreen(-0.55, baseGroundY, viewport);
      ctx.fillStyle = isPaper ? '#94a3b8' : '#334155';
      ctx.fillRect(gL.x, gL.y, gR.x - gL.x, 10);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(gL.x, gL.y);
      ctx.lineTo(gR.x, gR.y);
      ctx.stroke();

      // 可压缩缓冲垫（硬质水泥板 vs 弹性多孔海绵垫真实纹理）
      const padTL = worldToScreen(ballX - 0.56, baseGroundY + padCurrentH, viewport);
      const padBR = worldToScreen(ballX + 0.56, baseGroundY, viewport);
      const isHard = params.impactTimeMs <= 30;
      const padGrad = ctx.createLinearGradient(0, padTL.y, 0, padBR.y);
      if (isHard) {
        padGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#64748b');
        padGrad.addColorStop(1, isPaper ? '#64748b' : '#334155');
      } else {
        padGrad.addColorStop(0, isPaper ? '#86efac' : '#22c55e');
        padGrad.addColorStop(1, isPaper ? '#16a34a' : '#14532d');
      }
      ctx.fillStyle = padGrad;
      ctx.strokeStyle = isHard ? '#94a3b8' : '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(padTL.x, padTL.y, padBR.x - padTL.x, padBR.y - padTL.y, 6);
      ctx.fill();
      ctx.stroke();

      // 海绵多孔网格纹理（压缩时密集变形）
      if (!isHard && padBR.y - padTL.y > 14) {
        ctx.fillStyle = isPaper ? 'rgba(20,83,45,0.22)' : 'rgba(220,252,231,0.22)';
        const cols = 6;
        const rows = 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = padTL.x + ((padBR.x - padTL.x) * (c + 0.5)) / cols;
            const py = padTL.y + ((padBR.y - padTL.y) * (r + 0.5)) / rows;
            ctx.beginPath();
            ctx.arc(px, py, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      ctx.fillStyle = ink;
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(
        isHard ? `硬质水泥台 (Δt=${params.impactTimeMs}ms)` : `海绵缓冲垫 (Δt=${params.impactTimeMs}ms)`,
        (padTL.x + padBR.x) / 2,
        Math.min(cardBR.y - 18, padBR.y + 14),
        Math.max(40, cardBR.x - cardTL.x - 16)
      );

      // 高光金属测试球（下落中加微弱速度拖影）
      const ballS = worldToScreen(ballX, ballY + 0.14, viewport);
      const ballR = Math.max(13, Math.min(24, ppm * (0.13 + params.massKg * 0.03)));
      if (Math.abs(state.vMs) > 1.5) {
        ctx.fillStyle = 'rgba(56,189,248,0.16)';
        ctx.beginPath();
        ctx.arc(ballS.x, ballS.y + Math.sign(state.vMs) * 14, ballR * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      drawChromeBall(ctx, ballS.x, ballS.y, ballR, '#38bdf8', isPaper, `${params.massKg.toFixed(1)}kg`, viewport);
      ctx.restore();
    }

    // 2. 带清晰胶囊角标的受力矢量
    if (activeLayers.has('forces')) {
      const ballS = worldToScreen(ballX, ballY + 0.14, viewport);
      const mg = params.massKg * GRAVITY;
      const forceScalePx = 18 / Math.max(10, mg);
      const mgLen = clamp(mg * forceScalePx, 18, 46);
      // Lift mg label above the pad caption when the ball sits near the cushion surface.
      const mgLabelOffY = state.yM < 0.7 ? -22 : 16;
      drawCrispVector(ctx, ballS.x - 14, ballS.y, ballS.x - 14, ballS.y + mgLen, accentAmber, `mg=${mg.toFixed(0)}N`, isPaper, viewport, mgLabelOffY);
      if (state.instantForceN > 1e-3) {
        const fLen = clamp((state.instantForceN / mg) * mgLen, 22, 120);
        drawCrispVector(ctx, ballS.x + 14, ballS.y, ballS.x + 14, ballS.y - fLen, accentRose, `F_撞=${state.instantForceN.toFixed(0)}N`, isPaper, viewport, -16);
      }
    }

    // 3. 右侧仪器级 F(t) 脉冲曲线（带网格、刻度、15ms 硬着陆对照阴影与大字号冲量读数）
    if (activeLayers.has('impulse-plot')) {
      const pTL = worldToScreen(0.05, 1.55, viewport);
      const pBR = worldToScreen(2.74, -1.02, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        '冲击力脉冲 F(t)（阴影面积 = 冲量 Δp 恒定）',
        isPaper,
        viewport
      );

      ctx.save();
      const ox = innerL + 6;
      const oy = innerB - 8;
      const pw = Math.max(40, innerR - ox);
      const ph = Math.max(40, oy - innerT);

      const tSpanMs = 260;
      const mg = params.massKg * GRAVITY;
      const refHardPeakN = (Math.PI * 0.5) * (state.netImpulseNs / 0.015) + mg;
      const fMaxAxis = Math.max(state.peakImpactForceN * 1.18, refHardPeakN * 0.55, 80);

      // 网格与刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.3)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10.5, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let k = 0; k <= 4; k++) {
        const fv = (fMaxAxis * k) / 4;
        const gy = oy - (k / 4) * ph;
        ctx.beginPath();
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
        ctx.fillText(`${fv.toFixed(0)}`, ox - 6, gy);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const tm of [0, 50, 100, 150, 200, 250]) {
        const gx = ox + (tm / tSpanMs) * pw;
        ctx.beginPath();
        ctx.moveTo(gx, innerT);
        ctx.lineTo(gx, oy);
        ctx.stroke();
        ctx.fillText(`${tm}ms`, gx, oy + 4);
      }

      // 坐标轴
      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox, innerT - 4);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw + 4, oy);
      ctx.stroke();

      // 15ms 硬着陆尖峰虚线对照
      if (params.impactTimeMs > 35) {
        ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.6)' : 'rgba(148,163,184,0.5)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.8;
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

      // 当前缓冲时间 F(t) 渐变面积与高亮实线
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      for (let i = 0; i <= 60; i++) {
        const u = i / 60;
        const tMs = u * params.impactTimeMs;
        const fVal = Math.min(
          fMaxAxis,
          mg + (Math.PI * 0.5) * (state.netImpulseNs / (params.impactTimeMs / 1000)) * Math.sin(Math.PI * u)
        );
        ctx.lineTo(ox + (tMs / tSpanMs) * pw, oy - (fVal / fMaxAxis) * ph);
      }
      ctx.lineTo(ox + (params.impactTimeMs / tSpanMs) * pw, oy);
      ctx.closePath();
      const areaG = ctx.createLinearGradient(0, innerT, 0, oy);
      areaG.addColorStop(0, isPaper ? 'rgba(225,29,72,0.32)' : 'rgba(251,113,133,0.38)');
      areaG.addColorStop(1, 'rgba(251,113,133,0.06)');
      ctx.fillStyle = areaG;
      ctx.fill();

      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 3;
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
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(ox, avgY);
      ctx.lineTo(ox + (params.impactTimeMs / tSpanMs) * pw, avgY);
      ctx.stroke();
      ctx.setLineDash([]);

      // 脉冲右界可拖动绿色高亮竖线
      const edgePx = ox + (params.impactTimeMs / tSpanMs) * pw;
      ctx.strokeStyle = accentGreen;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(edgePx, innerT);
      ctx.lineTo(edgePx, oy);
      ctx.stroke();
      ctx.setLineDash([]);

      // 右上角关键指标大字号汇总
      ctx.fillStyle = accentGreen;
      ctx.font = labFont(12, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`冲量 Δp = ${state.netImpulseNs.toFixed(2)} N·s`, innerR - 4, innerT + 2);
      ctx.fillStyle = accentAmber;
      ctx.fillText(`平均冲击力 F̄ = ${state.avgImpactForceN.toFixed(1)} N`, innerR - 4, innerT + 20);

      // 底部极简直操提示（居中限定于右侧脉冲面板下方，避免左溢压住海绵垫注脚）
      const tipX = (pTL.x + pBR.x) * 0.5;
      const tipY = worldToScreen(1.38, -1.34, viewport).y;
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 600, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('← 拖绿竖线或海绵垫调 Δt（单次缓冲，再落垫前停） →', tipX, tipY, Math.max(80, pBR.x - pTL.x - 12));
      ctx.restore();
    }
  },
};
export default impulseMomentumPlugin;
