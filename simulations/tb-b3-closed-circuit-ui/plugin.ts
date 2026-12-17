import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  closedCircuitEngine,
  type ClosedCircuitParams,
  type ClosedCircuitState,
} from './engine.js';
import { closedCircuitPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const closedCircuitPlugin: SimulationPluginV2<ClosedCircuitParams, ClosedCircuitState> = {
  meta: {
    id: 'tb-b3-closed-circuit-ui',
    title: '闭合电路欧姆定律与路端电压 U-I 图像',
    textbookRef: '人教版 必修第三册 第十二章 第2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'emfV',
      kind: 'number',
      label: '电源电动势 E',
      unit: 'V',
      min: 1.5,
      max: 12,
      step: 0.5,
      defaultValue: 6,
    },
    {
      key: 'internalROhm',
      kind: 'number',
      label: '电源内阻 r',
      unit: 'Ω',
      min: 0.5,
      max: 6,
      step: 0.5,
      defaultValue: 2,
    },
    {
      key: 'loadROhm',
      kind: 'number',
      label: '外电阻 R（滑片位置）',
      unit: 'Ω',
      min: 0,
      max: 20,
      step: 0.2,
      defaultValue: 2,
    },
    {
      key: 'autoSweep',
      kind: 'boolean',
      label: '自动扫频滑片演示',
      defaultValue: false,
    },
  ],

  presets: closedCircuitPresets,

  layers: [
    { id: 'circuit', label: '闭合回路与滑变滑片', defaultVisible: true },
    { id: 'ui-plot', label: '路端电压 U-I 直线图', defaultVisible: true },
    { id: 'power-plot', label: '输出功率 P_出-R 极值图', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'terminalVoltageV', label: '路端电压 U', unit: 'V', color: '#38bdf8' },
    { key: 'currentA', label: '干路电流 I', unit: 'A', color: '#fbbf24' },
    { key: 'outputPowerW', label: '输出功率 P_出', unit: 'W', color: '#4ade80' },
    { key: 'efficiencyPct', label: '电源效率 η', unit: '%', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.77, maxX: 2.77, minY: -1.62, maxY: 1.67 }),

  engine: closedCircuitEngine,

  getControlHandles(state, params): ControlHandle[] {
    const frac = clamp(state.effectiveROhm / 20, 0, 1);
    const x = -2.35 + frac * 1.85;
    return [
      {
        id: 'drag-rheostat',
        label: `滑变 R=${state.effectiveROhm.toFixed(1)}Ω`,
        position: { x, y: -0.78 },
        origin: { x: -2.35, y: -0.78 },
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.35) / 1.85, 0, 1);
          const nextR = Math.round(f * 20 * 5) / 5;
          return { autoSweep: false, loadROhm: clamp(nextR, 0, 20) };
        },
      },
      {
        id: 'drag-emf',
        label: `E=${params.emfV.toFixed(1)}V`,
        position: { x: -1.42, y: 0.92 + clamp((params.emfV - 6) * 0.06, -0.35, 0.45) },
        origin: { x: -1.42, y: 0.92 },
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const e = clamp(Math.round((6 + (worldPos.y - 0.92) / 0.06) * 2) / 2, 1.5, 12);
          return { emfV: e };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'closed-ohm',
        label: '闭合电路欧姆定律与路端电压',
        latex: 'I = \\frac{E}{R + r},\\quad U = E - Ir',
        substitutedLatex: `I = \\frac{${params.emfV.toFixed(1)}}{${state.effectiveROhm.toFixed(1)} + ${params.internalROhm.toFixed(1)}} = ${state.currentA.toFixed(2)}\\,\\text{A},\\quad U = ${state.terminalVoltageV.toFixed(2)}\\,\\text{V}`,
      },
      {
        id: 'output-power',
        label: '电源输出功率与效率（R=r 功率最大）',
        latex: 'P_{\\text{出}} = I^2 R \\le \\frac{E^2}{4r},\\quad \\eta = \\frac{R}{R+r}',
        substitutedLatex: `P_{\\text{出}} = ${state.outputPowerW.toFixed(2)}\\,\\text{W}\\ (P_{\\max}=${state.maxOutputPowerW.toFixed(2)}\\,\\text{W}),\\quad \\eta = ${state.efficiencyPct.toFixed(1)}\\%`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.8, maxY: 1.9 },
      title: '闭合电路欧姆定律与 U-I/P-R 图',
      primitives: [
        { kind: 'rect', x: -2.5, y: -1.1, width: 2.2, height: 2.1 },
        { kind: 'rect', x: 0.1, y: 0.15, width: 2.4, height: 1.35 },
        { kind: 'rect', x: 0.1, y: -1.45, width: 2.4, height: 1.35 },
        {
          kind: 'text',
          x: 0,
          y: 1.72,
          text: `E=${params.emfV}V, r=${params.internalROhm}Ω, R=${state.effectiveROhm.toFixed(1)}Ω | U=${state.terminalVoltageV.toFixed(2)}V, I=${state.currentA.toFixed(2)}A, P出=${state.outputPowerW.toFixed(2)}W`,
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

    // 1. 左侧闭合电路主图
    if (activeLayers.has('circuit')) {
      const boxTL = worldToScreen(-2.65, 1.55, viewport);
      const boxBR = worldToScreen(-0.15, -1.5, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      // 电路矩形回路
      const cTL = worldToScreen(-2.35, 0.78, viewport);
      const cBR = worldToScreen(-0.5, -0.78, viewport);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y);

      // 上边：电源 E 与内阻 r（虚线框）
      const srcBoxTL = worldToScreen(-2.05, 1.05, viewport);
      const srcBoxBR = worldToScreen(-0.8, 0.52, viewport);
      ctx.fillStyle = isPaper ? '#fef3c7' : 'rgba(251,191,36,0.16)';
      ctx.strokeStyle = '#fbbf24';
      ctx.setLineDash([5, 4]);
      ctx.fillRect(srcBoxTL.x, srcBoxTL.y, srcBoxBR.x - srcBoxTL.x, srcBoxBR.y - srcBoxTL.y);
      ctx.strokeRect(srcBoxTL.x, srcBoxTL.y, srcBoxBR.x - srcBoxTL.x, srcBoxBR.y - srcBoxTL.y);
      ctx.setLineDash([]);
      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`电源 E=${params.emfV.toFixed(1)}V, r=${params.internalROhm.toFixed(1)}Ω`, (srcBoxTL.x + srcBoxBR.x) / 2, (srcBoxTL.y + srcBoxBR.y) / 2);

      // 下边：滑动变阻器 R
      const rhTL = worldToScreen(-2.15, -0.62, viewport);
      const rhBR = worldToScreen(-0.7, -0.94, viewport);
      ctx.fillStyle = isPaper ? '#dcfce7' : 'rgba(74,222,128,0.18)';
      ctx.strokeStyle = '#22c55e';
      ctx.fillRect(rhTL.x, rhTL.y, rhBR.x - rhTL.x, rhBR.y - rhTL.y);
      ctx.strokeRect(rhTL.x, rhTL.y, rhBR.x - rhTL.x, rhBR.y - rhTL.y);
      ctx.fillStyle = ink;
      ctx.fillText(`外电阻 R = ${state.effectiveROhm.toFixed(1)} Ω`, (rhTL.x + rhBR.x) / 2, (rhTL.y + rhBR.y) / 2);

      // 中央实时读数（电压表 U 与电流表 I）
      const mid = worldToScreen(-1.42, 0.02, viewport);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 13px ui-monospace, monospace';
      ctx.fillText(`路端电压 U = ${state.terminalVoltageV.toFixed(2)} V`, mid.x, mid.y - 16);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`干路电流 I = ${state.currentA.toFixed(2)} A`, mid.x, mid.y + 8);
      ctx.fillStyle = '#4ade80';
      ctx.fillText(`输出功率 P_出 = ${state.outputPowerW.toFixed(2)} W`, mid.x, mid.y + 32);

      // 底部效率提示
      const foot = worldToScreen(-1.42, -1.26, viewport);
      ctx.fillStyle = Math.abs(state.effectiveROhm - params.internalROhm) < 0.25 ? '#22c55e' : muted;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.fillText(
        Math.abs(state.effectiveROhm - params.internalROhm) < 0.25
          ? '★ 恰在 R = r 最大输出功率点（η = 50%）'
          : `电源效率 η = ${state.efficiencyPct.toFixed(1)}%（拖动绿点调节 R）`,
        foot.x,
        foot.y
      );
      ctx.restore();
    }

    // 2. 右上：路端电压 U-I 直线图
    if (activeLayers.has('ui-plot')) {
      const pTL = worldToScreen(0.1, 1.55, viewport);
      const pBR = worldToScreen(2.65, 0.12, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 36;
      const oy = pBR.y - 26;
      const pw = pBR.x - pTL.x - 52;
      const ph = pBR.y - pTL.y - 50;

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const maxI = Math.max(state.shortCircuitCurrentA * 1.15, 2);
      const maxU = Math.max(params.emfV * 1.15, 2);

      // U = E - Ir 直线
      const yInt = oy - (params.emfV / maxU) * ph;
      const xInt = ox + (state.shortCircuitCurrentA / maxI) * pw;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(ox, yInt);
      ctx.lineTo(xInt, oy);
      ctx.stroke();

      // 当前工作点 (I, U)
      const curX = ox + (state.currentA / maxI) * pw;
      const curY = oy - (state.terminalVoltageV / maxU) * ph;
      // 矩形面积 = P_出 = U*I
      ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.16)' : 'rgba(74,222,128,0.18)';
      ctx.fillRect(ox, curY, curX - ox, oy - curY);

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`路端电压 U-I 图（纵截距 E=${params.emfV}V，斜率=-r）`, pTL.x + 12, pTL.y + 16);
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.fillText(`I_短=${state.shortCircuitCurrentA.toFixed(1)}A`, xInt - 24, oy + 14);
      ctx.restore();
    }

    // 3. 右下：输出功率 P_出 - R 曲线图
    if (activeLayers.has('power-plot')) {
      const pTL = worldToScreen(0.1, -0.05, viewport);
      const pBR = worldToScreen(2.65, -1.5, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const ox = pTL.x + 36;
      const oy = pBR.y - 26;
      const pw = pBR.x - pTL.x - 52;
      const ph = pBR.y - pTL.y - 50;

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const rMaxAxis = 20;
      const pMaxAxis = Math.max(state.maxOutputPowerW * 1.18, 1);

      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 80; i++) {
        const rr = (rMaxAxis * i) / 80;
        const pp = (params.emfV * params.emfV * rr) / ((rr + params.internalROhm) ** 2);
        const px = ox + (rr / rMaxAxis) * pw;
        const py = oy - (pp / pMaxAxis) * ph;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 峰值竖虚线 R = r
      const peakX = ox + (clamp(params.internalROhm, 0, rMaxAxis) / rMaxAxis) * pw;
      const peakY = oy - (state.maxOutputPowerW / pMaxAxis) * ph;
      ctx.strokeStyle = '#fb7185';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX, oy);
      ctx.stroke();
      ctx.setLineDash([]);

      // 当前工作点
      const curX = ox + (clamp(state.effectiveROhm, 0, rMaxAxis) / rMaxAxis) * pw;
      const curY = oy - (state.outputPowerW / pMaxAxis) * ph;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`输出功率 P_出-R 曲线（峰值在 R=r=${params.internalROhm}Ω）`, pTL.x + 12, pTL.y + 16);
      ctx.fillStyle = '#fb7185';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.fillText(`P_max=${state.maxOutputPowerW.toFixed(2)}W`, peakX + 5, peakY + 4);
      ctx.restore();
    }
  },
};
