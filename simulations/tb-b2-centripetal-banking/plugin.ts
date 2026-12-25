import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawChromeBall,
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  centripetalBankingEngine,
  type CentripetalBankingParams,
  type CentripetalBankingState,
} from './engine.js';
import { centripetalBankingPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function rotPt(cx: number, cy: number, lx: number, ly: number, cosA: number, sinA: number): { x: number; y: number } {
  return { x: cx + lx * cosA - ly * sinA, y: cy + lx * sinA + ly * cosA };
}

export const centripetalBankingPlugin: SimulationPluginV2<CentripetalBankingParams, CentripetalBankingState> = {
  meta: {
    id: 'tb-b2-centripetal-banking',
    title: '向心力演示器与生活中的圆周运动',
    textbookRef: '人教版 必修第二册 第六章 第2–4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '教学装置',
      defaultValue: 'demonstrator',
      options: [
        { label: '双塔轮向心力演示器（控制变量）', value: 'demonstrator' },
        { label: '火车弯道外轨倾斜过弯', value: 'train-bank' },
        { label: '汽车过凸形/凹形拱桥（超重与失重）', value: 'bridge' },
      ],
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '质量 m',
      unit: 'kg',
      min: 1.0,
      max: 5.0,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'radiusM',
      kind: 'number',
      label: '弯道/拱桥半径 R',
      unit: 'm',
      min: 10,
      max: 80,
      step: 5,
      defaultValue: 40,
    },
    {
      key: 'omegaRatio',
      kind: 'number',
      label: '演示器角速度比 ω₂ / ω₁',
      min: 0.5,
      max: 3.0,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'speedMps',
      kind: 'number',
      label: '行驶速率 v',
      unit: 'm/s',
      min: 2,
      max: 35,
      step: 1,
      defaultValue: 15,
    },
    {
      key: 'bankDeg',
      kind: 'number',
      label: '外轨倾角 θ',
      unit: '°',
      min: 2,
      max: 20,
      step: 1,
      defaultValue: 10,
    },
    {
      key: 'bridgeType',
      kind: 'select',
      label: '桥面曲率',
      defaultValue: 'convex',
      options: [
        { label: '凸形拱桥（失重）', value: 'convex' },
        { label: '凹形路面（超重）', value: 'concave' },
      ],
    },
  ],

  presets: centripetalBankingPresets,

  layers: [
    { id: 'forces', label: '受力矢量与向心力合力指示', defaultVisible: true },
    { id: 'gauges', label: '标尺格数 / 侧压力读取表', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'fn2', label: '演示器右球向心力', unit: 'N', color: '#fb7185' },
    { key: 'centripetalReqN', label: '所需向心力 mv²/R', unit: 'N', color: '#38bdf8' },
    { key: 'bridgeNormalN', label: '桥面支持力 N', unit: 'N', color: '#4ade80' },
    { key: 'railSideForceN', label: '铁轨侧向挤压力', unit: 'N', color: '#fbbf24' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.35, maxX: 2.75, minY: -1.15, maxY: 1.55 }),

  engine: centripetalBankingEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'demonstrator') {
      return [
        {
          id: 'demo-mass-prop',
          label: `测试球 m=${params.massKg.toFixed(1)}kg`,
          keys: ['massKg'],
          position: { x: -1.65, y: 1.25 },
          requiredLayer: 'gauges',
        },
      ];
    }
    if (params.mode === 'train-bank') {
      return [
        {
          id: 'train-bank-props',
          label: `半径 R=${params.radiusM}m / θ=${params.bankDeg}°`,
          keys: ['radiusM', 'bankDeg', 'massKg'],
          position: { x: 1.85, y: -0.9 },
          requiredLayer: 'forces',
        },
      ];
    }
    return [
      {
        id: 'bridge-props',
        label: `桥半径 R=${params.radiusM}m / ${params.bridgeType === 'convex' ? '凸桥' : '凹面'}`,
        keys: ['bridgeType', 'radiusM', 'massKg'],
        position: { x: 1.85, y: -0.82 },
        requiredLayer: 'forces',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'demonstrator') {
      const yTip = -0.9 + params.omegaRatio * 0.65;
      return [
        {
          id: 'omega-ratio-handle',
          label: `上下拖调角速度比 ω₂/ω₁ = ${params.omegaRatio.toFixed(1)}`,
          position: { x: 0.9, y: yTip },
          origin: { x: 0.9, y: -0.9 },
          hitSegment: { from: { x: 0.9, y: -0.9 }, to: { x: 0.9, y: Math.max(yTip, -0.3) } },
          showLabelWhenIdle: false,
          handleKind: 'vector',
          color: '#fb7185',
          onDrag(worldPos) {
            const nextRatio = clamp(Math.round(((worldPos.y - -0.9) / 0.65) * 2) / 2, 0.5, 3.0);
            return { omegaRatio: nextRatio };
          },
        },
      ];
    }

    const vTipX = -1.4 + params.speedMps * 0.075;
    const handles: ControlHandle[] = [
      {
        id: 'speed-handle',
        label: `左右拖速度矢量调 v = ${params.speedMps.toFixed(0)} m/s`,
        position: { x: vTipX, y: 1.25 },
        origin: { x: -1.4, y: 1.25 },
        hitSegment: { from: { x: -1.4, y: 1.25 }, to: { x: Math.max(vTipX, -0.9), y: 1.25 } },
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextV = clamp(Math.round((worldPos.x - -1.4) / 0.075), 2, 35);
          return { speedMps: nextV };
        },
      },
    ];

    if (params.mode === 'train-bank') {
      const bankRad = (params.bankDeg * Math.PI) / 180;
      const cx = -0.52;
      const cy = -0.25;
      const halfW = 1.2;
      const pL = { x: cx - halfW * Math.cos(bankRad), y: cy - halfW * Math.sin(bankRad) };
      const pR = { x: cx + halfW * Math.cos(bankRad), y: cy + halfW * Math.sin(bankRad) };
      handles.push({
        id: 'bank-angle-handle',
        label: `拖斜轨调外轨倾角 θ = ${params.bankDeg}°`,
        position: pR,
        origin: pL,
        hitSegment: { from: pL, to: pR },
        showWhenIdle: false,
        handleKind: 'angle',
        color: '#fbbf24',
        onDrag(worldPos) {
          const dx = Math.max(0.2, worldPos.x - pL.x);
          const dy = Math.max(0.02, worldPos.y - pL.y);
          const deg = clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI), 2, 20);
          return { bankDeg: deg };
        },
      });
    }
    return handles;
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const mg = params.massKg * 9.8;
    if (params.mode === 'demonstrator') {
      return [
        {
          id: 'demo-fn1',
          label: `F₁ = ${state.fn1.toFixed(1)} N`,
          origin: { x: -1.1, y: 0.1 },
          force: { x: state.fn1, y: 0 },
          color: '#38bdf8',
          category: 'net',
        },
        {
          id: 'demo-fn2',
          label: `F₂ = ${state.fn2.toFixed(1)} N`,
          origin: { x: 0.3, y: 0.1 },
          force: { x: state.fn2, y: 0 },
          color: '#fb7185',
          category: 'net',
        },
      ];
    }

    if (params.mode === 'train-bank') {
      return [
        {
          id: 'train-mg',
          label: `mg = ${mg.toFixed(1)} N`,
          origin: { x: -0.2, y: 0.0 },
          force: { x: 0, y: -mg },
          color: '#fbbf24',
          category: 'gravity',
        },
        {
          id: 'train-side',
          label: `F_侧 = ${state.railSideForceN.toFixed(1)} N`,
          origin: { x: -0.2, y: 0.0 },
          force: { x: -state.railSideForceN, y: 0 },
          color: '#fb7185',
        },
      ];
    }

    return [
      {
        id: 'bridge-mg',
        label: `mg = ${mg.toFixed(1)} N`,
        origin: { x: 0, y: 0.3 },
        force: { x: 0, y: -mg },
        color: '#fbbf24',
        category: 'gravity',
      },
      {
        id: 'bridge-normal',
        label: `N = ${state.bridgeNormalN.toFixed(1)} N`,
        origin: { x: 0, y: 0.3 },
        force: { x: 0, y: state.bridgeNormalN },
        color: '#4ade80',
        category: 'normal',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'demonstrator') {
      return [
        {
          id: 'demo-formula',
          label: '向心力公式',
          latex: 'F_n = m \\omega^2 r',
          substitutedLatex: `F_1 = ${state.fn1.toFixed(2)}\\,\\text{N},\\quad F_2 = ${state.fn2.toFixed(2)}\\,\\text{N}\\;(${state.scaleRatio.toFixed(1)}:1)`,
        },
      ];
    }

    if (params.mode === 'train-bank') {
      return [
        {
          id: 'bank-speed',
          label: '弯道理想设计速度',
          latex: 'v_0 = \\sqrt{g R \\tan\\theta}',
          substitutedLatex: `v_0 = ${state.idealBankSpeed.toFixed(2)}\\,\\text{m/s},\\quad v = ${params.speedMps.toFixed(0)}\\,\\text{m/s}`,
        },
        {
          id: 'bank-side',
          label: '轮缘侧压力分析',
          latex: 'F_{\\text{侧}} = \\frac{mv^2}{R}\\cos\\theta - mg\\sin\\theta',
          substitutedLatex: `F_{\\text{侧}} = ${state.railSideForceN.toFixed(2)}\\,\\text{N}`,
        },
      ];
    }

    const sign = params.bridgeType === 'concave' ? '+' : '-';
    return [
      {
        id: 'bridge-normal',
        label: params.bridgeType === 'concave' ? '凹形路面支持力（超重）' : '凸形拱桥支持力（失重）',
        latex: `N = m g ${sign} \\frac{m v^2}{R}`,
        substitutedLatex: `N = ${state.bridgeNormalN.toFixed(2)}\\,\\text{N},\\quad v_{\\text{临界}} = \\sqrt{gR} = ${state.bridgeCritSpeed.toFixed(2)}\\,\\text{m/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.5, maxX: 2.5, minY: -1.6, maxY: 1.6 },
      title: '向心力与生活中的圆周运动示意图',
      primitives: [
        { kind: 'circle', cx: -0.9, cy: 0, r: 0.45 },
        { kind: 'circle', cx: 0.7, cy: 0, r: 0.45 },
        {
          kind: 'text',
          x: 0,
          y: 1.25,
          text: `${params.mode} | F2/F1=${state.scaleRatio.toFixed(1)} | N=${state.bridgeNormalN.toFixed(1)}N`,
          align: 'middle',
        },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const fs = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    ctx.save();
    if (params.mode === 'demonstrator') {
      // 1. 拉丝金属底座机架与双塔轮传动皮带
      const baseTL = worldToScreen(-2.05, -0.56, viewport);
      const baseBR = worldToScreen(1.22, -0.94, viewport);
      const baseGrad = ctx.createLinearGradient(0, baseTL.y, 0, baseBR.y);
      baseGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#475569');
      baseGrad.addColorStop(0.5, isPaper ? '#94a3b8' : '#334155');
      baseGrad.addColorStop(1, isPaper ? '#64748b' : '#1e293b');
      ctx.fillStyle = baseGrad;
      ctx.strokeStyle = isPaper ? '#475569' : '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(baseTL.x, baseTL.y, baseBR.x - baseTL.x, baseBR.y - baseTL.y, 8);
      ctx.fill();
      ctx.stroke();

      // 橡胶传动皮带（带运动节奏虚线纹理）
      const beltL = worldToScreen(-1.15, -0.75, viewport);
      const beltR = worldToScreen(0.35, -0.75, viewport);
      ctx.strokeStyle = isPaper ? '#92400e' : '#f59e0b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(beltL.x, beltL.y - 7);
      ctx.lineTo(beltR.x, beltR.y - 7);
      ctx.moveTo(beltL.x, beltL.y + 7);
      ctx.lineTo(beltR.x, beltR.y + 7);
      ctx.stroke();
      ctx.strokeStyle = '#fef3c7';
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = -(state.theta1 * 18);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(beltL.x, beltL.y - 7);
      ctx.lineTo(beltR.x, beltR.y - 7);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2. 双旋转长槽 + 透明测力标尺套筒 + 镜面金属钢球
      const centers = [
        { x: -1.15, theta: state.theta1, fn: state.fn1, label: '左参考球 (1kg, ω₁)', col: accentBlue, tint: '#38bdf8' },
        { x: 0.35, theta: state.theta2, fn: state.fn2, label: `右测试球 (${params.massKg.toFixed(1)}kg, ${params.omegaRatio.toFixed(1)}ω₁)`, col: accentRose, tint: '#fb7185' },
      ] as const;

      for (const c of centers) {
        const pCenter = worldToScreen(c.x, -0.35, viewport);
        const rSlot = 0.56;
        const pOrbit = worldToScreen(c.x + rSlot * Math.cos(c.theta), -0.35 + rSlot * 0.34 * Math.sin(c.theta), viewport);

        // 下方阶梯塔轮示意
        const pPulley = worldToScreen(c.x, -0.75, viewport);
        ctx.fillStyle = isPaper ? '#64748b' : '#94a3b8';
        ctx.beginPath();
        ctx.ellipse(pPulley.x, pPulley.y, 18, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        // 铝合金转动长槽底座椭圆
        ctx.fillStyle = isPaper ? 'rgba(203,213,225,0.52)' : 'rgba(30,41,59,0.56)';
        ctx.strokeStyle = c.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(pCenter.x, pCenter.y, rSlot * ppm, rSlot * 0.34 * ppm, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 透明有机玻璃弹簧测力标尺套筒
        const pColTop = worldToScreen(c.x, 1.05, viewport);
        const tubeTL = worldToScreen(c.x - 0.15, 1.02, viewport);
        const tubeBR = worldToScreen(c.x + 0.15, 0.1, viewport);
        const tubeW = tubeBR.x - tubeTL.x;
        const tubeH = tubeBR.y - tubeTL.y;
        const tGrad = ctx.createLinearGradient(tubeTL.x, 0, tubeBR.x, 0);
        tGrad.addColorStop(0, isPaper ? 'rgba(255,255,255,0.95)' : 'rgba(51,65,85,0.82)');
        tGrad.addColorStop(0.5, isPaper ? 'rgba(226,232,240,0.88)' : 'rgba(15,23,42,0.86)');
        tGrad.addColorStop(1, isPaper ? 'rgba(148,163,184,0.85)' : 'rgba(51,65,85,0.82)');
        ctx.fillStyle = tGrad;
        ctx.strokeStyle = isPaper ? '#475569' : '#94a3b8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(tubeTL.x, tubeTL.y, tubeW, tubeH, 5);
        ctx.fill();
        ctx.stroke();

        // 红白分格标尺露格指示条（直观演示 4:1 等平方比）
        const barH = clamp(c.fn / Math.max(state.fn1, 1), 0.25, 9.2) * 0.092;
        const bTL = worldToScreen(c.x - 0.08, 0.14 + barH, viewport);
        const bBR = worldToScreen(c.x + 0.08, 0.14, viewport);
        ctx.fillStyle = c.col;
        ctx.beginPath();
        ctx.roundRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y, 2);
        ctx.fill();

        // 标尺刻格横线
        ctx.strokeStyle = isPaper ? '#0f172a' : 'rgba(248,250,252,0.75)';
        ctx.lineWidth = 1.1;
        for (let k = 1; k <= 8; k++) {
          const ty = tubeBR.y - (tubeH * k) / 9;
          ctx.beginPath();
          ctx.moveTo(tubeTL.x + 2, ty);
          ctx.lineTo(tubeTL.x + 9, ty);
          ctx.moveTo(tubeBR.x - 9, ty);
          ctx.lineTo(tubeBR.x - 2, ty);
          ctx.stroke();
        }

        // 转轴连杆 + 径向挡板臂 + 3D 镜面金属球
        ctx.strokeStyle = isPaper ? '#475569' : '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pCenter.x, pCenter.y);
        ctx.lineTo(pCenter.x, tubeBR.y);
        ctx.stroke();

        ctx.strokeStyle = c.col;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(pCenter.x, pCenter.y);
        ctx.lineTo(pOrbit.x, pOrbit.y);
        ctx.stroke();
        drawChromeBall(ctx, pOrbit.x, pOrbit.y, Math.max(10, ppm * 0.092), c.tint, isPaper);

        ctx.fillStyle = ink;
        ctx.font = labFont(11, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(c.label, pCenter.x, baseBR.y + 8);
        ctx.fillStyle = c.col;
        ctx.font = labFont(11.5, viewport, 700, true);
        ctx.textBaseline = 'bottom';
        ctx.fillText(`F = ${c.fn.toFixed(1)} N`, pColTop.x, pColTop.y - 6);
      }

      // 3. 右侧标尺格数比仪器看板
      if (activeLayers.has('gauges')) {
        const cardTL = worldToScreen(1.26, 1.44, viewport);
        const cardBR = worldToScreen(2.70, -0.1, viewport);
        const card = drawInstrumentPanel(
          ctx,
          cardTL.x,
          cardTL.y,
          cardBR.x - cardTL.x,
          cardBR.y - cardTL.y,
          '控制变量法读数比',
          isPaper,
          viewport
        );
        const lx = cardTL.x + 12;
        let ly = card.innerT + 6;
        const lh = Math.round(24 * fs);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = labFont(12, viewport, 700, true);
        ctx.fillStyle = accentAmber;
        ctx.fillText(`F₂ : F₁ = ${state.scaleRatio.toFixed(2)} : 1`, lx, ly);
        ly += lh;
        ctx.font = labFont(11, viewport, 600, true);
        ctx.fillStyle = accentBlue;
        ctx.fillText(`左参考 F₁ = ${state.fn1.toFixed(1)} N`, lx, ly);
        ly += lh;
        ctx.fillStyle = accentRose;
        ctx.fillText(`右测试 F₂ = ${state.fn2.toFixed(1)} N`, lx, ly);
        ly += lh;
        ctx.fillStyle = muted;
        ctx.font = labFont(10, viewport, 600, false);
        ctx.fillText('F_n = m·ω²·r（平方正比）', lx, ly + 4);
      }
      ctx.restore();
      return;
    }

    if (params.mode === 'train-bank') {
      // === 模式二：铁路道砟倾斜路基 + 显式旋转高铁断面（零 ctx.rotate）+ 轮缘挤压诊断仪 ===
      const bankRad = (params.bankDeg * Math.PI) / 180;
      const cx = -0.52;
      const cy = -0.25;
      const halfW = 1.2;
      const pL = worldToScreen(cx - halfW * Math.cos(bankRad), cy - halfW * Math.sin(bankRad), viewport);
      const pR = worldToScreen(cx + halfW * Math.cos(bankRad), cy + halfW * Math.sin(bankRad), viewport);
      const pLevel = worldToScreen(cx + halfW * Math.cos(bankRad), cy - halfW * Math.sin(bankRad), viewport);

      // 道砟倾斜路基实体三角形
      const bankGrad = ctx.createLinearGradient(pL.x, pR.y, pR.x, pL.y);
      bankGrad.addColorStop(0, isPaper ? 'rgba(148,163,184,0.45)' : 'rgba(51,65,85,0.72)');
      bankGrad.addColorStop(1, isPaper ? 'rgba(203,213,225,0.3)' : 'rgba(30,41,59,0.52)');
      ctx.fillStyle = bankGrad;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.lineTo(pLevel.x, pLevel.y);
      ctx.closePath();
      ctx.fill();

      // 水平参考线与倾角弧线
      ctx.strokeStyle = borderCol;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pLevel.x, pLevel.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pL.x, pL.y, 38, -bankRad, 0, false);
      ctx.stroke();
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`θ=${params.bankDeg}°`, pL.x + 42, pL.y - 4);

      // 枕木斜轨面与内外双钢轨
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();

      // 显式顶点旋转绘制高铁车厢断面（屏幕坐标逆时针旋转 bankRad：cosA = cos(-bankRad), sinA = sin(-bankRad)）
      const nx = -Math.sin(bankRad);
      const ny = Math.cos(bankRad);
      const carC = worldToScreen(cx + nx * 0.34, cy + ny * 0.34, viewport);
      const halfCW = Math.max(36, ppm * 0.44);
      const halfCH = Math.max(22, ppm * 0.25);
      const cosA = Math.cos(-bankRad);
      const sinA = Math.sin(-bankRad);

      const cTL = rotPt(carC.x, carC.y, -halfCW, -halfCH, cosA, sinA);
      const cTR = rotPt(carC.x, carC.y, halfCW, -halfCH, cosA, sinA);
      const cBR = rotPt(carC.x, carC.y, halfCW, halfCH, cosA, sinA);
      const cBL = rotPt(carC.x, carC.y, -halfCW, halfCH, cosA, sinA);

      // 双轮对转向架
      for (const wxOff of [-halfCW * 0.62, halfCW * 0.62] as const) {
        const wh = rotPt(carC.x, carC.y, wxOff, halfCH + 5, cosA, sinA);
        ctx.fillStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(wh.x, wh.y, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      // 车厢流线外壳
      const carGrad = ctx.createLinearGradient(cTL.x, cTL.y, cBR.x, cBR.y);
      carGrad.addColorStop(0, isPaper ? '#e0f2fe' : '#1e3a5f');
      carGrad.addColorStop(1, isPaper ? '#bae6fd' : '#0f2744');
      ctx.fillStyle = carGrad;
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cTL.x, cTL.y);
      ctx.lineTo(cTR.x, cTR.y);
      ctx.lineTo(cBR.x, cBR.y);
      ctx.lineTo(cBL.x, cBL.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 车窗横带
      const wTL = rotPt(carC.x, carC.y, -halfCW * 0.72, -halfCH * 0.48, cosA, sinA);
      const wTR = rotPt(carC.x, carC.y, halfCW * 0.72, -halfCH * 0.48, cosA, sinA);
      const wBR = rotPt(carC.x, carC.y, halfCW * 0.72, halfCH * 0.05, cosA, sinA);
      const wBL = rotPt(carC.x, carC.y, -halfCW * 0.72, halfCH * 0.05, cosA, sinA);
      ctx.fillStyle = isPaper ? 'rgba(56,189,248,0.35)' : 'rgba(56,189,248,0.4)';
      ctx.beginPath();
      ctx.moveTo(wTL.x, wTL.y);
      ctx.lineTo(wTR.x, wTR.y);
      ctx.lineTo(wBR.x, wBR.y);
      ctx.lineTo(wBL.x, wBL.y);
      ctx.closePath();
      ctx.fill();

      // 内轨 / 外轨标注
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('← 弯道圆心（内轨）', pL.x + 28, pL.y + 8);
      ctx.fillText('外轨（垫高）', pR.x - 16, pR.y + 8);

      if (activeLayers.has('forces')) {
        const pG = worldToScreen(cx + nx * 0.34, cy + ny * 0.34 - 0.82, viewport);
        const pN = worldToScreen(cx + nx * 0.34 + nx * 0.9, cy + ny * 0.34 + ny * 0.9, viewport);
        drawCrispVector(ctx, carC.x, carC.y, pG.x, pG.y, accentAmber, 'mg', isPaper, viewport, 14);
        drawCrispVector(ctx, carC.x, carC.y, pN.x, pN.y, accentGreen, '支持力 N', isPaper, viewport, -14);

        if (Math.abs(state.railSideForceN) > 0.4) {
          const dir = state.railSideForceN > 0 ? -1 : 1;
          const pS = worldToScreen(cx + nx * 0.34 + dir * 0.72, cy + ny * 0.34, viewport);
          drawCrispVector(
            ctx,
            carC.x,
            carC.y,
            pS.x,
            pS.y,
            accentRose,
            state.railSideForceN > 0 ? '外轨挤压力' : '内轨挤压力',
            isPaper,
            viewport,
            -16
          );
        }
      }

      // 右侧玻璃仪器弯道状态表
      const cardTL = worldToScreen(0.92, 1.05, viewport);
      const cardBR = worldToScreen(2.70, -0.55, viewport);
      const card = drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardBR.x - cardTL.x,
        cardBR.y - cardTL.y,
        '高铁弯道轮缘监测仪',
        isPaper,
        viewport
      );
      const lx = cardTL.x + 12;
      let ly = card.innerT + 6;
      const lh = Math.round(24 * fs);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = labFont(11.5, viewport, 600, true);
      ctx.fillStyle = accentGreen;
      ctx.fillText(`设计车速 v₀ = ${state.idealBankSpeed.toFixed(1)} m/s`, lx, ly);
      ly += lh;
      ctx.fillStyle = ink;
      ctx.fillText(`当前车速 v = ${params.speedMps.toFixed(0)} m/s`, lx, ly);
      ly += lh;
      const noSide = Math.abs(state.railSideForceN) < 0.8;
      ctx.fillStyle = noSide ? accentGreen : accentRose;
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.fillText(`轮缘侧压 = ${state.railSideForceN.toFixed(1)} N`, lx, ly);
      ly += lh + 4;
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.fillText(
        noSide ? '✓ 完美无挤压过弯' : state.railSideForceN > 0 ? '⚠ 超速：挤压外轨！' : '⚠ 低速：挤压内轨！',
        lx,
        ly
      );
      ctx.restore();
      return;
    }

    // === 模式三：立体拱桥/凹形桥面 + 精工行驶小车 + 超重失重诊断条 ===
    const isConcave = params.bridgeType === 'concave';
    const arcR = 2.6;
    const arcCY = isConcave ? 1.85 : -2.25;
    const pArcCenter = worldToScreen(-0.2, arcCY, viewport);
    const pxArcR = arcR * ppm;
    const startA = isConcave ? Math.PI * 0.3 : Math.PI * 1.3;
    const endA = isConcave ? Math.PI * 0.7 : Math.PI * 1.7;

    // 立体双层桥拱结构（外桥面 + 内拱肋 + 竖直桥墩）
    ctx.strokeStyle = isPaper ? '#94a3b8' : '#334155';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(pArcCenter.x, pArcCenter.y, pxArcR + (isConcave ? 7 : -7), startA, endA, false);
    ctx.stroke();

    ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(pArcCenter.x, pArcCenter.y, pxArcR, startA, endA, false);
    ctx.stroke();

    // 桥面标虚线
    ctx.strokeStyle = accentAmber;
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(pArcCenter.x, pArcCenter.y, pxArcR + (isConcave ? 7 : -7), startA + 0.04, endA - 0.04, false);
    ctx.stroke();
    ctx.setLineDash([]);

    const carAng = isConcave ? Math.PI * 0.5 + state.carPhase * 0.55 : Math.PI * 1.5 + state.carPhase * 0.55;
    const carWX = -0.2 + arcR * Math.cos(carAng);
    const carWY = arcCY - arcR * Math.sin(carAng);
    const pCar = worldToScreen(carWX, carWY + 0.14, viewport);

    // 精工汽车车身 + 车顶舱 + 双轮
    const isLiftoff = state.bridgeNormalN <= 1e-4;
    ctx.fillStyle = isLiftoff ? accentRose : accentBlue;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(pCar.x - 22, pCar.y - 10, 44, 16, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isPaper ? '#e0f2fe' : '#bae6fd';
    ctx.beginPath();
    ctx.roundRect(pCar.x - 12, pCar.y - 18, 24, 9, [5, 5, 0, 0]);
    ctx.fill();
    for (const wx of [-12, 12] as const) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pCar.x + wx, pCar.y + 7, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (activeLayers.has('forces')) {
      const mg = params.massKg * 9.8;
      const fScale = 0.028;
      const pG = worldToScreen(carWX, carWY + 0.14 - mg * fScale, viewport);
      drawCrispVector(ctx, pCar.x, pCar.y, pG.x, pG.y, accentAmber, `mg=${mg.toFixed(1)}N`, isPaper, viewport, 14);
      if (state.bridgeNormalN > 0.1) {
        const pN = worldToScreen(carWX, carWY + 0.14 + state.bridgeNormalN * fScale, viewport);
        drawCrispVector(ctx, pCar.x, pCar.y, pN.x, pN.y, accentGreen, `N=${state.bridgeNormalN.toFixed(1)}N`, isPaper, viewport, -14);
      }
    }

    // 顶部高对比拱桥超重/失重玻璃胶囊条
    const bridgeInfoP = worldToScreen(0.05, 1.32, viewport);
    const msg = isLiftoff
      ? `⚠ 已达临界飞离速度 v_crit=${state.bridgeCritSpeed.toFixed(1)} m/s（N = 0 完全失重！）`
      : `${isConcave ? '凹形路面（超重 N > mg）' : '凸形拱桥（失重 N < mg）'} · N = ${state.bridgeNormalN.toFixed(1)} N | mg = ${(params.massKg * 9.8).toFixed(1)} N | v_crit = ${state.bridgeCritSpeed.toFixed(1)} m/s`;
    ctx.font = labFont(11, viewport, 700, true);
    const mw = ctx.measureText(msg).width + 22;
    ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.94)' : 'rgba(15,23,42,0.86)';
    ctx.strokeStyle = isLiftoff ? accentRose : isConcave ? accentGreen : accentBlue;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(bridgeInfoP.x - mw * 0.5, bridgeInfoP.y - 13, mw, 26, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isLiftoff ? accentRose : ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, bridgeInfoP.x, bridgeInfoP.y);
    ctx.restore();
  },
};
export default centripetalBankingPlugin;
