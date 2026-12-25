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
  inductorCapacitorAcEngine,
  type InductorCapacitorAcParams,
  type InductorCapacitorAcState,
} from './engine.js';
import { inductorCapacitorAcPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getAcPlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: 0.42, xMax: 2.52, yBot: -0.9, yTop: 1.02 };
  const pTL = worldToScreen(0.08, 1.58, viewport);
  const pBR = worldToScreen(2.64, -1.16, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = pTL.x + Math.round(36 * fs) + 8;
  const oy = pBR.y - Math.round(24 * fs) - 14;
  const pw = Math.max(80, pBR.x - 16 - ox - 6);
  const ph = Math.max(70, oy - (pTL.y + headerH + 14) - 18);
  const wTL = screenToWorld(ox, oy - ph, viewport);
  const wBR = screenToWorld(ox + pw, oy, viewport);
  return { xMin: wTL.x, xMax: wBR.x, yBot: wBR.y, yTop: wTL.y };
}

function drawLabBulb(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  brightness: number,
  isPaper: boolean
): void {
  const b = clamp(brightness, 0, 1);
  ctx.save();
  // 外层暖光晕
  if (b > 0.04) {
    const glowR = 16 + b * 28;
    const g = ctx.createRadialGradient(cx, cy, 3, cx, cy, glowR);
    g.addColorStop(0, `rgba(253, 224, 71, ${0.32 + b * 0.65})`);
    g.addColorStop(0.55, `rgba(250, 204, 21, ${0.12 + b * 0.3})`);
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 金属螺口灯座
  ctx.fillStyle = isPaper ? '#64748b' : '#94a3b8';
  ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(cx - 7, cy + 12, 14, 8, 2);
  ctx.fill();
  ctx.stroke();

  // 玻璃球泡
  const bulbGrad = ctx.createRadialGradient(cx - 5, cy - 5, 2, cx, cy, 16);
  if (b > 0.08) {
    bulbGrad.addColorStop(0, '#fef9c3');
    bulbGrad.addColorStop(0.6, `rgba(250, 204, 21, ${0.35 + b * 0.65})`);
    bulbGrad.addColorStop(1, `rgba(217, 119, 6, ${0.4 + b * 0.5})`);
  } else {
    bulbGrad.addColorStop(0, isPaper ? '#f8fafc' : '#475569');
    bulbGrad.addColorStop(1, isPaper ? '#cbd5e1' : '#1e293b');
  }
  ctx.fillStyle = bulbGrad;
  ctx.strokeStyle = b > 0.1 ? '#f59e0b' : isPaper ? '#64748b' : '#94a3b8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 内部双支架与锯齿钨丝
  ctx.strokeStyle = b > 0.15 ? '#ffffff' : isPaper ? '#64748b' : '#94a3b8';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy + 12);
  ctx.lineTo(cx - 4, cy + 1);
  ctx.lineTo(cx - 2, cy - 3);
  ctx.lineTo(cx, cy + 1);
  ctx.lineTo(cx + 2, cy - 3);
  ctx.lineTo(cx + 4, cy + 1);
  ctx.lineTo(cx + 4, cy + 12);
  ctx.stroke();

  // 玻璃反光弧
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 10.5, -Math.PI * 0.8, -Math.PI * 0.45);
  ctx.stroke();
  ctx.restore();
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
      step: 1,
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
    { key: 'currentRA', label: '电阻支路有效值 I_R', unit: 'A', color: '#94a3b8' },
    { key: 'currentLA', label: '电感支路有效值 I_L', unit: 'A', color: '#38bdf8' },
    { key: 'currentCA', label: '电容支路有效值 I_C', unit: 'A', color: '#4ade80' },
    { key: 'xlOhm', label: '感抗 X_L（稳态）', unit: 'Ω', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.72, minY: -1.65, maxY: 1.67 }),

  engine: inductorCapacitorAcEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'ac-source-params',
        label: `${params.sourceType === 'dc' ? 'DC' : 'AC'} ${params.voltageV}V`,
        keys: ['sourceType', 'voltageV'],
        position: { x: -2.36, y: -1.36 },
        requiredLayer: 'branches',
      },
      {
        id: 'ac-lc-params',
        label: `L=${params.inductanceMh}mH / C=${params.capacitanceUf}μF`,
        keys: ['inductanceMh', 'capacitanceUf', 'bulbROhm'],
        position: { x: -0.9, y: -1.36 },
        requiredLayer: 'branches',
      },
    ];
  },

  getControlHandles(_state, params, viewport): ControlHandle[] {
    const plot = getAcPlotBox(viewport);
    const frac = clamp(params.freqHz / 400, 0.025, 1);
    const fx = plot.xMin + frac * (plot.xMax - plot.xMin);
    const fy = (plot.yTop + plot.yBot) * 0.5;
    return [
      {
        id: 'drag-frequency',
        label: `左右拖扫描线调频 f = ${params.freqHz} Hz`,
        position: { x: fx, y: fy },
        hitSegment: { from: { x: fx, y: plot.yBot }, to: { x: fx, y: plot.yTop } },
        showLabelWhenIdle: false,
        requiredLayer: 'freq-plot',
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
          const nextHz = clamp(Math.round((f * 400) / 5) * 5, 10, 400);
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
        label: '三支路电流有效值对比（慢放动画仅演示相位，非物理秒制瞬时量）',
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
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const isDc = params.sourceType === 'dc';

    // 1. 左侧精密仪器三并联支路实验电路台
    if (activeLayers.has('branches')) {
      const boxTL = worldToScreen(-2.64, 1.58, viewport);
      const boxBR = worldToScreen(-0.08, -1.16, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        isDc ? '直流 DC：电感通直 / 电容隔直' : `交变 AC (${params.freqHz} Hz) 三支路对比台`,
        isPaper,
        viewport
      );

      ctx.save();
      const busTopY = worldToScreen(-2.0, 0.96, viewport).y;
      const busBotY = worldToScreen(-2.0, -0.82, viewport).y;
      const srcX = worldToScreen(-2.36, 0, viewport).x;
      const busRightX = worldToScreen(-0.46, 0, viewport).x;

      // 铜质上下汇流排与左侧信号源干路
      ctx.strokeStyle = isPaper ? '#b45309' : '#d97706';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(srcX, busTopY);
      ctx.lineTo(busRightX, busTopY);
      ctx.moveTo(srcX, busBotY);
      ctx.lineTo(busRightX, busBotY);
      ctx.moveTo(srcX, busTopY);
      ctx.lineTo(srcX, busBotY);
      ctx.stroke();

      // 左侧 AC / DC 电源信号发生器符号
      const srcMidY = (busTopY + busBotY) * 0.5;
      ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(srcX, srcMidY, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2;
      if (isDc) {
        ctx.beginPath();
        ctx.moveTo(srcX - 7, srcMidY - 4);
        ctx.lineTo(srcX + 7, srcMidY - 4);
        ctx.moveTo(srcX - 4, srcMidY + 4);
        ctx.lineTo(srcX + 4, srcMidY + 4);
        ctx.stroke();
      } else {
        ctx.beginPath();
        for (let i = -8; i <= 8; i++) {
          const sx = srcX + i;
          const sy = srcMidY - Math.sin((i / 8) * Math.PI) * 5.5;
          if (i === -8) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${params.voltageV}V`, srcX, srcMidY + 20);

      const branches = [
        {
          kind: 'R' as const,
          wx: -1.82,
          tag: '纯电阻 R',
          sub: `R=${params.bulbROhm}Ω`,
          cur: state.currentRA,
          inst: isDc ? state.currentRA : state.instantVoltageV / Math.max(1, params.bulbROhm),
          col: isPaper ? '#475569' : '#94a3b8',
        },
        {
          kind: 'L' as const,
          wx: -1.16,
          tag: '电感 L',
          sub: isDc ? 'X_L=0Ω' : `X_L=${state.xlOhm.toFixed(0)}Ω`,
          cur: state.currentLA,
          inst: state.instantCurrentLA,
          col: accentBlue,
        },
        {
          kind: 'C' as const,
          wx: -0.48,
          tag: '电容 C',
          sub: isDc ? 'X_C=∞' : `X_C=${state.xcOhm.toFixed(0)}Ω`,
          cur: state.currentCA,
          inst: state.instantCurrentCA,
          col: accentGreen,
        },
      ];

      const iMaxRef = Math.max(0.1, state.currentRA);
      for (const b of branches) {
        const bx = worldToScreen(b.wx, 0, viewport).x;
        const bulbY = worldToScreen(b.wx, 0.36, viewport).y;
        const elemY = worldToScreen(b.wx, -0.34, viewport).y;

        // 支路连接导线与汇流焊点
        ctx.strokeStyle = b.col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(bx, busTopY);
        ctx.lineTo(bx, busBotY);
        ctx.stroke();
        for (const jy of [busTopY, busBotY]) {
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(bx, jy, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // 流动电流脉动光点（亮度与瞬时电流成正比）
        const rel = clamp(b.cur / iMaxRef, 0, 1);
        if (rel > 0.04) {
          const pulsePhase = isDc ? (state.t * 1.4) % 1 : 0.5 + 0.35 * Math.sin(state.t * 4 + (b.kind === 'L' ? -0.9 : b.kind === 'C' ? 0.9 : 0));
          const dotY = busTopY + 14 + pulsePhase * (bulbY - 22 - (busTopY + 14));
          ctx.fillStyle = b.col;
          ctx.beginPath();
          ctx.arc(bx, dotY, 3.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // 立体白炽灯（亮度按电功率比例 I²）
        drawLabBulb(ctx, bx, bulbY, Math.pow(rel, 1.35), isPaper);

        // 真实立体元件绘件
        if (b.kind === 'R') {
          // 四色环碳膜电阻
          ctx.fillStyle = isPaper ? '#fde68a' : '#d6b88e';
          ctx.strokeStyle = isPaper ? '#92400e' : '#78350f';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(bx - 12, elemY - 20, 24, 40, 6);
          ctx.fill();
          ctx.stroke();
          const bands = ['#b91c1c', '#0f172a', '#d97706', '#eab308'];
          bands.forEach((bc, idx) => {
            ctx.fillStyle = bc;
            ctx.fillRect(bx - 11, elemY - 13 + idx * 8, 22, 3.5);
          });
        } else if (b.kind === 'L') {
          // 叠片铁芯 + 紫铜漆包线绕组电感器
          ctx.fillStyle = isPaper ? '#64748b' : '#475569';
          ctx.fillRect(bx - 6, elemY - 24, 12, 48);
          for (let i = 0; i < 6; i++) {
            const wy = elemY - 18 + i * 7.2;
            const cGrad = ctx.createLinearGradient(bx - 16, wy, bx + 16, wy);
            cGrad.addColorStop(0, '#92400e');
            cGrad.addColorStop(0.5, '#fb923c');
            cGrad.addColorStop(1, '#7c2d12');
            ctx.fillStyle = cGrad;
            ctx.beginPath();
            ctx.roundRect(bx - 15, wy - 2.6, 30, 5.2, 2.5);
            ctx.fill();
          }
        } else {
          // 双平行金属极板电容器（中间介质 + 充放电微光）
          ctx.fillStyle = isPaper ? '#f8fafc' : '#0f172a';
          ctx.fillRect(bx - 16, elemY - 12, 32, 24);
          ctx.fillStyle = isPaper ? 'rgba(74,222,128,0.18)' : 'rgba(74,222,128,0.16)';
          ctx.fillRect(bx - 14, elemY - 5, 28, 10);
          ctx.fillStyle = accentGreen;
          ctx.fillRect(bx - 16, elemY - 9, 32, 4);
          ctx.fillRect(bx - 16, elemY + 5, 32, 4);
          // 直流满充隔断符号
          if (isDc) {
            ctx.fillStyle = accentRose;
            ctx.font = labFont(9.5, viewport, 700, true);
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('隔断', bx, elemY);
          }
        }

        // 顶标题、阻抗副标、底电流数显
        ctx.fillStyle = ink;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(b.tag, bx, busTopY - 6);

        ctx.fillStyle = muted;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.textBaseline = 'top';
        ctx.fillText(b.sub, bx, elemY + 26);

        ctx.fillStyle = b.col;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.fillText(`${b.cur.toFixed(2)} A`, bx, busBotY + 8);
      }
      ctx.restore();
    }

    // 2. 右侧精密双通道频率响应分析仪 I(f)
    if (activeLayers.has('freq-plot')) {
      const pTL = worldToScreen(0.08, 1.58, viewport);
      const pBR = worldToScreen(2.64, -1.16, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        '频响分析仪：电感(通低) vs 电容(通高)',
        isPaper,
        viewport
      );

      ctx.save();
      const ox = panel.innerL + 8;
      const oy = panel.innerB - 14;
      const pw = Math.max(80, panel.innerR - ox - 6);
      const ph = Math.max(70, oy - panel.innerT - 18);

      // 仪器示波网格
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const gx = ox + (pw * i) / 4;
        const gy = oy - (ph * i) / 4;
        ctx.beginPath();
        ctx.moveTo(gx, oy - ph);
        ctx.lineTo(gx, oy);
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
      }

      // 坐标轴
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, oy - ph);
      ctx.lineTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      const fMax = 400;
      const iMax = Math.max(0.1, state.currentRA) * 1.15;
      const L = params.inductanceMh * 1e-3;
      const C = params.capacitanceUf * 1e-6;

      // 纯电阻基准水平虚线 I_R
      const yRef = oy - (state.currentRA / iMax) * ph;
      ctx.strokeStyle = isPaper ? 'rgba(100,116,139,0.55)' : 'rgba(148,163,184,0.5)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ox, yRef);
      ctx.lineTo(ox + pw, yRef);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`I_R=${state.currentRA.toFixed(2)}A`, ox + pw, yRef - 3);

      // 电感通低阻高曲线 I_L(f)（蓝色）
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.8;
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

      // 电容通高阻低曲线 I_C(f)（绿色）
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.8;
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

      // 自动标出 X_L = X_C 等流交点 f₀ = 1/(2π√LC)
      const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
      if (f0 >= 10 && f0 <= fMax) {
        const x0 = ox + (f0 / fMax) * pw;
        const xl0 = 2 * Math.PI * f0 * L;
        const i0 = params.voltageV / Math.hypot(params.bulbROhm, xl0);
        const y0 = oy - (i0 / iMax) * ph;
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x0, y0, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = accentRose;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = x0 > ox + pw * 0.72 ? 'right' : 'left';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`等流 f₀=${f0.toFixed(0)}Hz`, x0 + (x0 > ox + pw * 0.72 ? -8 : 8), y0 - 6);
      }

      // 当前频率扫描游标与双采样发光点
      if (!isDc) {
        const fx = ox + (clamp(params.freqHz, 0, fMax) / fMax) * pw;
        ctx.strokeStyle = accentAmber;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(fx, oy - ph);
        ctx.lineTo(fx, oy);
        ctx.stroke();
        ctx.setLineDash([]);

        const yL = oy - (state.currentLA / iMax) * ph;
        const yC = oy - (state.currentCA / iMax) * ph;
        for (const [py, col] of [
          [yL, accentBlue],
          [yC, accentGreen],
        ] as const) {
          ctx.fillStyle = col;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(fx, py, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // X 轴频率刻度与图例
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const fTick of [0, 100, 200, 300, 400]) {
        ctx.fillText(`${fTick}`, ox + (fTick / fMax) * pw, oy + 4);
      }
      ctx.textAlign = 'right';
      ctx.fillText('f (Hz)', ox + pw, oy + 17);

      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentBlue;
      ctx.fillText('● 电感 I_L (通低阻高)', ox + 4, panel.innerT - 2);
      ctx.fillStyle = accentGreen;
      ctx.fillText('● 电容 I_C (通高阻低)', ox + pw * 0.5, panel.innerT - 2);
      ctx.restore();
    }

    // 3. 底部直操提示（已消灭假滑槽，改为直接左右拖频响扫描线）
    const tip = worldToScreen(1.36, -1.42, viewport);
    ctx.save();
    ctx.fillStyle = muted;
    ctx.font = labFont(10.5, viewport, 600, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('← 直接拖动上方黄色频率扫描线实时调节 f →', tip.x, tip.y);
    ctx.restore();
  },
};
export default inductorCapacitorAcPlugin;
