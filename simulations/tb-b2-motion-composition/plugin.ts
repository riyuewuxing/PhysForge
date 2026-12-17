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
  motionCompositionEngine,
  type MotionCompositionParams,
  type MotionCompositionState,
} from './engine.js';
import { motionCompositionPresets } from './presets.js';

const WAX_ORIGIN = { x: -1.65, y: -1.1 };
const RIVER_ORIGIN = { x: -0.35, y: -1.15 };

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

export const motionCompositionPlugin: SimulationPluginV2<MotionCompositionParams, MotionCompositionState> = {
  meta: {
    id: 'tb-b2-motion-composition',
    title: '曲线运动条件与蜡块运动合成',
    textbookRef: '人教版 必修第二册 第五章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '教材情景',
      defaultValue: 'wax-block',
      options: [
        { label: '红蜡块玻璃管运动合成', value: 'wax-block' },
        { label: '小船渡河（最短时间 vs 最短位移）', value: 'river-boat' },
      ],
    },
    {
      key: 'vx',
      kind: 'number',
      label: '管水平初速 v_x / 水速 v_水',
      unit: 'm/s',
      min: 0.5,
      max: 6.0,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'ax',
      kind: 'number',
      label: '玻璃管水平加速度 a_x',
      unit: 'm/s²',
      min: 0,
      max: 3.0,
      step: 0.2,
      defaultValue: 0,
    },
    {
      key: 'vy',
      kind: 'number',
      label: '蜡块上升速 v_y / 船速 v_船',
      unit: 'm/s',
      min: 0.5,
      max: 6.0,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'boatHeadingDeg',
      kind: 'number',
      label: '船头与下游河岸夹角 θ',
      unit: '°',
      min: 30,
      max: 150,
      step: 5,
      defaultValue: 90,
    },
    {
      key: 'riverWidthM',
      kind: 'number',
      label: '河宽 d',
      unit: 'm',
      min: 20,
      max: 80,
      step: 5,
      defaultValue: 40,
    },
  ],

  presets: motionCompositionPresets,

  layers: [
    { id: 'projections', label: '双轴分运动投影点与虚线', defaultVisible: true },
    { id: 'vectors', label: '合速度切线与合外力方向', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'x', label: '水平位移 x', unit: 'm', color: '#38bdf8' },
    { key: 'y', label: '竖直位移 y', unit: 'm', color: '#4ade80' },
    { key: 'vx', label: '水平分速度 v_x', unit: 'm/s', color: '#fbbf24' },
    { key: 'speed', label: '合速度大小 v', unit: 'm/s', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.72, minY: -1.35, maxY: 1.55 }),

  engine: motionCompositionEngine,

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      const r = 0.85;
      return [
        {
          id: 'boat-heading',
          label: `船头朝向 θ = ${params.boatHeadingDeg.toFixed(0)}°`,
          position: { x: RIVER_ORIGIN.x + r * Math.cos(rad), y: RIVER_ORIGIN.y + r * Math.sin(rad) },
          origin: RIVER_ORIGIN,
          handleKind: 'angle',
          color: '#fbbf24',
          onDrag(worldPos) {
            const dx = worldPos.x - RIVER_ORIGIN.x;
            const dy = Math.max(0.1, worldPos.y - RIVER_ORIGIN.y);
            const deg = clamp(Math.round((Math.atan2(dy, dx) * 180) / Math.PI / 5) * 5, 30, 150);
            return { boatHeadingDeg: deg };
          },
        },
      ];
    }

    return [
      {
        id: 'wax-ax',
        label: `水平加速度 a_x = ${params.ax.toFixed(1)} m/s²`,
        position: { x: WAX_ORIGIN.x + 0.4 + params.ax * 0.45, y: 1.28 },
        origin: { x: WAX_ORIGIN.x + 0.4, y: 1.28 },
        handleKind: 'vector',
        color: '#fb7185',
        onDrag(worldPos) {
          const nextAx = clamp(Math.round(((worldPos.x - (WAX_ORIGIN.x + 0.4)) / 0.45) * 5) / 5, 0, 3.0);
          return { ax: nextAx };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      return [
        {
          id: 'water-vel',
          label: `v_水 = ${params.vx.toFixed(1)} m/s`,
          origin: RIVER_ORIGIN,
          force: { x: params.vx * 5, y: 0 },
          color: '#38bdf8',
        },
        {
          id: 'boat-vel',
          label: `v_船 = ${params.vy.toFixed(1)} m/s`,
          origin: RIVER_ORIGIN,
          force: { x: params.vy * Math.cos(rad) * 5, y: params.vy * Math.sin(rad) * 5 },
          color: '#fbbf24',
        },
      ];
    }

    return [
      {
        id: 'tube-net-force',
        label: params.ax > 0.01 ? `F_合 ∝ a_x=${params.ax.toFixed(1)} m/s²` : 'F_合 = 0（匀速直线）',
        origin: { x: clamp(WAX_ORIGIN.x + state.x * 0.22, -2.0, 2.0), y: clamp(WAX_ORIGIN.y + state.y * 0.22, -1.2, 1.2) },
        force: { x: params.ax * 15, y: 0 },
        color: '#fb7185',
        category: 'net',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      const vxRes = params.vx + params.vy * Math.cos(rad);
      const vyRes = Math.max(0.05, params.vy * Math.sin(rad));
      const tCross = params.riverWidthM / vyRes;
      return [
        {
          id: 'river-cross-time',
          label: '渡河时间与垂直河岸分速度（独立性）',
          latex: 't = \\frac{d}{v_{\\text{船}}\\sin\\theta}',
          substitutedLatex: `t = \\frac{${params.riverWidthM.toFixed(0)}}{${params.vy.toFixed(1)}\\sin ${params.boatHeadingDeg.toFixed(0)}^\\circ} = ${tCross.toFixed(2)}\\,\\text{s}`,
        },
        {
          id: 'river-drift',
          label: '沿河岸合速度与下游偏移',
          latex: 'v_x = v_{\\text{水}} + v_{\\text{船}}\\cos\\theta,\\quad \\Delta x = v_x t',
          substitutedLatex: `v_x = ${vxRes.toFixed(2)}\\,\\text{m/s},\\quad \\Delta x = ${(vxRes * tCross).toFixed(2)}\\,\\text{m}`,
        },
      ];
    }

    const speed = Math.hypot(state.vxCur, state.vyCur);
    return [
      {
        id: 'wax-components',
        label: '分运动方程与合速度',
        latex: 'x = v_{x0} t + \\frac{1}{2}a_x t^2,\\quad y = v_y t',
        substitutedLatex: `x = ${state.x.toFixed(2)}\\,\\text{m},\\quad y = ${state.y.toFixed(2)}\\,\\text{m},\\quad v = ${speed.toFixed(2)}\\,\\text{m/s}`,
      },
      {
        id: 'curve-condition',
        label: '曲线运动条件判定',
        latex: '\\vec{F}_{\\text{合}} \\nparallel \\vec{v} \\Rightarrow \\text{轨迹向合力侧弯曲}',
        substitutedLatex: params.ax > 0.01 ? `a_x = ${params.ax.toFixed(1)}\\,\\text{m/s}^2 \\neq 0 \\Rightarrow \\text{抛物线}` : `a_x = 0 \\Rightarrow \\text{斜直线}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      return {
        width: 800,
        height: 550,
        viewBox: { minX: -2.4, maxX: 2.4, minY: -1.5, maxY: 1.5 },
        title: '小船渡河速度矢量三角形与航迹',
        primitives: [
          { kind: 'line', x1: -2.2, y1: -1.1, x2: 2.2, y2: -1.1, strokeWidth: 3 },
          { kind: 'line', x1: -2.2, y1: 1.1, x2: 2.2, y2: 1.1, strokeWidth: 3 },
          { kind: 'arrow', x1: 0, y1: -1.1, x2: Math.cos(rad), y2: -1.1 + Math.sin(rad), label: `v_船=${params.vy}` },
          { kind: 'text', x: 0, y: 1.32, text: `d=${params.riverWidthM}m | θ=${params.boatHeadingDeg}° | v_水=${params.vx}`, align: 'middle' },
        ],
      };
    }

    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.4, maxX: 2.4, minY: -1.5, maxY: 1.5 },
      title: '红蜡块双轴运动合成轨迹图',
      primitives: [
        { kind: 'rect', x: WAX_ORIGIN.x - 0.14, y: WAX_ORIGIN.y - 0.1, width: 0.28, height: 2.3 },
        { kind: 'trajectory', points: state.trail.map((p) => ({ x: WAX_ORIGIN.x + p.x * 0.22, y: WAX_ORIGIN.y + p.y * 0.22 })) },
        { kind: 'text', x: 0.5, y: 1.25, text: `ax=${params.ax.toFixed(1)} | x=${state.x.toFixed(2)}m | y=${state.y.toFixed(2)}m`, align: 'middle' },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    if (params.mode === 'river-boat') {
      const bankBotY = RIVER_ORIGIN.y;
      const bankTopY = 1.15;
      const riverScaleY = (bankTopY - bankBotY) / Math.max(5, params.riverWidthM);
      const riverScaleX = riverScaleY;

      const pBL = worldToScreen(-2.6, bankBotY, viewport);
      const pTR = worldToScreen(2.6, bankTopY, viewport);

      ctx.save();
      // 河水区域
      ctx.fillStyle = isPaper ? 'rgba(186,230,253,0.45)' : 'rgba(14,165,233,0.12)';
      ctx.fillRect(pBL.x, pTR.y, pTR.x - pBL.x, pBL.y - pTR.y);

      // 上下河岸线
      ctx.strokeStyle = isPaper ? '#15803d' : '#4ade80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pBL.x, pBL.y);
      ctx.lineTo(pTR.x, pBL.y);
      ctx.moveTo(pBL.x, pTR.y);
      ctx.lineTo(pTR.x, pTR.y);
      ctx.stroke();

      // 正对岸参考垂直虚线
      const refB = worldToScreen(RIVER_ORIGIN.x, bankBotY, viewport);
      const refT = worldToScreen(RIVER_ORIGIN.x, bankTopY, viewport);
      ctx.strokeStyle = borderCol;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(refB.x, refB.y);
      ctx.lineTo(refT.x, refT.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // 航迹轨迹
      if (state.trail.length >= 2) {
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        state.trail.forEach((pt, idx) => {
          const sp = worldToScreen(
            clamp(RIVER_ORIGIN.x + pt.x * riverScaleX, -2.5, 2.5),
            bankBotY + pt.y * riverScaleY,
            viewport
          );
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      }

      // 小船位置与速度矢量三角形
      const bx = clamp(RIVER_ORIGIN.x + state.x * riverScaleX, -2.5, 2.5);
      const by = bankBotY + state.y * riverScaleY;
      const boatP = worldToScreen(bx, by, viewport);
      const rad = (params.boatHeadingDeg * Math.PI) / 180;

      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.arc(boatP.x, boatP.y, Math.max(7, ppm * 0.07), 0, Math.PI * 2);
      ctx.fill();

      if (activeLayers.has('vectors')) {
        const vScale = 0.14;
        const pBoatTip = worldToScreen(bx + params.vy * Math.cos(rad) * vScale, by + params.vy * Math.sin(rad) * vScale, viewport);
        const pWaterTip = worldToScreen(
          bx + params.vy * Math.cos(rad) * vScale + params.vx * vScale,
          by + params.vy * Math.sin(rad) * vScale,
          viewport
        );
        const pResTip = worldToScreen(bx + state.vxCur * vScale, by + state.vyCur * vScale, viewport);
        drawArrow(ctx, boatP.x, boatP.y, pBoatTip.x, pBoatTip.y, accentAmber, 2.6);
        drawArrow(ctx, pBoatTip.x, pBoatTip.y, pWaterTip.x, pWaterTip.y, accentBlue, 2.4);
        drawArrow(ctx, boatP.x, boatP.y, pResTip.x, pResTip.y, accentRose, 2.8);

        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.fillStyle = accentAmber;
        ctx.textAlign = 'right';
        ctx.fillText(`v_船=${params.vy.toFixed(1)}`, pBoatTip.x - 8, pBoatTip.y);
        ctx.fillStyle = accentRose;
        ctx.textAlign = 'left';
        ctx.fillText(`v_合=${Math.hypot(state.vxCur, state.vyCur).toFixed(2)}`, pResTip.x + 8, pResTip.y);
      }

      const titleP = worldToScreen(0, 1.38, viewport);
      ctx.fillStyle = ink;
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `河宽 d=${params.riverWidthM.toFixed(0)}m | 过河 t=${state.t.toFixed(2)}s | 下游偏移 x=${state.x.toFixed(2)}m`,
        titleP.x,
        titleP.y
      );
      ctx.restore();
      return;
    }

    // 蜡块合成模式
    const visScale = 0.22;
    const visX = clamp(WAX_ORIGIN.x + state.x * visScale, WAX_ORIGIN.x, 2.25);
    const visY = clamp(WAX_ORIGIN.y + state.y * visScale, WAX_ORIGIN.y, 1.25);

    ctx.save();
    // 玻璃管（随 x 水平移动）
    const tubeTL = worldToScreen(visX - 0.13, 1.28, viewport);
    const tubeBR = worldToScreen(visX + 0.13, WAX_ORIGIN.y - 0.1, viewport);
    ctx.fillStyle = isPaper ? 'rgba(224,242,254,0.65)' : 'rgba(56,189,248,0.1)';
    ctx.strokeStyle = accentBlue;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(tubeTL.x, tubeTL.y, tubeBR.x - tubeTL.x, tubeBR.y - tubeTL.y, 6);
    ctx.fill();
    ctx.stroke();

    // 坐标轴参照线
    const axO = worldToScreen(WAX_ORIGIN.x, WAX_ORIGIN.y, viewport);
    const axX = worldToScreen(2.3, WAX_ORIGIN.y, viewport);
    const axY = worldToScreen(WAX_ORIGIN.x, 1.32, viewport);
    ctx.strokeStyle = muted;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(axO.x, axY.y);
    ctx.lineTo(axO.x, axO.y);
    ctx.lineTo(axX.x, axO.y);
    ctx.stroke();

    // 蜡块合运动轨迹
    if (state.trail.length >= 2) {
      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      state.trail.forEach((pt, idx) => {
        const px = clamp(WAX_ORIGIN.x + pt.x * visScale, WAX_ORIGIN.x, 2.25);
        const py = clamp(WAX_ORIGIN.y + pt.y * visScale, WAX_ORIGIN.y, 1.25);
        const sp = worldToScreen(px, py, viewport);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
    }

    // 分运动投影虚线与投影点
    const waxP = worldToScreen(visX, visY, viewport);
    if (activeLayers.has('projections')) {
      const projX = worldToScreen(visX, WAX_ORIGIN.y, viewport);
      const projY = worldToScreen(WAX_ORIGIN.x, visY, viewport);
      ctx.strokeStyle = borderCol;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(waxP.x, waxP.y);
      ctx.lineTo(projX.x, projX.y);
      ctx.moveTo(waxP.x, waxP.y);
      ctx.lineTo(projY.x, projY.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accentBlue;
      ctx.beginPath();
      ctx.arc(projX.x, projX.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = accentGreen;
      ctx.beginPath();
      ctx.arc(projY.x, projY.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 红蜡块实体
    const wR = Math.max(7, ppm * 0.065);
    ctx.fillStyle = accentRose;
    ctx.beginPath();
    ctx.roundRect(waxP.x - wR, waxP.y - wR * 1.2, wR * 2, wR * 2.4, 3);
    ctx.fill();

    // 速度切线与合外力矢量
    if (activeLayers.has('vectors')) {
      const vScale = 0.14;
      const vEnd = worldToScreen(visX + state.vxCur * vScale, visY + state.vyCur * vScale, viewport);
      drawArrow(ctx, waxP.x, waxP.y, vEnd.x, vEnd.y, accentAmber, 2.6);
      ctx.font = 'bold 11px ui-monospace, monospace';
      ctx.fillStyle = accentAmber;
      ctx.textAlign = 'left';
      ctx.fillText(`v=${Math.hypot(state.vxCur, state.vyCur).toFixed(2)}`, vEnd.x + 6, vEnd.y);

      if (params.ax > 0.01) {
        const fEnd = worldToScreen(visX + params.ax * 0.28, visY, viewport);
        drawArrow(ctx, waxP.x, waxP.y, fEnd.x, fEnd.y, accentBlue, 2.4);
        ctx.fillStyle = accentBlue;
        ctx.fillText(`F_合(a_x=${params.ax.toFixed(1)})`, fEnd.x + 6, fEnd.y + 12);
      }
    }
    ctx.restore();
  },
};
