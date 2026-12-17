import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  boyleGasEngine,
  type BoyleGasParams,
  type BoyleGasState,
} from './engine.js';
import { boyleGasPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const boyleGasPlugin: SimulationPluginV2<BoyleGasParams, BoyleGasState> = {
  meta: {
    id: 'tb-x3-boyle-gas-basic',
    title: '玻意耳定律实验（等温 P-V 与 P-1/V 图像）',
    textbookRef: '人教版 选择性必修三 第二章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'gasVolumeMl',
      kind: 'number',
      label: '封闭气体体积 V',
      unit: 'mL',
      min: 10,
      max: 60,
      step: 1,
      defaultValue: 30,
    },
    {
      key: 'temperatureK',
      kind: 'number',
      label: '热力学温度 T',
      unit: 'K',
      min: 250,
      max: 400,
      step: 5,
      defaultValue: 300,
    },
    {
      key: 'molesMilli',
      kind: 'number',
      label: '气体物质的量 n',
      unit: 'mmol',
      min: 0.8,
      max: 2.4,
      step: 0.1,
      defaultValue: 1.2,
    },
    {
      key: 'compareHotCurve',
      kind: 'boolean',
      label: '叠加高温等温线 (T+80K)',
      defaultValue: false,
    },
    {
      key: 'showSamplePoints',
      kind: 'boolean',
      label: '显示 6 组实验采样点',
      defaultValue: false,
    },
  ],

  presets: boyleGasPresets,

  layers: [
    { id: 'syringe', label: '注射器活塞与压力表装置', defaultVisible: true },
    { id: 'pv-plots', label: '等温 P-V 双曲线与 P-1/V 直线图', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'pressureKpa', label: '气体压强 P', unit: 'kPa', color: '#38bdf8' },
    { key: 'gasVolumeMl', label: '封闭体积 V', unit: 'mL', color: '#4ade80' },
    { key: 'invVolumePerL', label: '体积倒数 1/V', unit: 'L⁻¹', color: '#fbbf24' },
    { key: 'pvConstantKpaMl', label: '常量 P·V = nRT', unit: 'kPa·mL', color: '#a78bfa' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.95, maxX: 2.8, minY: -1.64, maxY: 1.68 }),

  engine: boyleGasEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const frac = clamp((params.gasVolumeMl - 10) / 50, 0, 1);
    const pistonX = -2.2 + 0.25 + frac * 1.45;
    return [
      {
        id: 'drag-syringe-piston',
        label: `活塞体积 V = ${params.gasVolumeMl.toFixed(0)} mL`,
        position: { x: pistonX, y: 0.65 },
        origin: { x: -2.2, y: 0.65 },
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - (-2.2 + 0.25)) / 1.45, 0, 1);
          const nextV = clamp(Math.round(10 + f * 50), 10, 60);
          return { gasVolumeMl: nextV };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'boyle-law',
        label: '玻意耳定律（等温变化 P ∝ 1/V）',
        latex: 'P_1 V_1 = P_2 V_2 = nRT = C \\iff P = C\\cdot\\frac{1}{V}',
        substitutedLatex: `P = ${state.pressureKpa.toFixed(1)}\\,\\text{kPa},\\quad V = ${params.gasVolumeMl.toFixed(0)}\\,\\text{mL},\\quad P\\cdot V = ${state.pvConstantKpaMl.toFixed(0)}\\,\\text{kPa}\\cdot\\text{mL}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const frac = clamp((params.gasVolumeMl - 10) / 50, 0, 1);
    const pistonX = -2.0 + frac * 1.3;
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
      title: '玻意耳定律注射器与 P-V / P-1/V 图像',
      primitives: [
        { kind: 'rect', x: -2.35, y: 0.25, width: 1.9, height: 0.8 },
        { kind: 'rect', x: pistonX, y: 0.28, width: 0.14, height: 0.74, hatch: true },
        { kind: 'circle', cx: -1.4, cy: -0.65, r: 0.42 },
        { kind: 'rect', x: 0.1, y: 0.1, width: 2.4, height: 1.35 },
        { kind: 'rect', x: 0.1, y: -1.45, width: 2.4, height: 1.35 },
        {
          kind: 'text',
          x: 0,
          y: 1.56,
          text: `V=${params.gasVolumeMl}mL, P=${state.pressureKpa.toFixed(1)}kPa, T=${params.temperatureK}K`,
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

    // 1. 左侧：注射器与压力表装置
    if (activeLayers.has('syringe')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.52, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`注射器等温实验 (T=${params.temperatureK.toFixed(0)} K)`, boxTL.x + 14, boxTL.y + 18);

      // 注射器针筒
      const barrelLeft = -2.25;
      const barrelRight = -0.35;
      const frac = clamp((params.gasVolumeMl - 10) / 50, 0, 1);
      const pistonX = -2.2 + 0.25 + frac * 1.45;
      const bTL = worldToScreen(barrelLeft, 1.02, viewport);
      const bBR = worldToScreen(barrelRight, 0.28, viewport);
      const pPos = worldToScreen(pistonX, 0.65, viewport);

      // 气体体积阴影
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.18)' : 'rgba(56,189,248,0.22)';
      ctx.fillRect(bTL.x, bTL.y, pPos.x - bTL.x, bBR.y - bTL.y);

      // 确定性热运动示意微粒（禁止 Math.random）
      ctx.fillStyle = '#38bdf8';
      const gasWidthPx = Math.max(12, pPos.x - bTL.x - 10);
      const gasHeightPx = Math.max(12, bBR.y - bTL.y - 10);
      for (let i = 0; i < 14; i++) {
        const u = 0.5 + 0.44 * Math.sin(state.t * 2.4 * state.thermalSpeedScale + i * 1.73);
        const v = 0.5 + 0.44 * Math.cos(state.t * 2.9 * state.thermalSpeedScale + i * 2.31);
        ctx.beginPath();
        ctx.arc(bTL.x + 5 + u * gasWidthPx, bTL.y + 5 + v * gasHeightPx, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 针筒壁与刻度
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y);
      ctx.font = '600 9px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      for (const tickV of [10, 20, 30, 40, 50, 60]) {
        const tf = (tickV - 10) / 50;
        const tx = worldToScreen(-2.2 + 0.25 + tf * 1.45, 0.28, viewport).x;
        ctx.beginPath();
        ctx.moveTo(tx, bBR.y - 6);
        ctx.lineTo(tx, bBR.y);
        ctx.stroke();
        ctx.fillText(`${tickV}`, tx, bBR.y + 11);
      }

      // 活塞芯与推杆
      ctx.fillStyle = '#4ade80';
      ctx.fillRect(pPos.x - 6, bTL.y + 2, 12, bBR.y - bTL.y - 4);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pPos.x + 6, pPos.y);
      ctx.lineTo(bBR.x + 18, pPos.y);
      ctx.stroke();

      // 下方压力表表盘
      const dialC = worldToScreen(-1.35, -0.68, viewport);
      const dialR = 54;
      ctx.fillStyle = isPaper ? '#ffffff' : 'rgba(15,23,42,0.92)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(dialC.x, dialC.y, dialR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      const maxDialKpa = 600;
      const pFrac = clamp(state.pressureKpa / maxDialKpa, 0, 1);
      const ang = Math.PI * 0.78 + pFrac * Math.PI * 1.44;
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(dialC.x, dialC.y);
      ctx.lineTo(dialC.x + Math.cos(ang) * (dialR - 10), dialC.y + Math.sin(ang) * (dialR - 10));
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = '700 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${state.pressureKpa.toFixed(1)} kPa`, dialC.x, dialC.y + 26);
      ctx.fillStyle = muted;
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.fillText(`气压表 (P·V = ${state.pvConstantKpaMl.toFixed(0)} kPa·mL)`, dialC.x, dialC.y + dialR + 15);
      ctx.restore();
    }

    // 2. 右侧：右上 P-V 等温双曲线 & 右下 P-1/V 过原点直线
    if (activeLayers.has('pv-plots')) {
      const maxP = Math.max(state.hotPressureKpa * 1.15, 550);
      const nMol = params.molesMilli * 1e-3;
      const cCur = nMol * 8.3144626 * params.temperatureK * 1000;
      const cHot = nMol * 8.3144626 * (params.temperatureK + 80) * 1000;

      // 右上：P-V 图
      {
        const pTL = worldToScreen(0.08, 1.56, viewport);
        const pBR = worldToScreen(2.68, 0.06, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
        ctx.fill();
        ctx.stroke();

        const ox = pTL.x + 40;
        const oy = pBR.y - 24;
        const pw = pBR.x - pTL.x - 56;
        const ph = pBR.y - pTL.y - 50;

        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw, oy);
        ctx.stroke();

        // 高温对照线
        if (params.compareHotCurve) {
          ctx.strokeStyle = '#fb7185';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i <= 60; i++) {
            const v = 10 + (i / 60) * 55;
            const p = Math.min(maxP, cHot / v);
            const px = ox + (v / 65) * pw;
            const py = oy - (p / maxP) * ph;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 当前等温线
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const v = 10 + (i / 60) * 55;
          const p = Math.min(maxP, cCur / v);
          const px = ox + (v / 65) * pw;
          const py = oy - (p / maxP) * ph;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        if (params.showSamplePoints) {
          ctx.fillStyle = '#4ade80';
          for (const s of state.samples) {
            const sx = ox + (s.volumeMl / 65) * pw;
            const sy = oy - (Math.min(maxP, s.pressureKpa) / maxP) * ph;
            ctx.beginPath();
            ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // 当前点
        const curX = ox + (params.gasVolumeMl / 65) * pw;
        const curY = oy - (Math.min(maxP, state.pressureKpa) / maxP) * ph;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('P-V 等温双曲线（温度越高离原点越远）', pTL.x + 12, pTL.y + 16);
        ctx.restore();
      }

      // 右下：P-1/V 直线图
      {
        const pTL = worldToScreen(0.08, -0.06, viewport);
        const pBR = worldToScreen(2.68, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
        ctx.fill();
        ctx.stroke();

        const ox = pTL.x + 40;
        const oy = pBR.y - 24;
        const pw = pBR.x - pTL.x - 56;
        const ph = pBR.y - pTL.y - 50;
        const maxInvV = 105; // 1/L (10 mL -> 100 L^-1)

        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw, oy);
        ctx.stroke();

        if (params.compareHotCurve) {
          const endHotP = Math.min(maxP, (cHot / 1000) * maxInvV);
          ctx.strokeStyle = '#fb7185';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + pw, oy - (endHotP / maxP) * ph);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const endCurP = Math.min(maxP, (cCur / 1000) * maxInvV);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + pw, oy - (endCurP / maxP) * ph);
        ctx.stroke();

        if (params.showSamplePoints) {
          ctx.fillStyle = '#4ade80';
          for (const s of state.samples) {
            const sx = ox + (s.invVolumePerL / maxInvV) * pw;
            const sy = oy - (Math.min(maxP, s.pressureKpa) / maxP) * ph;
            ctx.beginPath();
            ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const curX = ox + (state.invVolumePerL / maxInvV) * pw;
        const curY = oy - (Math.min(maxP, state.pressureKpa) / maxP) * ph;
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = '700 11px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('P − 1/V 验证图（过原点直线，斜率 = nRT）', pTL.x + 12, pTL.y + 16);
        ctx.restore();
      }
    }
  },
};
