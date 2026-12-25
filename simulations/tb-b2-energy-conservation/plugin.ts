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
  drawInstrumentPanel,
  drawTickerTimer,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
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

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    return [
      {
        id: 'energy-body-props',
        label:
          params.mode === 'roller-track'
            ? `质量 m=${params.massKg.toFixed(1)}kg / μ=${params.frictionMu.toFixed(2)}`
            : `重锤 m=${params.massKg.toFixed(1)}kg / 阻力 γ=${params.airDrag.toFixed(2)}`,
        keys: params.mode === 'roller-track' ? ['massKg', 'frictionMu'] : ['massKg', 'airDrag'],
        position: { x: 1.72, y: 1.76 },
        requiredLayer: 'energy-bars',
      },
    ];
  },

  getControlHandles(_state, params): ControlHandle[] {
    const wy = TRACK_BOTTOM_Y + params.releaseHeightM * TRACK_SCALE_Y;
    const wx = params.mode === 'roller-track' ? TRACK_CX - Math.sqrt(params.releaseHeightM / 0.25) * TRACK_SCALE_X : -0.85;
    return [
      {
        id: 'release-height',
        label: `上下拖小球/等高线调释放高度 h₀ = ${params.releaseHeightM.toFixed(1)} m`,
        position: { x: wx, y: wy },
        origin: { x: wx, y: TRACK_BOTTOM_Y },
        hitSegment: { from: { x: wx, y: TRACK_BOTTOM_Y }, to: { x: wx, y: wy } },
        showLabelWhenIdle: false,
        requiredLayer: 'ref-height',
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
    const fScale = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';

    ctx.save();
    // 1. 左侧实验主体玻璃托盘背景与初始释放高度标尺
    const stageTL = worldToScreen(-2.62, 1.44, viewport);
    const stageBR = worldToScreen(0.58, -1.04, viewport);
    drawInstrumentPanel(
      ctx,
      stageTL.x,
      stageTL.y,
      stageBR.x - stageTL.x,
      stageBR.y - stageTL.y,
      params.mode === 'roller-track'
        ? (params.frictionMu > 0 ? `粗糙曲面轨道（μ=${params.frictionMu.toFixed(2)} · 生热损耗）` : '光滑曲面滑道（机械能严格守恒）')
        : '铁架台重锤自由下落打点验证',
      isPaper,
      viewport
    );

    if (activeLayers.has('ref-height')) {
      const hY = TRACK_BOTTOM_Y + params.releaseHeightM * TRACK_SCALE_Y;
      const pL = worldToScreen(-2.45, hY, viewport);
      const pR = worldToScreen(0.45, hY, viewport);
      ctx.strokeStyle = accentAmber;
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(pL.x, pL.y);
      ctx.lineTo(pR.x, pR.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = accentAmber;
      ctx.font = labFont(11, viewport, 700, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`释放等高线 h₀ = ${params.releaseHeightM.toFixed(1)} m`, pL.x + 28, pL.y - 6);
    }

    if (params.mode === 'roller-track') {
      // 抛物线滑道实体底座填充 + 金属凹槽高光轨面
      const trackPts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i <= 56; i++) {
        const px = -4.3 + (8.6 * i) / 56;
        const py = 0.25 * px * px;
        if (py > 4.7) continue;
        trackPts.push(worldToScreen(TRACK_CX + px * TRACK_SCALE_X, TRACK_BOTTOM_Y + py * TRACK_SCALE_Y, viewport));
      }
      const floorY = worldToScreen(TRACK_CX, TRACK_BOTTOM_Y, viewport).y + 8;

      if (trackPts.length > 2) {
        ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.22)' : 'rgba(30,41,59,0.75)';
        ctx.beginPath();
        ctx.moveTo(trackPts[0]!.x, floorY);
        for (const p of trackPts) ctx.lineTo(p.x, p.y);
        ctx.lineTo(trackPts[trackPts.length - 1]!.x, floorY);
        ctx.closePath();
        ctx.fill();

        // 金属外槽暗边 + 亮色滑道主轨
        ctx.strokeStyle = isPaper ? '#334155' : '#0f172a';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        trackPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();

        ctx.strokeStyle = params.frictionMu > 0 ? accentRose : accentBlue;
        ctx.lineWidth = 4;
        ctx.beginPath();
        trackPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }

      // 水平基底参考线与最低点 O 标注
      const botPt = worldToScreen(TRACK_CX, TRACK_BOTTOM_Y, viewport);
      ctx.fillStyle = muted;
      ctx.font = labFont(10.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('最低点 h = 0 (E_p = 0)', botPt.x, floorY + 2);

      // 镜面高光钢球
      const ballP = worldToScreen(TRACK_CX + state.x * TRACK_SCALE_X, TRACK_BOTTOM_Y + state.y * TRACK_SCALE_Y + 0.08, viewport);
      drawChromeBall(ctx, ballP.x, ballP.y, Math.max(11, ppm * 0.105), accentBlue, isPaper);
    } else {
      // 重锤打点验证实验台（铁架台 + 顶部打点计时器 + 暖米色纸带 + 清晰点迹 + 金属重锤）
      const postX = -1.65;
      const dropX = -0.82;
      const topY = TRACK_BOTTOM_Y + 4.7 * TRACK_SCALE_Y;
      const pTop = worldToScreen(postX, topY + 0.15, viewport);
      const pBot = worldToScreen(postX, TRACK_BOTTOM_Y, viewport);
      const armR = worldToScreen(dropX + 0.12, topY, viewport);
      const armL = worldToScreen(postX, topY, viewport);
      const gL = worldToScreen(-1.95, TRACK_BOTTOM_Y, viewport);
      const gR = worldToScreen(0.15, TRACK_BOTTOM_Y, viewport);

      // 铸铁底座与不锈钢立柱
      ctx.fillStyle = isPaper ? '#475569' : '#334155';
      ctx.fillRect(gL.x, gL.y, gR.x - gL.x, 10);
      const rodGrad = ctx.createLinearGradient(pTop.x - 4, 0, pTop.x + 4, 0);
      rodGrad.addColorStop(0, '#475569');
      rodGrad.addColorStop(0.5, '#e2e8f0');
      rodGrad.addColorStop(1, '#334155');
      ctx.fillStyle = rodGrad;
      ctx.fillRect(pTop.x - 4, pTop.y, 8, pBot.y - pTop.y);
      ctx.fillRect(armL.x, armL.y - 3, armR.x - armL.x, 6);

      // 竖直纸带条（随重锤拉出）
      const timerPt = worldToScreen(dropX, topY, viewport);
      const wP = worldToScreen(dropX, TRACK_BOTTOM_Y + state.y * TRACK_SCALE_Y, viewport);
      ctx.fillStyle = isPaper ? '#fffdf5' : '#ebe1c5';
      ctx.strokeStyle = isPaper ? '#d97706' : '#a89978';
      ctx.lineWidth = 1.4;
      ctx.fillRect(timerPt.x - 9, timerPt.y - 12, 18, Math.max(20, wP.y - timerPt.y + 12));
      ctx.strokeRect(timerPt.x - 9, timerPt.y - 12, 18, Math.max(20, wP.y - timerPt.y + 12));

      // 顶部实体打点计时器
      drawTickerTimer(ctx, timerPt.x, timerPt.y, 44, 34, state.t, !state.landed, isPaper, viewport);

      // 纸带碳粉打点迹
      for (const dot of state.dots) {
        const dp = worldToScreen(dropX, TRACK_BOTTOM_Y + dot.h * TRACK_SCALE_Y, viewport);
        if (dp.y < timerPt.y + 18) continue;
        ctx.fillStyle = '#1e1b4b';
        ctx.beginPath();
        ctx.arc(dp.x, dp.y, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = accentBlue;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // 立体黄铜重锤（带顶部吊环与铭牌）
      const hw = 34;
      const hh = 26;
      const hg = ctx.createLinearGradient(wP.x - hw * 0.5, 0, wP.x + hw * 0.5, 0);
      hg.addColorStop(0, '#92400e');
      hg.addColorStop(0.35, '#fde68a');
      hg.addColorStop(0.7, '#f59e0b');
      hg.addColorStop(1, '#78350f');
      ctx.fillStyle = hg;
      ctx.strokeStyle = isPaper ? '#78350f' : '#fef3c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(wP.x - hw * 0.5, wP.y - hh * 0.5, hw, hh, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.font = labFont(10, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${params.massKg.toFixed(1)}kg`, wP.x, wP.y);
    }

    // 2. 右侧仪器级 4 柱动态能量对账面板 (E_k / E_p / Q / E_总)
    if (activeLayers.has('energy-bars')) {
      const boxL = 0.72;
      const boxR = 2.74;
      const boxT = 1.44;
      const boxB = -1.04;
      const pTL = worldToScreen(boxL, boxT, viewport);
      const pBR = worldToScreen(boxR, boxB, viewport);
      const { innerL, innerT, innerR, innerB } = drawInstrumentPanel(
        ctx,
        pTL.x,
        pTL.y,
        pBR.x - pTL.x,
        pBR.y - pTL.y,
        `能量转化实时账本（E_总 = ${state.initialEnergyJ.toFixed(1)} J）`,
        isPaper,
        viewport
      );

      const bars = [
        { label: 'Ek', val: state.ek, col: accentBlue },
        { label: 'Ep', val: state.ep, col: accentAmber },
        { label: 'Q', val: state.heatQ, col: accentRose },
        { label: 'E总', val: state.ek + state.ep + state.heatQ, col: accentGreen },
      ];
      const maxE = Math.max(10, state.initialEnergyJ * 1.24);
      const chartL = innerL - Math.round(4 * fScale);
      const chartW = Math.max(80, innerR - chartL);
      const topPad = Math.round(18 * fScale);
      const botPad = Math.round(16 * fScale);
      const chartH = Math.max(52, innerB - innerT - topPad - botPad);
      const baseY = innerB - botPad;

      // 水平能量网格线与初始总能参考红虚线
      ctx.strokeStyle = isPaper ? 'rgba(148,163,184,0.3)' : 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      for (let g = 1; g <= 4; g++) {
        const gy = baseY - (chartH * g) / 4;
        ctx.beginPath();
        ctx.moveTo(chartL, gy);
        ctx.lineTo(innerR, gy);
        ctx.stroke();
      }
      const totalY = baseY - (state.initialEnergyJ / maxE) * chartH;
      ctx.strokeStyle = accentGreen;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(chartL, totalY);
      ctx.lineTo(innerR, totalY);
      ctx.stroke();
      ctx.setLineDash([]);

      const colStep = chartW / 4;
      const barW = Math.max(18, colStep * 0.56);
      bars.forEach((b, idx) => {
        const cx = chartL + colStep * (idx + 0.5);
        const bh = Math.max(3, clamp(b.val / maxE, 0, 1) * chartH);

        // 底槽背景
        ctx.fillStyle = isPaper ? 'rgba(148,163,184,0.18)' : 'rgba(51,65,85,0.42)';
        ctx.beginPath();
        ctx.roundRect(cx - barW * 0.5, baseY - chartH, barW, chartH, 5);
        ctx.fill();

        // 立体高亮柱体
        ctx.fillStyle = b.col;
        ctx.beginPath();
        ctx.roundRect(cx - barW * 0.5, baseY - bh, barW, bh, 5);
        ctx.fill();

        // 顶部高光条
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(cx - barW * 0.5 + 3, baseY - bh + 2, barW - 6, 3);

        ctx.fillStyle = ink;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(b.label, cx, baseY + 5);

        ctx.fillStyle = b.col;
        ctx.font = labFont(10.5, viewport, 700, true);
        ctx.textBaseline = 'bottom';
        ctx.fillText(`${b.val.toFixed(1)}J`, cx, baseY - bh - 3);
      });
    }
    ctx.restore();
  },
};
export default energyConservationPlugin;
