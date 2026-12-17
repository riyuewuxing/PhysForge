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

  getControlHandles(_state, params): ControlHandle[] {
    if (params.mode === 'vertical-throw') {
      const hMaxScale = Math.max(35, (params.v0 * params.v0) / (2 * Math.max(1.6, params.gravityG)) * 1.1);
      const wy = TUBE_BOTTOM_Y + clamp(params.v0 / 25, 0, 1) * 1.8;
      return [
        {
          id: 'throw-v0',
          label: `v₀ = ${params.v0.toFixed(0)} m/s`,
          position: { x: -0.35, y: wy },
          origin: { x: -0.35, y: TUBE_BOTTOM_Y },
          handleKind: 'vector',
          color: '#fbbf24',
          onDrag(worldPos) {
            const frac = clamp((worldPos.y - TUBE_BOTTOM_Y) / 1.8, 0, 1);
            return { v0: Math.round(frac * 25) };
          },
        },
        {
          id: 'throw-g-ref',
          label: `g = ${params.gravityG.toFixed(1)} m/s² (参考高度 ${hMaxScale.toFixed(1)}m)`,
          position: { x: 1.35, y: TUBE_BOTTOM_Y + 0.5 },
          handleKind: 'point',
          showWhenIdle: false,
          color: '#38bdf8',
          onDrag(worldPos) {
            const nextG = clamp(Math.round((1.6 + clamp((worldPos.y - TUBE_BOTTOM_Y) / 2.2, 0, 1) * 10.4) * 5) / 5, 1.6, 12.0);
            return { gravityG: nextG };
          },
        },
      ];
    }

    const wy = mapHeightToWorldY(params.dropHeightM, 45);
    return [
      {
        id: 'drop-height',
        label: `释放高度 H = ${params.dropHeightM.toFixed(0)} m`,
        position: { x: -0.95, y: wy },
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

    // 1. 玻璃牛顿管与地面
    if (activeLayers.has('tube')) {
      const pTL = worldToScreen(tubeL, tubeTopY, viewport);
      const pBR = worldToScreen(tubeR, TUBE_BOTTOM_Y, viewport);

      ctx.save();
      ctx.fillStyle = params.vacuumMode
        ? isPaper
          ? 'rgba(224,242,254,0.55)'
          : 'rgba(14,165,233,0.08)'
        : isPaper
          ? 'rgba(254,243,199,0.55)'
          : 'rgba(251,191,36,0.12)';
      ctx.strokeStyle = isPaper ? '#0284c7' : 'rgba(125,211,252,0.5)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y, 12);
      ctx.fill();
      ctx.stroke();

      // 管口标注
      ctx.fillStyle = params.vacuumMode ? accentBlue : accentAmber;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(
        params.mode === 'vertical-throw'
          ? `竖直上抛 (${params.vacuumMode ? '真空' : '有空气阻力'})`
          : params.vacuumMode
            ? '牛顿管：已抽真空'
            : '牛顿管：充满空气',
        (pTL.x + pBR.x) / 2,
        pTL.y - 8
      );

      // 地面线
      const gL = worldToScreen(-1.55, TUBE_BOTTOM_Y, viewport);
      const gR = worldToScreen(0.95, TUBE_BOTTOM_Y, viewport);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(gL.x, gL.y);
      ctx.lineTo(gR.x, gR.y);
      ctx.stroke();

      // 释放高度虚线 / 理论最高点虚线
      const targetH = params.mode === 'vertical-throw' ? (params.v0 * params.v0) / (2 * g) : params.dropHeightM;
      const targetWY = mapHeightToWorldY(targetH, maxScaleM);
      const tL = worldToScreen(tubeL - 0.15, targetWY, viewport);
      const tR = worldToScreen(tubeR + 0.15, targetWY, viewport);
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(tL.x, tL.y);
      ctx.lineTo(tR.x, tR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentAmber;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.mode === 'vertical-throw' ? 'H_max' : 'H'}=${targetH.toFixed(1)}m`, tL.x - 4, tL.y);
      ctx.restore();
    }

    // 2. 频闪快照点与比例标尺
    if (activeLayers.has('strobe')) {
      ctx.save();
      for (const snap of state.strobes) {
        const syB = mapHeightToWorldY(snap.yBall, maxScaleM);
        const pB = worldToScreen(-0.58, syB, viewport);
        ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.32)';
        ctx.beginPath();
        ctx.arc(pB.x, pB.y, Math.max(3, ppm * 0.035), 0, Math.PI * 2);
        ctx.fill();

        if (params.mode === 'newton-tube') {
          const syF = mapHeightToWorldY(snap.yFeather, maxScaleM);
          const pF = worldToScreen(-0.02, syF, viewport);
          ctx.fillStyle = isPaper ? 'rgba(190,24,93,0.25)' : 'rgba(244,114,182,0.28)';
          ctx.beginPath();
          ctx.arc(pF.x, pF.y, Math.max(2.5, ppm * 0.028), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 3. 铁球与羽毛实体
    {
      const ballY = mapHeightToWorldY(state.yBall, maxScaleM);
      const ballP = worldToScreen(params.mode === 'vertical-throw' ? -0.3 : -0.58, ballY, viewport);
      const rBall = Math.max(8, ppm * 0.095);

      ctx.save();
      // 铁球（金属质感渐变）
      const grad = ctx.createRadialGradient(ballP.x - rBall * 0.3, ballP.y - rBall * 0.3, 1, ballP.x, ballP.y, rBall);
      grad.addColorStop(0, '#e0f2fe');
      grad.addColorStop(0.5, accentBlue);
      grad.addColorStop(1, isPaper ? '#075985' : '#0c4a6e');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ballP.x, ballP.y, rBall, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = ink;
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(params.mode === 'vertical-throw' ? '抛体' : '铁球', ballP.x - rBall - 6, ballP.y);

      // 羽毛（牛顿管模式）
      if (params.mode === 'newton-tube') {
        const featherY = mapHeightToWorldY(state.yFeather, maxScaleM);
        const fP = worldToScreen(-0.02, featherY, viewport);
        ctx.save();
        ctx.translate(fP.x, fP.y);
        ctx.rotate(-0.35);
        ctx.scale(1.15, 0.45);
        ctx.strokeStyle = accentPink;
        ctx.fillStyle = isPaper ? 'rgba(244,114,182,0.35)' : 'rgba(244,114,182,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, rBall, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = accentPink;
        ctx.textAlign = 'left';
        ctx.fillText('羽毛', fP.x + rBall * 1.3 + 4, fP.y);
      }
      ctx.restore();
    }

    // 4. 右侧数据对照面板（严格经 worldToScreen 定位）
    {
      const cardTL = worldToScreen(0.68, 1.35, viewport);
      const cardBR = worldToScreen(2.55, -0.85, viewport);
      ctx.save();
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 10);
      ctx.fill();
      ctx.stroke();

      const lx = cardTL.x + 14;
      let ly = cardTL.y + 18;
      const lh = Math.max(20, (cardBR.y - cardTL.y - 36) / 7);

      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.fillStyle = ink;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(`实时对比面板 (g = ${g.toFixed(1)} m/s²)`, lx, ly);
      ly += lh * 1.15;

      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = accentBlue;
      ctx.fillText(`铁球 y₁ = ${state.yBall.toFixed(2)} m | v₁ = ${state.vBall.toFixed(2)} m/s`, lx, ly);
      ly += lh;

      if (params.mode === 'newton-tube') {
        ctx.fillStyle = accentPink;
        ctx.fillText(`羽毛 y₂ = ${state.yFeather.toFixed(2)} m | v₂ = ${state.vFeather.toFixed(2)} m/s`, lx, ly);
        ly += lh;
        ctx.fillStyle = muted;
        ctx.fillText(`高度差 Δy = ${Math.abs(state.yBall - state.yFeather).toFixed(2)} m`, lx, ly);
        ly += lh;
        ctx.fillStyle = accentAmber;
        ctx.fillText(
          `落地: 铁球 ${state.ballLanded ? `${state.ballLandTime.toFixed(2)}s` : '下落中'} | 羽毛 ${state.featherLanded ? `${state.featherLandTime.toFixed(2)}s` : '下落中'}`,
          lx,
          ly
        );
      } else {
        const hMax = (params.v0 * params.v0) / (2 * g);
        ctx.fillStyle = accentAmber;
        ctx.fillText(`理论最大高度 H_max = ${hMax.toFixed(2)} m`, lx, ly);
        ly += lh;
        ctx.fillStyle = accentPink;
        ctx.fillText(`实测最高点 = ${state.maxHeightReached.toFixed(2)} m`, lx, ly);
        ly += lh;
        ctx.fillStyle = muted;
        ctx.fillText(`上升时间 t_上 = ${state.apexTime > 0 ? `${state.apexTime.toFixed(2)}s` : '待到达'} | 全程 ${state.ballLanded ? `${state.ballLandTime.toFixed(2)}s` : '飞行中'}`, lx, ly);
      }
      ctx.restore();
    }
  },
};
