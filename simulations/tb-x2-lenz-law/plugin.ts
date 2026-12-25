import {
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
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import { lenzLawEngine, type LenzLawParams, type LenzLawState } from './engine.js';
import { lenzLawPresets } from './presets.js';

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
  if (len < 4) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(11, Math.max(6, len * 0.28));
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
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

export const lenzLawPlugin: SimulationPluginV2<LenzLawParams, LenzLawState> = {
  meta: {
    id: 'tb-x2-lenz-law',
    title: '楞次定律与“增反减同 / 来拒去留”',
    textbookRef: '人教版 选择性必修二 第二章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'polarity',
      kind: 'select',
      label: '磁铁下端磁极',
      defaultValue: 'N-down',
      options: [
        { label: 'N 极朝下插入/拔出', value: 'N-down' },
        { label: 'S 极朝下插入/拔出', value: 'S-down' },
      ],
    },
    {
      key: 'motionSpeedMps',
      kind: 'number',
      label: '插拔速度（正=靠近，负=远离）',
      unit: 'm/s',
      min: -2.5,
      max: 2.5,
      step: 0.1,
      defaultValue: 1.4,
    },
    {
      key: 'coilTurns',
      kind: 'number',
      label: '螺线管匝数 N',
      unit: '匝',
      min: 20,
      max: 250,
      step: 10,
      defaultValue: 120,
    },
    {
      key: 'coilROhm',
      kind: 'number',
      label: '回路电阻 R',
      unit: 'Ω',
      min: 1,
      max: 20,
      step: 1,
      defaultValue: 4,
    },
    {
      key: 'magnetStrength',
      kind: 'number',
      label: '磁铁磁性标度',
      unit: '',
      min: 0.5,
      max: 3.0,
      step: 0.1,
      defaultValue: 1.5,
    },
    {
      key: 'autoOscillate',
      kind: 'boolean',
      label: '自动上下往复插拔',
      defaultValue: false,
    },
  ],

  presets: lenzLawPresets,

  layers: [
    { id: 'fields', label: '原磁场 B_原 与感应磁场 B_感', defaultVisible: true },
    { id: 'galvo', label: '右侧灵敏电流计指针', defaultVisible: true },
    { id: 'summary', label: '增反减同 / 来拒去留判定板', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'fluxMwb', label: '磁通量 Φ', unit: 'mWb', color: '#38bdf8' },
    { key: 'emfV', label: '感应电动势 E', unit: 'V', color: '#fbbf24' },
    { key: 'inducedCurrentA', label: '感应电流 I_感', unit: 'A', color: '#4ade80' },
    { key: 'opposingForceN', label: '来拒去留阻力 F_阻', unit: 'N', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.5, maxX: 2.5, minY: -1.55, maxY: 1.82 }),

  engine: lenzLawEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'lenz-magnet',
        label: `磁极 ${params.polarity === 'N-down' ? 'N朝下' : 'S朝下'} · B×${params.magnetStrength.toFixed(1)}`,
        keys: ['polarity', 'magnetStrength'],
        position: { x: 1.55, y: 1.48 },
        requiredLayer: 'fields',
      },
      {
        id: 'lenz-coil',
        label: `线圈 N=${params.coilTurns} / R=${params.coilROhm}Ω`,
        keys: ['coilTurns', 'coilROhm'],
        position: { x: 1.55, y: -1.36 },
        requiredLayer: 'galvo',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    // 彻底消灭左侧假滑槽：直接上下拖动条形磁铁本体（coilCx = -0.68）控制插拔方向与速度
    const coilCx = -0.68;
    const magBottomY = -0.15 + state.magnetDistM;
    const magTopY = magBottomY + 0.92;
    const magMidY = (magBottomY + magTopY) * 0.5;
    const handleY = clamp(magMidY - params.motionSpeedMps * 0.22, -0.3, 1.55);
    return [
      {
        id: 'drag-motion-speed',
        label: `上下拖磁铁调速度：${params.motionSpeedMps >= 0 ? '靠近' : '远离'} ${Math.abs(params.motionSpeedMps).toFixed(1)} m/s`,
        position: { x: coilCx, y: handleY },
        origin: { x: coilCx, y: magMidY },
        hitSegment: { from: { x: coilCx, y: magBottomY }, to: { x: coilCx, y: magTopY } },
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextV = clamp(Math.round(((magMidY - worldPos.y) / 0.25) * 5) / 5, -2.5, 2.5);
          return { autoOscillate: false, motionSpeedMps: nextV };
        },
      },
    ];
  },

  getForceVectors(state): ForceVectorItem[] {
    return [
      {
        id: 'lenz-oppose',
        label: `F_阻 = ${state.opposingForceN.toFixed(2)} N`,
        origin: { x: -0.55, y: state.magnetDistM - 0.15 },
        force: { x: 0, y: state.opposingForceN * 40 },
        color: '#fb7185',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    return [
      {
        id: 'lenz-faraday',
        label: '法拉第定律与楞次负号（阻碍变化）',
        latex: 'E = -N\\frac{\\Delta\\Phi}{\\Delta t},\\quad I_{\\text{感}} = \\frac{E}{R}',
        substitutedLatex: `E = ${state.emfV.toFixed(2)}\\,\\text{V},\\quad I_{\\text{感}} = ${state.inducedCurrentA.toFixed(2)}\\,\\text{A}\\ (N=${params.coilTurns})`,
      },
      {
        id: 'lenz-rule',
        label: '增反减同 / 来拒去留判定',
        latex: '\\vec{F}_{\\text{阻}}\\cdot\\vec{v} \\le 0',
        substitutedLatex: `\\Phi=${state.fluxMwb.toFixed(2)}\\,\\text{mWb},\\quad \\frac{d\\Phi}{dt}=${state.fluxRateMwbS.toFixed(2)}\\,\\text{mWb/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: '楞次定律实验示意图',
      primitives: [
        { kind: 'rect', x: -0.85, y: state.magnetDistM - 0.1, width: 0.6, height: 1.0 },
        { kind: 'rect', x: -1.1, y: -1.25, width: 1.1, height: 1.1 },
        { kind: 'circle', cx: 1.4, cy: -0.25, r: 0.72 },
        {
          kind: 'text',
          x: 0,
          y: 1.55,
          text: `${params.polarity} | E=${state.emfV.toFixed(2)}V | I=${state.inducedCurrentA.toFixed(2)}A`,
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
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';

    const coilCx = -0.68;
    const magBottomY = -0.15 + state.magnetDistM;
    const magTopY = magBottomY + 0.92;
    const magMidY = (magBottomY + magTopY) / 2;

    // 1. 立体抛光 N/S 条形磁铁（高光倒角 + 周围对称磁感线弧 + 速度与来拒去留胶囊矢量）
    const mTL = worldToScreen(coilCx - 0.24, magTopY, viewport);
    const mMidL = worldToScreen(coilCx - 0.24, magMidY, viewport);
    const mBR = worldToScreen(coilCx + 0.24, magBottomY, viewport);
    const mw = mBR.x - mTL.x;
    const topIsN = params.polarity === 'S-down';

    ctx.save();
    // 磁铁外围对称偶极磁感线（轻柔半透曲线，随磁铁上下同步移动）
    if (activeLayers.has('fields')) {
      ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.28)';
      ctx.lineWidth = 1.4;
      for (const side of [-1, 1]) {
        for (const bulge of [0.32, 0.58]) {
          const bx = (mTL.x + mBR.x) * 0.5 + side * mw * (0.9 + bulge * 1.4);
          ctx.beginPath();
          ctx.moveTo((mTL.x + mBR.x) * 0.5 + side * mw * 0.22, mTL.y);
          ctx.bezierCurveTo(bx, mTL.y - 10, bx, mBR.y + 10, (mTL.x + mBR.x) * 0.5 + side * mw * 0.22, mBR.y);
          ctx.stroke();
        }
      }
    }

    // 上半段金属烤漆梯度
    const topGrad = ctx.createLinearGradient(mTL.x, 0, mBR.x, 0);
    if (topIsN) {
      topGrad.addColorStop(0, '#991b1b');
      topGrad.addColorStop(0.32, '#f87171');
      topGrad.addColorStop(0.7, '#dc2626');
      topGrad.addColorStop(1, '#7f1d1d');
    } else {
      topGrad.addColorStop(0, '#075985');
      topGrad.addColorStop(0.32, '#7dd3fc');
      topGrad.addColorStop(0.7, '#0284c7');
      topGrad.addColorStop(1, '#0c4a6e');
    }
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.roundRect(mTL.x, mTL.y, mw, mMidL.y - mTL.y, [5, 5, 0, 0]);
    ctx.fill();

    // 下半段金属烤漆梯度
    const botGrad = ctx.createLinearGradient(mTL.x, 0, mBR.x, 0);
    if (!topIsN) {
      botGrad.addColorStop(0, '#991b1b');
      botGrad.addColorStop(0.32, '#f87171');
      botGrad.addColorStop(0.7, '#dc2626');
      botGrad.addColorStop(1, '#7f1d1d');
    } else {
      botGrad.addColorStop(0, '#075985');
      botGrad.addColorStop(0.32, '#7dd3fc');
      botGrad.addColorStop(0.7, '#0284c7');
      botGrad.addColorStop(1, '#0c4a6e');
    }
    ctx.fillStyle = botGrad;
    ctx.beginPath();
    ctx.roundRect(mTL.x, mMidL.y, mw, mBR.y - mMidL.y, [0, 0, 5, 5]);
    ctx.fill();

    ctx.strokeStyle = isPaper ? '#1e293b' : 'rgba(226,232,240,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(mTL.x, mTL.y, mw, mBR.y - mTL.y, 5);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = labFont(14, viewport, 700, false);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(topIsN ? 'N' : 'S', (mTL.x + mBR.x) / 2, (mTL.y + mMidL.y) / 2);
    ctx.fillText(topIsN ? 'S' : 'N', (mTL.x + mBR.x) / 2, (mMidL.y + mBR.y) / 2);

    // 磁铁运动速度 v 与线圈阻力 F_阻 胶囊矢量
    const mSide = worldToScreen(coilCx + 0.45, magMidY, viewport);
    if (Math.abs(state.dzDt) > 0.05) {
      const vDir = state.dzDt < 0 ? 1 : -1;
      drawCrispVector(
        ctx,
        mSide.x,
        mSide.y - vDir * 20,
        mSide.x,
        mSide.y + vDir * 28,
        accentAmber,
        state.dzDt < 0 ? 'v 靠近' : 'v 远离',
        isPaper,
        viewport,
        vDir > 0 ? 22 : -22
      );
    }
    if (Math.abs(state.opposingForceN) > 0.001) {
      const fDir = state.opposingForceN > 0 ? -1 : 1;
      drawCrispVector(
        ctx,
        mSide.x + Math.round(78 * fScale),
        mSide.y - fDir * 16,
        mSide.x + Math.round(78 * fScale),
        mSide.y + fDir * 28,
        accentRose,
        state.dzDt < 0 ? '来拒(斥)' : '去留(吸)',
        isPaper,
        viewport,
        fDir > 0 ? 22 : -22
      );
    }
    ctx.restore();

    // 2. 下方立体漆包铜线螺线管（绝缘筒芯 + 3D 铜匝绕组 + 导线连向右侧电流计）
    const cTL = worldToScreen(coilCx - 0.54, -0.25, viewport);
    const cBR = worldToScreen(coilCx + 0.54, -1.32, viewport);
    const cw = cBR.x - cTL.x;
    const ch = cBR.y - cTL.y;

    ctx.save();
    // 绝缘骨架圆筒芯
    const coreGrad = ctx.createLinearGradient(cTL.x, 0, cBR.x, 0);
    coreGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#1e293b');
    coreGrad.addColorStop(0.5, isPaper ? '#f1f5f9' : '#334155');
    coreGrad.addColorStop(1, isPaper ? '#94a3b8' : '#0f172a');
    ctx.fillStyle = coreGrad;
    ctx.strokeStyle = isPaper ? '#475569' : '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cTL.x + 8, cTL.y - 4, cw - 16, ch + 8, 6);
    ctx.fill();
    ctx.stroke();

    // 上下法兰盘
    ctx.fillStyle = isPaper ? '#475569' : '#334155';
    ctx.fillRect(cTL.x - 4, cTL.y - 6, cw + 8, 8);
    ctx.fillRect(cTL.x - 4, cBR.y - 2, cw + 8, 8);

    // 3D 漆包铜线绕组匝纹（带金属反光高光）
    const turnsVis = 8;
    for (let i = 0; i < turnsVis; i++) {
      const yy = cTL.y + 8 + ((ch - 16) * i) / (turnsVis - 1);
      const wireG = ctx.createLinearGradient(cTL.x, yy, cBR.x, yy);
      wireG.addColorStop(0, '#92400e');
      wireG.addColorStop(0.32, '#fde68a');
      wireG.addColorStop(0.65, '#d97706');
      wireG.addColorStop(1, '#78350f');
      ctx.strokeStyle = wireG;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cTL.x + 2, yy);
      ctx.lineTo(cBR.x - 2, yy + 3);
      ctx.stroke();
    }

    // 原磁场 B_原 与感应磁场 B_感 清晰双箭头
    if (activeLayers.has('fields')) {
      const bOrigDown = params.polarity === 'N-down';
      const bIndDown = state.lenzRelation === 0 ? null : state.lenzRelation === -1 ? !bOrigDown : bOrigDown;
      const fx1 = worldToScreen(coilCx - 0.18, -0.78, viewport);
      const fx2 = worldToScreen(coilCx + 0.18, -0.78, viewport);
      drawCrispVector(ctx, fx1.x, fx1.y + (bOrigDown ? -26 : 26), fx1.x, fx1.y + (bOrigDown ? 26 : -26), accentBlue, undefined, isPaper, viewport, 0);
      if (bIndDown !== null) {
        drawCrispVector(ctx, fx2.x, fx2.y + (bIndDown ? -26 : 26), fx2.x, fx2.y + (bIndDown ? 26 : -26), accentGreen, undefined, isPaper, viewport, 0);
      }
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentBlue;
      ctx.fillText('B_原', fx1.x, cBR.y + 10);
      ctx.fillStyle = accentGreen;
      ctx.fillText('B_感', fx2.x, cBR.y + 10);
    }

    // 3. 导线连接 + 右侧仪器级灵敏电流计面板（零位居中高精度刻度盘）
    if (activeLayers.has('galvo')) {
      const gTL = worldToScreen(0.45, 0.92, viewport);
      const gBR = worldToScreen(2.42, -1.32, viewport);

      // 红黑实验导线从螺线管引出至灵敏电流计底部接线柱
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cBR.x + 4, cTL.y + 12);
      ctx.lineTo(gTL.x + 2, cTL.y + 12);
      ctx.stroke();
      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(cBR.x + 4, cBR.y - 12);
      ctx.lineTo(gTL.x + 2, cBR.y - 12);
      ctx.stroke();

      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        gTL.x,
        gTL.y,
        gBR.x - gTL.x,
        gBR.y - gTL.y,
        '灵敏电流计 G（零位居中）',
        isPaper,
        viewport
      );

      const cx = (innerL + innerR) * 0.5 - 8;
      const cy = innerB - Math.round(28 * fScale);
      const r = Math.min((innerR - innerL) * 0.58, (innerB - innerT) * 0.72);
      const startA = -Math.PI * 0.85;
      const endA = -Math.PI * 0.15;

      // 扇形表盘弧线与均匀刻度
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, startA, endA);
      ctx.stroke();

      ctx.font = labFont(10, viewport, 700, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let k = -4; k <= 4; k++) {
        const a = -Math.PI * 0.5 + (k / 4) * (Math.PI * 0.35);
        const major = k % 2 === 0;
        ctx.strokeStyle = k === 0 ? accentAmber : muted;
        ctx.lineWidth = major ? 2 : 1.1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - (major ? 10 : 6)), cy + Math.sin(a) * (r - (major ? 10 : 6)));
        ctx.lineTo(cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2));
        ctx.stroke();
        if (k === -4 || k === 0 || k === 4) {
          ctx.fillText(k === 0 ? '0' : k < 0 ? '−' : '+', cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
        }
      }

      // 灵敏指针与中心轴帽
      const def = clamp(state.inducedCurrentA * 0.45, -1.0, 1.0);
      const ang = -Math.PI * 0.5 + def * (Math.PI * 0.35);
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * (r - 8), cy + Math.sin(ang) * (r - 8));
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
      ctx.fill();

      // 下方数字示数 OLED
      ctx.fillStyle = isPaper ? '#0f172a' : '#07101e';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - 64, cy + 12, 128, 22, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = accentGreen;
      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.fillText(`I = ${state.inducedCurrentA >= 0 ? '+' : ''}${state.inducedCurrentA.toFixed(2)} A`, cx, cy + 23);
    }
    ctx.restore();

    // 4. 顶部高对比结论判定横幅
    if (activeLayers.has('summary')) {
      const sTL = worldToScreen(-2.35, 1.76, viewport);
      const sBR = worldToScreen(2.42, 1.32, viewport);
      const badgeCol = state.lenzRelation === -1 ? accentRose : state.lenzRelation === 1 ? accentBlue : borderCol;
      ctx.save();
      ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.95)' : 'rgba(15,23,42,0.88)';
      ctx.strokeStyle = badgeCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sTL.x, sTL.y, sBR.x - sTL.x, sBR.y - sTL.y, 9);
      ctx.fill();
      ctx.stroke();

      const verdict =
        state.lenzRelation === -1
          ? '● 磁通量增大 → 增反（B_感 反向于 B_原）· 来拒（排斥靠近）'
          : state.lenzRelation === 1
            ? '● 磁通量减小 → 减同（B_感 同向于 B_原）· 去留（吸引挽留）'
            : '● 相对静止（dΦ/dt = 0）→ 磁通量不变，无感应电流';
      ctx.fillStyle = state.lenzRelation === 0 ? ink : badgeCol;
      ctx.font = labFont(12.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(verdict, (sTL.x + sBR.x) / 2, (sTL.y + sBR.y) / 2);
      ctx.restore();
    }
  },
};
export default lenzLawPlugin;
