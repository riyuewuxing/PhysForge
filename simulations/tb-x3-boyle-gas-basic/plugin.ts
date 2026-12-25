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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'boyle-gas-env',
        label: `T=${params.temperatureK}K / n=${params.molesMilli.toFixed(1)}mmol`,
        keys: ['temperatureK', 'molesMilli', 'compareHotCurve', 'showSamplePoints'],
        position: { x: -1.38, y: -1.42 },
        requiredLayer: 'syringe',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const frac = clamp((params.gasVolumeMl - 10) / 50, 0, 1);
    const pistonX = -2.2 + 0.25 + frac * 1.45;
    return [
      {
        id: 'drag-syringe-piston',
        label: `左右推拉注射器活塞调体积 V = ${params.gasVolumeMl.toFixed(0)} mL`,
        position: { x: pistonX, y: 0.65 },
        origin: { x: -2.2, y: 0.65 },
        hitSegment: { from: { x: pistonX, y: 0.28 }, to: { x: Math.min(-0.28, pistonX + 0.45), y: 1.0 } },
        showLabelWhenIdle: false,
        requiredLayer: 'syringe',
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    // 1. 左侧：精密玻璃注射器与压力表装置
    if (activeLayers.has('syringe')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.52, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `等温注射器与气压表（T = ${params.temperatureK.toFixed(0)} K 恒温）`,
        isPaper,
        viewport
      );

      ctx.save();
      const barrelLeft = -2.28;
      const barrelRight = -0.45;
      const frac = clamp((params.gasVolumeMl - 10) / 50, 0, 1);
      const pistonX = -2.2 + 0.25 + frac * 1.45;
      const bTL = worldToScreen(barrelLeft, 1.02, viewport);
      const bBR = worldToScreen(barrelRight, 0.26, viewport);
      const pPos = worldToScreen(pistonX, 0.64, viewport);
      const bh = bBR.y - bTL.y;
      const bw = bBR.x - bTL.x;
      const dialC = worldToScreen(-1.38, -0.68, viewport);
      const dialR = Math.round(56 * fScale);

      // 左侧不锈钢气嘴与导压橡胶管（直连下方气压表顶部接头）
      ctx.fillStyle = isPaper ? '#64748b' : '#94a3b8';
      ctx.fillRect(bTL.x - 14, pPos.y - 5, 14, 10);
      ctx.strokeStyle = isPaper ? '#475569' : '#64748b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(bTL.x - 14, pPos.y);
      ctx.lineTo(bTL.x - 24, pPos.y);
      ctx.lineTo(bTL.x - 24, dialC.y - dialR - 14);
      ctx.lineTo(dialC.x, dialC.y - dialR - 14);
      ctx.lineTo(dialC.x, dialC.y - dialR);
      ctx.stroke();

      // 封闭气体腔室（颜色深度随压强线性加深，体现分子数密度增大）
      const densityAlpha = clamp(0.14 + (state.pressureKpa / 600) * 0.42, 0.14, 0.56);
      const gasGrad = ctx.createLinearGradient(0, bTL.y, 0, bBR.y);
      gasGrad.addColorStop(0, `rgba(56,189,248,${(densityAlpha * 0.85).toFixed(2)})`);
      gasGrad.addColorStop(0.5, `rgba(14,165,233,${densityAlpha.toFixed(2)})`);
      gasGrad.addColorStop(1, `rgba(3,105,161,${(densityAlpha * 1.1).toFixed(2)})`);
      ctx.fillStyle = gasGrad;
      ctx.fillRect(bTL.x + 2, bTL.y + 2, Math.max(4, pPos.x - bTL.x - 4), bh - 4);

      // 确定性热运动气体分子（无 Math.random）
      ctx.fillStyle = isPaper ? '#0369a1' : '#e0f2fe';
      const gasWidthPx = Math.max(12, pPos.x - bTL.x - 12);
      const gasHeightPx = Math.max(12, bh - 12);
      for (let i = 0; i < 16; i++) {
        const u = 0.5 + 0.44 * Math.sin(state.t * 2.4 * state.thermalSpeedScale + i * 1.73);
        const v = 0.5 + 0.44 * Math.cos(state.t * 2.9 * state.thermalSpeedScale + i * 2.31);
        ctx.beginPath();
        ctx.arc(bTL.x + 6 + u * gasWidthPx, bTL.y + 6 + v * gasHeightPx, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 透明玻璃针筒壁 + 上部镜面高光条 + 清晰 mL 刻度
      ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.16)';
      ctx.fillRect(bTL.x + 4, bTL.y + 5, bw - 8, Math.max(4, bh * 0.14));
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(bTL.x, bTL.y, bw, bh, 4);
      ctx.stroke();

      // 针筒右端挡耳法兰
      ctx.fillStyle = isPaper ? '#64748b' : '#475569';
      ctx.fillRect(bBR.x - 2, bTL.y - 8, 6, bh + 16);

      ctx.font = labFont(10, viewport, 700, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const tickV of [10, 20, 30, 40, 50, 60]) {
        const tf = (tickV - 10) / 50;
        const tx = worldToScreen(-2.2 + 0.25 + tf * 1.45, 0.26, viewport).x;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(tx, bBR.y - 8);
        ctx.lineTo(tx, bBR.y);
        ctx.stroke();
        ctx.fillText(`${tickV}`, tx, bBR.y + 4);
      }

      // 双密封橡胶活塞头 + 镀铬推杆 + T 型金属手柄
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(pPos.x - 8, bTL.y + 2, 16, bh - 4, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accentGreen;
      ctx.fillRect(pPos.x - 5, bTL.y + 4, 3, bh - 8);
      ctx.fillRect(pPos.x + 2, bTL.y + 4, 3, bh - 8);

      const handleX = bBR.x + 22;
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(pPos.x + 8, pPos.y - 4, Math.max(10, handleX - pPos.x - 8), 8);
      ctx.fillStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.beginPath();
      ctx.roundRect(handleX - 3, pPos.y - 16, 7, 32, 3);
      ctx.fill();

      // 下方工业级高精度指针气压表
      const bezelGrad = ctx.createRadialGradient(dialC.x - 12, dialC.y - 12, 6, dialC.x, dialC.y, dialR + 5);
      bezelGrad.addColorStop(0, '#94a3b8');
      bezelGrad.addColorStop(1, '#1e293b');
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(dialC.x, dialC.y, dialR + 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isPaper ? '#ffffff' : '#09111f';
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(dialC.x, dialC.y, dialR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 表盘刻度弧（0–600 kPa，>400 kPa 高压警示红弧）
      const startA = Math.PI * 0.78;
      const sweepA = Math.PI * 1.44;
      ctx.strokeStyle = isPaper ? '#cbd5e1' : '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(dialC.x, dialC.y, dialR - 8, startA, startA + sweepA * 0.67);
      ctx.stroke();
      ctx.strokeStyle = accentRose;
      ctx.beginPath();
      ctx.arc(dialC.x, dialC.y, dialR - 8, startA + sweepA * 0.67, startA + sweepA);
      ctx.stroke();

      for (let k = 0; k <= 12; k++) {
        const a = startA + (k / 12) * sweepA;
        const major = k % 2 === 0;
        ctx.strokeStyle = k >= 8 ? accentRose : ink;
        ctx.lineWidth = major ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(dialC.x + Math.cos(a) * (dialR - (major ? 14 : 11)), dialC.y + Math.sin(a) * (dialR - (major ? 14 : 11)));
        ctx.lineTo(dialC.x + Math.cos(a) * (dialR - 5), dialC.y + Math.sin(a) * (dialR - 5));
        ctx.stroke();
      }

      const maxDialKpa = 600;
      const pFrac = clamp(state.pressureKpa / maxDialKpa, 0, 1);
      const ang = startA + pFrac * sweepA;
      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(dialC.x, dialC.y);
      ctx.lineTo(dialC.x + Math.cos(ang) * (dialR - 12), dialC.y + Math.sin(ang) * (dialR - 12));
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(dialC.x, dialC.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${state.pressureKpa.toFixed(1)} kPa`, dialC.x, dialC.y + dialR * 0.45);
      ctx.fillStyle = accentBlue;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textBaseline = 'top';
      ctx.fillText(`P·V = ${state.pvConstantKpaMl.toFixed(0)} kPa·mL`, dialC.x, dialC.y + dialR + 9);
      ctx.restore();
    }

    // 2. 右侧：仪器级 P-V 等温双曲线 & P-1/V 过原点直线
    if (activeLayers.has('pv-plots')) {
      const maxP = Math.max(state.hotPressureKpa * 1.15, 550);
      const nMol = params.molesMilli * 1e-3;
      const cCur = nMol * 8.3144626 * params.temperatureK * 1000;
      const cHot = nMol * 8.3144626 * (params.temperatureK + 80) * 1000;

      // 右上：P-V 图
      {
        const pTL = worldToScreen(0.08, 1.56, viewport);
        const pBR = worldToScreen(2.68, 0.06, viewport);
        const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
          ctx,
          pTL.x,
          pTL.y,
          pBR.x - pTL.x,
          pBR.y - pTL.y,
          'P - V 等温双曲线（温度越高曲线越远离原点）',
          isPaper,
          viewport
        );

        ctx.save();
        const ox = innerL + 4;
        const oy = innerB;
        const pw = Math.max(40, innerR - ox);
        const ph = Math.max(36, oy - innerT);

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
          ctx.fillText(`${(maxP * f).toFixed(0)}`, ox - 5, gy);
        }

        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, innerT - 3);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw + 3, oy);
        ctx.stroke();

        if (params.compareHotCurve) {
          ctx.strokeStyle = accentRose;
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

        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 2.8;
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
          ctx.fillStyle = accentGreen;
          for (const s of state.samples) {
            const sx = ox + (s.volumeMl / 65) * pw;
            const sy = oy - (Math.min(maxP, s.pressureKpa) / maxP) * ph;
            ctx.beginPath();
            ctx.arc(sx, sy, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const curX = ox + (params.gasVolumeMl / 65) * pw;
        const curY = oy - (Math.min(maxP, state.pressureKpa) / maxP) * ph;
        ctx.fillStyle = accentAmber;
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }

      // 右下：P-1/V 直线图
      {
        const pTL = worldToScreen(0.08, -0.06, viewport);
        const pBR = worldToScreen(2.68, -1.52, viewport);
        const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
          ctx,
          pTL.x,
          pTL.y,
          pBR.x - pTL.x,
          pBR.y - pTL.y,
          'P − 1/V 化曲为直验证（过原点直线 · 斜率=nRT）',
          isPaper,
          viewport
        );

        ctx.save();
        const ox = innerL + 4;
        const oy = innerB;
        const pw = Math.max(40, innerR - ox);
        const ph = Math.max(36, oy - innerT);
        const maxInvV = 105;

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
          ctx.fillText(`${(maxP * f).toFixed(0)}`, ox - 5, gy);
        }

        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, innerT - 3);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw + 3, oy);
        ctx.stroke();

        if (params.compareHotCurve) {
          const endHotP = Math.min(maxP, (cHot / 1000) * maxInvV);
          ctx.strokeStyle = accentRose;
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ox, oy);
          ctx.lineTo(ox + pw, oy - (endHotP / maxP) * ph);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        const endCurP = Math.min(maxP, (cCur / 1000) * maxInvV);
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(ox + pw, oy - (endCurP / maxP) * ph);
        ctx.stroke();

        if (params.showSamplePoints) {
          ctx.fillStyle = accentGreen;
          for (const s of state.samples) {
            const sx = ox + (s.invVolumePerL / maxInvV) * pw;
            const sy = oy - (Math.min(maxP, s.pressureKpa) / maxP) * ph;
            ctx.beginPath();
            ctx.arc(sx, sy, 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const curX = ox + (state.invVolumePerL / maxInvV) * pw;
        const curY = oy - (Math.min(maxP, state.pressureKpa) / maxP) * ph;
        ctx.fillStyle = accentAmber;
        ctx.beginPath();
        ctx.arc(curX, curY, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    }
  },
};
export default boyleGasPlugin;
