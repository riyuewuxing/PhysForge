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
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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
      step: 0.1,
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'closed-circuit-source',
        label: `电源 E=${params.emfV.toFixed(1)}V / r=${params.internalROhm.toFixed(1)}Ω`,
        keys: ['emfV', 'internalROhm', 'autoSweep'],
        position: { x: 1.45, y: -1.46 },
        requiredLayer: 'circuit',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const frac = clamp(state.effectiveROhm / 20, 0, 1);
    const x = -2.35 + frac * 1.85;
    const emfY = 0.92 + clamp((params.emfV - 6) * 0.06, -0.35, 0.45);
    return [
      {
        id: 'drag-rheostat',
        label: `左右拖滑变滑片调 R = ${state.effectiveROhm.toFixed(1)} Ω`,
        position: { x, y: -0.78 },
        origin: { x: -2.35, y: -0.78 },
        hitSegment: { from: { x: -2.35, y: -0.78 }, to: { x: -0.5, y: -0.78 } },
        showLabelWhenIdle: false,
        requiredLayer: 'circuit',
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
        label: `上下拖电源调电动势 E = ${params.emfV.toFixed(1)} V`,
        position: { x: -1.42, y: emfY },
        origin: { x: -1.42, y: 0.92 },
        hitSegment: { from: { x: -1.42, y: 0.65 }, to: { x: -1.42, y: 1.32 } },
        showLabelWhenIdle: false,
        requiredLayer: 'circuit',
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';

    // 1. 左侧仪器级闭合电路实验台（电源+内阻、流动电流粒点、立体绕线管滑变、三联数字 OLED 读数）
    if (activeLayers.has('circuit')) {
      const boxTL = worldToScreen(-2.65, 1.55, viewport);
      const boxBR = worldToScreen(-0.12, -1.52, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        '闭合电路动态调节实验台',
        isPaper,
        viewport
      );

      ctx.save();
      const cTL = worldToScreen(-2.35, 0.72, viewport);
      const cBR = worldToScreen(-0.45, -0.78, viewport);

      // 发光铜导线主回路
      ctx.strokeStyle = isPaper ? '#0284c7' : '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y, 8);
      ctx.stroke();

      // 沿回路实时流动的电流粒点（速度正比于干路电流 I）
      if (state.currentA > 0.05) {
        const wLoop = cBR.x - cTL.x;
        const hLoop = cBR.y - cTL.y;
        const perim = 2 * (wLoop + hLoop);
        const speedPx = clamp(state.currentA * 48, 18, 220);
        const dotCount = 10;
        ctx.fillStyle = accentAmber;
        for (let i = 0; i < dotCount; i++) {
          const d = ((state.t * speedPx + (perim * i) / dotCount) % perim + perim) % perim;
          let px = cTL.x;
          let py = cTL.y;
          if (d < wLoop) {
            px = cTL.x + d;
            py = cTL.y;
          } else if (d < wLoop + hLoop) {
            px = cBR.x;
            py = cTL.y + (d - wLoop);
          } else if (d < 2 * wLoop + hLoop) {
            px = cBR.x - (d - wLoop - hLoop);
            py = cBR.y;
          } else {
            px = cTL.x;
            py = cBR.y - (d - 2 * wLoop - hLoop);
          }
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 上边：带虚线框的电源电动势 E（长正短负标准符号）+ 内阻 r 元件
      const srcBoxTL = worldToScreen(-2.12, 1.05, viewport);
      const srcBoxBR = worldToScreen(-0.68, 0.44, viewport);
      ctx.fillStyle = isPaper ? 'rgba(254,243,199,0.92)' : 'rgba(30,41,59,0.92)';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.roundRect(srcBoxTL.x, srcBoxTL.y, srcBoxBR.x - srcBoxTL.x, srcBoxBR.y - srcBoxTL.y, 7);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      // 电池极板符号（左长红正，右短蓝负）
      const batX = srcBoxTL.x + (srcBoxBR.x - srcBoxTL.x) * 0.28;
      const batY = cTL.y;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(batX - 5, batY - 12);
      ctx.lineTo(batX - 5, batY + 12);
      ctx.stroke();
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(batX + 5, batY - 6);
      ctx.lineTo(batX + 5, batY + 6);
      ctx.stroke();

      // 内阻小电阻框
      const rIntX = srcBoxTL.x + (srcBoxBR.x - srcBoxTL.x) * 0.68;
      ctx.fillStyle = isPaper ? '#fde68a' : 'rgba(251,191,36,0.22)';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.6;
      ctx.fillRect(rIntX - 24, batY - 9, 48, 18);
      ctx.strokeRect(rIntX - 24, batY - 9, 48, 18);
      ctx.fillStyle = ink;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`r=${params.internalROhm.toFixed(1)}Ω`, rIntX, batY);
      ctx.fillStyle = accentAmber;
      ctx.fillText(`E=${params.emfV.toFixed(1)}V`, (srcBoxTL.x + srcBoxBR.x) * 0.5, srcBoxTL.y + 11);

      // 下边：立体绕线瓷管式滑动变阻器（带绕线纹理 + 滑动金属触头）
      const rhTL = worldToScreen(-2.22, -0.58, viewport);
      const rhBR = worldToScreen(-0.58, -0.96, viewport);
      const rw = rhBR.x - rhTL.x;
      const rh = rhBR.y - rhTL.y;
      const tubeGrad = ctx.createLinearGradient(0, rhTL.y, 0, rhBR.y);
      tubeGrad.addColorStop(0, isPaper ? '#dcfce7' : '#14532d');
      tubeGrad.addColorStop(0.5, isPaper ? '#86efac' : '#166534');
      tubeGrad.addColorStop(1, isPaper ? '#15803d' : '#052e16');
      ctx.fillStyle = tubeGrad;
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(rhTL.x, rhTL.y, rw, rh, 5);
      ctx.fill();
      ctx.stroke();

      // 细密电阻丝绕线纹理
      ctx.strokeStyle = isPaper ? 'rgba(20,83,45,0.28)' : 'rgba(187,247,208,0.22)';
      ctx.lineWidth = 1.1;
      for (let wx = rhTL.x + 8; wx < rhBR.x - 6; wx += 7) {
        ctx.beginPath();
        ctx.moveTo(wx, rhTL.y + 2);
        ctx.lineTo(wx, rhBR.y - 2);
        ctx.stroke();
      }
      // 有效接入段高亮 + 滑片指示
      const fracR = clamp(state.effectiveROhm / 20, 0, 1);
      const wiperX = rhTL.x + fracR * rw;
      ctx.fillStyle = 'rgba(74,222,128,0.34)';
      ctx.fillRect(rhTL.x, rhTL.y, Math.max(2, wiperX - rhTL.x), rh);
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(wiperX - 7, rhTL.y - 7, 14, 12, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isPaper ? '#0f172a' : '#f0fdf4';
      ctx.font = labFont(11, viewport, 700, true);
      ctx.fillText(`滑变 R = ${state.effectiveROhm.toFixed(1)} Ω`, rhTL.x + rw * 0.5, rhTL.y + rh * 0.52);

      // 中央嵌入式三联数字 OLED 仪表（U / I / P_出）
      const mid = worldToScreen(-1.4, -0.02, viewport);
      const oledW = Math.max(150, (cBR.x - cTL.x) * 0.78);
      const oledH = Math.round(74 * fScale);
      ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.96)' : '#07101e';
      ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(mid.x - oledW * 0.5, mid.y - oledH * 0.5, oledW, oledH, 8);
      ctx.fill();
      ctx.stroke();

      ctx.font = labFont(12, viewport, 700, true);
      ctx.fillStyle = accentBlue;
      ctx.fillText(`路端电压 U = ${state.terminalVoltageV.toFixed(2)} V`, mid.x, mid.y - oledH * 0.28);
      ctx.fillStyle = accentAmber;
      ctx.fillText(`干路电流 I = ${state.currentA.toFixed(2)} A`, mid.x, mid.y + 1);
      ctx.fillStyle = accentGreen;
      ctx.fillText(`输出功率 P_出 = ${state.outputPowerW.toFixed(2)} W`, mid.x, mid.y + oledH * 0.3);

      // 底部效率状态条
      const foot = worldToScreen(-1.4, -1.28, viewport);
      const isPeak = Math.abs(state.effectiveROhm - params.internalROhm) < 0.25;
      ctx.fillStyle = isPeak ? accentGreen : muted;
      ctx.font = labFont(11.5, viewport, 700, false);
      ctx.fillText(
        isPeak
          ? '★ R = r 最大输出功率匹配点（效率 η = 50%）'
          : `电源效率 η = ${state.efficiencyPct.toFixed(1)}%（左右拖动绿点调 R）`,
        foot.x,
        foot.y
      );
      ctx.restore();
    }

    // 2. 右上：仪器级路端电压 U-I 直线图（带网格与绿色功率矩形面积）
    if (activeLayers.has('ui-plot')) {
      const pTL = worldToScreen(0.1, 1.55, viewport);
      const pBR = worldToScreen(2.68, 0.1, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        `路端电压 U - I 图（截距 E=${params.emfV}V · 斜率=−r）`,
        isPaper,
        viewport
      );

      ctx.save();
      const ox = innerL;
      const oy = innerB;
      const pw = Math.max(40, innerR - ox);
      const ph = Math.max(40, oy - innerT);
      const maxI = Math.max(state.shortCircuitCurrentA * 1.15, 2);
      const maxU = Math.max(params.emfV * 1.15, 2);

      // 网格与刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const f of [0, 0.5, 1]) {
        const gy = oy - f * ph;
        ctx.beginPath();
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
        ctx.fillText(`${(maxU * f).toFixed(0)}V`, ox - 5, gy);
      }

      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, innerT - 3);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw + 3, oy);
      ctx.stroke();

      const yInt = oy - (params.emfV / maxU) * ph;
      const xInt = ox + (state.shortCircuitCurrentA / maxI) * pw;
      const curX = ox + (state.currentA / maxI) * pw;
      const curY = oy - (state.terminalVoltageV / maxU) * ph;

      // 绿色功率面积矩形 P_出 = U·I
      ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.2)' : 'rgba(74,222,128,0.22)';
      ctx.fillRect(ox, curY, curX - ox, oy - curY);

      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(ox, yInt);
      ctx.lineTo(xInt, oy);
      ctx.stroke();

      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`I_短=${state.shortCircuitCurrentA.toFixed(1)}A`, xInt, oy + 4);
      ctx.restore();
    }

    // 3. 右下：仪器级输出功率 P_出 - R 极值峰曲线图
    if (activeLayers.has('power-plot')) {
      const pTL = worldToScreen(0.1, -0.06, viewport);
      const pBR = worldToScreen(2.68, -1.52, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        `输出功率 P_出 - R 极值峰（R = r = ${params.internalROhm}Ω）`,
        isPaper,
        viewport
      );

      ctx.save();
      const ox = innerL;
      const oy = innerB;
      const pw = Math.max(40, innerR - ox);
      const ph = Math.max(40, oy - innerT);
      const rMaxAxis = 20;
      const pMaxAxis = Math.max(state.maxOutputPowerW * 1.18, 1);

      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const f of [0, 0.5, 1]) {
        const gy = oy - f * ph;
        ctx.beginPath();
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
        ctx.fillText(`${(pMaxAxis * f).toFixed(1)}W`, ox - 5, gy);
      }

      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, innerT - 3);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw + 3, oy);
      ctx.stroke();

      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.8;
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

      const peakX = ox + (clamp(params.internalROhm, 0, rMaxAxis) / rMaxAxis) * pw;
      const peakY = oy - (state.maxOutputPowerW / pMaxAxis) * ph;
      ctx.strokeStyle = accentRose;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX, oy);
      ctx.stroke();
      ctx.setLineDash([]);

      const curX = ox + (clamp(state.effectiveROhm, 0, rMaxAxis) / rMaxAxis) * pw;
      const curY = oy - (state.outputPowerW / pMaxAxis) * ph;
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = accentRose;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`P_max=${state.maxOutputPowerW.toFixed(2)}W`, peakX + 6, peakY + 4);
      ctx.restore();
    }
  },
};
export default closedCircuitPlugin;
