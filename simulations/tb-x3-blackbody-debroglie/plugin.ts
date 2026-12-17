import {
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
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
      step: 5,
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

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'blackbody') {
      const frac = clamp((params.tempK - 2500) / 5000, 0, 1);
      return [
        {
          id: 'drag-blackbody-temp',
          label: `黑体温度 T = ${params.tempK.toFixed(0)} K`,
          position: { x: -2.2 + frac * 4.4, y: -1.32 },
          origin: { x: -2.2, y: -1.32 },
          handleKind: 'point',
          color: '#fbbf24',
          onDrag(worldPos) {
            const f = clamp((worldPos.x + 2.2) / 4.4, 0, 1);
            const nextT = clamp(Math.round((2500 + f * 5000) / 100) * 100, 2500, 7500);
            return { tempK: nextT };
          },
        },
      ];
    }

    const fracE = clamp((params.kineticEv - 1) / 499, 0, 1);
    return [
      {
        id: 'drag-kinetic-ev',
        label: `动能 Ek = ${params.kineticEv.toFixed(0)} eV`,
        position: { x: -2.2 + fracE * 4.4, y: -1.32 },
        origin: { x: -2.2, y: -1.32 },
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const f = clamp((worldPos.x + 2.2) / 4.4, 0, 1);
          const nextEv = clamp(Math.round((1 + f * 499) / 5) * 5 || 1, 1, 500);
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.74)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';

    if (params.mode === 'blackbody') {
      if (activeLayers.has('main-plot')) {
        const boxTL = worldToScreen(-2.68, 1.56, viewport);
        const boxBR = worldToScreen(2.68, -1.52, viewport);
        ctx.save();
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(boxTL.x, boxTL.y, boxBR.x - boxTL.x, boxBR.y - boxTL.y, 12);
        ctx.fill();
        ctx.stroke();

        const ox = boxTL.x + 56;
        const oy = boxBR.y - 68;
        const pw = boxBR.x - boxTL.x - 90;
        const ph = boxBR.y - boxTL.y - 122;

        // 可见光色带背景 (380 nm ~ 760 nm)
        const minLam = 150;
        const maxLam = 2000;
        const lamToX = (nm: number) => ox + ((nm - minLam) / (maxLam - minLam)) * pw;
        const visL = lamToX(380);
        const visR = lamToX(760);
        const specGrad = ctx.createLinearGradient(visL, 0, visR, 0);
        specGrad.addColorStop(0, 'rgba(139,92,246,0.28)');
        specGrad.addColorStop(0.22, 'rgba(59,130,246,0.28)');
        specGrad.addColorStop(0.45, 'rgba(34,197,94,0.28)');
        specGrad.addColorStop(0.7, 'rgba(234,179,8,0.28)');
        specGrad.addColorStop(1, 'rgba(239,68,68,0.28)');
        ctx.fillStyle = specGrad;
        ctx.fillRect(visL, oy - ph, visR - visL, ph);

        // 坐标轴
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(ox, oy - ph);
        ctx.lineTo(ox, oy);
        ctx.lineTo(ox + pw, oy);
        ctx.stroke();

        // 归一化参考：以 7500 K 峰值为 1.0，使升温时整条曲线真实抬高
        const refMax = planckSpectralRadiance((2.897772e6) / 7500, 7500);

        // 经典瑞利-金斯紫外灾难虚线
        if (params.showClassicalRayleigh) {
          ctx.strokeStyle = '#fb7185';
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i <= 100; i++) {
            const nm = minLam + (i / 100) * (maxLam - minLam);
            const val = rayleighJeansRadiance(nm, params.tempK) / refMax;
            if (val > 1.35) continue;
            const px = lamToX(nm);
            const py = oy - val * ph;
            if (!started) {
              ctx.moveTo(px, py);
              started = true;
            } else {
              ctx.lineTo(px, py);
            }
          }
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // 普朗克黑体辐射曲线
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        for (let i = 0; i <= 120; i++) {
          const nm = minLam + (i / 120) * (maxLam - minLam);
          const val = clamp(planckSpectralRadiance(nm, params.tempK) / refMax, 0, 1.15);
          const px = lamToX(nm);
          const py = oy - val * ph;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // 维恩峰值标记点与垂线
        if (activeLayers.has('comparison')) {
          const peakX = lamToX(clamp(state.wienPeakNm, minLam, maxLam));
          const peakY = oy - clamp(planckSpectralRadiance(state.wienPeakNm, params.tempK) / refMax, 0, 1.1) * ph;
          ctx.strokeStyle = '#38bdf8';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(peakX, peakY);
          ctx.lineTo(peakX, oy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(peakX, peakY, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.font = '700 11px ui-monospace, monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`λ_max = ${state.wienPeakNm.toFixed(0)} nm`, peakX + 8, Math.max(boxTL.y + 42, peakY - 4));
        }

        ctx.fillStyle = ink;
        ctx.font = '700 12px system-ui, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(
          `普朗克黑体辐射谱（T = ${params.tempK.toFixed(0)} K | 虚线=经典瑞利-金斯紫外灾难）`,
          boxTL.x + 14,
          boxTL.y + 18
        );

        // 底部滑块轨
        const barL = worldToScreen(-2.2, -1.32, viewport);
        const barR = worldToScreen(2.2, -1.32, viewport);
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(barL.x, barL.y);
        ctx.lineTo(barR.x, barR.y);
        ctx.stroke();
        ctx.fillStyle = muted;
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('← 拖动黄点调节温度 T (2500–7500 K)：温度升高，峰值左移、全波段飙升 →', (barL.x + barR.x) / 2, barL.y - 12);
        ctx.restore();
      }
      return;
    }

    // === 模式二：德布罗意物质波 ===
    if (activeLayers.has('main-plot')) {
      const boxTL = worldToScreen(-2.68, 1.56, viewport);
      const boxBR = worldToScreen(2.68, -1.52, viewport);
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
      ctx.fillText(
        `德布罗意物质波 λ = h / √(2mEk)   当前粒子：${params.particle === 'electron' ? '电子' : params.particle === 'proton' ? '质子' : '宏观篮球 (0.6 kg)'}`,
        boxTL.x + 14,
        boxTL.y + 18
      );

      // 波包示意（微观粒子显示清晰物质波波包，宏观物体近似一条极密直线）
      const waveL = worldToScreen(-2.35, 0.55, viewport);
      const waveR = worldToScreen(2.35, 0.55, viewport);
      const waveW = waveR.x - waveL.x;
      const freqVisual =
        params.particle === 'electron'
          ? 2.2 + Math.sqrt(params.kineticEv) * 0.35
          : params.particle === 'proton'
            ? 14
            : 45;
      ctx.strokeStyle = params.particle === 'macro-ball' ? muted : '#38bdf8';
      ctx.lineWidth = params.particle === 'macro-ball' ? 1.4 : 2.5;
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const env = Math.exp(-((u - 0.5) ** 2) / 0.08);
        const amp = params.particle === 'macro-ball' ? 2 : 34;
        const px = waveL.x + u * waveW;
        const py = waveL.y - amp * env * Math.sin(u * freqVisual * Math.PI * 2 - state.t * 4);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // 数量级对数标尺 (-35 ~ -8)
      if (activeLayers.has('comparison')) {
        const scaleL = worldToScreen(-2.35, -0.38, viewport);
        const scaleR = worldToScreen(2.35, -0.38, viewport);
        const sw = scaleR.x - scaleL.x;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(scaleL.x, scaleL.y);
        ctx.lineTo(scaleR.x, scaleR.y);
        ctx.stroke();

        const mapLog = (lg: number) => scaleL.x + clamp((lg + 35) / 27, 0, 1) * sw;
        const markers = [
          { lg: -34, text: '篮球(10J) ~10⁻³⁴m', col: '#fb7185' },
          { lg: -15, text: '原子核 ~10⁻¹⁵m', col: muted },
          { lg: -10, text: '晶体原子间距 ~10⁻¹⁰m', col: '#4ade80' },
        ];
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.textAlign = 'center';
        for (const mk of markers) {
          const mx = mapLog(mk.lg);
          ctx.strokeStyle = mk.col;
          ctx.beginPath();
          ctx.moveTo(mx, scaleL.y - 8);
          ctx.lineTo(mx, scaleL.y + 8);
          ctx.stroke();
          ctx.fillStyle = mk.col;
          ctx.fillText(mk.text, mx, scaleL.y + 22);
        }

        const curX = mapLog(state.deBroglieLog10M);
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(curX, scaleL.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 12px ui-monospace, monospace';
        ctx.fillText(`当前 λ = ${state.deBroglieLambdaM.toExponential(2)} m`, curX, scaleL.y - 18);
      }

      const barL = worldToScreen(-2.2, -1.32, viewport);
      const barR = worldToScreen(2.2, -1.32, viewport);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(barL.x, barL.y);
      ctx.lineTo(barR.x, barR.y);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.font = '600 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('← 拖动蓝点调节粒子动能 Ek (1–500 eV) →', (barL.x + barR.x) / 2, barL.y - 12);
      ctx.restore();
    }
  },
};
