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
  computeEffectiveK,
  hookeSpringEngine,
  type HookeSpringParams,
  type HookeSpringState,
} from './engine.js';
import { hookeSpringPresets } from './presets.js';

const TOP_ANCHOR_Y = 1.48;
const NATURAL_LEN_WORLD = 0.78;
const EXT_VIS_SCALE = 1.35; // 1 m physical extension -> 1.35 world units visually

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function drawZigzagSpring(
  ctx: CanvasRenderingContext2D,
  x: number,
  yTop: number,
  yBot: number,
  coils: number,
  ampPx: number,
  color: string
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, yTop);
  const seg = (yBot - yTop) / (coils + 1);
  ctx.lineTo(x, yTop + seg * 0.5);
  for (let i = 1; i <= coils; i++) {
    const yy = yTop + seg * (i + 0.0);
    const xx = x + (i % 2 === 0 ? -ampPx : ampPx);
    ctx.lineTo(xx, yy);
  }
  ctx.lineTo(x, yBot);
  ctx.stroke();
  ctx.restore();
}

export const hookeSpringPlugin: SimulationPluginV2<HookeSpringParams, HookeSpringState> = {
  meta: {
    id: 'tb-b1-hooke-spring',
    title: '弹力、胡克定律与弹簧串并联',
    textbookRef: '人教版 必修第一册 第三章 第1–2节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'config',
      kind: 'select',
      label: '弹簧连接方式',
      defaultValue: 'single',
      options: [
        { label: '单弹簧（k = k₁）', value: 'single' },
        { label: '双弹簧串联（1/k = 1/k₁ + 1/k₂）', value: 'series' },
        { label: '双弹簧并联（k = k₁ + k₂）', value: 'parallel' },
      ],
    },
    {
      key: 'k1',
      kind: 'number',
      label: '弹簧 1 劲度系数 k₁',
      unit: 'N/m',
      min: 10,
      max: 100,
      step: 5,
      defaultValue: 40,
    },
    {
      key: 'k2',
      kind: 'number',
      label: '弹簧 2 劲度系数 k₂',
      unit: 'N/m',
      min: 10,
      max: 100,
      step: 5,
      defaultValue: 40,
    },
    {
      key: 'hookCount',
      kind: 'number',
      label: '钩码个数（每个 0.5 kg）',
      unit: '个',
      min: 0,
      max: 6,
      step: 1,
      defaultValue: 2,
    },
    {
      key: 'damping',
      kind: 'boolean',
      label: '开启阻尼自然落稳',
      defaultValue: true,
    },
  ],

  presets: hookeSpringPresets,

  layers: [
    { id: 'apparatus', label: '铁架台与刻度尺', defaultVisible: true },
    { id: 'forces', label: '弹力与重力矢量对照', defaultVisible: true },
    { id: 'fx-plot', label: 'F-Δx 线性关系图像', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'x', label: '伸长量 Δx', unit: 'm', color: '#38bdf8' },
    { key: 'springForceN', label: '弹力 F', unit: 'N', color: '#4ade80' },
    { key: 'loadForceN', label: '钩码重力 mg', unit: 'N', color: '#fbbf24' },
    { key: 'v', label: '振动速度 v', unit: 'm/s', color: '#f472b6' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.22, maxX: 2.77, minY: -1.57, maxY: 1.68 }),

  engine: hookeSpringEngine,

  getControlHandles(state, params): ControlHandle[] {
    const kEff = computeEffectiveK(params);
    const visExt = clamp(state.x * EXT_VIS_SCALE, -0.3, 1.8);
    const endY = TOP_ANCHOR_Y - NATURAL_LEN_WORLD - visExt;
    return [
      {
        id: 'hook-load-handle',
        label: `钩码 ${Math.round(params.hookCount)} 个 (Δx_eq=${((Math.round(params.hookCount) * 0.5 * 9.8) / kEff).toFixed(3)} m)`,
        position: { x: -1.05, y: endY - 0.16 },
        origin: { x: -1.05, y: TOP_ANCHOR_Y - NATURAL_LEN_WORLD },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const targetVisExt = clamp(TOP_ANCHOR_Y - NATURAL_LEN_WORLD - (worldPos.y + 0.16), 0, 1.8);
          const targetPhysExt = targetVisExt / EXT_VIS_SCALE;
          const targetCount = clamp(Math.round((targetPhysExt * kEff) / (0.5 * 9.8)), 0, 6);
          return { hookCount: targetCount };
        },
      },
    ];
  },

  getForceVectors(state): ForceVectorItem[] {
    const visExt = clamp(state.x * EXT_VIS_SCALE, -0.3, 1.8);
    const hookY = TOP_ANCHOR_Y - NATURAL_LEN_WORLD - visExt - 0.16;
    const vectors: ForceVectorItem[] = [];
    if (state.loadForceN > 1e-4) {
      vectors.push({
        id: 'load-gravity',
        label: `mg = ${state.loadForceN.toFixed(1)} N`,
        origin: { x: -1.05, y: hookY },
        force: { x: 0, y: -state.loadForceN },
        color: '#fbbf24',
        category: 'gravity',
      });
    }
    if (Math.abs(state.springForceN) > 1e-4) {
      vectors.push({
        id: 'spring-restore',
        label: `F_弹 = ${state.springForceN.toFixed(1)} N`,
        origin: { x: -1.05, y: hookY + 0.16 },
        force: { x: 0, y: state.springForceN },
        color: '#4ade80',
        category: 'normal',
      });
    }
    if (vectors.length === 0) {
      vectors.push({
        id: 'zero-load',
        label: 'F_弹 = 0 N（原长位置）',
        origin: { x: -1.05, y: hookY + 0.1 },
        force: { x: 0, y: 0 },
        color: '#94a3b8',
      });
    }
    return vectors;
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const kEff = computeEffectiveK(params);
    const configLatex =
      params.config === 'series'
        ? '\\frac{1}{k_{\\text{串}}} = \\frac{1}{k_1} + \\frac{1}{k_2}'
        : params.config === 'parallel'
          ? 'k_{\\text{并}} = k_1 + k_2'
          : 'k_{\\text{eff}} = k_1';
    return [
      {
        id: 'hooke-law',
        label: '胡克定律（弹簧弹力与形变量成正比）',
        latex: 'F = k_{\\text{eff}} \\cdot \\Delta x',
        substitutedLatex: `F = ${kEff.toFixed(1)}\\times ${state.x.toFixed(3)} = ${state.springForceN.toFixed(2)}\\,\\text{N}`,
      },
      {
        id: 'spring-combo',
        label: '弹簧串并联等效劲度系数',
        latex: configLatex,
        substitutedLatex: `k_{\\text{eff}} = ${kEff.toFixed(1)}\\,\\text{N/m},\\quad \\Delta x_{\\text{平衡}} = ${state.eqExtensionM.toFixed(3)}\\,\\text{m}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const visExt = clamp(state.x * EXT_VIS_SCALE, -0.25, 1.6);
    const endY = TOP_ANCHOR_Y - NATURAL_LEN_WORLD - visExt;
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.7, maxY: 1.8 },
      title: '胡克定律与弹簧串并联实验图',
      primitives: [
        { kind: 'line', x1: -1.8, y1: TOP_ANCHOR_Y, x2: -0.4, y2: TOP_ANCHOR_Y, strokeWidth: 3 },
        { kind: 'spring', x1: -1.05, y1: TOP_ANCHOR_Y, x2: -1.05, y2: endY, coils: 8, amplitude: 0.1 },
        { kind: 'block', cx: -1.05, cy: endY - 0.18, width: 0.42, height: 0.28, label: `${Math.round(params.hookCount) * 0.5}kg` },
        { kind: 'line', x1: -1.65, y1: TOP_ANCHOR_Y, x2: -1.65, y2: -1.35 },
        {
          kind: 'text',
          x: 1.1,
          y: 0.2,
          text: `k_eff=${state.kEff.toFixed(1)} N/m | Δx=${state.x.toFixed(3)} m | F=${state.springForceN.toFixed(1)} N`,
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
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    const visExt = clamp(state.x * EXT_VIS_SCALE, -0.3, 1.8);
    const natEndY = TOP_ANCHOR_Y - NATURAL_LEN_WORLD;
    const curEndY = natEndY - visExt;
    const springX = -1.05;

    // 1. 铁架台与刻度尺
    if (activeLayers.has('apparatus')) {
      const standPostX = -1.78;
      const pTop = worldToScreen(standPostX, TOP_ANCHOR_Y + 0.08, viewport);
      const pBot = worldToScreen(standPostX, -1.45, viewport);
      const armR = worldToScreen(-0.45, TOP_ANCHOR_Y, viewport);
      const armL = worldToScreen(standPostX, TOP_ANCHOR_Y, viewport);
      const baseL = worldToScreen(-2.1, -1.45, viewport);
      const baseR = worldToScreen(-0.35, -1.45, viewport);

      ctx.save();
      ctx.strokeStyle = isPaper ? '#334155' : '#64748b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pBot.x, pBot.y);
      ctx.moveTo(armL.x, armL.y);
      ctx.lineTo(armR.x, armR.y);
      ctx.moveTo(baseL.x, baseL.y);
      ctx.lineTo(baseR.x, baseR.y);
      ctx.stroke();

      // 竖直刻度尺（标注原长 l₀ 与当前 Δx）
      const rulerX = -0.52;
      const rTop = worldToScreen(rulerX, natEndY, viewport);
      const rBot = worldToScreen(rulerX, -1.35, viewport);
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rTop.x, rTop.y);
      ctx.lineTo(rBot.x, rBot.y);
      ctx.stroke();

      // 原长基准虚线
      const l0L = worldToScreen(-1.55, natEndY, viewport);
      const l0R = worldToScreen(rulerX + 0.12, natEndY, viewport);
      ctx.strokeStyle = muted;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(l0L.x, l0L.y);
      ctx.lineTo(l0R.x, l0R.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = muted;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('原长 l₀ (Δx=0)', l0R.x + 4, l0R.y);

      // 当前伸长位置虚线
      const curL = worldToScreen(springX + 0.18, curEndY, viewport);
      const curR = worldToScreen(rulerX + 0.12, curEndY, viewport);
      ctx.strokeStyle = accentBlue;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(curL.x, curL.y);
      ctx.lineTo(curR.x, curR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentBlue;
      ctx.fillText(`Δx=${state.x.toFixed(3)}m`, curR.x + 4, curR.y + (Math.abs(curR.y - l0R.y) < 16 ? 14 : 0));
      ctx.restore();
    }

    // 2. 弹簧本体（单 / 串联 / 并联真实拓扑）
    {
      const pTop = worldToScreen(springX, TOP_ANCHOR_Y, viewport);
      const pBot = worldToScreen(springX, curEndY, viewport);
      const ampPx = Math.max(7, ppm * 0.085);

      if (params.config === 'single') {
        drawZigzagSpring(ctx, pTop.x, pTop.y, pBot.y, 10, ampPx, accentBlue);
      } else if (params.config === 'series') {
        // 串联两段，形变量按 1/k₁ : 1/k₂ 分配
        const inv1 = 1 / Math.max(1, params.k1);
        const inv2 = 1 / Math.max(1, params.k2);
        const frac1 = inv1 / (inv1 + inv2);
        const midY = pTop.y + (pBot.y - pTop.y) * frac1;
        drawZigzagSpring(ctx, pTop.x, pTop.y, midY, 6, ampPx, accentBlue);
        drawZigzagSpring(ctx, pTop.x, midY, pBot.y, 6, ampPx, accentGreen);

        ctx.save();
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(pTop.x, midY, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        // 并联左右两根弹簧 + 下横梁
        const leftTop = worldToScreen(springX - 0.16, TOP_ANCHOR_Y, viewport);
        const rightTop = worldToScreen(springX + 0.16, TOP_ANCHOR_Y, viewport);
        const barL = worldToScreen(springX - 0.22, curEndY, viewport);
        const barR = worldToScreen(springX + 0.22, curEndY, viewport);
        drawZigzagSpring(ctx, leftTop.x, leftTop.y, pBot.y, 9, ampPx * 0.8, accentBlue);
        drawZigzagSpring(ctx, rightTop.x, rightTop.y, pBot.y, 9, ampPx * 0.8, accentGreen);
        ctx.save();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(barL.x, barL.y);
        ctx.lineTo(barR.x, barR.y);
        ctx.stroke();
        ctx.restore();
      }

      // 钩码堆叠绘制
      const count = Math.max(0, Math.round(params.hookCount));
      ctx.save();
      if (count === 0) {
        ctx.fillStyle = muted;
        ctx.beginPath();
        ctx.arc(pBot.x, pBot.y + 6, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const slotH = 0.085;
        for (let i = 0; i < count; i++) {
          const wTop = curEndY - 0.05 - i * (slotH + 0.015);
          const mTL = worldToScreen(springX - 0.16, wTop, viewport);
          const mBR = worldToScreen(springX + 0.16, wTop - slotH, viewport);
          ctx.fillStyle = isPaper ? '#fde68a' : 'rgba(251,191,36,0.28)';
          ctx.strokeStyle = accentAmber;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(mTL.x, mTL.y, mBR.x - mTL.x, mBR.y - mTL.y, 3);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = accentAmber;
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const labelPt = worldToScreen(springX - 0.22, curEndY - 0.16, viewport);
        ctx.fillText(`m=${(count * 0.5).toFixed(1)}kg`, labelPt.x, labelPt.y);
      }
      ctx.restore();
    }

    // 3. 右侧 F-Δx 线性关系与采样点图像
    if (activeLayers.has('fx-plot')) {
      const boxL = 0.55;
      const boxR = 2.65;
      const boxT = 1.45;
      const boxB = -0.95;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`F-Δx 图线（斜率 k_eff = ${state.kEff.toFixed(1)} N/m）`, pTL.x + 12, pTL.y + 10);

      const gL = boxL + 0.26;
      const gR = boxR - 0.16;
      const gT = boxT - 0.36;
      const gB = boxB + 0.26;
      const ptO = worldToScreen(gL, gB, viewport);
      const ptX = worldToScreen(gR, gB, viewport);
      const ptY = worldToScreen(gL, gT, viewport);

      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ptO.x, ptY.y);
      ctx.lineTo(ptO.x, ptO.y);
      ctx.lineTo(ptX.x, ptO.y);
      ctx.stroke();

      ctx.font = '10px ui-monospace, monospace';
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.fillText('F(N)', ptO.x - 4, ptY.y + 6);
      ctx.textAlign = 'left';
      ctx.fillText('Δx(m)', ptX.x - 28, ptO.y + 12);

      const maxExtAxis = 2.0;
      const maxFAxis = 36;
      const mapPt = (xx: number, ff: number) => {
        const wx = gL + clamp(xx / maxExtAxis, 0, 1) * (gR - gL);
        const wy = gB + clamp(ff / maxFAxis, 0, 1) * (gT - gB);
        return worldToScreen(wx, wy, viewport);
      };

      // 理论胡克直线 F = k_eff * x
      const maxLineX = Math.min(maxExtAxis, maxFAxis / state.kEff);
      const lineEnd = mapPt(maxLineX, state.kEff * maxLineX);
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(ptO.x, ptO.y);
      ctx.lineTo(lineEnd.x, lineEnd.y);
      ctx.stroke();

      // 0..6 个钩码平衡采样点
      for (let n = 1; n <= 6; n++) {
        const f = n * 0.5 * 9.8;
        const dx = f / state.kEff;
        if (dx > maxExtAxis || f > maxFAxis) continue;
        const sp = mapPt(dx, f);
        ctx.fillStyle = n === Math.round(params.hookCount) ? accentAmber : accentBlue;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, n === Math.round(params.hookCount) ? 5 : 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // 实时动态工作点
      const curP = mapPt(Math.max(0, state.x), Math.max(0, state.springForceN));
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(curP.x, curP.y, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  },
};
