import {
  screenToWorld,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
  type Viewport,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  blackbodyDebroglieEngine,
  planckSpectralRadiance,
  rayleighJeansRadiance,
  type BlackbodyDebroglieParams,
  type BlackbodyDebroglieState,
} from './engine.js';
import { blackbodyDebrogliePresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getBlackbodyPlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: -2.2, xMax: 2.48, yBot: -0.96, yTop: 1.24 };
  const boxTL = worldToScreen(-2.72, 1.72, viewport);
  const boxBR = worldToScreen(2.72, -1.54, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = boxTL.x + Math.round(36 * fs) + 16;
  const barTopY = worldToScreen(-2.2, -1.32, viewport).y;
  const innerB = boxBR.y - Math.round(24 * fs);
  const oy = Math.min(innerB - 24, barTopY - 38);
  const innerR = boxBR.x - 16;
  const innerT = boxTL.y + headerH + 14;
  const pw = Math.max(120, innerR - ox - 10);
  const ph = Math.max(90, oy - innerT - 12);
  const pTL = screenToWorld(ox, oy - ph, viewport);
  const pBR = screenToWorld(ox + pw, oy, viewport);
  return { xMin: pTL.x, xMax: pBR.x, yBot: pBR.y, yTop: pTL.y };
}

function blackbodyRgb(tempK: number): string {
  const t = clamp((tempK - 2500) / 5000, 0, 1);
  if (t < 0.35) {
    const u = t / 0.35;
    const g = Math.round(92 + u * 115);
    const b = Math.round(32 + u * 58);
    return `rgb(255,${g},${b})`;
  }
  if (t < 0.72) {
    const u = (t - 0.35) / 0.37;
    const g = Math.round(207 + u * 43);
    const b = Math.round(90 + u * 145);
    return `rgb(255,${g},${b})`;
  }
  const u = (t - 0.72) / 0.28;
  const r = Math.round(255 - u * 45);
  const g = Math.round(250 - u * 15);
  return `rgb(${r},${g},255)`;
}

