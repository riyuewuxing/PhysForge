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
  energyConservationEngine,
  type EnergyConservationParams,
  type EnergyConservationState,
} from './engine.js';
import { energyConservationPresets } from './presets.js';

const TRACK_BOTTOM_Y = -0.95;
const TRACK_CX = -0.85;
const TRACK_SCALE_X = 0.34;
const TRACK_SCALE_Y = 0.44;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const energyConservationPlugin: SimulationPluginV2<EnergyConservationParams, EnergyConservationState> = {
  meta: {
    id: 'tb-b2-energy-conservation',
    title: '动能定理与验证机械能守恒定律',
    textbookRef: '人教版 必修第二册 第八章 第3–5节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '实验专题',
      defaultValue: 'roller-track',
      options: [
        { label: '光滑/粗糙曲面滑行与能量条', value: 'roller-track' },
        { label: '重锤下落打点验证机械能守恒', value: 'drop-verify' },
      ],
    },
    {
      key: 'releaseHeightM',
      kind: 'number',
      label: '释放高度 h₀',
      unit: 'm',
      min: 1.0,
      max: 5.0,
      step: 0.2,
      defaultValue: 3.6,
    },
    {
      key: 'massKg',
      kind: 'number',
      label: '物体/重锤质量 m',
      unit: 'kg',
      min: 0.5,
      max: 5.0,
      step: 0.5,
      defaultValue: 2.0,
    },
    {
      key: 'frictionMu',
      kind: 'number',
      label: '轨道动摩擦因数 μ',
      min: 0,
      max: 0.25,
      step: 0.01,
      defaultValue: 0,
    },
    {
      key: 'airDrag',
      kind: 'number',
      label: '下落空气/纸带阻力 γ',
      unit: '1/s',
      min: 0,
      max: 0.08,
      step: 0.01,
      defaultValue: 0,
    },
  ],

  presets: energyConservationPresets,

  layers: [
    { id: 'energy-bars', label: '动态能量柱状图 (E_k / E_p / Q / E_总)', defaultVisible: true },
    { id: 'ref-height', label: '初始等高虚线 h₀', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'ek', label: '动能 E_k', unit: 'J', color: '#38bdf8' },
    { key: 'ep', label: '重力势能 E_p', unit: 'J', color: '#fbbf24' },
    { key: 'heatQ', label: '摩擦/阻力生热 Q', unit: 'J', color: '#fb7185' },
    { key: 'totalEnergy', label: '总能量 E_总', unit: 'J', color: '#4ade80' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.72, maxX: 2.84, minY: -1.07, maxY: 1.54 }),

  engine: energyConservationEngine,

  getControlHandles(_state, params): ControlHandle[] {
    const wy = TRACK_BOTTOM_Y + params.releaseHeightM * TRACK_SCALE_Y;
    const wx = params.mode === 'roller-track' ? TRACK_CX - Math.sqrt(params.releaseHeightM / 0.25) * TRACK_SCALE_X : -0.85;
    return [
      {
        id: 'release-height',
        label: `释放高度 h₀ = ${params.releaseHeightM.toFixed(1)} m`,
        position: { x: wx, y: wy },
        origin: { x: wx, y: TRACK_BOTTOM_Y },
        handleKind: 'point',
        color: '#fbbf24',
        onDrag(worldPos) {
          const nextH = clamp(Math.round(((worldPos.y - TRACK_BOTTOM_Y) / TRACK_SCALE_Y) * 5) / 5, 1.0, 5.0);
          return { releaseHeightM: nextH };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    const mg = params.massKg * 9.8;
    const wx = params.mode === 'roller-track' ? TRACK_CX + state.x * TRACK_SCALE_X : -0.85;
    const wy = TRACK_BOTTOM_Y + state.y * TRACK_SCALE_Y;
    return [
      {
        id: 'gravity',
        label: `mg = ${mg.toFixed(1)} N`,
        origin: { x: wx, y: wy },
        force: { x: 0, y: -mg },
        color: '#fbbf24',
        category: 'gravity',
      },
    ];
  },

  formatFormulas(state): FormulaDisplayItem[] {
    const eMech = state.ek + state.ep;
    return [
      {
        id: 'energy-sum',
        label: '机械能与生热总账恒等式',
        latex: 'E_k + E_p + Q = m g h_0',
        substitutedLatex: `${state.ek.toFixed(1)} + ${state.ep.toFixed(1)} + ${state.heatQ.toFixed(1)} = ${(eMech + state.heatQ).toFixed(1)}\\,\\text{J}`,
      },
      {
        id: 'work-energy',
        label: '动能定理验证（势能减少量 vs 动能增量）',
        latex: '\\Delta E_k = \\frac{1}{2}m v^2 = m g \\Delta h - W_{\\text{阻}}',
        substitutedLatex: `\\Delta E_p = ${(state.initialEnergyJ - state.ep).toFixed(1)}\\,\\text{J},\\quad E_k = ${state.ek.toFixed(1)}\\,\\text{J}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    const wx = params.mode === 'roller-track' ? TRACK_CX + state.x * TRACK_SCALE_X : -0.85;
    const wy = TRACK_BOTTOM_Y + state.y * TRACK_SCALE_Y;
    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.6, minY: -1.5, maxY: 1.6 },
      title: '动能定理与机械能守恒实验图',
      primitives: [
        { kind: 'hatchedGround', x1: -2.4, y1: TRACK_BOTTOM_Y, x2: 0.5, y2: TRACK_BOTTOM_Y, depth: 0.14 },
        { kind: 'circle', cx: wx, cy: wy, r: 0.08, fill: true },
        { kind: 'text', x: 1.2, y: 0.3, text: `Ek=${state.ek.toFixed(1)}J | Ep=${state.ep.toFixed(1)}J | Q=${state.heatQ.toFixed(1)}J`, align: 'middle' },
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
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    ctx.save();
    // 1. 初始释放高度虚线
    if (activeLayers.has('ref-height')) {
      const hY = TRACK_BOTTOM_Y + params.releaseHeightM * TRACK_SCALE_Y;
      const pL = worldToScreen(-2.45, hY, viewport);
      const pR = worldToScreen(0.55, hY, viewport);
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentAmber;
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`h₀=${params.releaseHeightM.toFixed(1)}m`, pL.x, pL.y - 8);
    }

    if (params.mode === 'roller-track') {
      // 抛物线滑道
      ctx.strokeStyle = params.frictionMu > 0 ? accentRose : accentBlue;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const px = -4.6 + (9.2 * i) / 48;
        const py = 0.25 * px * px;
        if (py > 5.4) continue;
        const sp = worldToScreen(TRACK_CX + px * TRACK_SCALE_X, TRACK_BOTTOM_Y + py * TRACK_SCALE_Y, viewport);
        if (i === 0) ctx.moveTo(sp.x, sp.y);
        else ctx.lineTo(sp.x, sp.y);
      }
      ctx.stroke();

      const ballP = worldToScreen(TRACK_CX + state.x * TRACK_SCALE_X, TRACK_BOTTOM_Y + state.y * TRACK_SCALE_Y + 0.06, viewport);
      ctx.fillStyle = accentBlue;
      ctx.beginPath();
      ctx.arc(ballP.x, ballP.y, Math.max(8, ppm * 0.08), 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 重锤打点实验台
      const topP = worldToScreen(-0.85, TRACK_BOTTOM_Y + 5.2 * TRACK_SCALE_Y, viewport);
      const botP = worldToScreen(-0.85, TRACK_BOTTOM_Y, viewport);
      const gL = worldToScreen(-1.7, TRACK_BOTTOM_Y, viewport);
      const gR = worldToScreen(0.1, TRACK_BOTTOM_Y, viewport);

      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(topP.x, topP.y);
      ctx.lineTo(botP.x, botP.y);
      ctx.moveTo(gL.x, gL.y);
      ctx.lineTo(gR.x, gR.y);
      ctx.stroke();

      for (const dot of state.dots) {
        const dp = worldToScreen(-0.85, TRACK_BOTTOM_Y + dot.h * TRACK_SCALE_Y, viewport);
        ctx.fillStyle = accentBlue;
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      const wP = worldToScreen(-0.85, TRACK_BOTTOM_Y + state.y * TRACK_SCALE_Y, viewport);
      ctx.fillStyle = accentAmber;
      ctx.beginPath();
      ctx.roundRect(wP.x - 14, wP.y - 10, 28, 20, 4);
      ctx.fill();
    }

    // 2. 右侧 4 根实时动态能量柱 (E_k / E_p / Q / E_总)
    if (activeLayers.has('energy-bars')) {
      const boxL = 0.72;
      const boxR = 2.72;
      const boxT = 1.42;
      const boxB = -0.95;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);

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
      ctx.fillText(`能量转化柱状对账 (总=${state.initialEnergyJ.toFixed(1)} J)`, pTL.x + 12, pTL.y + 10);

      const bars = [
        { label: 'E_k', val: state.ek, col: accentBlue },
        { label: 'E_p', val: state.ep, col: accentAmber },
        { label: 'Q_热', val: state.heatQ, col: accentRose },
        { label: 'E_总', val: state.ek + state.ep + state.heatQ, col: accentGreen },
      ];
      const maxE = Math.max(10, state.initialEnergyJ * 1.12);
      const barBaseY = boxB + 0.32;
      const barMaxH = boxT - 0.42 - barBaseY;

      bars.forEach((b, idx) => {
        const cx = boxL + 0.3 + idx * 0.46;
        const hW = clamp(b.val / maxE, 0, 1) * barMaxH;
        const bTL = worldToScreen(cx - 0.13, barBaseY + hW, viewport);
        const bBR = worldToScreen(cx + 0.13, barBaseY, viewport);
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.roundRect(bTL.x, bTL.y, bBR.x - bTL.x, Math.max(2, bBR.y - bTL.y), 4);
        ctx.fill();

        const lblP = worldToScreen(cx, barBaseY - 0.1, viewport);
        ctx.fillStyle = ink;
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.label, lblP.x, lblP.y);

        ctx.fillStyle = muted;
        ctx.font = '600 10px ui-monospace, monospace';
        ctx.fillText(`${b.val.toFixed(0)}J`, lblP.x, bTL.y - 12);
      });
    }
    ctx.restore();
  },
};
