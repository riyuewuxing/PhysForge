import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  centripetalBankingEngine,
  type CentripetalBankingParams,
  type CentripetalBankingState,
} from './engine.js';
import { centripetalBankingPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string,
  width = 2.6
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(10, Math.max(6, len * 0.25));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - ux * head * 0.7, y2 - uy * head * 0.7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - ux * head - uy * head * 0.45, y2 - uy * head + ux * head * 0.45);
  ctx.lineTo(x2 - ux * head + uy * head * 0.45, y2 - uy * head - ux * head * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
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

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'demonstrator') {
      return [
        {
          id: 'omega-ratio-handle',
          label: `角速度比 ω₂/ω₁ = ${params.omegaRatio.toFixed(1)}`,
          position: { x: 0.9, y: -0.9 + params.omegaRatio * 0.65 },
          origin: { x: 0.9, y: -0.9 },
          handleKind: 'vector',
          color: '#fb7185',
          onDrag(worldPos) {
            const nextRatio = clamp(Math.round(((worldPos.y - -0.9) / 0.65) * 2) / 2, 0.5, 3.0);
            return { omegaRatio: nextRatio };
          },
        },
      ];
    }

    return [
      {
        id: 'speed-handle',
        label: `速率 v = ${params.speedMps.toFixed(0)} m/s`,
        position: { x: -1.4 + params.speedMps * 0.075, y: 1.25 },
        origin: { x: -1.4, y: 1.25 },
        handleKind: 'vector',
        color: '#38bdf8',
        onDrag(worldPos) {
          const nextV = clamp(Math.round((worldPos.x - -1.4) / 0.075), 2, 35);
          return { speedMps: nextV };
        },
      },
    ];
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
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.78)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    ctx.save();
    if (params.mode === 'demonstrator') {
      // 底座机架与传动皮带连接两座塔轮
      const baseTL = worldToScreen(-1.95, -0.58, viewport);
      const baseBR = worldToScreen(1.15, -0.92, viewport);
      ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.32)' : 'rgba(30,41,59,0.88)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(baseTL.x, baseTL.y, baseBR.x - baseTL.x, baseBR.y - baseTL.y, 8);
      ctx.fill();
      ctx.stroke();

      // 传动皮带（连通左/右塔轮底座）
      const beltL = worldToScreen(-1.15, -0.74, viewport);
      const beltR = worldToScreen(0.35, -0.74, viewport);
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(beltL.x, beltL.y - 6);
      ctx.lineTo(beltR.x, beltR.y - 6);
      ctx.moveTo(beltL.x, beltL.y + 6);
      ctx.lineTo(beltR.x, beltR.y + 6);
      ctx.stroke();

      // 双旋转长槽 + 弹簧测力标尺
      const centers = [
        { x: -1.15, theta: state.theta1, fn: state.fn1, label: '左参考球 (1kg, ω₁)', col: accentBlue },
        { x: 0.35, theta: state.theta2, fn: state.fn2, label: `右测试球 (${params.massKg.toFixed(1)}kg, ${params.omegaRatio.toFixed(1)}ω₁)`, col: accentRose },
      ];

      for (const c of centers) {
        const pCenter = worldToScreen(c.x, -0.35, viewport);
        const rSlot = 0.55;
        const pOrbit = worldToScreen(c.x + rSlot * Math.cos(c.theta), -0.35 + rSlot * 0.35 * Math.sin(c.theta), viewport);

        // 椭圆槽底座透视与边框填充
        ctx.fillStyle = isPaper ? 'rgba(203,213,225,0.45)' : 'rgba(51,65,85,0.45)';
        ctx.strokeStyle = borderCol;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(pCenter.x, pCenter.y, rSlot * ppm, rSlot * 0.35 * ppm, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // 转轴立柱 + 标尺套筒底框 + 刻度线
        const pColTop = worldToScreen(c.x, 1.05, viewport);
        const tubeTL = worldToScreen(c.x - 0.14, 1.02, viewport);
        const tubeBR = worldToScreen(c.x + 0.14, 0.12, viewport);
        ctx.fillStyle = panelFill;
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.8;
        ctx.fillRect(tubeTL.x, tubeTL.y, tubeBR.x - tubeTL.x, tubeBR.y - tubeTL.y);
        ctx.strokeRect(tubeTL.x, tubeTL.y, tubeBR.x - tubeTL.x, tubeBR.y - tubeTL.y);
        ctx.strokeStyle = muted;
        ctx.lineWidth = 1.2;
        for (let k = 1; k <= 6; k++) {
          const ty = tubeBR.y - ((tubeBR.y - tubeTL.y) * k) / 7;
          ctx.beginPath();
          ctx.moveTo(tubeTL.x, ty);
          ctx.lineTo(tubeTL.x + 8, ty);
          ctx.moveTo(tubeBR.x - 8, ty);
          ctx.lineTo(tubeBR.x, ty);
          ctx.stroke();
        }
        ctx.strokeStyle = muted;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(pCenter.x, pCenter.y);
        ctx.lineTo(tubeBR.x - (tubeBR.x - tubeTL.x) / 2, tubeBR.y);
        ctx.stroke();

        // 标尺格数指示条（直接正比于向心力）
        const barH = clamp(c.fn / Math.max(state.fn1, 1), 0.2, 9) * 0.088;
        const bTL = worldToScreen(c.x - 0.08, 0.16 + barH, viewport);
        const bBR = worldToScreen(c.x + 0.08, 0.16, viewport);
        ctx.fillStyle = c.col;
        ctx.fillRect(bTL.x, bTL.y, bBR.x - bTL.x, bBR.y - bTL.y);

        // 连接线与转动小球
        ctx.strokeStyle = c.col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pCenter.x, pCenter.y);
        ctx.lineTo(pOrbit.x, pOrbit.y);
        ctx.stroke();
        ctx.fillStyle = c.col;
        ctx.beginPath();
        ctx.arc(pOrbit.x, pOrbit.y, Math.max(9, ppm * 0.085), 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = ink;
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(c.label, pCenter.x, baseBR.y + 16);
        ctx.fillStyle = c.col;
        ctx.fillText(`F=${c.fn.toFixed(1)} N`, pColTop.x, pColTop.y - 10);
      }

      if (activeLayers.has('gauges')) {
        const infoP = worldToScreen(-0.4, 1.35, viewport);
        ctx.fillStyle = accentAmber;
        ctx.font = 'bold 13px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`标尺读数比 F₂ : F₁ = ${state.scaleRatio.toFixed(2)} : 1`, infoP.x, infoP.y);
      }
      ctx.restore();
      return;
    }

    if (params.mode === 'train-bank') {
      // 倾斜铁轨断面 + 火车断面 + 合力指向圆心
      const bankRad = (params.bankDeg * Math.PI) / 180;
      const cx = -0.35;
      const cy = -0.35;
      const halfW = 1.15;
      const pL = worldToScreen(cx - halfW * Math.cos(bankRad), cy - halfW * Math.sin(bankRad), viewport);
      const pR = worldToScreen(cx + halfW * Math.cos(bankRad), cy + halfW * Math.sin(bankRad), viewport);
      const pLevel = worldToScreen(cx + halfW, cy - halfW * Math.sin(bankRad), viewport);

      // 水平参考线与斜轨面
      ctx.strokeStyle = borderCol;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pLevel.x, pLevel.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.strokeStyle = ink;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();

      // 火车车厢（法向偏移上移）
      const nx = -Math.sin(bankRad);
      const ny = Math.cos(bankRad);
      const carC = worldToScreen(cx + nx * 0.28, cy + ny * 0.28, viewport);
      ctx.save();
      ctx.translate(carC.x, carC.y);
      ctx.rotate(-bankRad);
      ctx.fillStyle = isPaper ? '#dbeafe' : 'rgba(56,189,248,0.24)';
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 2.2;
      const cw = ppm * 0.85;
      const ch = ppm * 0.48;
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.strokeRect(-cw / 2, -ch / 2, cw, ch);
      ctx.restore();

      if (activeLayers.has('forces')) {
        const pG = worldToScreen(cx + nx * 0.28, cy + ny * 0.28 - 0.8, viewport);
        const pN = worldToScreen(cx + nx * 0.28 + nx * 0.85, cy + ny * 0.28 + ny * 0.85, viewport);
        drawArrow(ctx, carC.x, carC.y, pG.x, pG.y, accentAmber, 2.6);
        drawArrow(ctx, carC.x, carC.y, pN.x, pN.y, accentGreen, 2.6);

        if (Math.abs(state.railSideForceN) > 0.3) {
          const dir = state.railSideForceN > 0 ? -1 : 1; // 正值外轨向内(-x)推
          const pS = worldToScreen(cx + nx * 0.28 + dir * 0.65, cy + ny * 0.28, viewport);
          drawArrow(ctx, carC.x, carC.y, pS.x, pS.y, accentRose, 2.8);
          ctx.fillStyle = accentRose;
          ctx.font = 'bold 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            state.railSideForceN > 0 ? '超速：挤压外轨！' : '低速：挤压内轨！',
            pS.x,
            pS.y - 14
          );
        }
      }

      // 状态面板
      const cardTL = worldToScreen(0.85, 0.9, viewport);
      const cardBR = worldToScreen(2.65, -0.5, viewport);
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`设计车速 v₀ = ${state.idealBankSpeed.toFixed(1)} m/s`, cardTL.x + 12, cardTL.y + 14);
      ctx.fillText(`当前车速 v = ${params.speedMps.toFixed(0)} m/s`, cardTL.x + 12, cardTL.y + 38);
      ctx.fillStyle = Math.abs(state.railSideForceN) < 0.8 ? accentGreen : accentRose;
      ctx.fillText(`轮缘侧压 = ${state.railSideForceN.toFixed(1)} N`, cardTL.x + 12, cardTL.y + 62);
      ctx.restore();
      return;
    }

    // 凸形/凹形拱桥模式
    const isConcave = params.bridgeType === 'concave';
    const arcR = 2.6;
    const arcCY = isConcave ? 1.85 : -2.25;
    const pArcCenter = worldToScreen(-0.2, arcCY, viewport);
    const pxArcR = arcR * ppm;

    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    if (isConcave) {
      ctx.arc(pArcCenter.x, pArcCenter.y, pxArcR, Math.PI * 0.3, Math.PI * 0.7, false);
    } else {
      ctx.arc(pArcCenter.x, pArcCenter.y, pxArcR, Math.PI * 1.3, Math.PI * 1.7, false);
    }
    ctx.stroke();

    const carAng = isConcave ? Math.PI * 0.5 + state.carPhase * 0.55 : Math.PI * 1.5 + state.carPhase * 0.55;
    const carWX = -0.2 + arcR * Math.cos(carAng);
    const carWY = arcCY - arcR * Math.sin(carAng); // screen sin flip
    const pCar = worldToScreen(carWX, carWY + (isConcave ? 0.14 : 0.14), viewport);

    ctx.fillStyle = state.bridgeNormalN <= 1e-4 ? accentRose : accentBlue;
    ctx.beginPath();
    ctx.roundRect(pCar.x - 18, pCar.y - 10, 36, 20, 5);
    ctx.fill();

    if (activeLayers.has('forces')) {
      const mg = params.massKg * 9.8;
      const fScale = 0.025;
      const pG = worldToScreen(carWX, carWY + 0.14 - mg * fScale, viewport);
      drawArrow(ctx, pCar.x, pCar.y, pG.x, pG.y, accentAmber, 2.6);
      if (state.bridgeNormalN > 0.1) {
        const pN = worldToScreen(carWX, carWY + 0.14 + state.bridgeNormalN * fScale, viewport);
        drawArrow(ctx, pCar.x, pCar.y, pN.x, pN.y, accentGreen, 2.6);
      }
    }

    const bridgeInfoP = worldToScreen(0, 1.0, viewport);
    ctx.fillStyle = state.bridgeNormalN <= 1e-4 ? accentRose : ink;
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(
      state.bridgeNormalN <= 1e-4
        ? `已达临界腾空速度 v_crit=${state.bridgeCritSpeed.toFixed(1)} m/s（N = 0 完全失重！）`
        : `N = ${state.bridgeNormalN.toFixed(1)} N | 重力 mg = ${(params.massKg * 9.8).toFixed(1)} N | v_crit = ${state.bridgeCritSpeed.toFixed(1)} m/s`,
      bridgeInfoP.x,
      bridgeInfoP.y
    );
    ctx.restore();
  },
};
