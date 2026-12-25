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
  selfInductanceEngine,
  type SelfInductanceParams,
  type SelfInductanceState,
} from './engine.js';
import { selfInductancePresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getSelfWavePlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: 0.36, xMax: 2.52, yBot: -0.96, yTop: 1.1 };
  const wTL = worldToScreen(0.08, 1.52, viewport);
  const wBR = worldToScreen(2.64, -1.18, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const ox = wTL.x + Math.round(36 * fs) + 4;
  const innerT = wTL.y + headerH + 14;
  const innerR = wBR.x - 16;
  const innerB = wBR.y - Math.round(24 * fs);
  const pTL = screenToWorld(ox, innerT, viewport);
  const pBR = screenToWorld(innerR, innerB, viewport);
  return { xMin: pTL.x, xMax: pBR.x, yBot: pBR.y, yTop: pTL.y };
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
      step: 0.1,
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'self-circuit-params',
        label: `E=${params.emfV}V / L=${params.inductanceH}H / R_L=${params.coilROhm}Ω`,
        keys: ['emfV', 'inductanceH', 'coilROhm', 'bulbROhm'],
        position: { x: -1.38, y: -1.42 },
        requiredLayer: 'circuit',
      },
    ];
  },

  getControlHandles(_state, params, viewport): ControlHandle[] {
    // 彻底消灭左下假滑槽：直接左右拖动左侧 3D 铁芯自感线圈本体改内阻 R_L；断电模式额外支持左右拖右侧红色断电竖线 t_off
    const lCx = params.mode === 'power-on' ? -0.92 : -1.38;
    const lCy = params.mode === 'power-on' ? 0.88 : 0.16;
    const handles: ControlHandle[] = [
      {
        id: 'drag-coil-r',
        label: `左右拖线圈调内阻 R_L = ${params.coilROhm} Ω`,
        position: { x: lCx + (clamp((params.coilROhm - 2) / 28, 0, 1) - 0.5) * 0.64, y: lCy },
        hitSegment: { from: { x: lCx - 0.36, y: lCy }, to: { x: lCx + 0.36, y: lCy } },
        showLabelWhenIdle: false,
        requiredLayer: 'circuit',
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - (lCx - 0.36)) / 0.72, 0, 1);
          return { coilROhm: clamp(Math.round(2 + f * 28), 2, 30) };
        },
      },
    ];

    if (params.mode === 'power-off') {
      const plot = getSelfWavePlotBox(viewport);
      const swX = plot.xMin + clamp(params.switchOffTimeS / 4.5, 0.08, 0.5) * (plot.xMax - plot.xMin);
      handles.push({
        id: 'drag-switch-off',
        label: `左右拖红虚线调断电时刻 t_off = ${params.switchOffTimeS.toFixed(1)} s`,
        position: { x: swX, y: (plot.yTop + plot.yBot) * 0.5 },
        hitSegment: { from: { x: swX, y: plot.yBot }, to: { x: swX, y: plot.yTop } },
        showLabelWhenIdle: false,
        requiredLayer: 'waveform',
        handleKind: 'point',
        color: '#fb7185',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
          const nextT = clamp(Math.round((f * 4.5) * 5) / 5, 0.4, 2.0);
          return { switchOffTimeS: nextT };
        },
      });
    }
    return handles;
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
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    // 1. 左侧仪器级自感实验电路台（双支路连线 + 立体灯丝灯泡 + 3D 铁芯漆包线线圈 + 闸刀开关 S）
    if (activeLayers.has('circuit')) {
      const boxTL = worldToScreen(-2.62, 1.52, viewport);
      const boxBR = worldToScreen(-0.12, -1.18, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        params.mode === 'power-on'
          ? '通电自感双支路对比实验台'
          : '断电自感“闪亮一下再熄灭”实验台',
        isPaper,
        viewport
      );

      ctx.save();
      // 主回路发光铜导线拓扑
      const topY = worldToScreen(-1.38, 0.88, viewport).y;
      const midY = worldToScreen(-1.38, 0.16, viewport).y;
      const botY = worldToScreen(-1.38, -0.32, viewport).y;
      const leftX = worldToScreen(-2.32, 0, viewport).x;
      const rightX = worldToScreen(-0.42, 0, viewport).x;

      const isClosed = params.mode === 'power-on' || !state.switchOpened;
      // 内部并联环（灯泡与自感支路始终构成闭合自感回路）
      ctx.strokeStyle = isClosed ? accentBlue : (Math.abs(state.bulbACurrentA) > 0.03 ? accentRose : muted);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(leftX, topY, rightX - leftX, midY - topY, 6);
      ctx.stroke();

      // 电源与开关底部主干支路
      ctx.strokeStyle = isClosed ? accentBlue : muted;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(leftX, midY);
      ctx.lineTo(leftX, botY);
      ctx.lineTo((leftX + rightX) * 0.5 - 26, botY);
      ctx.moveTo((leftX + rightX) * 0.5 + 26, botY);
      ctx.lineTo(rightX, botY);
      ctx.lineTo(rightX, midY);
      ctx.stroke();

      // 可动闸刀开关 S
      const swL = (leftX + rightX) * 0.5 - 26;
      const swR = (leftX + rightX) * 0.5 + 26;
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(swL, botY, 4, 0, Math.PI * 2);
      ctx.arc(swR, botY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isClosed ? accentGreen : accentRose;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(swL, botY);
      if (isClosed) {
        ctx.lineTo(swR, botY);
      } else {
        ctx.lineTo(swR - 8, botY - 22);
      }
      ctx.stroke();
      ctx.fillStyle = isClosed ? accentGreen : accentRose;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(isClosed ? '开关 S：闭合' : '开关 S：已断开', (swL + swR) * 0.5, botY + 8);

      // 立体白炽灯丝灯泡绘制函数
      const drawBulb = (wx: number, wy: number, label: string, currentA: number, refSteadyA: number) => {
        const pt = worldToScreen(wx, wy, viewport);
        const rel = clamp(Math.abs(currentA) / Math.max(0.05, refSteadyA), 0, 2.5);
        const glowR = 20 + rel * 24;
        ctx.save();
        if (rel > 0.03) {
          const g = ctx.createRadialGradient(pt.x, pt.y, 4, pt.x, pt.y, glowR);
          g.addColorStop(0, `rgba(254, 240, 138, ${clamp(0.55 * rel, 0.2, 0.98)})`);
          g.addColorStop(0.45, `rgba(250, 204, 21, ${clamp(0.32 * rel, 0.08, 0.68)})`);
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        // 金属螺口底座
        ctx.fillStyle = '#475569';
        ctx.fillRect(pt.x - 8, pt.y + 15, 16, 7);
        // 玻璃球泡
        ctx.fillStyle = rel > 1.25 ? '#fef9c3' : rel > 0.2 ? '#fde047' : isPaper ? 'rgba(226,232,240,0.85)' : 'rgba(30,41,59,0.92)';
        ctx.strokeStyle = rel > 1.25 ? '#fb7185' : '#f59e0b';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 内部钨丝发光灯丝
        ctx.strokeStyle = rel > 0.15 ? '#ffffff' : muted;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(pt.x - 6, pt.y + 10);
        ctx.lineTo(pt.x - 4, pt.y - 2);
        ctx.lineTo(pt.x, pt.y + 3);
        ctx.lineTo(pt.x + 4, pt.y - 2);
        ctx.lineTo(pt.x + 6, pt.y + 10);
        ctx.stroke();

        // 玻璃镜面高光点
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.beginPath();
        ctx.arc(pt.x - 6, pt.y - 6, 3.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`${label}`, pt.x, pt.y + 25);
        ctx.fillStyle = rel > 1.15 ? accentRose : accentAmber;
        ctx.fillText(`${currentA.toFixed(2)} A`, pt.x, pt.y + 39);
        ctx.restore();
      };

      const iRefA = params.emfV / (params.mode === 'power-on' ? params.coilROhm + params.bulbROhm : params.bulbROhm);
      if (params.mode === 'power-on') {
        drawBulb(-1.82, 0.88, 'A₁(串电感)', state.bulbACurrentA, iRefA);
        drawBulb(-0.92, 0.16, 'A₂(纯电阻)', state.bulb2CurrentA, iRefA);
      } else {
        drawBulb(-1.38, 0.88, '灯泡 A', state.bulbACurrentA, iRefA);
      }

      // 3D 带铁芯漆包铜线自感线圈 L
      const lCx = params.mode === 'power-on' ? -0.92 : -1.38;
      const lCy = params.mode === 'power-on' ? 0.88 : 0.16;
      const lPt = worldToScreen(lCx, lCy, viewport);
      const lW = 74;
      const lH = 28;
      ctx.fillStyle = isPaper ? '#64748b' : '#334155';
      ctx.fillRect(lPt.x - lW * 0.5 - 4, lPt.y - lH * 0.3, lW + 8, lH * 0.6);
      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(lPt.x - lW * 0.5 - 4, lPt.y - lH * 0.3, lW + 8, lH * 0.6);
      for (let c = 0; c < 6; c++) {
        const cx = lPt.x - lW * 0.42 + (lW * 0.84 * c) / 5;
        const wireG = ctx.createLinearGradient(cx, lPt.y - lH * 0.5, cx, lPt.y + lH * 0.5);
        wireG.addColorStop(0, '#92400e');
        wireG.addColorStop(0.35, '#fde68a');
        wireG.addColorStop(0.7, '#d97706');
        wireG.addColorStop(1, '#78350f');
        ctx.strokeStyle = wireG;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, lPt.y - lH * 0.5);
        ctx.lineTo(cx + 3, lPt.y + lH * 0.5);
        ctx.stroke();
      }
      ctx.fillStyle = accentBlue;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`自感 L=${params.inductanceH}H · I_L=${state.coilCurrentA.toFixed(2)}A`, lPt.x, lPt.y - lH * 0.55 - 2);

      // 底部高对比结论横幅
      const stPt = worldToScreen(-1.38, -0.84, viewport);
      const willFlash = params.coilROhm < params.bulbROhm;
      const isFlashing = params.mode === 'power-off' && state.switchOpened && state.flashRatio > 1.15;
      const badgeCol = isFlashing ? accentRose : accentGreen;
      const verdictText =
        params.mode === 'power-on'
          ? '● 通电自感：A₂ 立即亮，A₁ 因自感阻碍渐亮'
          : state.switchOpened
            ? willFlash
              ? `★ 断电闪亮！I_A 反向突跳（${state.flashRatio.toFixed(1)}× 功率）`
              : '● 开关已断：R_L ≥ R_A，直接渐灭不闪亮'
            : `● 稳态运行中（将于 t=${params.switchOffTimeS.toFixed(1)}s 断开）`;
      ctx.fillStyle = isPaper ? 'rgba(241,245,249,0.95)' : '#07101e';
      ctx.strokeStyle = badgeCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(boxTL.x + 12, stPt.y - 14, boxBR.x - boxTL.x - 24, 28, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = badgeCol;
      ctx.font = labFont(11, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(verdictText, stPt.x, stPt.y);
      ctx.restore();
    }

    // 2. 右侧仪器级实时 I_A(t) 示波图（带网格、零基线、断电红虚线与实时高亮扫描点）
    if (activeLayers.has('waveform')) {
      const wTL = worldToScreen(0.08, 1.52, viewport);
      const wBR = worldToScreen(2.64, -1.18, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        wTL.x,
        wTL.y,
        wBR.x - wTL.x,
        wBR.y - wTL.y,
        '灯泡电流 I_A(t) 示波图（含断电反向闪亮突跳）',
        isPaper,
        viewport
      );

      ctx.save();
      const ox = innerL + 4;
      const pw = Math.max(40, innerR - ox);
      const oy = params.mode === 'power-off' ? innerT + (innerB - innerT) * 0.54 : innerB - 4;
      const halfH = params.mode === 'power-off' ? (innerB - innerT) * 0.44 : (innerB - innerT) - 8;
      const tMax = 4.5;
      const iMax = Math.max(params.emfV / Math.min(params.coilROhm, params.bulbROhm), 0.5) * 1.15;

      // 网格与刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const yTicks = params.mode === 'power-off' ? [-1, -0.5, 0, 0.5, 1] : [0, 0.5, 1];
      for (const f of yTicks) {
        const gy = oy - f * halfH;
        ctx.beginPath();
        ctx.moveTo(ox, gy);
        ctx.lineTo(ox + pw, gy);
        ctx.stroke();
        ctx.fillText(`${(iMax * f).toFixed(1)}`, ox - 5, gy);
      }

      // 断电时刻垂直警示虚线
      if (params.mode === 'power-off') {
        const swX = ox + clamp(params.switchOffTimeS / tMax, 0, 1) * pw;
        ctx.strokeStyle = accentRose;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(swX, innerT);
        ctx.lineTo(swX, innerB);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = accentRose;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`t断=${params.switchOffTimeS.toFixed(1)}s`, swX + 4, innerT + 2);
      }

      // 主轴
      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(ox, innerT - 2);
      ctx.lineTo(ox, innerB + 2);
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + pw + 3, oy);
      ctx.stroke();

      // 完整理论电流曲线（外晕 + 亮芯）
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= 120; i++) {
        const tt = (tMax * i) / 120;
        const sSample = selfInductanceEngine.step(selfInductanceEngine.createInitialState(params), params, tt).nextState;
        pts.push({ x: ox + (tt / tMax) * pw, y: oy - (sSample.bulbACurrentA / iMax) * halfH });
      }
      ctx.strokeStyle = 'rgba(251,191,36,0.28)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // 当前时刻脉冲高亮扫描点
      const curX = ox + clamp(state.t / tMax, 0, 1) * pw;
      const curY = oy - (state.bulbACurrentA / iMax) * halfH;
      ctx.fillStyle = accentRose;
      ctx.beginPath();
      ctx.arc(curX, curY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      ctx.fillStyle = borderCol;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(`t = ${state.t.toFixed(2)} s · I_A = ${state.bulbACurrentA.toFixed(2)} A`, ox + pw, innerB - 12);
      ctx.restore();
    }
  },
};
export default selfInductancePlugin;
