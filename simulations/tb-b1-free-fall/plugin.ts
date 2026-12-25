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
  drawDetailedFeather,
  drawGlassVacuumTube,
  drawInstrumentPanel,
  labFont,
} from '../textbookVisualKit.js';
import { freeFallEngine, type FreeFallParams, type FreeFallState } from './engine.js';
import { freeFallPresets } from './presets.js';

const TUBE_BOTTOM_Y = -1.35;
const TUBE_HEIGHT_WORLD = 2.7;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mapHeightToWorldY(yMeters: number, maxScaleM: number): number {
  return TUBE_BOTTOM_Y + (clamp(yMeters, 0, maxScaleM) / Math.max(1, maxScaleM)) * TUBE_HEIGHT_WORLD;
}

export const freeFallPlugin: SimulationPluginV2<FreeFallParams, FreeFallState> = {
  meta: {
    id: 'tb-b1-free-fall',
    title: '自由落体、牛顿管与竖直上抛',
    textbookRef: '人教版 必修第一册 第二章 第4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验装置',
      defaultValue: 'newton-tube',
      options: [
        { label: '牛顿管双体对照（铁球 vs 羽毛）', value: 'newton-tube' },
        { label: '竖直上抛运动对称性实验', value: 'vertical-throw' },
      ],
    },
    {
      key: 'vacuumMode',
      kind: 'boolean',
      label: '抽真空（关闭空气阻力）',
      defaultValue: true,
    },
    {
      key: 'dropHeightM',
      kind: 'number',
      label: '释放高度 H',
      unit: 'm',
      min: 5,
      max: 45,
      step: 1,
      defaultValue: 20,
    },
    {
      key: 'v0',
      kind: 'number',
      label: '上抛初速度 v₀',
      unit: 'm/s',
      min: 0,
      max: 25,
      step: 1,
      defaultValue: 20,
    },
    {
      key: 'gravityG',
      kind: 'number',
      label: '重力加速度 g',
      unit: 'm/s²',
      min: 1.6,
      max: 12.0,
      step: 0.2,
      defaultValue: 9.8,
    },
  ],

  presets: freeFallPresets,

  layers: [
    { id: 'tube', label: '玻璃牛顿管与刻度尺', defaultVisible: true },
    { id: 'strobe', label: '频闪照相位置标尺 (1:3:5:7)', defaultVisible: true },
    { id: 'vectors', label: '瞬时速度与受力指示', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'yBall', label: '铁球高度 y₁', unit: 'm', color: '#38bdf8' },
    { key: 'vBall', label: '铁球速度 v₁', unit: 'm/s', color: '#fbbf24' },
    { key: 'yFeather', label: '羽毛高度 y₂', unit: 'm', color: '#f472b6' },
    { key: 'vFeather', label: '羽毛速度 v₂', unit: 'm/s', color: '#a78bfa' },
    { key: 'heightGap', label: '高度差 Δy', unit: 'm', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.85, maxX: 2.65, minY: -1.52, maxY: 2.15 }),

  engine: freeFallEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'free-fall-env',
        label:
          params.mode === 'newton-tube'
            ? `${params.vacuumMode ? '真空' : '充空气'} · g=${params.gravityG.toFixed(1)}`
            : `重力 g=${params.gravityG.toFixed(1)} m/s²`,
        keys: params.mode === 'newton-tube' ? ['vacuumMode', 'gravityG'] : ['gravityG'],
        position: { x: 1.65, y: 1.62 },
        requiredLayer: 'tube',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'vertical-throw') {
      const wy = TUBE_BOTTOM_Y + clamp(params.v0 / 25, 0, 1) * 1.8;
      return [
        {
          id: 'throw-v0',
          label: `上下拖初速度矢量 v₀ = ${params.v0.toFixed(0)} m/s`,
          position: { x: -0.35, y: wy },
          origin: { x: -0.35, y: TUBE_BOTTOM_Y },
          hitSegment: { from: { x: -0.35, y: TUBE_BOTTOM_Y }, to: { x: -0.35, y: Math.max(TUBE_BOTTOM_Y + 0.45, wy) } },
          showLabelWhenIdle: false,
          requiredLayer: 'tube',
          handleKind: 'vector',
          color: '#fbbf24',
          onDrag(worldPos) {
            const frac = clamp((worldPos.y - TUBE_BOTTOM_Y) / 1.8, 0, 1);
            return { v0: Math.round(frac * 25) };
          },
        },
      ];
    }

    const wy = mapHeightToWorldY(params.dropHeightM, 45);
    return [
      {
        id: 'drop-height',
        label: `上下拖释放平台调高度 H = ${params.dropHeightM.toFixed(0)} m`,
        position: { x: -0.95, y: wy },
        hitSegment: { from: { x: -0.95, y: wy }, to: { x: 0.35, y: wy } },
        showLabelWhenIdle: false,
        requiredLayer: 'tube',
        handleKind: 'point',
        color: '#38bdf8',
        onDrag(worldPos) {
          const frac = clamp((worldPos.y - TUBE_BOTTOM_Y) / TUBE_HEIGHT_WORLD, 5 / 45, 1);
          return { dropHeightM: Math.round(frac * 45) };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const g = Math.max(0.5, params.gravityG);
    const maxScaleM =
      params.mode === 'vertical-throw'
        ? Math.max(25, ((params.v0 * params.v0) / (2 * g)) * 1.15)
        : Math.max(params.dropHeightM, 5);
    const ballY = mapHeightToWorldY(state.yBall, maxScaleM);
    const vectors: ForceVectorItem[] = [
      {
        id: 'ball-gravity',
        label: `mg (g=${g.toFixed(1)})`,
        origin: { x: -0.58, y: ballY },
        force: { x: 0, y: -g * 5 },
        color: '#fbbf24',
        category: 'gravity',
      },
    ];
    if (params.mode === 'newton-tube') {
      const featherY = mapHeightToWorldY(state.yFeather, maxScaleM);
      vectors.push({
        id: 'feather-net',
        label: params.vacuumMode ? `a=${Math.abs(state.aFeather).toFixed(1)} m/s²` : `f_阻减缓`,
        origin: { x: -0.02, y: featherY },
        force: { x: 0, y: state.aFeather * 5 },
        color: '#f472b6',
        category: 'net',
      });
    }
    return vectors;
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    const g = Math.max(0.5, params.gravityG);
    if (params.mode === 'vertical-throw') {
      const hMax = (params.v0 * params.v0) / (2 * g);
      const tUp = params.v0 / g;
      return [
        {
          id: 'throw-vel',
          label: '竖直上抛速度与高度对称性',
          latex: 'v = v_0 - g t,\\quad H_{\\max} = \\frac{v_0^2}{2g}',
          substitutedLatex: `H_{\\max} = \\frac{${params.v0.toFixed(0)}^2}{2\\times${g.toFixed(1)}} = ${hMax.toFixed(2)}\\,\\text{m},\\quad t_{\\text{上}} = ${tUp.toFixed(2)}\\,\\text{s}`,
        },
        {
          id: 'throw-pos',
          label: '当前时刻瞬时高度与速度',
          latex: 'y = v_0 t - \\frac{1}{2}g t^2',
          substitutedLatex: `y(${state.t.toFixed(2)}) = ${state.yBall.toFixed(2)}\\,\\text{m},\\quad v = ${state.vBall.toFixed(2)}\\,\\text{m/s}`,
        },
      ];
    }

    const tTheory = Math.sqrt((2 * params.dropHeightM) / g);
    return [
      {
        id: 'free-fall-law',
        label: '自由落体位移与落地时间',
        latex: 'h = \\frac{1}{2}g t^2 \\Rightarrow t = \\sqrt{\\frac{2H}{g}}',
        substitutedLatex: `t_{\\text{真空}} = \\sqrt{\\frac{2\\times${params.dropHeightM.toFixed(0)}}{${g.toFixed(1)}}} = ${tTheory.toFixed(2)}\\,\\text{s}`,
      },
      {
        id: 'free-fall-diff',
        label: '双体实时高度差对比',
        latex: '\\Delta y = |y_{\\text{铁}} - y_{\\text{羽}}|',
        substitutedLatex: `y_{\\text{铁}} = ${state.yBall.toFixed(2)}\\,\\text{m},\\quad y_{\\text{羽}} = ${state.yFeather.toFixed(2)}\\,\\text{m},\\quad \\Delta y = ${Math.abs(state.yBall - state.yFeather).toFixed(2)}\\,\\text{m}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const g = Math.max(0.5, params.gravityG);
    const maxM =
      params.mode === 'vertical-throw' ? Math.max(25, (params.v0 * params.v0) / (2 * g) * 1.15) : params.dropHeightM;
    const yb = mapHeightToWorldY(state.yBall, maxM);
    const yf = mapHeightToWorldY(state.yFeather, maxM);
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.4, maxX: 2.6, minY: -1.7, maxY: 1.7 },
      title: params.mode === 'vertical-throw' ? '竖直上抛对称性示意图' : '牛顿管自由落体对比实验图',
      primitives: [
        { kind: 'rect', x: -0.95, y: TUBE_BOTTOM_Y, width: 1.3, height: TUBE_HEIGHT_WORLD + 0.15 },
        { kind: 'hatchedGround', x1: -1.4, y1: TUBE_BOTTOM_Y, x2: 1.0, y2: TUBE_BOTTOM_Y, depth: 0.16 },
        { kind: 'circle', cx: -0.58, cy: yb, r: 0.09, fill: true },
        ...(params.mode === 'newton-tube' ? [{ kind: 'circle' as const, cx: -0.02, cy: yf, r: 0.07 }] : []),
        {
          kind: 'text',
          x: 1.3,
          y: 0.2,
          text: `${params.vacuumMode ? '真空' : '充空气'} | g=${g.toFixed(1)} | y₁=${state.yBall.toFixed(1)}m`,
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
    const panelFill = isPaper ? 'rgba(241,245,249,0.92)' : 'rgba(15,23,42,0.75)';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentPink = isPaper ? '#be185d' : '#f472b6';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    const g = Math.max(0.5, params.gravityG);
    const maxScaleM =
      params.mode === 'vertical-throw'
        ? Math.max(25, ((params.v0 * params.v0) / (2 * g)) * 1.15)
        : Math.max(params.dropHeightM, 5);

    const tubeL = -0.95;
    const tubeR = 0.35;
    const tubeTopY = TUBE_BOTTOM_Y + TUBE_HEIGHT_WORLD + 0.14;

    // 1. 精密玻璃牛顿管（弧面高光 + 橡胶密封塞 + 黄铜抽气阀 + 刻度尺）
    if (activeLayers.has('tube')) {
      const pTL = worldToScreen(tubeL, tubeTopY, viewport);
      const pBR = worldToScreen(tubeR, TUBE_BOTTOM_Y, viewport);

      ctx.save();
      drawGlassVacuumTube(ctx, pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, params.vacuumMode, isPaper);

      // 管口状态徽标
      ctx.fillStyle = params.vacuumMode ? accentBlue : accentAmber;
      ctx.font = labFont(12.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        params.mode === 'vertical-throw'
          ? `竖直上抛实验 (${params.vacuumMode ? '真空' : '有空气阻力'})`
          : params.vacuumMode
            ? '牛顿管：已抽真空（无空气阻力）'
            : '牛顿管：充满空气（阻力显著）',
        (pTL.x + pBR.x) / 2,
        pTL.y - 10
      );

      // 金属底座与水平地面
      const gL = worldToScreen(-1.55, TUBE_BOTTOM_Y, viewport);
      const gR = worldToScreen(0.95, TUBE_BOTTOM_Y, viewport);
      ctx.fillStyle = isPaper ? '#cbd5e1' : '#1e293b';
      ctx.fillRect(gL.x, gL.y + 4, gR.x - gL.x, 8);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gL.x, gL.y + 4);
      ctx.lineTo(gR.x, gR.y + 4);
      ctx.stroke();

      // 释放高度虚线 / 理论最高点虚线
      const targetH = params.mode === 'vertical-throw' ? (params.v0 * params.v0) / (2 * g) : params.dropHeightM;
      const targetWY = mapHeightToWorldY(targetH, maxScaleM);
      const tL = worldToScreen(tubeL - 0.15, targetWY, viewport);
      const tR = worldToScreen(tubeR + 0.15, targetWY, viewport);
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tL.x, tL.y);
      ctx.lineTo(tR.x, tR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.mode === 'vertical-throw' ? 'H_max' : 'H'}=${targetH.toFixed(1)}m`, tL.x - 6, tL.y);
      ctx.restore();
    }

    // 2. 频闪快照点与比例标尺
    if (activeLayers.has('strobe')) {
      ctx.save();
      for (const snap of state.strobes) {
        const syB = mapHeightToWorldY(snap.yBall, maxScaleM);
        const pB = worldToScreen(-0.58, syB, viewport);
        ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.34)' : 'rgba(56,189,248,0.38)';
        ctx.beginPath();
        ctx.arc(pB.x, pB.y, Math.max(3.5, ppm * 0.038), 0, Math.PI * 2);
        ctx.fill();

        if (params.mode === 'newton-tube') {
          const syF = mapHeightToWorldY(snap.yFeather, maxScaleM);
          const pF = worldToScreen(-0.02, syF, viewport);
          ctx.fillStyle = isPaper ? 'rgba(190,24,93,0.3)' : 'rgba(244,114,182,0.34)';
          ctx.beginPath();
          ctx.arc(pF.x, pF.y, Math.max(3, ppm * 0.03), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 3. 镜面高光钢球与真实羽轴羽丝羽毛实体
    {
      const ballY = mapHeightToWorldY(state.yBall, maxScaleM);
      const ballP = worldToScreen(params.mode === 'vertical-throw' ? -0.3 : -0.58, ballY, viewport);
      const rBall = Math.max(10, ppm * 0.11);

      ctx.save();
      drawChromeBall(ctx, ballP.x, ballP.y, rBall, accentBlue, isPaper);

      ctx.fillStyle = ink;
      ctx.font = labFont(11.5, viewport, 700, false);
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(params.mode === 'vertical-throw' ? '抛体' : '钢球', ballP.x - rBall - 6, ballP.y);

      if (params.mode === 'newton-tube') {
        const featherY = mapHeightToWorldY(state.yFeather, maxScaleM);
        const fP = worldToScreen(-0.02, featherY, viewport);
        const sway = !params.vacuumMode && !state.featherLanded ? Math.sin(state.t * 7) * 0.25 : 0;
        drawDetailedFeather(ctx, fP.x, fP.y, Math.max(32, rBall * 2.8), -0.32 + sway, isPaper);

        ctx.fillStyle = accentPink;
        ctx.textAlign = 'left';
        ctx.fillText('羽毛', fP.x + Math.max(18, rBall * 1.6), fP.y);
      }
      ctx.restore();
    }

    // 4. 右侧仪器级实时对比读数面板
    {
      const cardTL = worldToScreen(0.68, 1.38, viewport);
      const cardBR = worldToScreen(2.6, -0.88, viewport);
      const { innerL, innerT, innerB } = drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardBR.x - cardTL.x,
        cardBR.y - cardTL.y,
        `实时测量数据 (g = ${g.toFixed(1)} m/s²)`,
        isPaper,
        viewport
      );

      ctx.save();
      const lx = innerL - 18;
      let ly = innerT + 6;
      const lh = Math.max(24, (innerB - innerT) / 5.2);

      ctx.font = labFont(11.5, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentBlue;
      ctx.fillText(`钢球 y₁=${state.yBall.toFixed(2)}m | v₁=${state.vBall.toFixed(2)}m/s`, lx, ly);
      ly += lh;

      if (params.mode === 'newton-tube') {
        ctx.fillStyle = accentPink;
        ctx.fillText(`羽毛 y₂=${state.yFeather.toFixed(2)}m | v₂=${state.vFeather.toFixed(2)}m/s`, lx, ly);
        ly += lh;
        ctx.fillStyle = ink;
        ctx.fillText(`高度差 Δy = ${Math.abs(state.yBall - state.yFeather).toFixed(2)} m`, lx, ly);
        ly += lh;
        ctx.fillStyle = accentAmber;
        ctx.fillText(`钢球落地: ${state.ballLanded ? `${state.ballLandTime.toFixed(2)} s` : '下落中'}`, lx, ly);
        ly += lh;
        ctx.fillText(`羽毛落地: ${state.featherLanded ? `${state.featherLandTime.toFixed(2)} s` : '下落中'}`, lx, ly);
      } else {
        const hMax = (params.v0 * params.v0) / (2 * g);
        ctx.fillStyle = accentAmber;
        ctx.fillText(`理论最大高度 H_max = ${hMax.toFixed(2)} m`, lx, ly);
        ly += lh;
        ctx.fillStyle = accentPink;
        ctx.fillText(`实测最高点 = ${state.maxHeightReached.toFixed(2)} m`, lx, ly);
        ly += lh;
        ctx.fillStyle = ink;
        ctx.fillText(`上升时间 t_上 = ${state.apexTime > 0 ? `${state.apexTime.toFixed(2)}s` : '待到达'}`, lx, ly);
        ly += lh;
        ctx.fillStyle = muted;
        ctx.fillText(`全程用时 = ${state.ballLanded ? `${state.ballLandTime.toFixed(2)}s` : '飞行中'}`, lx, ly);
      }
      ctx.restore();
    }
  },
};
export default freeFallPlugin;
