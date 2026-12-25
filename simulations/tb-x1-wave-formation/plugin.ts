import {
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
  WAVE_PARTICLE_COUNT,
  WAVE_SPACING_M,
  WAVE_SPAN_M,
  waveFormationEngine,
  type WaveFormationParams,
  type WaveFormationState,
} from './engine.js';
import { waveFormationPresets } from './presets.js';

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
  if (len < 4) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(5, len * 0.3));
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

const ROPE_LEFT_X = -2.35;
const ROPE_SPAN_WORLD = 4.7;
const ROPE_CENTER_Y = 0.85;
const AMP_SCALE = 0.72;

function ropeWorldX(xM: number): number {
  return ROPE_LEFT_X + (xM / WAVE_SPAN_M) * ROPE_SPAN_WORLD;
}

export const waveFormationPlugin: SimulationPluginV2<WaveFormationParams, WaveFormationState> = {
  meta: {
    id: 'tb-x1-wave-formation',
    title: '横波形成机制（带动作用）与波动-振动对比',
    textbookRef: '人教版 选择性必修一 第三章 第1–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'wavelengthM',
      kind: 'number',
      label: '波长 λ',
      unit: 'm',
      min: 1.0,
      max: 4.0,
      step: 0.2,
      defaultValue: 2.0,
    },
    {
      key: 'periodS',
      kind: 'number',
      label: '周期 T',
      unit: 's',
      min: 0.8,
      max: 4.0,
      step: 0.2,
      defaultValue: 2.0,
    },
    {
      key: 'amplitudeM',
      kind: 'number',
      label: '振幅 A',
      unit: 'm',
      min: 0.2,
      max: 0.8,
      step: 0.05,
      defaultValue: 0.5,
    },
    {
      key: 'probeIndex',
      kind: 'number',
      label: '追踪质点编号 P',
      min: 1,
      max: 20,
      step: 1,
      defaultValue: 6,
    },
    {
      key: 'direction',
      kind: 'select',
      label: '波传播方向',
      defaultValue: 'right',
      options: [
        { label: '向右传播 (+x)', value: 'right' },
        { label: '向左传播 (−x)', value: 'left' },
      ],
    },
    {
      key: 'causalStartup',
      kind: 'boolean',
      label: '从波源起振（展示带动波前）',
      defaultValue: true,
    },
  ],

  presets: waveFormationPresets,

  layers: [
    { id: 'rope', label: '波绳质点带动链与波前虚线', defaultVisible: true },
    { id: 'dual-plots', label: '同屏 y-x 波形图与 y-t 振动图', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'probeYM', label: '追踪质点位移 y_P', unit: 'm', color: '#fb7185' },
    { key: 'probeVyMs', label: '追踪质点速度 v_y', unit: 'm/s', color: '#4ade80' },
    { key: 'sourceYM', label: '波源位移 y_0', unit: 'm', color: '#38bdf8' },
    { key: 'waveSpeedMs', label: '波速 v = λ/T', unit: 'm/s', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.62, maxY: 1.68 }),

  engine: waveFormationEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'wave-params-group',
        label: `λ=${params.wavelengthM.toFixed(1)}m / T=${params.periodS.toFixed(1)}s`,
        keys: ['wavelengthM', 'periodS', 'direction', 'causalStartup'],
        position: { x: 1.55, y: -1.42 },
        requiredLayer: 'rope',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const px = ropeWorldX(state.probeXM);
    const py = ROPE_CENTER_Y + state.probeYM * AMP_SCALE;
    const ampSpan = params.amplitudeM * AMP_SCALE;
    return [
      {
        id: 'drag-probe-particle',
        label: `左右拖追踪质点 P${Math.round(params.probeIndex)} (x=${state.probeXM.toFixed(2)}m)`,
        position: { x: px, y: py },
        origin: { x: px, y: ROPE_CENTER_Y },
        hitSegment: { from: { x: px, y: ROPE_CENTER_Y - ampSpan }, to: { x: px, y: ROPE_CENTER_Y + ampSpan } },
        showLabelWhenIdle: false,
        requiredLayer: 'rope',
        handleKind: 'point',
        color: '#fb7185',
        onDrag(worldPos) {
          const frac = clamp((worldPos.x - ROPE_LEFT_X) / ROPE_SPAN_WORLD, 0, 1);
          const idx = clamp(Math.round(frac * (WAVE_PARTICLE_COUNT - 1)), 1, 20);
          return { probeIndex: idx };
        },
      },
      {
        id: 'drag-wave-amplitude',
        label: `上下拖波源调振幅 A = ${params.amplitudeM.toFixed(2)} m`,
        position: { x: ROPE_LEFT_X - 0.16, y: ROPE_CENTER_Y + ampSpan },
        origin: { x: ROPE_LEFT_X - 0.16, y: ROPE_CENTER_Y },
        hitSegment: {
          from: { x: ROPE_LEFT_X - 0.16, y: ROPE_CENTER_Y - ampSpan },
          to: { x: ROPE_LEFT_X - 0.16, y: ROPE_CENTER_Y + ampSpan },
        },
        showLabelWhenIdle: false,
        requiredLayer: 'rope',
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextA = clamp(Math.round((Math.abs(worldPos.y - ROPE_CENTER_Y) / AMP_SCALE) * 20) / 20, 0.2, 0.8);
          return { amplitudeM: nextA };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const slopeSign = state.probeVyMs > 0.02 ? '向上振动 (v_y > 0)' : state.probeVyMs < -0.02 ? '向下振动 (v_y < 0)' : '速度为零';
    return [
      {
        id: 'wave-equation',
        label: '横波传播与波速公式',
        latex: 'v = \\frac{\\lambda}{T},\\quad y(x,t) = A\\sin\\!\\left[\\frac{2\\pi}{T}\\!\\left(t \\mp \\frac{x}{v}\\right)\\right]',
        substitutedLatex: `v = \\frac{${params.wavelengthM.toFixed(1)}}{${params.periodS.toFixed(1)}} = ${state.waveSpeedMs.toFixed(2)}\\,\\text{m/s},\\quad \\text{方向：}${params.direction === 'right' ? '向右 (+x)' : '向左 (-x)'}`,
      },
      {
        id: 'particle-vibration',
        label: '质点只上下振动不随波迁移',
        latex: 'x_P \\equiv \\text{const},\\quad y_P = A\\sin(\\omega \\tau_P)',
        substitutedLatex: `x_{P${Math.round(params.probeIndex)}} = ${state.probeXM.toFixed(2)}\\,\\text{m},\\quad y_P = ${state.probeYM.toFixed(2)}\\,\\text{m}\\ (${slopeSign})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const pts = state.particles.map((p) => ({ x: ropeWorldX(p.xM), y: ROPE_CENTER_Y + p.yM * AMP_SCALE }));
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.8 },
      title: '横波形成与 y-x / y-t 双图对比',
      primitives: [
        { kind: 'line', x1: ROPE_LEFT_X, y1: ROPE_CENTER_Y, x2: ROPE_LEFT_X + ROPE_SPAN_WORLD, y2: ROPE_CENTER_Y, dashed: true },
        { kind: 'polyline', points: pts },
        { kind: 'circle', cx: ropeWorldX(state.probeXM), cy: ROPE_CENTER_Y + state.probeYM * AMP_SCALE, r: 0.08, fill: true },
        { kind: 'rect', x: -2.55, y: -1.45, width: 2.4, height: 1.45 },
        { kind: 'rect', x: 0.15, y: -1.45, width: 2.4, height: 1.45 },
        {
          kind: 'text',
          x: 0,
          y: 1.62,
          text: `λ=${params.wavelengthM}m, T=${params.periodS}s, v=${state.waveSpeedMs.toFixed(2)}m/s | 追踪 P${Math.round(params.probeIndex)}`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    // 1. 上半部：仪器级弹性波绳与 25 珠链带动装置
    if (activeLayers.has('rope')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(2.68, 0.16, viewport);
      const ropePanel = drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `横波传播：${params.direction === 'right' ? '向右(+x)→' : '←向左(−x)'} · v=λ/T=${state.waveSpeedMs.toFixed(2)} m/s（质点不随波迁移）`,
        isPaper,
        viewport
      );

      ctx.save();
      // 平衡位置水平基准虚线与左右固定立柱
      const eqL = worldToScreen(ROPE_LEFT_X, ROPE_CENTER_Y, viewport);
      const eqR = worldToScreen(ROPE_LEFT_X + ROPE_SPAN_WORLD, ROPE_CENTER_Y, viewport);
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.45)' : 'rgba(148,163,184,0.36)';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(eqL.x, eqL.y);
      ctx.lineTo(eqR.x, eqR.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 追踪质点金属竖向导槽（强调“上下振动不迁移”）
      const probeColTop = worldToScreen(ropeWorldX(state.probeXM), ROPE_CENTER_Y + 0.54, viewport);
      const probeColBot = worldToScreen(ropeWorldX(state.probeXM), ROPE_CENTER_Y - 0.54, viewport);
      ctx.fillStyle = isPaper ? 'rgba(225,29,72,0.1)' : 'rgba(251,113,133,0.14)';
      ctx.strokeStyle = isPaper ? 'rgba(190,18,60,0.45)' : 'rgba(251,113,133,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(probeColTop.x - 5, probeColTop.y, 10, probeColBot.y - probeColTop.y, 5);
      ctx.fill();
      ctx.stroke();

      // 因果起振波前扫描线（标注置底部且与标题/P 质点错开）
      if (params.causalStartup && state.wavefrontDistM < WAVE_SPAN_M) {
        const wfTopRaw = worldToScreen(ropeWorldX(state.wavefrontXM), ROPE_CENTER_Y + 0.5, viewport);
        const wfBot = worldToScreen(ropeWorldX(state.wavefrontXM), ROPE_CENTER_Y - 0.5, viewport);
        const wfTopY = Math.max(ropePanel.innerT + 2, wfTopRaw.y);
        const wfBotY = Math.min(boxBR.y - 18, wfBot.y);
        ctx.strokeStyle = accentAmber;
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(wfTopRaw.x, wfTopY);
        ctx.lineTo(wfBot.x, wfBotY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = accentAmber;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('波前', wfBot.x, Math.min(boxBR.y - 14, wfBotY + 3));
      }

      // 弹性波绳柔光外晕 + 亮芯连线
      ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.25)' : 'rgba(56,189,248,0.28)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.particles.forEach((p, idx) => {
        const pt = worldToScreen(ropeWorldX(p.xM), ROPE_CENTER_Y + p.yM * AMP_SCALE, viewport);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.8;
      ctx.stroke();

      // 25 个反光珠链质点
      const probeIdx = Math.max(1, Math.min(20, Math.round(params.probeIndex)));
      for (const p of state.particles) {
        const pt = worldToScreen(ropeWorldX(p.xM), ROPE_CENTER_Y + p.yM * AMP_SCALE, viewport);
        const isProbe = p.index === probeIdx;
        const isSource = (params.direction === 'right' && p.index === 0) || (params.direction === 'left' && p.index === WAVE_PARTICLE_COUNT - 1);
        const r = isProbe ? 7.5 : isSource ? 6.5 : 4.2;

        ctx.fillStyle = isProbe
          ? accentRose
          : isSource
            ? accentAmber
            : p.started
              ? accentBlue
              : muted;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
        ctx.fill();

        if (isProbe || isSource) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.55)';
          ctx.beginPath();
          ctx.arc(pt.x - r * 0.28, pt.y - r * 0.28, r * 0.32, 0, Math.PI * 2);
          ctx.fill();
        }

        if (isProbe) {
          ctx.fillStyle = accentRose;
          ctx.font = labFont(10.5, viewport, 700, true);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.fillText(`P${probeIdx}`, pt.x, probeColBot.y + 3);

          if (p.started && Math.abs(p.vyMs) > 0.04) {
            const arrowLen = clamp((p.vyMs / Math.max(0.1, params.amplitudeM * ((2 * Math.PI) / params.periodS))) * 38, -40, 40);
            drawCrispVector(
              ctx,
              pt.x,
              pt.y,
              pt.x,
              pt.y - arrowLen,
              accentGreen,
              p.vyMs > 0 ? 'v_质 ↑' : 'v_质 ↓',
              isPaper,
              viewport,
              p.vyMs > 0 ? -16 : 16
            );
          }
        }
      }
      ctx.restore();
    }

    // 2. 下半部：左侧仪器级波形图 y-x 与右侧仪器级振动图 y-t 并排对比
    if (activeLayers.has('dual-plots')) {
      const omega = (2 * Math.PI) / Math.max(0.2, params.periodS);
      const kWave = (2 * Math.PI) / Math.max(0.2, params.wavelengthM);
      const dirSign = params.direction === 'right' ? 1 : -1;

      // 左子图：y-x 波形图（冻结当前时刻 t 的全空间分布）
      {
        const pTL = worldToScreen(-2.68, 0.04, viewport);
        const pBR = worldToScreen(-0.08, -1.52, viewport);
        const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
          ctx,
          pTL.x,
          pTL.y,
          pBR.x - pTL.x,
          pBR.y - pTL.y,
          `波形图 y - x（定格 t = ${state.t.toFixed(2)}s 全空间分布）`,
          isPaper,
          viewport
        );

        ctx.save();
        const ox = innerL;
        const cy = (innerT + innerB) * 0.5;
        const pw = Math.max(40, innerR - ox);
        const ampPx = Math.max(24, (innerB - innerT) * 0.42);

        // 网格线与振幅刻度 +A / 0 / -A
        ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
        ctx.lineWidth = 1;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.fillStyle = muted;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (const [f, lbl] of [[1, '+A'], [0, '0'], [-1, '−A']] as const) {
          const gy = cy - f * ampPx;
          ctx.beginPath();
          ctx.moveTo(ox, gy);
          ctx.lineTo(ox + pw, gy);
          ctx.stroke();
          ctx.fillText(lbl, ox - 6, gy);
        }

        // 主坐标轴
        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, innerT - 2);
        ctx.lineTo(ox, innerB + 2);
        ctx.moveTo(ox, cy);
        ctx.lineTo(ox + pw + 3, cy);
        ctx.stroke();

        // 波形曲线
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) {
          const xM = (i / 80) * WAVE_SPAN_M;
          let yVal = 0;
          if (params.causalStartup) {
            const distFromSrc = params.direction === 'right' ? xM : WAVE_SPAN_M - xM;
            const tau = state.t - distFromSrc / state.waveSpeedMs;
            yVal = tau >= 0 ? params.amplitudeM * Math.sin(omega * tau) : 0;
          } else {
            yVal = params.amplitudeM * Math.sin(kWave * xM - dirSign * omega * state.t);
          }
          const px = ox + (xM / WAVE_SPAN_M) * pw;
          const py = cy - (yVal / Math.max(0.2, params.amplitudeM)) * ampPx;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // 标注追踪质点在 y-x 上的当前瞬时点
        const probePx = ox + (state.probeXM / WAVE_SPAN_M) * pw;
        const probePy = cy - (state.probeYM / Math.max(0.2, params.amplitudeM)) * ampPx;
        ctx.fillStyle = accentRose;
        ctx.beginPath();
        ctx.arc(probePx, probePy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = accentBlue;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(`λ=${params.wavelengthM.toFixed(1)}m · x(0→${WAVE_SPAN_M.toFixed(0)}m)`, ox + pw, innerB - Math.round(6 * fScale));
        ctx.restore();
      }

      // 右子图：y-t 振动图（追踪质点 P 随时间 t 演化）
      {
        const pTL = worldToScreen(0.08, 0.04, viewport);
        const pBR = worldToScreen(2.68, -1.52, viewport);
        const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
          ctx,
          pTL.x,
          pTL.y,
          pBR.x - pTL.x,
          pBR.y - pTL.y,
          `振动图 y - t（质点 P${Math.round(params.probeIndex)} 在 x=${state.probeXM.toFixed(2)}m）`,
          isPaper,
          viewport
        );

        ctx.save();
        const ox = innerL;
        const cy = (innerT + innerB) * 0.5;
        const pw = Math.max(40, innerR - ox);
        const ampPx = Math.max(24, (innerB - innerT) * 0.42);
        const distFromSrc = params.direction === 'right' ? state.probeXM : WAVE_SPAN_M - state.probeXM;
        const tDelay = distFromSrc / state.waveSpeedMs;
        const tSpan = params.causalStartup
          ? Math.max(params.periodS * 2.2, tDelay + params.periodS * 1.6, 3.0)
          : Math.max(params.periodS * 2.2, 3.0);
        const tWinStart = Math.max(0, state.t - tSpan * 0.72);

        ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
        ctx.lineWidth = 1;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.fillStyle = muted;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (const [f, lbl] of [[1, '+A'], [0, '0'], [-1, '−A']] as const) {
          const gy = cy - f * ampPx;
          ctx.beginPath();
          ctx.moveTo(ox, gy);
          ctx.lineTo(ox + pw, gy);
          ctx.stroke();
          ctx.fillText(lbl, ox - 6, gy);
        }

        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, innerT - 2);
        ctx.lineTo(ox, innerB + 2);
        ctx.moveTo(ox, cy);
        ctx.lineTo(ox + pw + 3, cy);
        ctx.stroke();

        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let i = 0; i <= 80; i++) {
          const tt = tWinStart + (i / 80) * tSpan;
          let yVal = 0;
          if (params.causalStartup) {
            const tau = tt - tDelay;
            yVal = tau >= 0 ? params.amplitudeM * Math.sin(omega * tau) : 0;
          } else {
            yVal = params.amplitudeM * Math.sin(kWave * state.probeXM - dirSign * omega * tt);
          }
          const px = ox + ((tt - tWinStart) / tSpan) * pw;
          const py = cy - (yVal / Math.max(0.2, params.amplitudeM)) * ampPx;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        const curPx = ox + ((state.t - tWinStart) / tSpan) * pw;
        const curPy = cy - (state.probeYM / Math.max(0.2, params.amplitudeM)) * ampPx;
        ctx.fillStyle = accentRose;
        ctx.beginPath();
        ctx.arc(curPx, curPy, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.fillStyle = accentRose;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(`T=${params.periodS.toFixed(2)}s · t (s)`, ox + pw, innerB - Math.round(6 * fScale));
        ctx.restore();
      }
    }
  },
};
export default waveFormationPlugin;
