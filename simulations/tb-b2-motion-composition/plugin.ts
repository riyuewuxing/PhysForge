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
  drawCrispVector,
  drawGlassVacuumTube,
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'river-boat') {
      return [
        {
          id: 'boat-water-speeds',
          label: `水速 ${params.vx.toFixed(1)} / 船速 ${params.vy.toFixed(1)} m/s`,
          keys: ['vx', 'vy', 'riverWidthM'],
          position: { x: -2.05, y: 1.18 },
          requiredLayer: 'vectors',
        },
      ];
    }
    return [
      {
        id: 'wax-speeds',
        label: `管速 v_x=${params.vx.toFixed(1)} / 升速 v_y=${params.vy.toFixed(1)}`,
        keys: ['vx', 'vy'],
        position: { x: 1.65, y: 1.18 },
        requiredLayer: 'vectors',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'river-boat') {
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      const r = 0.85;
      const tip = { x: RIVER_ORIGIN.x + r * Math.cos(rad), y: RIVER_ORIGIN.y + r * Math.sin(rad) };
      return [
        {
          id: 'boat-heading',
          label: `拖动船头矢量调夹角 θ = ${params.boatHeadingDeg.toFixed(0)}°`,
          position: tip,
          origin: RIVER_ORIGIN,
          hitSegment: { from: RIVER_ORIGIN, to: tip },
          showLabelWhenIdle: false,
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

    const axOrigin = { x: WAX_ORIGIN.x + 0.4, y: 1.28 };
    const axTip = { x: axOrigin.x + params.ax * 0.45, y: 1.28 };
    return [
      {
        id: 'wax-ax',
        label: `左右拖加速度矢量调 a_x = ${params.ax.toFixed(1)} m/s²`,
        position: axTip,
        origin: axOrigin,
        hitSegment: { from: axOrigin, to: { x: axOrigin.x + Math.max(0.4, params.ax * 0.45), y: 1.28 } },
        showLabelWhenIdle: false,
        handleKind: 'vector',
        color: '#fb7185',
        onDrag(worldPos) {
          const nextAx = clamp(Math.round(((worldPos.x - axOrigin.x) / 0.45) * 5) / 5, 0, 3.0);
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
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    if (params.mode === 'river-boat') {
      const bankBotY = RIVER_ORIGIN.y;
      const bankTopY = 1.12;
      const riverScaleY = (bankTopY - bankBotY) / Math.max(5, params.riverWidthM);
      const riverScaleX = riverScaleY;

      const panelTL = worldToScreen(-2.68, 1.56, viewport);
      const panelBR = worldToScreen(2.68, -1.42, viewport);
      drawInstrumentPanel(
        ctx,
        panelTL.x,
        panelTL.y,
        panelBR.x - panelTL.x,
        panelBR.y - panelTL.y,
        `小船渡河合成（河宽 d=${params.riverWidthM.toFixed(0)}m · 航时 t=${state.t.toFixed(2)}s · 下游漂移 x=${state.x.toFixed(2)}m）`,
        isPaper,
        viewport
      );

      const pBL = worldToScreen(-2.58, bankBotY, viewport);
      const pTR = worldToScreen(2.58, bankTopY, viewport);
      const riverW = pTR.x - pBL.x;
      const riverH = pBL.y - pTR.y;

      ctx.save();
      // 河水渐变与动态水流波纹线
      const waterGrad = ctx.createLinearGradient(0, pTR.y, 0, pBL.y);
      if (isPaper) {
        waterGrad.addColorStop(0, 'rgba(125,211,252,0.52)');
        waterGrad.addColorStop(0.5, 'rgba(186,230,253,0.45)');
        waterGrad.addColorStop(1, 'rgba(125,211,252,0.52)');
      } else {
        waterGrad.addColorStop(0, 'rgba(14,165,233,0.22)');
        waterGrad.addColorStop(0.5, 'rgba(3,105,161,0.14)');
        waterGrad.addColorStop(1, 'rgba(14,165,233,0.22)');
      }
      ctx.fillStyle = waterGrad;
      ctx.fillRect(pBL.x, pTR.y, riverW, riverH);

      // 动态水流波纹（随 params.vx 向右滚动）
      ctx.strokeStyle = isPaper ? 'rgba(2,132,199,0.26)' : 'rgba(125,211,252,0.24)';
      ctx.lineWidth = 1.5;
      const flowShift = (state.t * params.vx * 26) % 72;
      for (let row = 1; row <= 4; row++) {
        const wy = pTR.y + (riverH * row) / 5;
        for (let sx = pBL.x + ((row * 29 + flowShift) % 72); sx < pTR.x - 24; sx += 72) {
          ctx.beginPath();
          ctx.moveTo(sx, wy);
          ctx.lineTo(sx + 26, wy);
          ctx.stroke();
        }
      }

      // 上下立体绿岸护坡
      ctx.fillStyle = isPaper ? 'rgba(34,197,94,0.22)' : 'rgba(21,128,61,0.28)';
      ctx.fillRect(pBL.x, pTR.y - 12, riverW, 12);
      ctx.fillRect(pBL.x, pBL.y, riverW, 12);
      ctx.strokeStyle = accentGreen;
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
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(refB.x, refB.y);
      ctx.lineTo(refT.x, refT.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('正对岸参考线', refT.x, refT.y - 14);

      // 发光实际合运动航迹
      if (state.trail.length >= 2) {
        ctx.strokeStyle = 'rgba(251,113,133,0.32)';
        ctx.lineWidth = 6.5;
        ctx.lineCap = 'round';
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
        ctx.strokeStyle = accentRose;
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      // 俯视尖头船体（显式按船头朝向 rad 旋转顶点）
      const bx = clamp(RIVER_ORIGIN.x + state.x * riverScaleX, -2.5, 2.5);
      const by = bankBotY + state.y * riverScaleY;
      const boatP = worldToScreen(bx, by, viewport);
      const rad = (params.boatHeadingDeg * Math.PI) / 180;
      const screenAng = -rad; // 世界 y 向上 → 屏幕 y 向下
      const cos = Math.cos(screenAng);
      const sin = Math.sin(screenAng);
      const bPt = (lx: number, ly: number): [number, number] => [boatP.x + lx * cos - ly * sin, boatP.y + lx * sin + ly * cos];
      const bLen = Math.max(24, ppm * 0.24);
      const bWid = bLen * 0.44;
      const [bowX, bowY] = bPt(bLen * 0.65, 0);
      const [p1x, p1y] = bPt(bLen * 0.1, -bWid * 0.5);
      const [p2x, p2y] = bPt(-bLen * 0.55, -bWid * 0.42);
      const [p3x, p3y] = bPt(-bLen * 0.55, bWid * 0.42);
      const [p4x, p4y] = bPt(bLen * 0.1, bWid * 0.5);

      ctx.fillStyle = accentAmber;
      ctx.strokeStyle = isPaper ? '#78350f' : '#fef3c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bowX, bowY);
      ctx.lineTo(p1x, p1y);
      ctx.lineTo(p2x, p2y);
      ctx.lineTo(p3x, p3y);
      ctx.lineTo(p4x, p4y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // 船舱细节
      const [c1x, c1y] = bPt(bLen * 0.08, 0);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(c1x, c1y, 3.2, 0, Math.PI * 2);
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
        drawCrispVector(ctx, boatP.x, boatP.y, pBoatTip.x, pBoatTip.y, accentAmber, `v_船=${params.vy.toFixed(1)}`, isPaper, viewport, -15);
        drawCrispVector(ctx, pBoatTip.x, pBoatTip.y, pWaterTip.x, pWaterTip.y, accentBlue, `v_水=${params.vx.toFixed(1)}`, isPaper, viewport, -15);
        drawCrispVector(ctx, boatP.x, boatP.y, pResTip.x, pResTip.y, accentRose, `v_合=${Math.hypot(state.vxCur, state.vyCur).toFixed(2)}`, isPaper, viewport, 16);
      }
      ctx.restore();
      return;
    }

    // 蜡块合成模式（仪器实验台 + 动态自适应量程网格 + 玻璃水柱管 + 立体红蜡块 + 双轴投影 + 完整轨迹，彻底消除右上角硬 clamp 卡死）
    const panelTL = worldToScreen(-2.35, 1.56, viewport);
    const panelBR = worldToScreen(2.52, -1.36, viewport);
    drawInstrumentPanel(
      ctx,
      panelTL.x,
      panelTL.y,
      panelBR.x - panelTL.x,
      panelBR.y - panelTL.y,
      params.ax > 0.01
        ? `红蜡块运动合成（匀速 y + 匀加速 x · a_x=${params.ax.toFixed(1)} m/s² · x=${state.x.toFixed(1)}m, y=${state.y.toFixed(1)}m）`
        : `红蜡块运动合成（双轴匀速直线 · x=${state.x.toFixed(1)}m, y=${state.y.toFixed(1)}m）`,
      isPaper,
      viewport
    );

    const plotSpanWX = 2.25 - WAX_ORIGIN.x;
    const plotSpanWY = 1.2 - WAX_ORIGIN.y;
    const maxXM = Math.max(10, Math.ceil((state.x * 1.16) / 2) * 2);
    const maxYM = Math.max(8, Math.ceil((state.y * 1.16) / 2) * 2);
    const mapWaxX = (xm: number) => WAX_ORIGIN.x + (xm / maxXM) * plotSpanWX;
    const mapWaxY = (ym: number) => WAX_ORIGIN.y + (ym / maxYM) * plotSpanWY;
    const visX = mapWaxX(state.x);
    const visY = mapWaxY(state.y);

    ctx.save();
    // 坐标网格底板 + 动态米刻度标注
    const axO = worldToScreen(WAX_ORIGIN.x, WAX_ORIGIN.y, viewport);
    const axX = worldToScreen(2.3, WAX_ORIGIN.y, viewport);
    const axY = worldToScreen(WAX_ORIGIN.x, 1.24, viewport);
    ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.28)' : 'rgba(148,163,184,0.14)';
    ctx.lineWidth = 1;
    ctx.font = labFont(9.5, viewport, 600, true);
    for (let k = 1; k <= 4; k++) {
      const gx = axO.x + ((axX.x - axO.x) * k) / 4;
      const gy = axO.y + ((axY.y - axO.y) * k) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, axY.y);
      ctx.lineTo(gx, axO.y);
      ctx.moveTo(axO.x, gy);
      ctx.lineTo(axX.x, gy);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`${((maxXM * k) / 4).toFixed(0)}m`, gx, axO.y + 4);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${((maxYM * k) / 4).toFixed(0)}m`, axO.x - 6, gy);
    }

    // 弧面反光玻璃水柱管（随 x 水平移动）
    const tubeTL = worldToScreen(visX - 0.14, 1.22, viewport);
    const tubeBR = worldToScreen(visX + 0.14, WAX_ORIGIN.y - 0.08, viewport);
    drawGlassVacuumTube(ctx, tubeTL.x, tubeTL.y, tubeBR.x - tubeTL.x, tubeBR.y - tubeTL.y, true, isPaper);

    // 主坐标轴与轴标
    ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(axO.x, axY.y - 4);
    ctx.lineTo(axO.x, axO.y);
    ctx.lineTo(axX.x + 4, axO.y);
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = labFont(11, viewport, 700, true);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillText('y', axO.x - 8, axY.y + 4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('x', axX.x - 4, axO.y + 6);

    // 发光合运动轨迹（完整自适应量程，永不硬裁切）
    if (state.trail.length >= 2) {
      ctx.strokeStyle = 'rgba(251,113,133,0.32)';
      ctx.lineWidth = 6.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      state.trail.forEach((pt, idx) => {
        const sp = worldToScreen(mapWaxX(pt.x), mapWaxY(pt.y), viewport);
        if (idx === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      });
      ctx.stroke();
      ctx.strokeStyle = accentRose;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }

    // 分运动投影虚线与坐标轴高亮投影滑块
    const waxP = worldToScreen(visX, visY, viewport);
    if (activeLayers.has('projections')) {
      const projX = worldToScreen(visX, WAX_ORIGIN.y, viewport);
      const projY = worldToScreen(WAX_ORIGIN.x, visY, viewport);
      ctx.strokeStyle = borderCol;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(waxP.x, waxP.y);
      ctx.lineTo(projX.x, projX.y);
      ctx.moveTo(waxP.x, waxP.y);
      ctx.lineTo(projY.x, projY.y);
      ctx.stroke();
      ctx.setLineDash([]);

      for (const [pt, col] of [[projX, accentBlue], [projY, accentGreen]] as const) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // 立体高光红蜡块实体
    const wR = Math.max(8, ppm * 0.072);
    const waxGrad = ctx.createLinearGradient(waxP.x - wR, waxP.y - wR * 1.2, waxP.x + wR, waxP.y + wR * 1.2);
    waxGrad.addColorStop(0, '#fda4af');
    waxGrad.addColorStop(0.45, '#e11d48');
    waxGrad.addColorStop(1, '#881337');
    ctx.fillStyle = waxGrad;
    ctx.strokeStyle = '#fecdd3';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(waxP.x - wR, waxP.y - wR * 1.25, wR * 2, wR * 2.5, 4);
    ctx.fill();
    ctx.stroke();

    // 清晰带胶囊标签的速度切线与合外力矢量
    if (activeLayers.has('vectors')) {
      const vScale = 0.14;
      const vEnd = worldToScreen(visX + state.vxCur * vScale, visY + state.vyCur * vScale, viewport);
      drawCrispVector(ctx, waxP.x, waxP.y, vEnd.x, vEnd.y, accentAmber, `v=${Math.hypot(state.vxCur, state.vyCur).toFixed(2)}`, isPaper, viewport, -16);

      if (params.ax > 0.01) {
        const fEnd = worldToScreen(visX + params.ax * 0.28, visY, viewport);
        drawCrispVector(ctx, waxP.x, waxP.y, fEnd.x, fEnd.y, accentBlue, `F_合(a_x=${params.ax.toFixed(1)})`, isPaper, viewport, 18);
      }
    }
    ctx.restore();
  },
};
export default motionCompositionPlugin;