export const blackbodyDebrogliePlugin: SimulationPluginV2<BlackbodyDebroglieParams, BlackbodyDebroglieState> = {
  meta: {
    id: 'tb-x3-blackbody-debroglie',
    title: '黑体辐射谱与物质波（德布罗意波长）',
    textbookRef: '人教版 选择性必修三 第四章 第1、4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模式',
      defaultValue: 'blackbody',
      options: [
        { label: '黑体辐射谱与量子假说', value: 'blackbody' },
        { label: '德布罗意物质波对比', value: 'de-broglie' },
      ],
    },
    {
      key: 'tempK',
      kind: 'number',
      label: '黑体绝对温度 T',
      unit: 'K',
      min: 2500,
      max: 7500,
      step: 100,
      defaultValue: 5800,
    },
    {
      key: 'showClassicalRayleigh',
      kind: 'boolean',
      label: '显示经典瑞利-金斯线（紫外灾难）',
      defaultValue: true,
    },
    {
      key: 'particle',
      kind: 'select',
      label: '实物粒子类型',
      defaultValue: 'electron',
      options: [
        { label: '电子 (m = 9.11×10⁻³¹ kg)', value: 'electron' },
        { label: '质子 (m = 1.67×10⁻²⁷ kg)', value: 'proton' },
        { label: '宏观篮球 (m = 0.60 kg)', value: 'macro-ball' },
      ],
    },
    {
      key: 'kineticEv',
      kind: 'number',
      label: '粒子动能 Ek',
      unit: 'eV',
      min: 1,
      max: 500,
      step: 1,
      defaultValue: 100,
    },
  ],

  presets: blackbodyDebrogliePresets,

  layers: [
    { id: 'main-plot', label: '普朗克谱线 / 德布罗意波包与标尺', defaultVisible: true },
    { id: 'comparison', label: '维恩峰值 / 宏观微观数量级对比条', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'wienPeakNm', label: '维恩峰值波长 λ_max', unit: 'nm', color: '#fbbf24' },
    { key: 'relativePeakIntensity', label: '相对峰值强度', unit: '', color: '#fb7185' },
    { key: 'electronLambdaNm', label: '电子波长 λ_e', unit: 'nm', color: '#38bdf8' },
    { key: 'deBroglieLog10M', label: '当前物质波 log₁₀(λ/m)', unit: '', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.8, minY: -1.62, maxY: 1.85 }),

  engine: blackbodyDebroglieEngine,

  classroomStatic: (params) => params.mode === 'blackbody',

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'blackbody') {
      return [
        {
          id: 'blackbody-params',
          label: `黑体 T=${params.tempK}K / 紫外灾难线`,
          keys: ['tempK', 'showClassicalRayleigh'],
          position: { x: -2.05, y: -1.36 },
          requiredLayer: 'main-plot',
        },
      ];
    }
    return [
      {
        id: 'debroglie-params',
        label: `粒子 ${params.particle === 'electron' ? '电子' : params.particle === 'proton' ? '质子' : '篮球'} · Ek=${params.kineticEv}eV`,
        keys: ['particle', 'kineticEv'],
        position: { x: -2.05, y: -1.36 },
        requiredLayer: 'main-plot',
      },
    ];
  },

  getControlHandles(state, params, viewport): ControlHandle[] {
    if (params.mode === 'blackbody') {
      // 彻底消灭底部假滑槽：直接左右拖动普朗克光谱仪中的蓝色维恩峰值线 λ_max 反推黑体温度 T
      const plot = getBlackbodyPlotBox(viewport);
      const minLam = 150;
      const maxLam = 2000;
      const lamFrac = clamp((state.wienPeakNm - minLam) / (maxLam - minLam), 0, 1);
      const peakX = plot.xMin + lamFrac * (plot.xMax - plot.xMin);
      const refMax = planckSpectralRadiance(2.897772e6 / 7500, 7500);
      const peakVal = clamp(planckSpectralRadiance(state.wienPeakNm, params.tempK) / refMax, 0, 1.02);
      const peakY = plot.yBot + peakVal * (plot.yTop - plot.yBot);
      return [
        {
          id: 'drag-blackbody-temp',
          label: `左右拖维恩峰线调温 T = ${params.tempK.toFixed(0)} K (λ_max=${state.wienPeakNm.toFixed(0)}nm)`,
          position: { x: peakX, y: peakY },
          hitSegment: { from: { x: peakX, y: plot.yBot }, to: { x: peakX, y: plot.yTop } },
          showLabelWhenIdle: false,
          requiredLayer: 'main-plot',
          handleKind: 'point',
          color: '#38bdf8',
          onDrag(worldPos) {
            const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
            const targetLam = clamp(minLam + f * (maxLam - minLam), 385, 1160);
            const rawT = 2.897772e6 / targetLam;
            const nextT = clamp(Math.round(rawT / 100) * 100, 2500, 7500);
            return { tempK: nextT };
          },
        },
      ];
    }

    // 物质波模式：直接左右拖动金属对数标尺与波包区调节动能 Ek
    const curX = -2.35 + clamp((state.deBroglieLog10M + 35) / 27, 0, 1) * 4.7;
    const waveX = -2.2 + clamp((params.kineticEv - 1) / 499, 0, 1) * 4.4;
    return [
      {
        id: 'drag-kinetic-ev',
        label: `左右拖波包示波屏调动能 Ek = ${params.kineticEv.toFixed(0)} eV`,
        position: { x: waveX, y: 0.62 },
        hitSegment: { from: { x: -2.3, y: 0.62 }, to: { x: 2.3, y: 0.62 } },
        showLabelWhenIdle: false,
        requiredLayer: 'main-plot',
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.2) / 4.4, 0, 1);
          const nextEv = clamp(Math.round((1 + f * 499) / 5) * 5 || 1, 1, 500);
          return { kineticEv: nextEv };
        },
      },
      {
        id: 'drag-log-scale',
        label: `当前物质波 λ = ${state.deBroglieLambdaM.toExponential(2)} m`,
        position: { x: curX, y: -0.45 },
        hitSegment: { from: { x: -2.35, y: -0.45 }, to: { x: 2.35, y: -0.45 } },
        showWhenIdle: false,
        requiredLayer: 'comparison',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.35) / 4.7, 0, 1);
          const nextEv = clamp(Math.round((500 - f * 499) / 5) * 5 || 1, 1, 500);
          return { kineticEv: nextEv };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'blackbody') {
      return [
        {
          id: 'planck-wien',
          label: '普朗克黑体辐射与维恩位移定律',
          latex: '\\lambda_{\\max} T = 2.898\\times 10^{-3}\\,\\text{m}\\cdot\\text{K},\\quad \\varepsilon = h\\nu',
          substitutedLatex: `T = ${params.tempK.toFixed(0)}\\,\\text{K} \\Rightarrow \\lambda_{\\max} = ${state.wienPeakNm.toFixed(1)}\\,\\text{nm},\\quad P/P_{5800} = ${state.relativeStefanPower.toFixed(2)}`,
        },
      ];
    }
    return [
      {
        id: 'de-broglie-formula',
        label: '德布罗意物质波公式',
        latex: '\\lambda = \\frac{h}{p} = \\frac{h}{\\sqrt{2mE_k}}',
        substitutedLatex: `m = ${state.particleMassKg.toExponential(2)}\\,\\text{kg},\\quad E_k = ${params.kineticEv.toFixed(0)}\\,\\text{eV} \\Rightarrow \\lambda = ${state.deBroglieLambdaM.toExponential(2)}\\,\\text{m}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 820,
      height: 520,
      viewBox: { minX: -2.8, maxX: 2.8, minY: -1.7, maxY: 1.7 },
      title: params.mode === 'blackbody' ? '普朗克黑体辐射谱与紫外灾难对比图' : '德布罗意物质波数量级对比图',
      primitives: [
        { kind: 'rect', x: -2.5, y: -1.1, width: 5.0, height: 2.4 },
        { kind: 'line', x1: -2.2, y1: -0.9, x2: 2.3, y2: -0.9 },
        { kind: 'line', x1: -2.2, y1: -0.9, x2: -2.2, y2: 1.1 },
        {
          kind: 'text',
          x: 0,
          y: 1.54,
          text:
            params.mode === 'blackbody'
              ? `T=${params.tempK}K | λ_max=${state.wienPeakNm.toFixed(1)}nm`
              : `${params.particle} | Ek=${params.kineticEv}eV | λ=${state.deBroglieLambdaM.toExponential(2)}m`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const fs = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';

    if (params.mode === 'blackbody') {
      if (activeLayers.has('main-plot')) {
        const boxTL = worldToScreen(-2.72, 1.72, viewport);
        const boxBR = worldToScreen(2.72, -1.54, viewport);
        const panel = drawInstrumentPanel(
          ctx,
          boxTL.x,
          boxTL.y,
          boxBR.x - boxTL.x,
          boxBR.y - boxTL.y,
          `普朗克黑体辐射光谱仪 · T = ${params.tempK.toFixed(0)} K（λ_max = ${state.wienPeakNm.toFixed(0)} nm）`,
          isPaper,
          viewport
        );

        ctx.save();
        const ox = panel.innerL + 16;
        const barTopY = worldToScreen(-2.2, -1.32, viewport).y;
        const oy = Math.min(panel.innerB - 24, barTopY - 38);
        const pw = Math.max(120, panel.innerR - ox - 10);
        const ph = Math.max(90, oy - panel.innerT - 12);

        const minLam = 150;
        const maxLam = 2000;
        const lamToX = (nm: number) => ox + ((nm - minLam) / (maxLam - minLam)) * pw;

        // 仪器网格
        ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.26)' : 'rgba(148,163,184,0.14)';
        ctx.lineWidth = 1;
        for (let i = 1; i <= 4; i++) {
          const gy = oy - (ph * i) / 4;
          ctx.beginPath();
          ctx.moveTo(ox, gy);
          ctx.lineTo(ox + pw, gy);
          ctx.stroke();
        }
        for (const nmTick of [400, 800, 1200, 1600, 2000]) {
          const gx = lamToX(nmTick);
          ctx.beginPath();
          ctx.moveTo(gx, oy - ph);
          ctx.lineTo(gx, oy);
          ctx.stroke();
        }

        // 可见光波段柔和彩虹带 (380 ~ 760 nm)
        const visL = lamToX(380);
        const visR = lamToX(760);
        const specGrad = ctx.createLinearGradient(visL, 0, visR, 0);
        specGrad.addColorStop(0, 'rgba(139,92,246,0.32)');
        specGrad.addColorStop(0.22, 'rgba(59,130,246,0.32)');
        specGrad.addColorStop(0.46, 'rgba(34,197,94,0.32)');
        specGrad.addColorStop(0.72, 'rgba(234,179,8,0.32)');
        specGrad.addColorStop(1, 'rgba(239,68,68,0.32)');
        ctx.fillStyle = specGrad;
        ctx.fillRect(visL, oy - ph, visR - visL, ph);

        // UV / 可见光 / IR 波段顶标
        ctx.font = labFont(10, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillStyle = isPaper ? '#6d28d9' : '#c4b5fd';
        ctx.fillText('紫外 UV', (ox + visL) * 0.5, oy - ph + 4);
        ctx.fillStyle = ink;
        ctx.fillText('可见光', (visL + visR) * 0.5, oy - ph + 4);
        ctx.fillStyle = accentRose;
        ctx.fillText('红外波段 IR', (visR + ox + pw) * 0.5, oy - ph + 4);

        // 坐标轴
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw, oy);
        ctx.stroke();

        // 归一化参考（以 7500 K 峰值为 1.0）
        const refMax = planckSpectralRadiance(2.897772e6 / 7500, 7500);
        const glowCol = blackbodyRgb(params.tempK);

        // 经典瑞利-金斯紫外灾难警示虚线
        if (params.showClassicalRayleigh) {
          ctx.strokeStyle = accentRose;
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          let started = false;
          let topTipX = visL;
          for (let i = 0; i <= 110; i++) {
            const nm = minLam + (i / 110) * (maxLam - minLam);
            const val = rayleighJeansRadiance(nm, params.tempK) / refMax;
            if (val > 1.06) continue;
            const px = lamToX(nm);
            const py = oy - val * ph;
            if (!started) {
              ctx.moveTo(px, py);
              topTipX = px;
              started = true;
            } else {
              ctx.lineTo(px, py);
            }
          }
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = accentRose;
          ctx.font = labFont(10, viewport, 700, false);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          ctx.fillText('↑ 经典瑞利-金斯（紫外灾难发散）', clamp(topTipX + 6, ox + 6, ox + pw - 190), oy - ph + 20);
        }

        // 普朗克量子曲线 + 曲线下柔和辐射能量渐变填充
        const areaGrad = ctx.createLinearGradient(0, oy - ph, 0, oy);
        areaGrad.addColorStop(0, isPaper ? 'rgba(245,158,11,0.34)' : 'rgba(251,191,36,0.32)');
        areaGrad.addColorStop(1, 'rgba(251,191,36,0.03)');
        ctx.fillStyle = areaGrad;
        ctx.beginPath();
        ctx.moveTo(lamToX(minLam), oy);
        for (let i = 0; i <= 120; i++) {
          const nm = minLam + (i / 120) * (maxLam - minLam);
          const val = clamp(planckSpectralRadiance(nm, params.tempK) / refMax, 0, 1.04);
          ctx.lineTo(lamToX(nm), oy - val * ph);
        }
        ctx.lineTo(lamToX(maxLam), oy);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = accentAmber;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const nm = minLam + (i / 120) * (maxLam - minLam);
          const val = clamp(planckSpectralRadiance(nm, params.tempK) / refMax, 0, 1.04);
          const px = lamToX(nm);
          const py = oy - val * ph;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // 右上内嵌：实时色温发光黑体空腔炉示意窗
        const furnW = Math.round(132 * fs);
        const furnH = Math.round(62 * fs);
        const furnX = ox + pw - furnW - 8;
        const furnY = oy - ph + 26;
        ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)';
        ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.4)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(furnX, furnY, furnW, furnH, 8);
        ctx.fill();
        ctx.stroke();

        const cavX = furnX + 26;
        const cavY = furnY + furnH * 0.5;
        const cavGlow = ctx.createRadialGradient(cavX, cavY, 2, cavX, cavY, 20);
        cavGlow.addColorStop(0, '#ffffff');
        cavGlow.addColorStop(0.45, glowCol);
        cavGlow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cavGlow;
        ctx.beginPath();
        ctx.arc(cavX, cavY, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cavX, cavY, 14, 0.25, Math.PI * 2 - 0.25);
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.fillText('黑体空腔热色', furnX + 48, furnY + 10);
        ctx.fillStyle = accentAmber;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.fillText(`T = ${params.tempK.toFixed(0)} K`, furnX + 48, furnY + 27);
        ctx.fillStyle = muted;
        ctx.font = labFont(9.5, viewport, 600, true);
        ctx.fillText(`P/P₀=${state.relativeStefanPower.toFixed(2)}`, furnX + 48, furnY + 42);

        // 维恩位移峰值标尺点
        if (activeLayers.has('comparison')) {
          const peakX = lamToX(clamp(state.wienPeakNm, minLam, maxLam));
          const peakY = oy - clamp(planckSpectralRadiance(state.wienPeakNm, params.tempK) / refMax, 0, 1.02) * ph;
          ctx.strokeStyle = accentBlue;
          ctx.setLineDash([4, 3]);
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(peakX, peakY);
          ctx.lineTo(peakX, oy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = accentBlue;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(peakX, peakY, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = accentBlue;
          ctx.font = labFont(11, viewport, 700, true);
          ctx.textAlign = peakX > ox + pw * 0.65 ? 'right' : 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(
            `维恩峰 λ_max=${state.wienPeakNm.toFixed(0)}nm`,
            peakX + (peakX > ox + pw * 0.65 ? -8 : 8),
            Math.max(oy - ph + 36, peakY - 6)
          );
        }

        // X 轴波长刻度
        ctx.fillStyle = muted;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const nmTick of [400, 800, 1200, 1600, 2000]) {
          ctx.fillText(`${nmTick}`, lamToX(nmTick), oy + 4);
        }
        ctx.textAlign = 'right';
        ctx.fillText('波长 λ (nm)', ox + pw, oy + 17);

        // 底部直操提示（已消灭假滑槽，改为直接左右拖动蓝色维恩峰值线）
        const tip = worldToScreen(0.55, -1.36, viewport);
        ctx.fillStyle = muted;
        ctx.font = labFont(10.5, viewport, 600, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('← 直接左右拖动蓝色维恩峰值标尺调温（左拖升温、右拖降温）→', tip.x, tip.y);
        ctx.restore();
      }
      return;
    }

    // === 模式二：德布罗意物质波波包与跨越 27 数量级对数标尺仪 ===
    if (activeLayers.has('main-plot')) {
      const boxTL = worldToScreen(-2.72, 1.72, viewport);
      const boxBR = worldToScreen(2.72, -1.54, viewport);
      const particleName =
        params.particle === 'electron' ? '电子 (9.11×10⁻³¹ kg)' : params.particle === 'proton' ? '质子 (1.67×10⁻²⁷ kg)' : '宏观篮球 (0.60 kg)';
      const panel = drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `德布罗意物质波观测仪 · ${particleName} · Ek = ${params.kineticEv} eV`,
        isPaper,
        viewport
      );

      ctx.save();
      // 上部：物质波波包示波视窗
      const scopeX = boxTL.x + 18;
      const scopeY = panel.innerT + 4;
      const scopeW = boxBR.x - boxTL.x - 36;
      const waveMidY = worldToScreen(0, 0.62, viewport).y;
      const scopeH = Math.max(76, (waveMidY - scopeY) * 2);

      ctx.fillStyle = isPaper ? '#ffffff' : 'rgba(2,6,23,0.72)';
      ctx.strokeStyle = isPaper ? '#cbd5e1' : 'rgba(56,189,248,0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(scopeX, scopeY, scopeW, scopeH, 8);
      ctx.fill();
      ctx.stroke();

      // 晶格原子参考点阵（帮助直观理解衍射尺度匹配）
      const waveL = scopeX + 18;
      const waveW = scopeW - 36;
      const cy = scopeY + scopeH * 0.5;
      ctx.fillStyle = isPaper ? 'rgba(22,163,74,0.22)' : 'rgba(74,222,128,0.2)';
      for (let i = 0; i < 11; i++) {
        const ax = waveL + (waveW * (i + 0.5)) / 11;
        ctx.beginPath();
        ctx.arc(ax, scopeY + scopeH - 12, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = accentGreen;
      ctx.font = labFont(9.5, viewport, 600, false);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText('晶体原子点阵参考 (~10⁻¹⁰ m)', scopeX + scopeW - 10, scopeY + scopeH - 5);

      // 中心轴
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.35)' : 'rgba(148,163,184,0.2)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(waveL, cy);
      ctx.lineTo(waveL + waveW, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      // 高斯调制波包（宏观篮球以实体球 + 极密平直线对照）
      const freqVisual =
        params.particle === 'electron'
          ? 2.6 + Math.sqrt(params.kineticEv) * 0.32
          : params.particle === 'proton'
            ? 14
            : 45;
      const amp = params.particle === 'macro-ball' ? 1.8 : Math.min(34, scopeH * 0.34);

      if (params.particle !== 'macro-ball') {
        // 包络虚线
        ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.28)';
        ctx.lineWidth = 1.2;
        for (const sgn of [1, -1] as const) {
          ctx.beginPath();
          for (let i = 0; i <= 100; i++) {
            const u = i / 100;
            const env = Math.exp(-((u - 0.5) ** 2) / 0.085);
            const px = waveL + u * waveW;
            const py = cy - sgn * amp * env;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }

      ctx.strokeStyle = params.particle === 'macro-ball' ? muted : accentBlue;
      ctx.lineWidth = params.particle === 'macro-ball' ? 1.6 : 2.8;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const u = i / 160;
        const env = Math.exp(-((u - 0.5) ** 2) / 0.085);
        const px = waveL + u * waveW;
        const py = cy - amp * env * Math.sin(u * freqVisual * Math.PI * 2 - state.t * 4);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      if (params.particle === 'macro-ball') {
        // 实体橘色篮球示意
        const bx = waveL + waveW * 0.5;
        const bGrad = ctx.createRadialGradient(bx - 5, cy - 5, 2, bx, cy, 18);
        bGrad.addColorStop(0, '#fdba74');
        bGrad.addColorStop(0.65, '#ea580c');
        bGrad.addColorStop(1, '#7c2d12');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(bx, cy, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#431407';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx - 16, cy);
        ctx.lineTo(bx + 16, cy);
        ctx.moveTo(bx, cy - 16);
        ctx.lineTo(bx, cy + 16);
        ctx.stroke();
      }

      // 下部：跨越 27 数量级精密金属对数标尺 (-35 ~ -8)
      if (activeLayers.has('comparison')) {
        const scaleL = worldToScreen(-2.35, -0.45, viewport);
        const scaleR = worldToScreen(2.35, -0.45, viewport);
        const sw = scaleR.x - scaleL.x;
        const mapLog = (lg: number) => scaleL.x + clamp((lg + 35) / 27, 0, 1) * sw;

        // 金属刻度尺条
        ctx.fillStyle = isPaper ? '#e2e8f0' : '#1e293b';
        ctx.strokeStyle = isPaper ? '#64748b' : '#475569';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(scaleL.x, scaleL.y - 5, sw, 10, 5);
        ctx.fill();
        ctx.stroke();

        // 整数数量级短刻度
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1;
        for (let lg = -34; lg <= -8; lg += 2) {
          const tx = mapLog(lg);
          ctx.beginPath();
          ctx.moveTo(tx, scaleL.y - 5);
          ctx.lineTo(tx, scaleL.y + 5);
          ctx.stroke();
        }

        const markers = [
          { lg: -34, text: '宏观篮球 ~10⁻³⁴m', col: accentRose },
          { lg: -15, text: '原子核 ~10⁻¹⁵m', col: muted },
          { lg: -10, text: '晶体间距 ~10⁻¹⁰m', col: accentGreen },
        ] as const;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const mk of markers) {
          const mx = mapLog(mk.lg);
          ctx.strokeStyle = mk.col;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(mx, scaleL.y - 9);
          ctx.lineTo(mx, scaleL.y + 9);
          ctx.stroke();
          ctx.fillStyle = mk.col;
          ctx.fillText(mk.text, mx, scaleL.y + 13);
        }

        // 当前物质波发光游标指针与衍射判据胶囊
        const curX = mapLog(state.deBroglieLog10M);
        ctx.fillStyle = accentAmber;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(curX, scaleL.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const canDiffract = state.deBroglieLog10M >= -12.5;
        const badgeText = `当前 λ = ${state.deBroglieLambdaM.toExponential(2)} m · ${canDiffract ? '可观察明显晶体衍射' : '波动性极弱难以观测'}`;
        ctx.font = labFont(11, viewport, 700, true);
        const bw = ctx.measureText(badgeText).width + 18;
        const bx = clamp(curX, scaleL.x + bw * 0.5, scaleR.x - bw * 0.5);
        ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.95)' : 'rgba(15,23,42,0.9)';
        ctx.strokeStyle = canDiffract ? accentGreen : accentRose;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(bx - bw * 0.5, scaleL.y - 36, bw, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = canDiffract ? accentGreen : accentRose;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, bx, scaleL.y - 25);
      }

      // 底部直操提示（已消灭假滑槽，改为直接拖动波包或对数标尺游标）
      const tip = worldToScreen(0.65, -1.36, viewport);
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 600, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('← 直接左右拖动上方波包示波屏或标尺游标调节动能 Ek →', tip.x, tip.y);
      ctx.restore();
    }
  },
};
export default blackbodyDebrogliePlugin;
