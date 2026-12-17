import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  selfInductanceEngine,
  type SelfInductanceParams,
  type SelfInductanceState,
} from './engine.js';
import { selfInductancePresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const selfInductancePlugin: SimulationPluginV2<SelfInductanceParams, SelfInductanceState> = {
  meta: {
    id: 'tb-x2-self-inductance',
    title: '通电自感与断电自感闪亮实验',
    textbookRef: '人教版 选择性必修二 第二章 第4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验类型',
      defaultValue: 'power-off',
      options: [
        { label: '通电自感（A₂先亮，A₁渐亮）', value: 'power-on' },
        { label: '断电自感（闪亮条件 R_L < R_A）', value: 'power-off' },
      ],
    },
    {
      key: 'emfV',
      kind: 'number',
      label: '电源电动势 E',
      unit: 'V',
      min: 3,
      max: 12,
      step: 1,
      defaultValue: 6,
    },
    {
      key: 'inductanceH',
      kind: 'number',
      label: '自感系数 L',
      unit: 'H',
      min: 0.2,
      max: 4.5,
      step: 0.2,
      defaultValue: 2.4,
    },
    {
      key: 'coilROhm',
      kind: 'number',
      label: '线圈直流电阻 R_L',
      unit: 'Ω',
      min: 2,
      max: 30,
      step: 1,
      defaultValue: 4,
    },
    {
      key: 'bulbROhm',
      kind: 'number',
      label: '灯泡电阻 R_A',
      unit: 'Ω',
      min: 4,
      max: 30,
      step: 1,
      defaultValue: 16,
    },
    {
      key: 'switchOffTimeS',
      kind: 'number',
      label: '断电时刻 t_off',
      unit: 's',
      min: 0.4,
      max: 2.0,
      step: 0.2,
      defaultValue: 0.8,
    },
  ],

  presets: selfInductancePresets,

  layers: [
    { id: 'circuit', label: '电感与灯泡电路', defaultVisible: true },
    { id: 'waveform', label: '实时电流 I-t 曲线图', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'bulbACurrentA', label: '灯泡电流 I_A', unit: 'A', color: '#fbbf24' },
    { key: 'coilCurrentA', label: '电感电流 I_L', unit: 'A', color: '#38bdf8' },
    { key: 'selfEmfV', label: '自感电动势 E_自', unit: 'V', color: '#fb7185' },
    { key: 'flashRatio', label: '相对稳态亮度比', unit: '倍', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.72, minY: -1.65, maxY: 1.62 }),

  engine: selfInductanceEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const x = -2.3 + clamp((params.coilROhm - 2) / 28, 0, 1) * 1.9;
    return [
      {
        id: 'drag-coil-r',
        label: `线圈内阻 R_L=${params.coilROhm}Ω`,
        position: { x, y: -1.42 },
        origin: { x: -2.3, y: -1.42 },
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.3) / 1.9, 0, 1);
          return { coilROhm: clamp(Math.round(2 + f * 28), 2, 30) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'power-on') {
      return [
        {
          id: 'self-on',
          label: '通电自感电流指数增长',
          latex: 'I_1(t) = I_{\\text{稳}}(1 - e^{-t/\\tau}),\\quad \\tau = \\frac{L}{R_L + R_A}',
          substitutedLatex: `\\tau = ${state.tauS.toFixed(2)}\\,\\text{s},\\quad I_1 = ${state.bulbACurrentA.toFixed(2)}\\,\\text{A},\\quad I_2 = ${state.bulb2CurrentA.toFixed(2)}\\,\\text{A}`,
        },
      ];
    }
    const willFlash = params.coilROhm < params.bulbROhm;
    return [
      {
        id: 'self-off',
        label: '断电自感闪亮判据（I_L0 > I_A0 ⇔ R_L < R_A）',
        latex: 'I_A(t) = -I_{L0} e^{-(t-t_0)/\\tau},\\quad \\frac{I_{L0}}{I_{A0}} = \\frac{R_A}{R_L}',
        substitutedLatex: `\\frac{R_A}{R_L} = ${(params.bulbROhm / params.coilROhm).toFixed(2)}\\ (${willFlash ? '\\text{闪亮}' : '\\text{不闪亮}'}),\\quad I_A = ${state.bulbACurrentA.toFixed(2)}\\,\\text{A}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '通电与断电自感实验图',
      primitives: [
        { kind: 'rect', x: -2.4, y: -1.1, width: 2.2, height: 2.2 },
        { kind: 'rect', x: 0.1, y: -1.1, width: 2.3, height: 2.2 },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `mode=${params.mode} | L=${params.inductanceH}H | RL=${params.coilROhm}Ω | RA=${params.bulbROhm}Ω | IA=${state.bulbACurrentA.toFixed(2)}A`,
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

    // 1. 左侧电路与发光灯泡
    if (activeLayers.has('circuit')) {
      const boxTL = worldToScreen(-2.6, 1.5, viewport);
      const boxBR = worldToScreen(-0.15, -1.12, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const drawBulb = (wx: number, wy: number, label: string, currentA: number, refSteadyA: number) => {
        const pt = worldToScreen(wx, wy, viewport);
        const rel = clamp(Math.abs(currentA) / Math.max(0.05, refSteadyA), 0, 2.5);
        const glowR = 16 + rel * 18;
        ctx.save();
        if (rel > 0.03) {
          const g = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, glowR);
          g.addColorStop(0, `rgba(250, 204, 21, ${clamp(0.45 * rel, 0.15, 0.95)})`);
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rel > 1.25 ? '#fef08a' : rel > 0.2 ? '#facc15' : isPaper ? '#e2e8f0' : '#334155';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${label} (${currentA.toFixed(2)}A)`, pt.x, pt.y + 30);
        ctx.restore();
      };

      const iRefA = params.emfV / (params.mode === 'power-on' ? params.coilROhm + params.bulbROhm : params.bulbROhm);
      drawBulb(-1.85, 0.55, params.mode === 'power-on' ? 'A₁(串电感)' : '灯泡 A', state.bulbACurrentA, iRefA);

      if (params.mode === 'power-on') {
        drawBulb(-0.85, 0.55, 'A₂(纯电阻)', state.bulb2CurrentA, iRefA);
      } else {
        // 绘制带铁芯电感 L
        const lTL = worldToScreen(-1.18, 0.72, viewport);
        const lBR = worldToScreen(-0.48, 0.38, viewport);
        ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.22)';
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.2;
        ctx.fillRect(lTL.x, lTL.y, lBR.x - lTL.x, lBR.y - lTL.y);
        ctx.strokeRect(lTL.x, lTL.y, lBR.x - lTL.x, lBR.y - lTL.y);
        ctx.fillStyle = ink;
        ctx.font = '700 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`L=${params.inductanceH}H`, (lTL.x + lBR.x) / 2, (lTL.y + lBR.y) / 2);
        ctx.fillText(`I_L=${state.coilCurrentA.toFixed(2)}A`, (lTL.x + lBR.x) / 2, lBR.y + 18);
      }

      // 状态结论
      const stPt = worldToScreen(-1.38, -0.58, viewport);
      const willFlash = params.coilROhm < params.bulbROhm;
      ctx.fillStyle = params.mode === 'power-off' && state.switchOpened && state.flashRatio > 1.15 ? '#fb7185' : ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        params.mode === 'power-on'
          ? '通电自感：A₂立刻亮，A₁渐亮'
          : state.switchOpened
            ? willFlash
              ? `开关已断！I_A反向闪亮 (${state.flashRatio.toFixed(1)}×功率)`
              : '开关已断！R_L ≥ R_A，直接渐灭不闪亮'
            : `开关闭合稳态中（将于 t=${params.switchOffTimeS.toFixed(1)}s 断开）`,
        stPt.x,
        stPt.y
      );
      ctx.restore();
    }

    // 2. 右侧实时 I_A(t) 与 I_L(t) 波形图
    if (activeLayers.has('waveform')) {
      const wTL = worldToScreen(0.1, 1.5, viewport);
      const wBR = worldToScreen(2.6, -1.12, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(wTL.x, wTL.y, wBR.x - wTL.x, wBR.y - wTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = wTL.x + 34;
      const oy = params.mode === 'power-off' ? (wTL.y + wBR.y) * 0.56 : wBR.y - 32;
      const pw = wBR.x - wTL.x - 50;
      const halfH = params.mode === 'power-off' ? (wBR.y - wTL.y) * 0.34 : wBR.y - wTL.y - 64;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, wTL.y + 30);
      ctx.lineTo(ox, wBR.y - 20);
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const tMax = 4.5;
      const iMax = Math.max(params.emfV / Math.min(params.coilROhm, params.bulbROhm), 0.5) * 1.15;

      // 绘制 I_A(t) 完整理论曲线（黄色）
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const tt = (tMax * i) / 120;
        const sSample = selfInductanceEngine.step(selfInductanceEngine.createInitialState(params), params, tt).nextState;
        const px = ox + (tt / tMax) * pw;
        const py = oy - (sSample.bulbACurrentA / iMax) * halfH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 当前时刻扫描点
      const curX = ox + (state.t / tMax) * pw;
      const curY = oy - (state.bulbACurrentA / iMax) * halfH;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('灯泡电流 I_A(t) 实时波形（含断电反向突跳）', wTL.x + 14, wTL.y + 18);
      ctx.restore();
    }
  },
};
