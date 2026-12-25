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
  drawHelicalSpring,
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
import {
  computeEffectiveK,
  hookeSpringEngine,
  SPRING_SCALE_MAX_FORCE_N,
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
      key: 'calibrationForceN',
      kind: 'number',
      label: '标定拉力 F标（0 用钩码）',
      unit: 'N',
      min: 0,
      max: 25,
      step: 0.5,
      defaultValue: 0,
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'spring-k-params',
        label: params.config === 'single' ? `弹簧 k₁=${params.k1}N/m` : `k₁=${params.k1} / k₂=${params.k2}N/m`,
        keys: params.config === 'single' ? ['config', 'k1', 'damping'] : ['config', 'k1', 'k2', 'damping'],
        position: { x: -1.88, y: 1.32 },
        requiredLayer: 'apparatus',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    const kEff = computeEffectiveK(params);
    const visExt = clamp(state.x * EXT_VIS_SCALE, -0.3, 1.8);
    const endY = TOP_ANCHOR_Y - NATURAL_LEN_WORLD - visExt;
    return [
      {
        id: 'hook-load-handle',
        label: `上下拖钩码增减个数：${Math.round(params.hookCount)} 个 (Δx_eq=${((Math.round(params.hookCount) * 0.5 * 9.8) / kEff).toFixed(3)} m)`,
        position: { x: -1.05, y: endY - 0.16 },
        origin: { x: -1.05, y: TOP_ANCHOR_Y - NATURAL_LEN_WORLD },
        hitSegment: {
          from: { x: -1.05, y: TOP_ANCHOR_Y - NATURAL_LEN_WORLD },
          to: { x: -1.05, y: endY - 0.42 },
        },
        showLabelWhenIdle: false,
        requiredLayer: 'apparatus',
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
      ...(state.isOverRange
        ? [{
            id: 'range-warning',
            label: '超量程警告（教学量程 20 N）',
            latex: `F_{\\text{load}} > ${SPRING_SCALE_MAX_FORCE_N}\\,\\mathrm{N}`,
            substitutedLatex: `F_{\\text{load}} = ${state.loadForceN.toFixed(2)}\\,\\mathrm{N}`,
          }]
        : []),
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

    // 1. 精密金属铁架台（重型铸铁底座 + 不锈钢立柱 + 十字夹头 + 钢直尺刻度）
    if (activeLayers.has('apparatus')) {
      const standPostX = -1.78;
      const pTop = worldToScreen(standPostX, TOP_ANCHOR_Y + 0.1, viewport);
      const pBot = worldToScreen(standPostX, -1.45, viewport);
      const armR = worldToScreen(-0.48, TOP_ANCHOR_Y, viewport);
      const armL = worldToScreen(standPostX, TOP_ANCHOR_Y, viewport);
      const baseL = worldToScreen(-2.12, -1.45, viewport);
      const baseR = worldToScreen(-0.32, -1.45, viewport);

      ctx.save();
      // 铸铁重型底座
      const baseGrad = ctx.createLinearGradient(0, baseL.y - 6, 0, baseL.y + 8);
      baseGrad.addColorStop(0, isPaper ? '#64748b' : '#475569');
      baseGrad.addColorStop(1, '#0f172a');
      ctx.fillStyle = baseGrad;
      ctx.beginPath();
      ctx.roundRect(baseL.x, baseL.y - 6, baseR.x - baseL.x, 14, 3);
      ctx.fill();

      // 拉丝立柱与顶部横杆
      const rodGrad = ctx.createLinearGradient(pTop.x - 4, 0, pTop.x + 4, 0);
      rodGrad.addColorStop(0, '#475569');
      rodGrad.addColorStop(0.45, '#e2e8f0');
      rodGrad.addColorStop(1, '#334155');
      ctx.fillStyle = rodGrad;
      ctx.fillRect(pTop.x - 4, pTop.y, 8, pBot.y - pTop.y);
      ctx.fillRect(armL.x, armL.y - 3.5, armR.x - armL.x, 7);

      // 十字锁紧夹头
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(armL.x - 8, armL.y - 8, 16, 16, 3);
      ctx.fill();
      ctx.stroke();

      // 精密钢直尺（带清晰厘米刻度条）
      const rulerX = -0.5;
      const rTop = worldToScreen(rulerX, natEndY + 0.08, viewport);
      const rBot = worldToScreen(rulerX, -1.36, viewport);
      ctx.fillStyle = isPaper ? '#f1f5f9' : 'rgba(30,41,59,0.88)';
      ctx.strokeStyle = isPaper ? '#64748b' : '#94a3b8';
      ctx.lineWidth = 1.3;
      ctx.fillRect(rTop.x - 6, rTop.y, 16, rBot.y - rTop.y);
      ctx.strokeRect(rTop.x - 6, rTop.y, 16, rBot.y - rTop.y);
      ctx.strokeStyle = isPaper ? '#334155' : '#cbd5e1';
      ctx.lineWidth = 1.1;
      for (let ty = rTop.y + 6; ty < rBot.y - 4; ty += 9) {
        const major = Math.round((ty - rTop.y) / 9) % 5 === 0;
        ctx.beginPath();
        ctx.moveTo(rTop.x - 6, ty);
        ctx.lineTo(rTop.x - 6 + (major ? 10 : 5), ty);
        ctx.stroke();
      }

      // 原长基准虚线与大字号标注
      const l0L = worldToScreen(-1.55, natEndY, viewport);
      const l0R = worldToScreen(rulerX + 0.14, natEndY, viewport);
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(l0L.x, l0L.y);
      ctx.lineTo(l0R.x, l0R.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = muted;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('原长 l₀', l0R.x + 6, l0R.y);

      // 当前伸长位置虚线与大字号读数
      const curL = worldToScreen(springX + 0.18, curEndY, viewport);
      const curR = worldToScreen(rulerX + 0.14, curEndY, viewport);
      ctx.strokeStyle = accentBlue;
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(curL.x, curL.y);
      ctx.lineTo(curR.x, curR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentBlue;
      ctx.fillText(`Δx=${state.x.toFixed(3)}m`, curR.x + 6, curR.y + (Math.abs(curR.y - l0R.y) < 18 ? 16 : 0));
      ctx.restore();
    }

    // 2. 3D 金属高光螺旋弹簧（单 / 串联 / 并联真实拓扑）与金属钩码组
    {
      const pTop = worldToScreen(springX, TOP_ANCHOR_Y, viewport);
      const pBot = worldToScreen(springX, curEndY, viewport);
      const ampPx = Math.max(9, ppm * 0.105);

      if (params.config === 'single') {
        drawHelicalSpring(ctx, pTop.x, pTop.y, pBot.y, 11, ampPx, isPaper, accentBlue);
      } else if (params.config === 'series') {
        const inv1 = 1 / Math.max(1, params.k1);
        const inv2 = 1 / Math.max(1, params.k2);
        const frac1 = inv1 / (inv1 + inv2);
        const midY = pTop.y + (pBot.y - pTop.y) * frac1;
        drawHelicalSpring(ctx, pTop.x, pTop.y, midY, 6, ampPx, isPaper, accentBlue);
        drawHelicalSpring(ctx, pTop.x, midY, pBot.y, 6, ampPx, isPaper, accentGreen);

        ctx.save();
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pTop.x, midY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        const leftTop = worldToScreen(springX - 0.17, TOP_ANCHOR_Y, viewport);
        const rightTop = worldToScreen(springX + 0.17, TOP_ANCHOR_Y, viewport);
        const barL = worldToScreen(springX - 0.24, curEndY, viewport);
        const barR = worldToScreen(springX + 0.24, curEndY, viewport);
        drawHelicalSpring(ctx, leftTop.x, leftTop.y, pBot.y, 10, ampPx * 0.82, isPaper, accentBlue);
        drawHelicalSpring(ctx, rightTop.x, rightTop.y, pBot.y, 10, ampPx * 0.82, isPaper, accentGreen);
        ctx.save();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(barL.x, barL.y);
        ctx.lineTo(barR.x, barR.y);
        ctx.stroke();
        ctx.restore();
      }

      // 立体金属黄铜钩码组
      const count = Math.max(0, Math.round(params.hookCount));
      ctx.save();
      if (count === 0) {
        ctx.strokeStyle = muted;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pBot.x, pBot.y + 7, 5, 0, Math.PI * 1.5);
        ctx.stroke();
      } else {
        const slotH = 0.092;
        for (let i = 0; i < count; i++) {
          const wTop = curEndY - 0.05 - i * (slotH + 0.016);
          const mTL = worldToScreen(springX - 0.18, wTop, viewport);
          const mBR = worldToScreen(springX + 0.18, wTop - slotH, viewport);
          const wg = ctx.createLinearGradient(mTL.x, mTL.y, mBR.x, mTL.y);
          wg.addColorStop(0, '#92400e');
          wg.addColorStop(0.32, '#fde68a');
          wg.addColorStop(0.68, '#f59e0b');
          wg.addColorStop(1, '#78350f');
          ctx.fillStyle = wg;
          ctx.strokeStyle = isPaper ? '#78350f' : '#fef3c7';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(mTL.x, mTL.y, mBR.x - mTL.x, mBR.y - mTL.y, 3);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = accentAmber;
        ctx.font = labFont(12, viewport, 700, true);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        const labelPt = worldToScreen(springX - 0.24, curEndY - 0.16, viewport);
        ctx.fillText(`m=${(count * 0.5).toFixed(1)}kg`, labelPt.x, labelPt.y);
      }
      ctx.restore();
    }

    // 3. 右侧仪器级 F-Δx 线性关系与采样点图像
    if (activeLayers.has('fx-plot')) {
      const boxL = 0.52;
      const boxR = 2.68;
      const boxT = 1.48;
      const boxB = -0.98;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        `F - Δx 线性验证（斜率 k_eff = ${state.kEff.toFixed(1)} N/m）`,
        isPaper,
        viewport
      );

      ctx.save();
      const pw = Math.max(20, innerR - innerL);
      const ph = Math.max(20, innerB - innerT);
      const maxExtAxis = 2.0;
      const maxFAxis = 36;
      const mapPt = (xx: number, ff: number) => ({
        x: innerL + clamp(xx / maxExtAxis, 0, 1) * pw,
        y: innerB - clamp(ff / maxFAxis, 0, 1) * ph,
      });

      // 网格与刻度
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.32)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.font = labFont(10.5, viewport, 600, true);
      ctx.fillStyle = muted;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (const fv of [0, 12, 24, 36]) {
        const gy = innerB - (fv / maxFAxis) * ph;
        ctx.beginPath();
        ctx.moveTo(innerL, gy);
        ctx.lineTo(innerR, gy);
        ctx.stroke();
        ctx.fillText(`${fv}`, innerL - 6, gy);
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (const xv of [0, 0.5, 1.0, 1.5, 2.0]) {
        const gx = innerL + (xv / maxExtAxis) * pw;
        ctx.beginPath();
        ctx.moveTo(gx, innerT);
        ctx.lineTo(gx, innerB);
        ctx.stroke();
        ctx.fillText(`${xv.toFixed(1)}`, gx, innerB + 4);
      }

      ctx.strokeStyle = isPaper ? '#334155' : '#94a3b8';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(innerL, innerT - 4);
      ctx.lineTo(innerL, innerB);
      ctx.lineTo(innerR + 4, innerB);
      ctx.stroke();

      // 20 N 教学量程参考虚线与超量程显式告警（普通文本换行，不塞进 KaTeX 数学行）
      const limitY = innerB - (SPRING_SCALE_MAX_FORCE_N / maxFAxis) * ph;
      ctx.save();
      ctx.strokeStyle = isPaper ? '#be123c' : '#fb7185';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(innerL, limitY);
      ctx.lineTo(innerR, limitY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = isPaper ? '#be123c' : '#fb7185';
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`教学量程上限 ${SPRING_SCALE_MAX_FORCE_N} N`, innerR - 4, limitY - 3);
      if (state.isOverRange) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`⚠ 超量程 (${state.loadForceN.toFixed(1)} N > ${SPRING_SCALE_MAX_FORCE_N} N)：不外推胡克定律`, innerL + 6, innerT + 4);
      }
      ctx.restore();

      // 理论胡克直线 F = k_eff * x（仅在教学量程内绘制实线，超量程用虚线标示意）
      const maxLineX = Math.min(maxExtAxis, maxFAxis / state.kEff);
      const linLimitX = Math.min(maxLineX, SPRING_SCALE_MAX_FORCE_N / state.kEff);
      const pO = mapPt(0, 0);
      const linEnd = mapPt(linLimitX, state.kEff * linLimitX);
      ctx.strokeStyle = accentGreen;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(pO.x, pO.y);
      ctx.lineTo(linEnd.x, linEnd.y);
      ctx.stroke();
      if (maxLineX > linLimitX) {
        const extrapEnd = mapPt(maxLineX, state.kEff * maxLineX);
        ctx.save();
        ctx.strokeStyle = isPaper ? 'rgba(190,18,60,0.55)' : 'rgba(251,113,133,0.55)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(linEnd.x, linEnd.y);
        ctx.lineTo(extrapEnd.x, extrapEnd.y);
        ctx.stroke();
        ctx.restore();
      }

      // 1..6 个钩码平衡采样点
      for (let n = 1; n <= 6; n++) {
        const f = n * 0.5 * 9.8;
        const dx = f / state.kEff;
        if (dx > maxExtAxis || f > maxFAxis) continue;
        const sp = mapPt(dx, f);
        ctx.fillStyle = n === Math.round(params.hookCount) ? accentAmber : accentBlue;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, n === Math.round(params.hookCount) ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 实时动态工作点
      const curP = mapPt(Math.max(0, state.x), Math.max(0, state.springForceN));
      ctx.strokeStyle = accentAmber;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(curP.x, curP.y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  },
};
export default hookeSpringPlugin;
