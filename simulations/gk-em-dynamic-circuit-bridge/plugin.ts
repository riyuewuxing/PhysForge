import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  dynamicCircuitBridgeEngine,
  type DynamicCircuitBridgeParams,
  type DynamicCircuitBridgeState,
} from './engine.js';
import { dynamicCircuitBridgePresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const dynamicCircuitBridgePlugin: SimulationPluginV2<
  DynamicCircuitBridgeParams,
  DynamicCircuitBridgeState
> = {
  meta: {
    id: 'gk-em-dynamic-circuit-bridge',
    title: '含容直流桥式电路与惠斯通电桥平衡专题',
    textbookRef: '人教版 必修第三册 第十二章 高考核心专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '高三一轮',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '桥臂中间元件',
      defaultValue: 'rc-bridge',
      options: [
        { label: '跨接电容器 C（极性翻转与电荷量）', value: 'rc-bridge' },
        { label: '惠斯通电桥灵敏检流计 G', value: 'wheatstone' },
      ],
    },
    { key: 'emfV', kind: 'number', label: '电源电动势 E', unit: 'V', min: 3, max: 24, step: 1, defaultValue: 12 },
    { key: 'internalROhm', kind: 'number', label: '电源内阻 r', unit: 'Ω', min: 0.5, max: 8, step: 0.5, defaultValue: 1 },
    { key: 'r1Ohm', kind: 'number', label: '左上电阻 R₁', unit: 'Ω', min: 5, max: 50, step: 5, defaultValue: 10 },
    { key: 'r2Ohm', kind: 'number', label: '左下电阻 R₂', unit: 'Ω', min: 5, max: 50, step: 5, defaultValue: 20 },
    { key: 'r3Ohm', kind: 'number', label: '右上电阻 R₃', unit: 'Ω', min: 5, max: 50, step: 5, defaultValue: 15 },
    { key: 'r4Ohm', kind: 'number', label: '右下可调电阻 R₄', unit: 'Ω', min: 5, max: 60, step: 1, defaultValue: 30 },
    { key: 'capUf', kind: 'number', label: '跨接电容 C', unit: 'μF', min: 10, max: 200, step: 10, defaultValue: 50 },
  ],

  presets: dynamicCircuitBridgePresets,

  layers: [
    { id: 'bridge', label: '菱形电桥与节点电势', defaultVisible: true },
    { id: 'curve', label: 'U_AB(R₄) 极性翻转特性曲线', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'uBridgeV', label: '桥压 U_AB', unit: 'V', color: '#fbbf24' },
    { key: 'capChargeUc', label: '电容电荷 Q', unit: 'μC', color: '#fb7185' },
    { key: 'terminalV', label: '路端电压 U_外', unit: 'V', color: '#38bdf8' },
    { key: 'balanceDelta', label: '平衡判据 R₁R₄-R₂R₃', unit: 'Ω²', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.66, maxX: 2.67, minY: -1.65, maxY: 1.62 }),

  engine: dynamicCircuitBridgeEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const x = 0.25 + clamp((params.r4Ohm - 5) / 55, 0, 1) * 2.15;
    return [
      {
        id: 'drag-r4',
        label: `调 R₄=${params.r4Ohm}Ω`,
        position: { x, y: -1.42 },
        origin: { x: 0.25, y: -1.42 },
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - 0.25) / 2.15, 0, 1);
          return { r4Ohm: clamp(Math.round(5 + f * 55), 5, 60) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const r4Bal = (params.r2Ohm * params.r3Ohm) / params.r1Ohm;
    return [
      {
        id: 'bridge-potential',
        label: '桥路节点电势差与平衡条件',
        latex: 'U_{AB} = U_{\\text{外}}\\left(\\frac{R_2}{R_1+R_2} - \\frac{R_4}{R_3+R_4}\\right),\\quad R_1 R_4 = R_2 R_3',
        substitutedLatex: `U_{AB} = ${state.uBridgeV.toFixed(2)}\\,\\text{V},\\quad R_{4\\text{平}} = ${r4Bal.toFixed(1)}\\,\\Omega`,
      },
      {
        id: 'cap-charge',
        label: '含容稳态电荷量（正负表征极板极性）',
        latex: 'Q = C\\cdot U_{AB}',
        substitutedLatex: `Q = ${params.capUf}\\,\\mu\\text{F}\\times (${state.uBridgeV.toFixed(2)}\\,\\text{V}) = ${state.capChargeUc.toFixed(1)}\\,\\mu\\text{C}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '含容直流桥式电路示意图',
      primitives: [
        { kind: 'line', x1: -1.35, y1: 1.1, x2: -2.15, y2: 0.1 },
        { kind: 'line', x1: -1.35, y1: 1.1, x2: -0.55, y2: 0.1 },
        { kind: 'line', x1: -2.15, y1: 0.1, x2: -1.35, y2: -0.9 },
        { kind: 'line', x1: -0.55, y1: 0.1, x2: -1.35, y2: -0.9 },
        { kind: 'line', x1: -2.15, y1: 0.1, x2: -0.55, y2: 0.1 },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text: `R1=${params.r1Ohm}, R2=${params.r2Ohm}, R3=${params.r3Ohm}, R4=${params.r4Ohm} | U_AB=${state.uBridgeV.toFixed(2)}V | Q=${state.capChargeUc.toFixed(1)}μC`,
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

    if (activeLayers.has('bridge')) {
      const top = worldToScreen(-1.35, 1.25, viewport);
      const left = worldToScreen(-2.3, 0.15, viewport);
      const right = worldToScreen(-0.4, 0.15, viewport);
      const bot = worldToScreen(-1.35, -0.95, viewport);

      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(left.x, left.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.lineTo(right.x, right.y);
      ctx.closePath();
      ctx.stroke();

      // 中间桥臂（电容或检流计）
      const balanced = Math.abs(state.uBridgeV) < 0.05;
      ctx.strokeStyle = balanced ? '#22c55e' : '#fbbf24';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();

      const midX = (left.x + right.x) / 2;
      ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = balanced ? '#22c55e' : '#fb7185';
      ctx.lineWidth = 2.2;
      ctx.fillRect(midX - 38, left.y - 16, 76, 32);
      ctx.strokeRect(midX - 38, left.y - 16, 76, 32);
      ctx.fillStyle = ink;
      ctx.font = '700 11px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(params.mode === 'rc-bridge' ? `C=${params.capUf}μF` : 'G 检流计', midX, left.y);

      // 四电阻标签
      const labels: Array<[number, number, string]> = [
        [(top.x + left.x) / 2 - 22, (top.y + left.y) / 2, `R₁=${params.r1Ohm}Ω`],
        [(bot.x + left.x) / 2 - 22, (bot.y + left.y) / 2, `R₂=${params.r2Ohm}Ω`],
        [(top.x + right.x) / 2 + 24, (top.y + right.y) / 2, `R₃=${params.r3Ohm}Ω`],
        [(bot.x + right.x) / 2 + 24, (bot.y + right.y) / 2, `R₄=${params.r4Ohm}Ω`],
      ];
      ctx.fillStyle = ink;
      for (const [lx, ly, txt] of labels) {
        ctx.fillText(txt, lx, ly);
      }

      // A/B 节点电势与极性
      const phiA = state.iLeftA * params.r2Ohm;
      const phiB = state.iRightA * params.r4Ohm;
      ctx.fillStyle = state.uBridgeV >= 0 ? '#fb7185' : '#38bdf8';
      ctx.fillText(`A (${phiA.toFixed(1)}V)`, left.x - 10, left.y - 18);
      ctx.fillStyle = state.uBridgeV <= 0 ? '#fb7185' : '#38bdf8';
      ctx.fillText(`B (${phiB.toFixed(1)}V)`, right.x + 10, right.y - 18);

      ctx.fillStyle = balanced ? '#22c55e' : '#fbbf24';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(
        balanced
          ? '★ 电桥平衡：R₁R₄ = R₂R₃，U_AB = 0'
          : `U_AB = ${state.uBridgeV >= 0 ? '+' : ''}${state.uBridgeV.toFixed(2)}V | Q = ${state.capChargeUc.toFixed(1)}μC`,
        midX,
        bot.y + 24
      );
      ctx.restore();
    }

    if (activeLayers.has('curve')) {
      const pTL = worldToScreen(0.15, 1.5, viewport);
      const pBR = worldToScreen(2.55, -1.05, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 34;
      const oy = (pTL.y + pBR.y) / 2 + 8;
      const pw = pBR.x - pTL.x - 50;
      const halfH = (pBR.y - pTL.y) * 0.36;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, pTL.y + 30);
      ctx.lineTo(ox, pBR.y - 16);
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const uMax = Math.max(4, params.emfV * 0.75);
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const r4 = 5 + (55 * i) / 80;
        const s = dynamicCircuitBridgeEngine.createInitialState({ ...params, r4Ohm: r4 });
        const px = ox + ((r4 - 5) / 55) * pw;
        const py = oy - clamp(s.uBridgeV / uMax, -1, 1) * halfH;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      const curX = ox + ((params.r4Ohm - 5) / 55) * pw;
      const curY = oy - clamp(state.uBridgeV / uMax, -1, 1) * halfH;
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(curX, curY, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('桥压 U_AB 随 R₄ 变化（过零点即平衡极性翻转点）', pTL.x + 12, pTL.y + 18);
      ctx.restore();
    }
  },
};
