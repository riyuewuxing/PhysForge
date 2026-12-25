import {
  getPixelsPerMeter,
  worldToScreen,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type FormulaDisplayItem,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
import {
  oerstedFluxEngine,
  type OerstedFluxParams,
  type OerstedFluxState,
} from './engine.js';
import { oerstedFluxPresets } from './presets.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawSubtleFieldLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = 7.5;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  for (const frac of [0.28, 0.72, 1.0] as const) {
    const ax = x1 + dx * frac;
    const ay = y1 + dy * frac;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - ux * head - uy * head * 0.42, ay - uy * head + ux * head * 0.42);
    ctx.lineTo(ax - ux * head + uy * head * 0.42, ay - uy * head - ux * head * 0.42);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export const oerstedFluxPlugin: SimulationPluginV2<OerstedFluxParams, OerstedFluxState> = {
  meta: {
    id: 'tb-b3-oersted-flux',
    title: '奥斯特实验、安培定则与磁通量变化',
    textbookRef: '人教版 必修第三册 第十三章 第1–3节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验模块',
      defaultValue: 'oersted',
      options: [
        { label: '奥斯特实验与安培定则（直导线+小磁针）', value: 'oersted' },
        { label: '磁通量 Φ = BS cosα 与翻转变化量', value: 'flux' },
      ],
    },
    {
      key: 'currentA',
      kind: 'number',
      label: '导线电流 I（向北为正）',
      unit: 'A',
      min: -15,
      max: 15,
      step: 0.5,
      defaultValue: 6,
    },
    {
      key: 'wireDistCm',
      kind: 'number',
      label: '导线距磁针距离 d',
      unit: 'cm',
      min: 2,
      max: 15,
      step: 0.5,
      defaultValue: 4,
    },
    {
      key: 'bFieldT',
      kind: 'number',
      label: '匀强磁感应强度 B',
      unit: 'T',
      min: 0.1,
      max: 1.5,
      step: 0.1,
      defaultValue: 0.8,
    },
    {
      key: 'coilAreaM2',
      kind: 'number',
      label: '线圈面积 S',
      unit: 'm²',
      min: 0.05,
      max: 0.5,
      step: 0.05,
      defaultValue: 0.25,
    },
    {
      key: 'coilAngleDeg',
      kind: 'number',
      label: '线圈法线与 B 夹角 α',
      unit: '°',
      min: 0,
      max: 180,
      step: 5,
      defaultValue: 0,
    },
    {
      key: 'omegaRadS',
      kind: 'number',
      label: '线圈转动角速度 ω',
      unit: 'rad/s',
      min: 0,
      max: 3.5,
      step: 0.2,
      defaultValue: 0,
    },
  ],

  presets: oerstedFluxPresets,

  layers: [
    { id: 'field-lines', label: '磁场与安培定则磁感线', defaultVisible: true },
    { id: 'vectors', label: '合成磁场/法线矢量', defaultVisible: true },
    { id: 'hud', label: '定量读数标牌', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'wireFieldMicroT', label: '电流磁场 B_I', unit: 'μT', color: '#38bdf8' },
    { key: 'needleAngleDeg', label: '磁针偏角 θ', unit: '°', color: '#fb7185' },
    { key: 'fluxWb', label: '磁通量 Φ', unit: 'Wb', color: '#4ade80' },
    { key: 'deltaFluxWb', label: '变化量 ΔΦ', unit: 'Wb', color: '#fbbf24' },
  ],

  classroomStatic: (params) => params.mode === 'oersted' || params.omegaRadS === 0,

  defaultView: createSafeDefaultView({ minX: -2.82, maxX: 2.35, minY: -1.69, maxY: 1.59 }),

  engine: oerstedFluxEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'oersted') {
      return [
        {
          id: 'oersted-wire-dist',
          label: `导线距 d=${params.wireDistCm}cm`,
          keys: ['wireDistCm'],
          position: { x: -1.78, y: -0.95 },
          requiredLayer: 'field-lines',
        },
      ];
    }
    return [
      {
        id: 'flux-field-coil',
        label: `磁场 B=${params.bFieldT}T / S=${params.coilAreaM2}m²`,
        keys: ['bFieldT', 'coilAreaM2', 'omegaRadS'],
        position: { x: -1.85, y: 1.15 },
        requiredLayer: 'field-lines',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    if (params.mode === 'oersted') {
      // 直接绑定在架空紫铜直导线本体上（x = -0.35），上下拉导线电流箭头改变大小与正负方向
      const wireX = -0.35;
      const tipY = -0.05 + clamp(params.currentA * 0.08, -1.15, 1.15);
      return [
        {
          id: 'drag-current',
          label: `上下拖导线调电流 I = ${params.currentA >= 0 ? '+' : ''}${params.currentA.toFixed(1)} A`,
          position: { x: wireX, y: tipY },
          origin: { x: wireX, y: -0.05 },
          hitSegment: { from: { x: wireX, y: -1.35 }, to: { x: wireX, y: 1.32 } },
          showLabelWhenIdle: false,
          handleKind: 'vector',
          color: '#fbbf24',
          onDrag(worldPos) {
            const nextI = clamp(Math.round(((worldPos.y + 0.05) / 0.08) * 2) / 2, -15, 15);
            return { currentA: nextI };
          },
        },
      ];
    }
    const cx = -0.35;
    const rad = (state.currentAngleDeg * Math.PI) / 180;
    const halfL = 0.92;
    const nTip = { x: cx + Math.cos(rad) * 0.96, y: Math.sin(rad) * 0.96 };
    const p1 = { x: cx - Math.sin(rad) * halfL, y: Math.cos(rad) * halfL };
    const p2 = { x: cx + Math.sin(rad) * halfL, y: -Math.cos(rad) * halfL };
    return [
      {
        id: 'drag-coil-angle',
        label: `拖动法线或线圈调夹角 α = ${Math.round(params.coilAngleDeg)}°`,
        position: nTip,
        origin: { x: cx, y: 0 },
        hitSegment: { from: { x: cx, y: 0 }, to: nTip },
        showLabelWhenIdle: false,
        handleKind: 'angle',
        color: '#4ade80',
        onDrag(worldPos) {
          let deg = (Math.atan2(worldPos.y, worldPos.x - cx) * 180) / Math.PI;
          if (deg < 0) deg = Math.abs(deg);
          return { omegaRadS: 0, coilAngleDeg: clamp(Math.round(deg / 5) * 5, 0, 180) };
        },
      },
      {
        id: 'drag-coil-plane',
        label: `转动线圈平面 (α=${Math.round(params.coilAngleDeg)}°)`,
        position: p1,
        origin: { x: cx, y: 0 },
        hitSegment: { from: p1, to: p2 },
        showWhenIdle: false,
        handleKind: 'angle',
        color: '#4ade80',
        onDrag(worldPos) {
          const planeAng = (Math.atan2(worldPos.y, worldPos.x - cx) * 180) / Math.PI;
          const normalDeg = Math.abs(90 - planeAng);
          return { omegaRadS: 0, coilAngleDeg: clamp(Math.round(normalDeg / 5) * 5, 0, 180) };
        },
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'oersted') {
      return [
        {
          id: 'oersted-field',
          label: '长直导线周围磁感应强度与磁针偏角',
          latex: 'B_I = \\frac{\\mu_0 I}{2\\pi d},\\quad \\tan\\theta = \\frac{B_I}{B_{\\text{地}}}',
          substitutedLatex: `B_I = ${state.wireFieldMicroT.toFixed(1)}\\,\\mu\\text{T},\\quad \\theta = ${state.needleAngleDeg.toFixed(1)}^\\circ`,
        },
      ];
    }
    return [
      {
        id: 'flux-def',
        label: '磁通量定义（α 为法线与 B 夹角）',
        latex: '\\Phi = B S \\cos\\alpha',
        substitutedLatex: `\\Phi = ${params.bFieldT.toFixed(1)}\\times ${params.coilAreaM2.toFixed(2)}\\times\\cos(${state.currentAngleDeg.toFixed(0)}^\\circ) = ${state.fluxWb.toFixed(3)}\\,\\text{Wb}`,
      },
      {
        id: 'delta-flux',
        label: '磁通量变化量（正反面符号不可忽略）',
        latex: '\\Delta\\Phi = \\Phi - \\Phi_0',
        substitutedLatex: `\\Delta\\Phi = ${state.deltaFluxWb.toFixed(3)}\\,\\text{Wb}\\quad (BS = ${(params.bFieldT * params.coilAreaM2).toFixed(3)}\\,\\text{Wb})`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    return {
      width: 800,
      height: 520,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.8, maxY: 1.8 },
      title: params.mode === 'oersted' ? '奥斯特实验与安培定则示意图' : '磁通量 Φ=BS cosα 示意图',
      primitives: [
        { kind: 'circle', cx: 0, cy: 0, r: 0.9 },
        {
          kind: 'text',
          x: 0,
          y: 1.5,
          text:
            params.mode === 'oersted'
              ? `I=${params.currentA}A | B_I=${state.wireFieldMicroT.toFixed(1)}μT | θ=${state.needleAngleDeg.toFixed(1)}°`
              : `B=${params.bFieldT}T, S=${params.coilAreaM2}m² | Φ=${state.fluxWb.toFixed(3)}Wb`,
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
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentRose = isPaper ? '#be123c' : '#fb7185';

    if (params.mode === 'oersted') {
      const center = worldToScreen(-0.35, -0.05, viewport);
      const compassR = Math.max(72, 0.96 * ppm);

      ctx.save();
      // 1. 精密双环拉丝金属罗盘外壳（黄铜外圈 + 刻度盘面）
      const bezelGrad = ctx.createLinearGradient(
        center.x - compassR,
        center.y - compassR,
        center.x + compassR,
        center.y + compassR
      );
      bezelGrad.addColorStop(0, isPaper ? '#cbd5e1' : '#64748b');
      bezelGrad.addColorStop(0.5, isPaper ? '#94a3b8' : '#334155');
      bezelGrad.addColorStop(1, isPaper ? '#64748b' : '#1e293b');
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(center.x, center.y, compassR + 8, 0, Math.PI * 2);
      ctx.fill();

      const dialGrad = ctx.createRadialGradient(center.x - 16, center.y - 16, 8, center.x, center.y, compassR);
      dialGrad.addColorStop(0, isPaper ? '#ffffff' : '#1e293b');
      dialGrad.addColorStop(1, isPaper ? '#e2e8f0' : '#0f172a');
      ctx.fillStyle = dialGrad;
      ctx.strokeStyle = isPaper ? '#475569' : '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(center.x, center.y, compassR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 360° 罗盘精密刻度线
      for (let deg = 0; deg < 360; deg += 15) {
        const a = (deg * Math.PI) / 180;
        const isMajor = deg % 45 === 0;
        const inner = isMajor ? compassR - 13 : compassR - 7;
        ctx.strokeStyle = isMajor ? ink : muted;
        ctx.lineWidth = isMajor ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(center.x + Math.cos(a) * inner, center.y + Math.sin(a) * inner);
        ctx.lineTo(center.x + Math.cos(a) * (compassR - 2), center.y + Math.sin(a) * (compassR - 2));
        ctx.stroke();
      }

      // 方位文字
      ctx.font = labFont(11.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = accentRose;
      ctx.fillText('北 N (地磁)', center.x, center.y - compassR - 18);
      ctx.fillStyle = muted;
      ctx.fillText('南 S', center.x, center.y + compassR + 18);
      ctx.fillText('东 E', center.x + compassR + 24, center.y);
      ctx.fillText('西 W', center.x - compassR - 24, center.y);

      // 地磁北参考虚线与偏转角 θ 扇弧
      const rad = (state.needleAngleDeg * Math.PI) / 180;
      if (Math.abs(state.needleAngleDeg) > 1.5) {
        ctx.strokeStyle = accentRose;
        ctx.fillStyle = isPaper ? 'rgba(225,29,72,0.12)' : 'rgba(251,113,133,0.16)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(center.x, center.y);
        if (rad > 0) {
          ctx.arc(center.x, center.y, compassR * 0.42, -Math.PI * 0.5, -Math.PI * 0.5 + rad, false);
        } else {
          ctx.arc(center.x, center.y, compassR * 0.42, -Math.PI * 0.5 + rad, -Math.PI * 0.5, false);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 立体菱形红蓝磁针（显式顶点计算，零 ctx.rotate）
      const needleLen = compassR * 0.78;
      const halfW = 8.5;
      const ux = Math.sin(rad);
      const uy = -Math.cos(rad);
      const px = -uy;
      const py = ux;

      // N 极红菱形
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#7f1d1d';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(center.x + ux * needleLen, center.y + uy * needleLen);
      ctx.lineTo(center.x + px * halfW, center.y + py * halfW);
      ctx.lineTo(center.x - px * halfW, center.y - py * halfW);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // S 极蓝菱形
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#0c4a6e';
      ctx.beginPath();
      ctx.moveTo(center.x - ux * needleLen, center.y - uy * needleLen);
      ctx.lineTo(center.x + px * halfW, center.y + py * halfW);
      ctx.lineTo(center.x - px * halfW, center.y - py * halfW);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 黄铜中心转轴帽
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(center.x, center.y, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 2. 架空南北通电紫铜直导线（带绝缘接线柱与高清电流箭头）
      const wTop = worldToScreen(-0.35, 1.38, viewport);
      const wBot = worldToScreen(-0.35, -1.42, viewport);
      ctx.strokeStyle = isPaper ? '#b45309' : '#f59e0b';
      ctx.lineWidth = 5.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(wTop.x, wTop.y);
      ctx.lineTo(wBot.x, wBot.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(254,243,199,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(wTop.x - 1, wTop.y);
      ctx.lineTo(wBot.x - 1, wBot.y);
      ctx.stroke();

      // 上下接线桩
      for (const wp of [wTop, wBot] as const) {
        ctx.fillStyle = isPaper ? '#334155' : '#94a3b8';
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wp.x, wp.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (Math.abs(params.currentA) > 0.1) {
        const dir = params.currentA > 0 ? -1 : 1; // 向上为北(-1)
        drawCrispVector(
          ctx,
          center.x,
          center.y - dir * 18,
          center.x,
          center.y + dir * 72,
          accentAmber,
          `I=${params.currentA >= 0 ? '+' : ''}${params.currentA.toFixed(1)}A`,
          isPaper,
          viewport,
          dir < 0 ? -14 : 14
        );
      }

      // 3. 右侧精密玻璃仪器面板：安培定则截面同心磁感线（带旋向箭头）
      if (activeLayers.has('field-lines')) {
        const pTL = worldToScreen(0.88, 1.48, viewport);
        const pBR = worldToScreen(2.28, -1.22, viewport);
        drawInstrumentPanel(
          ctx,
          pTL.x,
          pTL.y,
          pBR.x - pTL.x,
          pBR.y - pTL.y,
          '安培定则截面磁感线',
          isPaper,
          viewport
        );

        const scX = (pTL.x + pBR.x) * 0.5;
        const scY = (pTL.y + pBR.y) * 0.5 + 8;
        const maxR = Math.min((pBR.x - pTL.x) * 0.4, (pBR.y - pTL.y) * 0.34);
        const ccw = params.currentA >= 0; // ⊙ 电流向纸外 -> 逆时针磁感线；⊗ 向纸内 -> 顺时针

        for (const frac of [0.42, 0.7, 0.98] as const) {
          const rr = maxR * frac;
          ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.62)' : 'rgba(56,189,248,0.62)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(scX, scY, rr, 0, Math.PI * 2);
          ctx.stroke();

          // 顶部与底部切向旋向箭头
          for (const ang of [-Math.PI * 0.5, Math.PI * 0.5] as const) {
            const ax = scX + Math.cos(ang) * rr;
            const ay = scY + Math.sin(ang) * rr;
            // 屏幕坐标系 y 向下：ccw 对应角度减小，切向为 (sin(ang), -cos(ang))
            const tx = ccw ? Math.sin(ang) : -Math.sin(ang);
            const ty = ccw ? -Math.cos(ang) : Math.cos(ang);
            const h = 6.5;
            ctx.fillStyle = accentBlue;
            ctx.beginPath();
            ctx.moveTo(ax + tx * h * 0.6, ay + ty * h * 0.6);
            ctx.lineTo(ax - tx * h * 0.6 - ty * h * 0.45, ay - ty * h * 0.6 + tx * h * 0.45);
            ctx.lineTo(ax - tx * h * 0.6 + ty * h * 0.45, ay - ty * h * 0.6 - tx * h * 0.45);
            ctx.closePath();
            ctx.fill();
          }
        }

        // 中心铜导线截面圆 (⊙ / ⊗)
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(scX, scY, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.font = labFont(13, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ccw ? '⊙' : '⊗', scX, scY);

        ctx.fillStyle = muted;
        ctx.font = labFont(10, viewport, 600, false);
        ctx.textBaseline = 'bottom';
        ctx.fillText(ccw ? '电流向北(⊙) → 逆时针磁场' : '电流向南(⊗) → 顺时针磁场', scX, pBR.y - 10);
      }

      // 4. 左上精密读数胶囊 + 电流滑槽
      if (activeLayers.has('hud')) {
        const hud = worldToScreen(-1.15, 1.44, viewport);
        const text = `I=${params.currentA.toFixed(1)}A · B_I=${state.wireFieldMicroT.toFixed(1)}μT · 偏角 θ=${state.needleAngleDeg.toFixed(1)}°`;
        ctx.font = labFont(11, viewport, 700, true);
        const tw = ctx.measureText(text).width + 20;
        ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.94)' : 'rgba(15,23,42,0.86)';
        ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.38)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(hud.x - tw * 0.5, hud.y - 12, tw, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, hud.x, hud.y);
      }

      // 底部直操提示（已消灭左侧假滑槽，改为直接上下拖架空紫铜直导线）
      const tip = worldToScreen(-0.35, -1.58, viewport);
      ctx.fillStyle = muted;
      ctx.font = labFont(10, viewport, 600, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('上下拖动架空紫铜导线直接改变电流大小与方向', tip.x, tip.y);
      ctx.restore();
    } else {
      // === 模式二：匀强磁场磁通量 Φ = BS cosα 精密实验台 ===
      const boxTL = worldToScreen(-2.66, 1.52, viewport);
      const boxBR = worldToScreen(2.26, -1.62, viewport);
      drawInstrumentPanel(
        ctx,
        boxTL.x,
        boxTL.y,
        boxBR.x - boxTL.x,
        boxBR.y - boxTL.y,
        `磁通量实验台 · Φ = B·S·cosα = ${state.fluxWb.toFixed(3)} Wb（ΔΦ = ${state.deltaFluxWb.toFixed(3)} Wb）`,
        isPaper,
        viewport
      );

      ctx.save();
      if (activeLayers.has('field-lines')) {
        const fCol = isPaper ? 'rgba(2,132,199,0.42)' : 'rgba(56,189,248,0.36)';
        for (const wy of [-0.95, -0.47, 0, 0.47, 0.95] as const) {
          const pL = worldToScreen(-2.45, wy, viewport);
          const pR = worldToScreen(1.05, wy, viewport);
          drawSubtleFieldLine(ctx, pL.x, pL.y, pR.x, pR.y, fCol);
        }
        const bLbl = worldToScreen(-2.35, 1.15, viewport);
        ctx.fillStyle = accentBlue;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`匀强磁场 B = ${params.bFieldT.toFixed(1)} T →`, bLbl.x, bLbl.y);
      }

      const center = worldToScreen(-0.35, 0, viewport);
      const rad = (state.currentAngleDeg * Math.PI) / 180;
      const halfL = 0.92;
      const p1 = worldToScreen(-0.35 - Math.sin(rad) * halfL, Math.cos(rad) * halfL, viewport);
      const p2 = worldToScreen(-0.35 + Math.sin(rad) * halfL, -Math.cos(rad) * halfL, viewport);
      const nEnd = worldToScreen(-0.35 + Math.cos(rad) * 0.96, Math.sin(rad) * 0.96, viewport);

      // 有效投影连线（从线圈两端向右引出虚线到投影标尺）
      const projXWorld = 1.48;
      const projX = worldToScreen(projXWorld, 0, viewport).x;
      const projTop = worldToScreen(projXWorld, Math.abs(Math.cos(rad)) * halfL, viewport).y;
      const projBot = worldToScreen(projXWorld, -Math.abs(Math.cos(rad)) * halfL, viewport).y;
      const fullTop = worldToScreen(projXWorld, halfL, viewport).y;
      const fullBot = worldToScreen(projXWorld, -halfL, viewport).y;

      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(projX, p1.y);
      ctx.moveTo(p2.x, p2.y);
      ctx.lineTo(projX, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 立体紫铜双面线圈断面（正面亮绿/反面警示红，直观区分穿入方向正负号）
      const dxC = p2.x - p1.x;
      const dyC = p2.y - p1.y;
      const cLen = Math.max(1, Math.hypot(dxC, dyC));
      const cNx = -dyC / cLen;
      const cNy = dxC / cLen;
      ctx.strokeStyle = isPaper ? '#b45309' : '#f59e0b';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      // 正面指示高光边
      ctx.strokeStyle = state.fluxWb >= 0 ? accentGreen : accentRose;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(p1.x + cNx * 3.5, p1.y + cNy * 3.5);
      ctx.lineTo(p2.x + cNx * 3.5, p2.y + cNy * 3.5);
      ctx.stroke();

      // 中心转轴金属圆销
      ctx.fillStyle = isPaper ? '#334155' : '#e2e8f0';
      ctx.beginPath();
      ctx.arc(center.x, center.y, 5, 0, Math.PI * 2);
      ctx.fill();

      // 法线矢量 n 与夹角 α 弧线
      if (activeLayers.has('vectors')) {
        if (state.currentAngleDeg > 2) {
          ctx.strokeStyle = accentAmber;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(center.x, center.y, 32, -rad, 0, false);
          ctx.stroke();
          ctx.fillStyle = accentAmber;
          ctx.font = labFont(10.5, viewport, 700, true);
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`α=${state.currentAngleDeg.toFixed(0)}°`, center.x + 36, center.y - 12);
        }
        drawCrispVector(ctx, center.x, center.y, nEnd.x, nEnd.y, accentAmber, '法线 n', isPaper, viewport, -14);
      }

      // 右侧精密有效投影面积槽 S_⊥ = S|cosα|
      ctx.fillStyle = isPaper ? '#e2e8f0' : 'rgba(51,65,85,0.65)';
      ctx.strokeStyle = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(projX - 8, fullTop, 16, fullBot - fullTop, 6);
      ctx.fill();
      ctx.stroke();

      const fluxCol = state.fluxWb >= 0 ? accentGreen : accentRose;
      if (Math.abs(projBot - projTop) > 2) {
        ctx.fillStyle = fluxCol;
        ctx.beginPath();
        ctx.roundRect(projX - 6, projTop, 12, projBot - projTop, 4);
        ctx.fill();
      }
      ctx.fillStyle = fluxCol;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`S_⊥=${(params.coilAreaM2 * Math.abs(Math.cos(rad))).toFixed(2)}m²`, projX, fullTop - 8);
      ctx.textBaseline = 'top';
      ctx.fillText(state.fluxWb >= 0 ? '正穿 (+Φ)' : '反穿 (−Φ)', projX, fullBot + 8);

      // 底部翻转 180° 提示条
      if (activeLayers.has('hud')) {
        const hud = worldToScreen(-0.2, -1.42, viewport);
        ctx.fillStyle = state.fluxWb < 0 ? accentRose : ink;
        ctx.font = labFont(11, viewport, 700, true);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `α = ${state.currentAngleDeg.toFixed(0)}°  |  Φ = ${state.fluxWb >= 0 ? '+' : ''}${state.fluxWb.toFixed(3)} Wb  |  ΔΦ = ${state.deltaFluxWb >= 0 ? '+' : ''}${state.deltaFluxWb.toFixed(3)} Wb`,
          hud.x,
          hud.y
        );
      }
      ctx.restore();
    }
  },
};
export default oerstedFluxPlugin;
