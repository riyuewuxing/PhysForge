import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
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

  getControlHandles(state, params): ControlHandle[] {
    const px = ropeWorldX(state.probeXM);
    const py = ROPE_CENTER_Y + state.probeYM * AMP_SCALE;
    return [
      {
        id: 'drag-probe-particle',
        label: `追踪质点 P${Math.round(params.probeIndex)} (x=${state.probeXM.toFixed(2)}m)`,
        position: { x: px, y: py },
        origin: { x: px, y: ROPE_CENTER_Y },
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
        label: `振幅 A = ${params.amplitudeM.toFixed(2)} m`,
        position: { x: ROPE_LEFT_X - 0.16, y: ROPE_CENTER_Y + params.amplitudeM * AMP_SCALE },
        origin: { x: ROPE_LEFT_X - 0.16, y: ROPE_CENTER_Y },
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    // 1. 上半部：波绳与 25 质点带动链
    if (activeLayers.has('rope')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(2.68, 0.16, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      // 平衡位置水平虚线
      const eqL = worldToScreen(ROPE_LEFT_X, ROPE_CENTER_Y, viewport);
      const eqR = worldToScreen(ROPE_LEFT_X + ROPE_SPAN_WORLD, ROPE_CENTER_Y, viewport);
      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(eqL.x, eqL.y);
      ctx.lineTo(eqR.x, eqR.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 追踪质点垂直导槽虚线（证明只上下振动不随波迁移）
      const probeColTop = worldToScreen(ropeWorldX(state.probeXM), ROPE_CENTER_Y + 0.62, viewport);
      const probeColBot = worldToScreen(ropeWorldX(state.probeXM), ROPE_CENTER_Y - 0.62, viewport);
      ctx.strokeStyle = 'rgba(251,113,133,0.45)';
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(probeColTop.x, probeColTop.y);
      ctx.lineTo(probeColBot.x, probeColBot.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 波前垂直虚线（仅因果模式且波前在绳内时突出标记）
      if (params.causalStartup && state.wavefrontDistM < WAVE_SPAN_M) {
        const wfTop = worldToScreen(ropeWorldX(state.wavefrontXM), ROPE_CENTER_Y + 0.58, viewport);
        const wfBot = worldToScreen(ropeWorldX(state.wavefrontXM), ROPE_CENTER_Y - 0.58, viewport);
        ctx.strokeStyle = '#fbbf24';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(wfTop.x, wfTop.y);
        ctx.lineTo(wfBot.x, wfBot.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = isPaper ? '#b45309' : '#fbbf24';
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('波前', wfTop.x, wfTop.y - 8);
      }

      // 连续波绳连线
      ctx.strokeStyle = isPaper ? '#0284c7' : '#38bdf8';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      state.particles.forEach((p, idx) => {
        const pt = worldToScreen(ropeWorldX(p.xM), ROPE_CENTER_Y + p.yM * AMP_SCALE, viewport);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();

      // 25 个质点圆点
      const probeIdx = Math.max(1, Math.min(20, Math.round(params.probeIndex)));
      for (const p of state.particles) {
        const pt = worldToScreen(ropeWorldX(p.xM), ROPE_CENTER_Y + p.yM * AMP_SCALE, viewport);
        const isProbe = p.index === probeIdx;
        const isSource = (params.direction === 'right' && p.index === 0) || (params.direction === 'left' && p.index === WAVE_PARTICLE_COUNT - 1);
        ctx.fillStyle = isProbe
          ? '#fb7185'
          : isSource
            ? '#fbbf24'
            : p.started
              ? (isPaper ? '#0369a1' : '#7dd3fc')
              : muted;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isProbe ? 6.5 : isSource ? 5.5 : 3.6, 0, Math.PI * 2);
        ctx.fill();

        if (isProbe && p.started && Math.abs(p.vyMs) > 0.04) {
          const arrowLen = clamp((p.vyMs / Math.max(0.1, params.amplitudeM * ((2 * Math.PI) / params.periodS))) * 34, -36, 36);
          drawArrow(ctx, pt.x, pt.y, pt.x, pt.y - arrowLen, isPaper ? '#15803d' : '#4ade80', 2.4);
          ctx.fillStyle = isPaper ? '#15803d' : '#4ade80';
          ctx.font = '700 10px system-ui, sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(p.vyMs > 0 ? 'v_质 ↑' : 'v_质 ↓', pt.x + 9, pt.y - arrowLen * 0.55);
        }
      }

      // 传播方向箭头与标题
      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(
        `横波传播：${params.direction === 'right' ? '向右 (+x) →' : '← 向左 (−x)'}   v = λ/T = ${state.waveSpeedMs.toFixed(2)} m/s   （质点只上下振动、绝不迁移）`,
        boxTL.x + 14,
        boxTL.y + 18
      );
      ctx.restore();
    }

    // 2. 下半部：左侧波形图 y-x 与右侧振动图 y-t 并排对比
    if (activeLayers.has('dual-plots')) {
      const omega = (2 * Math.PI) / Math.max(0.2, params.periodS);
      const kWave = (2 * Math.PI) / Math.max(0.2, params.wavelengthM);
      const dirSign = params.direction === 'right' ? 1 : -1;

      // 左子图：y-x 波形图（冻结当前时刻 t 的全空间分布）
      {
        const pTL = worldToScreen(-2.68, 0.04, viewport);
        const pBR = worldToScreen(-0.08, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
        ctx.fill();
        ctx.stroke();

        const ox = pTL.x + 34;
        const cy = (pTL.y + pBR.y) / 2 + 6;
        const pw = pBR.x - pTL.x - 50;
        const ampPx = (pBR.y - pTL.y) * 0.28;

        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, pTL.y + 32);
        ctx.lineTo(ox, pBR.y - 18);
        ctx.moveTo(ox, cy);
        ctx.lineTo(ox + pw, cy);
        ctx.stroke();

        ctx.strokeStyle = isPaper ? '#0284c7' : '#38bdf8';
        ctx.lineWidth = 2.2;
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
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(probePx, probePy, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`波形图 y-x（某时刻 t=${state.t.toFixed(2)}s 全空间分布）`, pTL.x + 12, pTL.y + 18);
        ctx.fillStyle = muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(`x (0→${WAVE_SPAN_M.toFixed(0)}m)`, ox + pw - 62, cy + 14);
        ctx.restore();
      }

      // 右子图：y-t 振动图（追踪质点 P 随时间 t 演化）
      {
        const pTL = worldToScreen(0.08, 0.04, viewport);
        const pBR = worldToScreen(2.68, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
        ctx.fill();
        ctx.stroke();

        const ox = pTL.x + 34;
        const cy = (pTL.y + pBR.y) / 2 + 6;
        const pw = pBR.x - pTL.x - 50;
        const ampPx = (pBR.y - pTL.y) * 0.28;
        const distFromSrc = params.direction === 'right' ? state.probeXM : WAVE_SPAN_M - state.probeXM;
        const tDelay = distFromSrc / state.waveSpeedMs;
        const tSpan = params.causalStartup
          ? Math.max(params.periodS * 2.2, tDelay + params.periodS * 1.6, 3.0)
          : Math.max(params.periodS * 2.2, 3.0);
        const tWinStart = Math.max(0, state.t - tSpan * 0.72);

        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, pTL.y + 32);
        ctx.lineTo(ox, pBR.y - 18);
        ctx.moveTo(ox, cy);
        ctx.lineTo(ox + pw, cy);
        ctx.stroke();

        ctx.strokeStyle = '#fb7185';
        ctx.lineWidth = 2.2;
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
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.arc(curPx, curPy, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(`振动图 y-t（质点 P${Math.round(params.probeIndex)} 在 x=${state.probeXM.toFixed(2)}m 的时间过程）`, pTL.x + 12, pTL.y + 18);
        ctx.fillStyle = muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText('t (s)', ox + pw - 34, cy + 14);
        ctx.restore();
      }
    }
  },
};
