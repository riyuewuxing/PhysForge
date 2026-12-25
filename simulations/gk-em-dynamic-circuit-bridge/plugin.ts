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
  dynamicCircuitBridgeEngine,
  type DynamicCircuitBridgeParams,
  type DynamicCircuitBridgeState,
} from './engine.js';
import { dynamicCircuitBridgePresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getBridgeCurvePlotBox(viewport?: Viewport): {
  xMin: number;
  xMax: number;
  yBot: number;
  yTop: number;
} {
  if (!viewport) return { xMin: 0.36, xMax: 2.5, yBot: -1.04, yTop: 1.18 };
  const pTL = worldToScreen(0.08, 1.56, viewport);
  const pBR = worldToScreen(2.62, -1.24, viewport);
  const fs = labFontScale(viewport);
  const headerH = Math.round(26 * fs);
  const innerL = pTL.x + Math.round(36 * fs) + 8;
  const innerR = pBR.x - 16 - 6;
  const innerT = pTL.y + headerH + 14 + 6;
  const innerB = pBR.y - Math.round(24 * fs) - 10;
  const wTL = screenToWorld(innerL, innerT, viewport);
  const wBR = screenToWorld(innerR, innerB, viewport);
  return { xMin: wTL.x, xMax: wBR.x, yBot: wBR.y, yTop: wTL.y };
}

function drawArmResistor(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  isAdjustable: boolean,
  isPaper: boolean
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 24) return;
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const halfL = 17;
  const halfW = 7.5;

  const pt = (l: number, w: number) => ({ x: mx + ux * l + nx * w, y: my + uy * l + ny * w });
  const c0 = pt(-halfL, -halfW);
  const c1 = pt(halfL, -halfW);
  const c2 = pt(halfL, halfW);
  const c3 = pt(-halfL, halfW);

  ctx.save();
  ctx.fillStyle = isAdjustable
    ? isPaper
      ? '#bbf7d0'
      : '#166534'
    : isPaper
      ? '#fde68a'
      : '#d6b88e';
  ctx.strokeStyle = isAdjustable ? (isPaper ? '#15803d' : '#4ade80') : isPaper ? '#92400e' : '#78350f';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(c0.x, c0.y);
  ctx.lineTo(c1.x, c1.y);
  ctx.lineTo(c2.x, c2.y);
  ctx.lineTo(c3.x, c3.y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 三道色环
  const cols = isAdjustable ? ['#22c55e', '#facc15', '#38bdf8'] : ['#b91c1c', '#0f172a', '#d97706'];
  for (let i = 0; i < 3; i++) {
    const pos = -9 + i * 9;
    const b1 = pt(pos, -halfW + 1);
    const b2 = pt(pos, halfW - 1);
    ctx.strokeStyle = cols[i]!;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();
  }

  // 可调电阻斜向滑臂箭头
  if (isAdjustable) {
    const a1 = pt(-12, halfW + 6);
    const a2 = pt(12, -halfW - 6);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a1.x, a1.y);
    ctx.lineTo(a2.x, a2.y);
    ctx.stroke();
  }
  ctx.restore();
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
  timeSemantics: 'static-analytic',
  classroomStatic: () => true,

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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'bridge-source',
        label: `电源 ${params.emfV}V / r=${params.internalROhm}Ω`,
        keys: ['emfV', 'internalROhm'],
        position: { x: -1.10, y: 1.28 },
        requiredLayer: 'bridge',
      },
      {
        id: 'bridge-arms',
        label: '桥臂 R₁/R₂/R₃',
        keys: ['r1Ohm', 'r2Ohm', 'r3Ohm'],
        position: { x: -2.58, y: -0.82 },
        requiredLayer: 'bridge',
      },
      ...(params.mode === 'rc-bridge'
        ? [
            {
              id: 'bridge-cap',
              label: `电容 ${params.capUf}μF`,
              keys: ['capUf'],
              position: { x: -2.58, y: 1.08 },
              requiredLayer: 'bridge',
            },
          ]
        : []),
    ];
  },

  getControlHandles(state, params, viewport): ControlHandle[] {
    const plot = getBridgeCurvePlotBox(viewport);
    const frac = clamp((params.r4Ohm - 5) / 55, 0, 1);
    const uMax = Math.max(4, params.emfV * 0.72);
    const curX = plot.xMin + frac * (plot.xMax - plot.xMin);
    const midY = (plot.yTop + plot.yBot) * 0.5;
    const halfH = (plot.yTop - plot.yBot) * 0.46;
    const curY = midY + clamp(state.uBridgeV / uMax, -1, 1) * halfH;

    // 1. 直接拖动右侧特性曲线的当前工作点/竖直扫描线；2. 直接拖动左侧菱形电桥 R₄ 绿色可调滑臂电阻
    const rightNode = { x: -0.48, y: 0.16 };
    const botNode = { x: -1.35, y: -0.72 };
    const r4Mid = { x: (rightNode.x + botNode.x) * 0.5, y: (rightNode.y + botNode.y) * 0.5 };

    return [
      {
        id: 'drag-r4',
        label: `拖动扫描线调 R₄ = ${params.r4Ohm} Ω`,
        position: { x: curX, y: curY },
        hitSegment: { from: { x: curX, y: plot.yBot }, to: { x: curX, y: plot.yTop } },
        showLabelWhenIdle: false,
        requiredLayer: 'curve',
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const f = clamp((worldPos.x - plot.xMin) / Math.max(0.2, plot.xMax - plot.xMin), 0, 1);
          return { r4Ohm: clamp(Math.round(5 + f * 55), 5, 60) };
        },
      },
      {
        id: 'drag-r4-arm',
        label: `上下拖滑臂调 R₄ = ${params.r4Ohm} Ω`,
        position: r4Mid,
        hitSegment: { from: rightNode, to: botNode },
        showWhenIdle: false,
        requiredLayer: 'bridge',
        handleKind: 'point',
        color: '#4ade80',
        onDrag(worldPos) {
          const f = clamp((worldPos.y - botNode.y) / Math.max(0.2, rightNode.y - botNode.y), 0, 1);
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
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const balanced = Math.abs(state.uBridgeV) < 0.05;

    // 1. 左侧精密菱形电桥实验台
    if (activeLayers.has('bridge')) {
      const boxTL = worldToScreen(-2.62, 1.56, viewport);
      const boxBR = worldToScreen(-0.08, -1.24, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        params.mode === 'rc-bridge'
          ? `含容菱形电桥 · U_外 = ${state.terminalV.toFixed(2)} V (r=${params.internalROhm}Ω)`
          : `惠斯通电桥平衡仪 · E = ${params.emfV} V (r=${params.internalROhm}Ω)`,
        isPaper,
        viewport
      );

      const top = worldToScreen(-1.35, 1.04, viewport);
      const left = worldToScreen(-2.22, 0.16, viewport);
      const right = worldToScreen(-0.48, 0.16, viewport);
      const bot = worldToScreen(-1.35, -0.72, viewport);

      ctx.save();
      // 菱形铜导线框架
      ctx.strokeStyle = isPaper ? '#b45309' : '#d97706';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(left.x, left.y);
      ctx.lineTo(bot.x, bot.y);
      ctx.lineTo(right.x, right.y);
      ctx.closePath();
      ctx.stroke();

      // 上下电源端接线桩 (+U_外 / 0V)
      ctx.fillStyle = accentRose;
      ctx.beginPath();
      ctx.arc(top.x, top.y, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accentBlue;
      ctx.beginPath();
      ctx.arc(bot.x, bot.y, 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = accentRose;
      ctx.fillText(`+ ${state.terminalV.toFixed(1)}V`, top.x, top.y - 6);
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentBlue;
      ctx.fillText('GND 0V', bot.x, bot.y + 6);

      // 四臂实体斜向色环电阻（R₄ 绿色可调滑臂）
      drawArmResistor(ctx, top.x, top.y, left.x, left.y, false, isPaper);
      drawArmResistor(ctx, left.x, left.y, bot.x, bot.y, false, isPaper);
      drawArmResistor(ctx, top.x, top.y, right.x, right.y, false, isPaper);
      drawArmResistor(ctx, right.x, right.y, bot.x, bot.y, true, isPaper);

      // 中间桥臂连线 + 电容器极板（带 +/− 极性）或偏转检流计 G
      ctx.strokeStyle = balanced ? accentGreen : accentAmber;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.lineTo(right.x, right.y);
      ctx.stroke();

      const midX = (left.x + right.x) * 0.5;
      const midY = left.y;
      if (params.mode === 'rc-bridge') {
        // 真实双平行极板电容器 + 极性电荷标注
        ctx.fillStyle = isPaper ? '#f8fafc' : '#0f172a';
        ctx.fillRect(midX - 16, midY - 18, 32, 36);
        const leftPos = state.uBridgeV > 0.05;
        const rightPos = state.uBridgeV < -0.05;
        ctx.fillStyle = leftPos ? accentRose : rightPos ? accentBlue : accentGreen;
        ctx.fillRect(midX - 10, midY - 16, 4.5, 32);
        ctx.fillStyle = rightPos ? accentRose : leftPos ? accentBlue : accentGreen;
        ctx.fillRect(midX + 5.5, midY - 16, 4.5, 32);

        if (!balanced) {
          ctx.font = labFont(11, viewport, 700, true);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = leftPos ? accentRose : accentBlue;
          ctx.fillText(leftPos ? '+' : '−', midX - 20, midY - 12);
          ctx.fillStyle = rightPos ? accentRose : accentBlue;
          ctx.fillText(rightPos ? '+' : '−', midX + 20, midY - 12);
        }
        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`C=${params.capUf}μF`, midX, midY + 20);
      } else {
        // 圆形中零式灵敏检流计 G（指针随 U_AB 偏转）
        ctx.fillStyle = isPaper ? '#ffffff' : '#0f172a';
        ctx.strokeStyle = balanced ? accentGreen : accentAmber;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(midX, midY, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 表盘刻度弧
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(midX, midY + 2, 13, Math.PI * 1.2, Math.PI * 1.8);
        ctx.stroke();

        // 实时偏转红针（平衡时直指 12 点）
        const defl = clamp(state.uBridgeV / Math.max(2, params.emfV * 0.45), -1, 1) * 0.75;
        const pAng = -Math.PI * 0.5 + defl;
        ctx.strokeStyle = balanced ? accentGreen : accentRose;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(midX, midY + 6);
        ctx.lineTo(midX + Math.cos(pAng) * 14, midY + 6 + Math.sin(pAng) * 14);
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText('G', midX, midY + 7);
      }

      // 四电阻清晰数值标注
      const rLabels = [
        [(top.x + left.x) * 0.5 - 32, (top.y + left.y) * 0.5 - 10, `R₁=${params.r1Ohm}Ω`, ink],
        [(bot.x + left.x) * 0.5 - 32, (bot.y + left.y) * 0.5 + 10, `R₂=${params.r2Ohm}Ω`, ink],
        [(top.x + right.x) * 0.5 + 32, (top.y + right.y) * 0.5 - 10, `R₃=${params.r3Ohm}Ω`, ink],
        [(bot.x + right.x) * 0.5 + 32, (bot.y + right.y) * 0.5 + 10, `R₄=${params.r4Ohm}Ω`, accentGreen],
      ] as const;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [lx, ly, txt, col] of rLabels) {
        ctx.fillStyle = col;
        ctx.fillText(txt, lx, ly);
      }

      // A、B 节点焊点与电势标牌
      const phiA = state.iLeftA * params.r2Ohm;
      const phiB = state.iRightA * params.r4Ohm;
      for (const [pt, tag, phi, col, dx] of [
        [left, 'A', phiA, state.uBridgeV >= 0 ? accentRose : accentBlue, -14],
        [right, 'B', phiB, state.uBridgeV <= 0 ? accentRose : accentBlue, 14],
      ] as const) {
        ctx.fillStyle = col;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = col;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${tag}:${phi.toFixed(1)}V`, pt.x + dx, pt.y - 10);
      }

      // 底部平衡/电量状态徽章
      const pillY = boxBR.y - 22;
      const statusText = balanced
        ? '★ 电桥平衡：R₁R₄ = R₂R₃ ⇒ U_AB = 0'
        : `U_AB = ${state.uBridgeV >= 0 ? '+' : ''}${state.uBridgeV.toFixed(2)} V | Q = ${state.capChargeUc.toFixed(1)} μC`;
      ctx.fillStyle = balanced ? accentGreen : accentAmber;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(statusText, midX, pillY);
      ctx.restore();
    }

    // 2. 右侧精密 U_AB(R₄) 极性翻转特性分析仪
    if (activeLayers.has('curve')) {
      const pTL = worldToScreen(0.08, 1.56, viewport);
      const pBR = worldToScreen(2.62, -1.24, viewport);
      const panel = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        '桥压 U_AB(R₄) 极性翻转特性仪',
        isPaper,
        viewport
      );

      ctx.save();
      const ox = panel.innerL + 8;
      const pw = Math.max(80, panel.innerR - ox - 6);
      const plotT = panel.innerT + 6;
      const plotB = panel.innerB - 10;
      const oy = (plotT + plotB) * 0.5;
      const halfH = (plotB - plotT) * 0.46;

      // 上正（φA > φB）与下负（φA < φB）柔和色域
      ctx.fillStyle = isPaper ? 'rgba(251,113,133,0.08)' : 'rgba(251,113,133,0.09)';
      ctx.fillRect(ox, plotT, pw, oy - plotT);
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.08)' : 'rgba(56,189,248,0.09)';
      ctx.fillRect(ox, oy, pw, plotB - oy);

      // 坐标轴与零压横线
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ox, plotT);
      ctx.lineTo(ox, plotB);
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + pw, oy);
      ctx.stroke();

      // 理论平衡点 R4_bal = R2*R3/R1 绿虚线
      const r4Bal = (params.r2Ohm * params.r3Ohm) / params.r1Ohm;
      if (r4Bal >= 5 && r4Bal <= 60) {
        const bx = ox + ((r4Bal - 5) / 55) * pw;
        ctx.strokeStyle = accentGreen;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(bx, plotT);
        ctx.lineTo(bx, plotB);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = accentGreen;
        ctx.font = labFont(10, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`平衡点 ${r4Bal.toFixed(0)}Ω`, bx, plotT + 2);
      }

      // U_AB(R₄) 曲线
      const uMax = Math.max(4, params.emfV * 0.72);
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.8;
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

      // 当前工作点投影与红点
      const curX = ox + ((params.r4Ohm - 5) / 55) * pw;
      const curY = oy - clamp(state.uBridgeV / uMax, -1, 1) * halfH;
      ctx.strokeStyle = accentRose;
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(curX, oy);
      ctx.lineTo(curX, curY);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = balanced ? accentGreen : accentRose;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(curX, curY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 极性说明与刻度
      ctx.font = labFont(10, viewport, 700, false);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentRose;
      ctx.fillText('φ_A > φ_B（左正右负）', ox + pw - 4, plotT + 16);
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = accentBlue;
      ctx.fillText('φ_A < φ_B（极性翻转）', ox + pw - 4, plotB - 4);

      ctx.fillStyle = muted;
      ctx.font = labFont(9.5, viewport, 600, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const rTick of [10, 25, 40, 55]) {
        ctx.fillText(`${rTick}Ω`, ox + ((rTick - 5) / 55) * pw, plotB + 3);
      }
      ctx.restore();
    }

    // 底部极简直操提示（已消灭假滑槽，改为直接拖曲线扫描线或 R₄ 滑臂电阻）
    const tip = worldToScreen(0.0, -1.46, viewport);
    ctx.save();
    ctx.fillStyle = muted;
    ctx.font = labFont(10.5, viewport, 600, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('直接拖动右侧扫描线或左侧绿色 R₄ 滑臂电阻调阻观察极性翻转', tip.x, tip.y);
    ctx.restore();
  },
};
export default dynamicCircuitBridgePlugin;
