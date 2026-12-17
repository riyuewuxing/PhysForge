import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  inductorCapacitorAcEngine,
  type InductorCapacitorAcParams,
  type InductorCapacitorAcState,
} from './engine.js';
import { inductorCapacitorAcPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const inductorCapacitorAcPlugin: SimulationPluginV2<
  InductorCapacitorAcParams,
  InductorCapacitorAcState
> = {
  meta: {
    id: 'tb-x2-inductor-capacitor-ac',
    title: '电感器与电容器对交变电流的阻碍作用',
    textbookRef: '人教版 选择性必修二 第三章 第5节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'sourceType',
      kind: 'select',
      label: '电源类型',
      defaultValue: 'ac',
      options: [
        { label: '交变电源 AC（可调频率 f）', value: 'ac' },
        { label: '直流电源 DC（f = 0）', value: 'dc' },
      ],
    },
    {
      key: 'freqHz',
      kind: 'number',
      label: '交流频率 f',
      unit: 'Hz',
      min: 10,
      max: 400,
      step: 5,
      defaultValue: 63,
    },
    {
      key: 'voltageV',
      kind: 'number',
      label: '电源电压有效值 U',
      unit: 'V',
      min: 6,
      max: 24,
      step: 1,
      defaultValue: 12,
    },
    {
      key: 'inductanceMh',
      kind: 'number',
      label: '电感量 L',
      unit: 'mH',
      min: 10,
      max: 200,
      step: 10,
      defaultValue: 80,
    },
    {
      key: 'capacitanceUf',
      kind: 'number',
      label: '电容量 C',
      unit: 'μF',
      min: 10,
      max: 200,
      step: 10,
      defaultValue: 80,
    },
    {
      key: 'bulbROhm',
      kind: 'number',
      label: '三盏相同灯泡阻值 R',
      unit: 'Ω',
      min: 10,
      max: 50,
      step: 5,
      defaultValue: 20,
    },
  ],

  presets: inductorCapacitorAcPresets,

  layers: [
    { id: 'branches', label: '三并联支路灯泡亮度对比', defaultVisible: true },
    { id: 'freq-plot', label: '频率特性曲线 I_L(f) / I_C(f)', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'currentRA', label: '电阻支路 I_R', unit: 'A', color: '#94a3b8' },
    { key: 'currentLA', label: '电感支路 I_L', unit: 'A', color: '#38bdf8' },
    { key: 'currentCA', label: '电容支路 I_C', unit: 'A', color: '#4ade80' },
    { key: 'xlOhm', label: '感抗 X_L', unit: 'Ω', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.72, minY: -1.65, maxY: 1.67 }),

  engine: inductorCapacitorAcEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const frac = clamp((params.freqHz - 10) / 390, 0, 1);
    const x = 0.25 + frac * 2.15;
    return [
      {
        id: 'drag-frequency',
        label: `频率 f=${params.freqHz}Hz`,
        position: { x, y: -1.42 },
        origin: { x: 0.25, y: -1.42 },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - 0.25) / 2.15, 0, 1);
          const nextHz = clamp(Math.round((10 + f * 390) / 5) * 5, 10, 400);
          return { sourceType: 'ac', freqHz: nextHz };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.sourceType === 'dc') {
      return [
        {
          id: 'dc-rule',
          label: '直流电源特性（通直流、隔直流）',
          latex: 'X_L = 0\\ (\\text{通直流}),\\quad X_C \\to \\infty\\ (\\text{隔直流})',
          substitutedLatex: `I_L = ${state.currentLA.toFixed(2)}\\,\\text{A},\\quad I_C = 0.00\\,\\text{A}`,
        },
      ];
    }
    return [
      {
        id: 'reactance-def',
        label: '感抗与容抗随频率变化规律',
        latex: 'X_L = 2\\pi f L,\\quad X_C = \\frac{1}{2\\pi f C}',
        substitutedLatex: `X_L = ${state.xlOhm.toFixed(1)}\\,\\Omega,\\quad X_C = ${state.xcOhm.toFixed(1)}\\,\\Omega\\quad (f=${params.freqHz}\\,\\text{Hz})`,
      },
      {
        id: 'branch-currents',
        label: '三支路电流有效值对比',
        latex: 'I_L = \\frac{U}{\\sqrt{R^2 + X_L^2}},\\quad I_C = \\frac{U}{\\sqrt{R^2 + X_C^2}}',
        substitutedLatex: `I_R=${state.currentRA.toFixed(2)}\\,\\text{A},\\quad I_L=${state.currentLA.toFixed(2)}\\,\\text{A},\\quad I_C=${state.currentCA.toFixed(2)}\\,\\text{A}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '电感与电容对交变电流的阻碍作用',
      primitives: [
        { kind: 'rect', x: -2.5, y: -1.1, width: 2.4, height: 2.4 },
        { kind: 'rect', x: 0.15, y: -1.1, width: 2.4, height: 2.4 },
        {
          kind: 'text',
          x: 0,
          y: 1.55,
          text: `${params.sourceType.toUpperCase()} f=${params.freqHz}Hz | XL=${state.xlOhm.toFixed(1)}Ω | XC=${state.xcOhm > 1e4 ? '∞' : state.xcOhm.toFixed(1) + 'Ω'}`,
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

    // 1. 左侧三并联支路灯泡实时亮度对比
    if (activeLayers.has('branches')) {
      const boxTL = worldToScreen(-2.6, 1.55, viewport);
      const boxBR = worldToScreen(-0.1, -1.1, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        params.sourceType === 'dc' ? '直流电源 DC：通直流 / 隔直流' : `交变电源 AC (f = ${params.freqHz} Hz)：三支路亮度对比`,
        (boxTL.x + boxBR.x) / 2,
        boxTL.y + 18
      );

      const branches = [
        { x: -2.1, tag: '纯电阻 R', elem: 'R', cur: state.currentRA, col: '#94a3b8' },
        { x: -1.35, tag: '电感 L', elem: `X_L=${state.xlOhm.toFixed(0)}Ω`, cur: state.currentLA, col: '#38bdf8' },
        {
          x: -0.6,
          tag: '电容 C',
          elem: params.sourceType === 'dc' ? 'X_C=∞' : `X_C=${state.xcOhm.toFixed(0)}Ω`,
          cur: state.currentCA,
          col: '#4ade80',
        },
      ];

      const iMaxRef = Math.max(0.1, state.currentRA);
      for (const b of branches) {
        const top = worldToScreen(b.x, 1.05, viewport);
        const bulb = worldToScreen(b.x, 0.35, viewport);
        const elem = worldToScreen(b.x, -0.45, viewport);
        const bot = worldToScreen(b.x, -0.92, viewport);

        ctx.strokeStyle = b.col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(bot.x, bot.y);
        ctx.stroke();

        // 灯泡光晕与亮度
        const rel = clamp(b.cur / iMaxRef, 0, 1);
        if (rel > 0.03) {
          const glowR = 14 + rel * 24;
          const g = ctx.createRadialGradient(bulb.x, bulb.y, 3, bulb.x, bulb.y, glowR);
          g.addColorStop(0, `rgba(250, 204, 21, ${0.25 + rel * 0.7})`);
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(bulb.x, bulb.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = rel > 0.1 ? `rgba(250, 204, 21, ${0.2 + rel * 0.8})` : isPaper ? '#e2e8f0' : '#334155';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bulb.x, bulb.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 元件标签框
        ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
        ctx.strokeStyle = b.col;
        ctx.lineWidth = 1.8;
        ctx.fillRect(elem.x - 32, elem.y - 13, 64, 26);
        ctx.strokeRect(elem.x - 32, elem.y - 13, 64, 26);
        ctx.fillStyle = ink;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.elem, elem.x, elem.y);

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.fillText(b.tag, top.x, top.y - 10);
        ctx.fillStyle = b.col;
        ctx.font = '600 11px ui-monospace, monospace';
        ctx.fillText(`${b.cur.toFixed(2)}A`, bot.x, bot.y + 12);
      }
      ctx.restore();
    }

    // 2. 右侧频率响应曲线 I_L(f) vs I_C(f)
    if (activeLayers.has('freq-plot')) {
      const pTL = worldToScreen(0.15, 1.55, viewport);
      const pBR = worldToScreen(2.6, -1.1, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 36;
      const oy = pBR.y - 30;
      const pw = pBR.x - pTL.x - 52;
      const ph = pBR.y - pTL.y - 60;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const fMax = 400;
      const iMax = Math.max(0.1, state.currentRA) * 1.1;
      const L = params.inductanceMh * 1e-3;
      const C = params.capacitanceUf * 1e-6;

      // 电感通低阻高曲线（蓝色）
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const ff = 5 + ((fMax - 5) * i) / 80;
        const xl = 2 * Math.PI * ff * L;
        const ii = params.voltageV / Math.hypot(params.bulbROhm, xl);
        const px = ox + (ff / fMax) * pw;
        const py = oy - (ii / iMax) * ph;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 电容通高阻低曲线（绿色）
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const ff = 5 + ((fMax - 5) * i) / 80;
        const xc = 1 / (2 * Math.PI * ff * C);
        const ii = params.voltageV / Math.hypot(params.bulbROhm, xc);
        const px = ox + (ff / fMax) * pw;
        const py = oy - (ii / iMax) * ph;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 当前频率竖线标记
      if (params.sourceType === 'ac') {
        const fx = ox + (clamp(params.freqHz, 0, fMax) / fMax) * pw;
        ctx.strokeStyle = '#fbbf24';
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(fx, oy - ph);
        ctx.lineTo(fx, oy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('电流-频率特性：蓝=电感(通低阻高) · 绿=电容(通高阻低)', pTL.x + 12, pTL.y + 18);
      ctx.restore();
    }
  },
};
